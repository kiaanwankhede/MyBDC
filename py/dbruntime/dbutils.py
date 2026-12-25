"""dbutils: files, widgets, notebooks, secrets and jobs from Python."""
import collections
import json
import sys

from pyspark._rt import ask


class ExecutionError(Exception):
    """An operation of dbutils did not work."""


class InputWidgetNotDefined(Exception):
    """There is no widget with this name."""


class FileInfo(collections.namedtuple("FileInfo", ["path", "name", "size", "modificationTime"])):
    __slots__ = ()

    def isDir(self):
        return self.path[-1:] == "/"

    def isFile(self):
        return not self.isDir()


MountInfo = collections.namedtuple("MountInfo", ["mountPoint", "source", "encryptionType"])
SecretScope = collections.namedtuple("SecretScope", ["name"])
SecretMetadata = collections.namedtuple("SecretMetadata", ["key"])


def _do(op, **args):
    from pyspark.errors import PySparkException
    try:
        return ask(op, **args)
    except PySparkException as e:
        c = e.getCondition() or ""
        if c.startswith("WIDGET"):
            raise InputWidgetNotDefined(e._message) from None
        raise ExecutionError(e._message) from None


class _Tool:
    """A group of commands with help()."""
    _about = ""
    _cmds = {}

    def help(self, method_name=None):
        if method_name is None:
            text = [self._about, ""] + [f"{s} -> {d}" for s, d in self._cmds.values()]
        elif method_name in self._cmds:
            s, d = self._cmds[method_name]
            text = [f"{s}", "", d]
        else:
            text = [f"No help found for {method_name}."]
        sys.stdout.write("\n".join(text) + "\n")


def _str(v, what):
    if not isinstance(v, str):
        raise TypeError(f"{what} must be a string, not {type(v).__name__}")
    return v


class FSHandler(_Tool):
    _about = "dbutils.fs works with files. Most commands take a file or a folder of a volume, such as /Volumes/<catalog>/<schema>/<volume>/<path>."
    _cmds = {
        "cp": ("cp(from: String, to: String, recurse: boolean = false): boolean", "Copies a file or directory, possibly across FileSystems"),
        "head": ("head(file: String, maxBytes: int = 65536): String", "Returns up to the first 'maxBytes' bytes of the given file as a String encoded in UTF-8"),
        "ls": ("ls(dir: String): Seq", "Lists the contents of a directory"),
        "mkdirs": ("mkdirs(dir: String): boolean", "Creates the given directory if it does not exist, also creating any necessary parent directories"),
        "mv": ("mv(from: String, to: String, recurse: boolean = false): boolean", "Moves a file or directory, possibly across FileSystems"),
        "put": ("put(file: String, contents: String, overwrite: boolean = false): boolean", "Writes the given String out to a file, encoded in UTF-8"),
        "rm": ("rm(dir: String, recurse: boolean = false): boolean", "Removes a file or directory"),
        "mount": ("mount(source: String, mountPoint: String, encryptionType: String = \"\", owner: String = null, extraConfigs: Map = Map.empty[String, String]): boolean", "Mounts the given source directory into DBFS at the given mount point"),
        "mounts": ("mounts: Seq", "Displays information about what is mounted within DBFS"),
        "refreshMounts": ("refreshMounts: boolean", "Forces all machines in this cluster to refresh their mount cache, ensuring they receive the most recent information"),
        "unmount": ("unmount(mountPoint: String): boolean", "Deletes a DBFS mount point"),
        "updateMount": ("updateMount(source: String, mountPoint: String, encryptionType: String = \"\", owner: String = null, extraConfigs: Map = Map.empty[String, String]): boolean", "Similar to mount(), but updates an existing mount point instead of creating a new one"),
    }

    def ls(self, dir):
        return [FileInfo(x["path"], x["name"], x["size"], x["at"]) for x in _do("fs", f="ls", a=[_str(dir, "path")])["v"]]

    def cp(self, from_, to, recurse=False):
        return _do("fs", f="cp", a=[_str(from_, "from"), _str(to, "to"), bool(recurse)])["v"]

    def mv(self, from_, to, recurse=False):
        return _do("fs", f="mv", a=[_str(from_, "from"), _str(to, "to"), bool(recurse)])["v"]

    def rm(self, dir, recurse=False):
        return _do("fs", f="rm", a=[_str(dir, "dir"), bool(recurse)])["v"]

    def mkdirs(self, dir):
        return _do("fs", f="mkdirs", a=[_str(dir, "dir")])["v"]

    def put(self, file, contents, overwrite=False):
        _str(contents, "contents")
        r = _do("fs", f="put", a=[_str(file, "file"), contents, bool(overwrite)])["v"]
        sys.stdout.write(f"Wrote {len(contents.encode())} bytes.\n")
        return r

    def head(self, file, max_bytes=65536, maxBytes=None):
        n = max_bytes if maxBytes is None else maxBytes
        r = _do("fs", f="head", a=[_str(file, "file"), int(n)])
        if r["cut"]:
            sys.stdout.write(f"[Truncated to first {int(n)} bytes]\n")
        return r["v"]

    def _no(self, name):
        raise ExecutionError(f"dbutils.fs.{name} is not supported on serverless compute. Use volumes of Unity Catalog to work with files.")

    def mount(self, source, mount_point, encryption_type="", owner=None, extra_configs={}):
        self._no("mount")

    def updateMount(self, source, mount_point, encryption_type="", owner=None, extra_configs={}):
        self._no("updateMount")

    def unmount(self, mount_point):
        self._no("unmount")

    def mounts(self):
        self._no("mounts")

    def refreshMounts(self):
        self._no("refreshMounts")


