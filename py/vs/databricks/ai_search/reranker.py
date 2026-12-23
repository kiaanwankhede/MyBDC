class DatabricksReranker:
    """Sorts the results of a search again: a model reads the question together with the text of these columns."""

    model = "databricks_reranker"

    def __init__(self, columns_to_rerank):
        if not columns_to_rerank:
            raise ValueError("columns_to_rerank needs at least one column.")
        self.columns_to_rerank = list(columns_to_rerank)

    def to_dict(self):
        return {"model": self.model, "parameters": {"columns_to_rerank": self.columns_to_rerank}}
