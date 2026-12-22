"""Programs that a notebook starts.

os.system, os.popen and subprocess hand their command to the shell of the page (js/dbx-sh.js). When that shell needs Python
(python file.py, python -c, python -m), the program runs here, with names of its own.
"""
import ast
import importlib
import io
import json
import os
import runpy
import shlex
import shutil
import subprocess
import sys
import traceback
import types

ROOTS = ("/Workspace", "/Volumes", "/tmp", "/home", "/local_disk0")
PIPE, STDOUT, DEVNULL = subprocess.PIPE, subprocess.STDOUT, subprocess.DEVNULL


def shell(cmd, cwd=None, env=None, stdin=""):
    """Runs a command line. Gives {out: both texts as they came, so, se, code}."""
    from pyspark import _rt
    r = _rt.ask("sh", c=cmd, cwd=os.fspath(cwd or os.getcwd()), env=dict(os.environ if env is None else env), stdin=stdin)
    if r.get("cut"):
        raise KeyboardInterrupt
    return r


def system(command):
    r = shell(command)
    sys.stdout.write(r["out"])
    return r["code"] << 8


class Popen:
    """A program: it runs to its end at once, what it printed is there afterwards."""

    def __init__(self, args, bufsize=-1, executable=None, stdin=None, stdout=None, stderr=None, preexec_fn=None, close_fds=True, shell=False, cwd=None, env=None,
                 universal_newlines=None, startupinfo=None, creationflags=0, restore_signals=True, start_new_session=False, pass_fds=(), *, user=None, group=None,
                 extra_groups=None, encoding=None, errors=None, text=None, umask=-1, pipesize=-1, process_group=None):
        self.args, self.pid, self.returncode = args, 4300 + len(_started), None
        self.text_mode = bool(text or universal_newlines or encoding or errors)
        words = [args] if isinstance(args, (str, bytes, os.PathLike)) else list(args)
        words = [os.fsdecode(w) if isinstance(w, (bytes, os.PathLike)) else w for w in words]
        bad = next((w for w in words if not isinstance(w, str)), None)
        if bad is not None:
            raise TypeError(f"expected str, bytes or os.PathLike object, not {type(bad).__name__}")
        self._cmd = words[0] if shell else shlex.join(words)
        self._shell, self._cwd, self._env, self._to = shell, cwd, env, (stdout, stderr)
        if cwd is not None and not os.path.isdir(cwd):
            raise FileNotFoundError(2, "No such file or directory", os.fspath(cwd))
        self.stdin = self._buffer() if stdin == PIPE else None
        self.stdout = self.stderr = None
        self._given = "" if stdin in (None, PIPE, DEVNULL) or isinstance(stdin, int) else stdin.read()
        _started.append(self.pid)
        if self.stdin is None:
            self._run(self._given)

    def _buffer(self, value=""):
        return io.StringIO(value) if self.text_mode else io.BytesIO(value.encode())

    def _run(self, given):
        if self.returncode is not None:
            return
        given = given.decode("utf-8", "replace") if isinstance(given, (bytes, bytearray)) else given or ""
        r = shell(self._cmd, self._cwd, self._env, given)
        if not self._shell and r["code"] == 127 and "command not found" in r["se"] + r["so"]:
            self.returncode = 127
            raise FileNotFoundError(2, "No such file or directory", shlex.split(self._cmd)[0])
        out, err = self._to
        one, two = (r["out"], "") if err == STDOUT else (r["so"], r["se"])
        self.returncode = r["code"]
        self.stdout = self._send(one, out, sys.stdout)
        self.stderr = None if err == STDOUT else self._send(two, err, sys.stderr)

    def _send(self, text, to, normal):
        if to == PIPE:
            return self._buffer(text)
        if to is None:
            normal.write(text)
        elif to != DEVNULL and not isinstance(to, int):
            try:
                to.write(text)
            except TypeError:
                to.write(text.encode())
            to.flush()
        return None

    def communicate(self, input=None, timeout=None):
        if self.returncode is None:
            given = self.stdin.getvalue() if input is None and not self.stdin.closed else input
            self._run(given)
        return self.stdout and self.stdout.read(), self.stderr and self.stderr.read()

    def wait(self, timeout=None):
        if self.returncode is None:
            self._run("" if self.stdin.closed else self.stdin.getvalue())
        return self.returncode

    def poll(self):
        return self.returncode

    def send_signal(self, sig):
        self.wait()

    def terminate(self):
        self.wait()

    kill = terminate

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.wait()

    def __repr__(self):
        return f"<Popen: returncode: {self.returncode} args: {self.args!r}>"


