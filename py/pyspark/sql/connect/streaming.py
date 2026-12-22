"""Structured Streaming: reading, writing and running queries."""
import json
import sys
import traceback
import uuid

from pyspark import _rt
from pyspark._rt import Plan, ask
from pyspark.errors import IllegalArgumentException, PySparkAttributeError, PySparkTypeError, PySparkValueError, StreamingQueryException
from pyspark.sql.connect.dataframe import DataFrame, _wire
from pyspark.sql.connect.column import _q
from pyspark.sql.connect.readwriter import DataFrameReader, _Options

__all__ = ["DataStreamReader", "DataStreamWriter", "StreamingQuery", "StreamingQueryListener", "StreamingQueryManager"]


class DataStreamReader(DataFrameReader):
    """spark.readStream: like spark.read, but every start of a query only takes the new data."""

    def load(self, path=None, format=None, schema=None, **options):
        if format is not None:
            self.format(format)
        if schema is not None:
            self.schema(schema)
        self.options(**options)
        if path is not None and (not isinstance(path, str) or not path.strip()):
            raise PySparkValueError(errorClass="VALUE_NOT_NON_EMPTY_STR", messageParameters={"arg_name": "path", "arg_value": str(path)})
        opt = {k.lower(): v for k, v in self._opt.items() if v is not None}
        path = path or opt.pop("path", None)
        src = {"fmt": self._fmt or "delta", "paths": [path] if path else [], "opt": opt}
        if self._schema is not None:
            src["schema"] = ", ".join(f"{_q(f.name)} {_wire(f.dataType)}" for f in self._schema.fields)
        return self._stream(src)

    def table(self, tableName):
        if not isinstance(tableName, str):
            raise PySparkTypeError(errorClass="NOT_STR", messageParameters={"arg_name": "tableName", "arg_type": type(tableName).__name__})
        return self._stream({"n": tableName, "opt": {k.lower(): v for k, v in self._opt.items() if v is not None}})

    def _stream(self, src):
        df = self._session._frame("stream", src=src)
        ask("schema", df._plan)
        return df

    def _files(self, fmt, path, schema, options):
        self.format(fmt)
        if schema is not None:
            self.schema(schema)
        self._set(**options)
        if not isinstance(path, str):
            raise PySparkTypeError(errorClass="NOT_STR", messageParameters={"arg_name": "path", "arg_type": type(path).__name__})
        return self.load(path)

    def parquet(self, path, **options):
        return self.options(**options)._files("parquet", path, None, {})


