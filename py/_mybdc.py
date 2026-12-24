"""The Python session of a notebook: runs cells, shows results and keeps the variables.

The web worker js/dbx-pyw.js starts this module and gives it three functions:
ask(text) puts a question to the page and waits for the answer, out(kind, text) sends printed text, show(text) sends another result.
"""
import ast
import asyncio
import builtins
import difflib
import inspect
import io
import json
import keyword
import linecache
import os
import re
import signal
import sys
import time
import tokenize
import traceback
import types

import _proc
import _tune

HOME = "/databricks/python/lib/python3.12/site-packages/"
SITE = "/lib/python3.12/site-packages/"
OWN = "/mybdc/"  # the packages of MyBDC: they stay out of tracebacks

main = types.ModuleType("__main__")
ns = main.__dict__
state = {"n": 0, "cell": "", "trees": {}, "limit": 10_000_000, "used": 0, "new": {}, "modules": {}, "errors": {}, "cwd": "/"}
_ask = _out = _show = None


# ---------- output ----------
class Stream(io.TextIOBase):
    """sys.stdout and sys.stderr of a cell."""
    encoding = "utf-8"
    errors = "strict"
    newlines = None

    def __init__(self, kind):
        self.kind = kind
        self.name = "<stdout>" if kind == "out" else "<stderr>"

    def write(self, s):
        if not isinstance(s, str):
            raise TypeError(f"string argument expected, got {type(s).__name__!r}")
        n = len(s)
        if n and _out:
            have = state["limit"] - state["used"]
            state["used"] += n
            if have > 0:
                _out(self.kind, s if n <= have else s[:have] + "\n*** WARNING: max output size exceeded, skipping output. ***\n")
        return n

    def writable(self):
        return True

    def flush(self):
        pass

    def isatty(self):
        return False

    def fileno(self):
        raise io.UnsupportedOperation("fileno")


def show(**what):
    """Another kind of result: a picture, HTML, Markdown and so on."""
    _show(json.dumps(what))


def ask(msg):
    return json.loads(_ask(json.dumps(msg)))


# ---------- time ----------
_sleep = time.sleep


def sleep(seconds):
    """time.sleep in short steps, so that a cell can be stopped."""
    if seconds < 0:
        raise ValueError("sleep length must be non-negative")
    end = time.monotonic() + seconds
    while True:
        rest = end - time.monotonic()
        if rest <= 0:
            return
        _sleep(min(rest, 0.05))


class Loop(asyncio.BaseEventLoop):
    """An event loop for a program that cannot give the control back: await works in cells and in asyncio.run()."""

    class _Selector:
        def select(self, timeout=None):
            if timeout is None:
                raise RuntimeError("The coroutine waits for something that never happens.")
            if timeout > 0:
                sleep(timeout)
            return []

        def close(self):
            pass

    def __init__(self):
        super().__init__()
        self._selector = self._Selector()

    def _process_events(self, event_list):
        pass

    def _write_to_self(self):
        pass

    def run_in_executor(self, executor, func, *args):
        f = self.create_future()
        try:
            f.set_result(func(*args))
        except Exception as e:
            f.set_exception(e)
        return f


class Policy(asyncio.DefaultEventLoopPolicy):
    _loop_factory = Loop


# ---------- the text of a cell ----------
LINE = re.compile(r"^(\s*)(?:([\w.\[\]'\", ]+?)\s*=\s*)?([%!])(?!=)(.*)$")
HELP = re.compile(r"^\s*(\?{1,2})?\s*([A-Za-z_][\w.]*)\s*(\?{1,2})?\s*$")
PIP = re.compile(r"^[%!]?(?:uv\s+)?pip3?\s+(\w+)(?:\s+(.*))?$")


def _magic_lines(src):
    """Replaces %magic, !command and name? by calls. Only lines that Python itself cannot read are touched."""
    lines, out, depth_text = src.split("\n"), [], ""
    for i, line in enumerate(lines):
        if depth_text and _open(depth_text):
            out.append(line)
            depth_text += "\n" + line
            continue
        m, h = LINE.match(line), HELP.match(line)
        if m and (m[3] == "!" or re.match(r"%?[A-Za-z_]", m[4])):
            pad, left, sign, rest = m[1], m[2], m[3], m[4]
            if sign == "!":
                call = f"get_ipython().getoutput({rest!r})" if left else f"get_ipython().system({rest.lstrip('!')!r})"
            else:
                name, _, arg = rest.partition(" ")
                call = f"get_ipython().run_line_magic({name!r}, {arg.strip()!r})"
            line = f"{pad}{left + ' = ' if left else ''}{call}"
            depth_text = ""
        elif h and (h[1] or h[3]):
            line = f"get_ipython().run_line_magic({'pinfo2' if '??' in (h[1], h[3]) else 'pinfo'!r}, {h[2]!r})"
            depth_text = ""
        else:
            depth_text = depth_text + "\n" + line if depth_text else line
            if not _open(depth_text):
                depth_text = ""
        out.append(line)
    return "\n".join(out)


def _open(text):
    """True inside of brackets or of a string over several lines."""
    try:
        for _ in tokenize.generate_tokens(io.StringIO(text + "\n").readline):
            pass
    except tokenize.TokenError:
        return True
    except (SyntaxError, IndentationError):
        return False
    return text.rstrip().endswith("\\")


def read(src, name):
    """The tree of a cell. Magic commands count only when the text is no Python without them."""
    try:
        return ast.parse(src, name)
    except SyntaxError as e:
        new = _magic_lines(src)
        if new == src:
            raise
        try:
            return ast.parse(new, name)
        except SyntaxError as e2:
            raise e2 from None


