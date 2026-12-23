"""An agent becomes an endpoint of Model Serving: one endpoint for each registered model, and each version is a served entity of it."""
import sys
from dataclasses import dataclass
from enum import Enum
from typing import Optional

import _wks

SIZES = ("Small", "Medium", "Large")
TASKS = ("agent/", "llm/v1/chat")


class PermissionLevel(Enum):
    NO_PERMISSIONS = "NO_PERMISSIONS"
    CAN_VIEW = "CAN_VIEW"
    CAN_QUERY = "CAN_QUERY"
    CAN_MANAGE = "CAN_MANAGE"


@dataclass
class Deployment:
    """One version of an agent on its endpoint."""

    model_name: str
    model_version: str
    endpoint_name: str
    served_entity_name: str
    query_endpoint: str  # address for requests
    endpoint_url: str  # page of the endpoint in the workspace
    workspace_id: Optional[str] = None


def _of(endpoint, entity):
    host = _wks.login()[0]
    name = endpoint["name"]
    return Deployment(entity["entity_name"], str(entity["entity_version"]), name, entity["name"], f"{host}/serving-endpoints/{name}/served-models/{entity['name']}/invocations", f"{host}/ml/endpoints/{name}", str(_wks.facts()["ws"]))


def _parts(name):
    p = str(name).split(".")
    if len(p) != 3 or not all(p):
        raise ValueError(f"'{name}' is not the full name of a model in Unity Catalog. Use <catalog>.<schema>.<model>.")
    return p


def _find(name):
    try:
        return _wks.call("GET", f"/api/2.0/serving-endpoints/{_wks.part(name)}")
    except _wks.RestError as e:
        if e.status == 404:
            return None
        raise


def _entities(endpoint):
    c = {**(endpoint.get("config") or {}), **{k: v for k, v in (endpoint.get("pending_config") or {}).items() if k == "served_entities"}}
    return c.get("served_entities") or []


def _check(name, version):
    """The model has to be an agent: MLflow notes the task of a ResponsesAgent, a ChatAgent and a chat model in the model."""
    from mlflow.models import get_model_info
    info = get_model_info(f"models:/{name}/{version}")
    task = str((info.metadata or {}).get("task") or "")
    if not task.startswith(TASKS):
        raise ValueError(f"The model {name}, version {version}, is not an agent: its signature does not fit to a chat. Write the agent as a mlflow.pyfunc.ResponsesAgent and log it again.")


def deploy(model_name, model_version, scale_to_zero=False, environment_vars=None, instance_profile_arn=None, tags=None, workload_size="Small", endpoint_name=None, budget_policy_id=None, usage_policy_id=None, description=None, **kwargs):
    """Puts a version of an agent on its endpoint. The first time the endpoint is made, later the new version takes over the requests when it is ready."""
    from mlflow.tracking.fluent import _get_experiment_id
    p = _parts(model_name)
    if workload_size not in SIZES:
        raise ValueError(f"workload_size has to be one of {', '.join(SIZES)}.")
    if instance_profile_arn:
        raise ValueError("Serverless compute has no instance profiles. Name the resources of the agent in log_model(resources=...) instead.")
    zero = bool(kwargs.pop("scale_to_zero_enabled", scale_to_zero))
    if kwargs:
        raise TypeError(f"deploy() got an unexpected keyword argument '{next(iter(kwargs))}'")
    version = str(model_version)
    _check(model_name, version)
    name = endpoint_name or ("agents_" + "-".join(p))[:63].rstrip("-_")
    entity = f"{'-'.join(p)}_{version}"[-63:].lstrip("-_")
    env = {"ENABLE_LANGCHAIN_STREAMING": "true", "ENABLE_MLFLOW_TRACING": "true", "RETURN_REQUEST_ID_IN_RESPONSE": "true"}
    exp = _get_experiment_id()  # the traces of the endpoint go to the experiment that is active now
    if exp:
        env["MLFLOW_EXPERIMENT_ID"] = str(exp)
    env.update({k: str(v) for k, v in (environment_vars or {}).items()})
    new = {"name": entity, "entity_name": model_name, "entity_version": version, "workload_size": workload_size, "workload_type": "CPU", "scale_to_zero_enabled": zero, "environment_vars": env}
    policy = usage_policy_id or budget_policy_id
    old = _find(name)
    if old is None:
        body = {"name": name, "config": {"served_entities": [new], "traffic_config": {"routes": [{"served_model_name": entity, "traffic_percentage": 100}]}}, "tags": [{"key": k, "value": str(v)} for k, v in (tags or {}).items()]}
        body.update({k: v for k, v in (("description", description), ("budget_policy_id", policy)) if v})
        body["ai_gateway"] = {"inference_table_config": {"enabled": True, "catalog_name": p[0], "schema_name": p[1], "table_name_prefix": p[2]}}
        try:
            made = _wks.call("POST", "/api/2.0/serving-endpoints", body)
        except _wks.RestError as e:
            if "ai_gateway" not in body or not any(x in e.message.lower() for x in ("table", "schema", "catalog")):
                raise
            sys.stderr.write(f"The endpoint gets no table for its requests: {e.message}\n")
            del body["ai_gateway"]
            made = _wks.call("POST", "/api/2.0/serving-endpoints", body)
    else:
        if any(x["entity_name"] == model_name and str(x["entity_version"]) == version for x in _entities(old)):
            made = old
            print(f"Version {version} of {model_name} is on the endpoint {name} already.")
        else:
            keep = [{k: x[k] for k in ("name", "entity_name", "entity_version", "workload_size", "workload_type", "scale_to_zero_enabled", "environment_vars") if k in x} for x in (old.get("config") or {}).get("served_entities", [])]
            routes = [{"served_model_name": x["name"], "traffic_percentage": 0} for x in keep] + [{"served_model_name": entity, "traffic_percentage": 100}]
            made = _wks.call("PUT", f"/api/2.0/serving-endpoints/{_wks.part(name)}/config", {"served_entities": [*keep, new], "traffic_config": {"routes": routes}})
            if tags:
                _wks.call("PATCH", f"/api/2.0/serving-endpoints/{_wks.part(name)}/tags", {"add_tags": [{"key": k, "value": str(v)} for k, v in tags.items()]})
    d = _of(made, new)
    if made is not old:
        print(f"\nThe deployment of {model_name}, version {version}, has started. It can take up to 15 minutes until the endpoint answers.\n\n  Endpoint: {d.endpoint_url}\n  Requests: {d.query_endpoint}\n")
    return d


