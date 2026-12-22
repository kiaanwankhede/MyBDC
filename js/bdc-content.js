/* Intelligent Content and Data Packages: Available and Installed lists, the page of one entry, and everything you can do
   with it: install, update, repair and uninstall intelligent content; activate, update and deactivate data products. */
'use strict';
B.pages.content = ctx => ctx.parts[1] ? B.entry(ctx) : B.contentList(ctx);
const BAR_C = { icon: 'ic', label: 'Intelligent Content and Data Packages', href: '#/bdc/content' };

// entries for the system types that are part of a formation, unless they are installed for all systems of that type
B.available = () => PACKS.filter(p => B.sysOfType(p.sysType).some(s => !S.inst.some(i => i.pkg === p.key && i.sys === s.id)));
B.minCell = p => { const s = B.sysOfType(p.sysType); const ok = !s.length || s.some(x => B.fits(p, x)); return `${esc(p.min)}${ok ? '' : ` <ui5-icon class="owarn" name="alert" show-tooltip accessible-name="Your source system has version ${esc(s[0].full)}. Version ${esc(p.min)} or higher is required."></ui5-icon>`}`; };
// SAP's own message for an empty list (Knowledge Base Article 3666086), with the reason
B.noContent = '<ui5-illustrated-message name="NoData" title-text="No available content and packages" subtitle-text="There are no content and packages that can be installed or activated right now. The list shows the entries for the business applications in your formations."></ui5-illustrated-message>';
B.contentList = ctx => {
  const tab = ctx.q.tab === 'installed' ? 'installed' : 'available'; const av = B.available();
  const name = (href, p) => `<a class="olink ell" href="${href}" title="${esc(p.name)}">${esc(p.name)}</a>`;
  return { cls: 'opage', title: BAR_C.label, bar: [BAR_C], html: B.title(BAR_C.label, B.tabs([{ id: 'available', label: `Available (${av.length})`, href: '#/bdc/content?tab=available' }, { id: 'installed', label: `Installed (${S.inst.length})`, href: '#/bdc/content?tab=installed' }], tab)) + '<div class="obody">' + (tab === 'available' && !av.length ? B.noContent : tab === 'available'
    ? B.list('Available content and packages', [{ h: 'Name', w: '34%', f: p => name('#/bdc/content/' + p.key, p) }, { h: 'Type', w: '15%', f: p => p.type }, { h: 'Category', w: '15%', f: p => esc(p.cat) }, { h: 'Version', w: '8%', f: p => p.ver }, { h: 'System Type', w: '14%', f: p => esc(p.sysType) }, { h: 'Minimum System Version', f: B.minCell }], av, { id: 'av', ph: 'Search for Name' })
    : B.list('Installed content and packages', [{ h: 'Name', w: '28%', f: i => name('#/bdc/content/' + i.id, pack(i.pkg)) }, { h: 'Type', w: '12%', f: i => pack(i.pkg).type }, { h: 'Version', w: '8%', f: i => i.ver }, { h: 'Source System', w: '13%', f: i => esc(B.sysName(B.sys(i.sys))) }, { h: 'Install Location', w: '19%', f: i => esc(B.locText(i)) }, { h: 'Last Modified', w: '10%', sort: i => i.mod, f: i => B.dt(i.mod) }, { h: 'Status', f: i => B.stat(B.status(i)) }], [...S.inst].sort((a, b) => a.mod < b.mod ? 1 : -1), { id: 'in', ph: 'Search for Name', empty: 'Nothing is installed yet. Choose an entry on the Available tab.' })) + '</div>' };
};

