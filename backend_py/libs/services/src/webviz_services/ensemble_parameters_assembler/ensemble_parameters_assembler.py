import asyncio
import logging

from sumo.wrapper import SumoClient

from webviz_core_utils.perf_metrics import PerfMetrics
from webviz_services.service_exceptions import NoDataError, Service, ServiceLayerException
from webviz_services.sumo_access.case_inspector import CaseInspector
from webviz_services.sumo_access.ensemble_lineage import (
    MAX_RESTART_CHAIN_DEPTH,
    ResolvedEnsemble,
    RestartChain,
    get_restart_chain_async,
)
from webviz_services.sumo_access.parameter_access import (
    ParameterAccess,
    build_missing_standard_result_parameters_warning,
    create_ensemble_sensitivities,
    make_no_parameters_error,
)
from webviz_services.sumo_access.parameter_types import (
    EnsembleParameter,
    EnsembleSensitivity,
    ParametersAndSensitivities,
)
from webviz_services.sumo_access.sumo_client_factory import create_sumo_client

from ._restart_parameter_merger import (
    SENSITIVITY_PARAMETER_NAMES,
    filter_parameter_to_realizations,
    merge_restart_parameters,
)

LOGGER = logging.getLogger(__name__)


class EnsembleParametersAssembler:
    """Assembles the parameters of an ensemble, combined with the parameters of the ensembles it was restarted from.

    Takes a SumoClient rather than a ParameterAccess since one ParameterAccess is needed per restart ancestor.
    """

    def __init__(self, sumo_client: SumoClient, case_uuid: str, ensemble_name: str) -> None:
        self._sumo_client = sumo_client
        self._case_uuid = case_uuid
        self._ensemble_name = ensemble_name
        self._own_access = ParameterAccess(sumo_client=sumo_client, case_uuid=case_uuid, ensemble_name=ensemble_name)

    @classmethod
    def from_ensemble_name(cls, access_token: str, case_uuid: str, ensemble_name: str) -> "EnsembleParametersAssembler":
        sumo_client = create_sumo_client(access_token)
        return cls(sumo_client=sumo_client, case_uuid=case_uuid, ensemble_name=ensemble_name)

    async def get_parameters_and_sensitivities_async(self) -> ParametersAndSensitivities:
        """Retrieve parameters and sensitivities for the ensemble.

        If the ensemble has standard-result parameters and was restarted from other ensembles, the
        standard-result parameters of those restart ensembles are combined with the ensemble's own.

        Returns:
            A ParametersAndSensitivities object containing:
            - List of ensemble parameters with metadata and values, own parameters first
            - List of ensemble sensitivities derived from the ensemble's own parameters
            - Non-fatal user-facing warnings, e.g. if a restart ensemble could not be found or if
              realization-level parameters are missing from the standard result

        Raises:
            MultipleDataMatchesError: If multiple parameter tables are found
            NoDataError: If no parameters are found
            ServiceRequestError: If parameter aggregation fails
            InvalidDataError: If data format is unexpected, or parameters from restart ensembles conflict
        """
        try:
            async with asyncio.TaskGroup() as tg:
                own_standard_parameters_task = tg.create_task(self._own_access.get_standard_result_parameters_async())
                restart_chain_task = tg.create_task(
                    get_restart_chain_async(self._sumo_client, self._case_uuid, self._ensemble_name)
                )
        except* ServiceLayerException as exc_group:
            for exc in exc_group.exceptions:
                raise exc from exc_group  # Reraise the first exception

        own_standard_parameters = own_standard_parameters_task.result()
        restart_chain = restart_chain_task.result()

        warnings: list[str] = []
        legacy_parameters: list[EnsembleParameter] | None = None
        if own_standard_parameters is None:
            LOGGER.debug(
                f"No Standard result parameter table found for case {self._case_uuid} and ensemble "
                f"{self._ensemble_name}. Attempting legacy parameter retrieval."
            )
            try:
                legacy_parameters = await self._own_access.get_legacy_parameters_async()
            except NoDataError:
                # An ensemble restarted from another may have no parameters of its own and inherit all of them
                if not _has_restart_lineage(restart_chain):
                    raise
                LOGGER.debug(f"No parameters of its own, using restart ensembles. {self._ensemble_name=}")

        if legacy_parameters is not None:
            own_parameters = legacy_parameters
            parameters = own_parameters
            warnings.extend(_legacy_restart_warnings(restart_chain))
        else:
            own_parameters = own_standard_parameters or []
            try:
                async with asyncio.TaskGroup() as tg:
                    merge_task = tg.create_task(self._merge_with_restart_ancestors_async(own_parameters, restart_chain))
                    sampled_realization_names_task = (
                        tg.create_task(self._own_access.get_sampled_realization_parameter_names_async())
                        if own_standard_parameters is not None
                        else None
                    )
            except* ServiceLayerException as exc_group:
                for exc in exc_group.exceptions:
                    raise exc from exc_group  # Reraise the first exception

            parameters, restart_warnings = merge_task.result()
            warnings.extend(restart_warnings)
            sampled_realization_names = (
                sampled_realization_names_task.result() if sampled_realization_names_task is not None else None
            )
            if sampled_realization_names:
                missing_warning = build_missing_standard_result_parameters_warning(
                    sampled_realization_names, parameters
                )
                if missing_warning is not None:
                    warnings.append(missing_warning)

            if not parameters:
                if _has_restart_lineage(restart_chain):
                    warning_details = f"\n\n{'\n'.join(warnings)}" if warnings else ""
                    raise NoDataError(
                        f"Ensemble {self._ensemble_name} (case {self._case_uuid}) has no parameters of its own, and "
                        f"no parameters could be combined from the ensembles it was restarted from.{warning_details}",
                        Service.SUMO,
                    )
                raise make_no_parameters_error(self._case_uuid, self._ensemble_name)

        # Sensitivities describe the ensemble's own realizations; any combined ancestors are verified to match there.
        # An ensemble without parameters of its own uses those inherited from its nearest combined ancestor.
        sensitivities = create_ensemble_sensitivities(own_parameters if own_parameters else parameters)

        return ParametersAndSensitivities(
            parameters=parameters,
            sensitivities=sensitivities,
            warnings=warnings,
            # Legacy ensembles never combine ancestor parameters, so resolving the ancestor later changes nothing
            has_unresolved_restart_ensemble=(
                legacy_parameters is None and restart_chain.unresolved_ensemble_uuid is not None
            ),
        )

    async def get_sensitivities_async(self) -> list[EnsembleSensitivity]:
        """Retrieve the sensitivities of the ensemble.

        Derived from the ensemble's own parameters when present, without loading restart ancestors.
        If the ensemble has no parameters of its own, falls back to the nearest overlapping restart
        ancestor's standard-result sensitivities, trimmed to this ensemble's realizations.

        Raises:
            MultipleDataMatchesError: If multiple parameter tables are found
            NoDataError: If no parameters are found
            ServiceRequestError: If parameter aggregation fails
            InvalidDataError: If data format is unexpected
        """
        own_standard_parameters = await self._own_access.get_standard_result_parameters_async()
        if own_standard_parameters:
            return create_ensemble_sensitivities(own_standard_parameters)

        own_no_data_error: NoDataError | None = None
        if own_standard_parameters is None:
            try:
                legacy_parameters = await self._own_access.get_legacy_parameters_async()
                return create_ensemble_sensitivities(legacy_parameters)
            except NoDataError as exc:
                own_no_data_error = exc

        restart_chain = await get_restart_chain_async(self._sumo_client, self._case_uuid, self._ensemble_name)
        if not restart_chain.ancestors:
            if own_no_data_error is not None:
                raise own_no_data_error
            return []

        own_realizations = set(
            await CaseInspector(self._sumo_client, self._case_uuid).get_realizations_in_ensemble_async(
                self._ensemble_name
            )
        )
        for ancestor in restart_chain.ancestors:
            ancestor_parameters = await self._get_ancestor_standard_result_parameters_async(ancestor)
            if not ancestor_parameters:
                continue
            ancestor_realizations = {real for param in ancestor_parameters for real in param.realizations}
            if own_realizations.isdisjoint(ancestor_realizations):
                continue

            sens_parameters = [
                filter_parameter_to_realizations(param, own_realizations)
                for param in ancestor_parameters
                if param.name in SENSITIVITY_PARAMETER_NAMES
            ]
            return create_ensemble_sensitivities(sens_parameters)

        if own_no_data_error is not None:
            raise own_no_data_error
        return []

    async def _merge_with_restart_ancestors_async(
        self, own_parameters: list[EnsembleParameter], restart_chain: RestartChain
    ) -> tuple[list[EnsembleParameter], list[str]]:
        """Merge standard-result parameters from the restart ancestors into the ensemble's own parameters"""
        warnings = _standard_result_chain_warnings(restart_chain)
        if not restart_chain.ancestors:
            return own_parameters, warnings

        # Without parameters of its own, the ensemble's realizations must be looked up separately
        own_realizations_task: asyncio.Task[list[int]] | None = None

        perf_metrics = PerfMetrics()
        try:
            async with asyncio.TaskGroup() as tg:
                if not own_parameters:
                    own_realizations_task = tg.create_task(
                        CaseInspector(self._sumo_client, self._case_uuid).get_realizations_in_ensemble_async(
                            self._ensemble_name
                        )
                    )
                ancestor_tasks = [
                    (ancestor, tg.create_task(self._get_ancestor_standard_result_parameters_async(ancestor)))
                    for ancestor in restart_chain.ancestors
                ]
        except* ServiceLayerException as exc_group:
            for exc in exc_group.exceptions:
                raise exc from exc_group  # Reraise the first exception
        perf_metrics.record_lap("load-ancestors")

        ancestors_and_parameters: list[tuple[ResolvedEnsemble, list[EnsembleParameter]]] = []
        for ancestor, task in ancestor_tasks:
            ancestor_parameters = task.result()
            if not ancestor_parameters:
                warnings.append(
                    f"Restart ensemble {ancestor.label} has no standard-result parameters; its "
                    "parameters were not combined."
                )
            else:
                ancestors_and_parameters.append((ancestor, ancestor_parameters))

        # The chain has ancestors only if the ensemble itself was found, so the fallback is never expected to be used
        own_ensemble_label = restart_chain.ensemble.label if restart_chain.ensemble is not None else self._ensemble_name
        own_realizations = set(own_realizations_task.result()) if own_realizations_task is not None else None
        merged_parameters, merge_warnings = merge_restart_parameters(
            own_parameters, ancestors_and_parameters, own_ensemble_label, own_realizations
        )
        warnings.extend(merge_warnings)
        perf_metrics.record_lap("merge")

        LOGGER.debug(
            f"EnsembleParametersAssembler._merge_with_restart_ancestors_async() took: {perf_metrics.to_string()},"
            f" {self._case_uuid=}, {self._ensemble_name=}, {len(restart_chain.ancestors)=}"
        )

        return merged_parameters, warnings

    async def _get_ancestor_standard_result_parameters_async(
        self, ancestor: ResolvedEnsemble
    ) -> list[EnsembleParameter] | None:
        access = ParameterAccess(
            sumo_client=self._sumo_client, case_uuid=ancestor.case_uuid, ensemble_name=ancestor.ensemble_name
        )
        return await access.get_standard_result_parameters_async(ensemble_label=ancestor.label)


