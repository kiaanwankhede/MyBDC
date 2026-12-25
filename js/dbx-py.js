/* Python in the notebooks of SAP Databricks. Every notebook has a Python session of its own: the web worker js/dbx-pyw.js, which starts with the first
   Python cell. The session holds no data. It asks this page for everything (statements, files, widgets, secrets) and waits for the answer, which reaches
   it through the service worker sw.js. One more session without a notebook runs the Python functions of Unity Catalog for SQL.
   DX.py.cell(X) runs a cell with Python, %run, %fs or %sh and gives ok | err | stop. */
'use strict';
(() => {
  const { note } = DX; const NB = DX.nb; const OB = DX.ob; const PM = DX.prm; const WF = DX.wf; const lc = s => String(s).toLowerCase(); const sleep = ms => new Promise(r => setTimeout(r, ms));
  const HOME = window.MYBDC_PY || 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/'; const BASE = new URL('.', location.href).href;
  const KS = new Map(); const MINE = new Map(); // sessions by their number and by their notebook
  const STOP = { stop: true }; const fail = (c, m, s) => DXL.fail(c, m, null, s);

  /* ---------- the way between Python and this page ---------- */
  let swp = null;
  const helper = () => swp || (swp = (async () => {
    if (!/^https?:$/.test(location.protocol) || !navigator.serviceWorker || !window.BroadcastChannel) throw new Error('Python runs at the web address of MyBDC only. It cannot start from a file on this computer or in a private window.');
    const reg = await navigator.serviceWorker.register('sw.js'); if (reg.active) return;
    await new Promise((res, rej) => { const x = reg.installing || reg.waiting; const f = () => { if (x.state === 'activated') res(); else if (x.state === 'redundant') rej(new Error('The browser did not start the helper of Python.')); }; x.addEventListener('statechange', f); f(); });
  })().catch(e => { swp = null; throw e; }));
  const line = window.BroadcastChannel ? new BroadcastChannel('mybdc-py') : null;
  // a question of Python. Everything that Python printed before it has to be on the page first (m.seq); an answer that takes long is asked for again
  if (line) line.onmessage = async e => {
    const m = e.data; const K = m && m.to && KS.get(m.to); if (!K) return; const say = v => line.postMessage({ re: m.id, body: JSON.stringify(v) });
    if (K.got < m.seq) await new Promise(f => K.wait.push({ seq: m.seq, f })); const b = JSON.parse(m.body);
    if (b.op === 'int') { say({ v: K.cut || K.late ? 1 : 0 }); return; } if (b.op === 'points') { say(DX.dbg.changed(K, b.all)); return; } if (b.op !== 'wait') { K.pend.clear(); K.pend.set(m.no, answer(K, b)); }
    const r = await Promise.race([K.pend.get(m.no) || Promise.resolve(STOP), sleep(15000).then(() => ({ wait: 1 }))]); say(r);
  };
  const send = (K, m) => new Promise(res => { const n = ++K.n; K.res.set(n, res); K.wk.postMessage({ ...m, n, net: DX.net.guard(K.w) }); }); const call = (K, f, ...a) => send(K, { t: 'call', f, a });
  const got = (K, m) => {
    K.got = m.seq; if (m.t === 'ready') { K.st = 'on'; K.ok(); } else if (m.t === 'env') { if (K.o) DX.nbEnv.done(K.o, m); } else if (m.t === 'dead') { dead(K, m.m); return; } else if (m.t === 'out') out(K, m.k); else { const f = K.res.get(m.n); K.res.delete(m.n); if (m.pkgs) K.pkgs = m.pkgs; if (m.got && K.o) NB.rt(K.o).got = m.got; if (f) f(m.t === 'done' ? m.res : m.r); }
    K.wait = K.wait.filter(x => { if (x.seq > K.got) return true; x.f(); return false; });
  };

  /* ---------- sessions ---------- */
  const boot = K => {
    K.st = 'start'; K.got = 0; K.up = new Promise((ok, no) => { K.ok = ok; K.no = no; }); K.up.catch(() => {}); const f = K.o && OB.up(K.w, K.o);
    Promise.all([helper(), K.o && DX.nbEnv ? DX.nbEnv.start(K.w, K.o) : {}]).then(([, E]) => { if (K.st === 'dead') return; const wk = K.wk = new Worker(hashed('js/dbx-pyw.js')); wk.onmessage = e => { if (K.wk === wk) got(K, e.data); }; wk.onerror = e => { e.preventDefault(); if (K.wk === wk) dead(K, e.message || 'Python could not start.'); }; wk.postMessage({ t: 'init', id: K.id, base: BASE, py: HOME, v: STAMP.py, zips: { mlflow: hashed('vendor/py-mlflow.zip'), dbsdk: hashed('vendor/py-dbsdk.zip') }, cwd: K.o && K.o.cwd ? K.o.cwd : f ? OB.path(K.w, f) : '/home/spark', root: K.o && K.o.root0 ? K.o.root0 : f && WF.git(K.w, f) ? OB.path(K.w, WF.git(K.w, f)) : '', env: { ...NB.env(K.w, K.o), ...(K.o && K.o.envv) }, argv: K.o && K.o.argv, pkgs: K.pkgs, ...E }); }).catch(e => dead(K, e.message));
  };
  const make = (key, w, o) => { const K = { id: DX.hex(16), key, w, o, n: 0, wait: [], res: new Map(), pend: new Map(), X: null, cut: false, pkgs: [], hide: new Set(), nm: 0, at: Date.now() }; KS.set(K.id, K); MINE.set(key, K); if (o) { K.ses = NB.ses(w, o); K.srv = serve(K); (o.hide || []).forEach(v => K.hide.add(v)); } boot(K); return K; };
  // what a cell leaves open when it ends: a running statement, a question without an answer
  const tidy = K => { clearTimeout(K.kill); if (K.query) K.query.cancel(); K.query = null; K.asking = false; K.pyw = null; K.deliver = null; K.pend.clear(); };
  const dead = (K, why) => { if (K.st === 'dead') return; K.st = 'dead'; if (K.wk) K.wk.terminate(); KS.delete(K.id); if (MINE.get(K.key) === K) MINE.delete(K.key); K.no(new Error(why)); const L = [...K.res.values()]; K.res.clear(); L.forEach(f => f({ st: 'dead', m: why })); tidy(K); };
  // a fresh Python process for the same notebook: variables are gone, installed packages and temporary views stay
  const renew = K => { K.wk.terminate(); K.wk = null; tidy(K); Object.keys(K.ses.C.tfn).forEach(n => { if (K.ses.C.tfn[n].py) delete K.ses.C.tfn[n]; }); K.ses.C.py = DX.pyHook(K.ses); K.srv = serve(K); K.wait = []; const r = NB.rt(K.o); r.newdf = Object.keys(r.named || {}); r.vars = null; boot(K); };
  // three sessions at most keep their memory: the one that rested longest goes first
  const kernel = (w, o) => {
    const key = 'nb:' + o.id; let K = MINE.get(key); const ses = NB.ses(w, o); if (K && K.ses !== ses) { dead(K, 'The session has ended.'); K = null; } if (K) { K.at = Date.now(); K.o = o; return K; }
    const L = [...KS.values()].filter(x => x.o && !x.quiet && !x.X && x.st === 'on').sort((a, b) => a.at - b.at); if (L.length >= 3) { const x = L[0]; const r = NB.rt(x.o); dead(x, 'The session has ended.'); r.vars = null; note('A Python session has ended', `“${esc(x.o.n)}” was not used for a while. Its variables are gone: run its cells again when you need them.`, 'info'); }
    const r = NB.rt(o); r.newdf = Object.keys(r.named || {}); return make(key, w, o);
  };
  // the model server: one hidden session answers the requests of all serving endpoints of a workspace (js/dbx-srv.js). It has the libraries of the ML environment
  const aside = (key, w, n, base) => { let K = MINE.get(key); if (!K) { K = make(key, w, { id: key.replace(':', ''), t: 'notebook', n, p: '0', own: DX.me(w), lang: 'python', cells: [], prm: [], free: 1, hush: 1, com: 'serverless', env: { v: '5', base, deps: [] } }); K.quiet = true; } K.at = Date.now(); return K; };
  // depth: a model that asks another model of the workspace waits in its session, so the second one runs in a session of its own
  const HK = (w, depth) => 'srv:' + w.id + (depth ? ':' + depth : ''); const hall = (w, depth) => { const K = aside(HK(w, depth), w, 'Model server', 'databricks_ml_v5'); K.depth = depth || 0; return K; };
  const srv = { MAX: 2, on: (w, depth) => { const K = MINE.get(HK(w, depth)); return !!K && K.st === 'on'; }, id: (w, depth) => (MINE.get(HK(w, depth)) || {}).id, up: (w, depth) => hall(w, depth).up, end: (w, why, depth) => { const K = MINE.get(HK(w, depth)); if (K) dead(K, why || 'The model server has ended.'); },
    // one question at a time: what the model prints goes to sink. may: whose rights the model has, and for which resources (js/dbx-srv.js)
    ask: async (w, m, sink, depth, may) => { const K = hall(w, depth); await K.up; Object.assign(K, { sink: sink || null, cut: false, may: may || null }); K.o.ras = may ? may.by : undefined; try { return await send(K, { t: 'srv', ...m }); } finally { K.sink = null; K.at = Date.now(); } } };
  // the session for Python functions in SQL when there is no notebook
  const spare = w => aside('sql:' + w.id, w, 'SQL functions', '');

  /* ---------- Python functions inside of a statement ----------
     While Python waits for the statement, the work goes back as the answer of its question. Otherwise the session gets a message. */
  const back = (K, L) => new Promise(res => { K.pyw = res; K.deliver({ py: L }); });
  const inPy = async (ses, L, far) => {
    let K = [...KS.values()].find(k => k.ses === ses); if (K && K.asking && !far) return back(K, L);
    if (!K || K.st !== 'on' || far || (DX.dbg && DX.dbg.find(K.o))) K = spare(ses.C.ws); try { await K.up; } catch (e) { return L.map(() => ({ err: { cls: 'PYTHON_NOT_AVAILABLE', msg: e.message, state: '58000' } })); }
    const pip = {}; L.forEach(b => ((b.uc || {}).deps || []).forEach(x => { (pip[x] = pip[x] || []).push(b.uc.n); })); const src = L.map(b => (b.uc || {}).body || '').join('\n'); const r = await send(K, { t: 'py', b: L, src: src.trim() ? src : '', pip }); return Array.isArray(r) ? r : L.map(() => ({ err: r.err || { cls: 'INTERNAL_ERROR', msg: r.m || 'Python stopped.', state: 'XX000' } }));
  };
  // A cell that waits for its statement cannot load packages. A function of the catalog that needs some works in the session for SQL functions, it has its own environment anyway
  const HERE = new Set('abc array ast base64 binascii bisect calendar collections colorsys copy csv dataclasses datetime decimal difflib enum fractions functools hashlib heapq hmac html inspect io itertools json locale logging math numbers numpy operator os pandas pathlib pickle random re secrets statistics string struct sys tempfile textwrap time traceback types typing unicodedata urllib uuid warnings xml zipfile zlib zoneinfo __future__ databricks'.split(' '));
  const apart = b => !!b.uc && (!!b.uc.deps || [...b.uc.body.matchAll(/^[ \t]*(?:from[ \t]+([\w.]+)[ \t]+import|import[ \t]+([\w., \t]+))/gm)].flatMap(m => (m[1] || m[2]).split(',')).some(x => !HERE.has(x.trim().split(/[\s.]/)[0])));
  // On a warehouse packages come from the internet only while the preview for it is on
  const shut = (ses, b) => { const x = ses.C.wh && !DX.preview(ses.C.ws, 'udfnet') && b.uc && (b.uc.deps || []).find(z => !/^\/Volumes\//.test(z)); return x ? { err: { cls: 'UDF_ENVIRONMENT_USER_ERROR.NETWORK_UNREACHABLE', state: '39000', msg: `Failed to install UDF dependencies for ${b.uc.n}.\nCannot download dependencies. Check your compute network configuration.\nInstallation logs:\nERROR: No matching distribution found for ${x}` } } : null; };
  const calls = async (ses, L) => {
    const out = L.map(b => shut(ses, b)); for (const far of [true, false]) { const ix = L.map((b, i) => i).filter(i => !out[i] && apart(L[i]) === far); if (ix.length) (await inPy(ses, ix.map(i => L[i]), far)).forEach((r, j) => { out[ix[j]] = r; }); }
    return out.map((r, i) => (r.v && (L[i].uc || {}).sec ? { ...r, v: DX.usec.hush(r.v) } : r)); };
  // functions with run are answered by the page, the other ones by Python
  DX.pyHook = ses => DXDF.hook(ses.C, async L => { const out = []; const rest = []; for (let i = 0; i < L.length; i++) { if (L[i].run) out[i] = await L[i].run(L[i].vs).then(v => ({ v }), err => ({ err })); else rest.push(i); } if (rest.length) (await calls(ses, rest.map(i => L[i]))).forEach((r, j) => { out[rest[j]] = r; }); return out; });

  /* ---------- questions of Python ---------- */
  const answer = (K, b) => {
    const p = new Promise(res => { K.deliver = res; });
    if (b.op === 'pyres') { const f = K.pyw; K.pyw = null; if (f) f(b.res); else K.deliver(STOP); return p; } if (K.cut && b.op !== 'file') return Promise.resolve(STOP);
    // a program that the shell starts for Python can put questions too, while the question of the cell is still open
    const outer = K.pyw ? { pyw: K.pyw, qn: K.qn } : null; K.pyw = null; K.asking = true; const q = K.qn = {}; const end = v => { if (K.qn !== q) return; K.asking = !!outer; if (outer) Object.assign(K, outer); if (K.deliver) K.deliver(v); };
    K.srv.handle(b).then(end, e => { if (e === STOP) { end(STOP); return; } if (!e || !e.sql) console.error(e); end({ err: K.srv.errOf(e) }); }); return p;
  };
  const statement = async (K, sql, x = {}) => {
    const X = K.X; if (K.cut || K.late) throw STOP; const h = DX.query({ ws: K.w, wh: '', ses: K.ses, sql, text: x.own ? sql : x.ln || sql, params: x.params || {}, src: NB.src(K.o), by: K.o.ras, cli: 'Databricks Notebook', fast: !X || ++K.cnt > 3, quiet: !X || !!K.o.hush }); if (X) { X.run.ids.push(h.h.id); X.head(); NB.say(); }
    K.query = h; const a = await h.p; if (K.query === h) K.query = null; if (a.canceled) throw STOP; if (a.err) throw a.e; return a.r;
  };
  const serve = K => DXDFX.serve(K.ses, { run: (sql, x) => statement(K, sql, x), data: f => DX.withData(f, K.ses), more: more(K), cache: () => DX.preview(K.w, 'dfcache'), fnDoc: n => { const d = DXDOC[n]; return d && `${n}(${d.a}) - ${d.d}`; } });
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }; const ub64 = s => { const t = atob(s || ''); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
  const own = K => K.view || K.o; const textV = p => { if (p.w === 'multi') return [].concat(p.v === undefined ? p.d : p.v).filter(x => x !== null && x !== undefined).join(','); const v = PM.values({ prm: [p] }).p[p.n]; return v ? (typeof v.v === 'string' ? v.v : DXF.str(v.v, lc(v.t))) : String(p.v === undefined || p.v === null ? '' : p.v); };
  const noW = n => fail('WIDGET_NOT_DEFINED', `No input widget named ${n} is defined.`, '42704');
  // the facts about a notebook that dbutils.notebook.getContext() gives
  const context = K => { const { w, o } = K; const p = OB.path(w, o).replace(/^\/Workspace/, ''); const J = o.job || {}; const id = String(o.file || o.ghost || o.id); const u = o.ras || DX.me(w); const tags = { user: u, orgId: String(w.id), browserHostName: w.host, notebookId: id, notebook_path: p, notebook_id: id, clusterId: 'serverless', browserLanguage: 'en', sparkVersion: 'client.5.7', ...(J.id ? { jobId: String(J.id), currentRunId: String(J.run), multitaskParentRunId: String(J.parent || J.run), taskKey: J.task } : {}) }; return { notebookPath: p, notebookId: id, userName: u, workspaceId: String(w.id), browserHostName: w.host, clusterId: 'serverless', apiUrl: 'https://' + w.host, apiToken: token(K), currentRunId: J.run ? String(J.run) : null, jobId: J.id ? String(J.id) : null, tags }; };

  /* ---------- secrets ----------
     Names of scopes and keys are saved, values never: a value that somebody puts here stays in the memory of this tab. After a reload a made-up value takes its place. */
  const SV = new Map(); const SEC = DX.sec = {
    all: w => { if (!w.sec) { w.sec = w.sample && w.name === 'bestrun-ml' ? { 'sap-connections': { by: 'sam.ito@bestrun.example', at: w.at, keys: { 's4-user': w.at, 's4-password': w.at } } } : {}; save(); } return w.sec; },
    value: (w, s, k) => { const id = `${w.id}|${s}|${k}`; if (!SV.has(id)) { const r = DX.rng(id); SV.set(id, /user$/.test(k) ? 'practice-user-' + DX.num(4, r) : 'practice-' + DX.hex(20, r)); } return SV.get(id); }, put: (w, s, k, v) => { const x = SEC.all(w)[s]; x.keys[k] = now(); SV.set(`${w.id}|${s}|${k}`, v); DX.usec.typed.add(v); save(); },
  };
  /* ---------- MLflow and requests ---------- */
  // every session has a token of its own for the REST API of its workspace. It is never shown and never saved
  const token = K => { if (!K.tok) { K.tok = 'dkea' + DX.hex(32); K.hide.add(K.tok); } return K.tok; };
  const mlf = K => { const { w, o } = K; const J = (o && o.job) || {}; const nb = o ? OB.get(w, String(o.file || o.ghost || o.id)) : null; const g = nb && WF.git(w, nb); return { host: w.host, ws: String(w.id), user: (o && o.ras) || DX.me(w), token: token(K), repl: K.id, cell: K.X ? K.X.c.id : null, nb: nb ? { id: nb.id, path: OB.short(w, nb) } : null, job: J.id ? { id: String(J.id), run: String(J.run) } : null, git: g ? { url: g.git.url || null, provider: g.git.url ? DX.git.provider(g.git.url) : null, commit: (g.git.heads || {})[g.git.head] || null, path: OB.path(w, nb).slice(OB.path(w, g).length + 1), ref: g.git.head || null, kind: 'branch', status: null } : null }; };
  // files of runs and models
  const art = async (K, m) => { try { const r = await DX.ml.file(K.w, m.f, m.u, m.p, m.b === undefined ? undefined : ub64(m.b)); return r.d !== undefined ? { b: b64(DX.ml.bytes(r.d)) } : { v: r.v || [] }; } catch (e) { if (e && e.api) return { code: e.api.code, msg: e.message }; throw e; } };
  const http = async (K, m) => { const U = new URL(m.u); if (!DX.wsAt(U.hostname) && !DX.srv.host(U.hostname) && U.hostname !== DX.net.HOST) return { no: 1 }; if (K.may) { const e = DX.srv.refuse(K.w, K.may, m, U, token(K)); if (e) return { s: 403, h: { 'content-type': 'application/json' }, b: b64(new TextEncoder().encode(JSON.stringify({ error_code: 'PERMISSION_DENIED', message: e }))) }; } const r = await DX.http(m.u, { method: m.m, headers: K.depth === undefined ? m.h : { ...m.h, 'x-mybdc-depth': String(K.depth + 1) }, ...(m.t !== undefined ? { body: m.t } : m.b !== undefined ? { body: ub64(m.b) } : {}), redirect: 'manual' }, { v: {}, tok: token(K), as: K.o && K.o.ras, get cut() { return K.cut; } }); const B = new Uint8Array(await r.arrayBuffer()); if (r.status === 200 && m.m === 'POST' && K.o && !K.quiet && U.pathname.endsWith('/mlflow/runs/create')) NB.newRun(K.w, K.o, K.X, JSON.parse(new TextDecoder().decode(B)).run.info); return { s: r.status, h: Object.fromEntries(r.headers), b: b64(B) }; };
  // the libraries that the registered models of a workspace need
  const flavors = w => { const L = new Set(); if (w.ml) DX.ml.models(w).forEach(f => (f.o.ver || []).forEach(v => (v.libs || []).forEach(n => L.add(n)))); return [...L]; };
  const hide = (K, t) => { K.hide.forEach(v => { if (v.length > 3 && t.includes(v)) t = t.split(v).join('[REDACTED]'); }); return t; };

  const more = K => ({
    egress: m => ({ v: DX.net.out(K.w, m.h, K.depth === undefined ? 'General Compute' : 'MLServing') }), fail: m => fail(m.cls, m.msg, m.state), info: m => ({ v: m.k === 'mlflow' ? mlf(K) : m.k === 'session' ? K.id.replace(/^(.{8})(.{4})(.{4}).*$/, '$1-$2-4$3').padEnd(36, '0').slice(0, 36) : context(K) }),
    delta: m => { if (m.n) { const p = DXL.parse('SELECT * FROM ' + m.n).q.from[0].name; const t = DX.uc(K.w).table(p, K.ses.C, null).t; return { v: !/VIEW/.test(t.type || '') && (!t.fmt || lc(t.fmt) === 'delta') }; } const T = DX.fsx(K.w); const p = WF.norm(m.p); return { v: !!T.stat(`${p}/_delta_log`) }; },
    file: m => { const T = K.fs || (K.fs = DX.fsx(K.w, NB.loc(K.ses), K.o && K.o.root)); const [a, b] = m.a; try { if (m.f === 'read') return { b: b64(WF.bytes(T.read(a))) }; if (m.f === 'write') { T.write(a, ub64(b)); return {}; } return { v: T[m.f](a, b) || null }; } catch (e) { if (e && e.no) return { no: e.no }; throw e; } },
    fs: m => { const r = DX.dbfs(K.w, NB.loc(K.ses))[m.f](...m.a); return m.f === 'head' ? r : { v: r }; },
    widget: m => {
      const o = own(K); const A = o.args || {}; const n = m.n; const L = o.prm || []; const X = K.X; if (X && n) X.r.acc[X.c.id].add(n);
      switch (m.f) {
        case 'add': NB.widget(K.w, o, { w: m.w, n, d: m.d, opts: m.o || [], l: m.l }); return {};
        case 'get': { if (n in A) return { v: A[n] }; const p = L.find(x => x.n === n) || (K.view && (K.o.prm || []).find(x => x.n === n)); return p ? { v: textV(p) } : noW(n); }
        case 'all': return { v: { ...Object.fromEntries(L.map(p => [p.n, textV(p)])), ...A } };
        case 'remove': if (!L.some(x => x.n === n)) noW(n); o.prm = L.filter(x => x.n !== n); save(); return {};
        default: o.prm = []; save(); return {}; } },
    secret: m => { if (m.f === 'udf' || (m.cat ?? null) !== null || (m.sch ?? null) !== null) return DX.usec.ask(K, m); const S0 = SEC.all(K.w); if (m.f === 'scopes') return { v: Object.keys(S0).sort() }; const s = m.scope; const x = S0[s]; if (m.f === 'list') { if (!x) fail('RESOURCE_DOES_NOT_EXIST', `Scope ${s} does not exist!`, '42704'); return { v: Object.keys(x.keys).sort() }; } if (!x || !x.keys[m.key]) fail('RESOURCE_DOES_NOT_EXIST', `Secret does not exist with scope: ${s} and key: ${m.key}`, '42704'); const v = SEC.value(K.w, s, m.key); K.hide.add(v); DX.audit(K.w, 'secrets', 'getSecret', { scope: s, key: m.key }); return { v }; },
    taskval: m => { const J = K.o.job; if (!J || !J.val) return { job: false }; if (m.f === 'set') { J.val.set(m.k, m.v); return {}; } return { job: true, ...J.val.get(m.t, m.k) }; },
    sh: async m => { const s = DX.shell(K.w, K.o, { cwd: m.cwd, env: m.env, py: K }); const X = K.X; const stop = X && X.run.stop; if (X) X.run.stop = () => { s.cut = true; stop(); }; const r = await DX.sh(s, m.c, { stdin: m.stdin }); if (X) X.run.stop = stop; return r; },
    dbg: m => DX.dbg.ask(K, m), http: m => http(K, m), art: m => art(K, m), feat: m => DX.feat.look(K.w, m), automl: m => DX.fc.report(K.w, m), tool: m => DX.tool.ask(K, m), bdc: m => DX.bdc.call(K.w, m, K.o.ras || DX.me(K.w)), judge: m => DX.fm.judge(K.w, m.n, m.a),
    stdin: async m => { if (!K.tin) return { v: '' }; const v = await K.tin.line({ hidden: !!m.h }); if (K.sh.cut) { K.sh.cut = false; K.cut = false; return { cut: true }; } return { v }; },
    nbrun: async m => {
      const T = NB.other(K.w, K.o, m.p); if (!T) fail('RESOURCE_DOES_NOT_EXIST', `Unable to access the notebook "${m.p}". Either it does not exist, or the identity used to run this job lacks the required permissions.`, '42704'); if (OB.lvl(K.w, T, K.o.ras) < 2) fail('PERMISSION_DENIED', `You need the permission Can Run for the notebook "${m.p}".`, '42501');
      const R = DX.jobs.child(K.w, T, { args: m.a, limit: m.t, com: 'serverless', ras: K.o.ras, job: K.o.job && K.o.job.id ? { ...K.o.job, val: null } : undefined }); const y = { k: 'job', id: R.id, n: T.n, st: 'run', at: Date.now() }; const X = K.X; X.add(y); const stop = X.run.stop; X.run.stop = () => { R.stop(); stop(); }; const r = await R.done; X.run.stop = stop; Object.assign(y, { st: r.st, ms: Date.now() - y.at }); NB.say();
      if (K.cut) throw STOP; if (r.st === 'late') fail('NOTEBOOK_RUN_TIMEOUT', 'The run of the notebook took longer than its timeout.', '57014'); if (r.st !== 'ok') fail('NOTEBOOK_RUN_FAILED', 'Workload failed, see run output for details', '58000'); return { v: r.exit === undefined ? null : r.exit };
    },
    act_display: async (m, { D, over }) => { const X = K.X; if (!X) return {}; const t0 = Date.now(); if (!D.top(m.i).cols.length) { X.add({ k: 'ok' }); return {}; } const r = await over(m, n => `SELECT * FROM ${n} LIMIT 10001`); const rows = K.hide.size ? r.rows.map(x => x.map(v => typeof v === 'string' ? hide(K, v) : v)) : r.rows; X.add(NB.table(r.cols, rows, { ms: Date.now() - t0, ...(m.profile ? { prof: 1 } : {}) })); return {}; },
  });

  /* ---------- what a cell prints and shows ---------- */
  const out = (K, k) => {
    const X = K.X; if (!X) { if (K.sink && k.k === 'text') K.sink(k.s, hide(K, k.t)); return; } const wipe = () => { for (let i = X.out.length - 1; i >= 0; i--) if (!/^(perf|df|runs)$/.test(X.out[i].k)) X.out.splice(i, 1); }; // clear_output(wait=True) waits for the next result
    if (k.k === 'clear') { if (k.wait) K.clear = true; else wipe(); NB.say(); return; } if (K.clear) { K.clear = false; wipe(); }
    if (k.k === 'text') X.add({ k: 'text', s: k.s, t: hide(K, k.t) }); else if (k.k === 'html') X.add({ k: 'html', id: uid(), h: hide(K, k.h) }); else X.add(k);
  };
  // Cancel: a statement stops at once, Python at its next step. Code that does not react loses its session
  const cancel = (K, X) => { K.cut = true; if (K.query) K.query.cancel(); DX.dbg.cut(K); clearTimeout(K.kill); K.kill = setTimeout(() => { if (K.X !== X) return; X.lost = true; dead(K, 'stopped'); }, 9000); };
  const python = async (X, src, id) => {
    const { w, o, r, run, c } = X; const nb = X.nb || o; const K = kernel(w, nb);
    if (K.st !== 'on') { run.wait = 'Starting Python'; NB.say(); const s = await Promise.race([K.up.then(() => '', e => e.message || 'Python could not start.'), new Promise(res => { run.stop = () => res(STOP); })]); run.stop = null; run.wait = ''; if (s === STOP) return 'stop'; if (s) { X.add({ k: 'err', n: 'PythonNotAvailable', m: s }); return 'err'; } } if (run.cut) return 'stop';
    const C = K.ses.C; const names = {}; (r.newdf || []).forEach(n => { const t = C.temp[lc(n)]; if (t) { const a = `#n${++K.nm}`; C.temp[a] = t; names[n] = a; } }); r.newdf = []; Object.assign(K, { X, cut: false, late: false, cnt: 0, clear: false, view: X.nb ? o : null }); run.stop = () => cancel(K, X);
    const dbg = run.dbg ? DX.dbg.open(X, K) : undefined; const res = await send(K, { t: 'run', cell: id || c.id, src, limit: 10, names, dbg, models: flavors(w) }); run.stop = null; tidy(K); if (dbg) DX.dbg.done(nb); K.X = null; K.view = null; K.at = Date.now(); if (res.env) [K.env, K.cwd] = res.env; r.vars = null; if (X.nb) { nb.cat = C.cat; nb.sch = C.sch; } else { o.cat = C.cat; o.sch = C.sch; }
    if (res.df && res.df.length) { const y = X.out.find(z => z.k === 'df'); if (y) { res.df.forEach(d => { const i = y.l.findIndex(z => z.n === d.n); if (i < 0) y.l.push(d); else y.l[i] = d; }); } else X.out.splice(X.out[0] && X.out[0].k === 'perf' ? 1 : 0, 0, { k: 'df', l: res.df }); }
    switch (res.st) {
      case 'ok': return 'ok'; case 'stop': return 'stop'; case 'restart': renew(K); return 'ok';
      case 'exit': X.add({ k: 'exit', t: hide(K, res.v) }); r.exit = res.v; return 'ok';
      case 'dead': if (X.lost) { X.add({ k: 'text', s: 'err', t: 'Python did not react to Cancel, so its session was ended. The variables are gone.\n' }); return 'stop'; } if (run.cut) return 'stop'; X.add({ k: 'err', n: 'PythonSessionEnded', m: `The Python session ended: ${res.m}` }); return 'err';
      default: { X.add({ k: 'err', n: res.n, m: hide(K, res.m || ''), tb: res.tb ? hide(K, res.tb) : '', ...(res.at ? { at: res.at } : {}), ...((res.near || []).length ? { nr: res.near } : {}) }); if (res.ln && !X.nb) { const L = src.split('\n'); const a = L.slice(0, res.ln - 1).reduce((n, l) => n + l.length + 1, 0) + run.from; const l = L[res.ln - 1] || ''; const p = l.length - l.trimStart().length; if (l.trim()) DX.codeErr(NB.key(o, c), { from: a + p, to: a + l.trimEnd().length, msg: `${res.n}: ${(res.m || '').split('\n')[0]}` }); } return 'err'; } }
  };
  // the debugger at the error of a cell. False: Python does not know this error any more
  const after = async (X, id) => { const K = MINE.get('nb:' + X.o.id); if (!K || K.st !== 'on' || K.X) return false; const { run } = X; Object.assign(K, { X, cut: false, late: false, cnt: 0, clear: false, view: null }); run.stop = () => cancel(K, X); const dbg = DX.dbg.open(X, K, true); const r = await send(K, { t: 'after', cell: id, dbg }); run.stop = null; tidy(K); K.X = null; K.at = Date.now(); DX.dbg.done(X.o); return r === true || (!!r && r.st === 'dead'); };
  // the text for Python: the word %python goes away, the lines keep their numbers
  const plain = (text, m) => m && m.k === 'python' ? text.slice(0, m.s) + text.slice(m.e).replace(/^[ \t]/, '') : text;

  /* ---------- %run: all cells of another notebook in the same session, with their results in this cell ---------- */
  NB.other = (w, o, path) => { const p = String(path).trim(); if (o.gits) { const g = o.gits(p); if (g) return g; } const x = WF.at(w, WF.norm(p[0] !== '/' ? p : WF.known(p) ? p : '/Workspace' + p, OB.path(w, OB.up(w, o)))); return x && x.t === 'notebook' ? x : null; };
  const words = s => { const L = []; const re = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|((?:\\.|[^\s"'])+)/g; let m; let at = 0; while ((m = re.exec(s))) { const v = m[1] !== undefined ? m[1].replace(/\\(["\\])/g, '$1') : m[2] !== undefined ? m[2].replace(/\\(['\\])/g, '$1') : m[3]; if (m.index === at && L.length && at) L[L.length - 1] += v; else L.push(v); at = re.lastIndex; } return L; };
  const include = async (X, deep = 0) => {
    const { w, o, text, m } = X; const nb = X.nb || o; const err = (n, t) => { X.add({ k: 'err', n, m: t }); return 'err'; }; if (text.slice(m.rest).split('\n').some(l => l.trim() && !/^\s*#/.test(l))) return err('SyntaxError', '%run must be in a cell by itself, because it runs the entire notebook inline.');
    const i = m.arg.search(/\s\$[\w.-]+\s*=/); const path = words(i < 0 ? m.arg : m.arg.slice(0, i)).join(' '); const args = {}; if (i >= 0) for (const z of m.arg.slice(i).matchAll(/\$([\w.-]+)\s*=\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\S+)/g)) args[z[1]] = words(z[2])[0] || '';
    if (!path) return err('UsageError', 'Write the path of a notebook behind %run, for example %run ./helpers'); const T = NB.other(w, o.base || o, path); if (!T || !OB.see(w, T)) return err('NotebookNotFound', `Notebook not found: ${path}. Use a relative path (./Notebook or ../folder/Notebook) or an absolute path (/folder/Notebook), and check that it is correct.`); if (deep > 20 || T.id === nb.id) return err('RecursionError', `The notebook “${T.n}” runs itself with %run.`);
    const view = Object.assign(Object.create(nb), { lang: T.lang, prm: [], args, base: T });
    for (const x of T.cells) {
      const k = NB.kind(T, x); if (k === 'md' || !x.t.trim() || NB.skips(x)) continue; if (X.run.cut) return 'stop'; const m2 = NB.magic(x.t); const Y = { ...X, o: view, nb, text: x.t, m: m2 }; let st;
      if (k === 'scala' || k === 'r') { X.add({ k: 'err', n: 'UnsupportedLanguage', m: `${NB.LN[k]} does not run on the serverless compute of SAP Databricks. Use Python or SQL.` }); st = 'err'; } else if (k === 'sql') { st = await NB.sqlCell(Y); nb.cat = view.cat; nb.sch = view.sch; } else if (k === 'run') st = await include(Y, deep + 1); else if (k === 'fs') st = await files(Y); else if (k === 'sh') st = await shell(Y); else st = await python(Y, plain(x.t, m2), x.id);
      if (st !== 'ok' || X.out.some(y => y.k === 'err')) return st === 'ok' ? 'err' : st; if (X.r.exit !== undefined) break;
    } return 'ok';
  };

  /* ---------- %fs and %sh ---------- */
  const FC = [{ n: 'path', t: 'string' }, { n: 'name', t: 'string' }, { n: 'size', t: 'bigint' }, { n: 'modificationTime', t: 'bigint' }];
  const files = async X => {
    const D = DX.dbfs(X.w, NB.loc(NB.ses(X.w, X.nb || X.o))); const bad = m => { X.add({ k: 'err', n: 'ExecutionError', m }); return 'err'; };
    for (const l of X.text.slice(X.m.e).split('\n')) { const a = words(l.trim()); if (!a.length || a[0][0] === '#') continue; const [f, ...z] = a; const yes = v => /^(true|-r|--recurse=true|--overwrite=true)$/i.test(v || '');
      if (f === 'help') { X.add({ k: 'text', s: 'out', t: 'ls <directory>\nhead <file> [maxBytes]\ncp <from> <to> [true]\nmv <from> <to> [true]\nrm <path> [true]\nmkdirs <directory>\nput <file> <text> [true]\n' }); continue; } if (/^(mount|mounts|unmount|updateMount|refreshMounts)$/.test(f)) return bad(`dbutils.fs.${f} is not supported on serverless compute. Use volumes of Unity Catalog to work with files.`);
      const need = { ls: 1, head: 1, rm: 1, mkdirs: 1, cp: 2, mv: 2, put: 2 }[f]; if (!need) return bad(`Unknown command: ${f}. %fs knows ls, head, cp, mv, rm, mkdirs, put and help.`); if (z.length < need) return bad(`%fs ${f} needs ${need === 1 ? 'a path' : f === 'put' ? 'a path and a text' : 'two paths'}.`);
      try { const t0 = Date.now(); const r = await DX.withData(() => f === 'head' ? D.head(z[0], Number(z[1]) || 65536) : f === 'ls' || f === 'mkdirs' ? D[f](z[0]) : f === 'rm' ? D.rm(z[0], yes(z[1])) : D[f](z[0], z[1], yes(z[2]))); if (f === 'ls') X.add(NB.table(FC, r.map(y => [y.path, y.name, y.size, y.at]), { ms: Date.now() - t0 })); else X.add({ k: 'text', s: 'out', t: f === 'head' ? `${r.cut ? `[Truncated to first ${Number(z[1]) || 65536} bytes]\n` : ''}${r.v}\n` : `${f === 'put' ? `Wrote ${new TextEncoder().encode(z[1]).length} bytes.\n` : ''}${r}\n` }); } catch (e) { if (!e || !e.sql) throw e; return bad(e.msg); } }
    return 'ok';
  };
  const shell = async X => { const { w, run, m, text } = X; const o = X.nb || X.o; const K = MINE.get('nb:' + o.id); const e = /^\s*-e\b/.test(m.body); const s = DX.shell(w, o, K && K.env ? { env: K.env, cwd: K.cwd } : {}); run.stop = () => { s.cut = true; }; const r = await DX.sh(s, text.slice(m.from).replace(/^\s*-e\b/, ''), { put: (t, k) => X.add({ k: 'text', s: k, t }) }); run.stop = null; if (s.cut) return 'stop'; if (e && r.code) { X.add({ k: 'err', n: 'CalledProcessError', m: `The command returned the exit code ${r.code}.` }); return 'err'; } return 'ok'; };
  // python and pip of the shell. s.py: the session waits for the shell, so the work goes back as an answer
  const ready = async s => { if (s.py) return s.py; const K = kernel(s.w, s.o); await K.up; if (K.X || K.busy) throw new Error('The Python session is busy. Wait until the running cell is done.'); return K; };
  // the text of a program and of its own modules: the worker loads the libraries that they import
  const texts = async (s, x) => { const T = s.fs; const [a, b] = x.argv; const seen = new Set(); const out = []; const rd = async p => { if (seen.has(p) || seen.size > 80) return; seen.add(p); const st = T.stat(p); if (!st || st.dir || st.size > 1e6) return; const t = WF.text(await s.data(() => T.read(p))) || ''; out.push(t); const d = WF.up(p); for (const m of t.matchAll(/^[ \t]*(?:from|import)[ \t]+(\.*[A-Za-z_][\w.]*)/gm)) { const n = m[1].replace(/^\./, '').replace(/\./g, '/'); await rd(`${d}/${n}.py`); await rd(`${d}/${n}/__init__.py`); } }; try { if (a === '-c') out.push(b || ''); else if (a === '-m') { out.push(`import ${(b || '').split('.')[0]}`); if (b === 'pytest') { const go2 = async (p, n) => { for (const f of T.list(p)) { const q = p === '/' ? '/' + f : `${p}/${f}`; const st = T.stat(q); if (st && st.dir && n < 3 && f[0] !== '.') await go2(q, n + 1); else if (/\.py$/.test(f)) await rd(q); } }; await go2(x.cwd, 0); } } else { const f = x.argv.find(z => z[0] !== '-'); if (f) await rd(WF.norm(f, x.cwd)); } } catch (e) { if (!e.no) throw e; } return out.join('\n'); };
  const script = async (s, x) => { try { const K = await ready(s); const r = s.py ? await back(K, [{ script: x }]) : await send(K, { t: 'py', b: [{ script: x }], src: await texts(s, x) }); const y = Array.isArray(r) ? r[0] : r; return y.err ? y.err.msg : y.v ? y.v : y.m || 'The Python session ended.'; } catch (e) { return e.message; } };
  const pip = async (s, line, sink) => { if (s.py) return 'pip cannot install while a cell of Python runs. Write %pip install in a cell of its own.'; let K; try { K = await ready(s); } catch (e) { return e.message; } Object.assign(K, { sink, busy: true }); const r = await send(K, { t: 'pip', line }); Object.assign(K, { sink: null, busy: false }); return r.st === 'dead' ? r.m : !!r.ok; };

  /* ---------- a cell ---------- */
  const cell = X => { const { o, text, m } = X; const k = NB.kind(o, text); return k === 'run' ? include(X) : k === 'fs' ? files(X) : k === 'sh' ? shell(X) : python(X, plain(text, m)); };

  /* ---------- help while typing ---------- */
  const KW = 'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case'.split(' ');
  const BI = 'abs all any bool bytes dict dir enumerate filter float format getattr hasattr int isinstance len list map max min next object open print range repr reversed round set setattr sorted str sum super tuple type zip'.split(' '); const GIV = { spark: 'variable', dbutils: 'variable', display: 'function', displayHTML: 'function', sql: 'function', table: 'function', udf: 'function' };
  const free = w => K => !!K && K.st === 'on' && !K.X && K.w === w; const live = (w, o) => { const K = MINE.get('nb:' + o.id); return free(w)(K) ? K : null; };
  // names that the notebook itself makes: they are offered before Python runs
  const seen = o => { const N = new Map(); o.cells.forEach(c => { if (NB.kind(o, c) !== 'python') return; for (const m of c.t.matchAll(/^[ \t]*(?:(?:async\s+)?def\s+(\w+)|class\s+(\w+)|from\s+[\w.]+\s+import\s+([\w ,]+)|import\s+([\w., ]+)|((?:\w+\s*,\s*)*\w+)\s*(?::[^=\n]+)?=(?!=))/gm)) { if (m[1]) N.set(m[1], 'function'); else if (m[2]) N.set(m[2], 'class'); else (m[3] || m[4] || m[5]).split(',').forEach(x => { const n = x.trim().split(/\s+as\s+/).pop().split('.')[0]; if (/^\w+$/.test(n)) N.set(n, m[5] ? 'variable' : 'module'); }); } }); return N; };
  const complete = (w, o) => async x => {
    const t = x.state.doc.toString(); const b = x.matchBefore(/[A-Za-z_][\w.]*|\[\s*['"][^'"\]]*/); if (!x.explicit && !b) return null; const before = t.slice(0, x.pos).split('\n').pop(); if (/#/.test(before.replace(/"[^"]*"|'[^']*'/g, ''))) return null;
    const K = live(w, o); if (K) { const r = await call(K, 'complete', t, x.pos); if (r && r.l.length) return { from: r.from, options: r.l.map(y => ({ label: y.l, type: y.k })), validFor: /^\w*$/ }; if (/[.[]/.test(b ? b.text : '')) return null; } if (!b || /[.[]/.test(b.text)) return null;
    const L = new Map([...KW.map(n => [n, 'keyword']), ...BI.map(n => [n, 'function']), ...Object.entries(GIV), ...seen(o)]); return { from: b.from, options: [...L].map(([label, type]) => ({ label, type, boost: type === 'keyword' ? -1 : 0 })), validFor: /^\w*$/ };
  };
  const lint = (w, o) => async v => { const t = v.state.doc.toString(); const K = live(w, o); if (!K || !t.trim()) return []; const r = await call(K, 'lint', t); if (!r || v.state.doc.toString() !== t) return []; const l = v.state.doc.line(Math.max(1, Math.min(v.state.doc.lines, r.ln))); const a = Math.min(l.to, l.from + r.col); return [{ from: a >= l.to && l.to > l.from ? l.to - 1 : a, to: Math.max(a, l.to), severity: 'error', message: `SyntaxError: ${r.m}` }]; };
  const format = async (w, o, src) => { const K = kernel(w, o); await K.up; const r = await send(K, { t: 'format', src }); if (r.e || r.st === 'dead') throw new Error(r.e || r.m); return r.v; };

  // python in the web terminal: it prints while it runs, reads what the person types and stops with Ctrl+C. Gives what py/_tty.py returns
  const tty = async (s, io, f, a, src) => {
    const K = await ready(s); Object.assign(K, { cut: false, late: false, busy: true, tin: io.tin, sh: s, sink: (k, t) => (k === 'err' ? io.err : io.out)(t) }); let since = 0; const t = setInterval(() => { if (!s.cut || K.cut) { if (since && !s.cut) since = 0; if (since && Date.now() - since > 9000) dead(K, 'Python did not react to Ctrl+C, so its session was ended.'); return; } K.cut = true; since = Date.now(); if (K.query) K.query.cancel(); }, 60);
    try { const r = await send(K, { t: 'tty', f, a, src }); if (r && r.st === 'dead') { io.err(r.m + '\n'); return 1; } return r; } finally { clearInterval(t); Object.assign(K, { cut: false, busy: false, tin: null, sink: null, at: Date.now() }); } };
  DX.py = { srv, cell, after, script, tty, texts, pip, start: (w, o) => kernel(w, o).up, format, complete, lint, check: async (w, o, src) => { const K = live(w, o); return K ? call(K, 'lint', src) : undefined; }, end: id => { const K = MINE.get('nb:' + id); if (K) dead(K, 'The session has ended.'); }, on: o => { const K = MINE.get('nb:' + o.id); return !!K && K.st === 'on'; }, vars: async (w, o) => { const K = live(w, o); return K ? call(K, 'variables') : null; }, help: async (w, o, t, p) => { const K = live(w, o); return K ? call(K, 'signature', t, p) : null; }, words };
})();
