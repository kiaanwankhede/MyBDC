"""How MLflow loads a model that was logged with the Feature Engineering client: it gets the features first, then it asks the model inside."""
import os
import sys

from databricks.feature_engineering import _spec


class _Model:
    def __init__(self, home):
        import mlflow
        self.spec = _spec.read(os.path.join(home, _spec.FILE))
        self.raw = mlflow.pyfunc.load_model(os.path.join(home, "raw_model"))
        self.serving = "_srv" in sys.modules
        if self.serving:  # the endpoint says at the start what is missing
            import pandas as pd
            _spec.online(pd.DataFrame({c["name"]: [] for c in self.spec if c["source"] == _spec.DATA}), [c for c in self.spec if c["source"] == _spec.TABLE])

    def predict(self, model_input, params=None):
        given = model_input.dropna(axis=1, how="all") if any(c["name"] in model_input.columns for c in self.spec if c["source"] != _spec.DATA) else model_input
        if self.serving:
            full = _spec.online(given, self.spec)
        else:
            from pyspark.sql import SparkSession
            full = _spec.augment(SparkSession.builder.getOrCreate().createDataFrame(given), self.spec).toPandas()
        return self.raw.predict(full[[c["name"] for c in self.spec if c["include"]]], params=params)


def _load_pyfunc(path):
    return _Model(path)
