"""MLflow, the Databricks SDK and requests in a notebook of MyBDC.

The MLflow library is the real one (vendor/py-mlflow.zip). It talks to the REST API of the workspace, and so do requests and the
Databricks SDK: a request to the address of the workspace does not go to the network, the page answers it. What needs a server
(git, a second Python process, cloud storage) gets a replacement here, right after the module was loaded.
"""
import base64
import functools
import importlib.abc
import importlib.metadata
import importlib.util
import io
import json
import os
import posixpath
import re
import sys
import warnings
from urllib.parse import urlsplit

from pyspark import _rt

libs = {}  # name of a package -> version in the base environment
_fetch = None  # loads an archive with libraries now, given by the worker
_facts = None
AFTER, BEFORE = {}, {}

# MLflow reports how it is used to its makers. Nothing may leave the browser, so this is off before the library starts
QUIET = {"MLFLOW_DISABLE_TELEMETRY": "true", "DO_NOT_TRACK": "true"}
SET = {**QUIET, "MLFLOW_TRACKING_URI": "databricks", "MLFLOW_REGISTRY_URI": "databricks-uc", "MLFLOW_ENABLE_DB_SDK": "false", "MLFLOW_ENABLE_ASYNC_LOGGING": "false",
       "MLFLOW_ENABLE_ASYNC_TRACE_LOGGING": "false", "MLFLOW_ENABLE_ARTIFACTS_PROGRESS_BAR": "false", "GIT_PYTHON_REFRESH": "quiet",
       "SPARK_REMOTE": "unix:///databricks/sparkconnect/grpc.sock"}


def facts():
    """Where this code runs: workspace, user, notebook, job, Git folder."""
    global _facts
    if _facts is None:
        _facts = _rt.ask("info", k="mlflow")["v"]
    return _facts


# ---------- changes right after a module was loaded ----------
def after(name):
    def put(f):
        AFTER[name] = f
        return f
    return put


class _Finder(importlib.abc.MetaPathFinder):
    busy = set()

    def find_spec(self, name, path=None, target=None):
        if name in BEFORE:
            BEFORE.pop(name)()
        if name not in AFTER or name in self.busy:
            return None
        self.busy.add(name)
        try:
            spec = importlib.util.find_spec(name)
        except (ImportError, ValueError):
            return None
        finally:
            self.busy.discard(name)
        if spec is None or not hasattr(spec.loader, "exec_module"):
            return None
        run, change = spec.loader.exec_module, AFTER[name]

        def exec_module(module):
            run(module)
            if module.__name__ == name:  # modules of the standard library share one loader per folder
                change(module)
        spec.loader.exec_module = exec_module
        return spec


def install(versions, fetch):
    global _fetch
    libs.update(versions)
    _fetch = fetch
    sys.meta_path.insert(0, _Finder())
    if "urllib.request" in sys.modules:
        _urllib(sys.modules["urllib.request"])


def _env():
    for k, v in SET.items():
        os.environ.setdefault(k, v)
    os.environ.update(QUIET)


BEFORE["mlflow"] = _env


def _sdk():
    import databricks
    if not any(os.path.exists(os.path.join(p, "sdk")) for p in databricks.__path__):
        _fetch("dbsdk")
        importlib.invalidate_caches()


BEFORE["databricks.sdk"] = _sdk


# ---------- requests to the workspace ----------
def page(method, url, headers, body):
    """The answer of the page to a request, or None when the address belongs to somebody else."""
    host = urlsplit(url).hostname or ""
    if not host.endswith(".example"):
        return None
    if hasattr(body, "read"):
        body = body.read()
    elif body is not None and not isinstance(body, (str, bytes, bytearray)):
        body = b"".join(x if isinstance(x, bytes) else x.encode() for x in body)
    msg = {}
    if isinstance(body, (bytes, bytearray)):
        try:
            msg["t"] = bytes(body).decode()
        except UnicodeDecodeError:
            msg["b"] = base64.b64encode(body).decode()
    elif body is not None:
        msg["t"] = body
    r = _rt.ask("http", m=method, u=url, h={str(k): v.decode() if isinstance(v, bytes) else str(v) for k, v in headers.items()}, **msg)
    return None if r.get("no") else (r["s"], r["h"], base64.b64decode(r["b"]))


