import asyncio
import logging
import signal
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

import httpx
from azure.servicebus.aio import ServiceBusClient, ServiceBusReceiver, AutoLockRenewer
from azure.servicebus import ServiceBusReceivedMessage
from azure.servicebus.exceptions import ServiceBusError
from azure.monitor.opentelemetry import configure_azure_monitor
from opentelemetry.sdk.resources import Resource

from webviz_core_utils.radix_utils import is_running_on_radix_platform
from webviz_core_utils.azure_monitor_destination import AzureMonitorDestination
from webviz_core_utils.service_bus_destination import ensure_fq_sb_namespace
from webviz_services.platform.azure_credentials import log_azure_credential_env_var_status, create_azure_credential
from webviz_services.services_config import ServicesConfig, init_services_config
from webviz_services.utils.httpx_async_client_wrapper import HTTPX_ASYNC_CLIENT_WRAPPER
from webviz_services.utils.data_encryption import DataEncryption
from webviz_services.utils.task_meta_tracker import TaskMetaTrackerFactory

from .process_message import process_message_async
from .worker_config import WorkerConfig, load_worker_config_from_env
from .task_services import TaskServices

from .utils.sumo_access_token_fetcher import SumoAccessTokenFetcher
from .utils.abort_signal import AbortSignal
from .utils.worker_logging import configure_logging

_logger = logging.getLogger(__name__)


def _setup_azure_monitor_telemetry_for_worker(service_name: str) -> None:
    _logger.info(f"Configuring Azure Monitor telemetry for {service_name}...")

    # Limit these to INFO or WARNING
    logging.getLogger("urllib3").setLevel(logging.INFO)
    logging.getLogger("azure.core.pipeline.policies.http_logging_policy").setLevel(logging.WARNING)
    logging.getLogger("azure.monitor.opentelemetry").setLevel(logging.INFO)
    logging.getLogger("azure.monitor.opentelemetry.exporter").setLevel(logging.WARNING)

    if is_running_on_radix_platform():
        azmon_dest = AzureMonitorDestination.from_radix_env()
    else:
        # Picks up APPLICATIONINSIGHTS_CONNECTION_STRING env variable if it is set, and configures from that.
        azmon_dest = AzureMonitorDestination.for_local_dev(service_name=service_name)

    if not azmon_dest:
        _logger.warning(f"Skipping telemetry configuration for {service_name}, no valid AzureMonitorDestination")
        return

    _logger.info(
        f"Configuring Azure Monitor telemetry for {service_name} with resource attributes: {azmon_dest.resource_attributes}"
    )

    # Unlike our other azure monitor configurations, here we are not including the logger name in the log message.
    # Going forward, we should probably ensure that our other azure monitor configs do the same.
    configure_azure_monitor(
        connection_string=azmon_dest.insights_connection_string,
        resource=Resource.create(attributes=azmon_dest.resource_attributes),
        sampling_ratio=1.0,
    )


async def _wait_for_emulator_ready_async(sb_client: ServiceBusClient, queue_name: str) -> None:
    max_attempts = 60
    delay_seconds = 2.0
    for attempt in range(1, max_attempts + 1):
        try:
            async with sb_client.get_queue_receiver(queue_name=queue_name) as receiver:
                await receiver.peek_messages(max_message_count=1)
            _logger.info("Service Bus emulator is ready")
            return
        except ServiceBusError as exc:
            _logger.info(f"Waiting for Service Bus emulator to become ready (attempt {attempt}/{max_attempts}): {exc}")
            await asyncio.sleep(delay_seconds)

    raise RuntimeError("Service Bus emulator did not become ready in time")


async def _wait_for_primary_ready_async(primary_backend_url: str, shutdown_event: asyncio.Event) -> bool:
    backend_alive_endpoint = f"{primary_backend_url.rstrip('/')}/api/alive"
    attempt = 0

    while not shutdown_event.is_set():
        attempt += 1
        try:
            response = await HTTPX_ASYNC_CLIENT_WRAPPER.client.get(
                backend_alive_endpoint,
                timeout=2.0,
            )
            response.raise_for_status()
            if not shutdown_event.is_set():
                _logger.info("Primary backend is ready")
                return True
        except httpx.HTTPError as exc:
            _logger.warning(f"Waiting for primary backend to become ready ({attempt=}): {repr(exc)}")

        try:
            await asyncio.wait_for(shutdown_event.wait(), timeout=5.0)
        except TimeoutError:
            pass

    return False