def list_deployments():
    """All versions of agents that are on an endpoint of this workspace."""
    out = []
    for e in _wks.call("GET", "/api/2.0/serving-endpoints").get("endpoints", []):
        # the task of an endpoint is known as soon as its first version starts, the name from the beginning
        if str(e.get("task") or "").startswith("agent/") or e["name"].startswith("agents_"):
            out += [_of(e, x) for x in _entities(_find(e["name"]) or e) if x.get("entity_version")]
    return out


def get_deployments(model_name, model_version=None):
    """The deployments of one agent, the newest version first. With a version: only that one."""
    _parts(model_name)
    L = [d for d in list_deployments() if d.model_name == model_name and (model_version is None or d.model_version == str(model_version))]
    return sorted(L, key=lambda d: -int(d.model_version))


def delete_deployment(model_name, model_version=None):
    """Takes a version from its endpoint. Without a version, or when nothing else is left, the endpoint goes."""
    L = get_deployments(model_name, model_version)
    if not L:
        raise ValueError(f"There is no deployment of {model_name}{f', version {model_version}' if model_version is not None else ''}.")
    for name in sorted({d.endpoint_name for d in L}):
        gone = {d.served_entity_name for d in L if d.endpoint_name == name}
        e = _find(name)
        rest = [x for x in _entities(e) if x["name"] not in gone]
        if not rest:
            _wks.call("DELETE", f"/api/2.0/serving-endpoints/{_wks.part(name)}")
            continue
        was = {r.get("served_model_name") or r.get("served_entity_name"): r["traffic_percentage"] for r in ((e.get("config") or {}).get("traffic_config") or {}).get("routes", [])}
        share = {x["name"]: was.get(x["name"], 0) for x in rest}
        last = max(rest, key=lambda x: int(x["entity_version"]))["name"]
        share[last] += 100 - sum(share.values())
        keep = [{k: x[k] for k in ("name", "entity_name", "entity_version", "workload_size", "workload_type", "scale_to_zero_enabled", "environment_vars") if k in x} for x in rest]
        _wks.call("PUT", f"/api/2.0/serving-endpoints/{_wks.part(name)}/config", {"served_entities": keep, "traffic_config": {"routes": [{"served_model_name": n, "traffic_percentage": t} for n, t in share.items()]}})


def _endpoint(model_name):
    L = get_deployments(model_name)
    if not L:
        raise ValueError(f"There is no deployment of {model_name}.")
    return _find(L[0].endpoint_name)


def set_permissions(model_name, users, permission_level):
    """Gives users or groups a permission on the endpoint of an agent."""
    level = permission_level if isinstance(permission_level, PermissionLevel) else PermissionLevel(str(permission_level))
    e = _endpoint(model_name)
    who = [{("user_name" if "@" in u else "group_name"): u} for u in users]
    path = f"/api/2.0/permissions/serving-endpoints/{e['id']}"
    if level is not PermissionLevel.NO_PERMISSIONS:
        _wks.call("PATCH", path, {"access_control_list": [{**w, "permission_level": level.value} for w in who]})
        return
    keep = []
    for x in _wks.call("GET", path).get("access_control_list", []):
        own = [p for p in x.get("all_permissions", []) if not p.get("inherited")]
        if own and not any(all(x.get(k) == v for k, v in w.items()) for w in who):
            keep.append({**{k: x[k] for k in ("user_name", "group_name", "service_principal_name") if k in x}, "permission_level": own[0]["permission_level"]})
    _wks.call("PUT", path, {"access_control_list": keep})


def get_permissions(model_name):
    """Who may do what with the endpoint of an agent."""
    e = _endpoint(model_name)
    out = {}
    for x in _wks.call("GET", f"/api/2.0/permissions/serving-endpoints/{e['id']}").get("access_control_list", []):
        name = x.get("user_name") or x.get("group_name") or x.get("service_principal_name")
        out[name] = [p["permission_level"] for p in x.get("all_permissions", [])]
    return out