/* ---------- one intelligent content or data package ---------- */
B.contentObjects = (p, i) => { const s = i ? B.sys(i.sys) : B.sysOfType(p.sysType)[0]; const sf = p.sysType === SFSF; const sp = sf ? 'SAP_SF' : 'SAP_S4H'; const A = sf ? 'SF' : 'S4';
  const path = `INSIGHT_APPS / ${sf ? SFSF : 'SAP S/4HANA'} / ${p.folder}`;
  return [[`SAP_SAC_${A}_${p.app}`, path, '1.3.1', 'sac'], [`SAP_SAC_${A}_FOLDER_${slug(p.folder).replace(/-/g, '_').toUpperCase()}`, path, '1.0.0', 'sac'], [`SAP_SAC_${A}_FOLDER_${sf ? 'SFSF' : 'S4HANA'}`, path, '1.0.0', 'sac'], ['SAP_SAC_APPFILES', path, '1.0.0', 'sac'], [`SAP_DSP_${p.app}`, `SAP_${p.app}`, i ? i.ver : p.ver, 'dsp'], [`SAP_DSP_${A}_RE`, sp, i ? i.ver : p.ver, 'dsp']]
    .map(([n, loc, ver, t]) => ({ n, loc, ver, t, s })); };
B.sel = {};
B.entry = ctx => {
  const id = ctx.parts[1]; const i = B.inst(id); const p = pack(i ? i.pkg : id);
  if (!p) return { cls: 'opage', bar: [BAR_C], html: `<div class="obody"><ui5-illustrated-message name="NoData" title-text="This entry no longer exists" subtitle-text="It may have been uninstalled."><ui5-button design="Emphasized" data-cb="${cb(() => go('#/bdc/content?tab=installed'))}">Show Installed</ui5-button></ui5-illustrated-message></div>` };
  const ic = B.isIC(p); const st = i ? B.status(i) : 'Available'; const src = i ? B.sys(i.sys) : B.sysOfType(p.sysType)[0]; const busy = i && B.busy(i); const fits = !src || B.fits(p, src);
  const sel = B.sel[id] = B.sel[id] || new Set(); const upd = st === 'Update Available' || i && B.cmp(p.ver, i.ver) > 0;
  const close = btn('Close', () => go('#/bdc/content?tab=' + (i ? 'installed' : 'available')));
  let acts = '';
  if (ic) {
    if (!i) acts = `<ui5-button design="Emphasized" ${fits && src ? '' : 'disabled'} data-cb="${cb(() => B.install(p))}">Install</ui5-button>`;
    else if (st === 'Installation Failed') acts = menuBtn('Repair', [{ label: 'Retry Install', fn: () => confirmDlg('Retry Install', `Do you want to retry the installation of ${esc(p.name)}?`, () => { i.status = 'Installation in Process'; i.retry = true; B.job(6000, 'icDone', { id: i.id }); B.log('Retry install', p.name); commit(); }, 'Yes') }, { label: 'Cleanup Installation', fn: () => confirmDlg('Installation Cleanup', 'All artifacts deployed during the failed installation are removed. Do you want to continue?', () => { S.inst = S.inst.filter(x => x !== i); B.log('Cleanup installation', p.name); save(); go('#/bdc/content/' + p.key); toast('Installation cleaned up'); }, 'Yes') }], 'primary');
    else if (!busy) acts = `${st === 'Action Required' ? '' : menuBtn('Open', [{ label: p.story, fn: () => B.openStory(p, i) }], 'primary')}${upd ? btn('Update', () => B.updateIC(i)) : ''}${btn('Uninstall', () => B.uninstall(i))}`;
  } else {
    const act = n => i ? B.dp(n, i.sys).life === 'Active' : src && B.dp(n, src.id).life === 'Active'; const sid = i ? i.sys : src && src.id;
    acts = busy ? '' : menuBtn('Manage Package', [{ label: 'Activate Package', disabled: !fits || !src || p.dps.every(act), fn: () => B.activate(p, p.dps.filter(n => !act(n))) }, { label: 'Update Package', disabled: !i || !(upd || p.dps.some(n => B.dpUpd(n, sid))), fn: () => B.updatePkg(i, p.dps.filter(n => B.dpUpd(n, sid))) }, { label: 'Deactivate Package', disabled: !i || !p.dps.some(act), fn: () => B.deactivate(p, p.dps.filter(act), sid) }], 'primary');
  }
  const tag = `<ui5-tag design="${{ ok: 'Positive', warn: 'Critical', err: 'Negative' }[B.ST[st]] || 'Information'}" hide-state-icon class="ostag">${esc(st)}</ui5-tag>`;
  let strip = '';
  if (st === 'Installation Failed') strip = `<ui5-message-strip design="Negative" hide-close-button>The installation failed. Correlation ID: ${esc(i.corr)} <a href="javascript:void 0" data-cb="${cb(() => infoDlg('Installation Failed', `<p>The import of the business content to the SAP Datasphere tenant ${esc((B.inLoc(i, T_DSP) || {}).name || '')} stopped because the tenant did not answer in time.</p>${B.facts([['Correlation ID', esc(i.corr)], ['Failed at', B.dt(i.mod)], ['Step', 'Import of SAP Datasphere content']])}<p>Choose Repair &gt; Retry Install, or Repair &gt; Cleanup Installation to go back to the state before the installation.</p>`))}">View Details</a></ui5-message-strip>`;
  if (st === 'Action Required') strip = `<ui5-message-strip design="Critical" hide-close-button>The pre-check found objects that are missing in the source system. <a href="javascript:void 0" data-cb="${cb(() => B.actionRequired(i))}">View Details</a></ui5-message-strip>`;
  if (st === 'Not Operational') strip = '<ui5-message-strip design="Critical" hide-close-button>One or more data products of this content are inactive in the catalog. Activate them again in a data package that contains them, for the same source system.</ui5-message-strip>';
  if (!fits && !i) strip = `<ui5-message-strip design="Critical" hide-close-button>Not Compatible with Source System Version: ${esc(src.name)} has version ${esc(src.full)}, and ${ic ? 'this content' : 'this package'} needs ${esc(p.min)} or higher.</ui5-message-strip>`;
  const dpRow = n => { const def = dpOf(n, p.sysType); const d = src ? B.dp(n, src.id) : { life: 'Inactive' }; return { n, def, d }; };
  const cat = r => r.d.life === 'Active' ? `<span class="olife">${esc(r.n)}</span>` : esc(r.n);
  const rows = p.dps.map(dpRow); const u = src && src.id;
  const cols = [{ h: 'Name', w: ic ? '26%' : '24%', f: cat }, { h: 'Description', w: '30%', f: r => esc(ic ? dpLabel(r.n) : dpDesc(r.n)) }, { h: 'Version', w: '12%', f: r => `${esc(r.d.life === 'Active' ? r.d.ver : r.def.ver)}${u && B.dpUpd(r.n, u) ? `<br>${B.stat('Update Available')}` : ''}` }, { h: 'Minimum System Version', w: '15%', f: () => i ? esc(p.min) : B.minCell(p) }];
  if (i || rows.some(r => r.d.life === 'Active')) cols.push({ h: ic ? 'Status' : 'Lifecycle Status', f: r => B.stat(r.d.life) });
  if (i && !ic) cols.push({ h: 'Operation Status', f: r => r.d.op ? (/Required|Cannot/.test(r.d.op) ? `<a href="javascript:void 0" data-cb="${cb(() => B.actionRequired(i, r.n))}">${B.stat(r.d.op)}</a>` : B.stat(r.d.op)) : '' });
  const canSel = !busy && fits;
  const manage = ic ? '' : menuBtn('Manage', () => { const c = [...sel]; const on = c.filter(n => B.dp(n, u).life === 'Active'); const off = c.filter(n => B.dp(n, u).life !== 'Active'); const up = c.filter(n => B.dpUpd(n, u));
    return [{ label: 'Activate', disabled: !off.length, fn: () => B.activate(p, off) }, { label: 'Update', disabled: !up.length, fn: () => B.updatePkg(i, up) }, { label: 'Deactivate', disabled: !on.length, fn: () => B.deactivate(p, on, u) }]; }, sel.size ? '' : 'mnone');
  const facts = [['Category', esc(p.cat)], ['Version', `${esc(i ? i.ver : p.ver)}${upd ? ' ' + B.stat('Update Available') : ''} <ui5-button class="sm" design="Transparent" icon="history" tooltip="Version History" data-cb="${cb(() => B.versions(p, i))}"></ui5-button>`],
    i ? ['Source System', esc(B.sysName(src))] : ['System Type', esc(p.sysType)], i && ic && ['Install Location', esc(B.locText(i))], i && ['Last Modified', B.dt(i.mod)], ['Minimum System Version', i ? esc(p.min) : B.minCell(p)], i && ['System Version', esc(src.full)]];
  const co = ic ? B.contentObjects(p, i) : [];
  return { cls: 'opage', title: p.name, bar: [BAR_C, { label: p.name }], html: `
    <div class="ohead obj"><div class="ohrow">${B.tile(p)}<div class="oht"><h1>${esc(p.name)} ${tag}</h1><span>${p.type}</span></div><div class="acts">${acts}${close}</div></div>${strip ? `<div class="ostrip">${strip}</div>` : ''}${busy ? '<ui5-busy-indicator active size="S" text="This can take several hours in the real system, and a few seconds here."></ui5-busy-indicator>' : ''}
      ${B.tabs([{ id: 'ov', label: 'Overview' }, { id: 'doc', label: 'Documentation' }, { id: 'det', label: 'Details' }], 'ov')}</div>
    <div class="obody"><section id="sec-ov"><h2 class="oh2">Overview</h2><div class="opanel"><p class="odesc">${esc(p.desc)}</p>${B.facts(facts)}</div></section>
      <section id="sec-doc"><h2 class="oh2">Documentation</h2><div class="opanel">${ic ? `<div class="othumbs">${p.pages.map((g, k) => `<button class="othumb" data-cb="${cb(() => B.zoom(p, k))}" title="${esc(g)}">${B.thumb(p, k)}<ui5-icon name="zoom-in"></ui5-icon></button>`).join('')}</div><p>${esc(p.doc)}</p>` : `<p>${esc(p.desc)}.</p><p class="muted">Before you activate data products, read SAP Note ${NOTE_PREREQ}: it lists the prerequisites for each release and contributing application.</p>`}</div></section>
      <section id="sec-det"><h2 class="oh2">Details</h2>${B.list('Data Products', cols, rows, { id: 'dp-' + id, sel: ic ? null : sel, key: r => r.n, canSel: () => canSel, tools: manage })}
      ${ic ? B.list('Content', [{ h: 'Name', w: '24%', f: r => esc(r.n) }, { h: 'Description', w: '22%', f: () => '' }, { h: 'Location', w: '24%', f: r => i && st !== 'Action Required' ? esc(r.loc) : '' }, { h: 'Version', w: '16%', f: r => r.ver }, { h: 'Status', f: () => i ? B.stat(/Installed|Update|Not Op/.test(st) ? 'Installed' : st) : B.stat('Available') }], co, { id: 'co-' + id }) : ''}</section></div>` };
};
B.versions = (p, i) => infoDlg('Version History', `<ui5-list>${changesOf(p).map(([v, d, t]) => `<ui5-li-custom><div class="ovh"><b>${v}</b>${i && i.ver === v ? ' <ui5-tag design="Positive" hide-state-icon>Active version</ui5-tag>' : ''}<span class="muted">${fmtDay(d)}</span><p>${esc(t)}</p></div></ui5-li-custom>`).join('')}</ui5-list>`);

