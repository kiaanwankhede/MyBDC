import json
from datetime import timedelta
from urllib.parse import quote

from databricks.ai_search.exceptions import AISearchException
from databricks.ai_search.index import AISearchIndex
from databricks.ai_search.utils import Login, wait


def _set(**fields):
    return {k: v for k, v in fields.items() if v is not None}


class AISearchClient:
    """Creates and finds endpoints and indexes. In a notebook it needs no arguments: it uses the login of the notebook."""

    _index = AISearchIndex

    def __init__(self, workspace_url=None, personal_access_token=None, service_principal_client_id=None, service_principal_client_secret=None, disable_notice=False, **more):
        self._login = Login(workspace_url, personal_access_token, service_principal_client_id, service_principal_client_secret)
        self.workspace_url = self._login.host
        if self._login.own and not disable_notice:
            print("[NOTICE] The client uses the token of this notebook, which is meant for development. Use a service principal in production. disable_notice=True hides this text.")

    # endpoints
    def _endpoint(self, name):
        return "/endpoints/" + quote(name, safe="")

    def create_endpoint(self, name, endpoint_type="STANDARD", budget_policy_id=None, usage_policy_id=None, target_qps=None, min_qps=None):
        return self._login.call("POST", "/endpoints", _set(name=name, endpoint_type=endpoint_type, budget_policy_id=budget_policy_id, usage_policy_id=usage_policy_id, target_qps=target_qps if target_qps is not None else min_qps))

    def create_endpoint_and_wait(self, name, endpoint_type="STANDARD", budget_policy_id=None, usage_policy_id=None, target_qps=None, min_qps=None, verbose=False, timeout=timedelta(hours=1)):
        self.create_endpoint(name, endpoint_type, budget_policy_id, usage_policy_id, target_qps, min_qps)
        return self.wait_for_endpoint(name, verbose, timeout)

    def wait_for_endpoint(self, name, verbose=False, timeout=timedelta(hours=1)):
        state = lambda r: r["endpoint_status"]["state"]
        return wait(lambda: self.get_endpoint(name), lambda r: state(r) == "ONLINE" or state(r), lambda r: state(r) == "OFFLINE", f"Endpoint {name}", verbose, timeout)

    def get_endpoint(self, name):
        return self._login.call("GET", self._endpoint(name))

    def list_endpoints(self):
        return self._login.call("GET", "/endpoints")

    def delete_endpoint(self, name):
        return self._login.call("DELETE", self._endpoint(name))

    def update_endpoint(self, name, target_qps=None, min_qps=None):
        return {"endpoint": self._login.call("PATCH", self._endpoint(name), _set(target_qps=target_qps if target_qps is not None else min_qps))}

    def update_endpoint_budget_policy(self, name, budget_policy_id):
        return self._login.call("PATCH", self._endpoint(name) + "/budget-policy", {"budget_policy_id": budget_policy_id})

    def update_endpoint_custom_tags(self, name, custom_tags):
        return self._login.call("PATCH", self._endpoint(name) + "/tags", {"custom_tags": custom_tags})

    # indexes
    def create_delta_sync_index(self, endpoint_name, index_name, primary_key, source_table_name, pipeline_type, embedding_dimension=None, embedding_vector_column=None, embedding_source_column=None,
                                embedding_model_endpoint_name=None, sync_computed_embeddings=False, columns_to_sync=None, model_endpoint_name_for_query=None, budget_policy_id=None, usage_policy_id=None,
                                index_subtype=None, columns_to_index=None):
        """An index that follows a table. Name the column with the text and a model, or the column with vectors and their dimension."""
        spec = {"source_table": source_table_name, "pipeline_type": pipeline_type}
        if embedding_source_column:
            spec["embedding_source_columns"] = [_set(name=embedding_source_column, embedding_model_endpoint_name=embedding_model_endpoint_name, model_endpoint_name_for_query=model_endpoint_name_for_query)]
        if embedding_vector_column:
            spec["embedding_vector_columns"] = [_set(name=embedding_vector_column, embedding_dimension=embedding_dimension)]
        if sync_computed_embeddings:
            spec["embedding_writeback_table"] = f"{index_name}_writeback_table"
        spec.update(_set(columns_to_sync=columns_to_sync, columns_to_index=columns_to_index, budget_policy_id=budget_policy_id or usage_policy_id))
        self._login.call("POST", "/indexes", _set(name=index_name, endpoint_name=endpoint_name, primary_key=primary_key, index_type="DELTA_SYNC", index_subtype=index_subtype, delta_sync_index_spec=spec))
        return self._index(self._login, index_name, endpoint_name)

    def create_delta_sync_index_and_wait(self, *args, verbose=False, timeout=timedelta(days=1), **kwargs):
        index = self.create_delta_sync_index(*args, **kwargs)
        index.wait_until_ready(verbose, timeout)
        return index

    def create_direct_access_index(self, endpoint_name, index_name, primary_key, embedding_dimension, embedding_vector_column, schema, embedding_model_endpoint_name=None, budget_policy_id=None, usage_policy_id=None):
        """An index without a source table: your program writes the rows with upsert() and deletes them with delete()."""
        spec = {"embedding_vector_columns": [{"name": embedding_vector_column, "embedding_dimension": embedding_dimension}], "schema_json": json.dumps(schema), **_set(budget_policy_id=budget_policy_id or usage_policy_id)}
        self._login.call("POST", "/indexes", {"name": index_name, "endpoint_name": endpoint_name, "primary_key": primary_key, "index_type": "DIRECT_ACCESS", "direct_access_index_spec": spec})
        return self._index(self._login, index_name, endpoint_name)

    def get_index(self, endpoint_name=None, index_name=None):
        if not index_name:
            raise ValueError("index_name is missing. It has the form catalog.schema.name.")
        r = self._login.call("GET", "/indexes/" + quote(index_name, safe=""))
        return self._index(self._login, r["name"], r["endpoint_name"])

    def list_indexes(self, name):
        rows, token = [], ""
        while token is not None:
            r = self._login.call("GET", f"/indexes?endpoint_name={quote(name, safe='')}" + (f"&page_token={quote(token)}" if token else ""))
            rows += r.get("vector_indexes", [])
            token = r.get("next_page_token")
        return {"vector_indexes": rows}

    def delete_index(self, endpoint_name=None, index_name=None):
        if not index_name:
            raise ValueError("index_name is missing. It has the form catalog.schema.name.")
        return self._login.call("DELETE", "/indexes/" + quote(index_name, safe=""))

    def update_index_budget_policy(self, index_name, budget_policy_id):
        return self._login.call("PATCH", "/indexes/" + quote(index_name, safe="") + "/budget-policy", {"budget_policy_id": budget_policy_id})

    def index_exists(self, endpoint_name=None, index_name=None):
        try:
            self.get_index(endpoint_name, index_name)
            return True
        except AISearchException as e:
            if e.status_code == 404:
                return False
            raise
