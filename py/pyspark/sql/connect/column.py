"""Columns. Every column keeps the SQL text for the engine and the text that Python shows."""
import datetime
import decimal
import math

from pyspark.errors import PySparkAttributeError, PySparkTypeError, PySparkValueError
from pyspark.sql.types import DataType, StructField, _parse


def _q(name):
    return "`" + str(name).replace("`", "``") + "`"


def _split(name):
    """a.`b.c`.d -> ['a', 'b.c', 'd']"""
    out, cur, i, quoted = [], "", 0, False
    while i < len(name):
        ch = name[i]
        if quoted:
            if ch == "`":
                if name[i + 1:i + 2] == "`":
                    cur += "`"
                    i += 1
                else:
                    quoted = False
            else:
                cur += ch
        elif ch == "`" and not cur:
            quoted = True
        elif ch == ".":
            out.append(cur)
            cur = ""
        else:
            cur += ch
        i += 1
    out.append(cur)
    return out


def _str(s):
    return "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"


def _float(v):
    if v != v:
        return "CAST('NaN' AS DOUBLE)"
    if math.isinf(v):
        return "CAST('%sInfinity' AS DOUBLE)" % ("-" if v < 0 else "")
    r = repr(v)
    return (r.replace("e", "E") if "e" in r else r) + "D"


