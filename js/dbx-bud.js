/* SAP Databricks: budgets of the account and the costs of Genie Code, without pages.
   A budget adds up the list prices of the usage of a month (UTC). Its scope is a set of workspaces, all products or only the AI Gateway, and tags.
   Shared thresholds count everybody together, per-user thresholds each person alone. What happens at a threshold: an email, a webhook, or no more requests.
   Emails and webhook calls are only shown in the app, nothing is sent. When a threshold was reached is worked out from the usage and never stored.
   State: a.bud = [{ id, n, ws: [workspace id], res: all | gw, ext, tags: [{ k, v: [] }], th: [{ id, usd, mail: [], hook: [], block }], usr: { d, m, ov: [{ p, d, m }], act: { d, m: { mail, hook, block } } }, acl: { principal: MANAGER | VIEWER }, at, by, upd }] */
'use strict';
(() => {
  const BD = DX.bud = {}; const DAY = 864e5; const fail = DX.net.fail; const FREE = 150; // DBU of Genie Code for each person and month without costs
  BD.NEAR = 0.8; BD.FREE = FREE;
  const month = (t = Date.now()) => { const d = new Date(t); return [Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)]; }; BD.month = month;
  const dayOf = (t = Date.now()) => { const d = Math.floor(t / DAY) * DAY; return [d, d + DAY]; }; const span = p => p === 'd' ? dayOf() : month(); BD.span = span;
  BD.usd = n => '$' + (Math.abs(n) >= 1000 ? Math.round(n).toLocaleString('en-US') : (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

  /* ---------- Genie Code: free until 150 DBU in a month, only with the choices Auto and Cost optimized, and only for people ---------- */
  Object.assign(DX.SKU, { GENIE: ['SERVERLESS_REAL_TIME_INFERENCE', 'DBU', DX.SKU.MODEL_SERVING[2], 'TOKEN'], GENIE_FREE: ['GENIE_FREE_USAGE', 'DBU', 0, 'TOKEN'] });
  const isGenie = p => p === 'GENIE' || p === 'GENIE_FREE'; const TAG = { 'databricks-product': 'genie' }; const isSp = p => !String(p).includes('@');
  const genieMeta = mdl => ({ genie: { surface: 'GENIE_CODE', channel: 'UI', model_selection: mdl && mdl !== 'cost' ? 'GENIE_PICK' : 'GENIE_MODE' } });
  // DBU that somebody used in this month: { free, paid }
  BD.genie = (a, who, t = Date.now()) => { const [x, y] = month(t); const r = { free: 0, paid: 0 }; DX.usage(a).forEach(u => { if (isGenie(u.p) && u.h >= x && u.h < y && (u.i || {}).run_as === who) r[u.p === 'GENIE' ? 'paid' : 'free'] += u.q; }); return r; };
  // the costs of one answer: by the length of what the model read and wrote. A model that somebody chose is paid from the first request on
  BD.genieAdd = (w, who, inp, out, mdl) => {
    const FM = DX.fm; const M = FM && FM.get(mdl && mdl !== 'cost' ? mdl : mdl === 'cost' ? 'gpt-oss-120b' : 'claude-sonnet-4-6'); const q = FM && M && FM.cost ? FM.cost(M, inp, out) : inp / 1e6 * 42.857 + out / 1e6 * 214.286; const a = DX.accOf(w);
    const free = (mdl && mdl !== 'cost') || isSp(who) ? 0 : Math.max(0, Math.min(q, FREE - BD.genie(a, who).free)); const add = (p, n) => { if (n > 1e-9) DX.meter(w, p, n, genieMeta(mdl), { run_as: who }); }; add('GENIE_FREE', free); add('GENIE', q - free); fresh(); return { q, free, usd: (q - free) * DX.SKU.GENIE[2] };
  };
  // the sample account: Alex and Dana stay below the free amount, Sam uses more
  const samGenie = a => {
    const out = []; if (!a.ws[0] || !a.ws[0].sample) return out; const ml = a.ws.find(w => w.name === 'bestrun-ml'); const fi = a.ws.find(w => w.name === 'bestrun-finance'); const today = Math.floor(Date.now() / DAY) * DAY;
    [['alex.archer', ml, 4.6], ['sam.ito', fi, 13.5], ['dana.cole', fi, 2.1]].forEach(([n, w, avg]) => {
      if (!w || !w.sample) return; let sum = 0; let mon = -1; const who = `${n}@bestrun.example`; const first = month(today - 60 * DAY)[0];
      for (let t = first; t < today; t += DAY) { const d = new Date(t); if (d.getUTCMonth() !== mon) { mon = d.getUTCMonth(); sum = 0; } const wd = d.getUTCDay(); if (wd === 0 || wd === 6) continue; const r = DX.rng(`genie-${a.id}-${n}-${t}`); const q = avg * (0.4 + r() * 1.2); const free = Math.max(0, Math.min(q, FREE - sum)); sum += q; if (t < today - 60 * DAY) continue; const row = (p, k) => out.push({ h: t + (8 + Math.floor(r() * 8)) * 36e5, w: w.id, p, q: k, m: genieMeta(''), i: { run_as: who }, id: who, t: TAG }); if (free > 0) row('GENIE_FREE', free); if (q > free) row('GENIE', q - free); }
    });
    return out;
  };
  const usage0 = DX.usage; let SG = { k: '', L: [] }; DX.usage = a => { const k = `${a.id}|${Math.floor(Date.now() / DAY)}|${a.ws.map(w => w.id).join()}`; if (SG.k !== k) SG = { k, L: samGenie(a) }; return SG.L.length ? usage0(a).concat(SG.L) : usage0(a); };

  /* ---------- the rows that a budget can count: { t, ws, usd, who, tags, ext } ---------- */
  let MEM = new Map(); const fresh = () => { MEM = new Map(); }; BD.fresh = fresh;
  BD.rows = (a, res) => {
    const G = res === 'gw' && DX.gw && DX.gw.ui ? DX.gw.ui.rows(a.ws[0] || {}) : []; const k = `${a.id}|${res}|${(a.use || []).reduce((s, x) => s + x.q, 0)}|${G.length}|${Math.floor(Date.now() / 6e4)}`; if (MEM.has(k)) return MEM.get(k); const L = [];
    DX.usage(a).forEach(x => { if (res === 'gw' && x.p !== 'GENIE') return; const usd = x.q * (DX.SKU[x.p] || [0, 0, 0])[2]; if (usd) L.push({ t: x.h, ws: x.w, usd, who: (x.i || {}).run_as || (x.i || {}).owned_by || '', tags: x.t || (isGenie(x.p) ? TAG : {}), p: x.p }); });
    const T = new Map(); const tags = r => { if (!T.has(r.n)) { const w = a.ws.find(y => y.id === r.ws); const V = w && DX.gw.get(w, r.n); T.set(r.n, (V && V.tags) || {}); } return T.get(r.n); };
    G.forEach(r => { if (!r.usd || r.k === 'MCP_SERVICE' || r.dt === 'PROVISIONED_THROUGHPUT_FOUNDATION_MODEL') return; L.push({ t: r.t, ws: r.ws, usd: r.usd, who: r.who, tags: tags(r), ext: r.dt === 'EXTERNAL_FOUNDATION_MODEL', svc: r.n }); });
    L.sort((x, y) => x.t - y.t); if (MEM.size > 8) fresh(); MEM.set(k, L); return L;
  };
  // does a budget look at this workspace and these tags? A budget with several tags wants all of them
  const inScope = (B, ws, tags) => (!B.ws.length || B.ws.includes(ws)) && B.tags.every(t => t.v.includes(String((tags || {})[t.k])));
  const counts = (B, r) => (!r.ext || B.ext) && inScope(B, r.ws, r.tags);
  BD.of = (a, B, [x, y], who) => BD.rows(a, B.res).filter(r => r.t >= x && r.t < y && (!who || r.who === who) && counts(B, r)); const sum = L => L.reduce((s, r) => s + r.usd, 0);
  BD.spent = (a, B, sp = month(), who = '') => sum(BD.of(a, B, sp, who));
  // when was an amount reached? The time of the request that went over it, or null
  BD.hit = (a, B, usd, sp = month(), who = '') => { let s = 0; for (const r of BD.of(a, B, sp, who)) { s += r.usd; if (s >= usd) return r.t; } return null; };
  // the sums from day to day of this month, until today
  BD.series = (a, B, who = '') => { const [x, y] = month(); const n = Math.round((y - x) / DAY); const d = Array(n).fill(0); BD.of(a, B, [x, y], who).forEach(r => { d[Math.floor((r.t - x) / DAY)] += r.usd; }); let s = 0; const now1 = Math.floor((Date.now() - x) / DAY); return d.map((v, i) => { s += v; return i <= now1 ? s : null; }); };
  // the amount for one person in a period: the highest override of the person and of all their groups, otherwise the default
  BD.limit = (a, B, who, p) => { const U = B.usr; if (!U || !U[p]) return 0; const l = [who, ...DX.groupsOf(a, who)]; return Math.max(U[p], ...(U.ov || []).filter(o => l.includes(o.p) && o[p]).map(o => o[p])); };
  BD.people = (a, B) => { const M = new Map(); BD.of(a, B, month()).forEach(r => { if (r.who) M.set(r.who, (M.get(r.who) || 0) + r.usd); }); return [...M].sort((x, y) => y[1] - x[1]).map(x => x[0]); };
  const word = s => s >= 1 ? 'over' : s >= BD.NEAR ? 'near' : 'under';
  // the state of the shared thresholds: how much of the highest one is used
  BD.state = (a, B) => { const T = [...B.th].sort((x, y) => x.usd - y.usd); const top = T[T.length - 1]; const s = BD.spent(a, B); return { spent: s, top: top ? top.usd : 0, part: top ? s / top.usd : 0, st: top ? word(s / top.usd) : B.usr && (B.usr.d || B.usr.m) && BD.people(a, B).some(p => BD.person(a, B, p).st === 'over') ? 'over' : 'under' }; };
  BD.person = (a, B, who) => { const one = p => { const lim = BD.limit(a, B, who, p); const s = BD.spent(a, B, span(p), who); return { lim, s, part: lim ? s / lim : 0, st: lim ? word(s / lim) : 'under' }; }; const d = one('d'); const m = one('m'); return { d, m, st: [d.st, m.st].includes('over') ? 'over' : [d.st, m.st].includes('near') ? 'near' : 'under' }; };

  /* ---------- budgets ---------- */
  const seed = a => {
    if (!a.ws[0] || !a.ws[0].sample) return []; const ml = a.ws.find(w => w.name === 'bestrun-ml'); const me = 'alex.archer@bestrun.example'; const at = '2026-10-05T08:12:00Z';
    return [
      { id: '5e0c1b7a-41d2-4f6e-9a83-2c7d90b1e4f8', n: 'All workspaces', ws: [], res: 'all', tags: [], th: [{ id: 'a1', usd: 400, mail: ['finance.admins@bestrun.example'], hook: [], block: false }, { id: 'a2', usd: 800, mail: ['finance.admins@bestrun.example', me], hook: [], block: false }], acl: { [me]: 'MANAGER', 'finance-analysts': 'VIEWER' }, at, by: me, upd: at },
      { id: 'c94d2f36-8b17-4a05-b6e1-70f35a9d28c2', n: 'Gen AI development', ws: ml ? [ml.id] : [], res: 'gw', tags: [], th: [{ id: 'b1', usd: 5, mail: [me], hook: [], block: false }, { id: 'b2', usd: 60, mail: [me], hook: [], block: true }], usr: { d: 0, m: 15, ov: [{ p: 'data-scientists', d: 0, m: 20 }], act: { d: {}, m: { mail: [me], hook: [], block: true } } }, acl: { [me]: 'MANAGER' }, at, by: me, upd: at },
    ];
  };
  BD.list = a => { if (!a.bud) { a.bud = seed(a); save(); } return a.bud; }; BD.get = (a, id) => BD.list(a).find(b => b.id === id) || null;
  BD.fresh1 = () => ({ id: '', n: '', ws: [], res: 'all', ext: false, tags: [], th: [], usr: { d: 0, m: 0, ov: [], act: { d: {}, m: {} } }, acl: {} });
  const MAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/; BD.mails = t => { const l = String(t || '').split(/[\s,;]+/).filter(Boolean); const b = l.find(x => !MAIL.test(x)); return { l, bad: !l.length ? 'Enter at least one email address.' : b ? `${b} is not an email address.` : '' }; };
  // the first mistake as text
  BD.bad = (a, B, isNew) => {
    if (!B.n.trim()) return 'Enter a name for the budget.'; if (BD.list(a).some(x => x.id !== B.id && x.n.toLowerCase() === B.n.trim().toLowerCase())) return `A budget with the name ${B.n.trim()} exists already.`; if (isNew && BD.list(a).length >= 1000) return 'An account can have at most 1,000 budgets.';
    const T = B.th.map(t => t.usd); const U = B.usr || {}; if (!T.length && !U.d && !U.m) return B.res === 'gw' ? 'Add at least one shared threshold or a default per-user threshold.' : 'Add at least one threshold.'; if (T.some(x => !(x > 0))) return 'A threshold must be more than $0.'; if (T.length > 4) return 'A budget can have at most four shared thresholds.'; if (new Set(T).size !== T.length) return 'Every shared threshold needs its own amount.';
    const bl = B.th.filter(t => t.block); if (bl.length && B.res !== 'gw') return 'Only budgets for the AI Gateway can block usage.'; if (bl.length > 1) return 'Only one shared threshold can block usage.'; if (bl.length && bl[0].usd !== Math.max(...T)) return 'Only the highest shared threshold can block usage.';
    if (B.res !== 'gw' && (U.d || U.m)) return 'Per-user thresholds need the resource type AI Gateway.'; if (U.d && U.m && U.d >= U.m) return 'The daily threshold must be lower than the monthly threshold.'; if ((U.ov || []).length > 100) return 'A budget can have at most 100 overrides.';
    for (const o of U.ov || []) for (const p of ['d', 'm']) if (o[p] && (!U[p] || o[p] <= U[p])) return `The override for ${DX.userName(o.p)} must be higher than the default ${p === 'd' ? 'daily' : 'monthly'} threshold.`; return '';
  };
  BD.put = (a, B, isNew) => { const m = BD.bad(a, B, isNew); if (m) throw fail('INVALID_PARAMETER_VALUE', m); const L = BD.list(a); const old = L.find(x => x.id === B.id); const N = { ...B, n: B.n.trim(), th: [...B.th].sort((x, y) => x.usd - y.usd).map(t => ({ ...t, id: t.id || DX.hex(8) })), upd: now() }; if (B.res !== 'gw') { delete N.usr; delete N.ext; } if (old) L[L.indexOf(old)] = N; else { N.id = N.id || DX.gid(); N.at = now(); N.by = DX.net.who(); N.acl = { [DX.net.who()]: 'MANAGER', ...B.acl }; L.push(N); } DX.net.audit(a, 'budgets', old ? 'updateBudget' : 'createBudget', { 'budget.budget_configuration_id': N.id, 'budget.display_name': N.n }); fresh(); save(); return N; };
  BD.drop = (a, id) => { const L = BD.list(a); const i = L.findIndex(x => x.id === id); if (i < 0) throw fail('RESOURCE_DOES_NOT_EXIST', `Budget ${id} does not exist.`, 404); const [B] = L.splice(i, 1); DX.net.audit(a, 'budgets', 'deleteBudget', { account_id: a.id, budget_id: id }); save(); };
  // keys and values of tags that usage carries already
  BD.tagsOf = (a, res) => { const M = new Map(); const add = (k, v) => { if (!M.has(k)) M.set(k, new Set()); M.get(k).add(String(v)); }; BD.rows(a, res).forEach(r => Object.entries(r.tags || {}).forEach(([k, v]) => add(k, v))); a.ws.forEach(w => { if (res === 'gw') { if (DX.gw) DX.gw.list(w).forEach(x => Object.entries(x.v.tags || {}).forEach(([k, v]) => add(k, v))); } else { (w.wh || []).forEach(h => (h.tags || []).forEach(([k, v]) => add(k, v))); } }); add('databricks-product', 'genie'); return M; };

  /* ---------- a request asks: is there a budget that stops it? ----------
     x: { tags, ext, genie, mdl }. The text says which budget it is and when the person can go on */
  const until = p => { const t = span(p)[1]; return `${new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}, 00:00 UTC`; };
  BD.check = (w, who, x = {}) => {
    const a = DX.accOf(w); const ids = []; let no = ''; const L = (a.bud || (a.ws[0] && a.ws[0].sample ? BD.list(a) : [])).filter(B => B.res === 'gw' && (!x.ext || B.ext) && inScope(B, w.id, x.genie ? { ...TAG, ...x.tags } : x.tags)); if (!L.length) return { d: 'NO_MATCH', ids, no };
    L.forEach(B => {
      ids.push(B.id); if (no) return; const t = B.th.find(y => y.block); if (t && BD.spent(a, B) >= t.usd) { no = `The budget "${B.n}" is exhausted: the shared monthly threshold of ${BD.usd(t.usd)} is reached. Requests work again on ${until('m')}, or when somebody raises the threshold.`; return; }
      for (const p of ['d', 'm']) { const lim = BD.limit(a, B, who, p); if (lim && ((B.usr.act || {})[p] || {}).block && BD.spent(a, B, span(p), who) >= lim) { no = `Your ${p === 'd' ? 'daily' : 'monthly'} threshold of ${BD.usd(lim)} in the budget "${B.n}" is reached. You can go on on ${until(p)}, or when somebody raises the threshold.`; return; } }
    });
    return { d: no ? 'DENIED' : 'ALLOWED', ids, no };
  };
  // Genie Code goes on with the free amount, whatever a budget says
  BD.genieNo = (w, who, mdl) => { const free = !(mdl && mdl !== 'cost') && !isSp(who) && BD.genie(DX.accOf(w), who).free < FREE - 1e-6; return free ? '' : BD.check(w, who, { genie: true }).no; };

  /* ---------- messages: what a threshold sent in this period ----------
     { id, B, th | p, who, at, usd (the threshold), spent, mail: [], hook: [] }. A threshold that was reached before the budget existed sends when the budget is saved */
  BD.events = (a, B) => {
    const out = []; const add = (id, usd, sp, who, act, x) => { const mail = act.mail || []; const hook = act.hook || []; if (!usd) return; const t = BD.hit(a, B, usd, sp, who); if (t === null) return; const at = Math.max(t, Date.parse(B.upd)); out.push({ id, B, usd, at, who, mail, hook, block: !!act.block, spent: sum(BD.of(a, B, [sp[0], Math.max(t, at) + 1], who)), sp, ...x }); };
    B.th.forEach(t => add(t.id, t.usd, month(), '', t, { p: 'm', th: t })); const U = B.usr; if (B.res === 'gw' && U) ['d', 'm'].forEach(p => { if (U[p]) BD.people(a, B).forEach(who => add(`${p}-${who}`, BD.limit(a, B, who, p), span(p), who, (U.act || {})[p] || {}, { p })); }); return out.sort((x, y) => y.at - x.at);
  };
  const dec = n => (Math.round(n * 100) / 100).toFixed(2); const iso = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
  const TYPES = { all: 'BUDGET_RESOURCE_TYPE_ALL_RESOURCES', gw: 'BUDGET_RESOURCE_TYPE_UNITY_AI_GATEWAY' }; const filter = B => ({ ...(B.ws.length ? { workspace_id: { operator: 'IN', values: B.ws.map(Number) } } : {}), ...(B.tags.length ? { tags: B.tags.map(t => ({ key: t.k, value: { operator: 'IN', values: t.v } })) } : {}) });
  const userId = (a, p) => { const u = a.users.find(x => x.mail === p); const s = a.sps.find(x => x.id === p); const g = a.groups.find(x => x.n === p); return Number(u ? u.id : s ? DX.net.spNum(s) : g ? g.id : 0); };
  // the body of the call to a webhook
  BD.payload = (a, e) => ({ event_type: 'budgets.on_threshold_exceeded', event_id: DX.gid(DX.rng(`${e.B.id}${e.id}${e.at}`)), schema_version: '1', account_id: a.id, budget: { budget_configuration_id: e.B.id, display_name: e.B.n, resource_type: TYPES[e.B.res], filter: filter(e.B) }, alert: { alert_configuration_id: DX.gid(DX.rng(`${e.B.id}${e.who ? e.p : e.id}`)), scope_type: `ALERT_CONFIGURATION_SCOPE_TYPE_${e.who ? 'PER_USER' : 'SHARED'}`, time_period: e.p === 'd' ? 'DAY' : 'MONTH', trigger_type: 'CUMULATIVE_SPENDING_EXCEEDED', quantity_type: 'LIST_PRICE_DOLLARS_USD' }, evaluation: { evaluated_at: iso(e.at), quantity_threshold: dec(e.usd), current_spend: dec(Math.max(e.spent, e.usd)), period: { start: iso(e.sp[0]), end: iso(e.sp[1]) } }, ...(e.who ? { principal: { principal_id: userId(a, e.who), user_name: DX.userName(e.who) === e.who || !isSp(e.who) ? e.who : DX.userName(e.who) } } : {}) });

  /* ---------- the form of the interface /api/2.1/accounts/<account>/budgets ---------- */
  const acts = t => [...(t.mail || []).map(m => ({ action_configuration_id: DX.gid(DX.rng('act' + m)), action_type: 'EMAIL_NOTIFICATION', target: m })), ...(t.block ? [{ action_configuration_id: DX.gid(DX.rng('block')), action_type: 'BLOCK_USAGE' }] : [])];
  BD.json = (a, B) => { const one = (id, scope, per, usd, act, ov) => ({ alert_configuration_id: DX.gid(DX.rng(`${B.id}${id}`)), scope_type: `ALERT_CONFIGURATION_SCOPE_TYPE_${scope}`, time_period: per, trigger_type: 'CUMULATIVE_SPENDING_EXCEEDED', quantity_type: 'LIST_PRICE_DOLLARS_USD', quantity_threshold: dec(usd), action_configurations: acts(act), ...(ov && ov.length ? { principal_overrides: ov } : {}) }); const U = B.usr || {}; return { budget_configuration_id: B.id, account_id: a.id, display_name: B.n, resource_type: TYPES[B.res], ...(B.ext ? { include_external_spend: true } : {}), filter: filter(B), alert_configurations: [...B.th.map(t => one(t.id, 'SHARED', 'MONTH', t.usd, t)), ...['d', 'm'].filter(p => U[p]).map(p => one(p, 'PER_USER', p === 'd' ? 'DAY' : 'MONTH', U[p], (U.act || {})[p] || {}, (U.ov || []).filter(o => o[p]).map(o => ({ principal_id: userId(a, o.p), override_threshold: dec(o[p]) }))))], create_time: Date.parse(B.at), update_time: Date.parse(B.upd) }; };
  BD.parse = (a, b, old) => {
    const N = { ...BD.fresh1(), ...(old ? { id: old.id, at: old.at, by: old.by, acl: old.acl } : {}), n: String(b.display_name || '') }; N.res = old ? old.res : b.resource_type === TYPES.gw ? 'gw' : 'all'; N.ext = !!b.include_external_spend; const f = b.filter || {}; N.ws = ((f.workspace_id || {}).values || []).map(v => { const w = a.ws.find(x => x.id === String(v)); if (!w) throw fail('INVALID_PARAMETER_VALUE', `Workspace ${v} does not belong to the account.`); return w.id; }); N.tags = (f.tags || []).map(t => ({ k: t.key, v: (t.value || {}).values || [] }));
    if (old && (JSON.stringify(N.ws) !== JSON.stringify(old.ws) || JSON.stringify(N.tags) !== JSON.stringify(old.tags))) throw fail('INVALID_PARAMETER_VALUE', 'The filter of a budget cannot be changed. Create a new budget instead.'); const who = id => { const u = a.users.find(x => String(x.id) === String(id)); const g = a.groups.find(x => String(x.id) === String(id)); const s = a.sps.find(x => DX.net.spNum(x) === String(id)); if (!u && !g && !s) throw fail('INVALID_PARAMETER_VALUE', `Principal ${id} does not exist.`); return u ? u.mail : g ? g.n : s.id; };
    (b.alert_configurations || []).forEach(c => { const usd = Number(c.quantity_threshold); if (!(usd > 0)) throw fail('INVALID_PARAMETER_VALUE', 'quantity_threshold must be a positive number.'); const A = c.action_configurations || []; const act = { mail: A.filter(x => x.action_type === 'EMAIL_NOTIFICATION').map(x => x.target), hook: [], block: A.some(x => x.action_type === 'BLOCK_USAGE') }; if (c.scope_type === 'ALERT_CONFIGURATION_SCOPE_TYPE_PER_USER') { const p = c.time_period === 'DAY' ? 'd' : 'm'; N.usr[p] = usd; N.usr.act[p] = act; (c.principal_overrides || []).forEach(o => { const w = who(o.principal_id); let r = N.usr.ov.find(x => x.p === w); if (!r) { r = { p: w, d: 0, m: 0 }; N.usr.ov.push(r); } r[p] = Number(o.override_threshold); }); } else N.th.push({ id: c.alert_configuration_id ? (old && (old.th.find(t => DX.gid(DX.rng(`${old.id}${t.id}`)) === c.alert_configuration_id) || {}).id) || '' : '', usd, ...act }); });
    return N;
  };
})();
