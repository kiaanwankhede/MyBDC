"""Runs the Python functions of a statement. The page sends the arguments and gets the values back."""
import json
import sys
import traceback

from pyspark import _rt
from pyspark.sql.types import BinaryType, BooleanType, FractionalType, IntegralType, StringType, StructField, StructType, _from_wire, _parse, _reader, _same, _text, _writer

_uc = {}
now = None  # the function of Unity Catalog that runs at the moment (databricks/secrets.py asks)


class _Convert(Exception):
    pass


def _trace(e):
    """The part of a traceback that belongs to code of the person."""
    if isinstance(e, _Convert):
        return f"Traceback (most recent call last):\npyarrow.lib.ArrowInvalid: {e}\n"
    tb = e.__traceback__
    while tb and "/pyspark/" in tb.tb_frame.f_code.co_filename.replace("\\", "/"):
        tb = tb.tb_next
    if tb is None:
        return "Traceback (most recent call last):\n" + "".join(traceback.format_exception_only(type(e), e))
    return "".join(traceback.format_exception(type(e), e, tb))


def _read():
    """The module that gives secrets to functions, when one of them has loaded it."""
    return sys.modules.get("databricks.secrets")


def _error(e, uc=None, call=""):
    r = _error1(e, uc, call)
    for v in (_read()._kept.values() if _read() else ()):
        r = {k: x.replace(v, "[REDACTED]") if v and isinstance(x, str) else x for k, x in r.items()}
    return r


def _error1(e, uc=None, call=""):
    if hasattr(e, "getErrorClass") and getattr(e, "_page", False):
        return {"cls": e.getErrorClass() or "", "msg": e._message, "state": e.getSqlState() or ""}
    if uc is not None:
        tb = [f'  File "<udfbody>", line {f.lineno - uc.get("off", 0)}, in {"main" if f.name == "_main" else f.name}' for f in traceback.extract_tb(e.__traceback__) if f.filename == "<udfbody>"]
        return {"cls": "UDF_USER_CODE_ERROR.GENERIC", "state": "39000", "msg": f"Execution of function {uc['n']}({call}) failed.\n== Error ==\n{type(e).__name__}: {e}\n== Stacktrace ==\n" + "\n".join(tb)}
    text = "\n  An exception was thrown from the Python worker. Please see the stack trace below.\n" + _trace(e)
    return {"cls": "UDF_USER_CODE_ERROR.GENERIC", "state": "39000", "msg": text, "full": text, "py": "PythonException"}


def _result(t):
    """How a value of a Python function gets the type of the function."""
    w = _writer(t)
    if isinstance(t, StringType):
        return lambda v: None if v is None else v if isinstance(v, str) else str(v)
    if isinstance(t, IntegralType):
        def num(v):
            if v is None or type(v) is int:
                return v
            if isinstance(v, str):
                raise _Convert(f"Could not convert '{v}' with type str: tried to convert to {_arrow(t)}")
            return int(v)
        return num
    if isinstance(t, BooleanType):
        return lambda v: None if v is None else bool(v)
    if isinstance(t, FractionalType):
        def frac(v):
            if isinstance(v, str):
                raise _Convert(f"Could not convert '{v}' with type str: tried to convert to {_arrow(t)}")
            return w(v)
        return frac
    if isinstance(t, BinaryType):
        return w
    return w


def _arrow(t):
    return {"int": "int32", "bigint": "int64", "smallint": "int16", "tinyint": "int8", "double": "double", "float": "float"}.get(t.simpleString(), t.simpleString())


def _body(uc):
    """The function of the Unity Catalog: its text is the body of a function."""
    key = "\0".join([uc["n"], uc["body"], uc.get("h") or "", *(uc.get("sec") or [])])  # after a change of a secret the function starts again
    f = _uc.get(key)
    if f is None:
        lines = uc["body"].strip("\n").split("\n")
        pad = min((len(x) - len(x.lstrip()) for x in lines if x.strip()), default=0)
        g = {"__name__": "udf"}
        if uc.get("h"):
            exec(compile("\n".join(x[pad:] for x in lines), "<udfbody>", "exec"), g)
            f = g.get(uc["h"])
            if not callable(f):
                raise NameError(f"name '{uc['h']}' is not defined. The HANDLER clause must name a function of the body.")
        else:
            uc["off"] = 1
            exec(compile(f"def _main({', '.join(uc['ps'])}):\n" + "\n".join(" " + x[pad:] for x in lines), "<udfbody>", "exec"), g)
            f = g["_main"]
        _uc[key] = f
    if not uc.get("h"):
        uc["off"] = 1
    return f


def _plain(x):
    """numpy values as Python values."""
    return x.tolist() if type(x).__module__ == "numpy" else None if type(x).__name__ in ("NaTType", "NAType") or (isinstance(x, float) and x != x) else x


def _batch(b):
    if "script" in b:
        import _proc
        return {"v": _proc.script(**b["script"])}
    kind = b.get("kind") or "py"
    if b.get("table"):
        return _table(b, kind)
    uc = b.get("uc")
    if uc:
        global now
        old, now = now, uc
        try:
            return _calls(b, kind, uc, _body(uc))
        except _rt.Stop:
            raise
        except Exception as e:
            return {"err": _error(e, uc)}
        finally:
            now = old
    return _calls(b, kind, None, _rt.fns[b["id"]][1])


