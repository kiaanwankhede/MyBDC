"""Python functions in Spark: udf, pandas_udf and udtf."""
import functools
import inspect
import re
import warnings

from pyspark import _rt
from pyspark.errors import PySparkAttributeError, PySparkTypeError, PySparkValueError
from pyspark.sql.connect.column import Column, _to_col
from pyspark.sql.types import DataType, StringType, StructType, _parse


class PandasUDFType:
    SCALAR = 200
    GROUPED_MAP = 201
    GROUPED_AGG = 202
    SCALAR_ITER = 204
    MAP_ITER = 205
    COGROUPED_MAP = 206


_KIND = {100: "py", 101: "py", 200: "pandas", 202: "agg", 204: "iter"}


def _wire(t):
    from pyspark.sql.types import _ddl
    return _ddl(t)


def _fn_id(func, schema, kind):
    """The number of a function that makes rows."""
    if isinstance(func, type) or not callable(func):
        raise PySparkTypeError(errorClass="NOT_CALLABLE", messageParameters={"arg_name": "func", "arg_type": type(func).__name__})
    return _rt.add_fn({"n": getattr(func, "__name__", type(func).__name__), "ret": _wire(schema), "det": True, "kind": kind}, func)


class UserDefinedFunction:
    def __init__(self, func, returnType=StringType(), name=None, evalType=101, deterministic=True):
        if not callable(func):
            raise PySparkTypeError(errorClass="NOT_CALLABLE", messageParameters={"arg_name": "func", "arg_type": type(func).__name__})
        if not isinstance(returnType, (DataType, str)):
            raise PySparkTypeError(errorClass="NOT_DATATYPE_OR_STR", messageParameters={"arg_name": "returnType", "arg_type": type(returnType).__name__})
        self.func = func
        self._returnType = returnType
        self._name = name or (func.__name__ if hasattr(func, "__name__") else type(func).__name__)
        self.evalType = evalType
        self.deterministic = deterministic
        self._no = None

    @property
    def returnType(self):
        if isinstance(self._returnType, str):
            self._returnType = _parse(self._returnType)
        return self._returnType

    def _number(self):
        if self._no is None:
            self._no = _rt.add_fn({"n": self._name, "ret": _wire(self.returnType), "det": self.deterministic, "kind": _KIND.get(self.evalType, "py")}, self.func)
        return self._no

    def __call__(self, *args, **kwargs):
        if self.evalType == PandasUDFType.GROUPED_MAP:
            raise PySparkValueError(errorClass="INVALID_PANDAS_UDF", messageParameters={"detail": "GROUPED_MAP pandas functions are used with groupBy().apply()."})
        l = [_to_col(c) for c in args]
        k = {n: _to_col(c) for n, c in kwargs.items()}
        a = "a" if self.evalType == PandasUDFType.GROUPED_AGG else ""
        s = ", ".join([c._s for c in l] + [f"{n} => {c._s}" for n, c in k.items()])
        r = ", ".join([c._r for c in l] + [f"{n} => {c._r}" for n, c in k.items()])
        return Column(f"`#{self._number()}{a}#{self._name.replace('`', '``')}`({s})", f"{self._name}({r})")

    def _wrapped(self):
        f = self.func

        def wrapper(*args, **kwargs):
            return self(*args, **kwargs)
        try:
            functools.update_wrapper(wrapper, f, assigned=("__name__", "__qualname__", "__module__", "__doc__", "__annotations__"))
        except AttributeError:
            pass
        wrapper.__name__ = self._name
        wrapper.func = f
        wrapper.returnType = self.returnType
        wrapper.evalType = self.evalType
        wrapper.deterministic = self.deterministic
        wrapper.asNondeterministic = functools.wraps(self.asNondeterministic)(lambda: self.asNondeterministic()._wrapped())
        wrapper._unwrapped = self
        return wrapper

    def asNondeterministic(self):
        self.deterministic = False
        self._no = None
        return self


def udf(f=None, returnType=StringType(), useArrow=None, **kwargs):
    if "functionType" in kwargs:
        returnType = kwargs.get("returnType", returnType)
    if f is None or isinstance(f, (str, DataType)):
        rt = f or returnType
        return lambda g: UserDefinedFunction(g, rt)._wrapped()
    return UserDefinedFunction(f, returnType)._wrapped()