guard = False  # the worker says with every cell whether the network policy of the workspace has rules for outgoing connections


def denied(url):
    """Does the network policy of the workspace refuse this address? Then its name cannot be resolved, like in the real product."""
    host = urlsplit(url).hostname
    return bool(guard and host and _rt.ask("egress", h=host)["v"])


def _unknown():
    import socket
    return socket.gaierror(-2, "Name or service not known")


@after("requests.adapters")
def _requests(m):
    send0 = m.HTTPAdapter.send

    @functools.wraps(send0)
    def send(self, request, stream=False, timeout=None, verify=True, cert=None, proxies=None):
        r = page(request.method, request.url, request.headers, request.body)
        if r is None and denied(request.url):
            import urllib3
            pool = urllib3.connection_from_url(request.url)
            why = urllib3.exceptions.NameResolutionError(pool.host, pool.ConnectionCls(pool.host), _unknown())
            raise m.ConnectionError(urllib3.exceptions.MaxRetryError(pool, request.path_url, why), request=request)
        if r is None:
            return send0(self, request, stream=stream, timeout=timeout, verify=verify, cert=cert, proxies=proxies)
        from http.client import responses
        from urllib3 import HTTPResponse
        raw = HTTPResponse(body=io.BytesIO(r[2]), headers=r[1], status=r[0], reason=responses.get(r[0], ""), preload_content=False, request_method=request.method)
        return self.build_response(request, raw)
    m.HTTPAdapter.send = send


@after("httpx._transports.jsfetch")
def _httpx(m):
    send0, wait0 = m.JavascriptFetchTransport.handle_request, m.AsyncJavascriptFetchTransport.handle_async_request

    def answer(request, body):
        import httpx
        r = page(request.method, str(request.url), request.headers, body)
        return None if r is None else httpx.Response(status_code=r[0], headers=r[1], content=r[2])

    def stop(request):
        import httpx
        if not (request.url.host or "").endswith(".example") and denied(str(request.url)):
            raise httpx.ConnectError(str(_unknown()), request=request)

    def handle_request(self, request):
        stop(request)
        return answer(request, request.read()) or send0(self, request)

    async def handle_async_request(self, request):
        stop(request)
        return answer(request, await request.aread()) or await wait0(self, request)
    m.JavascriptFetchTransport.handle_request, m.AsyncJavascriptFetchTransport.handle_async_request = handle_request, handle_async_request


OWN = {"accept-encoding", "connection", "content-length", "cookie", "host", "origin", "referer", "user-agent"}  # the browser sets these headers itself


def _fetch_now(method, url, headers, body):
    """One request of the browser. The worker waits for the answer: status, headers, content."""
    from js import XMLHttpRequest
    from pyodide.ffi import JsException, to_js
    x = XMLHttpRequest.new()
    x.open(method, url, False)
    x.responseType = "arraybuffer"
    for k, v in headers.items():
        if k.lower() not in OWN:
            x.setRequestHeader(k, str(v))
    try:
        x.send(None if body is None else to_js(body))
    except JsException:
        raise ConnectionRefusedError(111, "Connection refused, or the server does not answer to web pages (CORS)") from None
    head = dict(h.split(": ", 1) for h in x.getAllResponseHeaders().split("\r\n") if ": " in h)
    return x.status, head, x.response.to_bytes()


