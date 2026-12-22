/* SAP for Me, part 1: data, timed steps, cockpit tenants, the frame and the small pages.
   Look: SAP Learning's recordings "Provisioning SAP Datasphere", "Provisioning SAP Analytics Cloud", "Provision BDC Cockpit" and the
   picture in the lesson about formations. Behaviour: SAP Help "Provisioning and Configuring SAP Business Data Cloud in SAP for Me"
   and the SAP for Me help page "Product Packages - Provisioning & Integration Dashboard". */
'use strict';

/* ---------- applications of the package ----------
   quota: 'lic' (user licences) or 'cu' (capacity units), min: smallest amount. host: the tenant has its own host name and data centre.
   act: how the tenant becomes Ready ('owner' activates it first, 'partner' connects it first, 'link' = Ready, then activated with a link).
   form: formation that the wizard creates together with the solution. */
const F_BDC = 'Integration with SAP Business Data Cloud'; const F_SAC = 'Integration with SAP Analytics Cloud'; const F_DBX = 'Integration with SAP Databricks';
const F_HANA = 'Integration with SAP HANA Cloud'; const F_HDL = 'Integration with SAP HANA Cloud Data Lake';
const APPS = {
  core: { n: 'SAP Business Data Cloud Cockpit', t: T_BDC, i: 'database', host: true },
  sac: { n: T_SAC, t: T_SAC, i: 'pie-chart', c: '#0070f2', d: 'One simple cloud solution for all your analytics needs.', quota: 'lic', types: ['Production', 'Test'], host: true },
  con: { n: T_CON, t: T_CON, i: 'chain-link', c: '#0070f2', d: 'Share data products with your Databricks, Snowflake or Google BigQuery account, without copying data.', quota: 'cu', act: 'partner' },
  dbx: { n: T_DBX, t: T_DBX, i: 'multiselect-all', c: '#ee3939', d: 'A data lakehouse that unifies data warehouses and data lakes on one platform.', quota: 'cu', act: 'owner', form: F_DBX },
  dsp: { n: T_DSP, t: T_DSP, i: 'connected', c: '#0070f2', d: 'Deliver seamless and scalable access to mission-critical business data.', quota: 'cu', min: 1532, host: true },
  comp: { n: T_COMP, t: T_COMP, i: 'combine', c: '#0070f2', d: 'Harmonize several data products into one data product.', quota: 'cu' },
  hdl: { n: T_HDL, t: T_HDL, i: 'upload-to-cloud', c: '#0070f2', d: 'Store and analyze large volumes of structured and unstructured data.', quota: 'cu', form: F_HDL },
  hana: { n: 'SAP HANA Cloud, SAP HANA Database', t: T_HANA, i: 'it-instance', c: '#0070f2', d: 'Use data products in an SAP HANA database in the cloud.', quota: 'cu', form: F_HANA },
  rel: { n: T_REL, t: T_REL, i: 'customer', c: '#0070f2', d: 'Clean, match and merge master data into one trusted profile.', quota: 'cu', types: ['Production', 'Test', 'Development'] },
  snow: { n: T_SNOW, t: T_SNOW, i: 'cloud', c: '#29b5e8', d: 'A cloud data platform for analytics and AI, in an account from SAP.', act: 'link' },
};
// SAP Help, "Data Center Availability in SAP Business Data Cloud": code, city, hyperscaler, region, applications it does not offer
const DCS = [
  ['eu10', 'Frankfurt', 'AWS', 'Europe', ''], ['eu11', 'Frankfurt EU Access', 'AWS', 'Europe', 'dbx snow comp rel'], ['eu20', 'Amsterdam', 'Azure', 'Europe', 'comp'], ['eu22', 'Frankfurt', 'Azure', 'Europe', 'snow comp rel'],
  ['ch20', 'Zürich EU Access', 'Azure', 'Europe', 'dbx snow comp rel'], ['eu30', 'Frankfurt', 'GCP', 'Europe', 'comp'],
  ['us10', 'Northern Virginia', 'AWS', 'North America', 'comp'], ['us20', 'Quincy', 'Azure', 'North America', 'comp'], ['us21', 'Virginia', 'Azure', 'North America', 'comp'], ['us30', 'Council Bluffs', 'GCP', 'North America', 'comp'],
  ['ca10', 'Montreal', 'AWS', 'North America', 'comp'], ['ca20', 'Toronto', 'Azure', 'North America', 'comp'],
  ['br10', 'São Paulo', 'AWS', 'South America', 'comp'], ['br20', 'São Paulo', 'Azure', 'South America', 'snow comp rel'], ['br30', 'São Paulo', 'GCP', 'South America', 'dbx snow comp rel'],
  ['ap11', 'Singapore', 'AWS', 'Asia Pacific', 'comp'], ['ap21', 'Singapore', 'Azure', 'Asia Pacific', 'comp rel'], ['in30', 'Mumbai', 'GCP', 'Asia Pacific', 'snow comp'], ['ap10', 'Sydney', 'AWS', 'Asia Pacific', 'comp'], ['ap20', 'Sydney', 'Azure', 'Asia Pacific', 'comp rel'], ['ap30', 'Sydney', 'GCP', 'Asia Pacific', 'dbx snow comp rel'],
  ['ap12', 'Seoul', 'AWS', 'Asia Pacific', 'comp'], ['jp10', 'Tokyo', 'AWS', 'Asia Pacific', 'comp'], ['jp20', 'Tokyo', 'Azure', 'Asia Pacific', 'comp rel'], ['jp31', 'Tokyo', 'GCP', 'Asia Pacific', 'core con dsp sac snow hdl hana comp rel'], ['jp30', 'Osaka', 'GCP', 'Asia Pacific', 'dbx snow comp rel'],
  ['il30', 'Tel Aviv', 'GCP', 'Middle East', 'dbx snow comp rel'], ['sa30', 'Dammam, regulated customers', 'GCP', 'Middle East', 'core dsp sac dbx snow hdl hana comp rel'], ['sa31', 'Dammam, private customers', 'GCP', 'Middle East', 'core dsp sac dbx snow hdl hana comp rel'],
];
const dcName = c => { const d = DCS.find(x => x[0] === c); return d ? `${d[1]} (${d[2]} cf-${d[0]})` : ''; };
const dcsOf = (app, region) => DCS.filter(d => (!region || d[3] === region) && !d[4].split(' ').includes(app));
const cu = n => fmtNum(n) + ' Capacity Units';

