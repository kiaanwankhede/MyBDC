"""FeatureEngineeringClient: the way to feature tables, training sets, models and online stores from a notebook."""
import os
import shutil
import tempfile
import warnings

from databricks.ml_features.entities.online_store import DatabricksOnlineStore
from pyspark.sql import DataFrame, SparkSession

from . import _spec
from ._entities import FeatureFunction, FeatureLookup, FeatureTable, PublishedTable, TrainingSet, names
from ._rest import RestError, call, table
from ._spec import DATA, FUNCTION, TABLE, quoted

LOADER = "databricks.feature_store.mlflow_model"


def _text(s):
    return "'" + str(s).replace("\\", "\\\\").replace("'", "\\'") + "'"


def _full(name):
    parts = str(name).replace("`", "").split(".")
    if len(parts) != 3 or not all(parts):
        raise ValueError(f"'{name}' is not the full name of a feature table in Unity Catalog. Use <catalog>.<schema>.<table>.")
    return ".".join(quoted(p) for p in parts), ".".join(parts)


def _store(r):
    return DatabricksOnlineStore(r["name"], r["capacity"], r.get("read_replica_count") or 0, r.get("creation_time"), r.get("creator"), r.get("state"), r.get("usage_policy_id"))


class FeatureEngineeringClient:
    """Client for Feature Engineering in Unity Catalog."""

    def __init__(self, *, model_registry_uri=None):
        self._registry = model_registry_uri
        self._spark = SparkSession.builder.getOrCreate()

    # ---------- feature tables ----------
    def create_table(self, *, name, primary_keys, df=None, timeseries_columns=None, partition_columns=None, schema=None, description=None, tags=None, **kwargs):
        if "timestamp_keys" in kwargs and timeseries_columns is None:
            timeseries_columns = kwargs.pop("timestamp_keys")
        if kwargs:
            raise TypeError(f"create_table() got an unexpected keyword argument '{next(iter(kwargs))}'")
        if df is None and schema is None:
            raise ValueError("Give create_table a DataFrame (df) or a schema.")
        sql, full = _full(name)
        keys, times, parts = names(primary_keys, "primary_keys"), names(timeseries_columns, "timeseries_columns"), names(partition_columns, "partition_columns")
        fields = (schema if schema is not None else df.schema).fields
        kinds = {f.name: f.dataType.simpleString() for f in fields}
        if not keys:
            raise ValueError("A feature table needs at least one primary key.")
        if len(set(kinds)) != len(fields):
            raise ValueError("The columns of a feature table need different names.")
        for what, cols in (("primary_keys", keys), ("timeseries_columns", times), ("partition_columns", parts)):
            for c in cols:
                if c not in kinds:
                    raise ValueError(f"The column '{c}' in {what} does not exist in the schema. Columns: {', '.join(kinds)}.")
        if len(times) > 1:
            raise ValueError("A feature table can have only one time series column.")
        for c in times:
            if c not in keys:
                raise ValueError(f"The time series column '{c}' must be one of the primary keys.")
        if df is not None and df.select(*keys).distinct().count() != df.count():
            raise ValueError(f"The primary keys {keys} are not unique in the DataFrame.")
        cols = [f"{quoted(f.name)} {kinds[f.name]}{' NOT NULL' if f.name in keys else ''}" + (f" COMMENT {_text(f.metadata['comment'])}" if (f.metadata or {}).get("comment") else "") for f in fields]
        key = f"CONSTRAINT {quoted(full.split('.')[2] + '_pk')} PRIMARY KEY (" + ", ".join(quoted(k) + (" TIMESERIES" if k in times else "") for k in keys) + ")"
        self._spark.sql(f"CREATE TABLE {sql} ({', '.join(cols)}, {key})" + (f" PARTITIONED BY ({', '.join(map(quoted, parts))})" if parts else "") + (f" COMMENT {_text(description)}" if description else ""))
        if tags:
            self._spark.sql(f"ALTER TABLE {sql} SET TAGS (" + ", ".join(f"{_text(k)} = {_text(v)}" for k, v in tags.items()) + ")")
        if df is not None:
            self.write_table(name=full, df=df)
        return self.get_table(name=full)

    def get_table(self, *, name, **kwargs):
        full = _full(name)[1]
        t = table(full)
        tags = {r[0]: r[1] for r in self._spark.sql(f"SELECT tag_name, tag_value FROM system.information_schema.table_tags WHERE catalog_name = {_text(full.split('.')[0])} AND schema_name = {_text(full.split('.')[1])} AND table_name = {_text(full.split('.')[2])}").collect()}
        return FeatureTable(full, t["id"], t["comment"], t["keys"], t["partitions"], [c for c in t["types"] if c not in t["all_keys"]], (t["at"] or 0) / 1000, self._published(full), t["times"], tags)

    def _published(self, full):
        return [x["online_table_name"] for x in call("GET", f"/api/2.0/feature-store/tables/{full}/online-tables").get("online_tables", [])]

    def read_table(self, *, name, **kwargs):
        sql, full = _full(name)
        table(full)
        return self._spark.table(sql)

    def write_table(self, *, name, df, mode="merge", checkpoint_location=None, trigger=None):
        sql, full = _full(name)
        if mode != "merge":
            raise ValueError(f"The mode '{mode}' is not supported for feature tables in Unity Catalog. Use mode='merge'.")
        keys = table(full)["all_keys"]
        for k in keys:
            if k not in df.columns:
                raise ValueError(f"The DataFrame has no column '{k}'. It needs all primary keys of '{full}': {', '.join(keys)}.")
        if df.isStreaming:
            w = df.writeStream.foreachBatch(lambda batch, _: self._merge(sql, full, batch)).trigger(**(trigger or {"processingTime": "5 seconds"}))
            return (w.option("checkpointLocation", checkpoint_location) if checkpoint_location else w).start()
        self._merge(sql, full, df)
        return None

    def _merge(self, sql, full, df):
        t = table(full)
        kinds = {f.name: f.dataType.simpleString() for f in df.schema.fields}
        more = [c for c in kinds if c not in t["types"]]
        if more:
            self._spark.sql(f"ALTER TABLE {sql} ADD COLUMNS (" + ", ".join(f"{quoted(c)} {kinds[c]}" for c in more) + ")")
        for c in kinds:
            if c in t["types"] and c in t["all_keys"] and kinds[c] != t["types"][c]:
                raise ValueError(f"The primary key '{c}' has the type {t['types'][c]} in '{full}' and {kinds[c]} in the DataFrame.")
        from delta.tables import DeltaTable
        on = " AND ".join(f"t.{quoted(k)} = s.{quoted(k)}" for k in t["all_keys"])
        cols = {quoted(c): f"s.{quoted(c)}" for c in kinds}
        rest = {k: v for k, v in cols.items() if k not in {quoted(x) for x in t["all_keys"]}}
        job = DeltaTable.forName(self._spark, sql).alias("t").merge(df.alias("s"), on)
        if rest:
            job = job.whenMatchedUpdate(set=rest)
        job.whenNotMatchedInsert(values=cols).execute()

    def drop_table(self, *, name):
        sql, full = _full(name)
        table(full)
        self._spark.sql(f"DROP TABLE {sql}")

    def set_feature_table_tag(self, *, name, key, value):
        self._spark.sql(f"ALTER TABLE {_full(name)[0]} SET TAGS ({_text(key)} = {_text(value)})")

    def delete_feature_table_tag(self, *, name, key):
        self._spark.sql(f"ALTER TABLE {_full(name)[0]} UNSET TAGS ({_text(key)})")

    # ---------- training sets ----------
    def _spec_of(self, df, features, label, exclude):
        kinds = {f.name: f.dataType.simpleString() for f in df.schema.fields}
        labels, exclude = names(label, "label"), names(exclude, "exclude_columns")
        for x in labels:
            if x not in kinds:
                raise ValueError(f"The label column '{x}' does not exist in the DataFrame.")
        spec = [{"name": c, "source": DATA, "include": c not in exclude, "type": kinds[c]} for c in kinds if c not in labels]
        used = set(kinds)
        for f in features:
            if not isinstance(f, FeatureLookup):
                continue
            full = _full(f.table_name)[1]
            t = table(full)
            if len(f.lookup_key) != len(t["keys"]):
                raise ValueError(f"The feature table '{full}' has the primary keys {t['keys']}{' and the time series column ' + repr(t['times'][0]) if t['times'] else ''}. lookup_key must have the same number of columns in the same order, but it is {f.lookup_key}.")
            date = next((k for k in t["keys"] if t["types"][k].startswith(("date", "timestamp"))), None)
            if date:
                raise ValueError(f"The primary key '{date}' of '{full}' has the type {t['types'][date].upper()} but is not declared as a time series column.")
            for k, pk in zip(f.lookup_key, t["keys"]):
                if k not in kinds:
                    raise ValueError(f"The lookup key '{k}' does not exist in the DataFrame. Columns: {', '.join(kinds)}.")
                if kinds[k] != t["types"][pk]:
                    raise ValueError(f"The lookup key '{k}' has the type {kinds[k]}, but the primary key '{pk}' of '{full}' has the type {t['types'][pk]}.")
            if f.timestamp_lookup_key:
                if not t["times"]:
                    raise ValueError(f"'{full}' has no time series column, so timestamp_lookup_key cannot be used.")
                if f.timestamp_lookup_key not in kinds:
                    raise ValueError(f"The column '{f.timestamp_lookup_key}' of timestamp_lookup_key does not exist in the DataFrame.")
            for n in f.feature_names or [c for c in t["types"] if c not in t["all_keys"]]:
                if n not in t["types"] or n in t["all_keys"]:
                    raise ValueError(f"The feature '{n}' does not exist in the feature table '{full}'.")
                out = f.rename_outputs.get(n, n)
                if out in used:
                    raise ValueError(f"The column '{out}' would exist twice. Give the feature another name with rename_outputs.")
                used.add(out)
                spec.append({"name": out, "source": TABLE, "include": out not in exclude, "type": t["types"][n], "table_name": full, "feature_name": n, "lookup_key": list(f.lookup_key), "timestamp_lookup_key": f.timestamp_lookup_key,
                             "lookback_window": f.lookback_window.total_seconds() if f.lookback_window is not None else None, "default": f.default_values.get(n)})
        for f in features:
            if isinstance(f, FeatureFunction):
                if f.output_name in used:
                    raise ValueError(f"The column '{f.output_name}' would exist twice. Give the function another output_name.")
                for v in f.input_bindings.values():
                    if v not in used:
                        raise ValueError(f"The column '{v}' in input_bindings of '{f.udf_name}' does not exist.")
                used.add(f.output_name)
                spec.append({"name": f.output_name, "source": FUNCTION, "include": f.output_name not in exclude, "type": None, "udf_name": f.udf_name, "input_bindings": f.input_bindings})
        for x in exclude:
            if x not in used:
                raise ValueError(f"The column '{x}' in exclude_columns does not exist.")
        return spec, labels

    def create_training_set(self, *, df, feature_lookups=None, label=None, exclude_columns=None, features=None, **kwargs):
        if not isinstance(df, DataFrame):
            raise ValueError(f"df must be a Spark DataFrame, not {type(df).__name__}.")
        spec, labels = self._spec_of(df, feature_lookups or features or [], label, exclude_columns)
        out = _spec.augment(df, spec)
        kinds = {f.name: f.dataType.simpleString() for f in out.schema.fields}
        for c in spec:
            c["type"] = kinds[c["name"]]
        return TrainingSet(spec, out.select(*[quoted(c["name"]) for c in spec if c["include"]], *map(quoted, labels)), df)

    # ---------- models ----------
    def log_model(self, *, model, artifact_path=None, name=None, flavor=None, training_set=None, registered_model_name=None, await_registration_for=300, infer_input_example=False, **kwargs):
        import mlflow
        if not isinstance(training_set, TrainingSet):
            raise ValueError("log_model needs the training_set that create_training_set gave.")
        name = name or artifact_path
        if not name or flavor is None:
            raise ValueError("log_model needs a name for the model and the flavor of MLflow, for example flavor=mlflow.sklearn.")
        spec = training_set.feature_spec
        tmp = tempfile.mkdtemp()
        hints = warnings.catch_warnings()
        hints.__enter__()
        try:
            warnings.simplefilter("ignore")
            home = os.path.join(tmp, "feature_store")
            os.makedirs(home)
            raw = os.path.join(home, "raw_model")
            own = {k: v for k, v in kwargs.items() if k in ("params", "tags", "metadata", "model_id", "step", "resources")}
            signature, example = kwargs.pop("signature", None), kwargs.pop("input_example", None)
            flavor.save_model(model, raw, **{k: v for k, v in kwargs.items() if k not in own})
            _spec.write(spec, os.path.join(home, _spec.FILE))
            need = [x.strip() for x in open(os.path.join(raw, "requirements.txt")) if x.strip()] + ["databricks-feature-lookup==1.*"]
            if signature is None:
                signature, sample = self._signature(training_set, raw)
                example = sample if infer_input_example and example is None else example
            return mlflow.pyfunc.log_model(name=name, loader_module=LOADER, data_path=home, signature=signature, input_example=example, pip_requirements=need, registered_model_name=registered_model_name, await_registration_for=await_registration_for, **own)
        finally:
            hints.__exit__(None, None, None)
            shutil.rmtree(tmp, ignore_errors=True)

    def _signature(self, training_set, raw):
        """Keys and other columns of the training data are inputs. Features are optional: the model looks them up."""
        import mlflow
        from mlflow.models import ModelSignature, infer_signature
        from mlflow.types import ColSpec, Schema
        spec, seen = training_set.feature_spec, training_set.load_df().limit(5).toPandas()
        cols = [c["name"] for c in spec if c["include"]]
        used = {k for c in spec for k in [*c.get("lookup_key", []), c.get("timestamp_lookup_key"), *(c.get("input_bindings") or {}).values()] if k}
        kinds = {"int": "integer", "bigint": "long", "smallint": "integer", "tinyint": "integer", "double": "double", "float": "float", "string": "string", "boolean": "boolean", "binary": "binary", "date": "datetime", "timestamp": "datetime", "timestamp_ntz": "datetime"}
        kind = lambda c: "double" if c["type"].startswith("decimal") else kinds.get(c["type"], "string")
        inputs = Schema([ColSpec(kind(c), c["name"]) for c in spec if c["source"] == DATA and (c["include"] or c["name"] in used)] + [ColSpec(kind(c), c["name"], required=False) for c in spec if c["source"] != DATA])
        try:
            outputs = infer_signature(seen[cols], mlflow.pyfunc.load_model(raw).predict(seen[cols])).outputs
        except Exception:
            outputs = None
        return ModelSignature(inputs=inputs, outputs=outputs), training_set._source.limit(5).toPandas()[[c.name for c in inputs.inputs if c.required]]

    def score_batch(self, *, model_uri, df, result_type="double", env_manager="virtualenv", params=None, **kwargs):
        import mlflow
        from pyspark.sql import functions as F
        if not isinstance(df, DataFrame):
            raise ValueError(f"df must be a Spark DataFrame, not {type(df).__name__}.")
        home = os.path.join(mlflow.artifacts.download_artifacts(model_uri), "data", "feature_store")
        if not os.path.exists(os.path.join(home, _spec.FILE)):
            raise ValueError(f"The model '{model_uri}' was not logged with FeatureEngineeringClient.log_model, so it does not know its features. Use mlflow.pyfunc.spark_udf instead.")
        spec = _spec.read(os.path.join(home, _spec.FILE))
        for c in spec:
            if c["source"] == DATA and c["include"] and c["name"] not in df.columns:
                raise ValueError(f"The DataFrame has no column '{c['name']}', but the model needs it.")
        full = _spec.augment(df, spec)
        udf = mlflow.pyfunc.spark_udf(self._spark, os.path.join(home, "raw_model"), result_type=result_type, env_manager="local", params=params)
        return full.withColumn("prediction", udf(F.struct(*[F.col(quoted(c["name"])) for c in spec if c["include"]])))

    # ---------- online stores ----------
    def create_online_store(self, *, name, capacity, read_replica_count=None, usage_policy_id=None):
        body = {"name": name, "capacity": capacity, "read_replica_count": read_replica_count, "usage_policy_id": usage_policy_id}
        return _store(call("POST", "/api/2.0/feature-store/online-stores", {k: v for k, v in body.items() if v is not None}))

    def get_online_store(self, *, name):
        try:
            return _store(call("GET", f"/api/2.0/feature-store/online-stores/{name}"))
        except RestError as e:
            if e.status == 404:
                return None
            raise

    def list_online_stores(self):
        return [_store(r) for r in call("GET", "/api/2.0/feature-store/online-stores").get("online_stores", [])]

    def update_online_store(self, *, name, capacity=None, read_replica_count=None):
        body = {k: v for k, v in {"capacity": capacity, "read_replica_count": read_replica_count}.items() if v is not None}
        return _store(call("PATCH", f"/api/2.0/feature-store/online-stores/{name}?update_mask={','.join(body)}", body))

    def delete_online_store(self, *, name):
        call("DELETE", f"/api/2.0/feature-store/online-stores/{name}")

    def publish_table(self, *, online_store, online_table_name, source_table_name=None, publish_mode="TRIGGERED", streaming=False, name=None):
        source = _full(source_table_name or name)[1]
        spec = {"online_store": getattr(online_store, "name", online_store), "online_table_name": _full(online_table_name)[1], "publish_mode": "CONTINUOUS" if streaming else publish_mode}
        r = call("POST", f"/api/2.0/feature-store/tables/{source}/publish", {"publish_spec": spec})
        return PublishedTable(r["online_table_name"], r.get("pipeline_id"))
