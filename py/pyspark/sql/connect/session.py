"""The Spark session of a notebook."""
import collections
import re
import warnings

from pyspark import _rt
from pyspark._rt import Plan, ask
from pyspark.errors import PySparkAttributeError, PySparkRuntimeError, PySparkTypeError, PySparkValueError
from pyspark.sql.connect.column import Column, _lit
from pyspark.sql.connect.dataframe import DataFrame, _wire
from pyspark.sql.types import (AtomicType, DataType, Row, StructField, StructType, _has_null, _infer_struct, _merge, _parse, _writer)


class RuntimeConf:
    def set(self, key, value):
        if isinstance(value, bool):
            value = "true" if value else "false"
        elif isinstance(value, int):
            value = str(value)
        if not isinstance(value, str):
            raise TypeError("bad argument type for built-in operation")
        ask("conf", k=key, set=value)

    def get(self, key, default=_rt):
        if default is not _rt and default is not None and not isinstance(default, str):
            raise PySparkTypeError(errorClass="NOT_STR", messageParameters={"arg_name": "default", "arg_type": type(default).__name__})
        if default is None:
            v = ask("conf", k=key, d="\0")["v"]
            return None if v == "\0" else v
        return ask("conf", k=key, **({} if default is _rt else {"d": default}))["v"]

    @property
    def getAll(self):
        return ask("conf", k="", all=True)["v"]

    def unset(self, key):
        ask("conf", k=key, unset=True)

    def isModifiable(self, key):
        try:
            v = self.get(key)
            self.set(key, v)
            return True
        except Exception:
            return False


class Builder:
    def appName(self, name):
        return self

    def master(self, master):
        return self

    def remote(self, url="sc://"):
        return self

    def enableHiveSupport(self):
        return self

    def config(self, key=None, value=None, *, conf=None, map=None):
        return self

    def getOrCreate(self):
        return SparkSession._active or SparkSession()

    create = getOrCreate

    serverless = classWithProfile = remote


class _BuilderProperty:
    def __get__(self, obj, cls):
        return Builder()


def _dicts(data):
    return [dict(sorted(d.items())) if d is not None else None for d in data]


