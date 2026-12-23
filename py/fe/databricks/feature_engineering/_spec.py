"""The list of columns behind a training set or a model, and the work of adding features to rows.

A column is a dict: name, source, include (the model gets it) and type. A feature from a table also has table_name, feature_name and lookup_key,
a computed one has udf_name and input_bindings.
"""
import datetime

from ._rest import table

DATA, TABLE, FUNCTION = "training_data", "feature_store", "on_demand_feature"
FILE = "feature_spec.yaml"


def write(spec, path):
    import yaml
    doc = {"input_columns": [{c["name"]: {k: v for k, v in c.items() if k != "name" and v is not None}} for c in spec],
           "input_tables": [{t: {"table_id": table(t, False)["id"]}} for t in tables(spec)], "input_functions": [{f: {}} for f in functions(spec)], "serialization_version": 10}
    with open(path, "w") as f:
        yaml.safe_dump(doc, f, sort_keys=False)


def read(path):
    import yaml
    with open(path) as f:
        doc = yaml.safe_load(f)
    return [{"name": k, **v} for c in doc["input_columns"] for k, v in c.items()]


def tables(spec):
    return list(dict.fromkeys(c["table_name"] for c in spec if c["source"] == TABLE))


def functions(spec):
    return list(dict.fromkeys(c["udf_name"] for c in spec if c["source"] == FUNCTION))


def lookups(spec, without=()):
    """Features that one join brings: same table, same keys, same moment."""
    out = {}
    for c in spec:
        if c["source"] == TABLE and c["name"] not in without:
            out.setdefault((c["table_name"], tuple(c["lookup_key"]), c.get("timestamp_lookup_key"), c.get("lookback_window")), []).append(c)
    return out


def quoted(name):
    return "`" + name.replace("`", "``") + "`"


def computed(df, spec, without=()):
    """Adds the features that are functions of other columns."""
    from pyspark.sql import functions as F
    for c in spec:
        if c["source"] == FUNCTION and c["name"] not in without:
            df = df.withColumn(c["name"], F.expr(f"{c['udf_name']}(" + ", ".join(f"{k} => {quoted(v)}" for k, v in c["input_bindings"].items()) + ")"))
    return df


def augment(df, spec):
    """The rows of a Spark DataFrame with the features from their tables. A feature that the rows have already stays as it is."""
    from pyspark.sql import SparkSession, Window
    from pyspark.sql import functions as F
    spark = SparkSession.builder.getOrCreate()
    given = set(df.columns)
    for (name, keys, moment, back), cols in lookups(spec, given).items():
        meta = table(name, False)
        ids = [f"__key_{i}" for i in range(len(keys))]
        right = spark.table(name).select(*[F.col(quoted(k)).alias(i) for k, i in zip(meta["keys"], ids)], *[F.col(quoted(t)).alias("__at") for t in meta["times"]],
                                         *[F.col(quoted(c["feature_name"])).alias(c["name"]) for c in cols])
        out = [c["name"] for c in cols]
        if meta["times"] and moment is None:  # without a moment the newest values count
            best = Window.partitionBy(*ids).orderBy(F.col("__at").desc())
            right = right.withColumn("__no", F.row_number().over(best)).where("__no = 1").drop("__no", "__at")
        left = df
        if moment is not None:
            left = df.withColumn("__row", F.monotonically_increasing_id())
            when = F.col("__at") <= F.col(quoted(moment)).cast("timestamp" if meta["types"][meta["times"][0]].startswith("timestamp") else "date")
            if back is not None:
                when = when & (F.col("__at") >= F.col(quoted(moment)) - F.expr(f"make_dt_interval(0, 0, 0, {float(back)})"))
            on = [left[k] == right[i] for k, i in zip(keys, ids)]
            for c in on:
                when = when & c
            best = Window.partitionBy("__row").orderBy(F.col("__at").desc())
            right = left.join(right, when, "inner").withColumn("__no", F.row_number().over(best)).where("__no = 1").select("__row", *out)
            df = left.join(right, "__row", "left").drop("__row")
        else:
            on = [left[k] == right[i] for k, i in zip(keys, ids)]
            df = left.join(right, on, "left").drop(*ids)
        for c in cols:
            if c.get("default") is not None:
                df = df.withColumn(c["name"], F.coalesce(F.col(quoted(c["name"])), F.lit(c["default"]).cast(c["type"])))
    return computed(df, spec, given)


def value(v, kind):
    """A value from the online store (text of JSON) as Python has it."""
    if v is None:
        return None
    if kind == "date":
        return datetime.date.fromisoformat(v)
    if kind.startswith("timestamp"):
        return datetime.datetime.fromisoformat(v.replace("Z", "+00:00")).replace(tzinfo=None)
    return v


def online(pdf, spec):
    """The rows of a request with the features from the online stores."""
    import pandas as pd
    from pyspark import _rt
    given = set(pdf.columns)
    pdf = pdf.copy()
    for (name, keys, _, _), cols in lookups(spec, given).items():
        want = json_rows(pdf[list(keys)])
        r = _rt.ask("feat", table=name, cols=[c["feature_name"] for c in cols], keys=want)
        if r.get("no"):
            raise LookupError(f"The feature table '{name}' is not in an online store. Publish it with publish_table, then create the endpoint again.")
        for i, c in enumerate(cols):
            got = [value(row[i], r["types"][i]) if row is not None else None for row in r["rows"]]
            pdf[c["name"]] = pd.Series([c.get("default") if v is None else v for v in got], index=pdf.index)
    if any(c["source"] == FUNCTION and c["name"] not in given for c in spec):
        from pyspark.sql import SparkSession
        pdf = computed(SparkSession.builder.getOrCreate().createDataFrame(pdf), spec, given).toPandas()
    return pdf


def json_rows(pdf):
    import json
    return json.loads(pdf.to_json(orient="values", date_format="iso"))
