"""display() and displayHTML()."""
import sys


def displayHTML(html="", **kwargs):
    """Shows HTML in the results of the cell."""
    import _mybdc
    if html is None or html == "":
        return
    _mybdc.show(k="html", h=str(html))


def _table(x, **args):
    """Sends a DataFrame to the page, which shows it as a table."""
    from pyspark._rt import ask
    from pyspark.sql.connect.dataframe import DataFrame
    if not isinstance(x, DataFrame):
        x = _spark().createDataFrame(x)
    ask("act", x._plan, kind="display", **args)


def _spark():
    from pyspark.sql import SparkSession
    return SparkSession.builder.getOrCreate()


def _pandas(x):
    """A pandas DataFrame without its index, with names that Spark takes."""
    x = x.to_frame() if not hasattr(x, "columns") else x
    x = x.copy(deep=False)
    names = [c if isinstance(c, str) else "_".join(str(y) for y in c if str(y)) if isinstance(c, tuple) else str(c) for c in x.columns]
    seen = {}
    for i, n in enumerate(names):
        seen[n] = seen.get(n, 0) + 1
        if seen[n] > 1:
            names[i] = f"{n}_{seen[n] - 1}"
    x.columns = names
    for n in names:
        if str(x[n].dtype) in ("category", "interval", "period") or str(x[n].dtype).startswith(("period", "interval")):
            x[n] = x[n].astype(str)
    return x


def display(*args, **kwargs):
    """Shows DataFrames as tables, pictures, HTML and other values."""
    import _mybdc
    stream = {k: kwargs.pop(k) for k in ("trigger", "processingTime", "checkpointLocation", "streamName") if k in kwargs}
    for x in args:
        _one(x, stream, _mybdc)


def _one(x, stream, K):
    if x is None:
        return
    from pyspark.sql.connect.dataframe import DataFrame
    if isinstance(x, DataFrame):
        if x.isStreaming:
            _stream(x, stream)
        else:
            _table(x)
        return
    t = type(x)
    top = t.__module__.split(".")[0]
    if top == "pandas" and (hasattr(x, "columns") or (hasattr(x, "to_frame") and hasattr(x, "dtype"))):
        if len(getattr(x, "columns", [0])) == 0:
            K.echo(x)
            return
        p = _pandas(x)
        try:
            _table(p)
        except Exception:
            _table(p.astype(str))
        return
    if t.__module__.startswith("matplotlib"):
        fig = x if hasattr(x, "savefig") else getattr(x, "figure", None)
        if fig is not None:
            K.picture(fig)
            plt = sys.modules.get("matplotlib.pyplot")
            if plt is not None:
                plt.close(fig)
            return
    if isinstance(x, (list, tuple)) and x and all(isinstance(r, (tuple, dict)) and r for r in x):
        try:
            _table(list(x))
            return
        except Exception:
            pass
    if isinstance(x, str):
        sys.stdout.write(x + "\n")
        return
    if not K.rich(x):
        sys.stdout.write(K.pretty(x) + "\n")


def _stream(df, o):
    from pyspark.sql.connect.streaming import DataStreamWriter
    w = DataStreamWriter(df).format("memory").queryName(o.get("streamName") or "display_query")
    t = o.get("trigger")
    if t:
        w = w.trigger(**(t if isinstance(t, dict) else {"availableNow": True}))
    elif o.get("processingTime"):
        w = w.trigger(processingTime=o["processingTime"])
    if o.get("checkpointLocation"):
        w = w.option("checkpointLocation", o["checkpointLocation"])
    q = w.start()
    q.awaitTermination()
    _table(_spark().table(q.name))