class SparkSession:
    """Entry point for DataFrames and SQL."""
    _active = None
    builder = _BuilderProperty()
    Builder = Builder

    def __init__(self):
        self._tags = set()
        SparkSession._active = self

    @classmethod
    def getActiveSession(cls):
        return cls._active

    @classmethod
    def active(cls):
        if cls._active is None:
            raise PySparkRuntimeError(errorClass="NO_ACTIVE_OR_DEFAULT_SESSION", messageParameters={})
        return cls._active

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return None

    @property
    def version(self):
        import pyspark
        return pyspark.__version__

    @property
    def conf(self):
        return RuntimeConf()

    @property
    def catalog(self):
        from pyspark.sql.connect.catalog import Catalog
        return Catalog(self)

    @property
    def udf(self):
        from pyspark.sql.connect.udf import UDFRegistration
        return UDFRegistration(self)

    @property
    def udtf(self):
        from pyspark.sql.connect.udf import UDTFRegistration
        return UDTFRegistration(self)

    @property
    def read(self):
        from pyspark.sql.connect.readwriter import DataFrameReader
        return DataFrameReader(self)

    @property
    def readStream(self):
        from pyspark.sql.connect.streaming import DataStreamReader
        return DataStreamReader(self)

    @property
    def streams(self):
        from pyspark.sql.connect.streaming import StreamingQueryManager
        return StreamingQueryManager(self)

    @property
    def tvf(self):
        from pyspark.sql.connect.udf import TableValuedFunction
        return TableValuedFunction(self)

    @property
    def is_stopped(self):
        return False

    @property
    def session_id(self):
        return ask("info", k="session")["v"]

    def stop(self):
        pass

    def __getattr__(self, name):
        if name in ("sparkContext", "_jsc", "_jconf", "_jvm", "_jsparkSession", "_sc", "newSession"):
            raise PySparkAttributeError(errorClass="JVM_ATTRIBUTE_NOT_SUPPORTED", messageParameters={"attr_name": name})
        raise AttributeError(f"'SparkSession' object has no attribute '{name}'")

    # ---------- tags of running work ----------
    def addTag(self, tag):
        self._tags.add(tag)

    def removeTag(self, tag):
        self._tags.discard(tag)

    def getTags(self):
        return set(self._tags)

    def clearTags(self):
        self._tags.clear()

    def interruptAll(self):
        return []

    def interruptTag(self, tag):
        return []

    def interruptOperation(self, op_id):
        return []

    def addArtifacts(self, *path, pyfile=False, archive=False, file=False):
        import sys
        for p in path:
            if pyfile and p not in sys.path:
                sys.path.insert(1, p)

    addArtifact = addArtifacts

    def copyFromLocalToFs(self, local_path, dest_path):
        import shutil
        shutil.copyfile(local_path, dest_path)

    # ---------- DataFrames ----------
    def _frame(self, o, **args):
        return DataFrame(Plan(o, **args), self)

    def range(self, start, end=None, step=1, numPartitions=None):
        if end is None:
            start, end = 0, start
        return self._frame("range", s=int(start), e=int(end), st=int(step))

    def table(self, tableName):
        if not isinstance(tableName, str):
            raise PySparkTypeError(errorClass="NOT_STR", messageParameters={"arg_name": "tableName", "arg_type": type(tableName).__name__})
        return self._frame("table", n=tableName)

    def sql(self, sqlQuery, args=None, **kwargs):
        text = sqlQuery
        keep = []
        if kwargs:
            vals = {}
            for k, v in kwargs.items():
                if isinstance(v, DataFrame):
                    keep.append(v)
                    vals[k] = f"`{ask('temp', v._plan)['n']}`"
                elif isinstance(v, Column):
                    vals[k] = v._s
                else:
                    vals[k] = v if not isinstance(v, str) else _lit(v)._s
            text = sqlQuery.format(**vals)
        if args is not None and not isinstance(args, (dict, list)):
            raise PySparkTypeError(errorClass="INVALID_TYPE", messageParameters={"arg_name": "args", "arg_type": type(args).__name__})
        a = None if not args else {str(k): _lit(v)._s for k, v in args.items()} if isinstance(args, dict) else [_lit(v)._s for v in args]
        plan = Plan("sql", [d._plan for d in keep], q=text)
        r = ask("sql", q=text, args=a, j=plan.id)
        if r.get("q"):
            plan.sent = True
            return DataFrame(plan, self)
        return self._local(r["cols"], r["rows"])

    def _local(self, cols, rows):
        """A DataFrame from the answer of the page."""
        from pyspark.sql.connect.dataframe import _schema_of
        s = _schema_of(cols)
        return self._frame("local", cols=[[f.name, _wire(f.dataType), f.nullable] for f in s.fields], rows=rows)

    def _make(self, schema, rows, check=True):
        """A DataFrame from Python rows (lists of values)."""
        from pyspark.sql._pandas import convert
        return self._frame("local", cols=[[f.name, _wire(f.dataType), f.nullable] for f in schema.fields], rows=convert(schema, rows) if check else rows)

    def createDataFrame(self, data, schema=None, samplingRatio=None, verifySchema=None):
        if isinstance(data, DataFrame):
            raise PySparkTypeError(errorClass="INVALID_TYPE", messageParameters={"arg_name": "data", "arg_type": "DataFrame"})
        if samplingRatio is not None:
            warnings.warn("'samplingRatio' is ignored. It is not supported with Spark Connect.")
        if verifySchema is not None:
            warnings.warn("'verifySchema' is ignored. It is not supported with Spark Connect.")
        typ = names = None
        if isinstance(schema, str):
            schema = _parse(schema)
        if isinstance(schema, (AtomicType, StructType)):
            typ = schema
        elif isinstance(schema, (list, tuple)):
            names = [x if isinstance(x, str) else str(x) for x in schema]
        elif schema is not None:
            if isinstance(schema, DataType):
                typ = schema
            else:
                raise PySparkTypeError(errorClass="NOT_LIST_OR_NONE_OR_STRUCT", messageParameters={"arg_name": "schema", "arg_type": type(schema).__name__})
        kind = type(data).__module__.split(".")[0]
        if kind == "numpy" and data.ndim not in (1, 2):
            raise PySparkValueError(errorClass="INVALID_NDARRAY_DIMENSION", messageParameters={"dimensions": "1 or 2"})
        if hasattr(data, "__len__") and len(data) == 0:
            if typ is None:
                raise PySparkValueError(errorClass="CANNOT_INFER_EMPTY_SCHEMA", messageParameters={})
            return self._make(typ if isinstance(typ, StructType) else StructType([StructField("value", typ)]), [])
        if kind in ("pandas", "numpy", "pyarrow", "pyspark") and hasattr(data, "columns") or kind == "numpy":
            from pyspark.sql._pandas import from_pandas
            return from_pandas(self, data, typ, names)
        rows = list(data)
        first = rows[0]
        if isinstance(first, dict):
            rows = _dicts(rows)
        elif not isinstance(first, (Row, tuple, list, dict)) and not hasattr(first, "__dict__"):
            rows = [[d] for d in rows]
        if typ is not None:
            if not isinstance(typ, StructType):
                typ = StructType([StructField("value", typ)])
                rows = [r if isinstance(r, (list, tuple)) and not isinstance(first, (list, tuple)) else (r,) for r in rows]
        else:
            typ = _infer_struct(rows[0], names)
            for r in rows[1:]:
                typ = _merge(typ, _infer_struct(r, names))
            if _has_null(typ):
                raise PySparkValueError(errorClass="CANNOT_DETERMINE_TYPE", messageParameters={})
            if names is not None and len(names) > len(typ.fields):
                _length(len(names), len(typ.fields))
        df = self._make(typ, rows)
        if names and typ.names[:len(names)] != names:
            df = df.toDF(*(names + typ.names[len(names):]))
        return df


def _length(want, have):
    raise PySparkValueError(errorClass="AXIS_LENGTH_MISMATCH", messageParameters={"expected_length": str(want), "actual_length": str(have)})


del collections, re
