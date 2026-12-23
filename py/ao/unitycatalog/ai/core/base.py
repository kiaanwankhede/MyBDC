"""The client that runs functions of Unity Catalog, as the packages for agents use it."""
import json
from dataclasses import dataclass
from typing import Literal, Optional

_client = None


@dataclass
class FunctionExecutionResult:
    """The result of a function: one value as text, or the rows of a table function as CSV. Or an error."""

    error: Optional[str] = None
    format: Optional[Literal["SCALAR", "CSV"]] = None
    value: Optional[str] = None
    truncated: Optional[bool] = None

    def to_json(self):
        return json.dumps({k: v for k, v in (("error", self.error), ("format", self.format), ("value", self.value), ("truncated", self.truncated)) if v is not None})


def get_uc_function_client():
    """The client that toolkits use when they get none. The first call makes one for this workspace."""
    global _client
    if _client is None:
        from unitycatalog.ai.core.databricks import DatabricksFunctionClient
        _client = DatabricksFunctionClient()
    return _client


def set_uc_function_client(client):
    global _client
    _client = client
