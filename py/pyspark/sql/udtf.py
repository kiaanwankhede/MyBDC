"""Helpers of table functions with an analyze method."""
from collections import namedtuple
from dataclasses import dataclass, field

from pyspark.sql.connect.udf import UserDefinedTableFunction  # noqa: F401


class AnalyzeArgument(namedtuple("AnalyzeArgument", "dataType value isTable isConstantExpression")):
    pass


@dataclass(frozen=True)
class PartitioningColumn:
    name: str


@dataclass(frozen=True)
class OrderingColumn:
    name: str
    ascending: bool = True
    overrideNullsFirst: bool = None


@dataclass(frozen=True)
class SelectedColumn:
    name: str
    alias: str = ""


@dataclass
class AnalyzeResult:
    schema: object
    withSinglePartition: bool = False
    partitionBy: list = field(default_factory=list)
    orderBy: list = field(default_factory=list)
    select: list = field(default_factory=list)


class SkipRestOfInputTableException(Exception):
    pass
