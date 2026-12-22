"""DeltaTable: changes, history and maintenance of a Delta table."""
from pyspark._rt import ask
from pyspark.sql import DataFrame, SparkSession
from pyspark.sql.connect.column import Column, _q
from pyspark.sql.connect.merge import Clauses, _expr, _name
from pyspark.sql.types import DataType, StructType


def _run(q):
    r = ask("stmt", q=q)
    return SparkSession.active()._local(r["cols"], r["rows"])


class DeltaTable:
    def __init__(self, spark, name, alias=None):
        self._spark = spark
        self._n = name
        self._a = alias

    @classmethod
    def forName(cls, sparkSession, tableOrViewName):
        t = cls(sparkSession, tableOrViewName)
        sparkSession.table(tableOrViewName).schema
        fmt = ask("delta", n=tableOrViewName)["v"]
        if not fmt:
            ask("fail", cls="DELTA_MISSING_DELTA_TABLE", msg=f"`{tableOrViewName}` is not a Delta table.", state="42P01")
        return t

    @classmethod
    def forPath(cls, sparkSession, path, hadoopConf=None):
        if not cls.isDeltaTable(sparkSession, path):
            ask("fail", cls="DELTA_MISSING_DELTA_TABLE", msg=f"`{path}` is not a Delta table.", state="42P01")
        return cls(sparkSession, f"delta.`{path}`")

    @classmethod
    def isDeltaTable(cls, sparkSession, identifier):
        return ask("delta", p=identifier)["v"]

    @classmethod
    def create(cls, sparkSession=None):
        return DeltaTableBuilder(sparkSession or SparkSession.active(), "CREATE TABLE")

    @classmethod
    def createIfNotExists(cls, sparkSession=None):
        return DeltaTableBuilder(sparkSession or SparkSession.active(), "CREATE TABLE IF NOT EXISTS")

    @classmethod
    def replace(cls, sparkSession=None):
        return DeltaTableBuilder(sparkSession or SparkSession.active(), "REPLACE TABLE")

    @classmethod
    def createOrReplace(cls, sparkSession=None):
        return DeltaTableBuilder(sparkSession or SparkSession.active(), "CREATE OR REPLACE TABLE")

    @classmethod
    def convertToDelta(cls, sparkSession, identifier, partitionSchema=None):
        _run(f"CONVERT TO DELTA {identifier}")
        return cls.forName(sparkSession, identifier)

    @property
    def _t(self):
        return self._n + (f" AS {self._a}" if self._a else "")

    def toDF(self):
        d = self._spark.table(self._n)
        return d.alias(self._a) if self._a else d

    def alias(self, aliasName):
        return DeltaTable(self._spark, self._n, aliasName)

    def generate(self, mode):
        _run(f"GENERATE {mode} FOR TABLE {self._n}")

    def delete(self, condition=None):
        return _run(f"DELETE FROM {self._t}" + ("" if condition is None else f" WHERE {_expr(condition)}"))

    def update(self, condition=None, set=None):
        if set is None:
            raise ValueError("'set' argument is required")
        return _run(f"UPDATE {self._t} SET " + ", ".join(f"{_name(k)} = {_expr(v)}" for k, v in set.items()) + ("" if condition is None else f" WHERE {_expr(condition)}"))

    def merge(self, source, condition):
        if not isinstance(source, DataFrame):
            raise TypeError("source must be a DataFrame, got " + str(type(source)))
        return DeltaMergeBuilder(self, source, condition)

    def vacuum(self, retentionHours=None):
        return _run(f"VACUUM {self._n}" + ("" if retentionHours is None else f" RETAIN {retentionHours:g} HOURS"))

    def history(self, limit=None):
        return _run(f"DESCRIBE HISTORY {self._n}" + ("" if limit is None else f" LIMIT {limit}"))

    def detail(self):
        return _run(f"DESCRIBE DETAIL {self._n}")

    def restoreToVersion(self, version):
        return _run(f"RESTORE TABLE {self._n} TO VERSION AS OF {version}")

    def restoreToTimestamp(self, timestamp):
        return _run(f"RESTORE TABLE {self._n} TO TIMESTAMP AS OF '{timestamp}'")

    def optimize(self):
        return DeltaOptimizeBuilder(self)

    def clone(self, target, isShallow=False, replace=False, properties=None):
        p = "" if not properties else " TBLPROPERTIES (" + ", ".join(f"'{k}' = '{v}'" for k, v in properties.items()) + ")"
        _run(f"CREATE {'OR REPLACE ' if replace else ''}TABLE {target} {'SHALLOW' if isShallow else 'DEEP'} CLONE {self._n}{p}")
        return DeltaTable(self._spark, target)

    def upgradeTableProtocol(self, readerVersion, writerVersion):
        _run(f"ALTER TABLE {self._n} SET TBLPROPERTIES ('delta.minReaderVersion' = '{readerVersion}', 'delta.minWriterVersion' = '{writerVersion}')")

    def addFeatureSupport(self, featureName):
        _run(f"ALTER TABLE {self._n} SET TBLPROPERTIES ('delta.feature.{featureName}' = 'supported')")


