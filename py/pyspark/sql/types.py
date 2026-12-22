"""Data types, rows and schemas. Names and behaviour follow PySpark; the code is written for this practice site."""
import base64
import calendar
import datetime
import decimal
import json
import math
import re

from pyspark.errors import PySparkAttributeError, PySparkIndexError, PySparkKeyError, PySparkRuntimeError, PySparkTypeError, PySparkValueError

__all__ = [
    "DataType", "NullType", "CharType", "StringType", "VarcharType", "BinaryType", "BooleanType", "DateType", "TimestampType", "TimestampNTZType",
    "DecimalType", "DoubleType", "FloatType", "ByteType", "IntegerType", "LongType", "DayTimeIntervalType", "YearMonthIntervalType", "CalendarIntervalType",
    "Row", "ShortType", "ArrayType", "MapType", "StructField", "StructType", "VariantType", "VariantVal",
]
_EPOCH = datetime.datetime(1970, 1, 1)
_DAY0 = 719163


class DataType:
    """Base class of all data types."""

    def __repr__(self):
        return self.__class__.__name__ + "()"

    def __hash__(self):
        return hash(str(self))

    def __eq__(self, other):
        return isinstance(other, self.__class__) and self.__dict__ == other.__dict__

    def __ne__(self, other):
        return not self.__eq__(other)

    @classmethod
    def typeName(cls):
        return cls.__name__[:-4].lower()

    def simpleString(self):
        return self.typeName()

    def jsonValue(self):
        return self.typeName()

    def json(self):
        return json.dumps(self.jsonValue(), separators=(",", ":"), sort_keys=True)

    def needConversion(self):
        return False

    def toInternal(self, obj):
        return obj

    def fromInternal(self, obj):
        return obj

    @classmethod
    def fromDDL(cls, ddl):
        return _parse(ddl)

    def _tree(self, prefix, out, depth):
        pass


class _One(DataType):
    """A type without parameters exists once."""

    _it = {}

    def __new__(cls, *a, **k):
        if cls not in _One._it:
            _One._it[cls] = super().__new__(cls)
        return _One._it[cls]


class NullType(_One):
    @classmethod
    def typeName(cls):
        return "void"


class AtomicType(DataType):
    pass


class NumericType(AtomicType):
    pass


class IntegralType(NumericType):
    pass


class FractionalType(NumericType):
    pass


class StringType(AtomicType):
    def __init__(self, collation="UTF8_BINARY"):
        self.collation = collation

    def simpleString(self):
        return "string" if self.collation == "UTF8_BINARY" else f"string collate {self.collation}"

    def __repr__(self):
        return "StringType()" if self.collation == "UTF8_BINARY" else f"StringType('{self.collation}')"


class CharType(AtomicType):
    def __init__(self, length):
        self.length = length

    def simpleString(self):
        return f"char({self.length})"

    jsonValue = simpleString

    def __repr__(self):
        return f"CharType({self.length})"


class VarcharType(AtomicType):
    def __init__(self, length):
        self.length = length

    def simpleString(self):
        return f"varchar({self.length})"

    jsonValue = simpleString

    def __repr__(self):
        return f"VarcharType({self.length})"


class BinaryType(AtomicType, _One):
    pass


class BooleanType(AtomicType, _One):
    pass


class DateType(AtomicType, _One):
    def needConversion(self):
        return True

    def toInternal(self, d):
        return None if d is None else d.toordinal() - _DAY0

    def fromInternal(self, v):
        return None if v is None else datetime.date.fromordinal(v + _DAY0)


class TimestampType(AtomicType, _One):
    def needConversion(self):
        return True

    def toInternal(self, dt):
        if dt is None:
            return None
        s = calendar.timegm(dt.utctimetuple()) if dt.tzinfo else calendar.timegm(dt.timetuple())
        return int(s) * 1000000 + dt.microsecond

    def fromInternal(self, ts):
        return None if ts is None else _EPOCH + datetime.timedelta(microseconds=ts)


class TimestampNTZType(AtomicType, _One):
    @classmethod
    def typeName(cls):
        return "timestamp_ntz"

    def needConversion(self):
        return True

    toInternal = TimestampType.toInternal
    fromInternal = TimestampType.fromInternal


