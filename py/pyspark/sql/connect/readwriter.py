"""Reading and writing of tables and files."""
from pyspark._rt import ask
from pyspark.errors import PySparkTypeError, PySparkValueError
from pyspark.sql.connect.column import Column, _q, _to_col
from pyspark.sql.connect.dataframe import DataFrame, _wire
from pyspark.sql.types import StructType, _parse


def _text(v):
    return "true" if v is True else "false" if v is False else None if v is None else str(v)


class _Options:
    def _set(self, **options):
        for k, v in options.items():
            if v is not None:
                self._opt[k] = _text(v)
        return self

    def option(self, key, value):
        self._opt[key] = _text(value)
        return self

    def options(self, **options):
        for k, v in options.items():
            self._opt[k] = _text(v)
        return self


class DataFrameReader(_Options):
    def __init__(self, session):
        self._session = session
        self._fmt = None
        self._schema = None
        self._opt = {}

    def format(self, source):
        self._fmt = source
        return self

    def schema(self, schema):
        if isinstance(schema, str):
            schema = _parse(schema)
        if not isinstance(schema, StructType):
            raise PySparkTypeError(errorClass="NOT_STR_OR_STRUCT", messageParameters={"arg_name": "schema", "arg_type": type(schema).__name__})
        self._schema = schema
        return self

    def load(self, path=None, format=None, schema=None, **options):
        if format is not None:
            self.format(format)
        if schema is not None:
            self.schema(schema)
        self.options(**options)
        opt = {k.lower(): v for k, v in self._opt.items() if v is not None}
        fmt = (self._fmt or "delta").lower()
        paths = [path] if isinstance(path, str) else list(path or [])
        if not paths and "path" in opt:
            paths = [opt.pop("path")]
        if fmt == "delta" and not paths:
            ask("fail", cls="DELTA_PATH_DOES_NOT_EXIST", msg="'path' is not specified", state="42K03")
        args = {"fmt": fmt, "paths": [str(p) for p in paths], "opt": opt}
        if fmt == "delta":
            if "versionasof" in opt:
                args["asof"] = {"v": int(opt["versionasof"])}
            elif "timestampasof" in opt:
                args["asof"] = {"ts": opt["timestampasof"]}
        if self._schema is not None:
            args["want"] = [[f.name, _wire(f.dataType)] for f in self._schema.fields]
            opt["schema"] = ", ".join(f"{_q(f.name)} {_wire(f.dataType)}" for f in self._schema.fields)
        return self._session._frame("read", **args)

    def table(self, tableName):
        opt = {k.lower(): v for k, v in self._opt.items()}
        if "versionasof" in opt:
            tableName += f" VERSION AS OF {opt['versionasof']}"
        elif "timestampasof" in opt:
            tableName += f" TIMESTAMP AS OF '{opt['timestampasof']}'"
        elif str(opt.get("readchangefeed", opt.get("readchangedata", ""))).lower() == "true":
            a = opt.get("startingversion"), opt.get("startingtimestamp"), opt.get("endingversion"), opt.get("endingtimestamp")
            args = [f"'{tableName}'", str(a[0]) if a[0] is not None else f"'{a[1]}'"] + ([str(a[2])] if a[2] is not None else [f"'{a[3]}'"] if a[3] is not None else [])
            return self._session.sql(f"SELECT * FROM table_changes({', '.join(args)})")
        return self._session.table(tableName)

    def _files(self, fmt, path, schema, options):
        self.format(fmt)
        if schema is not None:
            self.schema(schema)
        self._set(**options)
        return self.load(path if isinstance(path, (list, tuple)) or path is None else [path])

    def csv(self, path, schema=None, sep=None, encoding=None, quote=None, escape=None, comment=None, header=None, inferSchema=None, ignoreLeadingWhiteSpace=None, ignoreTrailingWhiteSpace=None,
            nullValue=None, nanValue=None, positiveInf=None, negativeInf=None, dateFormat=None, timestampFormat=None, maxColumns=None, maxCharsPerColumn=None, maxMalformedLogPerPartition=None,
            mode=None, columnNameOfCorruptRecord=None, multiLine=None, charToEscapeQuoteEscaping=None, samplingRatio=None, enforceSchema=None, emptyValue=None, locale=None, lineSep=None,
            pathGlobFilter=None, recursiveFileLookup=None, modifiedBefore=None, modifiedAfter=None, unescapedQuoteHandling=None):
        o = {k: v for k, v in locals().items() if k not in ("self", "path", "schema")}
        return self._files("csv", path, schema, o)

    def json(self, path, schema=None, primitivesAsString=None, prefersDecimal=None, allowComments=None, allowUnquotedFieldNames=None, allowSingleQuotes=None, allowNumericLeadingZero=None,
             allowBackslashEscapingAnyCharacter=None, mode=None, columnNameOfCorruptRecord=None, dateFormat=None, timestampFormat=None, multiLine=None, allowUnquotedControlChars=None, lineSep=None,
             samplingRatio=None, dropFieldIfAllNull=None, encoding=None, locale=None, pathGlobFilter=None, recursiveFileLookup=None, modifiedBefore=None, modifiedAfter=None, allowNonNumericNumbers=None):
        o = {k: v for k, v in locals().items() if k not in ("self", "path", "schema")}
        return self._files("json", path, schema, o)

    def parquet(self, *paths, **options):
        return self.options(**options)._files("parquet", list(paths), None, {})

    def orc(self, path, mergeSchema=None, pathGlobFilter=None, recursiveFileLookup=None, modifiedBefore=None, modifiedAfter=None):
        return self._files("orc", path, None, {"mergeSchema": mergeSchema, "pathGlobFilter": pathGlobFilter, "recursiveFileLookup": recursiveFileLookup})

    def text(self, paths, wholetext=False, lineSep=None, pathGlobFilter=None, recursiveFileLookup=None, modifiedBefore=None, modifiedAfter=None):
        return self._files("text", paths, None, {"wholetext": wholetext, "lineSep": lineSep, "pathGlobFilter": pathGlobFilter, "recursiveFileLookup": recursiveFileLookup})

    def xml(self, path, rowTag=None, schema=None, **options):
        return self._files("xml", path, schema, {"rowTag": rowTag, **options})

    def jdbc(self, *a, **k):
        return self.format("jdbc").load()