const Me = {
  ui: {}, pages: {}, tab: {}, ORG: 'BestRun Industries', PATH: '/bestrun7416', FOREIGN: 'https://hcm-us10.hr.example/login?company=SFRETAILUS',
  get s() { return S.forme; }, es: () => S.forme.es[S.forme.cur], url: (t, x) => '#/forme/bdc/' + t + (x ? '/' + x : ''),
  sols: (es = S.forme.cur) => S.forme.sols.filter(x => x.es === es), sol: id => S.forme.sols.find(x => x.id === id), core: () => Me.sols().find(x => x.app === 'core'), on: () => (Me.core() || {}).st === 'Ready',
  used: () => Me.sols().reduce((a, x) => a + (x.cu || 0), 0), left: () => Me.es().cu - Me.used(),
  all: () => S.systems.filter(x => !x.hid && !x.gone), // what the Systems tab knows. hid: not synchronized yet, gone: deprovisioned
  path(id) { const r = S.forme.res.find(x => x.id === id); return r ? Me.path(r.par) + '/' + r.tech : Me.PATH; },
  dt: iso => { const d = new Date(iso); const p = n => String(n).padStart(2, '0'); return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; },
  stat(t) { const run = ['Processing', 'Synchronizing', 'Deleting', 'Pending'].includes(t); const [c, i] = run ? ['warn', 'synchronize'] : ['Ready', 'Approved', 'Available'].includes(t) ? ['ok', 'sys-enter-2'] : ['err', 'error']; return `<span class="ostatus ${c}"><ui5-icon name="${i}"></ui5-icon>${t}</span>`; },
  note(t, d, mail) { S.forme.notes.unshift({ id: uid('mn'), t, d, at: now(), read: false, mail }); },
  tb: (i, t, fn, dis) => Kn.tb(i, t, fn, dis),
  link: (label, fn, icon = '') => `<a href="javascript:void 0" class="mei" data-cb="${cb(fn)}">${icon ? `<ui5-icon name="${icon}"></ui5-icon> ` : ''}${label}</a>`,
};

