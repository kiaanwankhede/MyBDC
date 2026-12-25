/* The Python session of a notebook: a web worker with Pyodide (Python for the browser, loaded from jsdelivr when the first Python cell runs).
   All data stays with the page: the package py/pyspark asks the page for everything, and Python waits for the answer.
   A question is a request that the service worker sw.js hands to the page. Printed text and pictures go to the page as messages.
   Files under /Volumes and /Workspace are those of the page: a small file system passes on every access. */
'use strict';
/* global importScripts, loadPyodide */
const FILES = ['_wks.py', '_mybdc.py', '_dbg.py', '_proc.py', '_tty.py', '_tune.py', '_mlf.py', '_srv.py', '_automl.py', 'automl_forecast.py', 'psutil.py', 'IPython/__init__.py', 'IPython/display.py', ...['__init__', 'display', 'display_functions', 'getipython', 'interactiveshell', 'magic', 'pylabtools'].map(n => `IPython/core/${n}.py`), 'mpl/fontlist.json', 'databricks/connect/__init__.py', 'databricks/secrets.py', 'dbruntime/__init__.py', 'dbruntime/databricks_repl_context.py', 'dbruntime/dbutils.py', 'dbruntime/display.py', 'dbruntime/mpl.py', 'delta/__init__.py', 'delta/tables.py',
  'pyspark/__init__.py', 'pyspark/_eval.py', 'pyspark/_rt.py', 'pyspark/dbutils.py', 'pyspark/errors.py', 'pyspark/ml/__init__.py', 'pyspark/ml/linalg.py', 'pyspark/ml/param/__init__.py', 'pyspark/pandas/__init__.py', 'pyspark/rdd.py',
  ...['__init__', '_pandas', 'functions', 'observation', 'types', 'udtf', 'window'].map(n => `pyspark/sql/${n}.py`),
  ...['__init__', 'catalog', 'column', 'dataframe', 'group', 'merge', 'readwriter', 'session', 'streaming', 'udf'].map(n => `pyspark/sql/connect/${n}.py`),
  ...['feature_engineering/__init__', 'feature_engineering/_client', 'feature_engineering/_entities', 'feature_engineering/_rest', 'feature_engineering/_spec', 'feature_store/__init__', 'feature_store/mlflow_model', 'ml_features/__init__', 'ml_features/entities/__init__', 'ml_features/entities/online_store'].map(n => `fe/databricks/${n}.py`), 'fe/databricks_feature_engineering-0.13.0.1.dist-info/METADATA',
  ...['databricks/agents/__init__', 'databricks/agents/deployments', 'databricks/agents/evals/__init__', 'databricks/agents/evals/judges', 'databricks/agents/telemetry', 'databricks/rag_eval/__init__', 'databricks/rag_eval/context', 'databricks/rag_eval/env_vars', 'databricks/rag_eval/evaluation/__init__', 'databricks/rag_eval/evaluation/custom_metrics', 'databricks/rag_eval/evaluation/metrics', 'litellm/__init__'].map(n => `ag/${n}.py`), ...['databricks_mcp/__init__', 'databricks_openai/__init__', 'databricks_openai/mcp_server_toolkit', 'databricks_openai/utils/__init__', 'databricks_openai/utils/clients', 'databricks_openai/vector_search_retriever_tool', 'unitycatalog/ai/core/__init__', 'unitycatalog/ai/core/base', 'unitycatalog/ai/core/databricks', 'unitycatalog/ai/openai/__init__', 'unitycatalog/ai/openai/toolkit'].map(n => `ao/${n}.py`),
  ...['ai_search/__init__', 'ai_search/client', 'ai_search/exceptions', 'ai_search/index', 'ai_search/reranker', 'ai_search/utils', 'vector_search/__init__', 'vector_search/client', 'vector_search/index', 'vector_search/reranker'].map(n => `vs/databricks/${n}.py`), ...['__init__', '_calls', 'auth', 'exceptions', 'utils/__init__', 'utils/csn_generator'].map(n => `bdc/bdc_connect_sdk/${n}.py`)];
