import logging

from fastapi import APIRouter, Depends, Query

from webviz_services.sumo_access.scalar_response_access import ScalarResponseAccess
from webviz_services.utils.authenticated_user import AuthenticatedUser

from primary.auth.auth_helper import AuthHelper
from primary.middleware.cache_control_middleware import cache_time, CacheTime

from . import schemas, converters

LOGGER = logging.getLogger(__name__)

router = APIRouter()


@router.get("/scalar_responses/")
@cache_time(CacheTime.LONG)
async def get_scalar_responses(
    authenticated_user: AuthenticatedUser = Depends(AuthHelper.get_authenticated_user),
    case_uuid: str = Query(description="Sumo case uuid"),
    ensemble_name: str = Query(description="Ensemble name"),
) -> list[schemas.EnsembleScalarResponse]:
    """Get the pre-calculated scalar responses for an ensemble. Returns an empty list if the ensemble has none."""
    access = ScalarResponseAccess.from_ensemble_name(
        authenticated_user.get_sumo_access_token(), case_uuid, ensemble_name
    )
    scalar_responses = await access.get_scalar_responses_async()

    return converters.to_api_scalar_responses(scalar_responses)
