/* The system tables of MLflow: system.mlflow with the experiments, their runs and the values of their metrics.
   Runs are in the storage of the browser. A statement that needs runs which are not loaded yet stops with an error that has .need; the page then loads them
   and starts the statement again (DX.withData in js/dbx-run.js). */
'use strict';
(() => {
  const ML = DX.ml; const wait = f => Object.assign(new Error('The rows are being loaded.'), { need: 'py', py: f });
  // [workspace, experiment, its runs and models] of all workspaces of the account
  const all = a => { const L = a.ws.flatMap(w => ML.exps(w, { all: true }).map(e => [w, e])); const no = L.filter(([, e]) => !ML.box(e.id)); if (no.length) throw wait(() => Promise.all(no.map(([, e]) => ML.open(e.id)))); return L.map(([w, e]) => [w, e, ML.box(e.id)]); };
  const iso = v => v ? +new Date(v) : null; const map = o => new Map(Object.entries(o || {}).map(([k, v]) => [k, String(v)])); const upd = r => Math.max(r.at || 0, r.end || 0, r.del || 0, ...Object.values(r.met).map(m => m.t || 0));
  DX.sys['mlflow.experiments_latest'] = (a, cols) => DX.sysRows(cols, a.ws.flatMap(w => ML.exps(w, { all: true }).map(e => ({ account_id: a.id, workspace_id: w.id, experiment_id: e.id, name: e.n, create_time: iso(e.x.at || (e.o || {}).at), update_time: iso(e.x.upd || e.x.at || (e.o || {}).upd), delete_time: iso(e.x.del || (e.o.del && e.o.del.at)) }))));
  DX.sys['mlflow.runs_latest'] = (a, cols) => DX.sysRows(cols, all(a).flatMap(([w, e, b]) => [...b.runs.values()].map(r => ({
    account_id: a.id, workspace_id: w.id, run_id: r.id, experiment_id: e.id, run_name: r.n, created_by: r.by, status: r.st, start_time: r.at, end_time: r.end || null, update_time: upd(r), delete_time: r.del || null, params: map(r.prm), tags: map(r.tags),
    aggregated_metrics: Object.entries(r.met).map(([k, m]) => ({ metric_name: k, latest_value: m.v, max_value: m.mx ?? m.v, min_value: m.mn ?? m.v })) }))));
  // the histories of all runs, kept for the statement that asked for them
  let H = null; const histories = a => { if (H && Date.now() - H.at < 5000) return H.m; throw wait(async () => { const m = new Map(); for (const [, , b] of all(a)) for (const r of b.runs.values()) if (Object.keys(r.met).length) m.set(r.id, await ML.hist(r)); H = { at: Date.now(), m }; }); };
  DX.sys['mlflow.run_metrics_history'] = (a, cols) => { const L = all(a); const M = histories(a); return DX.sysRows(cols, L.flatMap(([w, e, b]) => [...b.runs.values()].flatMap(r => Object.entries(M.get(r.id) || {}).flatMap(([k, P]) => P.map(([s, v, t], i) => ({ account_id: a.id, workspace_id: w.id, experiment_id: e.id, run_id: r.id, metric_name: k, metric_step: s, metric_value: v, metric_time: t, insert_time: t, record_id: btoa(DX.hex(16, DX.rng(r.id + k + i))).slice(0, 22) + '==' })))))); };
})();
