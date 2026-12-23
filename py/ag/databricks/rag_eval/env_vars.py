"""Settings of the evaluation."""
import os


class _Var:
    def __init__(self, name, default=None):
        self.name, self.default = name, default

    def get(self):
        return os.environ.get(self.name, self.default)

    def set(self, value):
        os.environ[self.name] = str(value)


RAG_EVAL_EVAL_SESSION_CLIENT_NAME = _Var("RAG_EVAL_EVAL_SESSION_CLIENT_NAME", "databricks-agents")