class DeltaMergeBuilder:
    def __init__(self, table, source, condition):
        self._table = table
        self._src = source
        self._cond = condition
        self._c = Clauses()

    def _add(self, *a, **k):
        self._c.add(*a, **k)
        return self

    def whenMatchedUpdate(self, condition=None, set=None):
        return self._add("MATCHED", condition, "UPDATE", set)

    def whenMatchedUpdateAll(self, condition=None):
        return self._add("MATCHED", condition, "UPDATE SET *")

    def whenMatchedDelete(self, condition=None):
        return self._add("MATCHED", condition, "DELETE")

    def whenNotMatchedInsert(self, condition=None, values=None):
        return self._add("NOT MATCHED", condition, "INSERT", values)

    def whenNotMatchedInsertAll(self, condition=None):
        return self._add("NOT MATCHED", condition, "INSERT *")

    def whenNotMatchedBySourceUpdate(self, condition=None, set=None):
        return self._add("NOT MATCHED BY SOURCE", condition, "UPDATE", set)

    def whenNotMatchedBySourceDelete(self, condition=None):
        return self._add("NOT MATCHED BY SOURCE", condition, "DELETE")

    def withSchemaEvolution(self):
        self._c.evo = True
        return self

    def execute(self):
        p = self._src._plan
        r = self._c.run(self._table._n, self._table._a, p, p.msg["n"] if p.msg["o"] == "alias" else None, self._cond)
        return SparkSession.active()._local(r["cols"], r["rows"])


class DeltaOptimizeBuilder:
    def __init__(self, table):
        self._table = table
        self._w = ""

    def where(self, partitionFilter):
        self._w = f" WHERE {partitionFilter}"
        return self

    def executeCompaction(self):
        return _run(f"OPTIMIZE {self._table._n}{self._w}")

    def executeZOrderBy(self, *cols):
        l = cols[0] if len(cols) == 1 and isinstance(cols[0], (list, tuple)) else cols
        return _run(f"OPTIMIZE {self._table._n}{self._w} ZORDER BY ({', '.join(l)})")


class IdentityGenerator:
    def __init__(self, start=1, step=1):
        self.start = start
        self.step = step


class DeltaTableBuilder:
    def __init__(self, spark, head):
        self._spark = spark
        self._head = head
        self._n = None
        self._cols = []
        self._rest = {}

    def tableName(self, identifier):
        self._n = identifier
        return self

    def location(self, location):
        self._rest["loc"] = f" LOCATION '{location}'"
        return self

    def comment(self, comment):
        self._rest["cmt"] = " COMMENT '" + comment.replace("'", "\\'") + "'"
        return self

    def addColumn(self, colName, dataType, nullable=True, generatedAlwaysAs=None, generatedByDefaultAs=None, comment=None):
        t = dataType.simpleString() if isinstance(dataType, DataType) else dataType
        c = f"{_q(colName)} {t}" + ("" if nullable else " NOT NULL")
        for word, g in (("ALWAYS", generatedAlwaysAs), ("BY DEFAULT", generatedByDefaultAs)):
            if isinstance(g, IdentityGenerator):
                c += f" GENERATED {word} AS IDENTITY (START WITH {g.start} INCREMENT BY {g.step})"
            elif g is not None:
                c += f" GENERATED {word} AS ({g})"
        self._cols.append(c + ("" if comment is None else " COMMENT '" + comment.replace("'", "\\'") + "'"))
        return self

    def addColumns(self, cols):
        for f in cols.fields if isinstance(cols, StructType) else cols:
            self.addColumn(f.name, f.dataType, f.nullable, comment=(f.metadata or {}).get("comment"))
        return self

    def partitionedBy(self, *cols):
        l = cols[0] if len(cols) == 1 and isinstance(cols[0], (list, tuple)) else cols
        self._rest["by"] = f" PARTITIONED BY ({', '.join(l)})"
        return self

    def clusterBy(self, *cols):
        l = cols[0] if len(cols) == 1 and isinstance(cols[0], (list, tuple)) else cols
        self._rest["cl"] = f" CLUSTER BY ({', '.join(l)})"
        return self

    def property(self, key, value):
        self._rest.setdefault("p", {})[key] = value
        return self

    def execute(self):
        p = self._rest.get("p")
        _run(f"{self._head} {self._n} ({', '.join(self._cols)}) USING DELTA" + self._rest.get("by", "") + self._rest.get("cl", "") + self._rest.get("loc", "") + self._rest.get("cmt", "")
             + ("" if not p else " TBLPROPERTIES (" + ", ".join(f"'{k}' = '{v}'" for k, v in p.items()) + ")"))
        return DeltaTable(self._spark, self._n)


del Column