/* ---------- first data ---------- */
Me.seed = () => {
  if (S.forme) return; const y = (id, name, type, label, o) => S.systems.push({ id, name, type, label, ver: '', ...o });
  y('ias', 'bestrun.accounts.cloud.example', T_IAS, T_IAS, { url: 'https://bestrun.accounts.cloud.example' });
  y('s4q', 'HE4_500_BESTRUN_TEST', PCE, PCE, { alias: 'S4T', ver: '2023', full: '2023.0.0', url: 'he4t.bestrun.example', source: true, conn: 'Connected' });
  y('s4p', 'my402117', PUB, PUB, { alias: 'S4PUB', ver: '2608', full: '2608', url: 'https://my402117.s4hana.example', source: true, conn: 'Connected' });
  y('sf2', 'SFBESTRUN02', SFSF, 'SAP SuccessFactors (DC57)', { alias: 'SF2', ver: '2511', full: '2511', url: 'https://hcm-eu10.hr.example/login?company=SFBESTRUN02', source: true, conn: 'Connected' });
  ['bdc', 'dsp', 'sac', 'dbx', 'snow', 'ias'].forEach(id => { B.sys(id).dc = 'eu10'; });
  const F = S.forme = { cur: 'prod', def: 'prod', ck: 'bdc', tn: {}, notes: [], mail: [], sols: [],
    es: { prod: { id: '1002817355', name: 'BestRun Production', cu: 180000, on: '2026-07-01', end: '2029-06-30' }, sand: { id: '1002994120', name: 'BestRun Sandbox', cu: 60000, on: '2026-12-01', end: '2027-11-30' } },
    res: [{ id: 'r1', name: 'BestRun BDC', tech: 'bestrun-bdc', kind: 'ResourceGroup', par: '' }, { id: 'r0', name: 'Finance', tech: 'finance', kind: 'Folder', par: '' }],
    forms: [{ id: 'fdbx', name: 'bestrun-databricks-ias', type: F_DBX, status: 'Ready', systems: ['dbx', 'ias'], auto: true }],
    consent: [{ id: 'cr0', dir: 'in', sys: 'https://bestrun-planning.example', kind: 'System', scope: 'System Sharing', by: 'BestRun Retail GmbH', at: '2026-12-17T10:02:00Z', st: 'Pending' }] };
  const p = { region: 'Europe', dc: 'eu10', mail: S.me.email, first: S.me.first, last: S.me.last };
  const add = (app, sys, name, at, o = {}) => F.sols.push({ id: 'sol-' + app, es: 'prod', app, sys, name, rg: 'r1', type: 'Production', st: 'Ready', on: at, mod: at, ...o, p: { ...p, ...(o.p || {}) } });
  add('core', 'bdc', 'BestRun - BDC Cockpit - Production', '2026-07-01T06:00:00Z', { p: { host: 'bestrun-bdc' } });
  add('dsp', 'dsp', 'BestRun - Datasphere - Production', '2026-07-01T08:12:00Z', { cu: 12400, p: { host: 'bestrun-datasphere' } });
  add('sac', 'sac', 'BestRun - Analytics Cloud - Production', '2026-07-01T08:40:00Z', { cu: 8120, lic: { bi: 100, std: 20, pro: 5, view: 0, test: 0 }, up: true, p: { host: 'bestrun-analytics' } });
  add('dbx', 'dbx', 'BestRun - Databricks - Production', '2026-08-03T07:20:00Z', { cu: 6000, form: 'bestrun-databricks-ias', p: { acc: 'bestrun', ias: 'ias' } });
  add('snow', 'snow', 'BestRun - Snowflake - Production', '2026-10-28T09:05:00Z', { used: true });
  add('hana', '', 'BestRun - HANA Cloud - Production', '2026-12-18T11:31:00Z', { cu: 2500, st: 'Failed', form: 'bestrun-hana-cloud', fail: 'The provisioning of the SAP HANA database instance timed out.', p: { inst: 'bestrun-hana', size: 'Small', ias: 'ias' } });
  F.notes = [{ id: 'mn1', t: 'Provisioning failed', d: 'BestRun - HANA Cloud - Production: open the solution in Resources and choose Retry.', at: '2026-12-18T11:52:00Z', read: false }, { id: 'mn3', t: 'Client certificate expires soon', d: 'HE4_400_BESTRUN in the formation BestRun BDC EU10 Setup: provide a new CSR before 31 January 2027.', at: '2026-12-18T06:00:00Z', read: false }, { id: 'mn2', t: 'Consent request received', d: 'BestRun Retail GmbH asks for access to a system.', at: '2026-12-17T10:02:00Z', read: false }];
};
(window.AFTER_LOAD = window.AFTER_LOAD || []).push(Me.seed);

