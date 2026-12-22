"""The debugger of notebooks and Python files: breakpoints, steps, variables and the debug console.

It is loaded when the person starts to debug. While a cell is stopped, Python waits inside of a question to the page.
The answer says how to go on (go, over, in, out) or brings a text of the debug console, which runs at the place of the stop.
Only the cells of the notebook and the files of the workspace count: libraries and other notebooks run without a stop.
"""
import ast
import dis
import inspect
import io
import json
import linecache
import sys
import time

import _mybdc

CONSOLE = "<command-debug>"
SKIP = ("<genexpr>", "<lambda>", "<listcomp>", "<setcomp>", "<dictcomp>")


class Quit(BaseException):
    """The person ended the debugger."""


class Lines:
    """The statements of a cell or a file: every line belongs to the statement that it is a part of."""

    def __init__(self, file):
        self.own, self.live = {}, []
        try:
            tree = _mybdc.read("".join(linecache.getlines(file)), file)
            codes = [compile(tree, file, "exec", ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)]
        except (SyntaxError, ValueError):
            return
        rows = []
        for n in ast.walk(tree):
            if not isinstance(n, (ast.stmt, ast.excepthandler, ast.match_case)):
                continue
            first = n.pattern.lineno if isinstance(n, ast.match_case) else min([n.lineno] + [d.lineno for d in getattr(n, "decorator_list", [])])
            body = getattr(n, "body", None)
            rows.append((first, max(first, body[0].lineno - 1) if isinstance(body, list) and body else n.end_lineno))
        for a, b in sorted(rows):  # a statement inside of another one comes later and wins
            for i in range(a, b + 1):
                self.own[i] = a
        live = set()
        while codes:
            c = codes.pop()
            live.update(self.own.get(x, x) for _, x in dis.findlinestarts(c) if x)
            codes += [x for x in c.co_consts if inspect.iscode(x)]
        self.live = sorted(live)

    def point(self, line):
        """Where a breakpoint of this line stops: at its statement, or at the next one for an empty line."""
        s = self.own.get(line, line)
        return s if s in self.live else next((x for x in self.live if x > line), None)


