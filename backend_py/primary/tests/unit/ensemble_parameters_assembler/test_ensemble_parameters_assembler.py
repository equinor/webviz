from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pyarrow as pa
import pytest

from webviz_services.ensemble_parameters_assembler import ensemble_parameters_assembler
from webviz_services.ensemble_parameters_assembler.ensemble_parameters_assembler import EnsembleParametersAssembler
from webviz_services.service_exceptions import InvalidDataError, MultipleDataMatchesError, NoDataError, Service
from webviz_services.sumo_access.case_inspector import CaseInspector
from webviz_services.sumo_access import parameter_access
from webviz_services.sumo_access.ensemble_lineage import ResolvedEnsemble, RestartChain
from webviz_services.sumo_access.parameter_access import ParameterAccess
from webviz_services.sumo_access.parameter_types import (
    EnsembleParameter,
    ParametersAndSensitivities,
    ParameterSourceEnsemble,
)

CHILD = ResolvedEnsemble(ensemble_uuid="uuid-pred", case_uuid="case-a", case_name="Case A", ensemble_name="pred")
PARENT = ResolvedEnsemble(ensemble_uuid="uuid-iter3", case_uuid="case-b", case_name="Case B", ensemble_name="iter-3")


def _param(name: str, values: list[Any]) -> EnsembleParameter:
    return EnsembleParameter(
        name=name,
        is_logarithmic=False,
        is_discrete=False,
        is_constant=len(set(values)) == 1,
        is_numerical=not isinstance(values[0], str),
        realizations=list(range(len(values))),
        values=values,
    )


def _source(ancestor: ResolvedEnsemble) -> ParameterSourceEnsemble:
    return ParameterSourceEnsemble(
        case_uuid=ancestor.case_uuid, case_name=ancestor.case_name, ensemble_name=ancestor.ensemble_name
    )


def _param_table(columns: dict[str, tuple[list[Any], str | None]], realizations: list[int]) -> pa.Table:
    fields: list[pa.Field[Any]] = [pa.field("REAL", pa.int64())]
    arrays: list[pa.Array[Any]] = [pa.array(realizations, pa.int64())]
    for name, (values, group) in columns.items():
        is_string = isinstance(values[0], str)
        metadata = {"distribution": "raw" if is_string else "uniform"}
        if group is not None:
            metadata["group"] = group
        data_type = pa.string() if is_string else pa.float64()
        fields.append(pa.field(name, data_type, metadata=metadata))
        arrays.append(pa.array(values, data_type))
    return pa.Table.from_arrays(arrays, schema=pa.schema(fields))


class _FakeSearchContext:
    """Minimal stand-in for fmu.sumo SearchContext; serves standard-result parameter tables by (case, ensemble)."""

    def __init__(self, tables: dict[tuple[str, str], list[pa.Table]], filters: dict[str, Any] | None = None) -> None:
        self._tables = tables
        self._filters = filters or {}

    def filter(self, **kwargs: Any) -> "_FakeSearchContext":
        return _FakeSearchContext(self._tables, {**self._filters, **kwargs})

    def _matching_tables(self) -> list[pa.Table]:
        assert "standard_result" in self._filters
        return self._tables.get((self._filters["uuid"], self._filters["ensemble"]), [])

    async def length_async(self) -> int:
        return len(self._matching_tables())

    async def getitem_async(self, index: int) -> MagicMock:
        table_obj = MagicMock()
        table_obj.to_arrow_async = AsyncMock(return_value=self._matching_tables()[index])
        return table_obj


CHILD_TABLE = _param_table(
    {
        "SENSNAME": (["s1", "s1", "s2"], None),
        "SENSCASE": (["c1", "c1", "c2"], None),
        "FWL": ([1.0, 2.0, 3.0], "GLOBVAR"),
    },
    [0, 1, 2],
)
PARENT_TABLE = _param_table(
    {
        "SENSNAME": (["s1", "s1", "s2", "s3"], None),
        "SENSCASE": (["c1", "c1", "c2", "c3"], None),
        "KVKH": ([5.0, 6.0, 7.0, 8.0], "GLOBVAR"),
    },
    [0, 1, 2, 3],
)