@after("urllib.request")
def _urllib(m):
    # Python has no sockets in a browser, and without them urllib does not know https at all. This is what pandas.read_csv uses for an address
    from email.message import Message
    from http.client import responses
    from urllib.error import URLError
    from urllib.response import addinfourl

    class HTTPHandler(m.AbstractHTTPHandler):
        def http_open(self, req):
            body = req.data
            if body is not None and not isinstance(body, bytes):
                body = body.read() if hasattr(body, "read") else b"".join(body)
            head = {**req.unredirected_hdrs, **req.headers}
            r = page(req.get_method(), req.full_url, head, body)
            if r is None:
                if denied(req.full_url):
                    raise URLError(_unknown())
                try:
                    r = _fetch_now(req.get_method(), req.full_url, head, body)
                except OSError as e:
                    raise URLError(e) from None
            info = Message()
            for k, v in r[1].items():
                if k.lower() not in ("content-encoding", "content-length", "transfer-encoding"):
                    info[k] = v
            info["Content-Length"] = str(len(r[2]))
            out = addinfourl(io.BytesIO(r[2]), info, req.full_url, r[0])
            out.msg = out.reason = responses.get(r[0], "")
            return out
        https_open = http_open
        http_request = https_request = m.AbstractHTTPHandler.do_request_
    m.HTTPHandler = HTTPHandler


# ---------- where MLflow runs ----------
@after("mlflow.telemetry.utils")
def _telemetry(m):
    m.is_telemetry_disabled = lambda: True


@after("mlflow.utils.databricks_utils")
def _databricks(m):
    def fact(*keys):
        def get(*a, **k):
            v = facts()
            for x in keys:
                v = (v or {}).get(x)
            return v
        return get

    def creds(uri):
        from mlflow.legacy_databricks_cli.configure.provider import DatabricksConfig
        return DatabricksConfig.from_token("https://" + facts()["host"], facts()["token"], False)

    git = {"url": "get_git_repo_url", "provider": "get_git_repo_provider", "commit": "get_git_repo_commit", "path": "get_git_repo_relative_path", "ref": "get_git_repo_reference",
           "kind": "get_git_repo_reference_type", "status": "get_git_repo_status"}
    for k, n in git.items():
        setattr(m, n, fact("git", k))
    for n, v in {
        "_get_databricks_creds_config": creds, "is_in_databricks_notebook": lambda: bool(facts()["nb"]), "get_notebook_id": fact("nb", "id"), "get_notebook_path": fact("nb", "path"),
        "acl_path_of_acl_root": lambda: "/workspace/" + facts()["nb"]["id"] if facts()["nb"] else None, "is_in_databricks_repo_notebook": lambda: False, "is_in_databricks_job": lambda: bool(facts()["job"]),
        "get_job_id": fact("job", "id"), "get_job_run_id": fact("job", "run"), "get_job_type": lambda: "NORMAL" if facts()["job"] else None, "get_job_type_info": lambda: "NORMAL" if facts()["job"] else None,
        "get_job_group_id": fact("cell"), "get_repl_id": fact("repl"), "get_command_run_id": fact("cell"), "get_cluster_id": lambda: None, "is_in_cluster": lambda: False, "get_workload_id": lambda: None,
        "get_workload_class": lambda: None, "get_webapp_url": lambda: "https://" + facts()["host"], "_get_workspace_url": lambda: "https://" + facts()["host"], "get_workspace_url": lambda: "https://" + facts()["host"],
        "get_browser_hostname": fact("host"), "get_workspace_id": fact("ws"), "get_workspace_info_from_dbutils": lambda: ("https://" + facts()["host"], facts()["ws"]), "is_databricks_connect": lambda spark=None: False,
        "is_databricks_serverless": lambda spark: True, "is_in_databricks_serverless_runtime": lambda: True, "is_dbfs_fuse_available": lambda: False, "is_uc_volume_fuse_available": lambda: True,
        "get_databricks_local_temp_dir": lambda: "/local_disk0/tmp", "get_databricks_nfs_temp_dir": lambda: "/local_disk0/tmp",
    }.items():
        setattr(m, n, v)