/* ---------- pictures of the story pages (Documentation) and the story viewer ---------- */
B.rnd = seed => { let h = 7; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0; return () => { h = (h * 1103515245 + 12345) >>> 0; return (h >>> 8 & 0xffff) / 65536; }; };
B.thumb = (p, k) => { const r = B.rnd(p.key + k); let g = '<rect width="200" height="230" fill="#f5f6f7"/><rect x="4" y="4" width="192" height="26" rx="3" fill="#fff"/>';
  for (let i = 0; i < 5; i++) g += `<rect x="${9 + i * 38}" y="10" width="${14 + r() * 12}" height="3" fill="#8396a8"/><rect x="${9 + i * 38}" y="17" width="${18 + r() * 8}" height="6" fill="#1d2d3e"/>`;
  [36, 100, 164].forEach((y, b) => { g += `<rect x="4" y="${y}" width="94" height="58" rx="3" fill="#fff"/><rect x="102" y="${y}" width="94" height="58" rx="3" fill="#fff"/>`; for (let i = 0; i < 11; i++) { const h = 12 + r() * 30; g += `<rect x="${9 + i * 8}" y="${y + 52 - h}" width="5.500" height="${h}" fill="${b % 2 ? '#4a89c8' : '#223548'}"/>`; } for (let i = 0; i < 4; i++) g += `<rect x="112" y="${y + 9 + i * 12}" width="${20 + r() * 56}" height="7" fill="#223548"/>`; });
  return `<svg viewBox="0 0 200 230" role="img" aria-label="${esc(p.pages[k])}">${g}</svg>`; };
