/* Sample notebooks of SAP Databricks. They made the sample tables of the catalogs, and running them makes these tables again.
   The texts are in the source format: # COMMAND ---------- between the cells, # MAGIC in front of the lines of other languages. */
'use strict';
(() => {
  const OB = DX.ob; const src = (lang, ...cells) => { const c = lang === 'sql' ? '--' : '#'; return `${c} Databricks notebook source\n` + cells.map(x => x.trim()).join(`\n\n${c} COMMAND ----------\n\n`) + '\n'; };
  const md = (t, c = '#') => t.trim().split('\n').map(l => `${c} MAGIC ${l ? l : ''}`.trimEnd()).join('\n').replace(/MAGIC/, 'MAGIC %md\n' + c + ' MAGIC'); const sql = t => '# MAGIC %sql\n' + t.trim().split('\n').map(l => `# MAGIC ${l}`.trimEnd()).join('\n');

  /* ---------- cash flow: from the data product to one number per month ---------- */
  const RATES = `# Fixed practice rates: how much of a currency you get for 1 EUR
rates = {
    "EUR": 1, "USD": 1.1, "GBP": 0.86, "CHF": 0.95, "CNY": 7.8, "INR": 92, "JPY": 160, "KRW": 1490, "SGD": 1.45,
    "AUD": 1.65, "CAD": 1.5, "MXN": 20, "BRL": 6, "ARS": 1100, "CLP": 1020, "PLN": 4.3, "CZK": 25, "HUF": 395,
    "SEK": 11.3, "NOK": 11.6, "DKK": 7.46, "TRY": 38, "ZAR": 20, "AED": 4, "SAR": 4.1,
}
rate_table = spark.createDataFrame([(k, float(v)) for k, v in rates.items()], "CompanyCodeCurrency string, rate double")`;
  const CASH = src('python', md(`# Cash flow preparation

The data product **Cash Flow** has one row for every cash flow item of every company code. A forecast needs something much simpler: *one number per month, without gaps*. This notebook gets there in six steps.

| Reads | Writes |
|---|---|
| \`cashflow_share.cashflow.cashflow\`, shared by SAP Business Data Cloud | \`bestrun_ml.cash_flow.prepared_cash_flow_time_series\` |`), `
# DBTITLE 1,Read the data product
from pyspark.sql import functions as F

cash_flow = spark.read.table("cashflow_share.cashflow.cashflow")
print(f"{cash_flow.count():,} rows, {len(cash_flow.columns)} columns")
display(cash_flow.limit(1000))`, md(`## Step 1: Look at the posting dates

Dates from an ERP system need a second look. Some items have no date at all, some carry a dummy date: 1900-01-01 for "not known yet" and 9999-12-31 for "no end".`), sql(`
SELECT year(PostingDate) AS year, count(*) AS items
FROM cashflow_share.cashflow.cashflow
GROUP BY ALL
ORDER BY year`), md(`## Step 2: Turn empty texts into NULL

An empty text looks harmless, but functions like \`count\` or \`coalesce\` only understand NULL as "missing".`), `
cash_flow = cash_flow.replace("", None)

missing = cash_flow.select([F.count_if(F.col(c).isNull()).alias(c) for c in cash_flow.columns])
display(missing)`, md(`## Step 3: Keep real dates and convert the amounts to EUR

Only two columns matter for the forecast. The company codes work in 25 currencies, so the amounts have to be converted before they can be added up.`), `${RATES}

valid = (
    cash_flow
    .select("PostingDate", "AmountInCompanyCodeCurrency", "CompanyCodeCurrency")
    .filter(F.col("PostingDate").between("2000-01-01", "2099-12-31"))
    .join(F.broadcast(rate_table), "CompanyCodeCurrency")
    .withColumn("amount_eur", F.col("AmountInCompanyCodeCurrency") / F.col("rate"))
)
print(f"{valid.count():,} of {cash_flow.count():,} rows are left")`, md(`## Step 4: One row per month

\`trunc\` moves every date to the first day of its month. After that a simple sum per month is enough.`), `
monthly = (
    valid
    .withColumn("date", F.trunc("PostingDate", "month"))
    .groupBy("date")
    .agg(F.round(F.sum("amount_eur"), 2).alias("value"))
)
display(monthly.orderBy("date"))`, md(`## Step 5: Close the gaps

A time series model expects a value for every month. The notebook builds a calendar from the first to the last month and joins the sums to it. A month without any item gets 0.`), `
calendar = (
    monthly
    .agg(F.min("date").alias("first"), F.max("date").alias("last"))
    .select(F.explode(F.expr("sequence(first, last, INTERVAL 1 MONTH)")).alias("date"))
)
prepared = calendar.join(monthly, "date", "left").fillna(0, subset=["value"]).orderBy("date")

print(f"{prepared.count()} months, {prepared.filter('value = 0').count()} of them without a cash flow")
display(prepared)`, md(`## Step 6: Save the result as a Delta table

Every run writes a new version of the table. Older versions stay readable, see the history below.`), `
target = "bestrun_ml.cash_flow.prepared_cash_flow_time_series"
prepared.write.mode("overwrite").saveAsTable(target)

display(spark.sql(f"DESCRIBE HISTORY {target}").select("version", "timestamp", "userName", "operation", "operationMetrics"))`, `
# DBTITLE 1,Draw the time series
import matplotlib.pyplot as plt

series = spark.read.table(target).toPandas()
fig, ax = plt.subplots(figsize=(10, 3.6))
ax.bar(series["date"], series["value"] / 1e6, width=22, color="#2272b4")
ax.axhline(0, color="#5f7281", linewidth=0.8)
ax.set_ylabel("Net cash flow in million EUR")
ax.spines[["top", "right"]].set_visible(False)
plt.show()`);

  /* ---------- forecast of the cash flow with AutoTS and MLflow ---------- */
  const FORECAST = src('python', md(`# Cash flow forecast

How much cash comes in or goes out in the next three months? This notebook lets the library **AutoTS** try many time series models, keeps the best one in **MLflow** and writes its forecast to a table.

- **Reads** the table \`bestrun_ml.cash_flow.prepared_cash_flow_time_series\`, made by the notebook *Cash Flow Preparation*
- **Logs** the training to the experiment *Time Series* in your home folder
- **Registers** the model \`bestrun_ml.cash_flow.cash_flow_forecaster\` in Unity Catalog
- **Writes** the table \`bestrun_ml.cash_flow.cash_flow_forecast\`

A complete run takes about one to two minutes.`), `
# DBTITLE 1,Install AutoTS, which is not part of the base environment
%pip install autots==1.0.5 -q`, `
# DBTITLE 1,Settings
SOURCE = "bestrun_ml.cash_flow.prepared_cash_flow_time_series"
TARGET = "bestrun_ml.cash_flow.cash_flow_forecast"
MODEL = "bestrun_ml.cash_flow.cash_flow_forecaster"
EXPERIMENT = f"/Users/{spark.sql('SELECT current_user()').first()[0]}/Time Series"
MONTHS = 3`, md(`## Step 1: Data preparation

The heavy part is already done: one row per month, amounts in EUR, no gaps. AutoTS works with pandas, so the 36 rows are loaded into a pandas DataFrame.`), `
import pandas as pd

history = spark.table(SOURCE).orderBy("date").toPandas()
history["date"] = pd.to_datetime(history["date"])
history["value"] = history["value"].astype(float)

print(f"{len(history)} months, from {history['date'].min():%B %Y} to {history['date'].max():%B %Y}")
display(history.tail(6))`, md(`## Step 2: Model training

AutoTS combines ways to prepare a series (remove the trend, smooth, round) with forecasting models and compares them. To be fair, it hides the last months during the training and measures how far each forecast is away from them.

The search is kept small here. More \`max_generations\`, more \`num_validations\` and a larger \`model_list\` find better models, but take much longer.`), `
# DBTITLE 1,Let AutoTS search the best model
from autots import AutoTS

search = AutoTS(
    forecast_length=MONTHS,
    frequency="MS",  # the first day of every month
    prediction_interval=0.9,
    model_list="superfast",
    transformer_list="superfast",
    max_generations=1,
    num_validations=1,
    validation_method="backwards",
    n_jobs=1,
    verbose=-1,
    random_seed=42,
).fit(history, date_col="date", value_col="value")

tested = search.results("validation")
ranking = tested[tested["Runs"] == tested["Runs"].max()].sort_values("Score")  # passed every test
best = ranking.iloc[0]

print("Best model:", search.best_model_name)
display(ranking[["Model", "smape", "mae", "rmse", "Score"]].head(5))`, md(`**smape** is the average error in percent, **mae** and **rmse** are errors in EUR: smaller is better. Cash flows jump a lot from month to month, so a large error is no surprise.

### A Python class for the forecast

MLflow logs many libraries by itself, but not AutoTS. The class below tells MLflow how to load the model and how to ask it for a forecast. It needs two small files: the history and the *template*, which is the recipe of the best model.`), `
import json
import mlflow
from mlflow.models import infer_signature


class CashFlowForecaster(mlflow.pyfunc.PythonModel):
    """Repeats the best AutoTS recipe for the months after the history."""

    def load_context(self, context):
        self.history = pd.read_csv(context.artifacts["history"], parse_dates=["date"])
        with open(context.artifacts["template"]) as file:
            self.template = json.load(file)

    def predict(self, context, model_input: pd.DataFrame, params=None):
        from autots import model_forecast

        result = model_forecast(
            model_name=self.template["model"],
            model_param_dict=self.template["parameters"],
            model_transform_dict=self.template["transformations"],
            df_train=self.history.set_index("date")[["value"]],
            forecast_length=int(model_input["months"].iloc[0]),
            frequency="MS",
            prediction_interval=0.9,
            random_seed=42,
            n_jobs=1,
        )
        return pd.DataFrame({
            "date": result.forecast.index,
            "value": result.forecast["value"].round(2).values,
            "lower": result.lower_forecast["value"].round(2).values,
            "upper": result.upper_forecast["value"].round(2).values,
        })`, `
# DBTITLE 1,Log the model and register it in Unity Catalog
import os
from mlflow.data.delta_dataset_source import DeltaDatasetSource

os.makedirs("/tmp/cash_flow", exist_ok=True)
history.to_csv("/tmp/cash_flow/history.csv", index=False)
with open("/tmp/cash_flow/template.json", "w") as file:
    json.dump({
        "model": search.best_model_name,
        "parameters": search.best_model_params,
        "transformations": search.best_model_transformation_params,
    }, file, indent=2)

question = pd.DataFrame({"months": [MONTHS]})
answer = search.predict().forecast.reset_index(names="date").assign(lower=0.0, upper=0.0)

mlflow.set_registry_uri("databricks-uc")
mlflow.set_experiment(EXPERIMENT)
dataset = mlflow.data.from_pandas(history, source=DeltaDatasetSource(delta_table_name=SOURCE), name="cash_flow_per_month")

with mlflow.start_run(run_name="AutoTS") as run:
    mlflow.log_input(dataset, context="training")  # draws the line from the table to the model in Unity Catalog
    mlflow.log_params({"model": search.best_model_name, "months": MONTHS, "months_of_history": len(history)})
    mlflow.log_metrics({name: float(best[name]) for name in ["smape", "mae", "rmse"]})
    logged = mlflow.pyfunc.log_model(
        name="forecaster",
        python_model=CashFlowForecaster(),
        artifacts={"history": "/tmp/cash_flow/history.csv", "template": "/tmp/cash_flow/template.json"},
        signature=infer_signature(question, answer),
        pip_requirements=["mlflow", "autots==1.0.5"],
        registered_model_name=MODEL,
    )

mlflow.MlflowClient().set_registered_model_alias(MODEL, "champion", logged.registered_model_version)
print(f"Version {logged.registered_model_version} of {MODEL} is the champion now")`, md(`## Step 3: Forecast

From here on only the registered model is needed. A job that runs every month could start with this cell: it always takes the version with the alias *champion*, whoever trained it.`), `
champion = mlflow.pyfunc.load_model(f"models:/{MODEL}@champion")
forecast = champion.predict(pd.DataFrame({"months": [MONTHS]}))
display(forecast)`, `
# DBTITLE 1,Save the forecast as a Delta table
(
    spark.createDataFrame(forecast)
    .selectExpr("to_date(date) AS date", "value", "lower", "upper", "current_timestamp() AS created_at")
    .write.mode("overwrite")
    .option("overwriteSchema", "true")
    .saveAsTable(TARGET)
)
display(spark.table(TARGET).orderBy("date"))`, `
# DBTITLE 1,History and forecast in one picture
import matplotlib.pyplot as plt

saved = spark.table(TARGET).orderBy("date").toPandas()
fig, ax = plt.subplots(figsize=(10, 3.6))
ax.bar(history["date"], history["value"] / 1e6, width=22, color="#2272b4", label="History")
ax.bar(saved["date"], saved["value"] / 1e6, width=22, color="#cf7a00", label="Forecast")
ax.vlines(saved["date"], saved["lower"] / 1e6, saved["upper"] / 1e6, color="#5f7281", linewidth=1.5)
ax.axhline(0, color="#5f7281", linewidth=0.8)
ax.set_ylabel("Net cash flow in million EUR")
ax.legend(frameon=False)
ax.spines[["top", "right"]].set_visible(False)
plt.show()`, md(`## What to do next

- Open **Experiments** > *Time Series* to compare this run with your next ones.
- Open **Models** > *cash_flow_forecaster*: every run adds a version, the alias *champion* moves to it.
- Serve the model: on its page choose **Serve this model**. The endpoint takes \`{"dataframe_records": [{"months": 6}]}\`.
- Schedule this notebook, so that the forecast is made again after every month end.`));

  /* ---------- clusters of company codes ---------- */
  const CLUSTER = src('python', md(`# Company code clustering

Which company codes do business alike? This notebook puts all of them into groups. Nobody tells it the groups beforehand, it finds them in the data (*unsupervised learning*).

1. Describe with five facts how the money of a company code moves
2. Try many settings of the algorithm and keep the best one
3. Look at the groups
4. Save them as a table. The share \`company_code_clustering_share\` gives this table back to SAP Business Data Cloud`), `
# DBTITLE 1,Settings
target = "bestrun_ml.clustering.company_code_clusters"
most_groups = 6  # every group should get a name, so there must not be too many
seed = 7`, md(`## Cash flow per month

\`pivot\` turns the kinds of cash flow into columns: one row per company code and month. The notebook uses the transaction date, because the posting date is missing now and then.`), `
from pyspark.sql import functions as F

kinds = ["CUST_RECEIPT", "INTEREST", "SUPP_PAYMENT", "PAYROLL"]
monthly = (
    spark.read.table("cashflow_share.cashflow.cashflow")
    .withColumn("month", F.trunc("TransactionDate", "month"))
    .groupBy("CompanyCode", "month")
    .pivot("LiquidityItem", kinds)
    .agg(F.sum("AmountInCompanyCodeCurrency").cast("double"))
    .fillna(0)
    .orderBy("CompanyCode", "month")
)
display(monthly)`, md(`## Five facts per company code

| Fact | The question behind it |
|---|---|
| \`growth\` | How much more came in from customers during 2026 than during 2024? |
| \`season\` | How far apart are the best and the worst quarter? |
| \`swing\` | How much do the receipts jump from one month to the next? |
| \`interest\` | Which share of the income is interest? |
| \`cover\` | How often would the receipts pay for the suppliers and the salaries? |

All five are ratios. So neither the currency nor the size of a company code plays a role.`), `
import pandas as pd

flows = monthly.toPandas()
flows["month"] = pd.to_datetime(flows["month"])
total = flows.groupby("CompanyCode")[kinds].sum()

# 1.0 is an average month of the company code
receipts = flows.pivot(index="CompanyCode", columns="month", values="CUST_RECEIPT")
receipts = receipts.div(receipts.mean(axis=1), axis=0)
years = receipts.T.groupby(receipts.columns.year).mean().T
quarters = receipts.T.groupby(receipts.columns.quarter).mean().T

facts = pd.DataFrame({
    "growth": years[2026] / years[2024] - 1,
    "season": quarters.max(axis=1) - quarters.min(axis=1),
    "swing": receipts.diff(axis=1).abs().median(axis=1),
    "interest": total["INTEREST"] / (total["CUST_RECEIPT"] + total["INTEREST"]),
    "cover": -total["CUST_RECEIPT"] / (total["SUPP_PAYMENT"] + total["PAYROLL"]),
})

# a company code that hardly has customers has no season either
facts.loc[facts["cover"] < 0.5, ["growth", "season", "swing"]] = 0
display(facts.reset_index().round(3))`, md(`## Search for the best settings

*Affinity propagation* finds the number of groups by itself. Two settings steer it: \`damping\` keeps it steady, \`preference\` decides how easily a company code becomes the centre of a group.

The **silhouette score** says how well the groups are separated: 1 is perfect, 0 means that they overlap.`), `
import itertools
import warnings

from sklearn.cluster import AffinityPropagation
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore")  # some settings never settle down
X = StandardScaler().fit_transform(facts)


def cluster(damping, preference):
    return AffinityPropagation(damping=damping, preference=preference, max_iter=500, random_state=seed).fit_predict(X)


trials = []
for damping, preference in itertools.product([0.5, 0.6, 0.7, 0.8, 0.9], [-50, -30, -20, -15, -10, -5, -2]):
    labels = cluster(damping, preference)
    groups = len(set(labels))
    if 2 <= groups <= most_groups:
        trials.append((damping, preference, groups, float(silhouette_score(X, labels))))

trials = pd.DataFrame(trials, columns=["damping", "preference", "groups", "silhouette"])
trials = trials.sort_values("silhouette", ascending=False, ignore_index=True)
display(trials)`, `
best = trials.iloc[0]
labels = cluster(best["damping"], best["preference"])
print(f"Best trial: {int(best['groups'])} groups with a silhouette score of {best['silhouette']:.3f}")

# what the members of a group have in common
display(facts.groupby(labels).mean().round(2).rename_axis("cluster").assign(companies=pd.Series(labels).value_counts()).reset_index())`, md(`## Look at the groups

One picture per group: thin lines are the receipts of its company codes, the thick line is their average.`), `
import matplotlib.dates as mdates
import matplotlib.pyplot as plt

groups = sorted(set(labels))
fig, axes = plt.subplots(2, -(-len(groups) // 2), figsize=(11, 5), sharex=True, sharey=True)
for ax, group in zip(axes.flat, groups):
    members = receipts[labels == group]
    ax.plot(members.columns, members.T, color="#b9c4cc", linewidth=0.8)
    ax.plot(members.columns, members.mean(), color="#2272b4", linewidth=2)
    ax.set_title(f"Cluster {group}: {len(members)} company codes", fontsize=10, loc="left")
    ax.set_ylim(0, 3)
    ax.xaxis.set_major_locator(mdates.YearLocator())
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%Y"))
    ax.spines[["top", "right"]].set_visible(False)
fig.tight_layout()
plt.show()`, md(`## Give the groups a name

The pictures tell the story: one group follows the seasons, another one grows, a third one jumps up and down. The names come from a person, the algorithm only knows numbers.

A map shows how close the groups are to each other. *t-SNE* squeezes the five facts into two numbers, so that similar company codes end up side by side.`), `
from sklearn.manifold import TSNE

names = {0: "steady", 1: "seasonal", 2: "growing", 3: "up and down", 4: "lives on interest", 5: "hardly any customers"}
colors = ["#077a9d", "#cf7a00", "#a8518a", "#7c7a2b", "#6e56cf", "#1c8a5b"]

position = TSNE(n_components=2, perplexity=12, init="pca", random_state=seed).fit_transform(X)
clusters = pd.DataFrame({
    "TSNE_X": position[:, 0].astype(float),
    "TSNE_Y": position[:, 1].astype(float),
    "labels": labels.astype(int),
    "CompanyCode": facts.index,
})

fig, ax = plt.subplots(figsize=(10, 4.6))
for group in groups:
    x, y = clusters.loc[clusters["labels"] == group, ["TSNE_X", "TSNE_Y"]].to_numpy().T
    ax.scatter(x, y, s=90, color=colors[group % len(colors)], edgecolor="white", linewidth=1.5)
    ax.annotate(
        f"Cluster {group}: {names.get(group, 'no name yet')}", (x.mean(), y.max()),
        xytext=(0, 10), textcoords="offset points", ha="center", fontsize=9,
    )
ax.set_xlabel("TSNE_X")
ax.set_ylabel("TSNE_Y")
ax.margins(0.12, 0.15)
ax.spines[["top", "right"]].set_visible(False)
plt.show()`, md(`## Save the result

The table gets the columns that the data product promises. Every run writes a new version.`), `
result = spark.createDataFrame(clusters).select(
    F.col("TSNE_X").cast("decimal(38,18)"),
    F.col("TSNE_Y").cast("decimal(38,18)"),
    F.col("labels").cast("bigint"),
    "CompanyCode",
)
result.write.mode("overwrite").saveAsTable(target)`, sql(`
SELECT c.labels AS cluster, count(*) AS companies, array_join(array_sort(collect_list(m.CompanyCodeName)), ', ') AS members
FROM bestrun_ml.clustering.company_code_clusters AS c
JOIN companycode_share.companycode.companycode AS m USING (CompanyCode)
GROUP BY c.labels
ORDER BY cluster`));

  /* ---------- checks of the cost plan ---------- */
  const PLAN = src('sql', md(`# Cost plan checks

Four quick checks before the monthly meeting about the cost plan. A check without rows has nothing to complain about.

The parameter **tolerance** above says from how many percent on a deviation counts as large.

*INSUFFICIENT_PERMISSIONS?* The plan belongs to the finance team, only the group \`finance-analysts\` may read it. A workspace admin can open it: Catalog > bestrun_finance > planning > Permissions > Grant, with the privileges USE SCHEMA and SELECT.`, '--'), `
-- DBTITLE 1,Is anything missing?
SELECT Period, count(*) AS plan_items, count_if(PlannedAmount IS NULL) AS without_plan, count_if(ActualAmount IS NULL) AS without_actual
FROM bestrun_finance.planning.cost_plan
GROUP BY Period
ORDER BY Period`, `
-- DBTITLE 1,Cost centers without a complete year
SELECT CompanyCode, CostCenter, count(DISTINCT Period) AS periods
FROM bestrun_finance.planning.cost_plan
GROUP BY ALL
HAVING periods <> 12`, `
-- DBTITLE 1,Plan and actual costs per department in EUR
SELECT
  Department,
  round(sum(PlannedAmount / rate)) AS plan_eur,
  round(sum(ActualAmount / rate)) AS actual_eur,
  round(100 * (sum(ActualAmount / rate) / sum(PlannedAmount / rate) - 1), 1) AS deviation_percent
FROM bestrun_finance.planning.cost_plan
JOIN (VALUES ('EUR', 1), ('GBP', 0.86), ('CNY', 7.8), ('CAD', 1.5), ('MXN', 20), ('JPY', 160), ('BRL', 6), ('USD', 1.1), ('INR', 92)) AS r (Currency, rate) USING (Currency)
WHERE ActualAmount IS NOT NULL
GROUP BY Department
ORDER BY deviation_percent DESC`, `
-- DBTITLE 1,Large deviations of the last closed month
WITH last_month AS (
  SELECT max(Period) AS Period FROM bestrun_finance.planning.cost_plan WHERE ActualAmount IS NOT NULL
)
SELECT CompanyCode, CostCenter, Department, PlannedAmount, ActualAmount, Currency, round(100 * (ActualAmount / PlannedAmount - 1), 1) AS deviation_percent
FROM bestrun_finance.planning.cost_plan
JOIN last_month USING (Period)
WHERE abs(ActualAmount / PlannedAmount - 1) * 100 > :tolerance
ORDER BY abs(deviation_percent) DESC`);

  /* ---------- a data product for SAP Business Data Cloud ---------- */
  const PUBLISH = src('python', md(`# Publish a data product

The forecast is useful for more people than the users of this workspace. This notebook publishes it as a **data product**. It then stands in the catalog of SAP Business Data Cloud, and other systems can request it, for example SAP Datasphere.

1. A **share** says which tables can be read from outside.
2. A **description** says what the data product is good for.
3. A **schema** says what the columns mean.
4. **Publishing** puts everything into the catalog.

The data stays in this workspace. Readers in other systems see the current rows, nothing is copied.

**You need:** a formation of SAP Business Data Cloud that contains this SAP Databricks system, and the right to create shares.`), `
# DBTITLE 1,Install the SDK for SAP Business Data Cloud
%pip install sap-bdc-connect-sdk
%restart_python`, `
# DBTITLE 1,Settings
SHARE = "cash_flow_forecast_share"
RECIPIENT = "sap-business-data-cloud"  # stands for SAP Business Data Cloud, every workspace has it
TABLES = {  # name in the data product: table in this workspace
    "cash_flow.history": "bestrun_ml.cash_flow.prepared_cash_flow_time_series",
    "cash_flow.forecast": "bestrun_ml.cash_flow.cash_flow_forecast",
}`, md(`## Step 1: Share

A share is an object of Unity Catalog. Everything below works in Catalog Explorer as well: open a table and choose **Share**.`), `
spark.sql(f"CREATE SHARE IF NOT EXISTS {SHARE} COMMENT 'Net cash flow per month: history and forecast'")

shared = {row.name for row in spark.sql(f"SHOW ALL IN SHARE {SHARE}").collect()}
for name, table in TABLES.items():
    if name not in shared:
        spark.sql(f"ALTER SHARE {SHARE} ADD TABLE {table} AS {name}")

spark.sql(f"GRANT SELECT ON SHARE {SHARE} TO RECIPIENT \`{RECIPIENT}\`")
display(spark.sql(f"SHOW ALL IN SHARE {SHARE}"))`, md(`## Step 2: Description

The SDK talks to SAP Business Data Cloud. A client makes one request only, so the function \`bdc()\` below creates a new one each time.

Title and descriptions follow the standard *Open Resource Discovery* (ORD). The long description may use Markdown.`), `
from bdc_connect_sdk.auth import BdcConnectClient, DatabricksClient


def bdc():
    return BdcConnectClient(DatabricksClient(dbutils, RECIPIENT))


response = bdc().create_or_update_share(SHARE, {
    "@openResourceDiscoveryV1": {
        "title": "Net Cash Flow with Forecast",
        "shortDescription": "Net cash flow per month in EUR with a forecast for the next three months",
        "description": """Shows how much cash came in or went out per month, and what a time series model expects for the next months.

- **History**: one row per month, made from the data product Cash Flow of SAP S/4HANA
- **Forecast**: expected value with a lower and an upper limit, made by the model *cash_flow_forecaster*

All amounts are in EUR and contain all company codes.""",
    }
})
print("SAP Business Data Cloud knows the share", response["name"])`, md(`## Step 3: Schema

*Core Schema Notation* (CSN) describes tables and columns in a way that all SAP products understand. The SDK writes a first version from the tables of the share. Two things are worth adding:

- **Labels**, because business users read them instead of the column names.
- A **key** for every table. SAP Business Data Cloud needs it, and these two tables have no primary key in Unity Catalog.`), `
import json
from bdc_connect_sdk.utils import csn_generator

LABELS = {"date": "Month", "value": "Net Cash Flow in EUR", "lower": "Lower Limit in EUR", "upper": "Upper Limit in EUR"}

csn = csn_generator.generate_csn_template(SHARE)
for name in TABLES:
    entity = csn["definitions"][name]
    entity["elements"]["date"]["key"] = True  # one row per month
    for column, element in entity["elements"].items():
        element["@EndUserText.label"] = LABELS.get(column, element["@EndUserText.label"])

csn["definitions"]["cash_flow.history"]["@EndUserText.label"] = "Net Cash Flow per Month"
csn["definitions"]["cash_flow.forecast"]["@EndUserText.label"] = "Net Cash Flow Forecast"
print(json.dumps(csn["definitions"]["cash_flow.forecast"], indent=2))`, `
bdc().create_or_update_share_csn(SHARE, csn)
print("SAP Business Data Cloud knows the schema now")`, md('## Step 4: Publish'), `
bdc().publish_data_product(SHARE)
print("Published. The catalog shows it after a short while")`, md(`SAP Business Data Cloud reads new data products at fixed intervals. Here it takes about 20 seconds, in reality often longer.

Then open [Data Products in the catalog](#/bdc/catalog?c=dp) and search for *Net Cash Flow with Forecast*. There you can see the description and the columns, put the data product into the cart and request it for another system.

After a change of the title, the texts or the tables, run the steps from 2 on again.`), `
# DBTITLE 1,Take the data product back (remove the first line to run this cell)
%skip
bdc().delete_share(SHARE)
print("Unpublished. The share itself is still in Unity Catalog")`);

  DX.samNb = { CASH, CLUSTER, PLAN, FORECAST, PUBLISH }; DX.SAM.fcst = { k: 'NOTEBOOK', n: 'Cash Flow Forecast', id: '2817394405126793' }; DX.SAM.pub = { k: 'NOTEBOOK', n: 'Publish Data Product', id: '2817394405126814' };
  const kit = w => {
    const D = DX.SAM; const at = d => new Date(Date.now() - d * 864e5).toISOString(); const who = n => { const u = DX.accOf(w).users.find(x => x.mail.startsWith(n)); return u ? u.mail : S.me.email; };
    const folder = (key, n, own, acl, d) => { const id = OB.sid(w, key); return OB.all(w)[id] || OB.mk(w, 'folder', { id, n, p: '0', own, by: own, at: at(d), upd: at(d), acl }); };
    const mk = (k, text, p, own, d0, d1, x = {}) => { if (OB.all(w)[D[k].id]) return; const y = DX.nbio.parse(`${D[k].n}.${text[0] === '#' ? 'py' : 'sql'}`, text); OB.mk(w, 'notebook', { id: D[k].id, n: D[k].n, p, own, by: own, at: at(d0), upd: at(d1), lang: y.lang, fmt: 'ipynb', com: '', cm: [], prm: [], cells: y.cells.map(c => ({ id: DX.nb.cid(), ...c })), ...x }); };
    return { who, folder, mk, project: () => { const f = folder('Project_Artifacts', 'Project_Artifacts', S.me.email, [{ who: 'users', l: 'RUN' }], 105); return OB.binned(w, f) ? OB.home(w, S.me.email).id : f.id; } };
  };
  OB.seed('notebook', w => {
    if (!w.sample) return; const { who, folder, mk, project } = kit(w);
    if (w.name === 'bestrun-ml') { const p = project(); mk('clu', CLUSTER, p, S.me.email, 104, 21, { tg: { Finance: '' } }); mk('cash', CASH, p, S.me.email, 77, 12, { tg: { 'Finance/Cash Management': '' } }); }
    if (w.name === 'bestrun-finance') { const f = folder('Cost_Planning', 'Cost_Planning', who('dana'), [{ who: 'users', l: 'RUN' }], 90); mk('plan', PLAN, f.id, who('dana'), 88, 4, { prm: [{ n: 'tolerance', l: '', w: 'text', t: 'DECIMAL', v: '20', d: '20', opts: [] }] }); }
  });
  OB.seed('notebook-forecast', w => { if (!w.sample || w.name !== 'bestrun-ml') return; const { mk, project } = kit(w); mk('fcst', FORECAST, project(), S.me.email, 70, 11, { tg: { 'Finance/Cash Management': '' } }); });
  OB.seed('notebook-publish', w => { if (!w.sample || w.name !== 'bestrun-ml') return; const { mk, project } = kit(w); mk('pub', PUBLISH, project(), S.me.email, 9, 9); });
})();
