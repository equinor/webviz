import asyncio
import logging

from azure.servicebus import ServiceBusReceivedMessage

from webviz_server_schemas.pyworker.messages import DevTestUserMsg
from webviz_services.utils.task_meta_tracker import TaskMetaTracker

from ..task_exceptions import MalformedMessageError, TaskFailedError, TaskTrackingError
from ..task_runner import UserTaskContext, TaskSuccess

_logger = logging.getLogger(__name__)


async def dev_test_user_task_async(sb_msg: ServiceBusReceivedMessage, task_context: UserTaskContext) -> TaskSuccess:
    _logger.info(f"dev_test_user_task_async(): Parsing DevTestUserMsg: {sb_msg.message_id=}, {sb_msg.sequence_number=}")

    task_tracker: TaskMetaTracker = task_context.task_tracker

    try:
        body_bytes = b"".join(sb_msg.body)
        msg = DevTestUserMsg.model_validate_json(body_bytes)
    except Exception as exc:
        raise MalformedMessageError(f"Failed to parse message: {repr(exc)}") from exc

    task_meta = await task_tracker.get_task_meta_async(msg.task_id)
    if not task_meta:
        raise TaskTrackingError(
            f"Task meta for task_id {msg.task_id} not found, cannot proceed with processing message"
        )

    await task_tracker.set_status_message_async(msg.task_id, status_msg="Starting user task")
    await asyncio.sleep(0.25 * msg.sleep_duration_s)

    _logger.info(f"dev_test_user_task_async(): Message payload: {msg.text=}")

    # Sleep a bit to simulate work
    await task_tracker.set_status_message_async(msg.task_id, status_msg="Sleeping to simulate work")
    _logger.info(
        f"dev_test_user_task_async(): Sleeping {0.75*msg.sleep_duration_s} seconds to simulate fake processing..."
    )
    await asyncio.sleep(0.75 * msg.sleep_duration_s)

    if msg.text == "crash":
        _logger.info("dev_test_user_task_async(): Crashing as requested by message")
        raise RuntimeError("Intentional crash triggered by 'crash' message text")

    if msg.text == "fail":
        _logger.info("dev_test_user_task_async(): Failing as requested by message")
        raise TaskFailedError("Intentional failure triggered by 'fail' message text")

    await task_tracker.set_status_message_async(msg.task_id, status_msg="User task completed")
    _logger.info(f"dev_test_user_task_async(): Fake processing done {sb_msg.sequence_number=}")

    return TaskSuccess("The user task is done")
