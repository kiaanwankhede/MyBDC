// Tests of the part of Genie Code that reads and writes code, without a browser. Run: node tests/code.js [group filter]
// tests/code.txt holds groups (=== name), the text of each example (--- in) and what comes out (--- out).
// After an intended change: node tests/code.js --write, then read the diff in git.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.resolve(__dirname, '..', 'js'); const FILE = path.join(__dirname, 'code.txt');
const write = process.argv.includes('--write'); const only = process.argv.slice(2).find(a => a[0] !== '-') || '';

/* ---------- the scripts of the app that need no page ---------- */
const box = { console, performance, TextEncoder, TextDecoder, setTimeout }; box.globalThis = box; vm.createContext(box);
const load = n => vm.runInContext(fs.readFileSync(path.join(JS, n + '.js'), 'utf8'), box, { filename: n + '.js' });
vm.runInContext('const DX = { genie: { cmds: [], can: [], hooks: [] }, ED: {}, ed: () => ({ sql: {} }), hash: s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h.toString(36); } }; const S = {};', box);
['dbx-sql-lang', 'dbx-sql-fn', 'dbx-sql-fmt'].forEach(load); vm.runInContext('DX.fmt = s => DXFMT.format(s, {});', box);
['dbx-llm', 'dbx-llm-kb', 'dbx-llm-tr', 'dbx-llm-chat', 'dbx-llm-sql', 'dbx-llm-judge', 'dbx-nl', 'dbx-gc-fix', 'dbx-gc-fixpy', 'dbx-gc-conv', 'dbx-gc-code', 'dbx-gc-doc', 'dbx-gc-lib'].forEach(load);
const GC = vm.runInContext('DX.genie', box);

/* ---------- what a group does ---------- */
const told = r => r ? [r.say || (r.why || []).join(' '), r.code].filter(x => x !== undefined && x !== '').join('\n~\n') : 'nothing';
const turned = r => r ? r.code + (r.left && r.left.length ? `\n~\nnot translated: ${r.left.join(' | ')}` : '') : 'nothing';
const HOW = {
  'SQL to PySpark': t => turned(GC.conv.topy(t, {})),
  'SQL to pandas': t => turned(GC.conv.topd(t, {})),
  'PySpark to SQL': t => turned(GC.conv.tosql(t, {})),
  'pandas to PySpark': t => turned(GC.conv.tosp(t, {})),
  'SQL in words': t => GC.readCode(t, 'sql', ''),
  'Python in words': t => GC.readCode(t, 'python', ''),
  'comments in SQL': t => told(GC.comments(t, 'sql')),
  'comments in Python': t => told(GC.comments(t, 'python')),
  'faster SQL': t => told(GC.tune(t, 'sql', {})),
  'faster Python': t => told(GC.tune(t, 'python', {})),
  // the first line is the request, the rest is the text cell
  'text cells': t => { const i = t.indexOf('\n'); return told(GC.mdEdit(t.slice(i + 1), t.slice(0, i))); },
  // the first word is the language
  'helper functions': t => { const i = t.indexOf(' '); const r = GC.lib.fn(t.slice(i + 1), t.slice(0, i), {}); return r ? r.code : 'nothing'; }
};

/* ---------- the examples ---------- */
const groups = []; let part = null;
fs.readFileSync(FILE, 'utf8').split('\n').forEach(l => {
  if (l.startsWith('=== ')) { groups.push({ name: l.slice(4), list: [] }); part = null; return; }
  const g = groups[groups.length - 1]; if (!g) return;
  if (l === '--- in') { g.list.push({ in: [], out: [] }); part = 'in'; return; } if (l === '--- out') { part = 'out'; return; }
  if (part) g.list[g.list.length - 1][part].push(l);
});
const trim = L => { const x = [...L]; while (x.length && !x[x.length - 1].trim()) x.pop(); return x.join('\n'); };
let bad = 0; let n = 0; const out = [];
for (const g of groups) {
  out.push(`=== ${g.name}`); const run = HOW[g.name]; if (!run) { console.log(`no such group: ${g.name}`); bad++; continue; }
  for (const x of g.list) {
    const text = trim(x.in); const want = trim(x.out); out.push('--- in', text, '--- out'); if (only && !g.name.includes(only)) { out.push(want, ''); continue; }
    let got; try { got = String(run(text)).replace(/[ \t]+$/gm, '').trimEnd(); } catch (e) { got = `ERROR ${e.stack.split('\n').slice(0, 3).join(' ')}`; } out.push(got, ''); n++;
    if (got !== want) { bad++; if (!write) console.log(`FAILED ${g.name}\n--- in\n${text}\n--- expected\n${want}\n--- but it was\n${got}\n`); }
  }
}
if (write) { fs.writeFileSync(FILE, out.join('\n').trimEnd() + '\n'); console.log(`${n} examples, ${bad} written`); } else { console.log(`${n - bad}/${n} examples passed`); process.exitCode = bad ? 1 : 0; }