def steps(src):
    """Cuts a cell at its lines with pip and %restart_python: those run between the parts. Gives [kind, text] pairs as JSON."""
    out, part, seen = [], [], ""
    for line in src.split("\n"):
        t = line.strip()
        inside = bool(seen) and _open(seen)
        m = None if inside or line[:1] in " \t" else PIP.match(t)
        if m and (t[0] in "%!" or not part or all(not x.strip() or x.strip()[0] == "#" for x in part)):
            _part(out, part)
            out.append(["pip", t.lstrip("%!")])
            part.append("")
            seen = ""
        elif not inside and t == "%restart_python":
            _part(out, part)
            out.append(["restart", ""])
            part.append("")
            seen = ""
        else:
            part.append(line)
            seen = seen + "\n" + line if inside else line
    _part(out, part)
    return json.dumps(out)


def _part(out, part):
    if any(x.strip() for x in part):
        out.append(["py", "\n".join(part)])
    part[:] = [""] * len(part)


def name_of(cell):
    return f"<command-{cell}>"


def keep(name, src):
    linecache.cache[name] = (len(src), None, [x + "\n" for x in src.split("\n")], name)
    state["trees"].pop(name, None)


def where():
    """The statement of the person that runs now: the query history shows it."""
    f = sys._getframe(1)
    while f is not None and not f.f_code.co_filename.startswith("<command-"):
        f = f.f_back
    if f is None:
        return ""
    name, no = f.f_code.co_filename, f.f_lineno
    if name not in state["trees"]:
        try:
            state["trees"][name] = [(n.lineno, getattr(n, "body", None) and n.body[0].lineno - 1 or n.end_lineno) for n in ast.walk(read("".join(linecache.getlines(name)), name)) if isinstance(n, ast.stmt)]
        except (SyntaxError, TypeError):
            state["trees"][name] = []
    best = min((s for s in state["trees"][name] if s[0] <= no <= s[1]), key=lambda s: s[1] - s[0], default=(no, no))
    return "".join(linecache.getlines(name)[best[0] - 1:best[1]]).strip()[:1500]


# ---------- running ----------
class Exit(BaseException):
    """dbutils.notebook.exit"""

    def __init__(self, value):
        self.value = value


class Restart(BaseException):
    """dbutils.library.restartPython"""


def run(cell, src, opts):
    """Runs one part of a cell. Gives {st: ok | err | stop | exit | restart, ...} as JSON."""
    o = json.loads(opts)
    name = name_of(cell)
    state.update(cell=cell, used=0 if o.get("first", True) else state["used"], limit=int(o.get("limit") or 10) * 1_000_000)
    keep(name, src)
    for n, t in (o.get("names") or {}).items():
        ns[n] = _frame(t)
    before = {k: id(v) for k, v in ns.items()}
    res = {"st": "ok"}
    if o.get("first", True):
        state["errors"].pop(cell, None)
    dbg = _debugger(o["dbg"]) if o.get("dbg") else None
    signal.signal(signal.SIGINT, _cut)
    try:
        if state.get("reload") in ("1", "2", "3", "all", "complete", "explicit") and o.get("first", True):
            reload()
        if dbg:
            dbg.on()
        if state.get("script"):
            _exec(ast.parse(src, name), name)
        else:
            src = _cell_magic(src)
            if src is not None:
                _exec(read(src, name), name)
        if dbg:
            dbg.off()
        figures()
        _tell(o)
    except Exit as e:
        res = {"st": "exit", "v": e.value}
    except Restart:
        res = {"st": "restart"}
    except KeyboardInterrupt:
        res = {"st": "stop"}
    except BaseException as e:
        if dbg:
            dbg.off()
        if (type(e).__module__, type(e).__name__) in (("pyspark._rt", "Stop"), ("_dbg", "Quit")):
            res = {"st": "stop"}
        elif state.get("script") and isinstance(e, SystemExit) and e.code in (None, 0):
            res = {"st": "ok"}
        else:
            _tell(o, e)
            res = {"st": "err", **error(e)}
            _close()
            state["errors"][cell] = e  # the debugger can go back to it
            while len(state["errors"]) > 5:
                state["errors"].pop(next(iter(state["errors"])))
    finally:
        if dbg:
            dbg.end()
    try:
        res["df"] = frames(before)
    except BaseException:  # after Cancel the page answers no more questions of this cell
        res["df"] = []
    note()
    here = dict(os.environ), os.getcwd()
    if here != state["env"]:
        res["env"] = state["env"] = here
    return json.dumps(res)


def _tell(o, error=None):
    """Functions that a library wants to run after every cell, for example MLflow to show the traces of the cell."""
    m = sys.modules.get("IPython")
    if m is not None and o.get("last", True):
        m.get_ipython().events.trigger("post_execute")
        m.get_ipython().events.trigger("post_run_cell", m.ExecutionResult(error))


def _cut(number, frame):
    """Cancel stops the code of the person. When that code is done already, there is nothing to stop any more."""
    while frame is not None:
        if frame.f_code in LIVE:
            raise KeyboardInterrupt
        frame = frame.f_back


def _debugger(o):
    """The debugger of a cell. It is loaded when somebody debugs."""
    import _dbg
    _dbg.start(o)
    return _dbg


