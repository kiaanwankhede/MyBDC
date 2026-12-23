# What is guessed

The screens follow SAP Help ("Administering SAP Business Data Cloud") and the pictures in SAP Learning's trial course.
These parts have no public source, or differ from it:

- **Menu name.** SAP Help says "Intelligent Content and Data Packages". SAP's trial system still says "Intelligent Applications and Data Packages".
- **Monitoring pages.** SAP Help describes the fields and tabs but shows no pictures, so the layout is our own.
- **Speed.** Installing and activating take seconds here. In a real system they can take hours.
- **Practice cases we made up.** Core Workforce Insights always fails its first installation. Spend Control Insights and SAP Sales always report missing objects. The missing CDS views named there are examples.
- **Versions and version history** of packages are examples, and so are the record counts, run times and numbers in the stories.
- **Stories.** Working Capital Insights uses the indicators from SAP's pictures. The other stories show general indicators.
- **Test Connection.** The wording of the result messages is ours.
- **Catalog.** Which data products hold personal data, their entities, columns and the lineage links are examples based on typical SAP objects.
- **Access requests.** The people, spaces, schemas and requests are made up. You play both the person who asks and the steward who approves.
- **Notifications about access.** The wording is ours.
- **Assets, terms, KPIs and tags.** The objects are made up. SAP Help shows the parts of these pages only in small pictures, so the layout of the New Term, New KPI, glossary and template pages is our own.
- **Import from Excel.** SAP Help describes the steps without pictures, so the layout of the upload and mapping pages is our own. The sample file is ours too.
- **Metadata extractions.** The two failed objects are practice cases: one is fixed by synchronizing again, the other needs an authorized user who has the missing privilege. Signing in is a practice page without a password.

- **Data packages for S/4HANA Cloud Public Edition.** SAP Help names this edition as a source of data products, but we found no public list of its packages. The six packages here copy the areas of the private edition.
- **Empty content list.** The first sentence is SAP's own (Knowledge Base Article 3666086). The explanation after it is ours.

## SAP for Me
- The frame, the package page, the wizard and the formation cards follow SAP Learning's recordings and SAP Help. The steps, fields, limits and formation rules come from SAP Help.
- **Left out of the menu:** Calendar, Reporting, Finance & Legal, Services & Support, Get Assistance, Feedback, Legal and Mobile App. They have nothing to do with SAP Business Data Cloud.
- **Regions.** Only the region name Europe is confirmed. The other region names, and which application runs in which data center, follow SAP's data center list.
- **Capacity Unit Estimator.** The sections, fields, block sizes, the fixed charge and the price steps for outbound data are SAP's. All other rates are practice values, set so that the smallest Datasphere tenant needs about the minimum that SAP names. Do not use the results for a real estimate.
- **Licenses in capacity units.** The rates for Business Intelligence and Planning come from SAP's recording. The rates for viewer and test licenses are guesses.
- **Configuration parameters.** The structure for S/4HANA Cloud Private Edition is SAP's. For the other systems it is our own.
- **Our own wording or layout:** contract parameters, the upgrade dialog, the mailbox, the messages of the external systems, and the notification about the client certificate.
- **Activation** of SAP Databricks and SAP Snowflake is shortened and never asks for a password.
- **Leaving a formation.** SAP Help does not say what happens to open access requests, so they are rejected here and agreements end.
- You are always an administrator of a cockpit that you provision, also if you name another owner.
- Provisioning takes seconds here. In a real system it can take much longer.

## Security and System
- Users, Roles and the permission table follow real pictures. The dialogs behind the buttons (Create User, Define Mapping, Map SAML Attributes, Role Configuration, Request Roles) follow the help text only, so their layout is a guess.
- Activities: the help names the filters, the correlation ID and the download and delete dialogs. The column order and the time periods to delete are guesses.
- Administration: the tabs and settings come from the help text; the layout, and the fields of a custom email server, are guesses.

## SAP Databricks
Sources are SAP's guide for SAP Databricks, the Databricks documentation and the pictures in SAP's courses. Where the two differ, the pictures from SAP win.