class WidgetsHandler(_Tool):
    _about = "dbutils.widgets makes input fields above the notebook and reads their values."
    _cmds = {
        "combobox": ("combobox(name: String, defaultValue: String, choices: Seq, label: String): void", "Creates a combobox input widget with a given name, default value, and choices"),
        "dropdown": ("dropdown(name: String, defaultValue: String, choices: Seq, label: String): void", "Creates a dropdown input widget with given name, default value, and choices"),
        "get": ("get(name: String): String", "Retrieves current value of an input widget"),
        "getAll": ("getAll: Map", "Retrieves a map of all widget names and their values"),
        "getArgument": ("getArgument(name: String, optional: String): String", "(DEPRECATED) Equivalent to get"),
        "multiselect": ("multiselect(name: String, defaultValue: String, choices: Seq, label: String): void", "Creates a multiselect input widget with a given name, default value, and choices"),
        "remove": ("remove(name: String): void", "Removes an input widget from the notebook"),
        "removeAll": ("removeAll: void", "Removes all widgets in the notebook"),
        "text": ("text(name: String, defaultValue: String, label: String): void", "Creates a text input widget with a given name and default value"),
    }

    def _make(self, kind, name, default, choices, label):
        for what, v in (("name", name), ("defaultValue", default)):
            _str(v, what)
        l = [str(x) if not isinstance(x, str) else x for x in choices or []]
        if any(not isinstance(x, str) for x in choices or []):
            raise TypeError("The choices of a widget must be strings")
        _do("widget", f="add", w=kind, n=name, d=default, o=l, l=label or "")

    def text(self, name, defaultValue, label=None):
        self._make("text", name, defaultValue, None, label)

    def dropdown(self, name, defaultValue, choices, label=None):
        self._make("drop", name, defaultValue, choices, label)

    def combobox(self, name, defaultValue, choices, label=None):
        self._make("combo", name, defaultValue, choices, label)

    def multiselect(self, name, defaultValue, choices, label=None):
        self._make("multi", name, defaultValue, choices, label)

    def get(self, name):
        return _do("widget", f="get", n=_str(name, "name"))["v"]

    def getAll(self):
        return _do("widget", f="all")["v"]

    def getArgument(self, name, defaultValue=None):
        try:
            return self.get(name)
        except InputWidgetNotDefined:
            if defaultValue is None:
                raise
            return defaultValue

    def remove(self, name):
        _do("widget", f="remove", n=_str(name, "name"))

    def removeAll(self):
        _do("widget", f="clear")