@after("mlflow.tracing.fluent")
def _quiet_spans(m):
    # while an agent is logged its test run has no traces: MLflow warns about each span of it, although nothing is wrong
    m._logger.addFilter(lambda r: "'NonRecordingSpan' object has no attribute" not in r.getMessage())


@after("mlflow.litellm")
def _litellm(m):
    import litellm
    if getattr(litellm, "stand_in", False):  # it has nothing to trace: its requests go to the endpoints of the workspace
        m.autolog = lambda *args, **kwargs: None


# these libraries need an autolog() call of their own
GENAI = ["ag2", "agno", "anthropic", "autogen", "bedrock", "crewai", "dspy", "gemini", "groq", "haystack", "langchain", "litellm", "llama_index", "mistral", "openai", "pydantic_ai", "smolagents", "strands"]


@after("mlflow.tracking.fluent")
def _fluent(m):
    autolog0 = m.autolog

    # Spark ML and the sources of Spark can't be logged by themselves on serverless compute
    @functools.wraps(autolog0)
    def autolog(*args, **kwargs):
        kwargs["exclude_flavors"] = [*(kwargs.get("exclude_flavors") or []), "spark", "pyspark.ml", *([] if kwargs.get("disable") else GENAI)]
        was, m.is_in_databricks_runtime = m.is_in_databricks_runtime, lambda: False
        try:
            return autolog0(*args, **kwargs)
        finally:
            m.is_in_databricks_runtime = was
    m.autolog = autolog


@after("mlflow.utils.git_utils")
def _git(m):
    m.get_git_commit = m.get_git_branch = m.get_git_repo_url = lambda path: None


# ---------- what a model needs ----------
PACKAGES = {"sklearn": "scikit-learn", "xgboost": "xgboost", "lightgbm": "lightgbm", "statsmodels": "statsmodels", "scipy": "scipy", "numpy": "numpy", "pandas": "pandas", "joblib": "", "threadpoolctl": "", "requests": "requests",
            "autots": "autots", "prophet": "prophet", "pyarrow": "pyarrow", "matplotlib": "matplotlib", "openai": "openai", "yaml": "", "PIL": "pillow", "databricks": "databricks-sdk", "langchain_core": "langchain-core", "pydantic": "pydantic", "networkx": "networkx", "nltk": "nltk", "holidays": "holidays"}


def version(package):
    v = libs.get(re.sub(r"[-_.]+", "-", package).lower())
    return v or importlib.metadata.version(package)


def pickled(path):
    """The top modules whose names are in a pickle file."""
    import pickletools
    out = set()
    try:
        with open(path, "rb") as f:
            for op, arg, _ in pickletools.genops(f.read()):
                if isinstance(arg, str) and "UNICODE" in op.name and len(arg) < 120 and re.fullmatch(r"[a-zA-Z_][\w.]*", arg) or op.name == "GLOBAL":
                    out.add(re.split(r"[. ]", arg)[0])
    except Exception:
        pass  # not a pickle, or one inside of another format
    return out


# packages that share their first name with others
PARTS = {"databricks.sdk": "databricks-sdk", "databricks.agents": "databricks-agents", "databricks.feature_engineering": "databricks-feature-engineering", "databricks.ai_search": "databricks-ai-search",
         "databricks.vector_search": "databricks-vectorsearch", "unitycatalog.ai.core": "unitycatalog-ai", "unitycatalog.ai.openai": "unitycatalog-openai", "databricks_openai": "databricks-openai", "databricks_mcp": "databricks-mcp"}


