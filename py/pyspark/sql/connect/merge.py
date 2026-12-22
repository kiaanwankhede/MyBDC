"""MERGE with DataFrames: DataFrame.mergeInto() and DeltaTable.merge() write the same statement."""
from pyspark._rt import ask
from pyspark.errors import PySparkTypeError
from pyspark.sql.connect.column import Column, _lit, _q, _split


def _name(k):
    return ".".join(_q(p) for p in _split(k))


def _expr(v):
    return v._s if isinstance(v, Column) else str(v) if isinstance(v, str) else _lit(v)._s


class Clauses:
    """The WHEN parts of a MERGE statement."""

    def __init__(self):
        self.l = []
        self.evo = False

    def add(self, when, cond, act, pairs=None):
        s = f" WHEN {when}" + (f" AND {_expr(cond)}" if cond is not None else "") + " THEN " + act
        if pairs is not None:
            if not isinstance(pairs, dict):
                raise PySparkTypeError(errorClass="NOT_DICT", messageParameters={"arg_name": "set", "arg_type": type(pairs).__name__})
            if act == "INSERT":
                s += " (" + ", ".join(_name(k).split(".")[-1] if "." in k else _name(k) for k in pairs) + ") VALUES (" + ", ".join(_expr(v) for v in pairs.values()) + ")"
            else:
                s += " SET " + ", ".join(f"{_name(k)} = {_expr(v)}" for k, v in pairs.items())
        self.l.append(s)

    def run(self, target, alias, plan, src, cond):
        q = f"MERGE {'WITH SCHEMA EVOLUTION ' if self.evo else ''}INTO {target}{f' AS {alias}' if alias else ''} USING {f'(SELECT * FROM #1) AS {src}' if src else '#1'} ON {_expr(cond)}" + "".join(self.l)
        return ask("stmt", plan, q=q)


class MergeIntoWriter:
    def __init__(self, df, table, condition):
        self._df = df
        self._table = table
        self._cond = condition
        self._c = Clauses()

    def whenMatched(self, condition=None):
        return _When(self, "MATCHED", condition)

    def whenNotMatched(self, condition=None):
        return _WhenNot(self, condition)

    def whenNotMatchedBySource(self, condition=None):
        return _When(self, "NOT MATCHED BY SOURCE", condition)

    def withSchemaEvolution(self):
        self._c.evo = True
        return self

    def merge(self):
        alias = self._df._plan.msg.get("n") if self._df._plan.msg["o"] == "alias" else None
        self._c.run(self._table, None, self._df._plan, alias, self._cond)


class _When:
    def __init__(self, w, when, cond):
        self._w, self._when, self._cond = w, when, cond

    def updateAll(self):
        self._w._c.add(self._when, self._cond, "UPDATE SET *")
        return self._w

    def update(self, assignments):
        self._w._c.add(self._when, self._cond, "UPDATE", assignments)
        return self._w

    def delete(self):
        self._w._c.add(self._when, self._cond, "DELETE")
        return self._w


class _WhenNot:
    def __init__(self, w, cond):
        self._w, self._cond = w, cond

    def insertAll(self):
        self._w._c.add("NOT MATCHED", self._cond, "INSERT *")
        return self._w

    def insert(self, assignments):
        self._w._c.add("NOT MATCHED", self._cond, "INSERT", assignments)
        return self._w
