/* Workspace files of SAP Databricks, and the file system that Python, Spark, %fs and %sh see: /Workspace (folders, files and notebooks) and /Volumes.
   A file is an object { t: 'file', n, size }. Its content is in the browser store under f:ws/<id>, as text or as bytes.
   DX.fsx(w) works with plain paths and throws errors with .no (ENOENT, EACCES ...); content that is not in memory asks for itself with .need. */
'use strict';
(() => {
  const OB = DX.ob; const enc = new TextEncoder(); const WF = DX.wf = {};
  const key = o => 'ws/' + o.id; const sizeOf = c => typeof c === 'string' ? enc.encode(c).length : c.length;
  // text stays text; everything else is kept as bytes
  WF.text = c => { if (typeof c === 'string') return c; try { const t = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(c); return t.includes('\0') ? null : t; } catch (e) { return null; } };
  WF.bytes = c => typeof c === 'string' ? enc.encode(c) : c;
  // the text of a sample file (o.sam) comes from the program until somebody changes the file
  WF.sam = {}; const sam = o => o.sam && !o.rev ? WF.sam[o.sam] : undefined;
  WF.now = o => sam(o) ?? DX.store.get('f:' + key(o)); WF.load = async o => { if (sam(o) !== undefined) return sam(o); const c = await DX.store.load('f:' + key(o)); return c === undefined ? '' : c; };
  WF.read = o => { const c = WF.now(o); if (c === undefined) throw Object.assign(new Error('file'), { need: 'file:' + key(o) }); return c; };
  WF.put = (w, o, c) => { const t = WF.text(c); const v = t === null ? c : t; DX.store.put('f:' + key(o), v); o.size = sizeOf(v); o.rev = (o.rev || 0) + 1; OB.touch(w, o); };
  WF.make = (w, p, n, c = '') => { const o = OB.mk(w, 'file', { p, n, size: 0 }); WF.put(w, o, c); return o; };

  /* ---------- names in the file system: a notebook has the ending of its format ---------- */
  const END = { python: '.py', sql: '.sql' }; const full = WF.full = o => o.t === 'notebook' ? o.n + (o.fmt === 'source' ? END[o.lang] : '.ipynb') : o.n + ((OB.kinds[o.t].fs || {}).ext || '');
  const isDir = WF.isDir = o => o.t === 'folder' || !!OB.kinds[o.t].dir; // queries and alerts are files only inside a Git folder
  WF.git = (w, o) => OB.trail(w, o).find(f => f.git) || null; const inFs = WF.inFs = (w, o) => isDir(o) || o.t === 'file' || o.t === 'notebook' || !!(OB.kinds[o.t].fs && WF.git(w, o));
  const kids = WF.kids = (w, f) => Object.values(OB.all(w)).filter(o => o.p === f.id && !o.del && OB.kinds[o.t] && inFs(w, o) && OB.see(w, o)).sort((a, b) => full(a) < full(b) ? -1 : 1);
  const parts = p => p.replace(/^\/Workspace(?=\/|$)/, '').split('/').filter(Boolean);
  // an object by its path. The full name counts first, then the name of a notebook without its ending
  // the workspace in the dialog that chooses files
  DX.places.push({ root: '/Workspace', l: 'Workspace', icon: 'folder', ls(w, path) { const o = WF.at(w, path); if (!o || !isDir(o)) return []; return kids(w, o).filter(x => OB.see(w, x) && (isDir(x) || x.t === 'file')).map(x => ({ n: full(x), p: `${path}/${full(x)}`, dir: isDir(x), icon: isDir(x) ? 'folder' : WF.icon(x.n), size: isDir(x) ? undefined : x.size })).sort((a, b) => (b.dir ? 1 : 0) - (a.dir ? 1 : 0) || a.n.localeCompare(b.n)); } });
  WF.at = (w, path) => { let o = OB.get(w, '0'); for (const n of parts(path)) { const L = isDir(o) ? kids(w, o) : []; o = L.find(x => full(x) === n) || L.find(x => x.t === 'notebook' && x.n === n); if (!o) return null; } return o; };
  // what is a notebook: the ending .ipynb, or the mark in the first line of a script
  WF.isNb = (n, c) => (/\.ipynb$/i.test(n) && !/\.dbquery\.ipynb$/i.test(n)) || (/\.(py|sql)$/i.test(n) && /^(#|--)\s*Databricks notebook source/.test(WF.text(c) || ''));

  /* ---------- plain paths ---------- */
  const E = (c, why) => Object.assign(new Error(c), { no: c, why });
  WF.norm = (p, cwd = '/') => { const s = String(p).replace(/^(dbfs|file):/, ''); const l = []; (s[0] === '/' ? s : `${cwd}/${s}`).split('/').forEach(x => { if (!x || x === '.') return; if (x === '..') l.pop(); else l.push(x); }); return '/' + l.join('/'); };
  const up = p => p.slice(0, p.lastIndexOf('/')) || '/'; const base = p => p.slice(p.lastIndexOf('/') + 1); WF.up = up; WF.base = base;
  const isVol = p => /^\/Volumes(\/|$)/i.test(p); const isWs = p => /^\/Workspace(\/|$)/.test(p); WF.known = p => isVol(p) || isWs(p);
  /* ---------- files of the machine that runs the notebook: /tmp, the home folder … They are there while the session runs ---------- */
  const OS = 'PRETTY_NAME="Ubuntu 24.04.3 LTS"\nNAME="Ubuntu"\nVERSION_ID="24.04"\nVERSION="24.04.3 LTS (Noble Numbat)"\nVERSION_CODENAME=noble\nID=ubuntu\nID_LIKE=debian\n';
  DX.drv = () => {
    const t0 = Date.now(); const M = new Map(); const OPEN = /^\/(tmp|local_disk0\/tmp|home\/spark)(\/|$)/;
    ['/', '/bin', '/databricks', '/databricks/python3', '/databricks/python3/bin', '/dev', '/etc', '/home', '/home/spark', '/lib', '/local_disk0', '/local_disk0/tmp', '/opt', '/proc', '/root', '/tmp', '/usr', '/usr/bin', '/usr/local', '/var', '/var/log'].forEach(p => M.set(p, { dir: true, at: t0 })); const own = (p, c) => M.set(p, { c, at: t0 }); own('/etc/os-release', OS); own('/etc/hostname', 'serverless\n'); own('/etc/lsb-release', 'DISTRIB_ID=Ubuntu\nDISTRIB_RELEASE=24.04\nDISTRIB_CODENAME=noble\nDISTRIB_DESCRIPTION="Ubuntu 24.04.3 LTS"\n'); own('/proc/cpuinfo', [0, 1, 2, 3].map(i => `processor\t: ${i}\nvendor_id\t: GenuineIntel\nmodel name\t: Intel(R) Xeon(R) Platinum 8375C CPU @ 2.90GHz\ncpu cores\t: 2\n`).join('\n')); own('/proc/meminfo', 'MemTotal:       16106127 kB\nMemFree:         9437184 kB\nMemAvailable:   12582912 kB\nSwapTotal:             0 kB\n'); own('/home/spark/.bashrc', '# ~/.bashrc\nexport PATH=/databricks/python3/bin:$PATH\n');
    const get = p => { const x = M.get(p); if (!x) throw E('ENOENT'); return x; }; const dir = p => { const x = get(p); if (!x.dir) throw E('ENOTDIR'); return x; }; const below = p => [...M.keys()].filter(k => k !== p && k.startsWith(p === '/' ? '/' : p + '/'));
    // open: where this user may write. The web terminal works as root, which may write everywhere
    const face = open => { const may = p => { if (!open.test(p)) throw E('EACCES'); }; return {
      stat: p => { const x = M.get(p); return x ? x.dir ? { dir: true, at: x.at } : { size: sizeOf(x.c), at: x.at } : null; }, list: p => { dir(p); return below(p).map(k => k.slice(p === '/' ? 1 : p.length + 1)).filter(n => !n.includes('/')); }, read: p => { const x = get(p); if (x.dir) throw E('EISDIR'); return x.c; },
      write: (p, c) => { const d = dir(up(p)); const x = M.get(p); if (x && x.dir) throw E('EISDIR'); may(p); if (!x) d.at = Date.now(); M.set(p, { c, at: Date.now() }); }, mkdir: p => { if (M.has(p)) throw E('EEXIST'); const d = dir(up(p)); may(p); d.at = Date.now(); M.set(p, { dir: true, at: Date.now() }); }, rm: p => { if (get(p).dir) throw E('EISDIR'); may(p); M.delete(p); dir(up(p)).at = Date.now(); }, rmdir: (p, deep) => { dir(p); const l = below(p); if (l.length && !deep) throw E('ENOTEMPTY'); if (!open.test(up(p))) throw E('EACCES'); l.forEach(k => M.delete(k)); M.delete(p); dir(up(p)).at = Date.now(); },
    }; };
    return { ...face(OPEN), root: face(/^\//) };
  };
  // loc: the files of the machine, or nothing for the files that all users share
  DX.fsx = (w, loc, root) => {
    const T = shared(w); if (!loc) return T; const L = root ? loc.root : loc; const X = {}; const G = () => DX.git; const dot = p => G() ? G().dot(w, p, loc) : null; ['stat', 'read', 'write', 'mkdir', 'rm', 'rmdir'].forEach(k => { X[k] = (p, y) => { if (WF.known(p)) return T[k](p, y); const d = dot(p); if (d) return inGit(d, k, p, () => G().forget(w, up(p), loc)); const r = L[k](p, y); if (k === 'rmdir' && G()) G().forget(w, p, loc); return r; }; }); X.list = p => { if (p === '/') return [...loc.list('/'), 'Volumes', 'Workspace']; if (WF.known(p)) return T.list(p); const d = dot(p); return d ? inGit(d, 'list', p) : [...loc.list(p), ...(G() && G().isRoot(w, p, loc) ? ['.git'] : [])]; };
    X.copy = (a, b, deep) => copier(X, w)(a, b, deep, loc); X.mv = (a, b) => { if (WF.known(a) && WF.known(b)) { T.mv(a, b); return; } const s = X.stat(a); if (!s) throw E('ENOENT'); const t = X.stat(b); if (t && t.dir && !s.dir) throw E('EISDIR'); if (s.dir) { X.copy(a, b, true, loc); X.rmdir(a, true); } else { X.write(b, X.read(a)); X.rm(a); } }; return X;
  };
  // .git can only be read. Deleting it as a whole ends the connection to Git
  const inGit = (d, k, p, gone) => { if (k === 'stat') return d.none ? null : d.dir ? { dir: true, at: Date.now() } : { size: d.text.length, at: Date.now() }; if (d.none && k !== 'write' && k !== 'mkdir') throw E('ENOENT'); if (k === 'list') { if (!d.dir) throw E('ENOTDIR'); return d.list; } if (k === 'read') { if (d.dir) throw E('EISDIR'); return d.text; } if (k === 'rmdir' && base(p) === '.git') { gone(); return undefined; } throw E('EACCES'); };
  // a file or a folder with everything in it. Content that is missing is loaded first, so that nothing is written twice
  const copier = (T, w) => (a, b, deep, loc) => { const s = T.stat(a); if (!s) throw E('ENOENT'); if (s.dir && !deep) throw E('EISDIR'); const L = []; const walk = (x, y) => { const z = T.stat(x); if (z.dir) { L.push([y]); T.list(x).forEach(n => { if (n !== '.git') walk(`${x}/${n}`, `${y}/${n}`); }); } else L.push([y, T.read(x)]); }; walk(a, b); L.forEach(([y, c]) => { if (c === undefined) { if (!T.stat(y)) T.mkdir(y); } else T.write(y, c); }); if (s.dir && DX.git) DX.git.copied(w, a, b, loc); };
  const shared = w => {
    const uc = DX.uc(w); const F = uc.files;
    const vol = f => { try { return f(); } catch (e) { if (!e || !e.sql) throw e; throw E(/NOT_FOUND|DBFS_DISABLED/.test(e.cls) ? 'ENOENT' : e.cls === 'DIRECTORY_NOT_EMPTY' ? 'ENOTEMPTY' : 'EACCES', e); } };
    const at = p => { const o = WF.at(w, p); if (!o) throw E('ENOENT'); return o; }; const may = (o, l) => { if (OB.lvl(w, o) < l) throw E('EACCES'); };
    const dot = p => DX.git && isWs(p) ? DX.git.dot(w, p) : null;
    const T = {
      stat: p => {
        if (p === '/' || p === '/Volumes' || p === '/Workspace') return { dir: true, at: +new Date(w.at) };
        if (isVol(p)) { try { return vol(() => { const l = F.loc(p); if (l.up) { const c = uc.cat(l.up[0]); const s = c && l.up[1] ? uc.sch(c, l.up[1]) : c; return s ? { dir: true, at: s.at || Date.now() } : null; } const s = F.stat(p); return s && (s.dir ? { dir: true, at: Date.now() } : { size: s.size, at: s.at }); }); } catch (e) { if (e.no === 'ENOENT') return null; throw e; } }
        const g = dot(p); if (g) return inGit(g, 'stat', p); const o = isWs(p) ? WF.at(w, p) : null; if (!o) return null; return isDir(o) ? { dir: true, at: Math.max(+new Date(o.upd || w.at), ...kids(w, o).map(k => +new Date(k.upd || k.at))) } : { size: o.t === 'file' ? o.size : sizeOf(T.read(p)), at: +new Date(o.upd) };
      },
      list: p => { if (p === '/') return ['Volumes', 'Workspace']; if (isVol(p)) return vol(() => { const s = T.stat(p); if (!s) throw E('ENOENT'); if (!s.dir) throw E('ENOTDIR'); return F.list(p).map(x => x.name.replace(/\/$/, '')); }); const g = dot(p); if (g) return inGit(g, 'list', p); const o = at(p); if (!isDir(o)) throw E('ENOTDIR'); return [...kids(w, o).map(full), ...(o.git && o.git.cli ? ['.git'] : [])]; },
      read: p => { if (isVol(p)) return vol(() => { const l = F.loc(p); const f = !l.up && l.v.files[l.sub]; if (!f) throw E(T.stat(p) ? 'EISDIR' : 'ENOENT'); return F.bytesOf(f); }); const g = dot(p); if (g) return inGit(g, 'read', p); const o = at(p); if (isDir(o)) throw E('EISDIR'); return WF.content(w, o); },
      write: (p, c) => {
        if (isVol(p)) { vol(() => F.write(p, WF.text(c) === null ? c : WF.text(c), { over: true })); return; }
        if (dot(p)) throw E('EACCES'); const o = WF.at(w, p); if (o) { if (isDir(o)) throw E('EISDIR'); may(o, 3); if (o.t === 'file') { WF.put(w, o, c); WF.turn(w, o); } else if (o.t === 'notebook') DX.nbio.set(w, o, WF.text(c) || ''); else if (!OB.kinds[o.t].fs.set(w, o, WF.text(c) || '')) throw E('EINVAL'); return; }
        const f = WF.at(w, up(p)); if (!f) throw E('ENOENT'); if (!isDir(f)) throw E('ENOTDIR'); if (f.id === '0' || f.role === 'users') throw E('EACCES'); may(f, 3); WF.turn(w, WF.make(w, f.id, base(p), c));
      },
      mkdir: p => { if (T.stat(p)) throw E('EEXIST'); if (isVol(p)) { vol(() => F.mkdir(p)); return; } const f = WF.at(w, up(p)); if (!f) throw E('ENOENT'); if (f.id === '0' || f.role === 'users') throw E('EACCES'); may(f, 3); OB.mk(w, 'folder', { n: base(p), p: f.id }); },
      rm: p => { const s = T.stat(p); if (!s) throw E('ENOENT'); if (s.dir) throw E('EISDIR'); if (isVol(p)) { vol(() => F.rm(p)); return; } if (dot(p)) throw E('EACCES'); const o = at(p); may(o, 4); OB.kill(w, o); },
      rmdir: (p, deep) => { const s = T.stat(p); if (!s) throw E('ENOENT'); if (!s.dir) throw E('ENOTDIR'); if (isVol(p)) { vol(() => F.rm(p, null, !!deep)); return; } const g = dot(p); if (g) { may(at(up(p)), 4); inGit(g, 'rmdir', p, () => DX.git.forget(w, up(p))); return; } const o = at(p); if (o.sys || o.home || o.role) throw E('EACCES'); may(o, 4); if (!deep && kids(w, o).length) throw E('ENOTEMPTY'); OB.kill(w, o); },
      mv: (a, b) => {
        const s = T.stat(a); if (!s) throw E('ENOENT'); const t = T.stat(b); if (t && t.dir && !s.dir) throw E('EISDIR');
        if (isVol(a) && isVol(b)) { if (t && !t.dir) vol(() => F.rm(b)); vol(() => F.copy(a, b, null, true)); return; }
        if (isWs(a) && isWs(b)) { const o = at(a); const f = WF.at(w, up(b)); if (!f) throw E('ENOENT'); if (o.sys || o.home || o.role || f.id === '0' || f.role === 'users') throw E('EACCES'); may(o, 4); may(f, 3); if (t) OB.kill(w, at(b)); o.p = f.id; o.n = WF.plain(o, base(b)); OB.touch(w, o); if (o.t === 'file') WF.turn(w, o); return; }
        if (s.dir) T.copy(a, b, true); else T.write(b, T.read(a)); if (s.dir) T.rmdir(a, true); else T.rm(a);
      },
    };
    T.copy = copier(T, w); return T;
  };
  // what a file holds: the text or the bytes of a file, the text form of a notebook, a query or an alert
  WF.content = (w, o) => o.t === 'file' ? WF.read(o) : o.t === 'notebook' ? DX.nbio.text(w, o) : OB.kinds[o.t].fs.read(w, o);
  // the name of an object that has this name as a file
  WF.plain = (o, n) => { const e = o.t === 'notebook' ? /\.(ipynb|py|sql)$/i : null; const x = (OB.kinds[o.t].fs || {}).ext; return e ? n.replace(e, '') : x && n.toLowerCase().endsWith(x) ? n.slice(0, -x.length) : n; };
  WF.kindOf = n => Object.keys(OB.kinds).find(k => OB.kinds[k].fs && n.toLowerCase().endsWith(OB.kinds[k].fs.ext)) || '';
  // a file that gets the look of a notebook becomes one, and in a Git folder also a query or an alert
  WF.turn = (w, o) => { const q = WF.kindOf(o.n); if (q && WF.git(w, o)) { const x = OB.kinds[q].fs.make(w, { p: o.p, n: o.n.slice(0, -OB.kinds[q].fs.ext.length), text: WF.text(WF.now(o) || '') || '' }); if (x) { OB.kill(w, o); return x; } } if (!DX.nbio || !WF.isNb(o.n, WF.now(o) || '')) return o; const t = WF.text(WF.now(o) || ''); const n = DX.nbio.make(w, { p: o.p, n: o.n, text: t, own: o.own, was: o }); return n || o; };

  /* ---------- Spark reads files of the workspace: file:/Workspace/... ---------- */
  // the workspace as a volume that can only be read
  WF.vol = (w, path) => { const files = {}; const dirs = {}; const walk = (f, pre) => kids(w, f).forEach(o => { const n = pre + full(o); if (isDir(o)) { dirs[n] = +new Date(o.upd); walk(o, n + '/'); } else if (o.t === 'file') files[n] = { k: key(o), size: o.size, at: +new Date(o.upd), by: o.own }; }); walk(OB.get(w, '0'), ''); return { v: { type: 'WORKSPACE', files, dirs, ws: true, at: +new Date(w.at) }, p: null, sub: parts(path).join('/'), root: '/Workspace' }; };

  /* ---------- dbutils.fs and %fs ---------- */
  DX.dbfs = (w, loc) => {
    const X = DX.fsx(w, loc); const F = DX.uc(w).files; const fail = (c, m, s) => DXL.fail(c, m, null, s); const far = p => /^(s3[an]?|gs|abfss|r2):\/\//i.test(p);
    const TXT = { ENOENT: ['PATH_NOT_FOUND', p => `No such file or directory: ${p}`], EACCES: ['PERMISSION_DENIED', p => `Permission denied: ${p}`], EEXIST: ['RESOURCE_ALREADY_EXISTS', p => `The path already exists: ${p}`], ENOTEMPTY: ['DIRECTORY_NOT_EMPTY', p => `Cannot delete ${p}: the directory is not empty. Set recurse to true to delete it with its content.`], EISDIR: ['PATH_IS_DIRECTORY', p => `${p} is a directory.`], ENOTDIR: ['NOT_A_DIRECTORY', p => `${p} is not a directory.`] };
    const go = (p, f) => { try { return f(); } catch (e) { if (!e || !e.no) throw e; if (e.why) throw e.why; const [c, t] = TXT[e.no]; return fail(c, t(p), '22023'); } };
    // a path of the workspace or of a volume; all others belong to the DBFS root, which SAP Databricks does not have
    const P = p => { const s = String(p).trim(); if (!s) fail('INVALID_PARAMETER_VALUE', 'The path is empty.', '22023'); const n = WF.norm(s); if (!/^(dbfs:|file:)?\//.test(s)) fail('INVALID_PARAMETER_VALUE', `Path must be absolute: ${s}`, '22023'); if (loc && /^file:/.test(s) && !WF.known(n)) return n; if (n !== '/' && !WF.known(n)) F.loc(s); if (n === '/') fail('DBFS_DISABLED', 'Public DBFS root is disabled. Access is denied on path: /', '56038'); return n; };
    const pre = (p, n) => /^file:/.test(p) || (isWs(n) && !/^dbfs:/.test(p)) ? 'file:' : 'dbfs:'; const one = (p, n, s) => ({ path: `${pre(p, n)}${n}${s.dir ? '/' : ''}`, name: base(n) + (s.dir ? '/' : ''), size: s.dir ? 0 : s.size, at: Math.round(s.at || 0) });
    const D = {
      ls: p => { if (far(p)) return F.list(p).map(x => ({ path: x.full || x.path, name: x.name + (x.dir && !/\/$/.test(x.name) ? '/' : ''), size: x.size || 0, at: x.at })); const n = P(p); return go(p, () => { const s = X.stat(n); if (!s) throw E('ENOENT'); return s.dir ? X.list(n).map(x => { const y = `${n}/${x}`; return one(p, y, X.stat(y) || { dir: true, at: 0 }); }) : [one(p, n, s)]; }); },
      cp: (a, b, deep) => { const t = P(b); if (far(a)) { const l = F.loc(a); const f = l.v.files[l.sub]; if (!f) fail('PATH_NOT_FOUND', `No such file or directory: ${a}`, '42K03'); const c = F.bytesOf(f); return go(b, () => { const s = X.stat(t); X.write(s && s.dir ? `${t}/${base(a)}` : t, c); return true; }); } const n = P(a); return go(a, () => { const s = X.stat(n); if (!s) throw E('ENOENT'); if (s.dir && !deep) fail('PATH_IS_DIRECTORY', `Cannot copy the directory ${a} unless recurse is set to true.`, '22023'); const z = X.stat(t); X.copy(n, z && z.dir && !s.dir ? `${t}/${base(n)}` : t, deep); return true; }); },
      mv: (a, b, deep) => { const n = P(a); const t = P(b); return go(a, () => { const s = X.stat(n); if (!s) throw E('ENOENT'); if (s.dir && !deep) fail('PATH_IS_DIRECTORY', `Cannot move the directory ${a} unless recurse is set to true.`, '22023'); const z = X.stat(t); X.mv(n, z && z.dir && !s.dir ? `${t}/${base(n)}` : t); return true; }); },
      rm: (p, deep) => { const n = P(p); return go(p, () => { const s = X.stat(n); if (!s) return false; if (s.dir) X.rmdir(n, deep); else X.rm(n); return true; }); },
      mkdirs: p => { const n = P(p); return go(p, () => { const l = n.split('/').slice(1); l.forEach((_, i) => { const y = '/' + l.slice(0, i + 1).join('/'); const s = X.stat(y); if (!s) X.mkdir(y); else if (!s.dir) throw E('ENOTDIR'); }); return true; }); },
      put: (p, text, over) => { const n = P(p); return go(p, () => { const s = X.stat(n); if (s && s.dir) throw E('EISDIR'); if (s && !over) fail('RESOURCE_ALREADY_EXISTS', `The file ${p} already exists. Set overwrite to true to replace it.`, '42710'); D.mkdirs(up(n)); X.write(n, text); return true; }); },
      head: (p, max) => { let c; if (far(p)) { const l = F.loc(p); const f = l.v.files[l.sub]; if (!f) fail('PATH_NOT_FOUND', `No such file or directory: ${p}`, '42K03'); c = F.bytesOf(f); } else { const n = P(p); c = WF.bytes(go(p, () => X.read(n))); } return { v: new TextDecoder().decode(c.subarray(0, max)), cut: c.length > max }; },
    };
    return D;
  };

  /* ---------- the kind of object ---------- */
  const KIND = [[/\.(py|r|scala|java|js|ts|sh|sql|toml|ini|cfg|conf)$/i, 'file-code'], [/\.(png|jpe?g|gif|svg|webp|bmp)$/i, 'file-image'], [/\.(csv|tsv|xlsx?|parquet)$/i, 'table-2'], [/\.(json|ndjson|jsonl|ya?ml|xml)$/i, 'file-json'], [/\.(md|txt|log|rst)$/i, 'file-text']];
  WF.icon = n => { const k = KIND.find(x => x[0].test(n)); return k && DX.hasIcon(k[1]) ? k[1] : 'file'; };
  OB.kind('file', { l: 'File', pl: 'Files', icon: 'file', iconOf: o => WF.icon(o.n), page: 'editor', route: o => 'editor/' + o.id, size: o => o.size || 0, body: o => { const c = WF.now(o); return typeof c === 'string' ? c.slice(0, 20000) : ''; }, own: o => ({ size: o.size, tags: o.tags || [] }),
    cloned: (w, o, c) => { WF.load(o).then(x => { DX.store.put('f:' + key(c), x); }); }, gone: (w, o) => { ['f:' + key(o), `nb:f${o.id}/main`, `nbv:f${o.id}`].forEach(DX.store.del); },
    down: o => [{ l: 'File', fn: () => { WF.load(o).then(c => DX.download(o.n, c, 'application/octet-stream')); } }] });
})();