class Column:
    """A column or an expression."""

    __slots__ = ("_s", "_r", "_al", "_kind", "_x")

    def __init__(self, s, r=None, al=None, kind=None, x=None):
        self._s = s
        self._r = s if r is None else r
        self._al = al
        self._kind = kind
        self._x = x

    # the text for a SELECT list
    def _item(self):
        if not self._al:
            return self._x[0] if self._kind == "expr" and self._x else self._s
        return f"{self._s} AS " + (_q(self._al[0]) if len(self._al) == 1 else "(" + ", ".join(_q(a) for a in self._al) + ")")

    @property
    def _rr(self):
        return self._r + (" AS " + ",".join(self._al) if self._al else "")

    def __repr__(self):
        return f"Column<'{self._rr}'>"

    def _bin(self, op, other, name=None, rev=False):
        o = _lit(other)
        a, b = (o, self) if rev else (self, o)
        return Column(f"({a._s} {op} {b._s})", f"{name or op}({a._r}, {b._r})")

    def _fn(self, name, *args, show=None):
        a = [self] + [_lit(x) for x in args]
        return Column(f"{name}({', '.join(x._s for x in a)})", f"{show or name}({', '.join(x._r for x in a)})")

    def __add__(self, other):
        return self._bin("+", other)

    def __sub__(self, other):
        return self._bin("-", other)

    def __mul__(self, other):
        return self._bin("*", other)

    def __truediv__(self, other):
        return self._bin("/", other)

    __div__ = __truediv__

    def __mod__(self, other):
        return self._bin("%", other)

    def __radd__(self, other):
        return self._bin("+", other, rev=True)

    def __rsub__(self, other):
        return self._bin("-", other, rev=True)

    def __rmul__(self, other):
        return self._bin("*", other, rev=True)

    def __rtruediv__(self, other):
        return self._bin("/", other, rev=True)

    __rdiv__ = __rtruediv__

    def __rmod__(self, other):
        return self._bin("%", other, rev=True)

    def __pow__(self, other):
        return self._fn("power", other)

    def __rpow__(self, other):
        return _lit(other)._fn("power", self)

    def __neg__(self):
        return self._fn("negative")

    def __eq__(self, other):
        return self._bin("=", other, "==")

    def __ne__(self, other):
        e = self == other
        return Column(f"(NOT {e._s})", f"not({e._r})")

    def __lt__(self, other):
        return self._bin("<", other)

    def __le__(self, other):
        return self._bin("<=", other)

    def __gt__(self, other):
        return self._bin(">", other)

    def __ge__(self, other):
        return self._bin(">=", other)

    __hash__ = None

    def __and__(self, other):
        return self._bin("AND", _logic(other), "and")

    def __or__(self, other):
        return self._bin("OR", _logic(other), "or")

    def __rand__(self, other):
        return self._bin("AND", _logic(other), "and")

    def __ror__(self, other):
        return self._bin("OR", _logic(other), "or")

    def __invert__(self):
        return Column(f"(NOT {self._s})", f"not({self._r})")

    def eqNullSafe(self, other):
        return self._bin("<=>", other)

    def bitwiseAND(self, other):
        return self._bin("&", other)

    def bitwiseOR(self, other):
        return self._bin("|", other)

    def bitwiseXOR(self, other):
        return self._bin("^", other)

    def __contains__(self, item):
        raise PySparkValueError(errorClass="CANNOT_APPLY_IN_FOR_COLUMN", messageParameters={})

    def __bool__(self):
        raise PySparkValueError(errorClass="CANNOT_CONVERT_COLUMN_INTO_BOOL", messageParameters={})

    __nonzero__ = __bool__

    def __iter__(self):
        raise PySparkTypeError(errorClass="NOT_ITERABLE", message="Column is not iterable.", messageParameters={"objectName": "Column"})

    # ---------- parts of a value ----------
    def __getitem__(self, k):
        if isinstance(k, slice):
            if k.step is not None:
                raise PySparkValueError(errorClass="SLICE_WITH_STEP", message="Slice with step is not supported.", messageParameters={})
            return self.substr(k.start, k.stop)
        return self.getItem(k)

    def getItem(self, key):
        k = _lit(key)
        return Column(f"{self._s}[{k._s}]", f"{self._r}['{k._r}']")

    def getField(self, name):
        if isinstance(name, Column):
            return self.getItem(name)
        return self.getItem(name)

    def __getattr__(self, item):
        if item == "__name__" or item.startswith("__"):
            raise PySparkAttributeError(errorClass="CANNOT_ACCESS_TO_DUNDER", messageParameters={})
        return self[item]

    def withField(self, fieldName, col):
        if not isinstance(fieldName, str):
            raise PySparkTypeError(errorClass="NOT_STR", messageParameters={"arg_name": "fieldName", "arg_type": type(fieldName).__name__})
        if not isinstance(col, Column):
            raise PySparkTypeError(errorClass="NOT_COLUMN", messageParameters={"arg_name": "col", "arg_type": type(col).__name__})
        return Column(f"`#0#withField`({self._s}, {_str(fieldName)}, {col._s})", f"update_field({self._r}, {fieldName}, {col._r})")

    def dropFields(self, *fieldNames):
        c = self
        for n in fieldNames:
            c = Column(f"`#0#dropField`({c._s}, {_str(n)})", f"drop_field({c._r}, {n})")
        return c

    def substr(self, startPos, length):
        if type(startPos) is not type(length) and not (isinstance(startPos, Column) or isinstance(length, Column)):
            raise PySparkTypeError(errorClass="NOT_SAME_TYPE", messageParameters={"arg_name1": "startPos", "arg_name2": "length", "arg_type1": type(startPos).__name__, "arg_type2": type(length).__name__})
        if not isinstance(startPos, (int, Column)):
            raise PySparkTypeError(errorClass="NOT_COLUMN_OR_INT", messageParameters={"arg_name": "startPos", "arg_type": type(startPos).__name__})
        return self._fn("substr", startPos, length)

    # ---------- texts ----------
    def like(self, other):
        o = _lit(other)
        return Column(f"({self._s} LIKE {o._s})", f"like({self._r}, {o._r})")

    def rlike(self, other):
        o = _lit(other)
        return Column(f"({self._s} RLIKE {o._s})", f"rlike({self._r}, {o._r})")

    def ilike(self, other):
        return self._fn("ilike", other)

    def contains(self, other):
        return self._fn("contains", other)

    def startswith(self, other):
        return self._fn("startswith", other, show="startsWith")

    def endswith(self, other):
        return self._fn("endswith", other, show="endsWith")

    # ---------- conditions ----------
    def isin(self, *cols):
        if len(cols) == 1 and isinstance(cols[0], (list, set, frozenset, tuple)):
            cols = cols[0]
        elif len(cols) == 1 and type(cols[0]).__module__ == "numpy" and hasattr(cols[0], "tolist"):
            cols = cols[0].tolist()
        l = [_lit(c) for c in cols]
        s = f"({self._s} IN ({', '.join(c._s for c in l)}))" if l else f"`#0#in`({self._s})"
        return Column(s, f"in({', '.join([self._r] + [c._r for c in l])})")

    def between(self, lowerBound, upperBound):
        return (self >= lowerBound) & (self <= upperBound)

    def isNull(self):
        return Column(f"({self._s} IS NULL)", f"isNull({self._r})")

    def isNotNull(self):
        return Column(f"({self._s} IS NOT NULL)", f"isNotNull({self._r})")

    def isNaN(self):
        return self._fn("isnan", show="isNaN")

    def when(self, condition, value):
        if self._kind != "when":
            raise PySparkValueError(errorClass="INVALID_WHEN_USAGE", messageParameters={})
        if not isinstance(condition, Column):
            raise PySparkTypeError(errorClass="NOT_COLUMN", messageParameters={"arg_name": "condition", "arg_type": type(condition).__name__})
        return _case(self._x + [(condition, _lit(value))])

    def otherwise(self, value):
        if self._kind != "when":
            raise PySparkValueError(errorClass="INVALID_WHEN_USAGE", messageParameters={})
        return _case(self._x, _lit(value))

    # ---------- types and names ----------
    def _cast(self, dataType, word):
        if isinstance(dataType, str):
            dataType = _parse(dataType)
        elif not isinstance(dataType, DataType):
            raise PySparkTypeError(errorClass="NOT_DATATYPE_OR_STR", messageParameters={"arg_name": "dataType", "arg_type": type(dataType).__name__})
        t = dataType.simpleString()
        return Column(f"{word}({self._s} AS {t})", f"{word}({self._r} AS {t.upper()})")

    def cast(self, dataType):
        return self._cast(dataType, "CAST")

    astype = cast

    def try_cast(self, dataType):
        return self._cast(dataType, "TRY_CAST")

    def alias(self, *alias, **kwargs):
        meta = kwargs.pop("metadata", None)
        assert not kwargs, "Unexpected kwargs where passed: %s" % kwargs
        if len(alias) > 1 and meta is not None:
            raise PySparkValueError(errorClass="ONLY_ALLOWED_FOR_SINGLE_COLUMN", messageParameters={"arg_name": "metadata"})
        return Column(self._s, self._r, [str(a) for a in alias], self._kind if self._kind != "when" else None, meta if meta is not None else self._x)

    name = alias

    def _order(self, way, nulls):
        return Column(f"{self._s} {way} NULLS {nulls}", f"{self._r} {way} NULLS {nulls}", kind="sort", x=self)

    def asc(self):
        return self._order("ASC", "FIRST")

    asc_nulls_first = asc

    def asc_nulls_last(self):
        return self._order("ASC", "LAST")

    def desc(self):
        return self._order("DESC", "LAST")

    desc_nulls_last = desc

    def desc_nulls_first(self):
        return self._order("DESC", "FIRST")

    def over(self, window):
        from pyspark.sql.window import WindowSpec
        if not isinstance(window, WindowSpec):
            raise PySparkTypeError(errorClass="NOT_WINDOWSPEC", messageParameters={"arg_name": "window", "arg_type": type(window).__name__})
        return Column(f"{self._s} OVER ({window._sql()})", f"WindowExpression({self._r}, ({window}))")

    def outer(self):
        return self

    def transform(self, f):
        c = f(self)
        if not isinstance(c, Column):
            raise PySparkTypeError(errorClass="NOT_COLUMN", messageParameters={"arg_name": "f", "arg_type": type(c).__name__})
        return c