class DecimalType(FractionalType):
    def __init__(self, precision=10, scale=0):
        self.precision = precision
        self.scale = scale
        self.hasPrecisionInfo = True

    def simpleString(self):
        return f"decimal({self.precision},{self.scale})"

    jsonValue = simpleString

    def __repr__(self):
        return f"DecimalType({self.precision},{self.scale})"


class DoubleType(FractionalType, _One):
    pass


class FloatType(FractionalType, _One):
    pass


class ByteType(IntegralType, _One):
    def simpleString(self):
        return "tinyint"


class IntegerType(IntegralType, _One):
    def simpleString(self):
        return "int"


class LongType(IntegralType, _One):
    def simpleString(self):
        return "bigint"


class ShortType(IntegralType, _One):
    def simpleString(self):
        return "smallint"


class _Interval(AtomicType):
    _names = {}

    def __init__(self, startField=None, endField=None):
        if startField is None and endField is None:
            startField, endField = min(self._names), max(self._names)
        elif endField is None:
            endField = startField
        if startField not in self._names or endField not in self._names:
            raise RuntimeError(f"interval {startField} to {endField} is invalid")
        self.startField = startField
        self.endField = endField

    def simpleString(self):
        a, b = self._names[self.startField], self._names[self.endField]
        return f"interval {a}" if a == b else f"interval {a} to {b}"

    jsonValue = simpleString

    def __repr__(self):
        return f"{type(self).__name__}({self.startField}, {self.endField})"


class DayTimeIntervalType(_Interval):
    DAY, HOUR, MINUTE, SECOND = 0, 1, 2, 3
    _names = {0: "day", 1: "hour", 2: "minute", 3: "second"}


class YearMonthIntervalType(_Interval):
    YEAR, MONTH = 0, 1
    _names = {0: "year", 1: "month"}


class CalendarIntervalType(_One):
    @classmethod
    def typeName(cls):
        return "interval"


class ArrayType(DataType):
    def __init__(self, elementType, containsNull=True):
        assert isinstance(elementType, DataType), "elementType %s should be an instance of %s" % (elementType, DataType)
        self.elementType = elementType
        self.containsNull = containsNull

    def simpleString(self):
        return f"array<{self.elementType.simpleString()}>"

    def __repr__(self):
        return f"ArrayType({self.elementType}, {self.containsNull})"

    def jsonValue(self):
        return {"type": "array", "elementType": self.elementType.jsonValue(), "containsNull": self.containsNull}

    @classmethod
    def fromJson(cls, j):
        return ArrayType(_from_json(j["elementType"]), j["containsNull"])

    def _tree(self, prefix, out, depth):
        if depth > 0:
            out.append(f"{prefix}-- element: {_tname(self.elementType)} (containsNull = {_low(self.containsNull)})\n")
            self.elementType._tree(prefix + "    |", out, depth - 1)


class MapType(DataType):
    def __init__(self, keyType, valueType, valueContainsNull=True):
        assert isinstance(keyType, DataType), "keyType %s should be an instance of %s" % (keyType, DataType)
        assert isinstance(valueType, DataType), "valueType %s should be an instance of %s" % (valueType, DataType)
        self.keyType = keyType
        self.valueType = valueType
        self.valueContainsNull = valueContainsNull

    def simpleString(self):
        return f"map<{self.keyType.simpleString()},{self.valueType.simpleString()}>"

    def __repr__(self):
        return f"MapType({self.keyType}, {self.valueType}, {self.valueContainsNull})"

    def jsonValue(self):
        return {"type": "map", "keyType": self.keyType.jsonValue(), "valueType": self.valueType.jsonValue(), "valueContainsNull": self.valueContainsNull}

    @classmethod
    def fromJson(cls, j):
        return MapType(_from_json(j["keyType"]), _from_json(j["valueType"]), j["valueContainsNull"])

    def _tree(self, prefix, out, depth):
        if depth > 0:
            out.append(f"{prefix}-- key: {_tname(self.keyType)}\n")
            self.keyType._tree(prefix + "    |", out, depth - 1)
            out.append(f"{prefix}-- value: {_tname(self.valueType)} (valueContainsNull = {_low(self.valueContainsNull)})\n")
            self.valueType._tree(prefix + "    |", out, depth - 1)


