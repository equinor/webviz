from __future__ import annotations
import json
import logging
import os
import time
from html import escape
from textwrap import dedent
from typing import Callable, Literal, Optional, TypeAlias, get_args
from pathlib import Path

import msal
import starsessions
from fastapi import APIRouter, Request, Response
from fastapi.responses import HTMLResponse, PlainTextResponse, RedirectResponse
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, ValidationError

from webviz_core_utils.perf_metrics import PerfMetrics
from webviz_core_utils.radix_utils import is_running_on_radix_platform
from webviz_services.utils.authenticated_user import AuthenticatedUser

from primary.middleware.encrypted_redis_session_store import EncryptedRedisSessionStore
from primary import config

from .redirect_validation import is_safe_redirect_target

LOGGER = logging.getLogger(__name__)

# Alias for the literal that lists the resource names we use
_ResourceName: TypeAlias = Literal["graph", "sumo", "smda", "ssdl", "pdm"]


class TokenEntry(BaseModel):
    token: str
    expires_at: int  # Unix timestamp, seconds since epoch UTC


class _UserAuthInfo(BaseModel):
    user_id: str
    user_name: str
    user_identity_expires_at: int  # Unix timestamp when the user identity above (extracted from ID token) expires
    access_tokens: dict[_ResourceName, TokenEntry]
    earliest_expiry_time: int  # Earliest expiry time for the user info and of all tokens

    @classmethod
    def from_id_token_claims(cls, id_token_claims_dict: dict[str, str]) -> _UserAuthInfo | None:
        try:
            # We use the 'oid' value here so that we tie persisted user items (such as sessions) to the profile.
            # This does mean we need the 'profile' scope, but that should be injected by msal by default anyways

            # See this page for info about available tokens:
            # https://learn.microsoft.com/en-us/azure/active-directory/develop/id-tokens
            # https://learn.microsoft.com/en-us/entra/identity-platform/id-token-claims-reference

            user_id = id_token_claims_dict["oid"]
            user_name = id_token_claims_dict["preferred_username"]
            id_token_expiry_time = int(id_token_claims_dict["exp"])
        except (ValueError, KeyError, TypeError) as exc:
            LOGGER.error(f"Missing or invalid required claims in MSAL ID token: {repr(exc)}")
            return None

        new_auth_info = _UserAuthInfo(
            user_id=user_id,
            user_name=user_name,
            user_identity_expires_at=id_token_expiry_time,
            access_tokens={},
            earliest_expiry_time=id_token_expiry_time,
        )

        return new_auth_info

    def calc_earliest_expiry_time(self) -> None:
        min_expiry_time = self.user_identity_expires_at
        for token_entry in self.access_tokens.values():
            min_expiry_time = min(min_expiry_time, token_entry.expires_at)

        self.earliest_expiry_time = max(min_expiry_time, 0)

    def to_authenticated_user(self) -> AuthenticatedUser:
        graph_token_entry = self.access_tokens.get("graph")
        sumo_token_entry = self.access_tokens.get("sumo")
        smda_token_entry = self.access_tokens.get("smda")
        ssdl_token_entry = self.access_tokens.get("ssdl")
        pdm_token_entry = self.access_tokens.get("pdm")

        authenticated_user_obj = AuthenticatedUser(
            user_id=self.user_id,
            username=self.user_name,
            access_tokens={
                "graph_access_token": graph_token_entry.token if graph_token_entry else None,
                "sumo_access_token": sumo_token_entry.token if sumo_token_entry else None,
                "smda_access_token": smda_token_entry.token if smda_token_entry else None,
                "ssdl_access_token": ssdl_token_entry.token if ssdl_token_entry else None,
                "pdm_access_token": pdm_token_entry.token if pdm_token_entry else None,
            },
        )

        return authenticated_user_obj


