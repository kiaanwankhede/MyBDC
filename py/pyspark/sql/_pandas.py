"""pandas on the way to Spark and back."""
import datetime
import decimal

from pyspark.errors import ArrowInvalid, PySparkRuntimeError, PySparkTypeError, PySparkValueError
from pyspark.sql.types import (ArrayType, BinaryType, BooleanType, ByteType, CalendarIntervalType, DataType, DateType, DayTimeIntervalType, DecimalType, DoubleType, FloatType, FractionalType, IntegerType,
                               IntegralType, LongType, MapType, ShortType, StringType, StructField, StructType, TimestampNTZType, TimestampType, _infer, _merge, _plain, _reader, _writer)

_INT = {ByteType: ("int8", 7), ShortType: ("int16", 15), IntegerType: ("int32", 31), LongType: ("int64", 63)}


# ---------- Spark to pandas ----------
def _deep(t):
    """Arrays become numpy arrays and structs become dicts, as Arrow does it."""
    import numpy as np
    if isinstance(t, ArrayType):
        e = t.elementType
        f = _deep(e)
        dt = _INT[type(e)][0] if type(e) in _INT else "float64" if isinstance(e, DoubleType) else "float32" if isinstance(e, FloatType) else "bool" if isinstance(e, BooleanType) else object

        def arr(v):
            if v is None:
                return None
            if dt is object:
                a = np.empty(len(v), dtype=object)
                for i, x in enumerate(v):
                    a[i] = f(x) if f else x
                return a
            if None in v:
                return np.array([np.nan if x is None else x for x in v], dtype="float64" if dt != "bool" else object)
            return np.array(v, dtype=dt)
        return arr
    if isinstance(t, MapType):
        k, w = _deep(t.keyType), _deep(t.valueType)
        return lambda v: None if v is None else {(k(a) if k else a): (w(b) if w else b) for a, b in v.items()}
    if isinstance(t, StructType):
        fs = [(f.name, _deep(f.dataType)) for f in t.fields]
        return lambda v: None if v is None else {n: (f(x) if f else x) for (n, f), x in zip(fs, v)}
    return None


def series(t, values, name=None):
    """A pandas Series from the JSON values of a column."""
    import numpy as np
    import pandas as pd
    if isinstance(t, StructType) and name is None:
        rows = [v if v is not None else [None] * len(t.fields) for v in values]
        return frame(t, rows)
    if type(t) in _INT:
        if None in values:
            return pd.Series([np.nan if v is None else v for v in values], dtype="float64", name=name)
        return pd.Series(values, dtype=_INT[type(t)][0], name=name)
    if isinstance(t, (DoubleType, FloatType)):
        return pd.Series([np.nan if v is None else float(v) for v in values], dtype="float32" if isinstance(t, FloatType) else "float64", name=name)
    if isinstance(t, BooleanType):
        return pd.Series(values, dtype=object if None in values else "bool", name=name)
    if isinstance(t, (TimestampType, TimestampNTZType)):
        return pd.Series(pd.to_datetime(pd.Series([None if v is None else round(v * 1000) for v in values], dtype="Int64"), unit="us").astype("datetime64[ns]").to_numpy(), name=name)
    if isinstance(t, (DayTimeIntervalType, CalendarIntervalType)):
        return pd.Series(pd.to_timedelta([None if v is None else v[1] for v in values], unit="ms"), name=name)
    f, g = _reader(t), _deep(t)
    if f:
        values = [f(v) for v in values]
    if isinstance(t, BinaryType):
        values = [None if v is None else bytes(v) for v in values]
    if g:
        values = [g(v) for v in values]
    s = pd.Series([None] * len(values), dtype=object, name=name)
    for i, v in enumerate(values):
        s.iat[i] = v
    return s if g else pd.Series(values, dtype=object, name=name)


def to_pandas(schema, data, n):
    import pandas as pd
    cols = [series(f.dataType, d, f.name) for f, d in zip(schema.fields, data)]
    if not cols:
        return pd.DataFrame(index=range(n))
    df = pd.concat(cols, axis=1, keys=range(len(cols)))
    df.columns = list(schema.names)
    return df


def frame(schema, rows):
    return to_pandas(schema, [list(c) for c in zip(*rows)] if rows else [[] for _ in schema.fields], len(rows))


