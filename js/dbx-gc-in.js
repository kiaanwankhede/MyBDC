'use strict';
/* SAP Databricks: Genie Code inside the code (Ctrl + I). A box above the code of a cell, a query, an alert or a file takes a request and writes the change into the code.
   The change waits for Accept or Reject (js/dbx-gc-ed.js), and nothing runs by itself. When a part of the code is chosen, only this part changes.
     DX.genieInline(key of an editor)          opens or closes the box; false when this editor has none
     DX.genieAsk(c, object, id)                the open box as HTML, '' when it is closed. id = cell or 'main'
     DX.genieCell, DX.genieNew, DX.genieEdit   the buttons in a cell, between two cells and in the toolbar of a query or a file
   Here are also the buttons that bring code of a chat into the open notebook or query, and the cells of a notebook as objects for "@". */
(() => {
  const { on, btn, svg, menu, spin } = DX; const GC = DX.genie; const NB = DX.nb; const OB = DX.ob; const FR = DX.fr; const ED = GC.ed; const V = GC.ui; const W = GC.nbk;
  const lc = s => String(s === undefined || s === null ? '' : s).toLowerCase(); const kbd = t => `<kbd>${t}</kbd>`; const CTL = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'; const TIP = `Genie Code (${CTL} + I)`;
  const BOX = new Map(); // the open boxes: '<id of the object>/<cell | main>' -> B
  const WISH = new Map(); // charts that a request has asked for: they are drawn after the next run

  /* ---------- open and close ---------- */
  const real = (w, h) => h.file ? OB.get(w, h.file) || h : h; const cellOf = (h, id) => h.t !== 'notebook' ? null : h.file ? h.cells[0] : NB.cellOf(h, id);
  const edKey = (h, id) => h.t !== 'notebook' ? 'q-' + h.id : NB.key(h, cellOf(h, id)); const keyOf = (h, id) => `${h.id}/${id}`;
  const draft = B => V.draft.get(B.c.id) || { t: '', refs: [] }; const free = h => { const r = h.t === 'notebook' ? NB.rt(h) : DX.qe.rt(h); return !r.ver && !r.past && !r.dbg; };
  const bodyOf = (h, id) => h.t !== 'notebook' ? h.sql : ED.split(h, cellOf(h, id))[1];
  const look = B => `${!draft(B).t.trim()}|${!!B.gen && draft(B).t !== B.gen}`; // what the buttons depend on
  // the box gets the focus at once, because people type right after Ctrl + I, and again a moment later when the page took it away
  const focus = (B, ms = 60) => { const go = () => { const e = document.querySelector(`[data-host="${CSS.escape('gnil-' + B.k)}"] .gnin`); if (!e) return; if (document.activeElement === e) return; e.focus(); const s = getSelection(); s.selectAllChildren(e); s.collapseToEnd(); }; go(); setTimeout(go, ms); };
  const drop = (B, back = true) => { if (B.A) B.A.stop(); BOX.delete(B.k); V.own.delete(B.c.id); V.draft.delete(B.c.id); if (back) { const w = DX.ctx().ws; const o = OB.get(w, B.o); const h = o && ED.of(w, o); if (h && (h.t !== 'notebook' || cellOf(h, B.id))) { const go = () => { if (!BOX.has(B.k)) DX.codeFocus(edKey(h, B.id)); }; go(); setTimeout(() => { if (document.activeElement === document.body) go(); }, 40); } } render(); }; // (a new box may be open by then: it keeps the cursor)
  const open = (w, h, id, sel) => {
    const k = keyOf(h, id); let B = BOX.get(k);
    if (!B) {
      B = { k, o: real(w, h).id, id, st: '', gen: '', say: '', msg: '', sel: null, c: { id: 'in:' + k, by: DX.me(w) } }; BOX.set(k, B); const me = B;
      V.own.set(B.c.id, { cmds: () => GC.cmds.filter(x => /^(?:explain|fix|doc|optimize|prettify|findTables|findQueries)$/.test(x.n)),
        ph: () => me.gen ? 'Ask for another change, or press Enter to accept' : bodyOf(h, id).trim() ? 'Describe the change, use @ or /' : 'Describe the code, use @ for tables',
        input: () => { const s = look(me); if (s !== me.sig) { me.sig = s; render(); } }, send: (v, run) => enter(me, v, run), esc: () => leave(me) });
    }
    if (sel) { B.sel = sel; B.sel0 = sel; } if (h.t === 'notebook' && !h.file) { const r = NB.rt(h); r.sel = id; r.multi.clear(); r.mode = 'cmd'; r.seen.add(id); const x = NB.cellOf(h, id); delete x.col; if (x.hc === 'hide') delete x.hc; } B.sig = look(B); render(); focus(B, sel === undefined ? 90 : 60); return B;
  };
  // Enter: makes the code, or accepts it when the request is still the same
  const enter = (B, v, run) => { if (B.st === 'run') return; const t = v.t.trim(); const c = DX.ctx(); const o = OB.get(c.ws, B.o); if (!o) return; const r = ED.rec(c.ws, o, B.id); if (r && B.gen && (!t || v.t === B.gen)) { if (run) ED.go(c, o, B.id); else ED.accept(c.ws, o, [B.id]); return; } if (t) generate(B, v); };
  // Escape: stops the work, rejects the change, or closes the box
  const leave = B => { if (B.A) { B.A.stop(); return; } const w = DX.ctx().ws; const o = OB.get(w, B.o); if (o && B.gen && ED.rec(w, o, B.id)) { ED.reject(w, o, [B.id]); return; } drop(B); };
  DX.genieShut = (h, id) => { const B = BOX.get(keyOf(h, id)); if (B && !B.hold) drop(B); };

  // the object and the cell of an editor
  const find = key => { const w = DX.ctx().ws; if (!w) return null; let m = /^nb-f(.+)-main$/.exec(key); if (m) { const o = OB.get(w, m[1]); return o && DX.fe.runs(o) ? { w, o, h: ED.of(w, o), id: 'main' } : null; } m = /^nb-(.+?)-([0-9a-f]{8}-[0-9a-f-]{27})$/.exec(key); if (m) { const o = OB.get(w, m[1]); return o && NB.cellOf(o, m[2]) ? { w, o, h: o, id: m[2] } : null; } m = /^q-(.+)$/.exec(key); const o = m && OB.get(w, m[1]); return o && o.sql !== undefined ? { w, o, h: o, id: 'main' } : null; };
  DX.genieInline = key => {
    const f = find(key); if (!f || OB.lvl(f.w, f.o) < 3 || !free(f.h)) return false; const B = BOX.get(keyOf(f.h, f.id)); const head = f.h.t === 'notebook' ? ED.split(f.h, cellOf(f.h, f.id))[0].length : 0; let sel = null; const all = bodyOf(f.h, f.id);
    DX.codeDo(key, v => { const s = v.state.selection.main; if (s.empty) return; const a = Math.max(0, s.from - head); const b = Math.max(0, s.to - head); if (b > a && all.slice(a, b).trim() && all.slice(a, b).trim() !== all.trim()) sel = { from: a, to: b }; });
    if (B && !sel) { if (B.st === 'run' || B.gen) focus(B, 0); else drop(B); return true; } if (B && B.gen) { focus(B, 0); return true; } open(f.w, f.h, f.id, sel); return true;
  };
  // the same key when a cell is chosen, but the cursor is not in its code
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || lc(e.key) !== 'i' || DX.LAYERS.length || document.body.dataset.shell !== 'dbx') return; const t = e.target; if (t.closest && t.closest('.cm-editor') || t.matches && t.matches('input,textarea,select,[contenteditable=true]')) return;
    const c = DX.ctx(); if (!c || !c.ws || !/^(?:sql\/)?editor$/.test(c.route)) return; const o = FR.cur(c.ws, FR.gOf(c)); if (!o || !/^(?:notebook|query|alert|file)$/.test(o.t)) return; const h = o.t === 'file' ? ED.of(c.ws, o) : o; const id = o.t === 'notebook' ? NB.rt(o).sel || o.cells[0].id : 'main'; if (h.t === 'notebook' && !cellOf(h, id)) return; if (DX.genieInline(edKey(h, id))) e.preventDefault();
  });

  /* ---------- the work ---------- */
  const wordsOf = t => new Set(lc(t).replace(/[^\p{L}\p{N}_]+/gu, ' ').trim().split(' ').filter(x => x.length > 2));
  // the same request in other words: then the change starts from the old code again. Else it goes on from the new code
  const again = (a, b) => { const x = wordsOf(a); const y = wordsOf(b); if (!y.size) return false; let n = 0; y.forEach(z => { if (x.has(z)) n++; }); return n / y.size >= .6; };
  const generate = async (B, v) => {
    const c = DX.ctx(); const w = c.ws; const o = OB.get(w, B.o); if (!o) return; const h = ED.of(w, o); if (ED.rec(w, o, B.id) && B.gen && again(v.t, B.gen)) { B.hold = 1; ED.reject(w, o, [B.id]); delete B.hold; B.sel = B.sel0 || null; }
    const H = GC.my(w); H.hist = [v.t, ...(H.hist || []).filter(t => t !== v.t)].slice(0, 30); const me = h.t === 'notebook' && !h.file ? ED.ref(h, NB.cellOf(h, B.id)) : { k: o.t, id: o.id, l: o.n, icon: OB.icon(o) };
    const A = GC.work(w, B.c, { t: v.t, refs: [me, ...v.refs], files: [], on: null }, { id: uid('m'), parts: [] }); B.A = A; B.st = 'run'; B.msg = ''; B.say = ''; B.doing = 'Reading the code'; render(); let r = null; let S = null; let x = null; const t0 = Date.now();
    const doing = t => { if (B.A === A) { B.doing = t; render(); } };
    try {
      if (o.t === 'file' && !(await A.race(ED.ready(w, o)))) throw new Error('The file could not be read.'); await A.race(GC.ready()); A.on = { k: o.t, id: o.id }; if (GC.learn) await GC.learn(A); A.on = null; S = GC.subject(A); x = S.k === 'nb' ? NB.cellOf(S.h, B.id) : W.main(S); r = await answer(A, B, S, x, A.q.trim(), doing); await A.wait(Math.max(0, 700 - (Date.now() - t0)));
    } catch (e) { if (e === GC.CUT) r = { cut: 1 }; else { console.error(e); r = { msg: 'I could not do this. Say it in another way, or ask in the Genie Code pane.' }; } }
    A.end(); if (B.A !== A) return; B.A = null; B.st = ''; if (BOX.get(B.k) !== B) return; r = r || {};
    if (r.pane) { toPane(B, w, h, v); return; } if (r.done) { drop(B, false); return; }
    if (r.code !== undefined) { const say = [].concat(r.say || []).join(' '); if (write(A, B, S, x, r)) { B.gen = v.t; B.say = say; } else B.msg = say || 'The code does this already.'; } else if (!r.cut) B.msg = r.msg || 'I did not understand this.';
    B.sig = look(B); render(); focus(B, 30);
  };
  // a longer answer belongs into the pane: explanations, searches, questions about the code
  const toPane = (B, w, h, v) => {
    const s = B.sel ? bodyOf(h, B.id).slice(B.sel.from, B.sel.to).trim() : ''; const nb = h.t === 'notebook' && !h.file; const x = nb ? NB.cellOf(h, B.id) : null; const ref = nb ? ED.ref(h, x) : null; const lang = h.t !== 'notebook' ? 'sql' : h.file ? DX.fe.mode(real(w, h).n) : NB.kind(h, x);
    const t = s ? `${v.t}\n\n\`\`\`${lang}\n${s}\n\`\`\`` : ref && !/^\/find/i.test(v.t) ? `${v.t.trim()} @[${ref.l}]` : v.t; drop(B, false); GC.go(w, { t, refs: [...v.refs, ...(ref ? [ref] : [])], chat: true });
  };

  const EXPL = /^(?:please |can you |could you |would you )*(?:explain|describe|interpret|walk me through|tell me (?:what|why|how)|what (?:does|do|is|are)\b.*\b(?:this|the|it|that)\b(?! (?:top|total|average|highest|lowest|number|sum|count|share|most|best))|why\b|how (?:does|do|is)\b)/i;
  const FIXQ = /^(?:please |can you |could you )*(?:fix|repair|debug|correct|solve)\b/i; const MDQ = /\b(?:markdown|heading|headline|introduction|table of contents|documentation|describe (?:this|the) notebook|description of (?:the|this) notebook|text cell)\b/i; const REPL = /\b(?:replace|instead|rewrite|overwrite|start over|new version)\b/i;
  // gives { code, lang, say, gq, viz } | { msg } | { pane } | { done }
  const answer = async (A, B, S, x, q, doing) => {
    await A.race(GC.ready()); A.LM = DXLM; await A.race(GC.tools()); const k = S.k === 'query' ? 'sql' : NB.kind(S.h, x); const all = W.body(S, x); const part = B.sel ? all.slice(B.sel.from, B.sel.to) : all; const has = part.trim() !== ''; const cmd = (/^\/(\w+)/.exec(q) || [])[1]; const code = /^(?:sql|python)$/.test(k);
    if (cmd && !/^(?:explain|fix|doc|optimize|prettify)$/i.test(cmd)) return { pane: 1 }; if (!has && cmd) return { msg: 'There is no code yet. Describe what the code should do.' }; if (cmd === 'explain' || !cmd && has && code && EXPL.test(q) && !/\b(?:show|write|create|add|plot)\b/i.test(q)) return { pane: 1 };
    if (k === 'md') return text(A, S, q, part); if (!has && !cmd && S.k === 'nb' && MDQ.test(q)) { doing('Reading the notebook'); const t = W.mdText(S, q); return t ? { code: t, lang: 'md', say: '' } : { msg: 'The notebook has no headings and no cell titles yet.' }; }
    if (!code) return has ? { msg: `I can write and change SQL and Python here, not ${{ sh: 'shell commands', fs: 'file commands' }[k] || 'this kind of cell'}.` } : { msg: 'I can write SQL and Python here.' };
    const lead = /^\s*/.exec(part)[0]; const ind = k === 'python' ? /[ \t]*$/.exec(lead)[0] : ''; const cur = part.trim().split('\n').map((l, i) => i && ind && l.startsWith(ind) ? l.slice(ind.length) : l).join('\n'); const own = B.sel ? { code: cur } : {}; // a chosen part loses its indentation while it is changed
    const same = (r, t) => !r || r.code === undefined ? { msg: t } : r.code.trim() === cur.trim() ? { msg: t } : r;
    if (cmd === 'doc') return same(GC.comments(B.sel ? cur : all, k), 'The code has comments already.');
    if (cmd === 'optimize') { doing('Looking for steps that cost time'); const X = await W.facts(A, S, x, own); const r = GC.tune(X.code, X.lang, X); if (!r) return { msg: 'I cannot read this code.' }; if (r.code.trim() === X.code.trim()) return { msg: (r.tips || []).join('\n\n') || 'I see nothing that would make this code faster.' }; return { code: r.code, say: (r.why || []).join(' ') }; }
    if (cmd === 'prettify') { if (k === 'python') doing('Formatting the code'); const r = await A.race(W.prettyOf(S, x)); return r ? r.code.trim() === all.trim() ? { msg: 'The code is formatted already.' } : { ...r, all: 1, say: 'Only the layout changed.' } : { msg: 'I cannot read this code. Correct its mistakes first: `/fix`' }; }
    if (cmd === 'fix' || !cmd && has && FIXQ.test(q) && !/\bformat\b/i.test(q)) return repair(A, S, x, doing);
    if (!has) { doing('Generating the code'); const r = await W.make(A, S, q, x); return r && r.code ? fits(S, r) : { msg: told(r) }; }
    doing('Working on the code'); let r = await W.tryChange(A, S, x, q, own); if (B.sel && !(r && (r.code || r.same))) { const n = await W.tryChange(A, S, x, q); if (n && n.code) r = { ...n, all: 1 }; }
    if (r && r.code) return fits(S, r); if (r && (r.say || r.same)) return { msg: told(r) || 'The code does this already.' };
    // no change of this code: new code, which replaces a single query and stands behind everything else
    doing('Generating the code'); const n = await W.make(A, S, q, x); if (!n || !n.code) return { msg: told(n) }; const f = fits(S, n); if (f.code === undefined) return f; const one = k === 'sql' && f.lang === 'sql' && DXL.split(all).filter(z => z.sql.trim()).length === 1 && /^\s*(?:--[^\n]*\n\s*)*(?:select|with|from|table)\b/i.test(all);
    if (REPL.test(q) || one || f.lang !== k) return { ...f, all: 1 }; const [a, b] = W.behind(all, f.code, f.lang, S.k === 'file'); return { ...f, code: a + b, gq: undefined, all: 1 };
  };
  const told = r => [].concat(r && r.say || []).join(' ') || 'I did not understand this. Name a table with @, or say it in another way.';
  const fits = (S, r) => S.k === 'query' && r.lang && r.lang !== 'sql' ? { msg: 'This editor holds only SQL. Ask in the Genie Code pane for the code in Python.', pane2: 1 } : S.k === 'file' && r.lang && r.lang !== S.lang ? { msg: `This file holds only ${S.lang === 'sql' ? 'SQL' : 'Python'}.` } : r;
  const repair = async (A, S, x, doing) => {
    doing('Looking for the mistake'); const y = W.errOf(S, x) || await W.check(A, S, x); if (!y) return { msg: 'I see no mistake in the code. Run it once: if an error comes, I can correct it.' }; const r = await A.race(GC.fix({ ...(await W.facts(A, S, x)), err: y })); const why = r && (r.why || []).join(' ') || ''; if (!r) return { msg: `I found no correction for this error: ${String(y.m || y.n || '').split('\n')[0].slice(0, 260)}` };
    if (r.code && (!r.cell || r.cell === x.id)) return { code: r.code, say: why, all: 1 }; if (r.act && r.act.k === 'lang') return { code: W.body(S, x), lang: r.act.to, say: why, all: 1 }; if (r.act && r.act.k === 'run') { const z = NB.cellOf(S.h, r.act.id); return { msg: `${why}${z ? ` Run cell ${NB.at(S.h, z.id) + 1} first, then this one.` : ''}` }; }
    if (r.act && r.act.k === 'pip' && S.k !== 'nb') return { msg: `${why} Add \`${r.act.pkg}\` in the **Environment** pane.` }; if ((r.code || r.act) && ED.apply(S.w, S.o, x, r, { i: 1 })) return { done: 1 }; return { msg: r.tip || why || 'I found no correction for this error.' };
  };
  // text cells: the built-in model writes
  const text = async (A, S, q, cur0) => {
    await A.race(GC.tools()); const say = z => A.LM.chat({ model: 'databricks-claude-sonnet-4-6', messages: [{ role: 'user', content: z }], max_tokens: 900 });
    if (!cur0.trim()) { const t = W.mdText(S, q); if (t && MDQ.test(q)) return { code: t }; const r = say(q); return r.text ? { code: r.text } : { msg: told(null) }; }
    const h = /^(%md(?:-sandbox)?\b[^\n]*(?:\n|$))([\s\S]*)$/i.exec(cur0); const head = h ? h[1].replace(/\n?$/, '\n') : ''; const cur = h ? h[2] : cur0; if (!cur.trim()) { const r = await text(A, S, q, ''); return r.code ? { ...r, code: head + r.code.trim() } : r; }
    const e = GC.mdEdit(cur, q); if (e) return e.code === undefined ? { msg: e.say } : { code: head + e.code, say: e.say };
    const r = say(`${q.replace(/[.!?]*$/, '')}:\n\n${cur}`); if (r.kind !== 'task' || !r.text) return { msg: 'In a text cell I can shorten, translate, correct or rewrite the text, turn it into a list or a table, and add headings, notes and next steps.' }; return r.text.trim() === cur.trim() ? { msg: 'The text needs no change.' } : { code: head + r.text.trim() };
  };
  const write = (A, B, S, x, r) => {
    const all = W.body(S, x); let t = r.code; let sel = null; const k = S.k === 'query' ? 'sql' : NB.kind(S.h, x);
    if (B.sel && !r.all && (!r.lang || r.lang === k)) { const part = all.slice(B.sel.from, B.sel.to); const lead = /^\s*/.exec(part)[0]; const tail = part.trim() ? /\s*$/.exec(part)[0] : ''; const ind = k === 'python' ? /[ \t]*$/.exec(lead)[0] : ''; const n = `${lead}${t.trim().split('\n').map((l, i) => i && l ? ind + l : l).join('\n')}${tail}`; t = all.slice(0, B.sel.from) + n + all.slice(B.sel.to); sel = { from: B.sel.from, to: B.sel.from + n.length }; } else B.sel = null;
    const part1 = !!sel; if (S.k === 'file') t = t.replace(/\s*$/, '\n'); const ok = W.put(A, S, x, { code: t, lang: r.lang || k, gq: part1 ? undefined : r.gq }, { i: 1, c: undefined }); if (!ok) return false; W.values(S, r); if (sel) B.sel = sel; const w = keyOf(S.k === 'query' ? S.o : S.h, B.id); if (r.viz) WISH.set(w, { v: r.viz, t: r.title, h: DX.hash(t) }); else WISH.delete(w); return true;
  };
  // a chart that was asked for comes with the first run of the new code
  const draw = (S, x, k) => { const z = WISH.get(k); if (!z) return; if (DX.hash(W.body(S, x)) !== z.h) { WISH.delete(k); return; } WISH.delete(k); try { W.chart(S, x, z.v, z.t); } catch (e) { console.error(e); } };
  const done0 = NB.done; NB.done = (w, o, x) => { if (done0) done0(w, o, x); if (!WISH.size || o.job || o.hush || o.file) return; o.cells.forEach(y => { if (WISH.has(keyOf(o, y.id)) && y.run && y.run.st === 'ok') draw({ w, o, h: o, k: 'nb' }, y, keyOf(o, y.id)); }); };
  const ran0 = DX.genieRan; DX.genieRan = (w, q, x) => { if (x && !x.err && WISH.has(keyOf(q, 'main'))) draw({ w, o: q, h: q, k: 'query' }, { id: 'main', t: q.sql }, keyOf(q, 'main')); return ran0 ? ran0(w, q, x) : undefined; };

  /* ---------- the box ---------- */
  const lines = (t, s) => { const a = t.slice(0, s.from + /^\s*/.exec(t.slice(s.from, s.to))[0].length).split('\n').length; const b = t.slice(0, s.to).replace(/\s+$/, '').split('\n').length; return a === b ? `Only line ${a}` : `Only lines ${a} to ${b}`; };
  DX.genieAsk = (c, o, id) => {
    const w = c.ws; const h = ED.of(w, o); const B = BOX.get(keyOf(h, id)); if (!B || OB.lvl(w, real(w, h)) < 3) return ''; const r = ED.rec(w, o, id); if (B.gen && !r && B.st !== 'run') { B.gen = ''; B.say = ''; } const d = draft(B); const dirty = !!B.gen && d.t !== B.gen; const e = esc(id); const mine = r && r.i && B.gen;
    const b = (l, f, x = {}) => `<button type="button" class="db db-sm ${x.k ? 'db-' + x.k : ''} ${x.c || ''}" id="${x.id}" ${x.dis ? 'disabled' : ''} ${x.al ? `aria-label="${x.al}"` : ''} ${on.click(f)}>${l}</button>`; const send = () => enter(B, draft(B));
    const more = [{ l: 'Accept and run', fn: () => ED.go(c, o, id) }]; const acts = B.st === 'run' ? b(`${svg('stopfill', 12)}Stop ${kbd('Esc')}`, () => leave(B), { id: 'gnIs-' + e })
      : mine ? `${b(`Reject ${kbd('Esc')}`, () => leave(B), { id: 'gnNo-' + e })}${dirty ? b(`Generate ${kbd('⏎')}`, send, { k: 'primary', id: 'gnGo-' + e, dis: !d.t.trim() }) : `<span class="dbg">${b(`Accept ${kbd('⏎')}`, () => ED.accept(w, o, [id]), { k: 'primary', id: 'gnYes-' + e })}${b(svg('chevron-down', 14), el => menu(el, more, { align: 'right' }), { k: 'primary', c: 'db-ic', id: 'gnMo-' + e, al: 'More' })}</span>`}`
        : `${b(`Cancel ${kbd('Esc')}`, () => leave(B), { id: 'gnNo-' + e })}${b(`Generate ${kbd('⏎')}`, send, { k: 'primary', id: 'gnGo-' + e, dis: !d.t.trim() })}`;
    const items = [{ l: 'Continue in the Genie Code pane', icon: 'panel-right', dis: !d.t.trim(), fn: () => toPane(B, w, h, draft(B)) }, { l: 'Clear the prompt', icon: 'eraser', dis: !d.t.trim(), fn: () => { V.draft.delete(B.c.id); const el = document.querySelector(`[data-host="${CSS.escape('gnil-' + B.k)}"] .gnin`); if (el) V.fill(el, '', []); B.sig = look(B); render(); focus(B, 20); } }, ...(B.sel ? [{ l: 'Change the whole code', icon: 'maximize', dis: !!B.gen, fn: () => { B.sel = B.sel0 = null; render(); focus(B, 20); } }] : [])];
    const all = bodyOf(h, id); const part = B.sel && all.length >= B.sel.to ? `<span class="gnis">${svg('scan-text', 13)}${lines(all, B.sel)}</span>` : '';
    const note = B.st === 'run' ? `<span class="gniw">${spin(13)}${esc(B.doing)} ...</span>` : B.msg ? `<div class="gnim">${DX.md(B.msg)}</div>${btn('Ask in the pane', () => toPane(B, w, h, draft(B)), { k: 'link', sm: 1, id: 'gnIp-' + id, dis: !d.t.trim() })}` : mine && B.say ? `<div class="gnim">${DX.md(B.say)}</div>` : '';
    return `<div class="gnil" data-k="gnil" id="gnIl-${e}" ${on.click(() => {})}><div class="gnib">${DX.host('gnil-' + B.k, el => V.mount(el, B.c), { keep: B.k, upd: el => V.upd(el, B.c), cls: 'gnih' })}${btn('', el => menu(el, items, { align: 'right' }), { icon: 'ellipsis-vertical', k: 'ghost', sm: 1, tip: 'More', id: 'gnIk-' + id })}</div><div class="gnia">${acts}</div>${part || note ? `<div class="gnin2">${part}${note}</div>` : ''}</div>`;
  };

  /* ---------- the buttons ---------- */
  const isOpen = (h, id) => BOX.has(keyOf(h, id));
  DX.genieCell = (c, o, x) => /^(?:sql|python|md)$/.test(NB.kind(o, x)) && free(o) ? btn('', () => { const w = DX.ctx().ws; if (isOpen(o, x.id)) leave(BOX.get(keyOf(o, x.id))); else open(w, o, x.id, null); }, { icon: 'asst', k: 'ghost', sm: 1, tip: TIP, id: 'gnC-' + x.id, cls: `gnci ${isOpen(o, x.id) ? 'on' : ''}` }) : '';
  DX.genieNew = (c, o, i) => free(o) ? btn('Genie Code', () => { const n = NB.addCell(c, o, i); if (n) open(c.ws, o, n.id); }, { icon: 'plus', k: 'ghost', sm: 1, id: i === o.cells.length ? 'nbAddGenie' : undefined }) : '';
  DX.genieEdit = (c, o, key) => { const f = find(key); return f && free(f.h) ? btn('', () => { const B = BOX.get(keyOf(f.h, f.id)); if (B) leave(B); else DX.genieInline(key); }, { icon: 'asst', tip: TIP, id: 'gnE-' + f.h.id, cls: `gnci ${isOpen(f.h, f.id) ? 'on' : ''}` }) : ''; };

  /* ---------- code of a chat goes into the open notebook, query or file ---------- */
  // what is open and may be changed: { w, o, h, id }
  const target = () => { if (document.body.dataset.shell !== 'dbx') return null; const c = DX.ctx(); if (!c || !c.ws || !/^(?:sql\/)?editor$/.test(c.route)) return null; const o = FR.cur(c.ws, FR.gOf(c)); if (!o || !/^(?:notebook|query|file)$/.test(o.t) || o.t === 'file' && !DX.fe.runs(o) || OB.lvl(c.ws, o) < 3) return null; const h = ED.of(c.ws, o); if (!free(h)) return null; return { w: c.ws, o, h, id: o.t === 'notebook' ? NB.rt(o).sel || o.cells[0].id : 'main' }; };
  GC.intoBtn = p => { const t = target(); if (!t || !/^(?:sql|python)$/.test(p.lang) || t.o.t === 'query' && p.lang !== 'sql' || t.o.t === 'file' && DX.fe.mode(t.o.n) !== p.lang) return ''; return t.o.t === 'notebook' ? `${V.icb('into', p.id, 'replace', 'Replace the code of the current cell')}${V.icb('inew', p.id, 'square-plus', 'Insert in a new cell')}` : V.icb('icur', p.id, 'text-cursor-input', 'Insert at the cursor'); };
  const codeOf = (c, el) => { for (const m of GC.msgs(c) || []) for (const p of m.parts || []) if (p.id === el.dataset.gi) return p; return null; };
  Object.assign(GC.act, {
    into: ({ c }, el) => { const t = target(); const p = codeOf(c, el); if (!t || !p) return; const x = NB.cellOf(t.h, t.id) || t.h.cells[0]; const S = { w: t.w, o: t.o, h: t.h, k: 'nb', lang: t.h.lang }; if (W.put({ c }, S, x, { code: p.code, lang: p.lang })) { ED.mark(c, t.o); NB.show(t.h, x.id, 'center'); } else DX.note('Nothing to change', 'The cell has this code already.', 'info'); GC.draw(); },
    inew: ({ c }, el) => { const t = target(); const p = codeOf(c, el); if (!t || !p) return; const i = NB.at(t.h, t.id) + 1; const n = NB.addCell(DX.ctx(), t.h, i, '', { t: ED.inLang(t.h, { t: '' }, p.lang, p.code) }); if (n) NB.show(t.h, n.id, 'center'); },
    icur: ({ c }, el) => { const t = target(); const p = codeOf(c, el); if (t && p) DX.codeInsert(edKey(t.h, 'main'), p.code); },
  });

  /* ---------- the cells of the open notebook as objects for "@" ---------- */
  GC.atMore = GC.atMore || []; GC.atMore.push((w, s) => {
    const h = NB.here(); if (!h || h.w.id !== w.id || h.o.file) return null; const m = /^c(?:e(?:l(?:l(?:s)?)?)?)?\s*(\d*)$/.exec(s); const first = x => (x.t.split('\n').find(l => l.trim() && !/^%\w+\s*$/.test(l.trim())) || 'Empty cell').trim().slice(0, 60);
    const L = h.o.cells.map((x, i) => ({ x, i })).filter(({ x, i }) => !s || (m ? !m[1] || String(i + 1).startsWith(m[1]) : lc(x.ti).includes(s))); return L.length ? { h: 'Cells of this notebook', L: L.slice(0, s ? 8 : 3).map(({ x }) => ({ r: ED.ref(h.o, x), d: x.ti || first(x) })) } : null;
  });
  GC.inl = { open, BOX, find, free, target, text };
})();
