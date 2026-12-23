"""What the packages for agents need from the workspace: its address, the token of this session, REST requests and questions to the page."""
import json
from urllib.parse import quote

from _mlf import facts, page
from pyspark import _rt


class RestError(Exception):
    def __init__(self, status, code, message):
        super().__init__(f"{code}: {message}" if code else message)
        self.status, self.error_code, self.message = status, code, message


def login(client=None):
    """Address of the workspace and token: those of a WorkspaceClient, or of this session."""
    if client is None:
        f = facts()
        return f"https://{f['host']}", f["token"]
    head = client.config.authenticate()
    return client.config.host.rstrip("/"), head.get("Authorization", "").removeprefix("Bearer ").strip()


def send(verb, path, body=None, client=None):
    """The status and the JSON of the answer, also when the request failed."""
    host, token = login(client)
    data = None if body is None else json.dumps(body).encode()
    status, _, raw = page(verb, host + path, {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}, data)
    return status, json.loads(raw or b"{}")


def call(verb, path, body=None, client=None):
    status, r = send(verb, path, body, client)
    if status >= 400:
        raise RestError(status, r.get("error_code"), r.get("message") or str(r))
    return r


def part(name):
    return quote(str(name), safe="")


def ask(op, **args):
    return _rt.ask(op, **args)
