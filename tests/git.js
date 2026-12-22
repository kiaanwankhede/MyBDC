// Tests of the git command of SAP Databricks, without a browser. Run: node tests/git.js [group filter]
// tests/git.txt holds groups (=== name), command lines (> ...) and the expected output below each line.
// Each group starts in an empty folder /tmp with the empty remote repository /tmp/r.git; "tick" moves the clock on by an hour.
// The expected texts were compared with a real git 2.x. After an intended change: node tests/git.js --write, then read the diff in git.
const fs = require('fs');
const path = require('path');

const JS = path.resolve(__dirname, '..', 'js'); const FILE = path.join(__dirname, 'git.txt');
const SH = require(path.join(JS, 'dbx-sh.js')); const Q = require(path.join(JS, 'dbx-git.js')); const GC = require(path.join(JS, 'dbx-gitc.js'));
const ME = { n: 'Alex Archer', e: 'alex.archer@bestrun.example' };

// a file system in memory with the functions that the shell needs
function memory() {
  const all = new Map([['/', { dir: true, at: 0 }]]);
  const up = p => p.slice(0, p.lastIndexOf('/')) || '/';
  const fail = no => { throw Object.assign(new Error(no), { no }); };
  const below = p => [...all.keys()].filter(k => k === p || k.startsWith(p + '/'));
  const F = {
    stat(p) { const x = all.get(p); return !x ? null : x.dir ? { dir: true, at: x.at } : { size: SH.bytes(x.c).length, at: x.at }; },
    list(p) { const x = all.get(p); if (!x) fail('ENOENT'); if (!x.dir) fail('ENOTDIR'); return [...all.keys()].filter(k => k !== '/' && up(k) === p).map(k => k.split('/').pop()); },
    read(p) { const x = all.get(p); if (!x) fail('ENOENT'); if (x.dir) fail('EISDIR'); return x.c; },
    write(p, c) { if (!all.has(up(p))) fail('ENOENT'); if (all.get(p) && all.get(p).dir) fail('EISDIR'); all.set(p, { c, at: 0 }); },
    mkdir(p) { if (all.has(p)) fail('EEXIST'); if (!all.has(up(p))) fail('ENOENT'); all.set(p, { dir: true, at: 0 }); },
    rm(p) { all.delete(p); },
    rmdir(p, deep) { const l = below(p); if (l.length > 1 && !deep) fail('ENOTEMPTY'); l.forEach(k => all.delete(k)); },
    copy(a, b) { below(a).forEach(k => all.set(b + k.slice(a.length), { ...all.get(k) })); },
    mv(a, b) { const l = below(a); F.copy(a, b); l.forEach(k => all.delete(k)); },
  };
  ['/tmp', '/home', '/home/spark'].forEach(F.mkdir);
  return F;
}