class Debugger:
    def __init__(self, o):
        self.cells = {_mybdc.name_of(c) for c in o.get("cells") or []}
        self.files, self.codes = {}, {}
        self.points, self.asked = {}, {}
        self.how, self.at, self.up = "go", None, set()
        self.last, self.put, self.extra = {}, {}, {}
        self.raised = None
        self.next = 0
        bp = o.get("bp")
        self.given(_mybdc.ask({"op": "points", "all": 1}).get("bp") or {} if bp is None else bp)

    def mine(self, frame):
        f = frame.f_code.co_filename
        return f in self.cells or f.startswith("/Workspace/")

    # ---------- breakpoints ----------
    def lines(self, file):
        if file not in self.files:
            self.files[file] = Lines(file)
        return self.files[file]

    def given(self, points):
        """Takes over the breakpoints of the page."""
        if points == self.asked:
            return
        self.asked = points
        self.points = {f: {p for p in map(self.lines(f).point, L) if p} for f, L in points.items() if f in self.cells or f.startswith("/Workspace/")}
        self.codes.clear()

    def tick(self):
        """Breakpoints can change while the cell runs: asks for them twice a second."""
        t = time.monotonic()
        if t < self.next:
            return
        self.next = t + 0.5
        r = _mybdc.ask({"op": "points"})
        if r.get("bp") is not None:
            self.given(r["bp"])
            self.watch(sys._getframe(2))

    def watch(self, frame):
        """The functions that wait for this one get their steps and breakpoints too. Gives those frames."""
        up = set()
        while frame is not None:
            if self.mine(frame):
                up.add(frame)
                frame.f_trace = self.step
            frame = frame.f_back
        return up

    def info(self, code):
        """The statements of a function: whether one has a breakpoint, and where each one starts in the byte code."""
        x = self.codes.get(code)
        if x is None:
            own = self.lines(code.co_filename).own
            first = {}
            for at, line in dis.findlinestarts(code):
                first.setdefault(own.get(line, line), at)
            x = self.codes[code] = (not self.points.get(code.co_filename, set()).isdisjoint(first), first)
        return x

    # ---------- what Python reports ----------
    def call(self, frame, event, arg):
        """A function starts."""
        if event != "call":
            return None
        self.tick()
        if not self.mine(frame):
            return None
        return self.step if self.info(frame.f_code)[0] or (self.how == "in" and frame.f_code.co_name not in SKIP) else None

    def step(self, frame, event, arg):
        """The next line of a function, or its end."""
        local = None
        if frame in self.put:
            local = frame.f_locals
            local.update(self.put.pop(frame))
        if event == "line":
            self.tick()
            if self.raised is frame:
                self.raised = None
            code, line = frame.f_code, frame.f_lineno
            s = self.lines(code.co_filename).own.get(line, line)
            if s == code.co_firstlineno and not code.co_flags & inspect.CO_OPTIMIZED and code.co_name != "<module>":
                return self.step  # the inside of a class starts with the line of the class once more
            # a statement over several lines counts once, also when it is the whole body of a loop
            if self.last.get(frame) != s or self.info(code)[1].get(s) == frame.f_lasti:
                self.last[frame] = s
                if s in self.points.get(code.co_filename, ()) or self.how == "in" or (frame in self.up if self.how == "out" else self.how == "over" and (frame is self.at or frame in self.up)):
                    self.stop(frame, s, local)
        elif event == "exception":
            self.raised = frame
        elif event == "return":
            self.last.pop(frame, None)
            if frame is self.at and self.raised is not frame:
                self.back(frame)
        return self.step

    def back(self, frame):
        """The function where the last stop was is done: the line that called it is the next stop."""
        c = frame.f_back
        if self.how == "go":
            self.at = None
        elif c is not None and self.mine(c):
            self.stop(c, self.lines(c.f_code.co_filename).own.get(c.f_lineno, c.f_lineno), called=True)
        elif self.how != "out":
            self.how = "in"  # a library called the function: the next line of the person counts
        elif not self.up:
            self.how = "go"

    # ---------- a stop ----------
    def stop(self, frame, line, local=None, called=False, **more):
        """Waits for the person. local: the variables of the function, when they are at hand. called: the function stands in the middle of the line, because another one has just come back."""
        self.at, self.raised, self.up = frame, None, self.watch(frame.f_back)
        self.last[frame] = line
        frame.f_trace = self.step
        file, name = frame.f_code.co_filename, frame.f_code.co_name
        if name == "<module>":
            local = frame.f_globals
        elif local is None:
            local = frame.f_locals
            if called:  # Python takes changes over when it is in this function again
                self.put[frame] = {}
        msg = {"op": "dbg", "file": file, "line": line, "fn": "" if name == "<module>" else name, "deep": len(self.up), "vars": self.variables(local), **more}
        while True:
            a = _mybdc.ask(msg)
            if a.get("stop"):
                raise Quit
            if a.get("bp") is not None:
                self.given(a["bp"])
            if a["do"] == "names":
                msg = {"op": "dbg", "names": self.names(a["src"], a["pos"], frame, local)}
            elif a["do"] == "eval":
                msg = {"op": "dbg", "res": self.eval(a["src"], frame, local), "vars": self.variables(local)}
            else:
                self.how = a["do"]
                return

    def variables(self, local):
        out = [] if local is _mybdc.ns else [{**x, "loc": 1} for x in json.loads(_mybdc.variables({**self.extra, **local}))]
        return out + json.loads(_mybdc.variables())

    # ---------- the debug console ----------
    def space(self, frame, local):
        return local if local is frame.f_globals else {**frame.f_globals, **self.extra, **local}

    def names(self, src, pos, frame, local):
        return json.loads(_mybdc.complete(src, pos, self.space(frame, local)))

    def eval(self, src, frame, local):
        """Runs a text of the debug console. Its output does not go to the cell."""
        out = io.StringIO()
        res = {}
        old = sys.stdout, sys.stderr, _mybdc._show, _mybdc.ns.get("display"), sys.modules["builtins"].display
        sys.stdout = sys.stderr = out
        _mybdc._show = lambda text: out.write("This kind of output has no place in the debug console.\n")
        _mybdc.ns["display"] = sys.modules["builtins"].display = _display
        _mybdc.keep(CONSOLE, src)
        try:
            v = self.go(src, frame, local)
            if v is not None:
                out.write(_mybdc.pretty(v) + "\n")
        except KeyboardInterrupt:
            res["late"] = 1
        except (_mybdc.Exit, _mybdc.Restart):
            res["err"] = "This command does not work while the debugger is active."
        except BaseException as e:
            if type(e).__name__ == "Stop" and type(e).__module__ == "pyspark._rt":
                res["late"] = 1
            else:
                try:
                    res["err"] = f"{type(e).__name__}: {e.msg if isinstance(e, SyntaxError) else e}"
                except Exception:
                    res["err"] = type(e).__name__
        finally:
            sys.stdout, sys.stderr, _mybdc._show = old[:3]
            if _mybdc.ns.get("display") is _display:
                _mybdc.ns["display"] = old[3]
            sys.modules["builtins"].display = old[4]
        text = out.getvalue()
        res["out"] = text if len(text) <= 100_000 else text[:100_000] + "\n*** WARNING: max output size exceeded, skipping output. ***\n"
        return res

    def go(self, src, frame, local):
        tree = _mybdc.read(src, CONSOLE)
        last = tree.body.pop() if tree.body and isinstance(tree.body[-1], ast.Expr) else None
        all_ = {n for x in ast.walk(tree) if isinstance(x, ast.Global) for n in x.names}
        g = frame.f_globals
        tree.body = [x for x in tree.body if not isinstance(x, ast.Global)]
        space = self.space(frame, local)
        before = dict(space)
        try:
            if tree.body:
                exec(compile(tree, CONSOLE, "exec"), space)
            if last is not None:
                return eval(compile(ast.Expression(last.value), CONSOLE, "eval"), space)
        finally:
            if space is not g:
                self.keep(frame, local, space, before, all_)

    def keep(self, frame, local, space, before, all_):
        """What the console changed inside of a function goes back to the function."""
        c = frame.f_code
        fast = {*c.co_varnames, *c.co_cellvars, *c.co_freevars}
        for k, v in space.items():
            if k == "__builtins__" or (k in before and before[k] is v):
                continue
            if k in all_:
                frame.f_globals[k] = v
            elif k in fast or k in local:
                local[k] = v
                if frame in self.put:
                    self.put[frame][k] = v
            else:
                self.extra[k] = v


