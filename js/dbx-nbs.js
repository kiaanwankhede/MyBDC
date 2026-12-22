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

  DX.samNb = { CASH, CLUSTER, PLAN };
  OB.seed('notebook', w => {
    if (!w.sample) return; const D = DX.SAM; const at = d => new Date(Date.now() - d * 864e5).toISOString(); const who = n => { const u = DX.accOf(w).users.find(x => x.mail.startsWith(n)); return u ? u.mail : S.me.email; };
    const folder = (key, n, own, acl, d) => { const id = OB.sid(w, key); return OB.all(w)[id] || OB.mk(w, 'folder', { id, n, p: '0', own, by: own, at: at(d), upd: at(d), acl }); };
    const mk = (k, text, p, own, d0, d1, x = {}) => { if (OB.all(w)[D[k].id]) return; const y = DX.nbio.parse(`${D[k].n}.${text[0] === '#' ? 'py' : 'sql'}`, text); OB.mk(w, 'notebook', { id: D[k].id, n: D[k].n, p, own, by: own, at: at(d0), upd: at(d1), lang: y.lang, fmt: 'ipynb', com: '', cm: [], prm: [], cells: y.cells.map(c => ({ id: DX.nb.cid(), ...c })), ...x }); };
    if (w.name === 'bestrun-ml') { const f = folder('Project_Artifacts', 'Project_Artifacts', S.me.email, [{ who: 'users', l: 'RUN' }], 105); mk('clu', CLUSTER, f.id, S.me.email, 104, 21); mk('cash', CASH, f.id, S.me.email, 77, 12); }
    if (w.name === 'bestrun-finance') { const f = folder('Cost_Planning', 'Cost_Planning', who('dana'), [{ who: 'users', l: 'RUN' }], 90); mk('plan', PLAN, f.id, who('dana'), 88, 4, { prm: [{ n: 'tolerance', l: '', w: 'text', t: 'DECIMAL', v: '20', d: '20', opts: [] }] }); }
  });
})();