_started = []


# ---------- python <file> ----------
def _drop():
    """Modules out of files of the person: a new program reads them again."""
    names = [n for n, m in sys.modules.items() if str(getattr(m, "__file__", None) or "").startswith(ROOTS)]
    return {n: sys.modules.pop(n) for n in names}


def _program(src, name, argv, first):
    mod = types.ModuleType("__main__")
    mod.__dict__.update(__file__=name, __builtins__=__builtins__)
    sys.modules["__main__"], sys.argv = mod, argv
    sys.path.insert(0, first)
    exec(compile(src, name, "exec"), mod.__dict__)


def _start(a, given, cwd):
    if not a or a[0] == "-":
        return _program(given, "<stdin>", ["-", *a[1:]], "")
    if a[0] in ("-V", "-VV", "--version"):
        return print("Python 3.12.3")
    if a[0] == "-c":
        return _program(a[1] if len(a) > 1 else "", "<string>", ["-c", *a[2:]], "")
    if a[0] == "-m":
        if len(a) < 2:
            sys.stderr.write("Argument expected for the -m option\n")
            raise SystemExit(2)
        sys.argv = [a[1], *a[2:]]
        sys.path.insert(0, cwd)
        try:
            runpy.run_module(a[1], run_name="__main__", alter_sys=True)
        except ImportError as e:
            if a[1].split(".")[0] not in str(e):
                raise
            sys.stderr.write(f"/databricks/python3/bin/python: No module named {a[1]}\n")
            raise SystemExit(1) from None
        return None
    path = os.path.join(cwd, a[0])
    if os.path.isdir(path):
        path = os.path.join(path, "__main__.py")
    try:
        with open(path, "rb") as f:
            src = f.read()
    except OSError as e:
        sys.stderr.write(f"{os.path.basename(os.environ.get('_') or 'python')}: can't open file '{path}': [Errno 2] {e.strerror or 'No such file or directory'}\n")
        raise SystemExit(2) from None
    return _program(src, a[0], a, os.path.dirname(path))


def script(argv, cwd, stdin="", env=None, live=None):
    """python <argv>. Gives [exit code, output, errors]. live: the keyboard of the web terminal, then everything is printed at once."""
    out, err = (sys.stdout, sys.stderr) if live else (io.StringIO(), io.StringIO())
    keep = sys.stdout, sys.stderr, sys.stdin, sys.argv, list(sys.path), sys.modules.get("__main__"), os.getcwd(), dict(os.environ)
    mods, a, code = _drop(), list(argv), 0
    while a and a[0][:1] == "-" and a[0] not in ("-", "-c", "-m", "-V", "-VV", "--version"):
        a = a[2:] if a[0] in ("-W", "-X") else a[1:]
    try:
        sys.stdout, sys.stderr, sys.stdin = out, err, live or io.StringIO(stdin or "")
        if env is not None:
            os.environ.clear()
            os.environ.update(env)
        os.chdir(cwd)
        _start(a, stdin or "", cwd)
    except SystemExit as e:
        if e.code is not None and not isinstance(e.code, int):
            err.write(f"{e.code}\n")
        code = 0 if e.code is None else e.code & 255 if isinstance(e.code, int) else 1
    except KeyboardInterrupt:
        code = 130
        if live:
            err.write("KeyboardInterrupt\n")
    except BaseException as e:
        tb = e.__traceback__
        while tb is not None and tb.tb_frame.f_code.co_filename.endswith(("/_proc.py", "<frozen runpy>")):
            tb = tb.tb_next
        err.write("".join(traceback.format_exception(type(e), e, tb)))
        code = 1
    finally:
        sys.stdout, sys.stderr, sys.stdin, sys.argv = keep[:4]
        sys.path[:] = keep[4]
        if keep[5] is not None:
            sys.modules["__main__"] = keep[5]
        _drop()
        sys.modules.update(mods)
        os.environ.clear()
        os.environ.update(keep[7])
        try:
            os.chdir(keep[6])
        except OSError:
            pass
    return [code, "", ""] if live else [code, out.getvalue(), err.getvalue()]