B.zoom = (p, k) => infoDlg(p.pages[k], `<div class="ozoom">${B.thumb(p, k)}</div>`, 'wide');

/* ---------- install intelligent content ---------- */
B.srcOptions = p => B.sysOfType(p.sysType).filter(s => !(B.isIC(p) && S.inst.some(i => i.pkg === p.key && i.sys === s.id))).map(s => ({ v: s.id, l: B.sysName(s) }));
B.install = p => {
  const src = B.srcOptions(p);
  form({ title: 'Install Options', size: '', submit: 'Start Pre-Check', values: { sys: src.length === 1 ? src[0].v : '', loc: '' }, fields: [
    { name: 'sys', label: 'Source System', type: 'select', req: true, options: src, placeholder: 'Select a source system', validate: v => B.fits(p, B.sys(v)) ? '' : 'The version of this source system is too low' },
    { name: 'alias', label: 'System Alias', type: 'html', show: v => !!v.sys, html: v => `<ui5-input readonly value="${esc((B.sys(v.sys) || {}).alias || '')}"></ui5-input><div class="hint">The alias is added to the names of all SAP Datasphere spaces of this content. It cannot be changed.</div>` },
    { name: 'bname', label: 'Business Name', hint: 'Optional. Added to the names of the SAP Datasphere spaces, so you can tell the source systems apart.', validate: v => String(v || '').length > 200 ? 'Enter 200 characters or fewer' : '' },
    { name: 'loc', label: 'Install Location', type: 'select', req: true, placeholder: 'Select a formation', options: v => S.formations.filter(f => !v.sys || f.systems.includes(v.sys)).map(f => ({ v: f.id, l: f.name })), validate: v => { const f = B.form(v); const has = t => f && f.systems.some(x => B.sys(x) && B.sys(x).type === t); return has('SAP Datasphere') && has('SAP Analytics Cloud') ? '' : 'The formation needs an SAP Datasphere and an SAP Analytics Cloud tenant'; } }],
  onSubmit: v => {
    const i = { id: uid('i-'), pkg: p.key, ver: p.ver, sys: v.sys, bname: v.bname || '', loc: v.loc, status: 'Pre-Check in Progress', start: now(), mod: now() };
    S.inst.push(i); B.log('Install', p.name, B.sysName(B.sys(v.sys))); B.job(3500, 'icCheck', { id: i.id }); save(); setTimeout(() => go('#/bdc/content/' + i.id), 50);
  } });
};
const IC_MISSING = { spi: { PurchaseContract: 'CDS view I_PurchaseContractItem is not released for data extraction' } }; // content whose pre-check reports missing objects
const IC_FAIL = ['wfi']; // content whose first installation fails, so that Repair can be practised
B.J.icCheck = a => { const i = B.inst(a.id); if (!i) return; const p = pack(i.pkg);
  if (IC_MISSING[p.key] && !i.proceed) { i.status = 'Action Required'; B.note('Action required', `${p.name}: the pre-check found missing objects.`, 'Medium', '#/bdc/content/' + i.id); return; }
  i.status = 'Installation in Process'; B.job(7000, 'icDone', a); };
