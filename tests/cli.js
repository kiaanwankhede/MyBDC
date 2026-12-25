// Tests of the databricks command and the shell of the web terminal of SAP Databricks. Run: node tests/cli.js [group filter]
// tests/cli.txt holds groups (=== name), command lines (> ...) and the expected output below each line. Each group has a fresh copy of the
// app and a new terminal session. Times and new ids are replaced before the comparison.
// After an intended change: node tests/cli.js --write, then read the diff in git. Needs Playwright.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const FILE = path.join(__dirname, 'cli.txt'); const URL1 = 'file://' + path.resolve(__dirname, '..', 'index.html');
const write = process.argv.includes('--write'); const only = process.argv.slice(2).find(a => a[0] !== '-') || '';

const groups = [];
fs.readFileSync(FILE, 'utf8').split('\n').forEach(l => {
  if (l.startsWith('=== ')) { groups.push({ name: l.slice(4), lines: [] }); return; } const g = groups[groups.length - 1]; if (!g) return;
  if (l.startsWith('> ')) g.lines.push({ cmd: l.slice(2), want: [] }); else if (g.lines.length) g.lines[g.lines.length - 1].want.push(l);
});
const trim = t => t.replace(/[ \t]+$/gm, '').replace(/\n+$/, '');
const steady = t => trim(t.replace(/\x1b\[[\d;]*m/g, '').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '<uuid>').replace(/\b20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z/g, '<time>').replace(/\b1[78]\d{11}\b/g, '<ms>').replace(/(\\?"created\\?": ?\\?")20\d\d-\d\d-\d\d/g, '$1<day>').replace(/\b[1-9]\d{14,15}\b/g, '<id>').replace(/\b[0-9a-f]{16}\b/g, '<hex>').replace(/\b([0-9a-f]{32}|[0-9a-f]{64})\b/g, '<key>').replace(/\b[A-Z][a-z]{2} [ \d]\d \d\d:\d\d\b/g, '<date>'));

// in the page: a terminal session without a screen
// For the commands of the account there is a service principal with the role account admin (ACC_HOST, ACC_ID, SP_ID, SP_KEY)
const open = () => { const c = DX.ctx(); const a = DX.accOf(c.ws); const s = DX.idm.addSp(a, 'account-automation', S.me.email); const k = 'dose' + DX.hex(32); DX.acon.pace = 0.05; s.admin = true; s.sec = [{ id: DX.gid(), at: Date.now(), exp: Date.now() + 864e5, scopes: [] }]; DX.srv.spKey(s.id, s.sec[0].id, k); save(); const o = DX.nb.fresh(c, 0, '', { lang: 'python', n: 'Command line', cells: [DX.nb.cell('')] }); const me = DX.me(c.ws); window.SH = DX.shell(c.ws, o, { term: true, root: true, own: DX.ttyCmds, al: {}, cwd: '/root', env: { USER: 'root', HOME: '/root', DATABRICKS_TOKEN: 'dapi' + '0'.repeat(32), ACC_HOST: 'https://' + DX.net.HOST, ACC_ID: a.id, SP_ID: s.id, SP_KEY: k, H: `/Workspace/Users/${me}`, V: 'dbfs:/Volumes/bestrun_ml/default/files' } }); };
const line = async t => { const r = await DX.sh(window.SH, t); return r.out + (r.code ? `[exit code ${r.code}]` : ''); };

(async () => {
  const browser = await chromium.launch(); const L = groups.filter(g => g.name.includes(only)); let bad = 0; let n = 0; const queue = [...L]; const report = [];
  const work = async () => {
    for (let g = queue.shift(); g; g = queue.shift()) {
      const p = await (await browser.newContext()).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.goto(URL1 + '#/dbx'); await p.click('#dUseMe'); await p.click('#dCont'); await p.click('#dSso'); await p.click('text=bestrun-ml'); await p.waitForTimeout(300); await p.evaluate(open);
      for (const l of g.lines) { n++; l.got = steady(await p.evaluate(line, l.cmd).catch(e => 'ERROR ' + e.message)); if (l.got !== trim(l.want.join('\n'))) { bad++; if (!write) report.push(`=== ${g.name}\n> ${l.cmd}\n--- expected\n${trim(l.want.join('\n'))}\n--- got\n${l.got}`); } }
      if (errs.length) { bad++; report.push(`=== ${g.name}: errors of the page\n${errs.join('\n')}`); } await p.context().close();
    }
  };
  await Promise.all([work(), work(), work()]); await browser.close();
  if (write) { fs.writeFileSync(FILE, groups.map(g => `=== ${g.name}\n${g.lines.map(l => `> ${l.cmd}\n${l.got === undefined ? l.want.join('\n').replace(/\n+$/, '') : l.got}`.replace(/\n+$/, '') + '\n').join('')}`).join('\n')); console.log(`${n} lines written, ${bad} changed`); return; }
  if (report.length) console.log(report.join('\n\n')); console.log(`${n - bad} of ${n} command lines as expected`); process.exit(bad ? 1 : 0);
})();
