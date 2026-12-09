from webviz_services.sumo_access.scalar_response_types import EnsembleScalarResponse

from . import schemas


def to_api_scalar_responses(scalar_responses: list[EnsembleScalarResponse]) -> list[schemas.EnsembleScalarResponse]:
    """
    Convert Sumo ensemble scalar responses to API ensemble scalar responses
    """
    return [
        schemas.EnsembleScalarResponse(
            name=scalar_response.name,
            isConstant=scalar_response.is_constant,
            realizations=scalar_response.realizations,
            values=scalar_response.values,
        )
        for scalar_response in scalar_responses
    ]
