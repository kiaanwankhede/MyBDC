"""DataFrames. A DataFrame is a description; rows are made when an action asks for them."""
import json
import math
import random
import sys
import warnings

from pyspark import _rt
from pyspark._rt import Plan, ask
from pyspark.errors import AnalysisException, PySparkAttributeError, PySparkIndexError, PySparkTypeError, PySparkValueError
from pyspark.sql.connect.column import Column, _col, _df_col, _lit, _q, _to_col
from pyspark.sql.types import (ArrayType, AtomicType, DataType, DoubleType, MapType, NumericType, Row, StructField, StructType,  # noqa: F401
                               _from_wire, _parse, _reader, _row, _rows, _same)
from pyspark.storagelevel import StorageLevel

_JOINS = {"inner": "INNER", "cross": "CROSS", "outer": "FULL OUTER", "full": "FULL OUTER", "fullouter": "FULL OUTER", "left": "LEFT OUTER", "leftouter": "LEFT OUTER",
          "right": "RIGHT OUTER", "rightouter": "RIGHT OUTER", "semi": "LEFT SEMI", "leftsemi": "LEFT SEMI", "anti": "LEFT ANTI", "leftanti": "LEFT ANTI"}


def _bad(cls, arg, v):
    return PySparkTypeError(errorClass=cls, messageParameters={"arg_name": arg, "arg_type": type(v).__name__})


def _flat(cols):
    return list(cols[0]) if len(cols) == 1 and isinstance(cols[0], (list, tuple)) else list(cols)


def _schema_of(cols):
    return StructType([StructField(c[0], _from_wire(c[1]), not c[2], {"comment": c[3]} if len(c) > 3 and c[3] else None) for c in cols])


def _wire(t):
    """A type as the engine writes it."""
    from pyspark.sql.types import _ddl
    return _ddl(t)


