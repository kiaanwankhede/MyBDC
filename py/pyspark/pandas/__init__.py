"""pandas API on Spark: import pyspark.pandas as ps. The frames keep their rows in this Python session and read and write through Spark."""
import contextlib

import pandas as pd
from pandas import (CategoricalDtype, CategoricalIndex, DatetimeIndex, Index, MultiIndex, NamedAgg, TimedeltaIndex, isna, isnull, notna, notnull)  # noqa: F401

from pyspark.errors import PySparkValueError

__all__ = ["CategoricalDtype", "CategoricalIndex", "DataFrame", "DatetimeIndex", "Index", "MultiIndex", "NamedAgg", "Series", "TimedeltaIndex", "broadcast", "concat", "crosstab", "cut", "date_range", "from_pandas", "get_dummies", "get_option", "isna", "isnull", "json_normalize", "melt", "merge",
           "merge_asof", "notna", "notnull", "option_context", "options", "range", "read_clipboard", "read_csv", "read_delta", "read_excel", "read_html", "read_json", "read_orc", "read_parquet", "read_spark_io", "read_sql_query", "read_table", "reset_option", "set_option", "sql", "timedelta_range",
           "to_datetime", "to_numeric", "to_timedelta"]


def _session():
    from pyspark.sql import SparkSession
    return SparkSession.builder.getOrCreate()


def _own(x):
    """pandas objects as the ones of this module."""
    if isinstance(x, pd.DataFrame) and not isinstance(x, DataFrame):
        return DataFrame(x)
    if isinstance(x, pd.Series) and not isinstance(x, Series):
        return Series(x)
    return x


def _names(index_col):
    return [] if index_col is None else [index_col] if isinstance(index_col, str) else list(index_col)


class _Spark:
    """The accessor .spark of a frame."""

    def __init__(self, data):
        self._d = data

    def frame(self, index_col=None):
        return self._d.to_spark(index_col)

    def schema(self, index_col=None):
        return self.frame(index_col).schema

    def print_schema(self, index_col=None):
        self.frame(index_col).printSchema()

    printSchema = print_schema

    def explain(self, extended=None, mode=None):
        self.frame().explain(extended, mode)

    def apply(self, func, index_col=None):
        r = func(self.frame(index_col))
        return r.pandas_api(index_col)

    def cache(self):
        return self._d

    def repartition(self, num_partitions):
        return self._d

    def coalesce(self, num_partitions):
        return self._d

    def hint(self, name, *parameters):
        return self._d

    def to_table(self, name, format=None, mode="overwrite", partition_cols=None, index_col=None, **options):
        self._d.to_table(name, format, mode, partition_cols, index_col, **options)

    def to_spark_io(self, path=None, format=None, mode="overwrite", partition_cols=None, index_col=None, **options):
        self._d.to_spark_io(path, format, mode, partition_cols, index_col, **options)


class _SeriesSpark:
    def __init__(self, data):
        self._d = data

    @property
    def data_type(self):
        return self._d.to_frame("x").to_spark().schema[0].dataType

    @property
    def nullable(self):
        return True

    def transform(self, func):
        n = self._d.name if self._d.name is not None else "0"
        d = self._d.to_frame(n).to_spark()
        return Series(d.select(func(d[n]).alias(n)).toPandas()[n].set_axis(self._d.index))

    def apply(self, func):
        n = self._d.name if self._d.name is not None else "0"
        d = self._d.to_frame(n).to_spark()
        return Series(d.select(func(d[n]).alias(n)).toPandas()[n])


class _Batch:
    """The accessor .pandas_on_spark."""

    def __init__(self, data):
        self._d = data

    def apply_batch(self, func, args=(), **kwds):
        return _own(func(pd.DataFrame(self._d), *args, **kwds))

    def transform_batch(self, func, *args, **kwargs):
        return _own(func(pd.DataFrame(self._d) if isinstance(self._d, pd.DataFrame) else pd.Series(self._d), *args, **kwargs))

    def attach_id_column(self, id_type, column):
        d = self._d.copy()
        d[column] = pd.RangeIndex(len(d))
        return d


class Series(pd.Series):
    """A column with the methods of pandas."""

    @property
    def _constructor(self):
        return Series

    @property
    def _constructor_expanddim(self):
        return DataFrame

    @property
    def spark(self):
        return _SeriesSpark(self)

    @property
    def pandas_on_spark(self):
        return _Batch(self)

    def to_pandas(self):
        return pd.Series(self)

    _to_pandas = to_pandas