class _AssemblerHarness:
    def __init__(self, tables: dict[tuple[str, str], list[pa.Table]], chain: RestartChain) -> None:
        self.tables = tables
        self.chain = chain
        self.legacy_parameters: list[EnsembleParameter] = []
        self.has_legacy_parameters = True
        self.child_realizations = [0, 1, 2]
        self.sampled_realization_parameter_names: set[str] | None = None

    def _make_legacy_mock(self) -> AsyncMock:
        if self.has_legacy_parameters:
            return AsyncMock(return_value=self.legacy_parameters)
        return AsyncMock(side_effect=NoDataError("No parameters stored in Sumo", Service.SUMO))

    async def run_async(self) -> ParametersAndSensitivities:
        def _search_context_factory(sumo: Any) -> _FakeSearchContext:  # pylint: disable=unused-argument
            return _FakeSearchContext(self.tables)

        with (
            patch.object(parameter_access, "SearchContext", side_effect=_search_context_factory),
            patch.object(ensemble_parameters_assembler, "get_restart_chain_async", AsyncMock(return_value=self.chain)),
            patch.object(ParameterAccess, "get_legacy_parameters_async", self._make_legacy_mock()),
            patch.object(
                CaseInspector, "get_realizations_in_ensemble_async", AsyncMock(return_value=self.child_realizations)
            ),
            patch.object(
                ParameterAccess,
                "get_sampled_realization_parameter_names_async",
                AsyncMock(return_value=self.sampled_realization_parameter_names),
            ),
        ):
            assembler = EnsembleParametersAssembler(sumo_client=MagicMock(), case_uuid="case-a", ensemble_name="pred")
            return await assembler.get_parameters_and_sensitivities_async()

    async def run_sensitivities_async(self) -> tuple[list[Any], AsyncMock]:
        def _search_context_factory(sumo: Any) -> _FakeSearchContext:  # pylint: disable=unused-argument
            return _FakeSearchContext(self.tables)

        restart_chain_mock = AsyncMock(return_value=self.chain)
        with (
            patch.object(parameter_access, "SearchContext", side_effect=_search_context_factory),
            patch.object(ensemble_parameters_assembler, "get_restart_chain_async", restart_chain_mock),
            patch.object(ParameterAccess, "get_legacy_parameters_async", self._make_legacy_mock()),
            patch.object(
                CaseInspector, "get_realizations_in_ensemble_async", AsyncMock(return_value=self.child_realizations)
            ),
        ):
            assembler = EnsembleParametersAssembler(sumo_client=MagicMock(), case_uuid="case-a", ensemble_name="pred")
            return await assembler.get_sensitivities_async(), restart_chain_mock


_NO_RESTART = RestartChain(ensemble=CHILD, ancestors=[], unresolved_ensemble_uuid=None, truncated=False)


async def test_assembler_without_restart_returns_own_parameters_and_no_warnings_async() -> None:
    harness = _AssemblerHarness({("case-a", "pred"): [CHILD_TABLE]}, _NO_RESTART)

    result = await harness.run_async()

    assert [p.name for p in result.parameters] == ["SENSNAME", "SENSCASE", "FWL"]
    assert not result.warnings


async def test_assembler_merges_parent_and_takes_sensitivities_from_child_only_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=False)
    harness = _AssemblerHarness({("case-a", "pred"): [CHILD_TABLE], ("case-b", "iter-3"): [PARENT_TABLE]}, chain)

    result = await harness.run_async()

    assert [(p.name, p.source_ensemble) for p in result.parameters] == [
        ("SENSNAME", None),
        ("SENSCASE", None),
        ("FWL", None),
        ("KVKH", _source(PARENT)),
    ]
    assert result.parameters[3].realizations == [0, 1, 2]
    sens_case_names = {case.name for sens in result.sensitivities for case in sens.cases}
    assert sens_case_names == {"c1", "c2"}
    all_sens_realizations = {real for sens in result.sensitivities for case in sens.cases for real in case.realizations}
    assert all_sens_realizations == {0, 1, 2}
    assert not result.warnings