def after(cell, opts):
    """Opens the debugger at the error of a cell. Gives false when the error is not known any more."""
    import _dbg
    e = state["errors"].get(cell)
    return bool(e) and _dbg.error(json.loads(opts), e)


def _exec(tree, name):
    last = None
    if tree.body and isinstance(tree.body[-1], ast.Expr) and not state.get("script"):
        last = tree.body.pop()
        text = linecache.getlines(name)
        if text and "".join(text[last.lineno - 1:last.end_lineno]).split("#")[0].rstrip().endswith(";"):
            tree.body.append(last)
            last = None
    flags = 0 if state.get("script") else ast.PyCF_ALLOW_TOP_LEVEL_AWAIT
    if tree.body:
        _go(compile(tree, name, "exec", flags))
    if last is not None:
        v = _go(compile(ast.Expression(last.value), name, "eval", flags))
        if v is not None:
            echo(v)


LIVE = {_exec.__code__}  # the functions that run code of the person


def _go(code):
    if code.co_flags & inspect.CO_COROUTINE:
        return asyncio.get_event_loop_policy().get_event_loop().run_until_complete(eval(code, ns))
    return eval(code, ns)


def echo(v):
    """Shows the value of the last line, like IPython."""
    ns["_"] = builtins._ = v
    if state.get("plain"):  # ipython in the web terminal
        text = pretty(v)
        sys.stdout.write(f"\x1b[31mOut[{state['plain']}]: \x1b[0m" + ("\n" if "\n" in text else "") + text + "\n")
        return
    if rich(v):
        return
    sys.stdout.write(pretty(v) + "\n")


_plain = re.compile(r"^<([\w.]+) object at (0x[0-9a-f]+)>$")


def pretty(v):
    """The text of a value: long lists and dictionaries get one entry per line."""
    if type(v) in (list, tuple, dict, set, frozenset) and len(repr(v)) > 79:
        import pprint
        return pprint.pformat(v, width=79, compact=False, sort_dicts=False)
    r = repr(v)
    m = _plain.match(r)
    if m:
        return f"<{m[1]} at {m[2]}>"
    if inspect.isfunction(v) and r.startswith("<function "):
        try:
            return f"<function {v.__module__}.{v.__qualname__}{inspect.signature(v)}>"
        except (TypeError, ValueError):
            return r
    return f"{v.__module__}.{v.__qualname__}" if inspect.isclass(v) and v.__module__ != "builtins" else v.__name__ if inspect.isclass(v) else r


def rich(v):
    """Shows a value as a picture, HTML or Markdown when it offers that. True when it did."""
    if isinstance(v, type):
        return False
    b = getattr(v, "_repr_mimebundle_", None)
    if callable(b):
        try:
            d = b()
            d = d[0] if isinstance(d, tuple) else d
            if d and mime(d):
                return True
        except Exception:
            pass
    for attr, kind in (("_repr_html_", "text/html"), ("_repr_markdown_", "text/markdown"), ("_repr_svg_", "image/svg+xml"), ("_repr_png_", "image/png"), ("_repr_jpeg_", "image/jpeg"), ("_repr_latex_", "text/latex")):
        f = getattr(v, attr, None)
        if callable(f):
            try:
                d = f()
            except Exception:
                continue
            if d and mime({kind: d}):
                return True
    if type(v).__module__.startswith("matplotlib.figure"):
        picture(v)
        return True
    return False


def mime(d):
    """Shows the best form of a value that comes in several forms."""
    import base64
    t = d.get("application/databricks.mlflow.trace")
    if t:  # only the ids: the page draws the traces from what the experiment has
        t = json.loads(t)
        t = [json.loads(x) if isinstance(x, str) else x for x in (t if isinstance(t, list) else [t])]
        show(k="trace", l=[x["trace_id"] for x in t])
        return True

    def data(x):
        return x if isinstance(x, str) else base64.b64encode(x).decode()
    if "text/html" in d:
        show(k="html", h=d["text/html"])
    elif "image/png" in d:
        show(k="img", d="data:image/png;base64," + data(d["image/png"]).replace("\n", ""))
    elif "image/jpeg" in d:
        show(k="img", d="data:image/jpeg;base64," + data(d["image/jpeg"]).replace("\n", ""))
    elif "image/svg+xml" in d:
        show(k="html", h=d["image/svg+xml"])
    elif "text/markdown" in d:
        show(k="md", t=d["text/markdown"])
    elif "text/latex" in d:
        show(k="md", t=d["text/latex"])
    else:
        return False
    return True


# ---------- pictures of Matplotlib ----------
def picture(fig):
    import base64
    b = io.BytesIO()
    fig.savefig(b, format="png", bbox_inches="tight", dpi=fig.dpi * 1.5)
    show(k="img", d="data:image/png;base64," + base64.b64encode(b.getvalue()).decode(), w=round(_width(b.getvalue()) / 1.5))


def _width(png):
    return int.from_bytes(png[16:20], "big")


def figures():
    """Shows every open figure and closes it, at the end of a cell and with plt.show()."""
    plt = sys.modules.get("matplotlib.pyplot")
    if plt is None:
        return
    for n in plt.get_fignums():
        f = plt.figure(n)
        if f.get_axes() or f.texts:
            picture(f)
    plt.close("all")


def _close():
    plt = sys.modules.get("matplotlib.pyplot")
    if plt is not None:
        plt.close("all")


# ---------- DataFrames of a cell ----------
def _frame(name):
    from pyspark.sql.connect.dataframe import DataFrame
    from pyspark._rt import Plan
    return DataFrame(Plan("table", n=f"`{name}`"), ns["spark"])


