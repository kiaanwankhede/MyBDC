"""Requests to the model behind the judges."""
import functools
import json
from dataclasses import dataclass
from typing import Optional

import _wks


@dataclass
class ChatCompletionsResult:
    output: Optional[str] = None
    output_json: Optional[str] = None
    error_code: Optional[str] = None
    error_message: Optional[str] = None


class _Client:
    def get_chat_completions_result(self, user_prompt, system_prompt=None, tools=None, model=None, use_case=None):
        tools = [t if isinstance(t, dict) else t.to_dict() if hasattr(t, "to_dict") else t.model_dump(exclude_none=True) for t in tools or []]
        r = _wks.ask("judge", n="chat", a={"user": user_prompt, "system": system_prompt or "", "tools": tools})["v"]
        return ChatCompletionsResult(output=r["choices"][0]["message"].get("content"), output_json=json.dumps(r))


class _Context:
    def build_managed_rag_client(self):
        return _Client()


def get_context():
    return _Context()


def eval_context(f):
    @functools.wraps(f)
    def run(*args, **kwargs):
        return f(*args, **kwargs)
    return run