async def test_assembler_warns_for_unresolved_ancestor_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[], unresolved_ensemble_uuid="uuid-deleted", truncated=False)
    harness = _AssemblerHarness({("case-a", "pred"): [CHILD_TABLE]}, chain)

    result = await harness.run_async()

    assert [p.name for p in result.parameters] == ["SENSNAME", "SENSCASE", "FWL"]
    assert len(result.warnings) == 1
    assert "uuid-deleted" in result.warnings[0]
    assert "could not be found" in result.warnings[0]


async def test_assembler_warns_for_unresolved_grandparent_and_keeps_parent_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid="uuid-deleted", truncated=False)
    harness = _AssemblerHarness({("case-a", "pred"): [CHILD_TABLE], ("case-b", "iter-3"): [PARENT_TABLE]}, chain)

    result = await harness.run_async()

    assert result.parameters[-1].name == "KVKH"
    assert len(result.warnings) == 1
    assert "Case B/iter-3" in result.warnings[0]
    assert "uuid-deleted" in result.warnings[0]


async def test_assembler_warns_for_truncated_chain_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=True)
    harness = _AssemblerHarness({("case-a", "pred"): [CHILD_TABLE], ("case-b", "iter-3"): [PARENT_TABLE]}, chain)

    result = await harness.run_async()

    assert len(result.warnings) == 1
    assert "cycle" in result.warnings[0]


async def test_assembler_warns_and_skips_ancestor_without_standard_result_table_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=False)
    harness = _AssemblerHarness({("case-a", "pred"): [CHILD_TABLE]}, chain)

    result = await harness.run_async()

    assert [p.name for p in result.parameters] == ["SENSNAME", "SENSCASE", "FWL"]
    assert len(result.warnings) == 1
    assert "Case B/iter-3" in result.warnings[0]
    assert "no standard-result parameters" in result.warnings[0]


async def test_assembler_raises_for_ancestor_with_multiple_standard_result_tables_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=False)
    harness = _AssemblerHarness(
        {("case-a", "pred"): [CHILD_TABLE], ("case-b", "iter-3"): [PARENT_TABLE, PARENT_TABLE]}, chain
    )

    with pytest.raises(MultipleDataMatchesError, match="Case B/iter-3"):
        await harness.run_async()


async def test_assembler_conflict_error_is_not_wrapped_in_exception_group_async() -> None:
    conflicting_parent_table = _param_table(
        {"SENSNAME": (["s1", "s1", "s2"], None), "SENSCASE": (["c1", "c1", "c2"], None), "FWL": ([1.0] * 3, "GLOBVAR")},
        [0, 1, 2],
    )
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=False)
    harness = _AssemblerHarness(
        {("case-a", "pred"): [CHILD_TABLE], ("case-b", "iter-3"): [conflicting_parent_table]}, chain
    )

    with pytest.raises(InvalidDataError, match="GLOBVAR/FWL exist in both Case A/pred and Case B/iter-3"):
        await harness.run_async()


async def test_assembler_legacy_child_with_ancestors_warns_and_does_not_merge_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=False)
    harness = _AssemblerHarness({("case-b", "iter-3"): [PARENT_TABLE]}, chain)
    harness.legacy_parameters = [_param("LEGACY", [1.0, 2.0])]

    result = await harness.run_async()

    assert [p.name for p in result.parameters] == ["LEGACY"]
    assert len(result.warnings) == 1
    assert "Case B/iter-3" in result.warnings[0]
    assert "not stored as a standard result" in result.warnings[0]


async def test_assembler_non_standard_parameters_warning_is_kept_in_warnings_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[], unresolved_ensemble_uuid="uuid-deleted", truncated=False)
    harness = _AssemblerHarness({("case-a", "pred"): [CHILD_TABLE]}, chain)
    harness.sampled_realization_parameter_names = {"SENSNAME", "SENSCASE", "FWL", "INJECTED"}

    result = await harness.run_async()

    assert len(result.warnings) == 2
    assert "INJECTED" in result.warnings[-1]
    assert "missing from the ERT-managed parameter set" in result.warnings[-1]


