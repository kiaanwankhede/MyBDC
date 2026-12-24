/* Answers to PySpark: every question of the package py/pyspark has a name (op) and gets a plain JSON answer.
   serve(ses, o) gives handle(message). o.run(sql, { ln, params }) runs one statement (the notebook adds the history entry), o.data(f) loads missing files and rows,
   o.more = further operations of the page (widgets, files, notebooks, secrets).
   No page parts here, so all of it also works in node. */
'use strict';
const DXDFX_SRC = function (L, X, U, DF, ST) {
  const { fail, S, q1, up } = L; const lc = s => String(s).toLowerCase();
  const sq = s => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const noSrv = what => fail('NOT_SUPPORTED_WITH_SERVERLESS', `${what} is not supported on serverless compute.`, null, '0A000');

  /* ---------- a type or a list of columns from a text ---------- */
  const typeOf = s => {
    const t = String(s).trim(); const one = !/^\w+\s+(?!to\b)[a-z]/i.test(t) && L.normType(t); if (one) return DF.typ(one);
    const text = t.replace(/^struct\s*<([\s\S]*)>$/i, '$1'); let st;
    try { st = L.parse(`CREATE TABLE t (${text})`); } catch (e) { throw L.finish(Object.assign(e, { pos: e.pos === undefined || e.pos === null ? e.pos : Math.max(0, e.pos - 16) }), text); }
    return ['s', st.cols.map(c => [c.n, DF.typ(L.normType(c.t) || c.t), !!c.nn, c.cmt || ''])];
  };

  const serve = (ses, o) => {
    const C = ses.C; const E = ses.E; const uc = C.uc; const D = DF.make(ses);
    const params = a => { if (!a) return null; const one = t => { const c = E.comp(L.parse('SELECT ' + t).q.items[0].e, E.SC([])); return { v: c.f(), t: c.t }; }; return Array.isArray(a) ? { '?': a.map(one) } : Object.fromEntries(Object.entries(a).map(([k, t]) => [k, one(t)])); };
    const cols = r => r.cols.map(c => [c.n, DF.typ(c.t), !!c.nn, c.cmt || '']);
    const enc = (r, max) => { const f = r.cols.map(c => DF.enc(c.t)); return (max === undefined ? r.rows : r.rows.slice(0, max)).map(x => f.map((g, i) => g(x[i]))); };
    // runs a statement over a DataFrame: text(name) gives the SQL
    const over = async (m, text, x) => { const n = D.temp(m.i); try { return await o.run(text('`' + n + '`'), { ln: m.ln, ...x }); } finally { D.drop(n); } };
    const all = async m => { const t = D.top(m.i); if (!t.cols.length) return { cols: [], rows: t.run() }; return over(m, n => `SELECT * FROM ${n}` + (m.n === undefined ? '' : ` LIMIT ${m.n}`)); };

    /* ---------- actions ---------- */
    const ACT = {
      rows: async m => { const r = await all(m); return { cols: cols(r), rows: enc(r) }; },
      count: async m => ({ n: (await over(m, n => `SELECT count(*) AS n FROM ${n}`)).rows[0][0] }),
      show: async m => { const n = Math.max(0, m.n); const r = await all({ ...m, n: n + 1 }); return { text: DF.show(r.cols, r.rows, { n, trunc: m.trunc, vert: m.vert }) }; },
      pandas: async m => { const r = await all(m); const f = r.cols.map(c => DF.enc(c.t)); return { cols: cols(r), n: r.rows.length, data: r.cols.map((c, i) => r.rows.map(x => f[i](x[i]))) }; },
    };

    /* ---------- tables ---------- */
    const parts = n => L.parse('SELECT * FROM ' + n).q.from[0].name;
    const known = n => { const p = parts(n); if (p.length === 1 && C.temp[lc(p[0])]) return null; try { return uc.table(p, C, null); } catch (e) { if (e.cls !== 'TABLE_OR_VIEW_NOT_FOUND') throw e; return null; } };
    const tree = c => 'root\n' + c.map(x => ` |-- ${x.n}: ${lc(x.t).replace(/^bigint$/, 'long').replace(/^int$/, 'integer').replace(/^smallint$/, 'short').replace(/^tinyint$/, 'byte')} (nullable = ${!x.nn})\n`).join('');
    const mismatch = (r, c) => fail('_LEGACY_ERROR_TEMP_DELTA_0007', `A schema mismatch detected when writing to the Delta table (Table ID: ${r.t.id}).\nTo enable schema migration using DataFrameWriter or DataStreamWriter, please set:\n'.option("mergeSchema", "true")'.\nFor other operations, set the session configuration\nspark.databricks.delta.schema.autoMerge.enabled to "true". See the documentation\nspecific to the operation for details.\n\nTable schema:\n${tree(r.t.cols)}\n\nData schema:\n${tree(c)}\n\nTo overwrite your schema or change partitioning, please set:\n'.option("overwriteSchema", "true")'.\n\nNote that the schema can't be overwritten when using\n'replaceWhere'.\n`, null, '42KDG');
    const WIDE = ['tinyint', 'smallint', 'int', 'bigint', 'float', 'double'];
    const fits = (a, b) => a === b || a === 'void' || (WIDE.includes(a) && WIDE.includes(b) && WIDE.indexOf(a) <= WIDE.indexOf(b)) || (L.isDec(b) && (L.isInt(a) || L.isDec(a))) || (/^(string|char|varchar)/.test(a) && /^(string|char|varchar)/.test(b)) || (a[0] !== undefined && /^(array|map|struct)/.test(a) && a.split('<')[0] === b.split('<')[0]);
    const JT = { bigint: 'LongType', int: 'IntegerType', smallint: 'ShortType', tinyint: 'ByteType' }; const jt = t => JT[t] || (L.isDec(t) ? 'DecimalType' + /\(.*\)/.exec(t)[0] : t[0].toUpperCase() + t.slice(1).replace(/<.*$/, '') + 'Type');
    const merge = (r, c) => c.forEach(x => { const t = r.t.cols.find(y => lc(y.n) === lc(x.n)); if (t && !fits(x.t, t.t)) fail('DELTA_FAILED_TO_MERGE_FIELDS', `Failed to merge fields '${t.n}' and '${x.n}'. Failed to merge incompatible data types ${jt(t.t)} and ${jt(x.t)}`, null, '22005'); });
    const props = w => { const p = Object.entries(w.opt).filter(([k]) => /^delta\./i.test(k)).concat(Object.entries(w.props || {})); return p.length ? ` TBLPROPERTIES (${p.map(([k, v]) => `${sq(k)} = ${sq(v)}`).join(', ')})` : ''; };
    const layout = w => `${w.by && w.by.length ? ` PARTITIONED BY (${w.by.join(', ')})` : ''}${w.cl && w.cl.length ? ` CLUSTER BY ${w.cl[0] === 'AUTO' ? 'AUTO' : `(${w.cl.join(', ')})`}` : ''}${w.opt.path ? ` LOCATION ${sq(w.opt.path)}` : ''}${w.opt.comment ? ` COMMENT ${sq(w.opt.comment)}` : ''}${props(w)}`;
    const yes = v => lc(v) === 'true';
    const table = async (m, w) => {
      const c = D.top(m.i).cols; const r = known(w.n); const mode = lc(w.mode || 'error'); const f = w.fmt && lc(w.fmt) !== 'delta' ? ` USING ${w.fmt}` : ''; const go = t => over(m, t);
      if (r && r.t.type === 'VIEW') fail('EXPECT_TABLE_NOT_VIEW.NO_ALTERNATIVE', `'saveAsTable' expects a table but \`${r.p.join('`.`')}\` is a view.`, null, '42809');
      if (mode === 'ignore') return r ? null : go(n => `CREATE TABLE IF NOT EXISTS ${w.n}${f}${layout(w)} AS SELECT * FROM ${n}`);
      // the right to write comes before the comparison of the columns
      if (r && (mode === 'append' || mode === 'overwrite')) ses.C.uc.need('MODIFY', 'TABLE', r.p);
      if (mode === 'append' && r) {
        const more = c.some(x => !r.t.cols.some(y => lc(y.n) === lc(x.n))); if (more && !yes(w.opt.mergeschema)) mismatch(r, c); merge(r, c);
        return go(n => `INSERT ${more ? 'WITH SCHEMA EVOLUTION ' : ''}INTO ${w.n} BY NAME SELECT * FROM ${n}`);
      }
      if (mode === 'overwrite') {
        const same = !r || (r.t.cols.length === c.length && c.every(x => r.t.cols.some(y => lc(y.n) === lc(x.n) && fits(x.t, y.t))));
        if (w.opt.replacewhere) { if (!same) mismatch(r, c); if (r) return go(n => `INSERT INTO ${w.n} REPLACE WHERE ${w.opt.replacewhere} SELECT ${r.t.cols.map(x => q1(x.n)).join(', ')} FROM ${n}`); }
        if (r && lc(w.opt.partitionoverwritemode) === 'dynamic' && r.t.part && r.t.part.length) return go(n => `INSERT INTO ${w.n} REPLACE USING (${r.t.part.map(q1).join(', ')}) SELECT ${r.t.cols.map(x => q1(x.n)).join(', ')} FROM ${n}`);
        if (r && !same && !yes(w.opt.overwriteschema)) mismatch(r, c);
        if (r && r.t.type === 'EXTERNAL' && !w.opt.path) w = { ...w, opt: { ...w.opt, path: r.t.loc } };
        return go(n => `CREATE OR REPLACE TABLE ${w.n}${f}${layout(w)} AS SELECT * FROM ${n}`);
      }
      return go(n => `CREATE TABLE ${w.n}${f}${layout(w)} AS SELECT * FROM ${n}`);
    };
    // files: one part file and _SUCCESS; a folder for each value when the data is partitioned
    const save = async (m, w) => {
      const f = lc(w.fmt || 'delta'); const path = w.path || w.opt.path; if (!path) fail('UNSUPPORTED_DATA_SOURCE_SAVE_MODE', "The data source \"" + f + "\" cannot be written without a path.", null, '0A000');
      if (f === 'delta' && !/^\/Volumes\//i.test(path)) { const n = `delta.\`${path}\``; return table(m, { ...w, n }); }
      const r = await all(m); const mode = w.mode || 'errorifexists'; const by = w.by || [];
      if (f === 'text') { const b = r.cols.find(c => !by.includes(c.n) && !/^(string|char|varchar)/.test(c.t)); if (b) fail('UNSUPPORTED_DATA_TYPE_FOR_DATASOURCE', `The Text datasource doesn't support the column ${q1(b.n)} of the type "${up(b.t)}".`, null, '0A000'); } if (f === 'text' && r.cols.length - by.length !== 1) fail('_LEGACY_ERROR_TEMP_1312', `Text data source supports only a single column, and you have ${r.cols.length - by.length} columns.`, null, '42000');
      if (f === 'csv') { const b = r.cols.find(c => /^(array|map|struct|variant|binary)/.test(c.t)); if (b) fail('UNSUPPORTED_DATA_TYPE_FOR_DATASOURCE', `The CSV datasource doesn't support the column ${q1(b.n)} of the type "${up(b.t)}".`, null, '0A000'); }
      if (!by.length) C.files.save(path, r.cols, r.rows, f, { ...w.opt, mode }, null);
      else {
        const ix = by.map(b => { const i = r.cols.findIndex(c => lc(c.n) === lc(b)); if (i < 0) fail('PARTITION_COLUMN_NOT_FOUND_IN_SCHEMA', `Partition column ${q1(b)} not found in schema ${`struct<${r.cols.map(c => `${c.n}:${c.t}`).join(',')}>`}.`, null, '42703'); return i; });
        const g = new Map(); r.rows.forEach(x => { const k = ix.map(i => `${r.cols[i].n}=${x[i] === null ? '__HIVE_DEFAULT_PARTITION__' : encodeURIComponent(X.str(x[i], r.cols[i].t)).replace(/%20/g, ' ')}`).join('/'); if (!g.has(k)) g.set(k, []); g.get(k).push(x.filter((_, i) => !ix.includes(i))); });
        const rest = r.cols.filter((_, i) => !ix.includes(i)); C.files.save(path, rest, [], f, { ...w.opt, mode, only: true }, null); [...g].forEach(([k, l]) => C.files.save(`${path.replace(/\/+$/, '')}/${k}`, rest, l, f, { ...w.opt, mode: 'append', part: true }, null));
      }
      return null;
    };
    const into = async (m, w) => { const r = known(w.n) || uc.table(parts(w.n), C, null); const c = D.top(m.i).cols; if (c.length !== r.t.cols.length) fail('INSERT_COLUMN_ARITY_MISMATCH.' + (c.length > r.t.cols.length ? 'TOO_MANY_DATA_COLUMNS' : 'NOT_ENOUGH_DATA_COLUMNS'), `Cannot write to ${r.p.map(q1).join('.')}, the reason is ${c.length > r.t.cols.length ? 'too many' : 'not enough'} data columns:\nTable columns: ${r.t.cols.map(x => q1(x.n)).join(', ')}.\nData columns: ${c.map(x => q1(x.n)).join(', ')}.`, null, '21S01'); return over(m, n => `INSERT ${w.over ? 'OVERWRITE' : 'INTO'} ${w.n} SELECT * FROM ${n}`); };
    // DataFrame.writeTo()
    const V2 = {
      create: w => n => `CREATE TABLE ${w.n}${w.fmt ? ` USING ${w.fmt}` : ''}${layout(w)} AS SELECT * FROM ${n}`, replace: w => n => `REPLACE TABLE ${w.n}${w.fmt ? ` USING ${w.fmt}` : ''}${layout(w)} AS SELECT * FROM ${n}`,
      createOrReplace: w => n => `CREATE OR REPLACE TABLE ${w.n}${w.fmt ? ` USING ${w.fmt}` : ''}${layout(w)} AS SELECT * FROM ${n}`,
    };
    const v2 = async (m, w) => {
      if (V2[w.do]) { if (w.do === 'replace' && !known(w.n)) fail('TABLE_OR_VIEW_NOT_FOUND', `The table or view ${parts(w.n).map(q1).join('.')} cannot be found. Verify the spelling and correctness of the schema and catalog.\nIf you did not qualify the name with a schema, verify the current_schema() output, or qualify the name with the correct schema and catalog.\nTo tolerate the error on drop use DROP VIEW IF EXISTS or DROP TABLE IF EXISTS.`, null, '42P01'); return over(m, V2[w.do](w)); }
      if (w.do === 'append') return table(m, { ...w, mode: 'append' }); const r = uc.table(parts(w.n), C, null); const list = r.t.cols.map(x => q1(x.n)).join(', ');
      if (w.do === 'overwrite') return over(m, n => `INSERT INTO ${w.n} REPLACE WHERE ${w.c} SELECT ${list} FROM ${n}`);
      return over(m, n => r.t.part && r.t.part.length ? `INSERT INTO ${w.n} REPLACE USING (${r.t.part.map(q1).join(', ')}) SELECT ${list} FROM ${n}` : `INSERT OVERWRITE ${w.n} SELECT ${list} FROM ${n}`);
    };

    /* ---------- the catalog ---------- */
    const pat = p => { if (!p) return () => true; const r = new RegExp(`^(${String(p).split('|').map(x => x.trim().replace(/[.+^${}()[\]\\]/g, '\\$&').replace(/\*/g, '.*')).join('|')})$`, 'i'); return s => r.test(s); };
    const two = (n, d) => { const p = d ? [...parts(d), n] : parts(n); return p; };
    const tab = r => { const t = r.t; return { name: r.p[2], catalog: r.p[0], namespace: [r.p[1]], description: t.cmt || null, tableType: t.type === 'STREAMING_TABLE' || t.type === 'MATERIALIZED_VIEW' ? t.type : t.type || 'MANAGED', isTemporary: false }; };
    const tmp = k => ({ name: C.temp[k].n, catalog: null, namespace: [], description: null, tableType: 'TEMPORARY', isTemporary: true });
    const schemaAt = d => { const p = d ? parts(d) : [C.cat, C.sch]; const [a, b] = p.length > 1 ? p : [C.cat, p[0]]; const c = uc.cat(a); const s = c && uc.sch(c, b); if (!s) fail('SCHEMA_NOT_FOUND', `The schema ${[a, b].map(q1).join('.')} cannot be found. Verify the spelling and correctness of the schema and catalog.\nIf you did not qualify the name with a catalog, verify the current_schema() output, or qualify the name with the correct catalog.\nTo tolerate the error on drop use DROP SCHEMA IF EXISTS.`, null, '42704'); return { c, s }; };
    const fnOf = n => { const p = parts(n); if (p.length === 1) { const b = L.normFn ? L.normFn(p[0]) : null; const f = X.FN && X.FN[lc(p[0])]; if (f || b) return { name: lc(p[0]), catalog: null, namespace: null, description: (o.fnDoc && o.fnDoc(lc(p[0]))) || null, className: 'org.apache.spark.sql.catalyst.expressions.' + p[0], isTemporary: true }; if (C.tfn[lc(p[0])]) return { name: p[0], catalog: null, namespace: null, description: null, className: 'pyspark', isTemporary: true }; } const f = uc.full(p, C); const c = uc.cat(f[0]); const s = c && uc.sch(c, f[1]); const x = s && s.fn[lc(f[2])]; return x ? { name: x.n, catalog: f[0], namespace: [f[1]], description: x.cmt || null, className: x.lang === 'PYTHON' ? 'PYTHON' : 'SQL', isTemporary: false } : null; };
    const CAT = {
      currentCatalog: () => C.cat, currentDatabase: () => C.sch,
      listCatalogs: (_, p) => uc.cats().filter(c => pat(p)(c.n)).map(c => ({ name: c.n, description: c.cmt || null })),
      listDatabases: (_, p) => uc.schemas(uc.cat(C.cat)).filter(s => pat(p)(s.n)).map(s => ({ name: s.n, catalog: C.cat, description: s.cmt || null, locationUri: '' })),
      getDatabase: n => { const { c, s } = schemaAt(n); return { name: s.n, catalog: c.n, description: s.cmt || null, locationUri: '' }; },
      databaseExists: n => { try { schemaAt(n); return true; } catch (e) { return false; } },
      listTables: (d, p) => { const { c, s } = schemaAt(d); return [...Object.values(s.tbl).filter(t => pat(p)(t.n)).map(t => tab({ t, p: [c.n, s.n, t.n] })), ...Object.keys(C.temp).filter(k => k[0] !== '#' && pat(p)(k)).map(tmp)]; },
      getTable: n => { const p = parts(n); if (p.length === 1 && C.temp[lc(p[0])]) return tmp(lc(p[0])); return tab(uc.table(p, C, null)); },
      tableExists: (n, d) => { const p = two(n, d); if (p.length === 1 && C.temp[lc(p[0])]) return true; try { uc.table(p, C, null); return true; } catch (e) { return false; } },
      listColumns: (n, d) => { const p = two(n, d); const l = p.length === 1 && C.temp[lc(p[0])] ? E.from({ f: 'table', name: p }, null).cols : uc.table(p, C, null).t.cols; const t = p.length === 1 && C.temp[lc(p[0])] ? {} : uc.table(p, C, null).t; return l.map(c => ({ name: c.n, description: c.cmt || null, dataType: c.t, nullable: !c.nn, isPartition: (t.part || []).some(x => lc(x) === lc(c.n)), isBucket: false, isCluster: (t.clu || []).some && (t.clu || []).some(x => lc(x) === lc(c.n)) })); },
      getFunction: n => fnOf(n) || fail('UNRESOLVED_ROUTINE', `Cannot resolve routine ${parts(n).map(q1).join('.')} on search path [\`system\`.\`builtin\`, \`system\`.\`session\`, ${q1(C.cat)}.${q1(C.sch)}].`, null, '42883'),
      functionExists: (n, d) => !!fnOf(d ? `${d}.${n}` : n),
      listFunctions: (d, p) => { const { c, s } = schemaAt(d); return [...Object.keys(X.FN || {}).filter(pat(p)).map(n => ({ name: n, catalog: null, namespace: null, description: null, className: '', isTemporary: true })), ...Object.values(s.fn).filter(f => pat(p)(f.n)).map(f => ({ name: f.n, catalog: c.n, namespace: [s.n], description: f.cmt || null, className: '', isTemporary: false }))]; },
      dropTempView: n => { const k = lc(n); const h = !!C.temp[k]; D.drop(n); return h; }, dropGlobalTempView: () => noSrv('GLOBAL TEMPORARY VIEW'),
    };

    // streams write their batches like DataFrames; the history of a table names the query
    const sink = async (m, q) => {
      const w = { ...q.w, fmt: q.w.fmt, mode: q.mode === 'complete' ? 'overwrite' : 'append', opt: Object.fromEntries(Object.entries(q.w.opt).filter(([k]) => k !== 'checkpointlocation')) }; const f = lc(w.fmt || 'delta');
      if (!w.n && f !== 'delta') return save(m, w); if (!w.n) return save(m, { ...w, fmt: 'delta' }); const old = known(w.n); if (old && q.mode === 'complete') await over(m, n => `INSERT OVERWRITE ${w.n} BY NAME SELECT * FROM ${n}`); else await table(m, w);
      const t = known(w.n).t; const h = t.hist && t.hist[t.hist.length - 1]; if (h) { h.op = 'STREAMING UPDATE'; h.prm = { outputMode: q.mode[0].toUpperCase() + q.mode.slice(1), queryId: q.id, epochId: String(q.b), statsOnLoad: 'false' }; } return null;
    };
    const F = ST ? ST.make(ses, D, { sink }) : null;

    /* ---------- questions ---------- */
    const OP = {
      type: m => ({ t: typeOf(m.s) }), schema: m => ({ cols: D.schema(m.i) }), act: m => (ACT[m.kind] || o.more['act_' + m.kind])(m, { all, over, cols, enc, D }),
      // a query is checked at once and runs later; every other statement runs at once
      sql: async m => {
        const p = params(m.args) || {}; let st; try { st = L.parse(m.q); } catch (e) { throw L.finish(e, m.q); }
        if (st.s === 'query') { D.put([{ i: m.j, o: 'sql', q: m.q, prm: p }]); return { q: true, cols: D.schema(m.j) }; }
        const r = await o.run(m.q, { ln: m.ln, params: p, own: true }); return { cols: r.cols ? cols(r) : [], rows: r.cols ? enc(r) : [] };
      },
      write: async m => { if (F && F.isStream(m.i)) fail('CALL_ON_STREAMING_DATASET_UNSUPPORTED', 'The method `write` can not be called on streaming Dataset/DataFrame.', null, '42KDE'); const w = { ...m.w, opt: Object.fromEntries(Object.entries(m.w.opt || {}).map(([k, v]) => [/^delta\./i.test(k) ? k : lc(k), v])) }; if (w.to === 'into') await into(m, w); else if (w.to === 'v2') await v2(m, w); else await (w.to === 'table' ? table : save)(m, w); return {}; },
      // MERGE and other statements with a DataFrame as source: "#1" stands for its name
      stmt: async m => { const r = m.i === undefined ? await o.run(m.q, { ln: m.ln }) : await over(m, n => m.q.replace(/#1\b/g, () => n)); return { cols: r.cols ? cols(r) : [], rows: r.cols ? enc(r) : [] }; },
      view: m => { const p = parts(q1(m.n)); if (!/^\w+$/.test(m.n) || p.length > 1) fail('_LEGACY_ERROR_TEMP_1321', `Invalid view name: ${m.n}.`, null, '42602'); if (!m.replace && C.temp[lc(m.n)]) fail('TEMP_TABLE_OR_VIEW_ALREADY_EXISTS', `Cannot create the temporary view ${q1(m.n)} because it already exists.\nChoose a different name, drop or replace the existing view,  or add the IF NOT EXISTS clause to tolerate pre-existing views.`, null, '42P07'); D.top(m.i); D.view(m.n, m.i); return {}; },
      temp: m => ({ n: D.temp(m.i) }), dropview: m => { D.drop(m.n); return {}; },
      explain: async m => { const k = { simple: '', extended: 'EXTENDED ', formatted: 'FORMATTED ', cost: 'COST ', codegen: 'CODEGEN ' }[m.mode]; if (k === undefined) fail('_LEGACY_ERROR_TEMP_3049', `Unknown explain mode: ${m.mode}. Accepted explain modes are 'simple', 'extended', 'codegen', 'cost', 'formatted'.`, null, '22023'); const n = D.temp(m.i); try { return { text: ses.run(`EXPLAIN ${k}SELECT * FROM \`${n}\``).rows.map(r => r[0]).join('\n') }; } finally { D.drop(n); } },
      quantile: async m => { const q = m.cols.map(c => { const e = L.parse('SELECT ' + q1(c)).q.items[0].e; return S(e); }); const r = await over(m, n => `SELECT ${q.map(c => `percentile_approx(${q1(c)}, array(${m.ps.map(p => p + 'D').join(', ')}), 1000000)`).join(', ')} FROM ${n}`); return { v: r.rows[0].map(l => l === null ? [] : l.map(Number)) }; },
      files: m => { C.reads = new Set(); D.top(m.i); return { v: [...C.reads].filter(x => /^file:/.test(x)).map(x => 'dbfs:' + x.slice(5)) }; }, streaming: m => ({ v: !!F && F.isStream(m.i), i: m.i }), stream: m => F.ask(m),
      cache: m => { if (o.cache && o.cache()) return {}; if (!m.on) return {}; return noSrv('PERSIST TABLE'); }, no: m => noSrv(m.what),
      conf: m => { const k = m.k; if (m.set !== undefined) { ses.run(`SET ${q1(k)} = ${sq(m.set)}`); return {}; } if (m.all) return { v: Object.fromEntries(ses.run('SET').rows.map(r => [r[0], String(r[1])])) }; if (m.unset) { try { ses.run(`RESET ${q1(k)}`); } catch (e) { if (!e.sql) throw e; } return {}; } const v = String(ses.run(`SET ${q1(k)}`).rows[0][1]); if (v !== '<undefined>') return { v }; if (m.d !== undefined) return { v: m.d }; return fail('CONFIG_NOT_AVAILABLE', `Configuration ${k} is not available.`, null, '42K0I'); },
      cat: async m => { const [a, b] = m.a || []; if (m.f === 'use') { ses.run(m.a[0]); return {}; } return { v: CAT[m.f](a, b) }; },
      udf: m => { C.tfn[lc(m.n)] = { n: m.n, py: m.id }; return {}; },
      // a table function of Python for SELECT * FROM name(...)
      udtf: m => { (C.tvfs = C.tvfs || {})[lc(m.n)] = (e, { val, plan, nm }) => { const a = e.args.map(x => x.q || x.x === 'sub' ? null : { v: val(x), t: E.comp(x, E.SC([])).t }); const k = Object.entries(nm).map(([n, x]) => [n, { v: val(x), t: E.comp(x, E.SC([])).t }]); const w = x => DF.enc(x.t)(x.v); const t = e.args.filter(x => x.q || x.x === 'sub').map(x => plan(x.q)); const c = m.cols; if (!c) fail('INVALID_PARAMETER_VALUE', `The function ${q1(m.n)} finds its columns with analyze(). Call it in Python.`, e.pos, '22023'); const f = c.map(x => DF.dec(L.normType(x[1]) || x[1])); return { cols: c.map(x => ({ n: x[0], t: L.normType(x[1]) || x[1] })), op: 'PythonUDTF', rows: () => C.py.table('u' + m.id, { id: m.id, kind: 'table', cols: t.map(p => p.cols.map(x => [x.n, DF.typ(x.t)])), keys: [], out: c, calls: [{ rows: t.map(p => p.run().map(r => p.cols.map((x, i) => DF.enc(x.t)(r[i])))), args: a.map(x => x && [DF.typ(x.t), w(x)]), named: k.map(([n, x]) => [n, DF.typ(x.t), w(x)]) }] }).map(r => f.map((g, i) => g(r[i]))) }; }; return {}; },
    };
    // one message: what it brings along first, then the question itself
    const handle = async m => {
      if (m.free) D.free(m.free); if (m.fns && C.py) C.py.def(m.fns.map(f => ({ ...f, ret: f.ret && (L.normType(f.ret) || f.ret) }))); if (m.nodes) D.put(m.nodes);
      const f = OP[m.op] || (o.more && o.more[m.op]); if (!f) fail('INTERNAL_ERROR', `Unknown operation ${m.op}.`, null, 'XX000');
      return o.data(() => f(m, { D, all, over, cols, enc, params }));
    };
    const errOf = e => !e || !e.sql ? { cls: 'INTERNAL_ERROR', msg: String((e && e.message) || e), state: 'XX000' } : { cls: e.cls, msg: e.msg, state: e.state || L.STATE[String(e.cls).split('.')[0]] || '', full: e.whole || (e.done ? e.message : L.text(e)), py: e.kind };
    return { handle, errOf, D };
  };
  return { serve, typeOf };
};
const DXDFX = DXDFX_SRC(DXL, DXF, DXUC, DXDF, DXDFS);
