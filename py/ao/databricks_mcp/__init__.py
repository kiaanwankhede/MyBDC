"""A client for the MCP servers of a workspace. A stand-in of MyBDC for the package databricks-mcp."""
import itertools
import re
from types import SimpleNamespace
from urllib.parse import urlsplit

import _wks

__version__ = "0.9.0"
__all__ = ["DatabricksMCPClient", "McpError"]


class McpError(Exception):
    """An error that the MCP server reports. error["data"] can have the address where the user signs in or approves the call."""

    def __init__(self, error):
        super().__init__(error.get("message"))
        self.error = SimpleNamespace(code=error.get("code"), message=error.get("message"), data=error.get("data"))


class DatabricksMCPClient:
    """Lists and calls the tools of one MCP server (JSON-RPC over HTTP)."""

    def __init__(self, server_url, workspace_client=None):
        self.server_url, self.client = server_url, workspace_client
        self._ids = itertools.count(1)
        self._path = urlsplit(server_url).path

    def _rpc(self, method, params=None):
        status, r = _wks.send("POST", self._path, {"jsonrpc": "2.0", "id": next(self._ids), "method": method, "params": params or {}}, self.client)
        if isinstance(r.get("error"), dict):
            raise McpError(r["error"])
        if status >= 400:
            raise _wks.RestError(status, r.get("error_code"), r.get("message") or str(r))
        return r["result"]

    def list_tools(self):
        return [SimpleNamespace(name=t["name"], description=t.get("description"), inputSchema=t["inputSchema"]) for t in self._rpc("tools/list")["tools"]]

    async def alist_tools(self):
        return self.list_tools()

    def call_tool(self, tool_name, arguments=None):
        r = self._rpc("tools/call", {"name": tool_name, "arguments": arguments or {}})
        return SimpleNamespace(content=[SimpleNamespace(type=c.get("type"), text=c.get("text")) for c in r["content"]], isError=bool(r.get("isError")))

    async def acall_tool(self, tool_name, arguments=None):
        return self.call_tool(tool_name, arguments)

    def get_databricks_resources(self):
        """What an agent with this server needs access to, for log_model(resources=...)."""
        from mlflow.models.resources import DatabricksFunction, DatabricksVectorSearchIndex
        m = re.match(r"^/api/2\.0/mcp/(functions|ai-search|vector-search)/([^/]+)/([^/]+)(?:/([^/]+))?", self._path)
        if not m:
            return []
        kind, catalog, schema, one = m.groups()
        names = [one] if one else [t.name.split("__")[-1] for t in self.list_tools()]
        make = (lambda n: DatabricksFunction(function_name=n)) if kind == "functions" else (lambda n: DatabricksVectorSearchIndex(index_name=n))
        return [make(f"{catalog}.{schema}.{n}") for n in names]
