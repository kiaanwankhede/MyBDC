"""Evens out where Python in a browser differs from Python on a server.

Whole numbers of NumPy have 32 bits here: what the cells of a notebook make gets 64 bits, as on a server.
There are no threads: the work of a thread or of a thread pool runs at once.
"""
import functools
import sys
import threading
from concurrent.futures import Future, thread

NUMPY = {"numpy", "pandas", "scipy", "sklearn", "matplotlib", "seaborn", "plotly", "pyarrow", "patsy", "pylab", "mpl_toolkits"}
done = set()


def _user():
    """Whether a cell, or a file of the person, made the call."""
    g = sys._getframe(2).f_globals
    return g.get("__name__") == "__main__" or str(g.get("__file__") or "").startswith(("/Workspace", "/Volumes", "/tmp", "/home"))


def before(names):
    """The next part of a cell uses these modules."""
    names = set(names.split())
    if names & NUMPY and "numpy" not in done:
        done.add("numpy")
        _numpy()
    if names & {"pandas", "seaborn"} and "pandas" not in done:
        done.add("pandas")
        _pandas()
    if "tqdm" in names and "tqdm" not in done:
        done.add("tqdm")
        import tqdm
        tqdm.tqdm.monitor_interval = 0


def _numpy():
    import numpy as np
    short, long = np.dtype("int32"), np.dtype("int64")

    def wrap(mod, name, at):
        f = getattr(mod, name)

        @functools.wraps(f)
        def g(*a, **k):
            r = f(*a, **k)
            if type(r) is np.ndarray and r.dtype == short and _user():
                kind = k.get("dtype", a[at] if len(a) > at else None)
                if kind is int or kind is None and getattr(a[0] if a else None, "dtype", None) != short:
                    return r.astype(long)
            return r
        setattr(mod, name, g)

    for name, at in (("array", 1), ("asarray", 1), ("arange", 3), ("zeros", 1), ("ones", 1), ("empty", 1), ("full", 2)):
        wrap(np, name, at)
    wrap(np.random, "randint", 3)
    wrap(np.random, "permutation", 9)


def _pandas():
    from pandas.core.generic import NDFrame
    f = NDFrame.astype

    def kind(d):
        return "int64" if d is int or isinstance(d, str) and d == "int" else {k: kind(v) for k, v in d.items()} if isinstance(d, dict) else d

    @functools.wraps(f)
    def astype(self, dtype, *a, **k):
        return f(self, kind(dtype) if _user() else dtype, *a, **k)
    NDFrame.astype = astype


# ---------- threads ----------
_start = threading.Thread.start


def _now(self):
    if not _user():
        return _start(self)
    if self._started.is_set():
        raise RuntimeError("threads can only be started once")
    self._started.set()
    old = threading.current_thread
    threading.current_thread = lambda: self
    try:
        self.run()
    except SystemExit:
        pass
    except KeyboardInterrupt:
        raise
    except BaseException:
        threading.excepthook(threading.ExceptHookArgs([*sys.exc_info(), self]))
    finally:
        threading.current_thread = old
        self._is_stopped, self._tstate_lock = True, None
    return None


def _submit(self, fn, /, *args, **kwargs):
    if self._shutdown:
        raise RuntimeError("cannot schedule new futures after shutdown")
    f = Future()
    f.set_running_or_notify_cancel()
    try:
        f.set_result(fn(*args, **kwargs))
    except KeyboardInterrupt:
        raise
    except BaseException as e:
        if type(e).__name__ == "Stop":
            raise
        f.set_exception(e)
    return f


class ThreadPool:
    """multiprocessing.pool.ThreadPool"""

    def __init__(self, processes=None, initializer=None, initargs=()):
        if initializer:
            initializer(*initargs)

    def apply(self, func, args=(), kwds={}):
        return func(*args, **kwds)

    def apply_async(self, func, args=(), kwds={}, callback=None, error_callback=None):
        return _Later(lambda: func(*args, **kwds), callback, error_callback)

    def map(self, func, iterable, chunksize=None):
        return [func(x) for x in iterable]

    def map_async(self, func, iterable, chunksize=None, callback=None, error_callback=None):
        return _Later(lambda: self.map(func, iterable), callback, error_callback)

    def starmap(self, func, iterable, chunksize=None):
        return [func(*x) for x in iterable]

    def imap(self, func, iterable, chunksize=1):
        return iter(self.map(func, iterable))

    imap_unordered = imap

    def close(self):
        pass

    join = terminate = close

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        pass


class _Later:
    def __init__(self, f, good, bad):
        self.value = self.error = None
        try:
            self.value = f()
            if good:
                good(self.value)
        except Exception as e:
            self.error = e
            if bad:
                bad(e)

    def get(self, timeout=None):
        if self.error:
            raise self.error
        return self.value

    def wait(self, timeout=None):
        pass

    def ready(self):
        return True

    def successful(self):
        return self.error is None


def install():
    threading.Thread.start = _now
    thread.ThreadPoolExecutor.submit = _submit
    try:
        import multiprocessing.pool as p
        p.ThreadPool = ThreadPool
    except ImportError:
        pass