def _create_shutdown_event() -> asyncio.Event:
    shutdown_event = asyncio.Event()

    def _request_shutdown(signal_number: int) -> None:
        if shutdown_event.is_set():
            return
        signal_name = signal.strsignal(signal_number) or str(signal_number)
        _logger.info(f"Received shutdown signal, stopping worker ({signal_name=})")
        shutdown_event.set()

    try:
        loop = asyncio.get_running_loop()
        loop.add_signal_handler(signal.SIGINT, _request_shutdown, signal.SIGINT)
        loop.add_signal_handler(signal.SIGTERM, _request_shutdown, signal.SIGTERM)
    except (NotImplementedError, RuntimeError):
        _logger.warning("Failed to register signal handlers; graceful shutdown by signal may be unavailable")

    return shutdown_event


@asynccontextmanager
async def _authenticated_sb_client_async(config: WorkerConfig) -> AsyncGenerator[ServiceBusClient]:
    """
    Async context manager yielding a ServiceBusClient (auth chosen from config).
    """
    is_on_radix_platform = is_running_on_radix_platform()
    _logger.info(f"Creating Service Bus client ({is_on_radix_platform=})...")

    if not is_on_radix_platform and config.sb_emulator_connection_string:
        _logger.info("Using Service Bus emulator connection string for local development")
        _logger.info(f"Emulator connection string: {config.sb_emulator_connection_string}")
        async with ServiceBusClient.from_connection_string(conn_str=config.sb_emulator_connection_string) as sb_client:
            # The emulator may not be ready when the worker starts, so wait for it before yielding the client.
            await _wait_for_emulator_ready_async(sb_client, config.sb_queue_name)
            yield sb_client
        return

    sb_fq_namespace = ensure_fq_sb_namespace(config.sb_namespace)
    _logger.info(f"Using Service Bus with Azure credential, SB namespace: {sb_fq_namespace}")

    async with create_azure_credential() as credential:
        async with ServiceBusClient(fully_qualified_namespace=sb_fq_namespace, credential=credential) as client:
            yield client


