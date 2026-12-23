"""Makes the two archives with Python libraries that the notebooks load when a cell imports MLflow or the Databricks SDK:
vendor/py-mlflow.zip and vendor/py-dbsdk.zip.

    python3.12 -I tools/pylibs/build.py <folder with the wheels>

The wheels come from PyPI (pip download --no-deps mlflow-skinny==3.8.1 ...). They are not changed, only made smaller: parts that cannot work
in a browser are left out, and the files are compiled, because that saves half of the time of the first import. It has to be the Python of
Pyodide (3.12), other versions write other compiled files. The licences are in vendor/LICENSES.txt.
"""
import glob
import importlib.util
import os
import re
import sys
import zipfile

HERE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WHERE = "/databricks/python3/lib/python3.12/site-packages/"
MLFLOW = ["mlflow_skinny-3.8.1", "opentelemetry_api-1.39.1", "opentelemetry_sdk-1.39.1", "opentelemetry_proto-1.39.1",
          "opentelemetry_semantic_conventions-0.60b1", "sqlparse-0.5.5", "importlib_metadata-8.5.0"]
SDK = ["databricks_sdk-0.67.0"]
# servers, databases and the flavors of libraries that no browser can run
SKIP = re.compile(r"^mlflow/(store/(db_migrations|tracking/dbmodels|model_registry/dbmodels)|server/|gateway/|sagemaker/|claude_code/|johnsnowlabs/|paddle/|spacy/|promptflow/|h2o/|onnx/"
                  r"|tensorflow/|keras/|pytorch/|transformers/|sentence_transformers/|llama_index/|dspy/|crewai/|autogen/|ag2/|smolagents/|pydantic_ai/|semantic_kernel/|haystack/|agno/|strands/"
                  r"|catboost/|pmdarima/|diviner/|R/|recipes/|assistant/)|/tests?/|_pb2_grpc\.py$")
DROP = (".pyi", ".proto", ".h", ".html", ".md", "RECORD", "WHEEL", ".sh", ".css", ".js", "Dockerfile")
# without the texts for help(): only where nobody looks them up
QUIET = ("google/", "opentelemetry/", "sqlparse/", "importlib_metadata/", "mlflow/protos/", "databricks/sdk/service/")
GOOGLE = {
    "google/auth/__init__.py": '''"""Stand-in for google-auth: this practice copy cannot sign in to Google Cloud."""


class _No:
    def __init__(self, *args, **kwargs):
        raise RuntimeError("Signing in to Google Cloud is not possible here.")


def default(*args, **kwargs):
    _No()
''',
    "google/auth/impersonated_credentials.py": "from google.auth import _No\n\n\nclass Credentials(_No):\n    pass\n\n\nclass IDTokenCredentials(_No):\n    pass\n",
    "google/auth/transport/__init__.py": "",
    "google/auth/transport/requests.py": "from google.auth import _No\n\n\nclass Request(_No):\n    pass\n",
    "google/oauth2/__init__.py": "",
    "google/oauth2/service_account.py": "from google.auth import _No\n\n\nclass Credentials(_No):\n    pass\n\n\nclass IDTokenCredentials(_No):\n    pass\n",
}


def compiled(name, text):
    code = compile(text, WHERE + name, "exec", dont_inherit=True, optimize=2 if name.startswith(QUIET) else 0)
    import marshal
    # flags 1: the compiled file is never compared with a source
    return importlib.util.MAGIC_NUMBER + (1).to_bytes(4, "little") + importlib.util.source_hash(text) + marshal.dumps(code)


def build(out, wheels, folder, more=None):
    files = {}
    for w in wheels:
        with zipfile.ZipFile(glob.glob(os.path.join(folder, w + "-*.whl"))[0]) as z:
            for n in z.namelist():
                # databricks/ must stay a namespace package, because py/databricks belongs to it too
                if not (n.endswith("/") or n.endswith(DROP) or SKIP.search(n) or n == "databricks/__init__.py"):
                    files[n] = z.read(n)
    files.update({n: t.encode() for n, t in (more or {}).items()})
    path = os.path.join(HERE, "vendor", out)
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for n in sorted(files):
            d = files[n]
            if n.endswith(".py"):
                n, d = n + "c", compiled(n, d)
            i = zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0))
            i.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(i, d)
    print(out, len(files), "files,", os.path.getsize(path), "bytes")


if __name__ == "__main__":
    assert sys.version_info[:2] == (3, 12), "This needs Python 3.12."
    build("py-mlflow.zip", MLFLOW, sys.argv[1])
    build("py-dbsdk.zip", SDK, sys.argv[1], GOOGLE)