/* ---------- cockpit tenants: each has its own formations, content, catalog and users ---------- */
// S holds the state of the cockpit that is open (S.forme.ck). The states of the other cockpits wait in S.forme.tn
const TK = ['formations', 'inst', 'dps', 'notes', 'log', 'users', 'gov', 'cat', 'acc', 'kn', 'sec'];
Me.cockpits = () => S.systems.filter(x => x.type === T_BDC && !x.gone);
// a cockpit that was just provisioned: its owner can log on, everything else is still empty
Me.fresh = id => {
  const keep = S; let t; try { S = seedState(); window.AFTER_LOAD.filter(f => f !== Me.seed).forEach(f => f()); t = Object.fromEntries(TK.map(k => [k, S[k]])); } finally { S = keep; }
  const p = (S.forme.sols.find(x => x.sys === id) || {}).p || {}; const at = now(); const none = v => Array.isArray(v) ? [] : v && typeof v === 'object' ? {} : v;
  const user = (uId, first, last, email, roles) => ({ id: uId, first, last, name: `${first} ${last}`, email, roles, on: at, last_on: '', active: true });
  const own = !p.mail || p.mail.toLowerCase() === S.me.email; const users = [user(S.me.id, S.me.first, S.me.last, S.me.email, ['BD Administrator', 'Catalog Administrator', ...(own ? [OWNER] : [])])];
  if (!own) users.unshift(user(((p.first || 'X')[0] + (p.last || 'OWNER')).toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 20), p.first, p.last, p.mail, ['BD Administrator', OWNER]));
  return { ...t, formations: [], inst: [], dps: {}, acc: [], users, log: users.map(u => ({ at, user: 'System', act: 'Create user', obj: u.id, info: u.roles.join(', ') })),
    notes: [{ id: uid('n'), t: 'Welcome to SAP Business Data Cloud', d: 'Create a formation in SAP for Me to connect your systems.', prio: 'Low', at, read: false, href: '#/bdc/landscape' }],
    gov: { ...t.gov, auto: {}, tc: {}, tcDef: null }, cat: { fav: [], recent: [], cart: { target: '', items: [] } }, kn: { ...Object.fromEntries(Object.entries(t.kn).map(([k, v]) => [k, none(v)])), tpl: { ...JSON.parse(JSON.stringify(KPI_DEF)), doc: '', secs: [] } }, sec: { ...t.sec, roles: [], cfg: {}, map: {}, saml: [], reqs: [], sys: { ...t.sec.sys, events: [users[0].id] } } };
};
Me.tn = id => id === S.forme.ck ? S : S.forme.tn[id] = S.forme.tn[id] || Me.fresh(id);
// open another cockpit. Its timed jobs wait with it; the jobs of SAP for Me go on
Me.tenant = id => {
  const F = S.forme; if (F.ck === id) return; const t = Me.tn(id); const mine = j => !/^me/.test(j.fn);
  if (Me.cockpits().some(x => x.id === F.ck)) F.tn[F.ck] = { ...Object.fromEntries(TK.map(k => [k, S[k]])), jobs: S.jobs.filter(mine) };
  S.jobs = [...S.jobs.filter(j => !mine(j)), ...(t.jobs || [])]; TK.forEach(k => { S[k] = t[k]; }); delete F.tn[id]; F.ck = id; B.ui = {}; B.sel = {}; save();
};
Me.pickCockpit = () => form({ title: 'Switch Tenant', submit: 'Open', size: 'sm', values: { id: S.forme.ck }, fields: [{ name: 'id', label: 'SAP Business Data Cloud cockpit', type: 'radio', options: Me.cockpits().map(x => ({ v: x.id, l: x.name, d: x.url })) }], onSubmit: v => { setTimeout(() => { Me.tenant(v.id); go('#/bdc/home'); toast(B.cockpit().name); }, 60); } });

/* ---------- formations: those with a cockpit belong to the state of that cockpit ---------- */
Me.states = () => [S, ...Object.values(S.forme.tn)];
Me.forms = () => [...Me.states().flatMap(t => t.formations), ...S.forme.forms];
Me.form = id => Me.forms().find(f => f.id === id);
Me.own = f => Me.states().find(t => t.formations.includes(f));
Me.sysIn = f => [...f.systems, ...(f.add || [])].map(B.sys); // add: systems that are being connected
Me.inForms = id => Me.forms().filter(f => f.systems.includes(id) || (f.add || []).includes(id));
// systems of a formation become source systems of the catalog. Datasphere and Analytics Cloud still need an authorized user
Me.extract = (t, f) => f.systems.map(B.sys).forEach(x => { const auth = [T_DSP, T_SAC].includes(x.type); const keys = [...(auth ? [x.id] : []), ...(x.type === T_DSP || x.source || x.type === T_DBX ? [x.id + '~api'] : [])];
  keys.filter(k => !t.kn.ext[k]).forEach(k => { const api = k.endsWith('~api'); const n = x.source ? Object.values(DPS).filter(d => d.sysType === x.type).length : 0; t.kn.ext[k] = { name: x.name, cfg: now(), cby: S.me.id, out: !api, del: '', run: '', bad: {}, tasks: api ? [{ id: uid('x'), s: now(), e: now(), st: 'Completed', m: 'Automatic', n: [n, 0, 0, 0, 0] }] : [], ...(api ? { first: now() } : { user: '', auto: false }) }; }); });

/* ---------- timed steps ---------- */
B.J.meReady = a => { const s = Me.sol(a.id); if (!s || s.st !== 'Processing') return; const A = APPS[s.app]; s.mod = now();
  if (s.sys) { s.st = 'Ready'; return Me.note(`${s.name} is ready`, a.d || 'Your changes are saved.'); } // edited or upgraded
  if (['owner', 'partner'].includes(A.act)) { s.wait = true; if (A.act === 'owner') s.code = String(100000 + Math.floor(B.rnd(s.id)() * 899999)); return Me.note('Action required', A.act === 'owner' ? `${s.name}: the owner must activate the account. Open the tenant in Resources and choose View Details.` : `${s.name}: create the connection in the external system. Open the tenant in Resources and choose View Tenant Notifications.`); }
  Me.ready(s); };
