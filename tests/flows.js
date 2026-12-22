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
test('phone width', async (h, p) => {
  await p.setViewportSize({ width: 390, height: 800 });
  for (const r of ['#/', '#/bdc', '#/bdc/content', '#/bdc/content/i-wci', '#/bdc/landscape', '#/bdc/monitoring', '#/bdc/monitoring/dp/Supplier%40s4']) { await h.go(r); await h.expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('#main').scrollWidth <= document.querySelector('#main').clientWidth + 1), 'no sideways scrolling on ' + r); }
});

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined });
  let fail = 0; let n = 0;
  const todo = T.filter(t => t.name.includes(only));
  const worker = async () => { for (let t = todo.shift(); t; t = todo.shift()) {
    n++;
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true, acceptDownloads: true });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => { if (e.message !== 'Failed to fetch') errs.push(e.message); }); // UI5 loads CLDR data from a CDN; offline test runs can't reach it
    p.on('console', m => { if (m.type() === 'error' && !/fonts|cdn|ERR_|net::|locale|CLDR|Failed to load resource|Failed to fetch/i.test(m.text())) errs.push(m.text()); });
    try { await t.fn(H(p), p); if (errs.length) throw new Error('page error: ' + errs.join(' | ')); console.log('ok   ', t.name); }
    catch (e) { fail++; console.log('FAIL ', t.name, '\n      ', e.message.split('\n')[0], (e.stack || '').split('\n').filter(l => /flows.js/.test(l)).slice(0, 2).join(' ')); await p.screenshot({ path: path.join(OUT, t.name.replace(/[^a-z0-9]+/gi, '-') + '.png') }).catch(() => {}); }
    await ctx.close();
  } };
  await Promise.all(Array.from({ length: +process.env.JOBS || 4 }, worker)); // each test has its own browser context
  await b.close();
  console.log(`\n${n - fail}/${n} passed`);
  process.exit(fail ? 1 : 0);
})();