class StructField(DataType):
    def __init__(self, name, dataType, nullable=True, metadata=None):
        assert isinstance(dataType, DataType), "dataType %s should be an instance of %s" % (dataType, DataType)
        assert isinstance(name, str), "field name %s should be a string" % (name,)
        self.name = name
        self.dataType = dataType
        self.nullable = nullable
        self.metadata = metadata or {}

    def simpleString(self):
        return f"{self.name}:{self.dataType.simpleString()}"

    def __repr__(self):
        return f"StructField('{self.name}', {self.dataType}, {self.nullable})"

    def jsonValue(self):
        return {"name": self.name, "type": self.dataType.jsonValue(), "nullable": self.nullable, "metadata": self.metadata}

    @classmethod
    def fromJson(cls, j):
        return StructField(j["name"], _from_json(j["type"]), j.get("nullable", True), j.get("metadata") or {})

    def typeName(self):
        raise PySparkTypeError(errorClass="INVALID_TYPENAME_CALL", messageParameters={})


class StructType(DataType):
    def __init__(self, fields=None):
        self.fields = list(fields) if fields else []
        assert all(isinstance(f, StructField) for f in self.fields), "fields should be a list of StructField"
        self.names = [f.name for f in self.fields]

    def add(self, field, data_type=None, nullable=True, metadata=None):
        if isinstance(field, StructField):
            f = field
        else:
            if data_type is None:
                raise PySparkValueError(errorClass="ARGUMENT_REQUIRED", messageParameters={"arg_name": "data_type", "condition": "passing name of struct_field to create"})
            f = StructField(field, _parse(data_type) if isinstance(data_type, str) else data_type, nullable, metadata)
        self.fields.append(f)
        self.names.append(f.name)
        return self

    def __iter__(self):
        return iter(self.fields)

    def __len__(self):
        return len(self.fields)

    def __getitem__(self, key):
        if isinstance(key, str):
            for f in self.fields:
                if f.name == key:
                    return f
            raise PySparkKeyError(errorClass="KEY_NOT_EXISTS", messageParameters={"key": str(key)})
        if isinstance(key, int):
            try:
                return self.fields[key]
            except IndexError:
                raise PySparkIndexError(errorClass="INDEX_OUT_OF_RANGE", messageParameters={"arg_name": "StructType"})
        if isinstance(key, slice):
            return StructType(self.fields[key])
        raise PySparkTypeError(errorClass="NOT_INT_OR_SLICE_OR_STR", messageParameters={"arg_name": "key", "arg_type": type(key).__name__})

    def simpleString(self):
        return "struct<" + ",".join(f.simpleString() for f in self.fields) + ">"

    def __repr__(self):
        return "StructType([" + ", ".join(repr(f) for f in self.fields) + "])"

    def jsonValue(self):
        return {"type": "struct", "fields": [f.jsonValue() for f in self.fields]}

    @classmethod
    def fromJson(cls, j):
        return StructType([StructField.fromJson(f) for f in j["fields"]])

    @classmethod
    def fromDDL(cls, ddl):
        t = _parse(ddl)
        return t if isinstance(t, StructType) else StructType([StructField("value", t)])

    def fieldNames(self):
        return list(self.names)

    def toNullable(self):
        return StructType([StructField(f.name, f.dataType, True, f.metadata) for f in self.fields])

    def treeString(self, maxDepth=None):
        out = ["root\n"]
        self._tree(" |", out, 1 << 30 if not maxDepth or maxDepth < 0 else maxDepth)
        return "".join(out)

    def _tree(self, prefix, out, depth):
        if depth > 0:
            for f in self.fields:
                out.append(f"{prefix}-- {f.name}: {_tname(f.dataType)} (nullable = {_low(f.nullable)})\n")
                f.dataType._tree(prefix + "    |", out, depth - 1)


class VariantType(AtomicType, _One):
    pass


class UserDefinedType(DataType):
    pass


