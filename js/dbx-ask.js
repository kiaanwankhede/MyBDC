'use strict';
/* SAP Databricks: questions about the sample data of a table (tab Sample Data of the table page).
   The engine that turns the question into SQL is js/dbx-nl.js. DX.nl.desc(ws, path) gives the table
   in the form that DXNL needs (columns, comments, keys and up to 1000 rows the user may see). */
(() => {
  const { on, svg, btn, menu, box, spin, note } = DX;
  // a table for DXNL: columns, comments, keys and up to 1000 rows. Columns with a mask give no values
  const DC = new Map();
  const desc = (w, p) => DX.withData(() => {
    const u = DX.uc(w); const t = u.get('TABLE', p); if (!t) throw new Error(`The table ${p.join('.')} does not exist.`); const far = []; const k = `${w.key}|${p.join('.')}`; const rev = `${t.upd || ''}|${t.cols.length}|${t.hist ? t.hist.length : 0}|${t.gen || ''}|${u.uc.rev || 0}`; const c = DC.get(k); if (c && c.rev === rev) return c.T;
    let rows = []; if (u.has('SELECT', 'TABLE', p) && t.type !== 'VIEW') { rows = u.rowsOf(t).rows; t.cols.forEach((x, i) => { const top = /^date$/i.test(x.t) ? 106751 : /^timestamp/i.test(x.t) ? 9223372036854 : 0; if (top && rows.some(r => r[i] !== null && Math.abs(r[i]) > top)) far.push(x.n); }); rows = rows.slice(0, 1000); const pol = u.policies(t, p); const m = t.cols.map((x, i) => x.mask || pol.masks[x.n] || pol.masks[x.n.toLowerCase()] ? i : -1).filter(i => i >= 0); if (t.rf || pol.filters.length || pol.err.length) rows = []; else if (m.length) rows = rows.map(r => r.map((v, i) => m.includes(i) ? null : v)); }
    const T = DXNL.table({ p, cols: t.cols, rows, pk: t.pk && t.pk.cols, fks: t.fks, cmt: t.cmt }); T.cols.forEach(x => { if (!x.x && far.includes(x.n)) x.far = true; /* dates that pandas cannot hold, such as 9999-12-31 */ }); DC.set(k, { rev, T }); if (DC.size > 120) DC.delete(DC.keys().next().value); return T;
  });
  const mdText = s => DX.md(s.replace(/\n- /, '\n\n- '), { breaks: true });
  DX.nl = { desc, md: mdText, clear: () => DC.clear() };

  // the note for amounts in several currencies: a sum over them has no meaning
  const mix = P => P.mix ? `The amounts are in different currencies. Add \`${P.mix.n}\` to the question ("by ${P.mix.ph}") or ask for one currency.` : '';
  DX.nl.notes = P => [...P.notes, mix(P), P.miss.length ? `I did not find anything in the table for ${P.miss.slice(0, 3).map(w => `"${w}"`).join(', ')}.` : ''].filter(Boolean);

  /* ---------- questions about the sample data of a table ---------- */
  const lost = T => `I cannot answer this with the columns of the table. Ask about ${T.cols.filter(c => !c.x).slice(0, 5).map(c => `\`${c.n}\``).join(', ')}${T.cols.length > 5 ? ' or another column' : ''}.`;
  const run = (c, a) => { const wh = DX.wh.def(c.ws); if (!wh) { a.st = 'err'; a.err = 'You cannot use a SQL warehouse in this workspace.'; render(); return; } a.st = 'run'; const t0 = Date.now(); a.job = DX.query({ ws: c.ws, wh: wh.id, ses: DX.ses(c.ws, 'sample', { src: { k: 'UI', n: '', id: '' } }), sql: a.sql, cli: 'Catalog Explorer', src: { k: 'GENIE', n: 'Sample Data Explorer', id: '' } }); render(); a.job.p.then(r => { if (r.canceled) { a.st = 'sql'; render(); return; } a.st = r.err ? 'err' : 'done'; a.err = r.err ? r.err.m : ''; a.r = r.r; a.ms = Date.now() - t0; a.at = Date.now(); a.rev = DX.num(9); if (!r.err && a.P) a.text = DXNL.say(a.P, r.r); render(); }); };
  const ask = (c, p, s, q) => {
    q = q.trim(); if (!q) return; const a = { id: DX.num(8), q, st: 'think' }; s.a = [...(s.a || []), a].slice(-10); s.q = ''; render();
    const t0 = Date.now(); desc(c.ws, p).then(T => { setTimeout(() => {
      const auto = DX.pref().sdAuto; const sq = /^\s*(select|with)\b[\s\S]+\bfrom\b/i.test(q) ? q : ''; const m = sq ? '' : DXNL.meta(q, T);
      if (m) { a.st = 'text'; a.text = m; } else { const P = sq ? null : DXNL.plan(q, T); if (P && !P.known) { a.st = 'text'; a.text = lost(T); a.sug = DXNL.suggest(T).slice(0, 3); } else { a.P = P; a.sql = sq || DXNL.sql(P); a.notes = P ? DX.nl.notes(P) : []; a.st = 'sql'; if (auto === undefined) a.first = true; if (auto) { run(c, a); return; } } } render();
    }, Math.max(0, 900 - (Date.now() - t0))); }).catch(e => { a.st = 'err'; a.err = e.message; render(); });
  };
  const setAuto = v => { DX.pref().sdAuto = v; save(); };
  const answer = (c, p, s, a) => `<div class="dsda" data-k="sda-${a.id}"><div class="dsdq">${DX.av ? DX.av(S.me.email, 20) : ''}<b>${esc(a.q)}</b></div>
    ${a.st === 'think' ? `<p class="dwork">${spin(16)} Looking at the columns and the sample rows...</p>` : `${a.text ? `<div class="dmd">${mdText(a.text)}</div>` : a.st === 'sql' ? '<p>This query answers the question:</p>' : ''}${a.sug ? `<div class="dsdc">${a.sug.map(x => btn(esc(x), () => ask(c, p, s, x), { icon: 'sparkles', sm: 1 })).join('')}</div>` : ''}
    ${a.sql ? `<details class="dsds" ${a.st === 'done' && !a.open ? '' : 'open'}><summary ${on.click(() => { a.open = !(a.st === 'done' && !a.open ? false : true); })}>${svg('chevron-right', 14)} SQL</summary><div class="dcodew"><pre class="dcodeb">${DX.hl(a.sql, 'sql')}</pre>${DX.copyB(a.sql, 'Query', { sm: 1 })}</div></details>` : ''}
    ${(a.notes || []).length ? `<ul class="dsdn">${a.notes.map(n => `<li>${mdText(n).replace(/^<p>|<\/p>$/g, '')}</li>`).join('')}</ul>` : ''}
    ${a.first && a.st === 'sql' ? box('info', 'You can change this later in the menu next to the question.', { title: 'Run the queries of Sample Data Explorer automatically?', act: `<span class="drow">${btn('Yes', () => { setAuto(true); a.first = false; run(c, a); }, { k: 'primary', sm: 1, id: 'sdYes' })}${btn('No, run manually', () => { setAuto(false); a.first = false; render(); }, { sm: 1, id: 'sdNo' })}</span>` })
      : a.st === 'sql' ? `<div class="dbar">${btn('Run query', () => run(c, a), { icon: 'play', k: 'primary', sm: 1, id: 'sdRun' })}${DX.sqlOpen ? btn('Open in Editor', () => DX.sqlOpen(a.sql, { name: a.q }), { icon: 'square-pen', sm: 1 }) : ''}</div>` : ''}
    ${a.st === 'run' ? `<p class="dwork">${spin(16)} Running the query... ${btn('Stop', () => a.job.cancel(), { sm: 1 })}</p>` : ''}${a.st === 'err' ? box('error', esc(a.err)) : ''}
    ${a.st === 'done' ? `${DX.grid('sda-' + a.id, { rev: a.rev, cols: a.r.cols, rows: a.r.rows, h: Math.min(300, 72 + a.r.rows.length * 27), foot: { ms: a.ms, at: a.at }, file: p[2] + '_answer' })}${DX.sqlOpen ? `<div class="dbar">${btn('Open in Editor', () => DX.sqlOpen(a.sql, { name: a.q }), { icon: 'square-pen', sm: 1 })}</div>` : ''}` : ''}`}</div>`;
  DX.sampleAsk = (c, p, t, s) => { if (!DX.preview(c.ws, 'askData')) return '';
    if (!s.sug) { s.sug = []; desc(c.ws, p).then(T => { s.sug = DXNL.suggest(T); render(); }).catch(() => {}); } const auto = DX.pref().sdAuto;
    return `<div class="dsdb"><div class="dsdi"><input type="text" value="${esc(s.q || '')}" placeholder="Ask your question about the sample data..." aria-label="Question about the sample data" id="sdAsk" data-key="sdAsk" ${on.input(el => { s.q = el.value; })} ${on.enter(el => ask(c, p, s, el.value))}><span class="dtag t-violet">New</span>${btn('Ask', () => ask(c, p, s, s.q || ''), { icon: 'play', sm: 1, id: 'sdGo' })}</div>${btn('', el => menu(el, [{ l: 'Auto-run queries', on: auto === true, fn: () => { setAuto(true); render(); } }, { l: 'Run manually', on: auto !== true, fn: () => { setAuto(false); render(); } }], { align: 'right' }), { icon: 'ellipsis-vertical', k: 'ghost', tip: 'How queries run', id: 'sdHow' })}${btn('Reset', () => { (s.a || []).forEach(a => a.job && a.job.cancel()); s.a = []; s.q = ''; render(); }, { icon: 'rotate-cw', k: 'link', id: 'sdReset' })}</div>
      ${s.sug.length ? `<div class="dsdc" id="sdSug">${s.sug.map(x => btn(esc(x), () => ask(c, p, s, x), { icon: 'sparkles', sm: 1 })).join('')}</div>` : ''}
      ${(s.a || []).length ? `<section class="dsdx"><header>${svg('sparkles', 16, 'dspark')} Sample Data Explorer</header>${s.a.map(a => answer(c, p, s, a)).join('')}</section>` : ''}`;
  };
})();
