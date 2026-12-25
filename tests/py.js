// Tests of the Python notebooks of SAP Databricks, in a real browser. Run: node tests/py.js [group filter]
// tests/py.txt holds notebooks (=== name), their cells (--- cell) and the expected output of each cell (--- result).
// A cell with a part --- debug <lines> runs in the debugger with breakpoints at these lines. Then comes one step per line: go, over, in, out and
// stop are the buttons, + 5 and - 5 set and remove a breakpoint, ? code goes to the debug console, error clicks Debug below the error.
// A part --- job in place of a cell runs a job: files {name: text of a file or cells of a notebook}, prm (values for this run) and the settings.
// A part --- genie sends requests to Genie Code about this notebook, see below. A part --- page is the body of a function that runs in the page.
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
  const k = (/^--- (cell|job|genie|page)$/.exec(l) || [])[1]; if (k) { b.cells.push({ k, src: [], want: [] }); part = 'src'; return; } if (l === '--- result') { part = 'want'; return; }
  const c = b.cells[b.cells.length - 1]; if (l.startsWith('--- debug')) { c.at = l.slice(9).trim(); c.steps = []; part = 'steps'; return; }
  if (part) c[part].push(l);
});
const trim = L => { const x = [...L]; while (x.length && !x[x.length - 1].trim()) x.pop(); return x; };
books.forEach(b => b.cells.forEach(c => { c.src = trim(c.src).join('\n'); c.want = trim(c.want).join('\n'); if (c.steps) c.steps = trim(c.steps); }));

/* ---------- the output of a cell as text ---------- */
const steady = t => t.replace(/\x1b\[[\d;]*m/g, '').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '<uuid>').replace(/0x[0-9a-f]{6,}/g, '<address>').replace(/\bm-[0-9a-f]{32}\b/g, '<model>').replace(/\b[0-9a-f]{32}\b/g, '<run>').replace(/(\/experiments\/)\d{15,}/g, '$1<experiment>').replace(/\b20\d\d\/\d\d\/\d\d \d\d:\d\d:\d\d (?=INFO|WARNING|ERROR)/g, '<time> ').replace(/(modificationTime=|"executionTimeMs":")\d+/g, '$1<ms>').replace(/\b20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+\+00:00/g, '<time>').replace(/\bspark-[0-9a-f]{12,}/g, '<user>').replace(/("created": ?")20\d\d-\d\d-\d\d/g, '$1<day>').replace(/(without an error, in )[\d.]+( seconds)/g, '$1<n>$2').replace(/(Published on )[A-Z][a-z]{2} \d\d?, \d{4}/g, '$1<day>').replace(/[ \t]+$/gm, '').replace(/\n+$/, '');
// both run in the page
const outText = (o, c) => (DX.nb.rt(o).out[c.id] || []).filter(y => y.k !== 'perf').map(y => {
    if (y.k === 'text') return (y.s === 'err' ? '(stderr) ' : '') + y.t;
    if (y.k === 'table') return 'TABLE ' + y.cols.map(z => `${z.n}:${z.t}`).join(' | ') + y.rows.slice(0, 6).map(r => '\n' + r.map((v, j) => DX.cellText(v, y.cols[j].t)).join(' | ')).join('') + (y.rows.length > 6 ? `\n... ${y.rows.length} rows` : '');
    if (y.k === 'runs') return `RUNS ${y.l.length}`; if (y.k === 'trace') return `TRACES ${y.l.length}`; if (y.k === 'err') return `ERROR ${y.n}: ${y.m}`; if (y.k === 'df') return 'VARIABLES ' + y.l.map(v => `${v.n}: ${v.c.split('.').pop()} [${(v.f || []).map(z => z.join(': ')).join(', ')}]`).join('; ');
    if (y.k === 'img') return `IMAGE of ${y.w || '?'} pixels`; if (y.k === 'html') return 'HTML ' + y.h.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300); if (y.k === 'md') return 'MARKDOWN ' + y.t;
    return y.k.toUpperCase() + (y.t ? ' ' + y.t : ''); });