class VariantVal:
    """The value of a VARIANT column."""

    def __init__(self, value):
        self._v = value

    def toPython(self):
        return self._v

    def toJson(self, zone_id="UTC"):
        return json.dumps(self._v, separators=(",", ":"), ensure_ascii=False)

    def __str__(self):
        return self.toJson()

    def __repr__(self):
        return f"VariantVal({self._v!r})"

    def __eq__(self, other):
        return isinstance(other, VariantVal) and other._v == self._v

    __hash__ = None

    @classmethod
    def parseJson(cls, text):
        return VariantVal(json.loads(text))


class Row(tuple):
    """One row: values by position, by name and as attributes."""

    def __new__(cls, *args, **kwargs):
        if args and kwargs:
            raise PySparkValueError(errorClass="CANNOT_SET_TOGETHER", messageParameters={"arg_list": "args and kwargs"})
        if kwargs:
            row = tuple.__new__(cls, list(kwargs.values()))
            row.__fields__ = list(kwargs.keys())
            return row
        return tuple.__new__(cls, args)

    def asDict(self, recursive=False):
        if not hasattr(self, "__fields__"):
            raise PySparkTypeError(errorClass="CANNOT_CONVERT_TYPE", messageParameters={"from_type": "Row", "to_type": "dict"})
        if not recursive:
            return dict(zip(self.__fields__, self))

        def conv(o):
            if isinstance(o, Row):
                return o.asDict(True)
            if isinstance(o, list):
                return [conv(x) for x in o]
            if isinstance(o, dict):
                return {k: conv(v) for k, v in o.items()}
            return o
        return dict(zip(self.__fields__, (conv(o) for o in self)))

    def __contains__(self, item):
        return item in self.__fields__ if hasattr(self, "__fields__") else super().__contains__(item)

    def __call__(self, *args):
        if len(args) > len(self):
            raise PySparkValueError(errorClass="TOO_MANY_VALUES", messageParameters={"expected": str(len(self)), "item": "fields", "actual": str(len(args))})
        return _row(self, args)

    def __getitem__(self, item):
        if isinstance(item, (int, slice)):
            return super().__getitem__(item)
        try:
            return super().__getitem__(self.__fields__.index(item))
        except IndexError:
            raise PySparkKeyError(errorClass="KEY_NOT_EXISTS", messageParameters={"key": str(item)})
        except (ValueError, AttributeError):
            raise PySparkValueError(item)

    def __getattr__(self, item):
        if item.startswith("__"):
            raise PySparkAttributeError(errorClass="ATTRIBUTE_NOT_SUPPORTED", messageParameters={"attr_name": item})
        try:
            return self[self.__fields__.index(item)]
        except (IndexError, ValueError):
            raise PySparkAttributeError(errorClass="ATTRIBUTE_NOT_SUPPORTED", messageParameters={"attr_name": item})

    def __setattr__(self, key, value):
        if key != "__fields__":
            raise PySparkRuntimeError(errorClass="READ_ONLY", messageParameters={"object": "Row"})
        self.__dict__[key] = value

    def __reduce__(self):
        return (_row, (self.__fields__, tuple(self))) if hasattr(self, "__fields__") else tuple.__reduce__(self)

    def __repr__(self):
        if hasattr(self, "__fields__"):
            return "Row(%s)" % ", ".join("%s=%r" % (k, v) for k, v in zip(self.__fields__, tuple(self)))
        return "<Row(%s)>" % ", ".join(repr(v) for v in self)


def _row(fields, values):
    r = tuple.__new__(Row, values)
    r.__fields__ = fields
    return r


def _low(b):
    return str(b).lower()


def _tname(t):
    if isinstance(t, (DecimalType, CharType, VarcharType, _Interval)):
        return t.simpleString()
    return t.typeName()


_ATOMS = {t().simpleString(): t for t in (NullType, StringType, BinaryType, BooleanType, DateType, TimestampType, TimestampNTZType, DoubleType, FloatType, ByteType, IntegerType, LongType, ShortType, CalendarIntervalType, VariantType)}
_ATOMS.update({"integer": IntegerType, "long": LongType, "short": ShortType, "byte": ByteType, "boolean": BooleanType, "null": NullType, "real": FloatType, "timestamp_ltz": TimestampType, "bool": BooleanType})
_PAR = re.compile(r"^(decimal|dec|numeric|char|varchar)\s*\(\s*(\d+)\s*(?:,\s*(\d+)\s*)?\)$")


