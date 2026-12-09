import pyarrow as pa
import pytest

from webviz_services.service_exceptions import InvalidDataError
from webviz_services.sumo_access.scalar_response_access import scalar_responses_table_to_ensemble_scalar_responses


def test_table_to_scalar_responses_one_response_per_column() -> None:
    table = pa.table(
        {
            "REAL": pa.array([0, 1, 2], type=pa.int32()),
            "score": pa.array([1.5, 2.5, 3.5], type=pa.float64()),
            "misfit": pa.array([10.0, 10.0, 10.0], type=pa.float64()),
        }
    )

    responses = scalar_responses_table_to_ensemble_scalar_responses(table)

    assert [r.name for r in responses] == ["score", "misfit"]
    assert responses[0].realizations == [0, 1, 2]
    assert responses[0].values == [1.5, 2.5, 3.5]
    assert responses[0].is_constant is False
    assert responses[1].is_constant is True


def test_table_to_scalar_responses_skips_null_values() -> None:
    table = pa.table(
        {
            "REAL": pa.array([0, 1, 2], type=pa.int32()),
            "score": pa.array([1.5, None, 3.5], type=pa.float64()),
        }
    )

    responses = scalar_responses_table_to_ensemble_scalar_responses(table)

    assert responses[0].realizations == [0, 2]
    assert responses[0].values == [1.5, 3.5]


def test_table_to_scalar_responses_casts_integer_columns_to_float() -> None:
    table = pa.table({"REAL": pa.array([0, 1], type=pa.int32()), "count": pa.array([1, 2], type=pa.int64())})

    responses = scalar_responses_table_to_ensemble_scalar_responses(table)

    assert responses[0].values == [1.0, 2.0]
    assert all(isinstance(v, float) for v in responses[0].values)


def test_table_to_scalar_responses_requires_real_column() -> None:
    table = pa.table({"score": pa.array([1.5], type=pa.float64())})

    with pytest.raises(InvalidDataError):
        scalar_responses_table_to_ensemble_scalar_responses(table)


def test_table_to_scalar_responses_rejects_non_numeric_columns() -> None:
    table = pa.table({"REAL": pa.array([0], type=pa.int32()), "label": pa.array(["a"], type=pa.string())})

    with pytest.raises(InvalidDataError):
        scalar_responses_table_to_ensemble_scalar_responses(table)
