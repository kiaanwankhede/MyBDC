// Click-through tests of SAP Databricks, loaded by flows.js. The SQL engine has its own tests in sql.js.
module.exports = test => {
  const WS = '#/dbx/bestrun-ml/';
  const D = (h, p) => {
    const d = {
      async start(route, o = {}) { // log in like the practice user and open the first workspace
        await h.fresh('#/dbx'); await p.click('#dUseMe'); await p.click('#dCont'); await p.click('#dSso'); await p.click('text=bestrun-ml'); await h.wait(300);
        if (o.wh) { await p.evaluate(() => { const w = DX.ctx().ws; DX.wh.start(w, DX.wh.def(w)); }); await h.wait(4300); }
        if (route) await d.go(route); },
      async go(route) { await p.evaluate(r => { location.hash = r; }, WS + route); await h.wait(350); },
      text: (sel = '.main') => p.evaluate(s => { const l = [...document.querySelectorAll(s)].filter(e => e.offsetParent || e.getClientRects().length); return l.map(e => e.innerText).join('\n'); }, sel),
      async has(str, sel) { for (let i = 0; ; i++) { const t = await d.text(sel); if (t.includes(str)) return; if (i > 15) throw new Error(`expected "${str}" in ${sel || 'the page'}, found: ${t.replace(/\s+/g, ' ').slice(0, 200)}`); await h.wait(200); } },
      async not(str, sel) { const t = await d.text(sel); if (t.includes(str)) throw new Error(`did not expect "${str}" in ${sel || 'the page'}`); },
      async note(str) { await d.has(str, '.dnote'); await p.evaluate(() => document.querySelectorAll('.dnote button').forEach(b => b.click())); await h.wait(150); },
      async click(sel) { await p.click(sel); await h.wait(250); },
      async fill(sel, v) { await p.fill(sel, v); await h.wait(80); },
      async ok() { await d.click('.ddlg footer .db-primary, .ddlg footer .db-danger'); },
      async item(t) { await d.click(`.dmenu .dmi >> text=${t}`); },
      async pick(sel, t) { await p.click(sel); await h.wait(150); await p.click(`[role=option] >> text=${t}`); await h.wait(150); },
      async tab(t) { await d.click(`.dtabs >> text=${t}`); },
      async esc() { await p.keyboard.press('Escape'); await h.wait(150); },
      async hash(str) { const x = await p.evaluate(() => decodeURIComponent(location.hash)); if (!x.includes(str)) throw new Error(`expected the address ${str}, found ${x}`); },
      // runs statements like the pages do and returns the rows or the error text of the last one
      sql: (...l) => p.evaluate(async l => { const w = DX.ctx().ws; let o; for (const sql of l) { const r = await DX.query({ ws: w, wh: DX.wh.def(w).id, ses: DX.ses(w, 'test', { src: { k: 'UI', n: '', id: '' } }), sql, quiet: true, fast: true }).p; o = r.err ? r.err.m : r.r ? r.r.rows : []; } return typeof o === 'string' ? o : JSON.stringify(o); }, l),
      // the SQL editor: types a statement, runs it and waits for the end
      async type(t) { await p.click('.cm-content'); await p.keyboard.press('Control+a'); await p.keyboard.type(t); await p.keyboard.press('Escape'); await h.wait(400); },
      async run() { await p.click('.dqrn'); await h.wait(300); for (let i = 0; i < 40 && await p.$('.dqrun'); i++) await h.wait(200); await h.wait(250); },
      async other(route) { await p.evaluate(r => { const w = DX.allWs().map(x => x.w || x).find(x => x.name === 'bestrun-finance'); location.hash = DX.href(r, w); }, route); await h.wait(500); },
      async same(a, b, what) { if (a !== b) throw new Error(`${what}: expected ${b}, found ${String(a).slice(0, 200)}`); },
    };
    return d;
  };
  const dbx = (name, fn) => test('databricks: ' + name, (h, p) => fn(D(h, p), h, p));

  dbx('log in, home, recents, theme, workspaces', async (d, h, p) => {
    await h.fresh('#/dbx'); await d.fill('#dMail', 'nobody@bestrun.example'); await d.click('#dCont'); await d.has('Log in'); await d.click('#dUseMe'); await d.click('#dCont'); await d.click('#dSso'); await d.has('bestrun-finance'); await d.click('text=bestrun-ml'); await d.has('Catalog', '#dnav');
    await d.go('explore/data/bestrun_ml/procurement/supplier_contacts'); await d.go('recents'); await d.has('supplier_contacts');
    await d.click('#dWs'); await d.click('.dlayer >> text=bestrun-finance'); await d.hash('bestrun-finance'); await d.click('#dMe'); await d.click('.dlayer >> text=Log out'); await d.has('Log in');
  });

  dbx('data product from the cockpit', async (d, h, p) => {
    await d.start(); await d.go('explore/data/companycode_share'); await d.has('companycode'); const id = await p.evaluate(() => S.acc.find(r => r.target === 'dbx' && r.inst === 'Installed').id);
    await h.go('#/bdc/access?tab=agr&id=' + id); await h.wait(400); await h.btn('Open Data Product'); await h.has('companycode_share', 'dlg'); await h.btn('Open in SAP Databricks', h.dlg()); await d.hash('bestrun-ml/explore/data/companycode_share'); await d.has('Data product', '.main').catch(() => d.has('data product', '.main'));
    await h.go('#/bdc/landscape'); await p.click('a[title*="accounts.databricks"]'); await d.hash('#/dbx');
  });

  dbx('catalog explorer: schema, volume, upload, table', async (d, h, p) => {
    await d.start('explore/data/bestrun_ml', { wh: true }); await d.click('#dNewSch'); await d.ok(); await d.has('is required', '.ddlg'); await d.fill('#dSchName', 'sales plan'); await d.ok(); await d.has('must not contain', '.ddlg'); await d.fill('#dSchName', 'sales_plan'); await d.ok(); await d.hash('bestrun_ml/sales_plan');
    await d.click('.main >> text=Create'); await d.item('Volume'); await d.fill('#dVolName', 'landing'); await d.ok(); await d.hash('sales_plan/landing'); await d.click('#dMkdir'); await d.fill('.ddlg input', '2026'); await d.ok(); await d.has('2026', 'table.dt');
    await d.click('#dVolUp'); await p.setInputFiles('.ddlg input[type=file]', { name: 'plan.csv', mimeType: 'text/csv', buffer: Buffer.from('region,month,amount\nEMEA,2026-01-01,1200.5\nAPJ,2026-01-01,800\nEMEA,2026-02-01,1300\n') }); await h.wait(400); await d.ok(); await d.has('plan.csv', 'table.dt');
    await d.go('add/table'); await p.setInputFiles('input[type=file]', { name: 'targets.csv', mimeType: 'text/csv', buffer: Buffer.from('region,target\nEMEA,5000\nAPJ,3000\n') }); await d.has('EMEA'); await d.click('#dFfGo'); await h.wait(1500); await d.hash('/targets'); await d.has('target');
    await d.same(await d.sql("CREATE TABLE bestrun_ml.sales_plan.plan AS SELECT * EXCEPT (_rescued_data) FROM read_files('/Volumes/bestrun_ml/sales_plan/landing/plan.csv')", 'SELECT region, sum(amount) FROM bestrun_ml.sales_plan.plan GROUP BY 1 ORDER BY 1'), '[["APJ",800],["EMEA",2500.5]]', 'sum of the plan');
    await d.go('explore/data/bestrun_ml/sales_plan/plan?tab=sample'); await d.has('1200.5'); await d.tab('History'); await d.has('CREATE TABLE AS SELECT'); await d.tab('Details'); await d.has('MANAGED'); await d.has('Enabled');
    await d.click('#dObjMenu'); await d.item('Delete'); await d.ok(); await d.hash('bestrun_ml/sales_plan'); await d.not('plan\n', 'table.dt'); await d.same(await d.sql('UNDROP TABLE bestrun_ml.sales_plan.plan', 'SELECT count(*) FROM bestrun_ml.sales_plan.plan'), '[[3]]', 'rows after undrop');
  });

  dbx('table page: comments, tags, lineage, questions', async (d, h, p) => {
    await d.start('explore/data/samples/bakehouse/sales_transactions?tab=sample', { wh: true }); await h.wait(1500); await d.fill('#sdAsk', 'Which customers have more than 15 transactions?'); await p.keyboard.press('Enter'); await h.wait(3500); await d.has('customerID'); await d.click('#sdHow'); await d.has('HAVING'); await d.fill('#sdAsk', 'What is the weather?'); await d.click('#sdGo'); await h.wait(1500);
    await d.sql('CREATE TABLE bestrun_ml.default.orders AS SELECT 1 AS order_id, current_date() AS order_date'); await d.go('explore/data/bestrun_ml/default/orders'); await d.click('#dAiCols'); await h.wait(1300); await d.click('#dAiAll'); await d.note('Comments saved'); await d.click('#dErd').catch(() => {}); await d.esc();
    await d.click('#dTags'); await d.esc(); await d.go('explore/data/bestrun_ml/cash_flow/prepared_cash_flow_time_series?tab=lineage'); await d.has('cashflow'); await d.click('#dLinGraph'); await h.wait(500); await d.has('Cash Flow Preparation', '.ddlg, .dgwrap, .main');
  });

  dbx('permissions and roles', async (d, h, p) => {
    await d.start('explore/data/bestrun_ml/procurement/supplier_contacts?tab=permissions'); await d.click('#dGrant'); await p.click('.ddlg .dsel'); await h.wait(150); await p.click('[role=option] >> text=finance-analysts'); await h.wait(100); await p.click('.ddlg header'); await p.click('.ddlg .dchk >> text=SELECT'); await d.click('#dGrantOk'); await d.has('finance-analysts', 'table.dt');
    await d.click('#dWs'); await p.hover('#dRoles'); await h.wait(300); await d.item('data-scientists'); await d.has('data-scientists', '#dWs'); await d.same(await p.evaluate(() => DX.me(DX.ctx().ws)), 'data-scientists', 'active role'); await d.go('explore/data/bestrun_ml?tab=permissions'); await d.has('data-scientists', 'table.dt');
    await d.go('settings/identity/groups'); await d.not('Add group'); await d.click('#dWs'); await p.hover('#dRoles'); await h.wait(300); await d.item('Alex Archer'); await d.go('settings/identity/groups'); await d.click('#idAdd'); await d.click('#adNew'); await d.fill('#adName', 'role-finance'); await d.click('#adOk'); await d.hash('role-finance');
    await d.click('#gmAdd'); await d.pick('#amSel', 'Dana Cole'); await d.click('.ddlg header'); await d.click('#amOk'); await d.has('Dana Cole', 'table.dt'); await d.go('settings/identity/users'); await d.click('text=Alex Archer'); await d.click('#idDel'); await d.ok(); await h.wait(200); await d.go('settings/identity/users'); await d.has('Alex Archer', 'table.dt');
  });

  dbx('governed tags, policy, classification', async (d, h, p) => {
    await d.start('explore/tags', { wh: true }); await d.click('#gtCreate'); await d.fill('#gtKey', 'sensitivity'); await d.fill('.dgtv input >> nth=0', 'low'); await d.fill('.dgtv input >> nth=1', 'high'); await d.fill('.dgtv input >> nth=2', 'secret'); await d.click('#gtNew'); await d.hash('sensitivity'); await d.has('secret');
    const T = 'bestrun_ml.procurement.supplier_contacts'; await d.same(await d.sql(`CREATE FUNCTION bestrun_ml.default.hide(v STRING) RETURNS STRING RETURN '***'`, `ALTER TABLE ${T} ALTER COLUMN email SET TAGS ('sensitivity' = 'wrong')`).then(x => /not an allowed|allowed|wrong/i.test(x)), true, 'a value that is not allowed');
    await d.sql(`ALTER TABLE ${T} ALTER COLUMN email SET TAGS ('sensitivity' = 'high')`, `CREATE POLICY hide_secret ON SCHEMA bestrun_ml.procurement COLUMN MASK bestrun_ml.default.hide TO \`account users\` FOR TABLES MATCH COLUMNS has_tag_value('sensitivity', 'high') AS c ON COLUMN c`); await d.same(await d.sql(`SELECT DISTINCT email FROM ${T}`), '[["***"]]', 'masked values');
    await d.go('explore/data/bestrun_ml/procurement/supplier_contacts'); await d.has('hide', 'table.dt'); await d.tab('Policies'); await d.has('hide_secret'); await d.go('explore/classification'); await d.click('#dclCfg2'); await d.click('.ddlg th .dchk'); await d.click('#dclEnable'); await h.wait(1500); await d.go('explore/classification?catalog=*'); await d.has('email_address');
  });

  dbx('sharing: share, recipient, mount', async (d, h, p) => {
    await d.start('explore/sharing?tab=by-me', { wh: true }); await d.click('#shNew'); await d.fill('#shName', 'supplier share').catch(() => {}); await d.go('explore/shares/company_code_clustering_share'); await d.has('clustering.company_code_clusters'); await d.tab('Recipients'); await d.has('sap-business-data-cloud'); await d.go('explore/sharing?tab=by-me&view=recipients'); await d.click('#shNewRec'); await d.fill('#rcName', 'partner_x'); await d.esc();
    await d.go('explore/data/companycode_share'); await d.click('#dObjMenu'); await d.item('Delete'); await d.ok(); await h.wait(300); await d.go('explore/providers/he4_400_bestrun'); await d.click('table.dt tbody tr:has-text("companycode") button >> text=Mount to catalog'); await d.fill('#mtName', 'company_codes'); await d.click('#mtOk'); await h.wait(300);
    await d.same(await d.sql('SELECT count(*) > 10 FROM company_codes.companycode.companycode'), '[[true]]', 'rows of the mounted share');
  });

  dbx('external location with the AWS quickstart', async (d, h, p) => {
    await d.start('explore/external/locations'); await d.click('#exNew'); await d.click('#elNext'); await d.click('#qsGen'); await d.fill('#qsUrl', 'gs://xx'); await d.click('#qsGo'); await d.has('s3://', '.ddlg'); await d.fill('#qsUrl', 's3://bestrun-partner-exchange'); const tok = await p.inputValue('#qsTok'); await d.click('#qsGo'); await h.wait(300); await d.hash('#/aws/stack');
    await p.fill('#awTok', tok); await p.click('#awOk'); await p.click('#awMake'); await h.wait(11500); await p.click('#awBack'); await h.wait(500); await d.has('bestrun-partner-exchange'); await d.click('#elTest'); await h.wait(1800); await d.not('Failed', '.ddlg'); await d.esc();
  });

  dbx('search', async (d, h, p) => {
    await d.start(); await p.keyboard.press('Control+p'); await h.wait(300); await p.keyboard.type('supplier'); await h.wait(300); await d.has('supplier_contacts', '.dlayer, .dpop'); await p.keyboard.press('Enter'); await h.wait(400);
    await d.go('search?q=' + encodeURIComponent('type:table owner:sam.ito@bestrun.example')); await d.has('supplier_contacts', '.dsrb'); await d.go('search?q=' + encodeURIComponent('zzzz')); await d.has('zzzz');
  });

  dbx('settings: preferences, tokens, SQL parameters, format', async (d, h, p) => {
    await d.start('settings/preferences'); await d.pick('#setTheme', 'Prefer dark'); await d.same(await p.evaluate(() => document.body.dataset.dtheme), 'dark', 'theme'); await d.go('settings/compute/warehouses'); await d.fill('#spTxt', 'ANSI_MODE maybe'); await d.click('#spSave'); await d.has('ANSI_MODE'); await d.fill('#spTxt', 'ANSI_MODE false'); await d.click('#spSave');
    await p.evaluate(() => { const w = DX.ctx().ws; DX.wh.start(w, DX.wh.def(w)); }); await h.wait(4300); await d.same(await d.sql('SELECT 1/0, cast("x" AS INT)'), '[[null,null]]', 'ANSI mode off');
    await d.same(await p.evaluate(() => DX.fmt('select a,b from t where a=1 order by b')), 'select\n  a,\n  b\nfrom\n  t\nwhere\n  a = 1\norder by\n  b', 'formatted statement'); await d.go('settings/appearance'); await d.fill('#wlText', 'Development'); await d.click('#wlSave'); await d.has('Development', '#dtop');
    for (const r of ['settings/preferences', 'settings/notifications', 'settings/developer', 'settings/linked-accounts', 'settings/security', 'settings/compute', 'settings/compute/packages', 'settings/development', 'settings/advanced', 'settings/previews']) { await d.go(r); if ((await d.text()).length < 60) throw new Error('empty page ' + r); }
  });

  dbx('base environment for Python', async (d, h, p) => {
    await d.start('settings/compute/environments'); await d.click('#evNew'); await d.fill('#evName', 'forecasting'); await d.click('#evBrowse'); await h.wait(300); await d.click('.dpfi >> text=bestrun_ml'); for (const x of ['default', 'files', 'environments', 'forecasting.yaml']) { await p.dblclick(`.dpfi >> text=${x}`).catch(() => {}); await h.wait(250); if (!(await p.$('#pfOk'))) break; }
    if (await p.$('#pfOk')) await d.click('#pfOk'); await d.click('#evOk'); await d.has('forecasting', 'table.dt');
  });

  dbx('sql editor: run, error, save, versions', async (d, h, p) => {
    await d.start('sql/editor', { wh: true }); await d.click('text=Create new query'); await h.wait(500); await d.type('SELECT Country, count(*) AS n\nFROM companycode_share.companycode.companycode\nGROUP BY Country'); await d.run(); await d.has('Country', '.dqres'); await d.has('rows', '.dqres');
    await p.click('.cm-content'); await p.keyboard.press('Control+s'); await h.wait(400); await p.fill('.ddlg input >> nth=0', 'Companies per country'); await d.ok(); await d.has('Companies per country', '.dqtabs'); await d.type('SELECT Countri FROM companycode_share.companycode.companycode'); await d.run(); await d.has('UNRESOLVED_COLUMN', '.dqres');
    await d.type('SELECT 1 AS a;\nSELECT 2 AS b;\nCREATE OR REPLACE TEMPORARY VIEW v AS SELECT 5 AS z;\nSELECT z FROM v'); await d.run(); await d.has('z', '.dqres'); await p.click('.cm-content'); await p.keyboard.press('Control+s'); await h.wait(400); await d.click('.dqr.r .db[data-tip="Version history"]'); await d.has('alex.archer@bestrun.example', '.dqs.r');
    const n = await p.evaluate(() => DX.ob.all(DX.ctx().ws)[location.hash.split('/').pop()].vers.length); if (n < 1) throw new Error('no version was kept'); await d.go('sql/queries'); await d.has('Companies per country');
  });

  dbx('sql editor: parameters, split view, share, comment', async (d, h, p) => {
    await d.start('sql/editor', { wh: true }); await d.click('text=Create new query'); await h.wait(500); await d.type("SELECT CompanyCode, Country FROM companycode_share.companycode.companycode WHERE Country = :country"); await h.wait(400); await p.fill('.dpw input >> nth=0', 'DE'); await p.keyboard.press('Enter'); await h.wait(1800); await d.has('DE', '.dqres');
    await d.click('.dqr.l .db >> nth=0'); await d.click('.dqs.l .dtr >> text=Net cash flow per company'); await h.wait(600); await p.click('.dqtab >> nth=0', { button: 'right' }); await h.wait(200); await d.has('Close', '.dmenu'); await d.esc(); await d.click('[id^=qShare]'); await d.has('Can Manage', '.ddlg'); await d.esc();
    await d.click('[id^=qCm]'); await h.wait(300); await d.has('omment', '.dqs.r'); await p.keyboard.press('Control+Shift+P'); await h.wait(300); await p.keyboard.type('format'); await h.wait(200); await d.has('ormat', '.ddlg'); await d.esc();
  });

  dbx('query schedules', async (d, h, p) => {
    await d.start('sql/editor', { wh: true }); await d.click('.dqr.l .db >> nth=0'); await d.click('.dqs.l .dtr >> text=Net cash flow per company'); await h.wait(500); await d.click('[id^=qSch]'); await d.click('#qsAdd'); await d.click('#dRaw'); await p.fill('#dCron input, input#dCron', '*/5 * * * * ?'); await h.wait(200); await d.ok(); await d.note('chedule'); await h.wait(6500);
    const r = await p.evaluate(() => { const w = DX.ctx().ws; const q = Object.values(w.obj).find(x => x.sched && x.sched.length); const x = w.qh.find(y => y.cli === 'Databricks SQL Query Schedule'); return [q ? q.sched[0].cron : '', x ? x.st : 'no run']; }); await d.same(r.join(' '), '*/5 * * * * ? FINISHED', 'schedule and run');
    // a run that was missed while the page was closed is made up once
    await d.same(await p.evaluate(async () => { const w = DX.ctx().ws; const q = Object.values(w.obj).find(x => x.sched && x.sched.length); const s = q.sched[0]; s.cron = '0 0 * * * ?'; s.next = Date.now() - 5 * 36e5; const n = w.qh.length; await new Promise(f => setTimeout(f, 2500)); return w.qh.length - n; }), 1, 'missed runs');
  });

  dbx('charts of a result', async (d, h, p) => {
    await d.start('sql/editor', { wh: true }); await p.evaluate(() => DX.sqlOpen('SELECT o_orderdate, o_orderpriority, o_totalprice FROM samples.tpch.orders', { run: true, name: 'Orders' })); await h.wait(2600); await d.click('[id^=qAdd]'); await d.item('Visualization'); await h.wait(500); await d.pick('#v_by', 'o_orderpriority'); await d.click('.dvtabs [data-k=tab-x]'); await p.fill('[data-k=v-xn]', 'Order month'); await h.wait(200);
    for (const t of ['Line', 'Area', 'Pie', 'Histogram', 'Heatmap', 'Pivot table', 'Counter', 'Bar']) { await d.click('#v_type'); await p.evaluate(t => { const o = [...document.querySelectorAll('.dpop .dso')].find(x => x.innerText.trim() === t); if (!o) throw new Error('no chart type ' + t); o.click(); }, t); await h.wait(350); if (!(await p.evaluate(() => document.querySelector('.dvd svg, .dvd table, .dvd canvas, .dvd .dvct')))) throw new Error('nothing is drawn for ' + t); }
    await d.click('#v_save'); await h.wait(600); await d.same(await p.evaluate(() => { const q = Object.values(DX.ctx().ws.obj).find(x => x.n === 'Orders'); return q.viz.map(v => v.t).join(); }), 'bar', 'saved chart');
  });

  dbx('queries list, query history, query profile', async (d, h, p) => {
    await d.start('sql/queries', { wh: true }); await d.click('.dpill >> text=All queries'); await d.has('sam.ito@bestrun.example'); await d.fill('#qlF', 'monthly'); await h.wait(300); await d.not('Companies per cluster', 'table.dt'); await d.go('sql/history'); await d.has('Started at', '.dyht'); await d.click('.dyht tr:has-text("SELECT CompanyCode") .dysq >> nth=0'); await h.wait(700); await d.has('Query wall-clock duration', '.ddlg'); await d.click('#qpLong'); await h.wait(600); if (!(await p.$('.dyop'))) throw new Error('no operators in the profile'); await d.esc();
    await d.sql('SELECT 1'); await d.other('sql/history?status=FAILED'); await d.has('Departement', '.dyht'); await d.not('Finished', '.dyht');
  });

  dbx('sql warehouses', async (d, h, p) => {
    await d.start('sql/warehouses'); await d.click('#whNew'); await d.fill('#whName', 'Reporting'); await d.click('#whOk'); await h.wait(700); await d.esc(); await d.has('Reporting'); await d.has('Running'); for (const [t, s] of [['Connection details', 'Server hostname'], ['Monitoring', 'Running clusters'], ['Insights', 'nsight']]) { await d.tab(t); await d.has(s); }
    await d.click('#whOnOff'); await h.wait(500); if (await p.$('.ddlg')) await d.ok(); await d.go('sql/warehouses'); await d.has('Reporting'); await d.click('text=Reporting'); await d.click('#whKebab'); await d.item('Delete'); await d.ok(); await d.go('sql/warehouses'); await d.not('Reporting'); await d.other('sql/warehouses'); await d.has('Finance Reporting');
  });

  dbx('alerts: create, test, run, message, schedule', async (d, h, p) => {
    await d.start('sql/alerts', { wh: true }); await d.click('#alNew'); await h.wait(500); await d.type('SELECT to_date(tpep_pickup_datetime) AS date, sum(fare_amount) AS amount\nFROM samples.nyctaxi.trips\nGROUP BY ALL'); await h.wait(500); await d.pick('#aAgg', 'Sum'); await d.pick('#aCol', 'amount'); await d.pick('#aOp', '>'); await d.fill('#aTh input, input#aTh', '4000'); await d.click('#aTest'); await d.has('Triggered', '#aTestR'); await d.has('35,903.5', '#aTestR');
    await d.click('#aTo'); await d.click('.dpop .dso >> text=Alex Archer'); await d.esc(); await d.click('#aView'); await h.wait(400); await d.hash('sql/alerts/'); await d.click('#aNow'); await h.wait(1200); await d.has('A message went to Alex Archer', '.dnote'); await d.click('.dnote >> text=Show the message'); await d.has('changed status to TRIGGERED', '.ddlg'); await d.esc(); await p.evaluate(() => document.querySelectorAll('.dnote button').forEach(b => b.click()));
    await d.click('#aSch'); await d.click('#dSchOk'); await d.note('Schedule saved'); await d.has('Every hour'); await d.click('#aPau'); await d.has('Resume'); await d.go('sql/alerts'); await d.has('New Alert'); await d.pick('#alSt', 'Error'); await d.has('Bakery with too little sales'); await d.not('Taxi fares');
    await d.same(await d.sql('SELECT count(*) > 4 FROM system.alert.alerts'), '[[true]]', 'system table of the alerts');
  });

  dbx('alerts: the stored evaluations of the examples are right', async (d, h, p) => {
    await d.start('sql/alerts', { wh: true }); const bad = await p.evaluate(async () => { const out = []; for (const w of DX.allWs().map(x => x.w || x)) for (const a of Object.values(DX.ob.all(w)).filter(x => x.t === 'alert')) for (const e of a.ev.slice(0, 6)) { const R = await DX.al.evaluate(w, a, a.saved, { user: e.err || DX.perm(w, a.ras) ? a.ras : DX.me(w), late: e.at }); if (R.st !== e.st || Math.abs((R.v || 0) - (e.v || 0)) > 1e-6 || (R.err || '') !== (e.err || '')) out.push(`${a.n}: stored ${e.st} ${e.v} ${e.err || ''}, real ${R.st} ${R.v} ${R.err}`); } return out; }); if (bad.length) throw new Error(bad.slice(0, 3).join('; '));
  });

  dbx('Markdown', async (d, h, p) => {
    await d.start(); const md = t => p.evaluate(t => DX.md(t), t); await d.same(await md('# A\n**b** *i* `c`\n\n1. x\n   - y'), '<h1>A</h1><p><strong>b</strong> <em>i</em> <code>c</code></p><ol><li>x\n<ul><li>y</li></ul></li></ol>', 'headings and lists'); await d.same(await md('| a | b |\n|---|--:|\n| 1 | 2 |'), '<table><thead><tr><th>a</th><th align="right">b</th></tr></thead><tbody><tr><td>1</td><td align="right">2</td></tr></tbody></table>', 'table');
    const x = await md('<img src=x onerror=alert(1)><a href="javascript:alert(1)">z</a> [k](javascript:alert(1)) <script>alert(1)</script>'); if (/onerror|javascript|<script/.test(x)) throw new Error('unsafe HTML is kept: ' + x);
  });

  dbx('phone width', async (d, h, p) => {
    await p.setViewportSize({ width: 390, height: 800 }); await d.start();
    for (const r of ['', 'recents', 'explore', 'explore/data/bestrun_ml', 'explore/data/bestrun_ml/procurement/supplier_contacts', 'explore/sharing', 'explore/tags', 'search?q=cash', 'settings', 'settings/identity/users', 'sql/editor', 'sql/queries', 'sql/alerts', 'sql/history', 'sql/warehouses']) {
      await d.go(r); const w = await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)); if (w > 392) throw new Error(`${r || 'home'} is ${w} px wide`);
    }
  });
};
