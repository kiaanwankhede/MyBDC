/* SAP Databricks: rules for the network, without pages.
   IP access lists (one set for the account console, one for every workspace) say from which addresses people may come.
   A network policy belongs to the account and is attached to workspaces. Its ingress part decides who may enter a workspace,
   its egress part which addresses serverless compute may call. What a policy refuses, or would refuse in the dry run mode,
   is written to a log: system.access.inbound_network and system.access.outbound_network.
   State: a.ipl and w.ipl = { on, l: [{ id, n, t: ALLOW | BLOCK, ips, on, at, by, upd, updBy }] }, a.np = { <name>: policy }, w.np = name, a.nlog = { o, i } */
'use strict';
(() => {
  const NET = DX.net = {}; const DEF = NET.DEF = 'default-policy'; const SEEN = new Map(); // what was written to the log a moment ago
  NET.IP = '203.0.113.57'; // the public address of the person in this practice copy, from the range that is reserved for examples
  NET.HOST = 'accounts.cloud.databricks.example'; // the address of the account console and of the interfaces of the account
  const me = () => DX.acts() || S.me.email; NET.who = me; // who makes a change: a person, or a program with a token of its own
  const fail = (code, msg, status = 400) => Object.assign(new Error(msg), { code, status }); NET.fail = fail;
  NET.audit = (a, svc, act, prm) => { if (!a.ws.length) return; const u = DX.uc(a.ws[0]).uc; u.aud = u.aud || []; u.aud.push({ at: Date.now(), who: me(), svc, act, ws: '0', prm }); };

  /* ---------- IPv4 addresses and ranges ---------- */
  NET.range = t => {
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(\d{1,2}))?$/.exec(String(t || '').trim()); if (!m) return null;
    const b = m.slice(1, 5).map(Number); const n = m[5] === undefined ? 32 : +m[5]; if (b.some(x => x > 255) || n > 32) return null;
    const size = 2 ** (32 - n); const lo = Math.floor(b.reduce((s, x) => s * 256 + x, 0) / size) * size; return [lo, lo + size - 1];
  };
  NET.inside = (ip, list) => { const x = NET.range(ip); return !!x && list.some(t => { const r = NET.range(t); return r && x[0] >= r[0] && x[1] <= r[1]; }); };
  NET.split = text => [...new Set(String(text || '').split(/[\s,;]+/).filter(Boolean))];
  NET.ipBad = list => { const b = list.find(t => !NET.range(t)); return !list.length ? 'Enter at least one IP address or range.' : b ? `${b} is not a valid IPv4 address or CIDR range.` : ''; };

  /* ---------- IP access lists ---------- */
  NET.ipl = o => o.ipl || { on: false, l: [] };
  // '' = the lists let this address pass, otherwise the name of the list that blocks it, or * when no list allows it
  NET.refused = (L, ip) => { if (!L.on) return ''; const l = L.l.filter(x => x.on); const b = l.find(x => x.t === 'BLOCK' && NET.inside(ip, x.ips)); if (b) return b.n; const ok = l.filter(x => x.t === 'ALLOW'); return ok.length && !ok.some(x => NET.inside(ip, x.ips)) ? '*' : ''; };
  // a change is made to a copy first: it must keep the limit, and it must not shut out the person who makes it. w is null for the account console
  NET.setIpl = (a, w, change) => {
    const o = w || a; const L = JSON.parse(JSON.stringify(NET.ipl(o))); const out = change(L) || L; const all = L.l.flatMap(x => x.ips);
    if (all.length > 1000) throw fail('QUOTA_EXCEEDED', 'Your IP access lists would hold more than 1000 addresses and ranges. Remove some first.');
    if (NET.refused(L, NET.IP)) throw fail('INVALID_STATE', `Your current IP ${NET.IP} will not be allowed to access the ${w ? 'workspace' : 'account console'} under current configuration`);
    o.ipl = L; save(); return out;
  };
  NET.addIp = (a, w, x) => NET.setIpl(a, w, L => { const r = { id: DX.gid(), n: x.n.trim(), t: x.t, ips: x.ips, on: x.on !== false, at: now(), by: me(), upd: now(), updBy: me() }; L.l.push(r); log1(a, w, 'createIpAccessList', r); return r; });
  NET.chgIp = (a, w, id, x) => NET.setIpl(a, w, L => { const r = L.l.find(y => y.id === id); if (!r) throw fail('RESOURCE_DOES_NOT_EXIST', `IP access list ${id} does not exist`, 404); Object.assign(r, x, { upd: now(), updBy: me() }); log1(a, w, 'updateIpAccessList', r); return r; });
  NET.delIp = (a, w, id) => NET.setIpl(a, w, L => { const i = L.l.findIndex(y => y.id === id); if (i < 0) throw fail('RESOURCE_DOES_NOT_EXIST', `IP access list ${id} does not exist`, 404); const [r] = L.l.splice(i, 1); log1(a, w, 'deleteIpAccessList', r); return r; });
  const log1 = (a, w, act, r) => { const prm = { ipAccessListId: r.id, userId: NET.idOf(a, me()) }; if (w) DX.audit(w, 'accounts', act, prm); else NET.audit(a, 'accounts', act, prm); };

  /* ---------- network policies ----------
     { n, at, by, upd, ing: { mode: ENFORCED | DRY, open, allow: [rule], deny: [rule], priv }, eg: { open, dom: [domain], sto: [{ b: bucket, r: region }], enf: ENFORCED | SOME | DRY, dry: [DBSQL | ML_SERVING], block: [domain] } }
     rule: { id, n: label, t: UI | API, sc: { m: ALL | IN | NOT_IN, l: [scope] }, rw: READ | '', who: ALL | USERS | SPS | SEL, ids, src: ANY | IN | OUT | PARTNER, ips, p: partner } */
  const base = n => ({ n, ing: { mode: 'ENFORCED', open: true, allow: [], deny: [], priv: true }, eg: { open: true, dom: [], sto: [], enf: 'ENFORCED', dry: [], block: [] } });
  NET.fresh = (n = '') => base(n); NET.pol = (a, n) => (a.np || {})[n] || (n === DEF ? base(DEF) : null);
  NET.pols = a => [NET.pol(a, DEF), ...Object.values(a.np || {}).filter(p => p.n !== DEF).sort((x, y) => x.n.localeCompare(y.n))];
  NET.of = w => { const a = DX.accOf(w); return NET.pol(a, w.np || DEF) || NET.pol(a, DEF); };
  NET.used = (a, n) => a.ws.filter(w => (NET.pol(a, w.np || DEF) ? w.np || DEF : DEF) === n);
  NET.SCOPES = [['model-serving', 'Model serving'], ['dashboard', 'Dashboard']]; NET.PARTNERS = ['ChatGPT', 'Claude', 'dbt Cloud', 'GitHub', 'Power BI', 'Salesforce (incl. Tableau Cloud)'];
  const DOM = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/; const under = (h, d) => h === d || h.endsWith('.' + d);
  NET.domBad = d => !d ? 'Enter a domain.' : /^\w+:\/\//.test(d) || /[/:]/.test(d) ? 'Enter only the name of the host, without https:// and without a path.' : !DOM.test(d) ? 'Enter a fully qualified domain name, for example api.example.com.' : '';
  NET.stoBad = b => !b ? 'Enter the name of the bucket.' : !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(b) ? 'A bucket name has 3 to 63 characters: lower-case letters, digits, dots and hyphens.' : '';
  // the first mistake of a policy as text
  NET.bad = (a, P, isNew) => {
    if (!P.n.trim()) return 'Enter a policy name.'; if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(P.n)) return 'A policy name has letters, digits, hyphens and underscores only.';
    if (isNew && NET.pol(a, P.n)) return `A network policy with the name ${P.n} exists already.`; const { ing: I, eg: E } = P;
    if (!I.open && I.deny.length && !I.allow.length) return 'A deny rule is an exception to an allow rule. Add an allow rule first.';
    if (!I.open && I.mode === 'ENFORCED' && !I.allow.length) return 'An enforced policy that restricts public access needs at least one allow rule. Without one nobody could open the workspaces.';
    if (!I.open && I.mode === 'ENFORCED' && I.deny.some(r => r.src === 'ANY' && r.who === 'ALL')) return 'A deny rule that matches all public traffic would lock everybody out.';
    if (E.dom.length > 100) return 'A policy can hold at most 100 allowed domains.'; if (E.sto.length > 100) return 'A policy can hold at most 100 storage destinations.';
    for (const d of E.dom) { const b = E.block.find(x => under(d, x)); if (b) return `The allowed destination ${d} belongs to the blocked destination ${b}.`; }
    return '';
  };
  NET.put = (a, P, isNew) => {
    const m = NET.bad(a, P, isNew); if (m) throw fail('INVALID_PARAMETER_VALUE', m); a.np = a.np || {}; const old = a.np[P.n];
    a.np[P.n] = { ...P, at: old ? old.at : now(), by: old ? old.by : me(), upd: now(), updBy: me() }; NET.audit(a, 'accountsManager', isNew ? 'createNetworkPolicy' : 'updateNetworkPolicy', { network_policy_id: P.n }); save(); return a.np[P.n];
  };
  NET.drop = (a, n) => {
    if (n === DEF) throw fail('INVALID_PARAMETER_VALUE', 'The policy default-policy cannot be deleted.'); if (!NET.pol(a, n)) throw fail('RESOURCE_DOES_NOT_EXIST', `Network policy ${n} does not exist.`, 404);
    const w = NET.used(a, n); if (w.length) throw fail('INVALID_STATE', `The policy ${n} is attached to ${w.map(x => x.name).join(', ')}. Choose another policy for ${w.length === 1 ? 'this workspace' : 'these workspaces'} first.`);
    delete a.np[n]; NET.audit(a, 'accountsManager', 'deleteNetworkPolicy', { network_policy_id: n }); save();
  };
  NET.attach = (a, w, n) => { if (!NET.pol(a, n)) throw fail('RESOURCE_DOES_NOT_EXIST', `Network policy ${n} does not exist.`, 404); if (n === DEF) delete w.np; else w.np = n; NET.audit(a, 'accountsManager', 'updateWorkspaceNetworkOption', { workspace_id: w.id, network_policy_id: n }); save(); };

  /* ---------- connections that go out ---------- */
  const put1 = (a, k, x) => { a.nlog = a.nlog || { o: [], i: [] }; a.nlog[k].push({ id: DX.gid(), at: Date.now(), ...x }); if (a.nlog[k].length > 100) a.nlog[k].splice(0, a.nlog[k].length - 100); save(); };
  NET.guard = w => { const E = NET.of(w).eg; return !E.open || E.block.length > 0; };
  // may serverless compute of this workspace call the host? '' = yes, otherwise the reason. by: DBSQL | General Compute | MLServing;
  // calls to models of other providers and to MCP servers (ext) are tried without blocking only when all products are in the dry run mode
  NET.out = (w, host, by = 'General Compute', ext = false) => {
    if (!NET.guard(w)) return ''; const E = NET.of(w).eg; const h = String(host || '').toLowerCase().replace(/\.$/, ''); if (!h || h === 'localhost' || DX.wsAt(h) === w || (DX.srv && DX.srv.host(h))) return '';
    const hit = E.block.some(d => under(h, d)); if (!hit && (E.open || E.dom.some(d => under(h, d)))) return '';
    const dry = !hit && (E.enf === 'DRY' || (E.enf === 'SOME' && !ext && E.dry.includes({ DBSQL: 'DBSQL', MLServing: 'ML_SERVING' }[by])));
    const k = `${w.id}|${h}|${by}|${dry}`; if (!(Date.now() - SEEN.get(k) < 1e4)) { SEEN.set(k, Date.now()); setTimeout(() => put1(DX.accOf(w), 'o', { ws: w.id, t: NET.range(h) ? 'IP' : 'DNS', d: h, a: dry ? 'DRY_RUN_DENIAL' : 'DROP', by }), 0); }
    return dry ? '' : `Access to ${h} is denied because of the serverless network policy ${NET.of(w).n}`;
  };

  /* ---------- requests that come in ---------- */
  const isSp = p => !String(p).includes('@');
  const fits = (r, who, ip) => r.t === 'UI' && (r.who === 'ALL' || r.who === (isSp(who) ? 'SPS' : 'USERS') || (r.who === 'SEL' && (r.ids || []).includes(who))) && (r.src === 'ANY' || (r.src === 'IN' && NET.inside(ip, r.ips)) || (r.src === 'OUT' && !NET.inside(ip, r.ips)));
  NET.fits = fits;
  // may this person open pages of the workspace? null = yes, otherwise { list } (an IP access list) or { n, rule } (the policy and its deny rule)
  NET.enter = (w, path = '/', who = S.me.email) => {
    const l = NET.refused(NET.ipl(w), NET.IP); if (l) return { list: l === '*' ? '' : l, ip: true }; const P = NET.of(w); const I = P.ing; if (I.open) return null;
    const no = I.deny.find(r => fits(r, who, NET.IP)); if (!no && I.allow.some(r => fits(r, who, NET.IP))) return null;
    const k = `${w.id}|${path}|${P.n}|${P.upd}`; if (!(Date.now() - SEEN.get(k) < 6e4)) { SEEN.set(k, Date.now()); setTimeout(() => put1(DX.accOf(w), 'i', { ws: w.id, p: path, ip: NET.IP, who, o: I.mode === 'DRY' ? 'DRY_RUN_DENIAL' : 'DENIED', r: no ? no.n : null }), 0); }
    return I.mode === 'DRY' ? null : { n: P.n, rule: no ? no.n : '' };
  };

  /* ---------- the two system tables ---------- */
  const lg = (a, k) => (a.nlog || {})[k] || [];
  DX.sys['access.outbound_network'] = (a, cols) => DX.sysRows(cols, lg(a, 'o').map(x => ({ account_id: a.id, workspace_id: x.ws, event_id: x.id, destination_type: x.t, destination: x.d, dns_event: x.t === 'DNS' ? { domain_name: x.d, rcode: 3 } : null, storage_event: null, event_time: x.at, access_type: x.a, network_source_type: x.by })));
  DX.sys['access.inbound_network'] = (a, cols) => DX.sysRows(cols, lg(a, 'i').map(x => ({ account_id: a.id, workspace_id: x.ws, event_id: x.id, request_path: x.p, source: { ip: x.ip, 'private-link': null }, authenticated_as: x.who, event_time: x.at, policy_outcome: x.o, rule_label: x.r })));

  /* ---------- the form of the interfaces ---------- */
  const uid1 = (a, p) => { const u = a.users.find(x => x.mail === p); const s = a.sps.find(x => x.id === p); return u ? { principal_id: u.id, principal_type: 'PRINCIPAL_TYPE_USER' } : { principal_id: s ? NET.spNum(s) : 0, principal_type: 'PRINCIPAL_TYPE_SERVICE_PRINCIPAL' }; };
  NET.spNum = s => DX.num(15, DX.rng('sp' + s.id)); // the numeric ID that stands beside the application ID
  NET.idOf = (a, p) => { const u = a.users.find(x => x.mail === p); const s = a.sps.find(x => x.id === p); const g = a.groups.find(x => x.n === p); return u ? u.id : s ? NET.spNum(s) : g ? g.id : ''; };
  const TYPE = { USERS: 'IDENTITY_TYPE_ALL_USERS', SPS: 'IDENTITY_TYPE_ALL_SERVICE_PRINCIPALS', SEL: 'IDENTITY_TYPE_SELECTED_IDENTITIES' };
  const ruleOut = (a, r) => ({ label: r.n, origin: r.src === 'ANY' ? { all_ip_ranges: true } : r.src === 'PARTNER' ? { managed_client_application: { name: r.p } } : { [r.src === 'IN' ? 'included_ip_ranges' : 'excluded_ip_ranges']: { ip_ranges: r.ips } },
    destination: r.t === 'UI' ? { workspace_ui: { all_destinations: true } } : { workspace_api: { ...(r.sc && r.sc.m === 'IN' ? { scopes: r.sc.l } : r.sc && r.sc.m === 'NOT_IN' ? { excluded_scopes: r.sc.l } : { scopes: ['all-apis'] }), scope_qualifier: r.rw === 'READ' ? 'API_SCOPE_QUALIFIER_READ' : 'API_SCOPE_QUALIFIER_ALL' } },
    ...(r.who === 'ALL' ? {} : { authentication: { identity_type: TYPE[r.who], ...(r.who === 'SEL' ? { identities: r.ids.map(p => uid1(a, p)) } : {}) } }) });
  const ruleIn = (a, x) => {
    const o = x.origin || {}; const d = x.destination || {}; const u = x.authentication || {}; const api = d.workspace_api; const src = o.all_ip_ranges ? 'ANY' : o.managed_client_application ? 'PARTNER' : o.included_ip_ranges ? 'IN' : o.excluded_ip_ranges ? 'OUT' : ''; const ips = ((src === 'IN' ? o.included_ip_ranges : o.excluded_ip_ranges) || {}).ip_ranges || [];
    if (!src) throw fail('INVALID_PARAMETER_VALUE', 'A rule needs an origin.'); if ((src === 'IN' || src === 'OUT') && NET.ipBad(ips)) throw fail('INVALID_PARAMETER_VALUE', NET.ipBad(ips)); if (!api && !d.workspace_ui && !d.all_destinations) throw fail('INVALID_PARAMETER_VALUE', 'A rule needs a destination.');
    const who = Object.keys(TYPE).find(k => TYPE[k] === u.identity_type) || 'ALL'; const ids = (u.identities || []).map(i => { const f = a.users.find(y => String(y.id) === String(i.principal_id)); const s = a.sps.find(y => NET.spNum(y) === String(i.principal_id)); if (!f && !s) throw fail('INVALID_PARAMETER_VALUE', `Principal ${i.principal_id} does not exist.`); return f ? f.mail : s.id; });
    return { id: DX.hex(8), n: x.label || '', t: api ? 'API' : 'UI', ...(api ? { sc: api.excluded_scopes ? { m: 'NOT_IN', l: api.excluded_scopes } : !api.scopes || api.scopes.includes('all-apis') ? { m: 'ALL', l: [] } : { m: 'IN', l: api.scopes }, rw: api.scope_qualifier === 'API_SCOPE_QUALIFIER_READ' ? 'READ' : '' } : {}), who, ...(who === 'SEL' ? { ids } : {}), src, ...(src === 'IN' || src === 'OUT' ? { ips } : {}), ...(src === 'PARTNER' ? { p: o.managed_client_application.name } : {}) };
  };
  NET.json = (a, P) => {
    const E = P.eg; const I = P.ing; const dns = l => l.map(d => ({ destination: d, internet_destination_type: 'DNS_NAME' }));
    const ing = { public_access: { restriction_mode: I.open ? 'FULL_ACCESS' : 'RESTRICTED_ACCESS', ...(I.open ? {} : { allow_rules: I.allow.map(r => ruleOut(a, r)), deny_rules: I.deny.map(r => ruleOut(a, r)) }) }, private_access: { restriction_mode: I.priv ? 'ALLOW_ALL_REGISTERED_ENDPOINTS' : 'RESTRICTED_ACCESS' } };
    return { network_policy_id: P.n, account_id: a.id, egress: { network_access: { restriction_mode: E.open ? 'FULL_ACCESS' : 'RESTRICTED_ACCESS', ...(E.open ? {} : { allowed_internet_destinations: dns(E.dom), allowed_storage_destinations: E.sto.map(s => ({ bucket_name: s.b, region: s.r, storage_destination_type: 'AWS_S3' })), policy_enforcement: { enforcement_mode: E.enf === 'ENFORCED' ? 'ENFORCED' : 'DRY_RUN', ...(E.enf === 'SOME' ? { dry_run_mode_product_filter: E.dry } : {}) } }), ...(E.block.length ? { blocked_internet_destinations: dns(E.block) } : {}) } }, [I.mode === 'DRY' ? 'ingress_dry_run' : 'ingress']: ing };
  };
  // a policy from the body of a request. What the body leaves out is cleared
  NET.parse = (a, n, b) => {
    const P = base(n); const acc = (b.egress || {}).network_access || {}; const doms = k => (acc[k] || []).map(x => { const d = String(x.destination || '').trim().toLowerCase(); const m = NET.domBad(d); if (m) throw fail('INVALID_PARAMETER_VALUE', `${k}: ${m}`); if (x.internet_destination_type && x.internet_destination_type !== 'DNS_NAME') throw fail('INVALID_PARAMETER_VALUE', `${k}: only the type DNS_NAME is supported.`); return d; });
    if (acc.restriction_mode && !/^(FULL|RESTRICTED)_ACCESS$/.test(acc.restriction_mode)) throw fail('INVALID_PARAMETER_VALUE', `restriction_mode: ${acc.restriction_mode} is not one of FULL_ACCESS, RESTRICTED_ACCESS.`);
    const enf = acc.policy_enforcement || {}; const flt = enf.dry_run_mode_product_filter || [];
    P.eg = { open: acc.restriction_mode !== 'RESTRICTED_ACCESS', dom: doms('allowed_internet_destinations'), sto: (acc.allowed_storage_destinations || []).map(s => { const m = NET.stoBad(s.bucket_name); if (m) throw fail('INVALID_PARAMETER_VALUE', m); return { b: s.bucket_name, r: s.region || a.region }; }), enf: enf.enforcement_mode === 'DRY_RUN' ? flt.length ? 'SOME' : 'DRY' : 'ENFORCED', dry: flt.filter(x => /^(DBSQL|ML_SERVING)$/.test(x)), block: doms('blocked_internet_destinations') };
    const dry = !b.ingress && !!b.ingress_dry_run; const i = b.ingress || b.ingress_dry_run || {}; const pub = i.public_access || {}; P.ing = { mode: dry ? 'DRY' : 'ENFORCED', open: pub.restriction_mode !== 'RESTRICTED_ACCESS', allow: (pub.allow_rules || []).map(r => ruleIn(a, r)), deny: (pub.deny_rules || []).map(r => ruleIn(a, r)), priv: (i.private_access || {}).restriction_mode !== 'RESTRICTED_ACCESS' };
    return P;
  };
})();