- **Log in and frame:** the log-in page of the practice user, the entries of the app switcher, and what the menu *New* offers while other screens are missing.
- **Catalog Explorer:** the filter button of the tree, what *For you* shows, the dialog *Manage catalogs*, the metastore page, the layout of the tab *Quality* once a monitor exists. Fairness scores are the protected group minus the other group. Files can have up to 20 MB here.
- **Questions about sample data** are answered by rules, not by a language model. The wording of the answers and of generated descriptions is ours.
- **Governed tags and policies:** the layout of the lists and pages, some error texts, and the error for two masks on one column. Scans and automatic tagging run in seconds here and take up to a day in the real product.
- **Data classification:** how a class is recognised. *Custom classifiers (Beta)* are left out, because the documentation does not describe the screens.
- **Sharing:** the dialog for a new recipient and why it refuses some, the provider pages, details of *Mount to catalog*, OIDC federation as the sign-in type of SAP providers.
- **External data:** the names of the validation checks, some error texts, the tab *Browse*, the page *Add data > Amazon S3*. The AWS pages, buckets and account numbers are invented.
- **Search:** the choices of *Last modified*, the keywords `location:` and `lastModified:`, the chips in the quick search, and which words count as related.
- **Settings:** the order and wording of some rows, the colour palette page, the languages and translated menu words, the fields of the ServiceNow, Asana and PagerDuty destinations, the list of API scopes, the texts of the previews.
- **Users, groups and roles:** the tables of the identity pages and the page *Select a role*.
- **Base environments:** the columns and the build time. Packages are looked up in the public Python package index, so a wrong name or version fails like with pip.
- **SQL formatter:** the documentation describes the 13 options, but not every line break.
- **SQL editor:** the sort menu of the tree, the arrow that hides the top bar, how two files share the page, the layout of the catalog and schema picker, the dialog that names a draft. After several statements the last result is shown first. Marks of parameters are renamed together, and *Apply changes* appears when parameter values wait for a run. More relative dates than the documentation names. One icon of the results toolbar is left out, because no source says what it does.
- **Schedules of queries:** the layout of the small window, *Pause* and *Resume*, the client name *Databricks SQL Query Schedule* in the history. Schedules only run while SAP Databricks is open in the browser.
- **Charts:** a click on the legend hides a series and Ctrl + click marks it. More series than colours get lighter tones. Maps draw our own outlines of the countries instead of map tiles. The menu with examples for formats, *Use the visible part* for bounds, *Rename* in the menu of a chart, some options of the pivot table.
- **Queries list:** the columns.
- **Query history and profile:** the layout, some columns, the filter for query tags and the light bulb of the tips. The profile shows the real plan of our engine; time, memory and shuffles are estimated from it. The JSON format of a downloaded profile is ours. *Open in the Spark UI* is left out, because SAP Databricks is serverless.
- **SQL warehouses:** the tab *Insights*, the menu that hides charts, the restart after a change of size or channel, the permission dialog that opens after creation, the samples under *Connect with*, and all numbers of the monitoring charts. In the workspace *bestrun-finance* a practice Power BI report reads data now and then.
- **Alerts:** the page of one alert, the dialog *Evaluation details*, the look and the senders of the messages, *Subscribe*, *Paused* and *Remove the schedule*. The round arrow runs the query and tests the condition without sending anything; *Test condition* sends nothing either, *Run alert* and *Run now* do. The status *Error* sends a message too. An empty value of a sum or average counts as an empty result. A copy of an alert starts with a paused schedule. No message leaves your browser: *Show the message* shows what each person or tool would get.
- **Power BI:** SAP's guide says in one sentence that tables can be published to Power BI from the catalog, but shows no steps, so this is left out. The connection file on the warehouse page works.
- **Workspace browser:** the column *Days left* in the trash, the column *Size*, the star that shows on hover. The trash shows what you deleted or own.
- **Sample notebooks:** SAP's course names the steps of the cash flow preparation and of the clustering, but the code, the texts and the numbers are our own.
- **Notebooks:** some texts of errors from `dbutils` (`ExecutionError`, `InputWidgetNotDefined`) and of `%run`, widgets of a notebook that you include with `%run` stay inside it, the panel of the widgets has no free layout. The Spark engine is our own; its results were compared with Apache Spark 4.0. Plans, partitions and times are made up, and one write makes one file.
- **Spaces:** new notebooks and files of a space start in its folder, the order of the list (pinned first, then by last use), the names of two of the eight colors, the texts of the move and delete dialogs.
- **File editor:** the menus (built from the notebook menus and the documentation), which panes a file of a volume has, the text of the conflict question, the limit message above 10 MB, and that parameters of an SQL file follow the names in the text like in the SQL editor.
- **Debugger:** *Debug* below an error goes back to the line of the error, where the variables still have their values. When Python has forgotten the error, the cell runs again. The code is read-only during a session, other cells wait until it ends. The variables open by themselves on wide screens. A breakpoint on an empty line stops at the next statement, and a statement over several lines counts once. *View > Bottom panel* and the tab *pip logs* are ours.
- **Git folders:** the tab *Settings*, the small dialogs for merge, rebase and reset, the choices for files that one side deleted, the warning about AWS keys, how long a pull takes. *Pull* puts uncommitted changes aside and back, as the documentation describes it only in words. The repositories, their people and their history are invented. A clone from GitHub has the newest commit of each branch without the older ones, at most 300 files or 5 MB.
- **Search across files:** the texts of the questions and messages, the order of the files. The search connects to serverless compute by itself. Files that `.gitignore` names are left out.
- **Git website:** SAP Databricks works with the Git server of your company, so this one is our own design. Its functions follow what GitHub and similar servers have in common.
- **Several browser tabs:** all tabs share one saved state. Schedules, warehouses and other background work run in one of them, a tab with SAP Databricks goes first.
- **Python:** it runs in your browser, so three sessions at most are open at the same time, threads run one after the other, and `%pip` only installs packages that are pure Python or come with Pyodide. PySpark cannot be installed again. Numbers that `free`, `df` and `top` show are invented. The practice secrets are in the scope `sap-connections`; a secret of your own is gone after a reload.
- **Configuration pane:** the text *Changes not applied*, the id `databricks_ml_v5` in exported files, the place of *Include in source file exports*, the list of packages in the older ML environment.
- **Usage policies:** the layout of the page. Who creates a policy gets both roles.
- **Import:** at most 20 MB in one go.
- **Web terminal:** the texts of the prompt, of the start and the end of a session, the process list of `top` and `htop`, and the key bar on phones. The help texts of the `databricks` command are our own. It has the commands that fit SAP Databricks; commands for clusters, instance pools, Apps or Lakebase are missing on purpose. `man` has no pages.
- **Jobs, how they run:** jobs run while a page of MyBDC is open. A schedule that was due in the meantime is made up once. Without *Performance optimized* a task waits 9 to 15 seconds in place of the minutes of the real product. At most three Python tasks run at the same time. A job keeps its newest 40 runs, one-time runs and runs of `dbutils.notebook.run` have their own shorter lists. Tasks made on the page try again up to three times when serverless compute fails, as the documentation says; the number stands in the task.
- **Jobs, sample runs:** the 60 days before your first visit are made up. Their outputs come from real runs in MyBDC with shifted times, so the history of a table in such an output has two versions only.
- **Jobs, triggers and messages:** the public previews (several triggers, SQL conditions, end of another job, environment variables, date arithmetic) are on from the start. A message is shown as a picture of the email or chat message and never leaves the browser. A threshold for a streaming backlog can be saved, but no stream here ever gets a backlog.
- **Jobs, pages:** the layout of *View as code* and *Edit as YAML* and the lines with the matching commands, the wording of checks and errors, the time stamp in the name of a second schedule. A new job is saved from the start.
- **Pipelines:** SAP's guide has no page on creating pipelines. The list shows the pipelines behind materialized views and streaming tables.
- **System tables of jobs:** rows are there at once (up to an hour in the real product). Some fields inside of `trigger`, `compute` and `settings` are guessed. A job keeps 12 versions, a deleted job its last 10 runs. Setup and execution time of a run are 0 as in the REST API; the tasks have them.
- **REST API:** answers have the documented fields, the wording of error messages is partly our own. A token of your own works for `curl` in the terminal as long as it is in the list of tokens, because MyBDC does not save the token itself.
- **Experiments:** the dialogs *Reproduce Run* and *New run*, the colors of the runs (each run keeps its color), the wording of the checks in the search field. Metrics of the machine (*System metrics*) are made up, because a browser does not tell how busy the computer is.
- **Charts of runs:** the settings that our *Add chart* dialog leaves out, how charts are moved with the mouse, the limit of 20 runs per chart. Trace and prompt pages come with the AI screens.
- **MLflow:** parts of the library that need a server, a second Python process or another computer are replaced: `mlflow.models.predict` runs in the same session, environments for models are not built, Spark ML and deep learning are left out. `spark_udf` runs the model in the session of the notebook.
- **Models:** the layout of the version page follows the documentation, the texts of the activity log are our own. The version page has a tab with the files of the model. Copies keep the run and the tags of the original.
- **Deployment jobs and model triggers:** the dialogs, and that the trigger looks for changes every four seconds.
- **System tables of MLflow:** rows are there at once (up to an hour in the real product).
- **Model serving:** how long the steps of a deployment take, their messages and the wording of the logs. No container is built: the packages of the model are installed in a Python session of your browser, and all endpoints of a workspace share it. A model whose packages are all in the machine learning environment is always an "express deployment". Processor, memory and concurrency in the charts are made up; latency, requests and errors are measured. GPU types can be chosen, the model runs on the processor of your computer.
- **Model serving, form:** traffic of 100 % goes to the first entity until you change it, up to 15 entities, the DBU numbers next to the sizes, the check of the names.
- **AI Gateway:** requests, answers and usage are in the tables after a few seconds (up to an hour in the real product).
- **`ai_query`:** it sends up to 200 rows in one request. Which types `returnType` accepts and the exact error texts are partly guesses.
- **Features:** the page has no link for feedback. Its button "Permissions" is always off, as in the documentation's pictures. How an online table looks in Catalog Explorer is a guess, and it is ready at once.
- **Forecasting:** the form follows the documentation and its picture. What the experiment shows during and after the training is a guess; the documentation only names the stages and the three buttons. The algorithms are own small versions: *Prophet* is a trend with changes, seasons and holidays, *ARIMA* a seasonal ARIMA with an automatic order, *DeepAR* a small neural network for all series together. They really learn from your table, but their numbers differ from the ones of the original libraries. The training runs in your browser and goes on after a reload; up to 200 series and 200,000 rows. A table that exists is never overwritten.
- **MLflow pane of notebooks:** it shows the newest runs of the experiment that the notebook used last, also when they were made by another notebook. The line under a cell appears for every run that the cell created.
- **Feature Engineering client:** `databricks.feature_engineering` is an own version with the documented functions for tables, training sets, models and online stores. The texts of its errors, the order of the columns of a training set and the file `feature_spec.yaml` are guesses. Feature specs with their own endpoints, feature views and the old workspace feature store are not there.
- **Language models:** no real model is asked, and nothing leaves your browser. One small built-in program (`js/dbx-llm*.js`) answers in the place of all models: it works with rules, word lists and the texts you give it, not with a neural network. It explains about 160 subjects of SAP, data and AI, calculates, translates common sentences, reads fields out of texts, writes short code and uses tools. It says so when it does not know something. A real model knows and writes far more, so judge the quality of prompts with a real one.
- **Foundation models:** the list follows the release notes of SAP Databricks. Prices, speeds and the name of the endpoint for Inkling are guesses. Pictures are only described by size and colors.
- **External providers:** a key can only come from a secret or stays in memory, and no provider is ever called. The names of their models are examples.
- **Guardrails, limits:** the form of the error of a blocked request, and that numbers of tokens are counted with a simple rule.
- **AI functions:** the numbers of confidence, the reasons and the masking of names come from rules and word lists. The STRUCT type of a DDL string in `responseFormat` is a guess. `ai_forecast` has an own method and the holidays of six regions.
- **Playground:** the switch *Sync the prompts*, the field in which you enter the result of a function definition with *Suggest a result*, the AI judges *Grounded* and *Relevant* (rules again), the sample questions. The answer of the SQL server has the documented fields, the names of the typed values in it are guesses.
- **Trace viewer:** the layout follows the pictures in the documentation of MLflow and Databricks, the texts of empty states are our own.
- **Traces of an experiment:** Databricks changes this page often. MyBDC has the menu on the left with Traces, Sessions, Runs and Agent versions; Overview, Issues, Reviews, labeling sessions and monitoring are not part of the SAP guide and are left out. The four charts, the pass share in the head of the table and the texts of the empty states are our own. Traces stay in the experiment, there is no copy as a Unity Catalog table.
- **Export of the Playground:** the name of the folder, the wording of the notebook and the order of its cells. The code is our own; it uses the documented classes and functions of MLflow, `databricks_openai`, `unitycatalog.ai` and `databricks.agents`.
- **Agent packages:** `databricks-agents`, `databricks-openai`, `databricks-mcp`, `unitycatalog-ai` and `unitycatalog-openai` are own small versions with the documented functions. The review app, monitoring and labeling are left out. An endpoint of an agent refuses a function, a table, a warehouse or an endpoint that was not logged as a resource; the text of this error is our own.
- **MLflow and the SDK with `%pip`:** they stay at the versions of the environment (3.8.1 and 0.67.0), because their requests go to this page.
- **Judges:** the built-in program rates answers with rules: shared words, numbers, negations, lists of words for tone and harmful content. It gives a reason for each rating, but a real model understands more.
- **Evaluation runs:** the layout of the page (list, ratings, comparison question by question) is our own. MLflow's link at the end of an evaluation leads to it. Datasets, scheduled judges and labeling are left out.
- **AI Search:** in Databricks the endpoints are a tab of the page Compute; SAP Databricks has no such page, so MyBDC shows them next to the SQL warehouses. The name of the column `search_score` of `vector_search`, the REST path for the usage policy of an index, the name of the tab in the Playground and the texts of the errors are guesses. The vectors come from the built-in program: it knows word families, places and pairs of words, but a real model understands more. Prices per hour follow the documentation, the numbers of the metrics are our own.