def _atom(s):
    k = s.strip().lower()
    if k in _ATOMS:
        return _ATOMS[k]()
    if k in ("decimal", "dec", "numeric"):
        return DecimalType(10, 0)
    m = _PAR.match(k)
    if m:
        return CharType(int(m[2])) if m[1] == "char" else VarcharType(int(m[2])) if m[1] == "varchar" else DecimalType(int(m[2]), int(m[3] or 0))
    m = re.match(r"^interval\s+(\w+)(?:\s+to\s+(\w+))?$", k)
    if m:
        for c in (DayTimeIntervalType, YearMonthIntervalType):
            n = {v: i for i, v in c._names.items()}
            if m[1] in n and (not m[2] or m[2] in n):
                return c(n[m[1]], n[m[2] or m[1]])
    return None


def _parse(s):
    """A type from a text such as "int", "array<string>" or "id INT, name STRING"."""
    if isinstance(s, DataType):
        return s
    t = _atom(s)
    if t is not None:
        return t
    from pyspark import _rt
    return _from_wire(_rt.ask("type", s=s)["t"])


_parse_datatype_string = _parse


def _ddl(t):
    """A type as the engine reads it; names of fields are quoted when they need it."""
    if isinstance(t, ArrayType):
        return f"array<{_ddl(t.elementType)}>"
    if isinstance(t, MapType):
        return f"map<{_ddl(t.keyType)},{_ddl(t.valueType)}>"
    if isinstance(t, StructType):
        return "struct<" + ",".join((f.name if re.fullmatch(r"\w+", f.name) else "`" + f.name.replace("`", "``") + "`") + ":" + _ddl(f.dataType) for f in t.fields) + ">"
    return "string" if isinstance(t, NullType) else t.simpleString()


def _from_json(j):
    if isinstance(j, str):
        t = _atom(j)
        if t is None:
            raise PySparkValueError(errorClass="CANNOT_PARSE_DATATYPE", messageParameters={"msg": str(j)})
        return t
    return {"array": ArrayType, "map": MapType, "struct": StructType}[j["type"]].fromJson(j)


def _parse_datatype_json_string(text):
    return _from_json(json.loads(text))


# ---------- types and values on their way to the page and back ----------
def _from_wire(t):
    if isinstance(t, str):
        return _atom(t)
    if t[0] == "a":
        return ArrayType(_from_wire(t[1]))
    if t[0] == "m":
        return MapType(_from_wire(t[1]), _from_wire(t[2]))
    return StructType([StructField(f[0], _from_wire(f[1]), not (len(f) > 2 and f[2]), {"comment": f[3]} if len(f) > 3 and f[3] else None) for f in t[1]])


def _reader(t):
    """Function that makes the Python value of a type from its JSON value; None when nothing has to change."""
    if isinstance(t, (DoubleType, FloatType)):
        return lambda v: None if v is None else float(v)
    if isinstance(t, IntegralType):
        return lambda v: v if v is None or type(v) is int else int(v)
    if isinstance(t, DecimalType):
        return lambda v: None if v is None else decimal.Decimal(v)
    if isinstance(t, DateType):
        return lambda v: None if v is None else datetime.date.fromordinal(v + _DAY0)
    if isinstance(t, (TimestampType, TimestampNTZType)):
        return lambda v: None if v is None else _EPOCH + datetime.timedelta(milliseconds=v)
    if isinstance(t, BinaryType):
        return lambda v: None if v is None else base64.b64decode(v)
    if isinstance(t, VariantType):
        return lambda v: None if v is None else VariantVal(json.loads(v))
    if isinstance(t, (_Interval, CalendarIntervalType)):
        return lambda v: None if v is None else datetime.timedelta(milliseconds=v[1])
    if isinstance(t, ArrayType):
        f = _reader(t.elementType)
        return None if f is None else (lambda v: None if v is None else [f(x) for x in v])
    if isinstance(t, MapType):
        a, b = _reader(t.keyType) or _same, _reader(t.valueType) or _same
        return lambda v: None if v is None else {a(k): b(x) for k, x in v}
    if isinstance(t, StructType):
        fs, names = [_reader(f.dataType) or _same for f in t.fields], list(t.names)
        return lambda v: None if v is None else _row(names, [f(x) for f, x in zip(fs, v)])
    return None


