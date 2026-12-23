"""A tool that searches in an index of AI Search, for agents with the OpenAI client."""
import json

import _wks
from databricks.ai_search.client import AISearchClient

SPEC = {
    "query": {"type": "string", "description": "What to look for, as a complete question or a few words"},
    "filters": {
        "type": "array",
        "description": "Only rows whose columns have these values. A key is the name of a column, also with an operator behind it, for example \"year >=\"",
        "items": {"type": "object", "properties": {"key": {"type": "string"}, "value": {"type": "string"}}, "required": ["key", "value"]},
    },
}


class VectorSearchRetrieverTool:
    """Describes the search for a model (.tool) and runs it (.execute())."""

    def __init__(self, index_name, num_results=5, columns=None, filters=None, query_type="ANN", tool_name=None, tool_description=None, include_metadata=False, include_score=False, workspace_client=None,
                 doc_uri=None, primary_key=None, text_column=None, embedding_model_name=None, dynamic_filter=False, reranker=None):
        if dynamic_filter and filters:
            raise ValueError("Use either filters or dynamic_filter, not both.")
        host, token = _wks.login(workspace_client)
        self._index = AISearchClient(host, token, disable_notice=True).get_index(index_name=index_name)
        self._about = d = self._index.describe()
        spec = d.get("delta_sync_index_spec") or d.get("direct_access_index_spec") or {}
        source = (spec.get("embedding_source_columns") or [{}])[0]
        self._managed, self._words = bool(source), d.get("index_subtype") == "FULL_TEXT"
        if self._managed and text_column and text_column != source["name"]:
            raise ValueError(f"The index {index_name} computes its vectors from the column {source['name']}. Leave text_column out.")
        if not self._managed and not text_column:
            raise ValueError("text_column is needed: the index does not know which column has the text.")
        if not self._managed and not self._words and not embedding_model_name:
            raise ValueError("embedding_model_name is needed: the index has vectors of your own, so the question needs the same model.")
        self.index_name, self.num_results, self.filters, self.query_type = index_name, num_results, filters, "FULL_TEXT" if self._words else query_type
        self.include_metadata, self.include_score, self.workspace_client, self.doc_uri, self.reranker = include_metadata, include_score, workspace_client, doc_uri, reranker
        self.text_column, self.embedding_model_name, self.primary_key = source.get("name") or text_column, embedding_model_name, primary_key or d["primary_key"]
        self.columns = list(dict.fromkeys([self.primary_key, self.text_column, *([doc_uri] if doc_uri else []), *(columns or [])]))
        self.tool_name = tool_name or index_name.replace(".", "__")[-64:]
        self.tool_description = tool_description or f"Searches the index {index_name}{' of the table ' + spec['source_table'] if spec.get('source_table') else ''} and returns the rows that fit best to a question."
        props = SPEC if dynamic_filter else {"query": SPEC["query"]}
        self.tool = {"type": "function", "function": {"name": self.tool_name, "description": self.tool_description, "parameters": {"type": "object", "properties": props, "required": ["query"], "additionalProperties": False}}}
        self._model = embedding_model_name or source.get("model_endpoint_name_for_query") or source.get("embedding_model_endpoint_name")

    @property
    def resources(self):
        """What a served agent needs: declare it with log_model(resources=...)."""
        from mlflow.models.resources import DatabricksServingEndpoint, DatabricksVectorSearchIndex

        return [DatabricksVectorSearchIndex(index_name=self.index_name), *([DatabricksServingEndpoint(endpoint_name=self._model)] if self._model else [])]

    def _filters(self, given):
        if given is None:
            return self.filters
        items = {(f["key"] if isinstance(f, dict) else f.key): (f["value"] if isinstance(f, dict) else f.value) for f in given} if isinstance(given, list) else dict(given)
        return {**(self.filters or {}), **items}

    def execute(self, query, filters=None, openai_client=None, **kwargs):
        """Searches and returns a list of documents: {"page_content": text, "metadata": {...}}."""
        import mlflow

        args = {"columns": self.columns, "num_results": self.num_results, "query_type": self.query_type, "filters": self._filters(filters), "reranker": self.reranker, **kwargs}
        if self._managed or self._words or args["query_type"].upper() != "ANN":
            args["query_text"] = query
        if not self._managed and not self._words:
            if openai_client is None:
                from databricks_openai import DatabricksOpenAI

                openai_client = DatabricksOpenAI(workspace_client=self.workspace_client)
            args["query_vector"] = openai_client.embeddings.create(input=query, model=self.embedding_model_name).data[0].embedding
        with mlflow.start_span(name=self.tool_name, span_type="RETRIEVER", attributes={"index_name": self.index_name}) as span:
            span.set_inputs({"query": query, **({"filters": args["filters"]} if args["filters"] else {})})
            r = self._index.similarity_search(**args)
            names = [c["name"] for c in r["manifest"]["columns"]]
            docs = []
            for row in r["result"].get("data_array", []):
                d = dict(zip(names, row))
                score, text = d.pop("score", None), d.pop(self.text_column, "")
                if self.doc_uri:
                    d["doc_uri"] = d.pop(self.doc_uri)
                docs.append({"page_content": text, "metadata": {**d, **({"score": score} if self.include_score else {})}})
            span.set_outputs(docs)
        return docs

    def __repr__(self):
        return f"VectorSearchRetrieverTool({json.dumps({'index_name': self.index_name, 'tool_name': self.tool_name})})"
