// Tests of the SQL engine of SAP Databricks, without a browser. Run: node tests/sql.js [group filter]
// tests/sql.txt holds groups (=== name), statements (> ...) and the expected output below each statement.
// A line "? table: question" is a question in words for the planner in js/dbx-nl.js. Each group starts with fresh sample data. After an intended change: node tests/sql.js --write, then read the diff in git.
const fs = require('fs');
const path = require('path');

const JS = path.resolve(__dirname, '..', 'js'); const FILE = path.join(__dirname, 'sql.txt');
const ENGINE = ['dbx-gen', 'dbx-sql-lang', 'dbx-sql-fn', 'dbx-sql-fx', 'dbx-tags', 'dbx-uc', 'dbx-sql', 'dbx-sql-st', 'dbx-file', 'dbx-nl'];
const src = ENGINE.map(f => fs.readFileSync(path.join(JS, f + '.js'), 'utf8').replace("'use strict';", '')).join('\n');
const { DXG, DXF, DXUC, DXFI, DXSQL, DXNL } = new Function(src + '\nreturn { DXG, DXF, DXUC, DXFI, DXSQL, DXNL };')();
const ME = 'alex.archer@bestrun.example'; const NOW = Date.UTC(2026, 11, 22, 9, 0);

// the sample account of the app with two shared data products
function session() {
  const ws = [{ id: '1001', key: 'bestrun-ml', name: 'bestrun-ml' }, { id: '1002', key: 'bestrun-finance', name: 'bestrun-finance' }];
  const acc = { id: 'dbx', at: '2026-08-03T07:48:00Z', meta: { name: 'metastore_eu' }, users: [{ mail: ME, admin: true }, { mail: 'dana.cole@bestrun.example' }], ws };
  const share = (dp, cols, pk) => { const n = dp.toLowerCase(); return { dp, share: n + '_share', prov: 'SAP S/4HANA', cmt: dp, at: Date.UTC(2026, 8, 1), schemas: { [n]: { [n]: { cmt: dp, cols: DXG.cols(cols), pk: pk ? { n: n + '_pk', cols: pk } : null, tags: {}, src: dp } } } }; };
  const shares = { companycode_share: share('CompanyCode', 'CompanyCode string,CompanyCodeName string,CityName string,Country string,Currency string', ['CompanyCode']), cashflow_share: share('CashFlow', 'CompanyCode string,PostingDate date,AmountInCompanyCodeCurrency decimal(23|2),CompanyCodeCurrency string,HouseBank string,PlanningLevel string') };
  const memory = () => { const m = new Map(); return { get: k => m.get(k), put: (k, v) => m.set(k, v), del: k => m.delete(k) }; };
  const known = [ME, 'dana.cole@bestrun.example', 'data-scientists', 'finance-analysts', 'account users'];
  const env = { store: DXFI.store, region: 'aws:eu-central-1', uc: DXUC.seed(acc, true), shares, ws: ws[0], me: ME, admin: true, metaAdmin: true, groups: { 'data-scientists': [ME] }, now: () => NOW, rows: memory(), file: memory(), sys: () => [], principal: n => known.includes(n) };
  const uc = DXUC.make(env); const files = DXFI.make(uc); const ses = DXSQL.make({ uc, cat: 'bestrun_ml', sch: 'default', user: ME, src: { k: 'QUERY', n: 'Test', id: 't1' } });
  ses.C.files = files; uc.files = files;
  return { env, uc, ses };
}
// steps that have no statement: "! name" in tests/sql.txt
const STEPS = {
  tags: s => { s.env.uc.gtags = { pii: { cmt: 'x', vals: ['name', 'city'], assign: [] }, area: { cmt: '', vals: [], assign: [] } }; },
  'read-only': s => { s.env.uc.cats.bestrun_ml.bindRo = ['bestrun-ml']; },
};
const ROWS = 8;
const steady = t => t.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '<uuid>').replace(/(TimeMs -> )\d+/g, '$1<ms>').replace(/ +$/gm, '');
function run(s, sql) {
  try {
    const r = s.ses.run(sql);
    if (r.ok) return 'OK' + (r.msg ? ' ' + r.msg : '');
    return [r.cols.map(c => `${c.n}:${c.t}`).join(' | '), ...r.rows.slice(0, ROWS).map(x => x.map((v, i) => DXF.str(v, r.cols[i].t)).join(' | ')), ...(r.rows.length > ROWS ? [`... ${r.rows.length} rows`] : [])].join('\n');
  } catch (e) { if (!e.sql) throw e; return 'ERROR ' + e.message; }
}
// "? table: question" is a question in words: the statement that the app writes for it, its result and the sentence about it
function asked(s, text) {
  const i = text.indexOf(':'); const p = text.slice(0, i).split('.'); const t = s.uc.get('TABLE', p); const some = s.ses.run(`SELECT * FROM ${p.join('.')} LIMIT 1000`);
  const P = DXNL.plan(text.slice(i + 1).trim(), DXNL.table({ p, cols: t.cols, rows: some.rows, pk: t.pk && t.pk.cols, fks: t.fks, cmt: t.cmt })); if (!P.known) return `not understood: ${P.miss.join(', ')}`;
  const sql = DXNL.sql(P); return [sql.replace(/\s*\n\s*/g, ' '), run(s, sql), DXNL.say(P, s.ses.run(sql)).replace(/\n+/g, ' '), ...P.notes, ...(P.miss.length ? [`not found: ${P.miss.join(', ')}`] : [])].join('\n');
}

const write = process.argv.includes('--write'); const only = process.argv.slice(2).find(a => a[0] !== '-') || '';
const groups = []; let g = null; let st = null;
fs.readFileSync(FILE, 'utf8').split('\n').forEach(l => {
  if (l.startsWith('=== ')) { groups.push(g = { name: l.slice(4), list: [] }); st = null; } else if (/^[>!?] /.test(l)) g.list.push(st = { k: l[0], step: l[0] === '!' && l.slice(2), sql: l.slice(2).replace(/⏎/g, '\n'), want: [] }); else if (st && l.startsWith('   ')) st.want.push(l.slice(3));
});
let bad = 0; let n = 0;
groups.forEach(x => {
  if (!write && !x.name.includes(only)) return;
  const s = session();
  x.list.forEach(t => {
    if (t.step) { STEPS[t.step](s); return; }
    n++; let got; try { got = steady((t.k === '?' ? asked : run)(s, t.sql)); } catch (e) { got = 'CRASH ' + e.stack.split('\n').slice(0, 4).join('\n'); }
    if (write) { t.want = got.split('\n'); return; }
    if (got !== t.want.join('\n')) { bad++; const w = t.want; const h = got.split('\n'); const i = Math.max(0, h.findIndex((y, j) => y !== w[j])); console.log(`FAIL [${x.name}] ${t.sql.slice(0, 160)}\n   expected: ${String(w[i]).slice(0, 220)}\n   result:   ${String(h[i]).slice(0, 220)}`); }
  });
});
if (write) { fs.writeFileSync(FILE, groups.map(x => `=== ${x.name}\n` + x.list.map(t => t.step ? `! ${t.step}` : `${t.k} ${t.sql.replace(/\n/g, '⏎')}\n${t.want.map(l => '   ' + l).join('\n')}`).join('\n')).join('\n\n') + '\n'); console.log(`${n} statements written`); process.exit(0); }
console.log(`${n - bad}/${n} statements passed`);
process.exit(bad ? 1 : 0);
