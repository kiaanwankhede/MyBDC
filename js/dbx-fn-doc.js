/* Short descriptions of the SQL functions: for the suggestions of the code editor, for DESCRIBE FUNCTION and for Genie Code.
   One line per function: name | arguments | what it does. Square brackets mark arguments that can be left out. */
'use strict';
const DXDOC = (() => {
  const SRC = `
abs|expr|Absolute value of a number
acos|expr|Inverse cosine in radians
acosh|expr|Inverse hyperbolic cosine
add_months|startDate, numMonths|Date that lies a number of months later
aggregate|array, start, (acc, x) -> merge [, acc -> finish]|Combines the elements of an array to one value
array|expr [, ...]|Array with the given elements
array_append|array, elem|Adds an element at the end of an array
array_compact|array|Array without its NULL elements
array_contains|array, value|True if the array holds the value
array_distinct|array|Array without duplicates
array_except|array1, array2|Elements of the first array that are not in the second one
array_insert|array, index, elem|Puts an element at a position of an array, counted from 1
array_intersect|array1, array2|Elements that both arrays have
array_join|array, delimiter [, nullReplacement]|Text of all elements with a delimiter between them
array_max|array|Largest element of an array
array_min|array|Smallest element of an array
array_position|array, elem|Position of the first match, counted from 1; 0 if there is none
array_prepend|array, elem|Adds an element at the start of an array
array_remove|array, elem|Array without all elements that equal the value
array_repeat|elem, count|Array that holds a value several times
array_size|array|Number of elements of an array
array_sort|array [, (a, b) -> order]|Sorts an array; NULL elements come last
array_union|array1, array2|Elements of both arrays without duplicates
arrays_overlap|array1, array2|True if both arrays share an element
arrays_zip|array1 [, ...]|Array of structs: the n-th struct holds the n-th elements
ascii|str|Code of the first character
asin|expr|Inverse sine in radians
asinh|expr|Inverse hyperbolic sine
assert_true|condition [, message]|Stops the statement with an error if the condition is not true
atan|expr|Inverse tangent in radians
atan2|exprY, exprX|Angle between the x-axis and a point, in radians
atanh|expr|Inverse hyperbolic tangent
base64|expr|Text in Base64 of binary data
bigint|expr|Converts a value to BIGINT
bin|expr|Binary digits of a whole number, as text
binary|expr|Converts a value to BINARY
bit_count|expr|Number of bits that are set
bit_get|expr, pos|Bit at a position, counted from the right
bit_length|expr|Length of text or binary data in bits
boolean|expr|Converts a value to BOOLEAN
bround|expr [, targetScale]|Rounds half to the nearest even digit
btrim|str [, trimStr]|Text without the given characters at both ends
cardinality|expr|Number of elements of an array or a map
cbrt|expr|Cube root
ceil|expr [, targetScale]|Rounds up to the next whole number
ceiling|expr [, targetScale]|Rounds up to the next whole number
char|expr|Character with a code
char_length|expr|Number of characters
character_length|expr|Number of characters
charindex|substr, str [, pos]|Position of a text in another text, counted from 1
chr|expr|Character with a code
coalesce|expr1, expr2 [, ...]|First value that is not NULL
collate|expr, collation|Text that is compared with the rules of a collation
collation|expr|Name of the collation of a text
concat|expr1, expr2 [, ...]|Joins texts or arrays
concat_ws|sep [, expr ...]|Joins texts with a separator; NULL values are left out
contains|expr, subExpr|True if a text holds another text
conv|num, fromBase, toBase|Number in another number system
convert_timezone|[sourceTz,] targetTz, sourceTs|Timestamp in another time zone
cos|expr|Cosine of an angle in radians
cosh|expr|Hyperbolic cosine
cot|expr|Cotangent of an angle in radians
crc32|expr|Checksum CRC-32
csc|expr|Cosecant of an angle in radians
curdate||Date of today
current_catalog||Catalog that is used if a name has none
current_database||Schema that is used if a name has none
current_date||Date of today
current_metastore||Identifier of the metastore
current_recipient|property|Property of the recipient that reads a shared view
current_schema||Schema that is used if a name has none
current_time|[precision]|Time of day now
current_timestamp||Date and time of the start of the statement
current_timezone||Time zone of the session
current_user||User who runs the statement
current_version||Version of the SQL warehouse
date|expr|Converts a value to DATE
date_add|startDate, numDays|Date that lies a number of days later
date_diff|[unit,] start, end|Difference between two dates or timestamps
date_format|expr, fmt|Date or timestamp as text in a pattern, for example 'yyyy-MM'
date_from_unix_date|days|Date for a number of days since 1970-01-01
date_part|field, expr|Part of a date, a timestamp or an interval
date_sub|startDate, numDays|Date that lies a number of days earlier
date_trunc|unit, expr|Timestamp cut to a unit, for example 'MONTH'
dateadd|[unit, value,] expr|Adds a number of units to a date or timestamp
datediff|[unit,] endDate, startDate|Number of days or units between two dates
datepart|field, expr|Part of a date, a timestamp or an interval
day|expr|Day of the month
dayname|expr|Short name of the weekday, for example Mon
dayofmonth|expr|Day of the month
dayofweek|expr|Day of the week, 1 is Sunday
dayofyear|expr|Day of the year
decimal|expr|Converts a value to DECIMAL
decode|expr, key1, value1 [, ...] [, default]|Value for the first key that fits
degrees|expr|Angle in degrees
double|expr|Converts a value to DOUBLE
e||Euler's number
element_at|arrayOrMap, indexOrKey|Element of an array at a position from 1, or value of a map
encode|expr, charSet|Binary data of a text in a character set
endswith|expr, endExpr|True if a text ends with another text
equal_null|expr1, expr2|Compares two values; two NULL values are equal
exists|array, x -> condition|True if the condition is true for one element
exp|expr|e to the power of a number
expm1|expr|e to the power of a number, minus 1
extract|field FROM source|Part of a date, a timestamp or an interval
factorial|expr|Factorial of a whole number up to 20
filter|array, x -> condition|Elements of an array that meet a condition
find_in_set|searchExpr, list|Position of a text in a list with commas
flatten|arrayOfArrays|One array from an array of arrays
float|expr|Converts a value to FLOAT
floor|expr [, targetScale]|Rounds down to the next whole number
forall|array, x -> condition|True if the condition is true for all elements
format_number|expr, scale|Number as text with separators and a number of digits
format_string|format [, obj ...]|Fills values into a printf pattern
from_csv|csvStr, schema [, options]|Struct from a line of CSV
from_json|jsonStr, schema [, options]|Struct, map or array from JSON text
from_unixtime|unixTime [, fmt]|Text of a time in seconds since 1970
from_utc_timestamp|expr, timeZone|Moves a UTC time to a time zone
get|array, index|Element of an array, counted from 0; NULL outside
get_json_object|jsonStr, path|Value in JSON text at a path like $.a.b
getbit|expr, pos|Bit at a position, counted from the right
getdate||Date and time of the start of the statement
greatest|expr1, expr2 [, ...]|Largest of several values
hash|expr [, ...]|Hash number of the values
hex|expr|Hexadecimal digits
hour|expr|Hour of a timestamp
hypot|expr1, expr2|Square root of the sum of the squares
if|condition, thenExpr, elseExpr|One of two values, depending on a condition
iff|condition, thenExpr, elseExpr|One of two values, depending on a condition
ifnull|expr1, expr2|Second value if the first one is NULL
initcap|expr|First letter of every word in upper case
input_file_name||Name of the file that is read
instr|str, substr|Position of a text in another text, counted from 1
int|expr|Converts a value to INT
integer|expr|Converts a value to INT
is_account_group_member|group|True if the user belongs to an account group
is_member|group|True if the user belongs to a group of the workspace
is_variant_null|expr|True if a VARIANT holds the JSON value null
isnan|expr|True if a number is NaN
isnotnull|expr|True if a value is not NULL
isnull|expr|True if a value is NULL
json_array_length|jsonStr|Number of elements of a JSON array
json_object_keys|jsonStr|Names of the outer fields of a JSON object
last_day|expr|Last day of the month
lcase|expr|Text in lower case
least|expr1, expr2 [, ...]|Smallest of several values
left|str, len|First characters of a text
len|expr|Number of characters
length|expr|Number of characters or bytes
levenshtein|str1, str2 [, maxDistance]|Number of edits between two texts
ln|expr|Natural logarithm
localtime|[precision]|Time of day now, without a time zone
localtimestamp||Date and time now, without a time zone
locate|substr, str [, pos]|Position of a text in another text, counted from 1
log|[base,] expr|Logarithm; the natural one if there is no base
log10|expr|Logarithm with base 10
log1p|expr|Natural logarithm of 1 plus a number
log2|expr|Logarithm with base 2
lower|expr|Text in lower case
lpad|expr, len [, pad]|Fills a text on the left up to a length
ltrim|[trimStr,] str|Text without spaces or characters at the start
make_date|year, month, day|Date from its parts
make_dt_interval|[days [, hours [, mins [, secs]]]]|Interval of days, hours, minutes and seconds
make_interval|[years, months, weeks, days, hours, mins, secs]|Interval from its parts
make_time|hour, minute, second|Time of day from its parts
make_timestamp|year, month, day, hour, min, sec [, timezone]|Timestamp from its parts
make_timestamp_ltz|year, month, day, hour, min, sec [, timezone]|Timestamp with the local time zone from its parts
make_timestamp_ntz|year, month, day, hour, min, sec|Timestamp without a time zone from its parts
make_ym_interval|[years [, months]]|Interval of years and months
map|key1, value1 [, ...]|Map with the given keys and values
map_concat|map1, map2 [, ...]|Joins maps
map_contains_key|map, key|True if a map has the key
map_entries|map|Array of all entries of a map
map_filter|map, (k, v) -> condition|Entries of a map that meet a condition
map_from_arrays|keys, values|Map from an array of keys and an array of values
map_from_entries|arrayOfStructs|Map from an array of entries
map_keys|map|Keys of a map
map_values|map|Values of a map
map_zip_with|map1, map2, (k, v1, v2) -> expr|Joins two maps with a function
mask|str [, upperChar [, lowerChar [, digitChar [, otherChar]]]]|Replaces letters and digits of a text
md5|expr|Checksum MD5 as hexadecimal text
minute|expr|Minute of a timestamp
mod|dividend, divisor|Rest of a division
monotonically_increasing_id||Number that grows from row to row
month|expr|Month of a date
monthname|expr|Short name of the month, for example Jan
months_between|expr1, expr2 [, roundOff]|Number of months between two dates
named_struct|name1, val1 [, ...]|Struct with named fields
nanvl|expr1, expr2|Second value if the first one is NaN
negative|expr|Number with the opposite sign
next_day|expr, dayOfWeek|Next date with a weekday, for example 'MON'
now||Date and time of the start of the statement
nullif|expr1, expr2|NULL if both values are equal, else the first one
nullifzero|expr|NULL if a number is 0
nvl|expr1, expr2|Second value if the first one is NULL
nvl2|expr1, expr2, expr3|Second value if the first one is not NULL, else the third one
octet_length|expr|Length in bytes
overlay|input PLACING replace FROM pos [FOR len]|Replaces a part of a text
parse_json|jsonStr|VARIANT from JSON text
parse_timestamp|expr [, format ...]|Timestamp from text with one of several patterns
parse_url|url, part [, key]|Part of a URL, for example 'HOST'
pi||The number pi
pmod|dividend, divisor|Rest of a division, never negative
position|substr IN str|Position of a text in another text, counted from 1
positive|expr|The number itself
pow|expr1, expr2|First number to the power of the second one
power|expr1, expr2|First number to the power of the second one
printf|format [, obj ...]|Fills values into a printf pattern
quarter|expr|Quarter of a date
radians|expr|Angle in radians
raise_error|message|Stops the statement with an error
rand|[seed]|Random number from 0 to 1
randn|[seed]|Random number of the normal distribution
random|[seed]|Random number from 0 to 1
randstr|length [, seed]|Random text with a length
reduce|array, start, (acc, x) -> merge [, acc -> finish]|Combines the elements of an array to one value
regexp|str, regex|True if a text fits a regular expression
regexp_count|str, regexp|Number of matches of a regular expression
regexp_extract|str, regexp [, idx]|Part of a text that fits a group of a regular expression
regexp_extract_all|str, regexp [, idx]|All parts of a text that fit a regular expression
regexp_instr|str, regexp|Position of the first match, counted from 1
regexp_like|str, regex|True if a text fits a regular expression
regexp_replace|str, regexp, rep [, position]|Replaces all matches of a regular expression
regexp_substr|str, regexp|First match of a regular expression
repeat|expr, n|Text several times in a row
replace|str, search [, replace]|Replaces all occurrences of a text
reverse|expr|Text or array backwards
right|str, len|Last characters of a text
rint|expr|Nearest whole number as DOUBLE
rlike|str, regex|True if a text fits a regular expression
round|expr [, targetScale]|Rounds half away from zero
rpad|expr, len [, pad]|Fills a text on the right up to a length
rtrim|[trimStr,] str|Text without spaces or characters at the end
schema_of_json|jsonStr|Schema of JSON text as a type
schema_of_variant|variant|Schema of a VARIANT as a type
search_substring|col [, ...], pattern|True if a column holds a text, without looking at the case
search_word|col [, ...], word|True if a column holds a whole word
sec|expr|Secant of an angle in radians
second|expr|Second of a timestamp
secret|scope, key|Value of a secret
sentences|str [, lang, country]|Array of sentences, each one an array of words
sequence|start, stop [, step]|Array of numbers, dates or timestamps in steps
session_user||User or role that runs the statement
sha|expr|Checksum SHA-1 as hexadecimal text
sha1|expr|Checksum SHA-1 as hexadecimal text
sha2|expr, bitLength|Checksum of the SHA-2 family, for example 256
shiftleft|expr, n|Moves the bits to the left
shiftright|expr, n|Moves the bits to the right and keeps the sign
shiftrightunsigned|expr, n|Moves the bits to the right and fills with 0
shuffle|array|Array in random order
sign|expr|-1, 0 or 1, depending on the sign
signum|expr|-1, 0 or 1, depending on the sign
sin|expr|Sine of an angle in radians
sinh|expr|Hyperbolic sine
size|expr|Number of elements of an array or a map
slice|array, start, length|Part of an array
smallint|expr|Converts a value to SMALLINT
sort_array|array [, ascending]|Sorts an array
soundex|expr|Code of how a word sounds
space|n|Text of a number of spaces
spark_partition_id||Number of the partition
split|str, regex [, limit]|Array of the parts of a text
split_part|str, delim, partNum|One part of a text, counted from 1
sqrt|expr|Square root
st_astext|geo|Point or shape as WKT text
st_aswkt|geo|Point or shape as WKT text
st_distancesphere|geo1, geo2|Distance on a sphere in metres
st_distancespheroid|geo1, geo2|Distance on the ellipsoid of the earth in metres
st_point|x, y [, srid]|Point with a longitude and a latitude
st_x|point|Longitude of a point
st_y|point|Latitude of a point
startswith|expr, startExpr|True if a text starts with another text
str_to_map|expr [, pairDelim [, keyValueDelim]]|Map from text like a:1,b:2
string|expr|Converts a value to STRING
struct|expr1 [, ...]|Struct with the given values
substr|expr, pos [, len]|Part of a text, counted from 1
substring|expr, pos [, len]|Part of a text, counted from 1
substring_index|expr, delim, count|Text before a delimiter
tan|expr|Tangent of an angle in radians
tanh|expr|Hyperbolic tangent
time_bucket|bucketWidth, ts [, origin]|Start of the interval that a timestamp belongs to
timediff|unit, start, end|Difference between two timestamps in a unit
timestamp|expr|Converts a value to TIMESTAMP
timestamp_micros|expr|Timestamp for microseconds since 1970
timestamp_millis|expr|Timestamp for milliseconds since 1970
timestamp_seconds|expr|Timestamp for seconds since 1970
timestampadd|unit, value, expr|Adds a number of units to a timestamp
timestampdiff|unit, start, end|Difference between two timestamps in a unit
tinyint|expr|Converts a value to TINYINT
to_binary|expr [, fmt]|Binary data from hex, utf-8 or base64 text
to_char|expr, fmt|Number, date or binary value as text in a pattern
to_csv|struct [, options]|Line of CSV from a struct
to_date|expr [, fmt]|Date from text in a pattern
to_json|expr [, options]|JSON text from a struct, a map or an array
to_number|expr, fmt|Number from text in a pattern
to_time|expr [, fmt]|Time of day from text
to_timestamp|expr [, fmt]|Timestamp from text in a pattern
to_timestamp_ltz|expr [, fmt]|Timestamp with the local time zone from text
to_timestamp_ntz|expr [, fmt]|Timestamp without a time zone from text
to_unix_timestamp|expr [, fmt]|Seconds since 1970
to_utc_timestamp|expr, timeZone|Moves a time of a time zone to UTC
to_varchar|expr, fmt|Number, date or binary value as text in a pattern
to_variant_object|expr|VARIANT from a struct, a map or an array
transform|array, x -> expr|Changes every element of an array
transform_keys|map, (k, v) -> expr|Changes the keys of a map
transform_values|map, (k, v) -> expr|Changes the values of a map
translate|expr, from, to|Replaces single characters
trim|[BOTH &vert; LEADING &vert; TRAILING] [trimStr FROM] str|Text without spaces or characters at the ends
trunc|expr, unit|Date cut to a unit, for example 'YEAR'
try_add|expr1, expr2|Sum; NULL if the number is too large
try_divide|dividend, divisor|Division; NULL if the divisor is 0
try_element_at|arrayOrMap, indexOrKey|Element of an array or a map; NULL if there is none
try_make_interval|[years, months, weeks, days, hours, mins, secs]|Interval from its parts; NULL if that is not possible
try_make_timestamp|year, month, day, hour, min, sec|Timestamp from its parts; NULL if that is not possible
try_mod|dividend, divisor|Rest of a division; NULL if the divisor is 0
try_multiply|expr1, expr2|Product; NULL if the number is too large
try_parse_json|jsonStr|VARIANT from JSON text; NULL if the text is not JSON
try_parse_timestamp|expr [, format ...]|Timestamp from text; NULL if no pattern fits
try_secret|scope, key|Value of a secret; NULL if it cannot be read
try_subtract|expr1, expr2|Difference; NULL if the number is too large
try_to_binary|expr [, fmt]|Binary data from text; NULL if that is not possible
try_to_date|expr [, fmt]|Date from text; NULL if that is not possible
try_to_number|expr, fmt|Number from text; NULL if that is not possible
try_to_time|expr [, fmt]|Time of day from text; NULL if that is not possible
try_to_timestamp|expr [, fmt]|Timestamp from text; NULL if that is not possible
try_url_decode|str|Decoded URL text; NULL if that is not possible
try_variant_get|variant, path, type|Value in a VARIANT; NULL if the type does not fit
try_variant_insert|variant, path, value|Adds a field to a VARIANT; NULL if that is not possible
try_variant_set|variant, path, value|Sets a field of a VARIANT; NULL if that is not possible
typeof|expr|Name of the data type
ucase|expr|Text in upper case
unbase64|expr|Binary data from Base64 text
unhex|expr|Binary data from hexadecimal digits
uniform|expr1, expr2 [, seed]|Random number between two numbers
unix_date|expr|Days since 1970-01-01
unix_micros|expr|Microseconds since 1970
unix_millis|expr|Milliseconds since 1970
unix_seconds|expr|Seconds since 1970
unix_timestamp|[expr [, fmt]]|Seconds since 1970; without arguments the time now
upper|expr|Text in upper case
url_decode|str|Decoded text of a URL
url_encode|str|Text that can stand in a URL
user||User who runs the statement
uuid||Random identifier
variant|expr|Converts a value to VARIANT
variant_delete|variant, path|Removes a field of a VARIANT
variant_get|variant, path, type|Value in a VARIANT at a path, as a type
variant_insert|variant, path, value|Adds a field to a VARIANT
variant_set|variant, path, value|Sets a field of a VARIANT
vector_cosine_similarity|vector1, vector2|Cosine of the angle between two vectors
vector_inner_product|vector1, vector2|Inner product of two vectors
vector_l2_distance|vector1, vector2|Euclidean distance of two vectors
vector_norm|vector [, degree]|Length of a vector
vector_normalize|vector [, degree]|Vector with the length 1
version||Version of Apache Spark
week|expr|Week of the year
weekday|expr|Day of the week, 0 is Monday
weekofyear|expr|Week of the year
width_bucket|expr, minExpr, maxExpr, numBuckets|Number of the bucket that a value belongs to
xxhash64|expr [, ...]|64-bit hash number of the values
year|expr|Year of a date
zeroifnull|expr|0 if a number is NULL
zip_with|array1, array2, (x, y) -> expr|Joins two arrays with a function
@
any|condition|True if the condition is true in one row
any_value|expr|Some value of the group
approx_count_distinct|expr|About how many different values there are
approx_percentile|expr, percentage [, accuracy]|Percentile, close to the exact one
approx_top_k|expr [, k]|The most frequent values with their counts
array_agg|expr|Array of all values
avg|expr|Average
bit_and|expr|Bits that are set in all rows
bit_or|expr|Bits that are set in one row or more
bit_xor|expr|Exclusive or of the bits of all rows
bool_and|condition|True if the condition is true in all rows
bool_or|condition|True if the condition is true in one row
collect_list|expr|Array of all values
collect_set|expr|Array of all different values
corr|expr1, expr2|Correlation of two columns, from -1 to 1
count|* or expr|Number of rows, or of values that are not NULL
count_if|condition|Number of rows that meet a condition
covar_pop|expr1, expr2|Covariance of the population
covar_samp|expr1, expr2|Covariance of a sample
every|condition|True if the condition is true in all rows
first|expr [, ignoreNull]|First value of the group
first_value|expr [, ignoreNull]|First value of the group or window
histogram_numeric|expr, numBins|Histogram with a number of bins
kurtosis|expr|Kurtosis: weight of the tails
last|expr [, ignoreNull]|Last value of the group
last_value|expr [, ignoreNull]|Last value of the group or window
listagg|expr [, delimiter]|Text of all values with a delimiter between them
max|expr|Largest value
max_by|expr, maxExpr|Value of the row with the largest second value
mean|expr|Average
measure|measureColumn|Value of a measure of a metric view
median|expr|Value in the middle
min|expr|Smallest value
min_by|expr, minExpr|Value of the row with the smallest second value
mode|expr|Most frequent value
percentile|expr, percentage [, frequency]|Exact percentile
percentile_approx|expr, percentage [, accuracy]|Percentile, close to the exact one
percentile_cont|percentage) WITHIN GROUP (ORDER BY expr|Percentile with values between two rows
percentile_disc|percentage) WITHIN GROUP (ORDER BY expr|Percentile that is one of the values
regr_avgx|yExpr, xExpr|Average of x where both values exist
regr_avgy|yExpr, xExpr|Average of y where both values exist
regr_count|yExpr, xExpr|Number of rows where both values exist
regr_intercept|yExpr, xExpr|Where the regression line meets the y-axis
regr_r2|yExpr, xExpr|How well the regression line fits, from 0 to 1
regr_slope|yExpr, xExpr|Slope of the regression line
regr_sxx|yExpr, xExpr|Sum of the squares of x
regr_sxy|yExpr, xExpr|Sum of the products of x and y
regr_syy|yExpr, xExpr|Sum of the squares of y
schema_of_json_agg|jsonStr|Schema that fits all JSON texts
skewness|expr|Skewness: how uneven the distribution is
some|condition|True if the condition is true in one row
std|expr|Standard deviation of a sample
stddev|expr|Standard deviation of a sample
stddev_pop|expr|Standard deviation of the population
stddev_samp|expr|Standard deviation of a sample
string_agg|expr [, delimiter]|Text of all values with a delimiter between them
sum|expr|Sum
try_avg|expr|Average; NULL if a number gets too large
try_sum|expr|Sum; NULL if the number gets too large
var_pop|expr|Variance of the population
var_samp|expr|Variance of a sample
variance|expr|Variance of a sample
vector_avg|vector|Average of vectors
vector_sum|vector|Sum of vectors
@
cume_dist||Share of the rows up to this one
dense_rank||Rank without gaps after equal values
lag|expr [, offset [, default]]|Value of an earlier row
lead|expr [, offset [, default]]|Value of a later row
nth_value|expr, offset|Value of the n-th row of the window
ntile|n|Number of the part if the rows are split into n parts
percent_rank||Rank as a number from 0 to 1
rank||Rank with gaps after equal values
row_number||Number of the row in the window
@
explode|arrayOrMap|One row per element
explode_outer|arrayOrMap|One row per element, or a row with NULL
inline|arrayOfStructs|One row per struct, one column per field
inline_outer|arrayOfStructs|One row per struct, or a row with NULL
posexplode|arrayOrMap|One row per element with its position
posexplode_outer|arrayOrMap|One row per element with its position, or a row with NULL
json_tuple|jsonStr, path1 [, ...]|Several fields of a JSON object as columns
stack|numRows, expr1 [, ...]|Spreads values over a number of rows
range|[start,] end [, step]|Rows with numbers from a start to an end
read_files|path [, option => value ...]|Rows of the files at a path
table_changes|table, start [, end]|Changed rows of a table with change data feed
variant_explode|variant|One row per element of a VARIANT
variant_explode_outer|variant|One row per element of a VARIANT, or a row with NULL
@
ai_analyze_sentiment|content|Mood of a text: positive, negative, neutral or mixed
ai_classify|content, labels|The label that fits a text best
ai_extract|content, labels|Finds values such as names or places in a text
ai_fix_grammar|content|Text with corrected grammar
ai_forecast|observed => TABLE(...), horizon => date, time_col => name, value_col => name|Forecast of a time series
ai_gen|prompt|Answer of a language model
ai_mask|content, labels|Text with hidden values, for example names
ai_parse_document|content [, map('pageRange', '1-3')]|Text, tables and pictures of a document (PDF, Word, PowerPoint or a scan) as VARIANT
ai_query|endpoint, request [, returnType, failOnError, modelParameters, responseFormat, files]|Answer of a model serving endpoint
ai_similarity|expr1, expr2|How close two texts are, up to 1
ai_summarize|content [, max_words]|Short version of a text
ai_translate|content, to_lang|Text in another language
vector_search|index => name, query_text => text [, num_results => n]|Rows of an AI Search index that fit a question
list_secrets|[scope]|Scopes and keys of the workspace secrets that you can see
`;
  const KIND = ['', 'aggregate', 'window', 'table', 'ai']; const D = {}; let k = 0;
  SRC.trim().split('\n').forEach(l => { if (l === '@') { k++; return; } const [n, a, d] = l.split('|'); D[n] = { n, a: a.replace(/&vert;/g, '|'), d, k: KIND[k] }; });
  return D;
})();
DXF.DOC = DXDOC;
