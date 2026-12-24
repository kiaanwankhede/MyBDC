/* The debugger for Python in notebooks and files: red points in the margin of the code, the bar with the steps, the line where the code stands,
   the debug console and the tab with the pip logs. Python itself does the work (py/_dbg.py): while the code stands, it waits for the answer of DX.dbg.ask().
   A session D = { w, o (notebook), cell (it was started there), run, st: run | stop, at: { cell | path, line, fn, err }, vars, post (opened at an error), res (hands the next step to Python) }.
   Files and notebooks share everything here: the notebook of a file is the one that DX.fe makes for it. */
'use strict';
(() => {
  const { svg, btn, note, spin } = DX; const NB = DX.nb; const OB = DX.ob; const FR = DX.fr; const WF = DX.wf; const FE = DX.fe; const rt = NB.rt; const lc = s => String(s).toLowerCase();
  const LIVE = new Map(); const LOG = new Map(); // the sessions and the texts of the consoles, by notebook
  const IDLE = 30 * 60000; const LATE = 15000;
  const page = () => { const c = CTX && CTX.product === 'dbx' && DX.ctx(); return c && /^(sql\/)?editor$/.test(c.route) ? c : null; };
  const pathOf = (w, o) => { const f = o.file && !String(o.file).startsWith('v~') && OB.get(w, o.file); return f ? OB.path(w, f) : ''; };

  /* ---------- breakpoints ----------
     They belong to the person, not to the notebook: numbers of lines by notebook or file and cell. */
  const own = o => String(o.file || o.id); const points = (o, id) => ((DX.pref().bp || {})[own(o)] || {})[id] || [];
  const keep = (o, id, L) => { const p = DX.pref(); const all = p.bp = p.bp || {}; const m = all[own(o)] = all[own(o)] || {}; Object.keys(m).forEach(k => { if (!o.cells.some(x => x.id === k)) delete m[k]; }); if (L.length) m[id] = [...new Set(L)].sort((a, b) => a - b); else delete m[id]; if (!Object.keys(m).length) delete all[own(o)]; save(); };
  // the names that Python knows: the cells of the notebook and the files of the workspace
  const given = D => { const P = DX.pref().bp || {}; const R = {}; const m = P[own(D.o)] || {}; D.o.cells.forEach(x => { if (m[x.id]) R[`<command-${x.id}>`] = m[x.id]; }); Object.keys(P).forEach(k => { const f = !k.startsWith('v~') && OB.get(D.w, k); if (f && f.t === 'file' && !f.del && P[k].main) R[OB.path(D.w, f)] = P[k].main; }); return R; };

  /* ---------- the margin of the editor ---------- */
  let E = null; const VIEW = new Map(); const AT = new WeakMap(); // which cell an editor shows, and the line that it marks
  const kit = CM => {
    if (E) return E; const { StateField, StateEffect, Decoration, EditorView } = CM; const set = StateEffect.define(); const here = StateEffect.define();
    // the starts of the lines with a breakpoint. They go along when lines come and go; a line that is deleted takes its breakpoint with it
    const bps = StateField.define({ create: () => [], update: (v, tr) => {
      if (tr.docChanged && v.length) { const a = tr.startState.doc; const b = tr.newDoc; const M = tr.changes; const S = new Set(); v.forEach(p => { const l = a.lineAt(p); if (l.length && M.mapPos(l.from, -1) === M.mapPos(Math.min(a.length, l.to + 1), 1)) return; S.add(b.lineAt(M.mapPos(l.from + /^\s*/.exec(l.text)[0].length, 1)).from); }); v = [...S].sort((x, y) => x - y); }
      tr.effects.forEach(x => { if (x.is(set)) v = x.value.filter(n => n > 0 && n <= tr.newDoc.lines).map(n => tr.newDoc.line(n).from); }); return v; } });
    const now = StateField.define({ create: () => Decoration.none, update: (v, tr) => { v = v.map(tr.changes); tr.effects.forEach(x => { if (x.is(here)) v = x.value > 0 && x.value <= tr.newDoc.lines ? Decoration.set([Decoration.line({ class: 'cm-dbgl' }).range(tr.newDoc.line(x.value).from)]) : Decoration.none; }); return v; }, provide: f => EditorView.decorations.from(f) });
    const DOT = new class extends CM.GutterMarker { toDOM() { const i = document.createElement('i'); i.className = 'dbgp'; return i; } }(); return E = { set, here, bps, now, DOT };
  };
  const lines = s => s.field(E.bps).map(p => s.doc.lineAt(p).number);
  const flip = (key, v, n) => { const z = VIEW.get(key); if (!z) return; const L = lines(v.state); const N = L.includes(n) ? L.filter(y => y !== n) : [...L, n]; keep(z.o, z.x.id, N); v.dispatch({ effects: E.set.of([...N].sort((a, b) => a - b)) }); };
  const ext = key => CM => { const K = kit(CM); return [K.bps, K.now,
    CM.Prec.highest(CM.gutter({ class: 'cm-bpg', renderEmptyElements: true, lineMarker: (v, l) => v.state.field(K.bps).includes(l.from) ? K.DOT : null, lineMarkerChange: u => u.docChanged || u.startState.field(K.bps) !== u.state.field(K.bps), domEventHandlers: { mousedown: (v, l, e) => { if (e.button) return false; e.preventDefault(); flip(key, v, v.state.doc.lineAt(l.from).number); return true; } } })),
    // typing moves breakpoints: the cell does not have the new text yet when the person typed it, and has it when it came from elsewhere
    CM.EditorView.updateListener.of(u => { const z = u.docChanged && VIEW.get(key); if (!z || z.x.t === u.state.doc.toString()) return; const L = lines(u.state); if (String(L) !== String(points(z.o, z.x.id))) keep(z.o, z.x.id, L); })]; };
  const stands = (o, x) => { for (const D of LIVE.values()) if (D.st === 'stop' && D.at && (D.at.path ? D.at.path === pathOf(D.w, o) : D.o.id === o.id && D.at.cell === x.id)) return D.at.line; return 0; };
  const sync = key => v => { const z = VIEW.get(key); if (!E || !z || !v.state.field(E.bps, false)) return; const box = v.dom.closest('.dcm'); if (box) box.classList.toggle('bp', z.on); const eff = []; const L = points(z.o, z.x.id).filter(n => n <= v.state.doc.lines); if (String(lines(v.state)) !== String(L)) eff.push(E.set.of(L)); const n = stands(z.o, z.x); if ((AT.get(v) || 0) !== n) { AT.set(v, n); eff.push(E.here.of(n)); } if (eff.length) v.dispatch({ effects: eff }); };
  // Python cells and files that the person may run have the margin
  NB.edX = (c, o, x, k) => { const key = NB.key(o, x); const bp = k === 'python' && !!DX.ed().debug && !NB.isWh(o) && NB.lvl(c.ws, o) >= 2; VIEW.set(key, { o, x, on: bp }); const f = o.file ? 'fec' : ''; return { ext: ext(key), sync: sync(key), cls: bp ? `${f} bp` : f }; };

  /* ---------- a session ---------- */
  const find = (o, x) => { for (const D of LIVE.values()) if (D.o.id === o.id ? !x || D.cell === x.id || (D.at && D.at.cell === x.id) : D.at && D.at.path && D.at.path === pathOf(D.w, o)) return D; return null; };
  const start = (c, o, x, how = {}) => {
    const w = c.ws; if (NB.lvl(w, o) < 2) { OB.no('RUN'); return; }
    const D = LIVE.get(o.id); if (D) { note('The debugger is already active', 'Finish the debug session or stop it before you start another one.', 'info'); show(D); return; }
    const E = how.post && DX.genie && DX.genie.ed; if (E && (E.rec(w, o, x.id) || {}).q) E.reject(w, o, [x.id]); // the debugger shows the code that failed, not a suggested correction
    NB.run(w, o, [x], { dbg: how.post ? { post: 1 } : {} });
  };
  Object.defineProperty(DX, 'nbDebug', { get: () => DX.ed().debug ? start : undefined });
  // the run of a cell begins: gives what Python has to know
  const open = (X, K, post) => {
    const { w, r, run, c } = X; const o = X.nb || X.o; const D = { w, o, K, cell: c.id, run, st: 'run', at: null, vars: null, post: !!post, used: Date.now(), todo: [], log: null }; LIVE.set(o.id, D); r.dbg = D;
    r.dk = { ...(r.dk || {}), k: 'dbg' }; const E1 = FR.state(w); if (innerWidth >= 1100 && !E1.rail && page()) { E1.rail = 'vars'; save(); } r.vlang = 'python';
    D.tm = setInterval(() => { if (D.st !== 'stop' || Date.now() - D.used < IDLE) return; clearInterval(D.tm); NB.stop(D.o); note('The debug session has ended', 'It was not used for 30 minutes.', 'info'); }, 15000);
    return { cells: o.cells.map(y => y.id) };
  };
  const done = o => { const D = LIVE.get(o.id); if (!D) return; clearInterval(D.tm); clearTimeout(D.late); LIVE.delete(o.id); if (D.log) D.log.st = ''; const r = rt(o); r.dbg = null; r.vars = null; NB.say(); };
  // Python stands at a line, or has done a command of the console. The promise is the next step
  const ask = (K, m) => {
    const D = LIVE.get(K.o.id); if (!D || K.cut) return Promise.resolve({ stop: true }); if (m.vars) D.vars = m.vars; clearTimeout(D.late); K.late = false;
    if (m.names) { const f = D.names; D.names = null; if (f) f(m.names); } else if (m.res) { if (D.log) Object.assign(D.log, m.res, { st: '' }); D.log = null; } else { const f = /^<command-(.*)>$/.exec(m.file); D.at = { cell: f ? f[1] : '', path: f ? '' : m.file, line: m.line, fn: m.fn, err: m.err || '' }; D.used = Date.now(); }
    D.st = 'stop'; const p = new Promise(res => { D.res = v => { D.res = null; const b = given(D); D.sent = JSON.stringify(b); if (v.do === 'eval') D.late = setTimeout(() => { K.late = true; if (K.query) K.query.cancel(); D.late = setTimeout(() => NB.stop(D.o), 6000); }, LATE); else if (v.do !== 'names') D.st = 'run'; res(v.stop ? v : { ...v, bp: b }); NB.say(); }; });
    if (D.todo.length) D.res(D.todo.shift()); if (!m.names && !m.res) show(D); NB.say(); return p;
  };
  // breakpoints that changed while the code runs
  const changed = (K, all) => { const D = LIVE.get(K.o.id); if (!D) return {}; const b = given(D); const s = JSON.stringify(b); if (!all && s === D.sent) return {}; D.sent = s; return { bp: b }; };
  const cut = K => { const D = K.o && LIVE.get(K.o.id); if (D && D.res) D.res({ stop: true }); };
  // the debugger at the line of an error: the cell does not run again. False when Python does not know the error any more
  const after = async (w, o, c, run) => { const r = rt(o); const out = r.out[c.id] || (r.out[c.id] = []); const X = { w, o, c, r, run, out, add: y => NB.add(out, y), head: () => {} }; return DX.py.after(X, c.id); };

  /* ---------- where the code stands ---------- */
  const see = (key, n, t) => { const v = DX.codeOf(key); if (!v) { if (t) setTimeout(() => see(key, n, t - 1), 80); return; } if (n <= v.state.doc.lines) v.dispatch({ effects: window.CM.EditorView.scrollIntoView(v.state.doc.line(n).from, { y: 'nearest', yMargin: 56 }) }); };
  const show = (D, go1) => {
    const a = D.at; const c = page(); if (!a || (!c && !go1)) return; if (c && c.ws.id !== D.w.id) return; const f = a.path ? WF.at(D.w, a.path) : D.o.file ? OB.far && String(D.o.file).startsWith('v~') ? OB.far(D.w, D.o.file) : OB.get(D.w, D.o.file) : D.o; if (!f) return; const g = c ? FR.gOf(c) : 'home';
    const at = () => { const o = f.t === 'file' ? FE.st(D.w, f).g : D.o; const x = o.cells.find(y => y.id === (a.path ? 'main' : a.cell)); if (!x) return; const r = rt(o); if (o.file) r.dk = { ...(r.dk || {}), k: (r.dk || {}).k || 'dbg' }; else { r.seen.add(x.id); r.sel = x.id; r.multi.clear(); if (x.col) delete x.col; if (x.hc === 'hide') delete x.hc; } render(); see(NB.key(o, x), a.line, 40); };
    if (c && (FR.cur(D.w, g) || {}).id === f.id) at(); else FR.open(D.w, f.id, g, () => setTimeout(at, 30));
  };

  /* ---------- the bar ---------- */
  const act = (D, k) => { D.used = Date.now(); if (k === 'stop') { NB.stop(D.o); return; } if (k === 'show') { show(D, true); return; } if (D.st !== 'stop' || D.post) return; if (D.res) D.res({ do: k }); else D.todo.push({ do: k }); };
  const BAR = [['stop', 'square', 'Stop debugging'], ['show', 'focus', 'Show the current line'], null, ['go', 'play', 'Continue (F7)'], ['over', 'redo-dot', 'Next line (F8)'], ['in', 'arrow-down-to-dot', 'Step in (F9)'], ['out', 'arrow-up-from-dot', 'Step out (Shift + F9)']];
  NB.dbgBar = (c, o, x) => { const D = find(o, x); if (!D) return ''; const s = D.st === 'stop' && !D.log; return `<span class="dbgb ${s ? '' : 'run'}" role="toolbar" aria-label="Debugger">${BAR.map(b => b ? btn('', () => act(D, b[0]), { icon: b[1], k: 'ghost', sm: 1, tip: b[2], cls: 'x-' + b[0], id: `dbg-${b[0]}-${x.id}`, dis: b[0] === 'stop' ? D.run.cut : !s || (D.post && b[0] !== 'show') }) : '<i></i>').join('')}</span>`; };
  // instead of the run button of the cell: Stop and the time
  NB.dbgHead = (c, o, x, r) => { const D = r.dbg; if (!D || D.cell !== x.id || !r.run || r.run.id !== x.id) return ''; const t = Math.max(0, Math.floor((Date.now() - r.run.at) / 1000)); return `<button type="button" class="db db-sm dbgs" id="dbgStop-${x.id}" data-tip="Stop debugging" ${DX.on.click(() => act(D, 'stop'))}>${D.st === 'stop' && !D.log && !r.run.cut ? svg('pause', 13) : spin(12)}<span>${r.run.cut ? 'Stopping' : 'Stop'}</span></button><span class="nbsu">${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}${r.run.wait ? ` ${esc(r.run.wait)}` : ''}</span>`; };
  NB.dbgStep = (c, o, k) => { const D = find(o); if (!D) return false; act(D, { go: 'go', next: 'over', in: 'in', out: 'out', dbggo: 'go', dbgnext: 'over', dbgin: 'in', dbgout: 'out' }[lc(k)]); return true; };
  NB.dbgOf = o => find(o);

  /* ---------- the debug console ---------- */
  const say = (D, src) => { if (D.st !== 'stop' || D.log || !src.trim()) return; D.used = Date.now(); const y = D.log = { src, st: 'run', at: Date.now() }; const L = LOG.get(D.o.id) || []; L.unshift(y); LOG.set(D.o.id, L.slice(0, 200)); if (D.res) D.res({ do: 'eval', src }); else D.todo.push({ do: 'eval', src }); NB.say(); };
  // the button Inspect of a variable
  NB.inspect = (D, v) => { const r = rt(D.o); r.dk = { ...(r.dk || {}), k: 'dbg' }; const c = page(); const f = c && FR.cur(D.w, FR.gOf(c)); if (f && f.t === 'file') { const q = rt(FE.st(D.w, f).g); q.dk = { ...(q.dk || {}), k: 'dbg' }; } say(D, v.q === 1 ? `${v.n}.show()` : v.q === 2 ? `${v.n}.head()` : v.n); };
  const names = D => x => { const b = x.matchBefore(/[\w.]+|\[\s*['"][^'"\]]*/); if ((!x.explicit && !b) || D.st !== 'stop' || !D.res || D.log) return null; return new Promise(ok => { D.names = r => ok(r && r.l.length ? { from: r.from, options: r.l.map(y => ({ label: y.l, type: y.k })), validFor: /^\w*$/ } : null); D.res({ do: 'names', src: x.state.doc.toString(), pos: x.pos }); }); };
  const past = (D, d) => v => { const s = v.state.selection.main; const l = v.state.doc.lineAt(s.head).number; if (!s.empty || l !== (d < 0 ? 1 : v.state.doc.lines) || $('.cm-tooltip-autocomplete')) return false; const L = (LOG.get(D.o.id) || []).map(y => y.src); const n = D.past === undefined ? -1 : D.past; const i = n - d; if (i < -1 || i >= L.length) return true; if (n < 0) D.mine = v.state.doc.toString(); D.past = i < 0 ? undefined : i; const t = i < 0 ? D.mine || '' : L[i]; D.text = t; v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t }, selection: { anchor: t.length } }); return true; };
  const row = y => `<div class="dbge" data-k="dbge-${y.at}"><div class="dbgi in">${svg('chevron-right', 13)}<pre>${DX.hl(y.src, 'python')}</pre></div>${y.st === 'run' ? `<div class="dbgi">${spin(12)}</div>` : `<div class="dbgi">${svg('arrow-right', 12)}<div>${y.out ? `<pre>${esc(y.out.replace(/\n$/, ''))}</pre>` : ''}${y.err ? `<pre class="err">${esc(y.err)}</pre>` : ''}${y.late ? '<pre class="err">Stopped: the debug console runs code for up to 15 seconds.</pre>' : ''}</div></div>`}</div>`;
  const con = (c, o) => {
    const D = find(o); const id = D ? D.o.id : o.id; const L = LOG.get(id) || []; const key = 'dbgc-' + id; const ok = D && D.st === 'stop';
    const run = v => { const t = v.state.doc.toString(); if (!t.trim() || D.log) return true; D.text = ''; D.past = undefined; v.dispatch({ changes: { from: 0, to: v.state.doc.length } }); say(D, t); return true; };
    return `<div class="dbgc"><div class="dbgi ask ${ok ? '' : 'off'}">${svg('chevron-right', 14)}${ok ? DX.code(key, { v: D.text || '', lang: 'python', fit: true, lines: false, al: 'Debug console', ph: 'Run a line of code [Enter] / New line [Shift + Enter] (↑↓ history)', on: t => { D.text = t; }, complete: names(D), keys: [{ k: 'Enter', run }, { k: 'ArrowUp', run: past(D, -1) }, { k: 'ArrowDown', run: past(D, 1) }, { test: e => /^F[789]$/.test(e.key), run: (v, e) => act(D, { F7: 'go', F8: 'over', F9: e.shiftKey ? 'out' : 'in' }[e.key]) !== false }] }) : `<span>${D ? 'The code is running. You can write here when it stops at a breakpoint.' : `The console works during a debug session. Set a breakpoint beside a line and choose Run → Debug ${o.file ? 'file' : 'cell'}.`}</span>`}</div>${L.map(row).join('')}</div>`;
  };
  NB.docks.push({ k: 'dbg', l: 'Debug console', show: (c, o) => DX.ed().debug && !NB.isWh(o) && (!o.file || FE.runs(OB.get(c.ws, o.file) || { n: '' }) === 'python' || !!find(o)), html: con },
    { k: 'pip', l: 'pip logs', show: (c, o) => !o.file && !NB.isWh(o), html: (c, o) => { const t = ((rt(o).envs || {}).log || '').trim(); return t ? `<pre class="dbgpip">${esc(t)}</pre>` : '<p class="dhint">What pip writes while it installs the dependencies of the environment shows up here.</p>'; }, right: (c, o) => DX.genieEnv ? DX.genieEnv(c.ws, o, 'Diagnose error') : '' });
  NB.foot = (c, o, r) => NB.dock(c, o, r);

  DX.dbg = { open, done, ask, changed, cut, after, points, find };
})();
