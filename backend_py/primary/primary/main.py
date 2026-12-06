from contextlib import asynccontextmanager
from typing import AsyncGenerator
import datetime
import logging
import os

from fastapi import FastAPI
from fastapi.responses import ORJSONResponse
from fastapi.routing import APIRoute
from starsessions import SessionMiddleware
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware
from azure.identity.aio import WorkloadIdentityCredential, ClientSecretCredential

from webviz_services.services_config import ServicesConfig, init_services_config
from webviz_services.sumo_access.sumo_fingerprinter import SumoFingerprinterFactory
from webviz_services.utils.httpx_async_client_wrapper import HTTPX_ASYNC_CLIENT_WRAPPER
from webviz_services.utils.task_meta_tracker import TaskMetaTrackerFactory
from webviz_services.platform.azure_credentials import create_azure_credential
from webviz_services.platform.azure_credentials import log_azure_credential_env_var_status
from webviz_services.platform.message_bus import MessageBusSingleton
from webviz_services.utils.dispatch_token_store import DispatchTokenStoreSingleton

from primary.auth.auth_helper import AuthHelper
from primary.auth.enforce_logged_in_middleware import EnforceLoggedInMiddleware
from primary.middleware.add_process_time_to_server_timing_middleware import AddProcessTimeToServerTimingMiddleware
from primary.middleware.cache_control_middleware import CacheControlMiddleware, add_cache_info_to_openapi
from primary.middleware.otel_span_enrichment_middleware import OtelSpanClientAddressEnrichmentMiddleware
from primary.middleware.otel_span_enrichment_middleware import OtelSpanEndUserEnrichmentMiddleware
from primary.middleware.encrypted_redis_session_store import EncryptedRedisSessionStore
from primary.middleware.request_deadline_middleware import RequestDeadlineMiddleware
from primary.middleware.slow_request_monitor import SlowRequestMonitor
from primary.persistence.persistence_stores import PersistenceStoresSingleton
from primary.routers.dev.router import router as dev_router
from primary.routers.explore.router import router as explore_router
from primary.routers.general import router as general_router
from primary.routers.graph.router import router as graph_router
from primary.routers.grid3d.router import router as grid3d_router
from primary.routers.flow_network.router import router as flow_network_router
from primary.routers.flow_data.router import router as flow_data_router
from primary.routers.inplace_volumes.router import router as inplace_volumes_router
from primary.routers.observations.router import router as observations_router
from primary.routers.parameters.router import router as parameters_router
from primary.routers.polygons.router import router as polygons_router
from primary.routers.pvt.router import router as pvt_router
from primary.routers.relperm.router import router as relperm_router
from primary.routers.rft.router import router as rft_router
from primary.routers.seismic.router import router as seismic_router
from primary.routers.surface.router import router as surface_router
from primary.routers.timeseries.router import router as timeseries_router
from primary.routers.vfp.router import router as vfp_router
from primary.routers.well.router import router as well_router
from primary.routers.well_completions.router import router as well_completions_router
from primary.routers.persistence.router import router as persistence_router
from primary.routers.tutorials.router import router as tutorials_router
from primary.routers.internal.router import create_router_for_acquire_access_token
from primary.services.tutorial_media.tutorial_media_signer import TutorialMediaSignerSingleton
from primary.utils.azure_monitor_setup import setup_azure_monitor_telemetry_for_primary
from primary.utils.exception_handlers import configure_service_level_exception_handlers
from primary.utils.exception_handlers import override_default_fastapi_exception_handlers
from primary.utils.logging_setup import ensure_console_log_handler_is_configured, setup_normal_log_levels

from . import config

ensure_console_log_handler_is_configured()
setup_normal_log_levels()

# temporarily set some loggers to DEBUG
# logging.getLogger().setLevel(logging.DEBUG)
logging.getLogger("webviz_services.sumo_access").setLevel(logging.DEBUG)
logging.getLogger("webviz_services.smda_access").setLevel(logging.DEBUG)
logging.getLogger("webviz_services.ssdl_access").setLevel(logging.DEBUG)
logging.getLogger("webviz_services.user_grid3d_service").setLevel(logging.DEBUG)
logging.getLogger("webviz_services.surface_query_service").setLevel(logging.DEBUG)
logging.getLogger("primary.routers.grid3d").setLevel(logging.DEBUG)
logging.getLogger("primary.routers.dev").setLevel(logging.DEBUG)
logging.getLogger("primary.routers.surface").setLevel(logging.DEBUG)
logging.getLogger("primary.persistence").setLevel(logging.DEBUG)
# logging.getLogger("primary.middleware").setLevel(logging.DEBUG)
# logging.getLogger("primary.auth").setLevel(logging.DEBUG)
# logging.getLogger("uvicorn.error").setLevel(logging.DEBUG)
# logging.getLogger("uvicorn.access").setLevel(logging.DEBUG)

LOGGER = logging.getLogger(__name__)

# Do a dump of key AZURE_ env variables that we rely on
log_azure_credential_env_var_status()

