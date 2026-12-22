/* Queries and alerts as files: <name>.dbquery.ipynb and <name>.dbalert.json. Git folders keep them in this form, and an import makes objects out of them.
   DX.ob.kinds[kind].fs = { ext, read(w, o) -> text, set(w, o, text) -> false when the text is no such file, make(w, { p, n, text }) -> object or null } */
'use strict';
(() => {
  const OB = DX.ob; const QE = DX.qe; const AL = DX.al; const PM = DX.prm; const IO = DX.nbio; const SC = DX.sched; const NB2 = 'application/vnd.databricks.v1+notebook'; const CELL = 'application/vnd.databricks.v1+cell';
  const read = t => { try { const j = JSON.parse(t); return j && typeof j === 'object' ? j : null; } catch (e) { return null; } };
  const fresh = q => { DX.store.del('q:' + q.id); Object.assign(QE.rt(q), { list: null, err: null, i: 0, tab: 'table', asked: true, ver: null }); q.cm = []; q.last = undefined; };
  const make = (kind, mk) => (w, { p, n, text }) => { const j = read(text); if (!j) return null; const o = mk(w, { p, n }); if (OB.kinds[kind].fs.set(w, o, text)) return o; OB.kill(w, o); return null; };

  /* ---------- a query is a notebook with one SQL cell ---------- */
  OB.kinds.query.fs = {
    ext: '.dbquery.ipynb',
    read: (w, q) => JSON.stringify({
      cells: [{ cell_type: 'code', execution_count: 0, metadata: { [CELL]: { cellMetadata: {}, inputWidgets: {}, nuid: q.nu || q.id, showTitle: false, tableResultSettingsMap: {}, title: '' } }, outputs: IO.vizOut(q.viz), source: IO.lines(q.sql || '') }],
      metadata: { [NB2]: { computePreferences: null, dashboards: [], environmentMetadata: null, inputWidgetPreferences: null, language: 'sql', notebookMetadata: { ...(q.d ? { description: q.d } : {}), sqlQueryOptions: { applyAutoLimit: !!q.lim, catalog: q.cat || '', schema: q.sch || '' } }, notebookName: `${q.n}.dbquery.ipynb`, widgets: IO.widgets(q) }, language_info: { name: 'sql' } },
      nbformat: 4, nbformat_minor: 0,
    }, null, 1) + '\n',
    set: (w, q, text) => {
      const j = read(text); if (!j || !Array.isArray(j.cells)) return false; const M = (j.metadata || {})[NB2] || {}; const N = M.notebookMetadata || {}; const X = N.sqlQueryOptions || {}; const L = j.cells.filter(c => c.cell_type === 'code'); const x = ((L[0] || {}).metadata || {})[CELL] || {}; const sql = L.map(c => IO.join(c.source).replace(/\r\n?/g, '\n')).join('\n;\n');
      Object.assign(q, { sql, lim: X.applyAutoLimit !== false, cat: X.catalog || q.cat, sch: X.schema || q.sch, d: N.description || '', viz: IO.vizIn(L.flatMap(c => c.outputs || [])), prm: IO.fromWidgets(M.widgets), grid: undefined }); if (x.nuid && x.nuid !== q.id) q.nu = String(x.nuid); else delete q.nu;
      PM.sync(q); q.saved = { sql, at: now(), by: DX.me(w) }; q.vers = []; fresh(q); OB.touch(w, q); return true; },
    make: make('query', (w, x) => QE.make(w, x)),
  };

  /* ---------- an alert ---------- */
  const { AGA, OP } = AL.names; const inv = (M, v, no) => Object.keys(M).find(k => M[k] === v) || no; const UNIT = [['day', 86400], ['hour', 3600], ['minute', 60]];
  const wait = N => N.rep === 'once' ? 0 : N.rep === 'each' ? 1 : Math.max(1, +N.n || 1) * UNIT.find(u => u[0] === N.unit)[1]; const back = s => { if (!s) return { rep: 'once', n: 1, unit: 'hour' }; const u = UNIT.find(x => s % x[1] === 0); return u ? { rep: 'every', n: s / u[1], unit: u[0] } : { rep: 'each', n: 1, unit: 'hour' }; };
  const val = v => { const s = String(v ?? '').trim(); return s !== '' && Number.isFinite(Number(s)) ? { double_value: Number(s) } : { string_value: s }; };
  OB.kinds.alert.fs = {
    ext: '.dbalert.json',
    read: (w, a) => { const d = a.saved || a; const C = d.cond; const N = d.nt; const src = (agg, name) => ({ aggregation: AGA[agg], display: name, name }); const own = N.tpl === 'custom'; return JSON.stringify({
      ...(own && N.subj ? { custom_summary: N.subj } : {}), ...(own && N.body ? { custom_description: N.body, ...(N.md ? { custom_description_format: 'MARKDOWN' } : {}) } : {}),
      evaluation: { comparison_operator: OP[C.op], empty_result_state: N.empty || 'OK', notification: { notify_on_ok: !!N.ok, retrigger_seconds: wait(N), subscriptions: (N.to || []).map(t => t.u ? { user_email: t.u } : { destination_id: t.d }) }, source: src(C.agg, C.col), ...(C.op === 'null' || C.op === 'set' ? {} : { threshold: C.by === 'static' ? { value: val(C.th) } : { column: src(C.by, C.tc) } }) },
      ...(d.prm && d.prm.length ? { parameters: d.prm } : {}), query_lines: IO.lines(d.sql || ''), query_options: { catalog: d.cat || '', schema: d.sch || '' },
      ...(a.sched ? { schedule: { pause_status: a.sched.on ? 'UNPAUSED' : 'PAUSED', quartz_cron_schedule: a.sched.cron, timezone_id: a.sched.tz } } : {}), warehouse_id: d.wh || '',
    }, null, 2) + '\n'; },
    set: (w, a, text) => {
      const j = read(text); if (!j || !j.evaluation) return false; const E = j.evaluation; const src = E.source || {}; const T = E.threshold || {}; const V = T.value || {}; const N = E.notification || {}; const by = T.column ? inv(AGA, T.column.aggregation, 'first') : 'static'; const X = j.query_options || {}; const own = !!(j.custom_summary || j.custom_description); const was = a.sched && a.sched.on;
      Object.assign(a, { sql: IO.join(j.query_lines || []).replace(/\r\n?/g, '\n'), cat: X.catalog || a.cat, sch: X.schema || a.sch, wh: j.warehouse_id && DX.wh.get(w, j.warehouse_id) ? j.warehouse_id : a.wh, prm: Array.isArray(j.parameters) ? j.parameters : [],
        cond: { agg: inv(AGA, src.aggregation, 'first'), col: src.name || '', ty: '', op: inv(OP, E.comparison_operator, '='), by, tc: T.column ? T.column.name || '' : '', tt: '', th: String(V.double_value ?? V.string_value ?? V.bool_value ?? '') },
        nt: { to: (N.subscriptions || []).map(s => s.user_email ? { u: s.user_email } : { d: s.destination_id }), ...back(+N.retrigger_seconds || 0), ok: !!N.notify_on_ok, empty: E.empty_result_state || 'OK', tpl: own ? 'custom' : 'default', subj: j.custom_summary || '', body: j.custom_description || '', md: j.custom_description_format === 'MARKDOWN' } });
      // an alert that comes from the repository waits until somebody resumes its schedule
      const S1 = j.schedule; a.sched = S1 && S1.quartz_cron_schedule ? { cron: S1.quartz_cron_schedule, tz: S1.timezone_id || 'UTC', raw: false, on: !!was && S1.pause_status !== 'PAUSED' } : null; a.next = a.sched && a.sched.on ? SC.next(a.sched) || 0 : 0;
      fresh(a); const L = AL.cols(w, a); const ty = n => (L.find(c => c.n.toLowerCase() === String(n).toLowerCase()) || {}).t || ''; a.cond.ty = ty(a.cond.col); a.cond.tt = ty(a.cond.tc);
      a.saved = AL.why(w, a) ? null : { at: now(), by: DX.me(w), ...AL.snap(a) }; OB.touch(w, a); return true; },
    make: make('alert', (w, x) => AL.make(w, x)),
  };
})();
