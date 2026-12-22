"""The way from this PySpark to the page: steps of DataFrames, functions and questions."""
import itertools

call = None  # the kernel puts a function here: call({"op": ..., ...}) -> dict
ids = itertools.count(1)
fns = {}  # Python functions by their number
keep = {}  # steps that a temporary view needs
where = None  # the kernel puts a function here that gives the line of the cell
_unsent = []
_gone = []


class Stop(BaseException):
    """The person stopped the cell."""


class Plan:
    """One step of a DataFrame. The page learns it with the first question that needs it."""

    __slots__ = ("id", "msg", "kids", "sent", "__weakref__")

    def __init__(self, o, kids=(), **args):
        self.id = next(ids)
        self.kids = tuple(kids)
        self.sent = False
        self.msg = {"i": self.id, "o": o, "k": [k.id for k in self.kids], **args}

    def __del__(self):
        if self.sent:
            _gone.append(self.id)


def _new(plan):
    """The steps below a plan that the page does not know, children first."""
    out, seen, stack = [], set(), [(plan, False)]
    while stack:
        p, done = stack.pop()
        if p.sent or p.id in seen:
            continue
        if done:
            seen.add(p.id)
            out.append(p)
        else:
            stack.append((p, True))
            stack.extend((k, False) for k in p.kids)
    return out


def ask(op, plan=None, **args):
    """Asks the page and gives its answer; a mistake becomes an exception."""
    msg = {"op": op, **args}
    new = ()
    if plan is not None:
        plans = plan if isinstance(plan, (list, tuple)) else [plan]
        new, have = [], set()
        for p in plans:
            for q in _new(p):
                if q.id not in have:
                    have.add(q.id)
                    new.append(q)
        msg["nodes"] = [p.msg for p in new]
        msg["i"] = plans[0].id
        if len(plans) > 1:
            msg["is"] = [p.id for p in plans]
    if _unsent:
        msg["fns"] = _unsent[:]
    if _gone:
        msg["free"] = _gone[:]
    if where is not None:
        msg["ln"] = where()
    r = call(msg)
    while "py" in r:  # the statement needs Python functions: run them and hand in the values
        from pyspark import _eval
        r = call({"op": "pyres", "res": _eval.run(r["py"])})
    if r.get("stop"):
        raise Stop()
    if "fns" in msg:
        del _unsent[:len(msg["fns"])]
    if "free" in msg:
        del _gone[:len(msg["free"])]
    if not r.get("nosave"):
        for p in new:
            p.sent = True
            if p.msg.get("rows"):
                p.msg = {**p.msg, "rows": None}
    if r.get("err"):
        from pyspark.errors import _from_page
        raise _from_page(r["err"]) from None
    return r


def add_fn(info, f):
    """Registers a Python function for statements and gives its number."""
    n = next(ids)
    fns[n] = (info, f)
    _unsent.append({"id": n, **{k: v for k, v in info.items() if not k.startswith("_")}})
    return n

