/* SAP Databricks: Genie Code, code that runs inside the chat. A block with SQL or Python in an answer is a small cell: it can be changed
   and run, and its results stand below it. The blocks of a chat share one hidden notebook and so one session: variables, temporary views
   and installed packages stay until the session ends. SQL runs on the compute of the open page, everything else on serverless compute.
     GC.exec.start(w, c, p)   runs the block p (a part of a message) of the chat c
     GC.py(A, code, { ti })   Python as a tool of an answer -> { cols, rows } | { text } | { no } | { skip } | { err }, each with part */
(() => {
  const GC = DX.genie; const NB = DX.nb; const OB = DX.ob; const W = GC.nbk; const ED = GC.ed; const V = GC.ui; const EX = GC.exec = {}; const { svg, menu, btn, hl, note } = DX;
  const LN = { sql: 'SQL', python: 'Python' }; const lc = s => String(s === undefined || s === null ? '' : s).toLowerCase(); const cut = (s, n) => s.length > n ? s.slice(0, n - 3).replace(/\s+\S*$/, '') + '...' : s; const KEY = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
  V.ced = new Set(); // blocks that are open for changes

  /* ---------- the hidden notebook of a chat ---------- */
  const HOST = new Map(); const hid = (c, com) => `gn${c.id}${com ? '-' + com : ''}`;
  const host = EX.host = (w, c, com = '') => {
    const id = hid(c, com); let g = HOST.get(id); if (g) return g;
    g = { id, t: 'notebook', n: 'Genie Code', p: '0', own: DX.me(w), lang: 'python', cells: [], prm: [], cm: [], free: 1, chat: c.id, com: com || 'serverless', src: { k: 'GENIE', n: 'Genie Code', id: c.id }, ...(com ? {} : { sid: 'gc-' + c.id, env: { ...(DX.nbEnv.first(w) || { v: '5' }) } }) };
    HOST.set(id, g); ED.mute.add(id); return g;
  };
  // the cell of a block. After a reload the messages are new objects, so the hidden notebook gets the cell from the message
  const bind = EX.bind = (w, c, p) => { const g = host(w, c, p.com || ''); const i = g.cells.findIndex(z => z.id === p.x.id); if (i < 0) g.cells.push(p.x); else if (g.cells[i] !== p.x) g.cells[i] = p.x; return g; };
  const text = p => (p.lang === 'sql' ? '%sql\n' : '') + p.code; const isBlock = p => p.k === 'code' && !!LN[p.lang];
  const busy = (g, x) => { const r = NB.rt(g); return !!r.run && r.run.id === x.id || r.Q.some(j => j.id === x.id); };
  // the chat to which a cell belongs: what is changed below a block (charts, filters, heights) is saved with the message
  const chatOf = id => { for (const { w } of DX.allWs()) for (const c of GC.of(w).chats) for (const m of GC.msgs(c) || []) for (const p of m.parts || []) if (p.x && p.x.id === id) return { w, c, p }; return null; };
  const touch0 = NB.touch; NB.touch = (w, o) => { if (!o.chat) { touch0(w, o); return; } const c = GC.get(w, o.chat); if (c) GC.keep(c); };
  const kept0 = DX.viz.kept; DX.viz.kept = (C, q) => { const z = q && /^p/.test(q.id || '') ? chatOf(q.id) : null; if (z && z.p.x === q) GC.keep(z.c, true); else kept0(C, q); };
  DX.chatCell = id => { const z = chatOf(id); return z ? { o: bind(z.w, z.c, z.p), x: z.p.x, keep: () => GC.keep(z.c, true) } : null; };

  // the compute of the open page: a query or a notebook on a SQL warehouse
  const where = w => { const pg = GC.page(); const o = pg && pg.id && /^(?:query|notebook)$/.test(pg.k) ? OB.get(w, pg.id) : null; if (!o) return ''; if (o.t === 'query') { const x = DX.qe.wh(w, o); return x ? x.id : ''; } return NB.isWh(o) ? o.com : ''; };
  EX.start = (w, c, p, part) => { // part: only this piece of the code. -> promise of ok | err | stop | none
    if (p.x && busy(bind(w, c, p), p.x)) return null; const com = p.lang === 'sql' ? where(w) : ''; if (p.x && (p.com || '') !== com) { const old = bind(w, c, p); DX.store.del(NB.okey(old, p.x.id)); old.cells = old.cells.filter(z => z !== p.x); delete p.x.run; }
    if (!p.x) p.x = { id: p.id, t: '' }; if (com) p.com = com; else delete p.com; p.x.t = text(p); const g = bind(w, c, p); if (g.env) { const pol = GC.my(w).pol; if (pol) g.env.pol = pol; else delete g.env.pol; }
    return new Promise(ok => { const j = NB.run(w, g, [p.x], { text: part ? text({ lang: p.lang, code: part }) : undefined, then: st => { GC.keep(c, true); ok(st); GC.draw(); } }); if (j) j.then(() => { GC.keep(c, true); ok('none'); GC.draw(); }); else ok('none'); });
  };
  EX.stop = (w, c, p) => { if (!p.x) return; const g = bind(w, c, p); const r = NB.rt(g); if (r.run && r.run.id === p.x.id || r.st === 'wait') NB.stop(g); else NB.unq(g, p.x.id); };
  // the clock of a block that runs
  DX.hooks.gcrun = () => { if ([...HOST.values()].some(g => { const r = NB.rt(g); return r.run || r.st === 'wait'; })) GC.draw(true); return false; }; DX.hooks.gcrun.own = true;

  /* ---------- a block on the screen ---------- */
  const edKey = p => 'gnx-' + p.id; const ctx = () => DX.ctx();
  const outs = (C, c, p, ro, only) => { if (!p.x) return ''; const g = bind(C.ws, c, p); return NB.outV(C, g, p.x, { i: 0, lv: ro ? 1 : 4, lay: { w: 'f', cell: 'std' }, only }); }; EX.outs = outs;
  const editor = (C, c, p) => {
    const w = C.ws; const g = host(w, c, p.com || ''); const x = p.x || { id: p.id, t: text(p) }; const py = p.lang === 'python';
    return DX.code(edKey(p), { v: p.code, lang: p.lang, fit: true, lines: false, al: 'Code in the chat', on: t => { p.code = t; GC.keep(c); }, run: how => { let part = ''; if (how === 'sel') DX.codeDo(edKey(p), v => { const s = v.state.selection.main; part = v.state.sliceDoc(s.from, s.to); }); EX.start(w, c, p, part.trim() ? part : ''); GC.draw(); }, esc: () => { V.ced.delete(p.id); GC.draw(); },
      sql: py ? undefined : () => ({ ses: NB.ses(w, g), params: [], values: {}, cells: true }), complete: py && DX.py ? DX.py.complete(w, g, x) : undefined, lint: py && DX.py && DX.ed().pySyntax ? DX.py.lint(w, g, x) : undefined, format: () => { if (py) DX.py.format(w, g, p.code).then(t => { if (t && t !== p.code) DX.codeSet(edKey(p), t); }).catch(() => {}); else DX.codeSet(edKey(p), DX.fmt(p.code)); }, ext: CM => [CM.tooltips({ parent: document.body })] });
  };
  EX.html = (C, c, m, p) => {
    const w = C.ws; const ro = GC.lvl(w, c) < 2; const g = p.x ? bind(w, c, p) : null; const r = g ? NB.rt(g) : null; const live = !!g && busy(g, p.x); const ed = !ro && V.ced.has(p.id); const out = g ? outs(C, c, p, ro) : ''; const I = V.icb;
    const run = ro ? '' : `<button type="button" class="gnrun ${live ? 'on' : ''}" data-ga="${live ? 'haltit' : 'runit'}" data-gi="${p.id}" aria-label="${live ? 'Stop' : 'Run cell'}" data-tip="${live ? 'Stop' : `Run cell (${KEY} + Enter)`}">${svg(live ? 'stopfill' : 'play', 15)}</button>`;
    return `<section class="gncode gncell ${live ? 'live' : ''} ${p.x && p.x.run && p.x.run.st === 'err' && !live ? 'bad' : ''}" data-k="${p.id}"><div class="gnch1">${run}${g ? NB.stateOf(C, g, p.x, r) : ''}<span></span><em>${LN[p.lang]}</em>${p.lang === 'sql' ? I('toeditor', p.id, 'external-link', 'Open in the SQL editor') : I('tobook', p.id, 'notebook', 'Open in a new notebook')}${GC.intoBtn ? GC.intoBtn(p) : ''}${I('copy', p.id, 'copy', 'Copy')}</div>${ed ? `<div class="gnced">${editor(C, c, p)}</div>` : `<pre ${ro ? '' : `data-ga="edcode" data-gi="${p.id}"`}>${hl(p.code || '', p.lang)}</pre>`}${out ? `<div class="gnco">${out}</div>` : ''}</section>`;
  };
  const code0 = GC.partV.code; GC.partV.code = (C, m, p, i, c) => c && isBlock(p) ? EX.html(C, c, m, p) : code0(C, m, p, i, c);
  // a finished message is drawn once and kept, but not one with a block that has results or is open for changes
  EX.own = m => (m.parts || []).some(p => p.x || V.ced.has(p.id));
  // the sign of the session next to the button for a new chat
  EX.dot = (C, c) => { const g = c && HOST.get(hid(c)); const st = g ? NB.rt(g).st : 'off'; return st === 'off' ? '' : `<button type="button" class="gndt ${st}" id="gnCom" data-ga="session" data-gi="${c.id}" aria-label="Session of this chat" data-tip="${st === 'on' ? 'Connected to serverless compute' : 'Connecting to serverless compute'}"><i></i></button>`; };

  const partOf = (c, id) => { for (const m of GC.msgs(c) || []) for (const p of m.parts || []) if (p.id === id) return p; return null; };
  Object.assign(GC.act, {
    runit: ({ w, c }, el) => { const p = partOf(c, el.dataset.gi); if (p) { EX.start(w, c, p); GC.draw(); } }, haltit: ({ w, c }, el) => { const p = partOf(c, el.dataset.gi); if (p) { EX.stop(w, c, p); GC.draw(); } },
    edcode: ({ c }, el, e) => { if (String(getSelection()).trim()) return; const p = partOf(c, el.dataset.gi); if (!p) return; const { clientX: x, clientY: y } = e; V.ced.add(p.id); GC.pane.redraw(); DX.codeReady().then(() => setTimeout(() => { DX.codeFocus(edKey(p)); DX.codeDo(edKey(p), v => { const at = v.posAtCoords({ x, y }); if (at !== null) v.dispatch({ selection: { anchor: at } }); }); }, 60)); },
    tobook: ({ C, c }, el) => { const p = partOf(c, el.dataset.gi); if (p) NB.fresh(C, 'home', '', { lang: 'python', cells: [NB.cell(p.code)] }); },
    session: ({ w }, el) => { const c = GC.get(w, el.dataset.gi); const g = c && HOST.get(hid(c)); if (!g) return; menu(el, [{ h: 'Serverless compute' }, { l: 'End the session', d: 'Variables, temporary views and installed packages of this chat are gone then.', icon: 'circle-stop', fn: () => { NB.end(w, g); GC.pane.redraw(); note('The session has ended', 'The next block that runs starts a new one.', 'info'); } }], { align: 'right', w: 270 }); },
  });
  // an error below a block: the chat explains it and corrects the code
  const fix0 = DX.genieFix; DX.genieFix = (C, o, x) => { if (!o.chat) return fix0(C, o, x); const c = GC.get(C.ws, o.chat); const p = c && partOf(c, x.cell.id); if (!p || GC.lvl(C.ws, c) < 2) return ''; return btn('Diagnose error', () => { V.up.delete(c.id); GC.send(C.ws, c, { t: `/fix @[${LN[p.lang]} code]`, refs: [{ k: 'code', id: p.id, l: `${LN[p.lang]} code`, icon: 'code' }] }); GC.pane.redraw(); }, { icon: 'asst', sm: 1, cls: 'gndx', id: 'gnDx-' + p.id }); };

  /* ---------- a chat that is copied or deleted takes its results along ---------- */
  const drop0 = GC.drop; GC.drop = (w, c) => { [...HOST.values()].filter(g => g.chat === c.id).forEach(g => { NB.end(w, g, true); HOST.delete(g.id); NB.drop(g.id); }); DX.store.drop('nb:gn' + c.id); (GC.msgs(c) || []).forEach(m => (m.parts || []).forEach(p => V.ced.delete(p.id))); drop0(w, c); };
  const copy0 = GC.copy; GC.copy = async (w, c, upto, name) => { const n = await copy0(w, c, upto, name); for (const m of GC.msgs(n) || []) for (const p of m.parts || []) if (p.x) { const id = p.x.id; const L = await DX.store.load(`nb:${hid(c, p.com)}/${id}`); p.id = p.x.id = uid('p'); if (L) await DX.store.put(`nb:${hid(n, p.com)}/${p.id}`, L); } GC.keep(n, true); return n; };

  /* ---------- Python as a tool of an answer ---------- */
  const load = async (g, x) => { const r = NB.rt(g); if (r.out[x.id] === undefined && x.run && x.run.o !== 0) { r.asked.add(x.id); r.out[x.id] = await DX.store.load(NB.okey(g, x.id)) || []; } return NB.outs(g, x); };
  const S = (w, g) => ({ w, o: g, h: g, k: 'nb', lang: 'python', rw: true, run: true }); const short = y => cut(String(y.m || '').split('\n')[0], 260);
  const run = async (A, p, go) => { const f = () => EX.stop(A.w, A.c, p); A.off.add(f); try { return await A.race(go()); } finally { A.off.delete(f); } };
  GC.py = (A, code, o = {}) => A.act({ tool: 'py', name: 'Run Python code', t: 'Running Python code', d: 'Ran Python code', code, lang: 'python', risk: () => W.risks(A, code, A.q), must: o.must, x: { ti: o.ti || '' }, go: async p => {
    p.code = code; const st = await run(A, p, () => EX.start(A.w, A.c, p)); if (st === 'stop') throw new Error('The run was cancelled.'); const g = bind(A.w, A.c, p); const R = W.result(S(A.w, g), p.x); if (R.err) return { err: `${R.err.n}: ${short(R.err)}`, y: R.err }; if (st !== 'ok') return { err: 'The code did not run.' };
    return { ...(R.tab ? { cols: R.tab.cols, rows: R.tab.rows, tab: R.tab } : {}), text: (R.text || '').trim(), pics: R.pics };
  } });
  // the results of such a card: tables, texts and errors inside, pictures below it
  const PIC = y => /^(?:img|html)$/.test(y.k); const HIDE = y => !PIC(y) && !/^(?:perf|df)$/.test(y.k);
  const run0 = GC.partV.run; GC.partV.run = (C, m, p, i, c) => { if (!p.x || !c) return run0(C, m, p, i, c); const ro = GC.lvl(C.ws, c) < 2; const pics = NB.outs(bind(C.ws, c, p), p.x).some(PIC) ? outs(C, c, p, ro, PIC) : ''; return run0(C, m, p, i, c, V.more.has(p.id) !== (p.st === 'ask') ? outs(C, c, p, ro, HIDE) : '') + (pics ? `<div class="gnfig" data-k="${p.id}-f">${pics}</div>` : ''); };

  /* ---------- requests about a block of the chat ---------- */
  const PRE = '^(?:(?:please|now|and|then|ok(?:ay)?|yes|can you|could you|just)[, ]+)*'; const THAT = '(?:it|this|that|the (?:last |above |python |sql )?(?:code|script|snippet|block|cell|function|query|statement)(?: above)?)'; const RX = t => new RegExp(PRE + t, 'i');
  const RUN = RX(`(?:re-?)?(?:run|execute|start|try)(?: ${THAT})?(?: (?:again|now|please|here|in the chat|for me))*\\W*$`); const FIX = RX(`(?:(?:fix|correct|repair|diagnose|debug|solve)(?: (?:${THAT}|the (?:error|bug|problem|issue|mistake)s?))?(?: (?:in|of|from) ${THAT})?(?: please)?\\W*$|why (?:does|did|do|is|was)n?'?t? .{0,40}\\b(?:fail\\w*|work\\w*|error|crash\\w*|stop\\w*|wrong)\\b|what (?:does|is|went) (?:the |this |that )?(?:error|wrong)|what does (?:the|this|that) (?:error|message) (?:mean|say))`);
  const EXPL = RX(`(?:explain|describe|walk me through|go through) ${THAT}(?: (?:step by step|line by line|in detail|to me|briefly))*\\W*$|^(?:what|how) (?:does|do) ${THAT} (?:do|work)\\W*$`); const RES = RX(`(?:(?:explain|describe|interpret|summari[sz]e)|what (?:does|do|is|are|can)|tell me about)\\b.{0,30}\\b(?:results?|output|numbers|table|chart|plot|picture)\\b.{0,24}$`);
  const RUNTHIS = /^(?:(?:please|now|can you|could you)[, ]+)*(?:run|execute|try|start)\b[^\n:]{0,60}[:\n]\s*([\s\S]+)$/i; const PYTHON = /^\s*(?:%pip|import |from \w[\w.]* import |def |class |print\(|for \w|with |if |while |try:|display\(|spark\.|dbutils\.|@\w|#|[A-Za-z_][\w.]*(?:\[[^\]]*\])?\s*(?:=(?!=)|\())/;
  // the block that a request means: the one with a reference, or the last code of the chat when it stands in a block
  // the statement of an answer about data counts as a block when somebody wants it in another language
  const INTO = /^(?:please )?(?:convert|translate|rewrite|turn|transform)\b.{0,24}\b(?:to|into|in|as)\s+(?:a |plain )?(?:pyspark|python|pandas|spark)\b/i;
  const blockOf = A => { const r = A.refs.find(z => z.k === 'code'); if (r) { const p = partOf(A.c, r.id); return p ? { p, ref: true } : null; } const L = GC.msgs(A.c) || []; let j = L.indexOf(A.m); if (j < 0) j = L.length; while (--j >= 0) { const m = L[j]; if (m.who !== 'g') continue; const P = m.parts.filter(p => p.k === 'edit' || (p.k === 'code' || p.k === 'run') && p.code && LN[p.lang]); if (!P.length) continue; const p = P[P.length - 1]; return isBlock(p) || p.k === 'run' && (p.tool === 'py' || p.tool === 'sql' && ((GC.before(A) || {}).k === 'sql' || INTO.test(A.q))) ? { p, m } : null; } return null; };
  // Python code in the request itself: "run this: print(1)"
  const pasted = q => { const c = GC.codeIn(q); if (c) return c.lang === 'python' || !c.lang && PYTHON.test(c.t) ? c.t : ''; const m = RUNTHIS.exec(q.trim()); return m && PYTHON.test(m[1]) ? m[1].trim() : ''; };
  const errOf = async (A, p) => { if (!p.x || !p.x.run || p.x.run.st !== 'err') return null; return (await load(bind(A.w, A.c, p), p.x)).filter(y => y.k === 'err').pop() || null; };
  const says = (A, p) => { // the result of a block in words
    const g = bind(A.w, A.c, p); const R = W.result(S(A.w, g), p.x); const t = (R.text || '').trim(); const L = t.split('\n'); const P = []; if (t) P.push(`It prints:\n\n\`\`\`\n${L.slice(0, 14).join('\n').slice(0, 1200)}${L.length > 14 ? '\n...' : ''}\n\`\`\``); if (R.tab && R.tab.cols.length) P.push(W.about(R.tab)); if (R.pics && !P.length) P.push('The code ran without an error. Its output stands above.'); return P.filter(Boolean).join('\n\n') || 'The code ran without an error and shows no output.'; };
  const MEANS = y => { const n = String(y.n || '').split('.').pop(); return W.means && W.means[n] || ''; };
  // what to do about an error -> { why, lang, code, first (this has to run before the code), old (a block that is there) } or { tip }
  const remedy = async (A, p, y) => {
    await A.race(GC.tools()); const g = bind(A.w, A.c, p); const X = await A.race(ED.facts(A.w, g, p.x, y)); const r = await A.race(GC.fix(X)); const a = (r && r.act) || {}; const why = ((r && r.why) || []).join(' ').replace(/\bcell\b/g, 'block').replace(/\bCell\b/g, 'Block');
    if (a.k === 'pip') return { why, lang: 'python', code: `%pip install ${a.pkg}`, first: true }; if (a.k === 'lang') return { why, lang: a.to, code: p.code }; if (a.k === 'run') { const b = partOf(A.c, a.id); if (b) return { why, old: b, code: b.code, first: true }; } if (r && r.code && r.code.trim() !== p.code.trim()) return { why, lang: p.lang, code: r.code };
    return { tip: r && r.tip || why || `**${y.n || 'Error'}**: ${short(y).replace(/^\[[\w.]+\]\s*/, '')}\n\n${MEANS(y) || 'I found no safe correction for this message.'}` };
  };
  // runs a block in its place when the rules allow it. Otherwise the user runs it
  const inPlace = async (A, p) => { const sql = p.lang === 'sql'; const v = GC.rule(A, { tool: sql ? 'sql' : 'py', code: p.code, lang: p.lang, ...(sql ? { sql: p.code } : {}), risk: () => sql ? '' : W.risks(A, p.code, A.q) }); if (v.no) { await A.say(`Auto-approve did not let it run: ${v.no}`); return 'no'; } if (v.ask) { A.sug(['Run it', 'Explain the code']); return 'ask'; } GC.draw(true); const st = await run(A, p, () => EX.start(A.w, A.c, p)); await A.wait(150); return st; };
  const fixIt = async (A, p0, y0) => {
    let p = p0; let y = y0; const seen = new Set([p0.code]); for (let i = 0; i < 5; i++) {
      const z = await remedy(A, p, y); if (z.tip) { await A.say(z.tip); return; } if (seen.has(z.code)) { await A.say('The same error comes back, so I stop here. Tell me what the code should do, then I write it in another way.'); return; } seen.add(z.code);
      await A.say(z.why); let b = z.old || A.code(z.lang, z.code); A.m.mem = { k: 'code', q: A.q }; let st = await inPlace(A, b); if (st === 'ok' && z.first) { b = A.code(p.lang, p.code); st = await inPlace(A, b); }
      if (st === 'ok') { await A.say('The code runs without an error now.'); return; } if (st !== 'err') return; y = await errOf(A, b); if (!y) return; p = b; await A.think(`There is another error: ${short(y)}. I look at it as well.`);
    } await A.say('The code still has an error after several corrections. I stop here, so that you can look at it.');
  };
  const runIt = async (A, code, ti) => { // Python in a card, with corrections when it fails
    const R = await GC.py(A, code, { ti }); if (R.no) { await A.say(`Auto-approve did not let the code run: ${R.no}`); return; } if (R.skip) { await A.say('All right, I did not run it.'); return; } A.m.mem = { k: 'code', q: A.q }; if (R.err) { if (!R.y) { await A.say(R.err); return; } await A.say(`The code stops with **${R.y.n}**: ${short(R.y)}`); await fixIt(A, R.part, R.y); return; } await A.say(says(A, R.part)); A.sug([R.tab && R.tab.rows.length > 1 ? 'Explain the result' : '', 'Explain the code']);
  };
  const FIT = { code: 1, run: .9905, fix: .9907, expl: .9902, res: .9895, chg: .987, paste: .985, fine: .965 };
  const NEWCELL = /\b(?:add|create|insert|write|make|put|append|generate)\b[^.?!]*\bcells?\b|\b(?:in|to|into) (?:the|my|this) notebook\b/i; // such a request belongs to the open notebook
  // "Write Python code that shows the revenue per payment method" is a new request and no change of the last block
  const OWNREQ = q0 => { const q = q0.replace(/[,;.]?\s*(?:and |but )?(?:please )?(?:do not|don['’]t|without|never)\b[^,.;]*[.!]?$/i, ''); return RX('(?:(?:next|would you)[, ]+)*(?:(?:write|create|generate|build|make|give|show)(?: me)?|i (?:need|want))\\b[^.?!]{0,40}\\b(?:code|query|script|statement|program|function|sql|python|pyspark|pandas)\\b[^.?!]*?\\b(?:that|which|to|for|showing|with)\\b').test(q) && !/\b(?:this|it|same|above|previous|last (?:query|code|block|statement))\b|\bthat (?:query|code|block|statement|result)\b|\bthe (?:code|query|script|statement)\b(?! (?:that|which|for|to (?!an?\b|the\b|my\b)))/i.test(q); };
  // "Compare the revenue of May 10 with May 11", "Which franchises have the most reviews?": a whole question of its own is no change of the last code
  const NEWASK = q => /^(?:(?:and|now|ok|then|please)[, ]+)*(?:compare |(?:what|how) (?:is|are|was|were|did|do|does) the |which |who |how (?:many|much) )/i.test(q) && q.split(/\s+/).length > 4 && !/\b(?:this|it|its|that|these|those|them|instead|also|too|as well|the (?:code|query|statement|chart|plot|graph|results?|columns?|rows?|table|data ?frame|output))\b/i.test(q);
  // "Fix the error" although nothing failed
  const NOERR = RX('(?:(?:fix|correct|repair|solve|debug|diagnose) (?:it|this|that|(?:the |this |that |my )?(?:error|problem|issue|bug|mistake)s?)|(?:is|are|was|were) there (?:an|any|still an|still any) (?:errors?|problems?|mistakes?|issues?)(?: left)?|any (?:errors?|problems?)|what (?:went|is|was) wrong|did (?:it|this|that) (?:work|fail|run))(?: please)?\\W*$');
  GC.can.push({ k: 'noerr', fit: A => NOERR.test(A.q.trim()) && !A.refs.length && !(A.files || []).length ? .93 : 0, run: async A => {
    const L = GC.msgs(A.c).filter(m => m.who === 'g' && m !== A.m).flatMap(m => m.parts || []).map(p => p.k === 'run' && /^(?:ok|err)$/.test(p.st) ? { st: p.st, sql: p.lang === 'sql', err: p.err } : p.k === 'code' && p.x && p.x.run ? { st: p.x.run.st, sql: p.lang === 'sql' } : null).filter(Boolean); const x = L[L.length - 1];
    if (x && x.st === 'err') { await A.say(`Yes: the last ${x.sql ? 'statement' : 'step'} of this chat failed${x.err ? `. The message was: ${String(x.err).split('\n')[0].slice(0, 300)}` : ''}`); return; }
    await A.say(x ? `There is no error to fix: the last ${x.sql ? 'statement' : 'code'} of this chat ran without one. Tell me what should be different, then I change it.` : 'Nothing has failed in this chat. Paste the code or the error message here, or open the notebook, the query or the job run where it happens. Then I look at it.');
  } });
  GC.can.push({ k: 'block', fit: async A => {
    const q = A.q.trim(); A.blk = null; if ((A.files || []).length || NEWCELL.test(q) && A.on && A.on.k === 'notebook' || OWNREQ(q) && !A.refs.some(z => z.k === 'code')) return 0; const go = (k, p, x) => { A.blk = { k, p, ...x }; return FIT[k]; }; const t = pasted(q); if (t && /\b(?:run|execute|try|start)\b/i.test(q) && !A.show) { const s = GC.subject(A); return !s || s.k === 'query' ? go('paste', null, { t }) : 0; } if (GC.codeIn(q)) return 0;
    const B = blockOf(A); if (!B) return 0; const p = B.p; if (B.ref) return go('code', p); const mem = GC.before(A) || {}; const own = p.k === 'run' && p.tool === 'sql'; const py = p.lang === 'python'; const ran = p.x && p.x.run; const sqlOwn = !py && (!mem.sql || mem.sql.trim() !== p.code.trim() && DX.fmt(mem.sql) !== p.code); if (!own && RUN.test(q) && !A.show && (py || sqlOwn)) return go('run', p);
    if (ran && ran.st === 'err' && FIX.test(q)) return go('fix', p); if (FIX.test(q) && !/^\W*(?:why|what does)\b/i.test(q) && q.length < 60 && (p.k === 'code' || own || py)) return ran && ran.st === 'ok' || p.k === 'run' && p.st === 'ok' ? go('fine', p) : !ran && py && !A.show ? go('run', p) : 0; if (!own && EXPL.test(q) && (py || sqlOwn)) return go('expl', p); if (ran && ran.st === 'ok' && RES.test(q)) return go('res', p);
    if ((py || own || p.k === 'code' || !mem.k || mem.k === 'code' && !mem.sql) && !GC.isHow(q) && q.length < 240 && !(NEWASK(q) && !A.refs.some(z => z.k === 'code'))) { await A.race(GC.tools()); const g = p.x ? bind(A.w, A.c, p) : host(A.w, A.c); const X = { ...(await A.race(ED.facts(A.w, g, p.x || { id: p.id, t: text(p) }))), A, q, raw: q, refs: A.refs, o: null, gq: p.gq || (own && mem.k === 'data' && mem.q && DX.fmt(mem.sql || '') === DX.fmt(p.code) ? { q: mem.q, tab: mem.tab, tabs: mem.tabs, h: DX.hash(p.code) } : undefined), native: p.lang === 'python' && !p.gq }; const r = await A.race(GC.code.change(X)); if (r && r.code && (r.code !== p.code || r.same) && r.sure !== false) return go('chg', p, { r }); } return 0;
  }, run: async A => {
    const { k, p, t, r } = A.blk; if (k === 'paste') { await A.think('The message contains Python code. I run it on serverless compute.'); await runIt(A, t); return; } A.m.mem = { ...(GC.before(A) || {}), k: (GC.before(A) || {}).k || 'code' };
    if (k === 'fine') { await A.say(`There is no error to fix: the last run of this ${p.lang === 'sql' ? 'statement' : 'code'} finished without one. Tell me what should be different, then I change it.`); return; }
    if (k === 'run') { if (p.lang === 'sql') { await GC.runSql(A, p.code); A.m.mem = { k: 'sql', sql: p.code }; } else await runIt(A, p.code, p.ti); return; }
    if (k === 'expl') { await A.race(GC.tools()); await A.say(GC.readCode(p.code, p.lang, W.howOf(A.q)) || A.LM.explainCode(p.code)); if (!p.x) A.sug(['Run it']); return; } if (k === 'res') { await load(bind(A.w, A.c, p), p.x); const T = W.result(S(A.w, bind(A.w, A.c, p)), p.x).tab; await A.say(T && T.cols.length ? W.deep(T) : says(A, p)); return; }
    if (k === 'chg') { await A.say(r.say || 'Here is the changed code:'); if (r.same) return; if (p.k === 'run' && p.tool === 'sql' && (r.lang || 'sql') === 'sql' && !A.show) { await GC.runSql(A, r.code); return; } const n = A.code(r.lang || p.lang, r.code, r.gq ? { gq: { ...r.gq, h: DX.hash(r.code) } } : p.gq && r.gq !== null ? { gq: p.gq } : {}); A.m.mem = { k: 'code', q: A.q }; if (!A.show && (p.x && p.x.run && p.x.run.st === 'ok' || /\b(?:run it|and run)\b/i.test(A.q))) { const st = await inPlace(A, n); if (st === 'err') { const y = await errOf(A, n); if (y) await fixIt(A, n, y); } } else A.sug(['Run it', 'Explain the code']); return; }
    const y = await errOf(A, p); if (y) { await A.think(`The block stops with ${y.n || 'an error'}. I look for the reason.`); await fixIt(A, p, y); return; } await A.say(p.x && p.x.run && p.x.run.st === 'ok' ? 'The last run of this code was successful. If the result is not what you expect, tell me what is missing.' : 'This code did not run yet. Run it once: if an error comes, I can correct it.');
  } });
  // "/fix" and "/explain" with a block of the chat
  ['fix', 'explain'].forEach(n => { const C = GC.cmds.find(x => x.n === n); if (!C) return; const f = C.run; C.run = async (A, x) => { const B = A.refs.some(z => z.k === 'code') ? blockOf(A) : null; if (!B) return f(A, x); if (n === 'explain') { await A.race(GC.tools()); await A.say(GC.readCode(B.p.code, B.p.lang)); return; } A.blk = { k: 'code', p: B.p }; await GC.can.find(z => z.k === 'block').run(A); }; });
})();