def frames(before):
    """Variables with DataFrames that the cell made: the page lists them with their columns."""
    out = []
    S = sys.modules.get("pyspark.sql.connect.dataframe")
    P = sys.modules.get("pandas")
    for k, v in list(ns.items()):
        if k.startswith("_") or before.get(k) == id(v):
            continue
        if S and isinstance(v, S.DataFrame):
            try:
                out.append({"n": k, "c": "pyspark.sql.connect.dataframe.DataFrame", "f": [[f.name, _long(f.dataType)] for f in v.schema.fields]})
            except Exception:  # a mistake in the DataFrame shows up when its rows are needed
                pass
        elif P and isinstance(v, P.DataFrame):
            out.append({"n": k, "c": "pyspark.pandas.frame.DataFrame" if type(v).__module__.startswith("pyspark") else "pandas.core.frame.DataFrame", "f": [[str(c), str(t)] for c, t in v.dtypes.items()]})
    return out


def _long(t):
    n = t.typeName()
    return t.simpleString() if n == "decimal" else n if n not in ("array", "map", "struct") else n


# ---------- errors ----------
R, G, B, C, Y, N = "\033[0;31m", "\033[0;32m", "\033[1;32m", "\033[0;36m", "\033[0;33m", "\033[0m"


def _path(f):
    return HOME + f[len(SITE):] if f.startswith(SITE) else "/usr/lib/python3.12/" + f[len("/lib/python312.zip/"):] if f.startswith("/lib/python312.zip/") else f


def error(e):
    """The text of an exception for the page: name, message, traceback and the line in the cell."""
    kind = type(e).__name__
    try:
        msg = str(e)
    except Exception:
        msg = "<unprintable exception>"
    msg = msg.replace(OWN, HOME)
    ln = None
    if isinstance(e, SyntaxError):
        msg = f"{e.msg} ({e.filename}, line {e.lineno})" if e.filename else str(e.msg)
        if e.filename == name_of(state["cell"]):
            ln = [e.lineno, max(0, (e.offset or 1) - 1)]
    seen, parts = set(), []
    x = e
    while x is not None and id(x) not in seen:
        seen.add(id(x))
        parts.append((x, "\nThe above exception was the direct cause of the following exception:\n\n" if x.__cause__ is not None else "\nDuring handling of the above exception, another exception occurred:\n\n"))
        x = x.__cause__ if x.__cause__ is not None else None if x.__suppress_context__ else x.__context__
    text = ""
    for i, (x, join) in enumerate(reversed(parts)):
        text += _one(x, i == 0) + (parts[len(parts) - 2 - i][1] if i < len(parts) - 1 else "")
    at, near = _where(e)
    return {"n": kind, "m": msg, "tb": text, "ln": ln, "at": at, "near": near}


def _where(e):
    """The last place of the error in a cell, [cell, line], and names that are like the one that was not found (for the quick fix)."""
    at, frames, tb = None, [], e.__traceback__
    while tb is not None:
        f = tb.tb_frame.f_code.co_filename
        if f.startswith("<command-"):
            at = [f[len("<command-"):-1], tb.tb_lineno]
            frames.append(tb.tb_frame)
        tb = tb.tb_next
    if isinstance(e, SyntaxError) and (e.filename or "").startswith("<command-"):
        at = [e.filename[len("<command-"):-1], e.lineno]
    try:
        want, names = _wanted(e, frames[-1] if frames else None, at)
        names = {str(n) for n in names if isinstance(n, str) and (not n.startswith("_") or str(want).startswith("_"))}
        low = {n.lower(): n for n in names}
        hits = difflib.get_close_matches(str(want).lower(), low, 5, 0.55)
        return at, [low[n] for n in hits]
    except Exception:
        return at, []


def _wanted(e, frame, at):
    """The name that was not found, and the names that exist in its place."""
    if isinstance(e, AttributeError) and getattr(e, "name", None):
        return e.name, dir(e.obj)
    if isinstance(e, NameError) and getattr(e, "name", None):
        return e.name, [*(frame.f_locals if frame else ()), *_user(), *dir(builtins), *keyword.kwlist]
    if isinstance(e, ModuleNotFoundError):
        return e.name, [*sys.stdlib_module_names, *state.get("tops", ())]
    if isinstance(e, ImportError) and getattr(e, "name_from", None):
        return e.name_from, dir(sys.modules[e.name])
    if isinstance(e, KeyError) and e.args and isinstance(e.args[0], str):
        key, names, tb = e.args[0], [], e.__traceback__
        while tb is not None:  # a pandas DataFrame knows its columns
            me = tb.tb_frame.f_locals.get("self")
            names += list(getattr(me, "columns", ())) if type(me).__module__.startswith("pandas") else []
            tb = tb.tb_next
        line = linecache.getline(name_of(at[0]), at[1]) if at else ""
        for m in re.finditer(r"([A-Za-z_]\w*)\s*\[\s*['\"]" + re.escape(key), line):
            v = frame.f_locals.get(m[1], frame.f_globals.get(m[1]))
            names += list(v) if isinstance(v, dict) else []
        return key, names
    if isinstance(e, FileNotFoundError) and isinstance(e.filename, str):
        head, name = os.path.split(e.filename.rstrip("/"))
        return name, os.listdir(head or ".")
    return "", []


