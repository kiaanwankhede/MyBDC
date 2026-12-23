"""The training behind "Train forecasting model": three stages in a Python session of its own.

Preprocessing reads the table, puts the rows on a regular grid of steps and splits every series into training, validation and test.
Tuning tries algorithms with several settings; every try is a run of the experiment with its numbers for the validation part.
Training measures the best settings on the test part, fits them to all data, registers the model and writes the forecast.
The page (js/dbx-fc.js) shows the stages. It gets them through report().
"""
import json
import os
import shutil
import tempfile
import time

import automl_forecast as af
import mlflow
import numpy as np
import pandas as pd
from mlflow.utils.requirements_utils import _get_installed_version
from pyspark import _rt
from pyspark.sql import SparkSession
from pyspark.sql import functions as F

METRICS = ("smape", "mse", "rmse", "mae", "mdape")
NUMBERS = ("tinyint", "smallint", "int", "bigint", "float", "double", "decimal")
MAX_SERIES, MAX_ROWS = 200, 200_000
SOURCE = {"mlflow.source.name": "AutoML forecasting", "mlflow.source.type": "UNKNOWN"}


class Stop(Exception):
    """A mistake in the data or the settings. The text is for the person."""


def report(cfg, **facts):
    _rt.ask("automl", exp=cfg["experiment"], v=facts)


def quoted(name):
    return "`" + name.replace("`", "``") + "`"


def path(table):
    return ".".join(quoted(p) for p in table.split("."))


