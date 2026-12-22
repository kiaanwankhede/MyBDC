// Tests of the Python notebooks of SAP Databricks, in a real browser. Run: node tests/py.js [group filter]
// tests/py.txt holds notebooks (=== name), their cells (--- cell) and the expected output of each cell (--- result).
// Every notebook runs in a fresh copy of the app, cell by cell, also after an error. After an intended change:
// node tests/py.js --write, then read the diff in git. Needs Playwright.
// Python is loaded from the CDN that the app uses; MYBDC_PY=<address of a folder with Pyodide 0.27.7> uses a local copy.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..'); const FILE = path.join(__dirname, 'py.txt');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.py': 'text/plain; charset=utf-8' };
const write = process.argv.includes('--write'); const only = process.argv.slice(2).find(a => a[0] !== '-') || '';

/* ---------- the notebooks ---------- */
const books = []; let part = null;
fs.readFileSync(FILE, 'utf8').split('\n').forEach(l => {
  if (l.startsWith('=== ')) { books.push({ name: l.slice(4), cells: [] }); part = null; return; }
  const b = books[books.length - 1]; if (!b) return;
  if (l === '--- cell') { b.cells.push({ src: [], want: [] }); part = 'src'; return; } if (l === '--- result') { part = 'want'; return; }
  if (part) b.cells[b.cells.length - 1][part].push(l);
});
const trim = L => { const x = [...L]; while (x.length && !x[x.length - 1].trim()) x.pop(); return x; };
books.forEach(b => b.cells.forEach(c => { c.src = trim(c.src).join('\n'); c.want = trim(c.want).join('\n'); }));

/* ---------- the output of a cell as text ---------- */
const steady = t => t.replace(/\x1b\[[\d;]*m/g, '').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '<uuid>').replace(/0x[0-9a-f]{6,}/g, '<address>').replace(/(modificationTime=)\d+/g, '$1<ms>').replace(/\bspark-[0-9a-f]{12,}/g, '<user>').replace(/[ \t]+$/gm, '').replace(/\n+$/, '');
// runs in the page
const runCell = async ([id, i]) => {
  const w = DX.ctx().ws; const o = DX.ob.get(w, id); const c = o.cells[i]; await DX.nb.run(w, o, [c], {});
  const L = (DX.nb.rt(o).out[c.id] || []).filter(y => y.k !== 'perf').map(y => {
    if (y.k === 'text') return (y.s === 'err' ? '(stderr) ' : '') + y.t;
    if (y.k === 'table') return 'TABLE ' + y.cols.map(z => `${z.n}:${z.t}`).join(' | ') + y.rows.slice(0, 6).map(r => '\n' + r.map((v, j) => DX.cellText(v, y.cols[j].t)).join(' | ')).join('') + (y.rows.length > 6 ? `\n... ${y.rows.length} rows` : '');
    if (y.k === 'err') return `ERROR ${y.n}: ${y.m}`; if (y.k === 'df') return 'VARIABLES ' + y.l.map(v => `${v.n}: ${v.c.split('.').pop()} [${(v.f || []).map(z => z.join(': ')).join(', ')}]`).join('; ');
    if (y.k === 'img') return `IMAGE of ${y.w || '?'} pixels`; if (y.k === 'html') return 'HTML ' + y.h.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300); if (y.k === 'md') return 'MARKDOWN ' + y.t;
    return y.k.toUpperCase() + (y.t ? ' ' + y.t : ''); });
  return [(c.run || {}).st || '-', ...L].join('\n');
};

/* ---------- a server for the app and one page per notebook ---------- */
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); fs.createReadStream(f).pipe(res);
});
async function book(browser, b, base) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); const p = await ctx.newPage(); const bad = []; p.on('pageerror', e => bad.push(String(e)));
  try {
    if (process.env.MYBDC_PY) await p.addInitScript(u => { window.MYBDC_PY = u; }, process.env.MYBDC_PY);
    await p.goto(base + '#/dbx'); await p.click('#dUseMe'); await p.click('#dCont'); await p.click('#dSso'); await p.click('text=bestrun-ml'); await p.waitForTimeout(300);
    const id = await p.evaluate(([cells, n]) => { const o = DX.nb.fresh(DX.ctx(), 0, '', { lang: 'python', n, cells: cells.map(t => DX.nb.cell(t)) }); return o.id; }, [b.cells.map(c => c.src), b.name]); await p.waitForTimeout(300);
    for (let i = 0; i < b.cells.length; i++) b.cells[i].got = steady(await Promise.race([p.evaluate(runCell, [id, i]), new Promise((ok, no) => setTimeout(() => no(new Error(`cell ${i + 1} did not finish in 90 seconds`)), 90000))]));
    if (bad.length) throw new Error('page error: ' + bad[0]);
  } catch (e) { b.err = e.message.split('\n')[0]; } finally { await ctx.close(); }
}
(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${server.address().port}/index.html`; const browser = await chromium.launch();
  const L = books.filter(b => b.name.includes(only)); const queue = [...L]; await Promise.all(Array.from({ length: 3 }, async () => { while (queue.length) await book(browser, queue.shift(), base); }));
  await browser.close(); server.close(); let cells = 0; let bad = 0;
  L.forEach(b => {
    if (b.err) { bad++; console.log(`FAIL [${b.name}] ${b.err}`); }
    b.cells.forEach((c, i) => { cells++; if (c.got === undefined) return; if (write) { c.want = c.got; return; } if (c.got === c.want) return; bad++; const w = c.want.split('\n'); const g = c.got.split('\n'); const k = Math.max(0, g.findIndex((x, j) => x !== w[j])); console.log(`FAIL [${b.name}] cell ${i + 1}: ${c.src.split('\n')[0].slice(0, 100)}\n   expected: ${String(w[k]).slice(0, 220)}\n   result:   ${String(g[k]).slice(0, 220)}`); });
  });
  if (write) { fs.writeFileSync(FILE, books.map(b => `=== ${b.name}\n` + b.cells.map(c => `--- cell\n${c.src}\n--- result\n${c.want}`).join('\n')).join('\n\n') + '\n'); console.log(`${cells} cells written`); process.exit(bad ? 1 : 0); }
  console.log(`${L.length} notebooks with ${cells} cells: ${bad ? bad + ' differences' : 'as expected'}`); process.exit(bad ? 1 : 0);
})();