# ---------- pandas to Spark ----------
def _arrow(t):
    return _INT[type(t)][0] if type(t) in _INT else "double" if isinstance(t, DoubleType) else "float" if isinstance(t, FloatType) else "bool" if isinstance(t, BooleanType) else "string" if isinstance(t, StringType) \
        else "date32[day]" if isinstance(t, DateType) else "timestamp[us, tz=UTC]" if isinstance(t, TimestampType) else t.simpleString().replace("decimal", "decimal128")


def _none(v):
    return v is None or (isinstance(v, float) and v != v) or type(v).__name__ in ("NaTType", "NAType")


def _fit(t):
    """The JSON value of a Python value for a column; a value that does not fit is a mistake as in Arrow."""
    w = _writer(t)

    def bad(v):
        raise ArrowInvalid(f"Could not convert {v!r} with type {type(v).__name__}: tried to convert to {_arrow(t)}")
    if type(t) in _INT:
        bits = _INT[type(t)][1]

        def num(v):
            if isinstance(v, bool) or not isinstance(v, (int, float, decimal.Decimal)):
                bad(v)
            if isinstance(v, float) and v != int(v):
                raise ArrowInvalid(f"Float value {v} was truncated converting to {_arrow(t)}")
            v = int(v)
            if not -(1 << bits) <= v < (1 << bits):
                raise ArrowInvalid(f"Value {v} too large to fit in C integer type" if bits > 15 else f"Integer value {v} not in range: -{1 << bits} to {(1 << bits) - 1}")
            return v
        return num
    if isinstance(t, FractionalType):
        dec = isinstance(t, DecimalType)

        def frac(v):
            if isinstance(v, (str, bytes)) or not isinstance(v, (int, float, decimal.Decimal)) or (dec and isinstance(v, float)):
                if dec and isinstance(v, (float, str)):
                    raise PySparkTypeError(f"int or Decimal object expected, got {type(v).__name__}")
                bad(v)
            if dec:
                q = decimal.Decimal(v)
                n = q.as_tuple()
                if -n.exponent > t.scale and q != round(q, t.scale):
                    raise ArrowInvalid("Rescaling Decimal value would cause data loss")
                if len(n.digits) + n.exponent > t.precision - t.scale and q:
                    raise ArrowInvalid(f"Precision {len(n.digits) + max(0, t.scale + n.exponent)} is too great for precision {t.precision}")
                return format(q.quantize(decimal.Decimal(1).scaleb(-t.scale), context=decimal.Context(prec=60)), "f")
            return w(v)
        return frac
    if isinstance(t, BooleanType):
        return lambda v: v if isinstance(v, bool) else bad(v)
    if isinstance(t, DateType):
        return lambda v: w(v) if isinstance(v, datetime.date) else bad(v)
    if isinstance(t, (TimestampType, TimestampNTZType)):
        return lambda v: w(v) if isinstance(v, datetime.datetime) or hasattr(v, "to_pydatetime") else w(datetime.datetime(v.year, v.month, v.day)) if isinstance(v, datetime.date) else bad(v)
    if isinstance(t, BinaryType):
        return lambda v: w(v) if isinstance(v, (bytes, bytearray)) else bad(v)
    return w


def convert(schema, rows):
    """Rows of createDataFrame() as lists of JSON values."""
    names = schema.names
    n = len(names)
    fit = [_fit(f.dataType) for f in schema.fields]
    out = []
    for r in rows:
        if r is None:
            l = [None] * n
        elif isinstance(r, dict):
            l = [r.get(k) for k in names]
        elif isinstance(r, (tuple, list)):
            l = list(r)
            if len(l) != n:
                from pyspark.sql.connect.session import _length
                _length(n, len(l))
        else:
            d = getattr(r, "__dict__", {})
            l = [d.get(k) for k in names]
        v = []
        for f, g, x in zip(schema.fields, fit, l):
            x = _plain(x)
            if x is None:
                if not f.nullable:
                    raise PySparkValueError(f"input for {f.dataType} must not be None")
                v.append(None)
            else:
                v.append(g(x))
        out.append(v)
    return out


_DTYPE = {"int8": ByteType, "int16": ShortType, "int32": IntegerType, "int64": LongType, "uint8": ShortType, "uint16": IntegerType, "uint32": LongType, "uint64": LongType, "float32": FloatType,
          "float64": DoubleType, "float16": FloatType, "bool": BooleanType, "boolean": BooleanType, "string": StringType, "Int64": LongType, "Int32": IntegerType, "Int16": ShortType, "Int8": ByteType, "Float64": DoubleType, "Float32": FloatType}