class AuthHelper:
    def __init__(self) -> None:
        self.router = APIRouter()
        self.router.add_api_route(path="/login", endpoint=self._login_route, methods=["GET"])
        self.router.add_api_route(path="/auth-callback", endpoint=self._authorized_callback_route, methods=["GET"])

    # pylint: disable-next=async-suffix
    async def _login_route(self, request: Request, redirect_target_after_login: Optional[str] = None) -> Response:
        if redirect_target_after_login is not None:
            if not is_safe_redirect_target(redirect_target_after_login):
                LOGGER.warning("Rejected unsafe post-login redirect path")
                return _make_html_err_resp("Invalid post-login redirect specified.", 400)

        await starsessions.load_session(request)
        request.session.clear()

        all_scopes_list = config.GRAPH_SCOPES.copy()

        if "CODESPACE_NAME" in os.environ:
            # Developer is using GitHub codespace, so we use the GitHub codespace port forward URL
            redirect_uri = f"https://{os.environ['CODESPACE_NAME']}-8080.app.github.dev/api/auth-callback"
            print(f"You are using GitHub codespace. Remember to allow app registration redirect URI {redirect_uri}")
        else:
            redirect_uri = str(request.url_for("_authorized_callback_route"))

        cca = _create_msal_confidential_client_app(token_cache=None)
        flow_dict = cca.initiate_auth_code_flow(scopes=all_scopes_list, redirect_uri=redirect_uri)

        # Store the auth code flow dict in the session for later use during the auth callback
        request.session["flow"] = flow_dict

        # If a final redirect url was specified, store it in the session so we can redirect from the auth callback.
        if redirect_target_after_login is not None:
            request.session["redirect_target_after_login"] = redirect_target_after_login

        return RedirectResponse(flow_dict["auth_uri"])

    # pylint: disable-next=async-suffix, too-many-return-statements
    async def _authorized_callback_route(self, request: Request) -> Response:
        await starsessions.load_session(request)

        # Convert the query params since MSAL expects a plain dict, not Starlette's QueryParams
        auth_response_dict = dict(request.query_params)

        # Retrieve the auth code flow dict from the session so we can use it to redeem the authorization code
        flow_dict = request.session.get("flow")
        if not isinstance(flow_dict, dict):
            LOGGER.error("Login flow not found in session")
            return _make_html_err_resp("No login in progress. Please log in again.", 400)

        # If the state parameter in the auth response does not match the one in the auth code flow dict, it could
        # indicate a CSRF attack or a simultaneous login attempt. Note that the test here is mainly to notify the user
        # and is not critical since the token acquisition below will fail if the state does not match.
        if auth_response_dict.get("state") != flow_dict.get("state"):
            LOGGER.error("Login response state value did not match the stored flow state value")
            return _make_html_err_resp("Login could not be verified. Close other login tabs and try again.", 400)

        try:
            # Use a fresh token cache so this login doesn't reuse tokens from a previous session/account.
            new_token_cache = msal.SerializableTokenCache()
            cca = _create_msal_confidential_client_app(new_token_cache)

            # Ref msal.PublicClientApplication.acquire_token_by_auth_code_flow() docs, we can only get an access token
            # for ONE resource when redeeming the authorization code. Therefore, we simply get an access token for the
            # graph resource here, and leave the retrieval of access tokens for the other resources (and scopes) for later.
            token_dict = cca.acquire_token_by_auth_code_flow(
                auth_code_flow=flow_dict,
                auth_response=auth_response_dict,
                scopes=config.GRAPH_SCOPES,
            )

            if "error" in token_dict:
                error = token_dict.get("error")
                error_description = token_dict.get("error_description")
                LOGGER.error(f"Microsoft Entra sign-in failed ({error=}, {error_description=})")
                return _make_html_err_resp(f"Microsoft Entra sign-in failed. Please try again. ({error})", 400)

        except ValueError as exc:
            LOGGER.error(f"Error processing auth response: {repr(exc)}")
            return _make_html_err_resp("Invalid login response. Please try again.", 400)

        # Builds a fresh _UserAuthInfo object from the sign-in result dictionary and by trying to get access
        # tokens for all our wanted resources.
        new_user_auth_info = _build_initial_user_auth_info_from_result(cca, token_dict)
        if not new_user_auth_info:
            LOGGER.error("Failed to build initial user auth info from sign-in result")
            return _make_html_err_resp("Could not get user details to complete sign-in. Please try again.", 500)

        # Check that a Sumo access token was acquired, and report an error if not.
        # No point in having a logged in user, but without Sumo access.
        if not new_user_auth_info.access_tokens.get("sumo"):
            LOGGER.error("Failed to acquire Sumo access token")
            return _make_html_err_resp("Sign-in verified, but could not get Sumo access token. Please try again.", 500)

        # Rotate the session ID after authentication to prevent a known pre-login ID from becoming authenticated.
        # SessionMiddleware sends the new ID in the response cookie.
        starsessions.regenerate_session_id(request)

        _save_token_cache_in_session(request, new_token_cache)
        _save_user_auth_info_in_session(request, new_user_auth_info)

        # Clear (by popping) the auth flow and target URL from the session after handling login
        request.session.pop("flow", None)

        redirect_target_after_login = request.session.pop("redirect_target_after_login", None)
        if redirect_target_after_login is not None:
            return RedirectResponse(redirect_target_after_login)

        # Consider redirecting to a default page or showing a more user-friendly message after login
        return PlainTextResponse("Login OK")

    @staticmethod
    def get_authenticated_user(request_with_session: Request) -> Optional[AuthenticatedUser]:
        perf_metrics = PerfMetrics()

        # We may already have created and stored the AuthenticatedUser object in the request's state
        # one a previous call to this function. If so, we can just return it.
        try:
            maybe_authenticated_user_obj = request_with_session.state.authenticated_user_obj
            if maybe_authenticated_user_obj and isinstance(maybe_authenticated_user_obj, AuthenticatedUser):
                LOGGER.debug("get_authenticated_user() found cached AuthenticatedUser object in request's state")
                return maybe_authenticated_user_obj
        except:  # nosec # pylint: disable=bare-except
            pass

        if not starsessions.is_loaded(request_with_session):
            raise ValueError("Session data has not been loaded for this request")

        user_auth_info_from_session: _UserAuthInfo | None = _load_user_auth_info_from_session(request_with_session)
        perf_metrics.record_lap("load-user-auth-info")
        if user_auth_info_from_session:
            first_item_expires_in = user_auth_info_from_session.earliest_expiry_time - time.time()
            if first_item_expires_in >= 5 * 60:
                authenticated_user = user_auth_info_from_session.to_authenticated_user()

                # Store/cache the AuthenticatedUser object in the request's state
                request_with_session.state.authenticated_user_obj = authenticated_user

                LOGGER.debug(
                    f"get_authenticated_user() got user auth info (valid for {first_item_expires_in:.0f}s) from session in: {perf_metrics.to_string()}"
                )
                return authenticated_user

        # We can't find a valid user auth info object in the session store, so we need to create/refresh it
        token_cache = _load_token_cache_from_session(request_with_session)
        if not token_cache:
            return None
        perf_metrics.record_lap("load-token-cache")

        cca = _create_msal_confidential_client_app(token_cache)
        perf_metrics.record_lap("create-cca")

        new_user_auth_info: _UserAuthInfo | None = _acquire_refreshed_identity_and_tokens(
            cca, user_auth_info_from_session
        )
        if not new_user_auth_info:
            return None
        perf_metrics.record_lap("refresh-user-auth-info")

        _save_user_auth_info_in_session(request_with_session, new_user_auth_info)
        perf_metrics.record_lap("save-user-auth-info")

        _save_token_cache_in_session(request_with_session, token_cache)
        perf_metrics.record_lap("save-token-cache")

        authenticated_user = new_user_auth_info.to_authenticated_user()

        # Attach the newly created AuthenticatedUser object to the request's state so that we can avoid going to the
        # session store if this function is called multiple times during the processing of a single request.
        request_with_session.state.authenticated_user_obj = authenticated_user

        LOGGER.debug(f"get_authenticated_user() create/refresh took: {perf_metrics.to_string()}")

        return authenticated_user


