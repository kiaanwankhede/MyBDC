"""Windows for functions over groups of rows."""
import sys

from pyspark.errors import PySparkTypeError
from pyspark.sql.connect.column import Column, _col


def _cols(cols):
    from pyspark.sql.connect.column import _to_col
    if len(cols) == 1 and isinstance(cols[0], list):
        cols = cols[0]
    out = []
    for c in cols:
        if not isinstance(c, (str, Column)):
            raise PySparkTypeError(errorClass="NOT_COLUMN_OR_LIST_OR_STR", messageParameters={"arg_name": "cols", "arg_type": type(c).__name__})
        out.append(_col(c) if isinstance(c, str) else _to_col(c))
    return out


class WindowSpec:
    def __init__(self, part=(), order=(), frame=None):
        self._part = list(part)
        self._order = list(order)
        self._frame = frame

    def partitionBy(self, *cols):
        return WindowSpec(_cols(cols), self._order, self._frame)

    def orderBy(self, *cols):
        return WindowSpec(self._part, [c if c._kind == "sort" else c.asc() for c in _cols(cols)], self._frame)

    def _between(self, kind, start, end):
        if start <= Window._PRECEDING_THRESHOLD:
            start = Window.unboundedPreceding
        if end >= Window._FOLLOWING_THRESHOLD:
            end = Window.unboundedFollowing
        return WindowSpec(self._part, self._order, (kind, start, end))

    def rowsBetween(self, start, end):
        return self._between("ROWS", start, end)

    def rangeBetween(self, start, end):
        return self._between("RANGE", start, end)

    def _sql(self):
        out = []
        if self._part:
            out.append("PARTITION BY " + ", ".join(c._s for c in self._part))
        if self._order:
            out.append("ORDER BY " + ", ".join(c._s for c in self._order))
        if self._frame:
            def one(v):
                if v == Window.unboundedPreceding:
                    return "UNBOUNDED PRECEDING"
                if v == Window.unboundedFollowing:
                    return "UNBOUNDED FOLLOWING"
                return "CURRENT ROW" if v == 0 else f"{v} FOLLOWING"
            out.append(f"{self._frame[0]} BETWEEN {one(self._frame[1])} AND {one(self._frame[2])}")
        return " ".join(out)

    def __repr__(self):
        out = [f"{n}({', '.join(c._r for c in l)})" for n, l in (("PartitionBy", self._part), ("OrderBy", self._order)) if l]
        if self._frame:
            out.append(f"WindowFrame({'ROW' if self._frame[0] == 'ROWS' else 'RANGE'}_FRAME, {self._frame[1]}, {self._frame[2]})")
        return f"WindowSpec({', '.join(out)})"


class Window:
    _JAVA_MIN_LONG = -(1 << 63)
    _JAVA_MAX_LONG = (1 << 63) - 1
    _PRECEDING_THRESHOLD = max(-sys.maxsize, _JAVA_MIN_LONG)
    _FOLLOWING_THRESHOLD = min(sys.maxsize, _JAVA_MAX_LONG)
    unboundedPreceding = _JAVA_MIN_LONG
    unboundedFollowing = _JAVA_MAX_LONG
    currentRow = 0

    @staticmethod
    def partitionBy(*cols):
        return WindowSpec().partitionBy(*cols)

    @staticmethod
    def orderBy(*cols):
        return WindowSpec().orderBy(*cols)

    @staticmethod
    def rowsBetween(start, end):
        return WindowSpec().rowsBetween(start, end)

    @staticmethod
    def rangeBetween(start, end):
        return WindowSpec().rangeBetween(start, end)