def _guess(s):
    """The type of a pandas column."""
    name = str(s.dtype)
    if name in _DTYPE:
        return _DTYPE[name]()
    if name.startswith("datetime64"):
        return TimestampType()
    if name.startswith("timedelta64"):
        return DayTimeIntervalType()
    if name == "category":
        import pandas as pd
        return _guess(pd.Series(s.cat.categories))
    vals = [v for v in s.tolist() if not _none(v)]
    if not vals:
        return StringType()
    if all(isinstance(v, decimal.Decimal) for v in vals):
        sc = max(max(0, -v.as_tuple().exponent) for v in vals)
        return DecimalType(max(max(1, len(v.as_tuple().digits) + v.as_tuple().exponent) for v in vals) + sc, sc)
    t = None
    for v in vals:
        x = _struct(v)
        try:
            t = x if t is None else _merge(t, x)
        except PySparkTypeError:
            raise ArrowInvalid(f"Could not convert {v!r} with type {type(v).__name__}: tried to convert to {_arrow(t)}")
        if isinstance(t, StringType) and not isinstance(v, str):
            raise ArrowInvalid(f"Could not convert {v!r} with type {type(v).__name__}: tried to convert to string")
    return t


def _struct(v):
    """Like _infer, but a dict is a struct."""
    if isinstance(v, dict):
        return StructType([StructField(str(k), _struct(x)) for k, x in v.items()])
    if type(v).__name__ == "ndarray" or isinstance(v, (list, tuple)):
        t = None
        for x in v:
            if not _none(x):
                t = _struct(x) if t is None else _merge(t, _struct(x))
        return ArrayType(t or StringType())
    return _infer(v)


def _values(s, t):
    """The JSON values of a pandas column."""
    if type(t) in _INT or isinstance(t, (DoubleType, FloatType, BooleanType)):
        w = _writer(t)
        if str(s.dtype) in ("int8", "int16", "int32", "int64", "bool"):
            return s.tolist() if isinstance(t, BooleanType) or type(t) in _INT else [float(v) for v in s.tolist()]
        g = _fit(t)
        return [None if _none(v) else g(v) for v in s.tolist()] if type(t) in _INT or isinstance(t, BooleanType) else [None if _none(v) else w(v) if isinstance(v, (int, float)) else g(v) for v in s.tolist()]
    g = _fit(t) if not isinstance(t, StringType) else None
    out = []
    for v in s.tolist():
        if _none(v):
            out.append(None)
        elif g is None:
            if not isinstance(v, str):
                raise ArrowInvalid(f"Could not convert {v!r} with type {type(v).__name__}: tried to convert to string")
            out.append(v)
        else:
            out.append(g(v))
    return out


def from_pandas(session, data, typ, names):
    """createDataFrame() for pandas, numpy and Arrow data."""
    import pandas as pd
    if type(data).__name__ == "Table":
        data = data.to_pandas()
    if type(data).__name__ == "ndarray":
        from pyspark.sql.connect.session import _length
        one = data.ndim == 1
        w = 1 if one else data.shape[1]
        cols = names or (["value"] if w == 1 else [f"_{i + 1}" for i in range(w)])
        if len(cols) != w:
            _length(len(cols), w)
        data = pd.DataFrame(data, columns=cols)
        names = None
    if isinstance(typ, StructType):
        if len(typ.fields) != len(data.columns):
            from pyspark.sql.connect.session import _length
            _length(len(typ.fields), len(data.columns))
        schema = typ
    elif isinstance(typ, DataType):
        raise PySparkTypeError(errorClass="UNSUPPORTED_DATA_TYPE_FOR_ARROW", messageParameters={"data_type": str(typ)})
    else:
        cols = [str(c) for c in data.columns]
        if names is not None:
            if len(names) > len(cols):
                from pyspark.sql.connect.session import _length
                _length(len(names), len(cols))
            cols = list(names) + [f"_{i + 1}" for i in range(len(names), len(cols))]
        schema = StructType([StructField(n, _guess(data.iloc[:, i])) for i, n in enumerate(cols)])
    vals = []
    for i, f in enumerate(schema.fields):
        s = data.iloc[:, i]
        if isinstance(f.dataType, StringType) and str(s.dtype) in _DTYPE and str(s.dtype) != "string":
            raise PySparkTypeError(f"Exception thrown when converting pandas.Series ({s.dtype}) with name '{s.name}' to Arrow Array (string).")
        vals.append(_values(s, f.dataType))
    return session._make(schema, [list(r) for r in zip(*vals)] if vals else [[] for _ in range(len(data))], check=False)


