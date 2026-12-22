// Click-through tests for MyBDC. Run: node tests/flows.js [name-filter]
// Needs Playwright (npm i -D playwright, or a global install). Opens index.html from disk, clicks through
// every flow below and fails on any page error or broken step. Screenshots of failures go to tests/out/.
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = 'file://' + path.resolve(__dirname, '..', 'index.html');
const OUT = path.join(__dirname, 'out');
const only = process.argv[2] || '';
const T = [];
const test = (name, fn) => T.push({ name, fn });

/* ---------- helpers ---------- */
function H(p) {
  const dlg = () => p.locator('ui5-dialog[open]').last();
  const h = {
    async go(route) { await p.goto(ROOT + route); await p.waitForTimeout(400); },
    async fresh(route = '#/') { await p.goto(ROOT + '#/'); await p.evaluate(() => localStorage.clear()); await p.goto(ROOT + route); await p.reload(); await p.waitForTimeout(600); },
    dlg,
    async btn(text, scope) { const l = (scope || p).locator('ui5-button', { hasText: text }).filter({ visible: true }).first(); await l.click(); await p.waitForTimeout(250); },
    async icon(tooltip, scope) { await (scope || p).locator(`ui5-button[tooltip="${tooltip}"]`).filter({ visible: true }).first().click(); await p.waitForTimeout(250); },
    async menu(text) { await p.locator('ui5-menu[open] ui5-menu-item', { hasText: text }).first().click(); await p.waitForTimeout(400); },
    async fill(name, value) { const el = dlg().locator(`[name="${name}"]`).first(); const tag = await el.evaluate(e => e.tagName);
      if (tag === 'UI5-TEXTAREA') await el.locator('textarea').fill(value); else await el.locator('input').fill(value); await p.waitForTimeout(100); },
    async select(name, text) { // pick an option by its visible text, the way a user does
      const el = dlg().locator(`ui5-select[name="${name}"]`).first(); await el.click(); await p.waitForTimeout(250);
      await p.locator('ui5-option', { hasText: text }).filter({ visible: true }).first().click(); await p.waitForTimeout(350); },
    async check(name, on = true) { const el = dlg().locator(`[name="${name}"]`).first(); const cur = await el.evaluate(e => !!e.checked); if (cur !== on) { const box = await el.boundingBox(); await el.click({ position: { x: 12, y: Math.min(box.height / 2, 18) } }); await p.waitForTimeout(300); } },
    async ok(text) { await h.btn(text, dlg()); await p.waitForTimeout(400); },
    async text() { return p.locator('#main').evaluate(m => m.innerText + ' ' + [...m.querySelectorAll('[title-text],[subtitle-text],[text],[header-text]')].map(e => ['title-text', 'subtitle-text', 'text', 'header-text'].map(a => e.getAttribute(a) || '').join(' ')).join(' ')); },
    async dlgText() { return dlg().evaluate(m => (m.getAttribute('header-text') || '') + ' ' + m.innerText + ' ' + [...m.querySelectorAll('[title-text],[text],[header-text]')].map(e => ['title-text', 'text', 'header-text'].map(a => e.getAttribute(a) || '').join(' ')).join(' ') + ' ' + [...m.querySelectorAll('[slot="valueStateMessage"]')].map(e => e.textContent).join(' ')); },
    async tab(text) { await p.locator('ui5-tabcontainer [role="tab"]', { hasText: new RegExp('^\\s*' + text.replace(/[()&]/g, m => '\\' + m)) }).filter({ visible: true }).first().click(); await p.waitForTimeout(350); },
    async expect(cond, msg) { if (!cond) throw new Error(msg); },
    async has(str, where) { const t = where === 'dlg' ? await h.dlgText() : await h.text(); if (!t.includes(str)) throw new Error(`expected "${str}" on ${where === 'dlg' ? 'the dialog' : 'the page'}`); },
    async hasNot(str) { const t = await h.text(); if (t.includes(str)) throw new Error(`did not expect "${str}"`); },
    state: () => p.evaluate(() => JSON.parse(localStorage.getItem('mybdc-state-v1'))),
    wait: ms => p.waitForTimeout(ms),
    async rowAction(name) { // "Actions" overflow button of the table row whose name cell has this text
      await p.locator('ui5-table-row', { has: p.locator('a', { hasText: new RegExp(`^${name}$`) }) }).locator('ui5-button[tooltip="Actions"]').first().click(); await p.waitForTimeout(300); },
  };
  return h;
}


const job = async (p, text, ms = 20000) => { await p.waitForFunction(t => document.querySelector('#main').innerText.includes(t), text, { timeout: ms }); await p.waitForTimeout(400); };
const tag = (p, text) => p.waitForFunction(t => (document.querySelector('.ostag') || {}).textContent === t, text, { timeout: 20000 });
const pickSys = async (h, name) => { await h.select('sys', name); };