def _acquire_access_token_for_resource(
    cca: msal.ConfidentialClientApplication, resource_name: _ResourceName, account: dict, force_refresh: bool = False
) -> TokenEntry | None:
    scopes_list: list[str] | None = None
    if resource_name == "graph":
        scopes_list = config.GRAPH_SCOPES
    else:
        scopes_list = config.RESOURCE_SCOPES_DICT.get(resource_name)

    if not scopes_list:
        return None

    # Earlier we used acquire_token_silent() here, but it doesn't give any feedback on why a call failed,
    # so we switched to acquire_token_silent_with_error() instead and log errors.
    token_dict = cca.acquire_token_silent_with_error(scopes=scopes_list, account=account, force_refresh=force_refresh)
    if token_dict is None:
        LOGGER.error(f"MSAL returned no result for silent token acquisition ({resource_name=}, {scopes_list=})")
        return None

    if "error" in token_dict:
        LOGGER.error(
            f"MSAL returned error for silent token acquisition ({resource_name=}, {scopes_list=}), error: {token_dict['error']}, error_description: {token_dict.get('error_description')}"
        )
        return None

    # We expect the dict to contain both a valid access token and its remaining lifetime in seconds (expires_in)
    try:
        access_token = token_dict["access_token"]
        expires_in = int(token_dict["expires_in"])
    except (ValueError, KeyError, TypeError) as exc:
        LOGGER.error(f"Error extracting access token and lifetime ({resource_name=}, {scopes_list=}) {repr(exc)}")
        return None

    # Approximate the expiration time of the access token (yielding a Unix timestamp, seconds since epoch UTC)
    approx_expires_at = int(time.time()) + expires_in

    return TokenEntry(token=access_token, expires_at=approx_expires_at)


