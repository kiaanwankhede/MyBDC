"""Functions of Unity Catalog from Python: create them from Python code, look at them and run them.

A stand-in of MyBDC for the package unitycatalog-ai. The functions are those of the workspace, and they run with the rights of the user.
"""
import datetime
import decimal
import inspect
import json
import re
import textwrap
import types
import typing

import _wks
from unitycatalog.ai.core.base import FunctionExecutionResult

__all__ = ["DatabricksFunctionClient"]
SQL = {str: "STRING", int: "LONG", float: "DOUBLE", bool: "BOOLEAN", bytes: "BINARY", datetime.date: "DATE", datetime.datetime: "TIMESTAMP", datetime.timedelta: "INTERVAL DAY TO SECOND", decimal.Decimal: "DECIMAL(38, 18)"}


def _type(t, where):
    """The SQL type of a Python type hint."""
    if t in SQL:
        return SQL[t]
    origin, args = typing.get_origin(t), typing.get_args(t)
    if origin in (typing.Union, types.UnionType):
        rest = [a for a in args if a is not type(None)]
        if len(rest) == 1:
            return _type(rest[0], where)
        raise ValueError(f"The type hint of {where} allows several types. A function of Unity Catalog needs exactly one.")
    if origin in (list, tuple, set) and args:
        return f"ARRAY<{_type(args[0], where)}>"
    if origin is dict and len(args) == 2:
        return f"MAP<{_type(args[0], where)}, {_type(args[1], where)}>"
    if t in (list, dict, tuple, set) or origin in (list, dict, tuple, set):
        raise ValueError(f"The type hint of {where} has to name the type of its elements, for example list[str] or dict[str, int].")
    raise ValueError(f"Unity Catalog has no type for the type hint of {where}: {getattr(t, '__name__', t)}.")


def _doc(f):
    """The description of a function and of its parameters, from a docstring in Google style."""
    lines = inspect.cleandoc(f.__doc__ or "").split("\n")
    text, args, part, last = [], {}, "", ""
    for x in lines:
        head = re.match(r"^(Args|Arguments|Parameters|Returns|Return|Raises|Yields|Example|Examples|Note|Notes)\s*:\s*$", x.strip())
        if head and not x.startswith(" "):
            part = head[1]
        elif part in ("Args", "Arguments", "Parameters"):
            m = re.match(r"^\s+(\*{0,2}\w+)\s*(?:\(([^)]*)\))?\s*:\s*(.*)$", x)
            if m:
                last = m[1]
                args[last] = m[3].strip()
            elif last and x.strip():
                args[last] += " " + x.strip()
        elif not part:
            text.append(x.strip())
    return " ".join(x for x in text if x).strip(), args


def _q(s):
    return "'" + str(s).replace("\\", "\\\\").replace("'", "\\'") + "'"


def _name(*parts):
    return ".".join("`" + p.replace("`", "``") + "`" for p in parts)


def _value(v):
    return "NULL" if v is None else str(v).upper() if isinstance(v, bool) else str(v) if isinstance(v, (int, float)) else _q(v)