# ---------- stage 1 ----------
class Data:
    """The series of the table on a regular grid."""

    def __init__(self, cfg, spark):
        self.cfg = cfg
        ids, time_col, target = cfg["identifiers"], cfg["time_column"], cfg["target_column"]
        extra = [c for c in (cfg.get("split_column"), cfg.get("weights_column")) if c]
        df = spark.table(path(cfg["table"]))
        self.kinds = kinds = dict(df.dtypes)
        if not kinds[target].startswith(NUMBERS):
            raise Stop(f"The target column '{target}' has the type {kinds[target]}. Forecasting needs numbers.")
        rows = self._pick(df, [F.col(quoted(target)).cast("double").alias(target), *(F.col(quoted(c)) for c in extra)])
        count = rows.count()
        if not count:
            raise Stop(f"The table {cfg['table']} has no rows with a value in '{time_col}'.")
        if count > MAX_ROWS:
            raise Stop(f"The table has {count:,} rows. MyBDC trains on up to {MAX_ROWS:,} rows. Use a smaller table.")
        pdf = rows.toPandas()
        pdf[time_col] = pd.to_datetime(pdf[time_col])
        self.date = kinds[time_col] == "date"
        self.clock = af.Clock.of(cfg["frequency"], pdf[time_col])
        pdf["__step"] = self.clock.number(pdf[time_col])
        if pdf["__step"].max() - pdf["__step"].min() > 40 * count + 400:
            raise Stop(f"The rows are much further apart than the forecast frequency '{cfg['frequency']}'. Choose a larger one.")
        self.columns = []
        for c in cfg.get("features") or []:
            if kinds[c] == "string":
                self.columns += [[c, v] for v in sorted(pdf[c].dropna().unique())[:20]]
            else:
                self.columns.append([c, None])
        self.extra = [] if self.columns else None
        self.rows, self.filled, self.merged = count, 0, 0
        self.keys, self.values, self.starts, self.parts, self.weights = [], [], [], [], []
        groups = pdf.groupby(ids, sort=True, dropna=False) if ids else [((), pdf)]
        for key, g in groups:
            key = tuple(str(k) for k in (key if isinstance(key, tuple) else (key,)))
            one = g.groupby("__step")[target].mean()
            self.merged += len(g) - len(one)
            steps = np.arange(one.index.min(), one.index.max() + 1)
            y = one.reindex(steps)
            self.filled += int(y.isna().sum())
            y = y.ffill().bfill()
            if y.isna().any():
                raise Stop(f"The time series {self.named(key) or 'of this table'} has no values in '{target}'.")
            if self.columns:
                self.extra.append(self._features(g, steps))
            self.keys.append(key)
            self.values.append(y.to_numpy(float))
            self.starts.append(int(steps[0]))
            self.weights.append(self._weight(g, key))
            self.parts.append(self._split(g, len(y), int(steps[0]), key))
        if len(self.keys) > MAX_SERIES:
            raise Stop(f"The table has {len(self.keys)} time series. MyBDC trains up to {MAX_SERIES}. Choose other identifier columns or a smaller table.")
        if not any(self.weights):
            raise Stop("All weights are 0.")

    def _pick(self, df, more):
        """Identifiers as text, the time and the columns that help the forecast."""
        ids, time_col = self.cfg["identifiers"], self.cfg["time_column"]
        cols = [F.col(quoted(c)).cast("string").alias(c) for c in ids] + [F.col(quoted(time_col)).cast("timestamp").alias(time_col)] + more
        cols += [F.col(quoted(c)).cast("string" if self.kinds[c] == "string" else "double").alias(c) for c in self.cfg.get("features") or []]
        return df.select(*cols).where(f"{quoted(time_col)} IS NOT NULL")

    def _features(self, g, steps):
        numbers = pd.DataFrame(af.encode(g, self.columns), index=g["__step"].to_numpy())
        return numbers.groupby(level=0).mean().reindex(steps).ffill().bfill().fillna(0.0).to_numpy()

    def future(self, spark):
        """The features of the steps to forecast, from their own table."""
        if not (self.columns and self.cfg.get("future_table")):
            return None
        ids, time_col = self.cfg["identifiers"], self.cfg["time_column"]
        pdf = self._pick(spark.table(path(self.cfg["future_table"])), []).toPandas()
        pdf["__step"] = self.clock.number(pd.to_datetime(pdf[time_col]))
        groups = {tuple(str(k) for k in (key if isinstance(key, tuple) else (key,))): g for key, g in pdf.groupby(ids, dropna=False)} if ids else {(): pdf}
        out = []
        for key, y, s in zip(self.keys, self.values, self.starts):
            steps = s + len(y) + np.arange(self.cfg["horizon"])
            g = groups.get(key)
            out.append(np.full((len(steps), len(self.columns)), np.nan) if g is None else pd.DataFrame(af.encode(g, self.columns), index=g["__step"].to_numpy()).groupby(level=0).mean().reindex(steps).ffill().to_numpy())
        return out

    def named(self, key):
        return ", ".join(f"{c} = {v}" for c, v in zip(self.cfg["identifiers"], key))

    def _weight(self, g, key):
        c = self.cfg.get("weights_column")
        if not c:
            return 1.0
        v = pd.to_numeric(g[c], errors="coerce").dropna().unique()
        if len(v) != 1:
            raise Stop(f"All rows of one time series need the same weight in '{c}'{' (' + self.named(key) + ')' if key else ''}.")
        if not 0 <= v[0] <= 10000:
            raise Stop(f"The weights in '{c}' must be between 0 and 10000.")
        return float(v[0])

    def _split(self, g, n, first, key):
        """How many steps belong to training and to validation."""
        c = self.cfg.get("split_column")
        name = self.named(key)
        if not c:
            h = max(1, min(self.cfg["horizon"], n // 5))
            if n - 2 * h < 5:
                raise Stop(f"The time series{' ' + name if name else ''} has only {n} steps. Forecasting needs at least 7.")
            return n - 2 * h, h
        v = g[c].astype(str).str.lower()
        wrong = sorted(set(v) - {"train", "validate", "test"})
        if wrong:
            raise Stop(f"The split column '{c}' has the value '{wrong[0]}'. Allowed are train, validate and test.")
        last = {p: g.loc[v == p, "__step"].max() for p in ("train", "validate", "test")}
        if any(pd.isna(x) for x in last.values()) or not last["train"] < g.loc[v == "validate", "__step"].min() or not last["validate"] < g.loc[v == "test", "__step"].min():
            raise Stop(f"The split column '{c}' must put the earliest rows into train, the next ones into validate and the last ones into test{' (' + name + ')' if name else ''}.")
        a, b = int(last["train"]) - first + 1, int(last["validate"] - last["train"])
        if a < 5:
            raise Stop(f"The training part{' of ' + name if name else ''} has only {a} steps. It needs at least 5.")
        return a, b


# ---------- stage 2 ----------
def trials(cfg, data):
    """Algorithms with their settings, the most promising ones first."""
    season, shortest = data.clock.season, min(len(y) for y in data.values)
    out = {
        "Prophet": [dict(changepoint_prior_scale=c, seasonality_prior_scale=10.0, seasonality_mode=m) for c, m in ((0.05, "additive"), (0.5, "additive"), (0.005, "additive"), (0.05, "multiplicative"))
                    if m == "additive" or all((y > 0).all() for y in data.values)],
        "ARIMA": [dict(seasonal=True), dict(seasonal=False)] if season > 1 and shortest >= 2 * season + 6 else [dict(seasonal=False)],
        "DeepAR": [dict(context_length=max(2, min(season, shortest // 3)), num_cells=16, epochs=150, learning_rate=0.01), dict(context_length=max(3, min(2 * season, shortest // 2)), num_cells=32, epochs=250, learning_rate=0.005)],
    }
    want = cfg["frameworks"] or list(out)
    return [(a, out[a][i]) for i in range(4) for a in out if a in want and i < len(out[a])]


def measure(data, algorithm, params, test, holidays):
    """Trains without the last part, forecasts it and compares."""
    series, true, steps, known, ahead = [], [], [], [], []
    for i, (y, s, (a, b)) in enumerate(zip(data.values, data.starts, data.parts)):
        cut = a + b if test else a
        end = len(y) if test else a + b
        series.append((y[:cut], s))
        true.append(y[cut:end])
        steps.append(s + np.arange(cut, end))
        known.append(data.extra[i][:cut] if data.extra else None)
        ahead.append(data.extra[i][cut:end] if data.extra else None)
    fitted = af.train(algorithm, params, series, data.clock, data.weights, holidays, known)
    sums, weight = dict.fromkeys((*METRICS, "coverage"), 0.0), 0.0
    for i, (t, k) in enumerate(zip(true, steps)):
        mid, low, high = af.forecast(algorithm, fitted, i, data.clock, k, holidays, ahead[i])
        e = np.abs(mid - t)
        half = (np.abs(mid) + np.abs(t)) / 2
        r = {"smape": float(np.mean(np.divide(e, half, out=np.zeros_like(e), where=half > 0))), "mse": float(np.mean(e ** 2)), "mae": float(e.mean()), "mdape": float(np.median(np.divide(e, np.abs(t), out=np.zeros_like(e), where=t != 0))), "coverage": float(np.mean((t >= low) & (t <= high)))}
        r["rmse"] = r["mse"] ** 0.5
        w = data.weights[i]
        weight += w
        for m in sums:
            sums[m] += w * r[m]
    return {m: v / weight for m, v in sums.items()}, fitted


def orders(algorithm, fitted):
    if algorithm != "ARIMA" or len(fitted["states"]) > 1:
        return {}
    one = fitted["states"][0]
    return {"order": str(tuple(one["order"])), "seasonal_order": str(tuple(one["seasonal_order"]))}


def earlier(cfg):
    """Runs of this training from before an interruption: name -> (numbers, ID). Runs without numbers are ended."""
    out = {}
    for r in mlflow.search_runs([cfg["experiment"]], output_format="list"):
        numbers = {m[4:]: v for m, v in r.data.metrics.items() if m.startswith("val_")}
        if cfg["metric"] in numbers and not r.info.run_name.startswith("best_"):
            out[r.info.run_name] = (numbers, r.info.run_id)
        elif r.info.status == "RUNNING":
            mlflow.MlflowClient().set_terminated(r.info.run_id, "KILLED")
    return out


def public_holidays(region, data):
    if not region:
        return []
    import holidays
    years = data.clock.moment([min(data.starts), max(s + len(y) for y, s in zip(data.values, data.starts)) + data.cfg["horizon"]]).dt.year
    return sorted(d.isoformat() for d in holidays.country_holidays(region, years=range(years.iloc[0], years.iloc[1] + 1)))


# ---------- stage 3 ----------
def frame(cfg, data, i, steps, columns):
    out = pd.DataFrame({c: [v] * len(steps) for c, v in zip(cfg["identifiers"], data.keys[i])})
    t = data.clock.moment(steps)
    out[cfg["time_column"]] = t.dt.date if data.date else t
    for c, v in columns.items():
        out[c] = v
    return out


def dataset(cfg):
    try:
        return mlflow.data.load_delta(table_name=cfg["table"])
    except Exception:  # a view has no version
        return None


def final(cfg, data, best, table, holidays, spark):
    ids, target = cfg["identifiers"], cfg["target_column"]
    _, algorithm, params, _, before = best
    numbers, _ = measure(data, algorithm, params, True, holidays)
    fitted = af.train(algorithm, params, list(zip(data.values, data.starts)), data.clock, data.weights, holidays, data.extra)
    pieces, future = [], data.future(spark)
    for i, (y, s) in enumerate(zip(data.values, data.starts)):
        steps = s + len(y) + np.arange(cfg["horizon"])
        mid, low, high = af.forecast(algorithm, fitted, i, data.clock, steps, holidays, future[i] if future else None)
        pieces.append(frame(cfg, data, i, steps, {target: mid, f"{target}_lower": low, f"{target}_upper": high}))
    ahead = pd.concat(pieces, ignore_index=True)
    doc = {"algorithm": algorithm, "params": params, "clock": data.clock.save(), "time_column": cfg["time_column"], "identifiers": ids, "target": target, "horizon": cfg["horizon"], "series": [list(k) for k in data.keys], "holidays": holidays, "columns": data.columns, "fitted": fitted}
    home = tempfile.mkdtemp()
    try:
        folder = os.path.join(home, "forecast")
        os.makedirs(folder)
        with open(os.path.join(folder, "model.json"), "w") as f:
            json.dump(doc, f)
        asked = ahead[[*ids, cfg["time_column"]]].copy()
        asked[cfg["time_column"]] = pd.to_datetime(asked[cfg["time_column"]])
        example = asked.head(3).assign(**{cfg["time_column"]: lambda d: d[cfg["time_column"]].astype(str)})
        signature = mlflow.models.infer_signature(asked, ahead[[target, f"{target}_lower", f"{target}_upper"]])
        with mlflow.start_run(run_name=f"best_{algorithm.lower()}", tags=SOURCE) as run:
            if table:
                mlflow.log_input(table, context="training")
            mlflow.log_params({"algorithm": algorithm, **params, **orders(algorithm, fitted), "horizon": cfg["horizon"], "frequency": cfg["frequency"]})
            mlflow.log_metrics({**{f"val_{m}": v for m, v in before.items()}, **{f"test_{m}": v for m, v in numbers.items()}})
            info = mlflow.pyfunc.log_model(name="model", loader_module="automl_forecast", data_path=folder, signature=signature, pip_requirements=[f"mlflow=={mlflow.__version__}", *(f"{p}=={_get_installed_version(p)}" for p in ("numpy", "pandas"))], input_example=example,
                                           registered_model_name=cfg.get("register_to") or None, await_registration_for=0)
    finally:
        shutil.rmtree(home, ignore_errors=True)
    if cfg.get("prediction_table"):
        out = spark.createDataFrame(ahead).withColumns({c: F.col(quoted(c)).cast(data.kinds[c]) for c in ids})
        out.write.mode("overwrite").option("overwriteSchema", "true").saveAsTable(path(cfg["prediction_table"]))
    return run.info.run_id, info, numbers


def run(text):
    cfg = json.loads(text)
    start = time.time()
    spark = SparkSession.builder.getOrCreate()
    mlflow.set_experiment(experiment_id=cfg["experiment"])
    try:
        report(cfg, stage="preprocessing")
        data = Data(cfg, spark)
        holidays = public_holidays(cfg.get("holiday_region"), data)
        report(cfg, stage="tuning", facts={"rows": data.rows, "series": len(data.keys), "steps": sum(map(len, data.values)), "filled": data.filled, "merged": data.merged, "split": list(data.parts[0]) + [len(data.values[0]) - sum(data.parts[0])]})
        best, todo, bad = None, trials(cfg, data), None
        known, table = earlier(cfg), dataset(cfg)
        for n, (algorithm, params) in enumerate(todo):
            name = f"{algorithm.lower()}_{sum(a == algorithm for a, _ in todo[:n + 1])}"
            if name in known:
                numbers, run_id = known[name]
                if best is None or numbers[cfg["metric"]] < best[0]:
                    best = (numbers[cfg["metric"]], algorithm, params, run_id, numbers)
                continue
            if n and time.time() - start > cfg["timeout"] * 60:
                report(cfg, late=True)
                break
            report(cfg, trial=n + 1, trials=len(todo), algorithm=algorithm)
            try:
                with mlflow.start_run(run_name=name, tags=SOURCE) as r:
                    mlflow.log_params({"algorithm": algorithm, **params})
                    if table:
                        mlflow.log_input(table, context="training")
                    numbers, fitted = measure(data, algorithm, params, False, holidays)
                    if not np.isfinite(numbers[cfg["metric"]]):
                        raise ValueError(f"{algorithm} gave no numbers")
                    mlflow.log_params(orders(algorithm, fitted))
                    mlflow.log_metrics({f"val_{m}": v for m, v in numbers.items()})
            except (ValueError, np.linalg.LinAlgError, FloatingPointError) as e:
                bad = e
                continue
            if best is None or numbers[cfg["metric"]] < best[0]:
                best = (numbers[cfg["metric"]], algorithm, params, r.info.run_id, numbers)
                report(cfg, best={"run": best[3], "algorithm": algorithm, "value": best[0]})
        if best is None:
            raise Stop(f"No algorithm could work with this data{': ' + str(bad) if bad else ''}.")
        report(cfg, stage="training")
        run_id, info, numbers = final(cfg, data, best, table, holidays, spark)
        report(cfg, done={"run": run_id, "model": info.model_id, "version": info.registered_model_version, "algorithm": best[1], "test": numbers[cfg["metric"]]})
    except Stop as e:
        report(cfg, failed=str(e))