class DataFrame:
    """Rows with named columns."""

    def __init__(self, plan, session):
        self._plan = plan
        self._session = session
        self._cached_schema = None

    def _new(self, o, *others, **args):
        return DataFrame(Plan(o, [self._plan] + [d._plan for d in others], **args), self._session)

    # ---------- what it looks like ----------
    @property
    def sparkSession(self):
        return self._session

    sql_ctx = sparkSession

    @property
    def schema(self):
        if self._cached_schema is None:
            self._cached_schema = _schema_of(ask("schema", self._plan)["cols"])
        return self._cached_schema

    @property
    def columns(self):
        return list(self.schema.names)

    @property
    def dtypes(self):
        return [(f.name, f.dataType.simpleString()) for f in self.schema.fields]

    def __repr__(self):
        return "DataFrame[" + ", ".join(f"{n}: {t}" for n, t in self.dtypes) + "]"

    def printSchema(self, level=None):
        print(self.schema.treeString(level) if level else self.schema.treeString())

    def __dir__(self):
        names = set(object.__dir__(self))
        try:
            names |= {c for c in self.columns if c.isidentifier()}
        except Exception:
            pass
        return sorted(n for n in names)

    def _ipython_key_completions_(self):
        return self.columns

    @property
    def isStreaming(self):
        return bool(ask("streaming", self._plan)["v"])

    def isLocal(self):
        return False

    def explain(self, extended=None, mode=None):
        if extended is not None and mode is not None:
            raise PySparkValueError(errorClass="CANNOT_SET_TOGETHER", messageParameters={"arg_list": "extended and mode"})
        if isinstance(extended, str) and mode is None:
            mode, extended = extended, None
        if extended is not None and not isinstance(extended, bool):
            raise _bad("NOT_BOOL_OR_STR", "extended", extended)
        if mode is not None and not isinstance(mode, str):
            raise _bad("NOT_STR", "mode", mode)
        print(ask("explain", self._plan, mode=(mode or ("extended" if extended else "simple")).lower())["text"])

    def sameSemantics(self, other):
        if not isinstance(other, DataFrame):
            raise _bad("NOT_DATAFRAME", "other", other)
        return self.semanticHash() == other.semanticHash()

    def semanticHash(self):
        import hashlib
        seen = {}

        def one(p):
            if p.id not in seen:
                m = {k: v for k, v in p.msg.items() if k not in ("i", "k")}
                seen[p.id] = hashlib.md5((json.dumps(m, sort_keys=True, default=str) + "|".join(one(k) for k in p.kids)).encode()).hexdigest()
            return seen[p.id]
        n = int(one(self._plan)[:8], 16)
        return n - (1 << 32) if n >= 1 << 31 else n

    def inputFiles(self):
        return ask("files", self._plan)["v"]

    # ---------- actions ----------
    def _act(self, kind, **args):
        return ask("act", self._plan, kind=kind, **args)

    def collect(self):
        r = self._act("rows")
        self._cached_schema = self._cached_schema or _schema_of(r["cols"])
        return _rows(self._cached_schema, r["rows"])

    def _take(self, n):
        r = self._act("rows", n=n)
        return _rows(_schema_of(r["cols"]), r["rows"])

    def count(self):
        return self._act("count")["n"]

    def show(self, n=20, truncate=True, vertical=False):
        if not isinstance(n, int) or isinstance(n, bool):
            raise _bad("NOT_INT", "n", n)
        if not isinstance(vertical, bool):
            raise _bad("NOT_BOOL", "vertical", vertical)
        if not isinstance(truncate, bool):
            try:
                truncate = int(truncate)
            except ValueError:
                raise PySparkTypeError(errorClass="NOT_BOOL", messageParameters={"arg_name": "truncate", "arg_type": type(truncate).__name__})
        print(self._act("show", n=n, trunc=truncate, vert=vertical)["text"])

    def head(self, n=None):
        if n is None:
            r = self.head(1)
            return r[0] if r else None
        return self.take(n)

    def first(self):
        return self.head()

    def take(self, num):
        return self._take(num)

    def tail(self, num):
        return self._new("tail", n=num).collect()

    def isEmpty(self):
        return len(self.take(1)) == 0

    def toLocalIterator(self, prefetchPartitions=False):
        return iter(self.collect())

    def foreach(self, f):
        for r in self.collect():
            f(r)

    def foreachPartition(self, f):
        f(iter(self.collect()))

    def toPandas(self):
        from pyspark.sql._pandas import to_pandas
        r = self._act("pandas")
        return to_pandas(_schema_of(r["cols"]), r["data"], r["n"])

    def toArrow(self):
        import pyarrow
        return pyarrow.Table.from_pandas(self.toPandas(), preserve_index=False)

    def toJSON(self, use_unicode=True):
        from pyspark.sql import functions as F
        return self.select(F.to_json(F.struct(F.col("*"))).alias("value"))

    def display(self):
        """Shows the rows as a table below the cell, like display(df)."""
        from dbruntime.display import display
        display(self)

    @property
    def plot(self):
        from pyspark.sql._pandas import Plot
        return Plot(self)

    def pandas_api(self, index_col=None):
        import pyspark.pandas as ps
        d = ps.DataFrame(self.toPandas())
        return d if index_col is None else d.set_index(index_col)

    def executionInfo(self):
        return None

    @property
    def rdd(self):
        raise PySparkAttributeError(errorClass="JVM_ATTRIBUTE_NOT_SUPPORTED", messageParameters={"attr_name": "rdd"})

    # ---------- columns ----------
    def _has(self, name):
        if self._cached_schema is None:
            return False
        from pyspark.sql.connect.column import _split
        return _split(name)[0].lower() in [n.lower() for n in self._cached_schema.names]

    def __getattr__(self, name):
        if name.startswith("__") or name in ("_jseq", "_jdf", "_jmap", "_jcols"):
            raise PySparkAttributeError(errorClass="JVM_ATTRIBUTE_NOT_SUPPORTED", messageParameters={"attr_name": name})
        if name.startswith("_repr_") or name.startswith("_ipython"):
            raise AttributeError(name)
        if name not in self.columns:
            raise PySparkAttributeError(errorClass="ATTRIBUTE_NOT_SUPPORTED", messageParameters={"attr_name": name})
        return _df_col(self._plan.id, _q(name) if not name.isidentifier() else name)

    def _c(self, name):
        if name == "*":
            return Column(f"`#{self._plan.id}#`.*", "unresolvedstar()", kind="star")
        if name.endswith(".*"):
            return _col(name)
        return _df_col(self._plan.id, name)

    def __getitem__(self, item):
        if isinstance(item, str):
            if item != "*" and not self._has(item):
                self.select(item).schema
            return self._c(item)
        if isinstance(item, Column):
            return self.filter(item)
        if isinstance(item, (list, tuple)):
            return self.select(*item)
        if isinstance(item, int) and not isinstance(item, bool):
            return self._at(item)
        raise PySparkTypeError(errorClass="NOT_COLUMN_OR_INT_OR_LIST_OR_STR_OR_TUPLE", messageParameters={"arg_name": "item", "arg_type": type(item).__name__})

    def _at(self, i):
        """The column at a position, also when another one has the same name."""
        names = self.columns
        if not -len(names) <= i < len(names):
            raise IndexError("list index out of range")
        return _df_col(self._plan.id, _q(names[i]))

    def __setattr__(self, name, value):
        if name.startswith("_") or name in ("is_cached",):
            return object.__setattr__(self, name, value)
        if name in type(self).__dict__:
            raise AttributeError(f"property '{name}' of 'DataFrame' object has no setter")
        object.__setattr__(self, name, value)

    def colRegex(self, colName):
        if not isinstance(colName, str):
            raise _bad("NOT_STR", "colName", colName)
        import re
        pat = colName.strip("`")
        names = [n for n in self.columns if re.fullmatch(pat, n, re.I)]
        return Column(", ".join(self._c(_q(n))._s for n in names), f"UnresolvedRegex({colName})", kind="many")

    def metadataColumn(self, colName):
        return _col(colName)

    def _items(self, cols):
        out = []
        for c in _flat(cols):
            if isinstance(c, str):
                out.append(_col(c)._item())
            elif isinstance(c, Column):
                out.append(c._item())
            elif isinstance(c, DataFrame):
                raise PySparkTypeError(errorClass="NOT_LIST_OF_COLUMN_OR_STR", messageParameters={"arg_name": "columns"})
            else:
                raise PySparkTypeError(errorClass="NOT_LIST_OF_COLUMN_OR_STR", messageParameters={"arg_name": "columns"})
        return out

    def select(self, *cols):
        return self._new("sel", items=self._items(cols))

    def selectExpr(self, *expr):
        return self._new("sel", items=[e for x in expr for e in (x if isinstance(x, (list, tuple)) else [x])])

    def withColumn(self, colName, col):
        if not isinstance(colName, str):
            raise _bad("NOT_STR", "colName", colName)
        if not isinstance(col, Column):
            raise _bad("NOT_COLUMN", "col", col)
        return self._new("with", cols=[{"n": colName, "e": col._s}])

    def withColumns(self, *colsMap):
        assert len(colsMap) == 1
        m = colsMap[0]
        if not isinstance(m, dict):
            raise _bad("NOT_DICT", "colsMap", m)
        for n, c in m.items():
            if not isinstance(c, Column):
                raise _bad("NOT_COLUMN", "colsMap", c)
        return self._new("with", cols=[{"n": n, "e": c._s} for n, c in m.items()])

    def withColumnRenamed(self, existing, new):
        return self.withColumnsRenamed({existing: new})

    def withColumnsRenamed(self, colsMap):
        if not isinstance(colsMap, dict):
            raise _bad("NOT_DICT", "colsMap", colsMap)
        return self._new("rename", m=[[a, b] for a, b in colsMap.items()])

    def withMetadata(self, columnName, metadata):
        if not isinstance(metadata, dict):
            raise _bad("NOT_DICT", "metadata", metadata)
        return self._new("with", cols=[{"n": columnName, "e": _col(columnName)._s, "m": metadata}])

    def drop(self, *cols):
        l = _flat(cols) if len(cols) == 1 else list(cols)
        names, ex = [], []
        for c in l:
            if isinstance(c, str):
                names.append(c)
            elif isinstance(c, Column):
                ex.append(c._s)
            else:
                raise PySparkTypeError(errorClass="NOT_COLUMN_OR_STR", messageParameters={"arg_name": "cols", "arg_type": type(c).__name__})
        return self._new("drop", names=names, cols=ex)

    def toDF(self, *cols):
        for c in cols:
            if not isinstance(c, str):
                raise PySparkTypeError(errorClass="NOT_LIST_OF_STR", messageParameters={"arg_name": "cols", "arg_type": type(c).__name__})
        return self._new("toDF", names=list(cols))

    def to(self, schema):
        if not isinstance(schema, StructType):
            raise _bad("NOT_STRUCT", "schema", schema)
        return self._new("to", cols=[[f.name, _wire(f.dataType), f.nullable] for f in schema.fields])

    def alias(self, alias):
        if not isinstance(alias, str):
            raise _bad("NOT_STR", "alias", alias)
        return self._new("alias", n=alias)

    # ---------- rows ----------
    def filter(self, condition):
        if isinstance(condition, str):
            return self._new("where", c=condition)
        if not isinstance(condition, Column):
            raise _bad("NOT_COLUMN_OR_STR", "condition", condition)
        return self._new("where", c=condition._s)

    where = filter

    def limit(self, num):
        return self._new("limit", n=num)

    def offset(self, num):
        return self._new("offset", n=num)

    def distinct(self):
        return self._new("distinct")

    def dropDuplicates(self, subset=None):
        if subset is not None and not isinstance(subset, (list, tuple)):
            raise _bad("NOT_LIST_OR_TUPLE", "subset", subset)
        return self.distinct() if subset is None else self._new("dedup", sub=list(subset))

    drop_duplicates = dropDuplicates

    def dropDuplicatesWithinWatermark(self, subset=None):
        return self.dropDuplicates(subset)

    def _sort_cols(self, cols, ascending=None):
        if not cols:
            raise PySparkValueError(errorClass="CANNOT_BE_EMPTY", messageParameters={"item": "column"})
        out = []
        for c in _flat(cols):
            if isinstance(c, int) and not isinstance(c, bool):
                if c == 0:
                    raise PySparkIndexError(errorClass="ZERO_INDEX", messageParameters={})
                out.append(self._at(c - 1) if c > 0 else self._at(-c - 1).desc())
            elif isinstance(c, str):
                out.append(_col(c))
            elif isinstance(c, Column):
                out.append(c)
            else:
                raise PySparkTypeError(errorClass="NOT_LIST_OF_COLUMN_OR_STR", messageParameters={"arg_name": "cols"})
        if ascending is None:
            ascending = True
        if isinstance(ascending, (bool, int)):
            if not ascending:
                out = [c.desc() for c in out]
        elif isinstance(ascending, (list, tuple)):
            out = [c if a else c.desc() for a, c in zip(ascending, out)]
        else:
            raise _bad("NOT_BOOL_OR_LIST", "ascending", ascending)
        return [c._s for c in out]

    def sort(self, *cols, ascending=None):
        return self._new("sort", by=self._sort_cols(cols, ascending))

    orderBy = sort

    def sortWithinPartitions(self, *cols, ascending=None):
        return self._new("sort", by=self._sort_cols(cols, ascending))

    def sample(self, withReplacement=None, fraction=None, seed=None):
        if isinstance(withReplacement, float) and fraction is None or isinstance(withReplacement, float) and isinstance(fraction, int):
            if fraction is not None:
                seed = fraction
            withReplacement, fraction = None, withReplacement
        if not isinstance(fraction, (int, float)) or isinstance(fraction, bool) or (withReplacement is not None and not isinstance(withReplacement, bool)):
            raise PySparkTypeError(errorClass="NOT_BOOL_OR_FLOAT_OR_INT", messageParameters={"arg_name": "withReplacement (optional), fraction (required) and seed (optional)", "arg_type": ", ".join(
                type(a).__name__ for a in (withReplacement, fraction, seed))})
        return self._new("sample", f=float(fraction), wr=bool(withReplacement), seed=random.randint(0, sys.maxsize) % (1 << 53) if seed is None else int(seed))

    def sampleBy(self, col, fractions, seed=None):
        if not isinstance(fractions, dict):
            raise _bad("NOT_DICT", "fractions", fractions)
        for k, v in fractions.items():
            if not isinstance(k, (float, int, str)):
                raise PySparkTypeError(errorClass="DISALLOWED_TYPE_FOR_CONTAINER", messageParameters={"arg_name": "fractions", "arg_type": type(fractions).__name__, "allowed_types": "float, int, str", "item_type": type(k).__name__})
        return self._new("sampleBy", c=_to_col(col)._s, fr=[[_lit(k)._s, float(v)] for k, v in fractions.items()], seed=random.randint(0, 1 << 52) if seed is None else int(seed))

    def randomSplit(self, weights, seed=None):
        for w in weights:
            if w < 0.0:
                raise PySparkValueError(errorClass="VALUE_NOT_POSITIVE", messageParameters={"arg_name": "weights", "arg_value": str(w)})
        seed = random.randint(0, 1 << 52) if seed is None else int(seed)
        total, lo, out = sum(weights), 0.0, []
        for w in weights:
            hi = lo + w / total
            out.append(self._new("sample", lo=lo, f=1.0000001 if hi > 0.9999999 else hi, wr=False, seed=seed))
            lo = hi
        return out

    # ---------- groups ----------
    def _by(self, cols):
        out = []
        for c in _flat(cols):
            if isinstance(c, int) and not isinstance(c, bool):
                if c < 1:
                    raise PySparkIndexError(errorClass="INDEX_NOT_POSITIVE", messageParameters={"index": str(c)})
                out.append(self._at(c - 1))
            elif isinstance(c, (str, Column)):
                out.append(_to_col(c) if isinstance(c, str) else c)
            else:
                raise PySparkTypeError(errorClass="NOT_LIST_OF_COLUMN_OR_STR", messageParameters={"arg_name": "cols", "arg_type": type(c).__name__})
        return out

    def groupBy(self, *cols):
        from pyspark.sql.connect.group import GroupedData
        return GroupedData(self, self._by(cols))

    groupby = groupBy

    def rollup(self, *cols):
        from pyspark.sql.connect.group import GroupedData
        return GroupedData(self, self._by(cols), "ROLLUP")

    def cube(self, *cols):
        from pyspark.sql.connect.group import GroupedData
        return GroupedData(self, self._by(cols), "CUBE")

    def groupingSets(self, groupingSets, *cols):
        from pyspark.sql.connect.group import GroupedData
        by = self._by(cols)
        texts = [c._s for c in by]
        return GroupedData(self, by, "SETS", sets=[[texts.index(c._s) for c in self._by((list(s),))] for s in groupingSets])

    def agg(self, *exprs):
        if not exprs:
            raise PySparkValueError(errorClass="CANNOT_BE_EMPTY", messageParameters={"item": "exprs"})
        assert len(exprs) == 1 and isinstance(exprs[0], dict) or all(isinstance(c, Column) for c in exprs), "all exprs should be Expression"
        return self.groupBy().agg(*exprs)

    # ---------- several DataFrames ----------
    def join(self, other, on=None, how=None):
        if not isinstance(other, DataFrame):
            raise _bad("NOT_DATAFRAME", "other", other)
        if how is not None and not isinstance(how, str):
            raise _bad("NOT_STR", "how", how)
        kind = "INNER"
        if how is not None:
            kind = _JOINS.get(how.lower().replace("_", ""))
            if kind is None:
                raise AnalysisException(errorClass="UNSUPPORTED_JOIN_TYPE", messageParameters={"typ": how, "supported": '\'' + "', '".join(
                    ("inner", "outer", "full", "fullouter", "full_outer", "leftouter", "left", "left_outer", "rightouter", "right", "right_outer", "leftsemi", "left_semi", "semi", "leftanti", "left_anti", "anti", "cross")) + "'"})
        l = [] if on is None else list(on) if isinstance(on, (list, tuple)) else [on]
        if l and all(isinstance(c, str) for c in l):
            return self._new("join", other, how=kind, using=l)
        if any(not isinstance(c, Column) for c in l):
            raise PySparkTypeError(errorClass="NOT_LIST_OF_COLUMN_OR_STR", messageParameters={"arg_name": "on"})
        return self._new("join", other, how=kind, on=" AND ".join(c._s for c in l) or None)

    def crossJoin(self, other):
        if not isinstance(other, DataFrame):
            raise _bad("NOT_DATAFRAME", "other", other)
        return self._new("join", other, how="CROSS")

    def _set(self, op, all_, other, **args):
        if not isinstance(other, DataFrame):
            raise _bad("NOT_DATAFRAME", "other", other)
        return self._new("set", other, op=op, all=all_, **args)

    def union(self, other):
        return self._set("UNION", True, other)

    unionAll = union

    def unionByName(self, other, allowMissingColumns=False):
        return self._set("UNION", True, other, byName=True, miss=bool(allowMissingColumns))

    def intersect(self, other):
        return self._set("INTERSECT", False, other)

    def intersectAll(self, other):
        return self._set("INTERSECT", True, other)

    def subtract(self, other):
        return self._set("EXCEPT", False, other)

    def exceptAll(self, other):
        return self._set("EXCEPT", True, other)

    # ---------- another shape ----------
    def unpivot(self, ids, values, variableColumnName, valueColumnName):
        def names(l):
            return self._items((list(l) if isinstance(l, (list, tuple)) else [l],))
        return self._new("unpivot", ids=[] if ids is None else names(ids), vals=None if values is None else names(values), vn=variableColumnName, vl=valueColumnName)

    melt = unpivot

    def transpose(self, indexColumn=None):
        return self._new("transpose", c=None if indexColumn is None else indexColumn if isinstance(indexColumn, str) else indexColumn._x[1])

    def transform(self, func, *args, **kwargs):
        r = func(self, *args, **kwargs)
        assert isinstance(r, DataFrame), "Func returned an instance of type [%s], should have been DataFrame." % type(r)
        return r

    def mapInPandas(self, func, schema, barrier=False, profile=None):
        from pyspark.sql.connect.udf import _fn_id
        s = _parse(schema)
        return self._new("py", f=_fn_id(func, s, "map"), kind="map", name=getattr(func, "__name__", "func"), cols=[[f.name, _wire(f.dataType)] for f in s.fields])

    def mapInArrow(self, func, schema, barrier=False, profile=None):
        from pyspark.sql.connect.udf import _fn_id
        s = _parse(schema)
        return self._new("py", f=_fn_id(func, s, "mapArrow"), kind="mapArrow", name=getattr(func, "__name__", "func"), cols=[[f.name, _wire(f.dataType)] for f in s.fields])

    # ---------- missing values and statistics ----------
    @property
    def na(self):
        return DataFrameNaFunctions(self)

    @property
    def stat(self):
        return DataFrameStatFunctions(self)

    def _sub(self, subset, cls="NOT_LIST_OR_STR_OR_TUPLE"):
        if subset is None:
            return None
        if isinstance(subset, str):
            return [subset]
        if not isinstance(subset, (list, tuple)):
            raise _bad(cls, "subset", subset)
        return list(subset)

    def fillna(self, value, subset=None):
        if not isinstance(value, (float, int, str, bool, dict)):
            raise _bad("NOT_BOOL_OR_DICT_OR_FLOAT_OR_INT_OR_STR", "value", value)
        if isinstance(value, dict):
            if not value:
                raise PySparkValueError(errorClass="CANNOT_BE_EMPTY", messageParameters={"item": "value"})
            return self._new("fill", map=[[k, _lit(v)._s] for k, v in value.items()])
        return self._new("fill", v=_lit(value)._s, sub=self._sub(subset))

    def dropna(self, how="any", thresh=None, subset=None):
        if how is not None and how not in ("any", "all"):
            raise PySparkValueError(errorClass="VALUE_NOT_ANY_OR_ALL", messageParameters={"arg_name": "how", "arg_value": str(how)})
        return self._new("dropna", how=how, th=thresh, sub=self._sub(subset))

    def replace(self, to_replace, value=None, subset=None, **kw):
        ok = (bool, float, int, str, list, tuple)
        if not isinstance(to_replace, ok + (dict,)):
            raise _bad("NOT_BOOL_OR_DICT_OR_FLOAT_OR_INT_OR_LIST_OR_STR_OR_TUPLE", "to_replace", to_replace)
        if value is not None and not isinstance(value, ok):
            raise PySparkTypeError(errorClass="NOT_BOOL_OR_FLOAT_OR_INT_OR_LIST_OR_NONE_OR_STR_OR_TUPLE", messageParameters={"arg_name": "value", "arg_type": type(value).__name__})
        if isinstance(to_replace, dict):
            prs = list(to_replace.items())
            if value is not None:
                warnings.warn("to_replace is a dict and value is not None. value will be ignored.")
        else:
            a = list(to_replace) if isinstance(to_replace, (list, tuple)) else [to_replace]
            b = list(value) if isinstance(value, (list, tuple)) else [value] * len(a)
            if len(a) != len(b):
                raise PySparkValueError(errorClass="LENGTH_SHOULD_BE_THE_SAME", messageParameters={"arg1": "to_replace", "arg2": "value", "arg1_length": str(len(a)), "arg2_length": str(len(b))})
            prs = list(zip(a, b))

        def kind(v):
            return "b" if isinstance(v, bool) else "n" if isinstance(v, (int, float)) else "s"
        for side in ([k for k, _ in prs], [v for _, v in prs if v is not None]):
            if len({kind(v) for v in side}) > 1:
                raise PySparkValueError(errorClass="MIXED_TYPE_REPLACEMENT", messageParameters={})
        return self._new("replace", prs=[[_lit(k)._s, _lit(v)._s] for k, v in prs], sub=self._sub(subset))

    def describe(self, *cols):
        return self._new("stats", stats=["count", "mean", "stddev", "min", "max"], cols=_flat(cols))

    def summary(self, *statistics):
        return self._new("stats", stats=_flat(statistics) or ["count", "mean", "stddev", "min", "25%", "50%", "75%", "max"], cols=[])

    def crosstab(self, col1, col2):
        for k, v in (("col1", col1), ("col2", col2)):
            if not isinstance(v, str):
                raise _bad("NOT_STR", k, v)
        return self._new("crosstab", a=col1, b=col2)

    def freqItems(self, cols, support=None):
        if not isinstance(cols, (list, tuple)):
            raise _bad("NOT_LIST_OR_TUPLE", "cols", cols)
        return self._new("freq", cols=list(cols), s=0.01 if support is None else support)

    def approxQuantile(self, col, probabilities, relativeError):
        if not isinstance(col, (str, list, tuple)):
            raise _bad("NOT_LIST_OR_STR_OR_TUPLE", "col", col)
        cols = [col] if isinstance(col, str) else list(col)
        if not isinstance(probabilities, (list, tuple)):
            raise _bad("NOT_LIST_OR_TUPLE", "probabilities", probabilities)
        for p in probabilities:
            if not isinstance(p, (float, int)) or p < 0 or p > 1:
                raise PySparkTypeError(errorClass="NOT_LIST_OF_FLOAT_OR_INT", messageParameters={"arg_name": "probabilities", "arg_type": type(p).__name__})
        r = ask("quantile", self._plan, cols=cols, ps=[float(p) for p in probabilities])["v"]
        r = [[float(v) for v in l] for l in r]
        return r[0] if isinstance(col, str) else r

    def corr(self, col1, col2, method=None):
        if method and method != "pearson":
            raise PySparkValueError(errorClass="VALUE_NOT_PEARSON", messageParameters={"arg_name": "method", "arg_value": method})
        return self._one(f"corr({_col(col1)._s}, {_col(col2)._s})")

    def cov(self, col1, col2):
        return self._one(f"covar_samp({_col(col1)._s}, {_col(col2)._s})")

    def _one(self, sql):
        v = self._new("agg", by=[], items=[sql]).collect()[0][0]
        return math.nan if v is None else v

    # ---------- names in the catalog ----------
    def _view(self, name, replace):
        if not isinstance(name, str):
            raise _bad("NOT_STR", "name", name)
        ask("view", self._plan, n=name, replace=replace)
        _rt.keep[name.lower()] = self._plan

    def createTempView(self, name):
        self._view(name, False)

    def createOrReplaceTempView(self, name):
        self._view(name, True)

    def registerTempTable(self, name):
        warnings.warn("Deprecated in 2.0, use createOrReplaceTempView instead.", FutureWarning)
        self._view(name, True)

    def createGlobalTempView(self, name):
        ask("no", what="GLOBAL TEMPORARY VIEW")

    createOrReplaceGlobalTempView = createGlobalTempView

    # ---------- saving ----------
    @property
    def write(self):
        from pyspark.sql.connect.readwriter import DataFrameWriter
        return DataFrameWriter(self)

    def writeTo(self, table):
        from pyspark.sql.connect.readwriter import DataFrameWriterV2
        return DataFrameWriterV2(self, table)

    @property
    def writeStream(self):
        from pyspark.sql.connect.streaming import DataStreamWriter
        return DataStreamWriter(self)

    def mergeInto(self, table, condition):
        from pyspark.sql.connect.merge import MergeIntoWriter
        return MergeIntoWriter(self, table, condition)

    # ---------- partitions, caches and hints ----------
    def _parts(self, name, numPartitions, cols):
        if not isinstance(numPartitions, (int, str, Column)):
            raise _bad("NOT_COLUMN_OR_INT_OR_STR", "numPartitions", numPartitions)
        n = numPartitions if isinstance(numPartitions, int) else None
        if n is not None and n <= 0:
            raise PySparkValueError(errorClass="VALUE_NOT_POSITIVE", messageParameters={"arg_name": "numPartitions", "arg_value": str(n)})
        l = list(cols) if n is not None else [numPartitions] + list(cols)
        return self._new("same", parts=n, by=[_to_col(c)._s for c in _flat(l)] if l else [], h=name)

    def repartition(self, numPartitions, *cols):
        return self._parts("repartition", numPartitions, cols)

    def repartitionByRange(self, numPartitions, *cols):
        return self._parts("repartitionByRange", numPartitions, cols)

    def repartitionById(self, numPartitions, partitionIdCol):
        return self._parts("repartitionById", numPartitions, [partitionIdCol])

    def coalesce(self, numPartitions):
        if not isinstance(numPartitions, int) or isinstance(numPartitions, bool):
            raise _bad("NOT_INT", "numPartitions", numPartitions)
        return self._new("same", parts=numPartitions, h="coalesce")

    def hint(self, name, *parameters):
        if not isinstance(name, str):
            raise _bad("NOT_STR", "name", name)
        return self._new("same", h=name)

    def cache(self):
        ask("cache", self._plan, on=True)
        return self

    def persist(self, storageLevel=StorageLevel.MEMORY_AND_DISK_DESER):
        ask("cache", self._plan, on=True)
        return self

    def unpersist(self, blocking=False):
        ask("cache", self._plan, on=False)
        return self

    @property
    def is_cached(self):
        return False

    @property
    def storageLevel(self):
        return StorageLevel(False, False, False, False, 1)

    def checkpoint(self, eager=True, storageLevel=None):
        ask("no", what="DataFrame.checkpoint")

    def localCheckpoint(self, eager=True, storageLevel=None):
        ask("no", what="DataFrame.localCheckpoint")

    def withWatermark(self, eventTime, delayThreshold):
        if not eventTime or not isinstance(eventTime, str):
            raise _bad("NOT_STR", "eventTime", eventTime)
        if not delayThreshold or not isinstance(delayThreshold, str):
            raise _bad("NOT_STR", "delayThreshold", delayThreshold)
        from pyspark.sql.connect.streaming import _delay
        return self._new("mark", c=eventTime, d=delayThreshold, late=_delay(delayThreshold))

    def observe(self, observation, *exprs):
        from pyspark.sql.observation import Observation
        if not exprs:
            raise PySparkValueError(errorClass="CANNOT_BE_EMPTY", messageParameters={"item": "exprs"})
        if not all(isinstance(c, Column) for c in exprs):
            raise PySparkTypeError(errorClass="NOT_LIST_OF_COLUMN", messageParameters={"arg_name": "exprs"})
        if isinstance(observation, Observation):
            observation._on(self, exprs)
        elif not isinstance(observation, str):
            raise _bad("NOT_LIST_OF_COLUMN", "observation", observation)
        return self._new("same", h="observe")

    # ---------- as a part of another query ----------
    def scalar(self):
        return Column(f"(SELECT * FROM `{ask('temp', self._plan)['n']}`)", "scalar()")

    def exists(self):
        return Column(f"EXISTS (SELECT * FROM `{ask('temp', self._plan)['n']}`)", "exists()")


class DataFrameNaFunctions:
    def __init__(self, df):
        self.df = df

    def fill(self, value, subset=None):
        return self.df.fillna(value, subset)

    def drop(self, how="any", thresh=None, subset=None):
        return self.df.dropna(how, thresh, subset)

    def replace(self, to_replace, value=None, subset=None):
        return self.df.replace(to_replace, value, subset)


class DataFrameStatFunctions:
    def __init__(self, df):
        self.df = df

    def cov(self, col1, col2):
        return self.df.cov(col1, col2)

    def corr(self, col1, col2, method=None):
        return self.df.corr(col1, col2, method)

    def approxQuantile(self, col, probabilities, relativeError):
        return self.df.approxQuantile(col, probabilities, relativeError)

    def crosstab(self, col1, col2):
        return self.df.crosstab(col1, col2)

    def freqItems(self, cols, support=None):
        return self.df.freqItems(cols, support)

    def sampleBy(self, col, fractions, seed=None):
        return self.df.sampleBy(col, fractions, seed)


del AtomicType, DataType, DoubleType, MapType, NumericType, Row, _reader, _row, _same