class DataStreamWriter(_Options):
    def __init__(self, df):
        self._df = df
        self._fmt = None
        self._mode = None
        self._name = None
        self._trig = None
        self._opt = {}
        self._by = []
        self._cl = []
        self._fb = None
        self._fe = None

    def outputMode(self, outputMode):
        self._mode = outputMode or None
        return self

    def format(self, source):
        self._fmt = source
        return self

    def partitionBy(self, *cols):
        self._by = list(cols[0]) if len(cols) == 1 and isinstance(cols[0], (list, tuple)) else list(cols)
        return self

    def clusterBy(self, *cols):
        self._cl = list(cols[0]) if len(cols) == 1 and isinstance(cols[0], (list, tuple)) else list(cols)
        return self

    def queryName(self, queryName):
        if not queryName or not isinstance(queryName, str) or not queryName.strip():
            raise PySparkValueError(errorClass="VALUE_NOT_NON_EMPTY_STR", messageParameters={"arg_name": "queryName", "arg_value": str(queryName)})
        self._name = queryName
        return self

    def trigger(self, *, processingTime=None, once=None, continuous=None, availableNow=None, realTime=None):
        given = {k: v for k, v in (("processingTime", processingTime), ("once", once), ("continuous", continuous), ("availableNow", availableNow), ("realTime", realTime)) if v is not None}
        if len(given) != 1:
            raise PySparkValueError(errorClass="ONLY_ALLOW_SINGLE_TRIGGER", messageParameters={})
        (k, v), = given.items()
        if k in ("once", "availableNow"):
            if v is not True:
                raise PySparkValueError(errorClass="VALUE_NOT_TRUE", messageParameters={"arg_name": k, "arg_value": str(v)})
            self._trig = {"k": "once" if k == "once" else "now"}
            return self
        if not isinstance(v, str) or not v.strip():
            raise PySparkValueError(errorClass="VALUE_NOT_NON_EMPTY_STR", messageParameters={"arg_name": k, "arg_value": str(v)})
        self._trig = {"k": "time" if k == "processingTime" else "cont", "v": v.strip()}
        return self

    def foreach(self, f):
        if not callable(f):
            if not hasattr(f, "process"):
                raise PySparkAttributeError(errorClass="ATTRIBUTE_NOT_CALLABLE", messageParameters={"attr_name": "process", "obj_name": "f"})
            for m in ("open", "process", "close"):
                if hasattr(f, m) and not callable(getattr(f, m)):
                    raise PySparkAttributeError(errorClass="ATTRIBUTE_NOT_CALLABLE", messageParameters={"attr_name": m, "obj_name": "f"})
        self._fe = f
        return self

    def foreachBatch(self, func):
        self._fb = func
        return self

    def start(self, path=None, format=None, outputMode=None, partitionBy=None, queryName=None, **options):
        return self._start(path=path, format=format, outputMode=outputMode, partitionBy=partitionBy, queryName=queryName, **options)

    def toTable(self, tableName, format=None, outputMode=None, partitionBy=None, queryName=None, **options):
        if not isinstance(tableName, str):
            raise PySparkTypeError(errorClass="NOT_STR", messageParameters={"arg_name": "tableName", "arg_type": type(tableName).__name__})
        return self._start(table=tableName, format=format, outputMode=outputMode, partitionBy=partitionBy, queryName=queryName, **options)

    def _start(self, path=None, table=None, format=None, outputMode=None, partitionBy=None, queryName=None, **options):
        self.options(**options)
        if outputMode is not None:
            self.outputMode(outputMode)
        if partitionBy is not None:
            self.partitionBy(partitionBy)
        if format is not None:
            self.format(format)
        if queryName is not None:
            self.queryName(queryName)
        w = {"fmt": None if self._fb or self._fe else self._fmt, "fb": self._fb is not None, "fe": self._fe is not None, "mode": self._mode, "name": self._name, "trig": self._trig, "path": path, "n": table,
             "opt": {k: v for k, v in self._opt.items() if v is not None}, "by": self._by, "cl": self._cl}
        q = StreamingQuery(self._df, ask("stream", self._df._plan, do="start", w=w))
        q._run(self._fb, self._fe)
        return q


class _Progress(dict):
    def __getattr__(self, name):
        if name in self:
            return self[name]
        raise AttributeError(name)


class SourceProgress(_Progress):
    json = property(lambda self: json.dumps(self))
    prettyJson = property(lambda self: json.dumps(self, indent=4))

    def __str__(self):
        return self.prettyJson


class SinkProgress(SourceProgress):
    pass


class StateOperatorProgress(SourceProgress):
    pass


class StreamingQueryProgress(SourceProgress):
    """One batch of a query."""
    _shown = ("id", "runId", "name", "timestamp", "batchId", "batchDuration", "durationMs", "eventTime", "stateOperators", "sources", "sink", "observedMetrics")

    def __init__(self, d):
        super().__init__(d)
        self["sources"] = [SourceProgress(s) for s in d["sources"]]
        self["stateOperators"] = [StateOperatorProgress(s) for s in d["stateOperators"]]
        self["sink"] = SinkProgress(d["sink"])

    @property
    def id(self):
        return uuid.UUID(self["id"])

    @property
    def runId(self):
        return uuid.UUID(self["runId"])

    @property
    def json(self):
        return json.dumps({k: self[k] for k in self._shown})

    @property
    def prettyJson(self):
        return json.dumps({k: self[k] for k in self._shown}, indent=4)

    def __str__(self):
        return self.prettyJson

    __repr__ = __str__