def _calls(b, kind, uc, f):
    ts = [_from_wire(t) for t in b["ts"]]
    ret = _from_wire(b["ret"])
    nm = b.get("nm") or []
    out = _result(ret)
    cut = len(ts) - len(nm)
    if kind == "py":
        rd = [_reader(t) or _same for t in ts]
        res = []
        for row in b["vs"]:
            a = [g(v) for g, v in zip(rd, row)]
            try:
                res.append(out(f(*a[:cut], **dict(zip(nm, a[cut:]))) if nm else f(*a)))
            except Exception as e:
                if uc:
                    return {"err": _error(e, uc, ", ".join(_text(x) for x in a))}
                raise
        return {"v": res}
    from pyspark.sql._pandas import back, series
    if kind == "agg":
        # one call for each group: the arguments are lists of values
        return {"v": [out(_plain(f(*[series(t, col) for t, col in zip(ts, group)]))) for group in b["vs"]]}
    n = len(b["vs"])
    if kind == "iter":
        # an iterator of batches with up to 10,000 rows
        parts = [[series(t, [r[i] for r in b["vs"][a:a + 10000]]) for i, t in enumerate(ts)] for a in range(0, n, 10000)]
        r = list(f(iter([c[0] if len(c) == 1 else tuple(c) for c in parts])))
        import pandas as pd
        r = r[0] if len(r) == 1 else pd.concat(r)
    else:
        cols = [series(t, [r[i] for r in b["vs"]]) for i, t in enumerate(ts)]
        r = f(*cols[:cut], **dict(zip(nm, cols[cut:])))
    if not hasattr(r, "__len__") or isinstance(r, str):
        raise TypeError(f"[UDF_RETURN_TYPE] Return type of the user-defined function should be pandas.{'DataFrame' if isinstance(ret, StructType) else 'Series'}, but is {type(r).__name__}.")
    if len(r) != n:
        raise RuntimeError(f"[SCHEMA_MISMATCH_FOR_PANDAS_UDF] Result vector from pandas_udf was not the required length: expected {n}, got {len(r)}.")
    return {"v": back(ret, r)}


def _table(b, kind):
    from pyspark.sql._pandas import frame, rows_of
    info = _rt.fns[b["id"]]
    f = info[1]
    out = StructType([StructField(n, _from_wire(t)) for n, t in b["out"]])
    if kind == "table":
        return {"v": _udtf(info, b, out)}
    schemas = [StructType([StructField(n, _from_wire(t)) for n, t in c]) for c in b["cols"]]
    keys = [_reader(_from_wire(t)) or _same for t in b.get("keys") or []]
    import inspect
    try:
        n = len(inspect.signature(f).parameters)
    except (TypeError, ValueError):
        n = 1
    res = []
    for c in b["calls"]:
        dfs = [frame(s, r) for s, r in zip(schemas, c["rows"])]
        if kind in ("map", "mapArrow"):
            if kind == "mapArrow":
                import pyarrow as pa
                for x in f(iter([pa.RecordBatch.from_pandas(dfs[0], preserve_index=False)])):
                    res.extend(rows_of(out, x.to_pandas()))
                continue
            for x in f(iter(dfs)):
                res.extend(rows_of(out, x))
            continue
        k = tuple(g(v) for g, v in zip(keys, c.get("key") or []))
        r = f(*([k] if n > len(dfs) else []), *dfs)
        res.extend(rows_of(out, r))
    return {"v": res}


def _udtf(info, b, out):
    cls = info[1]
    if len(info) > 2:
        args, kw = list(info[2]), info[3]
    else:  # called in a statement: SELECT * FROM name(1, key => 'x')
        def val(t, v):
            return (_reader(_from_wire(t)) or _same)(v)
        c = b["calls"][0]
        args, kw = [None if a is None else val(*a) for a in c.get("args") or []], {n: val(t, v) for n, t, v in c.get("named") or []}
    w = [_result(f.dataType) for f in out.fields]
    schemas = [StructType([StructField(n, _from_wire(t)) for n, t in c]) for c in b["cols"]]
    res = []

    def take(it):
        for r in it or ():
            if not isinstance(r, (tuple, list)) or len(r) != len(w):
                raise TypeError(f"[UDTF_RETURN_SCHEMA_MISMATCH] The number of columns in the result does not match the specified schema. Expected column count: {len(w)}, Actual column count: {len(r) if hasattr(r, '__len__') else 1}. Please make sure the values returned by the function have the same number of columns as specified in the output schema.")
            res.append([g(v) for g, v in zip(w, r)])
    h = cls()
    if hasattr(h, "prepare"):
        pass
    from pyspark.sql.types import _rows
    at = [i for i, a in enumerate(args) if type(a).__name__ == "DataFrame" or (a is None and len(info) == 2 and b["cols"])]
    if at and b["calls"]:
        for row in _rows(schemas[0], b["calls"][0]["rows"][0]):
            args[at[0]] = row
            take(h.eval(*args, **kw))
    else:
        take(h.eval(*args, **kw))
    if hasattr(h, "terminate"):
        take(h.terminate())
    return res


def run(batches):
    """One answer for each batch: {v: values} or {err: ...}."""
    res = []
    if _read():
        _read()._kept.clear()
    old = sys.stdout
    sys.stdout = _Null()  # the output of functions stays in the workers of Spark, and the debugger does not reach them
    trace = sys.gettrace()
    sys.settrace(None)
    try:
        for b in batches:
            try:
                res.append(_batch(b))
            except _rt.Stop:
                raise
            except Exception as e:
                res.append({"err": _error(e)})
    finally:
        sys.stdout = old
        sys.settrace(trace)
    return res


def run_json(text):
    """The same for the page, which asks when no cell runs."""
    return json.dumps(run(json.loads(text)))


class _Null:
    def write(self, s):
        return len(s)

    def flush(self):
        pass


del _parse
