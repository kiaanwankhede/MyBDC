"""pyspark.sql.functions: columns from names, values and other columns."""
import decimal
import inspect
import random as _random
import re
import sys
import warnings

from pyspark.errors import PySparkTypeError, PySparkValueError
from pyspark.sql.connect.column import Column, _case, _col, _lit, _q, _split, _str, _to_col
from pyspark.sql.types import ArrayType, DataType, StringType, StructType  # noqa: F401
from pyspark.sql.connect.udf import PandasUDFType, UserDefinedFunction, pandas_udf, udf, udtf  # noqa: F401

# One line per function: name[=other name](arguments). An argument is a column; "!" takes a value, "#" a number or a
# column, "?" may be left out, "*" stands for many.
_TABLE = """
bit_count(col) bit_get(col,pos) getbit(col,pos) coalesce(*cols) isnan(col) nanvl(col1,col2) abs(col) acos(col) acosh(col)
asin(col) asinh(col) atan(col) atanh(col) bin(col) cbrt(col) cos(col) cosh(col) cot(col) csc(col) degrees(col) exp(col)
expm1(col) factorial(col) hex(col) log10(col) log1p(col) ln(col) log2(col) negative(col) negate=negative(col) positive(col)
radians(col) rint(col) sec(col) signum(col) sign(col) sin(col) sinh(col) sqrt(col) try_add(left,right) try_avg(col)
try_divide(left,right) try_mod(left,right) try_multiply(left,right) try_subtract(left,right) try_sum(col) tan(col) tanh(col)
unhex(col) avg(col) mean=avg(col) collect_list(col) array_agg(col) collect_set(col) corr(col1,col2) covar_pop(col1,col2)
covar_samp(col1,col2) grouping(col) grouping_id(*cols) kurtosis(col) max(col) max_by(col,ord) median(col) min(col)
min_by(col,ord) product(col) skewness(col) stddev(col) std(col) stddev_samp(col) stddev_pop(col) sum(col) var_pop(col)
regr_avgx(y,x) regr_avgy(y,x) regr_count(y,x) regr_intercept(y,x) regr_r2(y,x) regr_slope(y,x) regr_sxx(y,x) regr_sxy(y,x)
regr_syy(y,x) var_samp(col) variance(col) every(col) bool_and(col) some(col) bool_or(col) bit_and(col) bit_or(col) bit_xor(col)
count_if(col) histogram_numeric(col,nBins) array_distinct(col) array_except(col1,col2) array_intersect(col1,col2)
array_compact(col) array_max(col) array_min(col) array_size(col) cardinality(col) array_union(col1,col2) arrays_overlap(a1,a2)
arrays_zip(*cols) concat(*cols) try_element_at(col,extraction) explode(col) explode_outer(col) flatten(col)
json_array_length(col) json_object_keys(col) inline(col) inline_outer(col) map_entries(col) map_from_arrays(col1,col2)
map_from_entries(col) map_keys(col) map_values(col) posexplode(col) posexplode_outer(col) reverse(col) size(col)
named_struct(*cols) upper(col) lower(col) ascii(col) base64(col) unbase64(col) is_valid_utf8(str) make_valid_utf8(str)
validate_utf8(str) try_validate_utf8(str) lpad(col,len!,pad!) rpad(col,len!,pad!) regexp_count(str,regexp)
regexp_replace(string,pattern!,replacement!) regexp_substr(str,regexp) initcap(col) soundex(col) length(col) octet_length(col)
bit_length(col) to_char(col,format) to_varchar(col,format) to_number(col,format) split_part(src,delimiter,partNum)
url_decode(str) try_url_decode(str) url_encode(str) endswith(str,suffix) startswith(str,prefix) char(col)
try_to_number(col,format) char_length(str) character_length(str) contains(left,right) find_in_set(str,str_array) lcase(str)
ucase(str) left(str,len) right(str,len) collation(col) year(col) quarter(col) month(col) dayofweek(col) dayofmonth(col) day(col)
dayofyear(col) hour(col) minute(col) second(col) weekofyear(col) weekday(col) monthname(col) dayname(col) make_date(year,month,day)
datediff(end,start) date_diff(end,start) date_from_unix_date(days) unix_date(col) unix_micros(col) unix_millis(col)
unix_seconds(col) xpath(xml,path) xpath_boolean(xml,path) xpath_double(xml,path) xpath_number(xml,path) xpath_float(xml,path)
xpath_int(xml,path) xpath_long(xml,path) xpath_short(xml,path) xpath_string(xml,path) last_day(date)
from_utc_timestamp(timestamp,tz!) to_utc_timestamp(timestamp,tz!) timestamp_seconds(col) timestamp_millis(col)
timestamp_micros(col) make_timestamp_ntz(years,months,days,hours,mins,secs) try_make_timestamp_ntz(years,months,days,hours,mins,secs)
crc32(col) hash(*cols) xxhash64(*cols) md5(col) sha1(col) ifnull(col1,col2) equal_null(col1,col2) nullif(col1,col2)
nullifzero(col) nvl(col1,col2) nvl2(col1,col2,col3) zeroifnull(col) sha(col) input_file_block_length() input_file_block_start()
reflect(*cols) java_method(*cols) try_reflect(*cols) version() typeof(col) stack(*cols) bitmap_bit_position(col)
bitmap_bucket_number(col) bitmap_construct_agg(col) bitmap_count(col) bitmap_or_agg(col)
input_file_name() monotonically_increasing_id() spark_partition_id() e() pi() cume_dist() dense_rank() percent_rank() rank()
row_number() curdate() current_date() current_timestamp() now() current_timezone() localtimestamp() current_catalog()
current_database() current_schema() current_user() user() session_user()
bround(col,scale#?) ceil(col,scale#?) ceiling(col,scale#?) floor(col,scale#?) round(col,scale#?) conv(col,fromBase!,toBase!)
width_bucket(v,min,max,numBucket#) shiftleft(col,numBits!) shiftright(col,numBits!) shiftrightunsigned(col,numBits!)
approx_count_distinct(col,rsd!?) listagg(col,delimiter!?) string_agg(col,delimiter!?) first(col,ignorenulls!=False)
last(col,ignorenulls!=False) mode(col,deterministic!=False) lag(col,offset!=1,default!?) lead(col,offset!=1,default!?)
nth_value(col,offset!,ignoreNulls!=False) any_value(col,ignoreNulls!?) first_value(col,ignoreNulls!?) last_value(col,ignoreNulls!?)
ntile(n!) array_append(col,value!) array_contains(col,value!) array_insert(arr,pos#,value!) array_join(col,delimiter!,null_replacement!?)
array_position(col,value!) array_prepend(col,value!) array_remove(col,element!) array_repeat(col,count#) element_at(col,extraction!)
get(col,index#) get_json_object(col,path!) map_contains_key(col,value!) try_parse_json(col) to_variant_object(col) parse_json(col)
is_variant_null(v) variant_get(v,path!,targetType!) try_variant_get(v,path!,targetType!) schema_of_variant(v) schema_of_variant_agg(v)
sequence(start,stop,step?) sort_array(col,asc!=True) decode(col,charset!) encode(col,charset!) format_number(col,d!)
format_string(format!,*cols) instr(str,substr!) substring(str,pos#,len#) substring_index(str,delim!,count!)
levenshtein(left,right,threshold!?) locate(substr!,str,pos!=1) repeat(col,n#) split(str,pattern!,limit#=-1)
regexp_extract(str,pattern!,idx!) regexp_extract_all(str,regexp,idx!?) regexp_instr(str,regexp,idx!?)
translate(srcCol,matching!,replace!) to_binary(col,format?) replace(src,search,replace?) substr(str,pos,len?)
parse_url(url,partToExtract,key?) try_parse_url(url,partToExtract,key?) printf(format,*cols) position(substr,str,start?)
try_to_binary(col,format?) btrim(str,trim?) elt(*inputs) collate(col,collation!) date_format(date,format!) date_add(start,days#)
dateadd(start,days#) date_sub(start,days#) add_months(start,months#) months_between(date1,date2,roundOff!=True) to_date(col,format!?)
to_timestamp(col,format!?) try_to_timestamp(col,format?) try_to_date(col,format!?) trunc(date,format!) date_trunc(format!,timestamp)
next_day(date,dayOfWeek!) from_unixtime(timestamp,format!='yyyy-MM-dd%HH:mm:ss') to_unix_timestamp(timestamp,format?)
to_timestamp_ltz(timestamp,format?) to_timestamp_ntz(timestamp,format?) make_timestamp(years,months,days,hours,mins,secs,timezone?)
try_make_timestamp(years,months,days,hours,mins,secs,timezone?) make_timestamp_ltz(years,months,days,hours,mins,secs,timezone?)
try_make_timestamp_ltz(years,months,days,hours,mins,secs,timezone?) hll_sketch_agg(col,lgConfigK!?)
hll_union_agg(col,allowDifferentLgConfigK!?) hll_sketch_estimate(col) hll_union(col1,col2,allowDifferentLgConfigK!?)
window_time(windowColumn) uuid() random(seed!?) chr(col) quote(col)
"""


