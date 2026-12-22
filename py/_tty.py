"""Python in the web terminal.

A program prints while it runs and can ask the person for a line (input, sys.stdin, getpass).
python3 and ipython without a file show a prompt: the page sends one line after the other.
The session belongs to the terminal alone, so nothing has to be put back at the end.
"""
import builtins
import codeop
import io
import json
import os
import signal
import sys
import traceback

import _mybdc
import _proc


class Keys(io.TextIOBase):
    """Standard input: a line is asked for when the program wants it."""
    encoding, errors, mode, name = "utf-8", "strict", "r", "<stdin>"
    rest = ""

    def readable(self):
        return True

    def isatty(self):
        return True

    def fileno(self):
        raise io.UnsupportedOperation("fileno")

    def readline(self, size=-1):
        if not self.rest:
            self.rest = _line()
        n = self.rest.find("\n") + 1 or len(self.rest)
        if size is not None and 0 <= size < n:
            n = size
        text, self.rest = self.rest[:n], self.rest[n:]
        return text

    def read(self, size=-1):
        out = []
        while True:
            text = self.readline()
            if not text:
                return "".join(out)
            out.append(text)


def _line(hidden=False):
    from pyspark import _rt
    r = _rt.ask("stdin", h=hidden)
    if r.get("cut"):
        raise KeyboardInterrupt
    return r.get("v") or ""


def _password(prompt="Password: ", stream=None):
    sys.stderr.write(prompt)
    text = _line(True)
    sys.stderr.write("\n")
    if not text:
        raise EOFError
    return text.rstrip("\n")


def _ready(cwd, env):
    import getpass
    signal.signal(signal.SIGINT, _mybdc._cut)
    getpass.getpass = _password
    builtins.input = _mybdc.state["input"]
    sys.stdin = Keys()
    _mybdc.state.update(used=0, limit=1 << 50, plain=True)
    os.environ.clear()
    os.environ.update(env)
    os.chdir(cwd)


def program(argv, cwd, env):
    """python <file>, python -c, python -m. Gives the exit code."""
    _ready(cwd, json.loads(env))
    return json.dumps(_proc.script(json.loads(argv), cwd, live=Keys())[0])


# ---------- python3 ----------
class Prompt:
    def __init__(self):
        self.names = {"__name__": "__main__", "__doc__": None, "__package__": None, "__loader__": None, "__spec__": None, "__builtins__": builtins}
        self.lines = []
        self.compile = codeop.CommandCompiler()

    def push(self, line):
        """Runs the statement when it is complete: more, ok or the code of exit()."""
        self.lines.append(line)
        try:
            code = self.compile("\n".join(self.lines), "<stdin>", "single")
        except (OverflowError, SyntaxError, ValueError) as e:
            self.lines.clear()
            sys.stderr.write("".join(traceback.format_exception_only(type(e), e)))
            return "ok"
        if code is None:
            return "more"
        self.lines.clear()
        try:
            _run(code, self.names)
        except SystemExit as e:
            return _leave(e)
        except KeyboardInterrupt:
            sys.stderr.write("KeyboardInterrupt\n")
        except BaseException as e:
            sys.stderr.write("".join(traceback.format_exception(type(e), e, e.__traceback__.tb_next.tb_next)))
        return "ok"


def _run(code, names):
    exec(code, names)


def _leave(e):
    if e.code is not None and not isinstance(e.code, int):
        sys.stderr.write(f"{e.code}\n")
        return 1
    return 0 if e.code is None else e.code & 255


now = Prompt()


def start(kind, cwd, env):
    global now
    now = Prompt()
    _ready(cwd, json.loads(env))
    sys.argv = [""]
    if "" not in sys.path:
        sys.path.insert(0, "")
    sys.displayhook = sys.__displayhook__
    builtins.exit = builtins.quit = _Quit()
    if kind == "ipython":  # its names are those of the session, without the things of a notebook
        for n in _mybdc.state["given"] - {"__builtins__", "display", "get_ipython"}:
            _mybdc.ns.pop(n, None)
        _mybdc.ns["__name__"] = "__main__"
    return json.dumps(None)


class _Quit:
    def __repr__(self):
        return "Use exit() or Ctrl-D (i.e. EOF) to exit"

    def __call__(self, code=None):
        raise SystemExit(code)


def push(line):
    return json.dumps(now.push(line))


def clear():
    now.lines.clear()
    return json.dumps(None)


def complete(kind, src, pos):
    return _mybdc.complete(src, pos, None if kind == "ipython" else now.names)


# ---------- ipython ----------
def whole(src):
    """Whether a text can run now, or whether another line has to come."""
    t = src.strip()
    if not t or t[0] in "!?" or t.endswith("?"):
        return json.dumps(True)
    if t.startswith("%%"):
        return json.dumps(src.endswith("\n"))
    if t[0] == "%" and "\n" not in t:
        return json.dumps(True)
    try:
        return json.dumps(codeop.compile_command(src, "<input>", "single") is not None)
    except (OverflowError, SyntaxError, ValueError) as e:
        return json.dumps("multiple statements" not in str(e) or src.endswith("\n"))


def cell(n, src):
    """Runs a cell of IPython. Gives {st, v}."""
    _mybdc.state["plain"] = n
    r = json.loads(_mybdc.run(f"ipython-{n}", src, json.dumps({"limit": 1 << 30})))
    if r["st"] == "err":
        sys.stdout.write((r.get("tb") or f"{r['n']}: {r['m']}").rstrip() + "\n")
    if r["st"] == "stop":
        sys.stdout.write("\x1b[31mKeyboardInterrupt\x1b[0m: \n")
    return json.dumps({"st": r["st"], "exit": r.get("n") == "SystemExit"})


_mybdc.LIVE |= {_run.__code__, _proc._start.__code__}
