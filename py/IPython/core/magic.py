"""Own magic commands of a notebook."""
from IPython import get_ipython


def _register(kind):
    def deco(f):
        for k in ("line", "cell") if kind == "both" else (kind,):
            get_ipython().register_magic_function(f, k)
        return f
    return deco


register_line_magic = _register("line")
register_cell_magic = _register("cell")
register_line_cell_magic = _register("both")


class Magics:
    def __init__(self, shell=None, **kwargs):
        self.shell = shell or get_ipython()


def magics_class(cls):
    return cls


def _mark(kind):
    def outer(name=None):
        def deco(f):
            f._magic = kind, name if isinstance(name, str) else f.__name__
            return f
        return deco(name) if callable(name) else deco
    return outer


line_magic = _mark("line")
cell_magic = _mark("cell")
line_cell_magic = _mark("both")