def imported(path):
    """The packages that a file with the code of a model imports."""
    import ast
    try:
        with open(path, encoding="utf-8") as f:
            tree = ast.parse(f.read())
    except (SyntaxError, ValueError, OSError):
        return set()
    names = set()
    for n in ast.walk(tree):
        if isinstance(n, ast.Import):
            names |= {a.name for a in n.names}
        elif isinstance(n, ast.ImportFrom) and n.module and not n.level:
            names |= {n.module, *(f"{n.module}.{a.name}" for a in n.names)}
    out = set()
    known = importlib.metadata.packages_distributions()
    for x in names:
        top = x.split(".")[0]
        part = next((p for k, p in PARTS.items() if x == k or x.startswith(k + ".")), "")
        if part:
            out.add(part)
        elif top not in ("databricks", "unitycatalog", "mlflow") and top not in sys.stdlib_module_names:
            out |= {p for p in (PACKAGES.get(top) or (known.get(top) or [""])[0],) if p}
    return out


@after("mlflow.utils.requirements_utils")
def _requirements(m):
    version0 = m._get_installed_version

    def get_version(package, module=None):
        try:
            return m.mlflow.__version__ if package == "mlflow" else version(package)
        except importlib.metadata.PackageNotFoundError:
            return version0(package, module)

    def infer(model_uri, flavor, raise_on_error=False, extra_env_vars=None):
        base = str(model_uri).removeprefix("file://")
        code = set()
        found = {"sklearn": {"sklearn", "scipy", "numpy"}, "xgboost": {"xgboost", "numpy", "scipy"}, "lightgbm": {"lightgbm", "numpy", "scipy"}, "statsmodels": {"statsmodels", "numpy", "scipy"}}.get(flavor, set())
        for root, _, names in os.walk(base):
            for n in names:
                if n.endswith((".pkl", ".joblib", ".cloudpickle", ".statsmodels")):
                    found = found | pickled(os.path.join(root, n))
                elif n.endswith(".py"):
                    code |= imported(os.path.join(root, n))
        found = {x for x in found if x in PACKAGES and x in sys.modules}
        if "pandas" in sys.modules and flavor in ("sklearn", "xgboost", "lightgbm", "statsmodels", "python_function"):
            found.add("pandas")
        names = {PACKAGES[x] for x in found if PACKAGES[x]} | {"cloudpickle"} | ({"psutil"} if flavor == "sklearn" else set())
        out = {f"{n}=={'5.9.0' if n == 'psutil' else get_version(n)}" for n in names}
        for n in code:
            try:
                out.add(f"{n}=={version(n)}")
            except importlib.metadata.PackageNotFoundError:
                pass  # a file of the project, not a package
        return sorted(out)
    m._get_installed_version = get_version
    m._infer_requirements = infer


@after("mlflow.utils.environment")
def _environment(m):
    version0 = m._get_package_version
    m._get_package_version = lambda name: libs.get(name) or version0(name)
    m.PYTHON_VERSION = "3.12.3"


# MLflow silences its own warnings by the folder of the file. The files know the folder of the real environment
@after("mlflow.utils.autologging_utils.logging_and_warnings")
def _warnings(m):
    from pathlib import Path
    m._WARNINGS_CONTROLLER._mlflow_root_path = Path("/databricks/python3/lib/python3.12/site-packages/mlflow")


@after("mlflow.version")
def _version(m):
    m.IS_TRACING_SDK_ONLY, m.IS_MLFLOW_SKINNY, m.IS_FULL_MLFLOW = False, True, False


