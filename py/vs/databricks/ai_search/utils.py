import base64
import json
import time
from datetime import date, datetime, timedelta
from urllib.parse import urlsplit

from _mlf import facts, page
from databricks.ai_search.exceptions import AISearchException

BASE = "/api/2.0/vector-search"


def plain(v):
    """Values that JSON does not know: numbers of NumPy, dates."""
    if isinstance(v, (date, datetime)):
        return v.isoformat()
    if hasattr(v, "tolist"):
        return v.tolist()
    raise TypeError(f"{type(v).__name__} cannot be sent to an index")


class Login:
    """Who asks: the session of the notebook, a personal access token, or a service principal with its client secret."""

    def __init__(self, workspace_url=None, token=None, client_id=None, client_secret=None):
        if bool(client_id) != bool(client_secret):
            raise ValueError("A service principal needs service_principal_client_id and service_principal_client_secret.")
        if token and client_id:
            raise ValueError("Give either personal_access_token or the client ID and secret of a service principal, not both.")
        f = {} if workspace_url and (token or client_id) else facts()
        host = workspace_url or f.get("host")
        self.host = (host if "://" in host else "https://" + host).rstrip("/")
        self.own = not token and not client_id
        self._token, self._pair, self._until = token or (None if client_id else f["token"]), (client_id, client_secret), 0

    def _send(self, verb, path, headers, data):
        r = page(verb, self.host + path, headers, data)
        if r is None:
            raise ConnectionError(f"{urlsplit(self.host).hostname} is not a workspace of this practice copy.")
        status, _, raw = r
        try:
            body = json.loads(raw or b"{}")
        except ValueError:
            body = {"message": raw.decode(errors="replace")}
        if status >= 400:
            raise AISearchException(status, body.get("error_code"), body.get("message") or body.get("error_description") or str(body))
        return body

    def token(self):
        if self._pair[0] and time.time() > self._until - 60:
            key = base64.b64encode(":".join(self._pair).encode()).decode()
            r = self._send("POST", "/oidc/v1/token", {"Authorization": f"Basic {key}", "Content-Type": "application/x-www-form-urlencoded"}, b"grant_type=client_credentials&scope=all-apis")
            self._token, self._until = r["access_token"], time.time() + r.get("expires_in", 3600)
        return self._token

    def call(self, verb, path, body=None):
        data = None if body is None else json.dumps(body, default=plain).encode()
        return self._send(verb, BASE + path, {"Authorization": f"Bearer {self.token()}", "Content-Type": "application/json"}, data)


def wait(look, good, bad, what, verbose, timeout):
    """Asks again until the state is good."""
    end = time.time() + (timeout.total_seconds() if isinstance(timeout, timedelta) else timeout)
    while True:
        r = look()
        state = good(r)
        if state is True:
            return r
        if bad(r):
            raise RuntimeError(f"{what} has failed: {state}")
        if time.time() > end:
            raise TimeoutError(f"{what} is not ready yet: {state}")
        if verbose:
            print(f"{what}: {state}")
        time.sleep(1)