def _one(e, first):
    kind = type(e).__name__
    out = [f"{R}{'-' * 75}{N}", f"{R}{kind}{N}{' ' * max(1, 75 - len(kind) - 33)}Traceback (most recent call last)"]
    tb = e.__traceback__
    n = 0
    while tb is not None:
        code = tb.tb_frame.f_code
        f = code.co_filename
        if not f.startswith(OWN) and f not in ("<exec>", "<frozen importlib._bootstrap>", "<frozen importlib._bootstrap_external>"):
            n += 1
            no = tb.tb_lineno
            lines = linecache.getlines(f, tb.tb_frame.f_globals)
            fn = "" if code.co_name == "<module>" else f", in {C}{code.co_qualname}{N}{_args(tb.tb_frame)}"
            out.append(f"File {G}{_path(f)}, line {no}{N}{fn}" if f.startswith("<command-") else f"File {G}{_path(f)}:{no}{N}{fn}")
            lo, hi = max(1, no - 2), min(len(lines), no + 2)
            while lo < no and lo <= len(lines) and not lines[lo - 1].strip():
                lo += 1
            for i in range(lo, hi + 1):
                t = lines[i - 1].rstrip("\n")
                out.append(f"{B}----> {i}{N} {t}" if i == no else f"{G}{i:>7}{N} {t}")
            out.append("")
        tb = tb.tb_next
    if isinstance(e, SyntaxError) and e.filename:
        out = [f"  File {G}{_path(e.filename)}, line {e.lineno}{N}"]
        if e.text:
            t = e.text.rstrip("\n")
            pad = len(t) - len(t.lstrip())
            out += ["    " + t.lstrip(), "    " + " " * max(0, (e.offset or 1) - 1 - pad) + "^"]
        out.append(f"{R}{kind}{N}{R}:{N} {e.msg}\n")
        return "\n".join(out)
    try:
        m = str(e)
    except Exception:
        m = "<unprintable exception>"
    out.append(f"{R}{kind}{N}: {m}" if m else f"{R}{kind}{N}:")
    out += getattr(e, "__notes__", [])
    return "\n".join(out) + "\n"


def _args(frame):
    try:
        a = inspect.getargvalues(frame)
        return "(" + ", ".join(a.args + ([f"*{a.varargs}"] if a.varargs else []) + ([f"**{a.keywords}"] if a.keywords else [])) + ")"
    except Exception:
        return "()"


# ---------- magic commands ----------
def _cell_magic(src):
    m = re.match(r"^\s*%%(\w+)[ \t]*(.*)\n?([\s\S]*)$", src)
    if not m:
        return src
    f = CELL.get(m[1])
    if f is None:
        sys.stderr.write(f"UsageError: Cell magic `%%{m[1]}` not found.\n")
        return None
    return f(m[2].strip(), m[3])


def _time_text(s):
    for unit, k in (("s", 1), ("ms", 1e3), ("µs", 1e6), ("ns", 1e9)):
        if s * k >= 1 or unit == "ns":
            v = s * k
            return f"{int(v // 60)}min {int(v % 60)}s" if unit == "s" and v >= 60 else f"{v:.3g} {unit}"
    return "0 ns"


def _timed(f):
    t = time.perf_counter()
    c = time.process_time()
    try:
        return f()
    finally:
        w, u = time.perf_counter() - t, time.process_time() - c
        sys.stdout.write(f"CPU times: user {_time_text(u)}, sys: 0 ns, total: {_time_text(u)}\nWall time: {_time_text(w)}\n")


def _m_time(arg, body=None):
    src = arg if body is None else "\n" + body
    if not src.strip():
        return None
    name = name_of(state["cell"])
    tree = ast.parse(src.strip() if body is None else src, name)

    def go():
        last = tree.body.pop() if isinstance(tree.body[-1], ast.Expr) else None
        if tree.body:
            _go(compile(tree, name, "exec", ast.PyCF_ALLOW_TOP_LEVEL_AWAIT))
        return _go(compile(ast.Expression(last.value), name, "eval", ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)) if last else None
    return _timed(go)


def _m_timeit(arg, body=None):
    import timeit
    opt = dict(re.findall(r"-(n|r)\s*(\d+)", arg))
    stmt = re.sub(r"^(?:\s*-[nrt]\s*\d*)+", "", arg).strip()
    t = timeit.Timer(body if body else stmt, stmt if body else "pass", globals=ns)
    n = int(opt.get("n", 0)) or next((k for k in (10 ** i for i in range(8)) if t.timeit(k) >= 0.02), 10 ** 7)
    r = [x / n for x in t.repeat(int(opt.get("r", 7)), n)]
    m = sum(r) / len(r)
    s = (sum((x - m) ** 2 for x in r) / len(r)) ** 0.5
    sys.stdout.write(f"{_time_text(m)} ± {_time_text(s)} per loop (mean ± std. dev. of {len(r)} runs, {n:,} loop{'s' if n > 1 else ''} each)\n")


def _user(space=None):
    if space is not None:  # the names inside of a function, for the debugger
        return {k: v for k, v in space.items() if not k.startswith(("__", ".")) and not isinstance(v, types.ModuleType)}
    return {k: v for k, v in ns.items() if not k.startswith("_") and k not in state["given"] and not isinstance(v, types.ModuleType)}


def _m_who(arg):
    names = sorted(_user())
    sys.stdout.write("Interactive namespace is empty.\n" if not names else "\t ".join(names) + "\t \n")