Me.ready = s => { const A = APPS[s.app]; const p = s.p; const id = uid(s.app); const n = id.replace(/\W/g, '').slice(-8).padStart(8, 'a'); const kind = { con: 'bdc-connect', dbx: 'databricks', comp: 'data-composer', hana: 'hana', hdl: 'hdl', rel: 'reltio', snow: 'snowflake' }[s.app];
  const name = A.host ? `${p.host}.${p.dc}` : p.inst ? p.inst : `${kind}-${n}`; const url = A.host ? `https://${p.host}.${p.dc}.hcs.cloud.example` : s.app === 'dbx' ? 'https://accounts.databricks.example/select-workspace' : `https://${n}.${kind}.example`;
  Object.assign(s, { st: 'Ready', wait: false, mod: now(), sys: id }); S.systems.push({ id, name, type: A.t, label: A.host ? `${A.t} (cf-${p.dc})` : A.t, ver: '', url, dc: p.dc, hid: true });
  if (s.form) S.forme.forms.push({ id: uid('f'), name: s.form, type: A.form, status: 'Ready', systems: [id, p.ias || 'ias'], auto: true });
  if (s.app !== 'con') Me.post(s, 'welcome'); Me.note(`${s.name} is ready`, s.app === 'con' ? 'The connection is active.' : `A welcome email was sent to ${p.mail || S.me.email}.`, s.id); };
B.J.meGone = a => { const s = Me.sol(a.id); if (!s) return; S.forme.sols = S.forme.sols.filter(x => x !== s); const x = B.sys(s.sys);
  if (x) { S.forme.forms = S.forme.forms.filter(f => !(f.auto && f.systems.includes(x.id))); x.gone = true; delete S.forme.tn[x.id]; const c = Me.cockpits()[0]; if (S.forme.ck === x.id && c) Me.tenant(c.id); } Me.note(`${s.name} was deleted`, 'The solution and its tenants are removed.'); };
B.J.meForm = a => { const f = Me.form(a.id); if (!f || f.status !== 'Synchronizing') return; const fresh = f.add || (S.forme.forms.includes(f) ? f.systems : []); f.status = 'Ready'; f.systems.push(...(f.add || [])); delete f.add; if (f.type === F_BDC) fresh.map(B.sys).filter(x => x.type === PCE).forEach(x => Me.pceNew(x, f));
  if (f.type === F_BDC && S.forme.forms.includes(f)) { S.forme.forms = S.forme.forms.filter(x => x !== f); Me.tn(f.systems.find(i => B.isT(i, T_BDC))).formations.unshift(f); }
  const t = Me.own(f); if (t) Me.extract(t, f); Me.note(`Formation ${f.name} is ready`, a.d || 'All systems are connected.'); };
B.J.meCons = a => { const c = S.forme.consent.find(x => x.id === a.id); if (!c || c.st !== 'Pending') return; c.st = 'Approved'; if (c.kind === 'System' && !B.sys('sf3')) S.systems.push({ id: 'sf3', name: 'SFRETAILUS', type: SFSF, label: 'SAP SuccessFactors (DC68)', alias: 'SFUS', ver: '2511', full: '2511', url: Me.FOREIGN, source: true, conn: 'Connected', hid: true });
  Me.note('Consent request approved', c.kind === 'System' ? 'The system SFRETAILUS can now be added to a formation. Choose Synchronize Systems in the Systems tab first.' : `You can now add systems of the type ${c.sys}.`); };

/* ---------- emails: the practice mailbox ---------- */
Me.post = (s, kind) => { S.forme.mail.unshift({ id: uid('ml'), sol: s.id, app: s.app, sys: s.sys, kind, to: s.p.mail || S.me.email, first: s.p.first || S.me.first, code: s.code || '', at: now(), read: false }); };
Me.mailSub = m => m.kind === 'code' ? 'Your one-time code' : `Welcome to ${APPS[m.app].n}`;
Me.mailbox = id => { const L = S.forme.mail; let cur = L.find(m => m.id === id) || L.find(m => m.sol === id) || L[0]; const { d, close } = dialogShell('Mailbox', 'xl'); d.classList.add('memb');
  const draw = () => { if (cur) cur.read = true; const x = cur && B.sys(cur.sys); const A = cur && APPS[cur.app];
    d.innerHTML = `<div class="memail"><div class="meml">${L.map(m => `<button class="${m === cur ? 'on' : ''} ${m.read ? '' : 'new'}" data-m="${m.id}"><b>${esc(APPS[m.app].n)}</b><span>${esc(Me.mailSub(m))}</span><small>${Me.dt(m.at)}</small></button>`).join('')}</div><div class="memr">${cur ? `<h2>${esc(Me.mailSub(cur))}</h2><p class="muted">${esc(APPS[cur.app].n)}, to ${esc(cur.to)}</p><hr><p>Hello ${esc(cur.first)},</p>${cur.kind === 'code' ? `<p>Use this code to verify your email address:</p><p class="mecode">${cur.code}</p>` : `<p>Thank you for choosing ${esc(A.n)}. Please find below your account details to access the application.</p><h4>Account Details</h4><p><b>${esc(A.n)} URL:</b><br>${x ? Me.open(x) : ''}</p><p><b>Username:</b> ${esc(cur.to)}</p>`}` : '<ui5-illustrated-message name="NoMail" title-text="No emails" subtitle-text="Welcome emails and one-time codes arrive here."></ui5-illustrated-message>'}</div></div><div slot="footer" class="dlg-foot"><ui5-button id="mbx">Close</ui5-button></div>`;
    $$('[data-m]', d).forEach(b => { b.onclick = () => { cur = L.find(m => m.id === b.dataset.m); draw(); }; }); $('#mbx', d).onclick = close; }; draw(); save(); };
