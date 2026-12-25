/* Sample for AI Search in the workspace bestrun-ml: the four policy documents in pieces (table bestrun_ml.policies.policy_chunks), an endpoint, an index
   and the notebook "Policy Search" that makes all of it: files, pieces, index, search, answer with a language model, check of the answers. */
'use strict';
(() => {
  const OB = DX.ob; const src = (...cells) => '# Databricks notebook source\n' + cells.map(x => x.trim()).join('\n\n# COMMAND ----------\n\n') + '\n';
  const magic = (m, t) => `# MAGIC %${m}\n` + t.trim().split('\n').map(l => `# MAGIC ${l}`.trimEnd()).join('\n'); const md = t => magic('md', t); const sql = t => magic('sql', t);
  const NAME = 'Policy Search'; const ID = DX.SAM.policy = { k: 'NOTEBOOK', n: NAME, id: '2817394405126748' };

  const TEXT = src(md(`# Policy search: answers from your own documents

A language model has read a lot, but not the rules of BestRun. This notebook gives it the missing knowledge. The pattern is called **RAG**, retrieval-augmented generation: first *search* for the passages that fit to a question, then let the model *write the answer* with these passages in front of it.

| Step | What happens | Where it lands |
|---|---|---|
| 1 | Read the documents | \`/Volumes/bestrun_ml/default/files/policies\` |
| 2 | Cut them into chunks | table \`bestrun_ml.policies.policy_chunks\` |
| 3 | Put the chunks into an index | endpoint \`policy-search\`, index \`bestrun_ml.policies.policy_index\` |
| 4 | Search | by meaning, by words, with filters |
| 5 | Answer | a language model writes, the sources are named |
| 6 | Check the answers | judges of MLflow |`), `
# DBTITLE 1,Install the libraries
%pip install -U -qqqq databricks-ai-search databricks-openai
%restart_python`, `
# DBTITLE 1,Names that all steps use
CHUNKS = "bestrun_ml.policies.policy_chunks"
INDEX = "bestrun_ml.policies.policy_index"
ENDPOINT = "policy-search"
EMBEDDING_MODEL = "databricks-gte-large-en"
LLM = "databricks-claude-sonnet-4-6"`, md(`## Step 1: Read the documents

One row for each file. The column \`_metadata\` knows where a row comes from. Keep this path: later it is the source that an answer names.`), `
files = (
    spark.read.text("/Volumes/bestrun_ml/default/files/policies/*.txt", wholetext=True)
    .selectExpr("replace(_metadata.file_path, 'dbfs:', '') AS path", "value AS text")
    .orderBy("path")
)
display(files)`, md(`## Step 2: Cut the documents into chunks

An embedding is a list of numbers that stands for the meaning of a text. A whole policy is about ten different things, so its numbers are vague. A section is about *one* thing, so it can be found.

The policies have a heading above each section, and that is the best place to cut. Without headings you would cut after a number of words and let the chunks overlap a little. The title goes in front of every chunk: "The limit per night is 150 EUR" alone does not say that it is about travel.`), `
import re


def chunks_of(path, text):
    title, *sections = text.strip().split("\\n\\n")
    name = path.rsplit("/", 1)[-1].removesuffix(".txt")
    for number, section in enumerate(sections, 1):
        heading, body = section.split("\\n", 1)
        heading = re.sub(r"^\\d+\\.\\s*", "", heading)
        yield (f"{name}-{number}", title, heading, path, f"{title}, {heading}: {body}")


rows = [chunk for file in files.collect() for chunk in chunks_of(file.path, file.text)]
print(f"{len(rows)} chunks, the longest has {max(len(r[4]) for r in rows)} characters")`, md(`The index needs to know which rows are new when the table changes. That is the job of the **change data feed**, so the table is created with it.`), `
spark.sql("CREATE SCHEMA IF NOT EXISTS bestrun_ml.policies")

(
    spark.createDataFrame(rows, "chunk_id string, title string, section string, doc_uri string, chunk string")
    .write.mode("overwrite")
    .option("delta.enableChangeDataFeed", "true")
    .saveAsTable(CHUNKS)
)
display(spark.read.table(CHUNKS))`, md(`## Step 3: Create the endpoint and the index

The **endpoint** is the compute that answers searches. It costs money as long as it has an index. The **index** belongs to Unity Catalog like a table. *Delta Sync* means that it follows its source table, and with the pipeline type *TRIGGERED* it does so when you say \`sync()\`.

Run the cell again after a change in the documents: the index exists then, and only the changed chunks get new embeddings.`), `
from databricks.ai_search.client import AISearchClient

client = AISearchClient(disable_notice=True)

if ENDPOINT not in [e["name"] for e in client.list_endpoints().get("endpoints", [])]:
    client.create_endpoint_and_wait(name=ENDPOINT, endpoint_type="STANDARD")

if client.index_exists(index_name=INDEX):
    index = client.get_index(index_name=INDEX)
    index.sync()
else:
    index = client.create_delta_sync_index(
        endpoint_name=ENDPOINT,
        index_name=INDEX,
        source_table_name=CHUNKS,
        primary_key="chunk_id",
        pipeline_type="TRIGGERED",
        embedding_source_column="chunk",
        embedding_model_endpoint_name=EMBEDDING_MODEL,
    )
index.wait_until_ready(wait_for_updates=True)
status = index.describe()["status"]
print(status["detailed_state"], status["indexed_row_count"], "rows")`, md(`## Step 4: Search

The question and the chunks do not need to share words. "Lodging" is not in any policy, but its meaning is close to "hotel".`), `
import pandas as pd


def search(question, **options):
    found = index.similarity_search(query_text=question, columns=["title", "section", "chunk"], num_results=3, **options)
    return pd.DataFrame(found["result"]["data_array"], columns=[c["name"] for c in found["manifest"]["columns"]])


display(search("What can I spend on lodging in the UK?"))`, `
# DBTITLE 1,Meaning and words together: better for names, numbers and codes
display(search("fee of 15 EUR", query_type="HYBRID"))`, `
# DBTITLE 1,Only one of the documents
display(search("Who has to approve?", filters={"title": "Supplier onboarding guide"}))`, md(`SQL can search too. This is handy when every row of a table needs its own search.`), sql(`
SELECT title, section, round(search_score, 5) AS score
FROM vector_search(
  index => 'bestrun_ml.policies.policy_index',
  query_text => 'Which steps come before a customer is sent to the collection partner?',
  num_results => 3
)`), md(`## Step 5: Let a language model answer

The system prompt has the two rules that matter most: use only the passages, and say so when they do not have the answer. \`mlflow.openai.autolog()\` and \`@mlflow.trace\` record every step. Open the trace below the cell to see what was searched and what the model got.`), `
import mlflow
from databricks_openai import DatabricksOpenAI, VectorSearchRetrieverTool

mlflow.openai.autolog()
llm = DatabricksOpenAI()
retriever = VectorSearchRetrieverTool(
    index_name=INDEX,
    num_results=3,
    columns=["section"],
    doc_uri="doc_uri",
    tool_name="policy_search",
    tool_description="Searches the policies of BestRun: travel, dunning, treasury and supplier onboarding.",
)

RULES = """You answer questions of BestRun employees about the policies of the company.
Use only the passages below. If they do not have the answer, say that you do not know it.
Answer in at most three sentences."""


@mlflow.trace
def ask(question):
    passages = retriever.execute(question)
    context = "\\n\\n".join(p["page_content"] for p in passages)
    reply = llm.chat.completions.create(
        model=LLM,
        messages=[
            {"role": "system", "content": f"{RULES}\\n\\nPassages:\\n{context}"},
            {"role": "user", "content": question},
        ],
    )
    sources = sorted({p["metadata"]["doc_uri"].rsplit("/", 1)[-1] for p in passages[:1]})
    return f"{reply.choices[0].message.content}\\nSource: {', '.join(sources)}"


print(ask("What may a hotel in London cost?"))`, `
for question in [
    "When does a customer get a delivery block?",
    "How are new bank details of a supplier confirmed?",
    "Do companies in India take part in the cash pool?",
]:
    print(question, ask(question), sep="\\n", end="\\n\\n")`, md(`## Step 6: Check the answers

Three good answers prove little. Write down questions with the facts that a right answer must have, and let judges compare. Do this again after every change of the chunks, the prompt or the model. The result is a run in the experiment of this notebook, see *Evaluation runs* there.`), `
from mlflow.genai.scorers import Correctness, RelevanceToQuery, RetrievalGroundedness

questions = [
    ("What may a hotel in London cost?", ["The limit is 180 GBP per night"]),
    ("Which fee does the first dunning notice add?", ["The fee is 15 EUR"]),
    ("How much cash must a company code keep?", ["Enough for 15 days of planned payments"]),
    ("Up to which amount is the first order of a new supplier?", ["The first order is limited to 25,000 EUR"]),
]
result = mlflow.genai.evaluate(
    data=[{"inputs": {"question": q}, "expectations": {"expected_facts": facts}} for q, facts in questions],
    predict_fn=ask,
    scorers=[Correctness(), RelevanceToQuery(), RetrievalGroundedness()],
)
for name, value in sorted(result.metrics.items()):
    print(name, value)`, md(`## What next

- **Playground**: choose a model, then *Tools* > *Add tool* > *AI Search* and select \`bestrun_ml.policies.policy_index\`. Now the model decides itself when it searches.
- **Agent**: *Export* in the Playground writes the code of an agent with this tool. Log it, register it and deploy it from there.
- **Better results**: try a reranker (\`from databricks.ai_search.reranker import DatabricksReranker\`), other chunks or more results, and compare the evaluation runs.
- **Costs**: delete the index and the endpoint under *SQL Warehouses* > *AI Search* when you do not need them any more.`));
  DX.samNb.POLICY = TEXT;

  OB.seed('policies', w => {
    if (!w.sample || w.name !== 'bestrun-ml') return; const a = DX.accOf(w); const u = DX.uc(w); const ml = a.uc.cats.bestrun_ml; const me = (a.users.find(x => x.admin) || {}).mail || S.me.email; const day = d => Math.min(Date.now() - 6e4, Date.UTC(2026, 11, d, 9, 20)); if (!ml) return;
    const mk = (o, d) => ({ owner: me, cmt: '', at: d, by: me, upd: d, updBy: me, tags: {}, grants: {}, ...o }); const COLS = [['chunk_id', 'Key of the chunk'], ['title', 'Title of the document'], ['section', 'Heading of the section'], ['doc_uri', 'File of the document'], ['chunk', 'Text of the section with title and heading']]; const cols = () => COLS.map(([n, cmt]) => ({ n, t: 'string', cmt })); const n = DXG.rows('policy_chunks').length; const EP = 'policy-search'; const T = 'bestrun_ml.policies.policy_chunks'; const I = 'bestrun_ml.policies.policy_index';
    if (!ml.sch.policies) {
      const v = (op, d, prm) => ({ v: 0, at: d, by: me, op, prm, m: { numFiles: '1', numOutputRows: String(n), numOutputBytes: String(n * 460) }, rk: 'gen:policy_chunks', n, b: n * 460, f: 1, src: ID }); const pipe = u.gid();
      const chunks = mk({ n: 'policy_chunks', id: u.gid(), type: 'MANAGED', fmt: 'DELTA', cols: cols(), props: { 'delta.minReaderVersion': '3', 'delta.minWriterVersion': '7', 'delta.enableChangeDataFeed': 'true', 'delta.enableDeletionVectors': 'true', 'delta.enableRowTracking': 'true' }, fks: [], checks: [], cmt: 'Rules of BestRun for travel and expenses, dunning, treasury and new suppliers, one row for each section', hist: [v('CREATE OR REPLACE TABLE AS SELECT', day(14), { partitionBy: '[]', clusterBy: '[]', description: null, isManaged: 'true', properties: '{"delta.enableChangeDataFeed":"true"}', statsOnLoad: 'true' })] }, day(14));
      const index = mk({ n: 'policy_index', id: u.gid(), type: 'FOREIGN', fmt: 'VECTOR_INDEX_FORMAT', ro: true, props: {}, fks: [], checks: [], cols: [...cols(), { n: '__db_chunk_vector', t: 'array<float>', cmt: '', tags: {} }], pk: { n: 'policy_index_pk', cols: ['chunk_id'] }, hist: [v('CREATE INDEX', day(14) + 9e5, { endpoint: EP, index_type: 'DELTA_SYNC' })], vs: { ep: EP, kind: 'DELTA_SYNC', sub: 'HYBRID', pk: 'chunk_id', src: T, mode: 'TRIGGERED', txt: 'chunk', m: 'databricks-gte-large-en', mq: '', vec: '', dim: 1024, cols: [], ix: [], save: '', pipe, who: me, st: 'ONLINE_NO_PENDING_UPDATE', till: 0, msg: '', ver: 0, vat: day(14), at: day(14) + 9e5, n } }, day(14) + 9e5);
      ml.sch.policies = mk({ n: 'policies', id: u.gid(), cmt: 'Policies of BestRun for search and for AI applications', tbl: { policy_chunks: chunks, policy_index: index }, vol: {}, fn: {}, mdl: {}, grants: { 'data-scientists': ['USE SCHEMA', 'SELECT'] } }, day(14)); u.bump();
      a.uc.lin.push({ s: [T], t: I, at: day(14) + 9e5, by: me, ws: w.id, k: 'INDEX', n: I, id: pipe, c: {} });
      if (!(w.vs || {})[EP]) (w.vs = w.vs || {})[EP] = { id: crypto.randomUUID(), n: EP, type: 'STANDARD', by: me, at: day(14) + 6e5, on: day(14) + 8e5, upd: day(14) + 6e5, updBy: me, acl: [], pol: '', tags: {}, qps: null, qon: 0, ix: [I], ev: [[day(14) + 6e5, 'PROVISIONING']], mt: Date.now() };
    }
    const at = new Date(day(14)).toISOString(); if (OB.all(w)[ID.id]) return; const d0 = new Date(Date.now() - 105 * 864e5).toISOString(); const fid = OB.sid(w, 'Project_Artifacts'); const f = OB.all(w)[fid] || OB.mk(w, 'folder', { id: fid, n: 'Project_Artifacts', p: '0', own: me, by: me, at: d0, upd: d0, acl: [{ who: 'users', l: 'RUN' }] }); const y = DX.nbio.parse(`${NAME}.py`, TEXT);
    OB.mk(w, 'notebook', { id: ID.id, n: NAME, p: OB.binned(w, f) ? OB.home(w, me).id : f.id, own: me, by: me, at, upd: at, tg: { 'system.general_domain': '' }, lang: y.lang, fmt: 'ipynb', com: '', cm: [], prm: [], cells: y.cells.map(c => ({ id: DX.nb.cid(), ...c })) });
  });
})();