services_config = ServicesConfig(
    sumo_env=config.SUMO_ENV,
    smda_subscription_key=config.SMDA_SUBSCRIPTION_KEY,
    enterprise_subscription_key=config.ENTERPRISE_SUBSCRIPTION_KEY,
    surface_query_url=config.SURFACE_QUERY_URL,
    vds_host_address=config.VDS_HOST_ADDRESS,
    redis_cache_url=config.REDIS_CACHE_URL,
)
init_services_config(services_config)


def custom_generate_unique_id(route: APIRoute) -> str:
    return f"{route.name}"


@asynccontextmanager
async def lifespan_handler_async(_fastapi_app: FastAPI) -> AsyncGenerator[None]:
    # The first part of this function, before the yield, will be executed before the FastPI application starts.
    HTTPX_ASYNC_CLIENT_WRAPPER.start()

    # The opt-out for the credential creation here is only meant for special scenarios such as e2e testing.
    azure_credential: WorkloadIdentityCredential | ClientSecretCredential | None = None
    if "WEBVIZ_SKIP_AZURE_CREDENTIAL_CREATION" not in os.environ:
        azure_credential = create_azure_credential()

    if config.COSMOS_DB_EMULATOR_HOST:
        LOGGER.info(
            f"Using Cosmos DB Emulator at {config.COSMOS_DB_EMULATOR_HOST} to initialize PersistenceStoresSingleton"
        )
        PersistenceStoresSingleton.initialize_with_emulator(config.COSMOS_DB_EMULATOR_HOST)
    else:
        LOGGER.info(f"Using Azure credential to initialize PersistenceStoresSingleton with: {config.COSMOS_DB_URL}")
        if azure_credential is None:
            raise RuntimeError("Cannot proceed without an Azure credential.")

        await PersistenceStoresSingleton.initialize_with_credential_async(config.COSMOS_DB_URL, azure_credential)

    if config.SERVICE_BUS_EMULATOR_CONNECTION_STRING:
        LOGGER.info("Initializing MessageBusSingleton using Service Bus emulator")
        MessageBusSingleton.initialize_with_connection_string(config.SERVICE_BUS_EMULATOR_CONNECTION_STRING)
    else:
        LOGGER.info(f"Initializing MessageBusSingleton using Azure credential, {config.SERVICE_BUS_NAMESPACE=}")
        if azure_credential is None:
            raise RuntimeError("Cannot proceed without an Azure credential.")

        await MessageBusSingleton.initialize_with_credential_async(config.SERVICE_BUS_NAMESPACE, azure_credential)

    TaskMetaTrackerFactory.initialize(redis_url=config.REDIS_CACHE_URL)
    SumoFingerprinterFactory.initialize(redis_url=config.REDIS_CACHE_URL)
    DispatchTokenStoreSingleton.initialize(redis_url=config.REDIS_AUTH_STORE_URL)
    if azure_credential is not None:
        TutorialMediaSignerSingleton.initialize(credential=azure_credential)

    # This part, after the yield, will be executed after the application has finished.
    yield

    await MessageBusSingleton.shutdown_async()
    await PersistenceStoresSingleton.shutdown_async()
    await TutorialMediaSignerSingleton.shutdown_async()

    if azure_credential is not None:
        await azure_credential.close()

    await HTTPX_ASYNC_CLIENT_WRAPPER.stop_async()


# Note that if WEBVIZ_SKIP_LIFESPAN_GENERATE_API_ONLY is set to true,
# we skip the actual initialization of the FastAPI app and just set lifespan_handler_async to None.
# This allows us to import this module and access the app object without running the lifespan handler,
# which may be desirable in certain contexts such as API code generation.
if "WEBVIZ_SKIP_LIFESPAN_GENERATE_API_ONLY" in os.environ:
    lifespan_handler_async = None  # type: ignore[assignment]

app = FastAPI(
    generate_unique_id_function=custom_generate_unique_id,
    root_path="/api",
    default_response_class=ORJSONResponse,
    lifespan=lifespan_handler_async,
)

# Will setup telemetry when running in Radix, and when running locally if APPLICATIONINSIGHTS_CONNECTION_STRING env variable is set.
setup_azure_monitor_telemetry_for_primary(app)


# The tags we add here will determine the name of the frontend api service for our endpoints as well as
# providing some grouping when viewing the openapi documentation.
app.include_router(explore_router, tags=["explore"])
app.include_router(timeseries_router, prefix="/timeseries", tags=["timeseries"])
app.include_router(inplace_volumes_router, prefix="/inplace_volumes", tags=["inplace_volumes"])
app.include_router(surface_router, prefix="/surface", tags=["surface"])
app.include_router(parameters_router, prefix="/parameters", tags=["parameters"])
app.include_router(grid3d_router, prefix="/grid3d", tags=["grid3d"])
app.include_router(flow_network_router, prefix="/flow_network", tags=["flow_network"])
app.include_router(flow_data_router, prefix="/flow_data", tags=["flow_data"])
app.include_router(pvt_router, prefix="/pvt", tags=["pvt"])
app.include_router(well_completions_router, prefix="/well_completions", tags=["well_completions"])
app.include_router(well_router, prefix="/well", tags=["well"])
app.include_router(seismic_router, prefix="/seismic", tags=["seismic"])
app.include_router(polygons_router, prefix="/polygons", tags=["polygons"])
app.include_router(graph_router, prefix="/graph", tags=["graph"])
app.include_router(observations_router, prefix="/observations", tags=["observations"])
app.include_router(relperm_router, prefix="/relperm", tags=["relperm"])
app.include_router(rft_router, prefix="/rft", tags=["rft"])
app.include_router(vfp_router, prefix="/vfp", tags=["vfp"])
app.include_router(dev_router, prefix="/dev", tags=["dev"], include_in_schema=False)
app.include_router(persistence_router, prefix="/persistence", tags=["persistence"])
app.include_router(tutorials_router, prefix="/tutorials", tags=["tutorials"])

