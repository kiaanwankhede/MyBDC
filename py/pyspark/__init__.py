"""A small PySpark for the practice site MyBDC.

It has the names and the behaviour of the Spark Connect client of Databricks. A DataFrame only describes its steps;
the SQL engine of the page (js/dbx-sql.js, js/dbx-df.js) does the work when rows are needed.
"""
import sys
import types as _types

__version__ = "4.1.0"


class StorageLevel:
    def __init__(self, useDisk, useMemory, useOffHeap, deserialized, replication=1):
        self.useDisk, self.useMemory, self.useOffHeap, self.deserialized, self.replication = useDisk, useMemory, useOffHeap, deserialized, replication

    def __repr__(self):
        return f"StorageLevel({self.useDisk}, {self.useMemory}, {self.useOffHeap}, {self.deserialized}, {self.replication})"


StorageLevel.NONE = StorageLevel(False, False, False, False)
StorageLevel.DISK_ONLY = StorageLevel(True, False, False, False)
StorageLevel.MEMORY_ONLY = StorageLevel(False, True, False, False)
StorageLevel.MEMORY_AND_DISK = StorageLevel(True, True, False, False)
StorageLevel.MEMORY_AND_DISK_DESER = StorageLevel(True, True, False, True)


class SparkConf:
    def __init__(self, loadDefaults=True):
        self._c = {}

    def set(self, key, value):
        self._c[key] = str(value)
        return self

    def get(self, key, defaultValue=None):
        return self._c.get(key, defaultValue)

    def getAll(self):
        return list(self._c.items())

    def setAppName(self, value):
        return self.set("spark.app.name", value)

    def setMaster(self, value):
        return self.set("spark.master", value)

    def setAll(self, pairs):
        for k, v in pairs:
            self.set(k, v)
        return self


class _NoContext(type):
    def __getattr__(cls, name):
        if name.startswith("__"):
            raise AttributeError(name)
        return cls._no

    def __call__(cls, *a, **k):
        cls._no()


class SparkContext(metaclass=_NoContext):
    """Serverless compute has no Spark context."""

    @staticmethod
    def _no(*a, **k):
        from pyspark.errors import PySparkRuntimeError
        raise PySparkRuntimeError(errorClass="CONTEXT_UNAVAILABLE_FOR_REMOTE_CLIENT", messageParameters={})


def _module(name, source=None, **extra):
    """Makes the module name with the public names of source, for example pyspark.sql.dataframe."""
    m = _types.ModuleType(name)
    m.__dict__.update({k: v for k, v in vars(source).items() if not k.startswith("__")} if source else {}, **extra)
    sys.modules[name] = m
    parent, _, last = name.rpartition(".")
    setattr(sys.modules[parent], last, m)
    return m


from pyspark import errors  # noqa: E402

for _n in ("exceptions", "exceptions.base", "exceptions.connect", "exceptions.captured"):
    _module("pyspark.errors." + _n, errors)
_module("pyspark.storagelevel", sys.modules[__name__])
_module("pyspark.conf", sys.modules[__name__])
__all__ = ["StorageLevel", "SparkConf", "SparkContext", "Row", "SQLContext"]


def __getattr__(name):
    if name in ("Row", "SparkSession"):
        from pyspark import sql
        return getattr(sql, name)
    raise AttributeError(f"module 'pyspark' has no attribute '{name}'")
