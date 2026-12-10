import json

import numpy as np
import pyarrow as pa
import pytest

from webviz_services.sumo_access.parameter_access import create_ensemble_parameter_from_standard_result


def _make_parameter_table(values: list, distribution: str, value_type: pa.DataType) -> pa.Table:
    metadata = {b"group": json.dumps("GROUP").encode(), b"distribution": json.dumps(distribution).encode()}
    schema = pa.schema(
        [
            pa.field("REAL", pa.int64()),
            pa.field("PARAM", value_type, metadata=metadata),
        ]
    )
    return pa.table({"REAL": list(range(len(values))), "PARAM": values}, schema=schema)


def test_raw_float_column_with_log_uniform_like_values_is_continuous_and_logarithmic() -> None:
    values = np.logspace(-3, 2, 50).tolist()
    parameter = create_ensemble_parameter_from_standard_result(
        "PARAM", _make_parameter_table(values, "raw", pa.float64())
    )

    assert parameter.is_discrete is False
    assert parameter.is_logarithmic is True


def test_raw_float_column_with_log_normal_like_values_is_logarithmic() -> None:
    rng = np.random.default_rng(seed=42)
    values = np.exp(rng.normal(loc=0.0, scale=1.5, size=200)).tolist()
    parameter = create_ensemble_parameter_from_standard_result(
        "PARAM", _make_parameter_table(values, "raw", pa.float64())
    )

    assert parameter.is_discrete is False
    assert parameter.is_logarithmic is True


def test_raw_float_column_with_uniform_like_values_is_continuous_and_not_logarithmic() -> None:
    values = np.linspace(1.0, 1000.0, 50).tolist()
    parameter = create_ensemble_parameter_from_standard_result(
        "PARAM", _make_parameter_table(values, "raw", pa.float64())
    )

    assert parameter.is_discrete is False
    assert parameter.is_logarithmic is False


def test_raw_float_column_with_normal_like_values_is_not_logarithmic() -> None:
    rng = np.random.default_rng(seed=42)
    values = rng.normal(loc=50.0, scale=15.0, size=200).tolist()
    parameter = create_ensemble_parameter_from_standard_result(
        "PARAM", _make_parameter_table(values, "raw", pa.float64())
    )

    assert parameter.is_discrete is False
    assert parameter.is_logarithmic is False


def test_raw_float_column_spanning_less_than_one_decade_is_not_logarithmic() -> None:
    values = np.logspace(0, 0.9, 50).tolist()
    parameter = create_ensemble_parameter_from_standard_result(
        "PARAM", _make_parameter_table(values, "raw", pa.float64())
    )

    assert parameter.is_logarithmic is False


def test_raw_float_column_with_non_positive_values_is_not_logarithmic() -> None:
    values = np.logspace(-3, 2, 50).tolist()
    values[0] = -1.0
    parameter = create_ensemble_parameter_from_standard_result(
        "PARAM", _make_parameter_table(values, "raw", pa.float64())
    )

    assert parameter.is_logarithmic is False


def test_raw_float_column_ignores_nan_values_in_heuristic() -> None:
    values = np.logspace(-3, 2, 50).tolist() + [float("nan")] * 3
    parameter = create_ensemble_parameter_from_standard_result(
        "PARAM", _make_parameter_table(values, "raw", pa.float64())
    )

    assert parameter.is_discrete is False
    assert parameter.is_logarithmic is True


def test_raw_float_column_with_few_unique_values_is_discrete() -> None:
    values = [0.1, 1.0, 10.0] * 10
    parameter = create_ensemble_parameter_from_standard_result(
        "PARAM", _make_parameter_table(values, "raw", pa.float64())
    )

    assert parameter.is_discrete is True
    assert parameter.is_logarithmic is False


@pytest.mark.parametrize(
    "values, value_type",
    [
        (list(range(1, 21)), pa.int64()),
        ([f"case_{i}" for i in range(20)], pa.string()),
    ],
)
def test_raw_non_float_column_is_discrete(values: list, value_type: pa.DataType) -> None:
    parameter = create_ensemble_parameter_from_standard_result(
        "PARAM", _make_parameter_table(values, "raw", value_type)
    )

    assert parameter.is_discrete is True
    assert parameter.is_logarithmic is False


@pytest.mark.parametrize(
    "distribution, expected_discrete, expected_logarithmic",
    [
        ("uniform", False, False),
        ("logunif", False, True),
        ("lognormal", False, True),
        ("dunif", True, False),
    ],
)
def test_known_distributions_are_not_affected_by_value_heuristic(
    distribution: str, expected_discrete: bool, expected_logarithmic: bool
) -> None:
    # Log-uniform-like values should not change the classification of parameters with a known distribution
    values = np.logspace(-3, 2, 50).tolist()
    parameter = create_ensemble_parameter_from_standard_result(
        "PARAM", _make_parameter_table(values, distribution, pa.float64())
    )

    assert parameter.is_discrete is expected_discrete
    assert parameter.is_logarithmic is expected_logarithmic