def _m_whos(arg):
    rows = []
    for k, v in sorted(_user().items()):
        info = f"n={len(v)}" if isinstance(v, (list, tuple, dict, set)) else str(v).split("\n")[0]
        rows.append((k, type(v).__name__, info if len(info) < 50 else info[:20] + "<...>" + info[-20:]))
    if not rows:
        sys.stdout.write("Interactive namespace is empty.\n")
        return
    a, b = max(8, *(len(r[0]) for r in rows)), max(4, *(len(r[1]) for r in rows))
    sys.stdout.write(f"{'Variable':<{a}}   {'Type':<{b}}   Data/Info\n{'-' * (a + b + 15)}\n" + "".join(f"{x:<{a}}   {y:<{b}}   {z}\n" for x, y, z in rows))


def _m_reset(arg):
    for k in list(_user()):
        del ns[k]


def _m_pinfo(arg, deep=False):
    try:
        v = eval(arg, ns)
    except Exception:
        sys.stdout.write(f"Object `{arg}` not found.\n")
        return
    out = []
    if callable(v):
        try:
            out.append(f"{R}Signature:{N} {arg}{inspect.signature(v)}")
        except (TypeError, ValueError):
            pass
    if not callable(v):
        out += [f"{R}Type:{N}        {type(v).__name__}", f"{R}String form:{N} {str(v)[:200]}"]
    src = None
    if deep:
        try:
            src = inspect.getsource(v)
        except (TypeError, OSError):
            pass
    doc = inspect.getdoc(v) or "<no docstring>"
    out.append(f"{R}Source:{N}\n{src}" if src else f"{R}Docstring:{N}{' ' if chr(10) not in doc else chr(10)}{doc}")
    try:
        out.append(f"{R}File:{N}      {_path(inspect.getfile(v))}")
    except (TypeError, OSError):
        pass
    if callable(v):
        out.append(f"{R}Type:{N}      {type(v).__name__}")
    sys.stdout.write("\n".join(out) + "\n")


def _m_env(arg):
    if not arg:
        return dict(os.environ)
    k, _, v = arg.partition("=") if "=" in arg else arg.partition(" ")
    if not v:
        return os.environ[k]
    os.environ[k.strip()] = v.strip()
    sys.stdout.write(f"env: {k.strip()}={v.strip()}\n")


def _m_cd(arg):
    os.chdir(os.path.expanduser(arg) if arg else state["cwd"])
    sys.stdout.write(os.getcwd() + "\n")


def _m_size(arg):
    try:
        n = int(arg)
    except ValueError:
        raise ValueError(f"The value for set_cell_max_output_size_in_mb must be an integer between 1 and 20, got '{arg}'") from None
    if not 1 <= n <= 20:
        raise ValueError(f"The value for set_cell_max_output_size_in_mb must be an integer between 1 and 20, got '{arg}'")
    state["limit"] = n * 1_000_000


def _m_autoreload(arg):
    state["reload"] = arg.strip() or "now"
    reload()


def reload():
    """Loads modules of the workspace again when their files have changed (%autoreload 2)."""
    import importlib
    for m in list(sys.modules.values()):
        f = getattr(m, "__file__", None)
        if f and f.startswith(("/Workspace/", "/Volumes/")):
            try:
                t = os.stat(f).st_mtime
            except OSError:
                continue
            if state["modules"].get(f, t) != t:
                old = dict(vars(m))
                importlib.invalidate_caches()
                m = importlib.reload(m)
                for k, v in list(ns.items()):
                    if k in old and old[k] is v and hasattr(m, k):
                        ns[k] = getattr(m, k)
            state["modules"][f] = t


def note():
    """Remembers how old the files of new modules are."""
    for m in list(sys.modules.values()):
        f = getattr(m, "__file__", None)
        if f and f.startswith(("/Workspace/", "/Volumes/")) and f not in state["modules"]:
            try:
                state["modules"][f] = os.stat(f).st_mtime
            except OSError:
                pass


def _m_run(arg):
    raise SyntaxError("%run must be in a cell by itself, without other commands")


def _m_nothing(arg):
    return None


def _m_load(arg):
    if arg.split(".")[0] not in ("autoreload", "tensorboard", "mlflow"):
        raise ModuleNotFoundError(f"No module named '{arg}'")


def _m_history(arg):
    return None


LINES = {"time": _m_time, "timeit": _m_timeit, "who": _m_who, "whos": _m_whos, "who_ls": lambda a: sorted(_user()), "reset": _m_reset, "pinfo": _m_pinfo, "pinfo2": lambda a: _m_pinfo(a, True), "env": _m_env, "set_env": _m_env, "cd": _m_cd,
         "pwd": lambda a: os.getcwd(), "set_cell_max_output_size_in_mb": _m_size, "matplotlib": _m_nothing, "config": _m_nothing, "load_ext": _m_load, "reload_ext": _m_load, "autoreload": _m_autoreload, "run": _m_run, "precision": _m_nothing,
         "lsmagic": lambda a: sys.stdout.write("Available line magics:\n" + "  ".join("%" + x for x in sorted(LINES)) + "\n\nAvailable cell magics:\n" + "  ".join("%%" + x for x in sorted(CELL)) + "\n") and None, "history": _m_history, "sh": lambda a: system(a), "pip": lambda a: system("pip " + a)}


def _c_capture(arg, body):
    name = next((x for x in arg.split() if not x.startswith("-")), None)
    out, err = io.StringIO(), io.StringIO()
    o, e = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = out, err
    try:
        _exec(read("\n" + body, name_of(state["cell"])), name_of(state["cell"]))
    finally:
        sys.stdout, sys.stderr = o, e
    if name:
        ns[name] = types.SimpleNamespace(stdout=out.getvalue(), stderr=err.getvalue(), outputs=[], show=lambda: sys.stdout.write(out.getvalue()) and None)