class NotebookHandler(_Tool):
    _about = "The notebook module."
    _cmds = {
        "exit": ("exit(value: String): void", "This method lets you exit a notebook with a value"),
        "run": ("run(path: String, timeoutSeconds: int, arguments: Map): String", "This method runs a notebook and returns its exit value"),
    }

    class _Point:
        class _Notebook:
            def getContext(self):
                return _Context(ask("info", k="context")["v"])

        class _DbUtils:
            def notebook(self):
                return NotebookHandler._Point._Notebook()

            def jobs(self):
                return _Jobs()

        def getDbutils(self):
            return self._DbUtils()

        def getContext(self):
            return self._Notebook().getContext()

        def getUserLocalTempDir(self):
            return "/local_disk0/user_tmp_data/spark-local"

        def getCurrentBindings(self):
            return ask("widget", f="all")["v"]

    @property
    def entry_point(self):
        return self._Point()

    def getContext(self):
        return _Context(ask("info", k="context")["v"])

    def exit(self, value):
        from _mybdc import Exit
        raise Exit("" if value is None else str(value))

    def run(self, path, timeout_seconds, arguments={}, clusterId=""):
        if not isinstance(timeout_seconds, int):
            raise TypeError("timeout_seconds must be an int")
        return _do("nbrun", p=_str(path, "path"), t=timeout_seconds, a={str(k): v if isinstance(v, str) else str(v) for k, v in (arguments or {}).items()})["v"]


class _Option:
    """A value of the context, like Option in Scala."""

    def __init__(self, v):
        self._v = v

    def get(self):
        if self._v is None:
            raise ValueError("None.get")
        return self._v

    def getOrElse(self, d):
        return self._v if self._v is not None else d() if callable(d) else d

    def isDefined(self):
        return self._v is not None

    def __repr__(self):
        return f"Some({self._v})" if self._v is not None else "None"


class _Context:
    def __init__(self, d):
        self._d = d

    def __getattr__(self, name):
        if name.startswith("__"):
            raise AttributeError(name)
        d = self._d
        if name in ("tags", "toJson", "safeToJson"):
            return (lambda: d["tags"]) if name == "tags" else lambda: json.dumps({"attributes": d["tags"], "extraContext": {k: v for k, v in d.items() if k != "tags"}, "tags": d["tags"], "currentRunId": None, "jobGroup": None})
        return lambda: _Option(d.get(name))


class _Jobs:
    def taskValues(self):
        return self

    def getContext(self):
        return _Context(ask("info", k="context")["v"])


class SecretsHandler(_Tool):
    _about = "dbutils.secrets reads secrets without showing them in a notebook."
    _cmds = {
        "get": ("get(scope: String, key: String): String", "Gets the string representation of a secret value with scope and key, or with catalog, schema, and key"),
        "getBytes": ("getBytes(scope: String, key: String): byte[]", "Gets the bytes representation of a secret value with scope and key, or with catalog, schema, and key"),
        "list": ("list(scope: String): Seq", "Lists secret metadata for secrets within a scope, or within a catalog and schema"),
        "listScopes": ("listScopes: Seq", "Lists secret scopes"),
    }

    def get(self, scope=None, key=None, catalog=None, schema=None):
        if key is None:
            raise TypeError("SecretsHandler.get() missing 1 required argument: 'key'")
        return _do("secret", f="get", scope=scope, key=key, cat=catalog, sch=schema)["v"]

    def getBytes(self, scope=None, key=None, catalog=None, schema=None):
        return self.get(scope, key, catalog, schema).encode()

    def list(self, scope=None, catalog=None, schema=None):
        return [SecretMetadata(k) for k in _do("secret", f="list", scope=scope, cat=catalog, sch=schema)["v"]]

    def listScopes(self):
        return [SecretScope(n) for n in _do("secret", f="scopes")["v"]]