def _call(name, args, show=None):
    return Column(f"{name}({', '.join(a._s for a in args)})", f"{show or name}({', '.join(a._r for a in args)})")


def _num(v):
    return _lit(v) if isinstance(v, int) else _to_col(v)


def _make():
    src = []
    for m in re.finditer(r"(\w+)(?:=(\w+))?\(([^)]*)\)", _TABLE):
        name, real, text = m[1], m[2] or m[1], m[3]
        head, args = [], []
        for p in filter(None, text.split(",")):
            n = re.match(r"(\*?)(\w+)([!#]?)(\?|=.*)?$", p)
            star, a, mark, dflt = n[1], n[2], n[3], n[4]
            conv = {"": "_to_col", "!": "_lit", "#": "_num"}[mark]
            if star:
                head.append("*" + a)
                args.append(f"*[_to_col(c) for c in {a}]")
            elif dflt == "?":
                head.append(a + "=None")
                args.append(f"*([] if {a} is None else [{conv}({a})])")
            else:
                head.append(a + (dflt or "").replace("%", " "))
                args.append(f"{conv}({a})")
        src.append(f"def {name}({', '.join(head)}):\n    return _call({real!r}, [{', '.join(args)}])\n")
    exec(compile("\n".join(src), __file__, "exec"), globals())