def _c_writefile(arg, body):
    add = arg.startswith("-a ")
    p = arg[3:].strip() if add else arg
    was = os.path.exists(p)
    with open(p, "a" if add else "w") as f:
        f.write(body if body.endswith("\n") else body + "\n")
    sys.stdout.write(f"{'Appending to' if add and was else 'Overwriting' if was else 'Writing'} {p}\n")


def _c_time(arg, body):
    v = _m_time("", body)
    if v is not None:
        echo(v)


CELL = {"time": _c_time, "timeit": lambda a, b: _m_timeit(a, b), "capture": _c_capture, "writefile": _c_writefile, "html": lambda a, b: show(k="html", h=b), "HTML": lambda a, b: show(k="html", h=b), "markdown": lambda a, b: show(k="md", t=b), "svg": lambda a, b: show(k="html", h=b),
        "bash": lambda a, b: system(b), "sh": lambda a, b: system(b), "javascript": lambda a, b: show(k="html", h=f"<script>{b}</script>"), "js": lambda a, b: show(k="html", h=f"<script>{b}</script>")}


def system(cmd, quiet=False):
    """!command: the shell of the page runs it."""
    r = _proc.shell(cmd)
    if quiet:
        return r["out"]
    if r["out"]:
        sys.stdout.write(r["out"])
    return None


# ---------- what the page wants to know ----------
def variables(space=None):
    """All variables for the panel Variables."""
    out = []
    S = sys.modules.get("pyspark.sql.connect.dataframe")
    for k, v in _user(space).items():
        t = type(v)
        x = {"n": k, "t": t.__name__, "v": ""}
        try:
            if S and isinstance(v, S.DataFrame):
                x.update(t="DataFrame", v="", f=[[f.name, _long(f.dataType)] for f in v._cached_schema.fields] if v._cached_schema else [], q=1)
            elif t.__module__.startswith("pandas.") and hasattr(v, "columns"):
                x.update(v=f"[{len(v)} rows x {len(v.columns)} columns]", f=[[str(c), str(d)] for c, d in v.dtypes.items()], q=2)
            elif t.__module__.startswith("pandas.") and hasattr(v, "dtype"):
                x.update(v=f"Length: {len(v)}, dtype: {v.dtype}")
            elif t.__module__ == "numpy" and hasattr(v, "shape"):
                x.update(v=f"shape={v.shape}, dtype={v.dtype}")
            elif inspect.isfunction(v) or inspect.isbuiltin(v) or inspect.isclass(v):
                x.update(t="type" if inspect.isclass(v) else "function", v=f"{k}{inspect.signature(v)}" if not inspect.isclass(v) else f"{v.__module__}.{v.__qualname__}")
            else:
                r = repr(v)
                x["v"] = r if len(r) <= 300 else r[:300] + "…"
                if isinstance(v, (list, tuple, dict, set, str)):
                    x["l"] = len(v)
        except Exception as e:
            x["v"] = f"<{type(e).__name__}>"
        out.append(x)
    return json.dumps(sorted(out, key=lambda x: x["n"].lower()))


def complete(src, pos, space=None):
    """Names for the cursor position: variables, attributes, keywords and columns of a DataFrame."""
    names = ns if space is None else space
    text = src[:pos]
    m = re.search(r"([A-Za-z_][\w.\[\]'\"()]*)?$", text)
    word = m[0] or ""
    out = []

    def add(names, obj=None, skip=True):
        for n in names:
            if skip and n.startswith("_") and not last.startswith("_"):
                continue
            if not n.lower().startswith(last.lower()):
                continue
            kind = "variable"
            if obj is not None:
                try:
                    v = inspect.getattr_static(obj, n)
                    kind = "class" if inspect.isclass(v) else "property" if isinstance(v, property) else "function" if callable(v) or isinstance(v, (classmethod, staticmethod)) else "module" if inspect.ismodule(v) else "variable"
                except AttributeError:
                    pass
            out.append({"l": n, "k": kind})
    key = re.search(r"([A-Za-z_][\w.]*)\[\s*(['\"])([^'\"\]]*)$", text)
    if key:  # df["col
        last = key[3]
        try:
            v = eval(key[1], names)
            keys = list(v.keys()) if isinstance(v, dict) else [str(c) for c in v.columns]
        except Exception:
            keys = []
        add([k for k in keys if isinstance(k, str)], skip=False)
        return json.dumps({"from": pos - len(last), "l": out[:300]})
    imp = re.search(r"^\s*(?:from\s+([\w.]+)\s+import\s+(?:[\w, ]*,\s*)?(\w*)|(?:import|from)\s+([\w.]*))$", text.rsplit("\n", 1)[-1])
    if imp:
        last = imp[2] if imp[1] else (imp[3] or "").rpartition(".")[2]
        if imp[1]:
            try:
                mod = sys.modules.get(imp[1]) or __import__(imp[1], fromlist=["x"])
                add([n for n in dir(mod)], mod)
            except Exception:
                pass
        else:
            import pkgutil
            up = (imp[3] or "").rpartition(".")[0]
            if up:
                mod = sys.modules.get(up)
                add([x.name for x in pkgutil.iter_modules(getattr(mod, "__path__", []))])
            else:
                add(sorted(set(state["tops"]) | {x for x in sys.modules if "." not in x}))
        return json.dumps({"from": pos - len(last), "l": out[:300]})
    head, dot, last = word.rpartition(".")
    if dot:
        if re.fullmatch(r"[A-Za-z_]\w*(\.[A-Za-z_]\w*)*", head):
            try:
                v = eval(head, names)
                add(sorted(set(dir(v))), v)
            except Exception:
                pass
    else:
        last = re.search(r"\w*$", word)[0]
        if last or not word:
            for k in names:
                add([k])
            add(dir(builtins), builtins)
            add([k for k in keyword.kwlist], None)
            for x in out:
                if x["l"] in keyword.kwlist:
                    x["k"] = "keyword"
                elif x["k"] == "variable" and x["l"] in names:
                    v = names[x["l"]]
                    x["k"] = "class" if inspect.isclass(v) else "module" if inspect.ismodule(v) else "function" if callable(v) else "variable"
    seen = {}
    for x in out:
        seen.setdefault(x["l"], x)
    return json.dumps({"from": pos - len(last), "l": list(seen.values())[:400]})


