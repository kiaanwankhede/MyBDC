/* Genie Code: changes of code that wait for Accept or Reject, in notebooks, queries, alerts and files.
   The object gets the new text at once. Its old text stays in
     o.gc = { c: chat, at, L: { <id of a cell | 'main'>: { k: 'edit' | 'new' | 'del', was, q: 1 (quick fix), i: 1 (prompt in the cell), why } } }
   until the user decides. The hidden notebook of a file passes o.gc on to the object of the file. */
(() => {
  const { on, btn, svg, menu, note, spin } = DX; const GC = DX.genie; const NB = DX.nb; const OB = DX.ob; const FR = DX.fr; const ED = GC.ed = {};
  const CTL = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'; const kbd = t => `<kbd>${t}</kbd>`;

  const NOTE = ED.notes = new Map(); // advice of a quick fix that cannot change the code by itself: { tip, act }

  /* ---------- one place for notebooks, queries and files ---------- */
  const H = ED.of = (w, o) => o.t === 'file' ? DX.fe.st(w, o).g : o; const real = (w, o) => o.file ? OB.get(w, o.file) || o : o;
  const cellOf = (h, id) => h.file ? h.cells[0] : NB.cellOf(h, id); const isNb = h => h.t === 'notebook' && !h.file;
  const textOf = ED.text = (w, o, id) => { const h = H(w, o); if (h.t !== 'notebook') return h.sql; const x = cellOf(h, id); return x ? x.t : null; };
  const write = (w, o, id, t) => { const h = H(w, o); if (h.t !== 'notebook') { h.sql = t; h.upd = now(); h.by = DX.me(w); DX.prm.sync(h); return; } const x = cellOf(h, id); if (!x) return; x.t = t; delete x.hc; delete x.col; if (h.file) DX.fe.push(w, h); };
  // a file has to be read before it can change
  ED.ready = async (w, o) => { if (o.t !== 'file') return true; const f = DX.fe.st(w, o); await DX.fe.load(w, o); return f.on && !f.err; };
  const box = (h, c) => { if (!h.gc) h.gc = { c: '', at: 0, L: {} }; const G = h.gc; if (c) G.c = c; G.at = Date.now(); return G; };
  const rec = ED.rec = (w, o, id) => { const h = H(w, o); const r = h.gc && h.gc.L[id]; if (!r) return null; const t = textOf(w, o, id); return t === null || (r.k === 'edit' && t === r.was) ? null : r; };
  const list = ED.list = (w, o) => { const h = H(w, o); if (!h.gc) return []; const ids = isNb(h) ? h.cells.map(x => x.id) : ['main']; return ids.map(id => ({ id, r: rec(w, o, id) })).filter(x => x.r); };
  // entries whose cell is gone or has its old text again are no changes any more
  const clean = (w, o) => { const h = H(w, o); if (!h.gc) return; Object.keys(h.gc.L).forEach(id => { if (!rec(w, o, id)) delete h.gc.L[id]; }); if (!Object.keys(h.gc.L).length) delete h.gc; };
  const done = (w, o) => { const h = H(w, o); clean(w, o); if (h.t === 'notebook' && !h.file) NB.touch(w, h); save(); GC.draw(); render(); };

  /* ---------- how many lines are new, how many are gone ---------- */
  const seen = new Map(); const lines = t => String(t || '').split('\n').filter((l, i, L) => i < L.length - 1 || l !== '');
  ED.count = (a, b) => {
    const key = `${DX.hash(a || '')}|${(a || '').length}|${DX.hash(b || '')}|${(b || '').length}`; if (seen.has(key)) return seen.get(key); let x = lines(a); let y = lines(b); while (x.length && y.length && x[0] === y[0]) { x = x.slice(1); y = y.slice(1); } while (x.length && y.length && x[x.length - 1] === y[y.length - 1]) { x.pop(); y.pop(); } let same = 0;
    if (x.length && y.length && x.length * y.length < 4e6) { let p = new Uint32Array(y.length + 1); for (let i = 0; i < x.length; i++) { const q = new Uint32Array(y.length + 1); for (let j = 0; j < y.length; j++) q[j + 1] = x[i] === y[j] ? p[j] + 1 : Math.max(p[j + 1], q[j]); p = q; } same = p[y.length]; }
    const r = [y.length - same, x.length - same]; if (seen.size > 400) seen.clear(); seen.set(key, r); return r; };
  const countOf = (w, o, x) => { const t = textOf(w, o, x.id); return x.r.k === 'new' ? ED.count('', t) : x.r.k === 'del' ? ED.count(t, '') : ED.count(x.r.was, t); };
  const sumOf = (w, o) => list(w, o).map(x => countOf(w, o, x)).reduce((a, n) => [a[0] + n[0], a[1] + n[1]], [0, 0]);
  const plus = n => `<span class="gnpm"><i>+${n[0]}</i> <b>−${n[1]}</b></span>`;

  /* ---------- making changes ----------
     x = { c: id of the chat, q, i, why, snap: false when the caller has kept the state for undo itself } */
  const start = (w, o, x) => { const h = H(w, o); if (isNb(h) && x.snap !== false) NB.snap(h, 'genie'); return h; };
  ED.put = (w, o, id, t, x = {}) => {
    const was = textOf(w, o, id); if (was === null || was === t) return false; const h = start(w, o, x); const G = box(h, x.c); const p = rec(w, o, id); const more = { ...(x.q ? { q: 1 } : {}), ...(x.i ? { i: 1 } : {}), ...(x.why ? { why: x.why } : {}) };
    if (p && p.k !== 'del') { ['q', 'i', 'why'].forEach(k => { delete p[k]; }); Object.assign(p, more); } else G.L[id] = { k: 'edit', was, ...more };
    write(w, o, id, t); NOTE.delete(h.id + '/' + id); if (isNb(h)) { const r = NB.rt(h); if (NB.kind(h, NB.cellOf(h, id)) === 'md') r.md = ''; } done(w, o); return true; };
  // new cells: L = [text or { t, ti }]; gives their ids
  ED.add = (w, o, i, L, x = {}) => { const h = start(w, o, x); const G = box(h, x.c); const N = [].concat(L).map(y => NB.cell(typeof y === 'string' ? y : y.t, { ...(y.ti ? { ti: y.ti } : {}), ...(y.gq ? { gq: y.gq } : {}) })); h.cells.splice(Math.max(0, Math.min(i, h.cells.length)), 0, ...N); N.forEach(c => { G.L[c.id] = { k: 'new', ...(x.q ? { q: 1 } : {}), ...(x.i ? { i: 1 } : {}), ...(x.why ? { why: x.why } : {}) }; }); done(w, o); return N.map(c => c.id); };
  ED.cut = (w, o, ids, x = {}) => { const h = start(w, o, x); const G = box(h, x.c); ids.forEach(id => { const r = rec(w, o, id); if (r && r.k === 'new') { h.cells = h.cells.filter(c => c.id !== id); delete G.L[id]; } else if (textOf(w, o, id) !== null) G.L[id] = { k: 'del', ...(r && r.k === 'edit' ? { was: r.was } : {}) }; }); if (!h.cells.length) h.cells = [NB.cell()]; done(w, o); };

  /* ---------- the decision ---------- */
  ED.accept = (w, o, ids) => { const h = H(w, o); if (!h.gc) return; const L = ids || Object.keys(h.gc.L); const gone = isNb(h) ? L.filter(id => (h.gc.L[id] || {}).k === 'del').map(id => NB.cellOf(h, id)).filter(Boolean) : []; L.forEach(id => { if (h.gc) delete h.gc.L[id]; if (DX.genieShut) DX.genieShut(h, id); }); if (gone.length) NB.remove(w, h, gone, 'genie'); done(w, o); };
  ED.reject = (w, o, ids) => {
    const h = H(w, o); if (!h.gc) return; const L = ids || Object.keys(h.gc.L); if (isNb(h)) NB.snap(h, 'genie'); const gone = new Set();
    L.forEach(id => { const r = h.gc.L[id]; if (!r) return; if (r.k === 'new') gone.add(id); else if (r.was !== undefined) write(w, o, id, r.was); delete h.gc.L[id]; if (DX.genieShut) DX.genieShut(h, id); });
    if (gone.size) { const r = NB.rt(h); const i = h.cells.findIndex(c => gone.has(c.id)); h.cells = h.cells.filter(c => !gone.has(c.id)); if (!h.cells.length) h.cells = [NB.cell()]; r.Q = r.Q.filter(j => !gone.has(j.id)); if (!NB.cellOf(h, r.sel)) r.sel = h.cells[Math.max(0, Math.min(i - 1, h.cells.length - 1))].id; if (gone.has(r.focus)) r.focus = ''; } done(w, o); };
  const runIt = (c, o, id) => { const w = c.ws; const h = H(w, o); if (h.t !== 'notebook') { DX.qe.run(c, h); return; } if (h.file) { DX.fe.run(c, real(w, o)); return; } NB.run(w, h, [NB.cellOf(h, id)].filter(Boolean)); };
  // accepts a quick fix and runs the code again; behind a new cell (%pip install) the cell runs that has failed
  ED.go = (c, o, id) => { const w = c.ws; const h = H(w, o); const r = rec(w, o, id); if (isNb(h)) { const L = r && r.then ? [id, r.then] : [id]; ED.accept(w, o, [id]); NB.run(w, h, L.map(y => NB.cellOf(h, y)).filter(Boolean)); } else { ED.accept(w, o, [id]); runIt(c, o, id); } };

  /* ---------- all objects that a chat has changed ---------- */
  ED.mark = (c, o) => { c.ed = [...new Set([...(c.ed || []), o.file || o.id])].slice(-20); };
  const assets = ED.assets = (w, c) => (c && c.ed || []).map(id => OB.get(w, id)).filter(o => o && list(w, o).length);
  const title = (w, o, id) => { const h = H(w, o); if (!isNb(h)) return real(w, o).n; const x = NB.cellOf(h, id); return (x.ti || x.t.split('\n').map(l => l.trim()).find(l => l && !/^%(sql|python|md)$/.test(l)) || `Cell ${NB.at(h, id) + 1}`).slice(0, 70); };

  /* ---------- the box above the prompt of a chat ---------- */
  const shut = new Set(); const ic = (a, id, icon, tip) => `<button type="button" class="db db-ghost db-ic db-sm" data-ga="${a}" data-gi="${esc(id)}" aria-label="${tip}" data-tip="${tip}">${svg(icon, 14)}</button>`;
  GC.bar = (C, c) => {
    const w = C.ws; if (GC.lvl(w, c) < 2) return ''; const L = assets(w, c); if (!L.length) return ''; const open = !shut.has(c.id);
    return `<section class="gnas" data-k="gnas" aria-label="Changes that wait"><header><button type="button" class="gnah" data-ga="edfold" data-gi="${c.id}" aria-expanded="${open}">${svg(open ? 'chevron-down' : 'chevron-right', 14)}${plural(L.length, 'asset')}</button><span></span><button type="button" class="db db-sm" data-ga="edno" data-gi="">Reject all</button><button type="button" class="db db-sm db-primary" data-ga="edyes" data-gi="">Accept all</button></header>${open ? `<div class="gnal">${L.map(o => { const X = list(w, o); const nbk = o.t === 'notebook'; return `<div class="gnao" data-k="${o.id}"><a href="${esc(OB.href(w, o))}">${svg(OB.icon(o), 14)}<span>${esc(o.n)}</span></a>${plus(sumOf(w, o))}${ic('edno', o.id, 'x', 'Reject the changes')}${ic('edyes', o.id, 'check', 'Accept the changes')}</div>${nbk ? X.map(x => `<div class="gnao cell" data-k="${o.id}-${x.id}"><button type="button" class="gnaj" data-ga="edgo" data-gi="${o.id}|${x.id}">${esc(title(w, o, x.id))}</button>${x.r.k === 'del' ? '<em>deleted</em>' : x.r.k === 'new' ? '<em>new</em>' : ''}${plus(countOf(w, o, x))}${ic('edno', o.id + '|' + x.id, 'x', 'Reject')}${ic('edyes', o.id + '|' + x.id, 'check', 'Accept')}</div>`).join('') : ''}`; }).join('')}</div>` : ''}</section>`;
  };
  const each = (C, c, v, f) => { const w = C.ws; if (!v) { assets(w, c).forEach(o => f(w, o)); return; } const [id, cell] = v.split('|'); const o = OB.get(w, id); if (o) f(w, o, cell ? [cell] : undefined); };
  // shows a cell of a notebook, in its tab
  ED.see = (w, o, id) => { const h = real(w, o); FR.open(w, h.id, FR.gOf(DX.ctx()) === 'sql' && h.t !== 'notebook' ? 'sql' : undefined); if (h.t === 'notebook' && id) setTimeout(() => { const n = NB.here(); if (n && n.o.id === h.id && NB.cellOf(n.o, id)) { NB.act(n.c, n.o, NB.cellOf(n.o, id), 'cmd', { show: false }); NB.show(n.o, id, 'center'); } }, 60); };
  Object.assign(GC.act, { edfold: (x, el) => { const v = el.dataset.gi; if (shut.has(v)) shut.delete(v); else shut.add(v); GC.draw(); }, edno: ({ C, c }, el) => each(C, c, el.dataset.gi, ED.reject), edyes: ({ C, c }, el) => each(C, c, el.dataset.gi, ED.accept), edgo: ({ w }, el) => { const [id, cell] = el.dataset.gi.split('|'); const o = OB.get(w, id); if (o) ED.see(w, o, cell); } });
  // the line "Edited ..." in an answer
  GC.partV.edit = (C, m, p) => { const o = OB.get(C.ws, p.o); const a = o ? `<a href="${esc(OB.href(C.ws, o))}">${svg(OB.icon(o), 13)}${esc(o.n)}</a>` : `<span>${esc(p.n)}</span>`; return `<div class="gnl gned1" data-k="${p.id}"><span>${esc(p.t || 'Edited')}</span> ${a}${p.d ? `<span>, ${esc(p.d)}</span>` : ''}${svg('check', 14)}</div>`; };

  /* ---------- in the editor of a cell, a query or a file ----------
     gives null when nothing waits, else { k, cls, orig (old text for the comparison), run, top (above the code), ctl (behind the code) } */
  const strip = (html, x = '') => `<div class="gnwy" data-k="gnwy">${svg('asst', 15)}<div>${html}</div>${x}</div>`;
  // the buttons stand over the code at the upper right; where the editor is narrow they get a line of their own below it
  const wide = () => { const e = document.querySelector('.nbs,.dqcode,.feb'); return (e ? e.clientWidth : innerWidth) > 760; };
  const ctl = ED.ctl = (c, o, id, r) => { const w = c.ws; const h = H(w, o); const n = list(w, o).length; const tag = `${h.file || h.id}`.slice(0, 8) + '-' + id; const yes = r.q ? () => ED.go(c, o, id) : () => ED.accept(w, o, [id]);
    const more = [r.q ? { l: 'Accept', d: 'Keep the change without running it', fn: () => ED.accept(w, o, [id]) } : r.k === 'del' ? null : { l: 'Accept and run', fn: () => ED.go(c, o, id) }, ...(n > 1 ? [null, { l: `Accept all ${n} changes`, fn: () => ED.accept(w, o) }, { l: `Reject all ${n} changes`, fn: () => ED.reject(w, o) }] : [])].filter((x, i) => x || i);
    return `<div class="gnct ${wide() ? '' : 'low'}" data-k="gnct" id="gnCt-${esc(id)}">${r.k === 'del' ? '<span>Genie Code wants to delete this cell</span>' : ''}<button type="button" class="db db-sm" id="gnNo-${esc(id)}" data-t="${esc(tag)}" ${on.click(() => ED.reject(w, o, [id]))}>Reject ${kbd('Esc')}</button><span class="dbg"><button type="button" class="db db-sm db-primary" id="gnYes-${esc(id)}" ${on.click(yes)}>${r.q ? `Accept and run ${kbd(CTL + ' ⏎')}` : `Accept ${kbd(r.i ? '⏎' : 'Tab')}`}</button>${more.filter(Boolean).length ? `<button type="button" class="db db-sm db-primary db-ic" id="gnMo-${esc(id)}" aria-label="More" ${on.click(el => menu(el, more, { align: 'right' }))}>${svg('chevron-down', 14)}</button>` : ''}</span></div>`; };
  const acts = (c, o, id, n) => { const w = c.ws; const h = H(w, o); const a = n.act; if (!a) return ''; if (a.k === 'run') { const x = NB.cellOf(h, a.id); return x ? btn(`Run cell ${NB.at(h, a.id) + 1}, then this one`, () => { NOTE.delete(h.id + '/' + id); NB.run(w, h, [x, NB.cellOf(h, id)]); }, { sm: 1, icon: 'play', id: 'gnRf-' + id }) : ''; } return ''; };
  DX.genieOn = (c, o, id) => {
    const w = c.ws; const h = H(w, o); const r = OB.lvl(w, real(w, o)) >= 3 ? rec(w, o, id) : null; const n = NOTE.get(h.id + '/' + id); const top = DX.genieAsk ? DX.genieAsk(c, o, id) : ''; if (!r && !n && !top) return null;
    const inBox = !!top && !!r && !!r.i; // the box above the code has the buttons then
    return { k: r ? r.k : '', cls: r ? ` gnpd ${r.k}` : '', orig: r && r.k === 'edit' ? r.was : undefined, run: !!r && r.k !== 'del', top, ctl: `${r && r.why ? strip(DX.md(r.why)) : n && !r ? strip(DX.md(n.tip), `${acts(c, o, id, n)}${btn('', () => { NOTE.delete(h.id + '/' + id); render(); }, { icon: 'x', k: 'ghost', sm: 1, tip: 'Close' })}`) : ''}${r && !inBox ? ctl(c, o, id, r) : ''}` };
  };
  // the keys of a change: does this key belong to it? mode 'cmd' (a cell is chosen) or 'edit' (the cursor is in the text)
  DX.genieKey = (c, o, id, e, mode) => { const w = c.ws; const r = rec(w, o, id); if (!r || e.altKey || OB.lvl(w, real(w, o)) < 3) return null; const m = e.ctrlKey || e.metaKey; if (e.key === 'Escape' && !m && !e.shiftKey) return () => ED.reject(w, o, [id]); if (e.key === 'Enter' && m && !e.shiftKey && r.q) return () => ED.go(c, o, id); if (m || e.shiftKey) return null; if (e.key === (mode === 'cmd' ? 'Enter' : 'Tab') || (e.key === 'Tab' && mode !== 'cmd')) return r.q ? () => ED.go(c, o, id) : () => ED.accept(w, o, [id]); return null; };

  /* ---------- the bar at the bottom of a notebook with several changes ---------- */
  DX.genieFoot = (c, o) => {
    const w = c.ws; const h = H(w, o); if (!h.gc || OB.lvl(w, real(w, o)) < 3) return ''; const X = list(w, o); if (!X.length || X.every(x => x.r.q || x.r.i)) return ''; const chat = h.gc.c && GC.get(w, h.gc.c); const A = chat ? assets(w, chat) : []; const me = real(w, o); if (!A.some(a => a.id === me.id)) A.unshift(me); const i = A.findIndex(a => a.id === me.id); const to = d => () => { const n = A[(i + d + A.length) % A.length]; if (n.id === me.id) { const r = NB.rt(h); const k = X.findIndex(x => x.id === r.sel); const y = X[(k + d + X.length) % X.length] || X[0]; ED.see(w, me, y.id); } else ED.see(w, n, list(w, n)[0].id); };
    return `<div class="gnfb" data-k="gnfb">${btn('', to(-1), { icon: 'chevron-left', k: 'ghost', sm: 1, tip: 'Previous change', id: 'gnPrev' })}<span>${i + 1}/${A.length} ${A.length > 1 ? 'assets' : 'asset'}</span>${btn('', to(1), { icon: 'chevron-right', k: 'ghost', sm: 1, tip: 'Next change', id: 'gnNext' })}${btn('Reject', () => ED.reject(w, o), { sm: 1, id: 'gnNoAll' })}${btn('Accept', () => ED.accept(w, o), { sm: 1, k: 'primary', id: 'gnYesAll' })}</div>`;
  };

  /* ---------- Quick Fix: a correction right after an error ---------- */
  const isOn = () => DX.pref().gnfix !== 0; const mute = ED.mute = new Set(); // objects that a chat runs itself
  const bodyOf = (h, x) => { const m = NB.magic(x.t); if (!m || !/^(sql|python)$/.test(m.k)) return ['', x.t]; const n = m.from + /^[ \t]*(?:--name \S+[ \t]*)?\n?/.exec(x.t.slice(m.from))[0].length; return [x.t.slice(0, n), x.t.slice(n)]; }; // [magic line, code]
  ED.split = bodyOf;
  // what the correction needs to know about a cell
  ED.facts = async (w, h, x, err) => { const lang = NB.kind(h, x) === 'sql' ? 'sql' : 'python'; const t = bodyOf(h, x)[1]; let vars = []; if (lang === 'python' && DX.py) { try { vars = await DX.py.vars(w, h) || []; } catch (e) { vars = []; } } return { w, lang, code: t, err, ses: NB.ses(w, h), id: x.id, vars, cells: h.cells.map(z => ({ id: z.id, t: bodyOf(h, z)[1], lang: NB.kind(h, z), ran: !!z.run && z.run.st === 'ok' && NB.rt(h).st === 'on' && +new Date(z.run.at) >= (NB.rt(h).since || 0) - 2000 })), check: DX.py ? s => DX.py.check(w, h, s) : async () => undefined }; };
  // a cell with another language keeps its text and gets the magic line of that language
  ED.inLang = (h, x, to, body) => `${h.lang === to ? '' : `%${to}\n`}${body}`;
  ED.apply = (w, o, x, r, k = {}) => { // r = result of GC.fix; true when the notebook has changed
    const h = H(w, o); if (r.act && r.act.k === 'lang') return ED.put(w, o, x.id, ED.inLang(h, x, r.act.to, bodyOf(h, x)[1]), { ...k, why: r.why.join(' ') });
    if (r.act && r.act.k === 'pip' && isNb(h)) { const id = ED.add(w, o, NB.at(h, x.id), [`%pip install ${r.act.pkg}`], { ...k, why: r.why.join(' ') })[0]; h.gc.L[id].then = x.id; NB.rt(h).seen.add(id); save(); render(); return true; }
    if (!r.code) return false; const y = r.cell ? NB.cellOf(h, r.cell) : x; if (!y) return false; return ED.put(w, o, y.id, bodyOf(h, y)[0] + r.code, { ...k, why: r.why.join(' ') }); };
  const quick = async (w, o, x, err) => { // o: notebook or hidden notebook of a file
    const t = x.t; let r; try { await GC.tools(); r = await GC.fix(await ED.facts(w, o, x, err)); } catch (e) { console.error(e); return; } const R = NB.rt(o); if (!r || x.t !== t || !isOn() || R.dbg || (R.run && R.run.id === x.id)) return; if (o.file && r.act && r.act.k !== 'run') { r = r.why ? { tip: r.why.join(' ') } : null; if (!r) return; } if ((r.code || (r.act && r.act.k !== 'run')) && OB.lvl(w, real(w, o)) >= 3) { ED.apply(w, o, x, r, { q: 1 }); return; } const tip = r.tip || (r.act && r.act.k === 'run' ? r.why.join(' ') : ''); if (tip) { NOTE.set(o.id + '/' + x.id, { tip, act: r.act }); render(); } };
  const here = (w, id) => { const C = CTX && CTX.product === 'dbx' && DX.ctx(); if (!C || !C.ws || C.ws.id !== w.id || !/^(sql\/)?editor$/.test(C.route)) return false; const o = FR.cur(w, FR.gOf(C)); return !!o && o.id === id; };
  const done0 = NB.done; NB.done = (w, o, x) => { if (done0) done0(w, o, x); if (!isOn() || o.job || o.ghost || o.hush || !x.bad || x.bad.st !== 'err' || mute.has(o.id) || !here(w, o.file || o.id)) return; const c = x.bad.c; const y = NB.outs(o, c).filter(z => z.k === 'err').pop(); if (!y || rec(w, o, c.id)) return; ED.last = quick(w, o, c, y); };
  // a query: the same with the message of the statement that has failed
  ED.queryErr = (q, x) => { const m = String(x.err.m || ''); return { n: x.err.cls || '', m: m.startsWith('[') ? m : `[${x.err.cls || 'ERROR'}] ${m}` }; };
  DX.genieRan = async (w, q, x) => { NOTE.delete(q.id + '/main'); if (!x || !x.err || !isOn() || mute.has(q.id) || rec(w, q, 'main') || !here(w, q.id)) return; const t = q.sql; let r; try { await GC.tools(); r = await GC.fix({ w, lang: 'sql', code: t, err: ED.queryErr(q, x), ses: DX.qe.ses(w, q), id: 'main', cells: [] }); } catch (e) { console.error(e); return; } if (!r || q.sql !== t) return; if (r.code && OB.lvl(w, q) >= 3) { ED.put(w, q, 'main', r.code, { q: 1, why: r.why.join(' ') }); return; } const tip = r.tip || (r.why || []).join(' '); if (tip) { NOTE.set(q.id + '/main', { tip }); render(); } };
  // a cell as an object that a message points to
  ED.ref = (o, x) => ({ k: 'cell', id: x.id, o: o.id, l: `Cell ${NB.at(o, x.id) + 1}`, icon: 'code' });
  // under an error: ask the chat, and the switch of the quick fix
  const sw = () => btn(`Genie Code Quick Fix: ${isOn() ? 'ON' : 'OFF'}`, el => menu(el, [{ h: 'Suggest a correction after an error' }, { l: 'On', on: isOn(), fn: () => { DX.pref().gnfix = 1; save(); render(); } }, { l: 'Off', on: !isOn(), fn: () => { DX.pref().gnfix = 0; save(); render(); } }], { align: 'right' }), { menu: true, k: 'ghost', sm: 1, cls: 'gnqs', id: 'gnQs' });
  DX.genieFix = (c, o, x) => { const w = c.ws; const q = !x.cell; return btn('Diagnose error', () => GC.go(w, { t: q || o.file ? '/fix' : `/fix @[Cell ${NB.at(o, x.cell.id) + 1}]`, refs: q || o.file ? [] : [ED.ref(o, x.cell)], chat: true }), { icon: 'asst', sm: 1, cls: 'gndx', id: q ? 'gnDx' : 'gnDx-' + x.cell.id }) + (OB.lvl(w, real(w, o)) >= 3 ? sw() : ''); };
})();
