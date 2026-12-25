/* The command databricks of the web terminal. TAB lists the groups with their commands, arguments, options and REST calls; a command of the table
   becomes one call of the REST layer (js/dbx-api.js). fs, api, auth, sync, workspace export-dir and others have code of their own (OWN).
   DX.cli = { run, words (for the Tab key), CMDS, own(group, text, more) for other files }. */
'use strict';
(() => {
  const AP = DX.api; const H = DXSH; const MORE = DX.shx; const WF = DX.wf; const VER = '1.29.0'; const CMDS = {}; const HEADS = [];

  /* ---------- the table ----------
     @heading   #group:name of one object:what the group is for   command|ARGUMENTS|options (:b yes/no, :i number, :d time, :l list)|call|text (when the rule below does not fit) */
  const TAB = `
@Databricks Workspace
#fs::Files in volumes: list, copy, read and remove them
#git-credentials:Git credential:Sign-in data for Git providers
create|GIT_PROVIDER|git-email git-username personal-access-token|POST 2.0/git-credentials
delete|CREDENTIAL_ID||DELETE 2.0/git-credentials/{credential_id}
get|CREDENTIAL_ID||GET 2.0/git-credentials/{credential_id}
list|||GET* 2.0/git-credentials
update|CREDENTIAL_ID GIT_PROVIDER|git-email git-username personal-access-token|PATCH 2.0/git-credentials/{credential_id}
#repos:Git folder:Git folders of the workspace: clone them and change their branch
create|URL PROVIDER|path|POST 2.0/repos|Clone a repository into a new Git folder
delete|REPO_ID_OR_PATH||DELETE 2.0/repos/{repo_id}
get|REPO_ID_OR_PATH||GET 2.0/repos/{repo_id}
get-permission-levels|REPO_ID||GET 2.0/permissions/repos/{repo_id}/permissionLevels
get-permissions|REPO_ID||GET 2.0/permissions/repos/{repo_id}
list||path-prefix|GET* 2.0/repos
set-permissions|REPO_ID||PUT 2.0/permissions/repos/{repo_id}
update|REPO_ID_OR_PATH|branch tag|PATCH 2.0/repos/{repo_id}|Switch a Git folder to another branch or tag and pull
update-permissions|REPO_ID||PATCH 2.0/permissions/repos/{repo_id}
#secrets:secret:Secrets, secret scopes and who may read them
create-scope|SCOPE|initial-manage-principal scope-backend-type|POST 2.0/secrets/scopes/create|Create a secret scope
delete-acl|SCOPE PRINCIPAL||POST 2.0/secrets/acls/delete|Take the rights on a scope from a user or group
delete-scope|SCOPE||POST 2.0/secrets/scopes/delete|Delete a secret scope with all its secrets
delete-secret|SCOPE KEY||POST 2.0/secrets/delete|Delete one secret
get-acl|SCOPE PRINCIPAL||GET 2.0/secrets/acls/get|Show the right that a user or group has on a scope
get-secret|SCOPE KEY||GET 2.0/secrets/get|Read a secret; the value comes back in Base64
list-acls|SCOPE||GET* 2.0/secrets/acls/list|List the rights on a scope
list-scopes|||GET* 2.0/secrets/scopes/list|List all secret scopes
list-secrets|SCOPE||GET* 2.0/secrets/list|List the keys of a scope, without the values
put-acl|SCOPE PRINCIPAL PERMISSION||POST 2.0/secrets/acls/put|Give a user or group the right READ, WRITE or MANAGE on a scope
#workspace:object:Notebooks, files and folders of the workspace: list, import, export, delete
delete|PATH|recursive:b|POST 2.0/workspace/delete|Delete an object, or a folder with --recursive
get-permission-levels|WORKSPACE_OBJECT_TYPE WORKSPACE_OBJECT_ID||GET 2.0/permissions/{workspace_object_type}/{workspace_object_id}/permissionLevels
get-permissions|WORKSPACE_OBJECT_TYPE WORKSPACE_OBJECT_ID||GET 2.0/permissions/{workspace_object_type}/{workspace_object_id}
get-status|PATH||GET 2.0/workspace/get-status|Show type, language and id of an object
list|PATH|notebooks-modified-after:i|GET* 2.0/workspace/list|List what is in a folder
mkdirs|PATH||POST 2.0/workspace/mkdirs|Create a folder and the folders above it
set-permissions|WORKSPACE_OBJECT_TYPE WORKSPACE_OBJECT_ID||PUT 2.0/permissions/{workspace_object_type}/{workspace_object_id}
update-permissions|WORKSPACE_OBJECT_TYPE WORKSPACE_OBJECT_ID||PATCH 2.0/permissions/{workspace_object_type}/{workspace_object_id}
@Compute
#environments:workspace base environment:Base environments with the libraries that many notebooks share
create-workspace-base-environment|DISPLAY_NAME|base-environment-type filepath name no-wait:b request-id timeout:d workspace-base-environment-id|POST environments/v1/workspace-base-environments
delete-workspace-base-environment|NAME||DELETE environments/v1/{name}
get-default-workspace-base-environment|NAME||GET environments/v1/{name}|Show which base environment new notebooks get
get-workspace-base-environment|NAME||GET environments/v1/{name}
list-workspace-base-environments||page-size:i|GET* environments/v1/workspace-base-environments
refresh-workspace-base-environment|NAME|no-wait:b timeout:d|POST environments/v1/{name}/refresh|Build a base environment again, with newer libraries
update-default-workspace-base-environment|NAME UPDATE_MASK|cpu-workspace-base-environment gpu-workspace-base-environment name|PATCH environments/v1/{name}|Choose the base environment for new notebooks
update-workspace-base-environment|NAME DISPLAY_NAME|base-environment-type filepath name no-wait:b timeout:d|PATCH environments/v1/{name}
@Identity and Access Management
#current-user::The person who is signed in
me||attributes excluded-attributes|GET 2.0/preview/scim/v2/Me|Show your own user with its groups and entitlements
#groups:group:Groups of the workspace and their members
create||display-name|POST 2.0/preview/scim/v2/Groups
delete|ID||DELETE 2.0/preview/scim/v2/Groups/{id}
get|ID||GET 2.0/preview/scim/v2/Groups/{id}
list||attributes count:i excluded-attributes filter sort-by sort-order start-index:i|GET* 2.0/preview/scim/v2/Groups
patch|ID||PATCH 2.0/preview/scim/v2/Groups/{id}|Change parts of a group, for example its members
update|ID|display-name|PUT 2.0/preview/scim/v2/Groups/{id}|Replace all data of a group
#permissions:permission:Who may do what with an object of the workspace
get|REQUEST_OBJECT_TYPE REQUEST_OBJECT_ID||GET 2.0/permissions/{request_object_type}/{request_object_id}|Show who has which permission on an object
get-permission-levels|REQUEST_OBJECT_TYPE REQUEST_OBJECT_ID||GET 2.0/permissions/{request_object_type}/{request_object_id}/permissionLevels
set|REQUEST_OBJECT_TYPE REQUEST_OBJECT_ID||PUT 2.0/permissions/{request_object_type}/{request_object_id}|Replace all permissions of an object
update|REQUEST_OBJECT_TYPE REQUEST_OBJECT_ID||PATCH 2.0/permissions/{request_object_type}/{request_object_id}|Add or change single permissions of an object
#service-principals:service principal:Identities for jobs, tools and other programs
create||active:b application-id display-name|POST 2.0/preview/scim/v2/ServicePrincipals
delete|ID||DELETE 2.0/preview/scim/v2/ServicePrincipals/{id}
get|ID||GET 2.0/preview/scim/v2/ServicePrincipals/{id}
list||attributes count:i excluded-attributes filter sort-by sort-order start-index:i|GET* 2.0/preview/scim/v2/ServicePrincipals
patch|ID||PATCH 2.0/preview/scim/v2/ServicePrincipals/{id}|Change parts of a service principal
update|ID|active:b application-id display-name|PUT 2.0/preview/scim/v2/ServicePrincipals/{id}|Replace all data of a service principal
#users:user:Users of the workspace
create||active:b display-name user-name|POST 2.0/preview/scim/v2/Users
delete|ID||DELETE 2.0/preview/scim/v2/Users/{id}
get|ID|attributes count:i excluded-attributes filter sort-by sort-order start-index:i|GET 2.0/preview/scim/v2/Users/{id}
get-permission-levels|||GET 2.0/permissions/authorization/passwords/permissionLevels
get-permissions|||GET 2.0/permissions/authorization/passwords
list||attributes count:i excluded-attributes filter sort-by sort-order start-index:i|GET* 2.0/preview/scim/v2/Users
patch|ID||PATCH 2.0/preview/scim/v2/Users/{id}|Change parts of a user
set-permissions|||PUT 2.0/permissions/authorization/passwords
update|ID|active:b display-name user-name|PUT 2.0/preview/scim/v2/Users/{id}|Replace all data of a user
update-permissions|||PATCH 2.0/permissions/authorization/passwords
@Databricks SQL
#alerts:legacy alert:SQL alerts of the older version; alerts-v2 has the ones of the Alerts page
create||auto-resolve-display-name:b|POST 2.0/sql/alerts
delete|ID||DELETE 2.0/sql/alerts/{id}
get|ID||GET 2.0/sql/alerts/{id}
list||page-size:i|GET* 2.0/sql/alerts
update|ID UPDATE_MASK|auto-resolve-display-name:b|PATCH 2.0/sql/alerts/{id}
#alerts-v2:alert:SQL alerts: a query, a condition and a schedule
create-alert|DISPLAY_NAME QUERY_TEXT WAREHOUSE_ID EVALUATION SCHEDULE|custom-description custom-summary parent-path run-as-user-name|POST 2.0/alerts
get-alert|ID||GET 2.0/alerts/{id}
list-alerts||page-size:i|GET* 2.0/alerts
trash-alert|ID|purge:b|DELETE 2.0/alerts/{id}|Move an alert to the trash
update-alert|ID UPDATE_MASK DISPLAY_NAME QUERY_TEXT WAREHOUSE_ID EVALUATION SCHEDULE|custom-description custom-summary parent-path run-as-user-name|PATCH 2.0/alerts/{id}
#queries:query:Saved SQL queries
create||auto-resolve-display-name:b|POST 2.0/sql/queries
delete|ID||DELETE 2.0/sql/queries/{id}|Move a query to the trash
get|ID||GET 2.0/sql/queries/{id}
list||page-size:i|GET* 2.0/sql/queries
update|ID UPDATE_MASK|auto-resolve-display-name:b|PATCH 2.0/sql/queries/{id}
#query-history::The statements that ran on SQL warehouses and serverless compute
list||include-metrics:b max-results:i|GET 2.0/sql/history/queries|List the newest statements with state, duration and user
#warehouses:SQL warehouse:SQL warehouses, the compute for SQL statements
create||auto-stop-mins:i cluster-size enable-serverless-compute:b max-num-clusters:i min-num-clusters:i name no-wait:b spot-instance-policy timeout:d warehouse-type|POST 2.0/sql/warehouses|Create a SQL warehouse and wait until it runs
delete|ID||DELETE 2.0/sql/warehouses/{id}
edit|ID|auto-stop-mins:i cluster-size enable-serverless-compute:b max-num-clusters:i min-num-clusters:i name no-wait:b spot-instance-policy timeout:d warehouse-type|POST 2.0/sql/warehouses/{id}/edit|Change the settings of a SQL warehouse
get|ID||GET 2.0/sql/warehouses/{id}
get-permission-levels|WAREHOUSE_ID||GET 2.0/permissions/warehouses/{warehouse_id}/permissionLevels
get-permissions|WAREHOUSE_ID||GET 2.0/permissions/warehouses/{warehouse_id}
get-workspace-warehouse-config|||GET 2.0/sql/config/warehouses|Show the settings that all SQL warehouses share
list||run-as-user-id:i|GET* 2.0/sql/warehouses
set-permissions|WAREHOUSE_ID||PUT 2.0/permissions/warehouses/{warehouse_id}
start|ID|no-wait:b timeout:d|POST 2.0/sql/warehouses/{id}/start|Start a SQL warehouse and wait until it runs
stop|ID|no-wait:b timeout:d|POST 2.0/sql/warehouses/{id}/stop|Stop a SQL warehouse and wait until it has stopped
update-permissions|WAREHOUSE_ID||PATCH 2.0/permissions/warehouses/{warehouse_id}
@Unity Catalog
#catalogs:catalog:Catalogs, the top level for schemas, tables, volumes and models
create|NAME|comment connection-name provider-name share-name storage-root|POST UC/catalogs
delete|NAME|force:b|DELETE UC/catalogs/{name}
get|NAME|include-browse:b|GET UC/catalogs/{name}
list||include-browse:b limit:i|GET* UC/catalogs
update|NAME|comment enable-predictive-optimization isolation-mode new-name owner|PATCH UC/catalogs/{name}
#credentials:credential:Credentials for cloud storage and cloud services
create-credential|NAME|comment purpose read-only:b skip-validation:b|POST UC/credentials
delete-credential|NAME_ARG|force:b|DELETE UC/credentials/{name_arg}
get-credential|NAME_ARG||GET UC/credentials/{name_arg}
list-credentials||purpose|GET* UC/credentials
update-credential|NAME_ARG|comment force:b isolation-mode new-name owner read-only:b skip-validation:b|PATCH UC/credentials/{name_arg}
#entity-tag-assignments:tag of an object:Tags on catalogs, schemas, tables, columns and volumes
create|ENTITY_NAME TAG_KEY ENTITY_TYPE|tag-value|POST UC/entity-tag-assignments|Put a tag on an object
delete|ENTITY_TYPE ENTITY_NAME TAG_KEY||DELETE UC/entity-tag-assignments/{entity_type}/{entity_name}/tags/{tag_key}|Take a tag off an object
get|ENTITY_TYPE ENTITY_NAME TAG_KEY||GET UC/entity-tag-assignments/{entity_type}/{entity_name}/tags/{tag_key}
list|ENTITY_TYPE ENTITY_NAME|max-results:i|GET* UC/entity-tag-assignments/{entity_type}/{entity_name}/tags|List the tags of an object
update|ENTITY_TYPE ENTITY_NAME TAG_KEY UPDATE_MASK|tag-value|PATCH UC/entity-tag-assignments/{entity_type}/{entity_name}/tags/{tag_key}|Change the value of a tag
#external-locations:external location:Paths in cloud storage together with the credential that opens them
create|NAME URL CREDENTIAL_NAME|comment enable-file-events:b fallback:b read-only:b skip-validation:b|POST UC/external-locations
delete|NAME|force:b|DELETE UC/external-locations/{name}
get|NAME|include-browse:b|GET UC/external-locations/{name}
list||include-browse:b include-unbound:b limit:i|GET* UC/external-locations
update|NAME|comment credential-name enable-file-events:b fallback:b force:b isolation-mode new-name owner read-only:b skip-validation:b url|PATCH UC/external-locations/{name}
#functions:function:SQL and Python functions of a schema
create|||POST UC/functions
delete|NAME|force:b|DELETE UC/functions/{name}
get|NAME|include-browse:b|GET UC/functions/{name}
list|CATALOG_NAME SCHEMA_NAME|include-browse:b limit:i|GET* UC/functions
update|NAME|owner|PATCH UC/functions/{name}
#grants:grant:Privileges on the objects of Unity Catalog
get|SECURABLE_TYPE FULL_NAME|max-results:i principal|GET UC/permissions/{securable_type}/{full_name}|Show the privileges that were given on an object itself
get-effective|SECURABLE_TYPE FULL_NAME|max-results:i principal|GET UC/effective-permissions/{securable_type}/{full_name}|Show all privileges on an object, also those from the levels above
update|SECURABLE_TYPE FULL_NAME||PATCH UC/permissions/{securable_type}/{full_name}|Give privileges or take them away; the changes come with --json
#metastores:metastore:The metastore, the top container of Unity Catalog
current|||GET UC/current-metastore-assignment|Show the metastore of this workspace
get|ID||GET UC/metastores/{id}
list||limit:i|GET* UC/metastores
summary|||GET UC/metastore_summary|Show name, region and owner of the metastore of this workspace
#policies:policy:Row filters and column masks that work through tags
create-policy|TO_PRINCIPALS FOR_SECURABLE_TYPE POLICY_TYPE|comment name on-securable-fullname on-securable-type when-condition|POST UC/policies
delete-policy|ON_SECURABLE_TYPE ON_SECURABLE_FULLNAME NAME||DELETE UC/policies/{on_securable_type}/{on_securable_fullname}/{name}
get-policy|ON_SECURABLE_TYPE ON_SECURABLE_FULLNAME NAME||GET UC/policies/{on_securable_type}/{on_securable_fullname}/{name}
list-policies|ON_SECURABLE_TYPE ON_SECURABLE_FULLNAME|include-inherited:b max-results:i|GET* UC/policies/{on_securable_type}/{on_securable_fullname}
update-policy|ON_SECURABLE_TYPE ON_SECURABLE_FULLNAME NAME TO_PRINCIPALS FOR_SECURABLE_TYPE POLICY_TYPE|comment name on-securable-fullname on-securable-type update-mask when-condition|PATCH UC/policies/{on_securable_type}/{on_securable_fullname}/{name}
#registered-models:model:Machine learning models in Unity Catalog
create|CATALOG_NAME SCHEMA_NAME NAME|comment storage-location|POST UC/models
delete|FULL_NAME||DELETE UC/models/{full_name}
get|FULL_NAME|include-aliases:b include-browse:b|GET UC/models/{full_name}
list||catalog-name include-browse:b max-results:i schema-name|GET* UC/models
update|FULL_NAME|comment owner|PATCH UC/models/{full_name}
#schemas:schema:Schemas, the second level of the names, inside a catalog
create|NAME CATALOG_NAME|comment storage-root|POST UC/schemas
delete|FULL_NAME|force:b|DELETE UC/schemas/{full_name}
get|FULL_NAME|include-browse:b|GET UC/schemas/{full_name}
list|CATALOG_NAME|include-browse:b limit:i|GET* UC/schemas
update|FULL_NAME|comment enable-predictive-optimization new-name owner|PATCH UC/schemas/{full_name}
#storage-credentials:storage credential:Credentials that open cloud storage
create|NAME|comment read-only:b skip-validation:b|POST UC/storage-credentials
delete|NAME|force:b|DELETE UC/storage-credentials/{name}
get|NAME||GET UC/storage-credentials/{name}
list||limit:i|GET* UC/storage-credentials
update|NAME|comment force:b isolation-mode new-name owner read-only:b skip-validation:b|PATCH UC/storage-credentials/{name}
validate||external-location-name read-only:b storage-credential-name url|POST UC/validate-storage-credentials|Test whether a storage credential opens a location
#system-schemas:system schema:Schemas with system tables, for example billing and access
disable|METASTORE_ID SCHEMA_NAME||DELETE UC/metastores/{metastore_id}/systemschemas/{schema_name}|Switch a system schema off
enable|METASTORE_ID SCHEMA_NAME|catalog-name|PUT UC/metastores/{metastore_id}/systemschemas/{schema_name}|Switch a system schema on
list|METASTORE_ID|limit:i|GET* UC/metastores/{metastore_id}/systemschemas
#tables:table:Tables and views, the third level of the names
create|NAME CATALOG_NAME SCHEMA_NAME TABLE_TYPE DATA_SOURCE_FORMAT STORAGE_LOCATION||POST UC/tables
delete|FULL_NAME||DELETE UC/tables/{full_name}
exists|FULL_NAME||GET UC/tables/{full_name}/exists|Say whether a table exists
get|FULL_NAME|include-browse:b include-delta-metadata:b include-manifest-capabilities:b|GET UC/tables/{full_name}
list|CATALOG_NAME SCHEMA_NAME|include-browse:b include-delta-metadata:b include-manifest-capabilities:b limit:i omit-columns:b omit-properties:b omit-username:b|GET* UC/tables
list-summaries|CATALOG_NAME|include-manifest-capabilities:b max-results:i schema-name-pattern table-name-pattern|GET* UC/table-summaries|List names and types of the tables of a catalog
#tag-policies:tag policy:Governed tags with the values that they allow
create-tag-policy|TAG_KEY|description|POST 2.1/tag-policies
delete-tag-policy|TAG_KEY||DELETE 2.1/tag-policies/{tag_key}
get-tag-policy|TAG_KEY||GET 2.1/tag-policies/{tag_key}
list-tag-policies||page-size:i|GET* 2.1/tag-policies
update-tag-policy|TAG_KEY UPDATE_MASK|description|PATCH 2.1/tag-policies/{tag_key}
#volumes:volume:Volumes, the place for files in a schema
create|CATALOG_NAME SCHEMA_NAME NAME VOLUME_TYPE|comment storage-location|POST UC/volumes
delete|NAME||DELETE UC/volumes/{name}
list|CATALOG_NAME SCHEMA_NAME|include-browse:b max-results:i|GET* UC/volumes
read|NAME|include-browse:b|GET UC/volumes/{name}
update|NAME|comment new-name owner|PATCH UC/volumes/{name}
#workspace-bindings:binding:Which workspaces may open a catalog, a location or a credential
get-bindings|SECURABLE_TYPE SECURABLE_NAME|max-results:i|GET* UC/bindings/{securable_type}/{securable_name}|List the workspaces that may open an object
update-bindings|SECURABLE_TYPE SECURABLE_NAME||PATCH UC/bindings/{securable_type}/{securable_name}|Let more or fewer workspaces open an object
@Delta Sharing
#providers:provider:Organizations that share data with you
create|NAME AUTHENTICATION_TYPE|comment recipient-profile-str|POST UC/providers
delete|NAME||DELETE UC/providers/{name}
get|NAME||GET UC/providers/{name}
list||data-provider-global-metastore-id limit:i|GET* UC/providers
list-shares|NAME|limit:i|GET* UC/providers/{name}/shares|List the shares of a provider
update|NAME|comment new-name owner recipient-profile-str|PATCH UC/providers/{name}
#recipients:recipient:Organizations that get data from you
create|NAME AUTHENTICATION_TYPE|comment data-recipient-global-metastore-id expiration-time:i owner sharing-code|POST UC/recipients
delete|NAME||DELETE UC/recipients/{name}
get|NAME||GET UC/recipients/{name}
list||data-recipient-global-metastore-id max-results:i|GET* UC/recipients
share-permissions|NAME|max-results:i|GET UC/recipients/{name}/share-permissions|List the shares that a recipient may read
update|NAME|comment expiration-time:i new-name owner|PATCH UC/recipients/{name}
#shares:share:Shares, the packages of tables, volumes and models for recipients
create|NAME|comment storage-root|POST UC/shares
delete|NAME||DELETE UC/shares/{name}
get|NAME|include-shared-data:b|GET UC/shares/{name}
list-shares||max-results:i|GET* UC/shares|List the shares
share-permissions|NAME|max-results:i|GET UC/shares/{name}/permissions|Show which recipients may read a share
update|NAME|comment new-name owner storage-root|PATCH UC/shares/{name}|Change a share or the objects in it
update-permissions|NAME|omit-permissions-list:b|PATCH UC/shares/{name}/permissions|Let recipients read a share, or stop that
@Settings
#notification-destinations:notification destination:Places for messages outside the workspace: email, Slack, Teams, webhook, PagerDuty
create||display-name|POST 2.0/notification-destinations
delete|ID||DELETE 2.0/notification-destinations/{id}
get|ID||GET 2.0/notification-destinations/{id}
list||page-size:i|GET* 2.0/notification-destinations
update|ID|display-name|PATCH 2.0/notification-destinations/{id}
#token-management:token:Access tokens of all people, for admins
create-obo-token|APPLICATION_ID|comment lifetime-seconds:i|POST 2.0/token-management/on-behalf-of/tokens|Create a token for a service principal
delete|TOKEN_ID||DELETE 2.0/token-management/tokens/{token_id}
get|TOKEN_ID||GET 2.0/token-management/tokens/{token_id}
get-permission-levels|||GET 2.0/permissions/authorization/tokens/permissionLevels
get-permissions|||GET 2.0/permissions/authorization/tokens
list||created-by-id:i created-by-username|GET* 2.0/token-management/tokens
set-permissions|||PUT 2.0/permissions/authorization/tokens
update-permissions|||PATCH 2.0/permissions/authorization/tokens
#tokens:token:Your own access tokens
create||comment lifetime-seconds:i|POST 2.0/token/create|Create a token; its value is shown only now
delete|TOKEN_ID||POST 2.0/token/delete|Revoke a token
list|||GET* 2.0/token/list
#workspace-conf::Older settings of the workspace
get-status|KEYS||GET 2.0/workspace-conf|Show settings; KEYS is a list with commas
set-status|||PATCH 2.0/workspace-conf|Change settings; they come with --json
`;
  // what the options mean
  const FL = {
    comment: 'Text that describes the object', owner: 'New owner: a user, a group or the application ID of a service principal', 'new-name': 'New name', force: 'Do it even if the object is still used or not empty', 'include-browse': 'Also show objects for which you only have BROWSE', limit: 'Stop after this number of results', 'max-results': 'Number of results per request', 'page-size': 'Number of results per request', 'storage-root': 'Cloud path for the managed tables', 'storage-location': 'Cloud path of the data', 'no-wait': 'Come back at once and do not wait for the end', timeout: 'Longest time to wait (default 20m0s)', name: 'Name', url: 'Path in cloud storage', path: 'Folder in the workspace', recursive: 'Also delete everything in the folder', overwrite: 'Replace files that exist', 'read-only': 'Allow reading only', 'skip-validation': 'Do not test the access first', fallback: 'Try the credential of the location when the own one fails', principal: 'Only this user, group or service principal', 'isolation-mode': 'Who may open it. Supported values: [ISOLATED, OPEN]', 'enable-predictive-optimization': 'Supported values: [DISABLE, ENABLE, INHERIT]', 'personal-access-token': 'Token of the Git provider', 'git-username': 'User name at the Git provider', 'git-email': 'Email address at the Git provider', branch: 'Branch to switch to', tag: 'Tag to switch to', 'path-prefix': 'Only Git folders below this path', 'initial-manage-principal': 'Who gets MANAGE at the start; "users" means everybody', 'scope-backend-type': 'Supported values: [AZURE_KEYVAULT, DATABRICKS]', attributes: 'Only these attributes, with commas', 'excluded-attributes': 'Without these attributes, with commas', filter: 'Condition, for example: displayName eq "admins"', 'sort-by': 'Attribute for the order', 'sort-order': 'Supported values: [ascending, descending]', count: 'Number of results per request', 'start-index': 'Number of the first result', active: 'Whether the person may sign in', 'display-name': 'Name that people see', 'user-name': 'Email address', 'application-id': 'ID of the application', 'auto-stop-mins': 'Minutes without work until it stops', 'cluster-size': 'Size, for example "2X-Small" or "Medium"', 'enable-serverless-compute': 'Use serverless compute', 'max-num-clusters': 'Most clusters at the same time', 'min-num-clusters': 'Fewest clusters while it runs', 'spot-instance-policy': 'Supported values: [COST_OPTIMIZED, RELIABILITY_OPTIMIZED]', 'warehouse-type': 'Supported values: [CLASSIC, PRO]', 'run-as-user-id': 'Check the rights of this user', 'lifetime-seconds': 'Seconds until the token expires', 'created-by-id': 'Only tokens of the user with this ID', 'created-by-username': 'Only tokens of this user', 'include-metrics': 'Also show times and sizes', 'tag-value': 'Value of the tag', description: 'Text that describes the tag', 'auto-resolve-display-name': 'Take another name if there is already an object with this one', 'parent-path': 'Folder in the workspace', 'custom-summary': 'Own subject of the messages', 'custom-description': 'Own text of the messages', 'run-as-user-name': 'Run with the rights of this user', purge: 'Delete it for good', 'catalog-name': 'Only this catalog', 'schema-name': 'Only this schema', 'include-aliases': 'Also show the aliases', 'credential-name': 'Name of the storage credential', 'enable-file-events': 'Use file events', 'include-unbound': 'Also show locations that this workspace may not open', 'when-condition': 'SQL condition on tags', 'on-securable-type': 'Type of the object that gets the policy', 'on-securable-fullname': 'Full name of the object that gets the policy', 'update-mask': 'Fields to change, with commas', 'include-inherited': 'Also show policies from the levels above', 'schema-name-pattern': 'Pattern with % and _ for the schema', 'table-name-pattern': 'Pattern with % and _ for the table', 'omit-columns': 'Leave the columns out', 'omit-properties': 'Leave the properties out', 'omit-username': 'Leave owner and users out', 'include-delta-metadata': 'Also show data about Delta', 'include-manifest-capabilities': 'Also show the capabilities', 'sharing-code': 'One-time code of the recipient', 'data-recipient-global-metastore-id': 'Metastore ID of the recipient', 'data-provider-global-metastore-id': 'Metastore ID of the provider', 'expiration-time': 'When the token expires, in milliseconds since 1970', 'recipient-profile-str': 'Content of the credential file', 'include-shared-data': 'Also show the objects in the share', 'omit-permissions-list': 'Do not print the result', 'external-location-name': 'Name of the external location', 'storage-credential-name': 'Name of the storage credential', 'connection-name': 'Name of the connection', 'provider-name': 'Name of the provider', 'share-name': 'Name of the share', filepath: 'Path of the YAML file with the libraries', 'base-environment-type': 'Supported values: [CPU, GPU]', 'request-id': 'Own ID against double creation', 'workspace-base-environment-id': 'Own ID for the new environment', 'cpu-workspace-base-environment': 'Base environment for CPU', 'gpu-workspace-base-environment': 'Base environment for GPU', 'notebooks-modified-after': 'Only notebooks that changed after this time, in milliseconds since 1970', purpose: 'Supported values: [SERVICE, STORAGE]',
    file: 'Path on this computer', format: 'Supported values: [AUTO, DBC, HTML, JUPYTER, RAW, SOURCE]', language: 'Supported values: [PYTHON, R, SCALA, SQL]', content: 'Content in Base64', absolute: 'Show the whole paths', long: 'Show type, size and time too', 'bytes-value': 'The value in Base64', 'string-value': 'The value as text', sensitive: 'Show secret values too', 'dry-run': 'Only show what would happen', exclude: 'Patterns of files to leave out', 'exclude-from': 'File with patterns to leave out', include: 'Patterns of files to take in any case', 'include-from': 'File with patterns to take in any case', full: 'Copy everything again', interval: 'Time between two looks at the files, with --watch (default 1s)', watch: 'Stay here and copy every change', host: 'Address of the workspace', profile: 'Name of the profile', 'no-descriptions': 'Leave the descriptions out', shell: 'Supported values: [bash, fish, powershell, zsh]', 'auto-approve': 'Do not ask', 'skip-validate': 'Do not test the profiles', 'force-refresh': 'Get a new token in any case', 'account-id': 'ID of the account',
  };

  /* ---------- from the table to commands ---------- */
  const flags = t => t ? t.split(' ').map(x => { const [n, k = '', short] = x.split(':'); return { n, k, short }; }) : [];
  const about = (c, n, all) => { const v = c.split('-')[0]; const an = /^[aeio]/i.test(n) ? 'an' : 'a'; if (c === 'get-permission-levels') return 'List the permission levels that this kind of object has'; if (c === 'get-permissions') return 'Show who has which permission'; if (c === 'set-permissions') return 'Replace all permissions'; if (c === 'update-permissions') return 'Add or change single permissions'; return { create: `Create ${an} ${n}`, delete: `Delete ${an} ${n}`, get: `Show one ${n}`, read: `Show one ${n}`, list: `List ${all}`, update: `Change ${an} ${n}` }[v] || c; };
  const many = n => /tag of/.test(n) ? 'tags' : /y$/.test(n) ? n.slice(0, -1) + 'ies' : n + 's';
  let head = 'Additional Commands';
  const add = (g, l) => { const [c, a, f, r, d] = l.split('|'); const G = CMDS[g]; const m = /^(\w+)(\*?) (.+)$/.exec(r || ''); G.c[c] = { a: a ? a.split(' ') : [], f: flags(f), v: m && m[1], it: !!(m && m[2]), p: m && '/api/' + m[3].replace(/^UC/, '2.1/unity-catalog').replace(/^ACC(1?)/, (_, k) => `2.${k || 0}/accounts/{account_id}`), d: d || about(c, G.n, many(G.n)) }; return G.c[c]; };
  // a group inside a group has the names of both: 'account users'
  const group = (n, one, d, h = head) => { if (!HEADS.includes(h) && !n.includes(' ')) HEADS.push(h); return CMDS[n] = { h, n: one, d, c: {} }; };
  { let g = ''; TAB.trim().split('\n').forEach(l => { if (l[0] === '@') { head = l.slice(1); return; } if (l[0] === '#') { const [n, one, ...d] = l.slice(1).split(':'); g = n; group(n, one, d.join(':')); return; } add(g, l); }); head = 'Additional Commands'; }

  const tops = () => Object.keys(CMDS).filter(n => !n.includes(' ')); const under = g => Object.keys(CMDS).filter(n => n.startsWith(g + ' ') && !n.slice(g.length + 1).includes(' ')); const last = n => n.split(' ').pop();

  /* ---------- texts for people ---------- */
  const GLOBAL = [{ n: 'debug', k: 'b', d: 'enable debug logging' }, { n: 'output', short: 'o', t: 'type', d: 'output type: text or json (default text)' }, { n: 'profile', short: 'p', d: '~/.databrickscfg profile' }, { n: 'target', short: 't', d: 'bundle target to use (if applicable)' }];
  const HID = ['log-file', 'log-level', 'log-format', 'progress-format'].map(n => ({ n })).concat({ n: 'help', k: 'b', short: 'h' });
  const KT = { b: '', i: ' int', d: ' duration', l: ' strings', '': ' string' };
  const cols = (L, gap = 2) => { const w = Math.max(0, ...L.map(x => x[0].length)); return L.map(([a, b]) => (a.padEnd(w + gap) + b).trimEnd() + '\n').join(''); };
  const flagText = L => cols(L.map(f => [`  ${f.short ? `-${f.short}, ` : '    '}--${f.n}${f.t ? ' ' + f.t : KT[f.k || '']}`, f.d || FL[f.n] || '']), 3);
  const useOf = (g, c, x) => `databricks ${g}${c ? ' ' + c : ''}${x.a.length ? ' ' + x.a.join(' ') : ''}${x.opt ? ' ' + x.opt : ''} [flags]`;
  const usage = (g, c, x) => `Usage:\n  ${useOf(g, c, x)}\n\nFlags:\n${flagText([...x.f, ...(x.v && x.v !== 'GET' && x.v !== 'DELETE' ? [{ n: 'json', t: 'JSON', d: 'either inline JSON string or @path/to/file.json with request body' }] : []), { n: 'help', short: 'h', k: 'b', d: `help for ${c || last(g)}` }].sort((a, b) => a.n < b.n ? -1 : 1))}\nGlobal Flags:\n${flagText(GLOBAL)}`;
  const subs = G => Object.keys(G.c).sort().map(c => ['  ' + c, G.c[c].d]);
  const groupUse = g => { const U = under(g).sort(); const H1 = [...new Set(U.map(n => CMDS[n].h))]; const w = Math.max(0, ...U.map(n => last(n).length)) + 2; return `Usage:\n  databricks ${g} [command]\n\n${H1.map(h => `${h}:\n${U.filter(n => CMDS[n].h === h).map(n => `  ${last(n).padEnd(w)}${CMDS[n].d}\n`).join('')}\n`).join('')}${Object.keys(CMDS[g].c).length ? `Available Commands:\n${cols(subs(CMDS[g]))}\n` : ''}Flags:\n  -h, --help   help for ${last(g)}\n\nGlobal Flags:\n${flagText(GLOBAL)}\nUse "databricks ${g} [command] --help" for more information about a command.\n`; };
  const rootUse = () => { const w = Math.max(...tops().map(n => n.length)) + 2; return `Usage:\n  databricks [command]\n${[...HEADS.filter(h => h !== 'Additional Commands'), 'Additional Commands'].map(h => `\n${h}:\n${tops().filter(n => CMDS[n].h === h).sort().map(n => `  ${n.padEnd(w)}${CMDS[n].d}\n`).join('')}`).join('')}\nFlags:\n${flagText([...GLOBAL, { n: 'help', short: 'h', k: 'b', d: 'help for databricks' }, { n: 'version', short: 'v', k: 'b', d: 'version for databricks' }].sort((a, b) => a.n < b.n ? -1 : 1))}\nUse "databricks [command] --help" for more information about a command.\n`; };

  /* ---------- the command line ---------- */
  const err = (m, more) => { throw Object.assign(new Error(m), { cli: true, more }); };
  const dist = (a, b) => { const D = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = D[0]; D[0] = i; for (let j = 1; j <= b.length; j++) { const t = D[j]; D[j] = Math.min(D[j] + 1, D[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return D[b.length]; };
  const like = (w, L) => L.filter(x => dist(w, x) <= 2 || x.startsWith(w)).sort(); const unknown = (w, at, L) => { const l = like(w, L); return err(`unknown command "${w}" for "${at}"${l.length ? `\n\nDid you mean this?\n${l.map(x => `\t${x}\n`).join('')}` : ''}`); };
  // options of a command and of all commands -> { r: the other words, f: { option: value } }
  const read = (a, L, use) => {
    const f = {}; const r = []; const at = n => L.find(x => x.n === n); const bad = m => err(m, use && use());
    const put = (x, v, how) => { if (x.k === 'b') { if (v !== undefined && !/^(true|false|1|0|t|f)$/i.test(v)) bad(`invalid argument "${v}" for "${how}" flag: strconv.ParseBool: parsing "${v}": invalid syntax`); f[x.n] = v === undefined ? true : /^(true|1|t)$/i.test(v); } else if (x.k === 'i') { if (!/^-?\d+$/.test(v)) bad(`invalid argument "${v}" for "${how}" flag: strconv.ParseInt: parsing "${v}": invalid syntax`); f[x.n] = Number(v); } else if (x.k === 'l') f[x.n] = [...(f[x.n] || []), ...v.split(',')]; else if (x.k === 'd') { const m = /^(\d+(?:\.\d+)?(?:ms|s|m|h))+$/.test(v); if (!m) bad(`invalid argument "${v}" for "${how}" flag: time: invalid duration "${v}"`); f[x.n] = [...v.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h)/g)].reduce((t, y) => t + y[1] * { ms: 1, s: 1e3, m: 6e4, h: 36e5 }[y[2]], 0); } else f[x.n] = v; };
    for (let i = 0; i < a.length; i++) {
      const w = a[i]; if (w === '--') { r.push(...a.slice(i + 1)); break; } if (w[0] !== '-' || w === '-') { r.push(w); continue; }
      if (w.startsWith('--')) { const m = /^--([^=]+)(?:=([\s\S]*))?$/.exec(w); const x = m && at(m[1]); if (!x) bad(`unknown flag: --${m ? m[1] : ''}`); if (x.k === 'b') put(x, m[2], `--${x.n}`); else { const v = m[2] !== undefined ? m[2] : a[++i]; if (v === undefined) bad(`flag needs an argument: --${x.n}`); put(x, v, `${x.short ? `-${x.short}, ` : ''}--${x.n}`); } continue; }
      for (let j = 1; j < w.length; j++) { const x = L.find(y => y.short === w[j]); if (!x) bad(`unknown shorthand flag: '${w[j]}' in ${w}`); const how = `-${x.short}, --${x.n}`; if (x.k === 'b') { put(x, undefined, how); continue; } let v = w.slice(j + 1).replace(/^=/, ''); if (!v) v = a[++i]; if (v === undefined) bad(`flag needs an argument: '${w[j]}' in ${w}`); put(x, v, how); break; }
    } return { r, f };
  };

  /* ---------- results ---------- */
  const C = { h: '34', g: '32', b: '34', c: '36', y: '33', r: '31', m: '35' };
  // JSON with colours for the terminal
  const jsonText = (v, tty) => { const t = AP.text(v, 2); return (tty ? t.split('\n').map(l => l.replace(/^(\s*)(?:("(?:[^"\\]|\\.)*")(: ))?("(?:[^"\\]|\\.)*")?/, (m, a, k, d, s) => `${a}${k ? `\x1b[34;1m${k}\x1b[0m${d}` : ''}${s ? `\x1b[32m${s}\x1b[0m` : ''}`)).join('\n') : t) + '\n'; };
  // far: the command is for the account (true), for a workspace (false) or for both (null)
  const context = (io, s, x, f, o, far = false) => { const c = { io, s, w: s.w, x, f, o, far, tty: !!io.tty }; c.tint = (k, t) => c.tty && t !== '' ? `\x1b[${C[k]}m${t}\x1b[0m` : String(t); c.out = t => io.out(t); c.json = v => io.out(jsonText(v, c.tty)); c.say = (v, t) => o === 'json' ? c.json(v) : c.out(t);
    // rows with the headings of the table. K: [[heading, field or function, colour] …]
    c.table = (K, L) => { const T = L.map(r => K.map(k => { const v = typeof k[1] === 'function' ? k[1](r) : r[k[1]]; return v === undefined || v === null ? '' : String(v).replace(/\s*\n\s*/g, ' '); })); if (K.some(k => k[0])) T.unshift(K.map(k => k[0])); const W = K.map((_, i) => Math.max(0, ...T.map(r => r[i].length)) + 2); c.out(T.map((r, y) => r.map((v, i) => { const hd = y === 0 && K.some(k => k[0]); const k = hd ? 'h' : K[i][2]; return (k ? c.tint(k, v) : v) + (i < r.length - 1 ? ' '.repeat(W[i] - v.length) : ''); }).join('').trimEnd() + '\n').join('')); };
    c.call = async (v, p, y = {}) => { const g = c.me = c.me || DX.cli.sign(s, far); const r = g.a ? await DX.accApi(g.a, v, p.replace('{account_id}', g.a.id), { ...y, as: g.who }) : await AP.call(g.w, v, p, g.who ? { ...y, as: g.who, act: g.who } : y); H.need(s); if (r.error) err(r.error.message); return r.bytes !== undefined ? r : r.json; };
    c.list = async (p, q = {}, lim = 0, post) => { const L = []; let tok = ''; for (;;) { const y = tok ? { ...q, page_token: tok } : q; const r = await c.call(post ? 'POST' : 'GET', p, post ? { body: y } : { query: y }); if (Array.isArray(r)) return lim ? r.slice(0, lim) : r; const k = r.Resources ? 'Resources' : Object.keys(r).find(z => Array.isArray(r[z])); const l = k ? r[k] : []; L.push(...l); if (lim && L.length >= lim) return L.slice(0, lim); if (k === 'Resources') { if (!l.length || (q.startIndex || 1) - 1 + l.length >= r.totalResults || q.count) return L; q = { ...q, startIndex: (q.startIndex || 1) + l.length }; continue; } tok = r.next_page_token; if (!tok) return L; } };
    // waits until ok(answer) is true; in the terminal with a small moving sign
    c.wait = async (get, ok, text, ms = 12e5) => { const t0 = Date.now(); let i = 0; try { for (;;) { const r = await get(); if (ok(r)) return r; if (Date.now() - t0 > ms) err('timed out: ' + (typeof text === 'function' ? text() : text)); for (let k = 0; k < 5; k++) { if (c.tty) io.err(`\r${c.tint('g', '⣾⣽⣻⢿⡿⣟⣯⣷'[i++ % 8])} ${typeof text === 'function' ? text() : text}`); await new Promise(z => setTimeout(z, 100)); H.need(s); } } } finally { if (c.tty) io.err('\r\x1b[K'); } };
    c.read = async p => { try { return await s.data(() => s.fs.read(H.path(s, p))); } catch (e) { if (!e.no) throw e; return err(`open ${p}: ${e.no === 'EISDIR' ? 'is a directory' : e.no === 'EACCES' ? 'permission denied' : 'no such file or directory'}`); } };
    c.body = async t => { if (t === undefined) return {}; const f1 = t[0] === '@' ? t.slice(1) : ''; const v = f1 ? H.text(await c.read(f1)) : t; try { return JSON.parse(v); } catch (e) { const m = /position (\d+)/.exec(e.message); const n = m ? Number(m[1]) : v.length; const u = v.slice(0, n).split('\n'); return err(`error decoding JSON at ${f1 || '(inline)'}:${u.length}:${u[u.length - 1].length + 1}: ${v[n] === undefined ? 'unexpected end of JSON input' : `invalid character '${v[n]}'`}`); } };
    return c; };
  const iso = ms => new Date(Number(ms)).toISOString().replace(/\.\d+Z$/, 'Z'); const grp = r => (r.groups || []).map(z => z.display).join(' '); const act = r => r.active === false ? 'DISABLED' : 'ACTIVE';
  // the tables of the lists; every other list is printed as JSON
  const TABLES = {
    'catalogs list': [['Name', 'name', 'g'], ['Type', 'catalog_type', 'b'], ['Comment', 'comment']], 'schemas list': [['Full Name', 'full_name', 'g'], ['Owner', 'owner', 'c'], ['Comment', 'comment']], 'tables list': [['Full Name', 'full_name', 'g'], ['Table Type', 'table_type', 'b']], 'external-locations list': [['Name', 'name', 'g'], ['Credential', 'credential_name', 'c'], ['URL', 'url']], 'storage-credentials list': [['ID', 'id', 'g'], ['Name', 'name', 'c'], ['Credentials', r => r.aws_iam_role ? r.aws_iam_role.role_arn : r.databricks_gcp_service_account ? r.databricks_gcp_service_account.email : r.azure_managed_identity ? r.azure_managed_identity.access_connector_id : r.azure_service_principal ? r.azure_service_principal.application_id : '']], 'metastores list': [['ID', 'metastore_id', 'g'], ['Name', 'name', 'c'], ['Region', 'region']],
    'warehouses list': [['ID', 'id', 'g'], ['Name', 'name', 'c'], ['Size', 'cluster_size', 'c'], ['State', 'state', 'b']], 'queries list': [['ID', 'id', 'g'], ['Name', 'display_name', 'c'], ['Author', 'owner_user_name', 'c']], 'alerts list': [['ID', 'id', 'g'], ['Name', 'display_name', 'c'], ['State', 'state']],
    'workspace list': [['ID', 'object_id', 'g'], ['Type', 'object_type', 'b'], ['Language', 'language', 'c'], ['Path', 'path', 'c']], 'repos list': [['', 'id', 'g'], ['', 'path'], ['', 'branch', 'b'], ['', 'url', 'c']], 'secrets list-scopes': [['Scope', 'name', 'g'], ['Backend Type', 'backend_type', 'b']], 'secrets list-secrets': [['Key', 'key', 'g'], ['Last Updated Timestamp', 'last_updated_timestamp']], 'secrets list-acls': [['Principal', 'principal', 'g'], ['Permission', 'permission', 'c']],
    'tokens list': [['ID', 'token_id', 'g'], ['Expiry time', r => r.expiry_time > 0 ? iso(r.expiry_time) : 'never', 'c'], ['Comment', 'comment', 'c']], 'token-management list': [['ID', 'token_id', 'g'], ['Created By', 'created_by_username', 'c'], ['Comment', 'comment', 'c']],
    'users list': [['', 'id', 'g'], ['', 'userName'], ['', grp], ['', act, 'g']], 'groups list': [['', 'id', 'g'], ['', 'displayName']], 'service-principals list': [['', 'id', 'g'], ['', 'applicationId'], ['', 'displayName'], ['', grp], ['', act, 'g']],
  };

  /* ---------- a command of the table ---------- */
  const snake = t => t.toLowerCase().replace(/-/g, '_'); const camel = t => snake(t).replace(/_(\w)/g, (_, x) => x.toUpperCase());
  const JS = ['EVALUATION', 'SCHEDULE', 'TO_PRINCIPALS']; const NOREQ = ['no-wait', 'timeout', 'limit', 'json', 'output', 'debug', 'profile', 'target', 'help', ...HID.map(x => x.n)];
  const byPath = async (c, v) => { if (/^\d+$/.test(v)) return v; const p = v.replace(/^\/Workspace\//, '/'); const l = await c.list('/api/2.0/repos', { path_prefix: p }); const r = l.find(x => x.path.replace(/^\/Workspace\//, '/') === p); return r ? AP.text(r.id) : err(`failed to look up repo by path: repo at path ${v} not found`); };
  const WHS = (st, t) => ({ id: 'id', p: id => `/api/2.0/sql/warehouses/${id}`, ok: z => z.state === st, t }); const LONG = { // commands that go on for a while: how to look at the state and when it is done
    'warehouses start': WHS('RUNNING', 'Starting the SQL warehouse'), 'warehouses create': WHS('RUNNING', 'Starting the SQL warehouse'), 'warehouses stop': WHS('STOPPED', 'Stopping the SQL warehouse'),
  };
  const table = async (c, g, n, x, r) => {
    const f = c.f; let b = x.v !== 'GET' && x.v !== 'DELETE' ? await c.body(f.json) : {}; if (f.json !== undefined && r.length && Object.keys(b).length && x.a.some(a => !x.p.includes(`{${snake(a).replace('_or_path', '')}}`)) && r.length === x.a.length && x.v === 'POST') err(`when --json flag is specified, no positional arguments are required. Provide '${x.a.map(snake).join("', '")}' in your JSON input`);
    const scim = /\/scim\//.test(x.p); const nm = scim ? camel : snake; const V = {}; x.a.forEach((a, i) => { if (r[i] === undefined) return; let v = r[i]; if (JS.includes(a)) { try { v = JSON.parse(v); } catch (e) { if (a === 'TO_PRINCIPALS') v = v.split(','); else err(`invalid ${a}: ${v}`); } } V[nm(a)] = v; }); x.f.forEach(o => { if (f[o.n] !== undefined && !NOREQ.includes(o.n)) V[nm(o.n)] = f[o.n]; });
    if (V.repo_id_or_path !== undefined) { V.repo_id = await byPath(c, V.repo_id_or_path); delete V.repo_id_or_path; }
    const p = x.p.replace(/\{(\w+)\}/g, (_, k) => { if (k === 'account_id') return _; const v = V[k]; delete V[k]; return /environments\/v1/.test(x.p) ? String(v) : encodeURIComponent(v); }); const q = {}; if (x.v === 'GET' || x.v === 'DELETE') Object.assign(q, V); else { if (V.update_mask !== undefined && !/sql\/(queries|alerts)/.test(p)) { q.update_mask = V.update_mask; delete V.update_mask; } b = { ...b, ...V }; }
    if (x.it) { const l = await c.list(p, x.v === 'POST' ? b || {} : q, f.limit || 0, x.v === 'POST'); const K = TABLES[`${g} ${n}`]; if (K && c.o !== 'json') c.table(K, l); else c.json(l); return 0; }
    let v = await c.call(x.v, p, { query: q, body: b }); const lg = LONG[`${g} ${n}`]; if (lg) { const id = v[lg.id] || r[0]; const get = () => c.call('GET', lg.p(id)); v = f['no-wait'] ? n === 'create' ? v : {} : await c.wait(get, lg.ok, lg.t, f.timeout); } else if (/^workspace-base-environments\/.*\/operations\//.test(v.name || '') && !f['no-wait'] && v.done === false) v = await c.wait(() => c.call('GET', `/api/environments/v1/${v.name}`), z => z.done, 'Building the base environment', f.timeout);
    if (Object.keys(v).length || (x.v === 'GET' && !/exists$/.test(n))) c.json(v); return 0;
  };

  /* ---------- commands with code of their own ---------- */
  const OWN = (g, l, run, more = {}) => { const x = add(g, l + '||'); x.run = run; Object.assign(x, more); if (l.split('|')[3] !== undefined) x.d = l.split('|')[3]; x.v = more.v || null; return x; }; const solo = (n, l, d, run, more = {}) => { const G = group(n, '', d, 'Additional Commands'); const [a, f] = l.split('|'); G.solo = { a: a ? a.split(' ') : [], f: flags(f || ''), d, run, ...more }; };
  // files. dbfs:/Volumes/… is in the workspace, everything else is on this computer (where /Volumes and /Workspace are folders too)
  const far = p => /^dbfs:/i.test(p); const FS = { ENOENT: 'file does not exist', EACCES: 'permission denied', EEXIST: 'file already exists', ENOTEMPTY: 'directory not empty', EISDIR: 'not a regular file', ENOTDIR: 'not a directory' };
  const place = async (c, p) => { if (!far(p)) { const q = p.replace(/^file:(\/\/)?/, ''); return { n: q.replace(/(.)\/+$/, '$1'), p: H.path(c.s, q), pre: '' }; } const q = H.path(c.s, '/' + p.slice(5).replace(/^\/+/, '')); if (!/^\/Volumes(\/|$)/.test(q)) await c.call('GET', '/api/2.0/dbfs/get-status', { query: { path: q } }); return { n: 'dbfs:' + q, p: q, pre: 'dbfs:' }; };
  const io1 = async (c, f, p) => { try { return await c.s.data(f); } catch (e) { if (!e.no) throw e; return err(`${FS[e.no] || e.no}: ${p}`); } };
  const base = p => p.split('/').filter(Boolean).pop() || ''; const join = (a, b) => a.replace(/\/$/, '') + '/' + b;
  OWN('fs', 'cat|FILE_PATH||Print the content of a file', async (c, [a]) => { const p = await place(c, a); const st = c.s.fs.stat(p.p); if (!st) err(`file does not exist: ${p.p}`); if (st.dir) err(`not a regular file: ${p.p}`); c.out(await io1(c, () => c.s.fs.read(p.p), p.p)); });
  OWN('fs', 'ls|DIR_PATH|absolute:b long:b:l|List the files of a directory', async (c, [a]) => { const p = await place(c, a); const st = c.s.fs.stat(p.p); if (!st) err(`no such directory: ${p.p}`); if (!st.dir) err(`not a directory: ${p.p}`); const L = (await io1(c, () => c.s.fs.list(p.p), p.p)).sort().map(n => { const t = c.s.fs.stat(join(p.p, n)) || {}; return { name: c.f.absolute ? join(p.n, n) : n, is_directory: !!t.dir, size: t.dir ? 0 : t.size || 0, last_modified: iso(t.at || Date.now()) }; }); if (c.o === 'json') return c.json(L); c.out(L.map(r => (c.f.long ? `${r.is_directory ? 'DIRECTORY ' : 'FILE      '}${r.size} ${r.last_modified} ` : '') + r.name + '\n').join('')); return 0; });
  OWN('fs', 'mkdir|DIR_PATH||Create a directory and the directories above it', async (c, [a]) => { const p = await place(c, a); let q = ''; for (const n of p.p.split('/').filter(Boolean)) { q += '/' + n; const st = c.s.fs.stat(q); if (st && !st.dir) err(`not a directory: ${q}`); if (!st) await io1(c, () => c.s.fs.mkdir(q), q); } });
  const walk = (c, p, f, r = '') => { c.s.fs.list(p).sort().forEach(n => { const q = join(p, n); const st = c.s.fs.stat(q) || {}; const k = r ? `${r}/${n}` : n; if (f(k, q, st) !== false && st.dir) walk(c, q, f, k); }); };
  OWN('fs', 'rm|PATH|recursive:b:r|Remove a file, or a directory with --recursive', async (c, [a]) => { const p = await place(c, a); const st = c.s.fs.stat(p.p); if (!st) err(`file does not exist: ${p.p}`); if (st.dir) { if (!c.f.recursive && c.s.fs.list(p.p).length) err(`directory not empty: ${p.p}`); await io1(c, () => c.s.fs.rmdir(p.p, true), p.p); } else await io1(c, () => c.s.fs.rm(p.p), p.p); });
  const dirs = async (c, p) => { let q = ''; for (const n of p.split('/').filter(Boolean)) { q += '/' + n; if (!c.s.fs.stat(q)) await io1(c, () => c.s.fs.mkdir(q), q); } };
  const copy1 = async (c, from, to, sn, tn) => { const show = (t, k) => c.o === 'json' ? c.out(AP.text({ source_path: sn, target_path: tn, type: k }) + '\n') : c.out(`${sn} -> ${tn}${t}\n`); const st = c.s.fs.stat(to); if (st && st.dir) err(`not a regular file: ${to}`); if (st && !c.f.overwrite) return show(' (skipped; already exists)', 'FILE_SKIPPED'); const d = await io1(c, () => c.s.fs.read(from), from); await io1(c, () => c.s.fs.write(to, d), to); show('', 'FILE_COPIED'); };
  OWN('fs', 'cp|SOURCE_PATH TARGET_PATH|overwrite:b recursive:b:r|Copy files or directories between this computer and a volume', async (c, [a, b]) => {
    const f = await place(c, a); const t = await place(c, b); const st = c.s.fs.stat(f.p); if (!st) err(far(a) ? `no such file or directory: ${f.p}` : `stat ${f.n}: no such file or directory`); const tt = c.s.fs.stat(t.p);
    if (!st.dir) { const inn = /\/$/.test(b) || (tt && tt.dir); const to = inn ? join(t.p, base(f.p)) : t.p; if (!inn && !c.s.fs.stat(H.path(c.s, to + '/..'))) err(`no such directory: ${H.path(c.s, to + '/..')}`); if (inn && !tt) await dirs(c, t.p); return copy1(c, f.p, to, f.n, inn ? join(t.n, base(f.p)) : t.n); }
    if (!c.f.recursive) err(`source path ${f.n} is a directory. Please specify the --recursive flag`); const L = []; await dirs(c, t.p); walk(c, f.p, (k, q, x) => { L.push([k, q, x]); }); for (const [k, q, x] of L) { if (x.dir) await dirs(c, join(t.p, k)); else await copy1(c, q, join(t.p, k), join(f.n, k), join(t.n, k)); } return 0; });

  // notebooks and files between the workspace and this computer
  const EXT = { PYTHON: '.py', SQL: '.sql', SCALA: '.scala', R: '.r' }; const un64 = t => DXF.unb64(t || ''); const b64 = v => DXF.b64(typeof v === 'string' ? new TextEncoder().encode(v) : v); const wsp = p => '/' + p.replace(/^\/Workspace(?=\/|$)/, '').replace(/^\/+/, '');
  OWN('workspace', 'export|SOURCE_PATH|file format|Export a notebook or file to the screen or into --file', async (c, [p]) => { const r = await c.call('GET', '/api/2.0/workspace/export', { query: { path: p, format: c.f.format || 'SOURCE' } }); const d = un64(r.content); if (c.f.file) { await io1(c, () => c.s.fs.write(H.path(c.s, c.f.file), WF.text(d) ?? d), c.f.file); return 0; } if (c.o === 'json') return c.json(r); c.out(WF.text(d) ?? d); return 0; });
  OWN('workspace', 'import|TARGET_PATH|content file format language overwrite:b|Import a notebook or file into the workspace', async (c, [p]) => { const b = await c.body(c.f.json); let d = c.f.content; if (c.f.file) d = b64(await c.read(c.f.file)); if (d === undefined && b.content === undefined) err('either --file, --content or --json is needed'); if (c.f.format && !/^(AUTO|DBC|HTML|JUPYTER|RAW|SOURCE)$/.test(c.f.format)) err(`invalid argument "${c.f.format}" for "--format" flag: value must be one of "AUTO", "DBC", "HTML", "JUPYTER", "RAW", "SOURCE"`); await c.call('POST', '/api/2.0/workspace/import', { body: { ...b, path: p, ...(d !== undefined ? { content: d } : {}), format: c.f.format || b.format || 'SOURCE', ...(c.f.language ? { language: c.f.language } : {}), ...(c.f.overwrite ? { overwrite: true } : {}) } }); }, { v: 'POST' });
  const event = (c, a, b, skip) => c.o === 'json' ? c.out(AP.text({ source_path: a, target_path: b, type: skip ? 'FILE_SKIPPED' : 'FILE_EXPORTED' }) + '\n') : c.out(`${a} -> ${b}${skip ? ' (skipped; already exists)' : ''}\n`);
  OWN('workspace', 'export-dir|SOURCE_PATH TARGET_PATH|overwrite:b|Export a folder with everything in it to this computer', async (c, [a, b]) => {
    const from = wsp(a).replace(/(.)\/$/, '$1'); const st = await c.call('GET', '/api/2.0/workspace/get-status', { query: { path: from } }); if (!/^(DIRECTORY|REPO)$/.test(st.object_type)) err(`not a directory: ${from}`); const to = H.path(c.s, b); await dirs(c, to); if (c.o !== 'json') c.out(`Exporting files from ${from}\n`);
    const go = async (p, t) => { for (const o of await c.list('/api/2.0/workspace/list', { path: p })) { const n = base(o.path); if (/^(DIRECTORY|REPO)$/.test(o.object_type)) { await dirs(c, join(t, n)); await go(o.path, join(t, n)); continue; } if (!/^(NOTEBOOK|FILE)$/.test(o.object_type)) continue; const f = n + (o.object_type === 'NOTEBOOK' ? EXT[o.language] || '' : ''); const q = join(t, f); const say = join(b.replace(/(.)\/$/, '$1'), q.slice(to.length + 1)); if (c.s.fs.stat(q) && !c.f.overwrite) { event(c, o.path, say, true); continue; } const r = await c.call('GET', '/api/2.0/workspace/export', { query: { path: o.path, format: o.object_type === 'NOTEBOOK' ? 'SOURCE' : 'AUTO' } }); const d = un64(r.content); await io1(c, () => c.s.fs.write(q, WF.text(d) ?? d), q); event(c, o.path, say); } }; await go(from, to); if (c.o !== 'json') c.out('Export complete\n'); });
  const isBook = (n, d) => /\.ipynb$/i.test(n) || (/\.(py|sql|r|scala)$/i.test(n) && /^\S+ ?Databricks notebook source/.test(typeof d === 'string' ? d : WF.text(d) || ''));
  // one file goes into the workspace: a notebook without the end of its name
  const send = async (c, q, to, over) => { const d = await io1(c, () => c.s.fs.read(q), q); const nb = isBook(q, d); const path = nb ? to.replace(/\.\w+$/, '') : to; if (!over) { const r = await AP.call(c.w, 'GET', '/api/2.0/workspace/get-status', { query: { path } }); if (!r.error) return [path, true]; } await c.call('POST', '/api/2.0/workspace/import', { body: { path: nb ? to : path, format: 'AUTO', content: b64(d), overwrite: true } }); return [path, false]; };
  OWN('workspace', 'import-dir|SOURCE_PATH TARGET_PATH|overwrite:b|Import a directory of this computer with everything in it', async (c, [a, b]) => {
    const from = H.path(c.s, a); const st = c.s.fs.stat(from); if (!st) err(`stat ${a}: no such file or directory`); if (!st.dir) err(`not a directory: ${a}`); const to = wsp(b).replace(/(.)\/$/, '$1'); if (c.o !== 'json') c.out(`Importing files from ${a}\n`); await c.call('POST', '/api/2.0/workspace/mkdirs', { body: { path: to } }); const L = []; walk(c, from, (k, q, x) => { L.push([k, q, x]); });
    for (const [k, q, x] of L) { if (x.dir) { await c.call('POST', '/api/2.0/workspace/mkdirs', { body: { path: join(to, k) } }); continue; } const [p, skip] = await send(c, q, join(to, k), c.f.overwrite); event(c, join(a.replace(/(.)\/$/, '$1'), k), p, skip); } if (c.o !== 'json') c.out('Import complete\n'); });

  OWN('secrets', 'put-secret|SCOPE KEY|bytes-value string-value|Store a secret; without an option the value is asked for or comes from the pipe', async (c, [scope, key]) => { const b = await c.body(c.f.json); const f = c.f; if (f['string-value'] !== undefined && f['bytes-value'] !== undefined) err('cannot specify both --string-value and --bytes-value'); let v = f['bytes-value'] !== undefined ? { bytes_value: f['bytes-value'] } : f['string-value'] !== undefined ? { string_value: f['string-value'] } : null; if (!v && !Object.keys(b).length) { if (c.io.in !== null && c.io.in !== undefined) v = { string_value: H.text(c.io.in) }; else if (c.io.tin) { c.io.err('Please enter your secret value: '); const t = await c.io.tin.line({ hidden: true }); c.io.err('\n'); H.need(c.s); if (t === null) return 1; v = { string_value: t.replace(/\n$/, '') }; } else err('a value is needed: use --string-value or send it through a pipe'); } await c.call('POST', '/api/2.0/secrets/put', { body: { ...b, scope, key, ...v } }); return 0; }, { v: 'POST' });

  // any REST call
  group('api', 'call', 'Call any REST endpoint of the workspace'); ['get', 'post', 'put', 'patch', 'delete', 'head'].forEach(v => OWN('api', `${v}|PATH||Send a ${v.toUpperCase()} request`, async (c, [p]) => { const b = await c.body(c.f.json); if (/^\w+:\/\//.test(p)) p = new URL(p).pathname + new URL(p).search; const r = await c.call(v.toUpperCase(), p, { body: b }); if (v === 'head') return 0; if (r.bytes !== undefined) c.out(WF.text(r.bytes) ?? r.bytes); else c.json(r); return 0; }, { v: 'POST' }));

  // who is signed in. The terminal gives the command its identity in environment variables, so there are no profiles here
  group('auth', '', 'See how this command is signed in'); const host = c => c.s.v.DATABRICKS_HOST || 'https://' + c.w.host; const NOPE = c => err(`the web terminal signs you in as ${DX.me(c.w)} by itself, with environment variables. Configuration profiles are not supported here`);
  const SRC = k => `DATABRICKS_${k.toUpperCase()} environment variable`; const conf = c => { const g = DX.cli.sign(c.s, null); const v = c.s.v; return { g, type: g.who ? 'oauth-m2m' : 'pat', user: g.who || DX.me(c.w), L: g.who ? [['host', host(c)], ...(g.a ? [['account_id', g.a.id]] : []), ['client_id', g.who], ['client_secret', '********']] : [['host', host(c)], ['token', '********']], v }; };
  OWN('auth', 'describe||sensitive:b|Show host, user and where the sign-in data comes from', c => { const q = conf(c); if (c.o === 'json') return c.json({ status: 'success', username: q.user, details: { host: host(c), auth_type: q.type, configuration: { ...Object.fromEntries(q.L.map(([k, value]) => [k, { value, source: SRC(k) }])), auth_type: { value: q.type, source: '' } } } }); c.out(`Host: ${host(c)}\n${q.g.a ? `Account ID: ${q.g.a.id}\n` : ''}User: ${q.user}\nAuthenticated with: ${q.type}\n-----\nCurrent configuration:\n${q.L.map(([k, v]) => `  ✓ ${k}: ${v} (from ${SRC(k)})\n`).join('')}  ✓ auth_type: ${q.type}\n`); return 0; });
  OWN('auth', 'env||host profile|Print the environment variables for this sign-in', c => { const q = conf(c); return c.json({ env: { DATABRICKS_AUTH_TYPE: q.type, DATABRICKS_HOST: host(c), ...(q.g.a ? { DATABRICKS_ACCOUNT_ID: q.g.a.id } : {}), ...(q.g.who ? { DATABRICKS_CLIENT_ID: q.g.who } : {}) } }); }); OWN('auth', 'login||account-id host|Sign in to a workspace or account', NOPE, { opt: '[HOST]' }); OWN('auth', 'logout||auto-approve:b|Remove a profile', NOPE, { opt: '[PROFILE]' }); OWN('auth', 'switch|||Choose the default profile', NOPE); OWN('auth', 'token||account-id force-refresh:b timeout:d|Get an OAuth token for a profile', NOPE, { opt: '[HOST_OR_PROFILE]' });
  OWN('auth', 'profiles||skip-validate:b|List the profiles of ~/.databrickscfg', c => { const p = `${c.s.v.HOME || '/root'}/.databrickscfg`; const st = c.s.fs.stat(p); const L = st && !st.dir ? [...H.text(c.s.fs.read(p)).matchAll(/^\s*\[([^\]]+)\]([^[]*)/gm)].map(m => ({ name: m[1], host: (/^\s*host\s*=\s*(\S+)/m.exec(m[2]) || [])[1] || '', valid: 'NO' })) : []; if (c.o === 'json') return c.json({ profiles: L }); c.table([['Name', 'name', 'g'], ['Host', 'host', 'c'], ['Valid', 'valid']], L); return 0; });
  solo('configure', '|configure-cluster:b host profile', 'Create a configuration profile', NOPE); solo('version', '', 'Show the version of this command', c => c.say({ Version: VER }, `Databricks CLI v${VER}\n`));

  // copies the changes of a directory into a folder of the workspace, one way
  const ignore = L => { const R = L.map(l => l.replace(/\s+$/, '')).filter(l => l && l[0] !== '#').map(l => { const no = l[0] === '!'; let p = no ? l.slice(1) : l; const dir = /\/$/.test(p); p = p.replace(/\/$/, ''); const top = p.includes('/'); p = p.replace(/^\//, ''); const re = p.split('**').map(z => z.split('*').map(y => y.split('?').map(DXSH.quote).join('[^/]')).join('[^/]*')).join('.*').replace(/\.\*\\?\//g, '(?:.*/)?'); return { no, dir, re: new RegExp(`^${top ? '' : '(?:.*/)?'}${re}$`) }; }); return p => { const l = p.split('/'); for (let i = 1; i <= l.length; i++) { const x = l.slice(0, i).join('/'); const r = [...R].reverse().find(y => y.re.test(x) && (!y.dir || i < l.length)); if (r) return !r.no; } return false; }; };
  solo('sync', 'SRC DST|dry-run:b exclude:l exclude-from full:b include:l include-from interval:d watch:b', 'Copy a local directory into a folder of the workspace, one way', async (c, [a, b]) => {
    const s = c.s; const src = H.path(s, a); const st = s.fs.stat(src); if (!st || !st.dir) err(`${a}: no such directory`); const dst = wsp(b).replace(/(.)\/$/, '$1'); if (!/^\/(Users\/[^/]+|Repos\/[^/]+\/[^/]+)/.test(dst)) err(`path must be nested under /Users/${DX.me(c.w)} or /Repos/${DX.me(c.w)}`);
    const list = async n => c.f[n] ? H.text(await c.read(c.f[n])).split('\n') : []; const ex = ignore([...(c.f.exclude || []), ...await list('exclude-from')]); const inc = ignore([...(c.f.include || []), ...await list('include-from')]); const snap = join(src, '.databricks/sync-snapshots/' + DXF.md5(new TextEncoder().encode(c.w.host + dst)).slice(0, 16) + '.json');
    let old = {}; if (!c.f.full && s.fs.stat(snap)) { try { old = JSON.parse(H.text(s.fs.read(snap))).last_modified_times || {}; } catch (e) { old = {}; } } if (c.f['dry-run']) c.out('Warning: Running in dry-run mode. No actual changes will be made.\n'); const r0 = await AP.call(c.w, 'GET', '/api/2.0/workspace/get-status', { query: { path: dst } }); if (r0.error && !c.f['dry-run']) await c.call('POST', '/api/2.0/workspace/mkdirs', { body: { path: dst } });
    const step = async first => { let gi = () => false; if (s.fs.stat(join(src, '.gitignore'))) gi = ignore(H.text(s.fs.read(join(src, '.gitignore'))).split('\n')); const now = {}; walk(c, src, (k, q, x) => { if (/^\.(git|databricks)(\/|$)/.test(k)) return false; if (x.dir) return !(gi(k + '/x') && !Object.keys(c.f).some(z => /^include/.test(z))); if ((!gi(k) && !ex(k)) || inc(k)) now[k] = x.at || 0; return true; });
      const put = Object.keys(now).filter(k => old[k] !== now[k]); const del = Object.keys(old).filter(k => !(k in now)); if (put.length || del.length) c.out(`Action: ${[put.length && `PUT: ${put.join(', ')}`, del.length && `DELETE: ${del.join(', ')}`].filter(Boolean).join(', ')}\n`);
      for (const k of del) { if (!c.f['dry-run']) { for (const p of [join(dst, k), join(dst, k.replace(/\.\w+$/, ''))]) { const r = await AP.call(c.w, 'POST', '/api/2.0/workspace/delete', { body: { path: p } }); if (!r.error) break; } } c.out(`Deleted ${k}\n`); } for (const k of put) { H.need(s); if (!c.f['dry-run']) { const up = k.split('/').slice(0, -1).join('/'); if (up) await c.call('POST', '/api/2.0/workspace/mkdirs', { body: { path: join(dst, up) } }); await send(c, join(src, k), join(dst, k), true); } c.out(`Uploaded ${k}\n`); }
      if (first) c.out('Initial Sync Complete\n'); else if (put.length || del.length) c.out('Complete\n'); if ((put.length || del.length) && !c.f['dry-run']) { await dirs(c, join(src, '.databricks/sync-snapshots')); s.fs.write(snap, JSON.stringify({ version: 'v1', host: 'https://' + c.w.host, remote_path: dst, last_modified_times: now }, null, 2)); if (!s.fs.stat(join(src, '.databricks/.gitignore'))) s.fs.write(join(src, '.databricks/.gitignore'), '*\n'); } old = now; };
    await step(true); while (c.f.watch) { const t = Date.now() + (c.f.interval || 1000); while (Date.now() < t) { await new Promise(z => setTimeout(z, 100)); H.need(s); } await step(false); } return 0; });

  // completion of words
  group('completion', '', 'Completion of commands with the Tab key'); const SHELLS = { bash: "complete -o default -F __start_databricks databricks", zsh: 'compdef _databricks databricks', fish: "complete -c databricks -a '(__databricks_complete)'", powershell: "Register-ArgumentCompleter -CommandName 'databricks' -ScriptBlock ${__databricksCompleterBlock}" };
  Object.keys(SHELLS).forEach(k => OWN('completion', `${k}||no-descriptions:b|Print the completion script for ${k}`, c => c.out(`# ${k} completion for databricks. The web terminal completes the commands by itself.\n${SHELLS[k]}\n`))); OWN('completion', 'status||shell|Show whether completion is set up', c => c.say({ installed: true, shell: c.f.shell || 'bash' }, `Shell: ${c.f.shell || 'bash'}\nInstalled: yes (part of the web terminal)\n`)); OWN('completion', 'install||auto-approve:b shell|Set completion up', c => c.out('Completion is already set up in the web terminal.\n')); OWN('completion', 'uninstall||auto-approve:b shell|Remove the completion', c => c.out('Completion is part of the web terminal and stays on.\n'));
  solo('help', '', 'Help about any command', () => 0, { any: true });

  /* ---------- run ---------- */
  const flagsOf = x => [...x.f, ...(x.v && x.v !== 'GET' && x.v !== 'DELETE' ? [{ n: 'json', t: 'JSON' }] : []), ...GLOBAL, ...HID];
  // words of the line -> the command: options may stand between the words
  const split = a => { const G = [...GLOBAL, ...HID, { n: 'version', k: 'b', short: 'v' }]; const w = []; let i = 0; const L = []; for (; i < a.length && w.length < 2; i++) { const t = a[i]; if (t[0] !== '-') { L.push(i); if (w.length && CMDS[`${w[0]} ${t}`]) { w[0] += ' ' + t; continue; } w.push(t); const g = CMDS[w[0]]; if (!g || g.solo) break; continue; } const n = t.replace(/^--?/, '').split('=')[0]; const o = G.find(y => y.n === n || (t[1] !== '-' && y.short === t[1])); if (o && o.k !== 'b' && !t.includes('=') && (t.startsWith('--') || t.length === 2)) i++; } return { w, rest: a.filter((_, j) => !L.includes(j)) }; };
  const main = async (a, io, s) => {
    let help = false; if (a[0] === 'help') { a = a.slice(1); help = true; } const { w, rest } = split(a); const [g, n] = w; const tail = m => (io.out(m), 0);
    if (!g) { const { f } = read(rest, [...GLOBAL, ...HID, { n: 'version', k: 'b', short: 'v' }], rootUse); if (f.version) return tail(`Databricks CLI v${VER}\n`); return tail(`The Databricks CLI: workspace, Unity Catalog, SQL and more from the command line\n\n${rootUse()}`); }
    const G = CMDS[g]; if (!G) return unknown(g, 'databricks', tops()); if (!G.solo && !n) { read(rest, [...GLOBAL, ...HID], () => groupUse(g)); return tail(`${G.d}.\n\n${groupUse(g)}`); }
    const x = G.solo || G.c[n]; if (!x) return unknown(n, `databricks ${g}`, [...under(g).map(last), ...Object.keys(G.c)]); const use = () => usage(g, G.solo ? '' : n, x); const { r, f } = read(rest, flagsOf(x), use); if (help || f.help) return tail(`${x.d}.\n\n${use()}`);
    const o = f.output || s.v.DATABRICKS_OUTPUT_FORMAT || 'text'; if (!/^(text|json)$/.test(o)) err(`invalid argument "${o}" for "-o, --output" flag: accepted arguments are "text" and "json"`, use()); if (f.profile && f.profile !== 'DEFAULT') err(`the web terminal does not support configuration profiles (asked for: ${f.profile})`);
    const min = f.json !== undefined && x.js ? 0 : f.json !== undefined && !x.run ? x.a.filter(z => x.p.includes(`{${snake(z).replace('_or_path', '')}}`) || z === 'UPDATE_MASK').length : x.a.length; if (!x.any && (r.length < min || r.length > x.a.length + (x.opt ? 1 : 0))) err(min !== x.a.length ? `accepts between ${min} and ${x.a.length} arg(s), received ${r.length}` : `accepts ${x.a.length} arg(s), received ${r.length}`, use());
    const c = context(io, s, x, f, o, g === 'api' ? null : g.split(' ')[0] === 'account'); return (x.run ? await x.run(c, r) : await table(c, g, n, x, r)) || 0;
  };
  MORE.databricks = async (a, io, s) => { try { return await main(a, io, s); } catch (e) { if (!e.cli) throw e; io.err(`Error: ${e.message}\n${e.more ? '\n' + e.more : ''}`); return 1; } };

  /* ---------- the Tab key: what can follow. a: the words before, w: the start of the word -> [[text, description] …] or null for files ---------- */
  const words = (a, w) => { const { w: k } = split(a); const G = CMDS[k[0]]; const x = G && (G.solo || G.c[k[1]]); const hit = l => l.filter(z => z[0].startsWith(w)); if (w[0] === '-') { const L = x ? flagsOf(x) : [...GLOBAL, ...HID]; return hit(L.filter(z => !HID.includes(z) || z.n === 'help').map(z => ['--' + z.n, z.d || FL[z.n] || '']).sort()); } if (!k.length || k[0] === 'help') return hit(tops().sort().map(n => [n, CMDS[n].d])); if (G && !G.solo && !x) return hit([...under(k[0]).map(n => [last(n), CMDS[n].d]), ...Object.keys(G.c).map(n => [n, G.c[n].d])].sort((y, z) => y[0] < z[0] ? -1 : 1)); const l = a[a.length - 1]; if (l === '-o' || l === '--output') return hit([['text', ''], ['json', '']]); return null; };
  DX.cli = { VER, CMDS, HEADS, words, own: OWN, solo, group, add, err, table: TABLES, FL, long: (n, x) => { LONG[n] = x; }, sign: s => ({ w: s.w, who: '' }) }; // sign is replaced in js/dbx-api-acc.js
})();