async def _run_worker_loop_async(
    config: WorkerConfig, task_services: TaskServices, shutdown_event: asyncio.Event
) -> None:

    if not await _wait_for_primary_ready_async(config.primary_backend_url, shutdown_event):
        return

    max_concurrency = max(1, config.max_concurrent_tasks)

    # Maximum number of times a message can be delivered before it is dead-lettered.
    # The value should match the maximum delivery count configured for the Service Bus queue (default is 10).
    max_message_delivery_count = 10

    _logger.info(f"Worker will receive messages from: queue={config.sb_queue_name}, namespace={config.sb_namespace}")
    _logger.info(f"Max concurrent tasks: {max_concurrency}")
    _logger.info(f"Max message delivery count: {max_message_delivery_count}")

    # Use AutoLockRenewer to automatically renew the lock on messages while they are being processed.
    # Without this, if processing takes longer than the configured lock duration (default 1 min),
    # the message will be unlocked and may be received by another worker, leading to duplicate processing.
    async with AutoLockRenewer(max_lock_renewal_duration=15 * 60) as lock_renewer:
        async with _authenticated_sb_client_async(config) as sb_client:
            # The reason for the type ignore below is that the async get_queue_receiver is mis-annotated in the SDK to
            # expect the sync AutoLockRenewer, but at runtime it requires the async one (from azure.servicebus.aio)
            sb_receiver: ServiceBusReceiver = sb_client.get_queue_receiver(
                client_identifier="pyworker",
                queue_name=config.sb_queue_name,
                auto_lock_renewer=lock_renewer,  # type: ignore[arg-type]
            )

            async with sb_receiver:
                _logger.info(
                    f"=== WORKER READY: waiting to receive messages (queue={config.sb_queue_name}, namespace={config.sb_namespace})"
                )

                # Cooperative abort signal passed to tasks so they can abort promptly when a shutdown is requested
                abort_signal = AbortSignal(shutdown_event)

                in_flight_tasks: set[asyncio.Task[None]] = set()

                try:
                    while not shutdown_event.is_set():
                        # If we're at capacity, wait for at least one task to finish before retrying the loop.
                        # The continuation of the loop will then check for shutdown events before trying to receive more messages.
                        if len(in_flight_tasks) >= max_concurrency:
                            await asyncio.wait(in_flight_tasks, return_when=asyncio.FIRST_COMPLETED)
                            continue

                        # We poll for messages with a short timeout, so we can check for shutdown events frequently.
                        num_free_slots = max_concurrency - len(in_flight_tasks)
                        messages: list[ServiceBusReceivedMessage] = await sb_receiver.receive_messages(
                            max_message_count=num_free_slots, max_wait_time=2
                        )

                        if len(messages) > 0:
                            _logger.debug(
                                f"Worker got {len(messages)} new message(s), ({len(in_flight_tasks)} in flight)"
                            )

                        # Make sure we don't start any new processing if a shutdown has been requested
                        # Abandon any messages we received so they can be retried later (by another worker).
                        if shutdown_event.is_set():
                            _logger.info(
                                "Worker shutdown requested; abandoning received messages before exiting worker"
                            )
                            for msg in messages:
                                await sb_receiver.abandon_message(msg)
                            break

                        # Spawn each message as its own task so they are processed concurrently.
                        for msg in messages:
                            task = asyncio.create_task(
                                process_message_async(
                                    receiver=sb_receiver,
                                    msg=msg,
                                    max_delivery_count=max_message_delivery_count,
                                    task_services=task_services,
                                    abort_signal=abort_signal,
                                )
                            )
                            in_flight_tasks.add(task)

                            # The discard callback is used to remove the task from the in_flight_tasks set when it is done
                            task.add_done_callback(in_flight_tasks.discard)
                finally:
                    # This runs either after a controlled worker shutdown has been started or an exception from above.
                    # The signal handler may have set the event already that should not be a problem.
                    # Ensure cooperative shutdown is signaled and drain handlers before closing the receiver and renewer.
                    shutdown_event.set()
                    _logger.info("Worker stopping; waiting for in-flight messages to finish")
                    if in_flight_tasks:
                        await asyncio.gather(*in_flight_tasks, return_exceptions=True)

                    _logger.info("Worker loop cleanup complete")


async def run_app_async() -> None:

    configure_logging()

    logging.getLogger("pyworker").setLevel(logging.DEBUG)

    # Limit logging from the more noisy loggers
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("azure.servicebus").setLevel(logging.WARNING)
    logging.getLogger("azure.servicebus").setLevel(logging.WARNING)
    logging.getLogger("azure.identity").setLevel(logging.WARNING)
    _logger.info("=== Starting pyworker...")

    # Do a dump of key AZURE_ env variables that we rely on
    log_azure_credential_env_var_status()

    _setup_azure_monitor_telemetry_for_worker("pyworker")

    # Read our own config from environment variables
    worker_config: WorkerConfig = load_worker_config_from_env()

    # Initialize the webviz-services library, which is used by some of our message handlers
    services_config = ServicesConfig(
        sumo_env=worker_config.sumo_env,
        smda_subscription_key="",
        enterprise_subscription_key="",
        surface_query_url="",
        vds_host_address="",
        redis_cache_url=worker_config.redis_cache_url,
    )
    init_services_config(services_config)

    TaskMetaTrackerFactory.initialize(redis_url=worker_config.redis_cache_url)
    HTTPX_ASYNC_CLIENT_WRAPPER.start()

    sb_payload_encryption = DataEncryption(worker_config.sb_payload_fernet_key)
    token_fetcher = SumoAccessTokenFetcher(worker_config.primary_backend_url, worker_config.internal_api_fernet_key)
    task_services = TaskServices(
        sb_payload_encryption=sb_payload_encryption,
        sumo_access_token_fetcher=token_fetcher,
    )

    shutdown_event = _create_shutdown_event()

    try:
        await _run_worker_loop_async(worker_config, task_services, shutdown_event)
    finally:
        await HTTPX_ASYNC_CLIENT_WRAPPER.stop_async()
