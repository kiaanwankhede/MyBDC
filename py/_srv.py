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


def load(key, uri, env):
    t = time.perf_counter()
    with _env(json.loads(env)):
        try:
            import mlflow.pyfunc
            import mlflow.pyfunc.scoring_server
            MODELS[key] = mlflow.pyfunc.load_model(uri)
        except Exception as e:
            return json.dumps({"err": str(e), "kind": type(e).__name__, "tb": _paths(traceback.format_exc())})
    return json.dumps({"ms": round((time.perf_counter() - t) * 1000)})


def drop(key):
    MODELS.pop(key, None)
    return "{}"


def _bad(status, code, message, tb=None):
    return status, json.dumps({"error_code": code, "message": message, **({"stack_trace": tb} if tb else {})}), "application/json"


def call(key, data, kind, env):
    from mlflow.exceptions import MlflowException
    from mlflow.pyfunc import scoring_server
    model = MODELS.get(key)
    if model is None:
        return json.dumps({"gone": True})
    t = time.perf_counter()
    with _env(json.loads(env)):
        try:
            r = scoring_server.invocations(data, kind, model, model.metadata.get_input_schema())
            status, body, mime = r.status, r.response, r.mimetype
        except MlflowException as e:
            status, body, mime = e.get_http_status_code(), e.serialize_as_json(), "application/json"
        except Exception as e:
            status, body, mime = _bad(500, "INTERNAL_ERROR", str(e), traceback.format_exc())
    return json.dumps({"s": status, "b": body if status < 400 else _paths(body), "m": mime, "ms": round((time.perf_counter() - t) * 1000, 3)})