/* packages that MyBDC has as a stand-in: their files are there from the start, and Python finds them when the base environment has them or after %pip install */
// packages that come with the app in one version, because their calls go to the page
const FIXED = { mlflow: '3.8.1', 'mlflow-skinny': '3.8.1', 'mlflow-tracing': '3.8.1', 'databricks-sdk': '0.67.0' };
const OWN = { 'databricks-feature-engineering': ['/mybdc/fe', '0.13.0.1'], 'databricks-feature-lookup': ['/mybdc/fe', '1.9.3'], 'databricks-agents': ['/mybdc/ag', '1.9.1'], litellm: ['/mybdc/ag', '1.75.9'], 'databricks-openai': ['/mybdc/ao', '0.19.0'], 'databricks-mcp': ['/mybdc/ao', '0.9.2'], 'unitycatalog-ai': ['/mybdc/ao', '0.8.0'], 'unitycatalog-openai': ['/mybdc/ao', '0.8.0'], 'databricks-ai-search': ['/mybdc/vs', '0.85'], 'databricks-vectorsearch': ['/mybdc/vs', '0.82'], 'sap-bdc-connect-sdk': ['/mybdc/bdc', '1.1.21'] };
const WITH = { 'databricks-openai': ['databricks-ai-search', 'databricks-mcp', 'unitycatalog-ai', 'unitycatalog-openai'], 'databricks-agents': ['litellm'] };
/* Libraries of the standard base environment, version 5: name of the import, then the package of Pyodide or, with "pip:", the wheel from PyPI. Everything else needs %pip install, as in the real product. */
const LIBS = { numpy: 'numpy', pandas: 'pandas', scipy: 'scipy', sklearn: 'scikit-learn', matplotlib: 'matplotlib', mpl_toolkits: 'matplotlib', pylab: 'matplotlib', PIL: 'pillow', pyarrow: 'pyarrow', joblib: 'joblib', threadpoolctl: 'threadpoolctl', requests: 'requests', urllib3: 'urllib3', certifi: 'certifi', charset_normalizer: 'charset-normalizer', idna: 'idna',
  yaml: 'pyyaml', jinja2: 'jinja2', markupsafe: 'markupsafe', dateutil: 'python-dateutil', pytz: 'pytz', six: 'six', bs4: 'beautifulsoup4', soupsieve: 'soupsieve', regex: 'regex', tqdm: 'tqdm', packaging: 'packaging', click: 'click', attr: 'attrs', attrs: 'attrs', jsonschema: 'jsonschema', pydantic: 'pydantic', pydantic_core: 'pydantic-core', cloudpickle: 'cloudpickle', cachetools: 'cachetools',
  cryptography: 'cryptography', google: 'protobuf', orjson: 'orjson', zstandard: 'zstandard', mmh3: 'mmh3', patsy: 'patsy', pygments: 'pygments', rich: 'rich', typing_extensions: 'typing-extensions', wrapt: 'wrapt', decorator: 'decorator', fsspec: 'fsspec', httpx: 'httpx', anyio: 'anyio', sqlite3: 'sqlite3', ssl: 'ssl', lzma: 'lzma', setuptools: 'setuptools', pkg_resources: 'setuptools', tiktoken: 'tiktoken', openai: 'openai', pytest: 'pytest', cycler: 'cycler', kiwisolver: 'kiwisolver', pyparsing: 'pyparsing', bleach: 'bleach', multidict: 'multidict', yarl: 'yarl', aiohttp: 'aiohttp', sortedcontainers: 'sortedcontainers', strictyaml: 'strictyaml', unittest: '', distutils: 'setuptools',
  seaborn: 'pip:seaborn==0.13.2', plotly: 'pip:plotly==5.24.1', tenacity: 'pip:tenacity==9.0.0',  dotenv: 'pip:python-dotenv==1.2.1', chardet: 'pip:chardet==4.0.0', mlflow: 'zip:mlflow', opentelemetry: 'zip:mlflow', sqlparse: 'zip:mlflow', importlib_metadata: 'zip:mlflow', databricks: 'zip:dbsdk' };
/* what the base environment for machine learning has on top, as far as Pyodide offers it */
const ML = { xgboost: 'xgboost', lightgbm: 'lightgbm', statsmodels: 'statsmodels', skimage: 'scikit-image', nltk: 'nltk', networkx: 'networkx', sympy: 'sympy', pywt: 'pywavelets', h5py: 'h5py', imageio: 'imageio', sqlalchemy: 'sqlalchemy', msgpack: 'msgpack', holidays: 'pip:holidays==0.54', alembic: 'pip:alembic==1.17.1', flask: 'pip:Flask==2.2.5' };
/* packages that a library loads by itself while it works */
const NEEDS = { seaborn: ['matplotlib', 'pandas', 'scipy'], plotly: ['packaging'], mlflow: ['google', 'cachetools', 'pydantic', 'cloudpickle', 'yaml', 'click', 'packaging', 'typing_extensions', 'lzma', 'requests', 'numpy', 'pandas'], databricks: ['google', 'requests', 'typing_extensions'] };
/* archives with libraries in vendor/: made by tools/pylibs/build.py */
const ZIPS = {};

let P = null; let KER = null; let MLF = null; let NETW = false; // NETW: the network policy has rules for outgoing connections
let ID = ''; let BASE = ''; let no = 0; let running = false; const have = new Map(); let last = Promise.resolve(); let text = ''; let kind = 'out'; let at = 0; let chk = 0; let extra = []; let seq = 0; let logs = null; const listed = new Map(); const added = new Map();
const open = n => { const [dir, v] = OWN[n]; const D = `${dir}/${n.replace(/-/g, '_')}-${v}.dist-info`; P.FS.mkdirTree(D); P.FS.writeFile(D + '/METADATA', `Metadata-Version: 2.1\nName: ${n}\nVersion: ${v}\nSummary: Stand-in of MyBDC\n`); P.runPython(`import importlib, sys\nif '${dir}' not in sys.path:\n    sys.path.append('${dir}')\nimportlib.invalidate_caches()`); };
const post = m => { seq++; self.postMessage({ ...m, seq }); };
const flush = () => { if (!text) return; const t = text; text = ''; at = performance.now(); post({ t: 'out', k: { k: 'text', s: kind, t } }); };
const say = (k, t) => { if (logs !== null) { logs += t; return; } if (k !== kind) { flush(); kind = k; } text += t; if (text.length > 16384 || performance.now() - at > 90) flush(); };