def _build_initial_user_auth_info_from_result(
    cca: msal.ConfidentialClientApplication, sign_in_result_dict: dict
) -> _UserAuthInfo | None:
    """
    Build an initial _UserAuthInfo instance from the sign-in result that is returned from the authentication flow.

    The assumption is that the sign-in result contains valid ID token claims under the "id_token_claims" key,
    and that the MSAL token cache can be used to acquire access tokens for all required resource scopes.
    It is also assumed that the sign_in_result_dict has already been checked for errors.
    """
    # Do some assertions before proceeding; these should already be done by the caller:
    #  * It must be dict-like and not empty
    #  * It must not contain any error
    if not isinstance(sign_in_result_dict, dict):
        LOGGER.error("Violation of precondition: Sign-in result is not a dict")
        return None
    if "error" in sign_in_result_dict:
        LOGGER.error(f"Violation of precondition: Sign-in result contains error: {sign_in_result_dict['error']}")
        return None

    # We avoid forcing a full ID-token refresh by using the claims from the result already in hand.
    # From these id token claims we create an initial _UserAuthInfo and then we loop over all the required
    # resources and try and get access tokens for them
    id_token_claims_dict = sign_in_result_dict.get("id_token_claims")
    if not id_token_claims_dict:
        LOGGER.error("Sign-in result did not include ID token claims")
        return None

    new_user_auth_info = _UserAuthInfo.from_id_token_claims(id_token_claims_dict)
    if not new_user_auth_info:
        LOGGER.error("Failed to create initial user auth info from ID token claims")
        return None

    account_list = cca.get_accounts()
    account = account_list[0] if account_list else None
    if not account:
        # This should not happen; there should be at least one account in the cache after a successful sign-in.
        LOGGER.error("No accounts found in MSAL token cache")
        return None

    # Iterate over the resource names and get the access tokens for each of them
    resource_name: _ResourceName
    for resource_name in get_args(_ResourceName):
        token_entry = _acquire_access_token_for_resource(cca, resource_name, account)
        if token_entry:
            new_user_auth_info.access_tokens[resource_name] = token_entry

    new_user_auth_info.calc_earliest_expiry_time()

    return new_user_auth_info