def _same(v):
    return v


def _rows(schema, data):
    names, fs = list(schema.names), [_reader(f.dataType) for f in schema.fields]
    if not any(fs):
        return [_row(names, r) for r in data]
    fs = [f or _same for f in fs]
    return [_row(names, [f(x) for f, x in zip(fs, r)]) for r in data]


def _num(v):
    v = float(v)
    return v if math.isfinite(v) else "nan" if v != v else "inf" if v > 0 else "-inf"


def _millis(v):
    if hasattr(v, "to_pydatetime"):
        v = v.to_pydatetime()
    if v.tzinfo is not None:
        v = v.astimezone(datetime.timezone.utc).replace(tzinfo=None)
    d = v - _EPOCH
    us = (d.days * 86400 + d.seconds) * 1000000 + d.microseconds
    return us // 1000 if us % 1000 == 0 else us / 1000


def _plain(v):
    """numpy and pandas values as Python values."""
    if v is None:
        return None
    if type(v).__module__ == "numpy":
        return v.tolist()
    n = type(v).__name__
    return None if n in ("NaTType", "NAType") else v


def _writer(t):
    """Function that makes the JSON value of a type from a Python value."""
    if isinstance(t, (DoubleType, FloatType)):
        return lambda v: None if v is None else _num(v)
    if isinstance(t, IntegralType):
        return lambda v: None if v is None else int(v)
    if isinstance(t, DecimalType):
        return lambda v: None if v is None else format(v if isinstance(v, decimal.Decimal) else decimal.Decimal(str(v)), "f")
    if isinstance(t, DateType):
        return lambda v: None if v is None else (v.date() if isinstance(v, datetime.datetime) else v).toordinal() - _DAY0
    if isinstance(t, (TimestampType, TimestampNTZType)):
        return lambda v: None if v is None else _millis(v)
    if isinstance(t, BinaryType):
        return lambda v: None if v is None else base64.b64encode(bytes(v)).decode()
    if isinstance(t, BooleanType):
        return lambda v: None if v is None else bool(v)
    if isinstance(t, VariantType):
        return lambda v: None if v is None else json.dumps(v.toPython() if isinstance(v, VariantVal) else v)
    if isinstance(t, (_Interval, CalendarIntervalType)):
        return lambda v: None if v is None else [0, v.total_seconds() * 1000]
    if isinstance(t, ArrayType):
        f = _writer(t.elementType)
        return lambda v: None if v is None else [f(_plain(x)) for x in v]
    if isinstance(t, MapType):
        a, b = _writer(t.keyType), _writer(t.valueType)
        return lambda v: None if v is None else [[a(_plain(k)), b(_plain(x))] for k, x in v.items()]
    if isinstance(t, StructType):
        fs, names = [_writer(f.dataType) for f in t.fields], t.names

        def struct(v):
            if v is None:
                return None
            if isinstance(v, dict):
                l = [v.get(n) for n in names]
            elif isinstance(v, Row) and hasattr(v, "__fields__"):
                m = dict(zip(v.__fields__, v))
                l = [m[n] for n in names] if all(n in m for n in names) else list(v)
            elif isinstance(v, (list, tuple)):
                l = list(v)
            else:
                d = getattr(v, "__dict__", {})
                l = [d.get(n) for n in names]
            return [f(_plain(x)) for f, x in zip(fs, l)]
        return struct
    if isinstance(t, NullType):
        return lambda v: None
    return lambda v: None if v is None else v if isinstance(v, str) else _text(v)


def _text(v):
    """What Spark stores when a string column gets another value."""
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, dict):
        return "{" + ", ".join(f"{_text(k)}={_text(x)}" for k, x in v.items()) + "}"
    if isinstance(v, (list, tuple)):
        return "[" + ", ".join(_text(x) for x in v) + "]"
    return "null" if v is None else str(v)