Me.go = x => { $$('ui5-dialog[open]').forEach(d => { d.open = false; }); const s = S.forme.sols.find(y => y.sys === x.id);
  if (x.type === T_BDC) { Me.tenant(x.id); go('#/bdc/home'); } else if (s && s.app === 'snow' && !s.used) Me.snow(s); else B.openSystem(x); }; // the first visit activates a Snowflake account
Me.open = x => `<a href="javascript:void 0" class="mei" data-cb="${cb(() => Me.go(x))}" title="${esc(x.url)}"><span class="ell">${esc(x.url)}</span><ui5-icon name="inspect"></ui5-icon></a>`;

/* ---------- frame ---------- */
Products.forme = { title: 'SAP for Me', homeHash: '#/forme', shell: 'orca',
  nav: ctx => [{ label: 'Home', icon: 'home', href: '#/forme/home' }, { sect: 'Dashboards' }, { label: 'Portfolio & Products', icon: 'product', href: '#/forme/portfolio', match: ctx && ['bdc', 'estimator'].includes(ctx.parts[0]) ? '#/forme/' + ctx.parts[0] : '#/forme/portfolio' }, { label: 'Systems & Provisioning', icon: 'along-stacked-chart', href: '#/forme/systems' }, { label: 'Users & Contacts', icon: 'customer-briefing', href: '#/forme/contacts' }, { label: 'Status', icon: 'task', href: '#/forme/status', low: true }],
  drawShell(ctx, nav) {
    Orca.draw(this, ctx, nav, [{ icon: 'bell', label: 'Notifications', fn: el => Me.bell(el) }, { icon: 'sys-help', label: 'Help', fn: () => window.open('https://help.sap.com/docs/business-data-cloud', '_blank', 'noopener') }], { cls: 'me', noBack: true, user: 'person-placeholder', mid: '<span class="mesq"><ui5-input id="meQ" placeholder="Search" show-clear-icon accessible-name="Search SAP for Me"><ui5-icon slot="icon" name="search"></ui5-icon></ui5-input></span>' });
    $('#meQ').addEventListener('keydown', e => { if (e.key === 'Enter') { const v = $('#meQ').value.trim(); if (v) go('#/forme/search?q=' + encodeURIComponent(v)); } });
  },
  markNav: (ctx, nav) => Orca.mark(ctx, nav), onPage() { Orca.title([{ label: 'SAP for Me' }]); Orca.counts([S.forme.notes.filter(n => !n.read).length]); Orca.tabs(); },
  profile: el => showMenu(el, [{ label: `Mailbox (${S.forme.mail.filter(m => !m.read).length})`, icon: 'email', fn: () => Me.mailbox() }, { label: 'Open BDC Cockpit', icon: 'database', fn: () => go('#/bdc') }, { label: 'MyBDC start page', icon: 'education', fn: () => go('#/') }, null, { label: 'Reset sample data', icon: 'refresh', fn: () => B.reset() }]),
  page(ctx) { if (!ctx.parts.length) ctx.hash = '#/forme/home'; return (Me.pages[ctx.parts[0] || 'home'] || Me.pages.home)(ctx); } };
Me.bell = el => { const pop = document.createElement('ui5-popover'); pop.setAttribute('placement', 'Bottom'); pop.setAttribute('header-text', 'Notifications'); pop.style.width = '24rem'; const L = S.forme.notes; const has = n => n.mail && S.forme.mail.some(m => m.sol === n.mail);
  pop.innerHTML = L.length ? L.slice(0, 12).map((n, i) => `<div class="menote ${n.read ? '' : 'new'}"><b>${esc(n.t)}</b><p>${esc(n.d)}</p><small>${Me.dt(n.at)}</small>${has(n) ? ` <a href="javascript:void 0" data-i="${i}">Show email</a>` : ''}</div>`).join('') : '<p class="muted">No new notifications</p>';
  $$('a[data-i]', pop).forEach(a => { a.onclick = () => { pop.open = false; Me.mailbox(L[+a.dataset.i].mail); }; }); L.forEach(n => { n.read = true; }); save(); pop.addEventListener('close', () => { pop.remove(); Orca.counts([0]); }); document.body.appendChild(pop); pop.opener = el; pop.open = true; };

