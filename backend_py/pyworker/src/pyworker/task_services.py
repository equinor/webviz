from dataclasses import dataclass

from webviz_services.utils.data_encryption import DataEncryption

from .utils.sumo_access_token_fetcher import SumoAccessTokenFetcher


@dataclass(frozen=True)
class TaskServices:
    sb_payload_encryption: DataEncryption
    sumo_access_token_fetcher: SumoAccessTokenFetcher