class DataFrame(pd.DataFrame):
    """A table with the methods of pandas."""

    @property
    def _constructor(self):
        return DataFrame

    @property
    def _constructor_sliced(self):
        return Series

    def __init__(self, data=None, *args, **kwargs):
        if type(data).__name__ == "DataFrame" and hasattr(data, "_plan"):
            data = data.toPandas()
        super().__init__(data, *args, **kwargs)

    @property
    def spark(self):
        return _Spark(self)

    @property
    def pandas_on_spark(self):
        return _Batch(self)

    def to_pandas(self):
        return pd.DataFrame(self)

    _to_pandas = to_pandas

    def to_spark(self, index_col=None):
        d = pd.DataFrame(self).copy(deep=False)
        names = _names(index_col)
        if names:
            if len(names) != d.index.nlevels:
                raise PySparkValueError(f"length of index columns is {d.index.nlevels}; however, the length of the given 'index_col' is {len(names)}.")
            same = [n for n in names if n in d.columns]
            if same:
                raise PySparkValueError(f"'index_col' cannot be overlapped with other columns: {same}")
            d.index = d.index.set_names(names)
            d = d.reset_index()
        d.columns = ["_".join(str(y) for y in c if str(y)) if isinstance(c, tuple) else str(c) for c in d.columns]
        return _session().createDataFrame(d)

    def _writer(self, format, mode, partition_cols, index_col, options):
        w = self.to_spark(index_col).write.mode({"w": "overwrite", "a": "append"}.get(mode, mode))
        if format:
            w = w.format(format)
        if partition_cols is not None:
            w = w.partitionBy(*_names(partition_cols))
        return w.options(**(options.pop("options", None) or options))

    def to_table(self, name, format=None, mode="overwrite", partition_cols=None, index_col=None, **options):
        self._writer(format, mode, partition_cols, index_col, options).saveAsTable(name)

    def to_delta(self, path, mode="overwrite", partition_cols=None, index_col=None, **options):
        self._writer("delta", mode, partition_cols, index_col, options).save(path)

    def to_spark_io(self, path=None, format=None, mode="overwrite", partition_cols=None, index_col=None, **options):
        self._writer(format, mode, partition_cols, index_col, options).save(path)

    def to_parquet(self, path, mode="w", partition_cols=None, compression=None, index_col=None, **options):
        self._writer("parquet", mode, partition_cols, index_col, options).save(path)

    def to_orc(self, path, mode="w", partition_cols=None, index_col=None, **options):
        self._writer("orc", mode, partition_cols, index_col, options).save(path)

    def to_csv(self, path=None, sep=",", na_rep="", columns=None, header=True, quotechar='"', date_format=None, escapechar=None, num_files=None, mode="w", partition_cols=None, index_col=None, **options):
        d = self if columns is None else self[columns]
        if path is None:
            return pd.DataFrame(d).to_csv(None, sep=sep, na_rep=na_rep, header=header, quotechar=quotechar, date_format=date_format, escapechar=escapechar, index=False)
        o = {"sep": sep, "header": str(bool(header)).lower(), "quote": quotechar, "nullValue": na_rep, **options}
        if date_format:
            o["dateFormat"] = date_format
        d._writer("csv", mode, partition_cols, index_col, o).save(path)
        return None

    def to_json(self, path=None, compression="uncompressed", num_files=None, mode="w", orient="records", lines=True, partition_cols=None, index_col=None, **options):
        if path is None:
            return pd.DataFrame(self).to_json(orient="records")
        self._writer("json", mode, partition_cols, index_col, options).save(path)
        return None


# ---------- making and reading ----------
def from_pandas(pobj):
    if isinstance(pobj, (pd.DataFrame, pd.Series)):
        return _own(pobj)
    if isinstance(pobj, pd.Index):
        return pobj
    raise TypeError(f"Unknown data type: {type(pobj).__name__}")


def range(start, end=None, step=1, num_partitions=None):  # noqa: A001
    return DataFrame({"id": pd.RangeIndex(*((0, start) if end is None else (start, end)), step=step)})


def _frame(sdf, index_col=None, columns=None):
    if columns is not None:
        sdf = sdf.select(*columns, *[c for c in _names(index_col) if c not in columns])
    d = DataFrame(sdf.toPandas())
    return d.set_index(_names(index_col)) if index_col is not None else d


def read_table(name, index_col=None):
    return _frame(_session().read.table(name), index_col)


def read_delta(path, version=None, timestamp=None, index_col=None, **options):
    r = _session().read.format("delta").options(**(options.pop("options", None) or options))
    if version is not None:
        r = r.option("versionAsOf", version)
    if timestamp is not None:
        r = r.option("timestampAsOf", timestamp)
    return _frame(r.load(path), index_col)


def read_spark_io(path=None, format=None, schema=None, index_col=None, **options):
    r = _session().read.options(**(options.pop("options", None) or options))
    if format:
        r = r.format(format)
    if schema is not None:
        r = r.schema(schema)
    return _frame(r.load(path), index_col)


def read_parquet(path, columns=None, index_col=None, pandas_metadata=False, **options):
    return _frame(_session().read.options(**(options.pop("options", None) or options)).parquet(path), index_col, columns)


def read_orc(path, columns=None, index_col=None, **options):
    return _frame(_session().read.options(**(options.pop("options", None) or options)).orc(path), index_col, columns)