_mybdc.LIVE.add(Debugger.go.__code__)


def _display(*args, **kw):
    raise NotImplementedError("display() does not work in the debug console. Use df.show() for a PySpark DataFrame or df.head() for a pandas DataFrame.")


# ---------- the kernel starts and ends it ----------
now = None  # the debugger of the running cell


def start(o):
    global now
    now = Debugger(o)


def end():
    global now
    sys.settrace(None)
    now = None


def on():
    """The code of the cell starts: Python reports its functions from here on."""
    if now is not None:
        sys.settrace(now.call)


def off():
    sys.settrace(None)


def error(o, e):
    """Goes back to the line of an error: its variables are still there."""
    d = Debugger(o)
    place = None
    seen = set()
    while e is not None and id(e) not in seen:
        seen.add(id(e))
        t = e.__traceback__
        while t is not None:
            if d.mine(t.tb_frame):
                place = t
            t = t.tb_next
        if place is not None:
            break
        e = e.__cause__ or e.__context__
    if place is None:
        return False
    try:
        text = f"{type(e).__name__}: {e}"
    except Exception:
        text = type(e).__name__
    f = place.tb_frame
    try:
        d.stop(f, d.lines(f.f_code.co_filename).own.get(place.tb_lineno, place.tb_lineno), called=True, err=text.split("\n")[0][:300])
    except Quit:
        pass
    return True