_make()


# ---------- columns and values ----------
def col(col):
    if not isinstance(col, str):
        raise PySparkTypeError(errorClass="NOT_STR", messageParameters={"arg_name": "col", "arg_type": type(col).__name__}) if not isinstance(col, Column) else \
            AttributeError("'Column' object has no attribute 'endswith'")
    return _col(col)


column = col


def lit(col):
    if isinstance(col, list) and any(isinstance(c, Column) for c in col):
        raise PySparkValueError(errorClass="COLUMN_IN_LIST", messageParameters={"func_name": "lit"})
    return col if isinstance(col, Column) else _lit(col)


def expr(str):
    t = str.strip()
    if t == "*" or t.endswith(".*"):
        return _col(t)
    m = re.match(r"(?is)^(.*\S)\s+as\s+(`(?:[^`]|``)+`|\w+)$", t)
    if m and m[1].count("(") == m[1].count(")") and not re.search(r"(?i)\bcast\s*$", m[1]):
        name = m[2][1:-1].replace("``", "`") if m[2][0] == "`" else m[2]
        c = Column(f"({m[1]})", str, kind="expr", x=t)
        c._x = (t, name)
        return c
    return Column(f"({t})", str, kind="expr", x=(t, None))


def broadcast(df):
    from pyspark.sql.connect.dataframe import DataFrame
    if not isinstance(df, DataFrame):
        raise PySparkTypeError(errorClass="NOT_DATAFRAME", messageParameters={"arg_name": "df", "arg_type": type(df).__name__})
    return df.hint("broadcast")


def when(condition, value):
    if not isinstance(condition, Column):
        raise PySparkTypeError(errorClass="NOT_COLUMN", messageParameters={"arg_name": "condition", "arg_type": type(condition).__name__})
    return _case([(condition, _lit(value))])


def asc(col):
    return _to_col(col).asc()


def asc_nulls_first(col):
    return _to_col(col).asc_nulls_first()


def asc_nulls_last(col):
    return _to_col(col).asc_nulls_last()


def desc(col):
    return _to_col(col).desc()


def desc_nulls_first(col):
    return _to_col(col).desc_nulls_first()


def desc_nulls_last(col):
    return _to_col(col).desc_nulls_last()


def isnull(col):
    c = _to_col(col)
    return Column(f"({c._s} IS NULL)", f"isnull({c._r})")