/* ---------- cockpit ---------- */
test('start and home', async (h, p) => {
  await h.fresh('#/'); await h.has('Ready to use'); await p.locator('.ocard').first().click(); await h.wait(500);
  await h.has('Welcome to SAP Business Data Cloud Cockpit'); await h.has('Working Capital Insights'); await h.has('Latest Content and Packages');
  for (const [n, t] of [['Intelligent Content', 'Available content and packages'], ['System Landscape', 'BestRun BDC EU10 Setup'], ['Monitoring', 'Data Load Status'], ['Home', 'My Content and Packages']]) { await p.locator('.onav a', { hasText: n }).first().click(); await h.wait(400); await h.has(t); }
  await p.locator('.obar ui5-button').first().click(); await h.wait(300); await h.expect(await p.locator('.onav.closed').count(), 'side menu closes');
});
test('lists: search, sort, tabs', async (h, p) => {
  await h.fresh('#/bdc/content'); await p.locator('.osearch input').fill('treasury'); await h.wait(300);
  await h.has('Available content and packages (1)'); await h.expect(await p.locator('.otab tbody tr:visible').count() === 1, 'one row left');
  await p.locator('.osearch input').fill(''); await h.wait(300); await p.locator('.oth', { hasText: 'Name' }).first().click(); await h.wait(300); await h.menu('Sort Descending');
  const f = await p.locator('.otab tbody tr').first().innerText(); await h.expect(/^(W|Sp|SAP T|SAP W|S)/.test(f), 'sorted descending: ' + f);
  await p.locator('.otabs a', { hasText: 'Installed' }).click(); await h.wait(400); await h.has('Installed content and packages (3)');
});
test('intelligent content: install and uninstall', async (h, p) => {
  await h.fresh('#/bdc/content/lri'); await h.btn('Install'); await h.ok('Start Pre-Check'); await h.has('required', 'dlg').catch(() => h.has('Select', 'dlg'));
  if (await p.evaluate(() => !document.querySelector('ui5-dialog[open] [name=sys]').selectedOption?.getAttribute('value'))) await pickSys(h, 'SFBESTRUN01');
  await h.select('loc', 'BestRun BDC EU10 Setup'); await h.ok('Start Pre-Check'); await tag(p, 'Pre-Check in Progress'); await p.reload(); await tag(p, 'Installation in Process'); await tag(p, 'Installed');
  await h.btn('Open'); await h.menu('SAP_IA_Learning'); await h.has('Source: SFBESTRUN01', 'dlg'); await h.ok('Close');
  await h.btn('Uninstall'); await h.fill('w', 'no'); await h.ok('Uninstall'); await h.has('Enter the word Uninstall', 'dlg'); await h.fill('w', 'Uninstall'); await h.ok('Uninstall');
  await job(p, 'Installed content and packages (3)');
});
test('intelligent content: failed install and repair', async (h, p) => {
  await h.fresh('#/bdc/content/wfi'); await h.btn('Install'); await h.select('loc', 'BestRun'); await h.ok('Start Pre-Check'); await tag(p, 'Installation Failed');
  await p.locator('.ostrip a').click(); await h.wait(300); await h.has('Correlation ID', 'dlg'); await h.ok('Close');
  await h.btn('Repair'); await h.menu('Cleanup Installation'); await h.ok('Yes'); await h.wait(500); await tag(p, 'Available');
  await h.btn('Install'); await h.select('loc', 'BestRun'); await h.ok('Start Pre-Check'); await tag(p, 'Installation Failed'); await h.btn('Repair'); await h.menu('Retry Install'); await h.ok('Yes'); await tag(p, 'Installed');
});
test('intelligent content: action required', async (h, p) => {
  await h.fresh('#/bdc/content/spi'); await h.btn('Install'); await h.select('loc', 'BestRun'); await h.ok('Start Pre-Check'); await tag(p, 'Action Required');
  await p.locator('.ostrip a').click(); await h.wait(300); await h.has('PurchaseContract', 'dlg'); await h.ok('Proceed with Warnings'); await tag(p, 'Installed');
});
test('data package: activate, action required, monitor', async (h, p) => {
  await h.fresh('#/bdc/content/sal'); await h.btn('Manage Package'); await h.menu('Activate Package'); await h.ok('Start Pre-Check'); await h.expect(await h.dlg().count(), 'source system is required');
  await pickSys(h, 'HE4_400_BESTRUN'); await h.ok('Start Pre-Check'); await tag(p, 'Activating'); await tag(p, 'Action Required');
  await p.locator('.ostrip a').first().click(); await h.wait(300); await h.ok('Proceed with Warnings'); await p.waitForFunction(() => /^(Active|Partially Active)$/.test((document.querySelector('.ostag') || {}).textContent), null, { timeout: 25000 });
  const s = await h.state(); await h.expect(s.dps['BillingDocument@s4'].life === 'Active', 'BillingDocument is active'); await h.go('#/bdc/monitoring'); await h.has('BillingDocument');
});
test('data package: select, deactivate, not operational', async (h, p) => {
  await h.fresh('#/bdc/content/i-xap'); const row = p.locator('#box-dp-i-xap tr', { hasText: 'Country' }).first(); await row.locator('ui5-checkbox').click(); await h.wait(400);
  await h.btn('Manage', p.locator('#box-dp-i-xap')); await h.menu('Deactivate'); await h.has('Working Capital Insights', 'dlg'); await h.ok('Deactivate'); await h.fill('w', 'Deactivate'); await h.ok('Deactivate'); await tag(p, 'Partially Active');
  await h.go('#/bdc/content/i-wci'); await tag(p, 'Not Operational');
});
test('data package: update', async (h, p) => {
  await h.fresh('#/bdc/content/i-chr'); await h.has('Update Available'); await h.btn('Manage Package'); await h.menu('Update Package'); await h.has('0.9.0', 'dlg'); await h.ok('Update');
  await p.waitForFunction(() => { const s = JSON.parse(localStorage.getItem('mybdc-state-v1')); return s.inst.find(i => i.id === 'i-chr').ver !== '1.2.0'; }, null, { timeout: 20000 }); await h.wait(400); await h.hasNot('Update Available');
});
test('story, versions, pictures', async (h, p) => {
  await h.fresh('#/bdc/content/i-wci'); await h.btn('Open'); await h.menu('SAP'); await h.has('Cash Conversion Cycle', 'dlg');
  for (let k = 0; k < 4; k++) await h.icon('Next Page'); await h.has('Inventory Turnover Ratio', 'dlg'); await h.ok('Close');
  await h.icon('Version History'); await h.has('Active version', 'dlg'); await h.ok('Close'); await p.locator('.othumb').nth(1).click(); await h.wait(300); await h.expect(await h.dlg().count(), 'picture opens'); await h.ok('Close');
  await p.locator('.otabs a', { hasText: 'Details' }).click(); await h.wait(400); await h.expect(await p.evaluate(() => document.querySelector('#main').scrollTop) > 100, 'tab scrolls to the section');
});
test('system landscape', async (h, p) => {
  await h.fresh('#/bdc/landscape'); await h.btn('Test Connection'); await h.wait(1700); await h.has('operational', 'dlg'); await h.ok('Close');
  await p.locator('.olink', { hasText: 'snowflake' }).click(); await h.wait(300); await h.has('SAP Snowflake', 'dlg'); await h.ok('Close');
});
test('monitoring', async (h, p) => {
  await h.fresh('#/bdc/monitoring'); await p.locator('ui5-select[accessible-name="Data Load Status"]').click(); await h.wait(250); await p.locator('ui5-option', { hasText: 'Warning' }).filter({ visible: true }).click(); await h.wait(500);
  await h.has('EntryViewJournalEntry'); await p.locator('tr', { hasText: 'EntryViewJournalEntry' }).first().locator('.ochv a').click(); await h.wait(400); await h.has('Data Flow Monitor');
  const dl = p.waitForEvent('download'); await h.btn('Download Error Records'); await h.ok('Download'); await h.expect(/error_records/.test((await dl).suggestedFilename()), 'csv is downloaded');
  await p.locator('.otabs a', { hasText: 'History' }).click(); await h.wait(400); await p.locator('ui5-panel').first().click({ position: { x: 20, y: 15 } }); await h.wait(500); await h.btn('Next'); await h.wait(300);
  await h.go('#/bdc/monitoring/dp/EntryViewJournalEntry%40s4?tab=history&run=1'); await h.has('Run RUN');
  await h.go('#/bdc/monitoring?tab=content'); await h.has('Working Capital Insights'); await p.locator('.ochv a').first().click(); await h.wait(400); await h.has('Installation Timestamp');
});
test('notifications, support, settings, reset', async (h, p) => {
  await h.fresh('#/bdc'); await p.locator('.obar ui5-button[tooltip="Notifications"]').click(); await h.wait(500); await p.locator('#nAll').click(); await h.wait(300); await h.expect((await h.state()).notes.every(n => n.read), 'notifications read'); await p.keyboard.press('Escape'); await h.wait(300);
  await p.locator('.obar ui5-button[tooltip="Support"]').click(); await h.wait(300); await h.has('Tenant ID', 'dlg'); await h.ok('Close');
  const prof = async t => { await p.locator('.obar ui5-avatar').click(); await h.wait(300); await h.menu(t); };
  await prof('Settings'); await p.locator('ui5-li[data-t="Appearance"]').click(); await h.wait(300); await p.locator('ui5-select[data-k=theme]').click(); await h.wait(300); await p.locator('ui5-option', { hasText: 'High Contrast Black' }).filter({ visible: true }).click(); await h.wait(600);
  await h.expect(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sapBackgroundColor').trim()) === '#000', 'theme is applied'); await h.ok('Close');
  await prof('Reset sample data'); await h.ok('Reset'); await h.expect((await h.state()).notes.some(n => !n.read), 'sample data is back');
});
test('catalog: search, filters and views', async (h, p) => {
  await h.fresh('#/bdc/catalog'); await p.locator('.sinp input').fill('cost'); await p.keyboard.press('Enter'); await h.wait(400); await h.has('Cost Center'); await h.hasNot('Bank Account');
  await p.locator('.sinp input').fill(''); await p.keyboard.press('Enter'); await h.wait(300); await h.icon('Show filters'); await p.locator('.spanel ui5-checkbox[accessible-name="Lifecycle Status: Active"]').click(); await h.wait(400); await h.has('Filtered By: Lifecycle Status (Active)');
  await p.locator('.sfil', { hasText: 'Line of Business' }).locator('.sfm').click(); await h.wait(400); await p.locator('ui5-dialog[open] .otabs a', { hasText: 'Define Conditions' }).click(); await p.locator('ui5-dialog[open] .fcond input').fill('human'); await h.ok('OK'); await h.has('Department'); await h.hasNot('Cost Center');
  await h.icon('Display as Table'); await h.icon('Select Columns'); await p.locator('ui5-dialog[open] [data-c="cat"]').click(); await h.ok('OK'); await h.has('Category'); await h.icon('Display as List'); await h.icon('Show details'); await h.has('ORD ID');
  await h.icon('Clear filters'); await h.icon('Sort'); await h.ok('OK'); await h.go('#/bdc/catalog?c=fav'); await h.has('Company Code');
});
test('catalog: data product page', async (h, p) => {
  await h.fresh('#/bdc/catalog/dp/CashPosition%40s4'); await h.has('Derived'); await h.btn('Add to Cart'); await h.has('not Active', 'dlg'); await h.ok('Close');
  await h.go('#/bdc/catalog/dp/Customer%40s4'); await h.has('Sensitive Personal Data'); await p.locator('.otabs a', { hasText: 'APIs' }).click(); await h.wait(300); await p.locator('.otab a.olink').click(); await h.wait(300); await h.btn('View Columns'); await h.has('TaxNumber1', 'dlg'); await h.ok('Close');
  await h.go('#/bdc/catalog/dp/CompanyCode%40s4'); await h.icon('Open Impact and Lineage'); await h.wait(500); const n = await p.locator('.litem').count(); await h.expect(n >= 4, 'diagram shows impact: ' + n); await p.locator('#li').click(); await h.wait(300); await h.expect(await p.locator('.litem').count() < n, 'impact can be hidden'); await h.ok('Close');
  await h.icon('View Version History'); await h.has('active version', 'dlg'); await h.ok('Close'); await p.locator('.otabs a', { hasText: 'Documentation' }).click(); await h.wait(300); await p.locator('a', { hasText: 'Default Condition' }).click(); await h.wait(300); await h.has('BestRun', 'dlg');
});
test('access: request, approve, install, end', async (h, p) => {
  await h.fresh('#/bdc/catalog/dp/CostCenter%40s4'); await h.btn('Add to Cart'); await h.select('t', 'databricks'); await h.ok('Select'); await h.wait(500); await h.has('Remove from Cart').catch(async () => h.expect(await p.locator('ui5-button', { hasText: 'Remove from Cart' }).count(), 'in the cart'));
  await h.icon('View Request Cart'); await h.wait(400); await p.locator('#ctP').click(); await h.wait(600); await h.ok('Send'); await h.expect(await h.dlg().count(), 'required fields are checked');
  await h.select('loc', 'bestrun-ml'); await h.fill('c', 'Cost forecast'); await h.check('ok'); await h.ok('Send'); await h.wait(300); let s = await h.state(); await h.expect(s.acc[0].dp === 'CostCenter@s4' && s.acc[0].status === 'Awaiting Approval', 'request is saved'); const id = s.acc[0].id;
  await h.go('#/bdc/gov/access?id=' + id); await h.btn('Approve'); await h.fill('c', 'Fine'); await h.ok('Approve'); s = await h.state(); await h.expect(s.acc.find(r => r.id === id).status === 'Current', 'approved');
  await h.go('#/bdc/access?tab=agr&id=' + id); await h.has('Not Installed'); await h.btn('Install Data Product'); await h.ok('Install'); await p.waitForFunction(() => /Installation Status:\s*Installed/.test(document.querySelector('.apane').innerText), null, { timeout: 15000 });
  await h.btn('Open Data Product'); await h.has('costcenter_share', 'dlg'); await h.ok('Close'); await p.locator('.apane .otabs a', { hasText: 'Activity' }).click(); await h.wait(300); await h.has('approved the access request');
  await h.icon('End Agreement'); await h.has('only agreement', 'dlg'); await h.ok('End'); s = await h.state(); await h.expect(s.acc.find(r => r.id === id).inst === 'Not Installed', 'uninstalled');
});
test('governance: reject, auto-approval, terms, domain', async (h, p) => {
  await h.fresh('#/bdc/gov/access'); await p.locator('.acct a.olink', { hasText: 'Customer' }).click(); await h.wait(400); await h.btn('Reject'); await h.fill('c', 'Use the anonymous data'); await h.ok('Reject'); await h.expect((await h.state()).acc[0].status === 'Rejected', 'rejected');
  await h.go('#/bdc/gov/products'); await p.locator('ui5-checkbox[accessible-name="Select Company Code"]').click(); await h.wait(300); await h.btn('Edit Auto-Approval'); await h.menu('Enable for Selection'); await h.expect((await h.state()).gov.auto['CompanyCode@s4'], 'auto-approval is on');
  await h.btn('Edit Terms and Conditions'); await h.menu('Create Custom'); await p.locator('ui5-dialog[open] .tcN input').fill('Finance only'); await h.ok('Save'); await h.has('Custom');
  await h.go('#/bdc/gov/products?tab=tc'); await h.icon('Edit'); await p.locator('.rta').click(); await p.keyboard.press('End'); await p.keyboard.type(' New rule'); await h.btn('Save'); await h.has('New rule');
  await h.go('#/bdc/gov/domains'); await h.wait(300); await p.locator('ui5-input[data-k=name] input').fill('BestRun Domain'); await h.btn('Save'); await h.has('BestRun Domain');
  await h.go('#/bdc/catalog/dp/CompanyCode%40s4'); await h.btn('Add to Cart'); await h.select('t', 'snowflake'); await h.ok('Select'); await h.wait(400); await h.icon('View Request Cart'); await h.wait(400); await p.locator('#ctP').click(); await h.wait(500); await h.fill('c', 'Report'); await h.check('ok'); await h.ok('Send'); await h.expect((await h.state()).acc[0].status === 'Current', 'approved automatically');
});
test('assets: publish, enrich, details, lineage', async (h, p) => {
  const A = 'dsp%3ASALES_ANALYTICS%3AAM_SALES'; await h.fresh('#/bdc/catalog?c=asset'); await p.locator('.sinp input').fill('campaign'); await p.keyboard.press('Enter'); await h.wait(300); await p.locator('.scard ui5-checkbox').first().click(); await h.wait(300); await h.btn('Publish Actions'); await h.menu('Publish'); await h.expect((await h.state()).kn.a['sac:Sales:DS_CAMPAIGNS'].pub === 'Published', 'published from the list');
  await h.go('#/bdc/catalog/asset/' + A); await h.btn('Edit'); await p.locator('ui5-dialog[open] [data-k=name] input').fill('Sales Model'); await h.ok('Save'); await h.has('Sales Model'); await h.has('Enriched On');
  await p.locator('.kmeta tbody tr').first().click(); await h.wait(300); await h.btn('Manage', p.locator('.obh')); await p.locator('ui5-dialog[open] [data-o="t6"]').click(); await h.ok('Add to Related Objects'); await h.ok('Save'); await h.has('Related Objects');
  await h.go('#/bdc/catalog/asset/' + A + '?tab=sem'); await h.has('Net Sales'); await h.btn('Assign KPI'); await p.locator('ui5-dialog[open] [data-o="p3"]').click(); await h.ok('Add to Related KPIs'); await h.ok('Save'); await h.has('Average Order Value'); await h.btn('Manage', p.locator('.khead', { hasText: 'Tags' })); await p.locator('ui5-dialog[open] [data-t="d5"]').click(); await h.ok('Save'); await h.has('Orders');
  await h.go('#/bdc/catalog/asset/' + A + '?tab=doc'); await h.btn('Edit Content'); await p.locator('ui5-dialog[open] .rta').click(); await p.keyboard.type('Used in the sales meeting'); await h.ok('Save'); await h.has('Used in the sales meeting');
  await h.icon('Open Impact and Lineage'); await h.wait(500); await h.expect(await p.locator('.litem').count() >= 6, 'lineage over several levels'); await h.ok('Close');
});
test('terms: create, repair, publish, relate, delete', async (h, p) => {
  await h.fresh('#/bdc/catalog?c=term'); await h.btn('Create'); await h.menu('Term'); await h.ok('Select'); await h.wait(300); await p.locator('#main [data-k=name] input').fill('Dunning'); await p.locator('#main [data-k=keys] input').fill('reminder'); await p.keyboard.press('Enter'); await h.wait(400); await h.has('reminder'); await p.locator('.rta').first().click(); await p.keyboard.type('Reminder letters. '); await h.btn('Save'); await h.wait(400); await h.has('Needs Repair');
  let t = (await h.state()).kn.terms.pop(); await h.expect(t.name === 'Dunning' && t.keys[0] === 'reminder' && t.def.includes('Reminder letters'), 'term is saved'); await h.go('#/bdc/catalog/term/' + t.id + '?tab=s1'); await h.btn('Edit', p.locator('.khead')); const d = h.dlg(); await d.locator('ui5-select').first().click(); await h.wait(250); await p.locator('ui5-option', { hasText: 'Treasury' }).filter({ visible: true }).first().click(); await d.locator('ui5-date-picker input').fill('Dec 1, 2026'); await p.keyboard.press('Tab'); await h.wait(200); await h.ok('Save');
  await h.hasNot('Needs Repair'); await h.btn('Publish'); await h.expect((await h.state()).kn.terms.pop().pub === 'Published', 'published'); await h.go('#/bdc/catalog/term/' + t.id + '?tab=rel'); await h.btn('Manage Details'); await p.locator('ui5-dialog[open] .kmlist ui5-checkbox').first().click(); await h.ok('Add to Related Objects'); await h.ok('Save'); await h.has('Assets');
  await h.icon('Delete', p.locator('.ohead')); await h.ok('Delete'); await h.expect(!(await h.state()).kn.terms.some(x => x.id === t.id), 'deleted');
});
test('KPIs, template, glossary, categories, tags', async (h, p) => {
  await h.fresh('#/bdc/catalog/kpi/new'); await p.locator('#main [data-k=name] input').fill('Overdue Rate'); await h.btn('Add Range'); const n = p.locator('.krange ui5-input input'); await n.nth(1).fill('0'); await n.nth(2).fill('5'); await h.btn('Save'); await h.wait(300); await h.has('between (inclusive) 0 and 5');
  await h.go('#/bdc/catalog/template'); await h.btn('Add Attribute'); await h.fill('name', 'Owner'); await h.check('req'); await h.ok('OK'); await h.has('Owner'); await h.btn('Save'); await h.wait(300); await h.go('#/bdc/catalog/kpi/p1'); await h.has('Needs Repair');
  await h.go('#/bdc/catalog/glossary/new'); await p.locator('#main [data-k=name] input').fill('HR Glossary'); await h.btn('Add Custom Section'); await h.fill('n', 'Review'); await h.ok('Add'); await h.has('Review'); await h.btn('Save'); await h.expect((await h.state()).kn.gloss.length === 3, 'glossary is saved');
  await h.wait(300); await h.btn('Edit'); await h.menu('Manage KPI Categories'); await h.icon('Create Category', h.dlg()); await h.fill('n', 'People'); await h.ok('Save'); await h.has('People', 'dlg'); await h.ok('Done');
  await h.go('#/bdc/catalog/tags'); await h.btn('Create'); await h.fill('n', 'Region'); await h.ok('Save'); await p.locator('a.olink', { hasText: 'Region' }).click(); await h.wait(300); await h.icon('Create Tag'); await h.fill('n', 'Europe'); await p.locator('ui5-dialog[open] [data-col="3"]').click(); await h.ok('Save'); const t = (await h.state()).kn.tags.pop(); await h.expect(t.tags[0].name === 'Europe' && t.tags[0].color === '#256f3a', 'tag with color');
  await h.go('#/bdc/catalog/tags?tab=sys'); await h.has('Data Protection and Privacy');
});
test('import: terms and KPIs from Excel', async (h, p) => {
  const file = async js => { const b = await p.evaluate(async code => { let blob; const keep = URL.createObjectURL; URL.createObjectURL = x => { blob = x; return 'data:,'; }; HTMLAnchorElement.prototype.click = () => {}; eval(code); URL.createObjectURL = keep; return [...new Uint8Array(await blob.arrayBuffer())]; }, js); await h.dlg().locator('ui5-file-uploader input[type=file]').setInputFiles({ name: 'sample.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(b) }); await h.wait(500); };
  await h.fresh('#/bdc/catalog?c=term'); await h.btn('Import'); await h.menu('Terms'); await h.ok('Select'); await h.wait(300); await file('Imp.sample("term")'); await h.has('sample.xlsx', 'dlg'); await h.ok('Upload'); await h.has('3 rows'); await h.btn('Clear Mapping'); await h.has('Map these required attributes'); await p.evaluate(() => { const i = S.kn.imps[0]; Imp.auto(i); commit(); });
  await p.locator('.kopt ui5-input[accessible-name="List Escape"] input').fill(','); await h.btn('Update'); await h.btn('Import', p.locator('.ohead')); await p.waitForFunction(() => S.kn.imps[0].status !== 'In Progress' && S.kn.terms.some(t => t.name === 'Compound Interest'), null, { timeout: 12000 });
  let s = (await h.state()).kn; const c = s.terms.find(t => t.name === 'Compound Interest'); await h.expect(c.cats.length === 2 && c.keys.length === 2, 'two categories and two keywords'); await h.expect(s.imps[0].status === 'Completed with Issues', 'a term without required values has issues'); await h.go('#/bdc/catalog/import/' + s.imps[0].id + '?tab=iss'); await h.has('Mutual Fund');
  await h.go('#/bdc/catalog?c=kpi'); await h.btn('Import'); await h.menu('Terms'); await h.dlg().locator('ui5-radio-button').first().click(); await h.wait(300); await h.icon('Delete', h.dlg()); await h.check('m'); await h.ok('OK'); s = (await h.state()).kn; await h.expect(!s.imps[0].status && !s.terms.some(t => t.name === 'Compound Interest'), 'back to drafts, terms removed'); await h.ok('Close');
  await h.btn('Import'); await h.menu('KPIs'); await file('Imp.sample("kpi")'); await h.ok('Upload'); await h.btn('Import', p.locator('.ohead')); await p.waitForFunction(() => S.kn.kpis.length === 5, null, { timeout: 12000 });
});
test('metadata extractions: user, sync, delete, restore', async (h, p) => {
  await h.fresh('#/bdc/extract/sac'); await p.locator('.chead a', { hasText: '1' }).click(); await h.wait(300); await h.has('missing privilege'); await h.icon('Edit'); await h.btn('Reauthenticate', h.dlg()); await h.ok('Confirm Authentication'); await h.has('Confirm', 'dlg'); const link = await p.locator('#al').getAttribute('href');
  const q = await p.context().newPage(); await q.goto(link); await q.waitForTimeout(500); await q.locator('ui5-button', { hasText: 'Log On' }).click(); await q.waitForTimeout(200); await q.close(); await h.ok('Confirm Authentication'); await h.ok('Save'); await h.has('New user'); await h.btn('Synchronize'); await h.ok('Synchronize'); await p.waitForFunction(() => Ex.status('sac') === 'Synchronized', null, { timeout: 15000 }); await h.wait(700); await h.has('Alex Archer');
  await h.go('#/bdc/extract/sac?tab=log'); await h.icon('View Task Summary'); await h.has('Unchanged', 'dlg'); await h.ok('Close'); await h.go('#/bdc/extract/sac'); await h.icon('Delete'); await h.ok('Delete'); await h.has('Days Until Asset Deletion'); await h.expect(await p.evaluate(() => !Kn.assets().some(a => a.sys === 'sac')), 'assets are hidden'); await h.btn('Restore'); await h.ok('Restore'); await h.has('Outdated');
  await p.locator('.kmeta tr', { hasText: 'SAP Datasphere' }).first().click(); await h.wait(200); await h.btn('Edit'); await p.locator('#ea').click(); await h.ok('Save'); await h.ok('Enable'); await h.expect((await h.state()).kn.a['dsp:SALES_ANALYTICS:VBAK_REMOTE'].pub === 'Published', 'auto publishing');
});
test('security: users', async (h, p) => {
  await h.fresh('#/bdc/users'); await h.has('Results (4)'); await h.icon('Create User'); await h.fill('id', 'jdoe'); await h.fill('email', 'jo.doe@bestrun.example'); await h.fill('last', 'Doe'); await h.ok('Next Step'); await h.has('Use only A-Z', 'dlg'); await h.fill('id', 'JDOE'); await h.ok('Next Step'); await h.ok('Next Step'); await h.ok('Save');
  let u = (await h.state()).users.find(x => x.id === 'JDOE'); await h.expect(u.roles.join() === 'BD Viewer', 'default role is given'); await h.has('Results (5)');
  await p.locator('ui5-checkbox[accessible-name="Select JDOE"]').click(); await h.wait(200); await h.icon('Deactivate Users'); await h.ok('Deactivate'); await h.expect(!(await h.state()).users.find(x => x.id === 'JDOE').active, 'deactivated'); await h.icon('Activate Users'); await h.ok('Activate'); await h.icon('Assign as System Owner'); await h.ok('OK'); await h.expect((await h.state()).users.filter(x => x.roles.includes('System Owner')).map(x => x.id).join() === 'JDOE', 'one system owner');
  await h.icon('Import Users'); await h.menu('Import Users from File'); await h.dlg().locator('input[type=file]').setInputFiles({ name: 'u.csv', mimeType: 'text/csv', buffer: Buffer.from('UserID;LastName;FirstName;Email;Roles\r\nMLEE;Lee;Mia;mia.lee@bestrun.example;Catalog User\r\nbad;X;Y;x@y.example;\r\nDCOLE;Cole;Dana;dana.new@bestrun.example;BD Viewer') }); await h.wait(400); await h.btn('Define Mapping'); await h.has('MLEE', 'dlg'); await h.ok('OK'); await h.ok('Import'); await h.has('Row 3', 'dlg'); await h.ok('Close');
  u = (await h.state()).users; await h.expect(u.find(x => x.id === 'MLEE').roles[0] === 'Catalog User' && u.find(x => x.id === 'DCOLE').email === 'dana.new@bestrun.example' && u.length === 6, 'import creates and updates'); await h.icon('Map SAML User Properties'); await h.ok('Cancel'); await p.locator('ui5-checkbox[accessible-name="Select JDOE"]').click(); await p.locator('ui5-checkbox[accessible-name="Select MLEE"]').click(); await h.wait(200); await h.icon('Delete Users'); await h.ok('Delete'); await h.expect((await h.state()).users.length === 5, 'only MLEE could go'); });
test('security: roles', async (h, p) => {
  await h.fresh('#/bdc/roles'); await h.icon('Create Role'); await h.fill('n', 'Data Steward HR'); await h.ok('Next Step'); await p.locator('ui5-dialog[open] ui5-radio-button[value="Catalog User"]').click(); await h.wait(200); await h.ok('OK'); await h.has('Data Steward HR'); await p.locator('ui5-checkbox[accessible-name="Catalog Asset: Manage"]').click(); await h.wait(200); await h.icon('Role Configuration'); await h.check('self'); await h.ok('OK'); await h.has('Self-Service'); await h.icon('Save');
  let s = (await h.state()).sec; await h.expect(s.roles[1].p['Catalog Asset'].join() === '1,7' && s.cfg['Data Steward HR'].self, 'role saved'); await p.locator('.srbar a').click(); await p.locator('ui5-dialog[open] [data-u=SITO]').click(); await h.ok('OK'); await h.has('1 User');
  await h.icon('Delete'); await h.ok('Delete'); await h.expect(!(await h.state()).users.some(u => u.roles.includes('Data Steward HR')), 'role is gone'); await h.go('#/bdc/roles/BD%20Viewer'); await h.expect(await p.evaluate(() => document.querySelector('ui5-checkbox[accessible-name="Role: Create"]').disabled), 'standard role is locked');
  await p.evaluate(() => Sec.request()); await h.wait(300); await p.locator('ui5-dialog[open] ui5-checkbox').first().click(); await h.ok('Send Request'); await p.waitForFunction(() => S.users[0].roles.includes('Finance Data Steward'), null, { timeout: 15000 }); });
test('security: activities', async (h, p) => {
  await h.fresh('#/bdc/activities'); await h.has('Correlation ID'); await h.icon('Filter'); await p.locator('ui5-dialog[open] [data-a="Status"]').click(); await h.wait(200); await p.evaluate(() => { const s = document.querySelector('ui5-dialog[open] ui5-select[data-f=Status]'); s.value = 'Failed'; }); await h.wait(150); await h.ok('OK'); await h.has('Activities (1)'); await h.icon('Clear filters');
  await h.icon('Download options'); const dl = p.waitForEvent('download'); await h.ok('Download'); await h.expect((await dl).suggestedFilename() === 'activities_1.csv', 'csv'); await h.icon('Delete options'); await h.select('t', 'All activities'); await h.ok('Delete'); await h.expect((await h.state()).log.length === 1, 'only the deletion itself is left'); });
test('system: administration and about', async (h, p) => {
  await h.fresh('#/bdc/admin'); await h.btn('Edit'); await p.locator('[data-k=timeout] input').fill('10'); await h.btn('Save'); await h.has('300 to 43200'); await p.locator('[data-k=timeout] input').fill('1800'); await h.btn('Save'); await h.expect((await h.state()).sec.sys.timeout === 1800, 'timeout');
  await h.go('#/bdc/admin/security'); await h.btn('Edit'); await p.locator('ui5-radio-button', { hasText: '' }).nth(1).click(); await h.wait(300); await p.locator('a', { hasText: 'Use a sample identity provider' }).click(); await h.wait(300); await p.locator('[data-k=cred] input').fill('alex.archer@bestrun.example'); await h.btn('Verify Account'); await h.ok('Log On'); await h.ok('Check Verification'); await h.btn('Save'); await h.ok('Convert'); await h.expect((await h.state()).sec.sys.auth === 'saml', 'saml');
  await h.go('#/bdc/admin/security'); await h.btn('Edit'); await p.locator('ui5-radio-button').first().click(); await h.wait(300); await h.btn('Save'); await h.ok('Synchronize Users'); await h.wait(2800); await h.ok('Convert'); await h.expect((await h.state()).sec.sys.auth === 'default', 'default again');
  await h.go('#/bdc/admin/notif'); await h.has('Welcome Email'); await h.go('#/bdc/admin/app'); await h.has('OAuth'); await p.locator('.oit', { hasText: 'About' }).first().click(); await h.wait(300); await h.has('Tenant ID', 'dlg'); });
/* ---------- SAP for Me ---------- */
const prim = async (h) => { await h.dlg().locator('ui5-button.primary').first().click(); await h.wait(350); };
const solution = async (h, p, app, name) => { await h.go('#/forme/bdc/apps'); await p.locator(`ui5-button[accessible-name="Start Provisioning ${app}"]`).click(); await h.wait(400); await h.fill('name', name);
  await h.dlg().locator('ui5-icon[name="value-help"]').click(); await h.wait(400); await h.dlg().locator('.merg1', { hasText: 'BestRun BDC' }).click(); await h.ok('Select'); await prim(h); };
const quota = async (h, p, n) => { const i = h.dlg().locator('ui5-step-input[name="q"] input'); await i.click(); await h.wait(250); await i.fill(String(n)); await p.keyboard.press('Tab'); await h.wait(300); await prim(h); };
const person = async (h, mail, first, last) => { await h.fill('mail', mail); await h.fill('first', first); await h.fill('last', last); };
const me = (p, fn, arg, ms = 25000) => p.waitForFunction(fn, arg, { timeout: ms });
const card = p => p.locator('section.mefo', { hasText: 'BestRun BDC EU10 Setup' });
test('sap for me: pages', async (h, p) => {
  await h.fresh('#/forme'); for (const t of ['Welcome, Alex', '29,020', 'My Systems', 'Client certificate expires soon']) await h.has(t);
  await p.locator('#meQ input').fill('databricks'); await p.keyboard.press('Enter'); await h.wait(400); await h.has('BestRun - Databricks - Production'); await h.icon('Notifications'); await h.expect((await p.locator('ui5-popover[open]').innerText()).includes('Provisioning failed'), 'bell'); await p.keyboard.press('Escape');
  for (const [r, t] of [['portfolio', 'My Purchased Products'], ['systems', 'HE4_400_BESTRUN'], ['contacts', 'Alex Archer'], ['status', 'Cloud Service Status'], ['bdc', 'Quota Overview'], ['bdc/quota', '150,980'], ['bdc/resources', 'BestRun BDC']]) { await h.go('#/forme/' + r); await h.has(t); } });
test('sap for me: provision and activate Databricks', async (h, p) => {
  await h.fresh('#/forme'); await solution(h, p, 'SAP Databricks', 'Test Lakehouse'); await quota(h, p, 1000); await h.select('ias', 'bestrun.accounts'); await prim(h); await person(h, 'robin.novak@bestrun.example', 'Robin', 'Novak'); await h.fill('acc', 'bestrun-test'); await prim(h); await h.fill('form', 'test-ias'); await prim(h); await h.has('1,000 Capacity Units', 'dlg'); await h.ok('Finish'); await h.ok('View in Resources');
  await me(p, () => S.forme.sols.some(s => s.name === 'Test Lakehouse' && s.wait)); const id = await p.evaluate(() => S.forme.sols.find(s => s.name === 'Test Lakehouse').id); await h.go('#/forme/bdc/resources/t-' + id); await p.locator('.mestrip a', { hasText: 'View Details' }).click(); await h.ok('Open Activation Link'); await prim(h); await prim(h);
  await h.dlg().locator('a', { hasText: 'Open the mailbox' }).click(); await h.wait(400); const code = (await h.dlgText()).match(/\d{6}/)[0]; await h.ok('Close'); await h.fill('c', '1'); await prim(h); await h.has('not correct', 'dlg'); await h.fill('c', code); await prim(h); await h.check('t'); await prim(h); await h.has('Provisioning Complete', 'dlg'); await h.ok('Close');
  const f = (await h.state()).forme; await h.expect(f.sols.find(s => s.id === id).st === 'Ready' && f.forms.some(x => x.name === 'test-ias' && x.auto), 'ready, with its formation'); });
test('sap for me: provision Connect and Snowflake', async (h, p) => {
  await h.fresh('#/forme'); await solution(h, p, 'SAP Business Data Cloud Connect', 'Partner'); await quota(h, p, 500); await h.fill('ext', 'connector-4711'); await h.select('dc', 'eu10'); await prim(h); await h.ok('Finish'); await h.ok('Close'); await solution(h, p, 'SAP Snowflake', 'Second Snowflake'); await h.select('dc', 'eu10'); await person(h, 'alex.archer@bestrun.example', 'Alex', 'Archer'); await prim(h); await h.ok('Finish'); await h.ok('Close');
  await me(p, () => S.forme.sols.some(s => s.name === 'Partner' && s.wait) && S.forme.sols.some(s => s.name === 'Second Snowflake' && s.st === 'Ready')); const id = n => p.evaluate(x => S.forme.sols.find(s => s.name === x).id, n); const a = await id('Partner'); await h.go('#/forme/bdc/resources/t-' + a); await h.btn('View Tenant Notifications'); const link = await p.locator('ui5-popover[open] .mono').first().innerText(); await p.locator('ui5-popover[open] a', { hasText: 'Open the external system' }).click(); await h.wait(400);
  await h.fill('n', 'BDC'); await h.fill('l', 'https://wrong.example'); await h.ok('Create'); await h.has('not valid', 'dlg'); await h.fill('l', link); await h.ok('Create'); await h.expect((await h.state()).forme.sols.find(s => s.id === a).st === 'Ready', 'connected'); await h.go('#/forme/bdc/resources/t-' + await id('Second Snowflake')); await p.locator('.mepane a', { hasText: 'https://' }).first().click(); await h.wait(400); await prim(h); await h.dlg().locator('ui5-radio-button').first().click(); await h.wait(200); await prim(h); await h.has('Your account is active', 'dlg'); });
test('sap for me: solutions and resources', async (h, p) => {
  await h.fresh('#/forme/bdc/solutions'); const act = async (n, l) => { await p.locator('tr', { hasText: n }).first().locator('ui5-button').last().click(); await h.wait(250); await h.menu(l); }; await h.btn('Upgrade Required'); await h.ok('Upgrade'); await act('HANA Cloud', 'Retry'); await act('Datasphere - Production', 'Delete'); await h.has('Exclude the system from all formations first', 'dlg'); await h.ok('Close');
  await me(p, () => S.forme.sols.every(s => s.st === 'Ready')); await h.wait(300); await act('HANA Cloud', 'Delete'); await h.check('c'); await h.ok('Delete Solution and Tenants'); await me(p, () => S.forme.sols.length === 5); await h.go('#/forme/bdc/resources'); await h.btn('Create'); await h.menu('Folder'); await h.fill('n', 'Europe'); await h.ok('Create'); await h.expect((await h.state()).forme.res.some(r => r.tech === 'europe'), 'folder');
  await p.locator('#main :text-is("Flat View")').first().click(); await h.wait(300); await h.has('snowflake-7af73ac1'); });
test('sap for me: formations', async (h, p) => {
  await h.fresh('#/forme/bdc/landscape/formations'); const ex = async n => { await card(p).locator('tr', { hasText: n }).locator('ui5-button[tooltip^="Exclude"]').click(); await h.wait(350); }; await ex('bestrun-datasphere'); await h.has('Working Capital Insights', 'dlg'); await h.ok('Close'); await ex('snowflake'); await h.ok('Exclude'); await me(p, () => S.formations[0].status === 'Ready' && !S.formations[0].systems.includes('snow')); await h.wait(300);
  await h.btn('Include Systems', card(p)); await h.dlg().locator('tr', { hasText: 'snowflake' }).locator('ui5-checkbox').click(); await prim(h); await h.ok('Include'); await me(p, () => S.formations[0].status === 'Ready' && S.formations[0].systems.includes('snow')); await h.wait(300); await h.icon('Expand HE4_400_BESTRUN'); await p.locator('.meside .otabs a', { hasText: 'Configurations' }).click(); await h.wait(200); await p.locator('.meside ui5-button[tooltip^="Syntax"]').click(); await h.wait(400); await h.has('NONE_CERTIFICATE_LOCAL', 'dlg');
  await p.locator('.mecf3 [data-k=nr] input').fill('01'); await p.locator('.mecf3 a', { hasText: 'Use a sample CSR' }).click(); await h.btn('Update', h.dlg()); await me(p, () => S.formations[0].status === 'Ready' && S.forme.pce['s4|f1'].nr === '01' && S.forme.pce['s4|f1'].exp > '2027-06'); await h.wait(300); await h.btn('Delete Formation', card(p)); await h.ok('Delete'); await h.go('#/bdc/landscape'); await h.has('No systems are connected'); await h.go('#/bdc/content'); await h.has('No available content and packages'); await h.expect((await h.state()).acc.every(r => r.inst !== 'Installed' && r.status !== 'Awaiting Approval'), 'agreements ended'); });
test('sap for me: consent and synchronize', async (h, p) => {
  await h.fresh('#/forme/bdc/landscape/consent'); await h.btn('Request Consent'); await h.fill('url', 'https://hcm-us10.hr.example/login?company=SFRETAILUS'); await h.select('scope', 'Integration'); await h.ok('Send Request'); await h.has('Select System Sharing', 'dlg'); await h.select('scope', 'System Sharing'); await h.ok('Send Request'); await me(p, () => S.forme.consent.some(c => c.dir === 'out' && c.st === 'Approved')); await h.go('#/forme/bdc/landscape'); await h.hasNot('SFRETAILUS'); await h.btn('Synchronize Systems'); await job(p, 'SFRETAILUS'); });
test('sap for me: a second cockpit', async (h, p) => {
  await h.fresh('#/forme/bdc/apps'); await p.locator('.mepb ui5-select').click(); await h.wait(250); await p.locator('ui5-option', { hasText: 'Sandbox' }).filter({ visible: true }).click(); await h.wait(400); await p.locator('.mestrip a', { hasText: 'Enable now' }).click(); await h.wait(400); await h.fill('name', 'Sandbox Cockpit'); await h.dlg().locator('ui5-icon[name="value-help"]').click(); await h.wait(400); await h.dlg().locator('#gn').click(); await h.wait(300); await h.fill('n', 'Sandbox'); await h.ok('Create'); await h.ok('Select'); await prim(h);
  await h.select('region', 'Europe'); await h.select('dc', 'eu20'); await person(h, 'alex.archer@bestrun.example', 'Alex', 'Archer'); await h.fill('host', 'bestrun-bdc'); await prim(h); await h.has('already used', 'dlg'); await h.fill('host', 'bestrun-sandbox'); await prim(h); await h.ok('Finish'); await h.ok('Close'); await me(p, () => S.forme.sols.some(s => s.name === 'Sandbox Cockpit' && s.st === 'Ready'));
  await h.go('#/bdc/home'); await h.icon('Profile').catch(() => p.locator('#oMe').click()); await h.wait(300); await h.menu('Switch Tenant'); await h.dlg().locator('ui5-radio-button', { hasText: '' }).last().click(); await h.wait(200); await h.ok('Open'); await h.wait(500); await h.has('You have not installed any content'); for (const r of ['content', 'landscape', 'monitoring', 'catalog', 'catalog/template', 'catalog/kpi/new', 'catalog/tags', 'extract', 'access', 'gov/access', 'gov/domains', 'gov/products', 'users', 'roles', 'activities', 'admin']) { await h.go('#/bdc/' + r); await h.hasNot('failed to draw'); }
  await h.go('#/forme/bdc/landscape'); await h.btn('Synchronize Systems'); await job(p, 'bestrun-sandbox.eu20'); await h.go('#/forme/bdc/landscape/formations'); await h.btn('Create Formation'); await h.fill('name', 'Sandbox Setup'); await h.select('type', 'Integration with SAP Business Data Cloud'); await prim(h); const pick = n => h.dlg().locator('tr', { hasText: n }).locator('ui5-checkbox').click(); await pick('bestrun-sandbox.eu20'); await pick('my402117'); await prim(h); await h.ok('Create');
  await me(p, () => S.formations.length === 1 && S.formations[0].status === 'Ready'); await h.go('#/bdc/content'); await h.has('Available content and packages (6)'); await h.go('#/bdc/catalog'); await h.has('my402117'); await h.expect((await h.state()).forme.tn.bdc.formations.length === 1, 'the first cockpit keeps its state'); });
test('sap for me: capacity unit estimator', async (h, p) => {
  await h.fresh('#/forme/estimator'); await h.btn('Add System'); await h.dlg().locator('ui5-radio-button[value="dsp"]').click(); await h.wait(200); await h.ok('Add'); await h.wait(400); const est = async () => (await h.state()).forme.est; await h.expect((await est()).sys.length === 1, 'one system');
  await h.icon('Export Configuration'); const dl = p.waitForEvent('download'); await h.menu('Export All Systems (JSON)'); const file = await (await dl).path(); await h.icon('Delete System'); await h.ok('Remove'); await h.expect(!(await est()).sys.length, 'deleted');
  await h.icon('Import System (JSON) File'); await p.locator('input[type=file]').first().setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: fs.readFileSync(file) }); await h.wait(600); if (await p.locator('ui5-dialog[open]').count()) await prim(h); await h.expect((await est()).sys.length === 1, 'imported again'); });
test('phone width', async (h, p) => {
  await p.setViewportSize({ width: 390, height: 800 });
  for (const r of ['#/', '#/bdc', '#/bdc/content', '#/bdc/content/i-wci', '#/bdc/landscape', '#/bdc/monitoring', '#/bdc/monitoring/dp/Supplier%40s4', '#/bdc/catalog', '#/bdc/catalog/dp/Customer%40s4', '#/bdc/catalog?c=asset', '#/bdc/catalog/asset/dsp%3ASAP_WCI%3ASAP_FI_AM_WorkingCapital', '#/bdc/catalog/term/t1', '#/bdc/catalog/tags?h=h1', '#/bdc/catalog/template', '#/bdc/extract', '#/bdc/extract/dsp', '#/bdc/extract/sac?tab=log', '#/bdc/access', '#/bdc/gov/access', '#/bdc/gov/domains', '#/bdc/gov/products', '#/bdc/gov/products?tab=tc', '#/bdc/users', '#/bdc/roles', '#/bdc/roles/BD%20Viewer', '#/bdc/activities', '#/bdc/admin', '#/bdc/admin/security', '#/bdc/admin/notif', '#/forme', '#/forme/portfolio', '#/forme/systems', '#/forme/contacts', '#/forme/status', '#/forme/bdc', '#/forme/bdc/apps', '#/forme/bdc/solutions', '#/forme/bdc/resources', '#/forme/bdc/landscape', '#/forme/bdc/landscape/formations', '#/forme/bdc/landscape/consent', '#/forme/bdc/quota', '#/forme/estimator']) { await h.go(r); await h.expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('#main').scrollWidth <= document.querySelector('#main').clientWidth + 1), 'no sideways scrolling on ' + r); }
});