def _has_restart_lineage(restart_chain: RestartChain) -> bool:
    return (
        bool(restart_chain.ancestors) or restart_chain.unresolved_ensemble_uuid is not None or restart_chain.truncated
    )


def _standard_result_chain_warnings(restart_chain: RestartChain) -> list[str]:
    warnings: list[str] = []

    if restart_chain.unresolved_ensemble_uuid is not None:
        if restart_chain.ancestors:
            warnings.append(
                f"Restart ensemble {restart_chain.ancestors[-1].label} was restarted from ensemble "
                f"{restart_chain.unresolved_ensemble_uuid}, which could not be found in Sumo (deleted or no "
                "access). Parameters from that ensemble and any earlier ones were not loaded."
            )
        else:
            warnings.append(
                f"This ensemble was restarted from ensemble {restart_chain.unresolved_ensemble_uuid}, which "
                "could not be found in Sumo (deleted or no access). Only parameters from the ensemble itself "
                "are loaded."
            )

    if restart_chain.truncated:
        warnings.append(
            f"The chain of restart ensembles is longer than {MAX_RESTART_CHAIN_DEPTH} ensembles or contains a "
            f"cycle. Restart ensembles beyond the first {len(restart_chain.ancestors)} in the chain were not "
            "considered."
        )

    return warnings


def _legacy_restart_warnings(restart_chain: RestartChain) -> list[str]:
    """Warnings for an ensemble whose own parameters are not a standard result, so nothing is combined"""
    if restart_chain.ancestors:
        return [
            f"This ensemble was restarted from {restart_chain.ancestors[0].label}, but its parameters are not "
            "stored as a standard result, so parameters from restart ensembles were not combined."
        ]
    if restart_chain.unresolved_ensemble_uuid is not None:
        return [
            f"This ensemble was restarted from ensemble {restart_chain.unresolved_ensemble_uuid}, which could not "
            "be found in Sumo (deleted or no access). Only parameters from the ensemble itself are loaded."
        ]
    if restart_chain.truncated:
        return [
            "This ensemble's restart metadata refers to the ensemble itself. Only parameters from the ensemble "
            "itself are loaded."
        ]
    return []
