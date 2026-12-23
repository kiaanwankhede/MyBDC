"""Requests to the workspace."""
import json
from urllib.parse import quote

from _mlf import facts, page


class RestError(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status, self.error_code = status, code


def call(verb, path, body=None):
    f = facts()
    status, _, data = page(verb, f"https://{f['host']}{path}", {"Authorization": f"Bearer {f['token']}", "Content-Type": "application/json"}, None if body is None else json.dumps(body))
    r = json.loads(data or b"{}")
    if status >= 400:
        raise RestError(status, r.get("error_code"), r.get("message") or str(r))
    return r


_known = {}


def table(name, fresh=True):
    """What Unity Catalog knows about a table: columns, keys, tags."""
    if not fresh and name in _known:
        return _known[name]
    parts = name.replace("`", "").split(".")
    if len(parts) != 3:
        raise ValueError(f"'{name}' is not the full name of a feature table in Unity Catalog. Use <catalog>.<schema>.<table>.")
    r = call("GET", f"/api/2.1/unity-catalog/tables/{quote('.'.join(parts))}")
    key = next((c["primary_key_constraint"] for c in r.get("table_constraints", []) if "primary_key_constraint" in c), None)
    if key is None:
        raise ValueError(f"The table '{name}' has no primary key, so it is not a feature table. The owner of the table can add one: ALTER TABLE {name} ADD CONSTRAINT {parts[2]}_pk PRIMARY KEY (<columns>).")
    times = list(key.get("timeseries_columns") or [])
    _known[name] = {"name": ".".join(parts), "id": r.get("table_id"), "comment": r.get("comment") or "", "at": r.get("created_at"), "types": {c["name"]: c["type_text"] for c in r["columns"]},
                    "keys": [k for k in key["child_columns"] if k not in times], "times": times, "all_keys": list(key["child_columns"]), "partitions": [c["name"] for c in r["columns"] if c.get("partition_index") is not None]}
    return _known[name]
