/* Domains of the Discover page of SAP Databricks (the model; the pages are in js/dbx-disc-ui.js, the REST calls in js/dbx-api-disc.js).
   A domain groups objects by business area. It is built on a governed tag: every object that has the tag, or gets it from its schema or
   catalog, belongs to the domain. A subdomain has the tag "<tag of the parent>/<name>", up to five levels.
   State of the account: a.disc = {
     dom: [{ id, tag, n (display name), sub, desc, ic, col, tech: [], biz: [], draft, at, by, upd, updBy, add: [{ k, at }] (objects added with the dialog) }],
     acl: { '': [principals with MANAGE DISCOVER], <tag>: [principals with MANAGE DOMAIN: this domain and everything below] },
     lay: { '' (Discover page) or <tag>: { pub: [section], subs: [tags of the subdomains that are shown], dr: [section] (draft), at, by } } }
   section: { id: 'dom' | 'sub' | 'new' | 'ai' | 't:<type>' or an own id, hid; own sections: k: 'q' (search) or 'm' (chosen by hand), t, s, q (query text), pins: [key], items: [key] }
   key of an object: <type>|<id> */
'use strict';
(() => {
  const lc = s => String(s || '').toLowerCase(); const GEN = 'system.general_domain'; const MAX = 5;
  const DC = DX.disc = { GEN, MAX };
  const fail = (code, msg, status = 400) => { throw Object.assign(new Error(msg), { code, status }); };

  /* ---------- names ---------- */
  // icons that a domain can have: name in the REST API -> icon of this app
  DC.ICONS = Object.fromEntries('ADDRESS_BOOK book-user ALARM alarm-clock ARROWS_IN shrink ATOM atom BALLOON party-popper BANK landmark BARRICADE construction BASKET shopping-basket BRIDGE route CACTUS tree-palm CALL_BELL concierge-bell CARROT carrot CHART_PIE_SLICE chart-pie CITY building-2 CLOUD cloud COINS coins COMPASS_ROSE compass CRANE_TOWER forklift CROWN crown CUBE_TRANSPARENT box FADERS sliders-vertical FLAG_BANNER_FOLD flag FLAG_CHECKERED flag-triangle-right GAVEL gavel HAMBURGER sandwich HEAD_CIRCUIT brain-circuit HOURGLASS_HIGH hourglass INTERSECT_THREE blend MICROSCOPE microscope MOON_STARS moon-star PACKAGE package PARACHUTE plane PEPPER flame PIGGY_BANK piggy-bank PILL pill PLANET orbit PLANT sprout PLUGS_CONNECTED plug POPCORN popcorn PRESENTATION_CHART presentation PUZZLE_PIECE puzzle RAINBOW rainbow RANKING medal RECEIPT receipt ROCKET rocket RULER ruler SAILBOAT sailboat SCALES scale SCAN_SMILEY scan-face SCROLL scroll SHIELD_CHECKERED shield-check SNEAKER footprints SNOWFLAKE snowflake SOLAR_ROOF sun SPEEDOMETER gauge STAMP stamp STEPS chart-no-axes-column STRATEGY target SWORD sword TELEVISION_SIMPLE tv TENT tent TICKET ticket TRACTOR tractor TRAFFIC_CONE traffic-cone TRAIN train-front TREE_EVERGREEN tree-pine TREE_STRUCTURE network TROLLEY_SUITCASE luggage TROPHY trophy TRUCK_TRAILER truck USERS_THREE users-round VECTOR_THREE axis-3d'.split(' ').reduce((a, x, i, l) => (i % 2 ? a : [...a, [x, l[i + 1]]]), []));
  DC.COLORS = ['#5F7281', '#077A9D', '#3D7BE0', '#6E56CF', '#A8518A', '#C0392B', '#CF7A00', '#7C7A2B', '#1C8A5B', '#8D6E63'];
  const up = DC.up = t => (t.includes('/') ? t.slice(0, t.lastIndexOf('/')) : ''); const last = DC.last = t => t.slice(t.lastIndexOf('/') + 1); const depth = DC.depth = t => t.split('/').length;
  const name = DC.name = d => d.n || (d.tag === GEN ? 'General' : last(d.tag));
  const under = DC.under = (tag, t) => t.startsWith(tag + '/');

  /* ---------- the domains ---------- */
  const of = DC.of = w => { const a = DX.accOf(w); const d = a.disc = a.disc || {}; d.dom = d.dom || []; d.acl = d.acl || {}; d.lay = d.lay || {}; if (!d.dom.some(x => x.tag === GEN)) d.dom.unshift({ id: 'general', tag: GEN, n: '', sub: '', desc: '', ic: 'CITY', col: DC.COLORS[0], tech: [], biz: [], at: a.at, upd: a.at, by: '' }); return d; };
  const get = DC.get = (w, x) => of(w).dom.find(d => d.tag === x || d.id === x); const kids = DC.kids = (w, tag) => all(w).filter(d => (tag ? up(d.tag) === tag : depth(d.tag) === 1));
  // names from the top to this domain
  const trail = DC.trail = (w, tag) => { const out = []; for (let t = tag; t; t = up(t)) { const d = get(w, t); out.unshift({ tag: t, n: d ? name(d) : last(t) }); } return out; }; DC.path = (w, tag, s = ' / ') => trail(w, tag).map(x => x.n).join(s);
  const all = DC.all = w => { const key = d => trail(w, d.tag).map(x => lc(x.n)).join('\u0001'); return of(w).dom.map(d => [key(d), d]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(x => x[1]); };
  // a domain is a draft when it or a domain above it is not published
  const draft = DC.draft = (w, d) => !!d.draft || (!!up(d.tag) && (x => !!x && draft(w, x))(get(w, up(d.tag))));

  /* ---------- who may do what ---------- */
  const who = w => { const a = DX.accOf(w); const m = DX.me(w); return [m, ...DX.groupsOf(a, m), 'account users']; };
  const has = (w, k) => (l => who(w).some(p => l.includes(p)))(of(w).acl[k] || []);
  // curator of everything (no tag) or of one domain
  const may = DC.may = (w, tag = '') => { if (DX.accAdmin(DX.accOf(w)) || DX.isAdmin(w) || has(w, '')) return true; for (let t = tag; t; t = up(t)) if (has(w, t)) return true; return false; };
  DC.mayGrant = w => DX.accAdmin(DX.accOf(w));
  const need = (w, tag, what) => { if (!may(w, tag)) fail('PERMISSION_DENIED', `You need the permission ${tag ? 'MANAGE DOMAIN on this domain or ' : ''}MANAGE DISCOVER to ${what}.`, 403); };
  // the domains that the user sees: published ones, and drafts for their curators
  const seen = DC.seen = w => all(w).filter(d => !draft(w, d) || may(w, d.tag));
  DC.grant = (w, tag, p, yes) => { if (!DC.mayGrant(w)) fail('PERMISSION_DENIED', 'Only account admins can change the permissions of the Discover page.', 403); const o = of(w); const l = new Set(o.acl[tag] || []); if (yes) l.add(p); else l.delete(p); o.acl = { ...o.acl, [tag]: [...l] }; if (!l.size) delete o.acl[tag]; };

  /* ---------- objects of a domain ---------- */
  // tags whose objects stand on the page of a domain: its own and the ones of its direct subdomains
  DC.tags = (w, tag, own) => [tag, ...(own ? [] : of(w).dom.filter(d => up(d.tag) === tag && (!draft(w, d) || may(w, d.tag))).map(d => d.tag))];
  // a domain by what somebody typed after "domain:": the tag, the path of the names or the name
  DC.byText = (w, s) => { const q = lc(s).replace(/\s*\/\s*/g, '/'); const L = seen(w); return L.find(d => lc(d.tag) === q) || L.find(d => lc(DC.path(w, d.tag, '/')) === q) || L.find(d => lc(name(d)) === q); };
  // domains of an object by its tags
  DC.ofTags = (w, tags) => { const L = seen(w); return L.filter(d => d.tag in (tags || {})); };
  DC.key = x => `${x.t}|${x.id}`;

  /* ---------- change ---------- */
  const audit = (w, act, prm) => DX.audit(w, 'domains', act, prm); const stamp = (w, d) => { d.upd = new Date().toISOString(); d.updBy = DX.me(w); };
  // siblings must not share a name; tag names count too, also when a display name is set
  const nameBad = DC.nameBad = (w, parent, n, id) => { const q = lc(n); if (!q) return ''; if (!parent && q === 'general') return 'The name "General" belongs to the default domain.'; const x = of(w).dom.find(d => d.id !== id && up(d.tag) === parent && [lc(d.n), lc(last(d.tag))].includes(q)); return x ? `The ${parent ? 'subdomain' : 'domain'} "${name(x)}" already uses this name.` : ''; };
  const chkText = o => { if ((o.sub || '').length > 280) fail('INVALID_PARAMETER_VALUE', 'The subtitle can have at most 280 characters.'); if ((o.desc || '').length > 4096) fail('INVALID_PARAMETER_VALUE', 'The description can have at most 4096 characters.'); if (o.ic && !DC.ICONS[o.ic]) fail('INVALID_PARAMETER_VALUE', `The icon ${o.ic} does not exist.`); if (o.col && !/^#[0-9a-f]{6}$/i.test(o.col)) fail('INVALID_PARAMETER_VALUE', 'Write the color as #RRGGBB.'); };
  // o: { tag, isNew (create the governed tag), id, n, sub, desc, ic, col, tech, biz, draft }
  DC.mk = (w, o) => {
    const u = DX.uc(w); const tag = o.tag; const p = up(tag); need(w, p, p ? 'create a subdomain here' : 'create a domain'); chkText(o);
    if (p && !get(w, p)) fail('NOT_FOUND', `The domain "${p}" does not exist. Create it first.`, 404); if (p === GEN || under(GEN, tag)) fail('INVALID_PARAMETER_VALUE', 'The default domain cannot have subdomains.'); if (depth(tag) > MAX) fail('INVALID_PARAMETER_VALUE', `Domains can have at most ${MAX} levels.`);
    if (get(w, tag)) fail('RESOURCE_ALREADY_EXISTS', `The tag "${tag}" is already used by a domain.`, 409); if (DXT.SYS[tag]) fail('INVALID_PARAMETER_VALUE', `"${tag}" is a system tag. Use a governed tag of your account.`); if (o.id && get(w, o.id)) fail('RESOURCE_ALREADY_EXISTS', `A domain with the id "${o.id}" already exists.`, 409);
    const e = nameBad(w, p, last(tag)) || nameBad(w, p, o.n); if (e) fail('RESOURCE_ALREADY_EXISTS', e, 409);
    if (o.isNew) u.mkGtag(tag, { cmt: o.sub || `Domain ${last(tag)} of the Discover page` }); else if (!u.gt(tag)) fail('INVALID_PARAMETER_VALUE', `The governed tag "${tag}" does not exist. Create the tag first.`);
    const now = new Date().toISOString(); const d = { id: o.id || DX.gid(), tag, n: o.n || '', sub: o.sub || '', desc: o.desc || '', ic: o.ic || 'ADDRESS_BOOK', col: o.col || DC.COLORS[0], tech: o.tech || [], biz: o.biz || [], draft: o.draft !== false, at: now, by: DX.me(w), upd: now, updBy: DX.me(w) }; of(w).dom.push(d);
    audit(w, 'createDomain', { domain_id: d.id, draft: String(d.draft), icon: d.ic, tag_key: tag }); return d;
  };
  DC.set = (w, d, o) => { need(w, d.tag, 'change this domain'); chkText(o); if (d.tag === GEN && ((o.n !== undefined && o.n !== d.n) || o.draft)) fail('INVALID_PARAMETER_VALUE', 'The default domain cannot be renamed or set to draft.'); if (o.n && o.n !== d.n) { const e = nameBad(w, up(d.tag), o.n, d.id); if (e) fail('RESOURCE_ALREADY_EXISTS', e, 409); } Object.assign(d, o); if (!d.draft) delete d.draft; stamp(w, d); audit(w, 'updateDomain', { domain_id: d.id, draft: String(!!d.draft), icon: d.ic }); return d; };
  DC.below = (w, d) => all(w).filter(x => under(d.tag, x.tag));
  // removes the domain with everything below it; the governed tags and the objects stay
  DC.del = (w, d) => { need(w, d.tag, 'remove this domain'); if (d.tag === GEN) fail('INVALID_PARAMETER_VALUE', 'The default domain cannot be removed.'); const o = of(w); const L = [d, ...DC.below(w, d)]; L.forEach(x => { o.dom.splice(o.dom.indexOf(x), 1); delete o.acl[x.tag]; delete o.lay[x.tag]; audit(w, 'deleteDomain', { domain_id: x.id }); }); return L.length; };
  // the kinds of objects that can have the tag of a domain
  DC.TAG = ['catalog', 'schema', 'table', 'volume', 'function', 'model', 'notebook'];
  // sets or removes the tag of a domain on an object
  DC.put = (w, d, x, yes) => { const u = DX.uc(w); const val = o => { const t = { ...(o || {}) }; if (yes) t[d.tag] = ''; else delete t[d.tag]; return t; };
    if (x.t === 'notebook') { const o = DX.ob.get(w, x.id); DX.ob.tagSet(w, o, val(o.tg)); } else { const p = String(x.id).split('.'); const K = x.t.toUpperCase(); u.setMeta(K, p, { tags: val(u.get(K, p).tags) }); }
    d.add = (d.add || []).filter(y => y.k !== DC.key(x)); if (yes) d.add = [{ k: DC.key(x), at: Date.now() }, ...d.add].slice(0, 12); if (!d.add.length) delete d.add; };

  /* ---------- sections of a page ---------- */
  const T1 = ['table', 'notebook', 'model', 'query', 'job', 'agent']; const T2 = ['table', 'model', 'notebook', 'volume', 'function', 'schema', 'catalog'];
  DC.std = key => (key ? ['sub', 'new', ...T2.map(t => 't:' + t)] : ['dom', 'ai', ...T1.map(t => 't:' + t)]).map(id => ({ id }));
  // the layout: saved sections, and standard sections that came later at the end
  DC.lay = (w, key, dr) => { const l = of(w).lay[key]; const s = (l && ((dr && l.dr) || l.pub)) || null; if (!s) return DC.std(key); return [...s, ...DC.std(key).filter(x => !s.some(y => y.id === x.id))].map(x => ({ ...x })); };
  DC.hasDraft = (w, key) => !!((of(w).lay[key] || {}).dr);
  DC.saveLay = (w, key, sec, pub) => { need(w, key, 'change this page'); const o = of(w); const l = { ...(o.lay[key] || {}) }; const L = sec.map(x => ({ ...x })); const prm = { name: key ? `domains/${get(w, key).id}` : 'home', sections: String(L.filter(x => !x.hid).length) };
    if (pub) { l.pub = L; delete l.dr; l.at = Date.now(); l.by = DX.me(w); if (key) { l.subs = kids(w, key).map(d => d.tag); const d = get(w, key); if (d.draft) DC.set(w, d, { draft: false }); } } else l.dr = L; o.lay = { ...o.lay, [key]: l }; DX.audit(w, 'discover', pub ? 'updateDiscoverPagePublished' : 'updateDiscoverPageDraft', prm); };
  // subdomain cards: a new one is shown to everybody after its parent was published again
  DC.shown = (w, tag) => { const l = of(w).lay[tag]; return kids(w, tag).filter(d => (!draft(w, d) && (!l || !l.subs || l.subs.includes(d.tag))) || may(w, d.tag)); };
  DC.waits = (w, d) => { const l = of(w).lay[up(d.tag)]; return !!up(d.tag) && !draft(w, d) && !!(l && l.subs) && !l.subs.includes(d.tag); };

  /* ---------- samples ---------- */
  DX.ob.seed('discover', w => {
    if (!w.sample || w.name !== 'bestrun-ml') return; const a = DX.accOf(w); const uc = DX.uc(w).uc; const o = of(w); const day = d => Math.min(Date.now() - 6e4, Date.UTC(2026, 11, d, 8, 40)); const iso = d => new Date(day(d)).toISOString(); const p = n => (a.users.find(x => lc(x.name).startsWith(n)) || a.users[0]).mail; const by = p('alex'); uc.gtags = uc.gtags || {};
    const mk = (id, tag, d, x) => { if (!uc.gtags[tag]) uc.gtags[tag] = { id: DX.gid(), cmt: x.sub, vals: [], at: day(d), by, upd: day(d), updBy: by, grants: { [by]: ['MANAGE'] } }; if (!o.dom.some(y => y.tag === tag)) o.dom.push({ id, tag, n: '', desc: '', tech: [by], biz: [], at: iso(d), by, upd: iso(d), updBy: by, ...x }); };
    mk('5b0c2f1e-7a43-4d7e-9f0b-1c6de2a90a11', 'Finance', 9, { sub: 'Company codes, cash, invoices and plans of BestRun', ic: 'BANK', col: '#077A9D', biz: [p('dana')], desc: 'Data and models of the finance department.\n\n- **Start with** the shared data products *Company Code* and *Cash Flow* from SAP Business Data Cloud.\n- Tables with the badge *Certified* are checked every month.\n- Questions about figures: ask a business contact. Questions about tables and jobs: ask a technical contact.' });
    mk('8e1d64a7-02c9-4b55-8f3e-73b1d0f4c922', 'Finance/Cash Management', 9, { sub: 'Bank accounts, incoming and outgoing payments, forecast', ic: 'COINS', col: '#1C8A5B', biz: [p('dana')], desc: 'Cash flows of all company codes with the forecast for the next weeks.' });
    mk('c3a97d20-6f18-4e0c-a5d4-2e8bb7c61d33', 'Finance/Invoices', 10, { sub: 'Incoming invoices and what was read from them', ic: 'RECEIPT', col: '#3D7BE0', desc: '' });
    mk('17f0b6cd-e4a2-49c1-8d76-95a3f20e7b44', 'Procurement', 10, { sub: 'Suppliers, contacts and purchasing', ic: 'TRUCK_TRAILER', col: '#CF7A00', biz: [p('sam')], desc: 'Everything about the suppliers of BestRun. The contact data is personal data: use it only for purchasing.' });
    mk('a64e8f35-91bb-4f27-b0c8-6d2714ce5f55', 'IT Services', 18, { sub: 'Service desk, language models and tools', ic: 'CALL_BELL', col: '#6E56CF', draft: true, desc: '' });
    const g = get(w, GEN); if (!g.sub) Object.assign(g, { sub: 'Rules and policies for all employees' }); const tag = (box, k) => { if (box) box.tags = { [k]: '', ...(box.tags || {}) }; }; const sch = (c, s) => ((uc.cats[c] || {}).sch || {})[s]; const far = (n, k) => { const x = uc.ovl[n] = uc.ovl[n] || {}; x.tags = { [k]: '', ...(x.tags || ((DX.uc(w).cat(n, true) || {}).tags) || {}) }; };
    tag(sch('bestrun_ml', 'clustering'), 'Finance'); tag(sch('bestrun_finance', 'planning'), 'Finance'); tag(sch('bestrun_ml', 'cash_flow'), 'Finance/Cash Management'); tag(sch('bestrun_ml', 'invoices'), 'Finance/Invoices'); tag(sch('bestrun_ml', 'procurement'), 'Procurement'); tag(sch('bestrun_ml', 'policies'), GEN); tag(sch('bestrun_ml', 'gateway'), 'IT Services');
    if (DX.uc(w).cat('companycode_share', true)) far('companycode_share', 'Finance'); if (DX.uc(w).cat('cashflow_share', true)) far('cashflow_share', 'Finance/Cash Management'); DX.uc(w).bump();
    // notebooks that were made before the domains existed; new ones get the tag when they are made
    const nb = (i, k) => { const x = (w.obj || {})[i]; if (x) x.tg = { [k]: '', ...(x.tg || {}) }; }; const M = DX.SAM; [['clu', 'Finance'], ['cash', 'Finance/Cash Management'], ['fcst', 'Finance/Cash Management'], ['policy', GEN]].forEach(([k, t]) => { if (M[k]) nb(M[k].id, t); });
  });
})();