def _logic(v):
    if not isinstance(v, (Column, bool)) and v is not None:
        raise PySparkTypeError(errorClass="NOT_COLUMN_OR_BOOL", messageParameters={"arg_name": "other", "arg_type": type(v).__name__})
    return v


def _case(branches, els=None):
    s = "CASE" + "".join(f" WHEN {c._s} THEN {v._s}" for c, v in branches) + (f" ELSE {els._s}" if els is not None else "") + " END"
    r = "CASE" + "".join(f" WHEN {c._r} THEN {v._r}" for c, v in branches) + (f" ELSE {els._r}" if els is not None else "") + " END"
    return Column(s, r, kind=None if els is not None else "when", x=None if els is not None else branches)


def _col(name):
    """The column of a name: a, a.b, `a.b` or *."""
    if name == "*":
        return Column("*", "unresolvedstar()", kind="star")
    if name.endswith(".*"):
        return Column(".".join(_q(p) for p in _split(name[:-2])) + ".*", f"unresolvedstar({name})", kind="star")
    return Column(".".join(_q(p) for p in _split(name)), name, kind="ref", x=(None, name))


def _df_col(plan_id, name):
    p = _split(name)
    p[0] = f"#{plan_id}#{p[0]}"
    return Column(".".join(_q(x) for x in p), name, kind="ref", x=(plan_id, name))


