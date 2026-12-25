// Tests of the part of Genie Code that reads and writes code, without a browser. Run: node tests/code.js [group filter]
// tests/code.txt holds groups (=== name), the text of each example (--- in) and what comes out (--- out).
// The groups "code for a request" and "changed code" start with a line "language | request"; the tables come from tests/sample.js.
// After an intended change: node tests/code.js --write, then read the diff in git.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.resolve(__dirname, '..', 'js'); const FILE = path.join(__dirname, 'code.txt');
const write = process.argv.includes('--write'); const only = process.argv.slice(2).find(a => a[0] !== '-') || '';

/* ---------- the scripts of the app that need no page ---------- */
const box = { console, performance, TextEncoder, TextDecoder, setTimeout, clearTimeout }; box.globalThis = box; vm.createContext(box);
const load = n => vm.runInContext(fs.readFileSync(path.join(JS, n + '.js'), 'utf8'), box, { filename: n + '.js' });
vm.runInContext('const DX = { genie: { cmds: [], can: [], hooks: [], partV: {}, FN: {}, my: w => w.mine, inText: () => [] }, ED: {}, ob: {}, wf: {}, pages: {}, pref: () => ({}), ed: () => ({ sql: {} }), hash: s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h.toString(36); } }; const S = {}; let made = 0; const uid = k => k + ++made; const now = () => \'2026-12-24T09:00:00Z\'; const save = () => {}; const render = () => {};', box);
['dbx-gen', 'dbx-sql-lang', 'dbx-sql-fn', 'dbx-sql-fx', 'dbx-tags', 'dbx-uc', 'dbx-sql', 'yaml-lite', 'dbx-sql-mv', 'dbx-sql-st', 'dbx-file', 'dbx-sql-fmt'].forEach(load); vm.runInContext('DX.fmt = s => DXFMT.format(s, {});', box);
['dbx-llm', 'dbx-llm-kb', 'dbx-llm-tr', 'dbx-llm-chat', 'dbx-llm-sql', 'dbx-llm-judge', 'dbx-nl', 'dbx-gc-do', 'dbx-gc-ask', 'dbx-gc-rules', 'dbx-gc-skill', 'dbx-gc-fix', 'dbx-gc-fixpy', 'dbx-gc-conv', 'dbx-gc-code', 'dbx-gc-doc', 'dbx-gc-lib', 'dbx-gc-kb', 'dbx-sched', 'dbx-gc-when'].forEach(load);
const { DX, LM, NL, E } = vm.runInContext('({ DX, LM: DXLM, NL: DXNL, E: { DXG, DXUC, DXFI, DXSQL } })', box); const GC = DX.genie;

