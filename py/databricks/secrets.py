"""databricks.secrets: a Python function of a statement reads a secret of Unity Catalog."""
from pyspark import _eval, _rt

_kept = {}  # the values that the statement has read so far


def get(catalog=None, schema=None, key=None):
    """The value of the secret catalog.schema.key."""
    for name, v in (("catalog", catalog), ("schema", schema), ("key", key)):
        if not isinstance(v, str) or not v:
            raise TypeError(f"get() missing 1 required argument: '{name}'")
    fn = _eval.now["n"] if _eval.now else ""
    at = (fn, catalog.lower(), schema.lower(), key.lower())
    if at not in _kept:
        _kept[at] = _rt.ask("secret", f="udf", cat=catalog, sch=schema, key=key, fn=fn)["v"]
    return _kept[at]
