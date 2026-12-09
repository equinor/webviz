import logging

import pyarrow as pa
from fmu.sumo.explorer.explorer import SearchContext, SumoClient
from webviz_core_utils.perf_metrics import PerfMetrics
from webviz_services.service_exceptions import (
    InvalidDataError,
    Service,
    MultipleDataMatchesError,
)

from .sumo_client_factory import create_sumo_client
from .scalar_response_types import EnsembleScalarResponse

LOGGER = logging.getLogger(__name__)

# The scalar responses table is uploaded by the fmu-dataio WF_UPLOAD_SCALAR_RESPONSES ERT workflow
# as an ensemble-level table (fmu.context.stage == "ensemble") with data.name == "scalar_responses"
# and data.content == "parameters". It has one REAL column and one float column per scalar response.
SCALAR_RESPONSES_TABLE_NAME = "scalar_responses"
SCALAR_RESPONSES_TABLE_CONTENT = "parameters"
REAL_COLUMN_NAME = "REAL"


class ScalarResponseAccess:
    """Access class for retrieving pre-calculated scalar responses for an ensemble from Sumo."""

    def __init__(self, sumo_client: SumoClient, case_uuid: str, ensemble_name: str) -> None:
        self._sumo_client: SumoClient = sumo_client
        self._case_uuid: str = case_uuid
        self._ensemble_name: str = ensemble_name
        self._ensemble_context = SearchContext(sumo=self._sumo_client).filter(
            uuid=self._case_uuid, ensemble=self._ensemble_name
        )

    @classmethod
    def from_ensemble_name(cls, access_token: str, case_uuid: str, ensemble_name: str) -> "ScalarResponseAccess":
        sumo_client = create_sumo_client(access_token)
        return cls(sumo_client=sumo_client, case_uuid=case_uuid, ensemble_name=ensemble_name)

    async def get_scalar_responses_async(self) -> list[EnsembleScalarResponse]:
        """Retrieve the scalar responses for an ensemble.

        Scalar responses are optional for an ensemble, so an empty list is returned if no table is found.

        Raises:
            MultipleDataMatchesError: If multiple scalar response tables are found
            InvalidDataError: If the table format is unexpected
        """
        perf_metrics = PerfMetrics()

        table_context = self._ensemble_context.filter(
            cls="table",
            name=SCALAR_RESPONSES_TABLE_NAME,
            content=SCALAR_RESPONSES_TABLE_CONTENT,
            stage="ensemble",
        )
        table_count = await table_context.length_async()
        perf_metrics.record_lap("search")

        if table_count == 0:
            LOGGER.debug(
                f"No scalar responses table found for case {self._case_uuid} and ensemble {self._ensemble_name}"
            )
            return []
        if table_count > 1:
            raise MultipleDataMatchesError(
                f"Multiple scalar responses tables found for case {self._case_uuid} and ensemble {self._ensemble_name}. "
                "This is not supported.",
                Service.SUMO,
            )

        table_obj = await table_context.getitem_async(0)
        table = await table_obj.to_arrow_async()
        perf_metrics.record_lap("to_arrow")

        scalar_responses = scalar_responses_table_to_ensemble_scalar_responses(table)
        perf_metrics.record_lap("transform")

        LOGGER.debug(
            f"ScalarResponseAccess.get_scalar_responses_async() took: {perf_metrics.to_string()},"
            f" {self._case_uuid=}, {self._ensemble_name=}"
        )

        return scalar_responses


def scalar_responses_table_to_ensemble_scalar_responses(table: pa.Table) -> list[EnsembleScalarResponse]:
    """Convert a scalar responses PyArrow table (REAL + one numeric column per response) to EnsembleScalarResponses.

    Realizations with a null value for a given response are omitted from that response.
    """
    if REAL_COLUMN_NAME not in table.column_names:
        raise InvalidDataError(
            f"Scalar responses table does not contain a '{REAL_COLUMN_NAME}' column, "
            "which is required to identify realizations.",
            Service.SUMO,
        )

    real_column = table[REAL_COLUMN_NAME]
    if real_column.null_count > 0:
        raise InvalidDataError(
            f"Scalar responses table contains null values in the '{REAL_COLUMN_NAME}' column.", Service.SUMO
        )
    all_realizations: list[int] = real_column.to_numpy().tolist()

    scalar_responses: list[EnsembleScalarResponse] = []
    for field in table.schema:
        if field.name == REAL_COLUMN_NAME:
            continue
        if not (pa.types.is_integer(field.type) or pa.types.is_floating(field.type)):
            raise InvalidDataError(
                f"Scalar response column '{field.name}' has non-numeric type {field.type}, which is not supported.",
                Service.SUMO,
            )

        realizations: list[int] = []
        values: list[float] = []
        for real, value in zip(all_realizations, table[field.name].to_pylist()):
            if value is None:
                continue
            realizations.append(real)
            values.append(float(value))

        scalar_responses.append(
            EnsembleScalarResponse(
                name=field.name,
                is_constant=len(set(values)) <= 1,
                realizations=realizations,
                values=values,
            )
        )

    return scalar_responses