/* ---------- building blocks of the pages ---------- */
Me.card = (t, html, act = '', cls = '') => `<section class="mecard ${cls}"><div class="mech"><h3>${t}</h3><span class="grow"></span>${act}</div>${html}</section>`;
Me.row = (a, b) => `<p class="merow"><span>${a}</span><b>${b}</b></p>`;
Me.head = (t, o = {}) => `<div class="ohead">${o.crumb ? `<p class="mecr"><a href="#/forme/portfolio">Portfolio & Products</a> / ${esc(o.crumb)}</p>` : ''}<div class="ohrow"><h1 class="grow">${esc(t)}</h1>${o.right || ''}</div>${o.sub || ''}${o.tabs ? B.tabs(o.tabs.map(([id, label]) => ({ id, label, href: o.base + '/' + id })), o.tab) : ''}</div>`;
Me.page = (title, head, body) => ({ cls: 'opage', title, html: head + `<div class="obody">${body}</div>` });
Me.bar = (used, all) => { const p = all ? Math.round(used / all * 100) : 0; return `<div class="mebar"><span>${p}%</span><i><b style="width:${Math.min(100, p)}%"></b></i><ui5-icon name="${p > 100 ? 'alert' : 'sys-enter-2'}" class="${p > 100 ? 'twarn' : 'tok'}"></ui5-icon></div>`; };
Me.search = (o, ph = 'Search') => `<ui5-input class="osearch" placeholder="${ph}" value="${esc(o.q)}" show-clear-icon data-chg="${cb(el => { o.q = el.value.trim(); render(); })}"><ui5-icon slot="icon" name="search"></ui5-icon></ui5-input>`;

/* ---------- Home, Portfolio & Products, Systems & Provisioning, Users & Contacts, Status, Search ---------- */
Me.PRODUCTS = [['SAP Business Data Cloud, core capacity', 'Cloud', '240,000 Capacity Units', '2026-07-01'], ['Cloud ERP Intelligence', 'Cloud', '1', '2026-07-01'], ['People Intelligence', 'Cloud', '1', '2026-07-01'], ['Compute Credits - SAP Snowflake', 'Cloud', '5,000 Credits', '2026-10-15'], ['Optimized Storage - SAP Snowflake', 'Cloud', '10 TB', '2026-10-15'], [PCE, 'Cloud', '400 FUE', '2025-02-01'], [PUB, 'Cloud', '120 FUE', '2026-03-01'], [SFSF + ' Employee Central', 'Cloud', '3,200 Users', '2024-09-01'], ['SAP Cloud Connector', 'On-Premise', '-', '2025-02-01']];
Me.pkgCard = () => { const e = Me.es(); const u = Me.used(); const by = {}; Me.sols().forEach(s => { if (s.cu) by[s.app] = (by[s.app] || 0) + s.cu; }); const L = Object.keys(by).length ? by : { sac: 0, dsp: 0 };
  return Me.card(T_BDC, `<div class="mequick"><div><b class="mebig">${fmtNum(u)}<small> / ${fmtNum(e.cu)}</small></b><span class="tok">Capacity Units</span></div>${Me.bar(u, e.cu)}</div>${Object.entries(L).map(([k, n]) => Me.row(esc(APPS[k].n), cu(n))).join('')}<p>${btn('Go to Applications', () => go(Me.url('apps')))}</p>`, menuBtn('…', [{ label: 'Open Product Package', icon: 'product', fn: () => go(Me.url('overview')) }, { label: 'View Quota', icon: 'pie-chart', fn: () => go(Me.url('quota')) }], 'ghost')); };
