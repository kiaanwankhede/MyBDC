"""Exceptions of PySpark."""
import re
from pickle import PicklingError

_ARG = "Argument `<arg_name>` should be "
_MSG = {
    "NOT_BOOL_OR_DICT_OR_FLOAT_OR_INT_OR_LIST_OR_STR_OR_TUPLE": _ARG + "a bool, dict, float, int, str or tuple, got <arg_type>.",
    "NOT_COLUMN_OR_DATATYPE_OR_STR": _ARG + "a Column, str or DataType, but got <arg_type>.",
    "NOT_COLUMN_OR_FLOAT_OR_INT_OR_LIST_OR_STR": _ARG + "a Column, float, integer, list or string, got <arg_type>.",
    "NOT_LIST_OF_COLUMN": _ARG + "a list[Column].",
    "NOT_LIST_OF_COLUMN_OR_STR": _ARG + "a list[Column].",
    "NOT_LIST_OF_STR": _ARG + "a list[str], got <arg_type>.",
    "NOT_LIST_OF_FLOAT_OR_INT": _ARG + "a list[float, int], got <arg_type>.",
    "NOT_NUMERIC_COLUMNS": "Numeric aggregation function can only be applied on numeric columns, got <invalid_columns>.",
    "NOT_IMPLEMENTED": "<feature> is not implemented.",
    "NOT_SAME_TYPE": "Argument `<arg_name1>` and `<arg_name2>` should be the same type, got <arg_type1> and <arg_type2>.",
    "CANNOT_ACCESS_TO_DUNDER": "Dunder(double underscore) attribute is for internal use only.",
    "CANNOT_APPLY_IN_FOR_COLUMN": "Cannot apply 'in' operator against a column: please use 'contains' in a string column or 'array_contains' function for an array column.",
    "CANNOT_BE_EMPTY": "At least one <item> must be specified.",
    "CANNOT_BE_NONE": "Argument `<arg_name>` cannot be None.",
    "CANNOT_SPECIFY_RETURN_TYPE_FOR_UDF": "returnType can not be specified when `<arg_name>` is a user-defined function, but got <return_type>.",
    "DISALLOWED_TYPE_FOR_CONTAINER": "Argument `<arg_name>`(type: <arg_type>) should only contain a type in [<allowed_types>], got <item_type>",
    "INVALID_PANDAS_UDF_TYPE": "`<arg_name>` should be one of the values from PandasUDFType, got <arg_type>",
    "INVALID_TYPE": "Argument `<arg_name>` should not be a <arg_type>.",
    "MIXED_TYPE_REPLACEMENT": "Mixed type replacements are not supported.",
    "NOT_ITERABLE": "<objectName> is not iterable.",
    "NO_ACTIVE_OR_DEFAULT_SESSION": "No active or default Spark session found. Please create a new Spark session before running the code.",
    "REUSE_OBSERVATION": "An Observation can be used with a DataFrame only once.",
    "SLICE_WITH_STEP": "Slice with step is not supported.",
    "TYPE_HINT_SHOULD_BE_SPECIFIED": "Type hints for <target> should be specified; however, got <sig>.",
    "UNSUPPORTED_DATA_TYPE_FOR_ARROW": "Single data type <data_type> is not supported with Arrow.",
    "UNSUPPORTED_SIGNATURE": "Unsupported signature: <signature>.",
    "ZERO_INDEX": "Index must be non-zero.",
    "CANNOT_CONVERT_COLUMN_INTO_BOOL": "Cannot convert column into bool: please use '&' for 'and', '|' for 'or', '~' for 'not' when building DataFrame boolean expressions.",
    "CANNOT_CONVERT_TYPE": "Cannot convert <from_type> into <to_type>.",
    "CANNOT_DETERMINE_TYPE": "Some of types cannot be determined after inferring.",
    "CANNOT_INFER_EMPTY_SCHEMA": "Can not infer schema from an empty dataset.",
    "CANNOT_INFER_SCHEMA_FOR_TYPE": "Can not infer schema for type: `<data_type>`.",
    "CANNOT_INFER_TYPE_FOR_FIELD": "Unable to infer the type of the field `<field_name>`.",
    "CANNOT_MERGE_TYPE": "Can not merge type `<data_type1>` and `<data_type2>`.",
    "CANNOT_PARSE_DATATYPE": "Unable to parse datatype. <msg>.",
    "CANNOT_SET_TOGETHER": "<arg_list> should not be set together.",
    "FIELD_DATA_TYPE_UNACCEPTABLE": "<data_type> can not accept object <obj> in type <obj_type>.",
    "FIELD_DATA_TYPE_UNACCEPTABLE_WITH_NAME": "<field_name>: <data_type> can not accept object <obj> in type <obj_type>.",
    "FIELD_NOT_NULLABLE": "Field is not nullable, but got None.",
    "FIELD_NOT_NULLABLE_WITH_NAME": "<field_name>: This field is not nullable, but got None.",
    "FIELD_STRUCT_LENGTH_MISMATCH": "Length of object (<object_length>) does not match with length of fields (<field_length>).",
    "FIELD_STRUCT_LENGTH_MISMATCH_WITH_NAME": "<field_name>: Length of object (<object_length>) does not match with length of fields (<field_length>).",
    "VALUE_NOT_ALLOWED": "Value for `<arg_name>` has to be amongst the following values: <allowed_values>.",
    "VALUE_NOT_ANY_OR_ALL": "Value for `<arg_name>` must be 'any' or 'all', got '<arg_value>'.",
    "VALUE_NOT_BETWEEN": "Value for `<arg_name>` must be between <min> and <max>.",
    "VALUE_NOT_PEARSON": "Value for `<arg_name>` only supports the 'pearson', got '<arg_value>'.",
    "VALUE_NOT_POSITIVE": "Value for `<arg_name>` must be positive, got '<arg_value>'.",
    "VALUE_NOT_TRUE": "Value for `<arg_name>` must be True, got '<arg_value>'.",
    "VALUE_NOT_NON_EMPTY_STR": "Value for `<arg_name>` must be a non-empty string, got '<arg_value>'.",
    "VALUE_OUT_OF_BOUNDS": "Value for `<arg_name>` must be between <lower_bound> and <upper_bound> (inclusive), got <actual>",
    "INDEX_NOT_POSITIVE": "Index must be positive, got '<index>'.",
    "INDEX_OUT_OF_RANGE": "<arg_name> index out of range.",
    "KEY_NOT_EXISTS": "Key `<key>` is not exists.",
    "READ_ONLY": "<object> is read-only.",
    "TOO_MANY_VALUES": "Expected <expected> values for `<item>`, got <actual>.",
    "ATTRIBUTE_NOT_SUPPORTED": "Attribute `<attr_name>` is not supported.",
    "ARGUMENT_REQUIRED": "Argument `<arg_name>` is required when <condition>.",
    "INVALID_ITEM_FOR_CONTAINER": "All items in `<arg_name>` should be in <allowed_types>, got <item_type>.",
    "INVALID_TYPENAME_CALL": "StructField does not have typeName. Use typeName on its type explicitly instead.",
    "INVALID_WHEN_USAGE": "when() can only be applied on a Column previously generated by when() function, and cannot be applied once otherwise() is applied.",
    "INVALID_NDARRAY_DIMENSION": "NumPy array input should be of <dimensions> dimensions.",
    "INVALID_PANDAS_UDF": "Invalid function: <detail>",
    "INVALID_UDTF_NO_EVAL": "The UDTF '<name>' is invalid. It does not implement the required 'eval' method. Please implement the 'eval' method in '<name>' and try again.",
    "INVALID_UDTF_RETURN_TYPE": "The UDTF '<name>' is invalid. It does not specify its return type or implement the required 'analyze' static method. Please specify the return type or implement the 'analyze' static method in '<name>' and try again.",
    "INVALID_UDTF_HANDLER_TYPE": "The UDTF is invalid. The function handler must be a class, but got '<type>'. Please provide a class as the function handler.",
    "UNSUPPORTED_DATA_TYPE": "Unsupported DataType `<data_type>`.",
    "UNSUPPORTED_LITERAL": "Unsupported Literal '<literal>'.",
    "UNSUPPORTED_JOIN_TYPE": "Unsupported join type: '<typ>'. Supported join types include: <supported>.",
    "UNSUPPORTED_OPERATION": "<operation> is not supported.",
    "UNSUPPORTED_PARAM_TYPE_FOR_HIGHER_ORDER_FUNCTION": "Function `<func_name>` should use only POSITIONAL or POSITIONAL OR KEYWORD arguments.",
    "WRONG_NUM_ARGS_FOR_HIGHER_ORDER_FUNCTION": "Function `<func_name>` should take between 1 and 3 arguments, but the provided function takes <num_args>.",
    "HIGHER_ORDER_FUNCTION_SHOULD_RETURN_COLUMN": "Function `<func_name>` should return Column, got <return_type>.",
    "WRONG_NUM_COLUMNS": "Function `<func_name>` should take at least <num_cols> columns.",
    "ONLY_ALLOWED_FOR_SINGLE_COLUMN": "Argument `<arg_name>` can only be provided for a single column.",
    "ATTRIBUTE_NOT_CALLABLE": "Attribute `<attr_name>` in provided object `<obj_name>` is not callable.",
    "ONLY_ALLOW_SINGLE_TRIGGER": "Only a single trigger is allowed.",
    "JVM_ATTRIBUTE_NOT_SUPPORTED": "Directly accessing the underlying Spark driver JVM using the attribute '<attr_name>' is not supported on serverless compute. Use the methods of SparkSession and DataFrame instead.",
    "CONTEXT_UNAVAILABLE_FOR_REMOTE_CLIENT": "Remote client cannot create a SparkContext. Create SparkSession instead.",
    "AXIS_LENGTH_MISMATCH": "Length mismatch: Expected axis has <expected_length> element, new values have <actual_length> elements.",
    "LENGTH_SHOULD_BE_THE_SAME": "<arg1> and <arg2> should be of the same length, got <arg1_length> and <arg2_length>.",
    "NO_OBSERVE_BEFORE_GET": "Should observe by calling `DataFrame.observe` before `get`.",
    "UDF_RETURN_TYPE": "Return type of the user-defined function should be <expected>, but is <actual>.",
    "RESULT_COLUMNS_MISMATCH_FOR_PANDAS_UDF": "Column names of the returned pandas.DataFrame do not match specified schema.<missing><extra>",
    "RESULT_LENGTH_MISMATCH_FOR_PANDAS_UDF": "Number of columns of the returned pandas.DataFrame doesn't match specified schema. Expected: <expected> Actual: <actual>",
    "COLUMN_IN_LIST": "`<func_name>` does not allow a Column in a list.",
}
_WORD = {"BOOL": "a bool", "CALLABLE": "a callable", "COLUMN": "a Column", "DATAFRAME": "a DataFrame", "DICT": "a dict", "FLOAT": "a float", "INT": "an int", "LIST": "a list", "NONE": "None", "STR": "a str", "STRUCT": "a struct type", "TUPLE": "a tuple", "DATATYPE": "a DataType", "SLICE": "a slice", "WINDOWSPEC": "a WindowSpec", "OBSERVATION": "an Observation"}