class TaskValuesHandler(_Tool):
    _about = "Provides utilities for leveraging job task values"
    _cmds = {
        "get": ("get(taskKey: String, key: String, default: int, debugValue: int): Seq", "Returns the latest task value that belongs to the current job run"),
        "set": ("set(key: String, value: String): boolean", "Sets a task value on the current task run"),
    }

    def get(self, taskKey, key, default=None, debugValue=None):
        r = _do("taskval", f="get", t=_str(taskKey, "taskKey"), k=_str(key, "key"))
        if r.get("job"):
            if r.get("has"):
                return json.loads(r["v"])
            if not r.get("task"):
                raise ValueError(f"No task found with name {taskKey}. Task values can only be read from tasks that ran before.")
            if default is None:
                raise ValueError(f"Task key does not exist in run: {key} for task {taskKey}. Provide a value for `default`.")
            return default
        if debugValue is None:
            raise TypeError("Must pass debugValue when calling get outside of a job context. debugValue cannot be None.")
        return debugValue

    def set(self, key, value):
        try:
            v = json.dumps(value)
        except TypeError:
            raise ValueError("value must be JSON serializable") from None
        if len(v.encode()) > 48 * 1024:
            raise ValueError("The value of a task value cannot be larger than 48 KiB")
        _do("taskval", f="set", k=_str(key, "key"), v=v)


class JobsHandler(_Tool):
    _about = "Utilities for leveraging jobs features"
    _cmds = {"taskValues": ("taskValues: TaskValuesUtils", "Provides utilities for leveraging job task values")}

    def __init__(self):
        self.taskValues = TaskValuesHandler()


class LibraryHandler(_Tool):
    _about = "The library module installs nothing any more: use %pip install."
    _cmds = {"restartPython": ("restartPython: void", "Restart python process for the current notebook session")}

    def restartPython(self):
        from _mybdc import Restart
        raise Restart()


class DataHandler(_Tool):
    _about = "Utilities for understanding and interacting with datasets"
    _cmds = {"summarize": ("summarize(df: Object, precise: boolean): void", "Summarize a Spark/pandas/Koalas DataFrame and visualize the statistics to get quick insights")}

    def summarize(self, df, precise=False):
        from dbruntime.display import _table
        _table(df, profile=True)


class CredentialsHandler(_Tool):
    _about = "Utilities for interacting with credentials within notebooks"
    _cmds = {"assumeRole": ("assumeRole(role: String): boolean", "Sets the role ARN to assume when looking for credentials to authenticate with S3"), "getServiceCredentialsProvider": ("getServiceCredentialsProvider(credentialName: String): Object", "Returns a service credentials provider for the given service credential"),
             "showCurrentRole": ("showCurrentRole: List", "Shows the currently set role"), "showRoles": ("showRoles: List", "Shows the set of possible assumed roles")}

    def _no(self, *a):
        raise ExecutionError("This command is not supported on serverless compute.")

    assumeRole = showCurrentRole = showRoles = getServiceCredentialsProvider = _no


class DBUtils:
    """dbutils of a notebook."""

    def __init__(self, spark=None):
        self.fs = FSHandler()
        self.widgets = WidgetsHandler()
        self.notebook = NotebookHandler()
        self.secrets = SecretsHandler()
        self.jobs = JobsHandler()
        self.library = LibraryHandler()
        self.data = DataHandler()
        self.credentials = CredentialsHandler()

    @property
    def entry_point(self):
        return self.notebook.entry_point

    def help(self, module=None):
        sys.stdout.write("""This module provides various utilities for users to interact with the rest of Databricks.

credentials: DatabricksCredentialUtils -> Utilities for interacting with credentials within notebooks
data: DataUtils -> Utilities for understanding and interacting with datasets (EXPERIMENTAL)
fs: DbfsUtils -> Manipulates the Databricks filesystem (DBFS) from the console
jobs: JobsUtils -> Utilities for leveraging jobs features
library: LibraryUtils -> Utilities for session isolated libraries
notebook: NotebookUtils -> Utilities for the control flow of a notebook (EXPERIMENTAL)
secrets: SecretUtils -> Provides utilities for leveraging secrets within notebooks
widgets: WidgetsUtils -> Methods to create and get bound value of input widgets inside notebooks
""")