/* ---------- the tables that a request may name ---------- */
const sample = require('./sample'); const { uc, ses } = sample(E)(); const w = { id: '1001', key: 'bestrun-ml', name: 'bestrun-ml', mine: {} }; const seen = new Map();
const tables = ['samples', 'bestrun_ml', 'cashflow_share', 'companycode_share'].flatMap(c => Object.entries(uc.cat(c).sch).flatMap(([s, x]) => Object.entries(x.tbl || {}).map(([n, t]) => ({ id: `${c}.${s}.${n}`, n, loc: `${c}.${s}`, text: t.cmt || '', cols: t.cols.map(y => y.n), ctext: t.cols.map(y => y.cmt || '').join(' ') }))));
Object.assign(DX, {
  uc: () => uc, me: () => sample.ME, ses: () => ses, withData: async f => f(), allWs: () => [{ w }], fm: { lm: async () => LM }, cat: { msg: e => e.message, href: () => '' },
  volData: async (_, p) => { const f = uc.files.loc(p, null, 'READ VOLUME').v.files; const k = Object.keys(f).find(x => p.endsWith('/' + x.replace(/^\//, ''))); return uc.files.textOf(f[k]); },
  types: { table: { list: () => tables, get: (_, id) => tables.find(t => t.id === id) }, schema: { list: () => [...new Set(tables.map(t => t.loc))].map(id => ({ id, n: id.split('.')[1] })) } },
  nl: { notes: P => P.notes, desc: async (_, p) => { const k = p.join('.'); if (!seen.has(k)) { const t = uc.get('TABLE', p); if (!t) throw new Error(`There is no table ${k}`); seen.set(k, NL.table({ p, cols: t.cols, rows: ses.run(`SELECT * FROM ${k} LIMIT 1000`).rows, pk: t.pk && t.pk.cols, fks: t.fks, cmt: t.cmt })); } return seen.get(k); } }
});
const wanted = async t => {
  const L = t.split('\n'); const [lang, q] = L[0].split(' | '); const code = L.slice(1).join('\n'); await GC.ready(); const A = { w, q, uc, me: sample.ME, LM, race: x => x, refs: [], tabs: [], files: [], texts: [], on: null, c: { made: [] }, m: { parts: [] } };
  const r = await GC.code[code ? 'change' : 'write']({ w, A, q, lang, code, ses, vars: [], cells: [], refs: [], id: 'x' }); return r && r.lang !== lang ? `${r.lang}: ${told(r)}` : told(r);
};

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
  'code for a request': wanted,
  'changed code': wanted,
  // each line is an instruction of a user: what Genie Code takes from it
  instructions: t => t.split('\n').map(l => { const R = GC.rulesOf([{ k: 'user', t: l }]); const o = Object.keys(R).filter(k => !['by', 'all', 'src', 'seen'].includes(k) && !(Array.isArray(R[k]) && !R[k].length)).map(k => k === 'rest' ? 'kept as text' : `${k}: ${JSON.stringify(R[k], (n, v) => ['src', 'id', 'f', 'code'].includes(n) && k !== 'code' || v === l || v === '' ? undefined : v).replace(/"/g, '')}`); return `${l}\n   ${o.join('; ') || 'nothing'}`; }).join('\n'),
  // each line is a request for a scheduled task: the times in it, and what is left for the prompt
  'times of scheduled tasks': t => t.split('\n').map(l => { const r = GC.when(l, { tz: 'Asia/Kolkata' }); return `${l}\n   ${r.v ? `${r.v.cron} = ${GC.whenText(r.v)}${GC.whenGap(r.v) < 60 ? ' (too often)' : ''}` : r.often ? `every ${r.often} minutes: too often` : r.rec ? 'the time is missing' : r.ck ? `only a time: ${r.ck.map(x => `${x.h}:${String(x.m).padStart(2, '0')}`).join(', ')}` : 'no schedule'} | ${r.rest}`; }).join('\n'),
  // a file SKILL.md: name, description, steps, rules and the form of the result
  skills: t => { const V = GC.sk.parse(t, 'my-skill'); const step = x => [x.t, ...(x.sub || []).map(y => `   - ${y}`), ...(x.code || []).map(c => `   ${c.lang}: ${c.t.replace(/\s+/g, ' ')}`)].join('\n'); return [`name: ${V.n}`, `description: ${V.d}`, ...V.bad.map(b => `wrong: ${b}`), ...V.warn.map(b => `note: ${b}`), ...V.steps.map((x, i) => `${i + 1}. ${step(x)}`), ...V.rules.map(x => `rule: ${x}`), ...V.data.map(x => `data: ${x}`), ...V.ex.map(x => `example: ${x}`), ...(V.out && V.out.tpl ? [`result: ${V.out.tpl.replace(/\n/g, ' / ')}`] : [])].join('\n'); },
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
(async () => {
let bad = 0; let n = 0; const out = [];
for (const g of groups) {
  out.push(`=== ${g.name}`); const run = HOW[g.name]; if (!run) { console.log(`no such group: ${g.name}`); bad++; continue; }
  for (const x of g.list) {
    const text = trim(x.in); const want = trim(x.out); out.push('--- in', text, '--- out'); if (only && !g.name.includes(only)) { out.push(want, ''); continue; }
    let got; try { got = String(await run(text)).replace(/[ \t]+$/gm, '').trimEnd(); } catch (e) { got = `ERROR ${e.stack.split('\n').slice(0, 3).join(' ')}`; } out.push(got, ''); n++;
    if (got !== want) { bad++; if (!write) console.log(`FAILED ${g.name}\n--- in\n${text}\n--- expected\n${want}\n--- but it was\n${got}\n`); }
  }
}
if (write) { fs.writeFileSync(FILE, out.join('\n').trimEnd() + '\n'); console.log(`${n} examples, ${bad} written`); } else { console.log(`${n - bad}/${n} examples passed`); process.exitCode = bad ? 1 : 0; }
})();
