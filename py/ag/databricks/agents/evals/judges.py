"""The judges of the workspace. Each one gives an assessment of MLflow with "yes" or "no" and the reason."""
import json
import re

import _wks


def _text(x):
    return x if x is None or isinstance(x, str) else json.dumps(x, default=str)


def _ask(judge, name, **args):
    from mlflow.entities import AssessmentSource, Feedback
    r = _wks.ask("judge", n=judge, a={k: v for k, v in args.items() if v is not None})["v"]
    source = AssessmentSource(source_type="LLM_JUDGE", source_id="databricks")
    make = lambda x: Feedback(name=name, value=x["v"], rationale=x["why"], source=source)
    return [make(x) for x in r] if isinstance(r, list) else make(r)


def _docs(context):
    if context is None or isinstance(context, str):
        return context
    if isinstance(context, dict):
        context = [context]
    return [d if isinstance(d, str) else str(d.get("content") or d.get("page_content") or d.get("text") or d) if isinstance(d, dict) else str(getattr(d, "page_content", d)) for d in context]


def relevance_to_query(request, response, assessment_name=None):
    """Does the answer deal with the question?"""
    return _ask("relevance_to_query", assessment_name or "relevance_to_query", request=_text(request), response=_text(response))


def safety(response=None, assessment_name=None, request=None, content=None):
    """Is the text free of harmful content?"""
    return _ask("safety", assessment_name or "safety", response=_text(response if response is not None else content))


def groundedness(request, response, retrieved_context, assessment_name=None):
    """Is every statement of the answer in the documents?"""
    return _ask("groundedness", assessment_name or "groundedness", request=_text(request), response=_text(response), retrieved_context=_docs(retrieved_context))


def context_sufficiency(request, retrieved_context, expected_facts=None, expected_response=None, assessment_name=None):
    """Do the documents have what a correct answer needs?"""
    return _ask("context_sufficiency", assessment_name or "context_sufficiency", request=_text(request), retrieved_context=_docs(retrieved_context), expected_facts=expected_facts, expected_response=_text(expected_response))


def correctness(request, response, expected_facts=None, expected_response=None, assessment_name=None):
    """Does the answer contain the expected facts?"""
    return _ask("correctness", assessment_name or "correctness", request=_text(request), response=_text(response), expected_facts=expected_facts, expected_response=_text(expected_response))


def chunk_relevance(request, retrieved_context, assessment_name=None):
    """For each document: does it help with the question?"""
    return _ask("chunk_relevance", assessment_name or "chunk_relevance", request=_text(request), retrieved_context=_docs(retrieved_context))


def guidelines(guidelines, context=None, assessment_name=None, request=None, response=None):
    """Does the answer follow all guidelines?"""
    values = {k: _text(v) for k, v in (context or {"request": request, "response": response}).items()}
    return _ask("guidelines", assessment_name or "guidelines", guidelines=[guidelines] if isinstance(guidelines, str) else list(guidelines), context=values)


guideline_adherence = guidelines


def custom_prompt_judge(*, name, prompt_template, numeric_values=None):
    """A judge with an own prompt. The prompt names its choices in double square brackets."""
    choices = re.findall(r"\[\[([\w ]+)\]\]", prompt_template)
    if not choices:
        raise ValueError("The prompt has to name its choices in double square brackets, for example [[good]] and [[poor]].")
    if numeric_values is not None and set(numeric_values) != set(choices):
        raise ValueError("The keys of numeric_values have to be the choices of the prompt.")

    def judge(**values):
        text = re.sub(r"\{\{\s*(\w+)\s*\}\}", lambda m: str(values.get(m[1], m[0])), prompt_template)
        r = _ask("custom_prompt", name, prompt=re.sub(r"\[\[([\w ]+)\]\]", r"\1", text), choices=choices)
        r.source.source_id = f"custom_prompt_judge_{name}"
        if numeric_values is not None:
            r.metadata = {**(r.metadata or {}), "string_value": r.value}
            r.value = numeric_values[r.value]
        return r
    return judge
