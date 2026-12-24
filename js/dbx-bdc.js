'use strict';
/* SAP Databricks and SAP Business Data Cloud: a notebook describes a share with SAP's SDK (py/bdc is our stand-in of it) and publishes it. The share then is a data product:
   the cockpit lists it in the catalog, and other systems can request and install it.
   State, on a share of Unity Catalog: s.ord = { title, short, long, at, by }, s.alias, s.csn = { at, by, E: [entity] },
   s.pub = { ord, title, short, long, first, at, by, vis }. vis 0 = the catalog has not read it yet.
   entity: { n: 'schema.table' as in the share, l: label, d?: description, c: [[column, type in CSN, key 0|1, label, personal data 0|1|2, description?]] } */
(() => {
  const BD = DX.bdc = {}; const REC = 'sap-business-data-cloud'; const ORD = '@openResourceDiscoveryV1'; const LAG = 20000; const SAM = 'company_code_clustering_share'; const lc = s => String(s === undefined || s === null ? '' : s).toLowerCase(); const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k); const isO = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const and = L => L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} and ${L[L.length - 1]}`; const iso = t => new Date(t).toISOString();

  /* ---------- shares that are data products ---------- */
  const accs = () => Object.values(S.dbx && S.dbx.acc || {}).filter(a => a.uc && S.systems.some(s => s.id === a.sys));
  // the name of a data product in this app; the sample one had its name before SAP Databricks was opened for the first time
  const key = (a, s) => s.n === SAM && a.sys === 'dbx' ? OWN_DPS[0].n : s.alias || s.n; const idOf = (a, s) => `${key(a, s)}@${a.sys}`;
  const all = () => accs().flatMap(a => Object.values(a.uc.shares).filter(s => s.pub).map(s => ({ a, s })));
  const of = BD.of = dp => { const [n, sys] = String(dp).split('@'); return all().find(x => key(x.a, x.s) === n && (!sys || x.a.sys === sys)) || null; };
  // tables and views of a share, also those of whole schemas: { p: path in the catalog, as: [schema, name] in the share, o }
  const parts = (uc, s) => s.objs.flatMap(x => {
    if (x.k === 'TABLE' || x.k === 'VIEW') return [{ p: x.src, as: x.as.length > 1 ? x.as : [x.src[1], x.as[0]], o: tab(uc, x.src) }];
    if (x.k !== 'SCHEMA') return []; const h = uc.cats[x.src[0]] && uc.cats[x.src[0]].sch[x.src[1]]; return h ? Object.keys(h.tbl).map(n => ({ p: [...x.src, n], as: [x.as[x.as.length - 1], n], o: h.tbl[n] })) : [];
  });
  const tab = (uc, p) => { const c = uc.cats[p[0]]; const h = c && c.sch[p[1]]; return h && h.tbl[p[2]] || null; };

  /* ---------- CSN: the description of the columns ---------- */
  const TYPES = ['Boolean', 'String', 'LargeString', 'Integer', 'Int16', 'Int32', 'Int64', 'Integer64', 'UInt8', 'Decimal', 'Double', 'Date', 'Time', 'DateTime', 'Timestamp', 'UUID', 'Binary', 'LargeBinary', 'Association', 'Composition']; const NOKEY = ['Double', 'LargeString', 'LargeBinary', 'Association', 'Composition'];
  const cds = (t, k) => { t = lc(t); let m = /^(?:varchar|char)\((\d+)\)/.exec(t); if (m) return { type: 'cds.String', length: +m[1] }; if (/^string/.test(t)) return k ? { type: 'cds.String', length: 255 } : { type: 'cds.LargeString' }; if (/^bigint/.test(t)) return { type: 'cds.Integer64' }; if (/^(?:int|smallint|tinyint)/.test(t)) return { type: 'cds.Integer' };
    m = /^decimal(?:\((\d+)(?:,\s*(\d+))?\))?/.exec(t); if (m) return { type: 'cds.Decimal', precision: +(m[1] || 10), scale: +(m[2] || 0) }; if (/^(?:double|float)/.test(t)) return { type: 'cds.Double' }; if (/^boolean/.test(t)) return { type: 'cds.Boolean' }; if (/^date/.test(t)) return { type: 'cds.Date' }; if (/^timestamp/.test(t)) return { type: 'cds.Timestamp' }; if (/^binary/.test(t)) return { type: 'cds.LargeBinary' }; return null; };
  // the template takes the labels from the names and the descriptions from the comments
  const words = n => dpLabel(n.replace(/_+/g, ' ')).trim().split(/\s+/).map(w => w.slice(0, 1).toUpperCase() + w.slice(1)).join(' ');
  BD.csn = (uc, s) => {
    const D = {}; parts(uc, s).forEach(({ as, o }) => {
      if (!o) return; const pk = o.pk ? o.pk.cols : []; if (!D[as[0]]) D[as[0]] = { kind: 'service' }; const E = {};
      o.cols.forEach(c => { const k = pk.includes(c.n); const t = cds(c.t, k); if (!t) throw bad(400, `The column ${c.n} of ${as.join('.')} has the type ${String(c.t).toUpperCase()}, which SAP Business Data Cloud cannot read. Share a view without this column, or change it to text with to_json().`); E[c.n] = { ...(k ? { key: true } : {}), ...t, ...(k || c.nn ? { notNull: true } : {}), '@EndUserText.label': words(c.n), ...(c.cmt ? { doc: c.cmt } : {}) }; });
      D[as.join('.')] = { kind: 'entity', '@EndUserText.label': words(as[1]), ...(o.cmt ? { doc: o.cmt } : {}), elements: E };
    }); return { csnInteropEffective: '1.0', $version: '2.0', meta: { creator: 'BDC Connect SDK', document: { version: '1.0.0', title: s.n } }, definitions: D };
  };
  const text = t => typeof t === 'string' ? t.trim().slice(0, 2000) : '';
  // the entities of a document that fits to the share, or an error that says what is wrong
  const PERS = '@PersonalData.isPotentiallyPersonal'; const SENS = '@PersonalData.isPotentiallySensitive';
  const label = (doc, x) => { const t = x['@EndUserText.label']; const m = /^\{i18n>(.+)\}$/.exec(t || ''); return m ? String(((doc.i18n || {}).en || Object.values(doc.i18n || {})[0] || {})[m[1]] || m[1]) : t ? String(t) : ''; };
  const entities = (uc, s, doc) => {
    if (typeof doc.csnInteropEffective !== 'string' || !/^1\.\d+$/.test(doc.csnInteropEffective)) throw bad(400, 'The CSN needs "csnInteropEffective" with the version of the specification, for example "1.0".'); if (doc.$version !== '2.0') throw bad(400, 'The CSN needs "$version": "2.0".'); const D = doc.definitions; if (!isO(D) || !Object.keys(D).length) throw bad(400, 'The CSN needs "definitions" with one entity for each shared table.');
    const P = parts(uc, s).filter(x => x.o); const N = P.map(x => x.as.join('.')); const E = Object.entries(D).filter(([, d]) => isO(d) && d.kind === 'entity'); const extra = E.map(([n]) => n).filter(n => !N.includes(n)); const miss = N.filter(n => !E.some(([m]) => m === n));
    if (extra.length) throw bad(400, `The CSN describes ${and(extra.slice(0, 3))}, but the share ${s.n} has no such table. It has ${and(N.slice(0, 5)) || 'no tables'}.`); if (miss.length) throw bad(400, `The CSN has no entity for ${and(miss.slice(0, 3))}. Every shared table needs one.`);
    return E.map(([n, d]) => {
      const cols = P.find(x => x.as.join('.') === n).o.cols; if (!isO(d.elements) || !Object.keys(d.elements).length) throw bad(400, `The entity ${n} has no elements.`);
      const c = Object.entries(d.elements).map(([k, x]) => { const t = String((x || {}).type || ''); if (!/^cds\./.test(t) || !TYPES.includes(t.slice(4))) throw bad(400, `The element ${k} of ${n} has the type "${t}". Use a built-in type of CDS, for example cds.String.`); if (/^cds\.(?:Association|Composition)$/.test(t)) return null; if (!cols.some(z => lc(z.n) === lc(k))) throw bad(400, `The entity ${n} has the element ${k}, but the table has no such column.`); if (x.key && NOKEY.includes(t.slice(4))) throw bad(400, `The key ${k} of ${n} has the type ${t}. A key needs another type, for example cds.String with a length.`);
        const T = t.slice(4) + (x.length ? `(${x.length})` : x.precision ? `(${x.precision}, ${x.scale || 0})` : ''); return [k, T, x.key ? 1 : 0, label(doc, x), x[SENS] ? 2 : x[PERS] ? 1 : 0, ...(text(x.doc) ? [text(x.doc)] : [])]; }).filter(Boolean);
      if (!c.some(x => x[2])) throw bad(400, `The entity ${n} has no key. Add a primary key to the table, or set "key": true for an element of the CSN.`); return { n, l: label(doc, d), ...(text(d.doc) ? { d: text(d.doc) } : {}), c };
    });
  };

  /* ---------- the calls of the SDK ---------- */
  const bad = (status, msg) => Object.assign(new Error(msg), { http: status });
  const json = (x, what) => { let v = x; if (typeof x === 'string') { try { v = JSON.parse(x); } catch (e) { throw bad(400, `The ${what} is not valid JSON: ${e.message}`); } } if (!isO(v)) throw bad(400, `The ${what} has to be a dictionary or JSON text.`); return v; };
  const DO = {
    // title and descriptions, as ORD (Open Resource Discovery) wants them
    share({ a, s, u }, m, who) {
      const R = json(m.body, 'body')[ORD]; if (!isO(R)) throw bad(400, `The body needs "${ORD}" with title, shortDescription and description.`); const t = {}; [['title', 255], ['shortDescription', 255], ['description', 0]].forEach(([k, max]) => { const v = R[k]; if (typeof v !== 'string' || !v.trim()) throw bad(400, `"${k}" is missing in "${ORD}".`); if (max && v.length > max) throw bad(400, `"${k}" has ${v.length} characters. ${max} are allowed.`); if (max && /[\r\n]/.test(v)) throw bad(400, `"${k}" must be one line of text.`); t[k] = v.trim(); });
      if (t.shortDescription === t.title) throw bad(400, '"shortDescription" must say more than the title.'); if (t.description === t.shortDescription) throw bad(400, '"description" must say more than "shortDescription".');
      const al = m.alias === undefined || m.alias === null ? '' : String(m.alias).trim(); if (s.alias && al !== s.alias) throw bad(409, `The share ${s.n} has the alias ${s.alias}. An alias cannot be changed or removed.`);
      if (al && !s.alias) { if (s.pub) throw bad(409, `The share ${s.n} is published already. Set the alias before the first time you publish it.`); if (!/^[A-Za-z0-9._-]+$/.test(al)) throw bad(400, `The alias "${al}" may have letters, digits, dots, hyphens and underscores only.`); if (lc(al) === lc(s.n)) throw bad(400, 'The alias has to be different from the name of the share.'); if (Object.values(a.uc.shares).some(x => x !== s && (lc(x.n) === lc(al) || lc(x.alias) === lc(al)))) throw bad(409, `There is already a share with the name or alias ${al}.`); s.alias = al; }
      s.ord = { title: t.title, short: t.shortDescription, long: t.description, at: Date.now(), by: who }; u.touch(s); return { name: s.n, ...(s.alias ? { alias: s.alias } : {}), type: 'REMOTE_SHARE', provider: { type: 'FEDERATION', name: 'databricks' }, [ORD]: { title: t.title, shortDescription: t.shortDescription, description: t.description } };
    },
    tpl({ a, s }) { if (!parts(a.uc, s).some(x => x.o)) throw bad(400, `The share ${s.n} has no tables. Add at least one.`); return BD.csn(a.uc, s); },
    csn({ a, s, u }, m, who) { if (!s.ord && !s.pub) throw bad(409, `SAP Business Data Cloud does not know the share ${s.n} yet. Call create_or_update_share first.`); const doc = json(m.body, 'CSN'); s.csn = { at: Date.now(), by: who, E: entities(a.uc, s, doc) }; u.touch(s); return null; },
    pub({ a, s, u }, m, who) {
      if (!s.ord && !s.pub) throw bad(409, `The share ${s.n} has no title and description yet. Call create_or_update_share first.`); if (!s.csn) throw bad(409, `The share ${s.n} has no CSN yet. Call create_or_update_share_csn first.`); if (!(s.grants[m.rec] || []).includes('SELECT')) throw bad(403, `The recipient ${m.rec} cannot read the share ${s.n}. Grant it access first.`);
      const P = parts(a.uc, s); const gone = P.filter(x => !x.o); if (gone.length) throw bad(409, `The share has the table ${gone[0].p.join('.')}, which does not exist any more. Remove it from the share.`); const lock = P.map(x => u.shareBad(x.p, s.owner)).find(Boolean); if (lock) throw bad(409, lock.msg); if (Array.isArray(s.csn.E)) { const now0 = P.map(x => x.as.join('.')).sort().join(); if (s.csn.E.map(e => e.n).sort().join() !== now0) throw bad(409, 'The tables of the share changed after the CSN was made. Make it again with generate_csn_template.'); }
      const old = s.pub; const o = s.ord || {}; s.pub = { ord: `sap.databricks:dataProduct:${s.alias || s.n}:v1`, title: o.title || old.title, short: o.short || old.short, ...(o.long ? { long: o.long } : {}), first: old ? old.first || old.at : Date.now(), at: Date.now(), by: who, ...(old && old.vis !== 0 ? {} : { vis: 0 }) }; u.touch(s); if (s.pub.vis === 0) B.job(LAG, 'dbxPub', { sys: a.sys, s: s.n }); return null;
    },
    // the share itself stays in Unity Catalog; SAP Business Data Cloud forgets it, and nobody can read the data product any more
    del({ a, s, u }) {
      if (!s.ord && !s.pub) throw bad(404, `SAP Business Data Cloud does not know the share ${s.n}.`); const dp = idOf(a, s); const t = (s.pub || s.ord).title; const day = new Date().toISOString().slice(0, 10); if (s.pub) { S.acc.filter(r => r.dp === dp && !['Ended', 'Rejected'].includes(Acc.st(r))).forEach(r => { r.dpn = t; r.status = Acc.isAgr(r) ? 'Ended' : 'Rejected'; r.end = day; r.inst = 'Not Installed'; Acc.add(r, 'ended the access, because the provider unpublished the data product.', '', 'System'); }); S.acc.filter(r => r.dp === dp).forEach(r => { r.dpn = t; }); const c = S.cat; c.fav = c.fav.filter(x => x !== dp); c.recent = c.recent.filter(x => x !== dp); c.cart.items = c.cart.items.filter(x => x !== dp); }
      delete s.pub; delete s.ord; delete s.csn; delete s.alias; u.touch(s); return null;
    },
  };
  // m: { do, rec: recipient, share, body, alias }, who: the user of the session. A mistake is part of the answer, because the SDK turns it into an exception of its own
  BD.call = (w, m, who) => {
    try {
      const a = DX.accOf(w); const u = DX.uc(w); const F = DO[m.do]; if (!F) throw bad(404, `Unknown request "${m.do}".`); const r = a.uc.recip[m.rec]; if (!r) throw bad(404, `The recipient "${m.rec}" does not exist in this metastore.`); if (!r.sys) throw bad(400, `The recipient "${m.rec}" does not stand for an SAP Business Data Cloud. Use ${REC}.`); if (!B.inF(a.sys)) throw bad(403, `${B.sys(a.sys).name} is in no formation. Add it to a formation of SAP Business Data Cloud first.`);
      const s = a.uc.shares[lc(m.share)]; if (!s) throw bad(404, `The share "${m.share}" does not exist in this metastore.`); if (m.do !== 'tpl' && !u.manage('SHARE', [s.n], who)) throw bad(403, `${who} may not change the share ${s.n}. The owner is ${s.owner}.`); const v = F({ a, s, u }, m, who); save(); return { v };
    } catch (e) { if (e.http) return { bad: { status: e.http, msg: e.message } }; if (e.sql) return { bad: { status: 400, msg: DX.cat.msg(e) } }; throw e; }
  };
  B.J.dbxPub = x => { const a = (S.dbx && S.dbx.acc || {})[x.sys]; const s = a && a.uc && a.uc.shares[x.s]; if (s && s.pub) delete s.pub.vis; };

  /* ---------- the cockpit's catalog ---------- */
  // data products of SAP that the shared tables were made from: Unity Catalog knows it from the statements that wrote them
  const origin = (a, s) => { const L = a.uc.lin || []; const seen = new Set(); const out = new Map(); const q = parts(a.uc, s).map(x => x.p.join('.')); const got = Object.values(DX.shares(a, true)); while (q.length && seen.size < 200) { const t = q.pop(); L.filter(l => l.t === t).forEach(l => l.s.forEach(x => { if (seen.has(x)) return; seen.add(x); const y = got.find(g => g.names.includes(x.split('.')[0])); if (y) out.set(`${y.dp}@${y.src}`, y); else q.push(x); })); } return [...out.keys()]; };
  const item = (a, s) => { const sys = B.sys(a.sys); const p = s.pub; const k = key(a, s); const o = k === OWN_DPS[0].n ? OWN_DPS[0] : null; const same = !!o && !p.by; const from = same ? null : origin(a, s); const pers = Array.isArray(s.csn && s.csn.E) ? Math.max(0, ...s.csn.E.flatMap(e => e.c.map(c => c[4]))) : 0;
    const x = same ? Cat.own(o) : { ...Cat.own(OWN_DPS[0]), id: `${k}@${a.sys}`, n: k, sys: a.sys, sysName: sys.name, sysType: sys.type, lob: o ? ['Finance'] : [], pers: pers > 0, sens: pers > 1, from: from.map(f => f.split('@')[0]), fromAt: Object.fromEntries(from.map(f => f.split('@'))) }; return { ...x, name: p.title, desc: p.short, long: p.long || (same ? x.long : ''), ord: p.ord, api: p.ord.replace(':dataProduct:', ':apiResource:'), made: iso(p.first || p.at), upd: iso(p.at) }; };
  Cat.pubs = () => all().filter(x => x.s.pub.vis !== 0 && B.inF(x.a.sys)).map(x => item(x.a, x.s));
  // the sample product comes from its share as soon as SAP Databricks has been opened, so it can be changed and unpublished there
  Cat.hasOwn = o => accs().some(a => a.sys === o.sys);
  BD.title = dp => { const x = of(dp); return x ? x.s.pub.title : ''; };
  const show = t => t.replace(/^Integer64|^Int64/, 'Integer64').replace(/^Int(?:16|32)$/, 'Integer');
  entsOf.more = n => { const x = of(n); if (!x || !Array.isArray(x.s.csn && x.s.csn.E)) return null; return x.s.csn.E.map(e => { const [sch, ...t] = e.n.split('.'); return { n: t.join('.'), path: sch, label: e.l || words(t.join('.')), cols: e.c.map(c => ({ n: c[0], label: c[3] || words(c[0]), type: show(c[1]), key: !!c[2], pers: c[4] === 1, sens: c[4] === 2 })) }; }); };

  /* ---------- the data in another system ---------- */
  const custom = dp => { const x = of(dp); return x && Array.isArray(x.s.csn && x.s.csn.E) ? x : null; };
  // the schemas of the catalog that an installed data product of SAP Databricks becomes in another SAP Databricks
  BD.schemas = dp => { const x = custom(dp); if (!x) return null; const out = {}; parts(x.a.uc, x.s).filter(p => p.o).forEach(p => { const e = x.s.csn.E.find(z => z.n === p.as.join('.')); if (!e) return; const K = e.c.filter(c => c[2]).map(c => c[0]); (out[p.as[0]] = out[p.as[0]] || {})[p.as[1]] = { cmt: e.d || e.l || p.o.cmt || '', far: { sys: x.a.sys, p: p.p }, pk: K.length ? { n: p.as[1] + '_pk', cols: K } : null, fks: [], tags: {}, cols: p.o.cols.filter(c => e.c.some(y => lc(y[0]) === lc(c.n))).map(c => { const y = e.c.find(z => lc(z[0]) === lc(c.n)); return { n: c.n, t: c.t, cmt: y[5] || y[3] || c.cmt || '', nn: y[2] ? true : undefined, tags: {} }; }) }; }); return out; };
  BD.mark = dp => { const x = custom(dp); return x ? [x.s.upd, x.s.pub.at, ...parts(x.a.uc, x.s).map(p => p.o ? p.o.cols.length : 0)].join('/') : ''; };
  const src = f => { const a = S.dbx.acc[f.sys]; return a && a.uc ? { a, u: DX.uc(a.ws[0]), t: tab(a.uc, f.p) } : null; };
  BD.ver = f => { const x = src(f); return x && x.t ? `${x.t.upd}/${(x.t.hist || []).length}` : ''; };
  // { cols, rows } of a table at its source. Rows that are not in memory yet throw an error with .need, like all rows
  BD.rows = (f, cols) => { const x = src(f); if (!x || !x.t) return { cols, rows: [] }; const r = x.t.type === 'VIEW' ? DX.ses(x.a.ws[0], 'bdc').run(`SELECT * FROM ${f.p.map(n => '`' + n.replace(/`/g, '``') + '`').join('.')}`) : x.u.rowsOf(x.t); if (!cols) return { cols: r.cols, rows: r.rows }; const at = cols.map(c => r.cols.findIndex(y => lc(y.n) === lc(c.n))); return { cols, rows: at.every((i, k) => i === k) && r.cols.length === cols.length ? r.rows : r.rows.map(v => at.map(i => i < 0 ? null : v[i])) }; };
})();
