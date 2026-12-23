from databricks.ai_search.client import AISearchClient
from databricks.vector_search.index import VectorSearchIndex


class VectorSearchClient(AISearchClient):
    """The client with its older name. New code uses databricks.ai_search.client.AISearchClient."""

    _index = VectorSearchIndex
