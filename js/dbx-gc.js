'use strict';
/* SAP Databricks: Genie Code, the assistant in every page. This file keeps the chats and runs the work on a request:
   the parts of an answer (thoughts, steps, text, code that runs), the approvals and the rules of auto-approve.
   js/dbx-gc-do.js decides what to do with a request, js/dbx-gc-ui.js draws the pane.
   State: w.gc = { chats: [{ id, t, at, upd, by, mdl, acl, auto, fork, made[], done }], u: { <user>: { open[], cur, act, ok{}, view, pol } } }.
   The messages are in the browser store under gc:<chat id> = { m: [message] }.
   message of the user: { id, who: 'u', at, t, refs[], files[], ctx, wait }
   message of Genie Code: { id, who: 'g', at, end, st: run | ok | stop | err, tab, parts[], fb }
   part: { k: think | step | text | code | run | edit | ask | cards | sug | src, ... } */
(() => {
  const GC = DX.genie = { pace: 1, cmds: [], hooks: {} }; const lc = s => String(s === undefined || s === null ? '' : s).toLowerCase();
  const MANY = 80; // chats that a user keeps in a workspace
  const of = GC.of = w => { const g = w.gc = w.gc || {}; g.chats = g.chats || []; g.u = g.u || {}; return g; };
  const my = GC.my = w => { const g = of(w); const m = DX.me(w); const p = g.u[m] = g.u[m] || {}; p.open = p.open || []; p.ok = p.ok || {}; p.act = p.act || 'auto'; p.view = p.view || 'dock'; return p; };

  /* ---------- chats ---------- */
  // 2: own chat, 1: shared with the user, 0: not visible
  const lvl = GC.lvl = (w, c) => { const m = DX.me(w); if (c.by === m) return 2; const mine = [m, ...DX.groupsOf(DX.accOf(w), m).map(g => g.n), 'users', 'All workspace users']; return (c.acl || []).some(a => mine.includes(a.who)) ? 1 : 0; };
  GC.list = (w, all) => of(w).chats.filter(c => all ? lvl(w, c) : c.by === DX.me(w)).sort((a, b) => b.upd - a.upd);
  const get = GC.get = (w, id) => of(w).chats.find(c => c.id === id && lvl(w, c)) || null;
  const BOX = new Map(); const LOAD = new Map(); // messages of the chats that were opened in this browser tab
  const msgs = GC.msgs = c => { const b = BOX.get(c.id); if (b) return b.m; load(c); return null; };
  const load = GC.load = c => { if (BOX.has(c.id)) return Promise.resolve(BOX.get(c.id).m); if (!LOAD.has(c.id)) LOAD.set(c.id, DX.store.load('gc:' + c.id).then(v => { LOAD.delete(c.id); if (!BOX.has(c.id)) BOX.set(c.id, v && v.m ? v : { m: [] }); GC.draw(); return BOX.get(c.id).m; })); return LOAD.get(c.id); };
  DX.stale.push(k => { const m = /^gc:(.+)$/.exec(String(k)); if (m && !RUN.has(m[1])) { BOX.delete(m[1]); GC.draw(); } });
  const LATE = new Map(); // a chat is written at most twice a second while an answer grows
  const keep = GC.keep = (c, quick) => { if (c.side) return; const put = () => { LATE.delete(c.id); const b = BOX.get(c.id); if (b) DX.store.put('gc:' + c.id, b); }; if (LATE.has(c.id)) { if (!quick) return; clearTimeout(LATE.get(c.id)); } if (quick) put(); else LATE.set(c.id, setTimeout(put, 500)); };
  // the title of a chat: the first request without polite words
  GC.title = t => {
    let s = String(t || '').replace(/@\[([^\]]+)\]/g, (m, p) => p.split('.').pop()).replace(/\s+/g, ' ').trim(); const cmd = /^\/(\w+)\s*(.*)$/.exec(s); if (cmd) { const n = cmd[1].replace(/([A-Z])/g, ' $1').toLowerCase().replace(/^get /, ''); s = `${n} ${cmd[2]}`.trim(); }
    s = s.replace(/^(?:hi|hello|hey|hallo)[,!. ]+/i, '').replace(/^(?:can|could|would|will) you (?:please )?|^please |^(?:i (?:want|need|would like|'d like) (?:you )?to |help me (?:to )?|let'?s )/i, '').replace(/^how (?:do|can|could|should) (?:i|we|you) /i, '').replace(/[?!. ]+$/, '');
    if (s.length > 46) s = s.slice(0, 46).replace(/\s+\S*$/, '') + '...'; return s ? s[0].toUpperCase() + s.slice(1) : 'New chat';
  };
  GC.make = (w, x = {}) => { const g = of(w); const c = { id: DX.gid(), t: 'New chat', at: Date.now(), upd: Date.now(), by: DX.me(w), ...x }; g.chats.unshift(c); BOX.set(c.id, { m: [] }); const mine = GC.list(w).filter(y => !y.sch); if (mine.length > MANY) mine.slice(MANY).forEach(y => { if (!RUN.has(y.id)) GC.drop(w, y); }); return c; };
  // a new chat in a new tab of the pane; an empty chat is used again
  GC.fresh = w => { const p = my(w); const e = p.open.map(id => get(w, id)).find(c => c && !c.n && !c.mk); const c = e || GC.make(w); return GC.show(w, c); };
  GC.show = (w, c) => { const p = my(w); if (!p.open.includes(c.id)) p.open.push(c.id); p.cur = c.id; delete c.done; if (p.open.length > 12) { const i = p.open.findIndex(id => id !== c.id && !RUN.has(id)); if (i >= 0) p.open.splice(i, 1); } save(); GC.draw(); return c; };
  GC.cur = w => { const p = my(w); const L = p.open.filter(id => get(w, id)); if (L.length !== p.open.length) p.open = L; if (!L.includes(p.cur)) p.cur = L[L.length - 1] || ''; return p.cur ? get(w, p.cur) : null; };
  GC.shut = (w, c) => { const p = my(w); const i = p.open.indexOf(c.id); p.open = p.open.filter(id => id !== c.id); if (p.cur === c.id) p.cur = p.open[Math.min(i, p.open.length - 1)] || ''; if (!c.n && !RUN.has(c.id)) GC.drop(w, c); save(); GC.draw(); };
  const drop = GC.drop = (w, c) => { GC.stop(c); const g = of(w); g.chats = g.chats.filter(x => x.id !== c.id); Object.values(g.u).forEach(p => { p.open = (p.open || []).filter(id => id !== c.id); }); BOX.delete(c.id); clearTimeout(LATE.get(c.id)); LATE.delete(c.id); DX.store.del('gc:' + c.id); };
  const clone = v => typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v));
  // a copy of a chat, up to a message when one is given
  GC.copy = async (w, c, upto, name) => { const L = await load(c); const i = upto ? L.findIndex(m => m.id === upto) : L.length - 1; const n = GC.make(w, { t: name || `Copy of ${c.t}`, n: 1, mdl: c.mdl, eff: c.eff, ...(upto ? { fork: { id: c.id, t: c.t } } : {}) }); const M = clone(L.slice(0, i + 1)).filter(m => !m.wait); M.forEach(m => { m.id = uid('m'); if (m.st === 'run') m.st = 'stop'; (m.parts || []).forEach(p => { if (p.st === 'ask' || p.st === 'run') p.st = 'skip'; delete p.open; }); }); if (upto && M.length) M[M.length - 1].cut = 1; BOX.set(n.id, { m: M }); keep(n, true); save(); return n; };

  /* ---------- the page that is open: the chip in a chat, and what "this table" or "this notebook" means ---------- */
  const PAGES = { home: ['house', 'Home page'], recents: ['clock', 'Recents'], search: ['search', 'Search'], workspace: ['folder', 'Workspace'], editor: ['folder-open', 'Workspace editor'], 'sql/editor': ['sqled', 'SQL editor'], 'sql/queries': ['queries', 'Queries'], 'sql/history': ['history', 'Query History'], 'sql/warehouses': ['server', 'SQL Warehouses'], 'sql/alerts': ['bell', 'Alerts'], explore: ['shapes', 'Catalog'], 'explore/data': ['shapes', 'Catalog'], jobs: ['jobs', 'Jobs & Pipelines'], 'jobs/runs': ['jobs', 'Runs'], 'ml/experiments': ['flask-conical', 'Experiments'], 'ml/models': ['models', 'Models'], 'ml/serving': ['cloud-model', 'Serving'], 'ml/playground': ['sparkles', 'Playground'], 'ml/agents': ['agents', 'Agents'], 'ml/gateway': ['gateway', 'AI Gateway'], 'ml/features': ['layers', 'Features'], 'ml/forecast': ['flask-conical', 'Forecasting'], settings: ['settings', 'Settings'], 'compute/ai-search': ['scan-search', 'AI Search'], 'genie-code': ['asst', 'Genie Code'] };
  GC.page = c => {
    c = c || DX.ctx(); if (!c) return null; const w = c.ws; const r = c.route; const p = c.parts; const at = (k, l, icon, x) => ({ k, l, icon, href: location.hash.replace(/^#?/, '#'), ...x }); const t = (k, id) => { const d = DX.types[k]; const x = d && d.get && d.get(w, id); return x ? at(k, x.n, x.icon || d.icon, { id }) : null; };
    if (DX.fr && DX.fr.at(c)) { const o = DX.fr.cur(w, DX.fr.gOf(c)); if (o) return at(o.t, o.n, DX.ob.icon(o), { id: o.id, ...(r === 'genie-code' ? { href: DX.ob.href(w, o) } : {}) }); }
    if (r === 'genie-code') return null; // the chat fills the page and nothing is open beside it
    if (r === 'explore/data' && p.length) { const k = ['CATALOG', 'SCHEMA', 'TABLE'][p.length - 1]; const o = k && DX.uc(w).get(k, p.slice(0, 3)); return o ? at(lc(k), p[p.length - 1], k === 'TABLE' ? DX.cat.tblIcon(o) : k === 'SCHEMA' ? 'schema' : DX.cat.catIcon(o), { p: p.join('.') }) : at('page', 'Catalog', 'shapes'); }
    if (/^explore\/(volumes|functions|models|services|connections)$/.test(r) && p.length > 2) return at({ volumes: 'volume', functions: 'function', models: 'model', services: 'service', connections: 'connection' }[r.slice(8)], p[2], { volumes: 'volume', functions: 'fx', models: 'models', services: 'gateway', connections: 'plug' }[r.slice(8)], { p: p.slice(0, 3).join('.'), ...(p.length > 3 ? { dir: p.slice(3).join('/') } : {}) });
    if (r === 'jobs' && p[0]) { const J = DX.jobs.get(w, p[0]); if (J) return p[1] === 'runs' && p[2] ? at('run', `Run of ${J.set.name}`, 'jobs', { id: p[2], job: p[0] }) : at('job', J.set.name, 'jobs', { id: p[0] }); }
    if (r === 'ml/serving' && p[0] && p[0] !== 'create') { const E = DX.srv && DX.srv.get(w, p[0]); if (E) return at('endpoint', p[0], 'cloud-model', { id: p[0] }); }
    if (r === 'ml/experiments' && p[0]) return t('experiment', p[0]) || at('page', 'Experiments', 'flask-conical'); if (r === 'sql/alerts' && p[0]) return t('alert', p[0]) || at('page', 'Alerts', 'bell'); if (r === 'workspace' && p[0]) return t('folder', p[0]) || at('page', 'Workspace', 'folder');
    if (r === 'ml/agents' && p[0]) { const G = DX.agents && DX.agents.get(w, p[0]); if (G) return at('agent', G.n, 'agents', { id: G.id }); }
    if (r === 'ml/gateway' && p[1]) return at('service', p[1].split('.').pop(), 'gateway', { p: p[1] }); if (r === 'compute/ai-search' && p[0]) return at('vs', p[0], 'scan-search', { id: p[0] });
    const d = PAGES[r]; const T = DX.pages[r]; let l = d ? d[1] : ''; if (!l && T) try { l = typeof T.title === 'function' ? T.title(c) : T.title; } catch (e) { l = ''; } return at('page', l || 'SAP Databricks', d ? d[0] : 'file', { r });
  };
  const same = (a, b) => !!a && !!b && a.k === b.k && a.l === b.l && (a.id || a.p || a.r || '') === (b.id || b.p || b.r || '');

  /* ---------- work on a request ---------- */
  const RUN = new Map(); const ASK = new Map(); const CUT = GC.CUT = { cut: true }; GC.busy = c => !!c && RUN.has(c.id); GC.run = c => RUN.get(c.id);
  // an answer that another browser tab writes counts as running for 20 seconds after its last sign of life
  GC.alive = (c, m) => m.st === 'run' && (RUN.has(c.id) || m.tab !== TAB && Date.now() - (m.beat || 0) < 20000);
  GC.wants = c => { const A = RUN.get(c.id); return !!A && A.m.parts.some(p => p.st === 'ask'); };
  const last = L => { for (let i = L.length - 1; i >= 0; i--) if (L[i].ctx) return L[i].ctx; return null; };
  GC.send = async (w, c, q) => {
    const L = await load(c); const u = { id: uid('m'), who: 'u', at: Date.now(), t: q.t || '' }; if ((q.refs || []).length) u.refs = q.refs; if ((q.files || []).length) u.files = q.files; if (q.hid) u.hid = q.hid; if (q.sch) { u.sch = 1; if (q.q && q.q !== q.t) u.q = q.q; }
    const pg = q.ctx === undefined ? GC.page() : q.ctx; const old = last(L); if (pg && !same(pg, old)) u.ctx = pg; if (pg) u.on = pg; L.push(u); if (!c.n && !c.nm) c.t = GC.title(q.t); c.n = (c.n || 0) + 1; c.upd = Date.now(); delete c.done; const H = my(w); if (q.t && !q.hid && !q.sch) H.hist = [q.t, ...(H.hist || []).filter(t => t !== q.t)].slice(0, 30); save(); keep(c);
    if (RUN.has(c.id)) { u.wait = 1; GC.draw(); return u; } return answer(w, c, u);
  };
  // what an answer costs: every step sends the last messages to the model once more. The numbers are an estimate from the length of the texts
  const bill = (A, L) => { const len = o => Math.min(16000, JSON.stringify(o || '').length) / 4; const n = 1 + A.m.parts.filter(p => /^(step|run|code|edit|plan|ask)$/.test(p.k)).length; const read = Math.min(20000, 6500 + L.slice(-12).reduce((s, x) => s + len(x.parts || x.t), 0)); DX.bud.genieAdd(A.w, A.me, read * n, 120 * n + len(A.m.parts), A.c.mdl); };
  const answer = async (w, c, u) => {
    const L = BOX.get(c.id).m; const m = { id: uid('m'), who: 'g', at: Date.now(), st: 'run', tab: TAB, beat: Date.now(), to: u.id, parts: [] }; const i = L.indexOf(u); L.splice(i + 1, 0, m); const A = work(w, c, u, m); RUN.set(c.id, A); GC.draw(true);
    const beat = setInterval(() => { m.beat = Date.now(); keep(c); }, 5000);
    const no = DX.bud ? DX.bud.genieNo(w, A.me, c.mdl) : ''; // the budgets of the account console
    try { if (no) A.push({ k: 'text', t: `**Genie Code is paused for you.** ${no}` }); else await GC.brain(A); m.st = 'ok'; if (!m.parts.length) A.push({ k: 'text', t: 'I have nothing to add to this.' }); } catch (e) { if (e === CUT || A.cut) m.st = 'stop'; else { console.error(e); m.st = 'err'; m.err = DX.cat.msg(e); } }
    clearInterval(beat); A.end(); m.end = Date.now(); if (!no && DX.bud) bill(A, L); m.parts.forEach(p => { if (p.st === 'ask' || p.st === 'run') p.st = 'skip'; if (p.k === 'plan') p.L.forEach(s => { if (!s.st || s.st === 'run') s.st = 'skip'; }); delete p.live; }); RUN.delete(c.id); if (c.side) { GC.draw(true); return m; } if (!get(w, c.id)) return null;
    c.upd = Date.now(); if (!GC.seen(w, c)) c.done = m.st === 'err' ? 2 : 1; keep(c, true); save(); GC.draw(true); if (GC.after) GC.after(w, c, m);
    const n = L.find(x => x.who === 'u' && x.wait); if (n && m.st !== 'stop') { delete n.wait; answer(w, c, n); } else if (n) L.filter(x => x.wait).forEach(x => { delete x.wait; }); return m;
  };
  // a side question (/btw): it knows the messages of the chat, but neither the question nor the answer becomes part of it. The answer: { c, u, m, p }
  GC.side = async (w, c, t, x = {}) => { const L = clone(await load(c)).filter(m => !m.wait); L.forEach(m => { if (m.st === 'run') m.st = 'stop'; }); const s = { ...c, id: 'bt-' + uid('c'), of: c.id, side: 1, made: [...(c.made || [])], ed: [...(c.ed || [])] }; const u = { id: uid('m'), who: 'u', at: Date.now(), t, ...x }; const pg = GC.page(); if (pg) u.on = pg; L.push(u); BOX.set(s.id, { m: L }); const p = answer(w, s, u); return { c: s, u, m: L[L.indexOf(u) + 1], p }; };
  GC.unside = s => { GC.stop(s); BOX.delete(s.id); };
  GC.seen = () => false; // the pane says whether a chat is visible right now
  GC.stop = c => { const A = RUN.get(c.id); if (A) A.stop(); };
  // the same request once more: the old answer goes away
  GC.again = (w, c, m) => { const L = BOX.get(c.id).m; const i = L.indexOf(m); const u = L.find(x => x.id === m.to) || L.slice(0, i).reverse().find(x => x.who === 'u'); if (!u || RUN.has(c.id)) return null; L.splice(i, 1); return answer(w, c, u); };
  // an own message with a new text: everything after it goes away
  GC.edit = (w, c, m, t) => { if (RUN.has(c.id)) GC.stop(c); const L = BOX.get(c.id).m; const i = L.indexOf(m); if (i < 0) return null; L.length = i + 1; m.t = t; delete m.wait; c.upd = Date.now(); if (i === 0 && !c.nm) c.t = GC.title(t); save(); return new Promise(ok => { setTimeout(() => ok(answer(w, c, m)), 0); }); };
  GC.tell = (id, v) => { const f = ASK.get(id); if (f) { ASK.delete(id); f(v); } }; // the answer to a question or an approval

  // what the functions in js/dbx-gc-do.js use to write an answer
  const work = GC.work = (w, c, u, m) => {
    const A = { w, c, m, u, q: String(u.q || u.t).replace(/@\[([^\]]+)\]/g, '$1'), sch: !!u.sch, refs: u.refs || [], files: u.files || [], on: u.on || null, me: DX.me(w), uc: DX.uc(w), cut: false, off: new Set() }; const parts = m.parts;
    A.stop = () => { if (A.cut) return; A.cut = true; [...A.off].forEach(f => { try { f(); } catch (e) { console.error(e); } }); }; A.end = () => { A.off.clear(); A.done = true; };
    A.race = p => new Promise((ok, no) => { if (A.cut) { no(CUT); return; } const f = () => no(CUT); A.off.add(f); Promise.resolve(p).then(v => { A.off.delete(f); ok(v); }, e => { A.off.delete(f); no(e); }); });
    A.wait = ms => new Promise((ok, no) => { if (A.cut) { no(CUT); return; } const f = () => { clearTimeout(t); no(CUT); }; const t = setTimeout(() => { A.off.delete(f); ok(); }, ms * GC.pace * (A.sch ? .25 : 1)); A.off.add(f); });
    A.push = p => { parts.push(p); keep(c); GC.draw(true); return p; }; A.draw = () => { keep(c); GC.draw(true); };
    // text that appears word by word
    const flow = async (p, t, ms = 14) => { const W = String(t).match(/\S+\s*|\s+/g) || []; const n = Math.max(1, Math.ceil(W.length / 90)); p.live = 1; for (let i = 0; i < W.length; i += n) { p.t += W.slice(i, i + n).join(''); GC.draw(true); await A.wait(ms); } delete p.live; p.t = String(t); keep(c); GC.draw(true); };
    A.think = async t => { const p = A.push({ k: 'think', t: '' }); try { await flow(p, t, 9); } catch (e) { delete p.live; throw e; } await A.wait(160); return p; };
    A.say = async t => { if (A.R && GC.voice) { t = GC.voice(A, t); if (!t) return { k: 'text', t: '' }; } const p = A.push({ k: 'text', t: '' }); try { await flow(p, t); } catch (e) { delete p.live; throw e; } return p; };
    A.step = async (t, x) => { const p = A.push({ k: 'step', t, ...x }); await A.wait(x && x.ms !== undefined ? x.ms : 350); return p; };
    // a step that shows what it does while it works: "Looking for tables" becomes "Found tables (9)"
    A.doing = async (t, f) => { const p = A.push({ k: 'step', t, st: 'run' }); try { const x = await A.race(f(p)); delete p.st; if (x) Object.assign(p, x); } catch (e) { delete p.st; throw e; } A.draw(); await A.wait(200); return p; };
    A.code = (lang, t, x) => A.push({ k: 'code', id: uid('p'), lang, code: t, ...x });
    A.cards = (t, L, x) => A.push({ k: 'cards', t, L, ...x }); A.src = L => L.length ? A.push({ k: 'src', L }) : null; A.sug = L => { const X = [...new Set(L.filter(Boolean))].slice(0, 4); return X.length ? A.push({ k: 'sug', L: X }) : null; };
    // a question with options; the answer is the text of the option or what the user typed
    A.ask = async (q, L, x = {}) => {
      // nobody answers in a scheduled run: the first option counts, and a question without options ends the run
      if (A.sch) { const v = L && L.length ? L[0].l : ''; A.push({ k: 'ask', id: uid('p'), q, L: L || [], st: 'ok', auto: 1, ...(v ? { v } : {}) }); await A.wait(300); if (!v) throw new Error('A scheduled run cannot ask you. Add the answer to the prompt of the task.'); return v; }
      const p = A.push({ k: 'ask', id: uid('p'), q, L, st: 'ask', ...x }); GC.draw(true); const v = await A.race(new Promise(ok => { ASK.set(p.id, ok); })); p.st = 'ok'; p.v = v; A.draw(); return v;
    };
    // something that needs an approval: o = { tool, name (of the tool, for people), t (while it runs), d (afterwards), code, lang, sql, risk(), go: async part => result }
    A.act = async o => {
      const p = A.push({ k: 'run', id: uid('p'), tool: o.tool, name: o.name, t: o.t, d: o.d, st: 'new', ...(o.code ? { code: o.code, lang: o.lang } : {}), ...(o.x || {}) }); const v = GC.rule(A, o);
      if (v.no) { p.st = 'block'; p.why = v.no; A.draw(); await A.wait(300); return { no: v.no, part: p }; }
      if (v.ask) { p.st = 'ask'; if (v.why) p.why = v.why; GC.draw(true); keep(c, true); const yes = await A.race(new Promise(ok => { ASK.set(p.id, ok); })); if (!yes) { p.st = 'skip'; A.draw(); return { skip: true, part: p }; } }
      p.st = 'run'; p.at = Date.now(); A.draw(); try { const r = await A.race(o.go(p)); p.ms = Date.now() - p.at; if (r && r.err) { p.st = 'err'; p.err = r.err; } else p.st = 'ok'; A.draw(); return { ...(r || {}), part: p }; } catch (e) { if (e === CUT) { p.st = 'skip'; throw e; } p.ms = Date.now() - p.at; p.st = 'err'; p.err = DX.cat.msg(e); A.draw(); return { err: p.err, e, part: p }; }
    };
    // a statement on serverless compute, or on the warehouse of the open query
    A.sql = (sql, x = {}) => A.act({ tool: 'sql', name: 'Run SQL', t: x.t || 'Running SQL query', d: x.d || 'Ran SQL query', code: sql, lang: 'sql', sql, x: { ti: x.ti }, go: async p => {
      const S = DX.ses(w, 'gc-' + (c.of || c.id), { src: { k: 'GENIE', n: 'Genie Code', id: c.id } }); const job = DX.query({ ws: w, wh: x.wh || '', ses: S, sql, cli: 'Genie Code', src: { k: 'GENIE', n: 'Genie Code', id: c.id } }); const f = () => job.cancel(); const at0 = Date.now(); A.off.add(f); const r = await job.p; A.off.delete(f); if (!x.wh) { const pol = GC.my(w).pol || (DX.pol ? DX.pol.def(w) : ''); DX.meter(w, 'INTERACTIVE', Math.max(Date.now() - at0, 1000) / 36e5 * 2, pol ? { usage_policy_id: pol } : {}); }
      if (r.canceled) throw A.cut ? CUT : new Error('The query was cancelled.'); if (r.err) return { err: r.err.m || DX.cat.msg(r.e), e: r.e, cls: r.err.cls }; const R = r.r; const rows = R.rows || []; p.n = rows.length; if (R.cols && R.cols.length) p.res = { cols: R.cols.map(z => ({ n: z.n, t: z.t })), rows: rows.slice(0, 200) }; if (x.viz) p.viz = x.viz(R); p.hid = r.h && r.h.id; return { cols: R.cols || [], rows, R };
    } });
    return A;
  };

  /* ---------- approvals ---------- */
  // ask first: every tool asks, except those that are always allowed. Auto-approve: the rules below decide
  GC.auto = (w, c) => !!c.auto || my(w).act === 'auto';
  GC.rule = (A, o) => { const P = my(A.w); const own = GC.forbid ? GC.forbid(A, o) : null; if (own && own.no) return own; if (A.sch && (o.must || own)) return { no: `${own && own.why ? `${own.why}. ` : ''}It needs your approval, and nobody can approve it in a scheduled run.` }; if (o.must) return { ask: true }; if (own) return own; if (!A.sch && !GC.auto(A.w, A.c)) return P.ok[o.tool] ? {} : { ask: true }; const no = GC.judge(A, o); return no ? { no } : {}; };
  // did the user name this object in the chat, point to it, have it open, or did Genie Code create it here?
  const words = A => { const L = (BOX.get(A.c.id) || { m: [] }).m; const i = L.indexOf(A.u); return L.slice(0, i + 1).filter(m => m.who === 'u').map(m => m.t).concat(A.yes || []).join('\n'); };
  const named = GC.named = (A, path) => { const full = path.map(lc); const t = lc(words(A)).replace(/`/g, ''); const n = full[full.length - 1]; const esc1 = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); const pre = full.slice(0, -1).reduce((a, x) => `(?:${a}${esc1(x)}\\.)?`, ''); if (new RegExp(`(^|[^\\w.])${pre}${esc1(n)}(?![\\w]|\\.\\w)`).test(t) || n.includes('_') && t.includes(n.replace(/_/g, ' '))) return true; const f = full.join('.'); const L = (BOX.get(A.c.id) || { m: [] }).m; if (L.some(m => (m.refs || []).some(r => lc(r.p) === f)) || (A.c.made || []).some(x => lc(x) === f)) return true; const on = A.on; return !!on && !!on.p && (lc(on.p) === f || f.startsWith(lc(on.p) + '.')); };
  const VERB = { drop: /\b(drop|delete|remove|get rid|clean(?: ?up)?|l(ö|oe)sch\w*|entfern\w*)\b/, delete: /\b(delete|remove|clear|empty|truncate|purge|clean(?: ?up)?|l(ö|oe)sch\w*|leer\w*|entfern\w*)\b/, grant: /\b(grant|give|allow|let|permission|permissions|access|share|rights|privileges?|select|berechtig\w*|zugriff)\b/, revoke: /\b(revoke|remove|take away|withdraw|deny|stop|no longer|entzieh\w*)\b/, owner: /\b(owner|ownership|own)\b/, share: /\b(share|sharing|recipient|publish)\b/, vacuum: /\b(vacuum|clean|optimi[sz]e|old files|free)\b/ };
  // the rules of auto-approve for SQL. The answer is the reason why a statement does not run, or nothing
  GC.judgeSql = (A, sql) => {
    let L; try { L = DXL.split(sql).map(s => DXL.parse(s.sql)); } catch (e) { return ''; } const t = lc(words(A)); const nm = p => (p || []).join('.');
    for (const x of L) {
      const k = x.s || (x.q ? 'read' : ''); if (x.s === 'explain' || ['show', 'desc', 'use', 'setvar', 'declare', 'set'].includes(k)) continue; const p = x.name || (x.on && x.on.name) || []; const kind = lc(x.k || (x.on && x.on.k) || 'table');
      if (A.pub && kind === 'share' && ['create', 'alter', 'grant'].includes(k) && lc(p[0]) === lc(A.pub)) continue; // a data product needs a share
      if (k === 'drop') {
        if (kind === 'catalog') return `It would delete the whole catalog ${nm(p)} with everything in it. Auto-approve never runs that.`; if (!named(A, p) || !VERB.drop.test(t)) return `It would delete the ${kind} ${nm(p)}, which you did not ask for.`;
        if (x.cascade && !/\bcascade\b|everything|with all|including|all (?:tables|objects)|mit allem/.test(t)) return `CASCADE also deletes every object in the ${kind} ${nm(p)}. You asked only for the ${kind} itself.`; continue;
      }
      if (k === 'delete') { if (!named(A, p) || !VERB.delete.test(t)) return `It would remove rows from ${nm(p)}, which you did not ask for.`; if (!x.where && !x.trunc && !/\ball\b|every|empty|clear|truncate|alle\b/.test(t)) return `Without a condition it would remove all rows of ${nm(p)}. Say which rows you mean.`; continue; }
      if (k === 'insert' || k === 'update' || k === 'merge') { if (!named(A, p)) return `It would change the table ${nm(p)}, which you did not name.`; continue; }
      if (k === 'create' || x.create) { if (x.repl) { const o = A.uc.get(String(x.k || 'TABLE').toUpperCase().replace('MATERIALIZED_', ''), p); if (o && !named(A, p)) return `The ${kind} ${nm(p)} exists already and would be replaced. You did not name it.`; } if (['share', 'recipient', 'credential', 'external location', 'storage credential'].includes(kind) && !VERB.share.test(t)) return `It would create a ${kind}, which you did not ask for.`; continue; }
      if (k === 'grant') { if (!VERB.grant.test(t)) return `It would change permissions on ${nm(p) || 'the metastore'}, which you did not ask for.`; continue; } if (k === 'revoke') { if (!VERB.revoke.test(t)) return `It would take permissions away on ${nm(p) || 'the metastore'}, which you did not ask for.`; continue; }
      if (k === 'alter') { const a = (x.acts || []).map(y => y.a); if (a.includes('owner') && !VERB.owner.test(t)) return `It would change the owner of ${nm(p)}, which you did not ask for.`; if (a.includes('dropcol') && !VERB.drop.test(t)) return `It would delete a column of ${nm(p)}, which you did not ask for.`; if (!named(A, p)) return `It would change ${nm(p)}, which you did not name.`; continue; }
      if (k === 'vacuum' && !VERB.vacuum.test(t)) return `It would delete old files of ${nm(p)}, so older versions of the table are gone. You did not ask for that.`;
    } return '';
  };
  GC.judge = (A, o) => { if (o.sql) { const y = GC.judgeSql(A, o.sql); if (y) return y; } return o.risk ? o.risk(words(A)) || '' : ''; };

  /* ---------- drawing ---------- */
  let due = 0; GC.view = []; // functions that draw the parts of the page in which chats are visible
  GC.draw = quick => { if (due) return; due = 1; const go1 = () => { due = 0; GC.view.forEach(f => { try { f(); } catch (e) { console.error(e); } }); }; if (quick && typeof requestAnimationFrame === 'function' && !document.hidden) requestAnimationFrame(go1); else setTimeout(go1, 0); };
})();