def isnotnull(col):
    c = _to_col(col)
    return Column(f"({c._s} IS NOT NULL)", f"isnotnull({c._r})")


def bitwise_not(col):
    c = _to_col(col)
    return Column(f"(~{c._s})", f"~({c._r})")


def greatest(*cols):
    if len(cols) < 2:
        raise PySparkValueError(errorClass="WRONG_NUM_COLUMNS", messageParameters={"func_name": "greatest", "num_cols": "2"})
    return _call("greatest", [_to_col(c) for c in cols])


def least(*cols):
    if len(cols) < 2:
        raise PySparkValueError(errorClass="WRONG_NUM_COLUMNS", messageParameters={"func_name": "least", "num_cols": "2"})
    return _call("least", [_to_col(c) for c in cols])


# ---------- numbers ----------
def _seed(seed):
    return _lit(_random.randint(0, sys.maxsize) if seed is None else seed)


def rand(seed=None):
    return _call("rand", [_seed(seed)])


def randn(seed=None):
    return _call("randn", [_seed(seed)])


def uniform(min, max, seed=None):
    return _call("uniform", [_lit(min), _lit(max), _seed(seed)])


def randstr(length, seed=None):
    return _call("randstr", [_lit(length), _seed(seed)])


def _two(name, a, b):
    """Two numbers: a number stays a value, everything else is a column."""
    def one(v):
        return _lit(float(v)) if isinstance(v, (int, float)) and not isinstance(v, bool) else _to_col(v)
    return _call(name, [one(a), one(b)])


def atan2(col1, col2):
    return _two("atan2", col1, col2)


def hypot(col1, col2):
    return _two("hypot", col1, col2)


def pmod(dividend, divisor):
    return _two("pmod", dividend, divisor)


def pow(col1, col2):
    return _two("power", col1, col2)


power = pow


def log(arg1, arg2=None):
    if arg2 is None:
        return _call("ln", [_to_col(arg1)])
    return _call("log", [_lit(float(arg1)), _to_col(arg2)])


def percentile(col, percentage, frequency=1):
    if not isinstance(frequency, (int, Column)):
        raise PySparkTypeError(errorClass="NOT_COLUMN_OR_INT", messageParameters={"arg_name": "frequency", "arg_type": type(frequency).__name__})
    return _call("percentile", [_to_col(col), _lit(list(percentage) if isinstance(percentage, (list, tuple)) else percentage), _lit(frequency)])


def percentile_approx(col, percentage, accuracy=10000):
    return _call("percentile_approx", [_to_col(col), _lit(list(percentage) if isinstance(percentage, (list, tuple)) else percentage), _lit(accuracy)])


def approx_percentile(col, percentage, accuracy=10000):
    return _call("approx_percentile", [_to_col(col), _lit(list(percentage) if isinstance(percentage, (list, tuple)) else percentage), _lit(accuracy)])


# ---------- aggregates ----------
def _distinct(name, args):
    return Column(f"{name}(DISTINCT {', '.join(a._s for a in args)})", f"{name}(distinct {', '.join(a._r for a in args)})")


def count(col):
    c = _to_col(col)
    if isinstance(col, Column) and c._kind == "star":
        return Column("count(1)", "count(1)")
    return _call("count", [c])


def count_distinct(col, *cols):
    return _distinct("count", [_to_col(c) for c in (col,) + cols])


def countDistinct(col, *cols):
    return count_distinct(col, *cols)


def sum_distinct(col):
    return _distinct("sum", [_to_col(col)])


def listagg_distinct(col, delimiter=None):
    return _distinct("listagg", [_to_col(col)] + ([] if delimiter is None else [_lit(delimiter)]))


def string_agg_distinct(col, delimiter=None):
    return _distinct("string_agg", [_to_col(col)] + ([] if delimiter is None else [_lit(delimiter)]))


def count_min_sketch(col, eps, confidence, seed=None):
    return _call("count_min_sketch", [_to_col(col), _lit(eps), _lit(confidence), _seed(seed)])


# ---------- arrays, maps and structs ----------
def _list(cols):
    return list(cols[0]) if len(cols) == 1 and isinstance(cols[0], (list, set, tuple)) else list(cols)


def array(*cols):
    return _call("array", [_to_col(c) for c in _list(cols)])


def create_map(*cols):
    return _call("map", [_to_col(c) for c in _list(cols)])