# ---------- finding the schema of Python data ----------
_KINDS = {type(None): NullType, bool: BooleanType, int: LongType, float: DoubleType, str: StringType, bytearray: BinaryType, bytes: BinaryType, datetime.date: DateType, datetime.datetime: TimestampType, datetime.timedelta: DayTimeIntervalType}


def _infer(obj, names=None):
    obj = _plain(obj)
    k = _KINDS.get(type(obj))
    if k is not None:
        return k()
    if isinstance(obj, decimal.Decimal):
        return DecimalType(38, 18)
    if isinstance(obj, VariantVal):
        return VariantType()
    if isinstance(obj, dict):
        kt, vt = NullType(), NullType()
        for a, b in obj.items():
            if a is not None and b is not None:
                return MapType(_infer(a), _infer(b), True)
            kt = kt if a is None else _infer(a)
        return MapType(kt, vt, True)
    if isinstance(obj, list) or type(obj).__name__ == "array":
        t = NullType()
        for x in obj:
            if x is not None:
                t = _merge(t, _infer(x))
        return ArrayType(t, True)
    for base, kk in _KINDS.items():
        if base is not type(None) and isinstance(obj, base):
            return kk()
    try:
        return _infer_struct(obj, names)
    except TypeError:
        raise PySparkTypeError(errorClass="UNSUPPORTED_DATA_TYPE", messageParameters={"data_type": type(obj).__name__})


def _infer_struct(row, names=None):
    if isinstance(row, dict):
        items = sorted(row.items())
    elif isinstance(row, (tuple, list)):
        if hasattr(row, "__fields__"):
            items = zip(row.__fields__, tuple(row))
        elif hasattr(row, "_fields"):
            items = zip(row._fields, tuple(row))
        else:
            n = list(names or [])[:len(row)]
            n += ["_%d" % i for i in range(len(n) + 1, len(row) + 1)]
            items = zip(n, row)
    elif hasattr(row, "__dict__"):
        items = sorted(row.__dict__.items())
    else:
        raise PySparkTypeError(errorClass="CANNOT_INFER_SCHEMA_FOR_TYPE", messageParameters={"data_type": type(row).__name__})
    fields = []
    for k, v in items:
        try:
            fields.append(StructField(k, _infer(v), True))
        except TypeError:
            raise PySparkTypeError(errorClass="CANNOT_INFER_TYPE_FOR_FIELD", messageParameters={"field_name": k})
    return StructType(fields)


def _has_null(t):
    if isinstance(t, StructType):
        return any(_has_null(f.dataType) for f in t.fields)
    if isinstance(t, ArrayType):
        return _has_null(t.elementType)
    if isinstance(t, MapType):
        return _has_null(t.keyType) or _has_null(t.valueType)
    return isinstance(t, NullType)


def _merge(a, b, name=None):
    def msg(k):
        return k if name is None else f"{name}: {k}"
    if isinstance(a, NullType):
        return b
    if isinstance(b, NullType):
        return a
    ints = (LongType, IntegerType, ShortType, ByteType)
    if isinstance(a, ints) and isinstance(b, ints):
        return LongType() if LongType in (type(a), type(b)) else IntegerType()
    if type(a) is not type(b):
        if isinstance(a, StringType) and isinstance(b, AtomicType):
            return a
        if isinstance(b, StringType) and isinstance(a, AtomicType):
            return b
        raise PySparkTypeError(errorClass="CANNOT_MERGE_TYPE", messageParameters={"data_type1": type(a).__name__, "data_type2": type(b).__name__})
    if isinstance(a, StructType):
        nb = {f.name: f.dataType for f in b.fields}
        fields = [StructField(f.name, _merge(f.dataType, nb.get(f.name, NullType()), msg("field " + f.name))) for f in a.fields]
        have = {f.name for f in fields}
        return StructType(fields + [StructField(n, nb[n]) for n in nb if n not in have])
    if isinstance(a, ArrayType):
        return ArrayType(_merge(a.elementType, b.elementType, msg("element in array")), True)
    if isinstance(a, MapType):
        return MapType(_merge(a.keyType, b.keyType, msg("key of map")), _merge(a.valueType, b.valueType, msg("value of map")), True)
    return a


