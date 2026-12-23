"""The program in a serving container: it loads registered models and answers requests with them.

One hidden Python session does this for all endpoints of a workspace (js/dbx-srv.js on the page sends the requests one after the other).
The scoring code of MLflow reads a request and writes its answer, so formats, checks and messages are those of a real model server.
"""
import contextlib
import json
import os
import re
import time
import traceback

import _mybdc

MODELS = {}  # key of a served entity -> its model
TRACES = []  # the traces of the request that is being answered
STATE = {"traced": None, "endpoint": ""}


@contextlib.contextmanager
def _env(more):
    """The environment variables of a served entity, for the time that its code runs."""
    was = {k: os.environ.get(k) for k in more}
    os.environ.update(more)
    try:
        yield
    finally:
        for k, v in was.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v


def _paths(text):
    """The paths of a real container in error texts."""
    return re.sub(rf"(?<![\w.])({_mybdc.OWN}fe/|{_mybdc.OWN}|{re.escape(_mybdc.SITE)})", _mybdc.HOME, text)


def _tracing(on):
    """MLflow's tracing for the model whose turn it is. Agents have it (agents.deploy sets ENABLE_MLFLOW_TRACING), other models do not.

    The trace of a request is kept for the answer. It goes to an experiment only when the environment of the endpoint names one.
    """
    import mlflow
    from mlflow.tracing.export.mlflow_v3 import MlflowV3SpanExporter as Exporter
    if not hasattr(Exporter, "_send"):
        Exporter._send = Exporter._log_trace

        def _log_trace(self, trace, prompts=None):
            trace.info.trace_metadata.update({"mlflow.source.name": STATE["endpoint"], "mlflow.databricks.modelServingEndpointName": STATE["endpoint"]})
            TRACES.append(trace)
            if os.environ.get("MLFLOW_EXPERIMENT_ID"):
                self._send(trace, prompts)
        Exporter._log_trace = _log_trace
        mlflow.tracing.disable_notebook_display()
    if STATE["traced"] != on:
        (mlflow.tracing.enable if on else mlflow.tracing.disable)()
        STATE["traced"] = on
    TRACES.clear()


def _agent(env):
    return env.get("ENABLE_MLFLOW_TRACING", "").lower() in ("true", "1")


def load(key, uri, env):
    t = time.perf_counter()
    env = json.loads(env)
    with _env(env):
        try:
            import mlflow.pyfunc
            import mlflow.pyfunc.scoring_server
            _tracing(_agent(env))
            MODELS[key] = mlflow.pyfunc.load_model(uri)
        except Exception as e:
            return json.dumps({"err": str(e), "kind": type(e).__name__, "tb": _paths(traceback.format_exc())})
    return json.dumps({"ms": round((time.perf_counter() - t) * 1000)})


def drop(key):
    MODELS.pop(key, None)
    return "{}"


def _bad(status, code, message, tb=None):
    return status, json.dumps({"error_code": code, "message": message, **({"stack_trace": tb} if tb else {})}), "application/json"


def _stream(model, body):
    """The answer in pieces, as server-sent events. An error in the middle comes with the last one."""
    out = []
    try:
        for e in model.predict_stream(body):
            out.append(e.model_dump(exclude_none=True) if hasattr(e, "model_dump") else e)
    except Exception as e:
        out.append({"databricks_output": {"error": {"error_code": "BAD_REQUEST", "message": f"{type(e).__name__}: {e}"}}})
    return out


def call(key, data, kind, env, rid="", endpoint=""):
    from mlflow.exceptions import MlflowException
    from mlflow.pyfunc import scoring_server
    model = MODELS.get(key)
    if model is None:
        return json.dumps({"gone": True})
    t = time.perf_counter()
    env = json.loads(env)
    body, more, stream = None, {}, False
    if "json" in kind and re.search(r'"(databricks_options|stream)"\s*:', data):  # fields for the container, not for the model
        try:
            body = json.loads(data)
        except ValueError:
            body = None
        if isinstance(body, dict):
            more = body.pop("databricks_options", None) or {}
            stream = body.get("stream") is True and getattr(model, "_predict_stream_fn", None) is not None
            if stream:
                body.pop("stream")
            data = json.dumps(body)
    with _env(env):
        _tracing(_agent(env))
        STATE["endpoint"] = endpoint
        try:
            if stream:
                events, status, mime = _stream(model, body), 200, "text/event-stream"
            else:
                r = scoring_server.invocations(data, kind, model, model.metadata.get_input_schema())
                status, body, mime = r.status, r.response, r.mimetype
        except MlflowException as e:
            status, body, mime = e.get_http_status_code(), e.serialize_as_json(), "application/json"
        except Exception as e:
            status, body, mime = _bad(500, "INTERNAL_ERROR", str(e), traceback.format_exc())
    extra = {}
    if more.get("return_trace"):
        extra["trace"] = TRACES[-1].to_dict() if TRACES else None
    if env.get("RETURN_REQUEST_ID_IN_RESPONSE", "").lower() == "true":
        extra["databricks_request_id"] = rid
    if stream:
        if extra and events and isinstance(events[-1], dict):
            events[-1] = {**events[-1], "databricks_output": {**extra, **events[-1].get("databricks_output", {})}}
        body = "".join(f"data: {json.dumps(e, default=str)}\n\n" for e in events) + "data: [DONE]\n\n"
    elif extra and status < 400 and body.startswith("{"):
        body = json.dumps({**json.loads(body), "databricks_output": extra}, default=str)
    return json.dumps({"s": status, "b": body if status < 400 else _paths(body), "m": mime, "ms": round((time.perf_counter() - t) * 1000, 3)})