require('./dbx.js')(test);

// the step that failed: the statement at that place of the test file
const where = e => { const L = [...(e.stack || '').matchAll(/(\/[^()\s]*tests\/(?:flows|dbx)\.js):(\d+):(\d+)/g)].filter((x, i, a) => i < a.length - 2 || a.length < 3); const x = L[L.length - 1]; if (!x) return ''; const l = fs.readFileSync(x[1], 'utf8').split('\n')[x[2] - 1] || ''; return `\n       at line ${x[2]}: ${l.slice(Math.max(0, x[3] - 12), +x[3] + 90).trim()}`; };
process.on('unhandledRejection', () => {}); // a download that never came is reported by the failed step before it
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined });
  let fail = 0; let n = 0;
  const todo = T.filter(t => t.name.includes(only));
  const worker = async () => { for (let t = todo.shift(); t; t = todo.shift()) {
    n++;
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const p = await ctx.newPage(); p.setDefaultTimeout(12000); const errs = [];
    p.on('pageerror', e => { if (e.message !== 'Failed to fetch') errs.push(e.message); }); // UI5 loads CLDR data from a CDN; offline test runs can't reach it
    p.on('console', m => { if (m.type() === 'error' && !/fonts|cdn|ERR_|net::|locale|CLDR|Failed to load resource|Failed to fetch/i.test(m.text())) errs.push(m.text()); });
    try { await t.fn(H(p), p); if (errs.length) throw new Error('page error: ' + errs.join(' | ')); console.log('ok   ', t.name); }
    catch (e) { fail++; console.log('FAIL ', t.name, '\n      ', e.message.split('\n')[0], where(e)); await p.screenshot({ path: path.join(OUT, t.name.replace(/[^a-z0-9]+/gi, '-') + '.png') }).catch(() => {}); }
    await ctx.close();
  } };
  await Promise.all(Array.from({ length: +process.env.JOBS || 4 }, worker)); // each test has its own browser context
  await b.close();
  console.log(`\n${n - fail}/${n} passed`);
  process.exit(fail ? 1 : 0);
})();