class DataFrameWriter(_Options):
    def __init__(self, df):
        self._df = df
        self._fmt = None
        self._mode = None
        self._opt = {}
        self._by = []
        self._cl = []

    def mode(self, saveMode):
        if saveMode:
            if saveMode.lower() not in ("append", "overwrite", "error", "errorifexists", "ignore", "default"):
                raise PySparkValueError(errorClass="UNSUPPORTED_OPERATION", messageParameters={"operation": saveMode})
            self._mode = saveMode.lower()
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

    def bucketBy(self, numBuckets, col, *cols):
        ask("fail", cls="DELTA_OPERATION_NOT_ALLOWED", msg="Operation not allowed: `Bucketing` is not supported for Delta tables", state="0AKDC")

    def sortBy(self, col, *cols):
        return self

    def _go(self, to, **args):
        w = {"to": to, "fmt": self._fmt, "mode": self._mode, "opt": {k: v for k, v in self._opt.items() if v is not None}, "by": self._by, "cl": self._cl, **args}
        ask("write", self._df._plan, w=w)

    def save(self, path=None, format=None, mode=None, partitionBy=None, **options):
        self.mode(mode).options(**options)
        if partitionBy is not None:
            self.partitionBy(partitionBy)
        if format is not None:
            self.format(format)
        self._go("path", path=None if path is None else str(path))

    def saveAsTable(self, name, format=None, mode=None, partitionBy=None, **options):
        self.mode(mode).options(**options)
        if partitionBy is not None:
            self.partitionBy(partitionBy)
        if format is not None:
            self.format(format)
        self._go("table", n=name)

    def insertInto(self, tableName, overwrite=None):
        self._go("into", n=tableName, over=overwrite if overwrite is not None else self._mode == "overwrite")

    def _files(self, fmt, path, mode, options, partitionBy=None):
        self.mode(mode)._set(**options)
        if partitionBy is not None:
            self.partitionBy(partitionBy)
        self.format(fmt)._go("path", path=str(path))

    def csv(self, path, mode=None, compression=None, sep=None, quote=None, escape=None, header=None, nullValue=None, escapeQuotes=None, quoteAll=None, dateFormat=None, timestampFormat=None,
            ignoreLeadingWhiteSpace=None, ignoreTrailingWhiteSpace=None, charToEscapeQuoteEscaping=None, encoding=None, emptyValue=None, lineSep=None):
        o = {k: v for k, v in locals().items() if k not in ("self", "path", "mode")}
        self._files("csv", path, mode, o)

    def json(self, path, mode=None, compression=None, dateFormat=None, timestampFormat=None, lineSep=None, encoding=None, ignoreNullFields=None):
        o = {k: v for k, v in locals().items() if k not in ("self", "path", "mode")}
        self._files("json", path, mode, o)

    def parquet(self, path, mode=None, partitionBy=None, compression=None):
        self._files("parquet", path, mode, {"compression": compression}, partitionBy)

    def orc(self, path, mode=None, partitionBy=None, compression=None):
        self._files("orc", path, mode, {"compression": compression}, partitionBy)

    def text(self, path, compression=None, lineSep=None):
        self._files("text", path, None, {"compression": compression, "lineSep": lineSep})

    def xml(self, path, rowTag=None, mode=None, **options):
        self._files("xml", path, mode, {"rowTag": rowTag, **options})


class DataFrameWriterV2(_Options):
    def __init__(self, df, table):
        self._df = df
        self._n = table
        self._fmt = None
        self._opt = {}
        self._props = {}
        self._by = []
        self._cl = []

    def using(self, provider):
        self._fmt = provider
        return self

    def tableProperty(self, property, value):
        self._props[property] = value
        return self

    def partitionedBy(self, col, *cols):
        self._by = [_to_col(c)._s for c in (col,) + cols]
        return self

    def clusterBy(self, col, *cols):
        self._cl = [col] + list(cols)
        return self

    def _go(self, do, **args):
        ask("write", self._df._plan, w={"to": "v2", "do": do, "n": self._n, "fmt": self._fmt, "opt": self._opt, "props": self._props, "by": self._by, "cl": self._cl, **args})

    def create(self):
        self._go("create")

    def replace(self):
        self._go("replace")

    def createOrReplace(self):
        self._go("createOrReplace")

    def append(self):
        self._go("append")

    def overwrite(self, condition):
        if not isinstance(condition, Column):
            condition = _to_col(condition)
        self._go("overwrite", c=condition._s)

    def overwritePartitions(self):
        self._go("overwritePartitions")


del DataFrame
