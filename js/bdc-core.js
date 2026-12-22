/* SAP Business Data Cloud cockpit: product definition, status rules, timed jobs, notifications, settings and Home.
   Behaviour follows "Administering SAP Business Data Cloud" (SAP Help); the look follows SAP Learning's trial course. */
'use strict';
const B = {
  pages: {}, ui: {},
  sys: id => S.systems.find(x => x.id === id),
  // S.systems also has systems that are in no formation of this cockpit; SAP for Me adds and removes them
  inF: id => S.formations.some(f => f.systems.includes(id)), sysOfType: t => S.systems.filter(x => x.type === t && B.inF(x.id)), srcs: () => S.systems.filter(x => x.source && B.inF(x.id)), isT: (id, t) => (B.sys(id) || {}).type === t,
  cockpit: () => B.sys(S.forme.ck), // the cockpit tenant that is open now
  form: id => S.formations.find(f => f.id === id), inLoc: (i, t) => ((B.form(i.loc) || { systems: [] }).systems.map(B.sys)).find(x => x && x.type === t), // the tenant of a type that an installation uses
  sysName: s => s ? `${s.name} (${s.alias})` : '',
  locText: i => { const f = B.form(i.loc); if (!f) return ''; const d = f.systems.map(B.sys).filter(x => x && ['SAP Datasphere', 'SAP Analytics Cloud'].includes(x.type)).reverse(); return `${f.name}, ${d.map(x => `${x.type}(${x.name})`).join(', ')}`; },
  dt: iso => { if (!iso) return ''; const d = new Date(iso); return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} ${d.toLocaleTimeString('en-GB')}`; },
  inst: id => S.inst.find(i => i.id === id),
  isIC: x => (x.pkg ? pack(x.pkg) : x).type === 'Intelligent Content',
  cmp: (a, b) => { const p = String(a).split('.').map(Number); const q = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((p[i] || 0) !== (q[i] || 0)) return (p[i] || 0) - (q[i] || 0); return 0; },
  // can this package run on this source system? (minimum system version)
  fits: (p, s) => !!s && B.cmp(s.full, p.min) >= 0,

  /* ---------- data products: one state per source system, shared by every package that contains them ---------- */
  dpKey: (n, sys) => `${n}@${sys}`,
  dp(n, sys) { return S.dps[B.dpKey(n, sys)] || { life: 'Inactive' }; },
  setDp(n, sys, o) { const k = B.dpKey(n, sys); S.dps[k] = Object.assign(S.dps[k] || { life: 'Inactive' }, o); },
  dpUpd(n, sys) { const d = B.dp(n, sys); const def = dpOf(n, B.sys(sys).type); return d.life === 'Active' && B.cmp(def.ver, d.ver) > 0; },
  // the chosen data products plus their sources and the ones derived from them, inside one package
  withDeps(p, names) { const out = new Set(names); let more = true;
    while (more) { more = false; p.dps.forEach(n => { const d = dpOf(n, p.sysType); const add = x => { if (p.dps.includes(x) && !out.has(x)) { out.add(x); more = true; } };
      if (out.has(n)) d.from.forEach(add); else if (d.from.some(f => names.includes(f))) add(n); }); }
    return p.dps.filter(n => out.has(n)); },

  /* ---------- status shown for an installed entry ---------- */
  status(i) {
    const p = pack(i.pkg); const st = p.dps.map(n => B.dp(n, i.sys));
    if (B.isIC(i)) {
      if (i.status !== 'Installed') return i.status;
      if (st.some(d => d.life !== 'Active')) return 'Not Operational';
      return B.cmp(p.ver, i.ver) > 0 ? 'Update Available' : 'Installed';
    }
    const has = o => st.some(d => d.op === o);
    if (has('Action Required') || has('Cannot Activate')) return 'Action Required';
    if (has('Checking') || has('Activating') || has('Updating')) return 'Activating';
    if (has('Deactivating')) return 'Deactivation in Progress';
    if (st.every(d => d.life === 'Active')) return B.cmp(p.ver, i.ver) > 0 ? 'Update Available' : 'Active';
    return 'Partially Active';
  },
  busy: i => /Progress|Process|Activating|Updating|Pending/.test(B.status(i)),
  ST: { Current: 'ok', Outdated: 'warn', Unavailable: 'err', Published: 'ok', Active: 'ok', Installed: 'ok', Success: 'ok', Connected: 'ok', Ready: 'ok', 'Partially Active': 'warn', 'Action Required': 'warn', 'Not Operational': 'err', 'Installation Failed': 'err', 'Activation Failed': 'err', Failure: 'err', Error: 'err', 'Data Loading Error': 'err', 'Active with Errors': 'err', 'Update Available': 'info', Available: 'info', Warning: 'warn', Indeterminate: 'warn' },
  stat(t) {
    const k = B.ST[t]; const prog = /Progress|Process|Activating|Updating|Pending|Checking|Loading$|Provisioning$/.test(t);
    const ic = prog ? 'pending' : t === 'Update Available' ? 'refresh' : k === 'ok' ? 'sys-enter-2' : k === 'warn' ? 'alert' : k === 'err' ? 'error' : k === 'info' ? 'information' : 'rhombus-milestone';
    return `<span class="ostatus ${prog ? 'info' : k || ''}"><ui5-icon name="${ic}"></ui5-icon>${esc(t)}</span>`;
  },

  /* ---------- timed jobs: kept in the state, so a page reload does not lose them ---------- */
  J: {},
  job(ms, fn, args) { S.jobs.push({ id: uid('j'), at: Date.now() + ms, fn, args }); save(); },
  tick() {
    if (!S || !S.jobs) return; const due = S.jobs.filter(j => j.at <= Date.now()); if (!due.length) return;
    S.jobs = S.jobs.filter(j => !due.includes(j)); due.forEach(j => { try { B.J[j.fn](j.args); } catch (e) { console.error(e); } }); save();
    if (!$$('.overlay').length && !$('.obox:focus-within')) { const m = $('#main'); const y = m ? m.scrollTop : 0; render(); if (m) m.scrollTop = y; } else B.stale = true;
  },
  note(t, d, prio, href) { S.notes.unshift({ id: uid('n'), t, d, prio: prio || 'Low', at: now(), read: false, href }); },
  log(act, obj, info = '') { S.log.unshift({ at: now(), user: S.me.id, act, obj, info }); },
  corr: () => guid().toUpperCase(),

  /* ---------- table in a white panel, as every cockpit list is drawn ---------- */
  // cols: [{ h, f(row), w, sort(row) }]; opt: { ph, id, chevron(row) -> href, sel: Set, canSel(row), tools }
  list(title, cols, rows, opt = {}) {
    const id = opt.id || slug(title); const u = B.ui[id] = B.ui[id] || { q: '' };
    if (u.sort != null && cols[u.sort]) { const c = cols[u.sort]; const g = c.sort || (r => String(c.f(r)).replace(/<[^>]*>/g, '')); rows = [...rows].sort((a, b) => String(g(a)).localeCompare(String(g(b)), 'en', { numeric: true }) * (u.dir || 1)); }
    const text = r => cols.map(c => String(c.f(r)).replace(/<[^>]*>/g, ' ')).join(' ').toLowerCase();
    const hit = r => !u.q || text(r).includes(u.q.toLowerCase()); const n = rows.filter(hit).length;
    const filter = el => { u.q = el.value.trim(); const q = u.q.toLowerCase(); const box = el.closest('.obox'); let k = 0; $$('tbody tr[data-x]', box).forEach(tr => { const on = !q || tr.dataset.x.includes(q); tr.hidden = !on; if (on) k++; }); $('.on', box).textContent = `(${k})`; const e = $('.oempty', box); if (e) e.hidden = k > 0; };
    const head = (c, i) => c.h ? `<button class="oth" data-cb="${cb(el => showMenu(el, [{ label: 'Sort Ascending', icon: 'sort-ascending', fn: () => { u.sort = i; u.dir = 1; render(); } }, { label: 'Sort Descending', icon: 'sort-descending', fn: () => { u.sort = i; u.dir = -1; render(); } }]))}">${esc(c.h)}${u.sort === i ? `<ui5-icon name="${u.dir < 0 ? 'sort-descending' : 'sort-ascending'}"></ui5-icon>` : ''}</button>` : '';
    const able = opt.sel ? rows.filter(r => !opt.canSel || opt.canSel(r)) : [];
    return `<section class="obox" id="box-${esc(id)}"><div class="obh"><h3>${esc(title)} <span class="on">(${n})</span></h3><span class="grow"></span>${opt.tools || ''}
        <ui5-input class="osearch" placeholder="${esc(opt.ph || 'Search')}" value="${esc(u.q)}" show-clear-icon data-inp="${cb(filter)}"><ui5-icon slot="icon" name="search"></ui5-icon></ui5-input></div>
      <div class="oscroll"><table class="otab"><thead><tr>${opt.sel ? `<th class="osel"><ui5-checkbox accessible-name="Select all" ${able.length && able.every(r => opt.sel.has(opt.key(r))) ? 'checked' : ''} ${able.length ? '' : 'disabled'} data-cb="${cb(() => { const all = able.every(r => opt.sel.has(opt.key(r))); able.forEach(r => all ? opt.sel.delete(opt.key(r)) : opt.sel.add(opt.key(r))); render(); })}"></ui5-checkbox></th>` : ''}${cols.map((c, i) => `<th ${c.w ? `style="width:${c.w}"` : ''}>${head(c, i)}</th>`).join('')}${opt.chevron ? '<th class="ochv"></th>' : ''}</tr></thead>
      <tbody>${rows.map(r => `<tr data-x="${esc(text(r))}" ${hit(r) ? '' : 'hidden'}>${opt.sel ? `<td class="osel"><ui5-checkbox accessible-name="Select row" ${opt.sel.has(opt.key(r)) ? 'checked' : ''} ${able.includes(r) ? '' : 'disabled'} data-cb="${cb(() => { const k = opt.key(r); opt.sel.has(k) ? opt.sel.delete(k) : opt.sel.add(k); render(); })}"></ui5-checkbox></td>` : ''}${cols.map(c => `<td>${c.f(r)}</td>`).join('')}${opt.chevron ? `<td class="ochv"><a href="${opt.chevron(r)}" aria-label="Open"><ui5-icon name="slim-arrow-right"></ui5-icon></a></td>` : ''}</tr>`).join('')}</tbody></table>
      <div class="oempty nodata" ${n ? 'hidden' : ''}>${opt.empty || 'No data'}</div></div></section>`;
  },
  title: (t, extra = '') => `<div class="ohead"><h1>${esc(t)}</h1>${extra}</div>`,
  tabs: (list, cur) => `<div class="otabs" role="tablist">${list.map(t => `<a role="tab" class="${t.id === cur ? 'on' : ''}" aria-selected="${t.id === cur}" ${t.href ? `href="${t.href}"` : `href="javascript:void 0" data-sec="${t.id}"`}>${esc(t.label)}</a>`).join('')}</div>`,
  // tabs that scroll to a section of the same page (object page)
  sections() {
    const m = $('#main'); const links = $$('.otabs a[data-sec]', m); if (!links.length) return;
    const mark = id => links.forEach(a => { a.classList.toggle('on', a.dataset.sec === id); a.setAttribute('aria-selected', a.dataset.sec === id); });
    const hd = () => $('.ohead', m).offsetHeight;
    links.forEach(a => { a.onclick = () => { const s = $('#sec-' + a.dataset.sec); m.scrollTo({ top: s.offsetTop - hd(), behavior: 'instant' }); mark(a.dataset.sec); m._pick = Date.now(); }; });
    m.onscroll = () => { if (!$('.otabs a[data-sec]', m) || Date.now() - (m._pick || 0) < 300) return; const y = m.scrollTop + hd() + 24; let c = links[0].dataset.sec; links.forEach(a => { const s = $('#sec-' + a.dataset.sec); if (s && s.offsetTop <= y) c = a.dataset.sec; }); mark(c); };
  },
  facts: list => `<div class="ofacts">${list.filter(Boolean).map(([k, v]) => `<div><span>${esc(k)}:</span><div>${v || '-'}</div></div>`).join('')}</div>`,
  tile: x => `<span class="oic-box">${oic((x.pkg ? pack(x.pkg) : x).type === 'Intelligent Content' ? 'ic' : 'pkg')}</span>`,
  // confirm by typing a word, as Uninstall and Deactivate ask for
  typeWord(title, word, html, onOk) {
    form({ title, submit: word, danger: true, html, fields: [{ name: 'w', label: `Type the word "${word}" to confirm`, req: true, validate: v => v === word ? '' : `Enter the word ${word}` }], onSubmit: () => { onOk(); } });
  },
};
setInterval(() => { B.tick(); if (B.stale && !$$('.overlay').length) { B.stale = false; render(); } }, 500);

/* ---------- product ---------- */
Products.bdc = {
  title: 'SAP Business Data Cloud', homeHash: '#/bdc', shell: 'orca',
  nav: () => [
    { label: 'Home', icon: 'home', href: '#/bdc/home' },
    { label: 'Intelligent Content and Data Packages', icon: 'ic', href: '#/bdc/content' },
    { label: 'Catalog & Marketplace', icon: 'course-book', children: [{ label: 'Search', icon: 'search', href: '#/bdc/catalog' }, { label: 'Data Product Access', icon: 'unlocked', href: '#/bdc/access' }, { label: 'Metadata Extractions', icon: 'synchronize', href: '#/bdc/extract' }] },
    { label: 'Governance', icon: 'official-service', children: [{ label: 'Domains', icon: 'tree', href: '#/bdc/gov/domains' }, { label: 'Access Management', icon: 'unlocked', href: '#/bdc/gov/access' }, { label: 'Data Product Management', icon: 'product', href: '#/bdc/gov/products' }] },
    { label: 'System Landscape', icon: 'it-system', href: '#/bdc/landscape' },
    { label: 'Monitoring', icon: 'sys-monitor', href: '#/bdc/monitoring' },
    { label: 'Security', icon: 'locked', low: true, children: [{ label: 'Users', icon: 'person-placeholder', href: '#/bdc/users' }, { label: 'Roles', icon: 'key', href: '#/bdc/roles' }, { label: 'Activities', icon: 'history', href: '#/bdc/activities' }] },
    { label: 'System', icon: 'information', low: true, children: [{ label: 'Administration', icon: 'wrench', href: '#/bdc/admin' }, { label: 'About', icon: 'hint', fn: () => Sys.about() }] },
  ],
  drawShell(ctx, nav) {
    Orca.draw(this, ctx, nav, [
      { icon: 'bell', label: 'Notifications', fn: el => B.notifications(el) },
      { icon: 'headset', label: 'Support', fn: () => B.support() },
      { icon: 'sys-help', label: 'Help', fn: () => window.open('https://help.sap.com/docs/business-data-cloud', '_blank', 'noopener') },
    ]);
  },
  markNav: (ctx, nav) => Orca.mark(ctx, nav),
  onPage(ctx, page) { Orca.title(page.bar || [{ label: 'SAP Business Data Cloud' }]); Orca.counts([S.notes.filter(n => !n.read).length]); Orca.tabs(); B.sections(); },
  profile(el) { showMenu(el, [{ label: 'Settings', icon: 'action-settings', fn: () => B.settings() }, { label: 'Request Roles', icon: 'key', fn: () => Sec.request() }, ...(Me.cockpits().length > 1 ? [{ label: 'Switch Tenant', icon: 'switch-views', fn: () => Me.pickCockpit() }] : []), { label: 'MyBDC start page', icon: 'education', fn: () => go('#/') }, null, { label: 'Reset sample data', icon: 'refresh', fn: () => B.reset() }]); },
  page(ctx) { if (!ctx.parts.length) ctx.hash = '#/bdc/home'; if (!B.cockpit() || B.cockpit().gone) return B.noTenant(); const f = B.pages[ctx.parts[0] || 'home'] || B.pages.home; return f(ctx); },
};
// the only cockpit was deleted in SAP for Me
B.noTenant = () => ({ cls: 'opage', title: T_BDC, html: `<div class="obody"><ui5-illustrated-message name="NoData" title-text="No cockpit is provisioned" subtitle-text="Enable SAP Business Data Cloud Core in SAP for Me first.">${btn('Open SAP for Me', () => go('#/forme/bdc/apps'), 'primary')}</ui5-illustrated-message></div>` });
B.reset = () => confirmDlg('Reset sample data', 'Delete everything you did in MyBDC and start again from the sample data?', () => { resetState(); B.ui = {}; go('#/bdc'); toast('Sample data reset'); }, 'Reset', true);

/* ---------- Home ---------- */
B.pages.home = () => {
  const rows = [...S.inst].sort((a, b) => a.mod < b.mod ? 1 : -1).slice(0, 5);
  const inst = new Set(S.inst.map(i => i.pkg));
  const latest = B.available().filter(p => !inst.has(p.key)).sort((a, b) => (a.isNew || 99) - (b.isNew || 99)).slice(0, 3);
  return { cls: 'opage', title: 'SAP Business Data Cloud', bar: [{ label: 'SAP Business Data Cloud' }], html: `
    <div class="ohero"><div><h1>Welcome to SAP Business Data Cloud Cockpit</h1><p>SAP Business Data Cloud is a fully managed SaaS solution for data and analytics with a suite of pre-built applications connecting to your most important business processes, giving line-of-business leaders complete context to make faster decisions.</p>
      <ui5-button design="Default" data-cb="${cb(() => window.open('https://help.sap.com/docs/business-data-cloud', '_blank', 'noopener'))}">Learn More</ui5-button></div>${B.heroArt}</div>
    <div class="obody"><h2 class="oh2">My Content and Packages</h2>
    <section class="obox nohead">${rows.length ? `<table class="otab big"><thead><tr><th style="width:27%">Name</th><th>Type</th><th>Source System</th><th style="width:26%">Install Location</th><th>Status</th><th class="ochv"></th></tr></thead><tbody>${rows.map(i => { const p = pack(i.pkg);
      return `<tr><td><a class="olink ell" href="#/bdc/content/${i.id}" title="${esc(p.name)}">${esc(p.name)}</a></td><td class="mut">${p.type}</td><td class="mut">${esc(B.sysName(B.sys(i.sys)))}</td><td class="mut"><span class="ell" title="${esc(B.locText(i))}">${esc(B.locText(i))}</span></td><td>${B.stat(B.status(i))}</td><td class="ochv"><a href="#/bdc/content/${i.id}" aria-label="Open"><ui5-icon name="slim-arrow-right"></ui5-icon></a></td></tr>`; }).join('')}</tbody></table>`
      : `<div class="onone"><ui5-illustrated-message name="NoData" design="Spot" title-text="You have not installed any content or packages yet." subtitle-text="Select content or a package and initiate installation."></ui5-illustrated-message></div>`}</section>
    <h2 class="oh2">Latest Content and Packages</h2>
    <div class="ocards">${latest.map(p => `<a class="ocard" href="#/bdc/content/${p.key}"><div class="och">${B.tile(p)}<div><b class="ell">${esc(p.name)}</b><span>${p.type}</span></div></div><p>${esc(p.desc)}</p></a>`).join('')}</div>${latest.length ? '' : `<section class="obox nohead"><div class="onone">${B.noContent}</div></section>`}</div>` };
};
// own drawing: clouds and a satellite over a night circle, in the colours of the cockpit banner
B.heroArt = `<svg class="oart" viewBox="0 0 470 236" aria-hidden="true"><g fill="#d5edff"><rect x="8" y="50" width="130" height="50" rx="25"/><rect x="46" y="26" width="132" height="52" rx="26"/><rect x="124" y="176" width="76" height="26" rx="13"/></g><circle cx="330" cy="104" r="184" fill="#0a1444"/>
  <circle cx="230" cy="38" r="29" fill="#d5edff"/><g fill="#a6d5fa"><circle cx="220" cy="30" r="5"/><circle cx="240" cy="46" r="7"/><circle cx="238" cy="24" r="3"/></g>
  <g transform="rotate(-28 360 100)"><rect x="318" y="76" width="110" height="46" rx="6" fill="#e8f6ff"/><rect x="318" y="106" width="110" height="16" rx="6" fill="#89d1ff"/><rect x="340" y="-10" width="38" height="74" fill="#0057d2"/><rect x="340" y="134" width="38" height="92" fill="#0070f2"/><path d="M359-10v74M359 134v92M340 28h38M340 180h38" stroke="#0a1444" stroke-width="2"/><ellipse cx="300" cy="99" rx="34" ry="54" fill="#89d1ff"/><ellipse cx="292" cy="99" rx="26" ry="48" fill="#e8f6ff"/><path d="M286 62l-58 40 58 34" fill="none" stroke="#1b90ff" stroke-width="3"/><circle cx="228" cy="101" r="7" fill="#1b90ff"/></g>
  <g fill="#f58b00"><path d="M282 8l2.500 6.500 6.500 2.500-6.500 2.500L282 26l-2.500-6.500L273 17l6.500-2.500z"/><path d="M264 162l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/></g><g fill="#fff"><circle cx="306" cy="184" r="2.500"/><circle cx="336" cy="204" r="3"/><circle cx="200" cy="96" r="2"/><circle cx="452" cy="30" r="3"/></g></svg>`;

/* ---------- shell bar tools ---------- */
B.notifications = el => {
  const old = $('#notifPop'); if (old) { old.remove(); return; }
  const pop = document.createElement('ui5-popover'); pop.id = 'notifPop'; pop.setAttribute('placement', 'Bottom'); pop.setAttribute('header-text', 'Notifications'); pop.style.width = '26rem';
  const PR = { High: 'Negative', Medium: 'Critical', Low: 'Positive' };
  const draw = () => {
    pop.innerHTML = S.notes.length ? `<ui5-notification-list>${S.notes.map(n => `<ui5-li-notification title-text="${esc(n.t)}" state="${PR[n.prio] || 'None'}" ${n.read ? 'read' : ''} show-close data-id="${n.id}" wrapping-type="Normal">${esc(n.d)}<span slot="footnotes">${B.dt(n.at)}</span></ui5-li-notification>`).join('')}</ui5-notification-list><div slot="footer" class="dlg-foot"><ui5-button design="Transparent" id="nAll">Mark All as Read</ui5-button><ui5-button design="Transparent" id="nClr">Clear All</ui5-button></div>`
      : '<ui5-illustrated-message name="NoEntries" design="Dot" title-text="No new notifications" subtitle-text="You are all caught up."></ui5-illustrated-message>';
    const re = () => { save(); draw(); Orca.counts([S.notes.filter(n => !n.read).length]); };
    $('#nAll', pop)?.addEventListener('click', () => { S.notes.forEach(n => { n.read = true; }); re(); });
    $('#nClr', pop)?.addEventListener('click', () => { S.notes = []; re(); });
    pop._re = re;
  };
  pop.addEventListener('item-click', e => { const n = S.notes.find(x => x.id === e.detail.item.dataset.id); if (!n) return; n.read = true; pop._re(); pop.open = false; if (n.href) go(n.href); });
  pop.addEventListener('item-close', e => { S.notes = S.notes.filter(x => x.id !== e.detail.item.dataset.id); pop._re(); });
  pop.addEventListener('close', () => pop.remove());
  draw(); document.body.appendChild(pop); pop.opener = el; pop.open = true;
};
B.support = () => infoDlg('Support', `<p>Before you create a case, check the availability of your region and collect the correlation ID of the failed action.</p>
  ${B.facts([['Tenant', esc(B.cockpit().name)], ['Tenant ID', Sys.id()], ['Region', 'cf-' + B.cockpit().dc], ['Version', Sys.VER]])}
  <p style="margin-top:1rem"><a href="https://support.sap.com" target="_blank" rel="noopener">SAP Support Portal</a> &nbsp; <a href="https://www.sap.com/about/trust-center/cloud-service-status.html" target="_blank" rel="noopener">SAP Trust Center</a></p>`);
B.THEMES = { 'Morning Horizon (Light)': 'sap_horizon', 'High Contrast White (Horizon)': 'sap_horizon_hcw', 'High Contrast Black (Horizon)': 'sap_horizon_hcb' };
B.theme = () => { const t = B.THEMES[(S.set || {}).theme] || 'sap_horizon'; if (document.documentElement.dataset.theme !== t) { document.documentElement.dataset.theme = t; window.UI5.setTheme(t); } };
B.settings = () => {
  const { d, close } = dialogShell('Settings', 'wide'); let tab = 'User Account'; const v = S.set = Object.assign({ lang: 'English', dlang: 'English', df: 'MMM d, yyyy', tf: 'H:mm:ss', nf: '1,234.56', sf: 'Default', cp: 'Default', mail: false, app: true, nInc: true, nDec: true, nExp: true, theme: 'Morning Horizon (Light)' }, S.set);
  const sel = (k, label, opts) => `<div class="field"><ui5-label show-colon>${label}</ui5-label><ui5-select data-k="${k}">${opts.map(o => `<ui5-option value="${esc(o)}" ${v[k] === o ? 'selected' : ''}>${esc(o)}</ui5-option>`).join('')}</ui5-select></div>`;
  const L = ['English', 'Deutsch', 'Español', 'Français', 'Português', '日本語', '中文(简体)'];
  const T = {
    'User Account': () => `<div class="row" style="gap:1rem"><ui5-avatar size="L" initials="${S.me.initials}" color-scheme="Accent6"></ui5-avatar><div><b>${esc(S.me.name)}</b><br><span class="muted">${esc(S.me.email)}</span></div></div>`,
    'Language and Region': () => sel('lang', 'Display Language', L) + sel('dlang', 'Data Access Language', ['Default', ...L]) + sel('df', 'Date Format', ['MMM d, yyyy', 'yyyy.MM.dd', 'dd.MM.yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd']) + sel('tf', 'Time Format', ['H:mm:ss', 'h:mm:ss a']) + sel('nf', 'Number Format', ['1,234.56', '1.234,56', '1 234,56', "1'234.56"]) + sel('sf', 'Scale Format', ['Default', 'k, m, bn', 'Thousand, Million, Billion']) + sel('cp', 'Currency Position', ['Default', 'Before the value', 'After the value']),
    Appearance: () => `<p class="muted">Choose the theme of the cockpit.</p><div class="field"><ui5-label show-colon>Theme</ui5-label><ui5-select data-k="theme">${Object.keys(B.THEMES).map(o => `<ui5-option value="${esc(o)}" ${v.theme === o ? 'selected' : ''}>${esc(o)}</ui5-option>`).join('')}</ui5-select></div>`,
    Notifications: () => `<p class="muted">Choose how you are told about data product access requests and agreements.</p>${[['app', 'In-app notifications'], ['mail', 'Email notifications'], ['nInc', 'Incoming Access Requests'], ['nDec', 'Access Request and Agreement Decisions'], ['nExp', 'Expiring Access Agreements']].map(([k, l]) => `<div class="field row"><ui5-switch data-k="${k}" ${v[k] ? 'checked' : ''} accessible-name="${l}"></ui5-switch><ui5-label>${l}</ui5-label></div>`).join('')}`,
  };
  const draw = () => {
    d.innerHTML = `<div class="settings-dlg"><div class="settings-nav"><ui5-list selection-mode="Single">${Object.keys(T).map(t => `<ui5-li ${t === tab ? 'selected' : ''} data-t="${t}">${t}</ui5-li>`).join('')}</ui5-list></div><div class="settings-body"><h2>${tab}</h2>${T[tab]()}</div></div><div slot="footer" class="dlg-foot"><ui5-button id="setX">Close</ui5-button></div>`;
    $$('ui5-li', d).forEach(x => x.addEventListener('click', () => { tab = x.dataset.t; draw(); }));
    $$('ui5-select[data-k]', d).forEach(x => x.addEventListener('change', () => { v[x.dataset.k] = x.selectedOption.getAttribute('value'); save(); B.theme(); }));
    $$('ui5-switch[data-k]', d).forEach(x => x.addEventListener('change', () => { v[x.dataset.k] = x.checked; save(); }));
    $('#setX', d).onclick = close;
  };
  draw();
};
