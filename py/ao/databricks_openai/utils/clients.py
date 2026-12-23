"""OpenAI clients that know the address and the token of the workspace."""
from openai import AsyncOpenAI, OpenAI

import _wks


def _args(workspace_client, base_url, native, gateway, more):
    if native and gateway:
        raise ValueError("Set either use_ai_gateway or use_ai_gateway_native_api, not both.")
    if base_url and (native or gateway):
        raise ValueError("base_url cannot be combined with use_ai_gateway or use_ai_gateway_native_api.")
    host, token = _wks.login(workspace_client)
    path = "/ai-gateway/openai/v1" if native else "/ai-gateway/mlflow/v1" if gateway else "/serving-endpoints"
    more.pop("follow_redirects", None)
    return {"base_url": base_url or host + path, "api_key": more.pop("api_key", None) or token, **more}


class DatabricksOpenAI(OpenAI):
    """OpenAI client for the model endpoints of a workspace. Without arguments it uses the login of the notebook."""

    def __init__(self, workspace_client=None, base_url=None, use_ai_gateway_native_api=False, use_ai_gateway=False, **kwargs):
        super().__init__(**_args(workspace_client, base_url, use_ai_gateway_native_api, use_ai_gateway, kwargs))


class AsyncDatabricksOpenAI(AsyncOpenAI):
    """The same for code with async and await."""

    def __init__(self, workspace_client=None, base_url=None, use_ai_gateway_native_api=False, use_ai_gateway=False, **kwargs):
        super().__init__(**_args(workspace_client, base_url, use_ai_gateway_native_api, use_ai_gateway, kwargs))
