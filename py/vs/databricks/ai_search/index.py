import json
from datetime import timedelta
from urllib.parse import quote

from databricks.ai_search.utils import plain, wait


class AISearchIndex:
    """One index. Get it with AISearchClient.get_index() and use the same object for all your questions."""

    def __init__(self, login, name, endpoint_name=None):
        self._login, self.name, self.endpoint_name = login, name, endpoint_name
        self._path = "/indexes/" + quote(name, safe="")

    def __repr__(self):
        return f"{type(self).__name__}(name={self.name!r}, endpoint_name={self.endpoint_name!r})"

    def describe(self):
        return self._login.call("GET", self._path)

    def sync(self):
        """Brings the changes of the source table into the index. For Delta Sync indexes with the pipeline type TRIGGERED."""
        return self._login.call("POST", self._path + "/sync", {})

    def wait_until_ready(self, verbose=False, timeout=timedelta(hours=24), wait_for_updates=False):
        busy = ("ONLINE_TRIGGERED_UPDATE", "PROVISIONING_INITIAL_SNAPSHOT")

        def good(r):
            s = r["status"]
            return True if s.get("ready") and not (wait_for_updates and s["detailed_state"] in busy) else f"{s['detailed_state']}. {s.get('message', '')}".strip()

        wait(self.describe, good, lambda r: r["status"]["detailed_state"] == "OFFLINE_FAILED", f"Index {self.name}", verbose, timeout)

    def similarity_search(self, columns, query_vector=None, query_text=None, filters=None, num_results=5, debug_level=1, score_threshold=None, query_type=None,
                          columns_to_rerank=None, disable_notice=False, reranker=None, query_columns=None, facets=None, sort_columns=None):
        """Finds the rows that fit to a text or to a vector.

        filters: a dictionary for standard endpoints, a text like SQL for storage-optimized endpoints.
        query_type: ANN (by meaning), HYBRID (by meaning and words) or FULL_TEXT (by words).
        """
        if query_text is None and query_vector is None and filters is None:
            raise ValueError("Give query_text, query_vector or filters.")
        body = {"columns": list(columns), "num_results": num_results, "debug_level": debug_level}
        if query_text is not None:
            body["query_text"] = query_text
        if query_vector is not None:
            body["query_vector"] = [float(v) for v in query_vector]
        if filters is not None:
            body["filters_json"] = filters if isinstance(filters, str) else json.dumps(filters, default=plain)
        if columns_to_rerank and not reranker:
            body["columns_to_rerank"] = list(columns_to_rerank)
        more = {"score_threshold": score_threshold, "query_type": query_type and query_type.upper(), "reranker": reranker and reranker.to_dict(), "query_columns": query_columns, "facets": facets, "sort_columns": sort_columns}
        body.update({k: v for k, v in more.items() if v})
        r = self._login.call("POST", self._path + "/query", body)
        token = r.pop("next_page_token", None)
        while token:
            p = self._login.call("POST", self._path + "/query-next-page", {"endpoint_name": self.endpoint_name, "page_token": token})
            r["result"]["data_array"] += p["result"].get("data_array", [])
            r["result"]["row_count"] += p["result"]["row_count"]
            token = p.get("next_page_token")
        return r

    def upsert(self, inputs):
        """Adds rows, or replaces those with the same primary key. For Direct Access indexes."""
        if not isinstance(inputs, list):
            raise ValueError("inputs must be a list of dictionaries.")
        return self._login.call("POST", self._path + "/upsert-data", {"inputs_json": json.dumps(inputs, default=plain)})

    def delete(self, primary_keys):
        """Deletes rows by their primary key. For Direct Access indexes."""
        if not isinstance(primary_keys, list):
            raise ValueError("primary_keys must be a list.")
        return self._login.call("DELETE", self._path + "/delete-data", {"primary_keys": [str(k) for k in primary_keys]})

    def scan(self, num_results=10, last_primary_key=None):
        """Reads the rows in the order of the primary key, page by page."""
        body = {"num_results": num_results}
        if last_primary_key is not None:
            body["last_primary_key"] = str(last_primary_key)
        return self._login.call("POST", self._path + "/scan", body)
