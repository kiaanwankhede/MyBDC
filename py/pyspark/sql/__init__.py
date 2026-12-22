"""Spark SQL and DataFrames."""
from pyspark import _module, errors
from pyspark.sql.connect.catalog import Catalog
from pyspark.sql.connect.column import Column
from pyspark.sql.connect.dataframe import DataFrame, DataFrameNaFunctions, DataFrameStatFunctions
from pyspark.sql.connect.group import GroupedData, PandasCogroupedOps
from pyspark.sql.connect.merge import MergeIntoWriter
from pyspark.sql.connect.readwriter import DataFrameReader, DataFrameWriter, DataFrameWriterV2
from pyspark.sql.connect.session import SparkSession
from pyspark.sql.connect.udf import UDFRegistration, UserDefinedFunction, UserDefinedTableFunction
from pyspark.sql.observation import Observation
from pyspark.sql.types import Row, VariantVal
from pyspark.sql.window import Window, WindowSpec


class SQLContext:
    """The older entry point; everything goes to the session."""

    def __init__(self, sparkContext=None, sparkSession=None, jsqlContext=None):
        self.sparkSession = sparkSession or SparkSession.active()

    @classmethod
    def getOrCreate(cls, sc=None):
        return cls()

    def __getattr__(self, name):
        return getattr(self.sparkSession, name)


HiveContext = SQLContext

# the modules where these classes live in PySpark
_module("pyspark.sql.dataframe", DataFrame=DataFrame, DataFrameNaFunctions=DataFrameNaFunctions, DataFrameStatFunctions=DataFrameStatFunctions)
_module("pyspark.sql.column", Column=Column)
_module("pyspark.sql.session", SparkSession=SparkSession)
_module("pyspark.sql.catalog", Catalog=Catalog)
_module("pyspark.sql.group", GroupedData=GroupedData)
_module("pyspark.sql.readwriter", DataFrameReader=DataFrameReader, DataFrameWriter=DataFrameWriter, DataFrameWriterV2=DataFrameWriterV2)
_module("pyspark.sql.merge", MergeIntoWriter=MergeIntoWriter)
_module("pyspark.sql.udf", UDFRegistration=UDFRegistration, UserDefinedFunction=UserDefinedFunction)
_module("pyspark.sql.context", SQLContext=SQLContext, HiveContext=HiveContext)
_module("pyspark.sql.utils", errors, is_remote=lambda: True)

__all__ = ["SparkSession", "SQLContext", "HiveContext", "Catalog", "Column", "DataFrame", "DataFrameNaFunctions", "DataFrameReader", "DataFrameStatFunctions", "DataFrameWriter", "DataFrameWriterV2", "GroupedData",
           "MergeIntoWriter", "Observation", "PandasCogroupedOps", "Row", "UDFRegistration", "UserDefinedFunction", "UserDefinedTableFunction", "VariantVal", "Window", "WindowSpec"]
