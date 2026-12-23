/* MLflow in the notebook: the pane "MLflow experiments" with the runs of the experiment that the notebook logs to, and the line about new runs under a cell.
   A notebook has mlx = <id of the experiment that it used last>. The line is a result { k: 'runs', l: [[experiment, run, name], …] }. */
'use strict';
(() => {
  const { on, btn, link, svg, menu, copyB, empty, ts, spin } = DX; const { ob: OB, nb: NB, ml: ML } = DX; const U = ML.ui;
  const num = v => (typeof v !== 'number' ? String(v) : Number.isInteger(v) ? String(v) : String(+v.toPrecision(4))); const LINES = 100;

  /* ---------- the pane ---------- */
  const P = new Map(); const look = id => { let v = P.get(id); if (!v) P.set(id, v = { by: '', dir: -1, open: new Set() }); return v; };
  const expOf = (w, o) => { const e = o.mlx && ML.exp(w, o.mlx); return e && !e.del ? e : ML.ofNb(w, o.id); };
  // one line with the parameters or metrics; the plus shows all of them
  const facts = (v, r, k, L, what) => { if (!L.length) return ''; const id = `${r.id}:${k}`; const all = v.open.has(id); return `<div class="nvml ${k} ${all ? 'all' : ''}" data-k="${k}"><button type="button" aria-expanded="${all}" aria-label="${all ? 'Hide' : 'Show all'} ${what}" data-tip="${all ? 'Hide' : 'Show all'} ${what}" ${on.click(() => { if (all) v.open.delete(id); else v.open.add(id); render(); })}>${svg(all ? 'square-minus' : 'square-plus', 13)}</button>${all ? `<dl>${L.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>` : `<span>${esc(L.map(([a, b]) => `${a}: ${b}`).join(', '))}</span>`}</div>`; };
  const one = (w, b, v, r) => {
    const src = U.source(w, r); const M = r.mo.map(x => b.mods.get(x.id)).filter(Boolean); const R = ML.regs(w, x => x.run === r.id);
    return `<div class="nvmr" data-k="${r.id}"><div class="nvmh">${r.tags['mlflow.parentRunId'] ? svg('corner-down-right', 13) : ''}${link(esc(r.n), U.runHref(w, r))}<span class="grow"></span>${src && src.ver && src.h ? `<a class="nvmv" href="${esc(src.h)}" data-tip="Open the notebook as it was at this run" aria-label="Open the notebook as it was at this run">${svg('file-clock', 15)}</a>` : ''}</div>
      <small>${r.st === 'RUNNING' ? spin(12) + ' ' : r.st === 'FAILED' || r.st === 'KILLED' ? svg('circle-x', 13, 'bad') + ' ' : ''}${esc(ts(r.at))}</small>${facts(v, r, 'p', Object.entries(r.prm), 'parameters')}${facts(v, r, 'm', Object.entries(r.met).map(([k, m]) => [k, num(m.v)]), 'metrics')}${M.length || R.length ? `<div class="nvmm"><b>Models</b>${M.map(m => link(`${svg('models', 14)}<span>${esc(m.n)}</span>`, U.modHref(w, m))).join('')}${R.map(x => link(`${svg('circle-check', 14)}<span>${esc(x.p.join('.'))} v${x.v.v}</span>`, U.verHref(w, x.p, x.v.v))).join('')}</div>` : ''}</div>`;
  };
  const START = 'import mlflow\n\nwith mlflow.start_run():\n    mlflow.log_param("alpha", 0.5)\n    mlflow.log_metric("rmse", 0.78)';
  const pane = (c, o) => {
    const w = c.ws; const e = expOf(w, o); if (!e) return `<div class="nvm">${empty('flask-conical', 'No runs yet', 'The runs that this notebook logs with MLflow appear here.')}<div class="nvms"><b>Example</b><pre>${DX.hl(START, 'python')}</pre>${copyB(START, 'The code', { tip: 'Copy the code', id: 'nvmC' })}</div></div>`;
    if (!ML.lvl(w, e)) return `<div class="nvm">${empty('lock', 'You cannot see this experiment', 'You need the permission Can Read on the experiment.')}</div>`; const b = ML.see(e.id); if (!b) return `<div class="dwait">${spin(20)}</div>`;
    const v = look(e.id); const L = [...b.runs.values()].filter(r => !r.del); const mk = [...new Set(L.flatMap(r => Object.keys(r.met)))].filter(k => !k.startsWith('system/')).sort(); if (v.by && !mk.includes(v.by)) v.by = '';
    const val = r => (v.by ? (r.met[v.by] || {}).v : r.at); L.sort((x, y) => { const p = val(x); const q = val(y); if (p === undefined || q === undefined) return (p === undefined) - (q === undefined); return (p - q) * v.dir || y.at - x.at; });
    return `<div class="nvm"><div class="nvmx"><span title="${esc(e.n)}">${esc(e.o.n)}</span>${copyB(e.n, 'The path', { tip: 'Copy full path', sm: 1, id: 'nvmP' })}</div>
      <div class="nvmt"><b>Experiment Runs</b><span class="grow"></span><button type="button" class="dl" id="nvmBy" data-tip="Sort by" ${on.click(el => menu(el, [{ l: 'Date', on: !v.by, fn: () => { v.by = ''; v.dir = -1; render(); } }, ...(mk.length ? [{ h: 'Metrics' }, ...mk.map(k => ({ l: k, on: v.by === k, fn: () => { v.by = k; render(); } }))] : [])], { align: 'right' }))}>${v.by ? esc(v.by) : 'Date'}</button>${btn('', () => { v.dir = -v.dir; render(); }, { icon: v.dir < 0 ? 'arrow-down' : 'arrow-up', k: 'ghost', sm: 1, tip: v.dir < 0 ? 'Descending' : 'Ascending', id: 'nvmDir' })}${btn('', el => { el.classList.add('turn'); setTimeout(() => { el.classList.remove('turn'); render(); }, 500); }, { icon: 'refresh-cw', k: 'ghost', sm: 1, tip: 'Refresh', id: 'nvmRef' })}<a class="nvmv" id="nvmX" href="${esc(U.expHref(w, e.id))}" data-tip="Open the experiment" aria-label="Open the experiment">${svg('external-link', 15)}</a></div>
      ${L.slice(0, LINES).map(r => one(w, b, v, r)).join('')}<p class="nvme">${L.length ? `Showing ${plural(Math.min(L.length, LINES), 'run')}, for more information go to ` : 'This experiment has no runs. Go to '}${link('Experiment UI', U.expHref(w, e.id))}</p></div>`;
  };
  DX.nbExp = (c, o) => ({ k: 'mlflow', icon: 'flask-conical', tip: 'MLflow experiments', html: () => pane(c, o) });

  /* ---------- new runs ---------- */
  // a Python session made a run: X is the cell that is running, o its notebook
  NB.newRun = (w, o, X, info) => {
    const base = OB.get(w, o.ghost || o.id); if (base && base.t === 'notebook' && base.mlx !== info.experiment_id) { base.mlx = String(info.experiment_id); save(); }
    if (!X) return; const it = [String(info.experiment_id), info.run_id, info.run_name]; const y = X.out.find(z => z.k === 'runs'); if (y) y.l.push(it); else { let i = 0; while (X.out[i] && /^(perf|df)$/.test(X.out[i].k)) i++; X.out.splice(i, 0, { k: 'runs', l: [it] }); } NB.say();
  };
  NB.outK.runs = (c, o, x, y, j) => { const r = NB.rt(o); const k = `${x.id}-${j}`; const S = r.mo || (r.mo = new Set()); const w = c.ws; const E = [...new Set(y.l.map(z => z[0]))]; return `<div class="nbpf"><button type="button" class="nbpb" id="nbRuns-${x.id}" aria-expanded="${S.has(k)}" ${on.click(() => { if (S.has(k)) S.delete(k); else S.add(k); render(); })}>${svg(S.has(k) ? 'chevron-down' : 'chevron-right', 14)}<span>(${y.l.length}) MLflow ${y.l.length === 1 ? 'run' : 'runs'}</span></button>${S.has(k) ? `<div class="nvml1"><p>Logged ${plural(y.l.length, 'run')} to ${E.map(id => { const e = ML.exp(w, id); return e && !e.del ? `the experiment ${link(esc(e.o.n), U.expHref(w, id))}` : 'an experiment that does not exist any more'; }).join(' and ')} in MLflow.</p><ul>${y.l.slice(0, 50).map(([e, id, n]) => `<li>${link(esc(n), U.runHref(w, { e, id }))}</li>`).join('')}</ul></div>` : ''}</div>`; };
})();
