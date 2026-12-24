// The sample account of SAP Databricks for tests without a browser: two workspaces and two shared data products.
// Used by tests/sql.js, tests/code.js and tests/llm.js. E = { DXG, DXUC, DXFI, DXSQL } (the engine), result: a function that makes a new account with a SQL session.
const ME = 'alex.archer@bestrun.example'; const NOW = Date.UTC(2026, 11, 22, 9, 0);

module.exports = ({ DXG, DXUC, DXFI, DXSQL }) => () => {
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
};
module.exports.ME = ME;