def _text(cls, params):
    t = _MSG.get(cls)
    if t is None and cls and cls.startswith("NOT_"):
        w = [_WORD.get(x, x.lower()) for x in cls[4:].split("_OR_")]
        w = w[:1] + [x.split(" ", 1)[-1] for x in w[1:]]
        t = _ARG + (w[0] if len(w) == 1 else ", ".join(w[:-1]) + " or " + w[-1]) + ", got <arg_type>."
    t = t or ""
    return re.sub(r"<(\w+)>", lambda m: str((params or {}).get(m[1], m[0])), t)


class PySparkException(Exception):
    """Base of all errors of PySpark."""

    def __init__(self, message=None, errorClass=None, messageParameters=None, contexts=None, sqlState=None, full=None):
        self._message = _text(errorClass, messageParameters) if message is None else message
        self._errorClass = errorClass
        self._messageParameters = messageParameters
        self._contexts = contexts or []
        self._state = sqlState
        self._full = full
        super().__init__(str(self))

    def getCondition(self):
        return self._errorClass

    getErrorClass = getCondition

    def getMessageParameters(self):
        return self._messageParameters

    def getSqlState(self):
        return self._state

    def getMessage(self):
        return self._full or f"[{self._errorClass}] {self._message}"

    def getQueryContext(self):
        return self._contexts

    def __str__(self):
        return self.getMessage() if self._errorClass is not None else self._message