def _acquire_refreshed_identity_and_tokens(
    cca: msal.ConfidentialClientApplication, curr_auth_info: _UserAuthInfo | None
) -> _UserAuthInfo | None:
    """
    This function will return up to date information on the user's identity as well as valid access tokens.

    The existing auth info is passed in so that we can determine if it is necessary to request a new ID token to validate the
    user's identity. We could do the same for the access tokens, but here the msal token cache does the heavy lifting for us,
    so it is probably easier just to acquire them all.
    """
    perf_metrics = PerfMetrics()

    account_list = cca.get_accounts()
    if not account_list:
        # The session may outlive its MSAL account entries; treat this as an unauthenticated state.
        LOGGER.debug("No accounts found in MSAL token cache")
        return None
    account = account_list[0]
    perf_metrics.record_lap("get-accounts")

    # It seems we cannot get a new ID token in the same way can an access token.
    # There is no direct way of asking for an ID token, but we will get a new ID token each time we get a new access
    # token for the graph scopes (or any other scopes that include the "openid" scope.) Therefore we will force a
    # refresh on the graph scopes to get a new ID token. This means we don't get the benefit of the msal token cache,
    # so we try and avoid forcing a refresh of the ID token unless it is getting close to expiring.
    # Similar to msal we will consider it expired if it expires is less than 5 minutes.
    new_auth_info: _UserAuthInfo | None
    time_now = time.time()
    identity_expires_in = curr_auth_info.user_identity_expires_at - time_now if curr_auth_info else 0
    if curr_auth_info and identity_expires_in >= 5 * 60:
        # Still more than 5 minutes left on the ID token, so we can just re-use the values from the current auth info
        new_auth_info = _UserAuthInfo(
            user_id=curr_auth_info.user_id,
            user_name=curr_auth_info.user_name,
            user_identity_expires_at=curr_auth_info.user_identity_expires_at,
            access_tokens={},
            earliest_expiry_time=0,
        )
    else:
        token_dict = cca.acquire_token_silent_with_error(
            scopes=config.GRAPH_SCOPES, account=account, force_refresh=True
        )
        if token_dict is None:
            LOGGER.error("No token found in cache when acquiring token silently for graph scopes")
            return None

        if "error" in token_dict:
            LOGGER.error(
                f"Error acquiring token silently for graph scopes, error: {token_dict['error']}, error_description: {token_dict.get('error_description')}"
            )
            return None

        # We ignore the actual ID token, but what we want is the decoded claims that MSAL returns
        id_token_claims_dict = token_dict.get("id_token_claims")
        if not id_token_claims_dict:
            LOGGER.error("No ID token claims were available in the authentication result")
            return None

        new_auth_info = _UserAuthInfo.from_id_token_claims(id_token_claims_dict)
        if not new_auth_info:
            LOGGER.error("Failed to create auth info from ID token claims")
            return None

        perf_metrics.record_lap("get-id-token")

    # Iterate over the resource names and get the access tokens for each of them
    resource_name: _ResourceName
    for resource_name in get_args(_ResourceName):
        token_entry = _acquire_access_token_for_resource(cca, resource_name, account)
        if token_entry:
            new_auth_info.access_tokens[resource_name] = token_entry

    # Determine the earliest expiry time of all the tokens and the identity and store it so we can use it to
    # easily check if any of the items in the _UserAuthInfo object needs to be refreshed/updated
    new_auth_info.calc_earliest_expiry_time()

    perf_metrics.record_lap("get-access_tokens")

    LOGGER.debug(f"_acquire_refreshed_identity_and_tokens() took: {perf_metrics.to_string()}")

    return new_auth_info


def _create_msal_confidential_client_app(token_cache: msal.TokenCache | None) -> msal.ConfidentialClientApplication:
    tenant_id = os.environ["AZURE_TENANT_ID"]
    client_id = os.environ["AZURE_CLIENT_ID"]
    authority = f"https://login.microsoftonline.com/{tenant_id}"

    is_on_radix_platform = is_running_on_radix_platform()

    # Select how MSAL should prove the app's identity (the "client credential"):
    # * On Radix we use workload identity federation. There is no client secret; instead the app authenticates with a
    #   short-lived federated token presented as a client assertion. We pass _get_client_assertion as a callable so MSAL
    #   invokes it each time it needs the assertion, ensuring the rotated token file is always re-read.
    # * Locally (dev/docker-compose) we authenticate with a plain client secret from AZURE_CLIENT_SECRET.
    client_credential_to_use: str | dict[str, Callable]
    if is_on_radix_platform:
        client_credential_to_use = {"client_assertion": _get_client_assertion}
    else:
        client_credential_to_use = os.environ["AZURE_CLIENT_SECRET"]

    return msal.ConfidentialClientApplication(
        client_id=client_id,
        client_credential=client_credential_to_use,
        authority=authority,
        token_cache=token_cache,
        instance_discovery=False,
    )