# ---------- files of runs and models ----------
@after("mlflow.store.artifact.artifact_repository_registry")
def _files(m):
    from mlflow.entities import FileInfo
    from mlflow.exceptions import MlflowException
    from mlflow.store.artifact.artifact_repo import ArtifactRepository
    from mlflow.store.artifact.local_artifact_repo import LocalArtifactRepository

    class PageArtifactRepository(ArtifactRepository):
        """Keeps the files where the page keeps them."""

        def _call(self, f, path="", data=None):
            r = _rt.ask("art", f=f, u=self.artifact_uri, p=path or "", **({"b": base64.b64encode(data).decode()} if data is not None else {}))
            if "msg" in r:
                raise MlflowException(r["msg"], error_code=r["code"])
            return r

        def log_artifact(self, local_file, artifact_path=None):
            with open(local_file, "rb") as f:
                self._call("put", posixpath.join(artifact_path or "", os.path.basename(local_file)), f.read())

        def log_artifacts(self, local_dir, artifact_path=None):
            for root, _, names in os.walk(local_dir):
                rel = os.path.relpath(root, local_dir)
                for n in sorted(names):
                    with open(os.path.join(root, n), "rb") as f:
                        self._call("put", posixpath.join(artifact_path or "", "" if rel == "." else rel, n), f.read())

        def list_artifacts(self, path=None):
            return [FileInfo(x["path"], x["is_dir"], x.get("file_size")) for x in self._call("ls", path)["v"]]

        def _download_file(self, remote_file_path, local_path):
            with open(local_path, "wb") as f:
                f.write(base64.b64decode(self._call("get", remote_file_path)["b"]))

        def delete_artifacts(self, artifact_path=None):
            self._call("rm", artifact_path)

    def dbfs(artifact_uri, tracking_uri=None, registry_uri=None):
        artifact_uri = re.sub(r"^dbfs://[^/]*/", "dbfs:/", artifact_uri)
        v = re.match(r"^dbfs:/*Volumes/(.+)$", artifact_uri)
        if v:
            path = "/Volumes/" + v[1]
            os.makedirs(path, exist_ok=True)
            return LocalArtifactRepository(path)
        return PageArtifactRepository(artifact_uri, tracking_uri, registry_uri)

    m.PageArtifactRepository = PageArtifactRepository
    m._artifact_repository_registry.register("dbfs", dbfs)


def _version_files(storage, version):
    from mlflow.store.artifact.artifact_repository_registry import PageArtifactRepository
    return PageArtifactRepository(f"uc:/{re.search(r'/models/([^/]+)/', storage + '/')[1]}/{version}")


@after("mlflow.store._unity_catalog.registry.rest_store")
def _registry(m):
    m.UcModelRegistryStore._get_artifact_repo = lambda self, model_version, model_name=None: _version_files(model_version.storage_location, model_version.version)

    def features(model_dir):
        """The feature tables of a model from the Feature Engineering client, for its lineage."""
        path = os.path.join(model_dir, "data", "feature_store", "feature_spec.yaml")
        if not os.path.exists(path):
            return ""
        from databricks.feature_engineering import _spec
        spec = _spec.read(path)
        return json.dumps({"tables": _spec.tables(spec), "functions": _spec.functions(spec)})
    m.get_feature_dependencies = features


@after("mlflow.store.artifact.unity_catalog_models_artifact_repo")
def _models(m):
    m.UnityCatalogModelsArtifactRepository._get_artifact_repo = lambda self, lineage_header_info=None: _version_files(self._get_blob_storage_path(), self.model_version)


