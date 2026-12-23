"""The small part of IPython that notebooks and libraries use."""
import sys

__version__ = "8.30.0"
version_info = (8, 30, 0, "")


class _Events:
    """Functions that run before or after every cell."""
    names = ("pre_execute", "pre_run_cell", "post_execute", "post_run_cell", "shell_initialized")

    def __init__(self):
        self.callbacks = {n: [] for n in self.names}

    def register(self, event, function):
        if not callable(function):
            raise TypeError(f"Need a callable, got {function!r}")
        if function not in self.callbacks[event]:
            self.callbacks[event].append(function)

    def unregister(self, event, function):
        if function not in self.callbacks[event]:
            raise ValueError(f"Function {function!r} is not registered as a {event} callback")
        self.callbacks[event].remove(function)

    def trigger(self, event, *args):
        for f in list(self.callbacks[event]):
            try:
                f(*args)
            except Exception as e:
                sys.stderr.write(f"Error in callback {f} (for {event}):\n{type(e).__name__}: {e}\n")


class ExecutionResult:
    """What the functions after a cell get."""

    def __init__(self, error=None):
        self.error_in_exec, self.error_before_exec, self.result, self.execution_count = error, None, None, 1
        self.success = error is None


class _Magics:
    @staticmethod
    def _all():
        import _mybdc
        return _mybdc

    @property
    def magics(self):
        return {"line": self._all().LINES, "cell": self._all().CELL}


class InteractiveShell:
    """What get_ipython() gives."""
    config = {}
    user_ns = {}
    events = _Events()
    magics_manager = _Magics()
    execution_count = 1

    @property
    def ns_table(self):
        return {"user_global": self.user_ns, "user_local": self.user_ns}

    def run_line_magic(self, magic_name, line, _stack_depth=1):
        import _mybdc
        f = _mybdc.LINES.get(magic_name)
        if f is None:
            sys.stderr.write(f"UsageError: Line magic function `%{magic_name}` not found.\n")
            return None
        return f(line)

    def run_cell_magic(self, magic_name, line, cell):
        import _mybdc
        return _mybdc.CELL[magic_name](line, cell)

    def magic(self, arg_s):
        name, _, rest = arg_s.partition(" ")
        return self.run_line_magic(name.lstrip("%"), rest)

    def system(self, cmd):
        import _mybdc
        return _mybdc.system(cmd)

    def getoutput(self, cmd, split=True):
        import _mybdc
        t = _mybdc.system(cmd, quiet=True)
        return t.split("\n")[:-1] if t.endswith("\n") else t.split("\n")

    def register_magics(self, *classes):
        for c in classes:
            x = c(self) if isinstance(c, type) else c
            for k in dir(x):
                kind, name = getattr(getattr(x, k), "_magic", (None, None))
                for z in ("line", "cell") if kind == "both" else (kind,) if kind else ():
                    self.register_magic_function(getattr(x, k), z, name)

    def register_magic_function(self, func, magic_kind="line", magic_name=None):
        import _mybdc
        (_mybdc.LINES if magic_kind == "line" else _mybdc.CELL)[magic_name or func.__name__] = func

    def run_cell(self, raw_cell, *args, **kwargs):
        import _mybdc
        _mybdc._exec(_mybdc.read(raw_cell, _mybdc.name_of(_mybdc.state["cell"])), _mybdc.name_of(_mybdc.state["cell"]))

    def set_next_input(self, s, replace=False):
        pass

    def showtraceback(self, *args, **kwargs):
        import _mybdc
        e = sys.exc_info()[1]
        if e is not None:
            sys.stderr.write(_mybdc.error(e)["tb"])


_shell = InteractiveShell()


def get_ipython():
    return _shell


from IPython import display  # noqa: E402
