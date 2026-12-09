from pydantic import BaseModel


class EnsembleScalarResponse(BaseModel):
    """Description/data for a single pre-calculated scalar response in an ensemble"""

    name: str
    isConstant: bool  # all values are equal
    realizations: list[int]
    values: list[float]