async def test_assembler_does_not_warn_when_realization_parameter_is_inherited_from_parent_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=False)
    harness = _AssemblerHarness({("case-a", "pred"): [CHILD_TABLE], ("case-b", "iter-3"): [PARENT_TABLE]}, chain)
    harness.sampled_realization_parameter_names = {"SENSNAME", "SENSCASE", "FWL", "KVKH"}

    result = await harness.run_async()

    assert not result.warnings


async def test_assembler_flags_unresolved_restart_ensemble_for_caching_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[], unresolved_ensemble_uuid="uuid-deleted", truncated=False)
    harness = _AssemblerHarness({("case-a", "pred"): [CHILD_TABLE]}, chain)

    assert (await harness.run_async()).has_unresolved_restart_ensemble is True
    harness.chain = _NO_RESTART
    assert (await harness.run_async()).has_unresolved_restart_ensemble is False


async def test_assembler_legacy_child_with_unresolved_parent_warns_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[], unresolved_ensemble_uuid="uuid-deleted", truncated=False)
    harness = _AssemblerHarness({}, chain)
    harness.legacy_parameters = [_param("LEGACY", [1.0, 2.0])]

    result = await harness.run_async()

    assert [p.name for p in result.parameters] == ["LEGACY"]
    assert len(result.warnings) == 1
    assert "uuid-deleted" in result.warnings[0]
    assert "could not be found" in result.warnings[0]
    assert result.has_unresolved_restart_ensemble is False


async def test_assembler_legacy_child_with_self_restart_warns_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[], unresolved_ensemble_uuid=None, truncated=True)
    harness = _AssemblerHarness({}, chain)
    harness.legacy_parameters = [_param("LEGACY", [1.0, 2.0])]

    result = await harness.run_async()

    assert len(result.warnings) == 1
    assert "refers to the ensemble itself" in result.warnings[0]


async def test_assembler_legacy_child_with_truncated_chain_does_not_claim_combination_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=True)
    harness = _AssemblerHarness({("case-b", "iter-3"): [PARENT_TABLE]}, chain)
    harness.legacy_parameters = [_param("LEGACY", [1.0, 2.0])]

    result = await harness.run_async()

    assert [p.name for p in result.parameters] == ["LEGACY"]
    assert len(result.warnings) == 1
    assert "were not combined" in result.warnings[0]


async def test_assembler_sensitivities_use_child_only_when_child_has_own_parameters_async() -> None:
    conflicting_parent_table = _param_table(
        {"SENSNAME": (["s1", "s1", "s2"], None), "SENSCASE": (["c1", "c1", "c2"], None), "FWL": ([1.0] * 3, "GLOBVAR")},
        [0, 1, 2],
    )
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=False)
    harness = _AssemblerHarness(
        {("case-a", "pred"): [CHILD_TABLE], ("case-b", "iter-3"): [conflicting_parent_table]}, chain
    )

    sensitivities, restart_chain_mock = await harness.run_sensitivities_async()

    restart_chain_mock.assert_not_awaited()
    sens_case_names = {case.name for sens in sensitivities for case in sens.cases}
    assert sens_case_names == {"c1", "c2"}


async def test_assembler_sensitivities_fallback_to_nearest_overlapping_ancestor_when_child_has_no_own_params_async() -> (
    None
):
    grandparent = ResolvedEnsemble(
        ensemble_uuid="uuid-iter2", case_uuid="case-b", case_name="Case B", ensemble_name="iter-2"
    )
    disjoint_parent_table = _param_table(
        {"SENSNAME": (["s9"], None), "SENSCASE": (["c9"], None)},
        [99],
    )
    chain = RestartChain(
        ensemble=CHILD, ancestors=[PARENT, grandparent], unresolved_ensemble_uuid=None, truncated=False
    )
    harness = _AssemblerHarness(
        {("case-b", "iter-3"): [disjoint_parent_table], ("case-b", "iter-2"): [PARENT_TABLE]}, chain
    )
    harness.has_legacy_parameters = False
    harness.child_realizations = [0, 1]

    sensitivities, _ = await harness.run_sensitivities_async()

    assert {case.name for sens in sensitivities for case in sens.cases} == {"c1"}
    assert {real for sens in sensitivities for case in sens.cases for real in case.realizations} == {0, 1}