auth_helper = AuthHelper()
app.include_router(auth_helper.router)
app.include_router(general_router)

# Must run after all routers are included
add_cache_info_to_openapi(app)

configure_service_level_exception_handlers(app)
override_default_fastapi_exception_handlers(app)


# Note that FastAPI/Starlette middleware is executed in reverse order of addition:
#  Last added -> runs first (outermost) on request
#  First added -> runs last (innermost) on request

# This middleware instance approximately measures execution time of the route handler itself
app.add_middleware(AddProcessTimeToServerTimingMiddleware, metric_name="total-exec-route")

# Enrich telemetry spans with end user information (must run after the EnforceLoggedInMiddleware to have access to the user info)
if config.PSEUDONYM_HMAC_KEY is not None:
    LOGGER.info("Adding OtelSpanEndUserEnrichmentMiddleware to enrich telemetry spans with end user information")
    app.add_middleware(OtelSpanEndUserEnrichmentMiddleware, hmac_secret_key=config.PSEUDONYM_HMAC_KEY)

# Add our custom middleware to enforce that user is logged in
unprotected_paths = ["/logout", "/alive", "/openapi.json", "/internal/acquire_access_token"]
app.add_middleware(EnforceLoggedInMiddleware, unprotected_paths=unprotected_paths)

# SessionMiddleware defaults to lifetime=0, creating a browser-session cookie without a fixed expiry.
# With lifetime=0, gc_ttl specifies the Redis session key's idle timeout in seconds.
# Each session save resets it to 24 hours, but reading alone does not. Redis deletes the key when it expires.
encrypted_session_store = EncryptedRedisSessionStore(
    fernet_key=config.SESSION_STORE_FERNET_KEY,
    redis_url=config.REDIS_AUTH_STORE_URL,
    prefix=config.AUTH_SESSION_STORE_PREFIX,
    gc_ttl=24 * 3600,
)
app.add_middleware(SessionMiddleware, store=encrypted_session_store)

# Add router for our internal API endpoints
# Note that nginx is configured to never proxy to these internal endpoints mounted under "/internal"
internal_router = create_router_for_acquire_access_token(encrypted_session_store)
app.include_router(internal_router, prefix="/internal", tags=["internal"], include_in_schema=False)

# Enrich telemetry spans with client address information (must run after ProxyHeadersMiddleware)
app.add_middleware(OtelSpanClientAddressEnrichmentMiddleware)

# As of mypy 1.16 and Starlette 47, the ProxyHeadersMiddleware gives an incorrect type error here
app.add_middleware(ProxyHeadersMiddleware, trusted_hosts="*")  # type: ignore[arg-type]

app.add_middleware(CacheControlMiddleware)

# The slow request monitor is for diagnostics and will trigger logging of the state of
# the HTTPX connection pool when requests exceed the specified threshold
slow_req_monitor = SlowRequestMonitor(
    lambda: HTTPX_ASYNC_CLIENT_WRAPPER.client, slow_request_threshold_s=60, logging_interval_s=15
)

# The deadline middleware will cancel HTTP request processing if it exceeds the specified deadline.
# These excluded paths rely on the grid3d user service which may have long processing times when provisioning
# the backing Radix job. To be consistent with previous behavior, we exclude these paths from the request deadline
# enforcement until the provisioning of the backing Radix job is optimized.
exclude_paths = [
    "/grid3d/grid_surface",
    "/grid3d/grid_parameter",
    "/grid3d/grid_parameter_time_diff",
    "/grid3d/get_polyline_intersection",
    "/grid3d/get_polyline_intersection_time_diff",
]

# The deadline here must be aligned with the timeout in nginx, which is currently 130s
# Set it slightly shorter (10s) than the nginx timeout to ensure the middleware triggers before nginx does.
app.add_middleware(
    RequestDeadlineMiddleware, deadline_s=120, exclude_paths=exclude_paths, slow_req_monitor=slow_req_monitor
)

# This middleware instance measures execution time of the endpoints, including the cost of other middleware
app.add_middleware(AddProcessTimeToServerTimingMiddleware, metric_name="total")


@app.get("/")
async def root() -> str:
    return f"Primary backend is alive at this time: {datetime.datetime.now()}"
