"""Figures about a DataFrame that come along with an action."""
from pyspark.errors import PySparkAssertionError, PySparkTypeError


class Observation:
    def __init__(self, name=None):
        if name is not None:
            if not isinstance(name, str):
                raise PySparkTypeError(errorClass="NOT_STR", messageParameters={"arg_name": "name", "arg_type": type(name).__name__})
            if name == "":
                from pyspark.errors import PySparkValueError
                raise PySparkValueError(errorClass="VALUE_NOT_NON_EMPTY_STR", messageParameters={"arg_name": "name", "arg_value": name})
        self._name = name
        self._df = None

    def _on(self, df, exprs):
        if self._df is not None:
            raise PySparkAssertionError(errorClass="REUSE_OBSERVATION", messageParameters={})
        self._df = df._new("agg", by=[], items=[c._item() for c in exprs])

    @property
    def get(self):
        if self._df is None:
            raise PySparkAssertionError(errorClass="NO_OBSERVE_BEFORE_GET", messageParameters={})
        return self._df.collect()[0].asDict()
