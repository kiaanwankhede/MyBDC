/* What Genie Code knows about working with SAP Databricks (own wording, the steps are those of the screens in MyBDC). Loaded with the first question.
   One subject: "# key | sources | page to open:label | words", then the title, then the answer in Markdown.
   Sources: s:<page> = guide of SAP Databricks, a:<page> = general product documentation. */
'use strict';
(GC => {
  GC.DOC = `
# nb-new | a:notebooks/notebooks-manage, s:notebooks | workspace:Open the workspace browser | create make new add start blank notebook
Create a notebook
There are several ways to create a notebook:
1. **Side menu**: click **+ New** and choose **Notebook**. It opens at once and is kept in your *Drafts* folder until you give it a name.
2. **Workspace browser**: open a folder, click **Create** and choose **Notebook**. The notebook is saved in this folder.
3. **Editor**: click **+** next to the open tabs.

A new notebook uses the language you used last and connects to **Serverless** with the first cell you run. You can also ask me, for example: *Create a notebook that loads @cost_plan*.
# nb-run | a:notebooks/run-notebook, s:notebooks | | run execute cell cells all notebook interrupt stop shortcut
Run a notebook or a cell
- **One cell**: click the run button of the cell or press **Shift+Enter** (goes to the next cell) or **Ctrl+Enter** (stays in the cell).
- **Everything**: click **Run all**. The run stops at the first error.
- **A part**: the menu next to the run button has *Run all above*, *Run all below* and *Run selected text*.
- **Stop**: click **Interrupt**. Variables stay in memory. *Run > Clear state and run all* starts with an empty session.
# nb-cell | a:notebooks/notebooks-code, s:notebooks | | cell cells add insert new create delete remove move split merge order text title below above
Add, move and delete the cells of a notebook
- **Add**: move the mouse between two cells and click **+ Code**, **+ Text** or **Genie Code**. Keys: press **Esc**, then **A** for a cell above or **B** for a cell below.
- **Move**: choose the cell and press **Ctrl+Alt+↑** or **Ctrl+Alt+↓**. The menu of the cell has copy, cut and paste.
- **Merge or split**: **Shift+M** merges a cell with the next one, the menu of the cell splits it at the cursor.
- **Delete**: click the bin at the cell, or press **Esc** and then **D** twice. **Ctrl+Z** brings it back.

**Keyboard shortcuts** in the *Help* menu lists all keys. You can also ask me: *Add a cell that shows the first 10 rows of @trips*.
# nb-lang | a:notebooks/notebooks-code, s:notebooks | | language languages mix sql python markdown magic command cell %sql %python %md change default
Use several languages in one notebook
Every notebook has a default language. In a single cell you can use another one:
- Choose the language at the top right of the cell, or start the cell with \`%sql\`, \`%python\` or \`%md\`.
- The result of a SQL cell is available in Python as \`_sqldf\`. Give it an own name with \`%sql --name my_result\`.
- *Edit > Change default cell language...* changes the whole notebook.

SAP Databricks supports **Python and SQL**; Scala and R need classic compute, which is not part of it.
# nb-import | a:notebooks/notebook-export-import | workspace:Open the workspace browser | import upload export download ipynb notebook jupyter html source file
Import and export notebooks
**Import**: open a folder in the workspace browser, click the kebab menu and choose **Import...**. Drop an \`.ipynb\`, \`.py\`, \`.sql\`, \`.html\` or \`.zip\` file, or enter its URL.

**Export**: in the notebook choose *File > Export...* and pick a format:
- **Jupyter (.ipynb)** with or without results
- **Source** as \`.py\` or \`.sql\`
- **HTML** with the results, good for sharing
# nb-lib | a:compute/serverless/dependencies, s:notebooks | | install library libraries package packages pip dependency dependencies module environment requirements version import
Install Python libraries
For **one session**, use a cell at the top of the notebook:
\`\`\`python
%pip install mlflow==3.8.1
%restart_python
\`\`\`
For **every run of the notebook**:
1. Open the **Environment** pane in the bar on the right.
2. Click **Add dependency** and enter a package (as in \`requirements.txt\`), a file of the workspace or a volume.
3. Click **Apply**. Jobs that run the notebook use the same environment.

The pane also shows the **environment version** (it sets the Python version and the packages that are always there) and the memory of the session.
# nb-schedule | s:schedule-notebook, a:notebooks/schedule-notebook-jobs | jobs:Open Jobs & Pipelines | schedule notebook regularly daily every day cron automatic run
Schedule a notebook
1. Open the notebook and click **Schedule** at the top right.
2. Choose *Simple* (every day at a time) or *Advanced* (with a cron expression) and the time zone.
3. Under *More options* add parameters and e-mail addresses for the result.
4. Click **Create**.

This creates a **job** with one notebook task. You find its runs under **Jobs & Pipelines**. The job runs with your permissions, also when the notebook is closed.
# nb-share | a:notebooks/notebooks-collaborate, s:security__auth__access-control | | share notebook permission permissions colleague together comment comments collaborate access give
Share a notebook and comment on it
1. Click **Share** at the top right of the notebook.
2. Add a user or a group and choose **Can View**, **Can Run**, **Can Edit** or **Can Manage**.
3. Click **Add**. *Copy link* copies the address.

People with *Can Run* or more can add **comments**: select code in a cell and click the comment icon. Access to the notebook does not give access to the data in it: everybody needs own privileges in Unity Catalog.
# nb-history | a:notebooks/notebook-version-history | | version history versions restore old older undo change notebook
Go back to an older version of a notebook
1. Click the **clock icon** (Version history) in the bar on the right of the notebook.
2. Click a version to see what has changed since then.
3. **Save version** gives the current version a name, **Restore this version** brings an old one back.

Notebooks are saved while you type, so there is nothing to save yourself. For real branches and reviews put the notebook in a **Git folder**.
# nb-widget | a:notebooks/widgets, a:jobs/job-parameters | | widget widgets parameter parameters input dropdown notebook variable
Add parameters to a notebook
**With the mouse**: *Edit > Add parameter*. Give it a name, a type (text, dropdown, combobox, multiselect or date) and a default value.

**With code**:
\`\`\`python
dbutils.widgets.dropdown("currency", "EUR", ["EUR", "USD", "GBP"])
currency = dbutils.widgets.get("currency")
\`\`\`
In SQL cells use the value as \`:currency\`. When a job runs the notebook, its **parameters** with the same name replace the default values.
# nb-chart | a:visualizations, a:visualizations/visualization-types | | chart charts visualization visualisation plot graph diagram bar line pie notebook table result
Create a chart from a result
1. Run a cell that shows a table, for example with \`display(df)\` or a SQL statement.
2. Click **+** next to the tab *Table* above the result and choose **Visualization**.
3. Pick the chart type, the columns for the axes and a grouping, then click **Save**.

**Data profile** in the same menu gives statistics for every column. The chart stays with the cell and is drawn again after each run. It works the same way in the SQL editor.
# nb-debug | a:notebooks/debugger | | debug debugger breakpoint step variable error python
Debug Python code
1. Click left of a line number in a Python cell to set a **breakpoint**.
2. Choose **Debug cell** in the menu of the run button.
3. Step through the code with the buttons above the cell. The **Debug console** at the bottom evaluates expressions, the pane **Variables** shows the values.

When a cell fails, \`%debug\` or the button **Debug** below the error looks at the place where it happened.
# nb-wf | a:notebooks/notebook-workflows, a:notebooks/share-code | | run another notebook call include module import share code function reuse %run dbutils.notebook.run
Reuse code from another notebook or file
- \`%run ./Helpers\` runs another notebook in the same session, so its functions and variables are available.
- \`dbutils.notebook.run("Load", 600, {"year": "2026"})\` runs a notebook as an own run and gives back the text of \`dbutils.notebook.exit(...)\`.
- **Python files**: put functions into a \`.py\` file next to the notebook and use \`from helpers import clean\`. \`%autoreload 2\` loads changes by itself.
# nb-space | a:notebooks/spaces | editor:Open the editor | space spaces organize organise tabs project group work
Organize your work in spaces
A **space** keeps the open tabs of one project together.
1. Open the editor and click the name at the left of the tab bar.
2. Choose **New space**, give it a name, a color and a folder.
3. Switch between spaces with the same menu. New notebooks and files are saved in the folder of the space.
# nb-term | a:compute/web-terminal | workspace:Open the workspace | terminal shell bash command line cli databricks sh
Use the web terminal
Open the **Terminal** icon in the bar on the right of a notebook, or open it as an own page. You get a shell on serverless compute with \`python\`, \`git\` and the \`databricks\` command, which is signed in already:
\`\`\`sh
databricks jobs list
databricks fs ls dbfs:/Volumes/bestrun_ml/default/files
\`\`\`
In a notebook, \`%sh\` runs single shell commands.
# nb-serverless | a:compute/serverless/limitations, s:notebooks | sql/warehouses:Open SQL Warehouses | serverless compute cluster clusters limit limits limitation rdd sparkcontext cache memory gpu
Compute in SAP Databricks
SAP Databricks has only **serverless** compute, so there are no clusters to set up:
- **Serverless** for notebooks and jobs. It starts within seconds; choose 16 or 32 GB memory in the *Environment* pane.
- **Serverless SQL warehouses** for the SQL editor, alerts and BI tools.

What is different from classic Spark: no RDD functions and no \`sparkContext\`, no global temporary views, streams only with the triggers \`availableNow\` and \`once\`, and no Scala or R.
# file-new | a:notebooks/share-code | workspace:Open the workspace browser | create file files python module py md edit workspace
Work with files in the workspace
1. Open a folder in the workspace browser, click **Create** and choose **File**.
2. Give it a name with an ending, for example \`helpers.py\` or \`notes.md\`.
3. Edit it. Python and SQL files have a **Run** button, Markdown files show a preview.

Notebooks read files next to them with normal Python code, for example \`open("config.yaml")\`.
# git | a:repos/git-operations-with-repos, a:repos/repos-setup | workspace:Open the workspace browser | git folder repo repository clone branch commit push pull github version control
Work with a Git folder
1. In the workspace browser click **Create** and choose **Git folder**. Enter the URL of the repository.
2. Click the **branch name** next to the title of a notebook to open the Git dialog.
3. Create a branch, look at the changes, write a message and click **Commit & Push**. **Pull** gets the changes of others, *Merge* and *Rebase* are in the kebab menu.

For private repositories add your Git account under *Settings > Linked accounts*.
# secret | a:security/secrets/unity-catalog-secrets, a:security/secrets | explore:Open the catalog | secret secrets create password token key scope credential hide store vault
Keep passwords out of notebooks
Store them as **secrets**. A secret of Unity Catalog belongs to a schema, like a table:
1. Open the schema in the catalog, click **Create** and choose **Secret**. Enter a name, the value and, if you like, the date on which it expires.
2. On the tab **Permissions** give **READ SECRET** to the people and jobs that need the value. They also need *USE CATALOG* and *USE SCHEMA*.
3. Read it in a notebook:
\`\`\`python
token = dbutils.secrets.get(catalog="bestrun_ml", schema="cash_flow", key="fx_api_key")
\`\`\`
- The value never appears in results: it is shown as \`[REDACTED]\`.
- A Python function can use a secret that its callers cannot read: name it in the clause **SECRETS** of the function.
- A connection takes a secret in place of a token: \`{{secrets/bestrun_ml.cash_flow.fx_api_key}}\`.
- The older **secret scopes** of a workspace still work, for example \`dbutils.secrets.get(scope="sap-connections", key="s4-password")\`. The \`databricks secrets\` command creates them, and environment variables of serving endpoints use them.
# upload | a:volumes/volume-files, a:ingestion/create-or-modify-table, s:database-objects | add:Open Add data | upload file files csv excel json parquet import data load table volume
Upload a file
**As a table**:
1. Click **+ New** and choose **Add or upload data**, then **Create or modify table**.
2. Drop a CSV, TSV, JSON, Avro, Parquet, Excel or text file.
3. Choose catalog, schema and name, check the types of the columns and click **Create table**.

**As a file**: open a **volume** in the Catalog and click **Upload to this volume**. In code its path is \`/Volumes/<catalog>/<schema>/<volume>/<file>\`.
# readfile | a:volumes/volume-files, s:database-objects | | read csv json file files volume pandas spark load path code
Read a file from a volume
\`\`\`python
df = spark.read.csv("/Volumes/bestrun_ml/default/files/fx_rates.csv", header=True, inferSchema=True)
display(df)
\`\`\`
In SQL the function \`read_files\` finds the format and the columns by itself:
\`\`\`sql
SELECT * FROM read_files('/Volumes/bestrun_ml/default/files/fx_rates.csv', format => 'csv', header => true)
\`\`\`
pandas reads the same path: \`pd.read_csv("/Volumes/...")\`. You need **READ VOLUME** on the volume.
# sql-new | s:sql, a:sql/user/sql-editor, s:manage-query | sql/editor:Open the SQL editor | create query write run sql editor save statement
Write and run a query
1. Open **SQL Editor** in the side menu and click **+** for a new query.
2. Choose the SQL warehouse at the top right, and the catalog and schema for names without a path.
3. Write the statement and press **Ctrl+Enter**. With selected text only this part runs.
4. Click **Save**, give it a name and choose a folder.

Below the result you can add visualizations, filters and parameters. The kebab menu has *Version history*, *Format SQL* and *Add schedule...*.
# sql-param | a:sql/user/queries/query-parameters, s:sql | sql/editor:Open the SQL editor | parameter parameters query filter value :name marker date range dropdown
Use parameters in a query
Write a name with a colon in the statement:
\`\`\`sql
SELECT * FROM bestrun_finance.planning.cost_plan WHERE plan_month >= :start_date
\`\`\`
A field for the value appears above the result. Its **gear icon** sets the type (text, number, date, date range), a list of allowed values or a query that delivers them. Values are never pasted into the text of the statement, so quotes are not needed.
# sql-schedule | s:schedule-query, a:sql/user/queries/schedule-query | sql/queries:Open Queries | schedule query refresh regularly daily email
Schedule a query
1. Open the saved query and click **Schedule** (or *Add schedule...* in the kebab menu).
2. Choose the interval and the time zone. *Show cron syntax* takes an expression.
3. Under *More options* add subscribers and the warehouse that runs it.
4. Click **Create**.

The query runs with your permissions. To be told only when a value is unusual, use an **alert** instead.
# alert | a:sql/user/alerts, s:sql | sql/alerts:Open Alerts | alert alerts notify notification email when value threshold condition monitor
Create an alert
1. Open **Alerts** and click **Create alert**.
2. Write a query that returns the value to watch, and run it.
3. Set the condition, for example *Sum of amount > 10000*, and click **Test condition**.
4. Add the people or notification destinations who get a message.
5. Set the schedule and click **View alert** to save it.

An alert is *OK*, *Triggered* or *Error*. The message is sent when the state changes, or each time if you choose so.
# wh-new | a:compute/sql-warehouse/create, a:compute/sql-warehouse/warehouse-behavior, s:sql | sql/warehouses:Open SQL Warehouses | create sql warehouse warehouses size scale start stop auto cost slow queue
Create and size a SQL warehouse
1. Open **SQL Warehouses** and click **Create SQL warehouse**.
2. Enter a name and a **size**. A larger size makes single queries faster.
3. Set **Scaling** to more clusters if many people work at the same time.
4. Set **Auto stop** to a few minutes, so that an idle warehouse costs nothing.
5. Click **Create** and give others *Can use* under **Permissions**.

If queries wait in the queue, raise the maximum number of clusters. If single queries are slow, look at their query profile first.
# profile | a:sql/user/queries/query-profile, a:sql/user/queries/query-history | sql/history:Open Query History | query history profile slow performance why long operator plan duration faster
Find out why a query is slow
1. Open **Query History** and click the query. You see the time for waiting, optimizing and running.
2. Click **See query profile**. The graph shows time, rows and memory for every operator.
3. Typical reasons: a filter that does not reduce the files read, a join that multiplies rows, or \`SELECT *\` on a wide table.

I can help as well: open the query and use \`/optimize\`.
# find-data | s:catalog-explorer, s:database-objects | explore:Open the Catalog | find search table tables data where catalog explorer browse look
Find data
- **Search** at the top (Ctrl+P) finds tables, notebooks, queries and more. Filters such as \`type:table owner:me\` narrow it down.
- **Catalog** shows all catalogs, schemas and tables that you may see. Every table has columns, sample data, lineage and insights.
- **Ask me**: \`/findTables suppliers with bank data\`, or just ask your question and I look for the right table.

SAP data products that were shared with this workspace are catalogs under *OpenSharing received*. The catalog \`samples\` has data for practice.
# cat-new | a:catalogs/create-catalog, a:schemas/create-schema, s:database-objects | explore:Open the Catalog | create catalog schema database new
Create a catalog or a schema
**Schema**: open the catalog and click **Create schema**, enter the name and click **Create**. In SQL: \`CREATE SCHEMA bestrun_ml.sales\`.

**Catalog**: open **Catalog**, click **+** and choose **Create a catalog**. You need the privilege *CREATE CATALOG* on the metastore. Your workspace has its own catalog already, in which you can work at once.

The names have three parts: \`catalog.schema.table\`.
# tbl-new | a:tables/managed, s:database-objects, a:ingestion/create-or-modify-table | explore:Open the Catalog | create table new define columns managed delta select as ctas
Create a table
With a statement:
\`\`\`sql
CREATE TABLE bestrun_ml.default.targets (region STRING, target DECIMAL(15,2), valid_from DATE);
\`\`\`
From a query:
\`\`\`sql
CREATE TABLE bestrun_ml.default.top_customers AS SELECT ...
\`\`\`
From Python: \`df.write.mode("overwrite").saveAsTable("bestrun_ml.default.targets")\`. From a file: **+ New > Add or upload data**.

Tables are **managed Delta tables** by default. You need *USE CATALOG*, *USE SCHEMA* and *CREATE TABLE*.
# grant | a:data-governance/unity-catalog/manage-privileges, s:data-governance, s:security__auth__access-control | explore:Open the Catalog | grant permission permissions privilege privileges access select give allow table schema catalog user group unity
Give somebody access to data
1. Open the catalog, schema or table in the **Catalog** and go to the tab **Permissions**.
2. Click **Grant**, choose users or groups and the privileges.
3. Click **Confirm**.

In SQL:
\`\`\`sql
GRANT USE CATALOG ON CATALOG bestrun_ml TO \`finance-analysts\`;
GRANT USE SCHEMA, SELECT ON SCHEMA bestrun_ml.default TO \`finance-analysts\`;
\`\`\`
Privileges are inherited: SELECT on a schema is valid for all its tables, also for new ones. To read a table a user needs **USE CATALOG**, **USE SCHEMA** and **SELECT**.
# mask | a:data-governance/unity-catalog/filters-and-masks, a:data-governance/unity-catalog/abac/policies, s:data-governance | explore:Open the Catalog | row filter column mask hide sensitive personal data policy abac restrict security
Hide rows or columns from some users
**For one table**: open it in the Catalog. In the column list choose *Column masking rule*, or set a *Row filter* on the overview. Both use a SQL function:
\`\`\`sql
CREATE FUNCTION bestrun_ml.default.mask_mail(m STRING) RETURN
  CASE WHEN is_account_group_member('hr-admins') THEN m ELSE '***' END;
ALTER TABLE bestrun_ml.procurement.supplier_contacts ALTER COLUMN email SET MASK bestrun_ml.default.mask_mail;
\`\`\`
**For many tables**: create a **policy** on a schema or a catalog (tab *Policies*). It applies to all columns with a governed tag, for example \`pii = email\`.
# tags | s:data-governance, a:data-governance/unity-catalog/abac/policies | explore/tags:Open Governed Tags | tag tags governed certification certified deprecated label classify
Use tags
- **Any tag**: open an object in the Catalog and click the pencil next to *Tags*. In SQL: \`ALTER TABLE t SET TAGS ('domain' = 'finance')\`.
- **Governed tags** have fixed values and rules for who may assign them. Create them under *Catalog > Govern > Governed Tags*.
- **Certification**: *Assign certification* marks a table as *Certified* or *Deprecated*. The search ranks certified tables higher.

Policies can use governed tags to mask columns or filter rows.
# domains | a:uc-semantics/domains, a:discover/discover-page | discover:Open Discover | domain domains subdomain discover business area group organize assets curate curator section
Group assets by business area
1. Open **Discover** and choose **Create domain**. You need the permission *MANAGE DISCOVER*, admins have it.
2. Choose an icon, a name and a short subtitle. The domain stands on a governed tag with the same name.
3. Open the domain and click **Add to domain**. An asset gets the tag, and everything in a tagged schema or catalog belongs to the domain too.
4. A new domain is a draft. **Edit > Edit sections**, then **Publish** shows it to everybody.

A subdomain has the tag \`Finance/Invoices\`: the tag of its parent, a slash and its own name, up to five levels.
# lineage | s:data-lineage, s:catalog-explorer | explore:Open the Catalog | lineage upstream downstream dependency dependencies where come from uses impact
See where data comes from and who uses it
1. Open the table in the **Catalog** and go to the tab **Lineage**.
2. Choose *Upstream* or *Downstream*. The list also has notebooks, jobs, queries, models and dashboards.
3. **See Lineage Graph** draws the tables with their columns. Click a column to follow it.

Lineage is recorded when statements run; it covers one year. Ask me on the page of a table: \`/getTableLineages\`.
# insights | a:discover/table-insights, s:catalog-explorer | explore:Open the Catalog | insight insights popularity popular who uses frequent queries users often
See who uses a table
Open the table in the **Catalog** and go to the tab **Insights**. It shows frequent queries, users, notebooks and tables that are often joined, for the last 30 days. **Popularity** in the overview compares it with other tables.

On the page of a table you can also ask me with \`/getTableInsights\` or *Who queries this table most often?*
# history | a:tables/history, s:database-objects | | time travel version history restore old older undo delete rows delta undrop dropped get back
Restore an older version of a table
Every change of a Delta table is a new version:
\`\`\`sql
DESCRIBE HISTORY bestrun_ml.default.targets;
SELECT * FROM bestrun_ml.default.targets VERSION AS OF 3;
RESTORE TABLE bestrun_ml.default.targets TO VERSION AS OF 3;
\`\`\`
The tab **History** of the table shows the same list. A **dropped** managed table comes back with \`UNDROP TABLE\` within its recovery period (7 days by default).
# quality | s:data-profiling, s:create-lakehouse-monitor | explore:Open the Catalog | data quality monitor profiling profile drift statistics anomaly
Monitor the quality of a table
1. Open the table in the **Catalog** and go to the tab **Quality**.
2. Click **Get started** and choose the type: *Snapshot*, *Time series* or *Inference* for the logs of a model.
3. Set a schedule and, if you like, own metrics.

Each refresh writes two tables: one with statistics per column (*profile metrics*) and one with changes over time (*drift metrics*). Alerts can watch them.
# keys | a:tables/constraints, a:catalog-explorer/entity-relationship-diagram | explore:Open the Catalog | primary key foreign key constraint constraints relationship not null check entity diagram
Add primary and foreign keys
\`\`\`sql
ALTER TABLE bestrun_ml.default.targets ALTER COLUMN region SET NOT NULL;
ALTER TABLE bestrun_ml.default.targets ADD CONSTRAINT targets_pk PRIMARY KEY (region);
\`\`\`
- Primary and foreign keys are **information only**: they help the optimizer and me to join tables, but they are not checked.
- \`NOT NULL\` and \`CHECK\` constraints are checked for every new row.
- **View relationships** on the page of a table draws the tables that are connected.
# describe | s:catalog-explorer | explore:Open the Catalog | description comment comments document table column generate ai suggested
Document tables and columns
Open the table in the **Catalog**:
- The box **AI suggested description** has a text for the table. Click **Accept** or **Edit**.
- **AI generate** above the column list writes comments for the columns.
- In SQL: \`COMMENT ON TABLE t IS '...'\` and \`ALTER TABLE t ALTER COLUMN c COMMENT '...'\`.

Good comments help the search and they help me to find the right columns.
# cluster | a:tables/clustering | | liquid clustering optimize partition performance table faster layout zorder
Make a large table faster
Use **liquid clustering** on the columns that you filter by most:
\`\`\`sql
ALTER TABLE bestrun_ml.default.targets CLUSTER BY (region);
OPTIMIZE bestrun_ml.default.targets;
\`\`\`
\`CLUSTER BY AUTO\` lets the platform choose the columns. Partitions are only worth it for tables above one terabyte. **Predictive optimization** runs OPTIMIZE and VACUUM on managed tables by itself.
# merge | a:delta/merge | | merge upsert update insert table changes delta statement write
Merge changes: update and insert in one step
\`\`\`sql
MERGE INTO bestrun_ml.default.targets AS t
USING new_targets AS s ON t.region = s.region
WHEN MATCHED THEN UPDATE SET *
WHEN NOT MATCHED THEN INSERT *
\`\`\`
Every row of the source may match only one row of the target. The result shows how many rows were updated and inserted.
# mv | a:views/materialized, s:database-objects | jobs:Open Jobs & Pipelines | materialized view views streaming table refresh schedule view
Keep a result up to date with a materialized view
\`\`\`sql
CREATE MATERIALIZED VIEW bestrun_ml.default.plan_by_month
SCHEDULE EVERY 1 DAY
AS SELECT plan_month, sum(amount) AS amount FROM bestrun_finance.planning.cost_plan GROUP BY ALL;
\`\`\`
- A **view** is calculated with every query, a **materialized view** is stored and refreshed.
- \`REFRESH MATERIALIZED VIEW ...\` starts a refresh by hand. The refreshes are listed under **Jobs & Pipelines**.
- A **streaming table** adds only new rows, for example from files in a volume.
# share | s:share-data, a:delta-sharing/create-share | explore/sharing:Open OpenSharing | share sharing opensharing delta recipient external organization provider another other company partner
Share data with others
**In your organization**: give privileges in the Catalog, no copy is needed.

**With another system or company**:
1. Open *Catalog > OpenSharing* and click **Share data**.
2. Create a share, add tables, views, volumes or models.
3. Choose or create a **recipient** and grant the share.

To send results back to SAP Business Data Cloud, share them with the recipient \`sap-business-data-cloud\` and publish them as a data product.
# bdc-in | s:share-data, s:read-share | explore:Open the Catalog | sap data product products business data cloud s/4hana bring get use mount
Use SAP data products
1. In the cockpit of SAP Business Data Cloud, open a data product and share it with this workspace.
2. In SAP Databricks it appears under *OpenSharing* as shared with you. Click **Mount to catalog**.
3. The tables are now in a read-only catalog, for example \`cashflow_share\`, and can be used like all others.

Nothing is copied: the data stays in SAP and is always up to date.
# bdc-out | s:publish-data-bdc | explore/sharing:Open OpenSharing | publish data product products back business cloud bdc sdk csn ord own result sap unpublish
Publish an own data product to SAP Business Data Cloud
The quickest way is to ask me: *Publish @table as a data product*. I write a notebook with all steps and run it. By hand:
1. Write the result to a table and add it to a **share**.
2. Grant the share to the recipient \`sap-business-data-cloud\`.
3. In a notebook install SAP's SDK with \`%pip install sap-bdc-connect-sdk\`. \`create_or_update_share\` sends the title and the descriptions, \`create_or_update_share_csn\` sends the columns with their labels (CSN).
4. \`publish_data_product\` puts it into the catalog of SAP Business Data Cloud, \`delete_share\` takes it back.

- Every table needs a **key**: a primary key in Unity Catalog, or a column with \`"key": True\` in the CSN.
- Create a new \`BdcConnectClient\` for each call, because one client makes one request.
- The notebook *Publish Data Product* in the folder *Project_Artifacts* is a complete example.
# bdc-use | s:publish-data-bdc | #/bdc/catalog?c=dp:Open the catalog of SAP Business Data Cloud | datasphere analytics cloud consume use published own data product other another system request cart install agreement sap business
Use a data product in SAP Datasphere or in another system
This happens in the cockpit of SAP Business Data Cloud, not in SAP Databricks:
1. Open **Catalog & Marketplace > Search** and choose the data product. A new one is visible shortly after it was published.
2. Click **Add to Cart** and choose the target system, for example SAP Datasphere. Then open the cart and click **Proceed**.
3. Choose the space, write why you need the data and send the request.
4. An administrator approves it under **Governance > Access Management**.
5. Under **Data Product Access** open the agreement and click **Install Data Product**. The tables are in the space after a short time.

The data stays in Unity Catalog. SAP Datasphere reads the current rows through the share.
# extern | s:external-data, s:external-locations | explore/external:Open External data | external location s3 azure storage bucket credential connect cloud data source
Connect cloud storage
1. Open *Catalog > External data > Credentials* and create a **credential** with a role of your cloud account.
2. Create an **external location**: a path such as \`s3://bucket/folder\` with this credential. *Test connection* checks it.
3. Read files with \`read_files('s3://...')\` or create external tables and volumes there.

You need *CREATE EXTERNAL LOCATION* on the metastore, and somebody has to allow the access in the cloud account.
# job-new | a:jobs/jobs-quickstart, a:jobs/configure-task | jobs:Open Jobs & Pipelines | create job workflow task tasks pipeline automate orchestrate several steps
Create a job
1. Open **Jobs & Pipelines** and click **Create job**.
2. Choose the type of the first task: notebook, Python file, SQL query, alert, *Run job*, *If/else* or *For each*.
3. Add more tasks with **Add task** and set *Depends on*, so they run in order or in parallel.
4. Under *Schedules & Triggers* set when it runs, under *Job notifications* who is told.
5. Click **Run now** to test it.
# job-trigger | a:jobs/triggers | jobs:Open Jobs & Pipelines | trigger triggers schedule file arrival table update continuous when job start cron
Start a job automatically
Open the job and click **Add trigger** on the right:
- **Scheduled**: at a time, or with a cron expression
- **Table update**: when one or all of the given tables get new data
- **File arrival**: when new files appear in a volume or an external location
- **Model update**: when a model gets a new version or alias
- **Continuous**: always one active run

**Pause** stops the trigger without deleting it.
# job-param | a:jobs/job-parameters, a:jobs/task-values | jobs:Open Jobs & Pipelines | job parameters parameter task values pass between dynamic reference
Pass values to and between tasks
- **Job parameters** (right side of the job page) go to all tasks. A notebook reads them with \`dbutils.widgets.get("name")\`.
- **Dynamic values** such as \`{{job.run_id}}\` or \`{{job.start_time.iso_date}}\` are filled in when the job runs.
- **Task values** hand a result on:
\`\`\`python
dbutils.jobs.taskValues.set(key="rows", value=128)
dbutils.jobs.taskValues.get(taskKey="load", key="rows")
\`\`\`
In fields write \`{{tasks.load.values.rows}}\`.
# job-fail | a:jobs/repair-job-failures, a:jobs/monitor | jobs/runs:Open the runs | failed failure error repair rerun retry job run why diagnose
Repair a failed job run
1. Open **Jobs & Pipelines > Runs** and click the failed run. The red task shows the error.
2. Click the task to see its output, then fix the notebook or the query.
3. Go back to the run and click **Repair run**. Only the failed tasks and those after them run again.

Set **Retries** in the task for errors that go away by themselves. On the page of a failed task, **Diagnose error** opens this chat with the error.
# job-notify | a:jobs/notifications, a:admin/workspace-settings/notification-destinations | jobs:Open Jobs & Pipelines | notification notifications email slack teams webhook job failure success tell
Get a message when a job fails
1. Open the job and click **Edit notifications** on the right.
2. Click **Add notification**, choose *Email address* or a destination, and tick *Failure* (or *Start*, *Success*, *Duration warning*).
3. Click **Save**.

An administrator adds Slack, Microsoft Teams, PagerDuty and webhooks under *Settings > Notifications*. A single task can have own notifications too.
# job-flow | a:jobs/control-flow | jobs:Open Jobs & Pipelines | condition if else for each loop run depends branch parallel job
Conditions and loops in a job
- **Run if** of a task decides what happens when an earlier task failed, for example *At least one succeeded* or *All done*.
- An **If/else** task compares two values, such as \`{{tasks.check.values.rows}} > 0\`, and continues on one of two paths.
- A **For each** task runs another task once for every element of a list, several at the same time if you raise *Concurrency*.
# mlflow | a:mlflow/tracking, a:mlflow/experiments, s:machine-learning | ml/experiments:Open Experiments | mlflow track experiment run log metric parameter autolog training
Track a training with MLflow
\`\`\`python
import mlflow
mlflow.autolog()

with mlflow.start_run(run_name="baseline"):
    model.fit(X_train, y_train)
    mlflow.log_metric("test_mae", mae)
\`\`\`
- Every notebook has its own experiment. \`mlflow.set_experiment("/Users/me/forecast")\` uses another one.
- The **flask icon** in the bar on the right of the notebook lists the runs.
- In **Experiments** select several runs and click **Compare** to see their metrics and parameters side by side.
# register | a:machine-learning/manage-model-lifecycle, s:machine-learning | ml/models:Open Models | register model unity catalog version alias champion registry
Register a model in Unity Catalog
**In code**:
\`\`\`python
mlflow.set_registry_uri("databricks-uc")
mlflow.register_model(f"runs:/{run_id}/model", "bestrun_ml.default.cash_flow")
\`\`\`
**On screen**: open the run, go to the logged model and click **Register model**.

Each registration makes a new version. Give a version the alias *champion* and load it with \`models:/bestrun_ml.default.cash_flow@champion\`, so that the code does not change with a new version. The model needs a **signature**.
# serve | a:machine-learning/model-serving/create-manage-serving-endpoints, s:machine-learning | ml/serving:Open Serving | serve serving deploy endpoint model rest api production
Deploy a model
1. Open **Serving** and click **Create serving endpoint**. On the page of a model version use **Serve this model**.
2. Enter a name and choose the model and its version.
3. Choose the size (*Small* has 4 provisioned concurrency) and **Scale to zero**, so that an idle endpoint costs nothing.
4. Click **Create**. The first deployment takes some minutes; *Deployments* shows the logs.

With two served entities you can split the traffic, for example 90% and 10% for a new version.
# query-ep | a:machine-learning/model-serving/score-custom-model-endpoints, a:large-language-models/ai-query | ml/serving:Open Serving | query endpoint call request rest curl python ai_query predict score
Call a serving endpoint
**In SQL**, good for whole tables:
\`\`\`sql
SELECT *, ai_query('cash-flow-forecast', request => named_struct('month', month, 'region', region), returnType => 'DOUBLE') AS forecast
FROM bestrun_ml.default.targets
\`\`\`
**In Python**:
\`\`\`python
from mlflow.deployments import get_deploy_client
get_deploy_client("databricks").predict(endpoint="cash-flow-forecast", inputs={"dataframe_records": [{"month": 1, "region": "DE"}]})
\`\`\`
**Use > Query endpoint** on the page of the endpoint has examples for curl, Python and SQL.
# ep-fail | a:machine-learning/model-serving/model-serving-debug | ml/serving:Open Serving | endpoint failed error deployment build logs not ready serving problem
An endpoint does not get ready
1. Open the endpoint and look at the tab **Deployments**. The *build logs* show missing or conflicting packages, the *service logs* show errors while the model loads.
2. Typical reasons: a package that is missing in the requirements of the logged model, code that is not part of the model (\`code_paths\`), or no access to a table or index.
3. Test the model first: \`mlflow.models.predict(model_uri, input_data=...)\` runs it in the same environment.
4. Log the model again and update the endpoint.
# forecast | s:forecasting | ml/forecast:Open Forecasting | forecast forecasting time series automl predict future prophet arima month
Create a forecast
**Without code**:
1. Open **Experiments** and click **Forecasting**.
2. Choose the table, the time column, the frequency, the horizon and the column to predict.
3. Click **Start training**. AutoML tries Prophet, ARIMA and DeepAR and keeps the best model.

**With one statement**:
\`\`\`sql
SELECT * FROM ai_forecast(
  TABLE(SELECT plan_month, sum(amount) AS amount FROM bestrun_finance.planning.cost_plan GROUP BY plan_month),
  horizon => '2027-06-01', time_col => 'plan_month', value_col => 'amount')
\`\`\`
You can also ask me: *Forecast the cost plan for the next 6 months*.
# feature | a:machine-learning/feature-store/uc/feature-tables-uc, a:machine-learning/feature-store/online-feature-store | ml/features:Open Features | feature features store table engineering online lookup
Work with features
A **feature table** is a table in Unity Catalog with a primary key.
\`\`\`python
from databricks.feature_engineering import FeatureEngineeringClient
fe = FeatureEngineeringClient()
fe.create_table(name="bestrun_ml.default.customer_features", primary_keys=["customer_id"], df=features)
\`\`\`
\`fe.create_training_set\` joins the features to your training data. A model that was logged with \`fe.log_model\` looks them up by itself. An **online store** makes them fast enough for a serving endpoint.
# playground | s:ai-playground, a:large-language-models/ai-playground | ml/playground:Open the Playground | playground chat llm language model prompt compare test tools agent prototype
Try language models in the Playground
1. Open **Playground** and choose a model.
2. Write a system prompt with the gear icon and ask a question. **+** adds a second model, so you can compare the answers.
3. **Tools** gives the model functions of Unity Catalog, search indexes or MCP servers.
4. **Export** writes a notebook with the agent as code, ready to be evaluated and deployed.
# llm-call | a:large-language-models/ai-query, a:machine-learning/foundation-model-apis/supported-models, s:machine-learning | ml/serving:Open Serving | call llm language model api openai client claude gpt llama foundation model python code
Call a language model from code
\`\`\`python
from databricks.sdk import WorkspaceClient
client = WorkspaceClient().serving_endpoints.get_open_ai_client()
r = client.chat.completions.create(
    model="databricks-claude-sonnet-4-5",
    messages=[{"role": "user", "content": "Explain EBITDA in one sentence."}])
print(r.choices[0].message.content)
\`\`\`
In SQL: \`SELECT ai_query('databricks-gpt-oss-20b', 'Explain EBITDA in one sentence.')\`. The models are listed at the top of the page **Serving**; you pay for the tokens you use.
# ai-fn | s:ai-functions, a:large-language-models/ai-functions | sql/editor:Open the SQL editor | ai functions sentiment classify extract summarize translate mask sql text ai_classify ai_extract
Use AI on a column of text
AI functions work in every SQL statement and in notebooks:
\`\`\`sql
SELECT review,
       ai_analyze_sentiment(review) AS mood,
       ai_classify(review, ARRAY('product', 'service', 'price')) AS topic,
       ai_summarize(review, 20) AS summary
FROM samples.bakehouse.media_customer_reviews LIMIT 10
\`\`\`
More functions: \`ai_extract\`, \`ai_translate\`, \`ai_mask\`, \`ai_fix_grammar\`, \`ai_similarity\`, \`ai_forecast\`, \`ai_parse_document\`, and \`ai_query\` for own prompts.
# rag | a:agents/retrieval-augmented-generation, a:ai-search/create-ai-search, s:agents | compute/ai-search:Open AI Search | rag retrieval augmented generation documents search index chatbot knowledge vector embedding
Build a RAG application
1. **Text**: read the documents (\`ai_parse_document\` for PDF files), split them into passages and save them in a table with a key.
2. **Index**: create an **AI Search endpoint** and an index on this table. The vectors are made by a model such as \`databricks-gte-large-en\`.
3. **Retriever**: use the index as a tool of an agent or call it with \`vector_search\`.
4. **Agent**: write it in a notebook (the *Export* of the Playground gives you a start), log it with MLflow.
5. **Evaluate** it with questions and expected facts, then deploy it.

The sample notebook *Policy Search* shows these steps.
# index | a:ai-search/create-ai-search, a:ai-search/query-ai-search | compute/ai-search:Open AI Search | vector search index endpoint similarity embedding hybrid create query sync
Create an AI Search index
1. Open *SQL Warehouses > AI Search* and create an **endpoint**.
2. Open the source table in the Catalog and choose *Create > AI Search index*. The table needs a primary key and the change data feed.
3. Choose the text column and the embedding model, the endpoint and the sync mode (*Triggered* or *Continuous*).
4. Query it:
\`\`\`sql
SELECT * FROM vector_search(index => 'bestrun_ml.policies.policy_index', query_text => 'travel expenses', num_results => 3)
\`\`\`
# agent | s:agents, a:generative-ai/agent-bricks/multi-agent-supervisor | ml/agents:Open Agents | agent agents build create extraction classification supervisor bricks no code
Build an agent
**Without code** on the page **Agents**:
- *Information Extraction* turns documents into fields, *Text Classification* sorts texts into labels.
- *Supervisor Agent* answers questions with several tools: tables, search indexes, functions, endpoints and MCP servers.

**With code**: test a model with tools in the **Playground**, click **Export**, and change the notebook. It logs the agent with MLflow, evaluates it and deploys it to an endpoint. **Traces** show every step of an answer.
# trace | a:mlflow3/genai/tracing, s:agents | ml/experiments:Open Experiments | trace traces tracing observability agent steps log autolog llm
See what an agent does
\`\`\`python
import mlflow
mlflow.openai.autolog()

@mlflow.trace
def answer(question):
    ...
\`\`\`
Every call becomes a **trace** with its steps, inputs, outputs, tokens and times. You find them in the notebook below the cell and in the tab **Traces** of the experiment. There you can filter them, add assessments and use them for an evaluation.
# evaluate | a:mlflow3/genai/eval-monitor, s:agents | ml/experiments:Open Experiments | evaluate evaluation quality judge scorer correctness groundedness agent llm test
Evaluate an AI application
\`\`\`python
from mlflow.genai.scorers import Correctness, RelevanceToQuery, Safety
results = mlflow.genai.evaluate(
    data=[{"inputs": {"question": "Who approves travel?"}, "expectations": {"expected_facts": ["the manager"]}}],
    predict_fn=answer, scorers=[Correctness(), RelevanceToQuery(), Safety()])
\`\`\`
The page **Evaluation runs** of the experiment shows the result for every question and compares two versions. \`Guidelines\` checks own rules in plain language, \`@scorer\` turns any function into a check.
# gateway | a:ai-gateway/create-model-services, s:ai-gateway, a:ai-gateway/usage-tracking | ml/gateway:Open the AI Gateway | gateway model service fallback traffic rate limit guardrail provider external openai anthropic cost
Use the AI Gateway
The **AI Gateway** puts one governed address in front of language models:
1. Open **AI Gateway** and click **Create** for an own model service.
2. Choose one or more models, split the traffic between them and set a fallback.
3. Set limits for requests or tokens, and policies that block or mask content.
4. Call it like every model, with its full name \`catalog.schema.service\`.

The tab **Usage** shows requests, tokens and cost. Own keys of external providers are added as a *provider*.
# mcp | a:generative-ai/mcp, a:ai-gateway/register-mcp-service, a:ai-gateway/govern-mcp-service | ml/gateway/mcps:Open the MCP services | mcp model context protocol server tool tools external connect agent service
Use MCP servers
**MCP** (Model Context Protocol) is a standard for tools that language models can call.
- **Managed servers** are there already: functions of Unity Catalog, AI Search indexes and SQL.
- **External servers** are registered in the **AI Gateway** under *MCPs*: enter the address and how to sign in, then choose the tools.
- Everybody signs in with an own account. Policies decide which tools may run, and which need an approval.

Agents, the Playground and I can use these tools.
# users | s:users, s:groups, s:identity-management, a:admin/users-groups/service-principals | settings/identity:Open Identity and access | user users group groups add service principal admin role entitlement workspace identity
Add users, groups and service principals
1. Click your picture at the top right, then *Settings > Identity and access* (for workspace admins).
2. Choose **Users**, **Groups** or **Service principals** and click **Manage**.
3. Click **Add** and choose somebody of the account, or create a new entry.
4. Set the **entitlements**, for example *Workspace access* or *Databricks SQL access*.

Put people into **groups** and give privileges to the groups. Jobs should run as a **service principal**, so that they do not depend on a person.
# token | a:dev-tools/auth/pat, s:api, s:security__auth | settings/developer:Open Developer settings | token access pat rest api personal oauth authentication connect cli
Get access for the REST API
For tests, use a **personal access token**:
1. Open *Settings > Developer* and click **Manage** next to *Access tokens*.
2. Click **Generate new token**, enter a comment, the lifetime and the scopes.
3. Copy the token. It is shown only once.

For applications use a **service principal** with an OAuth secret: it gets short-lived tokens from \`/oidc/v1/token\`. Notebooks and the web terminal are signed in already.
# cost | s:cost-management, a:admin/system-tables/billing, s:admin__usage__budget-policies | | cost costs price dbu usage billing spend expensive budget money tag consumption
See what the usage costs
The system table \`system.billing.usage\` has every used DBU, \`system.billing.list_prices\` the prices:
\`\`\`sql
SELECT u.usage_date, u.billing_origin_product, sum(u.usage_quantity) AS dbus
FROM system.billing.usage u
WHERE u.usage_date >= current_date() - INTERVAL 30 DAYS
GROUP BY ALL ORDER BY 1
\`\`\`
**Serverless usage policies** (Settings > Compute) add tags such as a cost center to notebooks, jobs and endpoints. Ask me: *What did we spend in the last 30 days?*
# system | a:admin/system-tables, s:audit-log-system-table, s:audit-logs | explore/data/system:Open the catalog system | system tables audit log information schema who did monitor query history
Look at the system tables
The catalog \`system\` has read-only tables about the account:
- \`system.access.audit\`: who did what
- \`system.access.table_lineage\`: which table feeds which
- \`system.billing.usage\`: used DBUs
- \`system.query.history\`: all statements with their times
- \`system.lakeflow.jobs\` and \`job_run_timeline\`: jobs and their runs
- \`system.serving.endpoint_usage\`: requests to endpoints

\`information_schema\` in each catalog describes its tables, columns and privileges. An administrator gives access to the \`system\` schemas.
# preview | a:admin/workspace-settings/manage-previews | settings/advanced:Open the settings | preview previews beta feature enable turn on switch settings
Turn on a preview
1. Click your picture at the top right and choose **Previews**, or open *Settings > Previews*.
2. Search the feature and switch it on. Some previews are for you alone, others for the whole workspace and need an administrator.
3. Load the page again.

A preview can still change and is not meant for important work.
# network | s:network-security, s:security__network__front-end__ip-access-list, s:security__network__serverless-network-security__network-policies | | network ip access list firewall egress policy private security allow block address
Restrict network access
- **IP access lists** say from which addresses people may reach the account console and the workspaces. An account administrator keeps them.
- **Network policies** decide which addresses serverless compute may reach. In *restricted* mode only the listed domains and storage are allowed.

Both are set in the account console. Test a new network policy in *dry run* mode first: blocked requests are only written to the log.
# powerbi | s:partners__bi__power-bi, s:partners__bi__power-bi__desktop | sql/warehouses:Open SQL Warehouses | power bi powerbi tableau excel connect report dashboard tool jdbc odbc
Connect Power BI
1. Open **SQL Warehouses**, click a warehouse and go to **Connection details**.
2. Copy the *Server hostname* and the *HTTP path*.
3. In Power BI Desktop choose *Get data > Azure Databricks* (or *Databricks*), enter both values and sign in.
4. Choose *DirectQuery* for live data or *Import* for a copy.

The user needs *Can use* on the warehouse and *SELECT* on the tables.
# samples | a:discover/databricks-datasets, s:database-objects | explore/data/samples:Open the catalog samples | sample samples example data practice dataset tpch taxi bakehouse
Data for practice
The catalog \`samples\` is there in every workspace and can only be read:
- \`samples.nyctaxi.trips\`: taxi trips in New York
- \`samples.tpch\`: customers, orders and parts of a trading company
- \`samples.bakehouse\`: sales, customers and reviews of a bakery chain

Try: \`SELECT * FROM samples.bakehouse.sales_transactions LIMIT 10\`, or ask me a question about them.
# gc | a:genie-code/features-capabilities, a:genie-code/navigate-genie-code, s:catalog-explorer | | genie code assistant what can you do help capabilities abilities features copilot chat talk ask data
What Genie Code can do
I work on data and AI tasks in this workspace, with your permissions:
- **Find and understand data**: *Which tables have supplier data?*, \`/findTables\`, lineage and insights of a table
- **Answer questions**: I choose the table, write the SQL, run it and explain the result
- **Write and change code**: whole notebooks with several cells, queries, functions, tests and comments
- **Fix problems**: \`/fix\` for errors in cells and queries, failed jobs, endpoints that do not start
- **Build AI and ML**: forecasts, models with MLflow, RAG over documents, agents
- **Explain the product**: ask how something works, I answer from the documentation

Type **@** to point to a table, notebook or file, and **/** for commands. You see every step, and you accept or reject each change.
# gc-cmd | a:genie-code/features-capabilities, s:catalog-explorer | | slash command commands genie code / list shortcut
Commands of Genie Code
Type **/** in the prompt box:
- \`/explain\` explains the code of the cell or query, \`/doc\` adds comments
- \`/fix\` repairs an error and shows the difference, \`/optimize\` makes a query or PySpark code faster
- \`/prettify\` formats the code, \`/repairEnvironment\` repairs problems with packages
- \`/findTables\` and \`/findQueries\` search the workspace
- \`/getTableLineages\` and \`/getTableInsights\` show who feeds and who uses a table
- \`/btw\` asks a side question without changing the chat
# gc-approve | a:genie-code/navigate-genie-code | | approve approval auto-approve auto ask first allow skip risk judge safe permission genie code tool
Auto-approve and Ask first: what Genie Code may run
Open the kebab menu of this pane, then **Settings > Actions**:
- **Auto-approve** (default): a judge checks every action. Safe ones run, risky ones are blocked, and I tell you why. Blocked is what goes beyond your request, for example dropping a table you did not name.
- **Ask first**: every action waits for **Allow** or **Skip**.

In the box of an action you can also choose *Always allow this tool in all chats* or *Only auto-approve this chat*. I never have more rights than you.
# gc-instr | a:genie-code/instructions | cust/ins:Open the instructions | instruction instructions custom set rule rules whole team style prefer preference always never convention genie code agents.md claude.md workspace
Give Genie Code instructions
Instructions are rules that hold in every chat, in the prompt inside a cell and when I diagnose an error. The quick fix and the grey suggestions do not use them.
- **For yourself**: start a message with **#**, for example *# Write SQL keywords in upper case*. All of them are in the file \`.assistant_instructions.md\` of your home folder.
- **For everybody**: admins write the file \`.assistant_workspace_instructions.md\`. It wins when two rules contradict each other.
- **For a folder**: a file \`AGENTS.md\` or \`CLAUDE.md\` holds for the notebooks and files in its folder and below.

Open them with **More > Customizations > Instructions** in this pane. Write short, clear rules, for example *"Volume" means the sum of quantity in samples.bakehouse.sales_transactions*, *New tables go to bestrun_ml.default* or *Never delete rows*. One file holds up to 20,000 characters.
# gc-skill | a:genie-code/skills | cust/skills:Open the skills | skill skills skill.md create make write own upload folder reuse steps template teach way of working genie code
Teach Genie Code a skill
A skill is a folder with the file \`SKILL.md\`: a name, one sentence that says when it helps, and the steps.
1. Open **More > Customizations > Skills** in this pane and click **New**.
2. Choose who gets it: everyone in this workspace (admins only) or just you. Then **Create with Genie** and describe the task, **Upload from computer**, or **Add from workspace folder**.
3. Use it. I take a skill when your request fits its description. Name it with **@** to be sure.

After a good chat you can also say *Turn this chat into a skill*. The folder can hold more files, for example \`references/rules.md\` or \`scripts/check.sql\`, and the steps can point to them. A change of the file counts from the next chat on.
# gc-mem | a:genie-code/memory | | memory remember remembers forget recall recalled facts about me saved genie code
What Genie Code remembers
I keep lasting facts across chats, such as your role, your tables or the start of your fiscal year:
- Say *Remember that our fiscal year starts in April*. I also keep such facts when you mention them along the way.
- *What do you remember about me?* shows all of them.
- *Forget that our fiscal year starts in April* removes one. A new fact replaces an old one that says the opposite.

The steps **Saved memory** and **Recalled memory** in an answer show when it happens. Only you use your memory. A rule that must always hold belongs into the instructions.
# gc-conn | a:genie-code/mcp | cust/conn:Open the connectors | connector connectors mcp server servers external tool tools connect genie code organization sign in
Connect Genie Code with MCP servers
1. Open **More > Customizations > Connectors** in this pane and click **Add MCP server**.
2. Select MCP services of the AI Gateway, schemas with functions, or schemas with AI Search indexes, then **Save**.
3. Some servers want a sign-in for every user: click **Sign in** in the row.

The tools can be used at once, also in open chats. I choose them when they fit your request; name the server to be sure, for example *Use service_desk: which tickets are open?* The switch of a row turns a connector off and keeps it in the list. When a policy asks for an approval, I ask you even with *Auto-approve*.
# gc-run | a:genie-code/tips, a:genie-code/features-capabilities | | run execute code query cell chat pane block edit output result session python sql inside answer genie code
Run code or a query inside the chat
Every SQL or Python block in an answer works like a small cell:
1. Click the run button of the block. SQL uses the compute of the open page, otherwise serverless compute; Python always uses serverless compute.
2. Click the code to change it. **Ctrl + Enter** runs it, **Esc** closes the editor.
3. Work with the result: sort, filter or download the table, add a chart, or click **Diagnose error**.

The other buttons copy the block, put it into the open notebook or query, or open it in a new one. The green dot in the header belongs to the session of this chat: variables stay until you end it there.
# gc-sched | a:genie-code/scheduled-tasks | genie-code/schedules:Open the scheduled tasks | schedule scheduled task tasks genie code every morning daily weekly report automatically recurring pause resume run now history email e-mail mail notify result
Let Genie Code work on a schedule
1. Just ask: *Every weekday at 7 AM summarize the failed jobs*. I ask back when the time is missing, then I create the task.
2. Or open **Schedules** on the full page (in this pane: **More > Scheduled tasks**) and start from a suggested task or with **Create > Create manually**: a title, a prompt, a schedule and a time zone.
3. Open a task to **Run now**, turn it off for a while, edit it, or look at its **Run history**. Every run is a new chat that you can go on with.

You get the results by e-mail. Say in the prompt when and to whom: *Notify me only if more than 3 jobs failed*, *Don't notify me*, *Send the report to me and dana.cole@bestrun.example*. Without such a rule a report comes after every run, and a check writes only when something needs attention.

A task runs with your permissions and with auto-approve, once an hour at most. It cannot ask you anything, so sign in to its connectors before.
# gc-page | a:genie-code/navigate-genie-code | genie-code:Open the full page | full page fullscreen screen big large larger maximize minimize bigger window side beside next chat chats notebook query folder tabs parallel genie code
Use Genie Code on the full page
1. Click **Open the full page** in the header of this pane, or type your request on the home page with **Code** switched on.
2. The chat stands in the middle and your other chats on the left. Several chats can work at the same time.
3. Notebooks, queries and files that you open or that I create stand as tabs beside the chat. The menu of a tab opens it in the normal editor.

The folder under the prompt box says where new notebooks and queries go; the files \`AGENTS.md\` and \`CLAUDE.md\` in it count as instructions. The button with the two arrows takes the chat back into the pane.
# gc-btw | a:genie-code/features-capabilities | | btw side question aside ask between without interrupting thread quick another genie code
Ask a side question
Type \`/btw\` and your question, for example */btw what does YTD mean?* I answer in a small card above the prompt box, also while I still work on your request.
- The side question knows the chat, but it does not become part of it.
- **Continue thread** makes a new chat out of it.
- **Esc** or the cross closes the card, and the answer is gone.
# gc-keys | a:genie-code/navigate-genie-code | | keyboard shortcut shortcuts key keys hotkey genie code prompt box
Keyboard shortcuts of Genie Code
- **Enter** sends the message, **Shift + Enter** starts a new line
- **↑** and **↓** go through your last prompts
- **@** mentions a table, a notebook or another object, **/** starts a command, **#** adds a line to your instructions
- **Ctrl + Enter** allows an action that waits for you, **Esc** skips it
- In a cell or a query: **Ctrl + I** asks right inside the code, **Tab** takes the grey suggestion
# gc-model | a:genie-code/navigate-genie-code | | model models genie code which llm effort auto cost optimized reasoning choose
Choose the model of Genie Code
Click the selector in the prompt box:
- **Auto** aims for the best quality and is right for most tasks.
- **Cost optimized** takes a smaller model for simple tasks.
- **Model** picks a certain model and, if it has them, an effort level.

The choice belongs to the chat; a new chat starts with *Auto*.
`;
  const TS = GC.TS = { 's:': {}, 'a:': {} }; const T = `s:notebooks=Data analysis with notebooks
s:schedule-notebook=Schedule a notebook
s:security__auth__access-control=Access control lists
s:security__auth=Authentication and access control
s:database-objects=Database objects in SAP Databricks
s:sql=Business intelligence with Databricks SQL
s:manage-query=View and manage queries
s:schedule-query=Schedule a query
s:catalog-explorer=What is Catalog Explorer?
s:data-governance=Data governance with Unity Catalog
s:data-lineage=Capture and view data lineage using Unity Catalog
s:data-profiling=Monitor data and AI assets with data profiling
s:create-lakehouse-monitor=Create a monitor using the Databricks UI
s:share-data=Share SAP data into SAP Databricks
s:read-share=Access data shared with you using OpenSharing
s:publish-data-bdc=Publish data from SAP Databricks to SAP BDC
s:external-data=Connect to external data sources
s:external-locations=Connect to an S3 bucket
s:machine-learning=AI and machine learning
s:forecasting=AutoML forecasting
s:ai-playground=Chat with LLMs and prototype AI apps using AI Playground
s:ai-functions=Apply AI on data using SAP Databricks AI Functions
s:agents=Build agents
s:ai-gateway=Configure AI Gateway on model serving endpoints
s:users=Manage users
s:groups=Manage groups
s:identity-management=Identity management and permissions
s:api=SAP Databricks API reference
s:cost-management=View and query the billing logs
s:admin__usage__budget-policies=Attribute usage with serverless usage policies
s:audit-log-system-table=Audit log system table reference
s:audit-logs=Audit log reference
s:network-security=Networking and security
s:security__network__front-end__ip-access-list=Manage IP access lists
s:security__network__serverless-network-security__network-policies=What is serverless egress control?
s:partners__bi__power-bi=Power BI with SAP Databricks
s:partners__bi__power-bi__desktop=Connect Power BI Desktop to SAP Databricks
a:admin/system-tables/billing=Billable usage system table reference
a:admin/system-tables=System tables reference
a:admin/users-groups/service-principals=Service principals
a:admin/workspace-settings/manage-previews=Manage Databricks previews
a:admin/workspace-settings/notification-destinations=Manage notification destinations
a:agents/retrieval-augmented-generation=RAG (Retrieval Augmented Generation) on Databricks
a:ai-gateway/create-model-services=Custom model services
a:ai-gateway/govern-mcp-service=Govern an MCP
a:ai-gateway/register-mcp-service=External MCP servers
a:ai-gateway/usage-tracking=Track model usage
a:ai-search/create-ai-search=Create AI Search endpoints and indexes
a:ai-search/query-ai-search=Query an AI Search index
a:catalog-explorer/entity-relationship-diagram=View the Entity Relationship Diagram
a:catalogs/create-catalog=Create catalogs
a:compute/serverless/dependencies=Configure the serverless environment
a:compute/serverless/limitations=Serverless compute limitations
a:compute/sql-warehouse/create=Create a SQL warehouse
a:compute/sql-warehouse/warehouse-behavior=SQL warehouse sizing, scaling, and queuing behavior
a:compute/web-terminal=Run shell commands in Databricks web terminal
a:data-governance/unity-catalog/abac/policies=Create and manage row filter and column mask policies
a:data-governance/unity-catalog/filters-and-masks=Row filters and column masks
a:data-governance/unity-catalog/manage-privileges=Manage privileges in Unity Catalog
a:delta-sharing/create-share=Create shares for OpenSharing
a:delta/merge=Upsert into a Delta Lake table using merge
a:dev-tools/auth/pat=Authenticate with Databricks personal access tokens
a:discover/databricks-datasets=Sample datasets
a:discover/table-insights=View table insights and popularity
a:uc-semantics/domains=Domains and subdomains
a:discover/discover-page=Discover page
a:generative-ai/agent-bricks/multi-agent-supervisor=Create a coordinated multi-agent system
a:generative-ai/mcp=MCPs
a:genie-code/features-capabilities=Genie Code features and capabilities
a:genie-code/instructions=Customize Genie Code with custom instructions
a:genie-code/mcp=Connect Genie Code to MCP servers
a:genie-code/memory=Remember context across sessions with Genie Code memory
a:genie-code/navigate-genie-code=Navigate Genie Code
a:genie-code/scheduled-tasks=Genie Code scheduled tasks
a:genie-code/skills=Extend Genie Code with agent skills
a:genie-code/tips=Tips to improve Genie Code responses
a:ingestion/create-or-modify-table=Create or modify a table using file upload
a:jobs/configure-task=Configure and edit tasks in Lakeflow Jobs
a:jobs/control-flow=Control the flow of tasks within Lakeflow Jobs
a:jobs/job-parameters=Configure job parameters
a:jobs/jobs-quickstart=Create your first workflow with Lakeflow Jobs
a:jobs/monitor=Monitor Lakeflow Jobs
a:jobs/notifications=Add notifications on a job
a:jobs/repair-job-failures=Troubleshoot and repair job failures
a:jobs/task-values=Use task values to pass information between tasks
a:jobs/triggers=Automate jobs with schedules and triggers
a:large-language-models/ai-functions=Transform unstructured data using AI Functions
a:large-language-models/ai-playground=Chat with LLMs and prototype AI apps using AI Playground
a:large-language-models/ai-query=Use ai_query
a:machine-learning/feature-store/online-feature-store=Databricks Online Feature Stores
a:machine-learning/feature-store/uc/feature-tables-uc=Feature tables in Unity Catalog
a:machine-learning/foundation-model-apis/supported-models=Detailed list of supported models
a:machine-learning/manage-model-lifecycle=Manage model lifecycle in Unity Catalog
a:machine-learning/model-serving/create-manage-serving-endpoints=Create an endpoint for custom models in Model Serving
a:machine-learning/model-serving/model-serving-debug=Troubleshoot Model Serving endpoints
a:machine-learning/model-serving/score-custom-model-endpoints=Query serving endpoints for custom models
a:mlflow/experiments=Organize training runs with MLflow experiments
a:mlflow/tracking=Track model development using MLflow
a:mlflow3/genai/eval-monitor=Evaluate and improve
a:mlflow3/genai/tracing=Tracing overview
a:notebooks/basic-editing=Basic editing in Databricks notebooks
a:notebooks/debugger=Debug Databricks notebooks
a:notebooks/notebook-export-import=Import and export Databricks notebooks
a:notebooks/notebook-version-history=Version history in Databricks notebooks
a:notebooks/notebook-workflows=Orchestrate Databricks notebooks and modularize code
a:notebooks/notebooks-code=Develop code in Databricks notebooks
a:notebooks/notebooks-collaborate=Collaborate using Databricks notebooks
a:notebooks/notebooks-manage=Manage Databricks notebooks
a:notebooks/run-notebook=Run Databricks notebooks
a:notebooks/schedule-notebook-jobs=Create and manage scheduled notebook jobs
a:notebooks/share-code=Share code between Databricks notebooks
a:notebooks/spaces=Organize your work with spaces
a:notebooks/widgets=Databricks widgets
a:repos/git-operations-with-repos=Create and manage Git folders
a:repos/repos-setup=Configure Git integration for Git folders
a:schemas/create-schema=Create schemas
a:security/secrets=Secret management
a:security/secrets/unity-catalog-secrets=Secrets in Unity Catalog
a:sql/user/alerts=Databricks SQL alerts
a:sql/user/queries/query-history=Query history
a:sql/user/queries/query-parameters=Use named parameter markers
a:sql/user/queries/query-profile=Query profile
a:sql/user/queries/schedule-query=Schedule a query
a:sql/user/sql-editor=Databricks SQL editor
a:tables/clustering=Use liquid clustering for tables
a:tables/constraints=Constraints on Databricks
a:tables/history=Work with table history
a:tables/managed=Unity Catalog managed tables
a:views/materialized=Use standalone materialized views
a:visualizations=Visualizations in Databricks notebooks and SQL editor
a:visualizations/visualization-types=Notebook and SQL editor visualization types
a:volumes/volume-files=Work with files in Unity Catalog volumes`;
  T.split('\n').forEach(l => { const i = l.indexOf('='); TS[l.slice(0, 2)][l.slice(2, i)] = l.slice(i + 1); });
  // a source as a link: { l: title, u: address }
  const src = s => { const k = s.slice(0, 2); const p = s.slice(2); return TS[k][p] ? { l: TS[k][p], u: `https://docs.databricks.com/${k === 's:' ? 'sap' : 'aws'}/en/${p.replace(/__/g, '/')}` } : null; };
  GC.docs = GC.DOC.split(/\n(?=# [a-z])/).map(b => b.trim()).filter(Boolean).map(b => { const L = b.split('\n'); const [k, s, g, w] = L[0].slice(2).split('|').map(x => x.trim()); const i = g ? g.indexOf(':') : -1; return { k, src: s.split(',').map(x => src(x.trim())).filter(Boolean), go: i > 0 ? { r: g.slice(0, i), l: g.slice(i + 1) } : null, w: (w || '').split(' '), t: L[1], a: L.slice(2).join('\n') }; }); delete GC.DOC;
})(DX.genie);