def map_concat(*cols):
    return _call("map_concat", [_to_col(c) for c in _list(cols)])


def struct(*cols):
    l = [_to_col(c) for c in _list(cols)]
    return Column(f"struct({', '.join(c._item() for c in l)})", f"struct({', '.join(c._rr for c in l)})")


def slice(x, start, length):
    for k, v in (("start", start), ("length", length)):
        if not isinstance(v, (int, str, Column)):
            raise PySparkTypeError(errorClass="NOT_COLUMN_OR_INT_OR_STR", messageParameters={"arg_name": k, "arg_type": type(v).__name__})
    return _call("slice", [_to_col(x), _num(start), _num(length)])


def shuffle(col, seed=None):
    return _call("shuffle", [_to_col(col), _seed(seed)])


def str_to_map(text, pairDelim=None, keyValueDelim=None):
    return _call("str_to_map", [_to_col(text), _lit(",") if pairDelim is None else _to_col(pairDelim), _lit(":") if keyValueDelim is None else _to_col(keyValueDelim)])


def json_tuple(col, *fields):
    if not fields:
        raise PySparkValueError(errorClass="CANNOT_BE_EMPTY", messageParameters={"item": "field"})
    return _call("json_tuple", [_to_col(col)] + [_lit(f) for f in fields])


class _Vars:
    n = 0


def _lambda(f):
    """A Python function of columns as a SQL lambda."""
    ps = list(inspect.signature(f).parameters.values())
    if not 1 <= len(ps) <= 3:
        raise PySparkValueError(errorClass="WRONG_NUM_ARGS_FOR_HIGHER_ORDER_FUNCTION", messageParameters={"func_name": f.__name__, "num_args": str(len(ps))})
    if any(p.kind not in (p.POSITIONAL_ONLY, p.POSITIONAL_OR_KEYWORD) for p in ps):
        raise PySparkValueError(errorClass="UNSUPPORTED_PARAM_TYPE_FOR_HIGHER_ORDER_FUNCTION", messageParameters={"func_name": f.__name__})
    names = []
    for n in "xyz"[:len(ps)]:
        names.append(f"{n}_{_Vars.n}")
        _Vars.n += 1
    r = f(*[Column(n) for n in names])
    if not isinstance(r, Column):
        raise PySparkValueError(errorClass="HIGHER_ORDER_FUNCTION_SHOULD_RETURN_COLUMN", messageParameters={"func_name": f.__name__, "return_type": type(r).__name__})
    head = names[0] if len(names) == 1 else "(" + ", ".join(names) + ")"
    return Column(f"{head} -> {r._s}", f"LambdaFunction({r._r}, {', '.join(names)})")


def _higher(name, cols, fs):
    return _call(name, [_to_col(c) for c in cols] + [_lambda(f) for f in fs])


def transform(col, f):
    return _higher("transform", [col], [f])


def exists(col, f):
    return _higher("exists", [col], [f])


def forall(col, f):
    return _higher("forall", [col], [f])


def filter(col, f):
    return _higher("filter", [col], [f])


def aggregate(col, initialValue, merge, finish=None):
    return _higher("aggregate", [col, initialValue], [merge] + ([finish] if finish else []))


def reduce(col, initialValue, merge, finish=None):
    return _higher("reduce", [col, initialValue], [merge] + ([finish] if finish else []))


def zip_with(left, right, f):
    return _higher("zip_with", [left, right], [f])


def transform_keys(col, f):
    return _higher("transform_keys", [col], [f])


def transform_values(col, f):
    return _higher("transform_values", [col], [f])


def map_filter(col, f):
    return _higher("map_filter", [col], [f])


def map_zip_with(col1, col2, f):
    return _higher("map_zip_with", [col1, col2], [f])


def array_sort(col, comparator=None):
    return _higher("array_sort", [col], [comparator] if comparator else [])


# ---------- texts ----------
def trim(col, trim=None):
    return _call("trim", ([] if trim is None else [_to_col(trim)]) + [_to_col(col)])


def ltrim(col, trim=None):
    return _call("ltrim", ([] if trim is None else [_to_col(trim)]) + [_to_col(col)])


def rtrim(col, trim=None):
    return _call("rtrim", ([] if trim is None else [_to_col(trim)]) + [_to_col(col)])


