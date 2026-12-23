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
    await d.start('sql/warehouses'); await d.click('#whNew'); await d.fill('#whName', 'Reporting'); await d.click('#whOk'); await h.wait(700); await d.esc(); await d.has('Reporting'); await h.wait(3500); await d.has('Running'); for (const [t, s] of [['Connection details', 'Server hostname'], ['Monitoring', 'Running clusters'], ['Insights', 'nsight']]) { await d.tab(t); await d.has(s); }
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

  dbx('workspace browser: folders, search, move, trash, import', async (d, h, p) => {
    await d.start('workspace'); await d.has('Companies per cluster', '.dwb'); await d.click('#wbNew'); await d.item('Folder'); await d.fill('#obName', 'Cash flow'); await d.click('#obOk'); await d.has('Cash flow', '.dwb');
    await p.dragAndDrop('.dwb td .dwbn:has-text("Companies per cluster")', '.dwb td .dwbn:has-text("Cash flow")'); await h.wait(400); await p.evaluate(() => document.querySelectorAll('.dnote button').forEach(b => b.click())); await d.not('Companies per cluster', '.dwb table'); await d.click('.dwb td .dl >> text=Cash flow'); await d.has('Companies per cluster', '.dwb table');
    await p.click('#wbKebab'); await h.wait(150); await d.item('Import'); await h.wait(200); await p.setInputFiles('.ddlg input[type=file]', { name: 'Checks.py', mimeType: 'text/plain', buffer: Buffer.from('# Databricks notebook source\n# MAGIC %md\n# MAGIC # Checks\n\n# COMMAND ----------\n\nprint("hello")\n') }); await h.wait(500); await d.ok(); await h.wait(500); await d.has('Checks', '.dwb table'); await d.has('Notebook', '.dwb table');
    await p.click('.dwb tbody tr:has-text("Checks") .ca .db'); await h.wait(150); await d.item('Move to Trash'); await d.ok(); await d.not('Checks', '.dwb table'); await d.go('workspace/trash'); await d.has('Checks', '.dwb table'); await p.click('.dwb tbody tr:has-text("Checks") .ca .db'); await h.wait(150); await d.item('Restore'); await d.not('Checks', '.dwb table');
    await d.go('workspace'); await d.fill('#wbQ', 'per cluster'); await h.wait(400); await d.has('Companies per cluster', '.dwb table'); await d.not('Checks', '.dwb table');
  });

  const cells = p => p.evaluate(() => DX.nb.here().o.cells.map(x => x.t)); const runs = p => p.evaluate(() => DX.nb.here().o.cells.map(x => (x.run || {}).st || '-').join(' ')); const over = async (h, p) => { await h.wait(300); for (let i = 0; i < 60 && await p.evaluate(() => DX.nb.running(DX.nb.here().o)); i++) await h.wait(200); await h.wait(300); };
  dbx('notebook: cells, results, versions, comments', async (d, h, p) => {
    await d.start(); await p.click('#dNew'); await h.wait(150); await d.item('Notebook'); await h.wait(800); await d.hash('/editor/'); await p.click('[id^=nbLang]'); await h.wait(150); await d.click('.ddlg label >> text=SQL'); await d.click('#nbLangOk');
    await p.click('.nbc .cm-content'); await p.keyboard.type('SELECT country, count(*) AS n FROM samples.bakehouse.sales_customers GROUP BY 1 ORDER BY 2 DESC LIMIT 3'); await p.keyboard.press('Shift+Enter'); await over(h, p); await d.has('Japan', '.nbo'); await d.has('_sqldf', '.nbo'); await d.same((await cells(p)).length, 2, 'cells after Shift+Enter');
    await p.keyboard.type('SELECT sum(n) AS total FROM _sqldf'); await p.keyboard.press('Escape'); await h.wait(200); await p.keyboard.press('Escape'); await h.wait(200); await p.keyboard.press('b'); await h.wait(300); await p.keyboard.press('Enter'); await h.wait(200); await p.keyboard.type('%md\n## Result of the check'); await h.wait(300); await p.keyboard.press('Shift+Enter'); await h.wait(500); await d.has('Result of the check', '.nbmd');
    await p.click('[id^=nbRunAll]'); await over(h, p); await d.has('total', '.nbo'); await d.same((await runs(p)).slice(0, 5), 'ok ok', 'state of the cells'); await d.click('[id^="dqR-versions"]'); await d.has('Save now', '.dqver'); await d.click('#nvSave'); await d.fill('#nvD', 'First state'); await d.click('#nvOk'); await d.has('First state', '.dqver');
    await p.click('.nbc .cm-content >> nth=1'); await p.keyboard.press('Control+a'); await p.keyboard.type('SELECT max(n) AS most FROM _sqldf'); await p.keyboard.press('Escape'); await h.wait(300); await d.click('.dqv >> nth=1'); await d.has('You are viewing a version'); await d.click('#nvBack'); await d.ok(); await d.has('sum(n)', '.nbs');
    await d.click('[id^="dqR-comments"]'); await d.click('#cmAdd'); await d.fill('#cmN', 'Is this the right limit?'); await d.click('#cmNOk'); await d.has('Is this the right limit?', '.dqs.r'); await d.click('[id^="dqR-info"]'); await d.has('samples.bakehouse.sales_customers', '.dqs.r'); await d.has('Can Manage', '.dqs.r');
  });

  dbx('notebook: parameters, find and replace, export, import', async (d, h, p) => {
    await d.start(); await p.evaluate(() => { DX.nb.fresh(DX.ctx(), 0, '', { lang: 'sql', n: 'Trips', cells: ['SELECT count(*) AS n FROM samples.nyctaxi.trips WHERE trip_distance > :far', '%md\n### Trips that are far'].map(t => DX.nb.cell(t)) }); }); await h.wait(700);
    await p.click('[id^=nbMEdit]'); await h.wait(150); await d.item('Add parameter'); await d.fill('#pmName', 'far'); await d.fill('#pmLabel', 'Shortest trip'); await d.fill('#pmDef', '1000'); await d.esc(); await d.has('Shortest trip', '.nbwd'); await p.click('[id^=nbRunAll]'); await over(h, p); await d.same(await p.evaluate(() => { const { o, r } = DX.nb.here(); return String(r.out[o.cells[0].id].find(y => y.k === 'table').rows[0][0]); }), '0', 'trips over 1000 miles');
    await p.click('[id^=nbMEdit]'); await h.wait(150); await d.item('Find...'); await d.fill('#nbFq', 'far'); await d.has('1 of 2', '.nbfd'); await d.click('#nbFm'); await d.fill('#nbFr', 'long'); await d.click('#nbFa'); await d.note('replaced'); await d.same((await cells(p)).join('|').includes('far'), false, 'text far is left'); await d.click('#nbFc');
    const file = async kind => { await p.click('[id^=nbMFile]'); await h.wait(150); await d.item('Export...'); await d.pick('#nbxF', kind); const [down] = await Promise.all([p.waitForEvent('download'), p.click('#nbxOk')]); const chunks = []; for await (const c of await down.createReadStream()) chunks.push(c); return [down.suggestedFilename(), Buffer.concat(chunks).toString('utf8')]; };
    const [n1, t1] = await file('Source'); await d.same(n1, 'Trips.sql', 'name of the source file'); await d.same(t1.split('\n')[0], '-- Databricks notebook source', 'first line of the source file'); const [n2, t2] = await file('IPython'); await d.same(n2, 'Trips.ipynb', 'name of the Jupyter file'); await d.same(JSON.parse(t2).cells.length, 2, 'cells in the Jupyter file');
  });

  dbx('file editor: create, run, versions, Markdown, conflict, volume files', async (d, h, p) => {
    const file = () => p.evaluate(() => { const w = DX.ctx().ws; const o = DX.fr.cur(w, 'home'); return o.vol ? DX.uc(w).files.textOf(DX.uc(w).files.loc(o.vol).v.files[o.vol.split('/').slice(5).join('/')]) : DX.store.get('f:ws/' + o.id); }); const write = t => p.evaluate(t => { const w = DX.ctx().ws; DX.wf.put(w, DX.fr.cur(w, 'home'), t); render(); }, t);
    const name = async n => { await d.click('#nbMFile0'); await d.item('Rename'); await d.fill('#obName', n); await d.click('#obOk'); await d.has(n, '.dqtabs'); }; const put = async t => { await p.click('.cm-content'); await p.keyboard.press('Control+a'); await p.keyboard.type(t); await h.wait(1000); };
    await d.start('workspace'); await d.click('#wbNew'); await d.item('File'); await p.waitForSelector('.cm-content'); await d.has('New File 20', '.dqtabs'); await d.has('Add parameter');
    // an SQL file with a parameter
    await name('regions.sql'); await put('SELECT r_name FROM samples.tpch.region WHERE r_regionkey = :key'); await d.same(await file(), 'SELECT r_name FROM samples.tpch.region WHERE r_regionkey = :key', 'saved text'); await d.has('key', '.nbwd'); await p.fill('.nbwd input', '3'); await p.keyboard.press('Enter'); await d.click('#feRun0'); await d.has('EUROPE', '.nbdk'); await d.has('just now', '.feh'); await d.click('#nbDkMax'); await d.not('Add parameter'); await d.click('#nbDkMax'); await d.click('#nbDkX');
    // versions
    await p.evaluate(() => { const w = DX.ctx().ws; return DX.nb.keep(w, DX.fe.st(w, DX.fr.cur(w, 'home')).g, 'first'); }); await put('SELECT 1 AS one'); await d.click('#dqR-versions'); await d.click('.dqver .dqv >> nth=1'); await d.click('#nbRest'); await d.ok(); await d.note('Version restored'); await d.has('samples.tpch.region', '.cm-content'); await d.same(await file(), 'SELECT r_name FROM samples.tpch.region WHERE r_regionkey = :key', 'restored text');
    // somebody else changes the file: without own changes the new text comes by itself, otherwise the user decides
    await write('SELECT 2 AS two'); await d.has('SELECT 2 AS two', '.cm-content'); await p.click('.cm-content'); await p.keyboard.press('Control+End'); await p.keyboard.type(', 3'); await write('SELECT 4 AS four'); await d.has('Conflict detected', '.ddlg'); await d.click('#feKeep'); await d.same(await file(), 'SELECT 2 AS two, 3', 'own text');
    // Markdown: preview, double-click to write, click outside to see it
    await name('README.md'); await p.dblclick('.fem p'); await put('# Cash flow'); await p.mouse.click(700, 760); await h.wait(300); await d.has('Cash flow', '.fem h1'); await p.dblclick('.fem h1'); await p.waitForSelector('.femx .cm-content'); await h.wait(300); await p.keyboard.press('Control+End'); await p.keyboard.type(' plan'); await p.mouse.click(700, 760); await h.wait(300); await d.has('Cash flow plan', '.fem h1');
    // a file of a volume, opened from the catalog on the left
    if (!await p.$('.dqs.l .dtree')) await d.click('#dqL-cat'); for (const t of ['bestrun_ml', 'default', 'Volumes', 'files']) await d.click(`.dqs.l .dtr:has-text("${t}") >> nth=0`); await p.click('.dqs.l .dtr:has-text("fx_rates.csv")', { button: 'right' }); await d.item('Open file'); await d.has('RateDate', '.cm-content'); await d.hash('/editor/v~'); await p.click('.cm-content'); await p.keyboard.press('Control+End'); await p.keyboard.type('2026-12-02,EUR,USD,1.1'); await h.wait(1000); if (!(await file()).endsWith('EUR,USD,1.1')) throw new Error('the volume file was not saved');
    // the first line makes a notebook out of a file
    await d.click('#dqPlus'); await d.item('Create new file'); await p.waitForSelector('.cm-content'); await put('# Databricks notebook source\nprint(1)'); await d.click('.dqtab.on .dqx'); await d.go('workspace'); await d.has('New File 20'); await d.has('Notebook', '.dwb');
  });

  dbx('spaces: create, switch, move tabs, folder, search, delete', async (d, h, p) => {
    await d.start('editor'); await d.has('Home', '#dqGrp'); const make = n => p.evaluate(n => { const w = DX.ctx().ws; DX.fr.open(w, DX.wf.make(w, DX.ob.home(w).id, n, 'x = 1').id, 'home'); }, n); await make('alpha.py'); await make('beta.py'); await d.has('beta.py', '.dqtabs'); const list = async () => { await d.click('#dqGrp'); await h.wait(150); };
    // the open tabs become a new space with its own folder
    await list(); await d.click('#spMv'); await d.click('#spNew2'); await d.click('#spOk'); await d.has('Enter a name', '.ddlg'); await d.fill('#spName', 'Cash flow'); await d.click('.spcs button >> nth=2'); await d.click('#spFold'); await h.wait(150); await d.click('.dpickd >> text=Create folder'); await d.fill('#obName', 'Flow'); await d.click('#obOk'); await d.click('#pkOk'); await d.has('/Flow', '.ddlg'); await d.click('#spOk'); await d.has('Cash flow', '#dqGrp'); await d.has('alpha.py', '.dqtabs');
    await d.click('#dqPlus'); await d.item('Create new file'); await h.wait(400); await d.click('#dqL-files'); await d.has('New File 20', '.dqs.l'); await d.not('beta.py', '.dqs.l'); await p.keyboard.press('Control+p'); await h.wait(150); await d.has('Flow', '.dqsd'); await d.has('New File 20', '.dqsl'); await d.not('beta.py', '.dqsl'); await d.esc();
    // Home is empty now; the browser tab remembers its space
    await list(); await d.click('.spr >> text=Home'); await d.has('Edit notebooks and files'); await d.not('alpha.py', '.dqtabs'); await list(); await d.click('.spr >> text=Cash flow'); await p.reload(); await h.wait(900); await d.has('Cash flow', '#dqGrp'); await d.has('alpha.py', '.dqtabs');
    // name, pin and delete in the fly-out
    await list(); await d.click('.spr:has-text("Cash flow") .spch'); await d.fill('#spN', 'Cash flow 2026'); await d.has('Cash flow 2026', '#dqGrp'); await d.click('#spPin'); await d.has('Unpin', '.spfly'); await d.click('#spKill'); await d.has('3 saved tabs', '.ddlg'); await d.click('#spDel'); await d.note('Space deleted'); await d.has('Home', '#dqGrp'); await d.go('workspace'); await d.has('alpha.py', '.dwb');
  });

  dbx('Git folders: create, commit, conflict, pull with own changes', async (d, h, p) => {
    await d.start('workspace'); await d.click('#wbNew'); await d.item('Git folder'); await d.click('.ddlg >> text=cash-flow-forecast'); await d.has('GitHub Enterprise Server', '#gdProv'); await d.fill('#gdName', 'cash'); await d.click('#gdOk'); await d.note('Git folder created'); await d.has('main', '#wbGit'); await d.has('cashflow', '.dwb');
    const at = f => p.evaluate(f => { const w = DX.ctx().ws; const g = Object.values(DX.ob.all(w)).find(o => o.git); return DX.git.open(w, g).work.at(f).id; }, f); const file = (f, a, b) => p.evaluate(async ([id, a, b]) => { const w = DX.ctx().ws; const o = DX.ob.get(w, id); await DX.wf.load(o); if (b !== undefined) { DX.wf.put(w, o, DX.wf.now(o).replace(a, b)); save(); render(); } return DX.wf.now(o); }, [f, a, b]); const solve = async t => { await d.click('#gdSides'); await d.item(t); await h.wait(200); await d.click('#gdSolved'); await h.wait(300); await d.click('#gdGo'); await h.wait(400); };
    // a commit needs a Git credential; the branch button of the file opens the dialog as well
    const yml = await at('config/forecast.yml'); await file(yml, 'horizon: 12', 'horizon: 18'); await d.go(`editor/${yml}`); await d.click('#feGit0'); await h.wait(500); await d.has('horizon: 18', '.gdr'); await d.fill('#gdMsg', 'Forecast 18 months'); await d.click('#gdCommit'); await h.wait(400); await d.click('#gdCred'); await d.fill('#gitUser', 'alex-archer'); await d.fill('#gitTok', 'abc'); await d.click('#gitOk'); await h.wait(200); await p.evaluate(() => document.querySelectorAll('.dnote button').forEach(b => b.click())); await d.click('#gdCommit'); await d.note('Committed and pushed'); await d.has('No changed files', '.gdl');
    // another branch changed the same line
    await d.click('#gdBranch'); await d.click('.dso:has-text("feature/weekly-forecast")'); await d.has('feature/weekly-forecast', '#gdBranch'); await h.wait(300); await d.click('#gdMore'); await d.item('Merge'); await d.pick('#gdMb', 'main'); await d.click('#gdMok'); await d.has('Resolve conflict(s) before merge', '.ddlg'); await d.has('<<<<<<<', '.gdr'); await solve('Take all incoming'); await d.has('No changed files', '.gdl'); if (!(await file(yml)).includes('horizon: 18')) throw new Error('the merge has the wrong text');
    // somebody pushes to the same branch: the push is refused, pull puts own changes on top
    await d.click('#gdNewB'); await d.fill('#gdBn', 'my branch'); await d.click('#gdBok'); await d.has('space', '.ddlg'); await d.fill('#gdBn', 'feature/x'); await d.click('#gdBok'); await d.has('feature/x', '#gdBranch'); await d.click('#gdBranch'); await d.click('.dso:has-text("main")'); await d.has('main', '#gdBranch'); await d.esc();
    await p.evaluate(async () => { const w = DX.ctx().ws; const f = await DX.git.clone(w, { url: 'https://git.bestrun.example/finance-analytics/cash-flow-forecast.git', p: 'GitHub Enterprise Server', n: 'second', to: DX.ob.home(w), cli: true }); const o = DX.git.open(w, f).work.at('config/forecast.yml'); await DX.wf.load(o); DX.wf.put(w, o, DX.wf.now(o).replace('horizon: 18', 'horizon: 24')); await DX.git.commit(w, f, { paths: ['config/forecast.yml'], m: 'Two years' }); save(); });
    await file(yml, 'horizon: 18', 'horizon: 6'); await d.click('#feGit0'); await d.has('1', '#gdPull'); await d.fill('#gdMsg', 'Half a year'); await d.click('#gdCommit'); await d.has('Pull', '.ddlg .b-error'); await d.click('#gdPull'); await h.wait(500); await d.has('horizon: 24', '.gdr'); await solve('Take all incoming'); await d.has('1 changed file', '.gdl'); await d.click('.gdf .db'); await d.item('Discard changes'); await d.click('#dYes'); await d.has('No changed files', '.gdl'); if (!(await file(yml)).includes('horizon: 24')) throw new Error('discard did not bring the pulled text back');
    await d.esc(); await d.go('workspace'); await d.has('cash', '.dwb'); await d.has('feature/weekly-forecast', '.dwb').catch(() => d.has('main', '.dwb'));
  });

  dbx('Git folders: git commands, notebooks and queries as files, copy', async (d, h, p) => {
    await d.start('workspace'); await p.evaluate(async () => { const w = DX.ctx().ws; const H = DX.ob.home(w); const f = await DX.git.clone(w, { url: 'https://git.bestrun.example/finance-analytics/cash-flow-forecast.git', p: 'GitHub Enterprise Server', n: 'cash', to: H, cli: true }); window.GF = f.id; const o = DX.nb.make(w, { n: 'shell', lang: 'python', p: H.id }); window.SH = await DX.shell(w, o, { cwd: DX.ob.path(w, f) }); DX.gitOf(w).push({ id: '77', p: 'GitHub Enterprise Server', k: 'pat', u: 'alex-archer', e: 'alex.archer@bestrun.example', n: 'BestRun Git', at: now(), def: true }); save(); render(); });
    const sh = async (c, ...want) => { const t = await p.evaluate(async c => (await DX.sh(window.SH, c)).out, c); for (const x of want) if (!t.includes(x)) throw new Error(`${c}: expected "${x}", found: ${t.slice(0, 300)}`); return t; }; const at = f => p.evaluate(f => { const w = DX.ctx().ws; return DX.git.open(w, DX.ob.get(w, window.GF)).work.at(f).id; }, f);
    await sh('git status', 'On branch main', 'nothing to commit, working tree clean'); await sh('git log --oneline | head -3', '8f371a8'); await sh('git switch -c more && echo "more: 1" >> config/forecast.yml && git diff --stat', '1 file changed, 1 insertion(+)'); await sh('git commit -qam "More" && git push -u origin more 2>&1', '[new branch]      more -> more');
    // a query of the repository is a real query here, its text goes into the file
    const q = await at('queries/net_cash_flow_by_month.dbquery.ipynb'); await p.evaluate(q => { const w = DX.ctx().ws; const o = DX.ob.get(w, q); o.sql += '\n-- checked'; o.saved = { ...o.saved, sql: o.sql }; DX.ob.touch(w, o); save(); }, q); await sh('git diff', 'net_cash_flow_by_month.dbquery.ipynb', '-- checked'); await sh('git checkout -- . && git status -s'); await d.same(await p.evaluate(q => DX.ob.get(DX.ctx().ws, q).sql.includes('checked'), q), false, 'the text of the query after git checkout');
    // merge on the command line, a copy of the whole folder, a new repository
    await sh('git switch -q main && git merge more', 'Fast-forward'); await sh('cd .. && cp -r cash copy && cd copy && git status -sb', '## main...origin/main [ahead 1]'); await sh('git status -s').then(t => d.same(t, '', 'changes in the copy')); await sh('cd .. && mkdir own && cd own && git init -b main && echo hi > a.txt && git add . && git commit -m first', 'Initialized empty Git repository', '1 file changed, 1 insertion(+)'); await sh('rm -rf ../copy/.git; cd ../copy; git status', 'not a git repository');
    await d.go('workspace'); await p.click('.dwb tbody tr:has-text("own") a >> nth=0'); await h.wait(300); await d.click('#wbGit'); await h.wait(400); await d.has('No changed files', '.gdl'); await d.not('Push', '.gdl'); await d.esc();
    // output of a notebook goes into the commit only when the settings file allows it
    const nb = await at('notebooks/02_prepare_time_series.ipynb'); await d.go(`editor/${nb}`); await d.click('#nbMFile0'); await d.item('Commit notebook outputs'); await d.click('.ddlg label:has-text("Include Outputs")'); await d.click('#gdOut'); await h.wait(300); await sh('cd ../cash; git status -s', '?? .databricks/');
  });

  dbx('Git folders: search and replace over all files', async (d, h, p) => {
    await d.start('workspace'); await p.evaluate(async () => { const w = DX.ctx().ws; const f = await DX.git.clone(w, { url: 'https://git.bestrun.example/finance-analytics/cash-flow-forecast.git', p: 'GitHub Enterprise Server', n: 'cash', to: DX.ob.home(w), cli: true }); window.GF = f.id; });
    const at = f => p.evaluate(f => { const w = DX.ctx().ws; return DX.git.open(w, DX.ob.get(w, window.GF)).work.at(f).id; }, f); const file = (f, a, b) => p.evaluate(async ([id, a, b]) => { const w = DX.ctx().ws; const o = DX.ob.get(w, id); await DX.wf.load(o); if (b) { DX.wf.put(w, o, DX.wf.now(o).replace(a, b)); save(); } return DX.wf.now(o); }, [f, a, b]); const yml = await at('config/forecast.yml'); const marked = () => p.evaluate(() => { const e = document.activeElement; return e && e.closest('.cm-editor') ? getSelection().toString() : ''; });
    // search with options and file filters
    await d.go(`editor/${yml}`); await d.click('#dqL-srch'); await d.fill('#fgQ', 'cash_flow'); await d.has('3 matches in 2 files', '.dqs.l'); await d.click('#fgT-rx'); await d.fill('#fgQ', 'cash_(flow'); await d.has('not a valid regular expression', '.dqs.l'); await d.fill('#fgQ', 'cash.flow'); await d.has('13 matches in 7 files', '.dqs.l'); await d.click('#fgT-rx'); await d.click('#fgFil'); await d.fill('#fgInc', '*.yml, src/**'); await d.fill('#fgQ', 'horizon'); await d.has('1 match in 1 file', '.dqs.l'); await d.fill('#fgInc', '');
    // a click opens the file or the cell and marks the match
    await d.fill('#fgQ', 'fill_months'); await d.has('notebooks', '.fgl'); await p.click('.fgf:has-text("02_prepare") + .fgm code'); await h.wait(1500); await d.same(await marked(), 'fill_months', 'marked text in the notebook'); await d.has('02_prepare_time_series', '.dqtab.on');
    // replace one match, then all; a file that changed after the search is left out
    await d.go(`editor/${yml}`); await d.fill('#fgQ', 'horizon'); await d.has('2 files', '.dqs.l'); await d.click('#fgMore'); await d.fill('#fgR', 'months'); await d.has('months', '.fgm ins'); await p.hover('.fgm:has-text("12")'); await d.click('.fgm:has-text("12") [data-a=rep]'); await d.has('1 match in 1 file', '.dqs.l'); if (!(await file(yml)).includes('months: 12')) throw new Error('the match was not replaced'); await d.has('months: 12', '.cm-content');
    await d.fill('#fgQ', 'month'); await d.click('#fgT-ww'); await d.click('#fgT-pc'); await d.fill('#fgR', 'period'); await h.wait(500); const n = await p.textContent('.fgs'); await file(yml, 'granularity: month', 'granularity: month # each'); await d.click('#fgAll'); await d.has(n.split(' in ')[0], '.ddlg'); await d.ok(); await d.has('File skipped', '.dnote'); await d.has('Replaced', '.dnote'); if (!(await file(yml)).includes('granularity: month # each')) throw new Error('the changed file was not left out');
    await p.evaluate(() => document.querySelectorAll('.dnote button').forEach(b => b.click())); await p.click('#fgQ'); await p.keyboard.press('ArrowUp'); await h.wait(100); await d.same(await p.inputValue('#fgQ'), 'month', 'the last search'); await p.keyboard.press('ArrowUp'); await h.wait(100); await d.same(await p.inputValue('#fgQ'), 'horizon', 'the search before');
  });

  dbx('Git website: edit, pull request, conflicts, merge, new repository, token', async (d, h, p) => {
    const R = '#/git/finance-analytics/cash-flow-forecast'; const go = async r => { await p.evaluate(r => { location.hash = r; }, r); await h.wait(400); }; await d.start('workspace'); await go('#/git'); await d.has('cash-flow-forecast', '.gx'); await d.has('data-checks', '.gx'); await go(R); await d.has('Cash flow forecast', '.gx'); await p.click('.gxft a:has-text("config")'); await h.wait(250); await p.click('.gxft a:has-text("forecast.yml")'); await h.wait(300); await d.has('horizon: 12', '.gx');
    // an edit on a new branch becomes a pull request
    await d.click('#gxEdit'); await h.wait(400); await p.click('.cm-content'); await p.keyboard.press('Control+End'); await p.keyboard.type('note: from the site'); await h.wait(150); await d.click('#gxEok'); await d.fill('#gxCm', 'Add a note'); await d.click('.ddlg label:has-text("new branch")'); await d.fill('#gxNb', 'docs/note').catch(() => d.fill('.gxnb input', 'docs/note')); await d.click('#gxCok'); await h.wait(300); await d.has('docs/note', '.gx'); await d.click('#gxPok'); await d.has('Open', '.gxsub'); await d.has('No conflicts with the base branch', '.gxmb'); await d.click('#gxMerge'); await d.click('#gxMok'); await d.has('Merged', '.gxsub'); await d.has('Pull request merged and closed', '.gxmb');
    // the waiting pull request has a conflict that is solved on the page
    await go(R + '/pull/3'); await d.has('This branch has conflicts', '.gxmb'); await p.click('text=Resolve conflicts'); await h.wait(500); await d.has('<<<<<<<', '.gx'); await p.click('.cm-content'); await p.keyboard.press('Control+a'); await p.keyboard.type('company_code: "1000"\nhorizon: 52\n'); await h.wait(150); await d.click('#gxMr'); await d.click('#gxCmm'); await h.wait(300); await d.has('No conflicts with the base branch', '.gxmb');
    // a protected branch takes no direct commits
    await go(R + '/settings/branches'); await d.click('#gxPr-main'); await go(R + '/edit/main/README.md'); await h.wait(300); await p.click('.cm-content'); await p.keyboard.type('x'); await h.wait(150); await d.click('#gxEok'); await d.has('protected', '.ddlg'); await d.esc();
    // a new repository and a token that is shown once
    await go('#/git/new'); await d.fill('#gxNn', 'reports'); await d.click('#gxNi'); await d.click('#gxNok'); await d.has('reports', '.gx'); await d.has('Initial commit', '.gx'); await go('#/git/settings/tokens/new'); await d.fill('#gxTn', 'Databricks'); await d.click('#gxTok'); await d.has('Copy', '.gx'); const tok = await p.evaluate(() => (document.querySelector('#gxTv') || {}).value || (document.querySelector('#gxTv') || {}).innerText || ''); if (tok.length < 12) throw new Error('no token shown'); if (await p.evaluate(t => localStorage.getItem('mybdc-state-v1').includes(t), tok)) throw new Error('the token was saved');
  });

  dbx('two browser tabs keep each other up to date', async (d, h, p) => {
    await d.start('workspace'); const q = await p.context().newPage(); await q.goto(p.url()); await q.waitForSelector('.dwb'); const make = (g, n) => g.evaluate(n => { const w = DX.ctx().ws; DX.ob.mk(w, 'folder', { n, p: DX.ob.home(w).id }); save(); render(); }, n); const names = g => g.evaluate(() => { const w = DX.ctx().ws; return DX.ob.kids(w, DX.ob.home(w).id).filter(o => /^tab /.test(o.n)).map(o => o.n).sort().join(); });
    for (const [g, n] of [[p, 'tab 1'], [q, 'tab 2'], [p, 'tab 3']]) { await make(g, n); await h.wait(250); } await d.same(await names(p), 'tab 1,tab 2,tab 3', 'first tab'); await d.same(await names(q), 'tab 1,tab 2,tab 3', 'second tab');
    // the text of a file and the result of a cell arrive as well
    const id = await p.evaluate(() => { const w = DX.ctx().ws; const o = DX.wf.make(w, DX.ob.home(w).id, 'a.txt', 'one'); save(); return o.id; }); await h.wait(300); await q.evaluate(async id => { const w = DX.ctx().ws; const o = DX.ob.get(w, id); await DX.wf.load(o); DX.wf.put(w, o, DX.wf.now(o) + ' two'); save(); }, id); await h.wait(500); await d.same(await p.evaluate(async id => { const o = DX.ob.get(DX.ctx().ws, id); await DX.wf.load(o); return DX.wf.now(o); }, id), 'one two', 'text in the first tab');
    await p.evaluate(() => { resetState(); }).catch(() => {}); await h.wait(1200); await d.same(await names(q).catch(() => ''), '', 'second tab after a reset'); await q.close();
  });

  dbx('serverless usage policies', async (d, h, p) => {
    await d.start('settings/compute'); await d.click('#polMan'); await d.click('#poNew'); await d.click('#poOk'); await d.has('Enter', '.ddlg'); await d.fill('#poN', 'forecast-team'); await d.fill('#poK0', 'team'); await d.fill('#poV0', 'forecasting'); await d.click('#poOk'); await d.has('forecasting'); await d.tab('Permissions'); await d.has('Manager');
    await p.evaluate(() => { DX.nb.fresh(DX.ctx(), 0, '', { lang: 'sql', n: 'With tags', cells: [DX.nb.cell('SELECT 1')] }); }); await h.wait(600); await d.click('[id^="dqR-env"]'); await d.has('forecast-team', '.nvp'); await p.click('[id^=nbRunAll]'); await over(h, p);
    await d.same(await d.sql("SELECT custom_tags['team'], usage_metadata.notebook_path LIKE '%With tags' FROM system.billing.usage WHERE usage_metadata.usage_policy_id IS NOT NULL"), '[["forecasting",true]]', 'tags of the usage record');
  });

  dbx('web terminal: commands, keys, editor, sessions', async (d, h, p) => {
    await d.start('workspace'); await p.evaluate(() => { DX.nb.fresh(DX.ctx(), 0, '', { lang: 'python', n: 'With a terminal', cells: [DX.nb.cell('print(1)')] }); }); await h.wait(500);
    const text = () => p.evaluate(() => { const T = [...DX.wt.SS.values()][0].T; const b = T.term.buffer.active; let t = ''; for (let i = 0; i < b.length; i++) { const l = b.getLine(i); t += (l.isWrapped || !i ? '' : '\n') + l.translateToString(true); } return t.trimEnd(); });
    const idle = async () => { for (let i = 0; i < 100; i++) { if (await p.evaluate(() => { const S = [...DX.wt.SS.values()][0]; return S && S.st === 'on' && S.T && !S.T.busy; })) { await h.wait(80); return; } await h.wait(50); } throw new Error('the terminal is still busy'); };
    const line = async (t, want) => { await p.keyboard.type(t); await p.keyboard.press('Enter'); await h.wait(60); await idle(); const x = await text(); if (want && !x.includes(want)) throw new Error(`expected "${want}" after ${t}, found: ${x.slice(-200)}`); return x; };
    await d.click('#dqR-term'); await idle(); await d.same(/^root@serverless-\w+:~#$/.test(await text()), true, 'the prompt'); await line('mkdir data && cd data && echo hello > a.txt && ls', '\na.txt'); await line('databricks catalogs list', 'bestrun_ml         MANAGED_CATALOG');
    // keys: history, Tab, Ctrl+C, Ctrl+R
    await line('echo one', '\none'); await p.keyboard.press('ArrowUp'); await line(' two', '\none two'); await p.keyboard.type('cat a.t'); await p.keyboard.press('Tab'); await h.wait(150); await line('', '\nhello'); await p.keyboard.type('sleep 30'); await p.keyboard.press('Enter'); await h.wait(300); await p.keyboard.press('Control+c'); await idle(); await line('echo $?', '\n130'); await p.keyboard.press('Control+r'); await p.keyboard.type('catal'); await h.wait(150); await d.same((await text()).includes("(reverse-i-search)`catal': databricks catalogs list"), true, 'search in the history'); await p.keyboard.press('Control+c'); await h.wait(100);
    await line('read -p "Name: " n; echo "Hi $n"').catch(() => {}); await line('Dana', '\nHi Dana'); await line('sleep 0.2 &', '[1] '); await h.wait(400); await line('', 'Done                    sleep 0.2');
    // editors and less
    await p.keyboard.type('vim b.txt'); await p.keyboard.press('Enter'); await p.waitForSelector('.tw-vim .cm-content'); await h.wait(100); await p.keyboard.type('iline from vim'); await p.keyboard.press('Escape'); await p.keyboard.type(':wq'); await p.keyboard.press('Enter'); await idle(); await line('cat b.txt', '\nline from vim');
    await p.keyboard.type('nano b.txt'); await p.keyboard.press('Enter'); await p.waitForSelector('.tw-nano .cm-content'); await h.wait(100); await p.keyboard.type('more '); await d.has('Modified', '.twtop'); await p.keyboard.press('Control+o'); await p.keyboard.press('Enter'); await d.has('Wrote 1 line', '.twmsg'); await p.keyboard.press('Control+x'); await idle(); await line('cat b.txt', '\nmore line from vim');
    await p.keyboard.type('seq 1 100 | less'); await p.keyboard.press('Enter'); await h.wait(300); await p.keyboard.press('Shift+G'); await h.wait(150); await d.same(/\n100\n\(END\)$/.test(await text()), true, 'the end in less'); await p.keyboard.press('q'); await idle();
    // the session goes on while the panel is closed; a new one has the same files; the page of its own; the setting of the workspace
    await d.click('#nbDkX'); await d.click('#dqR-term'); await line('echo back', '\nback'); await d.click('#wtLoad'); await h.wait(300); await idle(); await line('ls data', '\na.txt  b.txt'); await d.go(await p.evaluate(() => 'terminal/' + [...DX.wt.SS.keys()][0])); await d.has('Web terminal'); await line('echo page', '\npage'); await p.keyboard.type('exit'); await p.keyboard.press('Enter'); await h.wait(200); await d.same(/\nexit\n\nThe session has ended. Press Enter to start a new one.$/.test(await text()), true, 'the end of the session');
    await d.go('settings/other'); await p.evaluate(() => { const w = DX.ctx().ws; DX.setW(w, 'wt', false); save(); }); await d.go('editor'); await h.wait(300); await d.same(await p.$('#dqR-term'), null, 'the icon after the terminal is turned off');
  });
  dbx('sample notebooks: opened from the workspace, permission of the finance team, parameter', async (d, h, p) => {
    await d.start('workspace', { wh: true });
    // the folder of the sample notebooks at the root of the workspace
    await d.go('workspace'); await h.wait(300); const open = await p.evaluate(() => { const w = DX.ctx().ws; return ['clu', 'cash'].map(k => { const o = DX.ob.get(w, DX.SAM[k].id); return `${DX.ob.path(w, o)} ${o.lang} ${o.cells.length}`; }).join(' / '); });
    await d.same(open, '/Workspace/Project_Artifacts/Company Code Clustering python 16 / /Workspace/Project_Artifacts/Cash Flow Preparation python 15', 'the two notebooks of bestrun-ml');
    // the checks of the cost plan: only the finance team may read the plan, an admin can open the schema
    const go = async () => { await p.evaluate(() => { location.hash = DX.ob.href(DX.ctx().ws, DX.ob.get(DX.ctx().ws, DX.SAM.plan.id)); }); await p.waitForSelector('.nbc'); await h.wait(300); };
    const run = async () => { await d.click('[id^=nbRunAll]'); await p.waitForFunction(() => { const r = DX.nb.rt(DX.ob.get(DX.ctx().ws, DX.SAM.plan.id)); window.RUNS = (window.RUNS || 0) + (r.busy || (r.Q || []).length ? 1 : 0); return window.RUNS > 0 && !r.busy && !(r.Q || []).length; }, null, { timeout: 40000, polling: 100 }); await p.evaluate(() => { window.RUNS = 0; }); };
    const last = () => p.evaluate(() => { const w = DX.ctx().ws; const o = DX.ob.get(w, DX.SAM.plan.id); return o.cells.map(c => (DX.nb.rt(o).out[c.id] || []).filter(y => y.k === 'table' || y.k === 'err').map(y => y.k === 'err' ? y.m.split(']')[0].slice(1) : y.rows.length).join()).slice(1).join(' '); });
    await p.evaluate(() => { location.hash = '#/dbx/bestrun-finance/'; }); await h.wait(500); await go(); await run(); await d.same(await last(), 'INSUFFICIENT_PERMISSIONS   ', 'the first run without the permission');
    await p.evaluate(() => { location.hash = '#/dbx/bestrun-finance/explore/data/bestrun_finance/planning?tab=permissions'; }); await h.wait(500);
    await d.click('#dGrant'); await p.click('.ddlg .dsel'); await h.wait(150); await p.click('[role=option] >> text=Alex Archer'); await h.wait(100); await p.click('.ddlg header'); await p.click('.ddlg .dchk >> text="USE SCHEMA"'); await p.click('.ddlg .dchk >> text="SELECT"'); await d.click('#dGrantOk'); await h.wait(300);
    await go(); await run(); await d.same(await last(), '12 0 12 6', 'the checks with the permission');
    // a smaller tolerance shows more deviations
    await d.fill('#pv-tolerance', '5'); await p.keyboard.press('Enter'); await h.wait(300); await run(); await d.same(+(await last()).split(' ')[3] > 20, true, 'more deviations with a tolerance of 5 percent');
  });

  // jobs: the settings of a job in short, and waiting for the end of its newest run
  const job = (p, name, tasks, more = {}) => p.evaluate(([name, tasks, more]) => { const w = DX.ctx().ws; const J = DX.jobs.make(w, { name, tasks, ...more }); save(); return J.id; }, [name, tasks, more]);
  const ended = async (h, p, id, n = 1) => { for (let i = 0; i < 120; i++) { if (await p.evaluate(([id, n]) => { const J = DX.jobs.get(DX.ctx().ws, id); return J.runs.length >= n && J.runs.every(DX.jobs.final); }, [id, n])) { await h.wait(350); return; } await h.wait(150); } throw new Error('the run of the job does not end'); };
  const ways = (p, id, k = 0) => p.evaluate(([id, k]) => { const R = DX.jobs.get(DX.ctx().ws, id).runs[k]; return `${R.res} | ${R.tasks.filter((t, i, l) => !l.slice(i + 1).some(x => x.k === t.k && x.i === t.i)).map(t => `${t.k} ${t.res}${t.c ? ' ' + t.x : ''}`).join(', ')}`; }, [id, k]);
  const SQL1 = { task_key: 'age', sql_task: { query: { query_id: '2f6d0b8e-4c17-4a93-b0d5-8e1a7c3f5b26' }, warehouse_id: '50062d16c02d62e7' } }; const ROWS = { query: { query_id: '91c4e7da-6b02-4f38-9d7e-35a0b8f1c264' }, warehouse_id: '50062d16c02d62e7' };

  dbx('jobs: list, runs and the outputs of the sample jobs', async (d, h, p) => {
    await d.start('jobs'); await d.has('Weekly data checks', '.main'); await d.has('Cash flow preparation', '.main'); await d.fill('#jbQ', 'weekly'); await h.wait(300); await d.not('Cash flow preparation', '.main tbody'); await d.fill('#jbQ', ''); await h.wait(300);
    // the runs of all jobs, only the successful ones
    await d.go('jobs/runs'); await d.has('Run status'); const all = await p.$$eval('.main tbody tr', l => l.length); await d.same(all > 1, true, 'rows of the runs'); await d.pick('#jr_st', 'Succeeded'); await p.keyboard.press('Escape'); await h.wait(300); await d.same(await p.$$eval('.main tbody tr', l => l.length > 0 && l.every(r => /Succeeded/.test(r.innerText))), true, 'only successful runs');
    // the newest run of the weekly job: the way through If/else, the statements of a query, the iterations
    await d.go('jobs/738205561904417/runs'); await h.wait(500); const run = await p.evaluate(() => { const w = DX.ctx().ws; return DX.jobs.runs(w, DX.jobs.get(w, '738205561904417')).find(r => r.res === 'SUCCESS').id; }); await d.go(`jobs/738205561904417/runs/${run}`); await h.wait(600); await d.has('data_is_fresh', '.main'); await d.has('count_rows', '.main');
    await d.tab('List'); await d.has('newest_posting', '.main'); await d.tab('Timeline'); await d.has('group_companies', '.main'); await d.tab('Graph'); await h.wait(300);
    await p.click('.dgpn[data-k="n-newest_posting"] .jbrc'); await h.wait(700); await d.has('days_old', '.main'); await d.hash('/runs/'); await p.goBack(); await h.wait(600); await p.click('.dgpn[data-k="n-count_rows"] .jbrc'); await h.wait(700); await d.has('company_code_clusters', '.main');
    // the output of a notebook task and the statements of a run in the query history
    const nb = await p.evaluate(() => { const w = DX.ctx().ws; const J = DX.jobs.get(w, '602718394455018'); const R = DX.jobs.runs(w, J).find(r => r.res === 'SUCCESS'); return [R.id, R.tasks.find(t => t.k === 'prepare_time_series').id]; }); await d.go(`jobs/602718394455018/runs/${nb[1]}`); await p.waitForSelector('[id^="ce-"]', { timeout: 15000 }); await d.has('prepared_cash_flow_time_series', '.main');
    await d.go(`sql/history?run=${nb[0]}`); await h.wait(500); await d.has('SELECT', '.main tbody');
    await d.same(await d.sql("SELECT count(DISTINCT job_id) >= 3, count(*) > 100, count(*) FILTER (WHERE result_state = 'SUCCEEDED') > 80 FROM system.lakeflow.job_run_timeline"), '[[true,true,true]]', 'the runs in the system tables');
  });

  dbx('jobs: a new job by hand with a query, If/else and For each', async (d, h, p) => {
    await d.start('jobs', { wh: true }); await d.click('#jbNew'); await d.item('Job'); await h.wait(500); const id = await p.evaluate(() => DX.ctx().parts[0]); await d.click('#jbTitle'); await d.fill('#jbName', 'Checks by hand'); await p.keyboard.press('Enter'); await h.wait(250);
    await p.click('.jbti [data-kind="sql_task"]'); await h.wait(400); await d.fill('#jtName', 'age'); await p.click('#jtPath'); await h.wait(250); await p.click('.dso:has-text("Age of the cash flow data")'); await h.wait(200); await d.click('#jtSave'); await h.wait(300);
    const add = async k => { await d.click('#jtAdd'); await p.click(`.dlayer [data-kind="${k}"], .dpop [data-kind="${k}"]`); await h.wait(300); };
    await add('condition_task'); await d.fill('#jtName', 'fresh'); await d.fill('#jtLeft', '{{tasks.age.output.first_row.days_old}}'); await p.click('#jtOp'); await h.wait(150); await p.click('.dso >> text="<"').catch(() => p.click('.dso >> nth=3')); await h.wait(150); await d.fill('#jtRight', '100000'); await d.click('#jtSave'); await h.wait(300);
    await d.has('fresh', '.jbgg'); await d.click('#jtAdd'); await d.esc(); await d.esc();
    // the last task runs once for every value; it is added with the settings text, the rest was done with the mouse
    await p.evaluate(([id, R]) => { const w = DX.ctx().ws; const J = DX.jobs.get(w, id); const s = DX.jobs.pub(J); const T = { task_key: 'counts', depends_on: [{ task_key: 'fresh', outcome: 'true' }], for_each_task: { inputs: '["samples.bakehouse.sales_franchises","samples.nyctaxi.trips"]', concurrency: 2, task: { task_key: 'one_table', sql_task: { ...R, parameters: { table: '{{input}}' } } } } }; DX.jobs.reset(w, J, { ...s, tasks: [...s.tasks, T] }); delete DX.jobs.ed[id]; save(); render(); }, [id, ROWS]); await h.wait(400);
    await d.click('#jbRun'); await ended(h, p, id); await d.same(await ways(p, id), 'SUCCESS | age SUCCESS, fresh SUCCESS true, counts SUCCESS, one_table SUCCESS, one_table SUCCESS', 'the run');
    const R = await p.evaluate(id => DX.jobs.get(DX.ctx().ws, id).runs[0].id, id); await d.go(`jobs/${id}/runs/${R}`); await h.wait(600); await d.has('Succeeded', '.main'); await p.click('.dgpn[data-k="n-counts"] .jbrc'); await h.wait(700); await d.has('samples.nyctaxi.trips', '.main');
    await d.same(await d.sql(`SELECT count(*), count(DISTINCT task_key) FROM system.lakeflow.job_task_run_timeline WHERE job_id = '${id}'`), '[[5,4]]', 'the task runs in the system tables');
  });

  dbx('jobs: triggers, parameters, notifications, tags, permissions, clone and delete', async (d, h, p) => {
    await d.start('jobs'); const id = await job(p, 'All dialogs', [SQL1], { parameters: [{ name: 'region', default: 'eu' }] }); await d.go(`jobs/${id}/tasks`); await h.wait(300);
    const set = f => p.evaluate(([id, f]) => { const s = DX.jobs.pub(DX.jobs.get(DX.ctx().ws, id)); return JSON.stringify(s[f] === undefined ? null : s[f]); }, [id, f]); const opt = async (sel, t) => { await p.click(sel); await h.wait(200); await p.locator('.dpop .dso', { hasText: t }).first().click(); await h.wait(150); };
    // a schedule, a file arrival and what the dialog refuses
    await d.click('#jdTrg'); await opt('#jyType', 'File arrival'); await d.click('#jyTrgOk'); await d.has('Enter', '.ddlg'); await d.fill('#jyUrl', '/Volumes/bestrun_ml/default/files/invoices/'); await d.click('#jyTest'); await h.wait(400); await d.click('#jyTrgOk'); await h.wait(300); await d.same(JSON.parse(await set('trigger')).file_arrival.url, '/Volumes/bestrun_ml/default/files/invoices/', 'the address of the trigger'); await d.click('#jdTrg'); await opt('#jyType', 'Scheduled'); await d.click('#jyTrgOk'); await h.wait(300); await d.same(await p.evaluate(id => DX.jobs.get(DX.ctx().ws, id).set.triggers.length, id), 2, 'two triggers');
    // parameters, tags, messages, limits, description
    await d.click('#jdPrm'); await d.click('#jyPAdd'); await d.fill('#jyPK1', 'day'); await d.fill('#jyPV1', '{{job.trigger.time.iso_date}}'); await d.click('#jyPrmOk'); await d.same(JSON.parse(await set('parameters')).map(x => x.name).join(), 'region,day', 'the parameters');
    await d.click('#jdTag'); await d.fill('#jyTK0', 'team'); await d.fill('#jyTV0', 'treasury'); await d.click('#jyTagOk'); await d.same(await set('tags'), '{"team":"treasury"}', 'the tags'); await d.click('#jdNote'); await d.click('#jyEv0-failure'); await d.click('#jyNoteOk'); await d.same(await set('email_notifications'), '{"on_failure":["alex.archer@bestrun.example"]}', 'the messages');
    await d.click('#jdLim'); await d.fill('#jyWarn0', '10m'); await d.fill('#jyOut0', '1h'); await d.click('#jyLimOk'); await d.same(await set('timeout_seconds'), '3600', 'the timeout'); await d.click('#jdDesc'); await d.fill('#jyDesc', 'Tries **every** dialog.'); await d.click('#jyDescOk'); await d.has('Tries **every** dialog.');
    // permissions, a copy, deleting
    await d.click('#jdAcl'); await p.click('#shWho'); await h.wait(150); await p.locator('.dpop input').first().fill('Dana'); await h.wait(200); await p.locator('.dpop .dso').first().click(); await opt('#shLvl', 'Can Manage Run'); await p.locator('.ddlg button', { hasText: /^Add$/ }).click(); await h.wait(250); await d.has('Dana Cole', '.ddlg'); await d.esc();
    await d.click('#jbKebab'); await d.item('Clone job'); await d.click('#dOk'); await h.wait(400); await d.has('All dialogs', 'h1'); const c = await p.evaluate(() => DX.ctx().parts[0]); await d.same(c !== id, true, 'a new job'); await d.same(await p.evaluate(c => DX.jobs.get(DX.ctx().ws, c).set.triggers.every(t => t.pause_status === 'PAUSED'), c), true, 'the triggers of the copy are paused');
    await d.click('#jbKebab'); await d.item('Delete job'); await d.click('#dYes'); await h.wait(300); await d.same(await p.evaluate(c => !DX.jobs.get(DX.ctx().ws, c), c), true, 'the copy is deleted');
  });

  dbx('jobs: settings as YAML with checks, other code views', async (d, h, p) => {
    await d.start('jobs'); const J = '738205561904417'; await d.go(`jobs/${J}/tasks`); await h.wait(300); await d.click('#jbKebab'); await d.item('Edit as YAML'); await h.wait(900); const K = 'jy-' + J;
    const sub = (a, b) => p.evaluate(([k, a, b]) => { const v = DX.codeOf(k); const i = v.state.doc.toString().indexOf(a); if (i < 0) throw new Error('not in the text: ' + a); v.dispatch({ changes: { from: i, to: i + a.length, insert: b } }); }, [K, a, b]);
    await sub('concurrency: 2', 'concurency: 2'); await h.wait(700); await d.has('concurency', '.jcdq'); await d.has('Line ', '.jcdq'); await sub('concurency: 2', 'concurrency: 3'); await sub('default: "60"', 'default: 1.10'); await h.wait(700); await d.click('#jcSave'); await h.wait(400);
    await d.same(await p.evaluate(j => { const s = DX.jobs.get(DX.ctx().ws, j).set; return JSON.stringify([s.parameters[0].default, s.tasks.find(t => t.for_each_task).for_each_task.concurrency]); }, J), '["1.10",3]', 'the saved values');
    await p.evaluate(j => { const w = DX.ctx().ws; DX.jobs.asCode(w, DX.jobs.get(w, j)); }, J); await h.wait(600); await d.click('.jcdh ~ * >> text="Python"'); await h.wait(300); await d.same(await p.evaluate(k => /jobs\.create\(/.test(DX.codeOf(k).state.doc.toString()), 'jyv-' + J), true, 'the Python text'); await d.click('.jcdh ~ * >> text="JSON"'); await h.wait(300); await d.same(await p.evaluate(k => JSON.parse(DX.codeOf(k).state.doc.toString()).name, 'jyv-' + J), 'Weekly data checks', 'the JSON text');
  });

  dbx('jobs: a failed run, repair with another value, backfill, cancel', async (d, h, p) => {
    await d.start('jobs', { wh: true }); const id = await job(p, 'Repair me', [{ task_key: 'count', sql_task: { ...ROWS, parameters: { table: '{{job.parameters.table}}' } } }, { ...SQL1, depends_on: [{ task_key: 'count' }] }, { task_key: 'warn', run_if: 'AT_LEAST_ONE_FAILED', depends_on: [{ task_key: 'count' }], condition_task: { op: 'EQUAL_TO', left: '1', right: '1' } }], { parameters: [{ name: 'table', default: 'no_such_table' }] });
    await d.go(`jobs/${id}/tasks`); await d.click('#jbRun'); await ended(h, p, id); await d.same(await ways(p, id), 'FAILED | count FAILED, age UPSTREAM_FAILED, warn SUCCESS true', 'the failed run');
    const run = await p.evaluate(id => DX.jobs.get(DX.ctx().ws, id).runs[0].id, id); await d.go(`jobs/${id}/runs/${run}`); await h.wait(500); await d.has('no_such_table'); await d.click('#jrRep'); await h.wait(200); await d.click('#jyE-table'); await d.fill('#jyV-table', 'samples.bakehouse.sales_franchises'); await d.click('#jyRepOk'); await h.wait(700); await ended(h, p, id); await d.same(await ways(p, id), 'SUCCESS | count SUCCESS, age SUCCESS, warn EXCLUDED', 'the repaired run');
    await d.same(await d.sql(`SELECT result_state FROM system.lakeflow.job_run_timeline WHERE job_id = '${id}' ORDER BY period_start_time`), '[["FAILED"],["SUCCEEDED"]]', 'both parts of the run in the system table');
    // three days at once, then a run that is stopped while the warehouse starts
    await d.go(`jobs/${id}/tasks`); await d.click('#jbRunM'); await d.item('Run backfill'); await d.click('#jyE-table'); await d.fill('#jyV-table', 'samples.nyctaxi.trips'); await d.fill('#jyBn', '3'); await d.click('#jyBackOk'); await h.wait(500); await ended(h, p, id, 4); await d.same(await p.evaluate(id => DX.jobs.get(DX.ctx().ws, id).runs.filter(r => r.back && r.res === 'SUCCESS').length, id), 3, 'the runs of the backfill');
    const c = await p.evaluate(id => { const w = DX.ctx().ws; const J = DX.jobs.get(w, id); DX.wh.stop(w, DX.wh.def(w)); const R = DX.jobs.start(w, J, { k: 'ONE_TIME' }); save(); return R.id; }, id); await d.go(`jobs/${id}/runs/${c}`); await h.wait(300); await d.click('#jrStop'); await p.click('#dYes', { timeout: 1000 }).catch(() => {}); await ended(h, p, id, 5); await d.has('Canceled', '.main');
  });

  dbx('jobs: a notebook runs on a schedule and shows its last run', async (d, h, p) => {
    await d.start('workspace', { wh: true }); await p.evaluate(() => { const c = DX.ctx(); const o = DX.nb.fresh(c, 0, '', { lang: 'sql', n: 'Daily rows', cells: [DX.nb.cell('SELECT :country AS country, count(*) AS franchises FROM samples.bakehouse.sales_franchises WHERE country = :country')] }); window.TNB = o.id; }); await h.wait(600); await p.evaluate(() => { const c = DX.ctx(); const o = DX.ob.get(c.ws, window.TNB); DX.nb.attach(c.ws, o, DX.wh.def(c.ws).id); save(); render(); }); await h.wait(300);
    await d.click('[id^=nbSch]'); await d.fill('#jwName', 'Rows every hour'); await d.click('#jwMore'); await d.click('#jwPadd'); await d.fill('#jwK0', 'country'); await d.fill('#jwV0', 'US'); await d.click('#jwOk'); await h.wait(300); const id = await p.evaluate(() => Object.values(DX.ctx().ws.jobs).find(J => J.set.name === 'Rows every hour').id); await d.same(await p.evaluate(id => DX.jobs.get(DX.ctx().ws, id).set.triggers.length, id), 1, 'one trigger');
    if (!await p.$(`#jwKeb-${id}`)) await d.click('[id^=nbSch]'); await d.click(`#jwKeb-${id}`); await d.item('Run now'); await ended(h, p, id); await d.same((await ways(p, id)).split(' |')[0], 'SUCCESS', 'the run');
    // the results of the last run in the notebook, taken over with one click
    await d.esc(); await d.esc(); await p.evaluate(id => { const c = DX.ctx(); DX.nb.seeRun(c.ws, DX.ob.get(c.ws, window.TNB)); }, id); await h.wait(900); await d.has('US', '.nbo'); await d.click('#nbTake'); await h.wait(600); await d.has('franchises', '.nbo'); await d.go('jobs'); await d.has('Rows every hour');
  });

  /* ---------- experiments and models ---------- */
  // an experiment with six runs, made with the calls that the MLflow library uses, and a model of the last one
  const mlapi = (p, verb, path, body = {}) => p.evaluate(async ([v, u, b]) => { const r = await DX.api.call(DX.ctx().ws, v, '/api/2.0/mlflow/' + u, v === 'GET' ? { query: b } : { body: b }); if (r.error) throw new Error(r.error.message); return r.json; }, [verb, path, body]);
  const rates = async p => {
    const e = (await mlapi(p, 'POST', 'experiments/create', { name: '/Users/alex.archer@bestrun.example/Rates' })).experiment_id; const runs = []; const t = Date.now() - 6e5;
    for (let i = 0; i < 6; i++) {
      const r = (await mlapi(p, 'POST', 'runs/create', { experiment_id: e, run_name: 'trial-' + i, start_time: t + i * 6e4 })).run.info.run_id; runs.push(r);
      await mlapi(p, 'POST', 'runs/log-batch', { run_id: r, params: [{ key: 'depth', value: String(2 + i % 3) }, { key: 'kind', value: i % 2 ? 'tree' : 'forest' }], metrics: [...[0, 1, 2, 3].map(s => ({ key: 'loss', value: 2 / (s + 1 + i), timestamp: t + i * 6e4 + s * 1e3, step: s })), { key: 'rmse', value: 5 - i / 2, timestamp: t + i * 6e4, step: 0 }] });
      await mlapi(p, 'POST', 'runs/update', { run_id: r, status: i === 1 ? 'FAILED' : 'FINISHED', end_time: t + i * 6e4 + 9e3 });
    }
    const m = (await mlapi(p, 'POST', 'logged-models', { experiment_id: e, name: 'rate-model', source_run_id: runs[5] })).model.info.model_id;
    await p.evaluate(async id => { const { m } = await DX.ml.mod(DX.ctx().ws, id); await DX.ml.write(m, 'MLmodel', "flavors:\n  python_function:\n    loader_module: mlflow.sklearn\n    python_version: 3.12.3\n  sklearn:\n    sklearn_version: 1.6.1\nsignature:\n  inputs: '[{\"type\": \"double\", \"name\": \"rate\", \"required\": true}]'\n  outputs: '[{\"type\": \"double\", \"required\": true}]'\n  params: null\n"); await DX.ml.write(m, 'requirements.txt', 'scikit-learn==1.6.1\n'); }, m);
    await mlapi(p, 'PATCH', 'logged-models/' + m, { status: 'LOGGED_MODEL_READY' }); await mlapi(p, 'POST', 'runs/outputs', { run_id: runs[5], models: [{ model_id: m, step: 0 }] }); await p.evaluate(() => { save(); render(); }); return { e, runs, m };
  };
  const names = p => p.evaluate(() => [...document.querySelectorAll('.mxt tbody a.dl.t')].map(a => a.textContent).join(' '));

  dbx('experiments: search, sort and group runs, delete and restore, compare', async (d, h, p) => {
    await d.start('ml/experiments'); await d.click('text=Create experiment'); await d.has('Name', '.ddlg'); await d.esc(); const x = await rates(p); await d.go('ml/experiments'); await d.has('Rates'); await d.click('.main table >> text=Rates'); await h.wait(500); await d.same(await names(p), 'trial-5 trial-4 trial-3 trial-2 trial-1 trial-0', 'the runs, the newest first');
    await d.fill('#mxQ', "metrics.rmse < 4 and params.kind = 'tree'"); await p.keyboard.press('Enter'); await h.wait(500); await d.same(await names(p), 'trial-5 trial-3', 'the runs that fit'); await d.fill('#mxQ', 'metrics.rmse <'); await p.keyboard.press('Enter'); await h.wait(400); await d.has('Invalid', '.main'); await d.fill('#mxQ', ''); await p.keyboard.press('Enter'); await h.wait(400);
    await d.click('#mxGrp'); await d.click('.dpop >> text="kind"'); await h.wait(300); await d.esc(); await d.has('kind: forest'); await d.has('kind: tree'); await d.click('#mxGrp'); await d.click('.dpop >> text="kind"'); await d.esc(); await h.wait(300);
    for (const n of [0, 1]) await d.click(`.mxt tbody tr >> nth=${n} >> label.dchk`); await d.click('#mxDel'); await d.click('#dYes'); await d.note('2 runs deleted'); await d.same(await names(p), 'trial-3 trial-2 trial-1 trial-0', 'the runs that stay'); await d.click('#mxState'); await d.item('Deleted'); await h.wait(300); await d.same(await names(p), 'trial-5 trial-4', 'the deleted runs');
    await d.click('.mxt thead label.dchk'); await d.click('#mxRes'); await h.wait(300); await d.click('#mxState'); await d.item('Active'); await h.wait(300); await d.same((await names(p)).split(' ').length, 6, 'all runs again');
    for (const n of [0, 2]) await d.click(`.mxt tbody tr >> nth=${n} >> label.dchk`); await d.click('#mxCmp'); await h.wait(600); await d.hash('ml/compare-runs'); await d.has('trial-5'); await d.has('trial-3'); await d.has('depth');
    await d.same(await d.sql(`SELECT count(*), max(size(aggregated_metrics)), max_by(params['depth'], start_time) FROM system.mlflow.runs_latest WHERE experiment_id = '${x.e}'`), '[[6,2,"4"]]', 'the system table with the runs'); await d.same(await d.sql(`SELECT metric_name, count(*), round(max(metric_value), 2) FROM system.mlflow.run_metrics_history WHERE run_id = '${x.runs[0]}' GROUP BY 1 ORDER BY 1`), '[["loss",4,2],["rmse",1,5]]', 'the system table with the metrics');
  });

  dbx('experiments: charts, page of a run, register its model', async (d, h, p) => {
    await d.start('ml/experiments'); const x = await rates(p); await d.go('ml/experiments/' + x.e); await d.click('.mxvw button >> nth=1'); await h.wait(700); await d.has('loss', '.mkc, .main'); await d.same(await p.evaluate(() => document.querySelectorAll('.mkc svg').length >= 2), true, 'the charts are drawn'); await d.click('#mkAdd'); await d.click('.dlayer >> text=Scatter chart'); await h.wait(400); await d.click('#mkOk'); await h.wait(500); await d.has('Comparing', '.main').catch(() => d.has('rmse'));
    await d.go(`ml/experiments/${x.e}/runs/${x.runs[5]}`); await h.wait(400); await d.has('trial-5'); await d.has('2.5'); await d.has('rate-model'); await d.tab('Model metrics'); await h.wait(500); await d.has('loss'); await d.tab('Artifacts'); await h.wait(300);
    await d.tab('Overview'); await d.click('#mrRegB'); await h.wait(200); await d.pick('#mrRm', 'Create new model'); await d.fill('input#mrRn, #mrRn input', 'exchange rates'); await d.click('#mrRok'); await h.wait(300); await d.has('must not contain', '.ddlg').catch(() => d.has('can', '.ddlg')); await d.fill('input#mrRn, #mrRn input', 'exchange_rates'); await d.click('#mrRok'); await h.wait(700); await d.note('exchange_rates');
    await d.go('ml/models'); await d.has('bestrun_ml.default.exchange_rates'); await d.click('text=bestrun_ml.default.exchange_rates'); await h.wait(400); await d.click('text=Version 1'); await h.wait(400); await d.has('trial-5'); await d.has('Ready'); await d.tab('Artifacts'); await h.wait(300); await d.has('requirements.txt'); await d.has('rate'); await d.tab('Overview');
    await d.go('explore/models/bestrun_ml/default/exchange_rates'); await p.hover('.mgvt tbody tr >> nth=0'); await d.click('.mgvt tbody tr >> nth=0 >> text=Add alias'); await d.click('#mgAl'); await p.keyboard.type('champion'); await h.wait(200); await p.keyboard.press('Enter'); await h.wait(200); await d.click('#mgAlOk'); await d.note('Aliases saved'); await d.has('champion', '.mgvt');
    await d.go('explore/models/bestrun_ml/default/exchange_rates/version/1'); await d.click('text=Copy this version'); await d.pick('#mrRm', 'Create new model'); await d.fill('input#mrRn, #mrRn input', 'exchange_rates_prod'); await d.click('#mrRok'); await h.wait(600); await d.note('Model version copied'); await d.go('explore/models/bestrun_ml/default/exchange_rates_prod/version/1'); await d.has('Copied from'); await d.click('#mgKeb'); await d.item('Delete'); await d.click('#dYes'); await h.wait(300); await d.has('No versions yet');
  });

  dbx('models: deployment job with an approval, job that waits for an alias', async (d, h, p) => {
    await d.start('ml/experiments', { wh: true }); const x = await rates(p); const reg = () => p.evaluate(async id => { const w = DX.ctx().ws; const { m } = await DX.ml.mod(w, id); const y = await DX.ml.register(w, { P: DX.ml.ui.placeOfMod(w, m), dir: '', mod: m }, 'bestrun_ml.default.rates', { make: !DX.ml.models(w).length }); save(); render(); return y.v; }, x.m); await reg();
    const nb = (n, text) => p.evaluate(([n, t]) => { const w = DX.ctx().ws; const o = DX.nb.make(w, { n, p: DX.ob.home(w).id, lang: 'sql' }); o.cells = [DX.nb.cell(t)]; save(); return { id: o.id, path: DX.ob.path(w, o) }; }, [n, text]); const W1 = await p.evaluate(() => DX.wh.def(DX.ctx().ws).id); const check = await nb('Approval', "SELECT raise_error('Version is not approved yet')"); const dep = await nb('Deployment', 'SELECT :model_name AS model, :model_version AS version');
    const id = await job(p, 'Deploy rates', [{ task_key: 'Approval_Check', notebook_task: { notebook_path: check.path, warehouse_id: W1 } }, { task_key: 'Deployment', depends_on: [{ task_key: 'Approval_Check' }], notebook_task: { notebook_path: dep.path, warehouse_id: W1 } }], { parameters: [{ name: 'model_name', default: '' }, { name: 'model_version', default: '' }] }); await job(p, 'Without parameters', [SQL1]);
    await d.go('explore/models/bestrun_ml/default/rates'); await d.click('#mgDep'); await d.pick('#mgJob', 'Without parameters'); await d.click('#mgJobOk'); await d.has('needs the job parameters', '.ddlg'); await d.pick('#mgJob', 'Deploy rates'); await d.click('#mgJobOk'); await d.note('Deployment job connected');
    await d.same(await reg(), 2, 'the new version'); await h.wait(300); await ended(h, p, id); await d.same(await ways(p, id), 'FAILED | Approval_Check FAILED, Deployment UPSTREAM_FAILED', 'the first run'); await d.go('explore/models/bestrun_ml/default/rates/version/2'); await d.has('waits for an approval'); await p.evaluate(id => { DX.ob.get(DX.ctx().ws, id).cells[0].t = 'SELECT 1 AS approved'; save(); }, check.id);
    await d.click('#mgAp'); await h.wait(500); await d.note('Version approved'); await ended(h, p, id); await d.same(await ways(p, id), 'SUCCESS | Approval_Check SUCCESS, Deployment SUCCESS', 'the run after the approval'); await d.has('Approval_Check: Approved'); await d.has('Approval_Check approved by');
    // a trigger that starts when the alias champion is set
    const t = await job(p, 'After an alias', [{ task_key: 'tell', notebook_task: { notebook_path: dep.path, warehouse_id: W1, base_parameters: { model_name: '{{job.trigger.model.updates}}', model_version: '0' } } }]); await d.go('jobs/' + t); await d.click('text=Add trigger'); await d.pick('#jyType', 'Model update'); await d.click('#jyMod'); await h.wait(150); await p.click('[role=option] >> text=bestrun_ml.default.rates'); await d.pick('#jyMc', 'Model alias is set'); await d.click('#jyMa'); await p.keyboard.type('champion'); await h.wait(150); await p.keyboard.press('Enter'); await h.wait(150); await d.click('#jyTrgOk'); await h.wait(4600);
    await p.evaluate(async () => { const w = DX.ctx().ws; const r = await DX.api.call(w, 'PUT', '/api/2.1/unity-catalog/models/bestrun_ml.default.rates/aliases/champion', { body: { version_num: 2 } }); if (r.error) throw new Error(r.error.message); save(); });
    for (let i = 0; i < 40 && !await p.evaluate(t => DX.jobs.get(DX.ctx().ws, t).runs.length, t); i++) await h.wait(300); await ended(h, p, t); await d.same((await ways(p, t)).split(' ')[0], 'SUCCESS', 'the run that the alias started');
  });
};