def _get_client_assertion() -> str:
    """
    Read and return the workload identity federated token used as the MSAL client assertion on Radix.
    """
    token_file_path = os.environ.get("AZURE_FEDERATED_TOKEN_FILE")
    if not token_file_path:
        raise RuntimeError("Cannot get client assertion: environment variable AZURE_FEDERATED_TOKEN_FILE not set.")

    try:
        assertion = Path(token_file_path).read_text(encoding="utf-8").strip()
    except OSError as exc:
        raise RuntimeError(f"Cannot get client assertion: failed to read token file '{token_file_path}'") from exc

    if not assertion:
        raise RuntimeError(f"Cannot get client assertion: federated token file '{token_file_path}' is empty")

    return assertion


def _load_user_auth_info_from_session(request_with_session: Request) -> _UserAuthInfo | None:
    serialized_user_auth_info = request_with_session.session.get("user_auth_info")
    if not serialized_user_auth_info:
        return None

    try:
        user_auth_info = _UserAuthInfo.model_validate_json(serialized_user_auth_info)
    except ValidationError as _exc:
        return None

    return user_auth_info


def _save_user_auth_info_in_session(request_with_session: Request, user_auth_info: _UserAuthInfo) -> None:
    request_with_session.session["user_auth_info"] = user_auth_info.model_dump_json()


def _load_token_cache_from_session(request_with_session: Request) -> msal.SerializableTokenCache | None:
    """
    Load and return the token cache from the user's session if it exists, otherwise return None.
    This function will no longer create and return a new token cache if one does not exist.
    """
    serialized_token_cache = request_with_session.session.get("token_cache")
    if not serialized_token_cache:
        return None

    token_cache = msal.SerializableTokenCache()
    token_cache.deserialize(serialized_token_cache)

    return token_cache


def _save_token_cache_in_session(request_with_session: Request, token_cache: msal.SerializableTokenCache) -> None:
    if token_cache.has_state_changed:
        request_with_session.session["token_cache"] = token_cache.serialize()


async def get_sumo_access_token_for_session_id_async(
    session_id: str, session_store: EncryptedRedisSessionStore
) -> TokenEntry | None:
    """
    Acquire a SUMO access token using the MSAL cache from the specified user session.

    The caller must validate the dispatch token and authorize access to the session.
    Returns a TokenEntry, or None if the session or token is unavailable.

    Any changes to the MSAL cache are intentionally not written back to the session store.
    This is not optimal from a performance perspective, as it may result in unnecessary token acquisitions,
    but it avoids race conditions and potential inconsistencies with the session store.
    """
    session_dict = await _read_session_dict_by_id_async(session_id, session_store)
    if session_dict is None:
        LOGGER.error("get_sumo_access_token_for_session_id() - Cannot acquire token without session data")
        return None

    serialized_token_cache: str | None = session_dict.get("token_cache")
    if not isinstance(serialized_token_cache, str) or not serialized_token_cache:
        LOGGER.error("get_sumo_access_token_for_session_id() - No token cache in session data")
        return None

    token_cache = msal.SerializableTokenCache()
    token_cache.deserialize(serialized_token_cache)

    # We may want to expose this as a configurable parameter in the future, but for now go for 20min
    wanted_validity_s = 20 * 60

    # The process of acquiring an access token via MSAL is currently synchronous, so run it in
    # thread pool to avoid blocking the event loop.
    token_entry: TokenEntry | None = await run_in_threadpool(
        _acquire_token_with_validity, token_cache, "sumo", wanted_validity_s
    )

    return token_entry


