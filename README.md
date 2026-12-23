# MyBDC

A clickable practice copy of **SAP Business Data Cloud** for learning, for people who have no access to a real system.
Open it at https://kiaanwankhede.github.io/MyBDC/, or download the repository and open `index.html`. No server is needed.
Only Python in notebooks needs the web address (or any small web server), because browsers do not run it from a file on disk.
It is a companion to [MyBTP](https://kiaanwankhede.github.io/MyBTP/).

**Nothing here is real.** It is not made by SAP and not connected to SAP. All data is made up, and everything you do is
saved only in your browser. To start again, open the profile menu (top right) and choose *Reset sample data*.

## Screens so far

### SAP Business Data Cloud cockpit

| Area | What you can do |
|---|---|
| Home | See installed content and the latest content, notifications, support, settings (language, themes) |
| Intelligent Content and Data Packages | Install, open, update, repair and uninstall intelligent content. Activate, update and deactivate data products |
| Catalog & Marketplace | Search and filter 169 data products, see details, APIs, versions, impact and lineage. Request access through a cart, then install, reinstall or end access. Search assets of SAP Datasphere and SAP Analytics Cloud, publish and enrich them. Create glossaries, terms, KPIs and tags, or import terms and KPIs from Excel. Synchronize source systems, change the authorized user, read the extraction logs |
| Governance | Approve or reject access requests, switch on auto-approval, write terms and conditions, edit the domain |
| System Landscape | See the systems of a formation and test connections |
| Security | Create, import, export, deactivate and delete users, assign roles, build custom roles with their permissions, map SAML attributes, filter, download and delete the activity log |
| System | Session timeout, authentication with your own identity provider, notifications and email server, About |
| Monitoring | Follow data loads, the Data Flow Monitor, the run history, and download error records |

### SAP for Me (provisioning)

| Area | What you can do |
|---|---|
| Applications | Enable the cockpit, then provision SAP Datasphere, SAP Analytics Cloud, SAP Databricks, SAP Snowflake, SAP Business Data Cloud Connect, Data Composer, SAP HANA Cloud, data lake and SAP Reltio with the steps of the real wizard |
| Solutions, Resources, Quota | Follow, edit, retry, upgrade and delete solutions, sort them into folders and resource groups, activate the accounts, assign capacity units |
| Customer Landscape | Synchronize systems, create and change formations by SAP's rules, read configuration parameters, renew the client certificate, ask for consent |
| Capacity Unit Estimator | Estimate capacity units for a landscape, export and import it as a file, print it as PDF |
| Several cockpits | A cockpit that you provision yourself opens empty and gets its own formations, content, catalog and users. *Switch Tenant* in the profile menu changes between them |

### SAP Databricks (its own look, light and dark)

The other screens for AI (AI Gateway, Genie Code) are being built now. These areas are ready:

| Area | What you can do |
|---|---|
| Log in and home | Log in as the practice user, choose a workspace, search, see suggestions, favorites, popular objects and recents |
| Catalog Explorer | Find the data products of the cockpit as catalogs. Create catalogs, schemas, tables, views, volumes and functions, upload files, turn files into tables, read comments, history, lineage and insights, profile data quality |
| Sample data | Ask questions about a table in plain English, see the SQL statement and the answer, sort, filter, profile and download the rows |
| Permissions and governance | Grant and revoke privileges, request access, row filters and column masks, governed tags, policies by tag, data classification |
| Sharing | Create shares and recipients, look at providers, mount a share as a catalog |
| External data | External locations with a dummy AWS console (CloudFormation quickstart, IAM role), credentials, external metadata |
| Search | Quick search (Ctrl + P) and a results page with filters |
| Workspace | Folders, files, notebooks, queries and alerts in one list with a tree. Search and filter, move by dragging, share, clone, favorites, import and download, a trash that can restore |
| Notebooks | Python, SQL and text cells that really run. Charts, tables, pandas, matplotlib, plotly, scikit-learn, Spark DataFrames, streams and Delta tables, `dbutils`, `%pip`, `%run`, `%sh` and `%fs`. Variables, versions with a comparison, comments, widgets, find and replace, focus mode, keyboard shortcuts. Import and export as Jupyter, source, HTML or archive |
| Spaces | Own sets of open tabs with a name, a color and a folder. The file tree and the search start in this folder; every browser tab goes on in its last space. Tabs move from one space to another |
| Sample notebooks | In the workspace `bestrun-ml`, folder `Project_Artifacts`: *Cash Flow Preparation* turns the data product Cash Flow into one number per month, *Company Code Clustering* finds groups of company codes with scikit-learn. Running them writes the sample tables of the catalog again. In `bestrun-finance`, folder `Cost_Planning`: *Cost plan checks* with SQL and a parameter |
| File editor | Python and SQL files that run, Markdown with a preview, pictures, configuration files. Files save themselves; versions, comments, parameters and variables as in notebooks. Text files of volumes open here too, with a question when somebody else changed the file |
| Debugger | Stop the Python code of a notebook or file at breakpoints, go on line by line, into functions (also of other files in the workspace) and out of them. See the variables, change them in the debug console, or start at the line of an error |
| Web terminal | A command line in the container of a notebook or Python file: bash with history, the Tab key and jobs, `python3`, `ipython`, `pip`, `pytest`, `git`, `curl`, vim, nano, emacs, less and htop. The `databricks` command works with catalogs, files, notebooks, jobs, secrets, warehouses, permissions and every REST address of the workspace that the pages use |
| Git folders | Put folders under version control: create one from a repository, commit and push, branches, pull, merge, rebase, reset, sparse checkout, comparison line by line, an editor for conflicts. Notebooks, queries and alerts are files of the repository. The `git` command works in `%sh`. Public repositories of GitHub can be cloned; what you push to them stays in your browser |
| Search across files | Search in all files of a Git folder with upper and lower case, whole words, regular expressions and file filters; replace one match, one file or everything |
| Git website | *BestRun Git*, the dummy Git server of the practice company: repositories, code with a web editor, uploads, commits, branches, pull requests with reviews, an editor for conflicts and three ways to merge, protected branches, access tokens |
| Jobs & Pipelines | Jobs with notebooks, Python files, queries, SQL files, alerts, other jobs, If/else and For each tasks that really run, on a graph that you draw with the mouse. Triggers by time, new files, changed tables, the end of another job or without a pause; parameters and dynamic values, retries, timeouts, environments, code from Git, messages, permissions. Run pages with graph, timeline, list, the output of each task and repair; backfill; a matrix of all runs. The same job as YAML, Python or JSON, with an editor that checks the YAML text |
| Sample jobs | *Cash flow preparation* and *Weekly data checks* in `bestrun-ml`, *Cost plan refresh* in `bestrun-finance`, with 60 days of runs, some of them failed |
| Notebook schedules | Run a notebook or a Python file every hour, day or week, see the results of its last run in the notebook and take them over |
| Experiments | What the `mlflow` library logs in a notebook or a job, with or without autologging: runs with parameters, metrics, tags, data sets, files and system metrics. Search with filters, sort, group, hide and compare runs, seven kinds of charts, tables of evaluations, logged models. Open the notebook as it was at the time of a run, or repeat the run in a copy. A notebook shows its own runs in a pane at the right |
| Models | Registered models in Unity Catalog with versions, aliases, tags, signature, files, lineage and permissions. Copy a version to another model. A deployment job starts for each new version and can wait for an approval; other jobs start when a model gets a new version or alias |
| Serving | Put a registered model behind an address: applications send a request and the real model answers. Several versions with split traffic, updates that you can cancel, stop and start, build and service logs, metrics, permissions, tags. The AI Gateway records the usage, writes requests and answers to a table and limits the requests per minute. Send requests from the page, with `curl`, with the Databricks SDK, as a service principal or for all rows of a table with the SQL function `ai_query` |
| Language models | 19 foundation models (Claude, GPT OSS, Llama, Gemma, Qwen and more) as ready endpoints. Add models of eight other providers with a secret, reserve speed with provisioned throughput, limit requests and tokens, block or mask personal data, topics and words. A small built-in program answers for all of them, so nothing leaves the browser and no key is needed |
| Playground | Chat with up to five models side by side. Give them tools: functions of Unity Catalog, Python code, your own function definitions, the SQL server of the workspace. The model calls them step by step, finds tables, writes SQL and answers from the rows. System prompt, parameters, files, an AI judge, the code for `curl` and Python, and a trace of every answer. **Export** makes a notebook with an own agent from the chat |
| Traces | Every step of an AI application: questions to language models, tools, time, tokens and errors, recorded with `mlflow` in a notebook (own functions, spans, autologging of the OpenAI client). A viewer under the cell and in the experiment, search with conditions, filters, charts, conversations by session, assessments by people and code |
| Agents | Agents without code. *Information extraction* suggests the fields of invoices and other documents, reads them, tables included, and shows where each value stands. *Classification* sorts texts by labels. Mark answers as right or wrong, keep versions, evaluate against a table with the right values, take over suggested fixes, and use the agent in SQL or in a table that new documents fill by themselves. *Document parsing* turns PDF, Word and PowerPoint files, pictures and scans into text and tables. A *multi-agent supervisor* answers questions with several tools: documents in an AI Search index, functions, tables, files, endpoints and other agents. It asks before it runs code, follows examples with guidelines, and has an endpoint, REST calls and commands. The sample *finance-helper* knows the policies, suppliers, cash flow and invoices of BestRun |
| Agents in code | The exported notebook writes `agent.py` (a `ResponsesAgent` of MLflow with the tools of the chat), tries it, logs it with its resources, rates it with `mlflow.genai.evaluate`, registers it in Unity Catalog and puts it on an endpoint with `databricks.agents`. The endpoint answers in the Playground, streams, returns traces, and may only use what was logged as a resource. *Evaluation runs* in the experiment compare two versions question by question, and 13 ready-made judges rate selected traces |
| AI functions | `ai_query`, `ai_classify`, `ai_extract`, `ai_mask`, `ai_translate`, `ai_summarize`, `ai_gen`, `ai_fix_grammar`, `ai_similarity`, `ai_analyze_sentiment`, `ai_parse_document` and `ai_forecast` in SQL, for documents also as REST calls and batches |
| AI Search | Search by meaning in the rows of a table: endpoints on a tab next to the SQL warehouses, an index from *Create* on a table, with vectors of a model or your own, by meaning, by words or both, filters, a reranker, a sync by hand or by itself, metrics, permissions. Use it in SQL with `vector_search`, in notebooks with `databricks-ai-search`, with the `databricks` command, or as a tool of a model in the Playground. The sample notebook *Policy Search* splits the policies of BestRun into passages, builds the index, answers questions from the passages it finds (RAG) and rates the answers |
| Features | All tables with a primary key, with search by table, feature, comment and tag. In notebooks the Feature Engineering client creates and fills feature tables, builds training sets with the right values for a moment in time, logs models that look up their features by themselves, scores new rows and publishes tables to an online store. A serving endpoint of such a model needs only the keys |
| Forecasting | *Train forecasting model* finds the best forecast for a time series in a table: it cleans the data, tries several settings of three kinds of algorithms, compares them and trains the best one. Several series, holidays, own splits and weights are possible. Afterwards look at the predictions, open a generated notebook for more forecasts, or put the model behind an address |
| Python environments | Base environments, dependencies from the package index, from files and from project folders, pip logs, usage policies with tags for the cost |
| SQL editor | Write SQL with suggestions from the catalog, run all, one or the marked statements, use parameters, two files side by side, versions with a comparison, comments, sharing, formatting, a command palette and keyboard shortcuts |
| Results and charts | Sort, filter, profile, search and download results. 20 chart types (bars, lines, heatmap, pivot table, maps, Sankey and more) with an editor for axes, series, colours and labels |
| Queries and schedules | List with search and favorites. Schedules run while the page is open; a run that was missed is made up when you come back |
| Query history | All statements with filters, their times, and a query profile with the operators, rows and memory. Tips on slow statements. Download and import a profile |
| SQL warehouses | Create, change, start, stop and share warehouses. Connection details for other tools, monitoring charts, insights |
| Alerts | Check a value of a query on a schedule and tell people by email, Slack, Teams, webhook and other ways, with your own text. History of all evaluations, run as a service principal |
| Settings | 13 pages: appearance, users, groups, service principals, security, warehouses, packages, base environments for Python, tokens, Git, notification destinations, usage policies, previews. Act as a role |
| SQL behind it | About 400 SQL functions and the statements for tables, views, Delta history, grants, tags and policies run in the browser, with the error messages of the real product |

## For developers

- Plain HTML, CSS and JavaScript with no build step. `js/core.js` is the router and forms, `js/data.js` the sample data, `js/orca.js` the frame, `js/orca-search.js` the search page, `js/xlsx-lite.js` the Excel reader, `js/bdc-*.js` the cockpit, `js/me-*.js` SAP for Me, `js/dbx-*.js` SAP Databricks (`dbx-core.js` the frame, `dbx-ui.js` its controls, `dbx-sql*.js` the SQL engine, `dbx-uc.js` Unity Catalog, `dbx-gen.js` the sample data, `dbx-nb*.js` notebooks, `dbx-df*.js` Spark DataFrames, `dbx-job*.js` jobs, `dbx-git*.js` Git, `dbx-grep.js` the search across files, `gitsite.js` the dummy Git website, `dbx-sh.js` the Linux shell).
- Python in notebooks is [Pyodide](https://pyodide.org) (MPL-2.0), loaded from the jsDelivr CDN at the first Python cell. It runs in a web worker (`js/dbx-pyw.js`). `py/` holds our own small stand-ins for `pyspark`, `delta`, `dbutils` and `IPython`; they send their work to the SQL engine of the page. `sw.js` lets Python wait for the page. Packages for `%pip` come from the Python Package Index.
- MLflow is the real library: `vendor/py-mlflow.zip` has `mlflow-skinny` with what it needs, `vendor/py-dbsdk.zip` the Databricks SDK (both Apache-2.0). `tools/pylibs/build.py` makes them from the packages of the Python Package Index. They are loaded when a cell imports them. `py/_mlf.py` connects them with the page: their requests to the workspace are answered by `js/dbx-api*.js`, and the telemetry of MLflow is off. `js/dbx-ml*.js` has the experiments and models. `js/dbx-srv*.js` has the serving endpoints: a second, hidden Python session (`py/_srv.py`) loads their models and answers the requests with the scoring server of MLflow. `js/dbx-aifn.js` has the AI functions of SQL. `js/dbx-feat.js` has the feature tables and online stores, `py/fe` is an own version of the Feature Engineering client.
- `vendor/ui5.js` is a bundle of SAP's open-source UI5 Web Components (Apache-2.0). Rebuild it with `npm ci && npm run build` in `tools/ui5`.
- `vendor/term.js` holds the terminal [xterm.js](https://xtermjs.org) and the key maps of vim and emacs for CodeMirror (all MIT licence). `js/dbx-tty.js` is the screen of the web terminal, `js/dbx-sh.js` the shell, `js/dbx-cli.js` the `databricks` command and `js/dbx-api*.js` the REST API behind it.
- The sample runs of jobs show outputs that were recorded from real runs in MyBDC: `js/dbx-job-out.js` (loaded when somebody opens such a run) and `js/dbx-job-stm.js` (their statements). `js/yaml-lite.js` reads and writes YAML.
- Run `node tools/stamp.js` before every commit. It writes a fingerprint of each file into the addresses in `index.html`, so that browsers do not mix old and new files after an update.
- `js/dbx-icons.js` has icons of Lucide (ISC licence).
- Tests: `node tests/flows.js [name filter]` clicks through the screens (needs Playwright), `node tests/sql.js` checks the SQL engine `node tests/git.js` the git command and `node tests/llm.js` the built-in language model (these need only Node), `node tests/cli.js` the `databricks` command and the shell (needs Playwright), `node tests/py.js` runs notebooks with Python (needs Playwright and the internet).
- `vendor/LICENSES.txt` has the licences of all bundled open-source software.
- What is guessed because no public source shows it: [GUESSES.md](GUESSES.md).