B.J.icDone = a => { const i = B.inst(a.id); if (!i) return; const p = pack(i.pkg); i.mod = i.end = now();
  if (IC_FAIL.includes(p.key) && !i.retry) { i.status = 'Installation Failed'; i.corr = B.corr(); B.note('Installation failed', `${p.name}. Correlation ID: ${i.corr}`, 'High', '#/bdc/content/' + i.id); return; }
  i.status = 'Installed'; i.ver = p.ver; p.dps.forEach(n => { if (B.dp(n, i.sys).life !== 'Active') B.setDp(n, i.sys, { life: 'Active', op: '', ver: dpOf(n, p.sysType).ver, act: now() }); });
  S.acc = S.acc.filter(r => r.ic !== i.id).concat(icAgreements(i));
  B.note('Installation completed', `${p.name} was installed for ${B.sys(i.sys).name}.`, 'Low', '#/bdc/content/' + i.id); };
B.updateIC = i => { const p = pack(i.pkg);
  form({ title: 'Update', submit: 'Update', html: `<p>Update ${esc(p.name)} from version ${i.ver} to version ${p.ver}. The data products of this content are updated as well. The current version keeps providing data until the update is done.</p>${changesOf(p).filter(c => B.cmp(c[0], i.ver) > 0).map(c => `<p><b>${c[0]}</b> ${esc(c[2])}</p>`).join('')}`, onSubmit: () => { i.status = 'Updating'; B.job(6000, 'icDone', { id: i.id }); i.retry = true; B.log('Update', p.name); setTimeout(commit, 0); } }); };