async def _read_session_dict_by_id_async(session_id: str, session_store: EncryptedRedisSessionStore) -> dict | None:
    """
    Reads and returns the session dictionary for the given session ID directly from the session store.
    Returns None if the session is missing, expired, failed to decrypt, or is not a valid JSON object.
    """
    # Reads and decrypts the raw session data. Empty data can mean it is missing, has expired, or failed to decrypt.
    raw_session_data = await session_store.read(session_id=session_id, lifetime=0)
    if not raw_session_data:
        LOGGER.error("_read_session_dict_by_id_async() - Session data missing, expired, or failed to decrypt")
        return None

    try:
        session_dict = json.loads(raw_session_data)
    except (json.JSONDecodeError, UnicodeDecodeError):
        LOGGER.error("_read_session_dict_by_id_async() - Failed to deserialize session data")
        return None

    if not isinstance(session_dict, dict):
        LOGGER.error("_read_session_dict_by_id_async() - Session data is not a JSON object")
        return None

    return session_dict


def _acquire_token_with_validity(
    token_cache: msal.TokenCache, resource_name: _ResourceName, wanted_validity_s: int
) -> TokenEntry | None:
    """
    This method attempts to acquire a Sumo access token using the provided MSAL token cache, trying to ensure that the
    token meets the desired validity period specified by wanted_validity_s. If the token from the cache does not
    satisfy this requirement, the method will attempt to force a refresh to obtain a new token.

    Note that the requested validity period is a "soft" requirement: the method will try to obtain a token that meets
    it, but if it does not succeed, the method will still return the best token it could acquire.
    """
    perf_metrics = PerfMetrics()

    cca = _create_msal_confidential_client_app(token_cache)
    perf_metrics.record_lap("create-cca")

    account_list = cca.get_accounts()
    account = account_list[0] if account_list else None
    if not account:
        LOGGER.error("_acquire_token_with_validity() - No accounts found in MSAL token cache")
        return None

    token: TokenEntry | None = _acquire_access_token_for_resource(cca, resource_name, account, force_refresh=False)
    if not token:
        LOGGER.error(f"_acquire_token_with_validity() - Failed to acquire token for '{resource_name}'")
        return None

    perf_metrics.record_lap("acquire")

    # Check if the acquired token meets the target minimum validity requirement
    # If it doesn't, try to force a refresh
    if wanted_validity_s > 0 and token.expires_at <= time.time() + wanted_validity_s:
        LOGGER.debug(
            f"_acquire_token_with_validity() - Token for '{resource_name}' does not meet wanted validity ({wanted_validity_s}s), trying force refresh"
        )
        forced_token_entry = _acquire_access_token_for_resource(cca, resource_name, account, force_refresh=True)
        perf_metrics.record_lap("acquire-force")
        if forced_token_entry:
            token = forced_token_entry
        else:
            LOGGER.warning(
                f"_acquire_token_with_validity() - Force refresh failed for '{resource_name}', using the initial token"
            )

        if token.expires_at <= time.time() + wanted_validity_s:
            LOGGER.warning(
                f"_acquire_token_with_validity() - Got token for '{resource_name}', but it does not meet wanted validity ({wanted_validity_s}s)"
            )

    LOGGER.debug(f"_acquire_token_with_validity() - Got token for '{resource_name}' in: {perf_metrics.to_string()}")

    return token


def _make_html_err_resp(message: str, status_code: int) -> HTMLResponse:
    """
    Generate a simple HTML response displaying an error message for the user.
    It also provides a link for the user to attempt signing in again.
    """
    escaped_message = escape(message)
    content_str = dedent(f"""\
        <!doctype html>
        <html lang="en">
        <head>
            <meta charset="utf-8">
            <title>Webviz sign-in problem</title>
        </head>
        <body>
            <h1>Webviz was unable to complete sign-in</h1>
            <p>{escaped_message}</p>
            <p><a href="/api/login?redirect_target_after_login=/">Sign in again</a></p>
        </body>
        </html>
    """)

    return HTMLResponse(content=content_str, status_code=status_code)
