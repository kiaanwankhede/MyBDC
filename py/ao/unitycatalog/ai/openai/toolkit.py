"""Functions of Unity Catalog as tools for the OpenAI client. A stand-in of MyBDC for the package unitycatalog-openai."""
import _wks
from unitycatalog.ai.core.base import get_uc_function_client


class UCFunctionToolkit:
    """Describes functions for a model. A name can stand for a whole schema: catalog.schema.*"""

    def __init__(self, function_names=None, *, client=None, filter_accessible_functions=False, **kwargs):
        self.function_names = list(function_names or [])
        self.client = client or get_uc_function_client()
        self.filter_accessible_functions = filter_accessible_functions
        self.tools_dict = {}
        for name in self.function_names:
            r = _wks.ask("tool", f="spec", p=name, all=not filter_accessible_functions)["v"]
            for full, spec in r:
                f = dict(spec["function"])
                f["parameters"] = {**f["parameters"], "additionalProperties": False}
                self.tools_dict[full] = {"type": "function", "function": {"name": f["name"], "strict": True, "description": f["description"], "parameters": f["parameters"]}}

    @property
    def tools(self):
        return list(self.tools_dict.values())