Object.assign(Me.pages, {
  home: () => Me.page('Home', Me.head(`Welcome, ${S.me.first}`), `<div class="megrid">${Me.pkgCard()}${Me.card('My Systems', `<b class="mebig">${Me.all().length}</b><p>Systems</p>${Object.entries(Me.all().reduce((a, x) => { a[x.type] = (a[x.type] || 0) + 1; return a; }, {})).slice(0, 5).map(([k, n]) => Me.row(esc(k), n)).join('')}`, btn('View all', () => go('#/forme/systems'), 'ghost'))}${Me.card('Formations', Me.forms().map(f => Me.row(esc(f.name), Me.stat(f.status))).join('') || '<p class="muted">No formations</p>', btn('View all', () => go(Me.url('landscape', 'formations')), 'ghost'))}${Me.card('Notifications', S.forme.notes.slice(0, 4).map(n => `<p><b>${esc(n.t)}</b><br><span class="muted">${esc(n.d)}</span></p>`).join('') || '<p class="muted">No new notifications</p>')}</div>`),
  portfolio: ctx => { const T = [['overview', 'Overview'], ['products', 'My Product Portfolio'], ['packages', 'My Product Packages']]; const tab = T.some(t => t[0] === ctx.parts[1]) ? ctx.parts[1] : 'overview'; const v = Me.ui.pk = Me.ui.pk || { list: false }; const P = Me.PRODUCTS; const on = P.filter(p => p[1] === 'On-Premise').length; const info = `${Object.keys(APPS).length} applications, ${plural(Me.sols().length, 'solution')}`;
    const body = { overview: () => `<div class="megrid">${Me.card('My Purchased Products', `<b class="mebig">${P.length}</b><p>Products</p>${Me.row('On-Premise', on)}${Me.row('Cloud', P.length - on)}${Me.row('Account', `${Me.ORG} (0000907416)`)}`, btn('View all', () => go('#/forme/portfolio/products'), 'ghost'))}${Me.pkgCard()}${Me.card('My Product Packages', `<p><a href="${Me.url('overview')}">${T_BDC}</a><br><span class="muted">${info}</span></p>`, btn('View all', () => go('#/forme/portfolio/packages'), 'ghost'))}</div>`,
      products: () => B.list('Products', [{ h: 'Product', f: r => esc(r[0]), w: '46%' }, { h: 'Type', f: r => r[1] }, { h: 'Quantity', f: r => r[2] }, { h: 'Contract Start', f: r => fmtDay(r[3]), sort: r => r[3] }], P, { id: 'mepr' }),
      packages: () => `<section class="mebx"><div class="obh">${seg(['Tiles', 'List'], v.list ? 'List' : 'Tiles', x => { v.list = x === 'List'; render(); }, { Tiles: 'grid', List: 'list' })}</div>${v.list ? `<table class="otab" style="min-width:0"><thead><tr><th>Name</th><th>Applications</th><th>Solutions</th></tr></thead><tbody><tr><td><a href="${Me.url('overview')}">${T_BDC}</a></td><td>${Object.keys(APPS).length}</td><td>${Me.sols().length}</td></tr></tbody></table>` : `<div class="meapps"><a class="meapp" href="${Me.url('overview')}"><div class="mech"><ui5-icon name="database" style="color:#0070f2"></ui5-icon></div><b>${T_BDC}</b><p>${info}</p></a></div>`}</section>` }[tab]();
    return Me.page('Portfolio & Products', Me.head('Portfolio & Products', { tabs: T, tab, base: '#/forme/portfolio' }), body); },
  systems: ctx => { const tab = ctx.parts[1] === 'provisioning' ? 'provisioning' : 'list'; return Me.page('Systems & Provisioning', Me.head('Systems & Provisioning', { tabs: [['list', 'Systems'], ['provisioning', 'Provisioning']], tab, base: '#/forme/systems' }), tab === 'list' ? Me.sysList() : B.list('Provisioned Tenants', [{ h: 'Solution', w: '30%', f: s => `<a href="${Me.url('resources', 't-' + s.id)}">${esc(s.name)}</a>` }, { h: 'Application', f: s => esc(APPS[s.app].n), w: '26%' }, { h: 'Entitlement System', f: s => esc(S.forme.es[s.es].name) }, { h: 'Data Center', f: s => esc(dcName(s.p.dc)) }, { h: 'Status', w: '9rem', f: s => Me.stat(s.st) }], S.forme.sols, { id: 'meten' })); },
  contacts: () => Me.page('Users & Contacts', Me.head('Users & Contacts'), `<ui5-message-strip design="Information" hide-close-button style="margin-bottom:1rem">To provision applications, your user needs the authorization Edit Cloud Data for the installation number of the product package. The default role Cloud Administrator includes it.</ui5-message-strip>${B.list('My Important Contacts', [{ h: 'Name', f: r => esc(r[0]) }, { h: 'S-User ID', f: r => r[1] }, { h: 'Role', f: r => r[2] }, { h: 'Authorizations', w: '30%', f: r => r[3] }, { h: 'Installation Numbers', f: r => r[4] }], SEED_USERS.map((u, i) => [u.name, 'S00' + (21481230 + i * 777), i === 0 ? 'Cloud Administrator' : i === 1 ? 'User Administrator' : 'User', i === 0 ? 'Edit Cloud Data, Display Cloud Data' : 'Display Cloud Data', i < 2 ? '0021094417, 0021168020' : '0021094417']), { id: 'meco' })}`),
  status: () => Me.page('Status', Me.head('Status'), B.list('Cloud Service Status', [{ h: 'Service', f: s => esc(s.name), w: '34%' }, { h: 'Type', f: s => esc(s.type), w: '30%' }, { h: 'Data Center', f: s => esc(dcName(s.dc)) || '-' }, { h: 'Status', f: () => Me.stat('Available') }], Me.all(), { id: 'mest' })),
  search: ctx => { const q = (ctx.q.q || '').toLowerCase(); const L = [...S.forme.sols.map(s => [s.name, 'Solution', Me.url('resources', s.id)]), ...Me.all().map(s => [s.name, s.type, Me.url('landscape', 'systems')]), ...Me.forms().map(f => [f.name, 'Formation', Me.url('landscape', 'formations')]), ...Object.values(APPS).map(a => [a.n, 'Application', Me.url('apps')]), ...Me.PRODUCTS.map(p => [p[0], 'Product', '#/forme/portfolio/products'])].filter(x => (x[0] + ' ' + x[1]).toLowerCase().includes(q)); return Me.page('Search', Me.head('Search'), B.list(`Results for "${ctx.q.q || ''}"`, [{ h: 'Name', f: r => `<a href="${r[2]}">${esc(r[0])}</a>` }, { h: 'Type', f: r => esc(r[1]) }], L, { id: 'mesr' })); },
});
