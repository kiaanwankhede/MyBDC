/* SAP Databricks: accounts and workspaces, the frame (top bar and side menu), log in, home and Recents.
   Every SAP Databricks system of SAP for Me is one Databricks account. Its workspaces share one Unity Catalog metastore.
   Pages register themselves with DX.page(); the side menu shows the pages that exist. */
'use strict';
(() => {
  const { on, svg, btn, link, tag, av, inp, menu, note, paint } = DX;

  /* ---------- accounts and workspaces ---------- */
  // a small random generator with a fixed start, so the sample ids are the same for everybody
  DX.rng = seed => { let a = 0; for (const c of String(seed)) a = (a * 31 + c.charCodeAt(0)) >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hex = (r, n) => Array.from({ length: n }, () => (r() * 16 | 0).toString(16)).join('');
  DX.gid = r => { const f = r || Math.random; return `${hex(f, 8)}-${hex(f, 4)}-4${hex(f, 3)}-${'89ab'[f() * 4 | 0]}${hex(f, 3)}-${hex(f, 12)}`; };
  DX.num = (n = 16, r = Math.random) => String(1 + (r() * 9 | 0)) + Array.from({ length: n - 1 }, () => r() * 10 | 0).join('');
  DX.hex = (n, r = Math.random) => hex(r, n);
  // data centre of SAP -> cloud and region of the SAP Databricks account
  const REGION = { eu10: 'aws:eu-central-1', eu11: 'aws:eu-central-1', us10: 'aws:us-east-1', us11: 'aws:us-west-2', ap10: 'aws:ap-southeast-2', ap11: 'aws:ap-southeast-1', jp10: 'aws:ap-northeast-1', ca10: 'aws:ca-central-1', br10: 'aws:sa-east-1', in30: 'gcp:asia-south1', eu20: 'azure:westeurope', us20: 'azure:westus2', us21: 'azure:eastus', ap21: 'azure:southeastasia', eu30: 'gcp:europe-west3', us30: 'gcp:us-central1', sa30: 'gcp:me-central2' };
  const PREF = { theme: 'light', navOpen: true };
  const st = () => { if (!S.dbx) S.dbx = { v: 1, acc: {}, in: false, last: '', pref: {} }; Object.keys(PREF).forEach(k => { if (S.dbx.pref[k] === undefined) S.dbx.pref[k] = PREF[k]; }); return S.dbx; };
  DX.st = st; DX.pref = () => st().pref;
  const systems = () => S.systems.filter(x => x.type === T_DBX);
  DX.acc = id => { const s = st(); const sys = S.systems.find(x => x.id === id); if (!sys) return null; if (!s.acc[id]) { s.acc[id] = seedAcc(sys); save(); } return s.acc[id]; };
  const seedAcc = sys => { const r = DX.rng('acc-' + sys.name); const sample = sys.id === 'dbx'; const [cloud, region] = (REGION[sys.dc] || REGION.eu10).split(':'); const at = sample ? '2026-08-03T07:48:00Z' : now(); const names = TARGETS[T_DBX][1][sys.id] || TARGETS[T_DBX][2];
    const users = (sample ? S.users : S.users.filter(u => u.id === S.me.id)).map(u => ({ id: DX.num(16, r), mail: u.email, name: u.name, active: u.active !== false, admin: u.id === S.me.id, src: u.id === S.me.id ? 'Account owner' : 'SAP Cloud Identity Services', at }));
    const a = { sys: sys.id, id: DX.gid(r), name: sample ? 'bestrun' : slug(sys.name), cloud, region, at, meta: { id: DX.gid(r), name: `metastore_${cloud}_${region.replace(/-/g, '_')}`, owner: 'System user' }, users, sps: sample ? [{ id: DX.gid(r), name: 'bestrun-job-runner', at: '2026-09-02T08:00:00Z', active: true }] : [],
      groups: sample ? [{ id: DX.num(15, r), n: 'data-scientists', src: 'SAP Cloud Identity Services', at, m: ['alex.archer@bestrun.example', 'sam.ito@bestrun.example'] }, { id: DX.num(15, r), n: 'finance-analysts', src: 'SAP Cloud Identity Services', at, m: ['dana.cole@bestrun.example', 'sam.ito@bestrun.example'], asm: ['alex.archer@bestrun.example'] }] : [], ws: [] };
    a.ws = names.map((n, i) => ({ id: DX.num(16, r), key: n, name: n, host: `dbc-${hex(r, 8)}-${hex(r, 4)}.cloud.databricks.example`, at, sample, label: null, mem: Object.fromEntries(users.filter(u => u.active).map(u => [u.mail, u.admin ? 'admin' : 'user'])), set: {}, rec: [], fav: [] }));
    if (sample) { const [ml, fi] = a.ws; ml.mem['data-scientists'] = 'user'; ml.mem[a.sps[0].id] = 'user'; if (fi) { fi.mem['finance-analysts'] = 'user'; fi.mem[a.sps[0].id] = 'user'; } a.sps[0].by = S.me.email; a.sps[0].mgr = [S.me.email]; a.sps[0].usr = ['data-scientists']; }
    // a name can exist in two accounts; the address of the page must still be unique
    const taken = new Set(Object.values(S.dbx.acc).flatMap(x => x.ws.map(w => w.key))); a.ws.forEach(w => { let k = w.name; let n = 2; while (taken.has(k)) k = `${w.name}-${n++}`; w.key = k; taken.add(k); });
    return a; };
  // a workspace that exists in the formation but not here yet (new systems, workspaces made in the account console)
  DX.allWs = () => systems().flatMap(s => { const a = DX.acc(s.id); return a.ws.map(w => ({ w, a, s })); });
  DX.wsAt = host => (DX.allWs().find(x => x.w.host === host) || {}).w || null; // the workspace with this address
  DX.find = key => DX.allWs().find(x => x.w.key === key) || null;
  DX.userName = mail => { if (!mail) return '-'; if (mail === 'System user') return mail; for (const a of Object.values(st().acc)) { const u = a.users.find(x => x.mail === mail) || a.sps.find(x => x.id === mail); if (u) return u.name; } return mail; };
  DX.who = mail => `<span class="dwho">${av(DX.userName(mail), 20)}<span>${esc(mail === S.me.email ? S.me.email : mail)}</span></span>`;

  /* ---------- identities: users, service principals and groups. w.mem holds who is assigned to a workspace ---------- */
  const accOf = w => Object.values(st().acc).find(a => a.ws.includes(w)); DX.accOf = accOf;
  // every group somebody belongs to, also through other groups
  DX.groupsOf = (a, p) => { const out = []; const walk = x => a.groups.forEach(g => { if (g.m.includes(x) && !out.includes(g.n)) { out.push(g.n); walk(g.n); } }); walk(p); return out; };
  const permOf = (w, p) => { const l = [p, ...DX.groupsOf(accOf(w), p)].map(x => w.mem[x]); return l.includes('admin') ? 'admin' : l.some(Boolean) ? 'user' : ''; }; DX.perm = permOf;
  // roles are groups of the workspace: members can assume them, and everybody with the permission Assume
  DX.roles = (w, p = S.me.email) => { if (DX.preview && !DX.preview(w, 'rbac')) return []; const a = accOf(w); const mine = [p, ...DX.groupsOf(a, p)]; return a.groups.filter(g => w.mem[g.n] && (mine.includes(g.n) || (g.asm || []).some(x => mine.includes(x)))).map(g => g.n); };
  DX.role = w => { const r = w && st().as && st().as[w.key]; return r && DX.roles(w).includes(r) ? r : ''; };
  DX.setRole = (w, n) => { const s = st(); s.as = s.as || {}; if (n) s.as[w.key] = n; else delete s.as[w.key]; save(); if (DX.uc) DX.uc(w).bump(); };
  // the identity that acts: a program with a token of its own (only while its request is answered), the assumed role, otherwise the user
  let act = ''; DX.acts = () => act; DX.asWho = (p, f) => { const old = act; act = p; try { return f(); } finally { act = old; } };
  DX.me = (w = C && C.ws) => act || DX.role(w) || S.me.email; DX.isAdmin = w => permOf(w, DX.me(w)) === 'admin';
  // entitlements in a workspace, own ones and those of the groups; admins have all of them
  const ENT = { 'workspace-access': 'Workspace access', 'databricks-sql-access': 'Databricks SQL access', 'workspace-consume': 'Consumer access', 'allow-cluster-create': 'Allow unrestricted cluster creation' }; DX.ENT = ENT; const ENT0 = ['workspace-access', 'databricks-sql-access'];
  DX.entOwn = (w, p) => w.mem[p] === 'admin' ? Object.keys(ENT) : w.mem[p] ? (w.ent && w.ent[p]) || ENT0 : [];
  DX.entVia = (w, p) => { const o = {}; DX.groupsOf(accOf(w), p).forEach(g => DX.entOwn(w, g).forEach(e => { o[e] = o[e] || g; })); return o; };
  DX.can = (w, e, p = DX.me(w)) => permOf(w, p) === 'admin' || DX.entOwn(w, p).includes(e) || !!DX.entVia(w, p)[e];

  /* ---------- pages ---------- */
  // def: { title(c), draw(c) -> html | { html, title }, after(c), full (no padding) }
  DX.page = (route, def) => { DX.pages[route] = def; };
  const NAV = [['workspace', 'Workspace', 'notebook'], ['recents', 'Recents', 'clock'], ['explore', 'Catalog', 'shapes'], ['jobs', 'Jobs & Pipelines', 'jobs'], ['discover', 'Discover', 'compass'],
    'SQL', ['sql/editor', 'SQL Editor', 'sqled'], ['sql/queries', 'Queries', 'queries'], ['sql/alerts', 'Alerts', 'bell'], ['sql/history', 'Query History', 'history'], ['sql/warehouses', 'SQL Warehouses', 'cloud-db'],
    'AI/ML', ['ml/playground', 'Playground', 'sparkles'], ['ml/agents', 'Agents', 'agents'], ['ml/gateway', 'AI Gateway', 'gateway'], ['ml/experiments', 'Experiments', 'flask-conical'], ['ml/features', 'Features', 'layers-2'], ['ml/models', 'Models', 'models'], ['ml/serving', 'Serving', 'cloud-model']];
  // pages that need an entitlement: SQL pages the SQL access, notebooks, jobs and machine learning the workspace access
  const allowed = (w, r) => (r === 'discover' ? DX.preview(w, r) : /^(recents|explore)$/.test(r)) || r !== 'discover' && ( DX.can(w, r.startsWith('sql/') ? 'databricks-sql-access' : 'workspace-access') || (r === 'ml/playground' && DX.can(w, 'databricks-sql-access'))); DX.allowed = allowed;
  const NAVOF = { search: '', settings: '', 'genie-code': '', editor: 'workspace', 'sql/lineage': 'sql/queries', 'ml/compare-runs': 'ml/experiments', 'ml/forecast': 'ml/experiments', 'compute/ai-search': 'sql/warehouses', 'compute/create-index': 'explore' }; // pages without an own menu entry
  let C = null; DX.ctx = () => C; const mayEnter = w => !(w.prov > Date.now()) && (!!permOf(w, S.me.email) || DX.roles(w).length > 0); DX.mayEnter = mayEnter;
  const ctxOf = ctx => { const f = DX.find(ctx.parts[0]); if (!f) return null; const p = ctx.parts.slice(1); let route = 'home'; let rest = []; if (p.length) { if (p[1] && DX.pages[p[0] + '/' + p[1]]) { route = p[0] + '/' + p[1]; rest = p.slice(2); } else { route = p[0]; rest = p.slice(1); } }
    const base = '#/dbx/' + encodeURIComponent(f.w.key); return { ws: f.w, acc: f.a, sys: f.s, base, route, parts: rest, q: ctx.q, hash: ctx.hash, href: r => base + (r ? '/' + r : '') }; };
  DX.href = (r, w) => `#/dbx/${encodeURIComponent((w || (C && C.ws) || {}).key || '')}${r ? '/' + r : ''}`;
  DX.go = (r, w) => go(DX.href(r, w));
  DX.enc = s => encodeURIComponent(s);
  // start page after a click on an SAP Databricks system in the cockpit or in SAP for Me
  DX.entry = sysId => { const a = DX.acc(sysId); return a && a.ws.length === 1 && st().in ? '#/dbx/' + a.ws[0].key : '#/dbx?sys=' + sysId; };

  // words of the menus in the language of the user
  const L1 = t => ((DX.WORDS || {})[st().pref.lang] || {})[t] || t;
  let pageKey = '';
  // light or dark look of the page
  DX.look = () => { const t = st().pref.theme; document.body.dataset.dtheme = t === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' : t; };
  DX.leave = () => { C = null; }; // the account console belongs to no workspace
  let soon = 0; Products.dbx = {
    title: 'SAP Databricks', homeHash: '#/dbx', shell: 'dbx',
    page(ctx) {
      const s = st(); C = ctxOf(ctx); DX.look();
      if (!C && ctx.parts[0]) { if (!s.in) return { ...login(ctx), bare: true }; return { bare: true, title: 'Workspace not found', html: gate(`<h1>Workspace not found</h1><p>There is no workspace with the name "${esc(ctx.parts[0])}" that you can open.</p>${btn('Go to the list of workspaces', () => go('#/dbx'), { k: 'primary', cls: 'wide' })}`) }; }
      if (!C || !s.in) return { ...login(ctx), bare: true };
      const others = btn('Go to the list of workspaces', () => go('#/dbx'), { k: 'primary', cls: 'wide' }); const toAcc = DX.accAdmin(C.acc, S.me.email) && Products.dbxacc ? h => `<p class="c">${link('Open the account console', '#/dbxacc/' + C.acc.sys + '/' + h)}</p>` : () => '';
      const shut = x => { C = null; return { bare: true, ...x }; };
      if (C.ws.prov > Date.now()) { const k = C.ws.key; clearTimeout(soon); soon = setTimeout(() => { if (CTX.product === 'dbx' && CTX.parts[0] === k) render(); }, C.ws.prov - Date.now() + 60); return shut({ title: 'Workspace is being created', html: gate(`<h1>The workspace is being created</h1><p>${esc(C.ws.name)} is not ready yet. This takes less than a minute.</p>${others}${toAcc('workspaces/' + C.ws.id)}`) }); }
      const no = DX.net ? DX.net.enter(C.ws, '/' + C.route) : null;
      if (no) return shut({ title: 'Access denied', html: gate(`<h1>Access denied</h1><p>${no.ip ? `Your IP address ${DX.net.IP} is blocked by the IP access list of the workspace ${esc(C.ws.name)} (ID ${C.ws.id}).` : `The network policy <b class="i">${esc(no.n)}</b> does not let you enter the workspace ${esc(C.ws.name)} from the IP address ${DX.net.IP}${no.rule ? ` (deny rule "${esc(no.rule)}")` : ''}.`}</p>${others}${toAcc(no.ip ? 'workspaces/' + C.ws.id : 'security/policies/' + encodeURIComponent(no.n))}`) });
      if (!permOf(C.ws, DX.me(C.ws))) { const w = C.ws; const l = DX.roles(w); if (l.length) return { bare: true, title: 'Select a role', html: gate(`<h1>Select a role</h1><p>You are not assigned to the workspace ${esc(w.name)} yourself. Assume a role to enter it. Only the permissions of this role count.</p><div class="dwsl">${l.map(n => `<a role="button" tabindex="0" ${on.click(() => { DX.setRole(w, n); render(); })}><i>${svg('users', 20)}</i><span>${esc(n)}</span></a>`).join('')}</div>`) }; return { bare: true, title: 'No access', html: gate(`<h1>No access to this workspace</h1><p>You are not assigned to the workspace ${esc(w.name)}. Ask a workspace admin to add you.</p>${btn('Go to the list of workspaces', () => go('#/dbx'), { k: 'primary', cls: 'wide' })}`) }; }
      s.last = C.ws.key; const def = DX.pages[C.route];
      if (!def) return { title: 'Page not found', html: `<div class="dpane">${DX.empty('map', 'Page not found', 'This address does not exist in the workspace.', btn('Go to the home page', () => DX.go(''), { k: 'primary' }))}</div>` };
      const r = def.draw(C); const p = typeof r === 'string' ? { html: r } : r; return { title: p.title || (typeof def.title === 'function' ? def.title(C) : def.title) || 'SAP Databricks', ...p, full: p.full ?? def.full, after: () => { if (def.after) def.after(C); if (p.after) p.after(C); DX.LAYERS.forEach(l => l.live && l.paint()); } };
    },
    frame: '.dbx',
    drawShell(ctx) { document.body.dataset.look = ''; $('#app').innerHTML = '<div class="dbx"><header id="dtop"></header><div class="dbody"><nav id="dnav" aria-label="Main navigation"></nav><main class="main dmain" id="main"></main><aside id="dside" hidden></aside></div></div>'; this.markNav(ctx); },
    markNav() {
      const bare = !C || !st().in; $('.dbx').classList.toggle('bare', bare); if (bare) { paint($('#dtop'), ''); paint($('#dnav'), ''); return; }
      const w = C.ws; const pref = st().pref; const small = innerWidth <= 900; const open = small ? navOver : pref.navOpen; $('.dbx').classList.toggle('nonav', !open); $('.dbx').classList.toggle('over', small && open);
      const cur = NAVOF[C.route] ?? (NAV.some(n => n[0] === C.route) ? C.route : C.route.split('/')[0]); const news = DX.news.filter(Boolean).length;
      paint($('#dtop'), `${btn('', toggleNav, { icon: 'panel-left', k: 'ghost', tip: open ? 'Close the side menu' : 'Open the side menu', id: 'dNavT' })}<a class="dlogo" href="${C.base}" aria-label="Home"><img src="img/logo.svg" alt="MyBDC"><i></i><b>SAP Databricks</b></a><span class="ddummy" data-tip="Practice copy for learning. Data lives only in this browser.">DUMMY</span>
        <div class="dtmid">${C.route === 'home' ? '' : `<button type="button" class="dsearch" id="dSearch" ${on.click(el => DX.openSearch && DX.openSearch(el))}>${svg('search')}<span>${esc(C.route === 'search' && C.q.q ? C.q.q : L1('Search data, notebooks, recents, and more...'))}</span><kbd>${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'CTRL'} + P</kbd></button>`}</div>
        ${w.label && w.label.t ? `<span class="dwlab t-${w.label.c}">${esc(w.label.t)}</span>` : ''}<button type="button" class="dwsn ${DX.role(w) ? 'two' : ''}" id="dWs" ${on.click(wsMenu)}><span>${esc(w.name)}${DX.role(w) ? `<small>${esc(DX.role(w))}</small>` : ''}</span>${shield(w)}${svg('chevron-down', 14)}</button>
        ${DX.genieBtn ? DX.genieBtn(C) : ''}${btn('', appMenu, { icon: 'dots9', k: 'ghost', tip: 'App switcher', id: 'dApps' })}<button type="button" class="davb" id="dMe" aria-label="Account menu" ${on.click(meMenu)}>${av(S.me.name, 26)}</button>`);
      let sect = null; const rows = []; NAV.forEach(n => { if (typeof n === 'string') { sect = n; return; } if (!DX.pages[n[0]] || !allowed(w, n[0])) return; if (sect) { rows.push(`<b class="dsect">${sect}</b>`); sect = null; } rows.push(`<a class="dni ${cur === n[0] ? 'on' : ''}" href="${C.href(n[0])}" data-k="n-${n[0]}" ${open ? '' : `data-tip="${L1(n[1])}"`}>${svg(n[2])}<span>${L1(n[1])}</span></a>`); });
      paint($('#dnav'), `${news ? `<button type="button" class="dnewb" id="dNew" ${on.click(el => newMenu(el))}>${svg('plus', 18)}<span>${L1('New')}</span></button>` : ''}<div class="dnavs">${rows.join('')}</div>`);
    },
    paint(main, page) {
      const k = location.hash.split('?')[0]; main.classList.toggle('bare', !!page.bare); paint(main, `<div class="page dpage ${page.full ? 'full' : ''} ${page.cls || ''}">${page.html}</div>`);
      if (k !== pageKey) { pageKey = k; $$('.dpane', main).forEach(p => { if (!p.dataset.stay) p.scrollTop = 0; }); }
      $$('[data-some]', main).forEach(x => { x.indeterminate = true; }); DX.sideDraw();
    },
    profile: el => meMenu(el),
  };
  DX.sideDraw = () => { const el = $('#dside'); if (!el) return; const s = DX.side && C && st().in && DX.side(C); el.hidden = !s; if (s) paint(el, s); else el.innerHTML = ''; if (s && DX.sideAfter) DX.sideAfter(); };
  let navOver = false; // on a small screen the side menu lies over the page
  const mine = () => CTX && /^dbx(acc)?$/.test(CTX.product) ? Products[CTX.product] : null; DX.navOver = () => navOver;
  const toggleNav = () => { if (innerWidth <= 900) navOver = !navOver; else { const p = st().pref; p.navOpen = !p.navOpen; save(); } render(); }; DX.navToggle = toggleNav;
  document.addEventListener('click', e => { if (navOver && $('.dbx') && !e.target.closest('#dNavT') && !e.target.closest('.dnewb')) { navOver = false; if (mine()) mine().markNav(); } });
  window.addEventListener('resize', () => { if (mine() && $('.dbx') && (C || CTX.product === 'dbxacc')) mine().markNav(); });

  /* ---------- menus of the top bar ---------- */
  const shield = w => w.esc && w.esc.on ? `<span class="dshld" data-tip="Compliance security profile${w.esc.std.length ? ': ' + esc(w.esc.std.join(', ')) : ''}">${svg('shield-check', 15)}</span>` : '';
  const closeAll = () => { while (DX.LAYERS.length) DX.LAYERS[DX.LAYERS.length - 1].close(); }; DX.closeAll = closeAll;
  const wsMenu = el => {
    const same = DX.allWs().filter(x => x.a === C.acc && mayEnter(x.w)).sort((x, y) => (y.w === C.ws) - (x.w === C.ws)); let q = ''; let sub = null;
    // the roles of the current workspace open in a second menu beside its entry
    const roles = DX.roles(C.ws); const cur = DX.role(C.ws);
    const act = n => { closeAll(); if (n === cur) return; DX.setRole(C.ws, n); note(n ? `You act as ${n}` : 'You act as yourself again', n ? 'Only the permissions of this role count until you switch back.' : ''); render(); };
    const roleMenu = a => { if (sub) return; sub = menu(a, [permOf(C.ws, S.me.email) && { l: S.me.name, d: S.me.email, icon: 'user-round', on: !cur, fn: () => act('') }, { h: 'Assume a role' }, ...roles.map(n => ({ l: n, icon: 'users', on: n === cur, fn: () => act(n) }))].filter(Boolean), { w: 260, side: true, onClose: () => { sub = null; } }); };
    const entry = x => { const here = x.w === C.ws; const r = here && roles.length > 0;
      return `<div class="dso ${here ? 'on' : ''}" role="option" tabindex="0" ${r ? 'id="dRoles"' : ''} ${on.over(a => { if (r) roleMenu(a); else if (sub) sub.close(); })} ${on.click(a => { if (r) { roleMenu(a); return; } closeAll(); if (!here) go('#/dbx/' + x.w.key); })}>${svg('gateway')}<span>${esc(x.w.name)}<small>${esc(r ? DX.me(x.w) : x.a.cloud.toUpperCase() + ' ' + x.a.region)}</small></span>${shield(x.w)}${r ? svg('chevron-right', 14) : svg('check', 14, 'tick')}</div>`; };
    DX.pop(el, p => `<div class="dsq">${inp({ v: q, ph: 'Search workspaces', icon: 'search', auto: true, on: t => { q = t; p.paint(); }, key: 'wq' })}</div><div class="dsl">${same.filter(x => x.w.name.includes(q.toLowerCase())).map(entry).join('') || '<div class="dsn">No results found</div>'}</div>${DX.accAdmin(C.acc) && Products.dbxacc ? `<div class="dsf">${link(svg('settings-2') + ' Manage account', '#/dbxacc/' + C.acc.sys)}</div>` : ''}`, { w: 300, align: 'right', cls: 'dselp' }); };
  const appMenu = el => menu(el, [{ h: 'SAP Databricks' }, { l: 'Workspace', d: C.ws.name, icon: 'layout-grid', on: true, href: C.base }, ...(Products.dbxacc ? [{ l: 'Account console', d: 'Workspaces, users and usage', icon: 'building', on: false, href: '#/dbxacc/' + C.acc.sys }] : []), null, { h: 'MyBDC' }, ...SWITCH.filter(x => x.h !== '#/dbx').map(x => ({ l: x.t, d: x.s, icon: { '#/bdc': 'database', '#/forme': 'user-round' }[x.h] || 'house', on: false, href: x.h }))], { align: 'right', w: 290 });
  const meMenu = el => menu(el, [{ html: `<div class="dmeh">${av(S.me.name, 32)}<div><b>${esc(S.me.name)}</b><span>${esc(S.me.email)}</span>${DX.role(C.ws) ? `<span>${svg('users', 13)} acting as ${esc(DX.role(C.ws))}</span>` : ''}</div></div>` }, null,
    ...(DX.pages.settings ? [{ l: L1('Settings'), icon: 'settings', href: DX.href('settings') }, ...(DX.isAdmin(C.ws) ? [{ l: L1('Previews'), icon: 'beaker', href: DX.href('settings/previews') }] : [])] : []),
    { l: L1('Copy user name'), icon: 'copy', fn: () => DX.copyT(S.me.email, 'User name') }, null, ...meTail()], { align: 'right', w: 270 });
  const meTail = () => [{ l: 'Reset dummy data', icon: 'rotate-ccw', fn: () => DX.ask('Reset dummy data', 'Put every screen of MyBDC back to the starting example data? Everything you created in this browser is removed.', 'Reset', () => { if (DX.wipe) DX.wipe(); resetState(); go('#/'); render(); }, { danger: true }) }, { l: L1('Log out'), icon: 'log-out', fn: () => { st().in = false; st().as = {}; save(); go('#/dbx'); } }]; DX.meTail = meTail;

  /* ---------- the New menu: modules add entries with DX.news.push({ o: order, l, icon, fn, sub }) ---------- */
  const newMenu = el => { const list = DX.news.filter(Boolean).sort((a, b) => a.o - b.o); const out = []; let g = null; list.forEach(x => { const k = Math.floor(x.o / 100); if (g !== null && k !== g) out.push(null); g = k; out.push({ l: x.l, icon: x.icon, fn: x.fn ? () => x.fn(C) : undefined, sub: x.sub, d: x.d }); }); menu(el, out, { w: 236 }); };

  /* ---------- log in and workspace selection ---------- */
  const gate = html => `<div class="dgate"><div class="dglogo"><img src="img/logo.svg" alt="MyBDC"><i></i><b>SAP Databricks</b></div><section>${html}</section><div class="dgfoot" data-k="gf"></div></div>`;
  const L = { step: 'mail', mail: '', err: '', code: '', typed: '' };
  const login = ctx => {
    const s = st(); const list = DX.allWs(); if (!list.length) return { title: 'SAP Databricks', html: gate(`<h1>No SAP Databricks account</h1><p>There is no SAP Databricks system yet. Provision one in SAP for Me first.</p>${btn('Open SAP for Me', () => go('#/forme'), { k: 'primary', cls: 'wide' })}`) };
    const foot = (html, f) => html.replace('data-k="gf"></div>', `data-k="gf">${f}</div>`); const next = () => { s.in = true; L.step = 'mail'; L.err = ''; save(); go(ctx.parts[0] || ctx.product === 'dbxacc' ? location.hash : '#/dbx' + (ctx.q.sys ? '?sys=' + ctx.q.sys : '')); };
    if (s.in) { const only = ctx.q.sys && list.some(x => x.s.id === ctx.q.sys) ? list.filter(x => x.s.id === ctx.q.sys) : list; const acc = [...new Set(only.map(x => x.a))];
      return { title: 'Select a workspace', html: foot(gate(`<h1 class="l">Select a workspace</h1>${acc.map(a => `${acc.length > 1 ? `<h2>${esc(a.name)}</h2>` : ''}<div class="dwsl">${a.ws.filter(mayEnter).map(w => `<a href="#/dbx/${esc(w.key)}"><i>${svg('gateway', 22)}</i><span>${esc(w.name)}</span></a>`).join('')}</div>`).join('')}`), link('Log out', () => { s.in = false; save(); render(); })) }; }
    if (L.step === 'mail') { const run = () => { const v = L.mail.trim().toLowerCase(); const u = list.some(x => x.a.users.some(y => y.mail === v && y.active)); L.err = !v ? 'Enter your email address.' : !/^\S+@\S+\.\S+$/.test(v) ? 'Enter a valid email address.' : v !== S.me.email.toLowerCase() ? u ? `In this practice copy you are ${S.me.email}.` : 'This user is not part of the SAP Databricks account.' : ''; if (!L.err) L.step = 'sso'; render(); };
      return { title: 'Log in', html: foot(gate(`<h1>Log in</h1>${DX.fld('', inp({ v: L.mail, ph: 'Email', on: v => { L.mail = v; L.err = ''; }, enter: run, id: 'dMail', auto: true, type: 'email', cls: 'big', err: L.err, w: '100%' }), { err: L.err })}${btn('Continue', run, { k: 'primary', cls: 'wide', id: 'dCont' })}<p class="dghint">Practice user: ${link(esc(S.me.email), () => { L.mail = S.me.email; L.err = ''; render(); }, { id: 'dUseMe' })}</p>`), link('Use a different account', () => { L.mail = ''; L.err = ''; render(); })) }; }
    if (L.step === 'sso') return { title: 'Log in', html: foot(gate(`<h1>Log in</h1>${btn('Continue with SSO', next, { k: 'primary', cls: 'wide', id: 'dSso' })}<p class="c">Can't access your account?<br>${link('Log in with Databricks credentials', () => { L.step = 'code'; L.code = DX.num(6); L.typed = ''; render(); })}</p>`), link('Go back', () => { L.step = 'mail'; render(); })) };
    const chk = () => { if (L.typed.trim() === L.code) next(); else { L.err = 'The code is not correct. Check the code and try again.'; render(); } };
    return { title: 'Log in', html: foot(gate(`<h1>Check your email</h1><p class="c">A code to log in was sent to ${esc(L.mail)}.</p>${DX.box('info', `Your practice code is <b class="mono">${L.code}</b>. No email is sent.`)}${DX.fld('', inp({ v: L.typed, ph: 'Enter the 6-digit code', on: v => { L.typed = v; L.err = ''; }, enter: chk, auto: true, cls: 'big', w: '100%', err: L.err, key: 'code' }), { err: L.err })}${btn('Continue', chk, { k: 'primary', cls: 'wide' })}`), link('Go back', () => { L.step = 'sso'; L.err = ''; render(); })) };
  };

  DX.login = login; DX.gate = gate;

  /* ---------- objects: every kind of object registers how to list and open it, for search, Recents and favorites ----------
     DX.type(t, { l, pl, icon, list(ws) -> items, get(ws, id) }); item: { t, id, n, href, loc, owner, at, made, text, tags, pop, d, icon } */
  DX.types = {}; DX.type = (t, def) => { DX.types[t] = { t, ...def }; };
  DX.item = (w, t, id) => { const d = DX.types[t]; if (!d) return null; const x = d.get ? d.get(w, id) : d.list(w).find(y => String(y.id) === String(id)); return x ? { t, icon: d.icon, ...x } : null; };
  DX.visit = (w, t, id, why = 'viewed') => { const r = w.rec; const i = r.findIndex(x => x.t === t && String(x.id) === String(id)); const old = i >= 0 ? r.splice(i, 1)[0] : { n: 0 }; r.unshift({ t, id, at: now(), why, n: (old.n || 0) + 1 }); if (r.length > 60) r.length = 60; save(); };
  DX.isFav = (w, t, id) => w.fav.some(x => x.t === t && String(x.id) === String(id));
  DX.favT = (w, t, id) => { const i = w.fav.findIndex(x => x.t === t && String(x.id) === String(id)); if (i >= 0) w.fav.splice(i, 1); else w.fav.unshift({ t, id, at: now() }); save(); note(i >= 0 ? 'Removed from favorites' : 'Added to favorites'); render(); };
  DX.star = (w, t, id) => { const f = DX.isFav(w, t, id); return btn('', () => DX.favT(w, t, id), { icon: f ? 'starfill' : 'star', k: 'ghost', tip: f ? 'Remove from favorites' : 'Add to favorites', cls: f ? 'fav' : '', key: 'star' }); };
  const recents = w => w.rec.map(r => { const x = DX.item(w, r.t, r.id); return x && { ...x, seen: r.at, why: r.why === 'You created it' ? 'created' : r.why, times: r.n }; }).filter(Boolean); DX.recents = recents;

  /* ---------- home ---------- */
  let mode = ''; let ask = ''; let tab = 'sug';
  const NEWS = [ // [date, title, text, page] in own words, after the release notes of SAP Databricks
    ['2026-08-26', 'Query text is masked in system tables', 'The text of SQL statements shows as &lt;REDACTED&gt; in system.query.history. Members of the group databricks_pii_access can still read it.', 'sql/history'],
    ['2026-08-19', 'Role-based access control', 'Assume a role for a session. Only the permissions of this role count while it is active.', 'settings'],
    ['2026-08-10', 'READ METADATA privilege', 'Auditors can read grants, row filters and column masks of an object without reading its data.', 'explore'],
    ['2026-07-22', 'Transactions over several tables', 'Group statements with BEGIN ATOMIC ... END. All changes are saved together, or none of them.', 'sql/editor'],
    ['2026-07-22', 'VARIANT data type', 'Store and query JSON that changes its shape, without a fixed list of columns.', 'sql/editor'],
    ['2026-06-22', 'Discover page (Preview)', 'Browse governed data by business domain, without knowing the catalog structure.', 'discover'],
    ['2026-06-15', 'ai_query is generally available', 'Call a language model or your own model directly from SQL or Python.', 'sql/editor'],
    ['2026-06-15', 'Recovery period for dropped tables (Preview)', 'Choose how long a dropped managed table can be brought back with UNDROP TABLE.', 'explore'],
  ];
  const card = x => `<a class="dhcard" href="${esc(x.href)}"><span class="dhi">${svg(x.icon, 18)}</span><span><b>${esc(x.n)}</b><small>${x.d}</small></span></a>`;
  DX.page('home', { title: 'Home', draw(c) {
    const w = c.ws; const modes = [DX.pages.genie && { v: 'ask', l: 'Ask', icon: 'bubble' }, { v: 'search', l: 'Search', icon: 'search' }, DX.genieCode && { v: 'code', l: 'Code', icon: 'genie' }].filter(Boolean); if (!modes.some(m => m.v === mode)) mode = modes[0].v;
    const send = () => { const t = ask.trim(); if (!t && mode !== 'search') return; ask = ''; if (mode === 'search') DX.go('search?q=' + encodeURIComponent(t)); else if (mode === 'ask') DX.go('genie?ask=' + encodeURIComponent(t)); else DX.genieCode(t); };
    const rec = recents(w); const kind = x => (DX.types[x.t] || {}).l || x.t; const all = () => Object.values(DX.types).flatMap(d => d.list(w).map(x => ({ t: d.t, icon: d.icon, ...x })));
    const used = all().filter(x => x.pop).sort((a, b) => b.pop - a.pop); const list = tab === 'sug' ? [...rec.slice(0, 9).map(x => ({ ...x, d: `${kind(x)} · You ${x.why} it ${DX.ago(x.seen)}` })), ...used.filter(x => !rec.some(y => y.t === x.t && y.id === x.id)).slice(0, Math.max(0, 6 - rec.length)).map(x => ({ ...x, d: `${kind(x)} · Popular in this workspace` }))] : tab === 'fav' ? w.fav.map(f => DX.item(w, f.t, f.id)).filter(Boolean).map(x => ({ ...x, d: kind(x) + (x.loc ? ' · ' + esc(x.loc) : '') })) : tab === 'pop' ? used.slice(0, 9).map(x => ({ ...x, d: `${kind(x)} · ${plural(x.pop, 'view')} in the last 30 days` })) : [];
    const AI = [['ml/playground', 'Playground', 'sparkles', 'Chat with models and compare their answers'], ['ml/agents', 'Agents', 'agents', 'Build agents that read documents and use tools'], ['ml/serving', 'Serving', 'cloud-model', 'Offer models as an endpoint'], ['ml/gateway', 'AI Gateway', 'gateway', 'Limits, guardrails and usage of the models'], ['ml/experiments', 'Experiments', 'flask-conical', 'Track runs, compare metrics, start AutoML forecasting'], ['ml/models', 'Models', 'models', 'Versions of the registered models']].filter(x => DX.pages[x[0]]);
    const none = { sug: ['list', 'No suggestions yet'], fav: ['star', 'No favorites yet', 'Choose the star next to the name of an object to add it here.'], pop: ['chart-line', 'No popular objects yet'] }[tab];
    const body = tab === 'ai' ? `<div class="dhgrid">${AI.map(x => card({ href: c.href(x[0]), icon: x[2], n: x[1], d: x[3] })).join('')}</div>` : tab === 'new' ? `<div class="dnews">${NEWS.map(x => `<article><time>${DX.day(x[0])}</time><div><b>${x[1]}</b><p>${x[2]}</p>${DX.pages[x[3]] ? link('Open', c.href(x[3])) : ''}</div></article>`).join('')}</div>` : list.length ? `<div class="dhgrid">${list.map(card).join('')}</div>` : DX.empty(none[0], '', none[1] + (none[2] ? '<br>' + none[2] : ''));
    return `<div class="dpane dhome"><h1>Welcome to SAP Databricks</h1>
      <div class="dask"><textarea id="dAsk" rows="1" placeholder="${{ ask: 'Ask anything...', search: 'Search data, notebooks, recents, and more...', code: 'Describe what you want to build...' }[mode]}" data-ctl ${on.input(el => { ask = el.value; const b = $('#dSend'); if (b) b.disabled = !ask.trim() && mode !== 'search'; })} ${on.enter(send)} aria-label="Ask or search">${esc(ask)}</textarea><div class="daskb">${modes.length > 1 ? `<div class="dmodes">${modes.map(m => `<button type="button" class="${m.v === mode ? 'on' : ''}" ${on.click(() => { mode = m.v; render(); $('#dAsk').focus(); })}>${svg(m.icon)}<span>${m.l}</span></button>`).join('')}</div>` : ''}<span class="grow"></span>${btn({ ask: 'Ask Genie', search: 'Search', code: 'Genie Code' }[mode], send, { cls: 'dsend', end: mode === 'search' ? 'arrow-right' : 'external-link', id: 'dSend', dis: !ask.trim() && mode !== 'search' })}</div></div>
      ${DX.pages.genie && !st().pref.noAskTip ? `<div class="dgenie"><span>${svg('genie', 22)}</span><p><b>Ask Genie</b> answers questions about all the data you can read in this workspace. You do not need to look for tables or write SQL. ${link('Try it', c.href('genie'))}</p>${btn('', () => { st().pref.noAskTip = true; save(); render(); }, { icon: 'x', k: 'ghost', tip: 'Close' })}</div>` : ''}
      <div class="dhtabs">${DX.pills([{ v: 'sug', l: 'Suggested', icon: 'lightbulb' }, { v: 'fav', l: 'Favorites', icon: 'star' }, { v: 'pop', l: 'Popular', icon: 'chart-line' }, AI.length && { v: 'ai', l: 'Mosaic AI', icon: 'asst' }, { v: 'new', l: "What's new", icon: 'gift', dot: !st().pref.newsSeen }].filter(Boolean), tab, v => { tab = v; if (v === 'new') { st().pref.newsSeen = true; save(); } render(); })}</div><div class="dhlist">${body}</div></div>`;
  } });

  /* ---------- Recents ---------- */
  let rq = ''; let rt = [];
  DX.page('recents', { title: 'Recents', draw(c) {
    const all = recents(c.ws); const types = [...new Set(all.map(x => x.t))]; const rows = all.filter(x => (!rq || x.n.toLowerCase().includes(rq.toLowerCase())) && (!rt.length || rt.includes(x.t)));
    return `<div class="dpane">${DX.head({ title: 'Recents' })}<div class="dbar">${inp({ v: rq, ph: 'Filter by name', icon: 'search', on: v => { rq = v; render(); }, w: 280, clear: () => { rq = ''; render(); }, key: 'rq' })}${DX.sel({ v: rt, ph: 'Type', pre: 'Type', multi: true, filter: true, clear: true, opts: types.map(t => ({ v: t, l: DX.types[t].l, icon: DX.types[t].icon })), on: v => { rt = v; render(); } })}</div>
      ${DX.table({ id: 'rec', rows, key: x => x.t + x.id, page: 25, cols: [{ h: 'Name', f: x => `<span class="dnm">${svg(x.icon)}${link(esc(x.n), x.href)}</span>`, s: x => x.n }, { h: 'Type', f: x => DX.types[x.t].l, w: 150 }, { h: 'Location', f: x => `<span class="dmut">${esc(x.loc || '')}</span>`, s: x => x.loc }, { h: 'Owner', f: x => x.owner ? esc(DX.userName(x.owner)) : '-', w: 160 }, { h: 'Your last action', f: x => `<span data-tip="${DX.ts(x.seen)}">You ${x.why} it ${DX.ago(x.seen)}</span>`, s: x => -new Date(x.seen), w: 220 }], sort: null, empty: DX.empty('clock', all.length ? 'No matches' : 'Nothing here yet', all.length ? 'Change the filters.' : 'Objects that you open are listed here.') })}</div>`;
  } });

  DX.shutWs = w => { if (!C || C.ws !== w || DX.find(w.key)) return; C = null; if (CTX && CTX.product === 'dbx') setTimeout(render, 0); };
  // timers that must also finish after the page was closed: every module checks its own work with DX.hooks. A hook with own = true belongs to the page of
  // each browser tab, the others run in one tab only. A workspace that was deleted meanwhile (terminal, other tab) closes its page first
  setInterval(() => { if (!S || !S.dbx) return; if (C) DX.shutWs(C.ws); let hit = false; const all = leads(); Object.values(DX.hooks).forEach(f => { if (!all && !f.own) return; try { if (f()) hit = true; } catch (e) { console.error(e); } }); if (hit) { save(); if (CTX && CTX.product === 'dbx') render(); } }, 1000);
  SWITCH.splice(2, 0, { t: 'SAP Databricks', s: 'Notebooks, SQL and machine learning', i: 'multiselect-all', h: '#/dbx' });
})();