const runCell = async ([id, cell, ran]) => {
  const w = DX.ctx().ws; const o = DX.ob.get(w, id); const c = DX.nb.cellOf(o, cell); if (!ran) await DX.nb.run(w, o, [c], {});
  return [(c.run || {}).st || '-', ...window.outText(o, c)].join('\n');
};

// runs a job in the page and gives its task runs with what they printed
const runJob = async src => {
  const w = DX.ctx().ws; const home = DX.ob.home(w); const { files, prm, ...set } = JSON.parse(src.replace(/~\//g, DX.ob.path(w, home) + '/')); const L = [];
  Object.entries(files).forEach(([n, v]) => Array.isArray(v) ? DX.nb.make(w, { p: home.id, n, lang: 'python', cells: v.map(t => DX.nb.cell(t)) }) : DX.wf.make(w, home.id, n, v));
  const J = DX.jobs.make(w, { name: 'Test', ...set }); const R = DX.jobs.start(w, J, { k: 'ONE_TIME', prm }); await DX.jobs.wait(R); L.push(R.res);
  for (const T of [...R.tasks].sort((a, b) => a.k.localeCompare(b.k) || (a.i || 0) - (b.i || 0) || a.a - b.a)) {
    L.push(`${T.k}${T.i === undefined ? '' : ' ' + T.i}, attempt ${T.a}: ${T.res}${T.c ? ' ' + T.x : ''}`); const O = await DX.store.load('jo:' + T.id); if (!O) continue; const text = [];
    for (const c of O.cells || (O.cell ? [O.cell] : [])) for (const y of (await DX.store.load(`nb:run${T.id}/${c.id}`) || [])) if (y.k === 'text' || y.k === 'err') text.push(y.k === 'err' ? `${y.n}: ${y.m}` : y.t.replace(/\n+$/, ''));
    if (O.exit !== undefined) text.push('exit: ' + O.exit); text.join('\n').trim().split('\n').forEach(l => L.push('   ' + l));
  }
  return L.join('\n');
};

/* ---------- the debugger, used with the mouse and the keyboard ---------- */
// waits until the code stands or has ended. In the page
const where = async id => {
  const o = DX.ob.get(DX.ctx().ws, id); const wait = ms => new Promise(ok => setTimeout(ok, ms));
  for (let i = 0; i < 1200; i++, await wait(50)) {
    const D = DX.dbg.find(o); if (D ? D.st !== 'stop' || D.log : DX.nb.running(o)) continue; if (!D) return 'the end';
    for (let k = 0; k < 60 && !document.querySelector('.cm-dbgl'); k++) await wait(50); // another file opens first
    const { path, line, fn, err } = D.at; const l = document.querySelector('.cm-dbgl'); const v = (D.vars || []).filter(x => (fn ? x.loc : !x.loc) && !/^(function|type|module)$/.test(x.t)).map(x => `${x.n}=${x.v}`);
    return `${path ? path.split('/').pop() + ' ' : ''}line ${line}${fn ? ' in ' + fn : ''}${err ? ` [${err}]` : ''} «${l ? l.textContent.trim() : ''}» ${v.join(', ')}`.trim();
  }
  return 'no answer';
};
async function debug(p, id, cell, c) {
  const L = []; const box = `#nbc-${cell}`; const log = (t, r) => L.push(`${t} > ${steady(r)}`);
  const mark = async n => { // a click beside the number of the line
    await p.waitForSelector('.dcm.bp .cm-bpg', { state: 'attached' }); const at = await p.evaluate(([box, n]) => { const r = document.querySelector(box) || document.querySelector('.feb'); const l = [...r.querySelectorAll('.cm-lineNumbers .cm-gutterElement')].find(e => e.textContent === n && e.offsetHeight); l.scrollIntoView({ block: 'nearest' }); const g = r.querySelector('.cm-bpg').getBoundingClientRect(); return [g.left + g.width / 2, l.getBoundingClientRect().top + 8]; }, [box, String(n)]); await p.mouse.click(...at); await p.waitForTimeout(120); };
  await p.locator(box).scrollIntoViewIfNeeded(); await p.waitForSelector(`${box} .cm-content`); for (const n of c.at.split(' ').filter(Boolean)) await mark(n);
  await p.click(`${box} .cm-content`); await p.keyboard.press('Alt+Shift+D'); await p.waitForTimeout(200); log('debug', await p.evaluate(where, id));
  for (const s of c.steps) {
    if (/^[+-] \d+$/.test(s)) { await mark(s.slice(2)); continue; }
    if (s[0] === '?') { await p.click('.dbgi.ask .cm-content'); await p.keyboard.insertText(s.slice(1).trim().replace(/\\n/g, '\n')); await p.keyboard.press('Escape'); await p.keyboard.press('Enter'); await p.waitForTimeout(100); await p.evaluate(where, id); log(s, await p.$eval('.dbge', e => [...e.querySelectorAll('.dbgi:not(.in) pre')].map(x => x.textContent).join(' / '))); continue; }
    if (s === 'error') { await p.click(`${box} .nbeb button:has-text("Debug")`); await p.waitForTimeout(200); } else if (s === 'stop') await p.click('.x-stop'); else await p.click('.x-' + s);
    await p.waitForTimeout(100); log(s, await p.evaluate(where, id));
  }
  await p.waitForSelector(box); return L.join('\n') + '\n';
}

/* ---------- Genie Code in the notebook ---------- */
// One step per line: "@2 text" is a request about cell 2, a line without @ is one about the whole notebook, accept and reject decide about the changes,
// run starts all cells, "next code" types the code into a new cell and gives the grey text that follows. After a step come the cells that are different.
const asked = async ([id, l]) => {
  const w = DX.ctx().ws; const G = DX.genie; const E = G.ed; const o = DX.ob.get(w, id); G.pace = 0.02; G.my(w).act = 'auto'; await E.last; /* the quick fix of the cell that failed last */ const chat = G.list(w)[0] || G.make(w, {}); const L = [];
  const sig = x => [x.t, `${x.ti || ''} ${(E.rec(w, o, x.id) || {}).k || ''}`, (x.run || {}).at || 0]; const old = new Map(o.cells.map(x => [x.id, sig(x)]));
  if (l === 'accept') E.accept(w, o); else if (l === 'reject') E.reject(w, o); else if (l === 'run') { E.mute.add(o.id); await DX.nb.runAll(w, o); E.mute.delete(o.id); } else {
    const m = /^@(\d+) (.*)$/.exec(l); await G.send(w, chat, { t: m ? m[2] : l, refs: m ? [E.ref(o, o.cells[m[1] - 1])] : [] }); const a = [...G.msgs(chat)].reverse().find(y => y.who === 'g');
    a.parts.forEach(y => { if (y.k === 'text') L.push(y.t.replace(/\(#gncell[^)]*\)/g, '')); if (y.k === 'run') L.push(`(${y.name}: ${y.st}${y.err ? ', ' + y.err : ''})`); }); if (a.err) L.push('ERROR ' + a.err);
  }
  for (const [i, x] of o.cells.entries()) {
    const a = old.get(x.id) || []; const b = sig(x); if (a.join() === b.join()) continue; const r = E.rec(w, o, x.id); L.push(`[${[`cell ${i + 1}`, x.ti, r && r.k, x.run && x.run.st].filter(Boolean).join(', ')}]`); if (a[0] !== b[0]) L.push(...x.t.split('\n').map(t => '   ' + t));
    if (a[2] !== b[2]) L.push(...window.outText(o, x).filter(t => !t.startsWith('VARIABLES')).join('\n').trim().split('\n').filter(Boolean).slice(0, 12).map(t => '   = ' + t));
  }
  if (o.cells.length < old.size) L.push(`${o.cells.length} cells left`); return L.join('\n');
};
async function genie(p, id, c) {
  const L = [];
  for (const l of c.src.split('\n').filter(Boolean)) {
    if (!l.startsWith('next ')) { L.push(`> ${l}`, steady(await p.evaluate(asked, [id, l]))); continue; }
    const code = l.slice(5).replace(/\\n/g, '\n'); const cell = await p.evaluate(id => { const w = DX.ctx().ws; const o = DX.ob.get(w, id); const x = DX.nb.addCell(DX.ctx(), o, o.cells.length, o.lang); return x.id; }, id); await p.waitForSelector(`#nbc-${cell} .cm-content`); await p.click(`#nbc-${cell} .cm-content`);
    await p.keyboard.insertText(code); await p.waitForTimeout(100); await p.keyboard.press('Escape'); await p.click(`#nbc-${cell} .cm-content`); await p.keyboard.press('Control+End'); await p.keyboard.press('Control+Shift+Space'); await p.waitForSelector('.cm-editor .gngh', { timeout: 8000 }).catch(() => 0);
    L.push(`> ${l}`, await p.evaluate(() => { const e = document.querySelector('.cm-editor .gngh'); return e ? e.textContent.replace(/^/gm, '   ') : 'nothing'; })); await p.keyboard.press('Escape'); await p.evaluate(([id, cell]) => { const w = DX.ctx().ws; const o = DX.ob.get(w, id); DX.nb.remove(w, o, [DX.nb.cellOf(o, cell)]); render(); }, [id, cell]);
  }
  return L.join('\n');
}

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
    await p.evaluate(f => { window.outText = eval(f); }, String(outText));
    const [id, ...ids] = await p.evaluate(([cells, n]) => { const o = DX.nb.fresh(DX.ctx(), 0, '', { lang: 'python', n, cells: (cells.length ? cells : ['']).map(t => DX.nb.cell(t)) }); return [o.id, ...o.cells.map(c => c.id)]; }, [b.cells.filter(c => c.k === 'cell').map(c => c.src), b.name]); await p.waitForTimeout(300); await p.evaluate(() => { DX.vs.pace = 0.05; DX.fm.pace = 0.02; DX.srv.pace = 0.05; DX.feat.pace = 0.1; }); // endpoints do not wait for made-up machines
    const run = async c => { if (c.k === 'page') return steady(String(await p.evaluate(`(() => { ${c.src} })()`))); if (c.k === 'job') return steady(await p.evaluate(runJob, c.src)); if (c.k === 'genie') return genie(p, id, c); const cell = ids.shift(); const log = c.steps ? await debug(p, id, cell, c) : ''; return log + steady(await p.evaluate(runCell, [id, cell, !!c.steps])); };
    for (let i = 0; i < b.cells.length; i++) b.cells[i].got = await Promise.race([run(b.cells[i]), new Promise((ok, no) => setTimeout(() => no(new Error(`cell ${i + 1} did not finish in 90 seconds`)), 90000))]);
    if (bad.length) throw new Error('page error: ' + bad[0]);
  } catch (e) { b.err = e.message.split('\n')[0]; } finally { await ctx.close(); }
}
(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${server.address().port}/index.html`; const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1' } : undefined });
  const L = books.filter(b => b.name.includes(only)); const queue = [...L]; await Promise.all(Array.from({ length: 3 }, async () => { while (queue.length) await book(browser, queue.shift(), base); }));
  await browser.close(); server.close(); let cells = 0; let bad = 0;
  L.forEach(b => {
    if (b.err) { bad++; console.log(`FAIL [${b.name}] ${b.err}`); }
    b.cells.forEach((c, i) => { cells++; if (c.got === undefined) return; if (write) { c.want = c.got; return; } if (c.got === c.want) return; bad++; const w = c.want.split('\n'); const g = c.got.split('\n'); const k = Math.max(0, g.findIndex((x, j) => x !== w[j])); console.log(`FAIL [${b.name}] cell ${i + 1}: ${c.src.split('\n')[0].slice(0, 100)}\n   expected: ${String(w[k]).slice(0, 220)}\n   result:   ${String(g[k]).slice(0, 220)}`); });
  });
  if (write) { fs.writeFileSync(FILE, books.map(b => `=== ${b.name}\n` + b.cells.map(c => `--- ${c.k}\n${c.src}\n${c.steps ? ['--- debug' + (c.at ? ' ' + c.at : ''), ...c.steps].join('\n') + '\n' : ''}--- result\n${c.want}`).join('\n')).join('\n\n') + '\n'); console.log(`${cells} cells written`); process.exit(bad ? 1 : 0); }
  console.log(`${L.length} notebooks with ${cells} cells: ${bad ? bad + ' differences' : 'as expected'}`); process.exit(bad ? 1 : 0);
})();