class AnalysisException(PySparkException):
    """A query cannot be analyzed."""

    @property
    def desc(self):
        return self._message


class SessionNotSameException(PySparkException):
    pass


class TempTableAlreadyExistsException(AnalysisException):
    pass


class ParseException(AnalysisException):
    """The text of a statement is not valid."""


class IllegalArgumentException(PySparkException):
    pass


class ArithmeticException(PySparkException):
    pass


class UnsupportedOperationException(PySparkException):
    pass


class ArrayIndexOutOfBoundsException(PySparkException):
    pass


class DateTimeException(PySparkException):
    pass


class NumberFormatException(IllegalArgumentException):
    pass


class StreamingQueryException(PySparkException):
    pass


class QueryExecutionException(PySparkException):
    pass


class PythonException(PySparkException):
    """A Python function failed in a query."""


class SparkRuntimeException(PySparkException):
    pass


class SparkUpgradeException(PySparkException):
    pass


class SparkNoSuchElementException(PySparkException):
    pass


class UnknownException(PySparkException):
    pass


class SparkConnectException(PySparkException):
    pass


class SparkConnectGrpcException(SparkConnectException):
    pass


class PySparkValueError(PySparkException, ValueError):
    pass


class PySparkTypeError(PySparkException, TypeError):
    pass