B.uninstall = i => { const p = pack(i.pkg);
  B.typeWord('Uninstall Intelligent Content', 'Uninstall', `<p>The SAP Datasphere and SAP Analytics Cloud content of <b>${esc(p.name)}</b> is deleted from the tenants where it was installed. Data products that other content or data packages use stay active.</p>`, () => { i.status = 'Uninstallation in progress'; B.log('Uninstall', p.name); B.job(5000, 'icGone', { id: i.id }); setTimeout(commit, 0); }); };
B.J.icGone = a => { const i = B.inst(a.id); if (!i) return; const p = pack(i.pkg); S.inst = S.inst.filter(x => x !== i); S.acc = S.acc.filter(r => r.ic !== i.id);
  // a data product stays active while other installed content or an activated package on the same source system still uses it
  p.dps.forEach(n => { const d = B.dp(n, i.sys); if (!d.pkg && !S.inst.some(x => x.sys === i.sys && pack(x.pkg).dps.includes(n))) delete S.dps[B.dpKey(n, i.sys)]; });
  B.note('Uninstallation completed', `${p.name} was removed.`, 'Low', '#/bdc/content/' + p.key); if (location.hash.includes(i.id)) location.hash = '#/bdc/content?tab=installed'; };

/* ---------- pre-check results ---------- */
B.missing = i => { const p = pack(i.pkg); return B.isIC(i) ? IC_MISSING[p.key] || {} : Object.fromEntries(Object.entries(p.missing || {}).filter(([n]) => B.dp(n, i.sys).op === 'Action Required')); };
B.actionRequired = (i, only) => { const m = Object.entries(B.missing(i)).filter(([n]) => !only || n === only); const p = pack(i.pkg);
  form({ title: 'Action Required', size: 'wide', submit: 'Proceed with Warnings', html: `<p>Resolve the issues in the source system, or proceed with warnings. If you proceed, these data products can have partial or no data.</p>${m.map(([n, t]) => `<ui5-panel collapsed header-text="${esc(n)}: View Details"><p>${esc(t)}.</p><p>Source system: ${esc(B.sysName(B.sys(i.sys)))}. See SAP Note ${NOTE_PREREQ} for the notes to install.</p></ui5-panel>`).join('')}`,
    onSubmit: () => { if (B.isIC(i)) { i.proceed = true; i.status = 'Installation in Process'; B.job(6000, 'icDone', { id: i.id }); } else { const ns = m.map(x => x[0]); ns.forEach(n => B.setDp(n, i.sys, { op: 'Activating' })); B.job(5000, 'dpDone', { names: ns, sys: i.sys, pkg: p.key }); } B.log('Proceed with warnings', p.name); setTimeout(commit, 0); } }); };

