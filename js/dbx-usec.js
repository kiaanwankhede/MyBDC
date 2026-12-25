/* Secrets of Unity Catalog in a workspace: the values, the answers for dbutils.secrets and databricks.secrets, the page of a secret with its dialogs, and two samples.
   Also the functions secret(), try_secret() and list_secrets() of SQL, which read the secret scopes of the workspace.
   The object itself with its rights is in js/dbx-uc.js. A value is never saved: it stays in the memory of this browser tab, and after a reload a made-up value takes its place. */
'use strict';
(() => {
  const { svg, btn, link, box, inp, txt, chk, fld, dlg, note, ts, seg, copyB, hl } = DX; const CAT = DX.cat; const OB = DX.ob; const lc = s => String(s).toLowerCase(); const dot = p => p.join('.');
  const MAX = 61440; const VAL = new Map(); const US = DX.usec = {}; const RED = '[REDACTED]'; const fail = (cls, msg, state) => { throw Object.assign(new Error(msg), { sql: true, cls, msg, state }); };
  const value = x => { if (!VAL.has(x.id)) VAL.set(x.id, 'practice-' + DX.hex(20, DX.rng('usec' + x.id))); return VAL.get(x.id); };

  /* ---------- values ---------- */
  US.bad = v => !v ? 'Enter a value.' : new TextEncoder().encode(v).length > MAX ? 'A value can have at most 60 KiB.' : '';
  // the catalog checks the rights first, then the value goes into the memory
  const keep = (x, v) => { VAL.set(x.id, v); US.typed.add(v); return x; };
  US.make = (w, p, v, o) => keep(DX.uc(w).mkSec(p, o), v);
  US.change = (w, p, { v, ...o }) => { const x = DX.uc(w).setSec(p, { ...o, ...(v === undefined ? {} : { val: true }) }); return v === undefined ? x : keep(x, v); };
  US.read = (w, p, who, fn) => value(DX.uc(w).readSec(p, null, who, fn));
  US.late = x => !!x.exp && x.exp <= Date.now();
  // takes known values out of a result: a function can return a secret by mistake, and results are stored
  const cut = (v, L) => typeof v === 'string' ? L.reduce((s, x) => s === x ? RED : x.length > 3 ? s.split(x).join(RED) : s, v) : Array.isArray(v) ? v.map(z => cut(z, L)) : v instanceof Map ? new Map([...v].map(([a, b]) => [cut(a, L), cut(b, L)])) : v && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, cut(b, L)])) : v;
  US.hush = (v, L) => { const l = L || [...VAL.values()]; return l.length ? cut(v, l) : v; };
  // values that somebody has typed in this tab, also the ones for secret scopes: they must not get into the query history or a stored result
  US.typed = new Set(); US.guard = v => (US.typed.size ? cut(v, [...US.typed]) : v);
  // may this principal use the secret as the password of a connection? '' = yes
  US.no = (w, f, who) => { const p = lc(f).split('.'); const u = DX.uc(w); if (p.length !== 3 || !u.get('SECRET', p)) return `The secret ${f} does not exist.`; const n = [['USE CATALOG', 'CATALOG', p.slice(0, 1)], ['USE SCHEMA', 'SCHEMA', p.slice(0, 2)], ['READ SECRET', 'SECRET', p]].find(([r, k, q]) => !u.has(r, k, q, who)); return n ? `${who} does not have ${n[0]} on ${DXUC.KIND[n[1]]} '${dot(n[2])}'.` : ''; };
  // all secrets that somebody can read here, for lists of choices
  US.mine = w => { const u = DX.uc(w); const me = DX.me(w); return u.cats().flatMap(c => u.schemas(c).flatMap(s => Object.values(s.sec || {}).map(x => dot([c.n, s.n, x.n])))).filter(f => !US.no(w, f, me)).sort(); };

  /* ---------- Python ----------
     f: get and list come from dbutils.secrets, udf from databricks.secrets inside of a function. A function of the catalog (fn) reads with the rights of its owner,
     and only the secrets that its SECRETS clause names. A job reads with the rights of its run-as identity */
  US.ask = (K, m) => {
    const w = K.w; const u = DX.uc(w); const list = m.f === 'list'; const N = ['catalog', 'schema', ...(list ? [] : ['key'])]; const p = [m.cat, m.sch, m.key].slice(0, N.length).map(x => lc(x ?? '').trim()); const gap = N.filter((_, i) => !p[i]);
    if (m.scope) fail('INVALID_PARAMETER_VALUE', 'Use either scope, or catalog and schema.', '22023'); if (gap.length) fail('INVALID_PARAMETER_VALUE', `A secret of Unity Catalog needs ${gap.join(' and ')}.`, '22023');
    const who = K.o.ras && K.o.ras !== DX.me(w) ? K.o.ras : undefined;
    if (list) { const c = u.cat(p[0]) || u.noCat(p[0]); const s = u.sch(c, p[1]) || u.noSchema(p); u.log('listSecrets', 'SCHEMA', p); return { v: Object.values(s.sec || {}).filter(x => who ? ['READ SECRET', 'WRITE SECRET', 'READ METADATA', 'MANAGE'].some(r => u.has(r, 'SECRET', [...p, x.n], who)) || u.has('BROWSE', 'CATALOG', [p[0]], who) : u.browse('SECRET', [...p, x.n])).map(x => dot([...p, x.n])).sort() }; }
    if (m.f === 'udf' && m.fn) { const F = u.get('FUNCTION', m.fn.split('.')); if (!F || !(F.secrets || []).some(q => dot(q) === dot(p))) fail('UC_SECRET_NOT_FOUND', `The function ${m.fn} does not declare the secret ${dot(p)}. Add it to the SECRETS clause of the function.`, '42704'); const v = US.read(w, p, F.owner, true); K.hide.add(v); return { v }; }
    const v = US.read(w, p, who); save(); K.hide.add(v); return { v };
  };

  /* ---------- SQL: the secret scopes of the workspace ---------- */
  const EV = 'INVALID_SECRET_LOOKUP.'; const both = (e, sc, x) => {
    const n = e.n.toUpperCase(); if (e.args.length !== 2) x.fail('WRONG_NUM_ARGS.WITHOUT_SUGGESTION', `The \`${e.n}\` requires 2 parameters but the actual number is ${e.args.length}.`, e.pos, '42605'); void n;
    const lit = (i, cls, what) => { const c = x.comp(e.args[i], sc); if (!c.k || c.t !== 'string') x.fail(EV + cls, `Invalid secret lookup:\nThe SECRET function requires the secret ${what} as a constant string expression passed in the ${i ? 'second' : 'first'} argument.`, e.args[i].pos, '22531'); return c.f(); };
    const s = lit(0, 'SECRET_FUNCTION_SCOPE_NOT_CONSTANT', 'scope'); const k = lit(1, 'SECRET_FUNCTION_KEY_NOT_CONSTANT', 'key'); const w = x.C.ws; const S = DX.sec.all(w)[s];
    const why = !S ? 'because the scope does not exist' : !DX.sec.lvl(w, s, x.C.user) ? 'because you have no READ permission on the scope' : S.keys[k] === undefined ? 'because the scope has no such key' : ''; return { s, k, w, why };
  };
  const give = (soft, e, sc, x) => { const r = both(e, sc, x); if (r.why && !soft) x.fail(EV + 'SECRET_FUNCTION_LOOKUP_FAILED', `Invalid secret lookup:\nThe SECRET function failed to find a secret with scope ${r.s} and key ${r.k} ${r.why}.`, e.pos, '22531'); x.C.vol = true; if (r.why) return { t: 'string', o: [], f: () => null }; const v = DX.sec.value(r.w, r.s, r.k); (x.C.hide = x.C.hide || new Set()).add(v); DX.audit(r.w, 'secrets', 'getSecret', { scope: r.s, key: r.k }); return { t: 'string', o: [], f: () => v }; };
  DX.aiFns.secret = (e, sc, x) => give(false, e, sc, x); DX.aiFns.try_secret = (e, sc, x) => give(true, e, sc, x);
  DX.tvfs.list_secrets = (e, { val, C, fail: no }) => { if (e.args.length > 1) no('WRONG_NUM_ARGS.WITHOUT_SUGGESTION', `The \`list_secrets\` requires [0, 1] parameters but the actual number is ${e.args.length}.`, e.pos, '42605'); const w = C.ws; const one = e.args.length ? val(e.args[0], 'string') : null; C.vol = true; const L = Object.entries(DX.sec.all(w)).filter(([s]) => DX.sec.lvl(w, s, C.user) && (one === null || s === one)).sort(([a], [b]) => a < b ? -1 : 1); return { cols: [{ n: 'scope', t: 'string' }, { n: 'key', t: 'string' }], rows: () => L.flatMap(([s, x]) => Object.keys(x.keys).sort().map(k => [s, k])) }; };

  /* ---------- dialogs ---------- */
  const HINT = 'The value stays in the memory of this browser tab and is never saved. Do not enter a real password.'; const day = t => t ? new Date(t).toISOString().slice(0, 10) : ''; const time = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s.trim()); const t = m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; return m && day(t) === s.trim() ? t : NaN; };
  const valueF = (f, d, o) => fld(o.l, inp({ v: f.v, type: f.eye ? 'text' : 'password', on: v => { f.v = v; }, w: '100%', id: 'usVal', ph: o.ph || '', dis: o.dis, mono: f.eye, end: btn('', () => { f.eye = !f.eye; d.paint(); }, { icon: f.eye ? 'eye-off' : 'eye', k: 'ghost', sm: 1, tip: f.eye ? 'Hide the value' : 'Show the value' }) }), { req: o.req, hint: o.dis || HINT });
  const dateF = (f, d, dis) => fld('Expiration date', dis ? inp({ v: f.d, dis: true, w: '100%' }) : DX.dateInp({ v: f.d, key: 'usexp', id: 'usExp', on: (v, typing) => { f.d = v; if (!typing) d.paint(); } }), { hint: dis || 'Catalog Explorer shows a warning after this date. The secret can still be read.' });
  const checkD = f => { if (!f.d.trim()) return ''; const t = time(f.d); return Number.isNaN(t) ? 'Enter the expiration date as YYYY-MM-DD.' : f.d !== f.d0 && t <= Date.now() ? 'The expiration date must be in the future.' : ''; };
  US.newDlg = (c, p) => { const f = { n: '', v: '', c: '', d: '', eye: false, err: '' }; dlg({ title: 'Create a new secret', w: 560, body: d => `${f.err ? box('error', esc(f.err)) : ''}<p class="dmut">A secret in ${esc(dot(p))} keeps a password, a token or a key. People who may use the schema do not see the value: that needs the privilege READ SECRET.</p>${fld('Name', inp({ v: f.n, on: v => { f.n = v; }, w: '100%', id: 'usName', auto: true, ph: 'For example db_password' }), { req: true, hint: 'The name cannot be changed later.' })}${valueF(f, d, { l: 'Value', req: true })}${fld('Comment', txt({ v: f.c, rows: 2, on: v => { f.c = v; }, id: 'usCmt', ph: 'What the secret is for and who can renew it' }))}${dateF(f, d)}`,
    foot: [{ l: 'Cancel' }, { l: 'Create', k: 'primary', id: 'usOk', fn: d => { const n = f.n.trim(); f.err = !n ? 'Enter a name.' : /[\s./]/.test(n) ? 'The name must not contain spaces, dots or slashes.' : US.bad(f.v) || checkD(f) || CAT.guard(() => { US.make(c.ws, [...p, n], f.v, { cmt: f.c.trim(), exp: f.d.trim() ? time(f.d) : 0 }); }); if (f.err) { d.paint(); return false; } save(); note('Secret created', `${esc(dot([...p, lc(n)]))} is ready to use.`, 'ok'); CAT.go('SECRET', [...p, lc(n)]); return undefined; } }] }); };
  US.editDlg = (c, p) => { const u = DX.uc(c.ws); const x = u.secOf(p); const f = { v: '', d: day(x.exp), d0: day(x.exp), eye: false, err: '' }; const noV = u.has('WRITE SECRET', 'SECRET', p) ? '' : 'You need the privilege WRITE SECRET to change the value.'; const noD = u.mgr('SECRET', p) ? '' : 'Only the owner and people with MANAGE can change the expiration date.';
    dlg({ title: `Edit ${esc(p[2])}`, w: 560, body: d => `${f.err ? box('error', esc(f.err)) : ''}${valueF(f, d, { l: 'New value', ph: noV ? '' : 'Leave empty to keep the current value', dis: noV })}${dateF(f, d, noD)}`, foot: [{ l: 'Cancel' }, { l: 'Confirm', k: 'primary', id: 'usOk', dis: !!(noV && noD), fn: d => { f.err = (f.v ? US.bad(f.v) : '') || (noD ? '' : checkD(f)); const o = { ...(f.v ? { v: f.v } : {}), ...(!noD && f.d !== f.d0 ? { exp: f.d.trim() ? time(f.d) : 0 } : {}) }; if (!f.err && !Object.keys(o).length) f.err = 'Enter a new value or another expiration date.'; if (!f.err) f.err = CAT.guard(() => { US.change(c.ws, p, o); }); if (f.err) { d.paint(); return false; } save(); note('Secret updated', o.v ? 'Notebooks, functions and connections read the new value from now on.' : '', 'ok'); render(); return undefined; } }] }); };
  const usedBy = (w, p) => { const u = DX.uc(w); const f = dot(p); return u.cats().flatMap(c => u.schemas(c).flatMap(s => [...Object.values(s.con || {}).filter(y => Object.values(y.ref || {}).includes('secrets/' + f)).map(y => ['CONNECTION', y]), ...Object.values(s.fn || {}).filter(y => (y.secrets || []).some(q => dot(q) === f)).map(y => ['FUNCTION', y])].map(([k, y]) => ({ k, y, p: [c.n, s.n, y.n] })))).filter(z => u.browse(z.k, z.p)); }; US.usedBy = usedBy;
  US.delDlg = (c, p, then) => { const f = { t: '', any: false, err: '' }; const L = usedBy(c.ws, p).filter(z => z.k === 'CONNECTION'); dlg({ title: 'Delete secret', w: 520, body: d => `${f.err ? box('error', esc(f.err)) : ''}<p>Notebooks, jobs and functions that read <b class="i">${esc(dot(p))}</b> stop working. This cannot be undone.</p>${L.length ? chk(f.any, v => { f.any = v; d.paint(); }, `Delete it although ${L.length === 1 ? 'a connection uses' : L.length + ' connections use'} it: ${L.map(z => `<code>${esc(dot(z.p))}</code>`).join(', ')}`, { id: 'usAny' }) : ''}${fld('Enter the full name of the secret to confirm', inp({ v: f.t, on: v => { f.t = v; d.paint(); }, w: '100%', id: 'usDel', ph: dot(p), auto: true, mono: true }))}`,
    foot: () => [{ l: 'Cancel' }, { l: 'Delete', k: 'danger', id: 'usDelOk', dis: lc(f.t.trim()) !== dot(p) || (L.length > 0 && !f.any), fn: d => { f.err = CAT.guard(() => { DX.uc(c.ws).drop('SECRET', p, { force: f.any }); }); if (f.err) { d.paint(); return false; } save(); note('Secret deleted'); if (then) then(); else render(); return undefined; } }] }); };

  /* ---------- the page of a secret ---------- */
  let how = 'nb'; const HOW = [['nb', 'Notebook'], ['fn', 'Python function'], ['con', 'Connection']];
  const codeOf = p => ({
    nb: ['python', `token = dbutils.secrets.get(\n    catalog="${p[0]}",\n    schema="${p[1]}",\n    key="${p[2]}",\n)`, 'The notebook shows [REDACTED] when code prints the value.'],
    fn: ['sql', `CREATE OR REPLACE FUNCTION ${p[0]}.${p[1]}.sign_text(value STRING)\nRETURNS STRING\nLANGUAGE PYTHON\nSECRETS (${dot(p)})\nENVIRONMENT (\n  environment_version = '6'\n)\nAS $$\nimport hashlib\nimport hmac\nfrom databricks.secrets import get\n\nkey = get(catalog="${p[0]}", schema="${p[1]}", key="${p[2]}")\nreturn hmac.new(key.encode(), value.encode(), hashlib.sha256).hexdigest()\n$$`, 'The function reads the secret with the rights of its owner. Callers need only EXECUTE on the function.'],
    con: ['text', `{{secrets/${dot(p)}}}`, 'Enter this text in place of a token or a password. The owner of the connection needs READ SECRET, its users do not.'] });
  const page = c => {
    const w = c.ws; const u = DX.uc(w); const p = c.parts.slice(0, 3).map(lc); const x = p.length === 3 && u.get('SECRET', p); if (!x || !u.browse('SECRET', p)) return CAT.frame(c, null, CAT.missing(c, 'SECRET', p)); const t = CAT.tab([{ id: 'overview' }, { id: 'permissions' }], c.q.tab || 'overview'); let body = '';
    if (t === 'permissions') body = CAT.perms(c, 'SECRET', p, x); else {
      const L = usedBy(w, p); const [lang, code, tip] = codeOf(p)[how]; const may = !US.no(w, dot(p), DX.me(w));
      body = `<div class="dsplit2"><div>${US.late(x) ? box('warn', `This secret expired on ${day(x.exp)}. Programs can still read it. Enter a new value and a new date with Edit.`, { id: 'usLate' }) : ''}${CAT.desc(c, 'SECRET', p, x, { noAi: true })}
      <section class="gwsec"><header><div><h3>Use this secret</h3></div><span>${seg(HOW.map(([v, l]) => ({ v, l })), how, v => { how = v; render(); })}</span></header><div class="mxcode">${hl(code, lang)}${copyB(code, 'The code')}</div><p class="dmut">${tip}</p>${may ? '' : box('info', 'You can see this secret, but you cannot read its value. That needs the privilege READ SECRET.', { act: btn('Request permissions', () => CAT.request(c, 'SECRET', p), { sm: 1 }) })}</section>
      <section class="gwsec"><header><div><h3>Used by</h3></div></header>${L.length ? `<ul class="gwused">${L.map(z => `<li>${svg(CAT.iconOf(z.k, z.y), 14)} ${link(esc(dot(z.p)), CAT.href(z.k, z.p), { cls: 'mono' })}</li>`).join('')}</ul>` : '<p class="dmut">No connection and no function refers to this secret. Notebooks are not listed here.</p>'}</section></div>${CAT.about('About this secret', [['Location', link(esc(dot(p.slice(0, 2))), CAT.href('SCHEMA', p.slice(0, 2)), { cls: 'mono' })], CAT.ownRow(c, 'SECRET', p, x), ['Expiration date', x.exp ? `<span class="${US.late(x) ? 'derr' : ''}">${day(x.exp)}</span>` : 'Never'], ['Created', `${ts(x.at)}<br>${CAT.who(x.by)}`], ...(x.upd !== x.at ? [['Last updated', `${ts(x.upd)}<br>${CAT.who(x.updBy)}`]] : []), CAT.tagRow(c, 'SECRET', p, x)])}</div>`; }
    return CAT.frame(c, { k: 'SECRET', p }, `${CAT.head(c, 'SECRET', p, x, { right: CAT.kebab(c, 'SECRET', p, x) })}<div class="gwcat">${CAT.tabs(c, 'SECRET', p, [{ id: 'overview', l: 'Overview' }, { id: 'permissions', l: 'Permissions' }], t)}${body}</div>`);
  };
  DX.page('explore/secrets', { title: c => c.parts[2] || 'Secret', full: true, draw: page });
  // the entries Edit and Delete of the menu (js/dbx-cat.js)
  US.menu = (c, p) => { const u = DX.uc(c.ws); const mgr = u.mgr('SECRET', p); const own = u.manage('SECRET', p); return [{ l: 'Edit', icon: 'pencil', dis: !(mgr || u.has('WRITE SECRET', 'SECRET', p)) && 'You need WRITE SECRET or MANAGE', fn: () => US.editDlg(c, p) }, { l: 'Delete', icon: 'trash-2', danger: true, dis: !own && 'Only the owner and people with MANAGE can delete the secret', fn: () => US.delDlg(c, p, () => { if (c.route === 'explore/secrets') CAT.go('SCHEMA', p.slice(0, 2)); else render(); }) }]; };
  (DX.schNew = DX.schNew || []).push((c, p) => ({ l: 'Secret', icon: 'key-round', d: 'Password, token or key', fn: () => setTimeout(() => US.newDlg(c, p), 0) }));

  DX.pv.push({ id: 'udfnet', t: 'Enable networking for isolated workloads in Serverless SQL Warehouses', ph: 'Public Preview', on: false, doc: 'udf/unity-catalog', d: 'Python functions that run on a serverless SQL warehouse can download the packages of their ENVIRONMENT clause and call addresses on the internet. Notebooks and jobs do not need it.' });

  /* ---------- samples ----------
     fx_api_key has expired. service_desk_token belongs to a colleague: Alex sees it, but cannot read the value before somebody grants READ SECRET */
  US.samples = w => {
    if (!w.sample || w.name !== 'bestrun-ml') return; const a = DX.accOf(w); const u = DX.uc(w); const ml = a.uc.cats.bestrun_ml; if (!ml) return; const me = (a.users.find(x => x.admin) || {}).mail || S.me.email; const sam = 'sam.ito@bestrun.example'; const bot = (a.sps[0] || {}).id;
    const add = (s, n, by, d, exp, cmt, grants) => { const z = ml.sch[s]; if (!z || (z.sec || {})[n]) return; const at = Math.min(Date.now() - 6e4, d); (z.sec = z.sec || {})[n] = { n, id: u.gid(), owner: by, cmt, exp, at, by, upd: at, updBy: by, tags: {}, grants }; };
    add('cash_flow', 'fx_api_key', me, Date.UTC(2026, 9, 7, 8, 20), Date.UTC(2026, 11, 15), 'Key of the service for exchange rates. The treasury team renews it every three months', { 'data-scientists': ['READ SECRET'] });
    add('gateway', 'service_desk_token', sam, Date.UTC(2026, 10, 19, 10, 45), Date.UTC(2027, 2, 31), 'Token of the technical user in the ticket system, for the nightly export', bot ? { [bot]: ['READ SECRET'] } : {});
  };
  OB.seed('uc-secrets', w => { US.samples(w); });
})();