def concat_ws(sep, *cols):
    l = []
    for c in cols:
        l.extend(c if isinstance(c, (list, tuple)) else [c])
    return _call("concat_ws", [_lit(sep)] + [_to_col(c) for c in l])


def rlike(str, regexp):
    a, b = _to_col(str), _to_col(regexp)
    return Column(f"({a._s} RLIKE {b._s})", f"rlike({a._r}, {b._r})")


def regexp(str, regexp):
    return _call("regexp", [_to_col(str), _to_col(regexp)])


def regexp_like(str, regexp):
    return _call("regexp_like", [_to_col(str), _to_col(regexp)])


def like(str, pattern, escapeChar=None):
    l = [_to_col(c) for c in ((str, pattern) if escapeChar is None else (str, pattern, escapeChar))]
    return Column(f"({l[0]._s} LIKE {l[1]._s}{'' if escapeChar is None else ' ESCAPE ' + l[2]._s})", f"like({', '.join(c._r for c in l)})")


def ilike(str, pattern, escapeChar=None):
    l = [_to_col(c) for c in ((str, pattern) if escapeChar is None else (str, pattern, escapeChar))]
    return Column(f"({l[0]._s} ILIKE {l[1]._s}{'' if escapeChar is None else ' ESCAPE ' + l[2]._s})", f"ilike({', '.join(c._r for c in l)})")


def overlay(src, replace, pos, len=-1):
    for k, v in (("pos", pos), ("len", len)):
        if not isinstance(v, (int, str, Column)):
            raise PySparkTypeError(errorClass="NOT_COLUMN_OR_INT_OR_STR", messageParameters={"arg_name": k, "arg_type": type(v).__name__})
    return _call("overlay", [_to_col(src), _to_col(replace), _num(pos), _num(len)])


def sentences(string, language=None, country=None):
    return _call("sentences", [_to_col(string), _lit("") if language is None else _to_col(language), _lit("") if country is None else _to_col(country)])


def mask(col, upperChar=None, lowerChar=None, digitChar=None, otherChar=None):
    def one(v, d):
        return _lit(d) if v is None else _to_col(v)
    return _call("mask", [_to_col(col), one(upperChar, "X"), one(lowerChar, "x"), one(digitChar, "n"), one(otherChar, None)])


# ---------- JSON, CSV and XML ----------
def _opts(options):
    out = []
    for k, v in options.items():
        out += [_lit(k), _lit(("true" if v else "false") if isinstance(v, bool) else str(v))]
    return _call("map", out)


def _schema(schema, allowed, err):
    if isinstance(schema, Column):
        return schema
    if isinstance(schema, str):
        return _lit(schema)
    if isinstance(schema, allowed):
        from pyspark.sql.types import _ddl
        c = _lit(_ddl(schema))
        return Column(c._s, schema.json())
    raise PySparkTypeError(errorClass=err, messageParameters={"arg_name": "schema", "arg_type": type(schema).__name__})


def _with_opts(name, args, options):
    return _call(name, args if options is None else args + [_opts(options)])


def from_json(col, schema, options=None):
    return _with_opts("from_json", [_to_col(col), _schema(schema, DataType, "NOT_COLUMN_OR_DATATYPE_OR_STR")], options)


def from_csv(col, schema, options=None):
    return _with_opts("from_csv", [_to_col(col), _schema(schema, (), "NOT_COLUMN_OR_STR")], options)


def from_xml(col, schema, options=None):
    return _with_opts("from_xml", [_to_col(col), _schema(schema, StructType, "NOT_COLUMN_OR_STR_OR_STRUCT")], options)


def to_json(col, options=None):
    return _with_opts("to_json", [_to_col(col)], options)


def to_csv(col, options=None):
    return _with_opts("to_csv", [_to_col(col)], options)


def to_xml(col, options=None):
    return _with_opts("to_xml", [_to_col(col)], options)


def _of(name, arg, v, options):
    if not isinstance(v, (str, Column)):
        raise PySparkTypeError(errorClass="NOT_COLUMN_OR_STR", messageParameters={"arg_name": arg, "arg_type": type(v).__name__})
    return _with_opts(name, [_lit(v)], options)


def schema_of_json(json, options=None):
    return _of("schema_of_json", "json", json, options)


def schema_of_csv(csv, options=None):
    return _of("schema_of_csv", "csv", csv, options)