class DatabricksFunctionClient:
    """Creates and runs functions of Unity Catalog. They run on serverless compute."""

    def __init__(self, client=None, *, profile=None, execution_mode="serverless", **kwargs):
        if execution_mode not in ("serverless", "local"):
            raise ValueError(f"Execution mode '{execution_mode}' is not valid. Use 'serverless' or 'local'.")
        self.client, self.profile, self.execution_mode = client, profile, execution_mode
        self._local = {}

    def to_dict(self):
        return {"profile": self.profile}

    @staticmethod
    def _sql(text):
        from pyspark.sql import SparkSession
        return SparkSession.builder.getOrCreate().sql(text)

    def create_function(self, *, sql_function_body, **kwargs):
        """Runs a CREATE FUNCTION statement."""
        m = re.match(r"^\s*CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w`.\-]+)", sql_function_body, re.I)
        if not m:
            raise ValueError("The body has to be a CREATE FUNCTION statement with the full name of the function.")
        self._sql(sql_function_body).collect()
        return self.get_function(m[1].replace("`", ""))

    @staticmethod
    def _statement(func, catalog, schema, replace, deps=None, version="None"):
        name = f"{catalog}.{schema}.{func.__name__}"
        hints = typing.get_type_hints(func)
        text, about = _doc(func)
        if not text:
            raise ValueError(f"The function {func.__name__} needs a docstring in Google style. Its first line becomes the comment of the function, and a model reads it.")
        params = []
        for p in inspect.signature(func).parameters.values():
            if p.kind in (p.VAR_POSITIONAL, p.VAR_KEYWORD):
                raise ValueError(f"The function {func.__name__} has *args or **kwargs. A function of Unity Catalog has fixed parameters.")
            if p.name not in hints:
                raise ValueError(f"The parameter {p.name} of {func.__name__} has no type hint.")
            default = "" if p.default is p.empty else f" DEFAULT {_value(p.default)}"
            params.append(f"{p.name} {_type(hints[p.name], f'the parameter {p.name}')}{default} COMMENT {_q(about.get(p.name) or f'The parameter {p.name}')}")
        if "return" not in hints or hints["return"] is type(None):
            raise ValueError(f"The function {func.__name__} needs a type hint for its result.")
        src = textwrap.dedent(inspect.getsource(func))
        at = next(i for i, x in enumerate(src.split("\n")) if re.match(r"^(?:async\s+)?def\s", x))
        code = "\n".join(src.split("\n")[at:]).rstrip()
        body = f"{code}\n\nreturn {func.__name__}({', '.join(inspect.signature(func).parameters)})"
        env = f"\nENVIRONMENT (dependencies = {_q(json.dumps(list(deps)))}, environment_version = {_q(version)})" if deps else ""
        return name, f"CREATE {'OR REPLACE ' if replace else ''}FUNCTION {_name(catalog, schema, func.__name__)}({', '.join(params)})\nRETURNS {_type(hints['return'], 'the result')}\nLANGUAGE PYTHON{env}\nCOMMENT {_q(text)}\nAS $$\n{body}\n$$"

    def create_python_function(self, *, func, catalog, schema, replace=False, dependencies=None, environment_version="None", **kwargs):
        """Stores a Python function in Unity Catalog. Type hints give the types, the docstring gives the comments."""
        if not callable(func):
            raise ValueError("func has to be a Python function.")
        name, sql = self._statement(func, catalog, schema, replace, dependencies, environment_version)
        self._sql(sql).collect()
        self._local[name] = func
        return self.get_function(name)

    def create_wrapped_function(self, *, primary_func, functions, catalog, schema, replace=False, dependencies=None, environment_version="None", **kwargs):
        """The same for a function that needs other functions: their code goes into its body."""
        name, sql = self._statement(primary_func, catalog, schema, replace, dependencies, environment_version)
        helpers = "\n\n".join(textwrap.dedent(inspect.getsource(f)).rstrip() for f in functions)
        self._sql(sql.replace("AS $$\n", f"AS $$\n{helpers}\n\n", 1)).collect()
        self._local[name] = primary_func
        return self.get_function(name)

    def get_function(self, function_name, **kwargs):
        from databricks.sdk.service.catalog import FunctionInfo
        return FunctionInfo.from_dict(_wks.call("GET", f"/api/2.1/unity-catalog/functions/{_wks.part(function_name)}", client=self.client))

    def list_functions(self, catalog, schema, max_results=None, page_token=None, include_browse=None):
        from databricks.sdk.service.catalog import FunctionInfo
        L = _wks.call("GET", f"/api/2.1/unity-catalog/functions?catalog_name={_wks.part(catalog)}&schema_name={_wks.part(schema)}", client=self.client).get("functions", [])
        return [FunctionInfo.from_dict(x) for x in (L[:max_results] if max_results else L)]

    def delete_function(self, function_name, force=None, **kwargs):
        self._sql(f"DROP FUNCTION {_name(*function_name.split('.'))}").collect()

    def execute_function(self, function_name, parameters=None, **kwargs):
        """Runs a function with a dict of arguments. A mistake is in the field error of the result."""
        if self.execution_mode == "local" and function_name in self._local:
            try:
                return FunctionExecutionResult(format="SCALAR", value=str(self._local[function_name](**(parameters or {}))))
            except Exception as e:
                return FunctionExecutionResult(error=f"{type(e).__name__}: {e}")
        r = _wks.ask("tool", f="run", p=function_name, a=parameters or {})
        return FunctionExecutionResult(error=r["bad"]) if "bad" in r else FunctionExecutionResult(format=r["f"], value=r["t"], truncated=r.get("cut") or None)

    def get_function_source(self, function_name):
        """The Python code of a function, as a def with its parameters."""
        f = self.get_function(function_name)
        if (f.external_language or "").upper() != "PYTHON" or not f.routine_definition:
            raise ValueError(f"The function {function_name} is not written in Python.")
        kinds = {"STRING": "str", "LONG": "int", "INT": "int", "DOUBLE": "float", "FLOAT": "float", "BOOLEAN": "bool"}
        params = ", ".join(f"{p.name}: {kinds.get(p.type_text.upper().replace('BIGINT', 'LONG'), 'object')}" for p in (f.input_params.parameters if f.input_params else None) or [])
        return f"def {f.name}({params}):\n{textwrap.indent(textwrap.dedent(f.routine_definition).strip(), '    ')}\n"

    def get_function_as_callable(self, function_name, register_function=True, namespace=None):
        """A Python function that runs the code of a function of Unity Catalog in this session."""
        space = {} if namespace is None else namespace
        exec(self.get_function_source(function_name), space)
        return space[function_name.split(".")[-1]]
