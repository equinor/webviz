from collections.abc import Awaitable, Callable
from contextvars import ContextVar
from dataclasses import dataclass
from enum import Enum
from functools import wraps
from typing import Any, Protocol

from fastapi import FastAPI
from fastapi.routing import APIRoute
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Scope, Receive, Send, Message


class _SignaturePreservingDecorator(Protocol):
    """Decorator that preserves the signature and return type of async endpoints."""

    def __call__[**P, R](self, func: Callable[P, Awaitable[R]], /) -> Callable[P, Awaitable[R]]: ...


# Name of the OpenAPI operation field that marks an endpoint whose responses browsers may cache
BROWSER_CACHED_OPENAPI_FIELD = "x-browser-cached"

# Name of the OpenAPI operation field that carries an endpoint's result version
RESULT_VERSION_OPENAPI_FIELD = "x-result-version"

# Attributes set on decorated endpoint functions, read by add_cache_info_to_openapi()
_BROWSER_CACHED_ATTR = "__webviz_browser_cached__"
_RESULT_VERSION_ATTR = "__webviz_result_version__"


class StaleTime(Enum):
    """Browser cache durations for endpoint responses in seconds.

    E.g. stale-while-revalidate

    NORMAL: 1 day
    LONG: 2 weeks
    """

    NORMAL = 3600 * 24  # 1 day
    LONG = 3600 * 24 * 14  # 2 weeks


class CacheTime(Enum):
    """Browser cache time durations for endpoint responses in seconds.

    NORMAL: 1 hour max-age
    LONG: 2 weeks max-age
    """

    NORMAL = 3600  # 1 hour
    LONG = 3600 * 24 * 14  # 2 weeks


@dataclass
class CacheSettings:
    """Cache settings for an endpoint response."""

    max_age_s: int
    stale_while_revalidate_s: int | None


# None means no cache override set (middleware will use no-store by default)
_cache_context: ContextVar[CacheSettings | None] = ContextVar("_cache_context", default=None)


def custom_cache_time(
    max_age_s: int, stale_while_revalidate_s: int | None, result_version: int | None = None
) -> _SignaturePreservingDecorator:
    """
    Decorator that sets a custom browser cache time for the endpoint response.

    Args:
        max_age_s: Cache max-age in seconds (must be positive)
        stale_while_revalidate_s: Optional stale-while-revalidate in seconds (must be positive)
        result_version: Optional result version (must be positive), see `cache_time()`

    Example:
        @custom_cache_time(max_age_s=3600 * 24 * 7)  # 1 week
        async def my_endpoint():
            return {"data": "some_data"}
    """

    if max_age_s <= 0:
        raise ValueError("Cache time must be a positive number of seconds")
    if stale_while_revalidate_s is not None and stale_while_revalidate_s <= 0:
        raise ValueError("stale_while_revalidate_s must be a positive number of seconds")
    # bool is a subclass of int, so exclude it explicitly
    if result_version is not None and (
        not isinstance(result_version, int) or isinstance(result_version, bool) or result_version <= 0
    ):
        raise ValueError("result_version must be a positive integer")

    def decorator[**P, R](func: Callable[P, Awaitable[R]]) -> Callable[P, Awaitable[R]]:
        @wraps(func)
        async def wrapper_async(*args: P.args, **kwargs: P.kwargs) -> R:
            _cache_context.set(CacheSettings(max_age_s=max_age_s, stale_while_revalidate_s=stale_while_revalidate_s))
            return await func(*args, **kwargs)

        setattr(wrapper_async, _BROWSER_CACHED_ATTR, True)
        if result_version is not None:
            setattr(wrapper_async, _RESULT_VERSION_ATTR, result_version)

        return wrapper_async

    return decorator


def cache_time(
    duration: CacheTime, stale_while_revalidate: StaleTime | None = None, result_version: int | None = None
) -> _SignaturePreservingDecorator:
    """
    Decorator that sets browser cache time for the endpoint response using a preset duration.

    Args:
        duration: CacheTime enum value
        stale_while_revalidate: Optional StaleTime enum value
        result_version: Optional version of the returned values. Bump it when the values the endpoint returns change without its
            response schema changing (bug fix, algorithm change, units, filtering, defaults). It is published in
            the endpoint's OpenAPI entry, and the frontend folds it into the endpoint's `_rv` query parameter,
            so browsers stop using responses cached before the bump. Response schema changes need no bump.

    Examples:
        @cache_time(CacheTime.LONG)
        async def my_sumo_endpoint():
            return {"data": "some_data"}

        @cache_time(CacheTime.LONG, result_version=2)
        async def my_fixed_endpoint():
            return {"data": "fixed_data"}
    """
    stale_while_revalidate_s = stale_while_revalidate.value if stale_while_revalidate is not None else None

    return custom_cache_time(
        max_age_s=duration.value, stale_while_revalidate_s=stale_while_revalidate_s, result_version=result_version
    )


