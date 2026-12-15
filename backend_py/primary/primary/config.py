import os
import httpx

from webviz_core_utils.service_bus_destination import ServiceBusDestination
from webviz_core_utils.radix_utils import is_running_on_radix_platform

PSEUDONYM_HMAC_KEY = os.getenv("WEBVIZ_PSEUDONYM_HMAC_KEY")

SMDA_SUBSCRIPTION_KEY = os.environ["WEBVIZ_SMDA_SUBSCRIPTION_KEY"]
ENTERPRISE_SUBSCRIPTION_KEY = os.environ["WEBVIZ_ENTERPRISE_SUBSCRIPTION_KEY"]
SUMO_ENV = os.getenv("WEBVIZ_SUMO_ENV", "prod")
VDS_HOST_ADDRESS = os.environ["WEBVIZ_VDS_HOST_ADDRESS"]

SURFACE_QUERY_URL = "http://surface-query:5001"

# Query Sumo's well-known endpoint to get the resource scopes for the current Sumo environment.
sumo_well_known_dict = httpx.get("https://api.sumo.equinor.com/well-known").json()

GRAPH_SCOPES = ["User.Read", "User.ReadBasic.All"]
RESOURCE_SCOPES_DICT = {
    "sumo": [f"api://{sumo_well_known_dict['envs'][SUMO_ENV]['resource_id']}/access_as_user"],
    "smda": ["api://691a29c5-8199-4e87-80a2-16bd71e831cd/user_impersonation"],
    "ssdl": ["8b6e5eb9-edc8-4086-83cb-afa5cc185b23/user_impersonation"],
    "pdm": ["f2e415dc-d400-4cd4-a801-fa707138a49c/user_impersonation"],
}

SESSION_STORE_FERNET_KEY = os.environ["WEBVIZ_SESSION_STORE_FERNET_KEY"]
REDIS_AUTH_STORE_PASSWORD = os.environ["WEBVIZ_REDIS_AUTH_STORE_PASSWORD"]
REDIS_AUTH_STORE_URL = f"redis://:{REDIS_AUTH_STORE_PASSWORD}@redis-auth-store:6379"
# Redis key prefix for the encrypted auth session store. Shared so the e2e seed script writes to the
# same keys the SessionMiddleware reads (see scripts/seed_e2e_session.py).
AUTH_SESSION_STORE_PREFIX = "auth-sessions:"

REDIS_CACHE_PASSWORD = os.environ["WEBVIZ_REDIS_CACHE_PASSWORD"]
REDIS_CACHE_URL = f"redis://:{REDIS_CACHE_PASSWORD}@redis-cache:6379"


_is_on_radix_platform = is_running_on_radix_platform()


# Config for Cosmos DB
if _is_on_radix_platform:
    COSMOS_DB_URL = os.getenv("WEBVIZ_COSMOS_DB_URL", "https://webviz-db.documents.azure.com:443/")
else:
    COSMOS_DB_URL = os.getenv("WEBVIZ_COSMOS_DB_URL", "https://webviz-dev-db.documents.azure.com:443/")

# Backend will use local cosmos DB emulator when this env. variable is set:
COSMOS_DB_EMULATOR_HOST = os.getenv("WEBVIZ_COSMOS_DB_EMULATOR_HOST")


# Config related to Azure Service Bus
if _is_on_radix_platform:
    _sb_dest = ServiceBusDestination.from_radix_env(queue_role="default")
    SERVICE_BUS_NAMESPACE = _sb_dest.namespace
    SERVICE_BUS_DEFAULT_QUEUE = _sb_dest.queue_name
    SERVICE_BUS_EMULATOR_CONNECTION_STRING = None
else:
    _sb_dest = ServiceBusDestination.for_local_dev(queue_role="default")
    SERVICE_BUS_NAMESPACE = _sb_dest.namespace
    SERVICE_BUS_DEFAULT_QUEUE = _sb_dest.queue_name
    SERVICE_BUS_EMULATOR_CONNECTION_STRING = _sb_dest.emulator_connection_string

SERVICE_BUS_PAYLOAD_FERNET_KEY = os.environ["WEBVIZ_SERVICE_BUS_PAYLOAD_FERNET_KEY"]

# Encryption key used in communication between workers and the primary's internal API
INTERNAL_API_FERNET_KEY = os.environ["WEBVIZ_INTERNAL_API_FERNET_KEY"]