# ---------- values of the machine while a run is active ----------
@after("mlflow.system_metrics.system_metrics_monitor")
def _system(m):
    import time

    # There is no thread that could take a value every ten seconds. All of them are written when the run ends, with their times
    def start(self):
        self._process = time.time()
        m._logger.info("Started monitoring system metrics.")

    def finish(self):
        from mlflow.entities import Metric
        from mlflow.tracking.client import MlflowClient
        import psutil
        if self._process is None:
            return
        m._logger.info("Stopping system metrics monitoring...")
        every = self.sampling_interval * self.samples_before_logging
        prefix = self._metrics_prefix + (self.node_id + "/" if self.node_id else "")
        out = []
        for i in range(min(int((time.time() - self._process) // every), 200)):
            for j in range(self.samples_before_logging):
                psutil.moment = self._process + i * every + j * self.sampling_interval
                self.collect_metrics()
            at = int((self._process + (i + 1) * every) * 1000)
            out += [Metric(prefix + k, v, at, self._logging_step + i) for k, v in self.aggregate_metrics().items()]
            for x in self.monitors:
                x.clear_metrics()
        psutil.moment = None
        for i in range(0, len(out), 1000):
            MlflowClient(self._tracking_uri).log_batch(self._run_id, metrics=out[i:i + 1000])
        self._process = None
        m._logger.info("Successfully terminated system metrics monitoring!")
    m.SystemMetricsMonitor.start, m.SystemMetricsMonitor.finish = start, finish


# ---------- trying a model before it is served ----------
@after("mlflow.models.python_api")
def _try(m):
    from types import SimpleNamespace

    class Here:
        """There is no second Python process: the model runs in this one."""

        def predict(self, model_uri, input_path, output_path, content_type, pip_requirements_override=None, extra_envs=None):
            from mlflow.pyfunc.scoring_server import _predict
            was = {k: os.environ.get(k) for k in extra_envs or {}}
            os.environ.update(extra_envs or {})
            try:
                _predict(model_uri, input_path, output_path, content_type)
            finally:
                for k, v in was.items():
                    if v is None:
                        os.environ.pop(k, None)
                    else:
                        os.environ[k] = v
    m.get_flavor_backend = lambda *a, **k: Here()
    m.shutil = SimpleNamespace(which=lambda name: "/usr/local/bin/" + name)


# ---------- predictions for the rows of a DataFrame ----------
@after("mlflow.pyfunc")
def _pyfunc(m):
    def spark_udf(spark, model_uri, result_type=None, env_manager=None, params=None, extra_env=None, prebuilt_env_uri=None, model_config=None):
        import numpy as np
        import pandas as pd
        from pyspark.sql.functions import col, pandas_udf
        from pyspark.sql.types import ArrayType, DataType, StringType
        model = m.load_model(model_uri, model_config=model_config)
        inputs = model.metadata.get_input_schema()
        names = [c.name for c in inputs.inputs] if inputs is not None and inputs.has_input_names() else None
        kind = result_type
        if kind is None:
            outs = model.metadata.get_output_schema()
            one = outs.inputs[0] if outs is not None and len(outs.inputs) == 1 else None
            kind = getattr(getattr(one, "type", None), "name", "double") if one is not None and type(one).__name__ == "ColSpec" else "double"
            kind = {"long": "bigint", "integer": "int", "datetime": "timestamp"}.get(kind, kind)
        many = isinstance(kind, ArrayType) or isinstance(kind, str) and kind.lower().startswith("array")
        text = isinstance(kind, StringType) or isinstance(kind, str) and kind.lower() == "string"
        table = isinstance(kind, DataType) and type(kind).__name__ == "StructType" or isinstance(kind, str) and ("struct" in kind.lower() or re.search(r"\w\s+\w", kind) or ":" in kind)

        def predict(*columns):
            if len(columns) == 1 and isinstance(columns[0], pd.DataFrame):
                data = columns[0]
            else:
                data = pd.concat(columns, axis=1)
                data.columns = names if names and len(names) == len(columns) else [str(i) for i in range(len(columns))]
            r = model.predict(data, params=params) if params else model.predict(data)
            if table:
                return pd.DataFrame(r)
            if isinstance(r, pd.DataFrame):
                r = r.iloc[:, 0] if not many else pd.Series(r.values.tolist())
            r = np.asarray(r) if not isinstance(r, (pd.Series, list)) else r
            if many:
                return pd.Series([list(x) for x in r])
            if isinstance(r, np.ndarray) and r.ndim == 2:
                r = r[:, 0]
            r = pd.Series(r).reset_index(drop=True)
            return r.astype(str) if text else r
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")  # about type hints of the function above
            udf = pandas_udf(predict, kind)

        def call(*args):
            if not args:
                if names is None:
                    raise m.MlflowException("Attempting to apply udf on zero columns because no column names were specified as arguments or inferred from the model signature.")
                args = names
            return udf(*[col(a) if isinstance(a, str) else a for a in args])
        call.__name__ = "udf"
        call.metadata = model.metadata
        return call
    m.spark_udf = spark_udf
