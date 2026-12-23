"""The objects that the Feature Engineering client takes and gives."""
import datetime


def names(value, what):
    """One name or a list of names, as a list."""
    if value is None:
        return []
    if isinstance(value, str):
        return [value]
    out = list(value)
    if not all(isinstance(x, str) for x in out):
        raise ValueError(f"{what} must be a string or a list of strings.")
    return out


class _Show:
    def __repr__(self):
        return f"<{type(self).__name__}: " + ", ".join(f"{k}={v!r}" for k, v in sorted(vars(self).items()) if not k.startswith("_")) + ">"


class FeatureLookup(_Show):
    """Which features of a feature table a training set gets, and which of its columns have the keys."""

    def __init__(self, table_name, lookup_key, *, feature_names=None, rename_outputs=None, timestamp_lookup_key=None, default_values=None, lookback_window=None, feature_name=None, output_name=None):
        if feature_name is not None:
            if feature_names is not None:
                raise ValueError("Use either feature_names or feature_name, not both.")
            feature_names = feature_name
        if not isinstance(table_name, str) or not table_name:
            raise ValueError("table_name must be the name of a feature table.")
        self.table_name = table_name
        self.lookup_key = names(lookup_key, "lookup_key")
        self.feature_names = names(feature_names, "feature_names")
        self.rename_outputs = dict(rename_outputs or {})
        self.default_values = dict(default_values or {})
        self.timestamp_lookup_key = timestamp_lookup_key
        self.lookback_window = lookback_window
        if isinstance(timestamp_lookup_key, (list, tuple)):
            if len(timestamp_lookup_key) > 1:
                raise ValueError("timestamp_lookup_key can have only one column.")
            self.timestamp_lookup_key = timestamp_lookup_key[0] if timestamp_lookup_key else None
        if not self.lookup_key:
            raise ValueError("lookup_key must have at least one column.")
        if output_name is not None:
            if len(self.feature_names) != 1:
                raise ValueError("output_name needs exactly one feature. Use rename_outputs for several features.")
            self.rename_outputs = {self.feature_names[0]: output_name}
        if lookback_window is not None:
            if not isinstance(lookback_window, datetime.timedelta) or lookback_window < datetime.timedelta(0):
                raise ValueError("lookback_window must be a datetime.timedelta that is not negative.")
            if not self.timestamp_lookup_key:
                raise ValueError("lookback_window needs a timestamp_lookup_key.")


class FeatureFunction(_Show):
    """A Unity Catalog function that computes a feature from other columns when it is needed."""

    def __init__(self, udf_name, input_bindings=None, output_name=None):
        self.udf_name = udf_name
        self.input_bindings = dict(input_bindings or {})
        self.output_name = output_name or udf_name


class Feature(_Show):
    def __init__(self, feature_table, name, data_type, description=None):
        self.feature_table, self.name, self.data_type, self.description = feature_table, name, data_type, description


class FeatureTable(_Show):
    """The description of a feature table."""

    def __init__(self, name, table_id, description, primary_keys, partition_columns, features, creation_timestamp, online_stores, timestamp_keys, tags):
        self.name, self.table_id, self.description = name, table_id, description
        self.primary_keys, self.partition_columns, self.features = primary_keys, partition_columns, features
        self.creation_timestamp, self.online_stores, self.timestamp_keys, self.tags = creation_timestamp, online_stores, timestamp_keys, tags
        self.notebook_producers, self.job_producers = [], []
        self.table_data_sources, self.path_data_sources, self.custom_data_sources = [], [], []


class PublishedTable(_Show):
    def __init__(self, online_table_name, pipeline_id):
        self.online_table_name, self.pipeline_id = online_table_name, pipeline_id


class TrainingSet:
    """The training data together with the features that belong to it."""

    def __init__(self, spec, df, source):
        self._spec, self._df, self._source = spec, df, source

    @property
    def feature_spec(self):
        return self._spec

    def load_df(self):
        """The rows of the training data with one more column for each feature."""
        return self._df
