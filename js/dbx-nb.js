/* Notebooks of SAP Databricks, part 1: the notebook as an object, its cells, the compute it runs on and the queue that runs the cells.
   o = { t: 'notebook', lang: python | sql, fmt: ipynb | source, com: '' | serverless | id of a SQL warehouse, prm: widgets, env: environment, cm: comments,
         cells: [{ id, t (text with its magic line, for example %sql), ti (title), hc (code: hide | mini), hr (hide the result), col (only the bar of the cell),
                   fold (cells under this heading are hidden), run: { at, ms, st: ok | err | stop | skip, by, on }, viz, grid }] }
   The results are in the browser store under nb:<notebook>/<cell>, old versions under nbv:<notebook>. Python runs in js/dbx-py.js, the page is js/dbx-nb-ui.js. */
'use strict';
(() => {
  const { note } = DX; const OB = DX.ob; const FR = DX.fr; const PM = DX.prm; const lc = s => String(s).toLowerCase(); const sleep = ms => new Promise(r => setTimeout(r, ms));
  const NB = DX.nb = {}; const RT = new Map();
  // what only this visit knows: the active cell, results in memory, the queue and the session
  const rt = NB.rt = o => { let r = RT.get(o.id); if (!r) { r = { id: o.id, sel: '', multi: new Set(), mode: 'cmd', out: {}, asked: new Set(), Q: [], run: null, busy: false, st: 'off', undo: [], redo: [], ver: null, focus: '', seen: new Set(), acc: {}, find: null, top: 0 }; RT.set(o.id, r); } return r; };
  NB.has = id => RT.has(id); NB.drop = id => RT.delete(id);
  const p2 = n => String(n).padStart(2, '0'); const stamp = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; NB.stamp = stamp;
  const lvl = NB.lvl = (w, o) => OB.lvl(w, o);

  /* ---------- cells and their language ---------- */
  const cid = () => DX.uuid ? DX.uuid() : DX.gid(); NB.cid = cid;
  const cell = NB.cell = (t = '', x = {}) => ({ id: cid(), t, ...x }); const at = NB.at = (o, id) => o.cells.findIndex(c => c.id === id); const cellOf = NB.cellOf = (o, id) => o.cells.find(c => c.id === id);
  // the magic command in the first line that is not empty: { k (name), arg (rest of the line), body, from (place of the body in the text) }
  const magic = NB.magic = t => { const m = /^\s*%([A-Za-z_]\w*)/.exec(t); if (!m) return null; const e = m[0].length; const nl = t.indexOf('\n', e); const end = nl < 0 ? t.length : nl; return { k: lc(m[1]), s: m[0].length - m[1].length - 1, e, arg: t.slice(e, end).trim(), rest: end, body: t.slice(e), from: e }; };
  const OWN = { python: 'python', sql: 'sql', md: 'md', sh: 'sh', fs: 'fs', run: 'run', scala: 'scala', r: 'r' };
  // kind of a cell: python, sql, md, sh, fs, run, scala or r. %skip keeps the language of the text below it
  const kind = NB.kind = (o, c) => { const t = typeof c === 'string' ? c : c.t; const m = magic(t); if (!m) return o.lang; if (m.k === 'skip') { const b = t.slice(m.rest); const n = magic(b); return n && OWN[n.k] ? OWN[n.k] : o.lang; } return OWN[m.k] || 'python'; };
  const LN = NB.LN = { python: 'Python', sql: 'SQL', md: 'Markdown', sh: 'Shell', fs: 'File system', run: 'Python', scala: 'Scala', r: 'R' }; NB.cmL = k => ({ sql: 'sql', md: 'markdown', sh: 'sh', fs: 'sh', scala: 'text', r: 'text' }[k] || 'python');
  NB.skips = c => { const m = magic(c.t); return !!m && m.k === 'skip'; };
  // text of a cell in another language: the magic line comes or goes
  const strip = t => { const m = magic(t); if (!m || !OWN[m.k]) return t; const x = m.k === 'md' ? t.slice(m.e).replace(/^[ \t]/, '') : t.slice(m.e); return x.replace(/^[ \t]*\n/, ''); };
  NB.setLang = (o, c, k) => { const skip = NB.skips(c); const t = skip ? c.t.slice(magic(c.t).rest).replace(/^\n/, '') : c.t; const b = strip(t); const n = k === o.lang ? b : `%${k}${k === 'md' && b && !b.includes('\n') ? ' ' : '\n'}${b}`; c.t = (skip ? '%skip\n' : '') + n; };
  // another language for the whole notebook: the cells of the old language get their magic line
  NB.setDef = (w, o, k) => { if (o.lang === k) return; o.cells.forEach(c => { const own = kind(o, c); const m = magic(c.t); if (own === o.lang && !(m && OWN[m.k])) { if (c.t.trim()) c.mv = own; } else if (own === k) c.mv = k; }); const was = o.lang; o.lang = k; o.cells.forEach(c => { if (c.mv === was) c.t = `%${was}\n${c.t}`; else if (c.mv === k) c.t = strip(c.t); delete c.mv; }); DX.pref().nbLang = k; NB.touch(w, o); };
  // headings of the Markdown cells: { id, lv, tx } ; cells with a title count too
  const heads = NB.heads = (o, c) => { if (kind(o, c) !== 'md') return []; const L = []; let code = false; strip(NB.skips(c) ? c.t.slice(magic(c.t).rest) : c.t).split('\n').forEach(l => { if (/^\s*(```|~~~)/.test(l)) code = !code; const m = !code && /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(l); if (m) L.push({ lv: m[1].length, tx: DX.plain(DX.md(m[2])).trim() }); }); return L; };
  NB.mdText = c => { let t = NB.skips(c) ? c.t.slice(magic(c.t).rest) : c.t; t = strip(t); return t; };
  // cells that are hidden because the heading above them is closed
  NB.hidden = o => { const H = new Set(); let lv = 0; o.cells.forEach(c => { const h = heads(o, c)[0]; if (lv && h && h.lv <= lv) lv = 0; if (lv) { H.add(c.id); return; } if (h && c.fold) lv = h.lv; }); return H; };

  /* ---------- the notebook ---------- */
  NB.make = (w, x = {}) => { const lang = x.lang || DX.pref().nbLang || 'python'; const o = OB.mk(w, 'notebook', { lang, fmt: DX.ed().fmt === 'source' ? 'source' : 'ipynb', com: '', cells: [cell()], cm: [], ...(DX.nbEnv && DX.nbEnv.first(w) ? { env: DX.nbEnv.first(w) } : {}), ...x, n: x.n || `Untitled Notebook ${stamp()}`, p: x.p || OB.drafts(w).id }); DX.audit(w, 'notebook', 'createNotebook', { notebookId: o.file || o.id, path: OB.path(w, o) }); return o; };
  NB.fresh = (c, g, p, x = {}) => { p = p || FR.folder(c); const o = NB.make(c.ws, { ...(p ? { p } : {}), ...x }); const r = rt(o); r.sel = o.cells[0].id; r.mode = 'edit'; FR.open(c.ws, o.id, 'home', () => DX.codeReady().then(() => setTimeout(() => DX.codeFocus(NB.key(o, o.cells[0])), 80))); return o; };
  NB.key = (o, c) => `nb-${o.id}-${c.id}`; const okey = (o, id) => `nb:${o.id}/${id}`; NB.okey = okey;
  NB.touch = (w, o) => { o.upd = now(); o.by = DX.me(w); const r = rt(o); r.dirty = true; if (!r.modAt || Date.now() - r.modAt > 6e5) { r.modAt = Date.now(); DX.audit(w, 'notebook', 'modifyNotebook', { notebookId: o.file || o.id, path: OB.path(w, o) }); } NB.later(w, o); if (o.file) DX.fe.push(w, o); save(); };
  // while typing: save a little later, and keep a version now and then
  let tm; NB.typed = (w, o, c, t) => { const h0 = kind(o, c); c.t = t; o.upd = now(); o.by = DX.me(w); rt(o).dirty = true; clearTimeout(tm); tm = setTimeout(() => { NB.touch(w, o); render(); }, h0 !== kind(o, c) ? 0 : 500); };

  /* ---------- versions: a copy of the cells, made by itself after changes and by "Save now" ---------- */
  const VK = o => 'nbv:' + o.id; const VER = new Map(); const slim = o => o.cells.map(({ id, t, ti, hc, hr, col, fold }) => ({ id, t, ...(ti ? { ti } : {}), ...(hc ? { hc } : {}), ...(hr ? { hr } : {}), ...(col ? { col } : {}), ...(fold ? { fold } : {}) }));
  NB.vers = async o => { if (!VER.has(o.id)) VER.set(o.id, (await DX.store.load(VK(o))) || []); return VER.get(o.id); }; NB.versNow = o => { if (!VER.has(o.id)) { NB.vers(o).then(render); return null; } return VER.get(o.id); };
  const same = (a, b) => JSON.stringify(a.map(c => [c.t, c.ti || ''])) === JSON.stringify(b.map(c => [c.t, c.ti || '']));
  // is the notebook different from this version?
  NB.changed = (o, v) => !v || !same(v.cells, o.cells) || v.lang !== o.lang;
  NB.keep = async (w, o, d = '', fix) => { if (o.ghost || o.chat) return null; const L = await NB.vers(o); const s = slim(o); const t = L[0]; if (t && same(t.cells, s) && t.lang === o.lang) { if (d || (fix && !t.fix)) { if (d) t.d = d; if (fix) t.fix = 1; DX.store.put(VK(o), L); } return t; } const v = { id: uid(), at: now(), by: DX.me(w), lang: o.lang, cells: s, d, ...(fix ? { fix: 1 } : {}) }; if (t && !t.d && !t.fix && !d && t.by === v.by && Date.now() - new Date(t.at) < 3e5) L[0] = v; else L.unshift(v); if (L.length > 60) L.splice(60); DX.store.put(VK(o), L); rt(o).dirty = false; return v; };
  const vt = new Map(); NB.later = (w, o) => { clearTimeout(vt.get(o.id)); vt.set(o.id, setTimeout(() => { if (OB.get(w, o.file || o.id)) NB.keep(w, o).then(() => { if (CTX && CTX.product === 'dbx') render(); }); }, 9000)); };
  NB.restore = (w, o, v) => { NB.snap(o, 'restore'); const old = new Map(o.cells.map(c => [c.id, c])); o.cells = v.cells.map(c => ({ ...(old.get(c.id) || {}), ...c, ti: c.ti, hc: c.hc, hr: c.hr, col: c.col, fold: c.fold })); o.lang = v.lang; NB.touch(w, o); NB.keep(w, o); };
  NB.versDel = (o, id) => { const L = VER.get(o.id) || []; VER.set(o.id, id ? L.filter(v => v.id !== id) : []); DX.store.put(VK(o), VER.get(o.id)); };

  /* ---------- changes of the cell list, with undo ---------- */
  NB.snap = (o, l) => { const r = rt(o); r.undo.push({ l, cells: JSON.parse(JSON.stringify(o.cells)), out: { ...r.out }, sel: r.sel }); if (r.undo.length > 30) r.undo.shift(); r.redo = []; };
  const back = (w, o, from, to) => { const r = rt(o); const x = r[from].pop(); if (!x) return false; r[to].push({ l: x.l, cells: JSON.parse(JSON.stringify(o.cells)), out: { ...r.out }, sel: r.sel }); o.cells = x.cells; r.out = x.out; r.sel = cellOf(o, x.sel) ? x.sel : o.cells[0].id; Object.keys(r.out).forEach(id => { if (r.out[id] && cellOf(o, id)) keepOut(o, id); }); NB.touch(w, o); render(); return x.l; };
  NB.undo = (w, o) => back(w, o, 'undo', 'redo'); NB.redo = (w, o) => back(w, o, 'redo', 'undo');
  // the chosen cells: several ones with Ctrl or Shift, otherwise the active cell
  NB.picked = o => { const r = rt(o); const L = o.cells.filter(c => r.multi.has(c.id) || c.id === r.sel); return L.length ? L : o.cells.slice(0, 1); };
  NB.insert = (w, o, i, cells, how = 'insert') => { NB.snap(o, how); const L = [].concat(cells); o.cells.splice(Math.max(0, Math.min(i, o.cells.length)), 0, ...L); const r = rt(o); r.sel = L[L.length - 1].id; r.multi.clear(); NB.touch(w, o); return L; };
  NB.remove = (w, o, L, how = 'delete') => { if (!L.length) return; NB.snap(o, how); const ids = new Set(L.map(c => c.id)); const i = at(o, L[0].id); const r = rt(o); o.cells = o.cells.filter(c => !ids.has(c.id)); if (!o.cells.length) o.cells = [cell()]; r.sel = o.cells[Math.min(i, o.cells.length - 1)].id; r.multi.clear(); r.Q = r.Q.filter(j => !ids.has(j.id)); if (ids.has(r.focus)) r.focus = ''; NB.touch(w, o); };
  NB.move = (w, o, L, d) => { const ids = new Set(L.map(c => c.id)); const i = at(o, L[0].id); const j = at(o, L[L.length - 1].id); if (d < 0 ? i === 0 : j === o.cells.length - 1) return; NB.snap(o, 'move'); const rest = o.cells.filter(c => !ids.has(c.id)); const p = d < 0 ? i - 1 : i + 1; rest.splice(p, 0, ...L); o.cells = rest; NB.touch(w, o); };
  NB.place = (w, o, id, before, after) => { const c = cellOf(o, id); const L = rt(o).multi.has(id) ? NB.picked(o) : [c]; const t = before || after; if (!c || L.some(x => x.id === t)) return; NB.snap(o, 'move'); const rest = o.cells.filter(x => !L.includes(x)); rest.splice(rest.findIndex(x => x.id === t) + (after ? 1 : 0), 0, ...L); o.cells = rest; NB.touch(w, o); };
  NB.split = (w, o, c, pos) => { NB.snap(o, 'split'); const m = magic(c.t); const a = c.t.slice(0, pos).replace(/\n$/, ''); const b = c.t.slice(pos).replace(/^\n/, ''); const n = cell(m && OWN[m.k] && pos > m.e ? `%${m.k}\n${b}` : b); c.t = a; delete c.run; delete rt(o).out[c.id]; o.cells.splice(at(o, c.id) + 1, 0, n); rt(o).sel = n.id; NB.touch(w, o); return n; };
  NB.merge = (w, o, c) => { const d = o.cells[at(o, c.id) + 1]; if (!d) return; const k = kind(o, c); if (kind(o, d) !== k) { note('Not merged', 'Both cells need the same language.', 'error'); return; } NB.snap(o, 'merge'); c.t = `${c.t.replace(/\n$/, '')}\n${strip(d.t)}`; o.cells.splice(at(o, d.id), 1); NB.touch(w, o); };
  NB.clear = (o, ids) => { const r = rt(o); ids.forEach(id => { delete r.out[id]; r.asked.add(id); const c = cellOf(o, id); if (c) { delete c.run; } DX.store.del(okey(o, id)); }); save(); };

  /* ---------- the clipboard for cells, also between notebooks and tabs of the browser ---------- */
  const CB = 'mybdc-cells'; NB.copy = (o, L, cut) => { const x = JSON.stringify({ cut: !!cut, cells: L.map(c => ({ ...c, k: kind(o, c), out: rt(o).out[c.id] && rt(o).out[c.id].every(y => y.k !== 'table' || y.rows.length < 1000) ? rt(o).out[c.id] : undefined })) }); try { localStorage.setItem(CB, x.length < 4e5 ? x : JSON.stringify({ cut: !!cut, cells: L.map(c => ({ t: c.t, ti: c.ti, k: kind(o, c) })) })); } catch (e) { NB.cb = x; } NB.cb = x; NB.cbAt = Date.now(); };
  NB.canPaste = () => { try { return !!(localStorage.getItem(CB) || NB.cb); } catch (e) { return !!NB.cb; } };
  NB.paste = (w, o, i) => { let x; try { x = JSON.parse(localStorage.getItem(CB) || NB.cb); } catch (e) { x = NB.cb && JSON.parse(NB.cb); } if (!x) { note('Nothing to paste', 'Copy or cut a cell first.', 'info'); return; } const r = rt(o); const L = x.cells.map(y => { const { out, k, ...z } = y; const c = { ...z, id: cid() }; if (k && k !== o.lang && !magic(c.t)) c.t = `%${k}\n${c.t}`; if (out) { r.out[c.id] = JSON.parse(JSON.stringify(out)); r.asked.add(c.id); } return c; }); NB.insert(w, o, i, L, 'paste'); L.forEach(c => { if (r.out[c.id]) keepOut(o, c.id); }); render(); };

  /* ---------- results ----------
     { k: text, s: out | err, t } { k: table, cols, rows, cut, ms, at, name } { k: html, h } { k: img, d } { k: md, t } { k: df, l: [{ n, c, f }] } { k: err, n, m, tb } { k: perf, ids } ... */
  const keepOut = (o, id) => { const L = rt(o).out[id]; const c = cellOf(o, id); if (L && L.length) DX.store.put(okey(o, id), L); else DX.store.del(okey(o, id)); if (c && c.run) c.run.o = L ? L.length : 0; }; NB.keepOut = keepOut;
  // results of the last visit come from the browser store when the cell is shown
  NB.outs = (o, c) => { const r = rt(o); if (r.out[c.id] !== undefined || r.asked.has(c.id)) return r.out[c.id] || []; r.asked.add(c.id); if (!c.run || c.run.o === 0) return []; DX.store.load(okey(o, c.id)).then(L => { if (L && r.out[c.id] === undefined) { r.out[c.id] = L; render(); } }); return []; };
  DX.stale.push(k => { const m = /^nb:([^/]+)\/(.+)$/.exec(k); const r = m && RT.get(m[1]); if (!r || r.run) return; delete r.out[m[2]]; r.asked.delete(m[2]); }); // another browser tab has run the cell
  const LIM = { rows: 10000, bytes: 2e6 }; const weigh = (rows, n = rows.length) => { const k = Math.min(200, rows.length); if (!k) return 0; let s = 0; for (let i = 0; i < k; i++) { const row = rows[Math.floor(i * rows.length / k)]; row.forEach(v => { s += v === null ? 1 : typeof v === 'string' ? v.length : typeof v === 'object' ? 40 : 8; }); } return s / k * n; };
  // the part of a result that a notebook shows: 10,000 rows or 2 MB
  NB.table = (cols, rows, x = {}) => { let l = rows; if (l.length > LIM.rows) l = l.slice(0, LIM.rows); const b = weigh(l); if (b > LIM.bytes) l = l.slice(0, Math.max(1, Math.floor(l.length * LIM.bytes / b))); return { k: 'table', id: uid(), cols: cols.map(c => ({ n: c.n, t: c.t })), rows: l, cut: x.cut || l.length < rows.length, at: Date.now(), ...x, ...(l.length < rows.length ? { all: rows.length } : {}) }; };

  /* ---------- compute ---------- */
  const isWh = NB.isWh = o => !!o.com && o.com !== 'serverless'; const src = NB.src = o => o.src ? o.src : o.job && o.job.id ? { k: 'JOB', n: o.job.n || '', id: String(o.job.id), run: String(o.job.parent || o.job.run), t: String(o.job.run), task: o.job.task, ...(o.ghost ? { nb: o.ghost } : {}) } : { k: 'NOTEBOOK', n: o.n, id: o.file || o.ghost || o.id }; const sid = o => o.sid || `nb:${o.id}:${isWh(o) ? o.com : ''}`;
  NB.ses = (w, o) => { const s = DX.ses(w, sid(o), { src: src(o), ...(o.ras ? { user: o.ras } : {}), ...(o.cat ? { cat: o.cat, sch: o.sch || 'default' } : {}) }); return s; };
  NB.comName = (w, o) => { if (!isWh(o)) return 'Serverless'; const x = DX.wh.get(w, o.com); return x ? x.name : 'Compute'; };
  // connects the notebook: serverless compute is there after a moment, a SQL warehouse starts with the first statement
  NB.connect = async (w, o) => {
    const r = rt(o); if (!o.com) { o.com = 'serverless'; save(); } if (r.st === 'on') return true; if (r.wait) return r.wait; r.st = 'wait'; r.t0 = Date.now(); render();
    r.wait = (async () => { const flag = 'dxs-nb-' + o.id; if (sessionStorage.getItem(flag)) { sessionStorage.removeItem(flag); if (!o.free) note('This notebook has a new session', 'Variables and temporary views of the last visit are gone. Run the cells that make them again.', 'info'); } if (!isWh(o)) await sleep(900 + Math.random() * 900); if (r.st !== 'wait') return false; r.st = 'on'; r.since = Date.now(); sessionStorage.setItem(flag, '1'); if (!o.chat) DX.audit(w, 'notebook', 'attachNotebook', { notebookId: o.file || o.id, path: OB.path(w, o), clusterId: isWh(o) ? o.com : 'serverless' }); return true; })();
    try { return await r.wait; } finally { r.wait = null; render(); } };
  // ends the session: variables, temporary views and installed packages are gone
  NB.end = (w, o, quiet) => { const r = rt(o); NB.stop(o); DX.sesDrop(sid(o)); sessionStorage.removeItem('dxs-nb-' + o.id); if (DX.py) DX.py.end(o.id); if (r.st !== 'off' && !quiet && !o.chat) DX.audit(w, 'notebook', 'detachNotebook', { notebookId: o.file || o.id, path: OB.path(w, o), clusterId: isWh(o) ? o.com : 'serverless' }); r.st = 'off'; r.vars = null; r.named = {}; };
  NB.attach = (w, o, id) => { const r = rt(o); if (o.com === id && r.st === 'on') return; NB.end(w, o); o.com = id; save(); NB.connect(w, o); };

  /* ---------- the queue ---------- */
  // how: cell (chosen cells), all, above, below. text: only a part of the cell
  NB.run = (w, o, L, x = {}) => {
    if (!o.free && lvl(w, o) < 2) { OB.no('RUN'); return; } const r = rt(o); L = L.filter(c => c && !r.Q.some(j => j.id === c.id) && !(r.run && r.run.id === c.id && !x.text)); if (!L.length) return;
    r.first = r.first || L[0].id; L.forEach(c => r.Q.push({ id: c.id, text: x.text, from: x.from || 0, batch: !!x.batch || L.length > 1, then: x.then, dbg: x.dbg })); if (L.length > 1 && !o.chat) DX.audit(w, 'notebook', 'submitCommand', { notebookId: o.file || o.id, commandCount: String(L.length) }); render(); return pump(w, o);
  };
  NB.runAll = (w, o, x) => NB.run(w, o, o.cells.filter(c => kind(o, c) !== 'md' && c.t.trim()), { batch: true, ...x });
  const pump = async (w, o) => {
    const r = rt(o); if (r.busy) return r.busy; let bad = null; const t0 = Date.now(); let n = 0; delete r.exit; const rest = () => { r.Q.forEach(y => { const z = cellOf(o, y.id); if (z) z.run = { at: now(), ms: 0, st: 'skip', by: o.ras || DX.me(w), o: 0 }; }); r.Q = []; };
    r.busy = (async () => { try { while (r.Q.length) { if (r.st !== 'on' && r.Q.some(j => { const c = cellOf(o, j.id); return c && kind(o, c) !== 'md'; })) { if (!(await NB.connect(w, o))) { r.Q = []; break; } } const j = r.Q.shift(); const c = cellOf(o, j.id); if (!c) continue; n++; const st = await one(w, o, c, j); if (j.then) j.then(st); if (st === 'err' || st === 'stop') { bad = { c, st }; rest(); } else if (r.exit !== undefined) rest(); } } finally { r.busy = null; r.run = null; r.first = ''; save(); render(); } })();
    await r.busy; charge(w, o, Date.now() - t0); if (NB.done) NB.done(w, o, { n, bad, ms: Date.now() - t0 }); return !bad;
  };
  // serverless compute costs DBUs while cells run; the usage policy puts its tags on the record
  const charge = (w, o, ms) => { if (isWh(o) || ms < 200) return; const e = o.env || {}; const j = o.job || {}; const pol = j.pol !== undefined ? j.pol : e.pol || (DX.pol ? DX.pol.def(w) : ''); DX.meter(w, j.id ? 'JOBS' : 'INTERACTIVE', Math.max(ms, 1000) / 36e5 * (e.mem === 'high' ? 4 : 2), { ...(j.id ? { job_id: String(j.id), ...(j.n ? { job_name: j.n } : {}), ...(j.run ? { job_run_id: String(j.run) } : {}) } : {}), ...(o.chat ? {} : { notebook_id: o.file || o.ghost || o.id, notebook_path: OB.path(w, o.ghost && OB.get(w, o.ghost) || o) }), ...(pol ? { usage_policy_id: pol } : {}) }); };
  // one cell -> ok | err | stop | skip
  const one = async (w, o, c, j) => {
    const r = rt(o); const text = j.text === undefined ? c.t : j.text; const k = kind(o, j.text === undefined ? c : text); if (k === 'md') { return 'ok'; } const run = r.run = { id: c.id, at: Date.now(), k, text, from: j.from, stop: null, cut: false, ids: [], wait: '', dbg: !!j.dbg }; const m = magic(text); const set = (st, x) => { c.run = { at: now(), ms: Date.now() - run.at, st, by: o.ras || DX.me(w), on: NB.comName(w, o), ...(j.text === undefined ? { h: DX.hash(text) } : {}), ...x }; }; // h: tells later whether the code is still the one that ran
    // the debugger at an error shows how things stood there; when Python has forgotten the error, the cell runs again in the debugger
    if (j.dbg && j.dbg.post && await DX.dbg.after(w, o, c, run)) { run.over = true; render(); return 'ok'; }
    if (m && m.k === 'skip') { set('skip'); r.out[c.id] = []; keepOut(o, c.id); return 'skip'; }
    const out = r.out[c.id] = []; r.asked.add(c.id); r.err = null; DX.codeErr(NB.key(o, c), null); run.out = out; render(); let st = 'ok'; const perf = { k: 'perf', ids: run.ids }; const X = { w, o, c, r, run, out, text, m, add: y => { add(out, y); NB.say(); }, head: () => { if (out[0] !== perf) out.unshift(perf); } };
    // head: the line with the statements comes first
    if (!text.trim()) { set('ok'); return 'ok'; } NB.keep(w, o); r.acc[c.id] = new Set();
    if (!o.chat) DX.audit(w, 'notebook', 'runCommand', { notebookId: o.file || o.id, path: OB.path(w, o), commandId: c.id, commandLanguage: k === 'sql' ? 'sql' : 'python', commandText: '<REDACTED>' });
    try { if (k === 'scala' || k === 'r') X.add({ k: 'err', n: 'UnsupportedLanguage', m: `${LN[k]} does not run on ${isWh(o) ? 'a SQL warehouse' : 'the serverless compute of SAP Databricks'}. Use Python or SQL.` }); else if (k === 'sql') st = await sqlCell(X); else if (isWh(o)) X.add({ k: 'err', n: 'UnsupportedOperation', m: 'A SQL warehouse runs SQL cells only. Attach the notebook to serverless compute to run this cell.' }); else st = await DX.py.cell(X); if (out.some(y => y.k === 'err')) st = 'err'; } catch (e) { if (e && e.stop) st = 'stop'; else { console.error(e); st = 'err'; X.add({ k: 'err', n: e.name || 'Error', m: e.message || String(e) }); } }
    if (run.cut && st !== 'err') { st = 'stop'; } if (st === 'stop') add(out, { k: 'stop' }); set(st, { o: out.length }); if (st === 'err') r.err = c.id; keepOut(o, c.id); run.over = true; r.vat = Date.now(); save(); render(); return st;
  };
  // text goes on in the same block; a line that ends with \r is written again (progress bars)
  const add = NB.add = (out, y) => { const z = out[out.length - 1]; if (y.k === 'text' && z && z.k === 'text' && z.s === y.s && z.t.length < 2e6) { z.t += y.t; if (z.t.includes('\r')) z.t = z.t.replace(/\r\n/g, '\n').split('\n').map(l => { const p = l.split('\r'); return p.filter(Boolean).pop() || ''; }).join('\n'); } else out.push(y); };
  let sy = 0; NB.say = () => { if (sy) return; sy = setTimeout(() => { sy = 0; if (CTX && CTX.product === 'dbx') render(); }, 90); };
  NB.stop = o => { const r = rt(o); r.Q = []; if (r.st === 'wait') { r.st = 'off'; } if (r.run && !r.run.over) { r.run.cut = true; if (r.run.stop) r.run.stop(); } NB.say(); };
  NB.unq = (o, id) => { const r = rt(o); r.Q = r.Q.filter(j => j.id !== id); render(); };
  // the clock in a running cell
  DX.hooks.nbrun = () => { if (CTX && CTX.product === 'dbx' && DX.ctx() && /^(sql\/)?editor$/.test(DX.ctx().route) && [...RT.values()].some(r => r.run || r.st === 'wait')) render(); return false; }; DX.hooks.nbrun.own = true;
  NB.running = o => { const r = RT.get(o.id); return !!r && !!(r.busy || r.run); };

  /* ---------- SQL cells ---------- */
  const WID = /^\s*(?:--[^\n]*\n\s*)*(CREATE|REMOVE)\s+WIDGET\b/i;
  // values of the widgets as parameters of a statement
  NB.params = (o, sql) => { const P = {}; const names = PM.names(sql); (o.prm || []).forEach(p => { if (names.includes(p.n)) { const v = PM.values({ prm: [p] }); if (v.p[p.n]) P[p.n] = v.p[p.n]; else P.$err = `${p.n}: ${v.err[p.n]}`; } }); if (o.args) names.forEach(n => { if (!P[n] && n in o.args) P[n] = { v: String(o.args[n]), t: 'string' }; }); return P; };
  const unq = s => { const m = /^(['"`])([\s\S]*)\1$/.exec(s.trim()); return m ? m[2].replace(/\\(.)/g, '$1') : s.trim(); };
  // CREATE WIDGET TEXT n DEFAULT "x"; CREATE WIDGET DROPDOWN | COMBOBOX | MULTISELECT n DEFAULT "x" CHOICES SELECT ...; REMOVE WIDGET n
  const widget = async (X, sql) => { const { w, o } = X; let m = /^\s*(?:--[^\n]*\n\s*)*REMOVE\s+WIDGET\s+(`[^`]+`|[\w.-]+)\s*$/i.exec(sql); if (m) { const n = unq(m[1]); if (!(o.prm || []).some(p => p.n === n)) DXL.fail('WIDGET_NOT_FOUND', `No input widget named ${n} is defined.`, 0, '42704'); o.prm = o.prm.filter(p => p.n !== n); return; }
    m = /^\s*(?:--[^\n]*\n\s*)*CREATE\s+WIDGET\s+(TEXT|DROPDOWN|COMBOBOX|MULTISELECT)\s+(`[^`]+`|[\w.-]+)\s+DEFAULT\s+("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*(?:CHOICES\s+([\s\S]+))?$/i.exec(sql); if (!m) DXL.fail('PARSE_SYNTAX_ERROR', 'Syntax error in a widget statement. Use CREATE WIDGET TEXT name DEFAULT "value", or CREATE WIDGET DROPDOWN name DEFAULT "value" CHOICES SELECT ...', 0, '42601'); const t = lc(m[1]); const n = unq(m[2]); const d = unq(m[3]); let opts = []; if (t !== 'text') { if (!m[4]) DXL.fail('PARSE_SYNTAX_ERROR', 'Syntax error: CHOICES is missing. This type of widget needs a list of values.', sql.length - 1, '42601'); const q = await DX.exec(NB.ses(w, o), m[4], { params: NB.params(o, m[4]) }); opts = [...new Set(q.rows.map(r => DX.cellText(r[0], q.cols[0].t)))].slice(0, 1024); }
    NB.widget(w, o, { w: { text: 'text', dropdown: 'drop', combobox: 'combo', multiselect: 'multi' }[t], n, d, opts, l: '' }); };
  // makes a widget or changes the one with this name. The chosen value stays when it is still possible
  NB.widget = (w, o, x) => { if (!x.n) DXL.fail('INVALID_WIDGET', 'A widget needs a name.', 0, '42602'); if ((x.w === 'drop' || x.w === 'multi') && !x.opts.includes(x.d)) DXL.fail('INVALID_WIDGET_DEFAULT', `The default value ${JSON.stringify(x.d)} is not in the list of choices of the widget ${x.n}.`, 0, '22023'); o.prm = o.prm || []; const p = o.prm.find(y => y.n === x.n); const def = x.w === 'multi' ? [x.d] : x.d; if (p) { const was = p.v; Object.assign(p, { w: x.w, l: x.l || x.n, d: def, opts: x.opts, t: 'STRING' }); const has = v => x.w === 'text' || x.w === 'combo' || x.opts.includes(v); p.v = was === undefined ? def : x.w === 'multi' ? ([].concat(was).filter(has).length ? [].concat(was).filter(has) : def) : Array.isArray(was) ? def : has(was) ? was : def; } else { if (o.prm.length >= 512) DXL.fail('TOO_MANY_WIDGETS', 'A notebook has 512 widgets at most.', 0, '54000'); o.prm.push({ n: x.n, l: x.l || x.n, w: x.w, t: 'STRING', v: def, d: def, opts: x.opts }); if (!o.pfix) o.prm.sort((a, b) => a.n.localeCompare(b.n)); } if (o.args && x.n in o.args) o.prm.find(y => y.n === x.n).v = x.w === 'multi' ? String(o.args[x.n]).split(',') : o.args[x.n]; save(); }; // a value that was given for this run wins
  const NAME = /^--name\s+(\S+)\s*$/;
  // X.nb: the notebook of the page, when the cell belongs to another one that runs with %run
  const sqlCell = NB.sqlCell = async X => {
    const { w, o, c, r, run, out, text, m } = X; const ses = NB.ses(w, o); let body = m ? m.body : text; const from = m ? m.from : 0; let name = ''; const line = m ? m.arg : '';
    if (/^--name\b/.test(line)) { const z = NAME.exec(line); if (!z || !/^[A-Za-z_]\w*$/.test(z[1])) { X.add({ k: 'err', n: 'UsageError', m: '%sql --name needs a Python identifier as the last word of the line: letters, digits and underscores, and no digit at the start.' }); return 'err'; } name = z[1]; if (isWh(o)) { X.add({ k: 'err', n: 'UsageError', m: 'A SQL warehouse does not support names for the result of a SQL cell.' }); return 'err'; } body = body.replace(/^[^\n]*/, s => ' '.repeat(s.length)); }
    const L = DXL.split(body); if (!L.length) return 'ok'; let last = null; const t0 = Date.now();
    const fail1 = (s, e) => { const m1 = e.m || e.full || e.message; X.add({ k: 'err', n: /^\[PARSE_|^\[?PARSE/.test(m1) || /^PARSE_/.test(e.cls || '') ? 'ParseException' : 'AnalysisException', m: m1, sql: true }); if (e.pos !== undefined && e.pos !== null && !X.nb && run.text === c.t) { const a = from + s.s + Math.min(e.pos, Math.max(0, s.sql.length - 1)); DX.codeErr(NB.key(o, c), { from: a, to: a + 1, msg: m1.split('\n')[0] }); } return 'err'; };
    for (const s of L) {
      if (run.cut) return 'stop'; if (WID.test(s.sql)) { try { if (isWh(o)) DXL.fail('UNSUPPORTED_WIDGET_STATEMENT', 'A notebook on a SQL warehouse creates widgets in the user interface only: choose Edit > Add parameter.', 0, '0A000'); await widget(X, s.sql); last = null; continue; } catch (e) { return fail1(s, e); } }
      const P = NB.params(o, s.sql); if (P.$err) { X.add({ k: 'err', n: 'WidgetValueError', m: `A widget has no valid value. ${P.$err}` }); return 'err'; } if (Object.keys(P).length) Object.keys(P).forEach(n => r.acc[c.id].add(n));
      const ren = /^\s*ALTER\s+VIEW\s+_sqldf\s+RENAME\s+TO\s+(\w+)\s*$/i.exec(s.sql); if (ren && ses.C.temp._sqldf) { ses.C.temp[lc(ren[1])] = ses.C.temp._sqldf; delete ses.C.temp._sqldf; last = null; continue; }
      const h = DX.query({ ws: w, wh: isWh(o) ? o.com : '', ses, sql: s.sql, params: P, src: src(o), by: o.ras, cli: 'Databricks Notebook', onState: x => { run.wait = x.st === 'QUEUED' ? x.wait || 'Waiting' : ''; NB.say(); } }); run.ids.push(h.h.id); X.head(); run.stop = () => h.cancel(); const a = await h.p; run.stop = null; run.wait = '';
      if (a.canceled) return 'stop'; if (a.err) return fail1(s, a.err); last = a;
      // the result as a DataFrame for the cells that follow
      if (!isWh(o) && a.r && !a.r.ok && a.r.cols.length) NB.bind(ses, o, s.sql, P, a.r, name);
    }
    if (last && last.r && !last.r.ok && last.r.cols.length) { const names = isWh(o) ? '' : name || '_sqldf'; X.add(NB.table(last.r.cols, last.r.rows, { ms: Date.now() - t0, name: names, sql: L[L.length - 1].sql })); } else if (last || !L.every(s => WID.test(s.sql))) X.add({ k: 'ok' }); o.cat = ses.C.cat; o.sch = ses.C.sch; return 'ok';
  };
  // _sqldf and the own name: a relation with the plan of the query, so that it stays the same when a temporary view gets another definition
  NB.bind = (ses, o, sql, P, r, name) => { const C = ses.C; let rel = null; try { const st = DXL.parse(sql); if (st.s === 'query') { C.params = P; const was = C.reads; C.reads = new Set(); rel = ses.E.plan(st.q, null); C.reads = was; } } catch (e) { rel = null; } if (!rel) { const rows = r.rows; rel = { cols: r.cols.map(c => ({ n: c.n, t: c.t, o: [] })), corr: false, node: { op: 'LocalTableScan', txt: r.type, kids: [], n: rows.length, ms: 0 }, run: () => rows }; } ['_sqldf', name].filter(Boolean).forEach(n => { C.temp[lc(n)] = { n, rel, sqldf: true, sql }; }); const x = rt(o); x.named = { ...(x.named || {}), _sqldf: 1, ...(name ? { [name]: 1 } : {}) }; x.newdf = [...(x.newdf || []).filter(n => n !== '_sqldf' && n !== name), '_sqldf', ...(name ? [name] : [])]; };

  /* ---------- a run without a page: dbutils.notebook.run() and the tasks of jobs ----------
     The run works on a copy of the notebook with a session of its own. done -> { st: ok | err | stop | late, exit, cells } */
  // x: { args, limit (seconds), com, job, id (of the task run), ras (runs as), more: { env, argv, cwd ... } for the session }
  NB.job = (w, T, x = {}) => {
    const g = { ...own(T), t: 'notebook', id: 'run' + (x.id || DX.num(15)), n: T.n, p: T.p, own: T.own, acl: T.acl || [], at: now(), upd: now(), by: x.ras || DX.me(w), com: x.com || 'serverless', args: x.args || {}, ghost: T.id, job: x.job, free: 1, ...(x.ras ? { ras: x.ras } : {}), ...(x.more || {}) }; g.cells = T.cells.map(({ run, ...c }) => ({ ...JSON.parse(JSON.stringify(c)), id: cid() })); g.prm = JSON.parse(JSON.stringify(g.prm));
    g.prm.forEach(p => { if (p.n in g.args) p.v = p.w === 'multi' ? g.args[p.n].split(',') : g.args[p.n]; }); let late = false; const tm1 = x.limit > 0 ? setTimeout(() => { late = true; NB.stop(g); }, x.limit * 1000) : 0;
    if (x.before) x.before(g); const done = (async () => { const ok = await NB.runAll(w, g); clearTimeout(tm1); const r = rt(g); const bad = g.cells.find(c => c.run && (c.run.st === 'err' || c.run.st === 'stop')); const st = ok ? 'ok' : late ? 'late' : bad && bad.run.st === 'err' ? 'err' : 'stop'; const e = bad && (r.out[bad.id] || []).find(y => y.k === 'err'); const env = r.envs && r.envs.st === 'err' ? r.envs.log : ''; NB.end(w, g, true); return { st, exit: r.exit, err: e ? { n: e.n, m: e.m } : null, ...(env ? { env } : {}) }; })(); return { id: g.id.slice(3), o: g, done, stop: () => NB.stop(g) };
  };

  /* ---------- the kind of object ---------- */
  const own = o => ({ lang: o.lang, fmt: o.fmt, com: '', cells: o.cells.map(c => ({ ...c })), prm: o.prm || [], env: o.env, lay: o.lay, cm: [], wset: o.wset, tags: o.tags || [] });
  const textOf = o => o.cells.map(c => c.t).join('\n');
  OB.kind('notebook', { l: 'Notebook', pl: 'Notebooks', icon: 'notebook', page: 'editor', route: o => 'editor/' + o.id, body: textOf, size: o => textOf(o).length, own, make: (w, f, then) => { const o = NB.make(w, { p: f.id }); if (then) then(o); else FR.open(w, o.id, 'home'); },
    // a copy keeps the results, but not the history
    cloned: (w, o, c) => { c.cells.forEach((x, i) => { const from = o.cells[i]; x.id = cid(); if (OB.noOut) { delete x.run; return; } DX.store.load(okey(o, from.id)).then(L => { if (L) DX.store.put(okey(c, x.id), L); }); }); DX.audit(w, 'notebook', 'cloneNotebook', { notebookId: o.file || o.id, path: OB.path(w, o), clonedNotebookId: c.id, destinationPath: OB.path(w, c) }); },
    renamed: (w, o) => DX.audit(w, 'notebook', 'renameNotebook', { notebookId: o.file || o.id, newName: o.n, parentPath: OB.path(w, OB.up(w, o)) }), trash: (w, o) => { if (RT.has(o.id)) NB.end(w, o, true); DX.audit(w, 'notebook', 'deleteNotebook', { notebookId: o.file || o.id, path: OB.path(w, o) }); }, back: (w, o) => DX.audit(w, 'notebook', 'restoreNotebook', { notebookId: o.file || o.id, path: OB.path(w, o) }),
    gone: (w, o) => { DX.store.drop(`nb:${o.id}/`); DX.store.del(VK(o)); RT.delete(o.id); VER.delete(o.id); }, down: (o, w) => NB.downs ? NB.downs(w, o) : [] });
})();