/* ---------- activate, update and deactivate data products ---------- */
B.depPanel = (p, names, all) => `<ui5-panel collapsed header-text="Data Products Including Dependencies (${all.length})"><table class="plain"><tr><th>Name</th><th>Version</th><th>Reason</th></tr>${all.map(n => `<tr><td>${esc(n)}</td><td>${dpOf(n, p.sysType).ver}</td><td>${names.includes(n) ? 'Selected' : dpOf(n, p.sysType).from.length ? 'Derived data product' : 'Primary data product'}</td></tr>`).join('')}</table></ui5-panel>`;
B.activate = (p, names) => {
  const src = B.srcOptions(p); const all = B.withDeps(p, names);
  form({ title: 'Activate Data Products', size: '', submit: 'Start Pre-Check', values: { sys: '' }, fields: [{ name: 'deps', type: 'html', html: B.depPanel(p, names, all) }, { name: 'sys', label: 'Source System', type: 'select', req: true, options: src, placeholder: 'Select a source system', validate: v => { const s = B.sys(v); return !B.fits(p, s) ? 'The version of this source system is too low' : s.conn === 'Failure' ? 'The connection to the source system failed. Check it in System Landscape.' : ''; } }],
    onSubmit: v => { const todo = all.filter(n => B.dp(n, v.sys).life !== 'Active'); let i = S.inst.find(x => x.pkg === p.key && x.sys === v.sys);
      if (!i) { i = { id: uid('i-'), pkg: p.key, ver: p.ver, sys: v.sys, start: now() }; S.inst.push(i); } i.mod = now(); i.start = now();
      todo.forEach(n => B.setDp(n, v.sys, { op: 'Checking' })); (B.sel[p.key] || new Set()).clear(); (B.sel[i.id] || new Set()).clear();
      B.log('Activate', p.name, todo.join(', ')); B.job(3500, 'dpCheck', { names: todo, sys: v.sys, pkg: p.key }); save(); setTimeout(() => { const h = '#/bdc/content/' + i.id; if (location.hash === h) render(); else location.hash = h; }, 50); } });
};
B.J.dpCheck = a => { const p = pack(a.pkg); const bad = a.names.filter(n => (p.missing || {})[n]); const good = a.names.filter(n => !bad.includes(n) && !dpOf(n, p.sysType).from.some(f => bad.includes(f) || (p.missing || {})[f]));
  const held = a.names.filter(n => !bad.includes(n) && !good.includes(n)); // derived data products wait for their source
  bad.forEach(n => B.setDp(n, a.sys, { op: 'Action Required' })); good.forEach(n => B.setDp(n, a.sys, { op: 'Activating' })); held.forEach(n => B.setDp(n, a.sys, { op: '' }));
  if (bad.length) { const i = S.inst.find(x => x.pkg === a.pkg && x.sys === a.sys); B.note('Action required', `${p.name}: ${plural(bad.length, 'data product')} need your attention.`, 'Medium', '#/bdc/content/' + i.id); }
  if (good.length) B.job(6000, 'dpDone', { ...a, names: good }); };
