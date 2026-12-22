"""The catalog of a Spark session."""
from collections import namedtuple

from pyspark._rt import ask

CatalogMetadata = namedtuple("CatalogMetadata", "name description")
Database = namedtuple("Database", "name catalog description locationUri")
Column = namedtuple("Column", "name description dataType nullable isPartition isBucket isCluster")
Function = namedtuple("Function", "name catalog namespace description className isTemporary")


class Table(namedtuple("Table", "name catalog namespace description tableType isTemporary")):
    @property
    def database(self):
        return self.namespace[0] if self.namespace is not None and len(self.namespace) == 1 else None


def _get(f, *a):
    return ask("cat", f=f, a=list(a))["v"]


class Catalog:
    def __init__(self, session):
        self._sparkSession = session

    def currentCatalog(self):
        return _get("currentCatalog")

    def setCurrentCatalog(self, catalogName):
        ask("cat", f="use", a=[f"USE CATALOG `{catalogName}`"])

    def listCatalogs(self, pattern=None):
        return [CatalogMetadata(**c) for c in _get("listCatalogs", None, pattern)]

    def currentDatabase(self):
        return _get("currentDatabase")

    def setCurrentDatabase(self, dbName):
        ask("cat", f="use", a=[f"USE SCHEMA {dbName}"])

    def listDatabases(self, pattern=None):
        return [Database(**d) for d in _get("listDatabases", None, pattern)]

    def getDatabase(self, dbName):
        return Database(**_get("getDatabase", dbName))

    def databaseExists(self, dbName):
        return _get("databaseExists", dbName)

    def listTables(self, dbName=None, pattern=None):
        return [Table(**t) for t in _get("listTables", dbName, pattern)]

    def getTable(self, tableName):
        return Table(**_get("getTable", tableName))

    def tableExists(self, tableName, dbName=None):
        return _get("tableExists", tableName, dbName)

    def listColumns(self, tableName, dbName=None):
        return [Column(**c) for c in _get("listColumns", tableName, dbName)]

    def listFunctions(self, dbName=None, pattern=None):
        return [Function(**f) for f in _get("listFunctions", dbName, pattern)]

    def getFunction(self, functionName):
        return Function(**_get("getFunction", functionName))

    def functionExists(self, functionName, dbName=None):
        return _get("functionExists", functionName, dbName)

    def dropTempView(self, viewName):
        from pyspark import _rt
        _rt.keep.pop(viewName.lower(), None)
        return _get("dropTempView", viewName)

    def dropGlobalTempView(self, viewName):
        return _get("dropGlobalTempView", viewName)

    def registerFunction(self, name, f, returnType=None):
        return self._sparkSession.udf.register(name, f, returnType)

    def createTable(self, tableName, path=None, source=None, schema=None, description=None, **options):
        w = f"CREATE TABLE {tableName}"
        if schema is not None:
            from pyspark.sql.connect.dataframe import _wire
            w += " (" + ", ".join(f"`{f.name}` {_wire(f.dataType)}{'' if f.nullable else ' NOT NULL'}" for f in schema.fields) + ")"
        if source:
            w += f" USING {source}"
        if path:
            w += f" LOCATION '{path}'"
        if description:
            w += " COMMENT '" + description.replace("'", "\\'") + "'"
        ask("stmt", q=w)
        return self._sparkSession.table(tableName)

    createExternalTable = createTable

    def refreshTable(self, tableName):
        ask("no", what="REFRESH TABLE")

    def isCached(self, tableName):
        return False

    def cacheTable(self, tableName, storageLevel=None):
        ask("no", what="CACHE TABLE")

    def uncacheTable(self, tableName):
        ask("no", what="UNCACHE TABLE")

    def clearCache(self):
        ask("no", what="CLEAR CACHE")

    def refreshByPath(self, path):
        ask("no", what="REFRESH")

    def recoverPartitions(self, tableName):
        ask("stmt", q=f"MSCK REPAIR TABLE {tableName}")
