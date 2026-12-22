"""Groups of rows."""
from pyspark.errors import PySparkTypeError, PySparkValueError
from pyspark.sql.connect.column import Column, _col, _lit
from pyspark.sql.types import NumericType, _parse


class GroupedData:
    def __init__(self, df, by, kind=None, pivot=None, vals=None, sets=None):
        self._df = df
        self._by = by
        self._kind = kind
        self._pivot = pivot
        self._vals = vals
        self._sets = sets

    @property
    def session(self):
        return self._df._session

    def __repr__(self):
        kind = {None: "GroupBy", "ROLLUP": "RollUp", "CUBE": "Cube", "SETS": "GroupingSets"}[self._kind] if self._pivot is None else "Pivot"
        by = ", ".join(c._al[0] if c._al else c._r for c in self._by)
        return f"GroupedData[grouping expressions: [{by}], value: {repr(self._df)[len('DataFrame'):]}, type: {kind}]"

    def _run(self, items):
        by = [{"e": c._s, "a": c._al[0] if c._al else None} if c._kind != "expr" or c._al else {"e": c._s, "a": c._x[1]} for c in self._by]
        if self._pivot is not None:
            return self._df._new("pivot", by=by, c=self._pivot._s, vals=self._vals, items=items)
        args = {"by": by, "items": items}
        if self._kind and by:
            args["kind"] = self._kind
        if self._kind == "SETS":
            args["sets"] = self._sets
        return self._df._new("agg", **args)

    def agg(self, *exprs):
        if not exprs:
            raise PySparkValueError(errorClass="CANNOT_BE_EMPTY", messageParameters={"item": "exprs"})
        if len(exprs) == 1 and isinstance(exprs[0], dict):
            items = []
            for k, f in exprs[0].items():
                items.append(f"{f}({'1' if k == '*' and f.lower() == 'count' else _col(k)._s})")
            return self._run(items)
        for c in exprs:
            if not isinstance(c, Column):
                raise PySparkTypeError(errorClass="NOT_LIST_OF_COLUMN", messageParameters={"arg_name": "exprs"})
        return self._run([c._item() for c in exprs])

    def _numeric(self, name, cols):
        schema = self._df.schema
        nums = [f.name for f in schema.fields if isinstance(f.dataType, NumericType)]
        if cols:
            bad = [c for c in cols if c not in nums and not self._deep(schema, c)]
            if bad:
                raise PySparkTypeError(errorClass="NOT_NUMERIC_COLUMNS", messageParameters={"invalid_columns": str(bad)})
        else:
            by = {c._x[1] for c in self._by if c._kind == "ref" and c._x}
            cols = [n for n in nums if n not in by]
        return self._run([f"{name}({_col(c if '.' in c or '`' in c else '`' + c.replace('`', '``') + '`')._s})" for c in cols])

    @staticmethod
    def _deep(schema, name):
        return "." in name or "`" in name

    def min(self, *cols):
        return self._numeric("min", cols)

    def max(self, *cols):
        return self._numeric("max", cols)

    def sum(self, *cols):
        return self._numeric("sum", cols)

    def avg(self, *cols):
        return self._numeric("avg", cols)

    mean = avg

    def count(self):
        return self._run(["count(1) AS count"])

    def pivot(self, pivot_col, values=None):
        if self._kind is not None or self._pivot is not None:
            raise PySparkValueError(errorClass="UNSUPPORTED_OPERATION", messageParameters={"operation": "pivot after " + ("rollup" if self._kind == "ROLLUP" else "cube" if self._kind == "CUBE" else "pivot")})
        if values is not None:
            for v in values:
                if not isinstance(v, (bool, float, int, str, Column)):
                    raise PySparkTypeError(errorClass="NOT_BOOL_OR_FLOAT_OR_INT_OR_STR", messageParameters={"arg_name": "value", "arg_type": type(v).__name__})
        c = _col(pivot_col) if isinstance(pivot_col, str) else pivot_col
        return GroupedData(self._df, self._by, None, c, None if values is None else [_lit(v)._s for v in values])

    # ---------- pandas functions for whole groups ----------
    def apply(self, udf):
        import warnings
        warnings.warn("It is preferred to use 'applyInPandas' over this API. This API will be deprecated in the future releases. See SPARK-28264 for more details.", UserWarning)
        return self.applyInPandas(udf.func, udf.returnType)

    def _names(self):
        return [c._s for c in self._by]

    def _py(self, kind, func, schema, others=(), by=None):
        from pyspark.sql.connect.dataframe import _wire
        from pyspark.sql.connect.udf import _fn_id
        s = _parse(schema)
        return self._df._new("py", *others, f=_fn_id(func, s, kind), kind=kind, name=getattr(func, "__name__", "func"), by=by or [self._names()], cols=[[f.name, _wire(f.dataType)] for f in s.fields])

    def applyInPandas(self, func, schema):
        return self._py("group", func, schema)

    def applyInArrow(self, func, schema):
        return self._py("groupArrow", func, schema)

    def cogroup(self, other):
        return PandasCogroupedOps(self, other)


class PandasCogroupedOps:
    def __init__(self, gd1, gd2):
        self._gd1 = gd1
        self._gd2 = gd2

    def applyInPandas(self, func, schema):
        return self._gd1._py("cogroup", func, schema, [self._gd2._df], [self._gd1._names(), self._gd2._names()])
