/* REST API of the secrets of Unity Catalog, and the command group secrets-uc. A value is given away only when the caller asks for it (include_value) and may read
   the secret; it is not part of any other answer. The catalog and the values are in js/dbx-uc.js and js/dbx-usec.js. */
'use strict';
(() => {
  const AP = DX.api; const C = DX.cli; const { on, wrong, stop } = AP; const US = DX.usec; const ROOT = '/api/2.1/unity-catalog/secrets'; const lc = s => String(s).toLowerCase(); const iso = AP.iso; const saved = v => { save(); return v; };
  const json = (x, p, s) => ({ name: s.n, catalog_name: p[0], schema_name: p[1], full_name: [...p.slice(0, 2), s.n].join('.'), effective_owner: s.owner, metastore_id: x.a.meta.id, comment: s.cmt || undefined, expire_time: iso(s.exp), create_time: iso(s.at), created_by: s.by, update_time: iso(s.upd), updated_by: s.updBy });
  // a secret that somebody may not see looks as if it did not exist
  const none = n => stop(404, 'SECRET_DOES_NOT_EXIST', `Secret '${n}' does not exist.`); const find = x => { const f = AP.find(x, 'SECRET', x.p.full_name, false); return x.u.browse('SECRET', f.p) ? f : none(f.p.join('.')); };
  const time = v => { const t = typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? Date.parse(v) : NaN; return Number.isNaN(t) ? wrong(`expire_time '${v}' is not a time in the format 2027-01-01T00:00:00Z.`) : t; };
  const value = v => { if (typeof v !== 'string') wrong('value must be a string.'); const no = US.bad(v); return no ? wrong(no) : v; }; const comment = v => String(v).length > 65536 ? wrong('comment can have at most 65536 characters.') : String(v);

  on(`POST ${ROOT}`, x => {
    const b = x.b; AP.need(b, 'name', 'catalog_name', 'schema_name', 'value'); if (b.owner !== undefined) wrong('owner cannot be set when a secret is created. The creator owns the secret; change the owner afterwards.');
    const p = [lc(b.catalog_name), lc(b.schema_name), String(b.name)]; const v = value(b.value); const s = US.make(x.w, p, v, { cmt: b.comment === undefined ? '' : comment(b.comment), exp: b.expire_time === undefined ? 0 : time(b.expire_time) }); return saved(json(x, p, s));
  });
  on(`GET ${ROOT}`, x => {
    const { catalog_name: c, schema_name: s } = x.q; if (!c !== !s) wrong('catalog_name and schema_name must be given together.'); if (+x.q.page_size < 0) wrong('page_size must not be negative.'); if (c) AP.find(x, 'SCHEMA', `${c}.${s}`);
    const L = []; for (const k of x.u.cats()) for (const z of x.u.schemas(k)) if (!c || (k.n === lc(c) && z.n === lc(s))) Object.values(z.sec || {}).forEach(o => { const p = [k.n, z.n, o.n]; if (x.u.browse('SECRET', p)) L.push(json(x, p, o)); });
    x.u.log('listSecrets', 'SCHEMA', c ? [lc(c), lc(s)] : ['*']); return AP.page(x, 'secrets', L.sort((a, b) => a.full_name < b.full_name ? -1 : 1), { size: 1000, max: 1000, by: 'page_size' });
  });
  on(`GET ${ROOT}/{full_name}`, x => { const f = find(x); const r = json(x, f.p, f.o); return AP.yes(x.q.include_value) ? saved({ ...r, effective_value: US.read(x.w, f.p, x.as && x.as !== DX.me(x.w) ? x.as : undefined) }) : r; });
  const FIELDS = ['value', 'comment', 'owner', 'expire_time'];
  on(`PATCH ${ROOT}/{full_name}`, x => {
    const f = find(x); const b = x.b.secret || x.b; const m = String(x.q.update_mask || '').split(',').map(k => k.trim()).filter(Boolean); if (!m.length) wrong('update_mask is missing. Use * or a list of these fields: ' + FIELDS.join(', ') + '.');
    const F = m.includes('*') ? FIELDS.filter(k => b[k] !== undefined) : m; const bad = F.find(k => !FIELDS.includes(k)); if (bad) wrong(`update_mask names the field ${bad}. These fields can change: ${FIELDS.join(', ')}.${bad === 'name' ? ' To change the name, create the secret again.' : ''}`); const gap = F.find(k => b[k] === undefined && k !== 'expire_time' && k !== 'comment'); if (gap) wrong(`update_mask names ${gap}, but the request has no value for it.`);
    const o = {}; F.forEach(k => { if (k === 'value') o.v = value(b.value); else if (k === 'comment') o.cmt = b.comment === undefined ? '' : comment(b.comment); else if (k === 'expire_time') o.exp = b.expire_time ? time(b.expire_time) : 0; else { if (!AP.principal(x, b.owner)) stop(404, 'PRINCIPAL_DOES_NOT_EXIST', `Could not find principal with name ${b.owner}`); o.owner = b.owner; } });
    if (F.length) US.change(x.w, f.p, o); return saved(json(x, f.p, f.o));
  });
  on(`DELETE ${ROOT}/{full_name}`, x => { const f = find(x); x.u.drop('SECRET', f.p, { force: AP.yes(x.q.force) }); return saved({}); });

  /* ---------- the command group ---------- */
  const flags = c => Object.fromEntries(['comment', 'expire-time', 'owner'].filter(k => c.f[k] !== undefined).map(k => [k.replace('-', '_'), c.f[k]])); const say = (c, r) => { c.json(r); return 0; }; const parts = l => Object.fromEntries(['name', 'catalog_name', 'schema_name', 'value'].map((k, i) => [k, l[i]]).filter(z => z[1] !== undefined));
  C.group('secrets-uc', 'secret', 'Secrets in the schemas of Unity Catalog', 'Unity Catalog');
  C.own('secrets-uc', 'create-secret|NAME CATALOG_NAME SCHEMA_NAME VALUE|comment expire-time owner|Create a secret in a schema', async (c, a) => say(c, await c.call('POST', ROOT, { body: { ...await c.body(c.f.json), ...parts(a), ...flags(c) } })), { v: 'POST', js: 1 });
  C.own('secrets-uc', 'update-secret|FULL_NAME UPDATE_MASK NAME CATALOG_NAME SCHEMA_NAME VALUE|comment expire-time owner|Change the fields of a secret that UPDATE_MASK names', async (c, [n, m, ...a]) => { if (m === undefined) C.err('FULL_NAME and UPDATE_MASK are needed'); return say(c, await c.call('PATCH', `${ROOT}/${encodeURIComponent(n)}`, { query: { update_mask: m }, body: { ...await c.body(c.f.json), ...parts(a), ...flags(c) } })); }, { v: 'PATCH', js: 1 });
  const V = '2.1/unity-catalog/secrets'; `delete-secret|FULL_NAME||DELETE ${V}/{full_name}|Delete a secret
get-secret|FULL_NAME||GET ${V}/{full_name}|Show a secret without its value
list-secrets||catalog-name limit:i page-size:i schema-name|GET* ${V}|List the secrets of a schema, or all that you can see`.split('\n').forEach(l => C.add('secrets-uc', l));
  Object.assign(C.FL, { 'expire-time': C.FL['expire-time'] || 'When it expires, for example 2027-01-01T00:00:00Z' });
})();