class PySparkIndexError(PySparkException, IndexError):
    pass


class PySparkAttributeError(PySparkException, AttributeError):
    pass


class PySparkRuntimeError(PySparkException, RuntimeError):
    pass


class PySparkAssertionError(PySparkException, AssertionError):
    pass


class PySparkNotImplementedError(PySparkException, NotImplementedError):
    pass


class PySparkPicklingError(PySparkException, PicklingError):
    pass


class PySparkKeyError(PySparkException, KeyError):
    def __str__(self):
        return PySparkException.__str__(self)


class PySparkImportError(PySparkException, ImportError):
    pass


_ARITH = re.compile(r"^(ARITHMETIC_OVERFLOW|CAST_OVERFLOW|DATETIME_OVERFLOW|DIVIDE_BY_ZERO|REMAINDER_BY_ZERO|NUMERIC_VALUE_OUT_OF_RANGE|BINARY_ARITHMETIC_OVERFLOW|INTERVAL_)")
_RUN = re.compile(r"^(SCALAR_SUBQUERY_TOO_MANY_ROWS|USER_RAISED_EXCEPTION|MAP_KEY_DOES_NOT_EXIST|ROW_SUBQUERY|DELTA_.*VIOLATE|DELTA_NOT_NULL|DELTA_MULTIPLE_SOURCE|INVALID_PARAMETER_VALUE|FAILED_|SECRET_|UDF_USER|PRACTICE_LIMIT|NULL_MAP_KEY|MALFORMED_RECORD)")


def _from_page(e):
    """The exception for an error of the SQL engine: { cls, msg, state, full, py }."""
    c = e.get("cls") or ""
    if e.get("py"):
        k = globals().get(e["py"], PySparkException)
    elif c.startswith("PARSE_") or e.get("state") == "42601":
        k = ParseException
    elif c.startswith("CAST_INVALID_INPUT") or c == "CANNOT_PARSE_TIMESTAMP":
        k = DateTimeException if re.search(r'to (?:a )?"?(DATE|TIMESTAMP)|CANNOT_PARSE_TIMESTAMP', c + e.get("msg", "")) else NumberFormatException
    elif c in ("_LEGACY_ERROR_TEMP_2047", "_LEGACY_ERROR_TEMP_2048") or c.startswith("INVALID_INTERVAL_FORMAT"):
        k = IllegalArgumentException
    elif _ARITH.match(c):
        k = ArithmeticException
    elif c.startswith("INVALID_ARRAY_INDEX"):
        k = ArrayIndexOutOfBoundsException
    elif _RUN.match(c):
        k = SparkRuntimeException
    else:
        k = AnalysisException
    # the name of the setting in Spark; a SQL warehouse calls it ansi_mode
    msg, full = (t and t.replace('set "ansi_mode" to', 'set "spark.sql.ansi.enabled" to') for t in (e.get("msg"), e.get("full")))
    if k is ParseException and full:
        full = "\n" + full + "\n"
    return k(msg or "", errorClass=c or None, messageParameters=e.get("prm") or {}, sqlState=e.get("state"), full=full)


class ArrowInvalid(ValueError):
    """A value does not fit to the type of its column."""


ArrowInvalid.__module__ = "pyarrow.lib"

__all__ = [n for n, v in list(globals().items()) if isinstance(v, type) and issubclass(v, PySparkException)]
