'use strict';
/* SAP Databricks: search and replace over all files of a Git folder (a pane on the left side of the editor) */
(() => {
  const { on, svg, btn, inp, box, ask, note } = DX; const OB = DX.ob; const FR = DX.fr; const WF = DX.wf; const NB = DX.nb; const FE = DX.fe; const GW = DX.git; const Q = DXGIT; const IO = DX.nbio;
  const MOST = { lines: 100, files: 500, hits: 5000 }; const BIG = 10 * 1024 * 1024; const num = n => n.toLocaleString('en-US'); const many = (n, w) => `${num(n)} ${w}${n === 1 ? '' : w === 'match' ? 'es' : 's'}`;
  // the Git folder of the open file, or of the space
  const root = (c, o) => { const w = c.ws; const f = o && WF.git(w, o); if (f) return f; const d = FR.folder(c) && OB.get(w, FR.folder(c)); return d ? d.git ? d : WF.git(w, d) : null; };
  // one search for each Git folder, until the page is closed. L: files with their matches { ln, s, e, t (the line) }
  const ALL = new Map(); const st = f => { let s = ALL.get(f.id); if (!s) ALL.set(f.id, s = { id: f.id, q: '', rep: '', inc: '', exc: '', more: false, filt: false, L: null, err: '', busy: '', need: '', cut: '', rev: 0, run: 0, back: -1 }); return s; };
  const count = s => (s.L || []).reduce((n, F) => n + F.m.length, 0);

  /* ---------- the pattern ---------- */
  const rx = s => {
    const t = s.rx ? s.q : s.q.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'); const i = s.cs ? '' : 'i'; const word = c => s.ww ? `(?<!${c})(?:${t})(?!${c})` : t;
    try { return new RegExp(word('[\\p{L}\\p{N}_]'), 'gu' + i); } catch (e) { return new RegExp(word('\\w'), 'g' + i); } };
  const globs = t => Q.ruleSet(t.split(',').map(x => x.trim().replace(/^\.\//, '')).filter(Boolean).join('\n'));
  // upper and lower case like in the match: hello, Hello, HELLO, also part by part in hello-world and hello_world
  const like = (m, r) => { for (const d of ['-', '_']) if (m.includes(d) && r.includes(d)) { const a = m.split(d); const b = r.split(d); if (a.length === b.length) return b.map((x, i) => like(a[i], x)).join(d); } const U = m.toUpperCase(); const l = m.toLowerCase(); return U === l || !r ? r : m === U ? r.toUpperCase() : m === l ? r.toLowerCase() : m[0] === U[0] && m[0] !== l[0] ? r[0].toUpperCase() + r.slice(1) : m[0] === l[0] && m[0] !== U[0] ? r[0].toLowerCase() + r.slice(1) : r; };
  const neu = (s, m) => s.pc ? like(m.t.slice(m.s, m.e), s.rep) : s.rep;

  /* ---------- searching ---------- */
  // the notebook or the file that gives the compute, if it has one
  const holder = (w, o) => !o ? null : o.t === 'notebook' ? o : o.t === 'file' && FE.runs(o) ? FE.st(w, o).g : null;
  const compute = async (c, s, o) => { const h = holder(c.ws, o); s.need = ''; if (!h) return true; if (NB.isWh(h)) s.need = 'wh'; else if (Number(DX.nbEnv.of(h).v) < 5) s.need = 'env'; else if (NB.rt(h).st !== 'on') { s.busy = 'com'; render(); await NB.connect(c.ws, h); } return !s.need; };
  const find = async (c, f, o) => {
    const w = c.ws; const s = st(f); const run = ++s.run; s.err = ''; const end = L => { s.L = L; s.busy = ''; s.rev++; render(); }; if (!s.q) { s.cut = ''; end(null); return; }
    let re; try { re = rx(s); } catch (e) { s.err = 'This is not a valid regular expression: ' + e.message.split(': ').pop(); end(null); return; }
    if (!await compute(c, s, o)) { end(null); return; } if (run !== s.run) return; s.busy = 'look'; render(); FE.flushAll(w);
    try {
      await GW.ready(w, f); const out = Q.rules(GW.open(w, f)); const I = globs(s.inc); const X = globs(s.exc); const L = []; let n = 0; let cut = '';
      const files = [...GW.files(w, f)].filter(([p]) => !Q.ignored(out, p) && (!I.length || Q.ignored(I, p)) && !(X.length && Q.ignored(X, p))).sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }));
      for (const [p, x] of files) {
        if (cut) break; if (x.t === 'file' && x.size > BIG) continue; if (x.t === 'file') await WF.load(x); if (run !== s.run) return;
        const t = WF.text(WF.content(w, x) || ''); if (!t) continue; const F = { id: x.id, p, m: [], cut: false, fold: false }; let lines = 0;
        for (const [ln, l0] of t.split('\n').entries()) {
          const l = l0.replace(/\r$/, ''); re.lastIndex = 0; let hit = false; let m;
          while (!cut && (m = re.exec(l))) { if (!m[0]) { re.lastIndex++; continue; } if (!hit && ++lines > MOST.lines) { F.cut = true; break; } hit = true; F.m.push({ ln, s: m.index, e: m.index + m[0].length, t: l }); if (++n >= MOST.hits) cut = 'hits'; }
          if (F.cut || cut) break; }
        if (F.m.length) { L.push(F); if (L.length >= MOST.files) cut = cut || 'files'; } }
      s.cut = cut || (L.some(F => F.cut) ? 'lines' : ''); end(L);
    } catch (e) { if (!e.why) console.error(e); s.err = e.message; end(null); } };
  let tm = 0; const soon = (c, f, o, ms = 350) => { clearTimeout(tm); tm = setTimeout(() => find(c, f, o), ms); };
  const past = () => { const P = DX.pref(); P.srch = P.srch || []; return P.srch; }; const keep = q => { if (!q || past()[0] === q) return; DX.pref().srch = [q, ...past().filter(x => x !== q)].slice(0, 20); save(); };

  /* ---------- opening a match ---------- */
  // where a line of a notebook file belongs: the number of the cell and the place in its text
  const spot = (o, p, L, ln, col) => {
    if (/\.ipynb$/i.test(p)) {
      let k = -1; let from = -1; for (let i = 0; i <= ln; i++) { const m = /^ *"source": \[(\])?/.exec(L[i]); if (m) { k++; from = m[1] ? -1 : i; } else if (from >= 0 && i > from && /^ *\],?$/.test(L[i])) from = -1; } if (k < 0) return null; const x = (o.cells || [])[k]; if (from < 0 || ln <= from) return x ? { k, from: -1 } : null;
      const raw = i => { const m = /^ *"(.*)",?$/.exec(L[i]); return m ? m[1] : ''; }; const plain = q => { for (let i = 0; i < 6; i++) try { return JSON.parse(`"${q.slice(0, q.length - i)}"`); } catch (e) { /* cut in an escape */ } return q; };
      let at = 0; for (let i = from + 1; i < ln; i++) at += plain(raw(i)).length; at += plain(raw(ln).slice(0, Math.max(0, col - L[ln].indexOf('"') - 1))).length; const body = L.slice(from + 1).findIndex(l => /^ *\],?$/.test(l)); let len = 0; for (let i = 0; i < body; i++) len += plain(raw(from + 1 + i)).length;
      return { k, from: at + (x ? Math.max(0, x.t.length - len) : 0) }; }
    const sep = /^(#|--) COMMAND ----------\s*$/; let k = 0; let a = 1; for (let i = 0; i <= ln; i++) if (sep.test(L[i])) { k++; a = i + 1; } if (!k) { const e = L.indexOf('# ///'); if (L[a] === '# /// script' && e > 0) a = e + 1; if (ln < a) return null; } while (a < ln && !L[a].trim()) a++; if (/^(#|--) DBTITLE /.test(L[a])) a++; if (ln < a) return { k, from: -1 };
    const cut = l => l.replace(/^(#|--) MAGIC ?/, ''); let at = 0; for (let i = a; i < ln; i++) at += cut(L[i]).length + 1; return { k, from: at + Math.max(0, col - (L[ln].length - cut(L[ln]).length)) }; };
  const wait = (f, n = 40) => { if (f() || n < 1) return; setTimeout(() => wait(f, n - 1), 80); };
  const mark = (key, a, b) => wait(() => { const v = DX.codeOf(key); if (!v || b > v.state.doc.length) return false; v.dispatch({ selection: { anchor: a, head: b } }); DX.codeSee(key, a); v.focus(); return true; });
  const show = (c, g, F, m) => { const w = c.ws; const o = OB.get(w, F.id); if (!o || o.del) { note('File not found', `${esc(F.p)} is not in the folder any more. Search again.`, 'warn'); return; } const L = WF.text(WF.content(w, o)).split('\n');
    FR.open(w, o.id, g, () => { const c2 = DX.ctx(); if (o.t === 'file') { const f = FE.st(w, o); if (FE.mode(o.n) === 'markdown') { f.edit = true; render(); } let at = m.s; for (let i = 0; i < m.ln; i++) at += L[i].length + 1; mark(NB.key(f.g, f.g.cells[0]), at, at + m.e - m.s); }
      else if (o.t === 'notebook') { const a = spot(o, F.p, L, m.ln, m.s); const x = a && o.cells[a.k]; if (x) { const b = a.from >= 0 ? spot(o, F.p, L, m.ln, m.e).from : -1; NB.goTo(c2, o, x.id, Math.max(0, a.from), Math.max(0, b)); if (b > 0) mark(NB.key(o, x), a.from, b); } }
      else if (o.t === 'query') { const a = spot({}, F.p, L, m.ln, m.s); if (a && a.k === 0 && a.from >= 0) mark('q-' + o.id, a.from, spot({}, F.p, L, m.ln, m.e).from); } }); };

  /* ---------- replacing ---------- */
  const json = t => { try { JSON.parse(t); return true; } catch (e) { return false; } };
  const write = (w, o, t) => { if (o.t === 'file') { WF.put(w, o, t); return true; } if (o.t === 'notebook') return IO.patch(w, o, t); return OB.kinds[o.t].fs.set(w, o, t) !== false; };
  // replaces the matches M of one file and gives the reason if it cannot
  const put = (w, s, F, M) => {
    const o = OB.get(w, F.id); if (!o || o.del) return 'new'; if (OB.lvl(w, o) < 3) return 'ro'; const t = WF.text(WF.content(w, o)); const L = t.split('\n'); if (F.m.some(m => (L[m.ln] ?? '').replace(/\r$/, '') !== m.t)) return 'new';
    const gone = new Set(M); const on1 = new Map(); F.m.forEach(m => on1.set(m.ln, [...(on1.get(m.ln) || []), m])); const move = [];
    on1.forEach((l, ln) => { if (!l.some(m => gone.has(m))) return; let d = 0; let x = L[ln]; [...l].sort((a, b) => a.s - b.s).forEach(m => { const a = m.s + d; const b = m.e + d; if (gone.has(m)) { const r = neu(s, m); x = x.slice(0, a) + r + x.slice(b); d += r.length - (m.e - m.s); } else move.push([m, a, b, ln]); }); L[ln] = x; });
    const text = L.join('\n'); if (/\.(ipynb|json)$/i.test(F.p) && o.t !== 'file' ? !json(text) : /\.ipynb$/i.test(F.p) && json(t) && !json(text)) return 'json'; if (!write(w, o, text)) return 'json'; const N = WF.text(WF.content(w, o)).split('\n');
    move.forEach(([m, a, b, ln]) => Object.assign(m, { s: a, e: b, t: (N[ln] || '').replace(/\r$/, '') })); F.m = F.m.filter(m => !gone.has(m)); return ''; };
  const replace = (c, f, todo) => { const w = c.ws; const s = st(f); const skip = { new: [], json: [], ro: [] }; let n = 0; let k = 0; FE.flushAll(w); saveOnce(() => { todo.forEach(([F, M]) => { const why = put(w, s, F, [...M]); if (why) skip[why].push(F.p); else { n += M.length; k++; } }); }); s.L = s.L.filter(F => F.m.length); s.rev++; save(); render(); const l = P => P.map(x => `<li>${esc(x)}</li>`).join('');
    if (n > 1) note('Replaced', `${many(n, 'match')} in ${many(k, 'file')}`); if (skip.new.length) note(skip.new.length > 1 ? 'Files skipped' : 'File skipped', `${skip.new.length > 1 ? 'These files' : 'This file'} changed after the search, so nothing was replaced there. Search again.<ul>${l(skip.new)}</ul>`, 'warn'); if (skip.json.length) note('Notebook skipped', `The text would break the format of the file.<ul>${l(skip.json)}</ul>`, 'warn'); if (skip.ro.length) note('No permission', `You need the permission Can Edit for:<ul>${l(skip.ro)}</ul>`, 'warn'); };
  const all = (c, f) => { const s = st(f); const n = count(s); ask('Replace all', `${n === 1 ? 'One match' : many(n, 'match')} in ${s.L.length === 1 ? 'one file' : many(s.L.length, 'file')} will be replaced ${s.rep ? `with <b class="i mono">${esc(s.rep)}</b>` : 'with nothing, so the text goes away'}.${s.cut ? ' Matches that are not in the list stay as they are.' : ''}`, 'Replace all', () => { keep(s.q); replace(c, f, s.L.map(F => [F, F.m])); }); };

  /* ---------- the list of matches. It draws itself, because it can have thousands of rows ---------- */
  const FIRST = 300; const rowText = (s, m, rep, fit) => { const t = m.t; const t0 = Math.min(t.length - t.trimStart().length, m.s); const a = m.e - t0 > fit ? Math.max(t0, m.s - Math.max(4, Math.min(24, fit - (m.e - m.s) - 6))) : t0; const old = esc(t.slice(m.s, m.e)); return `${a > t0 ? '…' : ''}${esc(t.slice(a, m.s))}${rep ? `<del>${old}</del>${s.rep ? `<ins>${esc(neu(s, m))}</ins>` : ''}` : `<mark>${old}</mark>`}${esc(t.slice(m.e, m.e + 200))}`; };
  const draw = (el, s, rw) => { const fit = Math.max(12, Math.floor((el.clientWidth - 90) / 7.3)); const key = [s.rev, s.more, s.more && s.rep, s.pc, rw, fit].join('|'); if (el._fg === key) return; el._fg = key; const rep = s.more && rw; const act = (a, icon, tip) => `<button type="button" data-a="${a}" data-tip="${tip}" aria-label="${tip}">${svg(icon, 15)}</button>`; let n = 0;
    el.innerHTML = (s.L || []).map((F, i) => { if (n > (s.top || FIRST)) return ''; const name = F.p.split('/').pop(); const dir = F.p.slice(0, -name.length - 1); n++;
      const rows = F.fold ? '' : F.m.map((m, j) => { if (++n > (s.top || FIRST)) return ''; return `<div class="fgm" role="button" tabindex="0" data-f="${i}" data-m="${j}"><span class="fgx">${m.ln + 1}</span><code>${rowText(s, m, rep, fit)}</code><span class="fga">${rep ? act('rep', 'replace', 'Replace') : ''}${act('x', 'x', 'Dismiss')}</span></div>`; }).join('') + (F.cut ? `<div class="fgc">Only the first ${MOST.lines} lines of this file</div>` : '');
      return `<div class="fgf" role="button" tabindex="0" data-f="${i}" aria-expanded="${!F.fold}">${svg(F.fold ? 'chevron-right' : 'chevron-down', 14)}<b>${esc(name)}</b><span class="fgd" title="${esc(F.p)}">${esc(dir)}</span><span class="fgn">${many(F.m.length, 'match')}</span><span class="fga">${rep ? act('rep', 'replace-all', 'Replace all in this file') : ''}${act('x', 'x', 'Dismiss')}</span></div>${rows}`; }).join('') + (n > (s.top || FIRST) ? '<button type="button" class="fgt" data-a="top">Show more</button>' : ''); };
  const list = (c, g, f, rw) => { const s = st(f); const hit = (e, act) => { const r = e.target.closest('[data-f]'); if (e.target.closest('[data-a=top]')) { s.top = (s.top || FIRST) * 3; s.rev++; render(); return; } if (!r) return; const F = s.L[r.dataset.f]; const m = r.dataset.m === undefined ? null : F.m[r.dataset.m];
      if (act === 'x') { if (m) F.m = F.m.filter(x => x !== m); if (!m || !F.m.length) s.L = s.L.filter(x => x !== F); s.rev++; render(); } else if (act === 'rep') { keep(s.q); replace(DX.ctx(), f, [[F, m ? [m] : F.m]]); } else if (m) { keep(s.q); show(DX.ctx(), g, F, m); } else { F.fold = !F.fold; s.rev++; render(); } };
    return DX.host('fg-' + s.id, el => { el.onclick = e => hit(e, (e.target.closest('[data-a]') || { dataset: {} }).dataset.a); el.onkeydown = e => { const L = [...el.querySelectorAll('[data-f]')]; const i = L.indexOf(e.target); if (i < 0) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hit(e); } else if (e.key === 'Delete') { hit(e, 'x'); setTimeout(() => { const M = el.querySelectorAll('[data-f]'); if (M.length) M[Math.min(i, M.length - 1)].focus(); }, 30); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const x = L[i + (e.key === 'ArrowDown' ? 1 : -1)]; if (x) x.focus(); } }; el._fg = ''; draw(el, s, rw); }, { cls: 'fgl', keep: 'fg-' + s.id, upd: el => draw(el, s, rw) }); };

  /* ---------- the pane ---------- */
  const says = (c, f, o) => { const s = st(f); const h = holder(c.ws, o); if (s.err) return `<p class="fgs bad" role="alert">${esc(s.err)}</p>`; if (s.need === 'wh') return box('info', 'SQL warehouses cannot search over files. Use serverless compute for this file.', { act: btn('Connect to Serverless', () => { NB.attach(c.ws, h, 'serverless'); find(c, f, o); }, { sm: 1, id: 'fgCom' }) }); if (s.need === 'env') return box('info', 'The search needs the environment version 5 or later.', { act: btn('Open Environment', () => FR.panel(c.ws, 'env'), { sm: 1, id: 'fgEnv' }) });
    if (s.busy) return `<p class="fgs">${s.busy === 'com' ? 'Connecting to serverless compute…' : 'Searching…'}</p>`; if (!s.L) return `<p class="fgs">Search in all files of the Git folder <b>${esc(f.n)}</b>.</p>`; const n = count(s); if (!n) return `<p class="fgs">No results${s.inc || s.exc ? '. Check the file filters.' : ''}</p>`;
    return `<p class="fgs" aria-live="polite">${many(n, 'match')} in ${many(s.L.length, 'file')}</p>${s.cut ? `<p class="fgs cut">${svg('triangle-alert', 14)} ${{ hits: `The search stopped at ${num(MOST.hits)} matches.`, files: `The search stopped at ${MOST.files} files.`, lines: `Some files show only their first ${MOST.lines} lines.` }[s.cut]} Refine the search or use the file filters.</p>` : ''}`; };
  const pane = (c, g, o, x) => { const f = root(c, o); const s = st(f); const rw = OB.lvl(c.ws, f) >= 3; const go1 = ms => soon(c, f, o, ms); const n = count(s);
    const tg = (k, l, tip) => `<button type="button" class="nbfk ${s[k] ? 'on' : ''}" aria-pressed="${!!s[k]}" aria-label="${tip}" data-tip="${tip}" id="fgT-${k}" ${on.click(() => { s[k] = !s[k]; s.rev++; render(); if (k !== 'pc') go1(0); })}>${l}</button>`;
    const keys = on.key((el, e) => { const P = past(); if (e.key === 'Enter') { e.preventDefault(); keep(s.q); s.back = -1; go1(0); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const i = s.back + (e.key === 'ArrowUp' ? 1 : -1); if (i < -1 || i >= P.length) return; if (s.back < 0) s.typed = s.q; s.back = i; s.q = i < 0 ? s.typed || '' : P[i]; el.value = s.q; go1(200); render(); } });
    const run = on.key((el, e) => { if (e.key === 'Enter') { e.preventDefault(); go1(0); } });
    return `<header><b>Search</b><span class="grow"></span>${x}</header><div class="fgp">${btn('', () => { s.more = !s.more; render(); if (s.more) setTimeout(() => { const e = $('#fgR'); if (e) e.focus(); }, 20); }, { icon: s.more ? 'chevron-down' : 'chevron-right', k: 'ghost', sm: 1, tip: rw ? 'Toggle replace' : 'You need the permission Can Edit to replace text', id: 'fgMore', dis: !rw })}<div class="fgi">
      <div class="fgr">${inp({ v: s.q, ph: 'Search', al: 'Search', on: v => { s.q = v; s.back = -1; go1(); }, id: 'fgQ', w: '100%', err: !!s.err, a: keys, end: `${tg('cs', 'Aa', 'Match case')}${tg('ww', '<u>ab</u>', 'Match whole word')}${tg('rx', '.*', 'Use regular expression')}` })}${btn('', () => { s.filt = !s.filt; render(); }, { icon: 'filter', k: 'ghost', sm: 1, on: s.filt || !!(s.inc || s.exc), tip: s.filt ? 'Hide file filters' : 'Show file filters', id: 'fgFil' })}</div>
      ${s.more && rw ? `<div class="fgr">${inp({ v: s.rep, ph: 'Replace', al: 'Replace', on: v => { s.rep = v; render(); }, id: 'fgR', w: '100%', a: run, end: tg('pc', 'AB', 'Preserve case') })}${btn('', () => all(c, f), { icon: 'replace-all', k: 'ghost', sm: 1, tip: 'Replace all', id: 'fgAll', dis: !n || !!s.busy })}</div>` : ''}
      ${s.filt ? `<label class="fgw">files to include${inp({ v: s.inc, ph: '*.py, src/**', al: 'files to include', on: v => { s.inc = v; go1(); }, id: 'fgInc', w: '100%', a: run })}</label><label class="fgw">files to exclude${inp({ v: s.exc, ph: '*.ipynb', al: 'files to exclude', on: v => { s.exc = v; go1(); }, id: 'fgExc', w: '100%', a: run })}</label>` : ''}</div></div>${says(c, f, o)}${s.L && s.L.length && !s.need ? list(c, g, f, rw) : ''}`; };
  FR.left.push({ k: 'srch', icon: 'search', tip: 'Search', when: (c, g, o) => g !== 'sql' && !!root(c, o), html: pane });
  DX.grep = { state: st, find };
})();