# ---------- does a value fit to its type? ----------
_OK = {
    BooleanType: (bool,), ByteType: (int,), ShortType: (int,), IntegerType: (int,), LongType: (int,), FloatType: (float,), DoubleType: (float,), DecimalType: (decimal.Decimal,),
    StringType: (str,), CharType: (str,), VarcharType: (str,), BinaryType: (bytearray, bytes), DateType: (datetime.date, datetime.datetime), TimestampType: (datetime.datetime,), TimestampNTZType: (datetime.datetime,),
    DayTimeIntervalType: (datetime.timedelta,), ArrayType: (list, tuple), MapType: (dict,), StructType: (tuple, list, dict),
}
_LIMIT = {ByteType: 1 << 7, ShortType: 1 << 15, IntegerType: 1 << 31, LongType: 1 << 63}


def _checker(t, nullable=True, name=None):
    def bad(cls, **m):
        m = {k: str(v) for k, v in m.items()}
        if name:
            m["field_name"] = name
            cls = cls + "_WITH_NAME"
        raise PySparkTypeError(errorClass=cls, messageParameters=m)
    ok = _OK.get(type(t))
    sub = None
    if isinstance(t, ArrayType):
        e = _checker(t.elementType, t.containsNull, name=f"element in array {name}" if name else "element in array")
        sub = lambda v: [e(x) for x in v]
    elif isinstance(t, MapType):
        k, w = _checker(t.keyType, False, f"key of map {name}" if name else "key of map"), _checker(t.valueType, t.valueContainsNull, f"value of map {name}" if name else "value of map")
        sub = lambda v: [(k(a), w(b)) for a, b in v.items()]
    elif isinstance(t, StructType):
        fs = [(f.name, _checker(f.dataType, f.nullable, f"{f.name} in {name}" if name else f.name)) for f in t.fields]

        def sub(v):
            if isinstance(v, dict):
                for n, f in fs:
                    f(v.get(n))
            elif isinstance(v, Row) and hasattr(v, "__fields__") and all(n in v.__fields__ for n, _ in fs):
                for n, f in fs:
                    f(v[n])
            elif isinstance(v, (tuple, list)):
                if len(v) != len(fs):
                    raise PySparkValueError(errorClass="FIELD_STRUCT_LENGTH_MISMATCH_WITH_NAME" if name else "FIELD_STRUCT_LENGTH_MISMATCH", messageParameters={"object_length": str(len(v)), "field_length": str(len(fs)), "field_name": name or ""})
                for x, (n, f) in zip(v, fs):
                    f(x)
            elif hasattr(v, "__dict__"):
                for n, f in fs:
                    f(v.__dict__.get(n))
            else:
                bad("FIELD_DATA_TYPE_UNACCEPTABLE", data_type=t, obj=repr(v), obj_type=type(v))

    def check(v):
        v = _plain(v)
        if v is None:
            if not nullable:
                if name:
                    raise PySparkValueError(errorClass="FIELD_NOT_NULLABLE_WITH_NAME", messageParameters={"field_name": name})
                raise PySparkValueError(errorClass="FIELD_NOT_NULLABLE", messageParameters={})
            return
        if isinstance(t, (StringType, NullType, VariantType)) or ok is None:
            return
        if isinstance(t, StructType):
            return sub(v)
        if type(v) not in ok and not (type(v) not in (bool, int) and isinstance(v, ok)):
            bad("FIELD_DATA_TYPE_UNACCEPTABLE", data_type=t, obj=repr(v), obj_type=type(v))
        lim = _LIMIT.get(type(t))
        if lim and not -lim <= v < lim:
            n = {ByteType: "ByteType", ShortType: "ShortType", IntegerType: "IntegerType", LongType: "LongType"}[type(t)]
            raise PySparkValueError(errorClass="VALUE_OUT_OF_BOUNDS", messageParameters={"arg_name": "obj", "lower_bound": str(-lim), "upper_bound": str(lim - 1), "actual": str(v), "data_type": n})
        if sub:
            sub(v)
    return check


def _create_row(fields, values):
    return _row(fields, values)


def to_arrow_type(*a, **k):
    raise PySparkRuntimeError("pyarrow is not a part of this practice environment")