class StreamingQuery:
    """A query that has read all new data. Practice queries run at once, so they have ended when start() returns."""

    def __init__(self, df, r):
        self._df = df
        self._id, self._runId, self._name = r["id"], r["run"], r["name"]
        self._progress = []
        self._error = None
        self._on = True

    id = property(lambda self: self._id)
    runId = property(lambda self: self._runId)
    name = property(lambda self: self._name)
    isActive = property(lambda self: self._on)

    def _run(self, batch, each):
        m = StreamingQueryManager
        m._last = self
        m._all[self._id] = self
        m._tell("onQueryStarted", QueryStartedEvent(uuid.UUID(self._id), uuid.UUID(self._runId), self._name, _now()))
        try:
            while True:
                r = ask("stream", self._df._plan, do="next", q=self._id)
                if r.get("done"):
                    if r.get("prog"):
                        self._add(r["prog"])
                    break
                if r.get("name"):
                    df = DataFrame(Plan("table", n=f"`{r['name']}`"), self._df._session)
                    if batch is not None:
                        self._call(lambda: batch(df, r["batch"]), "foreach batch", "foreachBatch")
                    else:
                        self._call(lambda: _each(each, df, r["batch"]), "foreach", "foreach")
                self._add(ask("stream", self._df._plan, do="commit", q=self._id, name=r.get("name"))["prog"])
        except StreamingQueryException as e:
            self._error = e
        except _rt.Stop:
            ask("stream", self._df._plan, do="end", q=self._id)
            raise
        except Exception as e:
            t = str(e).split("\n\nJVM stacktrace")[0]
            self._error = self._failed(t)
        self._on = False
        if self._error is not None:
            ask("stream", self._df._plan, do="end", q=self._id)
        m._tell("onQueryTerminated", QueryTerminatedEvent(uuid.UUID(self._id), uuid.UUID(self._runId), str(self._error) if self._error else None, getattr(self._error, "_cls", None)))

    def _add(self, d):
        p = StreamingQueryProgress(d)
        self._progress.append(p)
        StreamingQueryManager._tell("onQueryProgress" if p["numInputRows"] else "onQueryIdle", QueryProgressEvent(p) if p["numInputRows"] else QueryIdleEvent(p.id, p.runId, p["timestamp"]))

    def _failed(self, text):
        e = StreamingQueryException(f"[STREAM_FAILED] Query [id = {self._id}, runId = {self._runId}] terminated with exception: {text}")
        return e

    def _call(self, f, sink, name):
        out = sys.stdout
        try:  # what the function prints goes to the log of the compute, not into the notebook
            sys.stdout = _Nowhere()
            f()
        except _rt.Stop:
            raise
        except Exception as e:
            tb = e.__traceback__
            while tb is not None and "pyspark" in tb.tb_frame.f_code.co_filename:
                tb = tb.tb_next
            text = "".join(traceback.format_exception(type(e), e, tb)).rstrip("\n")
            cls = "FOREACH_BATCH_USER_FUNCTION_ERROR" if sink == "foreach batch" else "FOREACH_USER_FUNCTION_ERROR"
            raise self._failed(f"[{cls}] An error occurred in the user provided function in {sink} sink. Reason: Found error inside {name} Python process: {text}") from None
        finally:
            sys.stdout = out

    def awaitTermination(self, timeout=None):
        if timeout is not None and (not isinstance(timeout, (int, float)) or timeout <= 0):
            raise PySparkValueError(errorClass="VALUE_NOT_POSITIVE", messageParameters={"arg_name": "timeout", "arg_value": type(timeout).__name__})
        if self._error is not None:
            raise self._error
        return None if timeout is None else True

    @property
    def status(self):
        return {"message": "Terminated with exception: " + str(self._error).split("terminated with exception: ", 1)[-1] if self._error else "Stopped", "isDataAvailable": False, "isTriggerActive": False}

    @property
    def recentProgress(self):
        return list(self._progress)

    @property
    def lastProgress(self):
        return self._progress[-1] if self._progress else None

    def processAllAvailable(self):
        if self._error is not None:
            raise self._error

    def stop(self):
        self._on = False

    def explain(self, extended=False):
        print("== Physical Plan ==\nWriteToDataSourceV2 MicroBatchWrite\n+- " + "StreamingRelation")

    def exception(self):
        return self._error