def schema_of_xml(xml, options=None):
    return _of("schema_of_xml", "xml", xml, options)


# ---------- dates and times ----------
def unix_timestamp(timestamp=None, format="yyyy-MM-dd HH:mm:ss"):
    if timestamp is None:
        return _call("unix_timestamp", [])
    return _call("unix_timestamp", [_to_col(timestamp), _lit(format)])


def _unit(name, unit, a, b):
    u = _lit(unit)
    a, b = _to_col(a), _to_col(b)
    word = unit if isinstance(unit, str) and re.fullmatch(r"\w+", unit) else u._s
    return Column(f"{name}({word}, {a._s}, {b._s})", f"{name}({u._r}, {a._r}, {b._r})")


def timestamp_diff(unit, start, end):
    return _unit("timestampdiff", unit, start, end)


def timestamp_add(unit, quantity, ts):
    return _unit("timestampadd", unit, quantity, ts)


def extract(field, source):
    f, s = _to_col(field), _to_col(source)
    if f._s[:1] == "'":
        return Column(f"extract({f._s[1:-1]} FROM {s._s})", f"extract({f._r}, {s._r})")
    return _call("date_part", [f, s], "extract")


def date_part(field, source):
    return _call("date_part", [_to_col(field), _to_col(source)])


def datepart(field, source):
    return _call("datepart", [_to_col(field), _to_col(source)])


def convert_timezone(sourceTz, targetTz, sourceTs):
    return _call("convert_timezone", ([] if sourceTz is None else [_to_col(sourceTz)]) + [_to_col(targetTz), _to_col(sourceTs)])


def window(timeColumn, windowDuration, slideDuration=None, startTime=None):
    for k, v, need in (("windowDuration", windowDuration, True), ("slideDuration", slideDuration, False), ("startTime", startTime, False)):
        if (v is None and need) or (v is not None and not isinstance(v, str)):
            raise PySparkTypeError(errorClass="NOT_STR", messageParameters={"arg_name": k, "arg_type": type(v).__name__})
    l = [windowDuration]
    if slideDuration is not None or startTime is not None:
        l.append(slideDuration or windowDuration)
    if startTime is not None:
        l.append(startTime)
    return _call("window", [_to_col(timeColumn)] + [_lit(v) for v in l])


def session_window(timeColumn, gapDuration):
    if not isinstance(gapDuration, (str, Column)):
        raise PySparkTypeError(errorClass="NOT_COLUMN_OR_STR", messageParameters={"arg_name": "gapDuration", "arg_type": type(gapDuration).__name__})
    return _call("session_window", [_to_col(timeColumn), _lit(gapDuration)])


def _zero(v):
    return _lit(0) if v is None else _to_col(v)


def make_dt_interval(days=None, hours=None, mins=None, secs=None):
    return _call("make_dt_interval", [_zero(days), _zero(hours), _zero(mins), _lit(decimal.Decimal(0)) if secs is None else _to_col(secs)])


def make_ym_interval(years=None, months=None):
    return _call("make_ym_interval", [_zero(years), _zero(months)])


def make_interval(years=None, months=None, weeks=None, days=None, hours=None, mins=None, secs=None):
    return _call("make_interval", [_zero(v) for v in (years, months, weeks, days, hours, mins)] + [_lit(decimal.Decimal(0)) if secs is None else _to_col(secs)])


def try_make_interval(years=None, months=None, weeks=None, days=None, hours=None, mins=None, secs=None):
    return _call("try_make_interval", [_zero(v) for v in (years, months, weeks, days, hours, mins)] + [_lit(decimal.Decimal(0)) if secs is None else _to_col(secs)])


# ---------- checks, hashes and secrets ----------
def assert_true(col, errMsg=None):
    if errMsg is None:
        return _call("assert_true", [_to_col(col)])
    if not isinstance(errMsg, (str, Column)):
        raise PySparkTypeError(errorClass="NOT_COLUMN_OR_STR", messageParameters={"arg_name": "errMsg", "arg_type": type(errMsg).__name__})
    return _call("assert_true", [_to_col(col), _lit(errMsg)])


def raise_error(errMsg):
    if not isinstance(errMsg, (str, Column)):
        raise PySparkTypeError(errorClass="NOT_COLUMN_OR_STR", messageParameters={"arg_name": "errMsg", "arg_type": type(errMsg).__name__})
    return _call("raise_error", [_lit(errMsg)])


