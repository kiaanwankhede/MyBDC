"""The OpenAI client for a workspace, with tools from Unity Catalog and from MCP servers.

A stand-in of MyBDC for the package databricks-openai: the same names, written for this practice copy. The models that answer are those of the workspace.
"""
from databricks_openai.mcp_server_toolkit import McpServerToolkit, ToolInfo
from databricks_openai.utils.clients import AsyncDatabricksOpenAI, DatabricksOpenAI
from databricks_openai.vector_search_retriever_tool import VectorSearchRetrieverTool
from unitycatalog.ai.core.base import get_uc_function_client, set_uc_function_client
from unitycatalog.ai.core.databricks import DatabricksFunctionClient
from unitycatalog.ai.openai.toolkit import UCFunctionToolkit

__version__ = "0.19.0"
__all__ = ["AsyncDatabricksOpenAI", "DatabricksFunctionClient", "DatabricksOpenAI", "McpServerToolkit", "ToolInfo", "UCFunctionToolkit", "VectorSearchRetrieverTool", "get_uc_function_client", "set_uc_function_client"]
