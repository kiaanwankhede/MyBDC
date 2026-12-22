/* Git folders of SAP Databricks: what connects the Git core (js/dbx-git.js) with the workspace, the browser store, the remote repositories and the shell.
   A Git folder is a workspace folder with git = { state of the clone (head, heads, rem, idx ..., see js/dbx-git.js), url, p (Git provider), rid (ID of the
   repository), db (where its commits are), cred (ID of a Git credential, nothing = the default one of the provider), cli (git commands work in it) }.
   A remote repository is S.dbx.git.rem[address] = { id, url, g (owner), n, d, vis, p, def, heads, tags, prot, pr, at, ext }. All workspaces and the pages of
   the Git server (js/gitsite.js) use the same ones. Commits and contents of files are in the browser store under g:<id>. */
'use strict';
(() => {
  const Q = DXGIT; const OB = DX.ob; const WF = DX.wf; const NB = DX.nb; const IO = DX.nbio; const H = DXSH; const GW = DX.git = {}; const lc = s => String(s).toLowerCase();
  const no = GW.no = (why, m) => Object.assign(new Error(m), { why, git: 128 });

  /* ---------- remote repositories ---------- */
  const base0 = () => { const s = DX.st(); return s.git = s.git || { rem: {}, conf: {} }; }; const DB = new Map(); GW.has = id => DB.has(id); const wipe = DX.wipe; DX.wipe = () => { DB.clear(); wipe(); };
  // https://host/owner/name.git
  GW.parse = u => { const m = /^https:\/\/(?:[^@/\s]+@)?([^/\s]+)\/([^\s?#]+?)\/*$/i.exec(String(u || '').trim()); if (!m) return null; const path = m[2].replace(/\.git$/i, '').replace(/\/+/g, '/'); if (!path) return null; const l = path.split('/'); const host = lc(m[1]); return { host, path, n: l[l.length - 1], g: l.slice(0, -1).join('/'), key: lc(`${host}/${path}`), url: `https://${host}/${path}.git` }; };
  const HOSTS = [[/(^|\.)github\.com$/, 'GitHub'], [/(^|\.)gitlab\.com$/, 'GitLab'], [/(^|\.)(dev\.azure\.com|visualstudio\.com)$/, 'Azure DevOps Services'], [/(^|\.)bitbucket\.org$/, 'Bitbucket Cloud'], [/^git-codecommit\./, 'AWS CodeCommit'], [/^git\.bestrun\.example$/, 'GitHub Enterprise Server']];
  GW.provider = u => { const a = GW.parse(u); const x = a && HOSTS.find(h => h[0].test(a.host)); return x ? x[1] : ''; };
  const sam = id => DX.gitSam.find(s => 'sam-' + s.id === id);
  const rems = GW.rems = () => { const b = base0(); DX.gitSam.forEach(s => { const k = GW.parse(s.url).key; if (!b.rem[k] && !(b.gone || []).includes(k)) b.rem[k] = GW.build(s).R; }); return b.rem; };
  const none = u => ({ id: '', url: u || '', def: 'main', heads: {}, tags: {}, none: true });
  const remOf = GW.remOf = L => { const a = GW.parse(L.url); return (a && rems()[a.key]) || none(L.url); };
  // a sample repository from its list of commits. Everything is made from fixed texts and dates, so it always gets the same commits
  GW.build = s => {
    const db = { blob: {}, com: {} }; const heads = {}; const tags = {}; const P = { ...s.pr };
    s.steps.forEach(x => { const from = x.from ? heads[x.from] : heads[x.b]; const t = from ? { ...db.com[from].t } : {}; Object.entries(x.set || {}).forEach(([p, c]) => { t[p] = Q.put(db, typeof c === 'function' ? c(p => Q.text(db.blob[t[p]])) : c); }); (x.del || []).forEach(p => { delete t[p]; }); const at = Date.parse(x.at); let p = from ? [from] : []; if (x.merge) { const o = db.com[heads[x.merge]].t; const b = Q.base(db, from, heads[x.merge]); Object.assign(t, Q.mergeTrees(db, db.com[b].t, db.com[from].t, o, 'HEAD', x.merge).t); p = [from, heads[x.merge]]; } heads[x.b] = Q.make(db, { p, t, an: x.by[0], ae: x.by[1], at, cn: x.by[0], ce: x.by[1], ct: at, m: x.m }); if (x.tag) tags[x.tag] = heads[x.b]; if (x.pr) P[x.pr] = { ...P[x.pr], mc: heads[x.b], h: p[1] || heads[x.b] }; if (x.gone) { delete heads[x.gone]; } });
    const a = GW.parse(s.url); const pr = Object.entries(P).map(([id, x]) => ({ id: +id, ...x, ...(x.st === 'open' ? { h: heads[x.from] } : {}) })).sort((x, y) => y.id - x.id);
    return { db, R: { id: 'sam-' + s.id, url: a.url, g: a.g, n: a.n, d: s.d, vis: s.vis, p: s.p, def: 'main', heads, tags, prot: s.prot || {}, pr, at: s.steps[0].at } }; };
  // the commits of a repository: from the browser store, and those of the samples from their texts
  const OLD = new Set(); DX.stale.push(k => { const id = k.slice(2); if (k.startsWith('g:') && DB.has(id)) OLD.add(id); }); // another browser tab has added commits
  const load = GW.load = async id => { const was = DB.get(id); if (was && !OLD.has(id)) return was; OLD.delete(id); const x = id ? await DX.store.load('g:' + id) : null; if (!was && DB.has(id)) return DB.get(id); const db = was || { blob: {}, com: {} }; const s = sam(id); if (s) { const y = GW.build(s).db; Object.assign(db.blob, y.blob); Object.assign(db.com, y.com); } if (x) { Object.assign(db.blob, x.blob); Object.assign(db.com, x.com); } DB.set(id, db); return db; };
  const keep = GW.keep = async id => { const db = DB.get(id); if (!id || !db || !db.dirty) return; if (OLD.has(id)) await load(id); delete db.dirty; DX.store.put('g:' + id, { blob: db.blob, com: db.com }); };
  // the commits of a repository when some of them may still be on their way from another browser tab
  const wait = GW.wait = async (id, ok) => { let db = await load(id); for (let i = 0; i < 6 && id && !ok(db); i++) { if (i) await new Promise(r => setTimeout(r, 150)); await DX.store.fresh('g:' + id); OLD.add(id); db = await load(id); } return db; };
  const whole = R => db => Object.values(R.heads).every(h => db.com[h]);
  // commits that the browser has lost (its store was cleared): a sample starts again, another repository is empty
  const mend = GW.mend = async R => { if (!R.id) return; const db = await wait(R.id, whole(R)); if (whole(R)(db)) return; const s = sam(R.id); if (s) { const y = GW.build(s).R; Object.assign(R, { heads: y.heads, tags: y.tags, pr: y.pr }); } else { Object.keys(R.heads).forEach(b => { if (!db.com[R.heads[b]]) delete R.heads[b]; }); R.pr = []; } };
  // two stores that meet, for example when a clone gets another remote
  const mix = (a, b) => { const x = DB.get(a); const y = DB.get(b); if (a === b || !x || !y) return; [[x, y], [y, x]].forEach(([p, q]) => ['blob', 'com'].forEach(k => Object.keys(p[k]).forEach(h => { if (!(h in q[k])) { q[k][h] = p[k][h]; q.dirty = true; } }))); };
  GW.newRem = x => { const a = GW.parse(x.url); const R = { id: 'r' + DX.num(12), url: a.url, g: a.g, n: a.n, d: '', vis: 'private', p: GW.provider(x.url) || 'GitHub Enterprise Server', def: 'main', heads: {}, tags: {}, prot: {}, pr: [], at: now(), ...x.more }; rems()[a.key] = R; DB.set(R.id, { blob: {}, com: {} }); save(); return R; };

  /* ---------- Git credentials and access ---------- */
  GW.cred = (w, p, id) => { const L = DX.gitOf(w).filter(c => c.p === p); return (id && L.find(c => c.id === id || (c.n && c.n === id))) || L.find(c => c.def) || L[0] || null; };
  // who writes the commits: the user name and the address of the Git credential, or the user of the workspace
  GW.user = (w, L) => { const c = GW.cred(w, L.p, L.cred); const me = DX.me(w); return { n: c && c.u || DX.userName(me), e: c && (c.e || (c.k === 'link' ? `${c.u}@users.noreply.github.com` : '')) || (me.includes('@') ? me : `${me}@${w.host}`) }; };
  // how: read or write. Public repositories can be read without a credential
  const enter = (w, R, how, L) => { if (R.none) throw no('missing', `The repository ${R.url || 'of this folder'} was not found. Check the address, and that your Git credential has access to it.`); if (how === 'read' && R.vis === 'public') return; if (L.p && L.p !== R.p) throw no('auth', `${GW.parse(R.url).host} does not accept a credential of ${L.p}. Choose the Git provider ${R.p}.`); if (!GW.cred(w, R.p, L.cred)) throw no('auth', how === 'read' ? `The repository was not found, or it is private. Add a Git credential for ${R.p} to use a private repository.` : `You need a Git credential for ${R.p} to push to this repository.`); };
  // the repository behind an address with everything that its main branch needs
  const reach = GW.reach = async (w, url, how, L = {}) => { const a = GW.parse(url); if (!a) throw no('url', 'Enter an address like https://example.com/organization/project.git.'); let R = rems()[a.key]; if (!R && a.host === 'github.com') R = await GW.hub(a, L.cone); enter(w, R || none(url), how, L); await mend(R); return R; };

  /* ---------- public repositories of GitHub: the newest commit of a branch, without its history ---------- */
  const MOST = 300; const BIG = 5e6;
  const ask = async u => { let r; try { r = await fetch(u, { credentials: 'omit', referrerPolicy: 'no-referrer' }); } catch (e) { throw no('down', 'GitHub does not answer. Check your connection and try again.'); } if (r.status === 404) throw no('missing', 'The repository was not found. Only public repositories of GitHub can be cloned here.'); if (r.status === 403 || r.status === 429) throw no('limit', 'GitHub does not answer more requests from your address for now. Try again in an hour.'); if (!r.ok) throw no('down', `GitHub answered with the status ${r.status}.`); return r; };
  const api = (R, p) => ask(`https://api.github.com/repos/${R.g}/${R.n}${p}`).then(r => r.json());
  // one branch: its commit, its tree and the files that are new
  const branch = async (R, db, b, sha, cone) => {
    const c = await api(R, '/commits/' + sha); const T = await api(R, `/git/trees/${c.commit.tree.sha}?recursive=1`); const L = (T.tree || []).filter(x => x.type === 'blob' && Q.inCone({ cone }, x.path)); const size = L.reduce((n, x) => n + (x.size || 0), 0);
    if (T.truncated || L.length > MOST || size > BIG) throw no('big', `The repository has ${T.truncated ? 'too many' : L.length} files (${DX.size(size)}). Here a clone can have ${MOST} files and ${DX.size(BIG)}. Use the sparse checkout mode with the folders that you need.`);
    const todo = L.filter(x => !(x.sha in db.blob)); const one = async () => { while (todo.length) { const x = todo.shift(); const r = await ask(`https://raw.githubusercontent.com/${R.g}/${R.n}/${sha}/${x.path.split('/').map(encodeURIComponent).join('/')}`); const u = new Uint8Array(await r.arrayBuffer()); const t = Q.text(u); db.blob[x.sha] = t === null ? u : t; } }; await Promise.all(Array.from({ length: 8 }, one));
    const w = c.commit; const old = R.heads[b]; db.com[sha] = { far: 1, p: old && db.com[old] ? [old] : [], t: Object.fromEntries(L.map(x => [x.path, x.sha])), an: w.author.name, ae: w.author.email, at: Date.parse(w.author.date), cn: w.committer.name, ce: w.committer.email, ct: Date.parse(w.committer.date), m: w.message }; R.heads[b] = sha; db.dirty = true; };
  GW.hub = async (a, cone) => { const x = await api({ g: a.g, n: a.n }, ''); const R = { id: 'h' + DX.num(12), url: `https://github.com/${x.full_name}.git`, g: x.owner.login, n: x.name, d: x.description || '', vis: 'public', p: 'GitHub', def: x.default_branch, heads: {}, tags: {}, prot: {}, pr: [], at: x.created_at, ext: 'github', far: {}, own: {} }; const B = await api(R, '/branches?per_page=100'); const db = { blob: {}, com: {} }; const h = B.find(b => b.name === R.def); if (h) await branch(R, db, R.def, h.commit.sha, cone); B.forEach(b => { if (b.name !== R.def) R.far[b.name] = b.commit.sha; }); DB.set(R.id, db); keep(R.id); rems()[a.key] = R; save(); return R; };
  // a branch of GitHub that was not needed until now
  GW.near = async (R, b, cone) => { if (!R.ext || !(R.far || {})[b]) return; const db = await load(R.id); await branch(R, db, b, R.far[b], cone); delete R.far[b]; keep(R.id); save(); };
  // looks for new commits. Branches with own pushes stay as they are: GitHub never gets them
  GW.sync = async (R, cone) => { if (!R.ext) return; const db = await load(R.id); const B = await api(R, '/branches?per_page=100'); for (const b of B) { const h = b.commit.sha; if (R.own[b.name] || R.heads[b.name] === h) continue; if (R.heads[b.name]) await branch(R, db, b.name, h, cone); else R.far[b.name] = h; } keep(R.id); save(); };

  /* ---------- results of notebooks. The file .databricks/commit_outputs says whose results go into commits, in the form of .gitignore ---------- */
  const OUT = new WeakMap(); const CO = GW.CO = '.databricks/commit_outputs'; const COT = '# The results of these notebooks go into commits together with their code.\n# One pattern per line, as in .gitignore. A pattern after ! leaves notebooks out.\n';
  const kid = (w, f, n) => Object.values(w.obj).find(o => o.p === f.id && !o.del && o.n === n); const coFile = (w, f) => { const d = kid(w, f, '.databricks'); return d ? kid(w, d, 'commit_outputs') : null; };
  const rel = GW.rel = (w, f, o) => { const T = OB.trail(w, o); return [...T.slice(T.indexOf(f) + 1, -1).map(x => x.n), WF.full(o)].join('/'); };
  const coText = (w, f) => { const o = coFile(w, f); if (!o) return ''; const b = (DB.get(f.git.db) || { blob: {} }).blob; return Q.text(o.gh && o.gh[1] === (o.rev || 0) && o.gh[0] in b ? b[o.gh[0]] : WF.now(o) ?? '') || ''; };
  // whether the results of a notebook go along. Only notebooks in the format .ipynb can have them, and a workspace admin can forbid it
  GW.outs = (w, o) => { if (o.t !== 'notebook' || o.fmt !== 'ipynb' || DX.wset(w, 'ipynb') === 'never') return false; const f = WF.git(w, o); return !!f && !!Q.ignored(Q.ruleSet(coText(w, f)), rel(w, f, o)); };
  const coPut = (w, f, t) => saveOnce(() => { const o = coFile(w, f); if (o) { WF.put(w, o, t); return; } const d = kid(w, f, '.databricks') || OB.mk(w, 'folder', { p: f.id, n: '.databricks' }); WF.make(w, d.id, 'commit_outputs', t); });
  GW.coOn = (w, f) => !!coFile(w, f); GW.coNew = (w, f) => coPut(w, f, COT + '*.ipynb\n');
  GW.setOuts = (w, o, on) => { const f = WF.git(w, o); const p = rel(w, f, o); const ok = t => !!Q.ignored(Q.ruleSet(t), p); let t = coText(w, f) || COT; t = t.split('\n').filter(l => l.trim() !== p && l.trim() !== '!' + p).join('\n'); if (ok(t) !== on) t = t.replace(/\n*$/, '\n') + (on ? '' : '!') + p + '\n'; coPut(w, f, t); };

  /* ---------- the files of a Git folder: folders, files, notebooks, queries and alerts ---------- */
  const own = (w, o) => o.t === 'file' ? WF.now(o) ?? '' : o.t === 'notebook' && GW.outs(w, o) ? IO.ipynb(o, OUT.get(o) || (c => NB.rt(o).out[c.id])) : WF.content(w, o);
  const files = GW.files = (w, f) => { const L = Object.values(OB.all(w)); const by = new Map(); L.forEach(o => { if (!o.del && OB.kinds[o.t]) { const l = by.get(o.p) || []; l.push(o); by.set(o.p, l); } }); const m = new Map(); const walk = (id, pre) => (by.get(id) || []).forEach(o => { if (WF.isDir(o)) { if (!o.git) walk(o.id, `${pre}${o.n}/`); } else if (o.t === 'file' || o.t === 'notebook' || OB.kinds[o.t].fs) m.set(pre + WF.full(o), o); }); walk(f.id, ''); return m; };
  const work = (w, f, db) => {
    let M = null; const HS = new Map(); const map = () => M || (M = files(w, f));
    // o.gh = [content in Git, state of the object]. A notebook that nobody changed keeps its content, even if it would be written in another way today
    const hash = o => { let h = HS.get(o); if (h) return h; const k = o.t === 'file' ? o.rev || 0 : Q.blobId(own(w, o)); const g = o.gh; if (g && g[1] === k && (o.t === 'file' || g[0] in db.blob)) h = g[0]; else if (o.t === 'file') { h = Q.blobId(own(w, o)); o.gh = [h, k]; } else h = k; HS.set(o, h); return h; };
    const dir = l => { let d = f; l.forEach(n => { let x = Object.values(w.obj).find(o => o.p === d.id && !o.del && o.t === 'folder' && o.n === n); if (!x) { x = OB.mk(w, 'folder', { p: d.id, n }); x.n = n; } d = x; }); return d; };
    const mk = (p, n, c, t) => { const q = t === null ? '' : WF.kindOf(n); let o = null; if (q) o = OB.kinds[q].fs.make(w, { p, n: n.slice(0, -OB.kinds[q].fs.ext.length), text: t }); else if (t !== null && WF.isNb(n, t)) o = IO.make(w, { p, n, text: t }); if (o) { o.n = WF.plain(o, n); if (WF.full(o) === n) return o; OB.kill(w, o); } o = WF.make(w, p, n, t === null ? c : t); o.n = n; return o; };
    return {
      list: () => Object.fromEntries([...map()].map(([p, o]) => [p, hash(o)])), at: p => map().get(p), fresh: () => { M = null; HS.clear(); },
      read: p => { const o = map().get(p); if (!o) throw no('missing', `${p} is missing`); const h = hash(o); return h in db.blob ? db.blob[h] : own(w, o); },
      write: (p, c) => {
        const l = p.split('/'); const n = l.pop(); const t = Q.text(c); let o = map().get(p); const q = t === null ? '' : WF.kindOf(n) || (WF.isNb(n, t) ? 'notebook' : ''); let ok = false;
        if (o) { if (o.t === 'file' && !q) { WF.put(w, o, t === null ? c : t); ok = true; } else if (o.t === q) ok = q === 'notebook' ? IO.put(w, o, t) : OB.kinds[q].fs.set(w, o, t); if (!ok) { HS.delete(o); OB.kill(w, o); } } if (!ok) o = mk(dir(l).id, n, c, t);
        HS.delete(o); map().set(p, o); const h = Q.blobId(t === null ? c : t); o.gh = [h, o.t === 'file' ? o.rev || 0 : Q.blobId(own(w, o))]; if (o.t !== 'file' && !(h in db.blob)) Q.put(db, t); },
      rm: p => { const o = map().get(p); if (!o) return; map().delete(p); HS.delete(o); let d = OB.get(w, o.p); OB.kill(w, o); while (d && d !== f && !d.git && !Object.values(w.obj).some(x => x.p === d.id)) { const u = OB.get(w, d.p); OB.kill(w, d); d = u; } },
    };
  };
  // A notebook needs a name of its own in its folder, also without the file ending: a.py and a.ipynb are both "a" in the workspace
  const clash = (db, L, t) => {
    const D = new Map(); const at = d => D.get(d) || D.set(d, { all: new Set(), nb: [] }).get(d); const isNb = x => WF.isNb(x.n, Q.text(db.blob[t[x.p]]));
    Object.keys(t).filter(p => Q.inCone(L, p)).forEach(p => p.split('/').forEach((n, i, l) => { const x = at(l.slice(0, i).join('/')); x.all.add(n); if (i === l.length - 1 && /\.(ipynb|py|sql)$/i.test(n) && !WF.kindOf(n)) x.nb.push({ n, b: n.replace(/\.[^.]+$/, ''), p }); }));
    D.forEach((x, d) => x.nb.forEach(y => { const z = x.all.has(y.b) ? { n: y.b } : x.nb.find(z => z.b === y.b && z.n !== y.n && isNb(z)); if (z && isNb(y)) throw no('clash', `The names ${y.n} and ${z.n} do not fit together in ${d ? `the folder ${d}` : 'the root folder'} of this branch. A notebook needs a name of its own, also without its file ending. Rename one of them in the repository.`); }));
  };

  /* ---------- a Git folder ---------- */
  const of = GW.of = (w, o) => o ? WF.git(w, o) : null; GW.folders = w => Object.values(OB.all(w)).filter(o => o.git && !OB.binned(w, o) && OB.see(w, o));
  // everything that an operation needs is in memory after this
  const ready = GW.ready = async (w, f) => {
    if (DX.fe) DX.fe.flushAll(w); const L = f.git; const R = remOf(L); const t = Q.tip({ L }); const db = await wait(L.db, d => !t || d.com[t]); if (R.id) { await mend(R); mix(L.db, R.id); }
    if (t && !db.com[t]) { const b = R.heads[L.head] ? L.head : R.def; const n = Q.clone(R, { branch: b, at: Date.now() }); ['idx', 'op', 'st', 'det', 'prev', 'orig'].forEach(k => delete L[k]); Object.assign(L, n); }
    await Promise.all([...files(w, f).values()].map(async o => { if (o.t === 'file' && !(o.gh && o.gh[1] === (o.rev || 0) && o.gh[0] in db.blob) && WF.now(o) === undefined) await WF.load(o); })); await Promise.all([...files(w, f).values()].filter(o => GW.outs(w, o)).map(async o => { OUT.set(o, await IO.outs(o)); })); };
  const open = GW.open = (w, f, env) => { const L = f.git; const db = DB.get(L.db); return { db, L, R: remOf(L), work: work(w, f, db), now: () => Date.now(), user: GW.user(w, L), env: env || {}, w, f, fit: t => clash(db, L, t) }; };
  // saves what an operation changed. Many objects change at once, so everything is saved in one go
  const act = (G, fn) => saveOnce(() => { const r = fn(); G.work.fresh(); [G.L.db, G.R.id].forEach(keep); return r; });
  GW.act = act;
  const audit = (w, f, what, more = {}) => DX.audit(w, 'repos', what, { id: String(f.git.rid), path: OB.path(w, f), url: f.git.url, provider: f.git.p, ...more });

  /* ---------- operations of the dialogs. Each one gives back { k: what happened, ... } or throws an error with .why ---------- */
  const NAME = /^(?!.*(\.\.|\/\/|@\{|\\|[\s~^:?*[\x00-\x1f]))(?![/.-])(?!.*(\/|\.|\.lock)$)[^\x7f]{1,240}$/; GW.badBranch = (G, n) => !n ? 'Enter a name.' : !NAME.test(n) ? 'This is not a valid name for a branch. Do not use spaces or the characters ~ ^ : ? * [ \\.' : G.L.heads[n] || G.R.heads[n] || (G.R.far || {})[n] ? 'A branch with this name exists already.' : '';
  const allow = (w, L, how) => { if (!DX.gitAllowed(w, L.url, how)) throw no('list', `The address ${L.url} is not on the Git URL allowlist of this workspace. Ask a workspace admin.`); };
  const net = GW.net = async (w, f, how) => { const L = f.git; allow(w, L, how); const R = await reach(w, L.url, how, L); if (R.ext && how === 'read') await GW.sync(R, L.cone); return R; };
  // a new Git folder. x: { url, p, n (name), to (folder), cone (list or nothing), cred, branch, cli }
  GW.clone = async (w, x) => {
    const L0 = { p: x.p, cred: x.cred, cone: x.cone }; if (!x.free) allow(w, { url: x.url }, 'read'); const R = await reach(w, x.url, 'read', L0); if (x.branch) await GW.near(R, x.branch, x.cone); const bad = OB.bad(w, x.to.id, x.n); if (bad) throw no('name', bad); if (x.branch && !R.heads[x.branch]) throw Object.assign(no('branch', `The branch ${x.branch} was not found.`), { R });
    const h0 = R.heads[x.branch || R.def]; if (h0) { const db = await load(R.id); clash(db, x, Q.com(db, h0).t); }
    const f = saveOnce(() => { const d = OB.mk(w, 'folder', { p: x.to.id, n: x.n.trim() }); d.git = { ...Q.clone(R, { branch: x.branch, cone: x.cone, at: Date.now() }), url: x.url.trim(), p: x.p || R.p, rid: DX.num(15), db: R.id, ...(x.cred ? { cred: x.cred } : {}), ...(x.cli ? { cli: 1 } : {}) }; const G = open(w, d); Q.apply(G, {}, Q.treeAt(G, Q.tip(G))); G.db.dirty = true; keep(R.id); return d; }); // the commits stay in the browser store from now on, also those of a sample
    audit(w, f, 'createRepo', { branch: f.git.head }); return f; };
  // a folder that becomes a repository without a remote
  GW.init = (w, f, b) => { const id = 'l' + DX.num(12); DB.set(id, { blob: {}, com: {} }); f.git = { head: b, heads: {}, rem: {}, up: {}, tags: {}, log: [], url: '', p: '', rid: DX.num(15), db: id, cli: 1 }; save(); };

  /* what the dialogs do. All of them load what is missing first */
  const run = async (w, f, how, fn) => { if (how && f.git.url) await net(w, f, how); await ready(w, f); const G = open(w, f); return act(G, () => fn(G, G.L)); };
  const pre = async (w, f, b) => { const R = remOf(f.git); if ((R.far || {})[b] && !f.git.heads[b]) await GW.near(R, b, f.git.cone); };
  GW.fetch = (w, f) => run(w, f, 'read', G => ({ k: 'ok', L: Q.fetch(G, { prune: true }) }));
  // paths: what goes into the commit. The push belongs to it: when the server refuses it, the commit is gone again
  GW.commit = (w, f, { paths, m, d }) => run(w, f, 'write', (G, L) => {
    const C = Q.changes(G); const T = { ...C.H }; const I = Q.index(G); const was = { heads: { ...L.heads }, log: L.log, idx: L.idx, rem: { ...L.rem }, up: { ...L.up } }; const out = []; C.list.filter(x => paths.includes(x.p)).forEach(x => { if (C.t[x.p]) { if (x.k === 'A' && !Q.inCone(L, x.p)) out.push(x.p); T[x.p] = Q.put(G.db, G.work.read(x.p)); I[x.p] = T[x.p]; } else { delete T[x.p]; delete I[x.p]; } }); if (out.length) throw no('cone', `${out[0]} is outside of the cone patterns of the sparse checkout. Add its folder to the patterns in the settings first.`);
    const h0 = Q.tip(G); const h = Q.commit(G, { m: d && d.trim() ? `${m.trim()}\n\n${d.trim()}` : m.trim(), t: T, p: h0 ? [h0] : [] }); Q.setIndex(G, I); if (!L.url) return { k: 'ok', h, n: paths.length, local: true }; const r = Q.push(G, h, L.up[L.head] || L.head); if (/^(new|ff|none)$/.test(r.k)) { L.up[L.head] = L.up[L.head] || L.head; if (G.R.ext) G.R.own[r.dst] = 1; GW.moved(G.R); audit(w, f, 'commitAndPush', { branch: L.head, commit: h }); return { k: 'ok', h, n: paths.length }; }
    Object.assign(L, was); if (!was.idx) delete L.idx; return r; });
  GW.checkout = (w, f, b) => pre(w, f, b).then(() => run(w, f, '', (G, L) => { if (!L.heads[b] && G.R.heads[b]) L.rem[b] = G.R.heads[b]; const h = L.heads[b] || L.rem[b]; if (!h) throw no('branch', `The branch ${b} does not exist any more.`); const mine = L.heads[b]; const r = Q.checkout(G, h, b); if (r.k === 'ok') { if (!mine) L.up[b] = b; audit(w, f, 'checkoutBranch', { branch: b }); } return r; }));
  GW.branch = (w, f, b) => run(w, f, '', (G, L) => { const h = Q.tip(G); if (!h) throw no('empty', 'The repository is empty. Commit something first.'); const r = Q.checkout(G, h, b); if (r.k === 'ok') audit(w, f, 'checkoutBranch', { branch: b, create: 'true' }); return { ...r, from: L.prev }; });
  // new commits that meet changes which are not committed yet: the changes go aside and come back on top of the new files. Where both changed the same lines there is a conflict
  const put = (G, p, h) => { if (h) G.work.write(p, Q.blob(G.db, h)); else if (p in G.work.list()) G.work.rm(p); };
  const aside = (G, h, how) => {
    const { L } = G; const C = Q.changes(G); const H = Q.tip(G); const mine = Object.fromEntries(C.list.map(x => [x.p, C.t[x.p] ? Q.put(G.db, G.work.read(x.p)) : ''])); const back = () => Object.entries(mine).forEach(([p, x]) => put(G, p, x));
    Object.keys(mine).forEach(p => put(G, p, C.H[p])); Q.setIndex(G, { ...C.H }); const r = Q.merge(G, h, how); if (r.k === 'conflict') { Q.abort(G); back(); return { k: 'both' }; } if (r.k !== 'ff' && r.k !== 'made') { back(); return null; }
    const now1 = Q.treeAt(G, Q.tip(G)); const want = { ...C.H }; Object.entries(mine).forEach(([p, x]) => { if (x) want[p] = x; else delete want[p]; }); const m = Q.mergeTrees(G.db, C.H, now1, want, 'HEAD', 'your changes'); Object.keys({ ...now1, ...m.t }).forEach(p => { if (now1[p] !== m.t[p]) put(G, p, m.t[p]); });
    if (!Object.keys(m.bad).length) return { ...r, kept: C.list.length }; L.op = { k: 'stash', orig: H, h, name: 'your changes', bad: m.bad, had: Object.keys(m.bad), msg: '', base: now1, back: { h: H, mine } }; return { k: 'conflict', ...m, h };
  };
  GW.pull = (w, f) => run(w, f, 'read', (G, L) => { Q.fetch(G, { prune: true }); const u = L.up[L.head]; const h = u && L.rem[u]; if (!h) return { k: 'gone', u }; const how = { what: 'branch', name: u, of: L.url, label: h.slice(0, 7), log: 'pull' }; const r = Q.merge(G, h, how); audit(w, f, 'pull', { branch: L.head }); return { ...(r.k === 'blocked' ? aside(G, h, how) || r : r), up: u }; });
  GW.push = (w, f) => run(w, f, 'write', (G, L) => { const r = Q.push(G, Q.tip(G), L.up[L.head] || L.head); if (/^(new|ff|none)$/.test(r.k)) { L.up[L.head] = L.up[L.head] || L.head; if (G.R.ext) G.R.own[r.dst] = 1; GW.moved(G.R); } return r; });
  const after = (w, f, G, r, force) => { if (r.k !== 'made' && r.k !== 'ff' && r.k !== 'done') return r; if (!G.L.url) return r; const h = Q.tip(G); const p = Q.push(G, h, G.L.up[G.L.head] || G.L.head, { force }); if (/^(new|ff|forced|none)$/.test(p.k)) { G.L.up[G.L.head] = G.L.up[G.L.head] || G.L.head; if (G.R.ext) G.R.own[p.dst] = 1; GW.moved(G.R); } return { ...r, push: p }; };
  const far = (G, b) => (G.R.heads[b] ? (G.L.rem[b] = G.R.heads[b]) : G.L.rem[b]) || G.L.heads[b];
  GW.merge = (w, f, b) => pre(w, f, b).then(() => run(w, f, 'write', G => { const r = Q.merge(G, far(G, b), { what: 'branch', name: b, label: b }); audit(w, f, 'merge', { branch: G.L.head, from: b }); return after(w, f, G, r); }));
  GW.rebase = (w, f, b) => pre(w, f, b).then(() => run(w, f, 'write', G => { const r = Q.rebase(G, far(G, b), { name: b }); audit(w, f, 'rebase', { branch: G.L.head, onto: b }); return after(w, f, G, r, true); }));
  GW.reset = (w, f, b) => pre(w, f, b).then(() => run(w, f, 'write', (G, L) => { const h = far(G, b); if (!h) throw no('branch', `The branch ${b} does not exist any more.`); Q.reset(G, h, 'hard', b); audit(w, f, 'discard', { branch: L.head, to: b }); return after(w, f, G, { k: 'done', h }, true); }));
  GW.discard = (w, f, paths) => run(w, f, '', G => { const C = Q.changes(G); const I = Q.index(G); C.list.filter(x => paths.includes(x.p)).forEach(x => { if (C.H[x.p]) { G.work.write(x.p, Q.blob(G.db, C.H[x.p])); I[x.p] = C.H[x.p]; } else { G.work.rm(x.p); delete I[x.p]; } }); Q.setIndex(G, I); audit(w, f, 'discard', { files: String(paths.length) }); return { k: 'ok' }; });
  // a conflict: the text that stays, or null when the file goes
  GW.solve = (w, f, p, t) => run(w, f, '', G => { const I = Q.index(G); if (t === null) { G.work.rm(p); delete I[p]; } else { G.work.write(p, t); I[p] = Q.put(G.db, t); } Q.setIndex(G, I); Q.solved(G, p); return { k: 'ok' }; });
  GW.goOn = (w, f, m) => run(w, f, 'write', G => { const q = G.L.op; const reb = q && q.k === 'rebase'; if (q && q.back) { delete G.L.op; return { k: 'done', own: true }; } const r = Q.goOn(G, m); return after(w, f, G, r, reb); });
  GW.abort = (w, f) => run(w, f, '', G => { const q = G.L.op; if (!q || !q.back) return Q.abort(G); Q.reset(G, q.back.h, 'hard'); Object.entries(q.back.mine).forEach(([p, h]) => put(G, p, h)); return { k: 'done' }; });
  GW.cone = (w, f, P) => run(w, f, '', G => cone(G, P));
  // other folders of a sparse checkout. A folder with own changes stays
  const cone = (G, P) => { const T = Q.treeAt(G, Q.tip(G)); const I = Q.index(G); const W = G.work.list(); const stay = []; if (P) G.L.cone = P; else delete G.L.cone; Object.keys(I).forEach(p => { const inside = Q.inCone(G.L, p); if (inside && !(p in W) && I[p] === T[p]) G.work.write(p, Q.blob(G.db, I[p])); if (!inside && p in W) { if (W[p] === I[p] && I[p] === T[p]) G.work.rm(p); else stay.push(p); } }); return { k: 'ok', stay }; };
  // pull requests follow the branches of their repository
  GW.moved = (R, who = S.me.name) => { const db = DB.get(R.id); (R.pr || []).forEach(p => { if (p.st !== 'open') return; const to = R.heads[p.to]; const end = (st, x) => { Object.assign(p, { st, done: now(), who, upd: now() }, x); };
    if (!R.heads[p.from]) { end('closed'); (p.cm = p.cm || []).push({ k: 'e', e: 'closed', by: who, at: now() }); return; } if (R.heads[p.from] !== p.h) { p.h = R.heads[p.from]; p.upd = now(); }
    if (db && to && to !== p.b0 && p.h !== (p.b0 || '') && Q.isIn(db, p.h, to)) end('merged', { mc: to, bh: p.b0 || (db.com[to] || { p: [] }).p[0] }); else p.b0 = to; }); };

  /* ---------- the folder .git as the shell and Python see it ---------- */
  const dotted = G => { const L = G.L; const ref = (k, m) => Object.fromEntries(Object.entries(m || {}).filter(x => x[1]).map(([n, h]) => [`refs/${k}/${n}`, h + '\n'])); return { HEAD: L.head ? `ref: refs/heads/${L.head}\n` : `${L.det}\n`, config: `[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n\tbare = false\n${L.url ? `[remote "origin"]\n\turl = ${L.url}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n` : ''}${Object.entries(L.up || {}).map(([b, u]) => `[branch "${b}"]\n\tremote = origin\n\tmerge = refs/heads/${u}\n`).join('')}`, description: "Unnamed repository; edit this file 'description' to name the repository.\n", 'info/exclude': '# git ls-files --others --exclude-from=.git/info/exclude\n', ...(L.orig ? { ORIG_HEAD: L.orig + '\n' } : {}), ...(L.op && L.op.k === 'merge' ? { MERGE_HEAD: L.op.h + '\n' } : {}), ...ref('heads', L.heads), ...ref('remotes/origin', L.rem), ...ref('tags', L.tags) }; };
  // gives { dir, list } or { text } for a path inside of .git, nothing for other paths
  const dot = (L, rest) => { const F = dotted({ L }); if (rest in F) return { text: F[rest] }; const pre = rest ? rest + '/' : ''; const l = [...new Set(Object.keys(F).filter(p => p.startsWith(pre)).map(p => p.slice(pre.length).split('/')[0]))]; return l.length ? { dir: true, list: l } : null; };
  const LOC = new WeakMap(); // repositories outside of /Workspace: they live as long as the files of the session
  const isWs = p => /^\/Workspace(\/|$)/.test(p); const locs = l => { if (!LOC.has(l)) LOC.set(l, new Map()); return LOC.get(l); };
  // the state of the repository whose folder has this path
  const stateAt = (w, loc, p) => { if (isWs(p)) { const o = WF.at(w, p); return o && o.git && o.git.cli ? o.git : null; } return (loc && LOC.has(loc) && LOC.get(loc).get(p)) || null; };
  GW.dot = (w, p, loc) => { const i = p.search(/\/\.git(\/|$)/); if (i < 0) return null; const L = stateAt(w, loc, p.slice(0, i)); return L ? dot(L, p.slice(i + 6)) || { none: true } : null; };
  GW.isRoot = (w, p, loc) => !!stateAt(w, loc, p);
  // rm -rf .git makes an ordinary folder out of a Git folder; copies and moved folders keep their history
  GW.forget = (w, p, loc) => { if (isWs(p)) { const o = WF.at(w, p); if (o && o.git) { delete o.git; save(); } } else if (loc && LOC.has(loc)) [...LOC.get(loc).keys()].forEach(k => { if (k === p || k.startsWith(p + '/')) LOC.get(loc).delete(k); }); };
  GW.copied = (w, a, b, loc) => { const L = []; if (isWs(a)) { const o = WF.at(w, a); if (o && WF.isDir(o)) [o, ...OB.inside(w, o)].filter(x => x.git && x.git.cli).forEach(x => L.push([OB.path(w, x).slice(OB.path(w, o).length), x.git])); } else if (loc && LOC.has(loc)) LOC.get(loc).forEach((x, k) => { if (k === a || k.startsWith(a + '/')) L.push([k.slice(a.length), x]); }); L.forEach(([r, x]) => { const c = JSON.parse(JSON.stringify(x)); if (isWs(b)) { const o = WF.at(w, b + r); if (o && !of(w, o)) { o.git = { ...c, rid: DX.num(15), cli: 1 }; [...files(w, o).values()].filter(y => y.t === 'file' && WF.kindOf(y.n)).forEach(y => WF.turn(w, y)); same(w, WF.at(w, a + r), o); } } else if (loc) locs(loc).set(b + r, c); }); };
  // what nobody changed in the folder counts as unchanged in its copy too, for example an alert that is paused there
  const same = (w, x, y) => { if (!x || !y) return; const to = files(w, y); files(w, x).forEach((o, p) => { const c = to.get(p); if (o.t !== 'file' && c && c.t === o.t && o.gh && o.gh[1] === Q.blobId(own(w, o))) c.gh = [o.gh[0], Q.blobId(own(w, c))]; }); };

  /* ---------- the command git in %sh cells and in the web terminal ---------- */
  const locOf = s => locs(NB.loc(s.ses));
  const envOf = s => new Proxy({}, { get: (_, k) => typeof k === 'string' && s.ex.has(k) ? s.v[k] : undefined });
  // the files of a folder in the file system of the session
  const disk = (F, r) => { const all = () => { const L = []; const go = p => F.list(p).forEach(n => { const q = `${p}/${n}`; if (n === '.git') return; if (F.stat(q).dir) go(q); else L.push(q.slice(r.length + 1)); }); if (F.stat(r)) go(r); return L; };
    return { list: () => Object.fromEntries(all().map(p => [p, Q.blobId(F.read(`${r}/${p}`))])), read: p => F.read(`${r}/${p}`), write: (p, c) => { const l = `${r}/${p}`.split('/'); for (let i = 2; i < l.length; i++) { const d = l.slice(0, i).join('/'); if (!F.stat(d)) F.mkdir(d); } F.write(`${r}/${p}`, c); }, rm: p => { F.rm(`${r}/${p}`); let d = WF.up(`${r}/${p}`); while (d !== r && !F.list(d).length) { F.rmdir(d); d = WF.up(d); } }, fresh() {} }; };
  const say = (R, e) => { const u = R.url.replace(/\.git$/, ''); const m = e.why === 'missing' ? `remote: Repository not found.\nfatal: repository '${u}.git/' not found` : e.why === 'auth' ? (R.none ? `fatal: Authentication failed for '${u}.git/'` : `fatal: could not read Username for 'https://${GW.parse(R.url).host}': No such device or address`) : e.why ? `fatal: ${e.message}` : e.message; return Object.assign(new Error(m), { git: 128 }); };
  const shell = (w, s, io) => {
    const F = s.fs; const env = envOf(s); const conf = base0().conf; const me = DX.me(w); const glob = conf[me] = conf[me] || {}; const lend = L => ({ p: L.p, cred: env.DB_GIT_CREDENTIAL_NAME || L.cred, url: L.url });
    const wrap = (L, W) => ({ db: DB.get(L.db), L, R: remOf(L), work: W, now: () => { const m = /^@?(\d+)/.exec(env.GIT_COMMITTER_DATE || ''); return m ? Number(m[1]) * 1000 : Date.now(); }, user: GW.user(w, lend(L)), env });
    const X = {
      tty: !!io.tty, glob, saveGlob: save, read: p => F.read(H.path(s, p)), path: p => H.path(s, p), stat: p => F.stat(p), list: p => F.list(p).filter(n => n !== '.git'), cd: p => { X.cwd = H.path(s, p); },
      // the folder with .git: the one of the shell, or one above it
      place: d => { if (isWs(d)) { const o = WF.at(w, d); const f = o && of(w, o); return f && f.git.cli ? { root: OB.path(w, f), f } : null; } const R = locOf(s); for (let p = d; ; p = WF.up(p)) { if (R.has(p)) return { root: p, L: R.get(p) }; if (p === '/') return null; } },
      find: () => { const d = X.cwd || s.cwd; const x = X.place(d); if (!x) return null; X.root = x.root; X.rel = d.slice(x.root.length + 1); if (!X.now || X.now.root !== x.root) { const L = x.f ? x.f.git : x.L; X.now = { root: x.root, G: Object.assign(wrap(L, x.f ? work(w, x.f, DB.get(L.db)) : disk(F, x.root)), { f: x.f }) }; } return X.now.G; },
      net: (G, how) => { try { enter(w, G.R, how, lend(G.L)); } catch (e) { throw say(G.R, e); } },
      init: (to, b) => { const x = X.place(to); if (x && x.root === to) return true; if (!F.stat(to)) F.mkdir(to); if (isWs(to)) { const f = WF.at(w, to); if (f.sys || f.home || f.role) throw Object.assign(new Error(`fatal: cannot mkdir ${to}/.git: Permission denied`), { git: 128 }); GW.init(w, f, b); } else { const id = `t${DX.num(12)}`; DB.set(id, { blob: {}, com: {} }); locOf(s).set(to, { head: b, heads: {}, rem: {}, up: {}, tags: {}, log: [], url: '', p: '', db: id }); } return false; },
      clone: async (u, to, o) => {
        const a = GW.parse(u); if (!a) throw Object.assign(new Error(`fatal: repository '${u}' does not exist`), { git: 128 }); const p = GW.provider(u); const c = p ? { p } : {}; let R; try { R = await reach(w, u, 'read', { ...c, cred: env.DB_GIT_CREDENTIAL_NAME }); if (o.branch) await GW.near(R, o.branch); } catch (e) { throw say(rems()[a.key] || none(a.url), e); }
        if (o.branch && !R.heads[o.branch]) return { G: { R } }; const cone0 = o.sparse ? [] : undefined; let L;
        if (isWs(to)) { const d = WF.at(w, WF.up(to)); if (!d || !WF.isDir(d)) throw Object.assign(new Error(`fatal: could not create leading directories of '${to}'`), { git: 128 }); if (of(w, d)) throw Object.assign(new Error(`fatal: could not create work tree dir '${WF.base(to)}': a Git folder cannot be inside another one`), { git: 128 }); if (d.id === '0' || d.role === 'users' || OB.lvl(w, d) < 4) throw Object.assign(new Error(`fatal: could not create work tree dir '${WF.base(to)}': Permission denied`), { git: 128 }); const old = WF.at(w, to); if (old) OB.kill(w, old); const f = await GW.clone(w, { url: u, p: R.p, n: WF.base(to), to: d, branch: o.branch, cone: cone0, cli: true, free: true }); L = f.git; return { G: wrap(L, work(w, f, DB.get(L.db))) }; }
        if (!F.stat(to)) F.mkdir(to); L = { ...Q.clone(R, { branch: o.branch, cone: cone0, at: Date.now() }), url: u, p: R.p, db: R.id }; const G = wrap(L, disk(F, to)); Q.apply(G, {}, Q.treeAt(G, Q.tip(G))); locOf(s).set(to, L); return { G }; },
      seturl: (G, u) => { G.L.url = u; G.L.p = GW.provider(u) || G.L.p; G.R = remOf(G.L); if (G.R.id && DB.has(G.R.id)) mix(G.L.db, G.R.id); }, cone: (G, P) => cone(G, P),
      save: G => { G.work.fresh(); [G.L.db, G.R.id].forEach(keep); GW.moved(G.R); save(); },
    };
    return X;
  };
  DX.shx.git = async (a, io0, s) => {
    const w = s.w; const i = a.indexOf('-C'); const c = a.filter((x, j) => x[0] !== '-' && (i < 0 || j !== i + 1))[0];
    // the web terminal: long answers go through less, and a message without -m is written in an editor
    let long = ''; const tty = io0.tty && /^(log|diff|show|blame|reflog|shortlog|branch|tag|stash|grep|config|whatchanged)$/.test(c) && !a.includes('--no-pager') && (s.v.GIT_PAGER ?? s.v.PAGER ?? 'less') !== 'cat' ? io0.tty : null; const io = tty ? { ...io0, out: t => { long += H.text(t); } } : io0; const X = shell(w, s, io);
    if (io.tty) X.edit = async t => { let v = t; const k = String(s.v.GIT_EDITOR || (X.glob || {})['core.editor'] || s.v.VISUAL || s.v.EDITOR || 'nano'); const n = /rebase/.test(c) ? '.git/rebase-merge/git-rebase-todo' : '.git/COMMIT_EDITMSG'; await DX.ttyEdit(/vi/.test(k) ? 'vim' : /emacs/.test(k) ? 'emacs' : 'nano', io.tty, { name: n, text: t, full: z => z, save: y => { v = y; return ''; } }); return v; };
    if (!s.fs.stat(s.cwd)) { io.err('fatal: Unable to read current working directory: No such file or directory\n'); return 128; }
    const x = c === 'clone' || c === 'init' ? null : X.place(i >= 0 && a[i + 1] ? H.path(s, a[i + 1]) : s.cwd); const L = x && (x.f ? x.f.git : x.L);
    if (L) { if (x.f) await ready(w, x.f); else await load(L.db); const R = remOf(L); if (R.id && !DB.has(R.id)) await load(R.id); const mine = R.ext && a.find(y => (R.far || {})[y.replace(/^origin\//, '')]); try { if (R.ext && /^(fetch|pull|ls-remote)$/.test(c)) await GW.sync(R, L.cone); if (mine) { await GW.near(R, mine.replace(/^origin\//, ''), L.cone); L.rem[mine.replace(/^origin\//, '')] = R.heads[mine.replace(/^origin\//, '')]; } } catch (e) { io.err(`fatal: unable to access '${R.url}/': ${e.message}\n`); return 128; } }
    const code = c === 'clone' ? await DXGITC.run(a, io, X) : await new Promise((ok, bad) => { let p; saveOnce(() => { p = DXGITC.run(a, io, X); }); p.then(ok, bad); }); render(); if (long) await DX.less(tty, long, '', { quit: true }); return code; };
})();
