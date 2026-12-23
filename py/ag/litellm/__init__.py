"""One interface for the models of many providers. A small stand-in of MyBDC for the package litellm: what MLflow needs from it to run judges.

Only the models of the workspace answer ("databricks/<endpoint>"). A request never goes to another provider.
"""
import json
import time
import uuid

import _wks

stand_in = True
set_verbose = False
suppress_debug_info = True
drop_params = False


class _Data(dict):
    """A dict whose keys are attributes too."""

    def __getattr__(self, name):
        try:
            return self[name]
        except KeyError:
            raise AttributeError(name) from None

    def __setattr__(self, name, value):
        self[name] = value

    def model_dump(self, **kwargs):
        return json.loads(json.dumps(self, default=str))

    dict = to_dict = model_dump


class Function(_Data):
    def __init__(self, arguments="", name=None, **more):
        super().__init__(arguments=arguments if isinstance(arguments, str) else json.dumps(arguments), name=name, **more)


class ChatCompletionMessageToolCall(_Data):
    def __init__(self, function, id=None, type="function", **more):
        super().__init__(function=function if isinstance(function, Function) else Function(**dict(function)), id=id or f"call_{uuid.uuid4().hex[:24]}", type=type, **more)


class Message(_Data):
    def __init__(self, content=None, role="assistant", tool_calls=None, **more):
        super().__init__(content=content, role=role, tool_calls=[c if isinstance(c, ChatCompletionMessageToolCall) else ChatCompletionMessageToolCall(**dict(c)) for c in tool_calls] if tool_calls else None, **more)


class Choices(_Data):
    pass


class Usage(_Data):
    pass


class ModelResponse(_Data):
    _hidden_params = {"response_cost": None}


class APIError(Exception):
    status_code = 500

    def __init__(self, message="", model=None, llm_provider=None, **more):
        super().__init__(message)
        self.message, self.model, self.llm_provider = message, model, llm_provider


class BadRequestError(APIError):
    status_code = 400


class UnsupportedParamsError(BadRequestError):
    pass


class ContextWindowExceededError(BadRequestError):
    pass


class NotFoundError(APIError):
    status_code = 404


class AuthenticationError(APIError):
    status_code = 401


class RateLimitError(APIError):
    status_code = 429


class RetryPolicy:
    def __init__(self, **kwargs):
        self.__dict__.update(kwargs)


def _plain(m):
    m = dict(m) if isinstance(m, dict) else {k: getattr(m, k) for k in ("role", "content", "tool_calls", "tool_call_id", "name") if getattr(m, k, None) is not None}
    return {k: v for k, v in m.items() if v is not None}


def completion(model, messages, tools=None, tool_choice=None, response_format=None, temperature=None, max_tokens=None, stop=None, top_p=None, **kwargs):
    """A chat with one endpoint of the workspace."""
    provider, _, name = str(model).partition("/")
    if provider not in ("databricks", "endpoints") or not name:
        raise BadRequestError(f"MyBDC sends no request to other providers. Use a model of this workspace, for example databricks/databricks-gpt-oss-120b, and not {model}.", model, provider)
    body = {"messages": [_plain(m) for m in messages], "tools": tools or None, "tool_choice": tool_choice if tools else None, "temperature": temperature, "max_tokens": max_tokens, "stop": stop, "top_p": top_p}
    if response_format is not None:
        body["response_schema"] = response_format if isinstance(response_format, dict) else response_format.model_json_schema()
    try:
        r = _wks.call("POST", f"/serving-endpoints/{_wks.part(name)}/invocations", {k: v for k, v in body.items() if v is not None})
    except _wks.RestError as e:
        kind = {400: BadRequestError, 401: AuthenticationError, 404: NotFoundError, 429: RateLimitError}.get(e.status, APIError)
        raise kind(str(e), model, provider) from None
    out = []
    for c in r.get("choices", []):
        m = c["message"]
        text = m.get("content")
        if isinstance(text, list):
            text = "\n".join(x["text"] for x in text if x.get("type") == "text")
        out.append(Choices(index=c.get("index", 0), finish_reason=c.get("finish_reason"), message=Message(content=text, role=m.get("role", "assistant"), tool_calls=m.get("tool_calls"))))
    return ModelResponse(id=r.get("id") or f"chatcmpl-{uuid.uuid4()}", object="chat.completion", created=int(time.time()), model=name, choices=out, usage=Usage(**(r.get("usage") or {})))


async def acompletion(*args, **kwargs):
    return completion(*args, **kwargs)


def token_counter(model="", messages=None, text=None, **kwargs):
    t = text if text is not None else "".join(str(_plain(m).get("content") or "") for m in messages or [])
    return max(1, round(len(t) / 4))


def get_max_tokens(model):
    return 128000


def completion_cost(*args, **kwargs):
    return 0.0
