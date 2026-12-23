/* Features of SAP Databricks. Every table with a primary key is a feature table: the page "Features" lists them, the Feature Engineering client in notebooks
   (py/fe) works with them, and this file has the online stores behind both.
   An online store is w.fs[<name>] = { n, cap, rr, by, at, st, on }: "on" is the time when it is ready.
   A published copy is a table of the catalog with online = { src, store, mode, at, v, pipe }: v is the version of the source that it has. It has one row for each key. */
'use strict';
(() => {
  const { on, btn, link, tag, inp, sel, box, empty, table, head, ts, ago, svg } = DX; const CAT = DX.cat; const AP = DX.api; const F = DXF; const lc = s => String(s ?? '').toLowerCase();
  const CAP = ['CU_1', 'CU_2', 'CU_4', 'CU_8']; const bad = m => AP.stop(400, 'INVALID_PARAMETER_VALUE', m); const none = m => AP.stop(404, 'NOT_FOUND', m);
  const newest = t => (t.hist && t.hist.length ? t.hist[t.hist.length - 1].v : 0); const written = t => (t.hist && t.hist.length ? t.hist[t.hist.length - 1].at : t.upd || t.at);
  const tags = o => Object.entries(o.tags || {}).map(([a, b]) => (b ? `${a}: ${b}` : a));

  /* ---------- feature tables ---------- */
  const all = w => { const u = DX.uc(w); const L = []; u.cats().forEach(c => u.schemas(c).forEach(s => Object.values(s.tbl || {}).forEach(t => { const p = [c.n, s.n, t.n]; if (t.type !== 'VIEW' && u.browse('TABLE', p)) L.push({ p, f: p.join('.'), t }); }))); return L; };
  const FT = { list: w => all(w).filter(x => x.t.pk && !x.t.online), copies: (w, src) => all(w).filter(x => x.t.online && (!src || lc(x.t.online.src) === lc(src))).sort((a, b) => a.t.at - b.t.at) };
  DX.feat = FT;

  /* ---------- online stores ---------- */
  const stores = w => (w.fs = w.fs || {}); const stateOf = s => (Date.now() < s.on ? s.st || 'STARTING' : 'AVAILABLE');
  const J = s => ({ name: s.n, capacity: s.cap, creation_time: new Date(s.at).toISOString(), creator: s.by, read_replica_count: s.rr || 0, state: stateOf(s), ...(s.pol ? { usage_policy_id: s.pol } : {}) });
  const storeOf = (x, n) => stores(x.w)[n] || none(`Online store '${n}' does not exist.`); const capOf = c => (CAP.includes(c) ? c : bad(`The capacity '${c}' is not valid. Valid options: ${CAP.map(y => `"${y}"`).join(', ')}.`)); const rrOf = n => (Number.isInteger(n) && n >= 0 && n <= 3 ? n : bad('An online store can have 0 to 3 read replicas.'));
  AP.on('POST /api/2.0/feature-store/online-stores', x => {
    AP.need(x.b, 'name', 'capacity'); const n = String(x.b.name); if (!/^[a-z][a-z0-9-]{0,62}$/.test(n) || n.endsWith('-')) bad(`The name '${n}' is not valid. A name has up to 63 lowercase letters, digits and hyphens, and starts with a letter.`); if (stores(x.w)[n]) AP.stop(409, 'RESOURCE_ALREADY_EXISTS', `Online store '${n}' already exists.`);
    const s = stores(x.w)[n] = { n, cap: capOf(x.b.capacity), rr: rrOf(x.b.read_replica_count ?? 0), by: x.me, at: Date.now(), on: Date.now() + 9000 * FT.pace, st: 'STARTING', ...(x.b.usage_policy_id ? { pol: x.b.usage_policy_id } : {}) }; save(); return J(s);
  });
  AP.on('GET /api/2.0/feature-store/online-stores', x => AP.page(x, 'online_stores', Object.values(stores(x.w)).map(J), { size: 100, max: 1000 }));
  AP.on('GET /api/2.0/feature-store/online-stores/{name}', x => J(storeOf(x, x.p.name)));
  AP.on('PATCH /api/2.0/feature-store/online-stores/{name}', x => { const s = storeOf(x, x.p.name); if (stateOf(s) !== 'AVAILABLE') AP.stop(409, 'RESOURCE_CONFLICT', `Online store '${s.n}' is ${stateOf(s)}. Wait until it is AVAILABLE.`); if (x.b.capacity) s.cap = capOf(x.b.capacity); if (x.b.read_replica_count !== undefined) s.rr = rrOf(x.b.read_replica_count); s.st = 'UPDATING'; s.on = Date.now() + 5000 * FT.pace; save(); return J(s); });
  AP.on('DELETE /api/2.0/feature-store/online-stores/{name}', x => { const s = storeOf(x, x.p.name); FT.copies(x.w).filter(c => c.t.online.store === s.n).forEach(c => x.u.drop('TABLE', c.p)); delete stores(x.w)[s.n]; save(); return {}; });
  FT.pace = 1; FT.stores = w => Object.values(stores(w)).map(J);

  /* ---------- publish: the newest row for each key goes to the online store ---------- */
  const keysOf = t => t.pk.cols.filter(n => n !== t.pk.ts);
  const rowsFor = async (w, t) => {
    const u = DX.uc(w); const { rows: L, cols } = await DX.withData(() => u.rowsOf(t)); const ix = keysOf(t).map(n => cols.findIndex(c => c.n === n)); const at = t.pk.ts ? cols.findIndex(c => c.n === t.pk.ts) : -1; if (at < 0) return L.map(r => [...r]);
    const M = new Map(); L.forEach(r => { const k = JSON.stringify(ix.map(i => r[i])); const o = M.get(k); if (!o || r[at] > o[at]) M.set(k, r); }); return [...M.values()].map(r => [...r]);
  };
  const sync = async (w, c, src) => { const v = newest(src); const rows = await rowsFor(w, src); const u = DX.uc(w); u.commit(c, { op: 'SYNC', prm: { source: c.online.src, mode: c.online.mode }, rows, cols: src.cols.map(z => ({ ...z })), m: { numOutputRows: rows.length } }); c.online.v = v; c.online.at = Date.now(); save(); };
  const check = (t, full, mode) => {
    if (!t.pk) bad(`The table '${full}' has no primary key. Only a table with a primary key can be published.`);
    const d = t.pk.cols.find(n => n !== t.pk.ts && /^(date|timestamp)/.test(t.cols.find(c => c.n === n).t)); if (d) bad(`The primary key column '${d}' of '${full}' has the type DATE or TIMESTAMP and is not declared as TIMESERIES.`);
    if (mode !== 'SNAPSHOT' && String((t.props || {})['delta.enableChangeDataFeed']) !== 'true') bad(`The publish mode ${mode} needs Change Data Feed on the table '${full}'. Run ALTER TABLE ${full} SET TBLPROPERTIES ('delta.enableChangeDataFeed' = 'true'), or publish with the mode SNAPSHOT.`);
  };
  AP.on('POST /api/2.0/feature-store/tables/{source_table_name}/publish', async x => {
    const S = x.b.publish_spec || {}; AP.need(S, 'online_store', 'online_table_name'); const u = x.u; const f0 = AP.find(x, 'TABLE', x.p.source_table_name); const r = { t: f0.o, full: f0.p.join('.') }; const mode = S.publish_mode || 'TRIGGERED'; if (!['TRIGGERED', 'CONTINUOUS', 'SNAPSHOT'].includes(mode)) bad(`The publish mode '${mode}' is not valid. Valid options: TRIGGERED, CONTINUOUS, SNAPSHOT.`); check(r.t, r.full, mode);
    const s = storeOf(x, S.online_store); if (stateOf(s) !== 'AVAILABLE' && stateOf(s) !== 'UPDATING') bad(`Online store '${s.n}' is ${stateOf(s)}. Wait until it is AVAILABLE.`);
    const p = String(S.online_table_name).split('.'); if (p.length !== 3 || p.some(n => !n)) bad(`'${S.online_table_name}' is not a full table name. Use <catalog>.<schema>.<table>.`); let t = u.get('TABLE', p);
    if (t && !t.online) AP.stop(409, 'RESOURCE_ALREADY_EXISTS', `The table '${p.join('.')}' exists already and is not an online table.`); if (t && lc(t.online.src) !== lc(r.full)) bad(`The online table '${p.join('.')}' belongs to the feature table '${t.online.src}'.`);
    if (!t) t = u.mkTbl(p, { cols: r.t.cols.map(z => ({ ...z })), pk: { n: `${p[2]}_pk`, cols: keysOf(r.t) }, type: 'FOREIGN', fmt: 'POSTGRESQL', cmt: r.t.cmt || '', ro: true, online: { src: r.full, store: s.n, mode, at: 0, v: -1, pipe: crypto.randomUUID() } }, {}, null);
    t.online.mode = mode; t.online.store = s.n; await sync(x.w, t, r.t); return { online_table_name: p.join('.'), pipeline_id: t.online.pipe };
  });
  AP.on('GET /api/2.0/feature-store/tables/{source_table_name}/online-tables', x => ({ online_tables: FT.copies(x.w, x.p.source_table_name).map(c => ({ online_table_name: c.f, online_store: c.t.online.store, publish_mode: c.t.online.mode, pipeline_id: c.t.online.pipe })) }));
  AP.on('DELETE /api/2.0/feature-store/online-tables/{online_table_name}', x => { const r = AP.find(x, 'TABLE', x.p.online_table_name); if (!r.o.online) bad(`'${r.p.join('.')}' is not an online table.`); x.u.drop('TABLE', r.p); save(); return {}; });
  // copies with the mode CONTINUOUS follow their source
  let busy = false; DX.hooks.feat = () => { const w = (DX.ctx() || {}).ws; if (busy || !w || !w.fs || !Object.keys(w.fs).length) return false; const L = FT.copies(w).filter(c => c.t.online.mode === 'CONTINUOUS').map(c => { const s = DX.uc(w).get('TABLE', c.t.online.src.split('.')); return s && newest(s) !== c.t.online.v ? [c.t, s] : null; }).filter(Boolean); if (!L.length) return false; busy = true; (async () => { for (const [c, s] of L) await sync(w, c, s); })().catch(e => console.error(e)).finally(() => { busy = false; render(); }); return false; };

  /* ---------- lookups of a serving endpoint: the values of some keys from the online store ---------- */
  FT.look = async (w, m) => {
    const c = FT.copies(w, m.table)[0]; if (!c || !stores(w)[c.t.online.store]) return { no: 1 }; const t = c.t; const { rows } = await DX.withData(() => DX.uc(w).rowsOf(t)); const at = n => t.cols.findIndex(z => lc(z.n) === lc(n)); const K = keysOf({ pk: { cols: t.pk.cols } }).map(at); const C = m.cols.map(at);
    const key = (v, i) => { const y = t.cols[K[i]].t; return v === null || v === undefined ? null : F.str(F.fromJ(typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? v : String(v), y, true, {}) ?? null, y); }; const M = new Map(rows.map(r => [JSON.stringify(K.map(i => (r[i] === null ? null : F.str(r[i], t.cols[i].t)))), r]));
    return { types: C.map(i => t.cols[i].t), rows: m.keys.map(k => { const r = M.get(JSON.stringify(k.map(key))); return r ? C.map(i => JSON.parse(F.jsonOf(r[i], t.cols[i].t, {}))) : null; }) };
  };

  /* ---------- the page ---------- */
  const V = { q: '', cat: '', tag: '' };
  DX.page('ml/features', { title: 'Features', draw: c => {
    const w = c.ws; const L0 = FT.list(w); const cats = [...new Set(L0.map(x => x.p[0]))].sort(); const T = [...new Set(L0.flatMap(x => tags(x.t)))].sort((a, b) => a.localeCompare(b)); if (V.cat && !cats.includes(V.cat)) V.cat = ''; if (V.tag && !T.includes(V.tag)) V.tag = '';
    const q = lc(V.q.trim()); const hit = x => !q || lc(x.f).includes(q) || lc(x.t.cmt).includes(q) || tags(x.t).some(y => lc(y).includes(q)) || x.t.cols.some(z => !x.t.pk.cols.includes(z.n) && (lc(z.n).includes(q) || lc(z.cmt).includes(q)));
    const L = L0.filter(x => (!V.cat || x.p[0] === V.cat) && (!V.tag || tags(x.t).includes(V.tag)) && hit(x)); const pr = DX.pref(); const st = x => [...new Set(FT.copies(w, x.f).map(z => z.t.online.store))];
    return `<div class="dpane">${head({ title: 'Features', right: btn('Permissions', () => {}, { dis: true, id: 'mfPerm', tip: 'Feature tables have the permissions of Unity Catalog. Open a table to change them.' }) })}${pr.featBar ? '' : box('info', `Any table with a primary key can be used as a feature table.`, { x: () => { pr.featBar = 1; save(); render(); }, id: 'mfBar' })}
      <div class="dbar mfbar">${inp({ v: V.q, ph: 'Filter by feature table, feature or description', icon: 'search', w: 360, on: v => { V.q = v; render(); }, clear: true, id: 'mfQ', al: 'Filter feature tables' })}${sel({ v: V.cat || null, ph: 'Catalog', pre: 'Catalog', id: 'mfCat', clear: true, search: cats.length > 7, opts: cats.map(n => ({ v: n, l: n, icon: 'catalog' })), on: v => { V.cat = v || ''; render(); }, none: 'No catalog has feature tables.' })}${sel({ v: V.tag || null, ph: 'Tag', pre: 'Tag', id: 'mfTag', clear: true, search: T.length > 7, opts: T, on: v => { V.tag = v || ''; render(); }, none: 'No feature table has tags.' })}${link('Reset filters', () => { V.q = ''; V.cat = ''; V.tag = ''; render(); }, { id: 'mfReset' })}</div>
      ${table({ id: 'mfl', key: x => x.f, rows: L, page: 25, cls: 'wide', sort: [0, 1], cols: [{ h: 'Table name', f: x => link(esc(x.f), CAT.href('TABLE', x.p)), s: x => x.f, w: '30%' }, { h: 'Owner', f: x => CAT.who(x.t.owner), s: x => x.t.owner }, { h: 'Online stores', f: x => st(x).map(n => `<span class="mxic">${svg('cloud-db', 15)}<span>${esc(n)}</span></span>`).join(' ') || '', s: x => st(x).join() }, { h: 'Last written', f: x => `<span data-tip="${esc(ts(written(x.t)))}">${ago(written(x.t))}</span>`, s: x => written(x.t), w: 150 }, { h: 'Tags', f: x => tags(x.t).map(y => tag(esc(y))).join(' '), s: false }, { h: 'Comment', f: x => `<span class="mfc" data-tip="${esc(x.t.cmt || '')}">${esc(x.t.cmt || '')}</span>`, s: x => x.t.cmt || '' }], empty: empty('layers-2', L0.length ? 'No feature table matches the filters' : 'No feature tables yet', L0.length ? 'Search for the name of a table, a feature, a comment or a tag.' : 'Add a primary key to a table, or create a feature table in a notebook with the Feature Engineering client.') })}</div>`;
  } });
  // rows in Catalog Explorer for an online table and for a table that is published
  FT.about = (w, p, t) => { const f = p.join('.'); if (t.online) return [['Online store', esc(t.online.store)], ['Feature table', link(esc(t.online.src), CAT.href('TABLE', t.online.src.split('.')))], ['Publish mode', { TRIGGERED: 'Triggered', CONTINUOUS: 'Continuous', SNAPSHOT: 'Snapshot' }[t.online.mode]], ['Last sync', `<span data-tip="${esc(ts(t.online.at))}">${ago(t.online.at)}</span>`]]; const L = t.pk ? FT.copies(w, f) : []; return L.length ? [['Online tables', L.map(x => link(esc(x.f), CAT.href('TABLE', x.p))).join('<br>')]] : []; };
})();
