from dataclasses import dataclass


@dataclass
class EnsembleScalarResponse:
    """Description/data for a single pre-calculated scalar response in an ensemble.

    Scalar responses are values posted by forward model steps during the ERT run (e.g. a misfit score)
    and uploaded to Sumo as one table per ensemble, with one row per realization and one column per response.
    """

    name: str
    is_constant: bool  # all values are equal
    realizations: list[int]
    values: list[float]
