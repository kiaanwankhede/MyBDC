/* Domains of the Discover page for programs: /api/2.0/domains (list, create, read, change, delete). The rules are in js/dbx-disc.js.
   The command databricks has no group for them yet: "databricks api get /api/2.0/domains" works. */
'use strict';
(() => {
  const AP = DX.api; const { on, wrong, stop, denied } = AP; const DC = DX.disc; const D = '/api/2.0/domains';
  const people = a => [...a.users.map(u => u.mail), ...a.groups.map(g => g.n), ...a.sps.map(s => s.id)];
  // principals are numbers in this interface
  const nums = (a, L) => L.map(p => DX.net.idOf(a, p)).filter(Boolean).map(AP.big);
  const names = (a, L, f) => { if (!Array.isArray(L)) wrong(`${f} must be a list of ids of users, groups or service principals.`); return L.map(i => people(a).find(p => String(DX.net.idOf(a, p)) === String(i)) || wrong(`${f}: there is no principal with the id ${i}.`)); };
  const J = (x, d) => { const p = DC.get(x.w, DC.up(d.tag) || '-'); return { name: `domains/${d.id}`, domain_id: d.id, tag_key: d.tag, parent_domain_id: p && p.id, subtitle: d.sub || undefined, description: d.desc || undefined, draft: !!d.draft, effective_draft: DC.draft(x.w, d), icon: { name: d.ic, color: d.col }, technical_owner_ids: nums(x.a, d.tech), business_owner_ids: nums(x.a, d.biz), create_time: d.at, update_time: d.upd }; };
  const curator = x => { if (!DC.may(x.w)) denied('You need the permission MANAGE DISCOVER to use this interface.'); };
  const find = x => DC.get(x.w, x.p.id) || stop(404, 'NOT_FOUND', `Domain 'domains/${x.p.id}' does not exist.`);
  // the fields of a request in the form of js/dbx-disc.js
  const READ = { subtitle: b => ({ sub: String(b.subtitle || '') }), description: b => ({ desc: String(b.description || '') }), draft: b => ({ draft: AP.yes(b.draft) }), icon: b => { const i = b.icon || {}; return { ic: i.name || 'ADDRESS_BOOK', col: i.color || DC.COLORS[0] }; }, technical_owner_ids: (b, a) => ({ tech: names(a, b.technical_owner_ids || [], 'technical_owner_ids') }), business_owner_ids: (b, a) => ({ biz: names(a, b.business_owner_ids || [], 'business_owner_ids') }) };

  on(`GET ${D}`, x => { curator(x); const p = x.q.parent_domain_id; const P = p && (DC.get(x.w, p) || stop(404, 'NOT_FOUND', `Domain 'domains/${p}' does not exist.`)); return AP.page(x, 'domains', (P ? DC.kids(x.w, P.tag) : DC.all(x.w)).map(d => J(x, d)), { by: 'page_size', size: 1000, max: 1000 }); });
  on(`POST ${D}`, x => {
    AP.need(x.b, 'tag_key'); const tag = String(x.b.tag_key); const p = x.b.parent_domain_id; if (p) { const P = DC.get(x.w, p) || stop(404, 'NOT_FOUND', `Domain 'domains/${p}' does not exist.`); if (DC.up(tag) !== P.tag) wrong(`tag_key '${tag}' does not fit the parent. The tag of a subdomain is '${P.tag}/<name>'.`); }
    const id = x.q.domain_id || x.b.domain_id; if (id && !/^[\w-]{1,128}$/.test(id)) wrong('domain_id can have letters, digits, - and _.');
    return J(x, DC.mk(x.w, { tag, id, ...Object.assign({}, ...Object.keys(READ).filter(k => k !== 'draft' && x.b[k] !== undefined).map(k => READ[k](x.b, x.a))), draft: x.b.draft === undefined || AP.yes(x.b.draft) }));
  });
  on(`GET ${D}/{id}`, x => { curator(x); return J(x, find(x)); });
  on(`PATCH ${D}/{id}`, x => {
    const d = find(x); let M = String(x.q.update_mask || '').split(',').map(s => s.trim().replace(/[A-Z]/g, c => '_' + c.toLowerCase())).filter(Boolean); if (!M.length) wrong('The query parameter update_mask is missing. It names the fields to change, for example subtitle,icon.'); if (M.includes('*')) M = Object.keys(READ).filter(k => x.b[k] !== undefined);
    const o = {}; M.forEach(m => { const k = m.split('.')[0]; if (!READ[k]) wrong(`update_mask: ${m} cannot be changed. Use ${Object.keys(READ).join(', ')}.`); Object.assign(o, READ[k](k === 'icon' ? { icon: { name: d.ic, color: d.col, ...(x.b.icon || {}) } } : x.b, x.a)); }); return J(x, DC.set(x.w, d, o));
  });
  on(`DELETE ${D}/{id}`, x => { DC.del(x.w, find(x)); return {}; });
})();
