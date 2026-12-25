/* Structured Streaming for the DataFrames of PySpark: sources, checkpoints, micro-batches and sinks.
   Serverless compute only takes streams that end by themselves (Trigger.AvailableNow and Trigger.Once), so a query runs batch after batch until all new data is read.
   A query remembers in its checkpoint folder which files and table versions it has read: the next start goes on from there.
   Python drives a query with the questions start, next and commit (py/pyspark/sql/connect/streaming.py). No page parts here. */
'use strict';
const DXDFS_SRC = function (L, X, U, DF) {
  const { fail, q1, up } = L; const lc = s => String(s).toLowerCase(); const yes = v => lc(v) === 'true';
  const J = JSON.stringify;
  const TW = /^struct<start:(timestamp\w*),end:\1>$/;
  const ms = s => { const m = /^\s*(?:interval\s+)?'?(\d+(?:\.\d+)?)'?\s*(millisecond|second|minute|hour|day|week)s?\s*$/i.exec(s); return m ? m[1] * { millisecond: 1, second: 1e3, minute: 6e4, hour: 36e5, day: 864e5, week: 6048e5 }[lc(m[2])] : null; };

  const make = (ses, D, h) => {
    const C = ses.C; const E = ses.E; const uc = C.uc; const Q = new Map(); let on = null;
    const parts = n => L.parse('SELECT * FROM ' + n).q.from[0].name;

    /* ---------- which steps read a stream ---------- */
    // all steps below a DataFrame, also through temporary views
    const below = (i, seen = new Map()) => { if (seen.has(i)) return seen; const n = D.at(i); seen.set(i, n); (n.k || []).forEach(k => below(k, seen)); if (n.o === 'sql' || n.o === 'table') { const t = lc(n.o === 'sql' ? n.q : n.n); Object.keys(C.temp).forEach(v => { const d = C.temp[v].df; if (d !== undefined && D.has(d) && new RegExp(`(^|[^\\w.])${v.replace(/[^\w]/g, '\\$&')}([^\\w]|$)`).test(t)) below(d, seen); }); } return seen; };
    const sources = i => [...below(i).values()].filter(n => n.o === 'stream'); const isStream = i => sources(i).length > 0;

    /* ---------- sources ---------- */
    const fileOpts = s => { const o = { ...s.opt }; if (s.fmt !== 'cloudfiles') return { ...o, format: s.fmt, ...(s.schema ? { schema: s.schema } : {}) }; const c = {}; Object.entries(o).forEach(([k, v]) => { c[k.replace(/^cloudfiles\./, '')] = v; }); return { ...c, $sql: true, infercolumntypes: c.infercolumntypes === undefined ? 'false' : c.infercolumntypes, ...(s.schema ? { schema: s.schema } : {}) }; };
    const list = s => { try { return s.paths.flatMap(p => C.files.match(p, fileOpts(s), null)).sort((a, b) => a.at - b.at || (a.path < b.path ? -1 : 1)); } catch (e) { if (e.cls === 'PATH_NOT_FOUND' && s.open) return []; throw e; } };
    const read = (s, l) => { const o = fileOpts(s); const d = C.files.readAll(l, o, null, s.paths[0]); return d; };
    const open = n => {
      const s = n.src; if (s.open) return s.open; const f = s.fmt = lc(s.fmt || 'delta');
      if (s.n || f === 'delta') {
        const p = s.n ? parts(s.n) : ['delta', s.paths[0] || fail('DELTA_PATH_DOES_NOT_EXIST', "'path' is not specified", null, '42K03')];
        const r = uc.table(p, C, null); uc.need('SELECT', 'TABLE', r.p, null); C.reads.add(r.full);
        if (r.t.metric) fail('STREAMING_FROM_METRIC_VIEW', `Cannot stream from Metric View ${r.p.map(q1).join('.')}. Streaming from Metric Views is not supported.`, null, '0A000');
        if (r.t.type === 'VIEW' || r.t.type === 'MATERIALIZED_VIEW') fail('STREAMING_FROM_MATERIALIZED_VIEW', `Cannot stream from ${r.t.type === 'VIEW' ? 'view' : 'materialized view'} ${r.p.map(q1).join('.')}. Streaming from ${r.t.type === 'VIEW' ? 'views' : 'materialized views'} is not supported.`, null, '0A000');
        s.t = r.t; s.p = r.p; s.kind = 'table'; return s.open = { cols: r.t.cols.map(c => ({ n: c.n, t: c.t, nn: false, o: [`${r.full}.${c.n}`] })), desc: `DeltaSource[${r.t.loc || r.full}]` };
      }
      if (f === 'rate' || f === 'rate-micro-batch') { s.kind = 'rate'; return s.open = { cols: [{ n: 'timestamp', t: 'timestamp', o: [] }, { n: 'value', t: 'bigint', o: [] }], desc: 'RateStreamV2[rowsPerSecond=1, rampUpTimeSeconds=0, numPartitions=default]' }; }
      if (!/^(cloudfiles|csv|json|parquet|orc|text|avro|xml|binaryfile)$/.test(f)) fail('DATA_SOURCE_NOT_FOUND', `Failed to find the data source: ${s.fmt}. Make sure the provider name is correct and the package is properly registered and compatible with your Spark version.`, null, '42K02');
      if (!s.paths.length) fail('_LEGACY_ERROR_TEMP_2047', "'path' is not specified.", null, '42K03'); s.kind = 'files'; const o = fileOpts(s);
      if (f === 'cloudfiles') {
        if (!o.format) fail('CF_MISSING_FORMAT', "Please specify the file format with .option('cloudFiles.format', ...).", null, '42000'); const loc = o.schemalocation;
        if (!s.schema && !loc) fail('CF_SCHEMA_LOCATION_REQUIRED', 'Schema inference and evolution need a place for the schema. Set .option("cloudFiles.schemaLocation", "<path>") or give a schema.', null, '42000');
        if (!s.schema) { const l = list(s); const at = `${loc.replace(/\/+$/, '')}/_schemas`; let kept = null; try { kept = C.files.list(at).map(x => x.path).sort().pop(); } catch (e) { if (!e.sql) throw e; } if (kept) s.schema = JSON.parse(textAt(kept).split('\n')[1]).ddl; else { if (!l.length) fail('CF_EMPTY_DIR_FOR_SCHEMA_INFERENCE', `Cannot infer schema when the input path \`${s.paths[0]}\` is empty. Please try to start the stream when there are files in the input path, or specify the schema.`, null, '42000'); const d = read(s, l); const c = d.cols.filter(x => !x.h && x.n !== '_rescued_data'); s.schema = c.map(x => `${q1(x.n)} ${x.t}`).join(', '); C.files.write(`${at}/0`, `v1\n${J({ dataSchemaJson: J({ type: 'struct', fields: c.map(x => ({ name: x.n, type: x.t, nullable: true, metadata: {} })) }), partitionSchemaJson: J({ type: 'struct', fields: [] }), ddl: s.schema })}\n`, { over: true }, null); } }
      } else if (!s.schema && !/^(text|binaryfile)$/.test(f) && !yes((ses.conf || C.conf || {})['spark.sql.streaming.schemainference'])) fail('_LEGACY_ERROR_TEMP_2048', "Schema must be specified when creating a streaming source DataFrame. If some files already exist in the directory, then depending on the file format you may be able to create a static DataFrame on that directory with 'spark.read.load(directory)' and infer schema from it.", null, '42K03');
      const l = list(s); let cols; if (l.length) cols = read(s, l.slice(0, 1)).cols; else { const st = L.parse(`CREATE TABLE t (${s.schema || 'value string'})`); cols = st.cols.map(c => ({ n: c.n, t: L.normType(c.t) || c.t })); if (f === 'cloudfiles') cols.push({ n: '_rescued_data', t: 'string' }); }
      return s.open = { cols: cols.map(c => ({ o: [], ...c })), desc: `${f === 'cloudfiles' ? 'CloudFilesSource' : 'FileStreamSource'}[dbfs:${s.paths[0].replace(/^dbfs:/, '')}]` };
    };
    // what a source has that a query did not read yet: { off: new offset, rows(), n: more is left }
    const vLast = t => t.hist && t.hist.length ? t.hist[t.hist.length - 1].v : 0; const verRows = (t, v) => uc.rowsOf(t, { v }, null).rows;
    // rows that a version of a table added; changes of old rows stop a stream
    const added = (s, v) => {
      const e = s.t.hist.find(x => x.v === v); const op = e ? String(e.op) : ''; const o = s.opt || {}; if (!e || /^(OPTIMIZE|VACUUM|SET TBLPROPERTIES|UNSET|ADD|CHANGE|CLUSTER BY|ALTER|COMMENT|COMPUTE|RENAME|DROP COL|SET|UPGRADE|CREATE TABLE$)/.test(op)) return [];
      const name = s.p.join('.'); const change = /^(UPDATE|MERGE|DELETE|TRUNCATE|RESTORE|REPLACE|CREATE OR REPLACE)/.test(op) || (e.prm && /overwrite|complete/i.test(e.prm.mode || e.prm.outputMode || ''));
      if (change) { if (yes(o.skipchangecommits)) return []; if (/^(DELETE|TRUNCATE)/.test(op)) { if (yes(o.ignoredeletes) || yes(o.ignorechanges)) return []; fail('DELTA_SOURCE_IGNORE_DELETE', `Detected deleted data (for example part-00000-${uc.gid ? uc.gid() : 'x'}.c000.snappy.parquet) from streaming source at version ${v}. This is currently not supported. If you'd like to ignore deletes, set the option 'ignoreDeletes' to 'true'. The source table can be found at path ${s.t.loc || name}.`, null, '0A000'); } if (!yes(o.ignorechanges)) fail('DELTA_SOURCE_TABLE_IGNORE_CHANGES', `Detected a data update (for example ${op} (${Object.entries(e.prm || {}).map(([a, b]) => `${a} -> ${b}`).join(', ')})) in the source table at version ${v}. This is currently not supported. If this is going to happen regularly and you are okay to skip changes, set the option 'skipChangeCommits' to 'true'. If you would like the data update to be reflected, please restart this query with a fresh checkpoint directory or do a full refresh if you are using Lakeflow Declarative Pipelines. If you need to handle these changes, please switch to MVs. The source table can be found at path ${s.t.loc || name}.`, null, '0A000'); }
      const key = r => J(r, (_, x) => x instanceof Map ? [...x] : typeof x === 'bigint' ? String(x) : x); const m = new Map(); verRows(s.t, v - 1).forEach(r => { const k = key(r); m.set(k, (m.get(k) || 0) + 1); }); return verRows(s.t, v).filter(r => { const k = key(r); const c = m.get(k) || 0; if (c) { m.set(k, c - 1); return false; } return true; });
    };
    const more = (s, from) => {
      const o = s.opt || {}; const per = Number(o.maxfilespertrigger || o['cloudfiles.maxfilespertrigger'] || (s.fmt === 'cloudfiles' ? 1000 : 1e9));
      if (s.kind === 'rate') return from === null ? { off: 0, rows: () => [] } : null;
      if (s.kind === 'files') { const seen = new Set((from ? from.files : []).map(x => x.path)); const l = list(s).filter(x => !seen.has(x.path)); if (!l.length) return null; const now = l.slice(0, per); return { off: { log: from ? from.log + 1 : 0, files: [...(from ? from.files : []), ...now.map(x => ({ path: x.path, timestamp: x.at }))], now: now.map(x => ({ path: x.path, timestamp: x.at })) }, rows: () => read(s, now).rows }; }
      const last = vLast(s.t); if (from === null) { const v0 = o.startingversion === undefined ? null : o.startingversion === 'latest' ? last + 1 : Number(o.startingversion); const ts = o.startingtimestamp ? X.parseT(o.startingtimestamp) : null; const v1 = ts !== null ? (s.t.hist.find(e => e.at >= ts) || { v: last + 1 }).v : v0; if (v1 === null) return { off: { v: last, first: true }, rows: () => s.t.hist || s.t.src ? uc.rowsOf(s.t, null, null).rows : [] }; from = { v: v1 - 1 }; }
      if (last <= from.v) return null; const to = per < 1e9 ? from.v + 1 : last; return { off: { v: to }, rows: () => Array.from({ length: to - from.v }, (_, i) => added(s, from.v + 1 + i)).flat() };
    };
    const offText = (s, off) => off === null || off === undefined ? null : s.kind === 'files' ? J({ [s.fmt === 'cloudfiles' ? 'seqNum' : 'logOffset']: off.log }) : s.kind === 'rate' ? String(off) : J({ sourceVersion: 1, reservoirId: s.t.id, reservoirVersion: off.v + (off.first ? 0 : 1), index: -1, isStartingVersion: !!off.first });

    /* ---------- one evaluation of the DataFrame ---------- */
    const S = {
      open,
      // rows of a source at this moment
      rows: n => { if (!on) fail('_LEGACY_ERROR_TEMP_3102', `Queries with streaming sources must be executed with writeStream.start();\n${open(n).desc.replace('FileStreamSource', 'FileSource')}`, null, '0A000'); return on.cur.get(n) || []; },
      get on() { return on; },
      // a watermark: every batch by itself, because rows that came too late for their batch do not count
      mark: (n, i) => { const c = on; const keep = c.cur; const out = c.list.flatMap(b => { c.cur = b.cur; const rows = D.top(n.k[0]).run(); const mx = rows.reduce((a, r) => r[i] === null ? a : Math.max(a, Number(r[i])), -Infinity); b.max = Math.max(b.max === undefined ? -Infinity : b.max, mx - n.late); return c.state ? rows.filter(r => r[i] === null || Number(r[i]) >= b.wm) : rows; }); c.cur = keep; return out; },
      // append mode gives a group when its time is over
      closed: (rows, cols, by) => { if (!on || on.mode !== 'append' || !on.emit) return rows; let i = cols.slice(0, by).findIndex(c => TW.test(c.t)); const w = i >= 0; if (i < 0) i = cols.slice(0, by).findIndex(c => /^timestamp/.test(c.t)); if (i < 0) return rows; const [lo, hi] = on.emit; return rows.filter(r => { const t = r[i] === null ? null : Number(w ? r[i].end : r[i]); return t !== null && t <= hi && t > lo; }); },
    };
    C.streams = S;
    const val = r => J(r, (_, x) => x instanceof Map ? [...x] : x instanceof Uint8Array ? [...x] : x); const minus = (a, b) => { const m = new Map(); b.forEach(r => { const k = val(r); m.set(k, (m.get(k) || 0) + 1); }); return a.filter(r => { const k = val(r); const c = m.get(k) || 0; if (c) { m.set(k, c - 1); return false; } return true; }); };
    const calc = (q, l, x = {}) => { on = { mode: q.mode, list: l, state: q.state, cur: new Map(q.src.map(n => [n, l.flatMap(b => b.cur.get(n) || [])])), ...x }; try { const p = D.top(q.i); return { cols: p.cols, rows: p.run() }; } finally { on = null; } };

    /* ---------- a query ---------- */
    const check = (i, w) => {
      const all = [...below(i).values()]; const st = n => isStream(n.i); const agg = all.filter(n => (n.o === 'agg' || n.o === 'pivot' || (n.o === 'sql' && /\bgroup\s+by\b/i.test(n.q))) && st(n)); const marks = all.filter(n => n.o === 'mark'); const mode = lc(w.mode || 'append');
      if (!['append', 'complete', 'update'].includes(mode)) fail('STREAMING_OUTPUT_MODE.INVALID', `Invalid streaming output mode: ${w.mode}. Accepted output modes are 'Append', 'Complete', 'Update'.`, null, '42KDE');
      const no = what => fail('STREAMING_OUTPUT_MODE.UNSUPPORTED_OPERATION', `Invalid streaming output mode: ${mode}. This output mode is not supported for ${what} on streaming DataFrames/DataSets.`, null, '42KDE');
      if (agg.length > 1 && mode !== 'append') no('multiple streaming aggregations'); if (agg.length && mode === 'append' && !marks.length) no('streaming aggregations without watermark'); if (!agg.length && mode === 'complete') no('no streaming aggregations');
      all.forEach(n => { if (n.o === 'sort' && st(n) && !(mode === 'complete' && [...below(n.i).values()].some(x => agg.includes(x)))) fail('_LEGACY_ERROR_TEMP_3102', 'Sorting is not supported on streaming DataFrames/Datasets, unless it is on aggregated DataFrame/Dataset in Complete output mode;', null, '0A000'); if (n.o === 'set' && n.op === 'UNION' && isStream(n.k[0]) !== isStream(n.k[1])) fail('_LEGACY_ERROR_TEMP_3102', 'Union between streaming and batch DataFrames/Datasets is not supported;', null, '0A000'); if (n.o === 'py' && n.kind !== 'map' && st(n)) fail('_LEGACY_ERROR_TEMP_3102', `${n.name || 'This operation'} is not supported with streaming DataFrames/Datasets;`, null, '0A000'); });
      return { mode, state: all.some(n => ['agg', 'pivot', 'distinct', 'dedup', 'limit'].includes(n.o) && st(n)) || all.some(n => n.o === 'join' && isStream(n.k[0]) && isStream(n.k[1])) || all.some(n => n.o === 'sql' && st(n) && /\b(group\s+by|distinct|limit)\b/i.test(n.q)), marks };
    };
    const sayFail = (cls, msg) => fail(cls, msg, null, '42000'); const cpFile = (q, p) => `${q.cp}/${p}`; const put = (q, p, t) => { if (q.cp) C.files.write(cpFile(q, p), t, { over: true }, null); };
    const textAt = p => { const l = C.files.loc(p, null); const f = l.v && l.v.files[l.sub]; return f ? C.files.textOf(f) : null; }; const get = (q, p) => textAt(cpFile(q, p));
    const start = m => {
      const w = { ...m.w, opt: Object.fromEntries(Object.entries(m.w.opt || {}).map(([k, v]) => [lc(k), v])) }; const fmt = lc(w.fmt || (w.fb ? 'foreachbatch' : w.fe ? 'foreach' : 'delta')); if (!isStream(m.i)) fail('WRITE_STREAM_NOT_ALLOWED', '`writeStream` can be called only on streaming Dataset/DataFrame.', null, '42601');
      if (!w.trig || w.trig.k === 'time' || w.trig.k === 'cont') { if (w.trig && w.trig.v && ms(w.trig.v) === null) fail('INVALID_INTERVAL_FORMAT.UNRECOGNIZED_NUMBER', `Error parsing '${w.trig.v}' to interval. Please ensure that the value provided is in a valid format for defining an interval. You can reference the documentation for the correct format. Unrecognized number ${w.trig.v}.`, null, '22006'); fail('INFINITE_STREAMING_TRIGGER_NOT_SUPPORTED', `Trigger type ${w.trig && w.trig.k === 'cont' ? 'Continuous' : 'ProcessingTime'} is not supported for this cluster type.\nUse a different trigger type e.g. AvailableNow, Once.`, null, '0A000'); }
      const src = sources(m.i); src.forEach(open); D.schema(m.i); const c = check(m.i, w); const need = !['memory', 'console', 'noop', 'foreachbatch', 'foreach'].includes(fmt); const cp = w.opt.checkpointlocation || (ses.conf || C.conf || {})['spark.sql.streaming.checkpointlocation'];
      if (fmt === 'memory' && !w.name) sayFail('_LEGACY_ERROR_TEMP_1183', 'queryName must be specified for memory sink.'); if (need && !w.n && !w.path && !w.opt.path) fail('_LEGACY_ERROR_TEMP_2047', "'path' is not specified.", null, '42K03');
      if (need && !cp) sayFail('_LEGACY_ERROR_TEMP_1284', 'checkpointLocation must be specified either through option("checkpointLocation", ...) or SparkSession.conf.set("spark.sql.streaming.checkpointLocation", ...).'); const cols = D.top(m.i).cols;
      (w.by || []).forEach(b => { if (!cols.some(x => lc(x.n) === lc(b))) sayFail('_LEGACY_ERROR_TEMP_1322', `Partition column ${b} not found in existing columns (${cols.map(x => x.n).join(', ')}).`); });
      const gid = () => uc.gid ? uc.gid() : 'q' + Math.random().toString(16).slice(2); const q = { i: m.i, w, fmt, src, ...c, cp: cp ? cp.replace(/\/+$/, '') : null, id: gid(), run: gid(), name: w.name || null, b: 0, off: src.map(() => null), wm: 0, list: [], ran: 0, mem: [] };
      if (q.cp) {
        C.files.loc(q.cp, null, 'WRITE VOLUME'); const meta = get(q, 'metadata'); if (meta) q.id = JSON.parse(meta).id; else put(q, 'metadata', J({ id: q.id }));
        // batches that an earlier run finished; an offset without its commit runs again with the same data
        for (let b = 0; get(q, `commits/${b}`) !== null; b++) {
          const t = (get(q, `offsets/${b}`) || '').split('\n'); const wm = t[1] ? JSON.parse(t[1]).batchWatermarkMs : 0; const cur = new Map(); src.forEach((n, i) => { const s = n.src; const l = t[2 + i]; if (!l || l === '-') return; const o = JSON.parse(l); const old = q.off[i];
            if (s.kind === 'files') { const now = (get(q, `sources/${i}/${b}`) || '').split('\n').slice(1).filter(Boolean).map(x => JSON.parse(x)).map(x => ({ path: x.path.replace(/^dbfs:/, ''), timestamp: x.timestamp })); q.off[i] = { log: Object.values(o)[0], files: [...(old ? old.files : []), ...now] }; if (c.state) { const have = list(s).filter(x => now.some(y => y.path === x.path)); if (have.length) cur.set(n, read(s, have).rows); } } else if (s.kind === 'table') { q.off[i] = { v: o.isStartingVersion ? o.reservoirVersion : o.reservoirVersion - 1, first: o.isStartingVersion }; if (c.state) cur.set(n, old ? Array.from({ length: q.off[i].v - old.v }, (_, k) => added(s, old.v + 1 + k)).flat() : o.isStartingVersion ? verRows(s.t, q.off[i].v) : []); } else q.off[i] = 0; });
          q.list.push({ cur, wm }); q.b = b + 1; const nx = (get(q, `commits/${b}`) || '').split('\n')[1]; q.wm = nx ? JSON.parse(nx).nextBatchWatermarkMs : wm;
        }
      }
      Q.set(q.id, q); return { id: q.id, run: q.run, name: q.name };
    };
    const iso = t => new Date(t).toISOString();
    const progress = (q, x) => { const t = x.n ? 420 + Math.floor(Math.random() * 900) : 0; const d = x.n || x.empty ? { triggerExecution: t, queryPlanning: Math.floor(t * 0.08), getBatch: Math.floor(t * 0.05), commitOffsets: Math.floor(t * 0.12), latestOffset: Math.floor(t * 0.1), addBatch: Math.floor(t * 0.5), walCommit: Math.floor(t * 0.12) } : { triggerExecution: 0, latestOffset: 0 }; const tot = x.per.reduce((a, b) => a + b, 0); const rate = n => t ? n / (t / 1000) : 0;
      return { id: q.id, runId: q.run, name: q.name, timestamp: iso(Date.now()), batchId: q.b, batchDuration: t, numInputRows: tot, inputRowsPerSecond: 0, processedRowsPerSecond: rate(tot), durationMs: d, eventTime: q.marks.length && x.ran ? { watermark: iso(q.wm) } : {}, stateOperators: q.state && x.ran ? [{ operatorName: 'stateStoreSave', numRowsTotal: x.st, numRowsUpdated: x.out, allUpdatesTimeMs: Math.floor(t * 0.1), numRowsRemoved: 0, allRemovalsTimeMs: 0, commitTimeMs: Math.floor(t * 0.2), memoryUsedBytes: 1024 + x.st * 210, numRowsDroppedByWatermark: 0, numShufflePartitions: 1, numStateStoreInstances: 1, customMetrics: {} }] : [], sources: q.src.map((n, i) => ({ description: n.src.open.desc, startOffset: offText(n.src, x.old[i]), endOffset: offText(n.src, x.off[i]), latestOffset: null, numInputRows: x.per[i], inputRowsPerSecond: 0, processedRowsPerSecond: rate(x.per[i]), metrics: n.src.kind === 'table' ? { numBytesOutstanding: '0', numFilesOutstanding: '0' } : {} })), sink: { description: { memory: 'MemorySink', foreachbatch: 'ForeachBatchSink', foreach: 'ForeachSink', console: 'org.apache.spark.sql.execution.streaming.ConsoleTable$@5c1e7bd1', noop: 'org.apache.spark.sql.execution.datasources.noop.NoopTable$@3f1d2e4a', delta: `DeltaSink[${q.w.n || q.w.path || q.w.opt.path || ''}]` }[q.fmt] || `FileSink[dbfs:${q.w.path || q.w.opt.path}]`, numOutputRows: x.ran && !['foreachbatch', 'foreach', 'console'].includes(q.fmt) ? x.out : -1, metrics: {} }, observedMetrics: {} }; };
    // the next batch: rows, the sink of the page, and an answer for Python. Nothing is final before commit
    const next = async m => {
      const q = Q.get(m.q); const old = q.off.slice(); const got = q.src.map((n, i) => q.once && q.ran ? null : more(n.src, q.off[i])); const data = got.some(Boolean);
      const lag = q.state && q.mode === 'append' && q.marks.length && q.wm > (q.last === undefined ? q.list.length ? q.list[q.list.length - 1].wm : 0 : q.last);
      if (!data && !lag) { Q.delete(q.id); return { done: true, prog: q.ran ? null : progress(q, { per: q.src.map(() => 0), old, off: old }) }; }
      const cur = new Map(); const per = got.map((g, i) => { const r = g ? g.rows() : []; cur.set(q.src[i], r); return r.length; }); const b = { cur, wm: q.wm }; const off = got.map((g, i) => g ? g.off : old[i]); const l0 = q.list; const l1 = [...l0, b];
      put(q, `offsets/${q.b}`, `v1\n${J({ batchWatermarkMs: q.wm, batchTimestampMs: Date.now(), conf: { 'spark.sql.shuffle.partitions': '1', 'spark.sql.streaming.stateStore.providerClass': 'com.databricks.sql.streaming.state.RocksDBStateStoreProvider' } })}\n${off.map((o, i) => offText(q.src[i].src, o) || '-').join('\n')}`); q.src.forEach((n, i) => { if (n.src.kind === 'files' && got[i]) put(q, `sources/${i}/${q.b}`, 'v1\n' + off[i].now.map(f => J({ path: 'dbfs:' + f.path, timestamp: f.timestamp, batchId: q.b })).join('\n')); });
      let r; let st = 0; if (!q.state) r = calc(q, [b]); else { const emit = q.marks.length ? [q.last === undefined ? (l0.length ? l0[l0.length - 1].wm : -Infinity) : q.last, q.wm] : null; r = calc(q, l1, { emit }); st = r.rows.length; if (q.mode !== 'complete' && !(q.mode === 'append' && emit && q.src.length && r.rows.length === 0)) { const isAgg = q.mode === 'append' && emit; if (!isAgg && l0.length) r = { ...r, rows: minus(r.rows, calc(q, l0, { emit }).rows) }; } }
      q.last = q.wm; const mx = q.marks.length ? l1.reduce((a, x) => x.max === undefined || !Number.isFinite(x.max) ? a : Math.max(a, x.max), 0) : 0;
      const rows = r.rows; const cols = r.cols.map(c => ({ n: c.n, t: c.t, nn: c.nn })); q.now = { cur, off, wm: Math.max(q.wm, mx), l1, prog: progress(q, { per, old, off, out: rows.length, st, n: 1, ran: true }) };
      const node = `s:${q.run}:${q.b}`; D.put([{ i: node, o: 'local', k: [], cols: cols.map(c => [c.n, c.t, !c.nn]), rows: [], got: rows }]); let name = null;
      if (q.fmt === 'foreachbatch' || q.fmt === 'foreach') name = D.temp(node);
      else if (q.fmt === 'memory') { q.mem = q.mode === 'complete' ? rows : q.mem.concat(rows); const all = `s:${q.run}`; D.free([all]); D.put([{ i: all, o: 'local', k: [], cols: cols.map(c => [c.n, c.t, !c.nn]), rows: [], got: q.mem }]); D.view(q.name, all); }
      else if (q.fmt !== 'console' && q.fmt !== 'noop') await h.sink({ ...m, i: node }, q);
      return { batch: q.b, name, node };
    };
    const commit = m => { const q = Q.get(m.q); const n = q.now; put(q, `commits/${q.b}`, `v1\n${J({ nextBatchWatermarkMs: n.wm })}`); if (m.name) D.drop(m.name); q.off = n.off; q.wm = n.wm; q.list = q.state ? n.l1 : [{ cur: new Map(), wm: q.last }]; q.b++; q.ran++; if (q.w.trig.k === 'once') q.once = true; return { prog: n.prog }; };
    return { isStream, sources, ask: m => ({ start, next, commit, end: x => { Q.delete(x.q); return {}; } })[m.do](m), up };
  };
  return { make, ms };
};
const DXDFS = DXDFS_SRC(DXL, DXF, DXUC, DXDF);
