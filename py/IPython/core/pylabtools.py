"""Matplotlib asks here for the window system of IPython: a notebook has none."""
backends = {"agg": "agg", "inline": "module://dbruntime.mpl"}
backend2gui = {}


def configure_inline_support(shell, backend):
    pass


def select_figure_formats(shell, formats, **kwargs):
    pass