def _pandas_kind(f):
    """The kind of a pandas function from its type hints."""
    try:
        import typing
        h = typing.get_type_hints(f)
    except Exception:
        h = dict(getattr(f, "__annotations__", {}))
    sig = inspect.signature(f)
    ps = [h.get(n) for n in sig.parameters]
    r = h.get("return")
    if r is None and not any(p is not None for p in ps):
        return None
    if r is None or any(p is None for p in ps):
        raise PySparkValueError(errorClass="TYPE_HINT_SHOULD_BE_SPECIFIED", message="Type hints for " + ("return type" if r is None else "all parameters") + " should be specified; however, got " + str(sig) + ".", messageParameters={"target": "", "sig": str(sig)})

    def frame(t):
        return getattr(t, "__name__", "") in ("Series", "DataFrame") and getattr(t, "__module__", "").startswith("pandas")

    def many(t):
        return str(getattr(t, "__origin__", "")).find("Iterator") >= 0
    if len(ps) == 1 and many(ps[0]) and many(r):
        return PandasUDFType.SCALAR_ITER
    if all(frame(p) or many(p) for p in ps):
        return PandasUDFType.SCALAR if frame(r) else PandasUDFType.GROUPED_AGG
    raise PySparkValueError(errorClass="UNSUPPORTED_SIGNATURE", message=f"Unsupported signature: {sig}.", messageParameters={"signature": str(sig)})


def pandas_udf(f=None, returnType=None, functionType=None):
    if isinstance(functionType, int) is False and functionType is not None:
        raise PySparkTypeError(errorClass="INVALID_PANDAS_UDF_TYPE", messageParameters={"arg_name": "functionType", "arg_type": str(functionType)})
    if f is None or isinstance(f, (str, DataType)):
        rt = f or returnType
        if isinstance(returnType, int):
            functionType = returnType
        if rt is None:
            raise PySparkTypeError(errorClass="CANNOT_BE_NONE", messageParameters={"arg_name": "returnType"})
        return lambda g: _pandas_udf(g, rt, functionType)
    if isinstance(returnType, int):
        functionType, returnType = returnType, None
    if returnType is None:
        raise PySparkTypeError(errorClass="CANNOT_BE_NONE", messageParameters={"arg_name": "returnType"})
    return _pandas_udf(f, returnType, functionType)


def _pandas_udf(f, rt, kind):
    if kind is None:
        kind = _pandas_kind(f)
        if kind is None:
            warnings.warn("In Python 3.6+ and Spark 3.0+, it is preferred to specify type hints for pandas UDF instead of specifying pandas UDF type which will be deprecated in the future releases. "
                          "See SPARK-28264 for more details.", UserWarning, stacklevel=3)
            kind = PandasUDFType.SCALAR
    if not inspect.signature(f).parameters and kind in (200, 204):
        raise PySparkValueError(errorClass="INVALID_PANDAS_UDF", messageParameters={"detail": "0-arg pandas_udfs are not supported. Instead, create a 1-arg pandas_udf and ignore the arg in your function."})
    return UserDefinedFunction(f, rt, evalType=kind)._wrapped()


class UDFRegistration:
    def __init__(self, sparkSession):
        self.sparkSession = sparkSession

    def register(self, name, f, returnType=None):
        u = getattr(f, "_unwrapped", None) or (f if isinstance(f, UserDefinedFunction) else None)
        if u is not None:
            if returnType is not None:
                raise PySparkTypeError(errorClass="CANNOT_SPECIFY_RETURN_TYPE_FOR_UDF", messageParameters={"arg_name": "f", "return_type": str(returnType)})
            u = UserDefinedFunction(u.func, u.returnType, name, u.evalType, u.deterministic)
            out = u._wrapped()
        else:
            u = UserDefinedFunction(f, StringType() if returnType is None else returnType, name)
            out = u._wrapped()
        _rt.ask("udf", n=name, id=u._number(), agg=u.evalType == PandasUDFType.GROUPED_AGG)
        return out

    def registerJavaFunction(self, name, javaClassName, returnType=None):
        _rt.ask("no", what="CREATE FUNCTION USING JAR")

    registerJavaUDAF = registerJavaFunction


