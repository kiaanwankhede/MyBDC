"""Metrics that are a Python function."""
import functools

from databricks.rag_eval.evaluation.metrics import Metric


class CustomMetric(Metric):
    def __init__(self, name, eval_fn):
        self.name, self.eval_fn = name, eval_fn
        functools.update_wrapper(self, eval_fn)

    def __call__(self, *args, **kwargs):
        return self.eval_fn(*args, **kwargs)


def metric(eval_fn=None, *, name=None):
    """Makes a metric from a function. New code uses the decorator scorer of mlflow.genai.scorers."""
    if eval_fn is None:
        return lambda f: metric(f, name=name)
    return CustomMetric(name or eval_fn.__name__, eval_fn)