def back(t, r):
    """The result of a pandas function as JSON values."""
    if isinstance(t, StructType):
        if type(r).__name__ == "DataFrame":
            return rows_of(t, r)
        w = _writer(t)
        return [w(_plain(v)) for v in r]
    import pandas as pd
    s = r if isinstance(r, pd.Series) else pd.Series(r)
    if isinstance(t, StringType):
        return [None if _none(v) else str(v) for v in s.tolist()]
    if type(t) in _INT:
        return [None if _none(v) else int(v) for v in s.tolist()]
    return _values(s, t)


def rows_of(schema, df):
    """The rows of a pandas DataFrame that a function gave back."""
    if type(df).__name__ != "DataFrame":
        raise PySparkTypeError(f"[UDF_RETURN_TYPE] Return type of the user-defined function should be pandas.DataFrame, but is {type(df).__name__}.")
    if df.empty and not len(df.columns):
        return []
    names = schema.names
    if all(isinstance(c, str) for c in df.columns):
        miss = [n for n in names if n not in df.columns]
        more = [str(c) for c in df.columns if c not in names]
        if miss or more:
            raise PySparkRuntimeError("[RESULT_COLUMNS_MISMATCH_FOR_PANDAS_UDF] Column names of the returned pandas.DataFrame do not match specified schema."
                                      + (f" Missing: {', '.join(sorted(miss))}." if miss else "") + (f" Unexpected: {', '.join(sorted(more))}." if more else ""))
        cols = [df[n] for n in names]
    else:
        if len(df.columns) != len(names):
            raise PySparkRuntimeError(f"[RESULT_LENGTH_MISMATCH_FOR_PANDAS_UDF] Number of columns of the returned pandas.DataFrame doesn't match specified schema. Expected: {len(names)} Actual: {len(df.columns)}")
        cols = [df.iloc[:, i] for i in range(len(names))]
    vals = [back(f.dataType, c) for f, c in zip(schema.fields, cols)]
    return [list(r) for r in zip(*vals)]


# ---------- charts of a DataFrame ----------
class Plot:
    """df.plot: charts with plotly."""

    def __init__(self, df):
        self._df = df

    def _pdf(self, cols, top=1000):
        l = [c for x in cols if x is not None for c in (x if isinstance(x, (list, tuple)) else [x])]
        d = self._df.select(*dict.fromkeys(l)) if l else self._df
        return d.limit(top).toPandas()

    def __call__(self, kind="line", x=None, y=None, **kw):
        return getattr(self, kind)(x=x, y=y, **kw) if kind not in ("hist", "box", "kde") else getattr(self, kind)(column=y or x, **kw)

    def _draw(self, kind, x, y, **kw):
        return self._pdf([x, y]).plot(kind=kind, x=x, y=y, backend="plotly", **kw)

    def line(self, x, y, **kw):
        return self._draw("line", x, y, **kw)

    def bar(self, x, y, **kw):
        return self._draw("bar", x, y, **kw)

    def barh(self, x, y, **kw):
        return self._draw("barh", x, y, **kw)

    def scatter(self, x, y, **kw):
        return self._draw("scatter", x, y, **kw)

    def area(self, x, y, **kw):
        return self._draw("area", x, y, **kw)

    def pie(self, x, y, **kw):
        import plotly.express as px
        return px.pie(self._pdf([x, y]), names=x, values=y, **kw)

    def hist(self, column=None, bins=10, **kw):
        import plotly.express as px
        return px.histogram(self._pdf([column], 100000), x=column, nbins=bins, **kw)

    def box(self, column=None, **kw):
        import plotly.express as px
        return px.box(self._pdf([column], 100000), y=column, **kw)

    def kde(self, column=None, bw_method=0.3, ind=None, **kw):
        import plotly.figure_factory as ff
        d = self._pdf([column], 10000)
        return ff.create_distplot([d[c].dropna() for c in d.columns], list(d.columns), show_hist=False, show_rug=False)

    density = kde