def read_csv(path, sep=",", header="infer", names=None, index_col=None, usecols=None, dtype=None, nrows=None, parse_dates=False, quotechar=None, escapechar=None, comment=None, encoding=None, **options):
    if parse_dates is not False:
        raise ValueError("parse_dates can only be `False`: True")
    r = _session().read.options(**(options.pop("options", None) or options)).option("inferSchema", dtype is None).option("sep", sep).option("header", "true" if header == 0 or (header == "infer" and names is None) else "false")
    for k, v in (("quote", quotechar), ("escape", escapechar), ("comment", comment), ("encoding", encoding)):
        if v is not None:
            r = r.option(k, v)
    s = r.csv(path)
    if names is not None:
        s = s.toDF(*([n.split()[0] for n in names.split(",")] if isinstance(names, str) else list(names)))
    if usecols is not None:
        s = s.select(*[c for i, c in enumerate(s.columns) if (usecols(c) if callable(usecols) else c in usecols or i in usecols)])
    if nrows is not None:
        s = s.limit(nrows)
    d = _frame(s, index_col)
    return d.astype(dtype) if dtype is not None else d


def read_json(path, lines=True, index_col=None, **options):
    if not lines:
        raise NotImplementedError("lines=False is not implemented yet.")
    return _frame(_session().read.options(**(options.pop("options", None) or options)).json(path), index_col)


def sql(query, index_col=None, args=None, **kwargs):
    """Runs a statement. {name} stands for a frame or a value that is given by name."""
    d = {k: v.to_spark() if isinstance(v, DataFrame) else v for k, v in kwargs.items()}
    return _frame(_session().sql(query, args=args, **d) if d else _session().sql(query, args=args), index_col)


def _take(name):
    f = getattr(pd, name)

    def g(*args, **kwargs):
        r = f(*args, **kwargs)
        return {k: _own(v) for k, v in r.items()} if isinstance(r, dict) else [_own(v) for v in r] if isinstance(r, list) else _own(r)
    g.__name__ = g.__qualname__ = name
    g.__doc__ = f"Like pandas.{name}()."
    return g


concat, crosstab, cut, get_dummies, json_normalize, melt, merge, merge_asof = (_take(n) for n in ("concat", "crosstab", "cut", "get_dummies", "json_normalize", "melt", "merge", "merge_asof"))
read_excel, read_html, read_clipboard, to_datetime, to_numeric, to_timedelta = (_take(n) for n in ("read_excel", "read_html", "read_clipboard", "to_datetime", "to_numeric", "to_timedelta"))
date_range, timedelta_range = pd.date_range, pd.timedelta_range


def read_sql_query(sql, con, index_col=None, **options):
    raise NotImplementedError("Reading over JDBC is not possible here. Use read_table() or sql().")


def broadcast(obj):
    if not isinstance(obj, DataFrame):
        raise TypeError("Invalid type : expected DataFrame got {}".format(type(obj).__name__))
    return obj


# ---------- options ----------
_DEF = {"display.max_rows": 1000, "compute.max_rows": 1000, "compute.shortcut_limit": 1000, "compute.ops_on_diff_frames": True, "compute.default_index_type": "distributed-sequence", "compute.default_index_cache": "MEMORY_AND_DISK_SER", "compute.ordered_head": False,
        "compute.eager_check": True, "compute.isin_limit": 80, "compute.pandas_fallback": False, "compute.fail_on_ansi_mode": True, "compute.ansi_mode_support": True, "plotting.max_rows": 1000, "plotting.sample_ratio": None, "plotting.backend": "plotly"}
_opt = dict(_DEF)


def _known(key):
    if key not in _DEF:
        raise KeyError(f"No such option: '{key}'. Available options are [{', '.join(_DEF)}]")


def get_option(key, default=None):
    _known(key)
    return _opt[key]


def set_option(key, value):
    _known(key)
    _opt[key] = value


def reset_option(key):
    _known(key)
    _opt[key] = _DEF[key]


@contextlib.contextmanager
def option_context(*args):
    if not args or len(args) % 2:
        raise ValueError("Need to invoke as option_context(pat, val, [(pat, val), ...]).")
    old = {k: get_option(k) for k in args[::2]}
    try:
        for k, v in zip(args[::2], args[1::2]):
            set_option(k, v)
        yield
    finally:
        for k, v in old.items():
            set_option(k, v)


class _Options:
    """ps.options.display.max_rows and the other options as attributes."""

    def __init__(self, prefix=""):
        object.__setattr__(self, "_p", prefix)

    def __getattr__(self, name):
        k = self._p + name
        if k in _DEF:
            return _opt[k]
        if any(x.startswith(k + ".") for x in _DEF):
            return _Options(k + ".")
        raise AttributeError(f"No such option: '{k}'")

    def __setattr__(self, name, value):
        set_option(self._p + name, value)

    def __dir__(self):
        return sorted({x[len(self._p):].split(".")[0] for x in _DEF if x.startswith(self._p)})


options = _Options()

DataFrame.__module__, Series.__module__ = "pyspark.pandas.frame", "pyspark.pandas.series"