B.J.dpDone = a => { const p = pack(a.pkg); a.names.forEach(n => B.setDp(n, a.sys, { life: 'Active', op: '', pkg: a.pkg, ver: dpOf(n, p.sysType).ver, act: now() }));
  const i = S.inst.find(x => x.pkg === a.pkg && x.sys === a.sys); if (i) { i.mod = i.end = now(); if (a.upd && !p.dps.some(n => B.dpUpd(n, a.sys))) i.ver = p.ver; }
  B.note(a.upd ? 'Update completed' : 'Activation completed', `${p.name}: ${plural(a.names.length, 'data product')} ${a.names.length === 1 ? 'is' : 'are'} active.`, 'Low', i && '#/bdc/content/' + i.id); };
B.updatePkg = (i, names) => { const p = pack(i.pkg); const all = names.length ? names : [];
  form({ title: 'Update Data Products', submit: 'Update', html: `<p>These data products are updated to the latest version.</p>${all.length ? `<table class="plain"><tr><th>Name</th><th>Active Version</th><th>New Version</th></tr>${all.map(n => `<tr><td>${esc(n)}</td><td>${B.dp(n, i.sys).ver}</td><td>${dpOf(n, p.sysType).ver}</td></tr>`).join('')}</table>` : `<p>Package version ${i.ver} to ${p.ver}.</p>`}`,
    onSubmit: () => { all.forEach(n => B.setDp(n, i.sys, { op: 'Updating' })); B.log('Update', p.name, all.join(', ')); B.job(5000, 'dpDone', { names: all, sys: i.sys, pkg: i.pkg, upd: true }); setTimeout(commit, 0); } }); };
B.deactivate = (p, names, sys) => {
  const all = names.concat(p.dps.filter(n => !names.includes(n) && B.dp(n, sys).life === 'Active' && dpOf(n, p.sysType).from.some(f => names.includes(f))));
  const where = S.inst.filter(i => i.sys === sys && pack(i.pkg).dps.some(n => all.includes(n)));
  form({ title: 'Shared Data Product Deactivation', size: 'wide', submit: 'Deactivate', html: `<p>The data products are deactivated in all the objects below. Intelligent content that uses them becomes not operational.</p><table class="plain"><tr><th>Object</th><th>Type</th><th>Data Products</th></tr>${where.map(i => `<tr><td>${esc(pack(i.pkg).name)}</td><td>${pack(i.pkg).type}</td><td>${pack(i.pkg).dps.filter(n => all.includes(n)).map(esc).join(', ')}</td></tr>`).join('')}</table>`,
    onSubmit: () => { setTimeout(() => B.typeWord('Deactivate Data Products', 'Deactivate', B.depPanel(p, names, all), () => { all.forEach(n => B.setDp(n, sys, { op: 'Deactivating' })); Object.values(B.sel).forEach(s => s.clear()); B.log('Deactivate', p.name, all.join(', ')); B.job(5000, 'dpGone', { names: all, sys, pkg: p.key }); setTimeout(commit, 0); }), 100); } });
};
B.J.dpGone = a => { a.names.forEach(n => { delete S.dps[B.dpKey(n, a.sys)]; }); const p = pack(a.pkg);
  S.inst = S.inst.filter(i => B.isIC(i) || pack(i.pkg).dps.some(n => { const d = B.dp(n, i.sys); return d.life === 'Active' || d.op; }));
  B.note('Deactivation completed', `${p.name}: ${plural(a.names.length, 'data product')} ${a.names.length === 1 ? 'was' : 'were'} deactivated.`, 'Low', '#/bdc/content?tab=installed'); };