# ---------- table functions ----------
class UserDefinedTableFunction:
    def __init__(self, func, returnType=None, name=None, deterministic=False):
        if not isinstance(func, type):
            raise PySparkTypeError(errorClass="INVALID_UDTF_HANDLER_TYPE", messageParameters={"type": type(func).__name__})
        self._name = name or func.__name__
        if not hasattr(func, "eval"):
            raise PySparkAttributeError(errorClass="INVALID_UDTF_NO_EVAL", messageParameters={"name": self._name})
        if returnType is None and not hasattr(func, "analyze"):
            raise PySparkAttributeError(errorClass="INVALID_UDTF_RETURN_TYPE", messageParameters={"name": self._name})
        self.func = func
        self._returnType = returnType
        self.deterministic = deterministic
        functools.update_wrapper(self, func, updated=())

    @property
    def returnType(self):
        if self._returnType is None:
            return None
        t = _parse(self._returnType) if isinstance(self._returnType, str) else self._returnType
        if not isinstance(t, StructType):
            raise PySparkTypeError(errorClass="UDTF_RETURN_TYPE_MISMATCH", message=f"The return type of the UDTF '{self._name}' must be a StructType.", messageParameters={"name": self._name})
        return t

    def _schema(self, args, kwargs):
        if self._returnType is not None:
            return self.returnType
        from pyspark.sql.udtf import AnalyzeArgument
        from pyspark.sql.types import _infer
        r = self.func.analyze(*[AnalyzeArgument(_infer(v), v, False, True) for v in args], **{k: AnalyzeArgument(_infer(v), v, False, True) for k, v in kwargs.items()})
        return r.schema

    def __call__(self, *args, **kwargs):
        from pyspark.sql.connect.dataframe import DataFrame
        from pyspark.sql.connect.session import SparkSession
        s = SparkSession.active()

        def val(v):
            c = v if isinstance(v, Column) else _to_col(v)
            return c._x if c._kind == "lit" else s.sql("SELECT " + c._s).collect()[0][0]
        tables = [v for v in args if isinstance(v, DataFrame)]
        a = [v if isinstance(v, DataFrame) else val(v) for v in args]
        k = {n: val(v) for n, v in kwargs.items()}
        sch = self._schema([v for v in a if not isinstance(v, DataFrame)], k)
        no = _rt.add_fn({"n": self._name, "ret": _wire(sch), "det": True, "kind": "table"}, self.func)
        _rt.fns[no] = (_rt.fns[no][0], self.func, a, k)
        plan = _rt.Plan("py", [t._plan for t in tables], f=no, kind="table", name=self._name, cols=[[f.name, _wire(f.dataType)] for f in sch.fields])
        return DataFrame(plan, s)

    def asDeterministic(self):
        self.deterministic = True
        return self


def udtf(cls=None, *, returnType=None, useArrow=None):
    if cls is None:
        return lambda c: UserDefinedTableFunction(c, returnType)
    return UserDefinedTableFunction(cls, returnType)


class UDTFRegistration:
    def __init__(self, sparkSession):
        self.sparkSession = sparkSession

    def register(self, name, f):
        if not isinstance(f, UserDefinedTableFunction):
            raise PySparkTypeError(errorClass="CANNOT_REGISTER_UDTF", message=f"Cannot register the UDTF '{name}': expected a 'UserDefinedTableFunction'. Please make sure the UDTF is correctly defined as a class, and then either wrap it in the `udtf()` function or annotate it with `@udtf(...)`.", messageParameters={"name": name})
        g = UserDefinedTableFunction(f.func, f._returnType, name, f.deterministic)
        sch = f.returnType
        no = _rt.add_fn({"n": name, "ret": None if sch is None else _wire(sch), "det": f.deterministic, "kind": "table"}, f.func)
        _rt.ask("udtf", n=name, id=no, cols=None if sch is None else [[x.name, _wire(x.dataType)] for x in sch.fields])
        return g


class TableValuedFunction:
    """spark.tvf: functions that give a table."""

    def __init__(self, session):
        self._session = session

    def range(self, *a, **k):
        return self._session.range(*a, **k)

    def __getattr__(self, name):
        if name not in ("explode", "explode_outer", "inline", "inline_outer", "json_tuple", "posexplode", "posexplode_outer", "stack", "collations", "sql_keywords", "variant_explode", "variant_explode_outer"):
            raise AttributeError(name)

        def f(*cols):
            return self._session.sql(f"SELECT * FROM {name}({', '.join(_to_col(c)._s for c in cols)})")
        return f


del re