def signature(src, pos):
    """The parameters and the text of the function in front of the cursor."""
    m = re.search(r"([A-Za-z_][\w.]*)\s*\((?:[^()]|\([^()]*\))*$", src[:pos])
    if not m:
        return json.dumps(None)
    try:
        v = eval(m[1], ns)
        return json.dumps({"n": m[1], "s": str(inspect.signature(v)), "d": (inspect.getdoc(v) or "")[:1500]})
    except Exception:
        return json.dumps(None)


def lint(src):
    """A mistake in the syntax for the editor."""
    try:
        read(_blank(src), "<cell>")
        return json.dumps(None)
    except SyntaxError as e:
        return json.dumps({"ln": e.lineno or 1, "col": max(0, (e.offset or 1) - 1), "m": e.msg})
    except ValueError:
        return json.dumps(None)


def own_files(name):
    """The text of an own module of the person (a file, or all files of a folder), when an import of this name would find one."""
    if not re.fullmatch(r"[A-Za-z_]\w*(?:/[\w.\- ]+)*(?:\.py)?", name):
        return "[]"
    out = []
    for p in dict.fromkeys(["", *sys.path]):
        if p.startswith(("/lib/", "/mybdc")) and not p.startswith(("/mybdc/ag", "/mybdc/ao")):
            continue
        base = os.path.join(p or os.getcwd(), name)
        try:
            if name.endswith(".py") or os.path.isfile(base + ".py"):
                files = [base if name.endswith(".py") else base + ".py"]
            elif os.path.isfile(os.path.join(base, "__init__.py")):
                files = [os.path.join(d, f) for d, _, F in os.walk(base) for f in F if f.endswith(".py")][:60]
            else:
                continue
            for f in files:
                with open(f, encoding="utf-8", errors="replace") as h:
                    out.append(h.read())
            break
        except OSError:
            continue
    return json.dumps(out)


def _blank(src):
    return re.sub(r"^\s*%%\w+.*", "", "\n".join("" if PIP.match(x.strip()) and x.strip()[:1] in "%!p" else x for x in src.split("\n")))


# ---------- start ----------
def boot(ask_, out_, show_, info):
    """Makes the names that every notebook has: spark, dbutils, display and so on."""
    global _ask, _out, _show
    _ask, _out, _show = ask_, out_, show_
    o = json.loads(info)
    sys.stdout, sys.stderr = Stream("out"), Stream("err")
    sys.modules["__main__"] = main
    time.sleep = sleep
    asyncio.set_event_loop_policy(Policy())
    asyncio.get_event_loop_policy().set_event_loop(Loop())
    state["input"] = builtins.input  # for programs in the web terminal
    builtins.input = _input
    from pyspark import _rt
    _rt.call, _rt.where = ask, where
    from pyspark.sql import SparkSession
    from pyspark.sql.functions import udf
    import dbruntime
    from dbruntime.dbutils import DBUtils
    from dbruntime.display import display, displayHTML
    from IPython import _shell
    spark = SparkSession()
    dbutils = DBUtils(spark)
    _shell.user_ns = ns
    ns.update(__builtins__=builtins, spark=spark, dbutils=dbutils, display=display, displayHTML=displayHTML, sql=spark.sql, table=spark.table, udf=udf, getArgument=dbutils.widgets.getArgument, get_ipython=lambda: _shell)
    builtins.get_ipython = ns["get_ipython"]
    builtins.display = display
    state["given"] = set(ns)
    state["tops"] = o.get("tops") or []
    state["cwd"] = o.get("cwd") or "/"
    os.environ.update({k: str(v) for k, v in (o.get("env") or {}).items()})
    sys.argv = list(o.get("argv") or ["db_ipykernel_launcher.py"])
    state["script"] = bool(o.get("argv"))  # a Python file as the task of a job: no magic commands, no value of the last line
    if state["script"]:
        ns["__file__"] = sys.argv[0]
    sys.version = "3.12.3 (main, Nov  6 2025, 13:44:16) [GCC 13.3.0]"
    _proc.install()
    _tune.install()
    try:
        os.chdir(state["cwd"])
    except OSError:
        pass
    state["env"] = dict(os.environ), state["cwd"]
    # the folder of the notebook, and in a Git folder also its root
    sys.path.extend(p for p in dict.fromkeys([state["cwd"], o.get("root") or "/"]) if p != "/")
    return dbruntime.__name__


def _input(prompt=""):
    raise NotImplementedError("raw_input was called, but this frontend does not support input requests.")


_input.__name__ = "input"
del traceback