async def test_assembler_sensitivities_fallback_for_real_only_child_table_async() -> None:
    real_only_table = _param_table({}, [0, 1])
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=False)
    harness = _AssemblerHarness({("case-a", "pred"): [real_only_table], ("case-b", "iter-3"): [PARENT_TABLE]}, chain)
    harness.child_realizations = [0, 1]

    sensitivities, _ = await harness.run_sensitivities_async()

    assert {case.name for sens in sensitivities for case in sens.cases} == {"c1"}
    assert {real for sens in sensitivities for case in sens.cases for real in case.realizations} == {0, 1}


async def test_assembler_sensitivities_non_restart_without_parameters_raises_async() -> None:
    harness = _AssemblerHarness({}, _NO_RESTART)
    harness.has_legacy_parameters = False

    with pytest.raises(NoDataError, match="No parameters stored in Sumo"):
        await harness.run_sensitivities_async()


async def test_assembler_warns_for_ancestor_table_without_parameter_columns_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=False)
    real_only_table = _param_table({}, [0, 1, 2])
    harness = _AssemblerHarness({("case-a", "pred"): [CHILD_TABLE], ("case-b", "iter-3"): [real_only_table]}, chain)

    result = await harness.run_async()

    assert [p.name for p in result.parameters] == ["SENSNAME", "SENSCASE", "FWL"]
    assert len(result.warnings) == 1
    assert "no standard-result parameters" in result.warnings[0]


async def test_assembler_child_without_own_parameters_inherits_from_parent_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=False)
    harness = _AssemblerHarness({("case-b", "iter-3"): [PARENT_TABLE]}, chain)
    harness.has_legacy_parameters = False
    harness.child_realizations = [0, 1]

    result = await harness.run_async()

    assert [(p.name, p.source_ensemble, p.realizations) for p in result.parameters] == [
        ("SENSNAME", _source(PARENT), [0, 1]),
        ("SENSCASE", _source(PARENT), [0, 1]),
        ("KVKH", _source(PARENT), [0, 1]),
    ]
    assert {case.name for sens in result.sensitivities for case in sens.cases} == {"c1"}
    assert not result.warnings


async def test_assembler_child_without_own_parameters_and_without_restart_raises_async() -> None:
    harness = _AssemblerHarness({}, _NO_RESTART)
    harness.has_legacy_parameters = False

    with pytest.raises(NoDataError, match="No parameters stored in Sumo"):
        await harness.run_async()


async def test_assembler_child_without_own_parameters_and_unresolved_parent_raises_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[], unresolved_ensemble_uuid="uuid-deleted", truncated=False)
    harness = _AssemblerHarness({}, chain)
    harness.has_legacy_parameters = False

    with pytest.raises(NoDataError, match="uuid-deleted"):
        await harness.run_async()


async def test_assembler_child_without_own_parameters_and_parent_without_table_raises_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=False)
    harness = _AssemblerHarness({}, chain)
    harness.has_legacy_parameters = False

    with pytest.raises(NoDataError, match="Case B/iter-3 has no standard-result parameters"):
        await harness.run_async()


async def test_assembler_child_with_real_only_table_inherits_from_parent_async() -> None:
    chain = RestartChain(ensemble=CHILD, ancestors=[PARENT], unresolved_ensemble_uuid=None, truncated=False)
    real_only_table = _param_table({}, [0, 1, 2])
    harness = _AssemblerHarness({("case-a", "pred"): [real_only_table], ("case-b", "iter-3"): [PARENT_TABLE]}, chain)

    result = await harness.run_async()

    assert [p.name for p in result.parameters] == ["SENSNAME", "SENSCASE", "KVKH"]
    assert result.parameters[-1].realizations == [0, 1, 2]
    assert not result.warnings


async def test_assembler_non_restart_with_real_only_table_raises_no_parameters_error_async() -> None:
    real_only_table = _param_table({}, [0, 1, 2])
    harness = _AssemblerHarness({("case-a", "pred"): [real_only_table]}, _NO_RESTART)

    with pytest.raises(NoDataError) as exc_info:
        await harness.run_async()

    message = str(exc_info.value)
    assert "does not have any parameters stored in Sumo" in message
    assert "RESTART_FROM_PATH" in message
    assert "DESIGN_MATRIX" in message
