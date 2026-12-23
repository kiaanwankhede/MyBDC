/* Model serving of SAP Databricks: endpoints that answer requests with registered models, foundation models or external models. No screens and no REST paths here (dbx-srv-ui.js, dbx-api-srv.js).
   State: w.srv = { <name>: endpoint }. An endpoint has the configuration that answers (cfg) and the one that is being deployed (pend).
   A registered model runs in a hidden Python session: DX.py.srv on this side, py/_srv.py on the other one. Language models (s.fm, s.ext) are answered by js/dbx-fm.js.
   Browser store: sm:<endpoint id> the numbers of each minute, sl:<served entity id> the logs, su:<workspace id> requests for system.serving.endpoint_usage. */
'use strict';
(() => {
  const SV = DX.srv = {}; const ML = DX.ml; const AP = DX.api; const { stop } = AP; const MIN = 60000; const HOUR = 60 * MIN;
  const lc = s => String(s).toLowerCase(); const canon = s => lc(s).replace(/[-_.]+/g, '-'); const sleep = ms => new Promise(ok => setTimeout(ok, ms * SV.pace)); SV.pace = 1; // tests make the steps shorter
  // Python runs in a worker, and a page that was opened as a file has none
  SV.python = () => /^https?:$/.test(location.protocol);

  /* ---------- compute ----------
     u: DBU in one hour for each request at the same time (CPU) or for each copy of the model (GPU) */
  SV.TYPES = [
    { v: 'CPU', l: 'CPU', d: '4 GB of memory for each concurrent request', u: 1 }, { v: 'CPU_MEDIUM', l: 'CPU Medium', d: '8 GB of memory for each concurrent request', u: 2 }, { v: 'CPU_LARGE', l: 'CPU Large', d: '16 GB of memory for each concurrent request', u: 4 },
    { v: 'GPU_SMALL', l: 'GPU Small', d: '1 x T4, 16 GB of GPU memory', u: 10.48, g: 1 }, { v: 'GPU_MEDIUM', l: 'GPU Medium', d: '1 x A10G, 24 GB of GPU memory', u: 20, g: 1 }, { v: 'MULTIGPU_MEDIUM', l: 'GPU Medium x 4', d: '4 x A10G, 96 GB of GPU memory', u: 112, g: 1 },
    { v: 'GPU_MEDIUM_8', l: 'GPU Medium x 8', d: '8 x A10G, 192 GB of GPU memory', u: 290.8, g: 1 }, { v: 'GPU_LARGE', l: 'GPU Large', d: '1 x L40S, 48 GB of GPU memory', u: 45.2, g: 1 }];
  SV.SIZES = { Small: { c: [4, 4], g: [1, 1] }, Medium: { c: [8, 16], g: [1, 4] }, Large: { c: [16, 64], g: [4, 8] } };
  const typeOf = SV.typeOf = v => SV.TYPES.find(t => t.v === v) || SV.TYPES[0];
  // [least, most] requests at the same time, or copies on a GPU
  SV.range = s => { const g = typeOf(s.wt).g; const [a, b] = s.size ? SV.SIZES[s.size][g ? 'g' : 'c'] : [s.min || 0, s.max || 4]; return [s.zero ? 0 : a, b]; };
  SV.dbu = s => SV.range(s).map(n => Math.round(n * typeOf(s.wt).u * 100) / 100);
  const span = ([a, b]) => a === b ? String(a) : `${a}-${b}`; SV.span = span;

  /* ---------- endpoints and who may do what ---------- */
  const all = SV.all = w => Object.values(w.srv || {}); const FM = () => DX.fm; // it is loaded after this file
  // the endpoints databricks-* of the foundation models are not in the state: every workspace has them
  SV.get = (w, n) => (Object.prototype.hasOwnProperty.call(w.srv || {}, n) ? w.srv[n] : /^databricks-/.test(n) ? FM().ep(w, n) : null); SV.byId = (w, id) => all(w).find(e => e.id === id) || FM().eps(w).find(e => e.id === id) || null;
  const RANK = { VIEW: 1, QUERY: 2, MANAGE: 3 }; const lvl = SV.lvl = (w, E, p = DX.me(w)) => { if (E.by === p || DX.perm(w, p) === 'admin') return 3; const L = [p, ...DX.groupsOf(DX.accOf(w), p)]; return Math.max(0, ...E.acl.filter(a => L.includes(a.who) || a.who === 'account users' || a.who === 'users').map(a => RANK[a.l] || 0)); };
  SV.list = (w, p) => all(w).filter(E => lvl(w, E, p) > 0); SV.wide = (w, p) => [...SV.list(w, p), ...FM().eps(w)];
  // what an entity is: agent (a supervisor of the Agents page), custom (a registered model), token (paid by the token), pt (provisioned throughput) or ext (a model of another provider)
  const kind = SV.kind = s => s.sup ? 'agent' : s.ext ? 'ext' : !s.fm ? 'custom' : s.pt || s.mu ? 'pt' : 'token'; SV.kindOf = E => { const C = E.cfg || E.pend; return C && C.ents.length ? kind(C.ents[0]) : 'custom'; };
  SV.task = E => E.task || (() => { const C = E.cfg || E.pend; const s = C && C.ents[0]; return !s ? '' : s.ext ? s.ext.task : s.fm ? FM().task(FM().of(s)) : s.task || ''; })();
  SV.ready = E => !!E.cfg && !!E.on && !E.stop; const UP = { IN_PROGRESS: 'Updating', UPDATE_FAILED: 'Update failed', UPDATE_CANCELED: 'Update canceled' };
  SV.state = E => { const ok = SV.ready(E); return { ok, t: ok ? 'Ready' : 'Not ready', s: UP[E.up] || (E.stop ? 'Stopped' : ''), k: E.up === 'IN_PROGRESS' ? (ok ? 'ok' : 'run') : ok ? 'ok' : E.stop && E.up === 'NOT_UPDATING' ? 'stop' : 'bad' }; };
  SV.entName = (p, v) => `${p.split('.').pop()}-${v}`; SV.url = (w, E) => E.ro ? `https://${E.id}.serving.${w.host.split('.').slice(1).join('.')}/${w.id}/serving-endpoints/${E.n}/invocations` : `https://${w.host}/serving-endpoints/${E.n}/invocations`;
  SV.href = (w, E) => DX.href('ml/serving/' + encodeURIComponent(E.n), w);
  const ents = E => [...(E.cfg ? E.cfg.ents : []), ...(E.pend ? E.pend.ents : [])];
  // the endpoints that serve a model (p is its name in three parts), or one version of it
  SV.of = (w, p, v) => { const n = Array.isArray(p) ? p.join('.') : p; return SV.wide(w).filter(E => (E.cfg || E.pend) && (E.cfg || E.pend).ents.some(s => lc(s.ent) === lc(n) && (!v || String(s.ver) === String(v)))); };
  const audit = (w, act, E, prm, user) => DX.audit(w, 'serverlessRealTimeInference', act, { name: E.n, ...prm }, user); const conf1 = C => C ? JSON.stringify({ served_models: C.ents.map(s => `${s.ent}/${s.ver}`), traffic_config: C.routes }) : '';
  const ev = (E, t, m, s) => { E.ev.unshift({ at: Date.now(), t, m, ...(s ? { s: s.n } : {}) }); if (E.ev.length > 120) E.ev.length = 120; }; const say = () => { save(); if (CTX && CTX.product === 'dbx') render(); };

  /* ---------- logs of the served entities ---------- */
  const LOGS = new Map(); const LK = s => 'sl:' + s.id; const logOf = async s => { if (!LOGS.has(s.id)) LOGS.set(s.id, (await DX.store.load(LK(s))) || { b: '', s: '' }); return LOGS.get(s.id); }; SV.logs = s => { const l = LOGS.get(s.id); if (!l) logOf(s).then(() => { if (CTX && CTX.product === 'dbx') render(); }); return l || null; }; SV.logNow = logOf;
  DX.stale.push(k => { if (k.startsWith('sl:')) LOGS.delete(k.slice(3)); if (k.startsWith('sm:')) NUM.delete(k.slice(3)); });
  // k: b = the build of the container image, s = the model server. Only the newest lines of the server stay
  const logs = async (s, k, text, fresh) => { const l = await logOf(s); l[k] = fresh ? text : l[k] + text; if (l[k].length > 60000) l[k] = '…\n' + l[k].slice(-50000).replace(/^[^\n]*\n/, ''); DX.store.put(LK(s), l); };
  const line = (s, lev, t) => { const d = new Date().toISOString(); return `[${s.id.slice(0, 5)}] [${d.slice(0, 10)} ${d.slice(11, 19)} +0000] [${lev}] ${t}\n`; };

  /* ---------- the hidden Python session ----------
     Requests wait in a line: each one gets the session for itself. HAVE: the models that the session has loaded */
  const HAVE = new Map(); const LINE = new Map(); const at2 = (w, d) => w.id + ':' + (d || 0); const turn = (w, f, d) => { const p = (LINE.get(at2(w, d)) || Promise.resolve()).then(f); LINE.set(at2(w, d), p.catch(() => {})); return p; }; const LIMIT = 300000;
  const loaded = (w, d) => { const id = DX.py.srv.id(w, d); const h = HAVE.get(at2(w, d)); if (h && h.id === id) return h.set; const n = { id, set: new Set() }; HAVE.set(at2(w, d), n); return n.set; };
  const ask = async (w, m, sink, d, may) => { await DX.py.srv.up(w, d); let t = 0; const late = new Promise(ok => { t = setTimeout(() => { DX.py.srv.end(w, 'late', d); ok({ late: true }); }, LIMIT); }); try { const r = await Promise.race([DX.py.srv.ask(w, m, sink, d, may), late]); return r && r.st === 'dead' ? { late: r.m === 'late', dead: r.m } : r; } finally { clearTimeout(t); } };
  // environment variables: {{secrets/scope/key}} becomes the value of the secret, which stays in the memory of this tab
  const PLAIN = new Map(); const STARS = '********'; const hidden = SV.hidden = k => /(pass(word|wd)?|pwd|secret|token|api_?key|credential)/i.test(k); SV.isRef = v => /^\{\{\s*secrets\/[^/{}]+\/[^/{}]+?\s*\}\}$/.test(v);
  // a variable that looks like a password is not saved: after a reload the endpoint gets a made-up value for it. old: the entity that had the variable before
  SV.keepEnv = (id, env, old) => Object.fromEntries(Object.entries(env || {}).map(([k, v]) => { if (!hidden(k) || SV.isRef(v) || v === '') return [k, v]; if (v === STARS && old) v = PLAIN.get(old + '|' + k) || ''; if (v) PLAIN.set(id + '|' + k, v); return [k, '']; })); SV.envSeen = (s, k) => (s.env[k] === '' && hidden(k) ? STARS : s.env[k]);
  // the keys of an external model: a reference to a secret is saved, a value that was typed in stays in this tab
  const KEYF = /_plaintext$/; SV.keepKeys = (id, o, old) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => { if (v && typeof v === 'object' && !Array.isArray(v)) return [k, SV.keepKeys(id, v, old)]; if (!KEYF.test(k)) return [k, v]; if ((v === STARS || v === '') && old) v = PLAIN.get(old + '|' + k) || ''; if (v) PLAIN.set(id + '|' + k, v); return [k, '']; }));
  // is every secret of an external model there, and may the creator of the endpoint read it? The text says what is wrong
  SV.keysBad = (w, s, by) => { const go = o => { for (const v of Object.values(o || {})) { if (v && typeof v === 'object') { const z = go(v); if (z) return z; } else if (SV.isRef(v)) { const m = /^\{\{\s*secrets\/([^/{}]+)\/([^/{}]+?)\s*\}\}$/.exec(v); const A = DX.sec.all(w); if (!A[m[1]] || !(m[2] in A[m[1]].keys)) return `The secret ${m[1]}/${m[2]} does not exist.`; if (!DX.sec.lvl(w, m[1], by)) return `${by} needs the permission READ on the secret scope "${m[1]}".`; } } return ''; }; return go(s.ext.cfg); };
  const envOf = (w, s, by) => Object.fromEntries(Object.entries(s.env || {}).map(([k, v]) => { const m = /^\{\{\s*secrets\/([^/{}]+)\/([^/{}]+?)\s*\}\}$/.exec(v); if (!m) return [k, PLAIN.get(s.id + '|' + k) ?? (v === '' && hidden(k) ? 'practice-' + DX.hex(20, DX.rng(s.id + k)) : v)]; const A = DX.sec.all(w); if (!A[m[1]] || !(m[2] in A[m[1]].keys)) throw new Error(`The secret ${m[1]}/${m[2]} of the environment variable ${k} does not exist.`); if (!DX.sec.lvl(w, m[1], by)) throw new Error(`${by} needs the permission READ on the secret scope "${m[1]}".`); return [k, DX.sec.value(w, m[1], m[2])]; }));

  /* ---------- the environment of a model ---------- */
  const modelOf = (w, s) => { const u = DX.uc(w); const p = s.ent.split('.'); const m = u.get('MODEL', p); const v = m && (m.ver || []).find(x => String(x.v) === String(s.ver)); return v ? { m, v, p } : null; }; SV.modelOf = modelOf;
  const LIBS = () => { const m = new Map(DX.nbEnv.libs({ k: 'ml', v: '5' }).map(([n, v]) => [canon(n), v])); if (!m.has('mlflow')) m.set('mlflow', m.get('mlflow-skinny') || ''); return m; };
  // what the model needs: [{ n, v (version that it asks for), has (version that is there) }], from its requirements.txt
  const reqs = async f => { const t = await ML.readVer(f.m, f.v, 'requirements.txt').catch(() => null); if (t === null) return null; const L = LIBS(); return (typeof t === 'string' ? t : new TextDecoder().decode(t)).split('\n').map(l => l.replace(/(^|\s)#.*$/, '').trim()).filter(l => l && l[0] !== '-').map(l => { const m = /^([\w.-]+)(?:\[[^\]]*\])?\s*(.*)$/.exec(l) || [0, l, '']; const q = /==\s*([\w.+]+)/.exec(m[2]); return { l, n: m[1], v: q ? q[1] : '', has: L.get(canon(m[1])) || '' }; }); };

  /* ---------- a deployment ----------
     Four stages: preparing the model, building the image, getting compute, starting the model. One tab does it; after a reload it starts again */
  const RUN = new Map(); const DONE = 'DEPLOYMENT_READY'; const cause = m => /No module named/.test(m) ? 'Model failed to load due to a missing Python dependency. See Service Logs for details.' : 'Model server failed to load the model. See Service Logs for details.';
  const build = async (w, s, f, again) => {
    if (again) { await logs(s, 'b', 'The build of the model container image was skipped, because the image is there already.\n', true); return ''; } const need = f && await reqs(f);
    if (!need) { await sleep(1200); return ''; } if (!need.some(r => canon(r.n) === 'mlflow')) { await logs(s, 'b', 'ERROR: unsupported model. The requirements of the model do not contain mlflow, and the model server needs it.\n', true); return 'Container creation failed. Please see build logs for more information.'; }
    const more = need.filter(r => !r.has); const other = need.filter(r => r.has && r.v && r.v !== r.has); const list = need.map(r => `  ${r.l}`).join('\n'); const head = `Python 3.12.3\nRequirements of the model:\n${list}\n`; const note1 = other.map(r => `Note: this practice copy uses ${r.n} ${r.has} instead of ${r.v}.\n`).join('');
    if (!more.length) { await logs(s, 'b', `Express deployment: the environment was there before. Models with the same requirements share it, so no container image was built.\n\n${head}${note1}`, true); return ''; }
    await logs(s, 'b', 'Build in progress - build logs are only available once the model container has been built.\n', true); say(); await sleep(2500); let r = { ok: true, log: more.map(x => `Collecting ${x.l}\n`).join('') };
    if (SV.python()) { try { r = await turn(w, () => ask(w, { pip: 'pip install ' + more.map(x => `"${x.l}"`).join(' ') })); } catch (e) { r = { ok: false, log: `ERROR: ${e.message}\n` }; } if (!r || r.log === undefined) r = { ok: false, log: 'ERROR: the build was ended.\n' }; }
    await logs(s, 'b', `#1 [1/4] Preparing the files of ${s.ent} version ${s.ver}\n#2 [2/4] ${head}${note1}#3 [3/4] pip install -r requirements.txt\n${r.log.replace(/^Note: you may need to restart.*\n?/gm, '').replace(/^/gm, '   ').trimEnd()}\n${r.ok ? '#4 [4/4] Saving the image: done\n' : 'The build of the container image failed.\n'}`, true);
    return r.ok ? '' : 'Container build failed. Cause: user_pip_resolution. See Build Logs for details.';
  };
  const start = async (w, E, s, f) => {
    await logs(s, 's', line(s, 'INFO', 'Starting the model server') + line(s, 'INFO', `Loading ${s.ent}, version ${s.ver}`)); let env; try { env = envOf(w, s, E.by); } catch (e) { await logs(s, 's', line(s, 'ERROR', e.message)); return cause(''); } if (!SV.python()) { await logs(s, 's', line(s, 'WARNING', 'The page was opened as a file, so there is no Python that could load the model.')); return ''; }
    const r = await put(w, E, s, f, env); if (!r.err) { await logs(s, 's', line(s, 'INFO', `The model is loaded (${(r.ms / 1000).toFixed(1)} s). Waiting for requests`)); return ''; }
    await logs(s, 's', (r.tb ? r.tb.trim() + '\n' : '') + line(s, 'ERROR', `An error occurred while loading the model: ${r.err}`)); return cause(r.err);
  };
  /* ---------- what a served model may use ----------
     The model does not run with the rights of a person: it gets the resources that were logged with it, in the name of the person who made the endpoint.
     A token of its own in the environment (DATABRICKS_TOKEN) has the rights of that token. */
  const ABOUT = new Map(); const about = async (s, f) => { let r = ABOUT.get(s.id); if (!r && f) { r = {}; try { const t = await ML.readVer(f.m, f.v, 'MLmodel'); const m = Yaml.parse(typeof t === 'string' ? t : new TextDecoder().decode(t)).v || {}; r = { res: (m.resources || {}).databricks, task: (m.metadata || {}).task }; } catch (e) { /* a model without this file has no resources */ } ABOUT.set(s.id, r); s.task = typeof r.task === 'string' ? r.task : ''; } return r || {}; };
  const rights = async (E, s, f, env) => { const { res } = await about(s, f); const L = k => ((res || {})[k] || []).map(x => String(x.name)); return { by: E.by, n: s.ent, v: s.ver, own: !!(env.DATABRICKS_TOKEN || env.DATABRICKS_CLIENT_SECRET), endpoint: L('serving_endpoint'), function: L('function'), table: L('table'), index: L('vector_search_index'), warehouse: L('sql_warehouse') }; };
  const KIND = { endpoint: 'serving endpoint', function: 'function', table: 'table', index: 'AI Search index', warehouse: 'SQL warehouse' }; SV.lacks = (may, k, name) => (may.own || may[k].some(x => x.toLowerCase() === String(name).toLowerCase()) ? '' : `The model ${may.n} version ${may.v} may not use the ${KIND[k]} ${name}: it is not in the resources that were logged with the model.`);
  // the tables and functions that a statement names in full
  const named = sql => { const T = new Set(); const F = new Set(); const go = x => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(go); return; } if (x.f === 'table' && Array.isArray(x.name) && x.name.length === 3) T.add(x.name.join('.')); if (x.x === 'fn' && Array.isArray(x.path) && x.path.length === 3) F.add(x.path.join('.')); Object.values(x).forEach(go); }; try { DXL.split(sql).forEach(z => go(DXL.parse(z.sql))); } catch (e) { /* the statement fails anyway */ } return { T: [...T], F: [...F] }; };
  const inSql = (may, sql, wh) => { const { T, F } = named(sql); const h = !may.warehouse.length ? SV.lacks(may, 'warehouse', wh || 'that runs the statement') : wh ? SV.lacks(may, 'warehouse', wh) : ''; return h || T.filter(t => !/^system\.information_schema\./i.test(t)).map(t => SV.lacks(may, 'table', t)).find(Boolean) || F.map(f => SV.lacks(may, 'function', f)).find(Boolean) || ''; };
  // a request of the model to the workspace: '' or why it is refused
  SV.refuse = (w, may, m, U, tok) => {
    if (may.own || !String((m.h || {}).authorization || (m.h || {}).Authorization || '').includes(tok)) return ''; const p = decodeURIComponent(U.pathname); let b = {}; try { b = JSON.parse(m.t !== undefined ? m.t : m.b !== undefined ? atob(m.b) : '{}') || {}; } catch (e) { /* not JSON */ } let x;
    if ((x = /^\/serving-endpoints\/([^/]+)\/(?:served-models\/[^/]+\/)?invocations$/.exec(p))) return SV.lacks(may, 'endpoint', x[1]); if (/^\/(serving-endpoints|ai-gateway)\/.*(completions|embeddings|responses|messages)$/.test(p)) return SV.lacks(may, 'endpoint', b.model || '');
    if ((x = /^\/api\/2\.0\/mcp\/(\w[\w-]*)(?:\/([^/]+)\/([^/]+)(?:\/([^/]+))?)?$/.exec(p))) { const a = (b.params || {}).arguments || {}; const call = b.method === 'tools/call'; if (x[1] === 'sql') return call && a.query ? inSql(may, a.query) : ''; const k = x[1] === 'functions' ? 'function' : 'index'; const at = `${x[2]}.${x[3]}.`; if (call) return SV.lacks(may, k, String(b.params.name).replace(/__/g, '.')); return x[4] ? SV.lacks(may, k, at + x[4]) : may[k].some(n => n.toLowerCase().startsWith(at.toLowerCase())) ? '' : SV.lacks(may, k, at + '*'); }
    if (/^\/api\/2\.0\/sql\/statements\/?$/.test(p) && m.m === 'POST') return inSql(may, b.statement || '', b.warehouse_id); if ((x = /^\/api\/2\.0\/(?:vector-search|ai-search)\/indexes\/([^/]+)/.exec(p))) return SV.lacks(may, 'index', x[1]); return '';
  };

  // loads the model of a served entity in the session
  const put = async (w, E, s, f, env, d) => { const can = await rights(E, s, f, env); const need = (await reqs(f)) || []; const out = []; const go = async () => { const r = await ask(w, { f: 'load', a: [s.id, `models:/${s.ent}/${s.ver}`, JSON.stringify(env)], req: need.map(x => canon(x.n)) }, (k, t) => out.push(t), d, can); if (r.late || r.dead) return { err: r.late ? 'Model loading did not finish within the time limit.' : `The model server ended: ${r.dead}` }; if (!r.err) loaded(w, d).add(s.id); return r; };
    const more = need.filter(r => !r.has); try { const r = await turn(w, async () => { await DX.py.srv.up(w, d); const h = loaded(w, d); if (more.length && !more.every(x => h.has('pip ' + x.l))) { const q = await ask(w, { pip: 'pip install -q ' + more.map(x => `"${x.l}"`).join(' ') }, null, d); if (q && q.ok) more.forEach(x => h.add('pip ' + x.l)); } return go(); }, d); if (out.length) await logs(s, 's', out.join('')); return r; } catch (e) { return { err: e.message }; } };
  // language models have no files and no container: an external model is there at once, provisioned throughput waits for its GPUs
  const soft = async (w, E, C, off, step, fail) => {
    const pt = C.ents.some(s => !s.ext); step(pt ? 'Preparing the model files.' : 'Checking the connection to the provider.'); await sleep(pt ? 2000 : 900); if (off()) return false; for (const s of C.ents) { const m = s.ext ? SV.keysBad(w, s, E.by) : FM().no(w, FM().of(s), E.by); if (m) { ev(E, 'SERVED_ENTITY_EVENT', 'The model could not be used', s); fail(s, m); return false; } }
    if (pt) { step('Provisioning resources for served entities.'); await sleep(9000); if (off()) return false; step('Loading the model.'); await sleep(2500); if (off()) return false; } C.ents.forEach(s => ev(E, 'SERVED_ENTITY_EVENT', s.ext ? 'The connection to the provider is ready' : 'The model is loaded and ready for requests', s)); return true;
  };
  const deploy = async (w, E) => {
    const C = E.pend; const key = {}; RUN.set(E.id, key); const off = () => RUN.get(E.id) !== key || E.up !== 'IN_PROGRESS' || E.pend !== C || SV.get(w, E.n) !== E; const step = m => { C.ents.forEach(s => { if (s.st !== 'DEPLOYMENT_FAILED') { s.st = 'DEPLOYMENT_CREATING'; s.msg = m; } }); say(); };
    const fail = (s, m) => { s.st = 'DEPLOYMENT_FAILED'; s.msg = m; C.ents.forEach(z => { if (z !== s) { z.st = 'DEPLOYMENT_ABORTED'; z.msg = 'Served entity creation aborted because another served entity in this endpoint update failed or was aborted.'; } }); E.up = 'UPDATE_FAILED'; E.upd = Date.now(); ev(E, 'ENDPOINT_UPDATE_EVENT', `Update to configuration ${C.v} failed: ${m}`, s); told(w, E, false); say(); };
    try {
      if (C.ents.every(s => s.sup)) { step('The supervisor starts with its tools and sub-agents.'); await sleep(2600); if (off()) return; C.ents.forEach(s => ev(E, 'SERVED_ENTITY_EVENT', 'The supervisor is ready for requests', s)); } else if (C.ents.every(s => s.ext || s.fm)) { if (!await soft(w, E, C, off, step, fail)) return; } else {
      step('Preparing the model files.'); await sleep(1800); if (off()) return; const F = C.ents.map(s => modelOf(w, s)); const gone = F.findIndex(f => !f); if (gone >= 0) { fail(C.ents[gone], `Registered model ${C.ents[gone].ent} version ${C.ents[gone].ver} does not exist.`); return; } for (const [i, s] of C.ents.entries()) await about(s, F[i]);
      step('Building the container image.'); for (const [i, s] of C.ents.entries()) { ev(E, 'SERVED_ENTITY_CONTAINER_EVENT', 'Container image creation started', s); const m = await build(w, s, F[i], C.re); await sleep(C.re ? 300 : 1500); if (off()) return; if (m) { ev(E, 'SERVED_ENTITY_CONTAINER_EVENT', /unsupported/.test((await logOf(s)).b) ? 'Container image creation aborted - unsupported model: the requirements of the model do not specify mlflow as a dependency' : 'Container image creation failed', s); fail(s, m); return; } ev(E, 'SERVED_ENTITY_CONTAINER_EVENT', 'Container image creation finished successfully', s); say(); }
      step('Provisioning resources for served entities.'); await sleep(C.ents.some(s => typeOf(s.wt).g) ? 7000 : 3000); if (off()) return;
      step('Loading the model.'); for (const [i, s] of C.ents.entries()) { const m = await start(w, E, s, F[i]); if (off()) return; if (m) { ev(E, 'SERVED_ENTITY_EVENT', 'The model could not be loaded', s); fail(s, m); return; } ev(E, 'SERVED_ENTITY_EVENT', 'The model is loaded and ready for requests', s); }
      }
      const old = E.cfg; const n = Date.now(); C.ents.forEach(s => { s.st = DONE; s.msg = ''; s.last = n; }); E.cfg = C; E.pend = null; E.on = true; E.stop = false; E.up = 'NOT_UPDATING'; E.upd = n; E.mt = n; delete C.re; ev(E, 'ENDPOINT_UPDATE_EVENT', `Configuration ${C.v} is active`); if (old && old !== C) old.ents.filter(s => !C.ents.some(z => z.id === s.id)).forEach(s => { for (let d = 0; d <= DX.py.srv.MAX; d++) { if (!DX.py.srv.on(w, d)) continue; loaded(w, d).delete(s.id); turn(w, () => ask(w, { f: 'drop', a: [s.id] }, null, d), d).catch(() => {}); } });
      told(w, E, true); say();
    } catch (e) { console.error(e); if (!off()) fail(C.ents[0], cause(String(e.message))); } finally { if (RUN.get(E.id) === key) RUN.delete(E.id); }
  };
  // a message to the people who want to know how an update ended
  const told = (w, E, ok) => { const L = ((E.mail || {})[ok ? 'ok' : 'bad'] || []); if (L.length) note(ok ? 'The endpoint is ready' : 'The endpoint update failed', `Email to ${esc(L.join(', '))}: “${esc(E.n)}” ${ok ? 'answers with its new configuration.' : 'could not be updated.'}`, ok ? 'success' : 'error'); };

  /* ---------- create, change, stop, start, delete ----------
     c: { ents: [{ n, ent, ver, wt, size | min, max, zero, env }], routes: [[name, percent]] } */
  const conf = (E, c, by) => { E.v = (E.v || 0) + 1; const at = Date.now(); return { v: E.v, at, ents: c.ents.map(s => { const id = DX.hex(32); const was = ents(E).find(z => z.n === s.n); return { ...s, id, env: SV.keepEnv(id, s.env, was && was.id), ...(s.ext ? { ext: { ...s.ext, cfg: SV.keepKeys(id, s.ext.cfg, was && was.id) } } : {}), by, at, st: 'DEPLOYMENT_CREATING', msg: '' }; }), routes: c.routes }; };
  const busy = E => { if (E.up === 'IN_PROGRESS') stop(409, 'RESOURCE_CONFLICT', 'Endpoint served entities are currently being updated. Wait until the update is done, or cancel it.'); };
  SV.make = (w, x) => { const by = x.by || DX.me(w); const n = x.at || Date.now(); const E = { id: DX.hex(32), n: x.n, at: n, upd: n, by, desc: x.desc || '', tags: x.tags || [], acl: [], ro: !!x.ro, pol: x.pol || '', gw: x.gw || {}, mail: x.mail || {}, v: 0, cfg: null, pend: null, on: false, stop: false, up: 'NOT_UPDATING', ev: [] }; (w.srv = w.srv || {})[E.n] = E; if (x.c) { E.pend = conf(E, x.c, by); E.up = 'IN_PROGRESS'; ev(E, 'ENDPOINT_UPDATE_EVENT', 'Endpoint creation started'); } if (!x.sam) { audit(w, 'createServingEndpoint', E, { config: conf1(E.pend) }, x.by); DX.visit(w, 'endpoint', E.id, 'You created it'); } save(); return E; };
  SV.change = (w, E, c, by) => { busy(E); E.pend = conf(E, c, by || DX.me(w)); E.up = 'IN_PROGRESS'; E.upd = Date.now(); ev(E, 'ENDPOINT_UPDATE_EVENT', `Update to configuration ${E.v} started`); audit(w, 'updateServingEndpoint', E, { served_models: JSON.stringify(c.ents.map(s => `${s.ent}/${s.ver}`)), traffic_config: JSON.stringify(c.routes) }, by); save(); };
  SV.cancel = (w, E) => { if (E.up !== 'IN_PROGRESS') return; RUN.delete(E.id); E.up = 'UPDATE_CANCELED'; E.upd = Date.now(); E.pend.ents.forEach(s => { s.st = 'DEPLOYMENT_ABORTED'; s.msg = 'Served entity creation aborted because the update was canceled.'; }); if (E.pend.re) { E.pend.ents.forEach(s => { s.st = 'DEPLOYMENT_STOPPED'; s.msg = ''; }); delete E.pend.re; E.cfg = E.pend; E.pend = null; E.stop = true; E.up = 'NOT_UPDATING'; } ev(E, 'ENDPOINT_UPDATE_EVENT', 'The update was canceled'); audit(w, 'cancelUpdateServingEndpoint', E); save(); };
  SV.halt = (w, E) => { busy(E); if (E.stop) stop(400, 'BAD_REQUEST', 'The endpoint is stopped already.'); if (!E.cfg) stop(400, 'BAD_REQUEST', 'The endpoint has no active configuration that could be stopped.'); bill(w, E); E.stop = true; E.on = false; E.up = 'NOT_UPDATING'; E.upd = Date.now(); E.cfg.ents.forEach(s => { s.st = 'DEPLOYMENT_STOPPED'; s.msg = ''; loaded(w).delete(s.id); }); ev(E, 'ENDPOINT_UPDATE_EVENT', 'The endpoint was stopped'); audit(w, 'stopServingEndpoint', E); save(); };
  SV.go = (w, E) => { busy(E); if (!E.stop) stop(400, 'BAD_REQUEST', 'The endpoint is not stopped.'); E.stop = false; E.pend = E.cfg; E.pend.re = true; E.pend.ents.forEach(s => { s.st = 'DEPLOYMENT_CREATING'; }); E.up = 'IN_PROGRESS'; E.upd = Date.now(); ev(E, 'ENDPOINT_UPDATE_EVENT', 'The endpoint starts'); audit(w, 'startServingEndpoint', E); save(); };
  SV.drop = (w, E) => { bill(w, E); RUN.delete(E.id); const L = [...new Set(ents(E))]; delete w.srv[E.n]; L.forEach(s => { DX.store.del(LK(s)); LOGS.delete(s.id); loaded(w).delete(s.id); }); DX.store.del('sm:' + E.id); (w.srvGone = [...(w.srvGone || []), { id: E.id, n: E.n, by: E.by, at: Date.now(), ents: L.map(({ id, n, ent, ver, wt, size, min, max, zero, at, by }) => ({ id, n, ent, ver, wt, size, min, max, zero, at, by })) }].slice(-20)); audit(w, 'deleteServingEndpoint', E); save(); };

  /* ---------- the numbers of an endpoint, minute by minute ----------
     { <minute>: { <served entity>: { n, e4, e5, l: latency, p: time of the model, q: time in the line, it, ot: tokens of language models, f: time to the first token } } }, all times in ms */
  const NUM = new Map(); const NK = E => 'sm:' + E.id; SV.nums = E => { const x = NUM.get(E.id); if (!x) { NUM.set(E.id, {}); DX.store.load(NK(E)).then(m => { if (m) { NUM.set(E.id, { ...m, ...NUM.get(E.id) }); if (CTX && CTX.product === 'dbx') render(); } }); } return NUM.get(E.id); };
  SV.numNow = async E => { if (!NUM.has(E.id)) NUM.set(E.id, (await DX.store.load(NK(E))) || {}); return NUM.get(E.id); };
  const count = async (E, s, r) => { const m = await SV.numNow(E); const k = Math.floor(r.at / MIN); const a = m[k] = m[k] || {}; const x = a[s.n] = a[s.n] || { n: 0, e4: 0, e5: 0, l: [], p: [], q: [] }; x.n++; if (r.s >= 500) x.e5++; else if (r.s >= 400) x.e4++; if (x.l.length < 200) { x.l.push(Math.round(r.ms)); x.p.push(Math.round(r.pms * 10) / 10); x.q.push(Math.round(r.q)); if (r.first) (x.f = x.f || []).push(Math.round(r.first)); } if (r.it !== undefined) { x.it = (x.it || 0) + r.it; x.ot = (x.ot || 0) + r.ot; } const K = Object.keys(m); const from = Math.floor(Date.now() / MIN) - 14 * 1440; K.forEach(z => { if (+z < from) delete m[z]; }); DX.store.put(NK(E), m); };
  // how busy the machines were: a made-up value that follows the requests of the minute. Null: no machine was there
  SV.load = (E, s, min, x) => { if (E.cfg && E.cfg.at > (min + 1) * MIN) return null; const zero = s.zero && !(x && x.n) && min * MIN > (s.last || 0) + 30 * MIN; if (zero) return null; const r = DX.rng(`${s.id}${min}`); const busyMs = x ? x.p.reduce((a, b) => a + b, 0) : 0; return { cpu: Math.min(98, 1.2 + r() * 1.6 + busyMs / 600 + (x ? x.n * 0.8 : 0)), mem: Math.min(95, 18 + (DX.rng(s.id)() * 14) + r() * 0.8), con: Math.max(4, SV.range(s)[0]) }; };

  /* ---------- a request ----------
     x: { text, type, to (name of a served entity), as, cid, ctx }. Gives { s: status, b: body, m: type of the body, h: headers } */
  // the requests of the last minute as [time, tokens]. The tokens are an estimate until the answer is there
  const HIT = new Map(); const over = (w, E, p, x) => {
    const L = ((E.gw || {}).lim || []).filter(l => l.calls >= 0 || l.tok >= 0); if (!L.length) return ''; const est = Math.ceil((x.text.length + 1) / 4); const n = Date.now(); const G = DX.groupsOf(DX.accOf(w), p); const own = L.filter(l => (l.k === 'user' || l.k === 'service_principal') && l.p === p); const grp = L.filter(l => l.k === 'user_group' && G.includes(l.p)); const mine = own.length ? own : grp.length ? grp : L.filter(l => l.k === 'user' && !l.p);
    const T = [...L.filter(l => l.k === 'endpoint').map(l => [l, 'all']), ...mine.map(l => [l, l.k === 'user_group' ? 'g:' + l.p : 'u:' + p])]; const full = ([l, k]) => { const id = `${E.id}|${k}`; const t = (HIT.get(id) || []).filter(z => n - z[0] < MIN); HIT.set(id, t); return l.tok >= 0 && t.reduce((a, z) => a + z[1], 0) + est > l.tok ? { ...l, what: plural(l.tok, 'token') } : l.calls >= 0 && t.length >= l.calls ? { ...l, what: plural(l.calls, 'request') } : null; };
    const g = T.filter(z => z[0].k === 'user_group').map(full); const hit = T.filter(z => z[0].k !== 'user_group').map(full).find(Boolean) || (g.length && g.every(Boolean) ? g[0] : null); if (hit) return `Exceeded the rate limit of ${hit.what} per minute ${hit.k === 'endpoint' ? 'for this endpoint' : hit.k === 'user_group' ? `for the group ${hit.p}` : `for ${p}`}. Try again in a minute.`;
    x.hit = [n, est]; ['all', 'u:' + p, ...G.map(z => 'g:' + z)].forEach(k => { const id = `${E.id}|${k}`; const t = HIT.get(id); if (t) t.push(x.hit); else HIT.set(id, [x.hit]); }); return ''; };
  const pick = C => { let z = Math.random() * 100; for (const [n, p] of C.routes) { z -= p; if (z < 0) return C.ents.find(s => s.n === n); } return C.ents.find(s => s.n === (C.routes.find(r => r[1] > 0) || [C.ents[0].n])[0]); };
  const no = (s, error_code, message) => ({ s, b: JSON.stringify({ error_code, message }), m: 'application/json' });
  const run = async (w, E, s, x) => {
    if (s.sup) return DX.agents.sup.serve(w, E, s, x); if (s.ext) { const m = SV.keysBad(w, s, E.by); if (m) return no(500, 'INTERNAL_ERROR', m); } if (s.ext || s.fm) return FM().run(w, E, s, x);
    const d = x.nest || 0; if (d > DX.py.srv.MAX) return no(400, 'BAD_REQUEST', 'The endpoints call each other in a circle, or more than three of them in a row.'); if (!SV.python()) return no(503, 'TEMPORARILY_UNAVAILABLE', 'The model server needs Python, and Python does not start on a page that was opened as a file. Open MyBDC with its address on the web.'); let env; try { env = envOf(w, s, E.by); } catch (e) { return no(500, 'INTERNAL_ERROR', e.message); }
    for (let i = 0; i < 2; i++) {
      // after a pause the model has to come back first: a cold start
      await DX.py.srv.up(w, d); if (!loaded(w, d).has(s.id)) { const f = modelOf(w, s); if (!f) return no(500, 'INTERNAL_ERROR', `Registered model ${s.ent} version ${s.ver} does not exist any more.`); const r = await put(w, E, s, f, env, d); await logs(s, 's', r.err ? (r.tb || '') + line(s, 'ERROR', `An error occurred while loading the model: ${r.err}`) : line(s, 'INFO', `The model is loaded (${(r.ms / 1000).toFixed(1)} s). Waiting for requests`)); if (r.err) return no(500, 'INTERNAL_ERROR', `The model could not be loaded: ${r.err}`); }
      const t0 = performance.now(); const out = []; const r = await turn(w, async () => { const q = performance.now() - t0; const y = await ask(w, { f: 'call', a: [s.id, x.text, x.type || 'application/json', JSON.stringify(env), x.rid || '', E.n] }, (k, t) => out.push(t), d, await rights(E, s, modelOf(w, s), env)); return { ...y, q }; }, d); if (out.length) await logs(s, 's', out.join('')); if (r.gone) { loaded(w, d).delete(s.id); continue; }
      if (r.late) return { ...no(504, 'DEADLINE_EXCEEDED', 'The request took longer than the time limit of the endpoint.'), q: r.q }; if (r.dead || r.err) return { ...no(500, 'INTERNAL_ERROR', r.err || `The model server ended: ${r.dead}`), q: r.q };
      if (r.s >= 400) { let m = r.b; try { m = JSON.parse(r.b).message || m; } catch (e) { /* plain text */ } await logs(s, 's', line(s, r.s >= 500 ? 'ERROR' : 'WARNING', m)); } return r;
    } return no(500, 'INTERNAL_ERROR', 'The model server is not available.');
  };
  SV.ask = async (w, E, x) => {
    const at = Date.now(); const t0 = performance.now(); const me = x.as || DX.me(w); const rid = DX.gid(); let s = null; let r; const cid = x.cid || ''; const size = x.text.length;
    if (lvl(w, E, me) < 2) r = no(403, 'PERMISSION_DENIED', `${me} does not have Can Query permission on the serving endpoint ${E.n}.`); else if (E.stop) r = no(400, 'BAD_REQUEST', 'The given endpoint is stopped, please retry after starting the endpoint.'); else if (!SV.ready(E)) r = no(404, 'RESOURCE_DOES_NOT_EXIST', 'The given endpoint is not ready to serve traffic yet, please retry later.'); else if (size > (SV.kindOf(E) === 'custom' ? 16777216 : 4194304)) r = no(413, 'REQUEST_TOO_LARGE', `The request is larger than the limit of ${SV.kindOf(E) === 'custom' ? 16 : 4} MB.`);
    else {
      s = x.to ? E.cfg.ents.find(z => z.n === x.to) : pick(E.cfg); const lim = s ? over(w, E, me, x) : ''; if (!s) r = no(404, 'RESOURCE_DOES_NOT_EXIST', `The served entity ${x.to} does not exist on the endpoint ${E.n}.`); else if (lim) r = no(429, 'REQUEST_LIMIT_EXCEEDED', lim);
      else { if (s.msg === 'Scaled to zero') { ev(E, 'SERVED_ENTITY_EVENT', 'Scaling from zero', s); s.msg = ''; say(); await sleep(1500); } const was = s.last || 0; s.last = Date.now(); x.rid = rid; r = await run(w, E, s, x);
        // the fallback of external models: the next ones in the list get the request when this one is overloaded or broken, two of them at most
        if (E.gw.fb && s.ext && !x.to) for (const z of E.cfg.ents.filter(e => e !== s).slice(0, 2)) { if (r.s !== 429 && r.s < 500) break; await count(E, s, { at, s: r.s, ms: performance.now() - t0, pms: r.ms || 0, q: 0 }); s = z; r = await run(w, E, s, x); }
        if (x.hit && r.it !== undefined) x.hit[1] = r.it + r.ot; if (r.dbu) DX.meter(w, 'MODEL_SERVING', r.dbu, { endpoint_name: E.n, endpoint_id: E.id, ...(E.pol ? { usage_policy_id: E.pol } : {}) }, { run_as: me }); s.last = Date.now(); if (s.zero) charge(w, E, s, Math.min(30 * MIN, Math.max(MIN / 2, s.last - Math.max(was, E.mt || 0)))); save(); }
    }
    const ms = performance.now() - t0; if (s) await count(E, s, { at, s: r.s, ms, pms: r.ms || 0, q: r.q || 0, it: r.it, ot: r.ot, first: r.first });
    if (s && E.gw.use) { const k = 'su:' + w.id; const L = (await DX.store.load(k)) || []; L.push({ t: at, id: rid, who: me, s: r.s, e: s.id, ic: size, oc: String(r.b || "").length, ...(r.it !== undefined ? { it: r.it, ot: r.ot } : {}), ...(r.str ? { str: 1 } : {}), ...(cid ? { cid } : {}), ...(x.ctx ? { ctx: x.ctx } : {}) }); DX.store.put(k, L.slice(-3000)); }
    if (s && (E.gw.inf || {}).on) PAY.push({ w, E, at, rid, cid, s: r.s, ms: Math.round(r.ms || 0), q: x.text, a: r.b, e: s.id, who: me }); return { ...r, h: { 'x-databricks-request-id': rid, ...(s ? { 'served-model-name': s.n } : {}) }, ms, name: s ? s.n : '' };
  };

  /* ---------- inference tables: requests and answers as rows of a table ---------- */
  const PAY = []; const q1 = n => '`' + n + '`'; SV.payTable = E => { const i = (E.gw || {}).inf; return i && i.on ? [i.cat, i.sch, `${i.pre || E.n.replace(/-/g, '_')}_payload`] : null; };
  const COLS = 'request_date DATE, databricks_request_id STRING, client_request_id STRING, request_time TIMESTAMP, status_code INT, sampling_fraction DOUBLE, execution_duration_ms BIGINT, request STRING, response STRING, served_entity_id STRING, logging_error_codes ARRAY<STRING>, requester STRING';
  const ses = (w, by) => DX.ses(w, 'srv:' + by, { user: by, src: { k: 'SERVING', n: 'Model serving', id: 'srv' } }); SV.payMake = async (w, E) => { const T = SV.payTable(E); if (T) await DX.exec(ses(w, payer(E)), `CREATE TABLE IF NOT EXISTS ${T.map(q1).join('.')} (${COLS})`); };
  const payer = E => ((E.gw || {}).inf || {}).by || E.by; const str = v => `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`; let flushing = false;
  const flush = async () => {
    if (flushing || !PAY.length) return; flushing = true;
    try { const L = PAY.splice(0, 200); const by = new Map(); L.forEach(r => { if (!by.has(r.E)) by.set(r.E, []); by.get(r.E).push(r); }); for (const [E, R] of by) { const T = SV.payTable(E); if (!T) continue; const { w } = R[0]; const big = t => t.length > 1048576; const row = r => { const t = new Date(r.at).toISOString(); return `(DATE'${t.slice(0, 10)}', '${r.rid}', ${r.cid ? str(r.cid) : 'NULL'}, TIMESTAMP'${t.slice(0, 23).replace('T', ' ')}', ${r.s}, 1.0D, ${r.ms}, ${big(r.q) ? 'NULL' : str(r.q)}, ${big(r.a) ? 'NULL' : str(r.a)}, '${r.e}', array(${[big(r.q) && "'MAX_REQUEST_SIZE_EXCEEDED'", big(r.a) && "'MAX_RESPONSE_SIZE_EXCEEDED'"].filter(Boolean).join(', ')}), ${E.ro ? 'NULL' : str(r.who)})`; }; try { await SV.payMake(w, E); await DX.exec(ses(w, payer(E)), `INSERT INTO ${T.map(q1).join('.')} VALUES ${R.map(row).join(', ')}`); } catch (e) { ev(E, 'INFERENCE_TABLE_EVENT', `The requests could not be written to ${T.join('.')}: ${String(e.msg || e.message).split('\n')[0]}`); } } say(); } finally { flushing = false; }
  }; SV.flush = flush;

  /* ---------- what it costs ---------- */
  SV.hourly = s => s.ext || s.sup ? 0 : s.fm ? FM().hour(s) : Math.max(SV.range(s)[0], typeOf(s.wt).g ? 1 : 4) * typeOf(s.wt).u; const charge = (w, E, s, ms) => SV.hourly(s) && DX.meter(w, 'MODEL_SERVING', SV.hourly(s) * ms / HOUR, { endpoint_name: E.n, endpoint_id: E.id, ...(E.pol ? { usage_policy_id: E.pol } : {}) }, { run_as: E.by });
  // an endpoint that does not scale to zero costs all the time
  const bill = (w, E) => { if (!SV.ready(E)) return; const n = Date.now(); const d = Math.min(24 * HOUR, n - (E.mt || n)); E.mt = n; if (d > 0) E.cfg.ents.filter(s => !s.zero).forEach(s => charge(w, E, s, d)); };

  /* ---------- in the background ---------- */
  let beat = 0;
  DX.hooks.srv = () => {
    const n = Date.now(); let hit = false; beat++; if (PAY.length && beat % 6 === 0) flush();
    DX.allWs().forEach(({ w }) => { if (!w.srv) return; all(w).forEach(E => { if (E.up === 'IN_PROGRESS' && !RUN.has(E.id)) deploy(w, E); if (!SV.ready(E)) return; if (n - (E.mt || n) > 10 * MIN) { bill(w, E); hit = true; } E.cfg.ents.forEach(s => { if (s.task === undefined && !s.ext && !s.fm) { s.task = ''; about(s, modelOf(w, s)).then(() => { if (s.task) say(); }); } if (s.zero && s.msg !== 'Scaled to zero' && n - (s.last || E.cfg.at) > 30 * MIN) { s.msg = 'Scaled to zero'; ev(E, 'SERVED_ENTITY_EVENT', 'Scaled to zero after 30 minutes without a request', s); hit = true; } }); });
      // the hidden session gives its memory back after ten minutes
      if (DX.py.srv.on(w) && !all(w).some(E => ents(E).some(s => !s.ext && !s.fm && n - (s.last || 0) < 10 * MIN)) && !all(w).some(E => RUN.has(E.id))) for (let d = 0; d <= DX.py.srv.MAX; d++) DX.py.srv.end(w, '', d); });
    return hit;
  };

  /* ---------- search, recents, favourites ---------- */
  DX.type('endpoint', { l: 'Serving endpoint', pl: 'Serving endpoints', icon: 'cloud-model', list: w => SV.list(w).map(E => item(w, E)), get: (w, id) => { const E = SV.byId(w, id); return E && lvl(w, E) > 0 ? item(w, E) : null; } });
  const item = (w, E) => ({ id: E.id, n: E.n, href: 'ml/serving/' + encodeURIComponent(E.n), loc: 'Serving', owner: E.by, at: new Date(E.upd).toISOString(), made: new Date(E.at).toISOString(), text: E.desc, tags: Object.fromEntries((E.tags || []).map(t => [t.key, t.value])), icon: 'cloud-model' });
})();
