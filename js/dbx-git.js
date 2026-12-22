/* Git for SAP Databricks, the part without texts and without the page: objects with real SHA-1 names, differences between texts and trees,
   three-way merges, and what branches, commits, merges, rebases, pushes and pulls do. The Git dialog (js/dbx-gitui.js) and the git command
   (js/dbx-gitc.js) stand on it.
   db = { blob: { hash: text or bytes }, com: { hash: commit } }: all objects of a remote repository and of the folders that were cloned from it.
   commit = { p: [parents], t: { path: blob }, an, ae, at (author: name, mail, ms), cn, ce, ct (committer), m }
   L = one clone: { head (branch) or det (commit), heads, rem (branches of origin), up (branch: branch of origin), tags, idx (index where it differs
       from the last commit, 0 = deleted), st (stash), op (a merge or rebase that stopped), log (where HEAD was), cfg, cone (sparse checkout) }
   R = the remote: { url, def (default branch), heads, tags, prot (protected branches) }
   G = { db, L, R, work, now(), user { n, e } }; work = the files of the person: { list() -> { path: hash }, read(path), write(path, content), rm(path) } */
'use strict';
const DXGIT = (() => {
  const enc = new TextEncoder(); const dec = new TextDecoder(); const bytes = c => typeof c === 'string' ? enc.encode(c) : c;
  const text = c => { if (typeof c === 'string') return c.includes('\0') ? null : c; try { const t = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(c); return t.includes('\0') ? null : t; } catch (e) { return null; } };
  // errors that the git command prints: fatal (128) or error (1)
  const die = (m, c = 128) => { throw Object.assign(new Error(m), { git: c }); };

  /* ---------- objects ---------- */
  const sha1 = b => {
    const n = b.length; const L = ((n + 8 >> 6) + 1) * 16; const W = new Uint32Array(L); for (let i = 0; i < n; i++) W[i >> 2] |= b[i] << (24 - (i & 3) * 8); W[n >> 2] |= 0x80 << (24 - (n & 3) * 8); W[L - 2] = Math.floor(n / 0x20000000); W[L - 1] = n << 3;
    let a0 = 0x67452301; let b0 = 0xefcdab89 | 0; let c0 = 0x98badcfe | 0; let d0 = 0x10325476; let e0 = 0xc3d2e1f0 | 0; const w = new Int32Array(80);
    for (let i = 0; i < L; i += 16) { let a = a0; let b1 = b0; let c = c0; let d = d0; let e = e0; for (let j = 0; j < 80; j++) { if (j < 16) w[j] = W[i + j]; else { const x = w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16]; w[j] = x << 1 | x >>> 31; } const f = j < 20 ? (b1 & c | ~b1 & d) + 0x5a827999 : j < 40 ? (b1 ^ c ^ d) + 0x6ed9eba1 : j < 60 ? (b1 & c | b1 & d | c & d) - 0x70e44324 : (b1 ^ c ^ d) - 0x359d3e2a; const t = (a << 5 | a >>> 27) + f + e + w[j] | 0; e = d; d = c; c = b1 << 30 | b1 >>> 2; b1 = a; a = t; } a0 = a0 + a | 0; b0 = b0 + b1 | 0; c0 = c0 + c | 0; d0 = d0 + d | 0; e0 = e0 + e | 0; }
    return [a0, b0, c0, d0, e0].map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  };
  const join = L => { const r = new Uint8Array(L.reduce((n, x) => n + x.length, 0)); let i = 0; L.forEach(x => { r.set(x, i); i += x.length; }); return r; };
  const id = (kind, b) => sha1(join([enc.encode(`${kind} ${b.length}\0`), b])); const blobId = c => id('blob', bytes(c)); const raw = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16)); const less = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  // a flat { path: hash } as nested trees
  const nest = t => { const r = {}; Object.keys(t).forEach(p => { const l = p.split('/'); let o = r; l.slice(0, -1).forEach(d => { o = o[d + '/'] = o[d + '/'] || {}; }); o[l[l.length - 1]] = t[p]; }); return r; };
  const treeOf = n => { const L = Object.keys(n).sort(less).map(k => { const d = typeof n[k] !== 'string'; return { n: d ? k.slice(0, -1) : k, d, h: d ? treeOf(n[k]).h : n[k] }; }); return { L, h: id('tree', join(L.flatMap(x => [enc.encode(`${x.d ? '40000' : '100644'} ${x.n}\0`), raw(x.h)]))) }; };
  const treeId = t => treeOf(nest(t)).h; const sec = ms => Math.floor(ms / 1000);
  const comText = c => `tree ${treeId(c.t)}\n${c.p.map(p => `parent ${p}\n`).join('')}author ${c.an} <${c.ae}> ${sec(c.at)} +0000\ncommitter ${c.cn} <${c.ce}> ${sec(c.ct)} +0000\n\n${c.m}${c.cut ? '' : '\n'}`;
  const put = (db, c) => { const h = blobId(c); if (!(h in db.blob)) { const t = text(c); db.blob[h] = t === null ? c : t; db.dirty = true; } return h; };
  const make = (db, c) => { const h = id('commit', enc.encode(comText(c))); if (!db.com[h]) { db.com[h] = c; db.dirty = true; } return h; };
  const com = (db, h) => db.com[h] || die(`bad object ${h}`); const blob = (db, h) => { if (!h) return ''; const c = db.blob[h]; if (c === undefined) throw Object.assign(new Error('blob ' + h), { lost: h }); return c; };

  /* ---------- history ---------- */
  // commits that can be reached, newest first. out: commits that hide themselves and what is behind them
  const hidden = (db, out) => { const s = new Set(); const q = [...out]; while (q.length) { const h = q.pop(); if (!h || s.has(h)) continue; s.add(h); q.push(...(db.com[h] ? db.com[h].p : [])); } return s; };
  const walk = (db, tips, out = [], o = {}) => { const no = hidden(db, out); const seen = new Set(); const Q = []; const add = h => { if (!h || no.has(h) || seen.has(h) || !db.com[h]) return; seen.add(h); const c = db.com[h]; let i = Q.length; while (i > 0 && Q[i - 1].ct < c.ct) i--; Q.splice(i, 0, { h, ct: c.ct }); }; tips.forEach(add); const R = []; while (Q.length) { const { h } = Q.shift(); R.push(h); (o.first ? db.com[h].p.slice(0, 1) : db.com[h].p).forEach(add); } return R; };
  const isIn = (db, a, h) => a === h || hidden(db, [h]).has(a); // is a in the history of h?
  const base = (db, a, b) => { if (!a || !b) return null; const A = hidden(db, [a]); const L = walk(db, [b]).filter(h => A.has(h)); return L.find(h => !L.some(y => y !== h && isIn(db, h, y))) || null; };

  /* ---------- lines ---------- */
  const NOEOL = '\u0001'; // the last line of a text without a line end is another line than the same one with a line end
  const split = t => { if (!t) return []; const l = t.split('\n'); if (l[l.length - 1] === '') l.pop(); else l[l.length - 1] += NOEOL; return l; };
  const unsplit = l => l.map(x => x.endsWith(NOEOL) ? x.slice(0, -1) : x + '\n').join('');
  // which lines of a are gone and which lines of b are new
  const marks = (a, b) => {
    const n = a.length; const m = b.length; const x = new Uint8Array(n + 1); const y = new Uint8Array(m + 1); let s = 0; while (s < n && s < m && a[s] === b[s]) s++; let e = 0; while (e < n - s && e < m - s && a[n - 1 - e] === b[m - 1 - e]) e++;
    const N = n - s - e; const M = m - s - e; if (!N || !M) { x.fill(1, s, s + N); y.fill(1, s, s + M); return [x, y]; }
    const max = N + M; const LIM = 2500; let V = new Int32Array(2 * Math.min(max, LIM) + 3); const o = Math.min(max, LIM) + 1; const T = [];
    for (let d = 0; d <= max; d++) {
      if (d > LIM) { x.fill(1, s, s + N); y.fill(1, s, s + M); return [x, y]; } T.push(V.slice(o - d - 1, o + d + 2)); let hit = false;
      for (let k = -d; k <= d; k += 2) { let i = k === -d || (k !== d && V[o + k - 1] < V[o + k + 1]) ? V[o + k + 1] : V[o + k - 1] + 1; let j = i - k; while (i < N && j < M && a[s + i] === b[s + j]) { i++; j++; } V[o + k] = i; if (i >= N && j >= M) { hit = true; break; } }
      if (hit) { let i = N; let j = M; for (let q = d; q > 0; q--) { const U = T[q]; const z = q + 1; const k = i - j; const down = k === -q || (k !== q && U[z + k - 1] < U[z + k + 1]); const pk = down ? k + 1 : k - 1; const pi = U[z + pk]; const pj = pi - pk; while (i > pi + (down ? 0 : 1) && j > pj + (down ? 1 : 0)) { i--; j--; } if (down) { y[s + pj] = 1; } else x[s + pi] = 1; i = pi; j = pj; } return [x, y]; }
    } return [x, y];
  };
  // moves a block of changed lines, where it can stand in several places, to the place where a person would expect it
  const indent = l => { let n = 0; for (let i = 0; i < l.length; i++) { const c = l[i]; if (c === ' ') n++; else if (c === '\t') n += 8 - n % 8; else if (c !== '\r' && c !== NOEOL) return Math.min(n, 200); } return -1; };
  const near = (l, at) => { const m = { eof: at >= l.length, ind: at >= l.length ? -1 : indent(l[at]), pb: 0, pi: -1, nb: 0, ni: -1 }; for (let i = at - 1; i >= 0; i--) { m.pi = indent(l[i]); if (m.pi !== -1) break; if (++m.pb === 20) { m.pi = 0; break; } } for (let i = at + 1; i < l.length; i++) { m.ni = indent(l[i]); if (m.ni !== -1) break; if (++m.nb === 20) { m.ni = 0; break; } } return m; };
  const rate = (m, s) => { if (m.pi === -1 && !m.pb) s.p += 1; if (m.eof) s.p += 21; const after = m.ind === -1 ? 1 + m.nb : 0; const all = m.pb + after; s.p += -30 * all + 6 * after; const i = m.ind !== -1 ? m.ind : m.ni; s.i += i; if (i === -1 || m.pi === -1 || i === m.pi) return; if (i > m.pi) s.p += all ? 10 : -4; else if (m.ni !== -1 && m.ni > i) s.p += all ? 17 : 24; else s.p += all ? 17 : 23; };
  const settle = (l, x, lo, y, low) => {
    const first = f => { const g = { s: 0, e: 0 }; while (f[g.e]) g.e++; return g; }; const next = (f, n, g) => { if (g.e === n) return false; g.s = g.e + 1; for (g.e = g.s; f[g.e]; g.e++); return true; }; const prev = (f, g) => { if (!g.s) return false; g.e = g.s - 1; for (g.s = g.e; f[g.s - 1]; g.s--); return true; };
    const down = g => { if (g.e < l.length && l[g.s] === l[g.e]) { x[g.s++] = 0; x[g.e++] = 1; while (x[g.e]) g.e++; return true; } return false; }; const up = g => { if (g.s > 0 && l[g.s - 1] === l[g.e - 1]) { x[--g.s] = 1; x[--g.e] = 0; while (x[g.s - 1]) g.s--; return true; } return false; };
    const g = first(x); const h = first(y);
    for (;;) {
      if (g.e !== g.s) {
        let size; let top; let fit; do { size = g.e - g.s; fit = -1; while (up(g)) prev(y, h); top = g.e; if (h.e > h.s) fit = g.e; for (;;) { if (!down(g)) break; next(y, lo.length, h); if (h.e > h.s) fit = g.e; } } while (size !== g.e - g.s);
        if (g.e === top) { /* there is only one place */ } else if (fit !== -1) { while (h.e === h.s) { up(g); prev(y, h); } } else if (!low) { let best = -1; let bs = null; for (let at = Math.max(top, g.e - size - 1, g.e - 100); at <= g.e; at++) { const s = { i: 0, p: 0 }; rate(near(l, at), s); rate(near(l, at - size), s); if (best === -1 || 60 * Math.sign(s.i - bs.i) + s.p - bs.p <= 0) { bs = s; best = at; } } while (g.e > best) { up(g); prev(y, h); } }
      }
      if (!next(x, l.length, g)) break; next(y, lo.length, h);
    }
  };
  // the changes from a to b: [{ a, an, b, bn }], places and numbers of lines. low: a block that fits in several places stands in the last one (for merges)
  const script = (a, b, low) => { const [x, y] = marks(a, b); settle(a, x, b, y, low); settle(b, y, a, x, low); const R = []; let i = 0; let j = 0; while (i < a.length || j < b.length) { if (x[i] || y[j]) { const c = { a: i, an: 0, b: j, bn: 0 }; while (x[i]) { i++; c.an++; } while (y[j]) { j++; c.bn++; } R.push(c); } else { i++; j++; } } return R; };
  // hunks with n lines around the changes: [{ a, an, b, bn, fn, l: [[' ', '-' or '+', text]] }]
  const hunks = (s, t, n = 3) => { const a = split(s); const b = split(t); const R = []; let h = null; let end = 0; const same = to => { while (end < to) { h.l.push([' ', a[end]]); end++; } };
    script(a, b).forEach(c => { if (h && c.a - end <= 2 * n) same(c.a); else { if (h) same(Math.min(a.length, end + n)); if (h) h.ae = end; const from = Math.max(0, c.a - n); h = { a: from, b: c.b - (c.a - from), l: [], fn: '' }; for (let i = from - 1; i >= 0; i--) if (/^[A-Za-z_$]/.test(a[i])) { h.fn = a[i].replace(NOEOL, '').slice(0, 80).replace(/\s+$/, ''); break; } R.push(h); end = from; same(c.a); } for (let i = 0; i < c.an; i++) h.l.push(['-', a[c.a + i]]); for (let i = 0; i < c.bn; i++) h.l.push(['+', b[c.b + i]]); end = c.a + c.an; }); if (h) same(Math.min(a.length, end + n));
    R.forEach(x => { x.an = x.l.filter(y => y[0] !== '+').length; x.bn = x.l.filter(y => y[0] !== '-').length; }); return R; };
  // both sides changed the text o: -> { t, n (number of conflicts) }
  const merge3 = (o, s, t, la = 'HEAD', lb = 'theirs') => {
    const O = split(o); const A = split(s); const B = split(t); const X = script(O, A, 1); const Y = script(O, B, 1); const M = []; let i = 0; let j = 0;
    const add = (k, a, an, b, bn) => { const m = M[M.length - 1]; if (m && (a <= m.a + m.an || b <= m.b + m.bn)) { if (k !== m.k) m.k = 0; m.an = a + an - m.a; m.bn = b + bn - m.b; } else M.push({ k, a, an, b, bn }); };
    while (i < X.length && j < Y.length) {
      const x = X[i]; const y = Y[j]; if (x.a + x.an < y.a) { add(1, x.b, x.bn, y.b - y.a + x.a, x.an); i++; continue; } if (y.a + y.an < x.a) { add(2, x.b - x.a + y.a, y.an, y.b, y.bn); j++; continue; }
      if (x.a !== y.a || x.an !== y.an || x.bn !== y.bn || A.slice(x.b, x.b + x.bn).join('\n') !== B.slice(y.b, y.b + y.bn).join('\n')) { const off = x.a - y.a; const ff = off + x.an - y.an; let a = x.b; let b = y.b; if (off > 0) a -= off; else b += off; let an = x.b + x.bn - a; let bn = y.b + y.bn - b; if (ff < 0) an -= ff; else bn += ff; add(0, a, an, b, bn); }
      const p = x.a + x.an; const q = y.a + y.an; if (p >= q) j++; if (q >= p) i++;
    }
    for (; i < X.length; i++) { const x = X[i]; add(1, x.b, x.bn, x.a + B.length - O.length, x.an); } for (; j < Y.length; j++) { const y = Y[j]; add(2, y.a + A.length - O.length, y.an, y.b, y.bn); }
    // a conflict shows only the lines that really differ; conflicts that are close to each other become one
    const F = M.flatMap(m => { if (m.k || !m.an || !m.bn) return [m]; const z = script(A.slice(m.a, m.a + m.an), B.slice(m.b, m.b + m.bn), 1); return z.length ? z.map(c => ({ k: 0, a: m.a + c.a, an: c.an, b: m.b + c.b, bn: c.bn })) : [{ ...m, k: 4 }]; });
    for (let q = 0; q < F.length - 1;) { const m = F[q]; const z = F[q + 1]; if (m.k || z.k || z.a - (m.a + m.an) > 3) { q++; continue; } m.an = z.a + z.an - m.a; m.bn = z.b + z.bn - m.b; F.splice(q + 1, 1); }
    const R = []; let at = 0; let n = 0; const eol = l => { if (l.length && l[l.length - 1].endsWith(NOEOL)) l[l.length - 1] = l[l.length - 1].slice(0, -1); return l; }; F.forEach(m => { R.push(...A.slice(at, m.a)); if (m.k === 0) { n++; R.push(`<<<<<<< ${la}`, ...eol(A.slice(m.a, m.a + m.an)), '=======', ...eol(B.slice(m.b, m.b + m.bn)), `>>>>>>> ${lb}`); } else if (m.k === 2) R.push(...B.slice(m.b, m.b + m.bn)); else R.push(...A.slice(m.a, m.a + m.an)); at = m.a + m.an; }); R.push(...A.slice(at)); return { t: unsplit(R), n };
  };

  /* ---------- trees ---------- */
  const ORD = (a, b) => less(a.p, b.p);
  // how much of the text a is still in b, from 0 to 100
  const alike = (a, b) => { const A = bytes(a); const B = bytes(b); const big = Math.max(A.length, B.length); if (!big) return 0; if (Math.min(A.length, B.length) * 2 < big) return 0; const bag = u => { const m = new Map(); let s = 0; for (let i = 0; i < u.length; i++) if (u[i] === 10 || i - s === 63 || i === u.length - 1) { const k = dec.decode(u.subarray(s, i + 1)); m.set(k, (m.get(k) || 0) + i + 1 - s); s = i + 1; } return m; }; const x = bag(A); const y = bag(B); let n = 0; x.forEach((v, k) => { n += Math.min(v, y.get(k) || 0); }); return Math.floor(Math.floor(n * 60000 / big) * 100 / 60000); };
  // from the tree a to b: [{ p, k: A, M, D or R, a, b (hashes), from, sim }]
  const diff = (db, a, b, o = {}) => {
    const L = []; Object.keys(a).forEach(p => { if (!(p in b)) L.push({ p, k: 'D', a: a[p] }); else if (a[p] !== b[p]) L.push({ p, k: 'M', a: a[p], b: b[p] }); }); Object.keys(b).forEach(p => { if (!(p in a)) L.push({ p, k: 'A', b: b[p] }); }); L.sort(ORD); if (o.plain) return L;
    const D = L.filter(x => x.k === 'D'); const N = L.filter(x => x.k === 'A'); if (!D.length || !N.length) return L; const pair = (d, n, sim) => { n.k = 'R'; n.from = d.p; n.a = d.a; n.sim = sim; d.k = ''; }; const name = p => p.split('/').pop();
    N.forEach(n => { const c = D.filter(d => d.k && d.a === n.b); const d = c.find(y => name(y.p) === name(n.p)) || c[0]; if (d) pair(d, n, 100); });
    const S = []; if (D.length * N.length < 4000) N.filter(n => n.k === 'A').forEach(n => D.filter(d => d.k).forEach(d => { const u = db.blob[d.a]; const v = db.blob[n.b]; if (u === undefined || v === undefined) return; const s = alike(u, v); if (s >= 50) S.push([s, name(d.p) === name(n.p) ? 1 : 0, d, n]); })); S.sort((x, y) => y[0] - x[0] || y[1] - x[1]).forEach(([s, , d, n]) => { if (d.k && n.k === 'A') pair(d, n, s); }); return L.filter(x => x.k);
  };
  // -> { t, bad: { path: { b, o, t, k } }, auto: [paths that were merged line by line], say: [the texts of git, path by path] }
  const mergeTrees = (db, b, o, t, la, lb) => {
    const R = {}; const bad = {}; const auto = []; const say = []; const mv = side => Object.fromEntries(diff(db, b, side).filter(x => x.k === 'R').map(x => [x.from, x.p])); const mo = mv(o); const mt = mv(t); const done = new Set();
    const one = (p, B, O, T) => {
      if (O === T) { if (O) R[p] = O; return; } if (B === O) { if (T) R[p] = T; return; } if (B === T) { if (O) R[p] = O; return; }
      if (O && T) { auto.push(p); const on = `Auto-merging ${p}`; const x = text(blob(db, B)); const y = text(blob(db, O)); const z = text(blob(db, T)); if (y === null || z === null || x === null) { bad[p] = { b: B, o: O, t: T, k: 'bin' }; R[p] = O; say.push(`warning: Cannot merge binary files: ${p} (${la} vs. ${lb})`, on, `CONFLICT (${B ? 'content' : 'add/add'}): Merge conflict in ${p}`); return; } say.push(on); const m = merge3(x, y, z, la, lb); R[p] = put(db, m.t); if (m.n) { bad[p] = { b: B, o: O, t: T, k: B ? 'both' : 'add' }; say.push(`CONFLICT (${B ? 'content' : 'add/add'}): Merge conflict in ${p}`); } return; }
      const del = O ? lb : la; const mod = O ? la : lb; R[p] = O || T; bad[p] = { b: B, o: O, t: T, k: O ? 'delThem' : 'delUs' }; say.push(`CONFLICT (modify/delete): ${p} deleted in ${del} and modified in ${mod}.  Version ${mod} of ${p} left in tree.`);
    };
    [...new Set([...Object.keys(b), ...Object.keys(o), ...Object.keys(t)])].sort(less).forEach(p => { if (done.has(p)) return; const to = mo[p] || mt[p]; if (to && !(mo[p] && mt[p] && mo[p] !== mt[p])) { done.add(to); one(to, b[p], o[mo[p] || p], t[mt[p] || p]); return; } if (Object.values(mo).includes(p) || Object.values(mt).includes(p)) return; one(p, b[p], o[p], t[p]); }); return { t: R, bad, auto, say };
  };

  /* ---------- the state of a clone ---------- */
  const tip = G => G.L.head ? G.L.heads[G.L.head] : G.L.det; const treeAt = (G, h) => h ? com(G.db, h).t : {};
  // sparse checkout: files in the root, in the folders of the patterns with everything below, and directly in the folders above them
  const inCone = (L, p) => { if (!L.cone) return true; const d = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''; return !d || L.cone.some(c => d === c || d.startsWith(c + '/') || c.startsWith(d + '/')); };
  const index = G => { const T = { ...treeAt(G, tip(G)) }; Object.entries(G.L.idx || {}).forEach(([p, h]) => { if (h) T[p] = h; else delete T[p]; }); return T; };
  const setIndex = (G, I) => { const T = treeAt(G, tip(G)); const d = {}; Object.keys(I).forEach(p => { if (T[p] !== I[p]) d[p] = I[p]; }); Object.keys(T).forEach(p => { if (!(p in I)) d[p] = 0; }); if (Object.keys(d).length) G.L.idx = d; else delete G.L.idx; };
  // .gitignore: the last rule that fits counts
  const glob = s => { let r = ''; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '*') { if (s[i + 1] === '*') { if (s[i + 2] === '/') { r += '(?:.*/)?'; i += 2; } else { r += '.*'; i++; } } else r += '[^/]*'; } else if (c === '?') r += '[^/]'; else if (c === '[') { const e = s.indexOf(']', i + 2); if (e < 0) { r += '\\['; continue; } r += '[' + s.slice(i + 1, e).replace(/^!/, '^').replace(/\\/g, '\\\\') + ']'; i = e; } else if (c === '\\' && i < s.length - 1) r += '\\' + s[++i]; else r += c.replace(/[.+^${}()|\\]/g, '\\$&'); } return r; };
  const ruleSet = (t, dir = '', p = '') => { const R = []; (t || '').split('\n').forEach((l, i) => { let s = l.replace(/\r$/, '').replace(/(^|[^\\])\s+$/, '$1'); if (!s || s[0] === '#') return; const no = s[0] === '!'; if (no) s = s.slice(1); const only = s.endsWith('/'); if (only) s = s.slice(0, -1); const abs = s.includes('/'); s = s.replace(/^\//, ''); R.push({ no, only, dir, src: `${p}:${i + 1}:${l}`, re: new RegExp(`^${abs ? '' : '(?:.*/)?'}${glob(s)}$`) }); }); return R; };
  const rules = G => { const W = G.work.list(); return Object.keys(W).filter(p => p === '.gitignore' || p.endsWith('/.gitignore')).sort((a, b) => a.split('/').length - b.split('/').length).flatMap(p => ruleSet(text(G.work.read(p)), p.slice(0, -10), p)); };
  const ignored = (R, p) => { if (!R.length) return null; const l = p.split('/'); for (let i = 1; i <= l.length; i++) { const x = l.slice(0, i).join('/'); const dir = i < l.length; const r = [...R].reverse().find(y => (dir || !y.only) && x.startsWith(y.dir) && y.re.test(x.slice(y.dir.length))); if (r && !r.no) return r; if (r && r.no && !dir) return null; } return null; };
  // staged: last commit -> index, dirty: index -> files, un: files that git does not know, bad: conflicts
  const status = (G, o = {}) => { const H = treeAt(G, tip(G)); const I = index(G); const W = G.work.list(); const bad = G.L.op && G.L.op.bad || {}; const keep = p => inCone(G.L, p) || p in W; const R = rules(G); const D = Object.fromEntries(Object.entries(I).filter(([p]) => keep(p))); const T = Object.fromEntries(Object.entries(W).filter(([p]) => p in I)); return { H, I, W, bad, staged: diff(G.db, H, I, o).filter(x => !(x.p in bad)), dirty: diff(G.db, D, T, { plain: true }).filter(x => !(x.p in bad)), un: Object.keys(W).filter(p => !(p in I) && !(p in bad) && !ignored(R, p)).sort(less) }; };
  // everything that a commit of all changes would take in: for the Git dialog
  const changes = G => { const s = status(G); const N = { ...s.H }; Object.keys(s.H).forEach(p => { if (inCone(G.L, p) && !(p in s.W)) delete N[p]; }); Object.keys(s.W).forEach(p => { if (p in s.H || p in s.I || s.un.includes(p) || p in s.bad) N[p] = s.W[p]; }); return { list: diff(G.db, s.H, N, { plain: true }), t: N, H: s.H }; };
  const note = (G, h, m) => { G.L.log = [{ h, m, at: G.now() }, ...(G.L.log || [])].slice(0, 40); };
  const move = (G, h, m) => { const L = G.L; const old = tip(G) || ''; if (L.head) L.heads[L.head] = h; else L.det = h; if (h !== old || m) note(G, h, m || ''); };
  // local changes that are in the way when the files change from the tree a to b
  const blocked = (G, a, b) => { const I = index(G); const W = G.work.list(); const chg = []; const un = []; new Set([...Object.keys(a), ...Object.keys(b)]).forEach(p => { if (a[p] === b[p]) return; const w = W[p]; if (p in I ? (w !== I[p] && !(w === undefined && !inCone(G.L, p))) || I[p] !== a[p] : w !== undefined) { if (w === b[p] && (I[p] === b[p] || !(p in I))) return; if (p in I || p in a) chg.push(p); else un.push(p); } }); return { chg: chg.sort(less), un: un.sort(less) }; };
  // writes what is different between two trees into the files and the index. G.fit(tree) may refuse the new tree with an error
  const apply = (G, a, b) => { if (G.fit) G.fit(b); const I = index(G); const W = G.work.list(); [...new Set([...Object.keys(a), ...Object.keys(b)])].sort(less).forEach(p => { if (a[p] === b[p]) return; if (b[p]) { if (inCone(G.L, p) && W[p] !== b[p]) G.work.write(p, blob(G.db, b[p])); I[p] = b[p]; } else { if (p in W) G.work.rm(p); delete I[p]; } }); return I; };

  /* ---------- operations: every one gives back { k: what happened, ... } ---------- */
  const who = (G, k) => { const e = G.env || {}; const t = e[`GIT_${k}_DATE`]; const m = /^@?(\d+)/.exec(t || ''); return [e[`GIT_${k}_NAME`] || G.user.n, e[`GIT_${k}_EMAIL`] || G.user.e, m ? Number(m[1]) * 1000 : Math.floor(G.now() / 1000) * 1000]; };
  const commit = (G, { m, t, p, by, log }) => { const a = by || who(G, 'AUTHOR'); const c = who(G, 'COMMITTER'); const h = make(G.db, { p, t, an: a[0], ae: a[1], at: a[2], cn: c[0], ce: c[1], ct: c[2], m: m.replace(/\s+$/, '') }); move(G, h, log || `commit: ${m.split('\n')[0]}`); return h; };
  const first = m => m.split('\n')[0];
  const checkout = (G, h, name, o = {}) => { const a = treeAt(G, tip(G)); const b = treeAt(G, h); const x = blocked(G, a, b); if (x.chg.length || x.un.length) return { k: 'blocked', ...x }; const from = G.L.head || tip(G) || ''; const I = apply(G, a, b); if (name) { G.L.head = name; delete G.L.det; if (!G.L.heads[name]) G.L.heads[name] = h; } else { G.L.head = ''; G.L.det = h; } setIndex(G, I); if (!o.log) G.L.prev = from; note(G, h, o.log || `checkout: moving from ${from} to ${o.as || name || h}`); return { k: 'ok' }; };
  const reset = (G, h, how = 'mixed', as = '') => { const old = tip(G); const I = index(G); if (how === 'hard') { const W = G.work.list(); const T = treeAt(G, h); if (G.fit) G.fit(T); Object.keys({ ...I, ...treeAt(G, old) }).forEach(p => { if (!(p in T) && p in W) G.work.rm(p); }); Object.keys(T).forEach(p => { if (inCone(G.L, p) && W[p] !== T[p]) G.work.write(p, blob(G.db, T[p])); }); } G.L.orig = old; move(G, h, as.startsWith('rebase') ? as : `reset: moving to ${as || h.slice(0, 7)}`); setIndex(G, how === 'soft' ? I : treeAt(G, h)); delete G.L.op; };
  // brings the commit h into the branch. o: { ff: 'only' or 'no', squash, name (for the texts), msg }
  const merge = (G, h, o = {}) => {
    const H = tip(G); if (H && isIn(G.db, h, H)) return { k: 'none' }; const b = base(G.db, H, h); if (H && !b && !o.odd) return { k: 'unrelated' }; const a = treeAt(G, H); const t = treeAt(G, h); const name = o.name || h.slice(0, 7);
    if ((!H || b === H) && o.ff !== 'no' && !o.squash) { const x = blocked(G, a, t); if (x.chg.length || x.un.length) return { k: 'blocked', from: H, to: h, ...x }; const I = apply(G, a, t); G.L.orig = H; move(G, h, `${o.log || 'merge ' + name}: Fast-forward`); setIndex(G, I); return { k: 'ff', from: H, to: h, d: diff(G.db, a, t) }; } if (o.ff === 'only') return { k: 'noff' };
    const m = mergeTrees(G.db, treeAt(G, b), a, t, 'HEAD', o.label || name); const x = blocked(G, a, m.t); if (x.chg.length || x.un.length) return { k: 'blocked', ...x }; const I = apply(G, a, m.t); setIndex(G, I); const msg = o.msg || `Merge ${o.what || 'commit'} '${name}'${o.of ? ` of ${o.of}` : ''}${/^(main|master)$/.test(G.L.head) || !G.L.head ? '' : ` into ${G.L.head}`}`;
    if (Object.keys(m.bad).length) { G.L.op = { k: o.squash ? 'squash' : 'merge', orig: H, h, name, bad: m.bad, had: Object.keys(m.bad), msg, base: a }; return { k: 'conflict', ...m, h }; } if (o.squash) return { k: 'squash', ...m, d: diff(G.db, a, m.t) }; if (o.stay) { G.L.op = { k: 'merge', orig: H, h, name, bad: {}, msg, base: a }; return { k: 'stay', ...m }; }
    G.L.orig = H; const to = commit(G, { m: msg, t: m.t, p: [H, h], log: `${o.log || 'merge ' + name}: Merge made by the 'ort' strategy.` }); setIndex(G, m.t); return { k: 'made', to, from: H, d: diff(G.db, a, m.t), ...m };
  };
  // the change of the commit c on top of HEAD. o: { back (revert), msg, stay (no commit), kind }
  const pick = (G, c, o = {}) => { const x = com(G.db, c); const up = treeAt(G, x.p[o.main ? o.main - 1 : 0]); const a = treeAt(G, tip(G)); const lab = `${c.slice(0, 7)} (${first(x.m)})`; const m = o.back ? mergeTrees(G.db, x.t, a, up, 'HEAD', `parent of ${lab}`) : mergeTrees(G.db, up, a, x.t, 'HEAD', lab); const z = blocked(G, a, m.t); if (z.chg.length || z.un.length) return { k: 'blocked', ...z }; const msg = o.msg || (o.back ? `Revert "${first(x.m)}"\n\nThis reverts commit ${c}.` : x.m + (o.x ? `\n\n(cherry picked from commit ${c})` : '')); const by = o.back ? null : [x.an, x.ae, x.at]; const I = apply(G, a, m.t); setIndex(G, I); if (Object.keys(m.bad).length) { G.L.op = { ...(G.L.op || {}), k: o.kind || (o.back ? 'revert' : 'pick'), h: c, bad: m.bad, had: Object.keys(m.bad), msg, by, orig: o.kind ? (G.L.op || {}).orig : tip(G), base: a }; return { k: 'conflict', ...m }; } if (!diff(G.db, a, m.t, { plain: true }).length && !o.stay) { if (!o.kind && !o.back) G.L.op = { k: 'pick', h: c, bad: {}, msg, by, orig: tip(G), base: a, none: 1 }; return { k: 'empty' }; } if (o.stay) return { k: 'stay' }; const h = commit(G, { m: msg, t: m.t, p: [tip(G)], by, log: `${o.kind === 'rebase' ? 'rebase (pick)' : o.back ? 'revert' : 'cherry-pick'}: ${first(msg)}` }); setIndex(G, m.t); return { k: 'made', h, d: diff(G.db, a, m.t) }; };
  // the own commits again on top of another commit
  const step = G => { const q = G.L.op; while (q.todo.length) { const c = q.todo.shift(); q.i = (q.i || 0) + 1; const r = pick(G, c, { kind: 'rebase' }); if (r.k === 'empty') q.out = [...(q.out || []), c]; if (r.k === 'made' || r.k === 'empty') q.did = [...(q.did || []), c]; if (r.k === 'conflict' || r.k === 'blocked') return { ...r, at: c }; } const h = tip(G); const b = q.branch; const n = q.i || 0; delete G.L.op; if (b) { G.L.heads[b] = h; G.L.head = b; delete G.L.det; note(G, h, `rebase (finish): returning to refs/heads/${b}`); } G.L.orig = q.orig; return { k: 'done', n, h, out: q.out || [] }; };
  // the same change, wherever it stands
  const same = (db, h) => { const c = com(db, h); return sha1(bytes(diff(db, c.p[0] ? com(db, c.p[0]).t : {}, c.t, { plain: true }).map(d => { const x = d.a ? text(blob(db, d.a)) : ''; const y = d.b ? text(blob(db, d.b)) : ''; return `${d.k} ${d.p}\n` + (x === null || y === null ? `${d.a} ${d.b}` : hunks(x, y, 3).map(z => z.l.map(l => l[0] + l[1]).join('\n')).join('\n')); }).join('\n'))); };
  const rebase = (G, up, o = {}) => { const H = tip(G); const onto = o.onto || up; let todo = walk(G.db, [H], [up]).reverse().filter(h => G.db.com[h].p.length < 2); if (!o.onto && isIn(G.db, up, H)) return { k: 'none' }; const s = status(G); if (s.staged.length || s.dirty.length) return { k: 'dirty', staged: s.staged.length && !s.dirty.length }; const there = new Set(walk(G.db, [up], [H]).filter(h => G.db.com[h].p.length < 2).map(h => same(G.db, h))); const twice = there.size ? todo.filter(h => there.has(same(G.db, h))) : []; todo = todo.filter(h => !twice.includes(h)); const branch = G.L.head; const x = checkout(G, onto, '', { log: `rebase (start): checkout ${o.name || onto}` }); if (x.k !== 'ok') return x; const ff = !todo.length && !twice.length; G.L.op = { k: 'rebase', branch, orig: H, onto, name: o.name || onto.slice(0, 7), todo, bad: {}, n: todo.length, twice }; return { ...step(G), twice, ff }; };
  // the conflict of a file is solved
  const solved = (G, p) => { if (G.L.op && G.L.op.bad) delete G.L.op.bad[p]; };
  const goOn = (G, m) => { const q = G.L.op; if (!q) return { k: 'nothing' }; if (Object.keys(q.bad).length) return { k: 'open' }; const I = index(G); const h0 = tip(G); if (q.k === 'rebase') { if (diff(G.db, treeAt(G, h0), I, { plain: true }).length) commit(G, { m: m || q.msg, t: I, p: [h0], by: q.by, log: `rebase (continue): ${first(q.msg)}` }); setIndex(G, I); return step(G); } const h = commit(G, { m: m || q.msg, t: I, p: q.k === 'merge' ? [h0, q.h] : [h0], by: q.by, log: `${q.k === 'merge' ? 'commit (merge)' : q.k}: ${first(q.msg)}` }); delete G.L.op; setIndex(G, I); return { k: 'done', h }; };
  const abort = G => { const q = G.L.op; if (!q) return { k: 'nothing' }; if (q.k === 'rebase') { const h = q.orig; const as = `rebase (abort): returning to ${q.branch ? `refs/heads/${q.branch}` : h}`; reset(G, h, 'hard', as); if (q.branch) { G.L.heads[q.branch] = h; G.L.head = q.branch; delete G.L.det; setIndex(G, treeAt(G, h)); } } else { const T = treeAt(G, tip(G)); const W = G.work.list(); const I = index(G); Object.keys({ ...q.bad, ...T, ...I }).forEach(p => { const keep = !(p in q.bad) && I[p] === T[p]; if (keep) return; if (T[p]) { if (W[p] !== T[p] && inCone(G.L, p)) G.work.write(p, blob(G.db, T[p])); } else if (p in W) G.work.rm(p); }); setIndex(G, T); } delete G.L.op; return { k: 'done' }; };

  /* ---------- the remote ---------- */
  const fetch = (G, o = {}) => { const L = G.L; const R = G.R; const out = []; Object.keys(R.heads).sort(less).forEach(b => { if (o.only && !o.only.includes(b)) return; const a = L.rem[b]; const h = R.heads[b]; if (a === h) return; out.push({ b, from: a, to: h, k: !a ? 'new' : isIn(G.db, a, h) ? 'ff' : 'forced' }); L.rem[b] = h; }); if (o.prune) Object.keys(L.rem).forEach(b => { if (!R.heads[b]) { out.push({ b, k: 'gone' }); delete L.rem[b]; } }); Object.entries(R.tags || {}).forEach(([t, h]) => { L.tags = L.tags || {}; if (!L.tags[t]) { L.tags[t] = h; out.push({ b: t, k: 'tag', to: h }); } }); return out; };
  // src: commit or '' (delete), dst: branch of the remote
  const push = (G, src, dst, o = {}) => { const R = G.R; const old = R.heads[dst]; if (R.lock) return { k: 'archived', dst, old }; if (!src) { if (!old) return { k: 'missing', dst }; if (dst === R.def) return { k: 'default', dst, old }; delete R.heads[dst]; delete G.L.rem[dst]; return { k: 'deleted', dst, old }; } if (old === src) { G.L.rem[dst] = src; return { k: 'none', dst, old }; } const ff = !old || isIn(G.db, old, src); if (old && !ff && !o.force) return { k: 'rejected', dst, old, why: G.L.rem[dst] !== old && !isIn(G.db, old, tip(G) || '') ? 'fetch' : 'behind' }; if (o.lease && old && G.L.rem[dst] !== old) return { k: 'rejected', dst, old, why: 'lease' }; if (R.prot && R.prot[dst]) return { k: 'protected', dst, old }; R.heads[dst] = src; G.L.rem[dst] = src; if (R.pushed) R.pushed(dst, old, src); return { k: !old ? 'new' : ff ? 'ff' : 'forced', dst, old, to: src }; };
  const clone = (R, o = {}) => { const b = o.branch && R.heads[o.branch] ? o.branch : R.def; const h = R.heads[b]; return { head: b, heads: h ? { [b]: h } : {}, rem: { ...R.heads }, up: { [b]: b }, oh: 1, tags: { ...(R.tags || {}) }, ...(o.cone ? { cone: o.cone } : {}), log: h ? [{ h, m: `clone: from ${R.url}`, at: o.at || 0 }] : [] }; };
  // how far a branch and the branch of origin that it follows are apart
  const apart = (G, b = G.L.head) => { const u = G.L.up[b]; if (!u) return null; const r = G.L.rem[u]; const h = G.L.heads[b]; if (!r) return { u, gone: true }; if (!h) return null; return { u, ahead: h === r ? 0 : walk(G.db, [h], [r]).length, behind: h === r ? 0 : walk(G.db, [r], [h]).length }; };

  return { sha1, blobId, treeId, treeOf, nest, comText, put, make, com, blob, text, bytes, walk, isIn, base, split, script, hunks, merge3, diff, mergeTrees, alike, tip, treeAt, index, setIndex, status, changes, rules, ruleSet, ignored, inCone, move, blocked, apply, commit, checkout, reset, merge, pick, step, rebase, solved, goOn, abort, fetch, push, clone, apart, hidden, die, NOEOL, less, who, first };
})();
if (typeof module !== 'undefined') module.exports = DXGIT;
