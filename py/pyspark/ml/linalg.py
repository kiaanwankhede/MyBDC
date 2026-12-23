"""Vectors on the driver."""
import numpy as np

from pyspark.sql.types import DataType

__all__ = ["Vector", "DenseVector", "SparseVector", "Vectors", "VectorUDT"]


class VectorUDT(DataType):
    """The column type of vectors."""

    def simpleString(self):
        return "vector"


class Vector:
    __UDT__ = VectorUDT()

    def dot(self, other):
        return float(np.dot(self.toArray(), other.toArray() if isinstance(other, Vector) else np.asarray(other, float)))

    def squared_distance(self, other):
        d = self.toArray() - (other.toArray() if isinstance(other, Vector) else np.asarray(other, float))
        return float(d @ d)

    def norm(self, p):
        return float(np.linalg.norm(self.toArray(), p))

    def numNonzeros(self):
        return int(np.count_nonzero(self.toArray()))

    def __eq__(self, other):
        return isinstance(other, Vector) and np.array_equal(self.toArray(), other.toArray())

    def __hash__(self):
        return hash(tuple(self.toArray()))


class DenseVector(Vector):
    def __init__(self, ar):
        self.array = np.array(list(ar), dtype=np.float64)

    @property
    def values(self):
        return self.array

    def toArray(self):
        return self.array

    def __len__(self):
        return len(self.array)

    def __getitem__(self, i):
        return self.array[i]

    def __str__(self):
        return "[" + ",".join(str(float(v)) for v in self.array) + "]"

    def __repr__(self):
        return "DenseVector([" + ", ".join(f"{v:.4f}".rstrip("0") + ("0" if float(v).is_integer() else "") for v in self.array) + "])"


class SparseVector(Vector):
    def __init__(self, size, *args):
        pairs = args[0] if len(args) == 1 else zip(args[0], args[1])
        pairs = sorted(pairs.items() if isinstance(pairs, dict) else pairs)
        self.size = int(size)
        self.indices = np.array([i for i, _ in pairs], dtype=np.int32)
        self.values = np.array([v for _, v in pairs], dtype=np.float64)

    def toArray(self):
        out = np.zeros(self.size)
        out[self.indices] = self.values
        return out

    def __len__(self):
        return self.size

    def __getitem__(self, i):
        return self.toArray()[i]

    def __str__(self):
        return f"({self.size},[{','.join(map(str, self.indices))}],[{','.join(str(float(v)) for v in self.values)}])"

    def __repr__(self):
        return f"SparseVector({self.size}, {{{', '.join(f'{i}: {float(v)}' for i, v in zip(self.indices, self.values))}}})"


class Vectors:
    @staticmethod
    def dense(*elements):
        return DenseVector(elements[0] if len(elements) == 1 and not isinstance(elements[0], (int, float)) else elements)

    @staticmethod
    def sparse(size, *args):
        return SparseVector(size, *args)

    @staticmethod
    def zeros(size):
        return DenseVector(np.zeros(size))
