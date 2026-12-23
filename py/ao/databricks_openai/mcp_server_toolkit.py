"""Tools of an MCP server in the format of the OpenAI client."""
from dataclasses import dataclass
from typing import Any, Callable

from databricks_mcp import DatabricksMCPClient

import _wks


@dataclass
class ToolInfo:
    """One tool: its name, the description for the model, and the function that runs it."""

    name: str
    spec: dict
    execute: Callable[..., Any]


class McpServerToolkit:
    """The tools of one MCP server, by its address."""

    def __init__(self, url, name=None, workspace_client=None):
        self.url, self.name = url, name
        self._client = DatabricksMCPClient(url, workspace_client)

    @classmethod
    def from_uc_function(cls, catalog, schema, function_name=None, name=None, workspace_client=None):
        """The functions of a schema in Unity Catalog, or one of them."""
        path = "/".join(x for x in (catalog, schema, function_name) if x)
        return cls(f"{_wks.login(workspace_client)[0]}/api/2.0/mcp/functions/{path}", name, workspace_client)

    @classmethod
    def from_vector_search(cls, catalog, schema, index_name=None, name=None, workspace_client=None):
        """The indexes of a schema in AI Search, or one of them."""
        path = "/".join(x for x in (catalog, schema, index_name) if x)
        return cls(f"{_wks.login(workspace_client)[0]}/api/2.0/mcp/ai-search/{path}", name, workspace_client)

    def get_tools(self):
        """Asks the server for its tools."""
        out = []
        for t in self._client.list_tools():
            name = f"{self.name}__{t.name}" if self.name else t.name
            spec = {"type": "function", "function": {"name": name[-64:], "description": t.description or t.name, "parameters": t.inputSchema}}
            out.append(ToolInfo(name=name[-64:], spec=spec, execute=self._run(t.name)))
        return out

    async def aget_tools(self):
        return self.get_tools()

    def _run(self, tool):
        def execute(**args):
            r = self._client.call_tool(tool, args)
            text = "\n".join(c.text for c in r.content if getattr(c, "text", None))
            if r.isError:
                raise RuntimeError(text or f"The tool {tool} failed.")
            return text
        execute.__name__ = tool
        return execute