def install():
    subprocess.Popen = Popen
    os.system = system
    sys.executable = "/databricks/python3/bin/python"


def _setup(path):
    """name, version and requirements out of a setup.py, without running it"""
    with open(path) as f:
        tree = ast.parse(f.read())
    got = {}
    for n in ast.walk(tree):
        if isinstance(n, ast.Call) and getattr(n.func, "id", getattr(n.func, "attr", "")) == "setup":
            for k in n.keywords:
                try:
                    got[k.arg] = ast.literal_eval(k.value)
                except ValueError:
                    pass
    return got


def project(path):
    """pip install <folder>: puts the packages of a Python project into the session. Gives name, version and requirements, or the reason why not."""
    path = path.rstrip("/")
    toml, old = f"{path}/pyproject.toml", f"{path}/setup.py"
    if os.path.exists(toml):
        import tomllib
        with open(toml, "rb") as f:
            try:
                all_ = tomllib.load(f)
            except tomllib.TOMLDecodeError as e:
                return json.dumps({"err": f"Failed to parse {toml}: {e}"})
        m = all_.get("project") or all_.get("tool", {}).get("poetry", {})
        deps = m.get("dependencies", [])
        if isinstance(deps, dict):
            deps = [k for k in deps if k != "python"]
    elif os.path.exists(old):
        m = _setup(old)
        deps = m.get("install_requires", [])
    else:
        return json.dumps({"err": f"Directory '{path}' is not installable. Neither 'setup.py' nor 'pyproject.toml' found."})
    name, version = m.get("name", os.path.basename(path)), str(m.get("version", "0.0.0"))
    root = f"{path}/src" if os.path.isdir(f"{path}/src") else path
    skip = {"tests", "test", "docs", "examples", "build", "dist"}
    found = [n for n in sorted(os.listdir(root)) if n not in skip and os.path.exists(f"{root}/{n}/__init__.py")]
    single = [n for n in sorted(os.listdir(root)) if n.endswith(".py") and n not in ("setup.py", "conftest.py")]
    if not found and not single:
        return json.dumps({"err": f"No packages found in {path}."})
    site = next(p for p in sys.path if p.endswith("site-packages"))
    for n in found:
        shutil.rmtree(f"{site}/{n}", ignore_errors=True)
        shutil.copytree(f"{root}/{n}", f"{site}/{n}", ignore=shutil.ignore_patterns("__pycache__"))
    if not found:
        for n in single:
            shutil.copyfile(f"{root}/{n}", f"{site}/{n}")
    for n in os.listdir(site):
        if n.endswith(".dist-info") and n.split("-")[0].lower().replace("_", "-") == name.lower().replace("_", "-"):
            shutil.rmtree(f"{site}/{n}")
    info = f"{site}/{name.replace('-', '_')}-{version}.dist-info"
    os.makedirs(info)
    with open(f"{info}/METADATA", "w") as f:
        f.write(f"Metadata-Version: 2.1\nName: {name}\nVersion: {version}\n")
    importlib.invalidate_caches()
    for n in [*found, *(x[:-3] for x in single)]:
        for k in [k for k in sys.modules if k == n or k.startswith(n + ".")]:
            del sys.modules[k]
    return json.dumps({"n": name, "v": version, "deps": deps})