/* ---------- downloads ---------- */
// Two sessions that read the same file at the same moment can break each other's download in the cache of the browser, and Pyodide waits forever when its
// program breaks off. So a file has a lock, it is there completely before the next session may have it, and a broken download starts again.
const net = self.fetch.bind(self); const GONE = 'Python could not be loaded. Check the internet connection and run the cell again.'; let PYO = ''; let lost = null; const broken = new Promise((ok, no) => { lost = no; }); broken.catch(() => {});
const whole = async (url, f) => { for (let i = 1; ; i++) { try { return await (self.navigator.locks ? navigator.locks.request('mybdc-py ' + url, f) : f()); } catch (e) { if (i === 4) throw e; await new Promise(r => setTimeout(r, 300 * i * i)); } } };
self.fetch = (a, o) => {
  const url = String((a && a.url) || a); if (!PYO || (o && o.method && o.method !== 'GET') || !(url.startsWith(PYO) || url.startsWith(BASE) || /\.whl($|[?#])/.test(url))) return net(a, o);
  return whole(url, async () => { const r = await net(a, o); await r.clone().arrayBuffer(); return r; }).catch(e => { if (url.startsWith(PYO)) lost(new Error(GONE)); throw e; });
};
const script = url => whole(url, () => { importScripts(url); }).catch(() => { throw new Error(GONE); });

/* ---------- a question to the page: the worker waits until the answer is there ---------- */
const ask = body => {
  flush(); const n = ++no; let b = body; let late = 0; // a tab in the background is slow to answer
  for (let i = 0; i < 4000; i++) { const x = new XMLHttpRequest(); x.open('POST', `${BASE}__py/${ID}/${n}/${seq}`, false); x.send(b); if (x.status === 504 && ++late < 240) { b = '{"op":"wait"}'; continue; } if (x.status !== 200) throw new Error(`MyBDC gave no answer (${x.status}).`); if (x.responseText !== '{"wait":1}') return x.responseText; b = '{"op":"wait"}'; late = 0; }
  throw new Error('MyBDC gave no answer.');
};
const askJ = m => { const r = JSON.parse(ask(JSON.stringify(m))); return r; };
// Python looks here now and then while it computes: 2 stops it. The person's Cancel is asked for about twice a second
const stopper = { get 0() { const t = performance.now(); if (!running || t - chk < 450) return 0; chk = t; if (text) flush(); try { return JSON.parse(ask('{"op":"int"}')).v ? 2 : 0; } catch (e) { return 0; } }, set 0(v) { /* Python clears the signal */ } };

/* ---------- files of the page: /Volumes and /Workspace ---------- */
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
const ub64 = s => { const t = atob(s); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
const fileSystem = root => {
  const FS = P.FS; const DIR = 16895; const FILE = 33279; const ERR = { ENOENT: 44, EACCES: 2, EEXIST: 20, ENOTEMPTY: 55, EISDIR: 31, ENOTDIR: 54, EPERM: 63, EINVAL: 28 };
  const F = (f, ...a) => { let r; try { r = askJ({ op: 'file', f, a }); } catch (e) { throw new FS.ErrnoError(29); } if (r.stop) throw new FS.ErrnoError(27); if (r.err) throw new FS.ErrnoError(ERR.EACCES); if (r.no) throw new FS.ErrnoError(ERR[r.no] || ERR.EACCES); return r; };
  const real = n => { const l = []; for (; n.parent !== n; n = n.parent) l.push(n.name); return [root, ...l.reverse()].join('/'); };
  const T = {
    mount: () => T.node(null, '/', DIR, 0),
    node(parent, name, mode, dev) { const n = FS.createNode(parent, name, mode, dev || 0); n.node_ops = T.nodes; n.stream_ops = T.streams; return n; },
    nodes: {
      getattr(n) { const d = FS.isDir(n.mode); let s = null; if (n.data) s = { size: n.data.length, at: n.at || Date.now() }; else if (n.parent !== n) { s = F('stat', real(n)).v; if (!s) throw new FS.ErrnoError(ERR.ENOENT); } const t = new Date((s && s.at) || Date.now()); return { dev: 1, ino: n.id, mode: n.mode, nlink: 1, uid: 0, gid: 0, rdev: 0, size: d ? 4096 : s.size, atime: t, mtime: t, ctime: t, blksize: 4096, blocks: Math.ceil((s ? s.size || 0 : 0) / 4096) }; },
      setattr(n, a) { if (a.mode !== undefined) n.mode = a.mode; if (a.size !== undefined && !FS.isDir(n.mode)) { const u = n.data || (a.size ? ub64(F('read', real(n)).b) : new Uint8Array(0)); const v = new Uint8Array(a.size); v.set(u.subarray(0, a.size)); if (n.data) { n.data = v; n.dirty = true; } else F('write', real(n), b64(v)); } },
      lookup(parent, name) { const p = `${real(parent)}/${name}`; const s = F('stat', p).v; if (!s) throw new FS.ErrnoError(ERR.ENOENT); return T.node(parent, name, s.dir ? DIR : FILE, 0); },
      mknod(parent, name, mode, dev) { const p = `${real(parent)}/${name}`; F(FS.isDir(mode) ? 'mkdir' : 'write', p, ''); return T.node(parent, name, FS.isDir(mode) ? DIR : FILE, dev); },
      rename(n, dir, name) { F('mv', real(n), `${real(dir)}/${name}`); n.name = name; n.parent = dir; }, // a file that is still open lives on without its name
      unlink(parent, name) { const n = FS.lookupNode(parent, name); F('rm', `${real(parent)}/${name}`); n.gone = true; }, rmdir(parent, name) { F('rmdir', `${real(parent)}/${name}`); },
      readdir(n) { return ['.', '..', ...F('list', real(n)).v]; }, symlink() { throw new FS.ErrnoError(ERR.EPERM); }, readlink() { throw new FS.ErrnoError(ERR.EINVAL); },
    },
    streams: {
      open(s) { const n = s.node; if (FS.isDir(n.mode)) return; n.open = (n.open || 0) + 1; if (n.data && n.open > 1) return; n.dirty = false; n.data = s.flags & 512 ? new Uint8Array(0) : ub64(F('read', real(n)).b); if (s.flags & 512) n.dirty = true; },
      dup(s) { s.node.open = (s.node.open || 0) + 1; },
      close(s) { const n = s.node; if (FS.isDir(n.mode) || !n.data) return; if (n.dirty && !n.gone) { F('write', real(n), b64(n.data)); n.dirty = false; } if (!--n.open) n.data = null; },
      read(s, buf, off, len, pos) { const d = s.node.data; const k = Math.min(len, d.length - pos); if (k <= 0) return 0; buf.set(d.subarray(pos, pos + k), off); return k; },
      write(s, buf, off, len, pos) { const n = s.node; if (pos + len > n.data.length) { const v = new Uint8Array(pos + len); v.set(n.data); n.data = v; } n.data.set(buf.subarray(off, off + len), pos); n.dirty = true; n.at = Date.now(); return len; },
      llseek(s, off, how) { let p = off; if (how === 1) p += s.position; else if (how === 2 && !FS.isDir(s.node.mode)) p += s.node.data.length; if (p < 0) throw new FS.ErrnoError(ERR.EINVAL); return p; },
      fsync(s) { const n = s.node; if (n.dirty && !n.gone) { F('write', real(n), b64(n.data)); n.dirty = false; } return 0; },
    },
  };
  FS.mkdirTree(root); FS.mount(T, {}, root);
};

/* ---------- libraries ---------- */
const unpack = (z, buf) => { P.unpackArchive(buf, 'zip', { extractDir: '/lib/python3.12/site-packages' }); ZIPS[z].on = true; };
// Python needs an archive in the middle of its work: it waits for the download
const fetchNow = z => { if (ZIPS[z].on) return; const x = new XMLHttpRequest(); x.open('GET', BASE + ZIPS[z].url, false); x.responseType = 'arraybuffer'; x.send(); if (x.status !== 200) throw new Error(`The library ${z} could not be loaded (${x.status}).`); unpack(z, x.response); };
// A cell that needs a library waits for it, also when it is already on its way from the start of the session
const load = names => {
  const all = []; const want = []; const pip = []; const zip = []; const add = n => { const p = LIBS[n]; if (!p || all.includes(n)) return; all.push(n); if (have.has(n)) return; (NEEDS[n] || []).forEach(add); have.set(n, null); if (p.startsWith('pip:')) pip.push(p.slice(4)); else if (p.startsWith('zip:')) { if (!zip.includes(p.slice(4))) zip.push(p.slice(4)); } else want.push(p); }; names.forEach(add); const add1 = all.filter(n => have.get(n) === null);
  if (add1.length) {
    const job = last.then(async () => { if (want.length) await P.loadPackage(want, { messageCallback() {}, errorCallback: m => console.warn(m) }); if (want.includes('matplotlib')) P.FS.writeFile('/lib/python3.12/site-packages/matplotlib/fontlist.json', P.FS.readFile('/mybdc/mpl/fontlist.json')); for (const z of zip) if (!ZIPS[z].on) { const r = await fetch(BASE + ZIPS[z].url); if (!r.ok) throw new Error(`The library ${z} could not be loaded (${r.status}).`); unpack(z, await r.arrayBuffer()); } if (pip.length) { await P.loadPackage('micropip', { messageCallback() {} }); await P.pyimport('micropip').install(pip).catch(e => { console.warn(e); throw new Error(`${pip.map(x => x.split('==')[0]).join(', ')} could not be loaded from the Python Package Index (pypi.org). Check your internet connection.`); }); } });
    last = job.catch(() => {}); add1.forEach(n => have.set(n, job)); job.catch(() => add1.forEach(n => have.delete(n)));
  }
  return Promise.all(all.map(n => have.get(n)));
};
let models = []; const KER_ML = () => ZIPS.mlflow && ZIPS.mlflow.on; // libraries of the models in this workspace
// the libraries that a text needs: what it imports, and what methods of DataFrames load by themselves
const needs = (src, seen = new Set()) => {
  let l = []; try { const x = P.pyimport('pyodide.code').find_imports(src); l = x.toJs(); x.destroy(); } catch (e) { l = [...src.matchAll(/^\s*(?:import|from)\s+([A-Za-z_]\w*)/gm)].map(m => m[1]); }
  if (/\bfeature_(engineering|store)\b/.test(src)) l.push('mlflow', 'databricks'); if (/toPandas|andas_udf|InPandas|pandas_api|\bps\.|toArrow|InArrow|createDataFrame/.test(src)) l.push('pandas'); if (/toArrow|InArrow|arrow_udf/.test(src)) l.push('pyarrow'); if (/\.(plot|hist|boxplot)\b|\bautots\b/.test(src) || (/load_model|spark_udf/.test(src) && extra.some(x => /^autots\b/i.test(x)))) l.push('matplotlib');
  // a model that comes back from its file needs the library it was made with
  if (/mlflow\.openai|get_open_ai_client|databricks_openai/.test(src)) l.push('openai');
  const ml = src.replace(/mlflow\.(openai|langchain|anthropic)\.autolog|genai\.evaluate/g, ''); // these need no libraries of classic machine learning
  if (/\bmlflow\b/.test(src) || KER_ML()) { if (/load_model|spark_udf|score_batch|autolog|evaluate|\bsklearn\b/.test(ml)) l.push('sklearn', 'scipy', ...models); else if (/log_model|save_model|input_example|infer_signature|log_input|mlflow\.data|load_delta/.test(src)) l.push('scipy'); ['xgboost', 'lightgbm', 'statsmodels'].forEach(n => { if (new RegExp(`mlflow\\.${n}`).test(src)) l.push(n); }); if (/autolog|evaluate/.test(ml)) l.push('matplotlib'); if (/MlflowClient\(|mlflow\.genai|deployments/.test(src)) l.push('mlflow'); } // an own file that the cell imports, or that becomes the code of a model, brings its imports along
  if (KER) [...l.filter(n => !LIBS[n]), ...[...src.matchAll(/python_model\s*=\s*["']([^"']+\.py)["']/g)].map(m => m[1])].forEach(n => { if (seen.has(n)) return; seen.add(n); JSON.parse(KER.own_files(n)).forEach(t => l.push(...needs(t, seen))); });
  if (/\bdatabricks\b/.test(src) && !/\bdatabricks(?!\.(secrets|connect)\b)[.\s]/.test(src.replace(/from\s+databricks\s+import\s+secrets\b/g, ''))) l = l.filter(n => n !== 'databricks'); // these two are here without the SDK
  return [...new Set(l)].filter(n => LIBS[n]);
};
// %pip install: packages for this session. The text is like the one of pip
// why PyPI has no fitting file for a requirement: '' = no such package, 'a, b, c' = its versions, but none of them fits, null = it is there, only not in pure Python
const versions = async x => {
  const n = x.split(/[<>=!~[ ;@]/)[0]; const r = await fetch(`https://pypi.org/pypi/${encodeURIComponent(n)}/json`).then(y => y.status === 404 ? 404 : y.ok ? y.json() : null).catch(() => null); if (r === 404) return ''; if (!r || !r.releases) return null;
  const L = Object.keys(r.releases).filter(v => (r.releases[v] || []).length); const [all, ok] = JSON.parse(await P.runPythonAsync('import json\nfrom packaging.requirements import Requirement\nfrom packaging.version import Version\n_a = []\nfor _x in json.loads(_v):\n    try:\n        _a.append(Version(_x))\n    except Exception:\n        pass\n_a.sort()\njson.dumps([", ".join(map(str, _a)), any(Requirement(_r).specifier.filter(_a))])', { globals: P.toPy({ _r: x, _v: JSON.stringify(L) }) })); return ok ? null : all;
};
const pip = async line => {
  const m = /^(uv\s+)?pip3?\s+(\w+)\s*([\s\S]*)$/.exec(line.trim()); const cmd = m ? m[2] : ''; const args = (m ? m[3] : '').match(/"[^"]*"|'[^']*'|\S+/g) || []; const un = s => s.replace(/^(['"])([\s\S]*)\1$/, '$2');
  const out = t => say('out', t); await P.loadPackage('micropip', { messageCallback() {} }); const mp = P.pyimport('micropip'); const canon = x => x.toLowerCase().replace(/[-_.]+/g, '-'); const real = () => JSON.parse(P.runPython("import json, importlib.metadata as _m\njson.dumps(sorted({d.metadata['Name']: d.version for d in _m.distributions() if d.metadata['Name']}.items(), key=lambda x: x[0].lower()))"));
  // the packages of the base environment count as installed, also when nobody imported them yet
  const list = () => { const h = new Map(listed); real().forEach(([a, b]) => { if (a !== 'micropip') h.set(canon(a), [a, b]); }); return [...h.values()].sort((a, b) => a[0].toLowerCase().localeCompare(b[0].toLowerCase())); }; const known = x => list().find(y => canon(y[0]) === canon(x));
  if (cmd === 'list' || cmd === 'freeze') { const l = list(); if (cmd === 'freeze') out(l.map(([a, b]) => `${a}==${b}`).join('\n') + '\n'); else { const w = Math.max(7, ...l.map(x => x[0].length)); out(`${'Package'.padEnd(w)} Version\n${'-'.repeat(w)} ${'-'.repeat(12)}\n${l.map(([a, b]) => `${a.padEnd(w)} ${b}`).join('\n')}\n`); } return true; }
  if (cmd === 'show') { const n = un(args[0] || ''); const h = known(n); if (!h) { say('err', `WARNING: Package(s) not found: ${n}\n`); return true; } out(`Name: ${h[0]}\nVersion: ${h[1]}\nLocation: /databricks/python3/lib/python3.12/site-packages\n`); return true; }
  if (cmd === 'uninstall') { const n = args.map(un).filter(a => a[0] !== '-'); n.forEach(x => { const h = known(x); if (!h) { say('err', `WARNING: Skipping ${x} as it is not installed.\n`); return; } if (!added.has(canon(x)) && listed.has(canon(x))) { out(`Found existing installation: ${h[0]} ${h[1]}\nNot uninstalling ${h[0].toLowerCase()} at /databricks/python3/lib/python3.12/site-packages, outside environment /local_disk0/.ephemeral_nfs/envs/pythonEnv-${ID.slice(0, 8)}\nCan't uninstall '${h[0]}'. No files were found to uninstall.\n`); return; } added.delete(canon(x)); mp.uninstall(x); extra = extra.filter(y => !y.toLowerCase().startsWith(x.toLowerCase())); out(`Found existing installation: ${h[0]} ${h[1]}\nUninstalling ${h[0]}-${h[1]}:\n  Successfully uninstalled ${h[0]}-${h[1]}\n`); }); return true; }
  if (cmd !== 'install') { say('err', `ERROR: unknown command "${cmd}"\n`); return false; }
  const want = []; let quiet = false;
  for (let i = 0; i < args.length; i++) { const a = un(args[i]); if (/^(-q+|--quiet)$/.test(a)) quiet = true; else if (a === '-r' || a === '--requirement') { const p = un(args[++i] || ''); let t; try { t = P.FS.readFile(p, { encoding: 'utf8' }); } catch (e) { say('err', `ERROR: Could not open requirements file: [Errno 2] No such file or directory: '${p}'\n`); return false; } t.split('\n').map(x => x.replace(/(^|\s)#.*$/, '').trim()).filter(x => x && x[0] !== '-').forEach(x => want.push(x)); } else if (['--index-url', '-i', '--extra-index-url', '--find-links', '-f', '--constraint', '-c', '--target', '-t'].includes(a)) i++; else if (a[0] !== '-') want.push(a); }
  if (!want.length) { say('err', 'ERROR: You must give at least one requirement to install (see "pip help install")\n'); return false; }
  const bad = want.find(x => /^(pyspark|databricks-connect)\b/i.test(x)); if (bad) { say('err', `ERROR: ${bad} cannot be installed: a notebook on serverless compute already has its own PySpark, and another one would break the session.\n`); return false; }
  const old = new Map(real()); const base = x => canon(x.split(/[<>=!~[ ;@]/)[0]); const local = x => /^[/.]|^file:/.test(x); const own = { ...P._api.lockfile_packages }; const fits = x => { const n = base(x); const v = own[n] && own[n].version; const q = /==\s*([\w.]+)/.exec(x); return own[n] && (!q || q[1] === v); };
  // a package of the base environment in the version that is there already needs nothing more: an import loads it
  const suits = (x, v) => { try { return !!P.runPython(`from packaging.requirements import Requirement as _R\n_R(${JSON.stringify(x)}).specifier.contains(${JSON.stringify(v)}, prereleases=True)`); } catch (e) { return false; } };
  const get = want.filter(x => { const n = base(x); if (FIXED[n] && !local(x)) { if (!suits(x, FIXED[n])) say('err', `WARNING: ${x}: this practice copy runs Python in the browser and brings ${n} ${FIXED[n]}. It stays at this version.\n`); if (!known(n)) { listed.set(n, [n, FIXED[n]]); added.set(n, [n, FIXED[n]]); if (!quiet) out(`Collecting ${x}\nInstalling collected packages: ${n}\nSuccessfully installed ${n}-${FIXED[n]}\n`); return false; } if (!quiet) out(`Requirement already satisfied: ${x} in /databricks/python3/lib/python3.12/site-packages (${FIXED[n]})\n`); return false; } const h = !local(x) && known(n); const q = /==\s*([\w.+]+)/.exec(x); const same = h && (q ? q[1] === h[1] : !/@/.test(x) && suits(x, h[1])); if (same && !quiet) out(`Requirement already satisfied: ${x} in /databricks/python3/lib/python3.12/site-packages (${h[1]})\n`); if (!same && !quiet) out(local(x) ? `Processing ${x.replace(/^file:/, '')}\n` : `Collecting ${x}\n`); return !same; }); flush(); const more = [];
  const far = get.find(x => !local(x)); if (far && NETW && ['pypi.org', 'files.pythonhosted.org'].some(h => askJ({ op: 'egress', h }).v)) { for (let i = 4; i >= 0; i--) say('err', `WARNING: Retrying (Retry(total=${i}, connect=None, read=None, redirect=None, status=None)) after connection broken by 'NewConnectionError('<pip._vendor.urllib3.connection.HTTPSConnection object at 0x7f${(ID + '3c5c2d3d90').replace(/[^0-9a-f]/g, '').slice(0, 10)}>: Failed to establish a new connection: [Errno -2] Name or service not known')': /simple/${base(far)}/\n`); say('err', `ERROR: Could not find a version that satisfies the requirement ${far} (from versions: none)\nERROR: No matching distribution found for ${far}\n`); return false; }
  try {
    const L = []; for (const x of get) { if (!local(x)) { L.push(x); continue; } const p = x.replace(/^file:/, '').replace(/\[[^\]]*\]$/, ''); const abs = p[0] === '/' ? p : `${P.FS.cwd()}/${p}`; let st = null; try { st = P.FS.stat(abs); } catch (e) { /* no such file */ } if (!st) { say('err', `ERROR: Invalid requirement: '${x}': Expected package name at the start of dependency specifier\nHint: It looks like a path. File '${x}' does not exist.\n`); return false; }
      if (!P.FS.isDir(st.mode)) { L.push('emfs:' + abs); continue; } const r = JSON.parse(P.pyimport('_proc').project(abs)); if (r.err) { say('err', `ERROR: ${r.err}\n`); return false; } if (!quiet) out(`  Installing build dependencies ... done\n  Getting requirements to build wheel ... done\n  Preparing metadata (pyproject.toml) ... done\nBuilding wheels for collected packages: ${r.n}\n  Building wheel for ${r.n} (pyproject.toml) ... done\nSuccessfully built ${r.n}\n`); more.push([r.n, r.v]); L.push(...r.deps.filter(d => !known(base(d)))); }
    const mine = L.filter(x => OWN[base(x)]); const both = [...new Set(mine.flatMap(x => [base(x), ...(WITH[base(x)] || [])]))]; both.forEach(n => { open(n); more.push([n, OWN[n][1]]); }); if (both.includes('databricks-openai')) await load(['openai', 'pydantic']); if (mine.length) { LIBS.databricks = 'zip:dbsdk'; L.splice(0, L.length, ...L.filter(x => !mine.includes(x))); }
    const lib = L.filter(fits); if (lib.length) await P.loadPackage(lib.map(base), { messageCallback() {} }); const rest = L.filter(x => !fits(x)); if (rest.length) { const bad = await P.runPythonAsync('import json, micropip\ntry:\n    await micropip.install(json.loads(_l), keep_going=True)\n    _e = ""\nexcept Exception as e:\n    _e = f"{e}" or type(e).__name__\n_e', { globals: P.toPy({ _l: JSON.stringify(rest) }) }); if (bad) throw new Error(bad); }
  } catch (e) {
    const t = String(e.message || e); const n = /Can't find a pure Python 3 wheel for:?\s*'?([^'\n]+)/.exec(t); const m1 = /Can't fetch metadata for '([^']+)'/.exec(t); const lines = t.trim().split('\n'); let gone = null; for (const x of n ? n[1].split(/'?,\s*'?/).map(y => y.replace(/'/g, '').trim()).filter(Boolean) : []) { const L = await versions(x); if (L !== null) { gone = [x, L]; break; } } say('err', gone ? `ERROR: Could not find a version that satisfies the requirement ${gone[0]} (from versions: ${gone[1] || 'none'})\nERROR: No matching distribution found for ${gone[0]}\n` : n ? `ERROR: Could not install ${n[1].trim()}. This practice copy runs Python in the browser, so it can only install packages that are written in Python alone or that come with Pyodide.\n` : m1 ? `ERROR: Could not find a version that satisfies the requirement ${m1[1]} (from versions: none)\nERROR: No matching distribution found for ${m1[1]}\n` : `ERROR: ${lines[lines.length - 1]}\n`); return false; }
  want.forEach(x => { if (!extra.includes(x)) extra.push(x); }); const add = [...real().filter(([a, b]) => a !== 'micropip' && old.get(a) !== b && !more.some(y => y[0] === a)), ...more]; add.forEach(x => added.set(canon(x[0]), x)); if (!quiet && add.length) out(`Installing collected packages: ${add.map(x => x[0]).join(', ')}\nSuccessfully installed ${add.map(([a, b]) => `${a}-${b}`).join(' ')}\n`);
  say('out', 'Note: you may need to restart the kernel using %restart_python or dbutils.library.restartPython() to use updated packages.\n'); return true;
};

/* ---------- start and work ---------- */
const init = async m => {
  ID = m.id; BASE = m.base; PYO = m.py; await script(PYO + 'pyodide.js'); await script(PYO + 'pyodide.asm.js');
  const files = Promise.all(FILES.map(f => fetch(`${BASE}py/${f}?v=${m.v}`).then(r => { if (!r.ok) throw new Error(`${f} is missing (${r.status})`); return r.text(); })));
  P = await Promise.race([broken, loadPyodide({ indexURL: PYO, stdout: t => say('out', t + '\n'), stderr: t => say('err', t + '\n'), env: { HOME: '/home/spark', MPLBACKEND: 'module://dbruntime.mpl', PLOTLY_RENDERER: 'databricks', DATABRICKS_RUNTIME_VERSION: 'client.5.7', IS_SERVERLESS: 'TRUE', PYTHONDONTWRITEBYTECODE: '1', TZ: 'UTC' } })]);
  const quietly = P.loadPackage; P.loadPackage = (names, o) => quietly(names, { messageCallback() {}, ...(o || {}) }); // micropip would print every library that it loads
  (await files).forEach((t, i) => { const p = '/mybdc/' + FILES[i]; P.FS.mkdirTree(p.slice(0, p.lastIndexOf('/'))); P.FS.writeFile(p, t); });
  ['/Volumes', '/Workspace', '/tmp', '/home/spark', '/root', '/local_disk0'].forEach(fileSystem);
  P.runPython("import sys\nsys.path.insert(0, '/mybdc')\nsys.dont_write_bytecode = True"); extra = [...(m.pkgs || [])];
  Object.entries(m.zips || {}).forEach(([k, v]) => { ZIPS[k] = { url: v, on: false }; }); if (m.ml) Object.assign(LIBS, ML); (m.libs || '').split(',').filter(Boolean).forEach(x => { const [n, v] = x.split(' '); listed.set(n.toLowerCase().replace(/[-_.]+/g, '-'), [n, v]); }); Object.keys(OWN).filter(n => listed.has(n)).forEach(open);
  // first the dependencies of the environment, then what %pip installed before the restart of Python
  const args = L => L.map(x => (x[0] === '-' ? x : `"${x}"`)).join(' ');
  if ((m.deps || []).length) { logs = ''; let ok = false; try { ok = await pip('pip install ' + args(m.deps)); } catch (e) { logs += `ERROR: ${String(e.message || e).trim().split('\n').pop()}\n`; } const log = logs; logs = null; post({ t: 'env', ok, log, got: [...added.values()] }); added.clear(); extra = [...(m.pkgs || [])]; }
  if (extra.length) { logs = ''; try { await pip('pip install -q ' + args(extra)); } finally { logs = null; } }
  KER = P.pyimport('_mybdc'); P.setInterruptBuffer(stopper); KER.boot(ask, say, t => { flush(); post({ t: 'out', k: JSON.parse(t) }); }, JSON.stringify({ cwd: m.cwd, root: m.root, env: m.env, argv: m.argv, tops: Object.keys(LIBS) })); MLF = P.pyimport('_mlf'); MLF.install(P.toPy(Object.fromEntries([...listed].map(([k, v]) => [k, v[1]]))), fetchNow); post({ t: 'ready' });
  load(['numpy', 'pandas']).catch(() => {});
};
const cell = async m => {
  let res = { st: 'ok' }; const df = []; models = m.models || models; try {
    const L = m.src === null ? [] : JSON.parse(KER.steps(m.src)); let first = true;
    for (const [k, t] of L) {
      if (k === 'pip') { if (!await pip(t)) { res = { st: 'err', n: 'CalledProcessError', m: `Command '${t.replace(/\s+/g, ' ')}' returned non-zero exit status 1.` }; break; } continue; }
      if (k === 'restart') { res = { st: 'restart' }; break; }
      const N = needs(t); await load(N); if (N.length) P.pyimport('_tune').before(N.join(' ')); running = true; chk = performance.now(); try { res = JSON.parse(KER.run(m.cell, t, JSON.stringify({ limit: m.limit, names: first ? m.names : {}, first, dbg: m.dbg }))); } finally { running = false; } first = false; (res.df || []).forEach(x => { const i = df.findIndex(y => y.n === x.n); if (i >= 0) df[i] = x; else df.push(x); }); if (res.st !== 'ok') break;
    }
  } catch (e) { if (e && e.type === 'KeyboardInterrupt') res = { st: 'stop' }; else { console.error(e); res = { st: 'err', n: e.name || 'Error', m: String(e.message || e) }; } }
  flush(); post({ t: 'done', n: m.n, res: { ...res, df }, pkgs: extra, got: [...added.values()] });
};
const udeps = new Set();
const work = {
  init: m => init(m).catch(e => { console.error(e); post({ t: 'dead', m: String((e && e.message) || e) }); }), run: cell,
  pip: async m => { let ok = false; try { ok = await pip(m.line); } catch (e) { say('err', `ERROR: ${String(e.message || e).trim().split('\n').pop()}\n`); } flush(); post({ t: 'done', n: m.n, res: { ok }, pkgs: extra, got: [...added.values()] }); },
  // python in the web terminal (py/_tty.py): m.f is its function, m.src a text with the imports that it needs
  tty: async m => { let r = null; try { if (m.src) { const N = needs(m.src); if (N.length) { await load(N).catch(e => console.warn(e)); P.pyimport('_tune').before(N.join(' ')); } } running = true; chk = performance.now(); r = JSON.parse(P.pyimport('_tty')[m.f](...m.a)); } catch (e) { if (e && e.type === 'KeyboardInterrupt') r = 130; else { console.error(e); say('err', String(e.message || e) + '\n'); r = 1; } } finally { running = false; } flush(); post({ t: 'ret', n: m.n, r }); },
  // Python functions that a SQL statement needs while no cell runs
  py: async m => { let r; if (m.src) { const N = needs(m.src); if (N.length) await load(N).catch(e => console.warn(e)); }
    // packages of the ENVIRONMENT clause of functions, once for each session: { package: names of the functions }
    const bad = {}; for (const [x, L] of Object.entries(m.pip || {})) { if (udeps.has(x)) continue; logs = ''; let ok = false; try { ok = await pip(`pip install "${x}"`); } catch (e) { logs += `ERROR: ${String(e.message || e).trim().split('\n').pop()}\n`; } const log = logs.replace(/^Note: you may need to restart[^\n]*\n/m, '').trim(); logs = null; if (ok) udeps.add(x); else L.forEach(f => { bad[f] = bad[f] || { x, log }; }); }
    if (Object.keys(bad).length) { const no = f => { const { x, log } = bad[f]; const vol = /^\/Volumes\//.test(x); const far = /Name or service not known|Failed to establish/.test(log); return { cls: `UDF_ENVIRONMENT_USER_ERROR.${far ? 'NETWORK_UNREACHABLE' : vol ? 'UC_VOLUME_NO_MATCHING_DISTRIBUTION' : 'NO_MATCHING_DISTRIBUTION'}`, state: '39000', msg: `Failed to install UDF dependencies for ${f}.\n${far ? 'Cannot download dependencies. Check your compute network configuration.' : vol ? `Could not find a library file at '${x}'. Please check that the file exists and that you have permission to access the Volume.` : `Could not find a version of a library satisfying the requirement '${x}'.`}\nInstallation logs:\n${log}` }; }; flush(); post({ t: 'pyres', n: m.n, r: m.b.map(b => ({ err: no(b.uc && bad[b.uc.n] ? b.uc.n : Object.keys(bad)[0]) })) }); return; }
    try { r = JSON.parse(P.pyimport('pyspark._eval').run_json(JSON.stringify(m.b))); } catch (e) { r = { err: { cls: 'INTERNAL_ERROR', msg: String(e.message || e), state: 'XX000' } }; } flush(); post({ t: 'pyres', n: m.n, r }); },
  // the debugger at the error of a cell
  after: m => { let r = false; running = true; chk = performance.now(); try { r = KER.after(m.cell, JSON.stringify(m.dbg)); } catch (e) { console.error(e); } finally { running = false; } flush(); post({ t: 'ret', n: m.n, r }); },
  // the model server of the serving endpoints (py/_srv.py): m.f is its function, m.pip installs packages first, m.req are the packages that a model needs
  srv: async m => {
    let r; try {
      if (m.pip) { logs = ''; let ok = false; try { ok = await pip(m.pip); } catch (e) { logs += `ERROR: ${String(e.message || e).trim().split('\n').pop()}\n`; } r = { ok, log: logs }; logs = null; } else {
        const canon = x => x.toLowerCase().replace(/[-_.]+/g, '-'); const N = m.req ? ['mlflow', 'sklearn', 'scipy', ...Object.keys(LIBS).filter(n => m.req.includes(canon(LIBS[n].replace(/^pip:/, '').split('==')[0])))].filter(n => LIBS[n]) : [];
        if (N.length) { await load(N); P.pyimport('_tune').before(N.join(' ')); } r = JSON.parse(P.pyimport('_srv')[m.f](...m.a)); }
    } catch (e) { console.error(e); r = { err: String(e.message || e).trim().split('\n').pop(), kind: 'Error' }; } flush(); post({ t: 'ret', n: m.n, r }); },
  call: async m => { let r = null; try { if (m.f === 'complete' && /^\s*(from|import)\s/m.test(m.a[0])) await load(needs(m.a[0])); r = JSON.parse(KER[m.f](...m.a)); } catch (e) { r = null; } text = ''; post({ t: 'ret', n: m.n, r }); },
  format: async m => { let r; try { await P.loadPackage('micropip', { messageCallback() {} }); if (!have.has('black')) { await P.pyimport('micropip').install('black==24.10.0'); have.set('black', last); } const g = P.toPy({ src: m.src }); r = JSON.parse(P.runPython('import black, json\ntry:\n    _r = {"v": black.format_str(src, mode=black.Mode(line_length=88)).rstrip("\\n")}\nexcept Exception as e:\n    _r = {"e": str(e)}\njson.dumps(_r)', { globals: g })); } catch (e) { r = { e: String(e.message || e).trim().split('\n').pop() }; } text = ''; post({ t: 'ret', n: m.n, r }); },
};
let turn = Promise.resolve(); self.onmessage = e => { const m = e.data; turn = turn.then(() => { if (NETW !== !!m.net && MLF) { NETW = !!m.net; MLF.guard = NETW; } return work[m.t](m); }); };