def add_cache_info_to_openapi(app: FastAPI) -> None:
    """
    Marks every endpoint decorated with `@cache_time` or `@custom_cache_time` with the `x-browser-cached` field
    of its OpenAPI operation, and publishes its `result_version`, if any, as the `x-result-version` field. The
    frontend only adds the `_rv` query parameter to operations with `x-browser-cached`.
    Call it after all routers are included.
    """
    for route in app.routes:
        if not isinstance(route, APIRoute):
            continue

        if not getattr(route.endpoint, _BROWSER_CACHED_ATTR, False):
            continue

        cache_info: dict[str, Any] = {BROWSER_CACHED_OPENAPI_FIELD: True}
        result_version = getattr(route.endpoint, _RESULT_VERSION_ATTR, None)
        if result_version is not None:
            cache_info[RESULT_VERSION_OPENAPI_FIELD] = result_version

        route.openapi_extra = {**(route.openapi_extra or {}), **cache_info}


def set_cache_time(duration: CacheTime, stale_while_revalidate: StaleTime | None = None) -> None:
    """
    Utility function to opt in to caching from within an endpoint at runtime.

    Use this instead of the @cache_time decorator when caching should be conditional
    (e.g. only cache successful responses, not errors or in-progress).

    Args:
        duration: CacheTime enum value
        stale_while_revalidate: Optional StaleTime enum value

    Example:
        async def my_endpoint():
            result = await compute()
            if result.is_success:
                set_cache_time(CacheTime.NORMAL, StaleTime.LONG)
            return result
    """

    stale_while_revalidate_s = stale_while_revalidate.value if stale_while_revalidate is not None else None

    if stale_while_revalidate_s is not None and stale_while_revalidate_s <= 0:
        raise ValueError("stale_while_revalidate_s must be a positive number of seconds")

    _cache_context.set(CacheSettings(max_age_s=duration.value, stale_while_revalidate_s=stale_while_revalidate_s))


class CacheControlMiddleware:
    """
    Adds Cache-Control header to HTTP responses.

    Default: "no-store, private" (no store, more strict than no caching).
    Opt in: Endpoints opt in to caching via @cache_time(CacheTime.X) or @custom_cache_time
            decorator.

    Cache-control strings:

    - `no-store`: do not store response, not in browser memory, disk, proxy or temporary.
    - `no-cache`: can store response but must revalidate with server before using cached response.
    - `max-age`: browser can store response and use cached version for up to max-age seconds without
                 revalidating with server. After max-age expires, browser must revalidate with
                 server before using cached response.
    - `stale-while-revalidate`: when response is stale (after max-age expires), browser can still
                                use cached response while it revalidates with server in background,
                                for up to stale-while-revalidate seconds.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        # Reset context for each request
        _cache_context.set(None)

        async def send_with_cache_header_async(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)

                # Only set cache-control if not already present so we don't overwrite settings done in router
                if headers.get("cache-control") is None:
                    if message["status"] == 200:
                        # Only successful responses may be cached by the browser
                        cache_control_str = self._build_cache_control_header()
                    else:
                        cache_control_str = "no-store, private"
                    headers.append("cache-control", cache_control_str)

                # The response differs depending on whether the client allows warnings (data with warnings
                # or an error), so a cached response must not be reused across the two variants
                if "max-age" in (headers.get("cache-control") or ""):
                    existing_vary = headers.get("vary")
                    if existing_vary is None:
                        headers["vary"] = ALLOW_WARNINGS_REQUEST_HEADER
                    elif ALLOW_WARNINGS_REQUEST_HEADER.lower() not in existing_vary.lower():
                        headers["vary"] = f"{existing_vary}, {ALLOW_WARNINGS_REQUEST_HEADER}"

            await send(message)

        await self.app(scope, receive, send_with_cache_header_async)

    def _build_cache_control_header(self) -> str:
        settings = _cache_context.get()
        if settings is not None and settings.max_age_s > 0:
            cache_control_str = f"max-age={settings.max_age_s}"
            if settings.stale_while_revalidate_s is not None and settings.stale_while_revalidate_s > 0:
                cache_control_str += f", stale-while-revalidate={settings.stale_while_revalidate_s}"
            cache_control_str += ", private"
            return cache_control_str

        # No store by default
        return "no-store, private"