def _to_col(c, arg="col"):
    if isinstance(c, Column):
        return c
    if isinstance(c, str):
        return _col(c)
    raise PySparkTypeError(errorClass="NOT_COLUMN_OR_STR", messageParameters={"arg_name": arg, "arg_type": type(c).__name__})


def _lit(v):
    """A Python value as a column; a column stays as it is."""
    if isinstance(v, Column):
        return v if not v._al else Column(v._s, v._r, None, v._kind, v._x)
    c = _value(v)
    if c._kind is None:
        c._kind, c._x = "lit", v
    return c


def _value(v):
    if v is None:
        return Column("NULL")
    if isinstance(v, bool):
        return Column("true" if v else "false", str(v))
    if hasattr(v, "value") and type(v).__mro__[-2].__name__ == "Enum":
        return _lit(v.value)
    if isinstance(v, int):
        if not -(1 << 63) <= v < (1 << 63):
            return Column(f"{v}BD", str(v))
        return Column(str(v) if -(1 << 31) <= v < (1 << 31) else f"{v}L", str(v))
    if isinstance(v, float):
        return Column(_float(v), str(v))
    if isinstance(v, str):
        return Column(_str(v), v)
    if isinstance(v, decimal.Decimal):
        return Column(f"{v:f}BD", str(v))
    if isinstance(v, datetime.datetime):
        if v.tzinfo is not None:
            v = v.astimezone(datetime.timezone.utc).replace(tzinfo=None)
        f = v.strftime("%Y-%m-%d %H:%M:%S") + (f".{v.microsecond:06d}".rstrip("0") if v.microsecond else "")
        return Column(f"TIMESTAMP '{f}'", v.strftime("%Y-%m-%d %H:%M:%S.%f"))
    if isinstance(v, datetime.date):
        return Column(f"DATE '{v.isoformat()}'", v.isoformat())
    if isinstance(v, datetime.timedelta):
        us = v // datetime.timedelta(microseconds=1)
        n = abs(us)
        t = f"{'-' if us < 0 else ''}{n // 86400000000} {n // 3600000000 % 24:02d}:{n // 60000000 % 60:02d}:{n // 1000000 % 60:02d}.{n % 1000000:06d}"
        return Column(f"INTERVAL '{t}' DAY TO SECOND", str(v))
    if isinstance(v, (bytes, bytearray)):
        return Column(f"X'{bytes(v).hex()}'", str(bytes(v)))
    if type(v).__module__.split(".")[0] == "numpy":
        if getattr(v, "ndim", 0) == 0:
            return _lit(v.item())
        return _lit(v.tolist())
    if hasattr(v, "to_pydatetime"):
        return _lit(v.to_pydatetime())
    if isinstance(v, (list, tuple)):
        if any(isinstance(x, Column) for x in v):
            raise PySparkValueError(errorClass="COLUMN_IN_LIST", messageParameters={"func_name": "lit"})
        l = [_lit(x) for x in v]
        return Column(f"array({', '.join(x._s for x in l)})", f"array({', '.join(x._r for x in l)})")
    raise PySparkTypeError(errorClass="UNSUPPORTED_DATA_TYPE", messageParameters={"data_type": type(v).__name__})


del StructField
