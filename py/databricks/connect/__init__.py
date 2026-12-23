"""Databricks Connect. In a notebook the session is there already, so every way to build one gives that session."""
from pyspark.sql import SparkSession

__version__ = "17.3.2"


class DatabricksSession:
    """Entry point of Databricks Connect."""

    class Builder:
        def __getattr__(self, name):
            if name.startswith("_"):
                raise AttributeError(name)
            return lambda *a, **k: self

        def getOrCreate(self):
            return SparkSession.builder.getOrCreate()

        def create(self):
            return SparkSession.builder.getOrCreate()

    builder = Builder()


class DatabricksEnv:
    """The libraries that functions need. They come from the environment of the notebook."""

    def withDependencies(self, *deps):
        return self


__all__ = ["DatabricksSession", "DatabricksEnv"]