def sha2(col, numBits):
    if numBits not in (0, 224, 256, 384, 512):
        raise PySparkValueError(errorClass="VALUE_NOT_ALLOWED", messageParameters={"arg_name": "numBits", "allowed_values": "[0, 224, 256, 384, 512]"})
    return _call("sha2", [_to_col(col), _lit(numBits)])


def _or(v, d):
    return _lit(d) if v is None else _to_col(v)


def aes_encrypt(input, key, mode=None, padding=None, iv=None, aad=None):
    return _call("aes_encrypt", [_to_col(input), _to_col(key), _or(mode, "GCM"), _or(padding, "DEFAULT"), _or(iv, ""), _or(aad, "")])


def aes_decrypt(input, key, mode=None, padding=None, aad=None):
    return _call("aes_decrypt", [_to_col(input), _to_col(key), _or(mode, "GCM"), _or(padding, "DEFAULT"), _or(aad, "")])


def try_aes_decrypt(input, key, mode=None, padding=None, aad=None):
    return _call("try_aes_decrypt", [_to_col(input), _to_col(key), _or(mode, "GCM"), _or(padding, "DEFAULT"), _or(aad, "")])


# ---------- functions by name ----------
def call_function(funcName, *cols):
    l = [_to_col(c) for c in cols]
    return Column(f"{'.'.join(p if re.fullmatch(r'[A-Za-z_]\w*', p) else _q(p) for p in _split(funcName))}({', '.join(c._s for c in l)})", f"CallFunction('{funcName}', {', '.join(c._r for c in l)})")


def call_udf(udfName, *cols):
    return _call(udfName if re.fullmatch(r"[A-Za-z_]\w*", udfName) else ".".join(_q(p) for p in _split(udfName)), [_to_col(c) for c in cols], udfName)


# ---------- partitioning ----------
class partitioning:
    """Ways to partition a new table."""

    @staticmethod
    def _one(name, col):
        c = _to_col(col)
        return Column(f"{name}({c._s})", f"{name}({c._r})", kind="part")

    @staticmethod
    def years(col):
        return partitioning._one("years", col)

    @staticmethod
    def months(col):
        return partitioning._one("months", col)

    @staticmethod
    def days(col):
        return partitioning._one("days", col)

    @staticmethod
    def hours(col):
        return partitioning._one("hours", col)

    @staticmethod
    def bucket(numBuckets, col):
        if not isinstance(numBuckets, (int, Column)):
            raise PySparkTypeError(errorClass="NOT_COLUMN_OR_INT", messageParameters={"arg_name": "numBuckets", "arg_type": type(numBuckets).__name__})
        c = _to_col(col)
        return Column(f"bucket({_lit(numBuckets)._s}, {c._s})", f"bucket({_lit(numBuckets)._r}, {c._r})", kind="part")


def _old(name, new, f, since="3.4"):
    def g(*a, **k):
        warnings.warn(f"Deprecated in {since}, use {new} instead.", FutureWarning, stacklevel=2)
        return f(*a, **k)
    g.__name__ = g.__qualname__ = name
    g.__signature__ = inspect.signature(f)
    return g


years = _old("years", "partitioning.years", partitioning.years, "4.0.0")
months = _old("months", "partitioning.months", partitioning.months, "4.0.0")
days = _old("days", "partitioning.days", partitioning.days, "4.0.0")
hours = _old("hours", "partitioning.hours", partitioning.hours, "4.0.0")
bucket = _old("bucket", "partitioning.bucket", partitioning.bucket, "4.0.0")
for _n, _m in (("bitwiseNOT", "bitwise_not"), ("shiftLeft", "shiftleft"), ("shiftRight", "shiftright"), ("shiftRightUnsigned", "shiftrightunsigned"), ("toDegrees", "degrees"),
               ("toRadians", "radians"), ("approxCountDistinct", "approx_count_distinct"), ("sumDistinct", "sum_distinct")):
    globals()[_n] = _old(_n, _m, globals()[_m])

__all__ = [n for n, v in list(globals().items()) if not n.startswith("_") and (inspect.isfunction(v) or n in ("partitioning", "PandasUDFType", "UserDefinedFunction"))]
del _n, _m