// the git command on that file system: what js/dbx-gitw.js does with the workspace
function world() {
  const repos = new Map(); const db = { blob: {}, com: {} }; const glob = {};
  const remote = url => ({ url, def: 'main', heads: {}, tags: {} });
  const rem = { '/tmp/r.git': remote('/tmp/r.git') };
  const git = async (args, io, s) => {
    const F = s.fs;
    const env = new Proxy({}, { get: (_, k) => s.v[k] });
    const files = (dir, from = dir) => F.list(dir).flatMap(n => { const p = `${dir}/${n}`; return F.stat(p).dir ? files(p, from) : [p.slice(from.length + 1)]; });
    const work = r => ({
      list: () => Object.fromEntries((F.stat(r) ? files(r) : []).map(p => [p, Q.blobId(F.read(`${r}/${p}`))])),
      read: p => F.read(`${r}/${p}`),
      write(p, c) { const parts = `${r}/${p}`.split('/'); for (let i = 2; i < parts.length; i++) { const d = parts.slice(0, i).join('/'); if (!F.stat(d)) F.mkdir(d); } F.write(`${r}/${p}`, c); },
      rm(p) { F.rm(`${r}/${p}`); for (let d = `${r}/${p}`.replace(/\/[^/]*$/, ''); d !== r && !F.list(d).length; d = d.replace(/\/[^/]*$/, '')) F.rmdir(d); },
    });
    const now = () => { const m = /^@?(\d+)/.exec(env.GIT_COMMITTER_DATE || ''); return m ? Number(m[1]) * 1000 : 0; };
    const repo = (r, L, R) => ({ db, L, R, work: work(r), now, user: ME, env });
    const x = {
      tty: false, glob, saveGlob() {}, save() {}, net() {}, cone() {},
      path: p => SH.path(s, p), read: p => F.read(SH.path(s, p)), stat: p => F.stat(p), list: p => F.list(p), cd(p) { x.cwd = SH.path(s, p); },
      find() { const from = x.cwd || s.cwd; for (let d = from; d; d = d.slice(0, d.lastIndexOf('/'))) if (repos.has(d)) { x.root = d; x.rel = from.slice(d.length + 1); return Object.assign(repos.get(d), { env }); } return null; },
      init(to, head) { if (repos.has(to)) return true; if (!F.stat(to)) F.mkdir(to); repos.set(to, repo(to, { head, heads: {}, rem: {}, up: {}, tags: {}, log: [] }, remote(''))); return false; },
      seturl(g, url) { rem[url] = rem[url] || remote(url); g.R = rem[url]; },
      clone(url, to, o) {
        if (!rem[url]) throw Object.assign(new Error(`fatal: repository '${url}' does not exist`), { git: 128 });
        if (!F.stat(to)) F.mkdir(to); const g = repo(to, null, rem[url]); g.L = Q.clone(rem[url], { branch: o.branch, at: g.now(), G: g }); repos.set(to, g);
        Object.entries(Q.treeAt(g, Q.tip(g))).forEach(([p, h]) => g.work.write(p, Q.blob(db, h))); return { G: g }; },
    };
    return GC.run(args, { out: io.out, err: io.err }, x);
  };
  return SH.make({ fs: memory(), cwd: '/tmp', env: { HOME: '/home/spark', USER: 'spark', PATH: '/usr/bin' }, more: { git } });
}
const CLOCK = 'n=1700000000; tick() { n=$((n+3600)); export GIT_AUTHOR_DATE="$n +0000" GIT_COMMITTER_DATE="$n +0000"; }; tick';
const run = async (s, line) => { let out = ''; const put = t => { out += SH.text(t); }; await SH.exec(line, s, { out: put, err: put }); return out.replace(/\n$/, ''); };

(async () => {
  const [flag] = process.argv.slice(2); const write = flag === '--write'; const only = write ? '' : flag || '';
  const groups = fs.readFileSync(FILE, 'utf8').split(/^=== /m).slice(1).map(g => { const [name, ...rest] = g.split('\n'); return { name, steps: rest.join('\n').split(/^> /m).slice(1).map(x => { const i = x.indexOf('\n'); return { line: x.slice(0, i), want: x.slice(i + 1).replace(/\n+$/, '') }; }) }; });
  let ok = 0; let bad = 0; let text = '';
  for (const g of groups.filter(x => x.name.includes(only))) {
    const s = world(); await run(s, CLOCK); text += `=== ${g.name}\n`;
    for (const step of g.steps) {
      const got = (await run(s, step.line)).replace(/[ \t]+$/gm, '').replace(/\n+$/, ''); text += `> ${step.line}\n${got ? got + '\n' : ''}`;
      if (got === step.want) ok++; else if (!write) { bad++; console.log(`✗ ${g.name}: ${step.line}\n--- expected\n${step.want}\n--- found\n${got}\n`); }
    }
    text += '\n';
  }
  if (write) { fs.writeFileSync(FILE, text.replace(/\n+$/, '\n')); console.log('tests/git.txt written'); return; }
  console.log(`${ok} of ${ok + bad} command lines as expected`); process.exit(bad ? 1 : 0);
})();