def _delay(text):
    """The delay of a watermark in milliseconds."""
    unit = {"millisecond": 1, "second": 1000, "minute": 60000, "hour": 3600000, "day": 86400000, "week": 604800000}
    w = text.lower().replace("interval", "").split()
    try:
        return sum(float(w[i]) * unit[w[i + 1].rstrip("s")] for i in range(0, len(w), 2)) if w else 1 / 0
    except (KeyError, IndexError, ValueError, ZeroDivisionError):
        raise IllegalArgumentException(f"[CANNOT_PARSE_INTERVAL] Unable to parse '{text}'. Please ensure that the value provided is in a valid format for defining an interval. You can reference the documentation for the correct format. If the issue persists, please double check that the input value is not null or empty and try again. SQLSTATE: 22006") from None


class _Nowhere:
    def write(self, s):
        return len(s)

    def flush(self):
        pass


def _now():
    import datetime
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def _each(f, df, batch):
    if callable(f):
        for r in df.collect():
            f(r)
        return
    go = f.open(0, batch) if hasattr(f, "open") else True
    err = None
    try:
        if go:
            for r in df.collect():
                f.process(r)
    except Exception as e:
        err = e
        raise
    finally:
        if hasattr(f, "close"):
            f.close(err)


class StreamingQueryManager:
    """spark.streams"""
    _all = {}
    _last = None
    _listeners = []

    def __init__(self, session):
        self._session = session

    @classmethod
    def _tell(cls, name, event):
        for x in cls._listeners:
            getattr(x, name, lambda e: None)(event)

    @property
    def active(self):
        return [q for q in self._all.values() if q.isActive]

    def get(self, id):
        try:
            uuid.UUID(str(id))
        except ValueError:
            raise IllegalArgumentException(f"Invalid UUID string: {id}") from None
        q = self._all.get(str(id))
        return q if q is not None and q.isActive else None

    def awaitAnyTermination(self, timeout=None):
        for q in self._all.values():
            if q._error is not None:
                raise q._error
        return None if timeout is None else bool(self._all)

    def resetTerminated(self):
        self._all.clear()

    def addListener(self, listener):
        self._listeners.append(listener)

    def removeListener(self, listener):
        if listener in self._listeners:
            self._listeners.remove(listener)


class _Event:
    def __init__(self, id, runId):
        self.id, self.runId = id, runId


class QueryStartedEvent(_Event):
    def __init__(self, id, runId, name, timestamp):
        super().__init__(id, runId)
        self.name, self.timestamp = name, timestamp


class QueryProgressEvent:
    def __init__(self, progress):
        self.progress = progress


class QueryIdleEvent(_Event):
    def __init__(self, id, runId, timestamp):
        super().__init__(id, runId)
        self.timestamp = timestamp


class QueryTerminatedEvent(_Event):
    def __init__(self, id, runId, exception, errorClassOnException):
        super().__init__(id, runId)
        self.exception, self.errorClassOnException = exception, errorClassOnException


class StreamingQueryListener:
    """Base class for listeners: onQueryStarted, onQueryProgress, onQueryIdle, onQueryTerminated."""

    def onQueryStarted(self, event):
        pass

    def onQueryProgress(self, event):
        pass

    def onQueryIdle(self, event):
        pass

    def onQueryTerminated(self, event):
        pass
