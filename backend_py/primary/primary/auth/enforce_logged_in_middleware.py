import logging
from typing import List

import starsessions
from fastapi import Request
from fastapi.responses import PlainTextResponse
from starlette.types import ASGIApp, Receive, Scope, Send
from webviz_core_utils.perf_metrics import PerfMetrics

from .auth_helper import AuthHelper

LOGGER = logging.getLogger(__name__)


class EnforceLoggedInMiddleware:
    """
    Pure ASGI middleware to enforce that the user is logged in

    By default, all paths except `/login` and `/auth-callback` are protected.

    Additional paths can be left unprotected by specifying them in `unprotected_paths`

    All protected paths will return status code 401 if user is not logged in
    """

    def __init__(
        self,
        app: ASGIApp,
        unprotected_paths: List[str] | None = None,
    ):
        self._app = app
        self._unprotected_paths = unprotected_paths or []

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self._app(scope, receive, send)

        perf_metrics = PerfMetrics()

        path_to_check = scope.get("path", "")
        root_path = scope.get("root_path", "")
        if root_path:
            path_to_check = path_to_check.replace(root_path, "")

        path_is_protected = True
        if path_to_check in ["/login", "/auth-callback"] + self._unprotected_paths:
            path_is_protected = False

        if path_is_protected:
            request = Request(scope, receive)

            await starsessions.load_session(request)
            perf_metrics.record_lap("load-session")

            authenticated_user = AuthHelper.get_authenticated_user(request)
            perf_metrics.record_lap("get-auth-user")

            is_logged_in = authenticated_user is not None

            LOGGER.debug(
                f"EnforceLoggedInMiddleware for protected path ({path_to_check=}, {is_logged_in=}) took: {perf_metrics.to_string()}"
            )

            if not is_logged_in:
                LOGGER.debug("EnforceLoggedInMiddleware - user is not authorized yet")
                text_response = PlainTextResponse("Not authorized yet, must log in", 401)
                await text_response(scope, receive, send)
                return None

        else:
            LOGGER.debug(
                f"EnforceLoggedInMiddleware for UNPROTECTED path ({path_to_check=}) took: {perf_metrics.to_string()}"
            )

        return await self._app(scope, receive, send)
