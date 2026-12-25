/* UI kit for the SAP Databricks screens. Databricks does not use Fiori, so it has its own buttons, menus, dialogs, tables
   and trees here. All parts return HTML strings, like the helpers in core.js. Handlers are kept in their own register
   (DX.on.*), because an open editor or dialog must survive a render() of the page behind it. DX.paint() changes only what is
   different in the page, so scroll positions, the cursor and open editors stay where they are. */
'use strict';
const DX = { nav: [], news: [], pages: {}, hooks: {} };
(() => {
  /* ---------- icons: Lucide (dbx-icons.js) and a few drawn here ---------- */
  const BOOK = '<path d="M18 9.500V4a1 1 0 0 0-1-1H6.500A2.500 2.500 0 0 0 4 5.500v13A2.500 2.500 0 0 0 6.500 21H10"/><path d="M4 5.800A2.300 2.300 0 0 0 6.300 7.500H18"/>';
  const OWN = {
    'cat-home': BOOK + '<path d="M13 21v-5.200l4-3.300 4 3.300V21h-2.800v-3h-2.400v3z"/>',
    'cat-gear': BOOK + '<circle cx="17" cy="17.300" r="2"/><path d="M17 12.800v1.700M17 20.100v1.700M12.500 17.300h1.700M19.800 17.300h1.700M13.900 14.200l1.200 1.200M18.900 19.200l1.200 1.200M20.100 14.200l-1.200 1.200M15.100 19.200l-1.200 1.200"/>',
    'cat-share': BOOK + '<circle cx="13.700" cy="17.300" r="1.500"/><circle cx="19.500" cy="14" r="1.500"/><circle cx="19.500" cy="20.500" r="1.500"/><path d="M15 16.500l3.200-1.800M15 18l3.200 1.800"/>',
    'cat-own': '<path d="M18 21V4a1 1 0 0 0-1-1H6.500A2.500 2.500 0 0 0 4 5.500v13A2.500 2.500 0 0 0 6.500 21H18"/><path d="M4 5.800A2.300 2.300 0 0 0 6.300 7.500H18"/>',
    'cat-foreign': BOOK + '<path d="M13 17h8M18.500 14.300L21.200 17l-2.700 2.700"/>',
    schema: '<ellipse cx="12" cy="6" rx="7.500" ry="3"/><path d="M4.500 6v6c0 1.660 3.360 3 7.500 3s7.500-1.340 7.500-3V6"/><path d="M4.500 12v6c0 1.660 3.360 3 7.500 3s7.500-1.340 7.500-3v-6"/>',
    'cloud-db': '<path d="M9 18H6.500a4 4 0 0 1-.6-7.960A6 6 0 0 1 17.600 9H18a4 4 0 0 1 3.500 2"/><ellipse cx="17" cy="14.500" rx="4" ry="1.700"/><path d="M13 14.500v4.300c0 .9 1.800 1.700 4 1.700s4-.8 4-1.700v-4.300"/>',
    'cloud-model': '<path d="M9 18H6.500a4 4 0 0 1-.6-7.960A6 6 0 0 1 17.600 9H18a4 4 0 0 1 3.600 2.300"/><circle cx="13.500" cy="19" r="1.500"/><circle cx="20" cy="19.500" r="1.500"/><circle cx="17" cy="14" r="1.500"/><path d="M16.200 15.300l-1.900 2.400M17.700 15.300l1.600 2.800"/>',
    models: '<circle cx="5.500" cy="6" r="2"/><circle cx="18.500" cy="5.500" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="6" cy="18.500" r="2"/><circle cx="18.500" cy="18" r="2"/><path d="M7.200 7.200l3.200 3.300M16.900 6.900l-3.400 3.500M10.500 13.500l-3 3.500M13.600 13.300l3.300 3.300M7.500 5.900l9-.3"/>',
    agents: '<circle cx="11" cy="8.500" r="3.500"/><path d="M4 20.500c0-3.600 3-6 7-6s7 2.400 7 6z"/><path d="M18.500 2.500l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8z"/>',
    gateway: '<rect x="8.500" y="3" width="7" height="5" rx="1"/><rect x="2.500" y="16" width="5" height="5" rx="1"/><rect x="9.500" y="16" width="5" height="5" rx="1"/><rect x="16.500" y="16" width="5" height="5" rx="1"/><path d="M12 8v8M5 16v-4h14v4"/>',
    genie: '<path d="M3 13.500h14.500c.3 3.400-2.200 5.500-5.700 5.500-3.300 0-5.300-1.400-6-3.200-1.500-.1-2.500-.9-2.800-2.300z"/><path d="M17.500 14c1.700 0 2.600-1.300 4-1.300"/><path d="M8.500 21.500h6.500"/><path d="M11 3l.9 2.600 2.600.9-2.600.9L11 10l-.9-2.600-2.600-.9 2.600-.9z" fill="currentColor" stroke="none"/>',
    queries: '<path d="M10 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8l6 6v4"/><path d="M14 3v6h6"/><path d="M13 16l2.500 2.500L13 21M18 21h3.500"/>',
    sqled: '<rect x="3" y="3.500" width="18" height="17" rx="1.500"/><path d="M3 8h18M7 12l2.500 2.200L7 16.500M12 16.500h4"/>',
    pipe: '<path d="M3 15h4a3 3 0 0 0 3-3V9.500A5.500 5.500 0 0 1 15.500 4H21v5h-4a2 2 0 0 0-2 2v3.500A5.500 5.500 0 0 1 9.500 20H3zM6 15v5M18 4v5"/>',
    jobs: '<circle cx="6" cy="5.500" r="2.500"/><circle cx="18" cy="12" r="2.500"/><circle cx="6" cy="18.500" r="2.500"/><path d="M8.500 5.500h7a3.200 3.200 0 0 1 2.500 4M15.500 12h-7a3.200 3.200 0 0 0-2.500 4M8.500 18.500H21"/>',
    genie: '<path d="M5.500 3.500h13A2.500 2.500 0 0 1 21 6v8.500a2.500 2.500 0 0 1-2.500 2.500H13l-4.700 4v-4H5.500A2.500 2.500 0 0 1 3 14.500V6a2.500 2.500 0 0 1 2.500-2.500z"/><path d="M12 6.300c.4 2.300 1.500 3.500 3.900 3.950-2.400.45-3.500 1.650-3.900 3.950-.4-2.300-1.500-3.500-3.900-3.950 2.400-.45 3.500-1.650 3.900-3.950z" fill="currentColor" stroke="none"/>',
    stopfill: '<rect x="5" y="5" width="14" height="14" rx="2.500" fill="currentColor" stroke="none"/>',
    asst: '<path d="M12 2.500c.9 5.400 4.100 8.600 9.500 9.500-5.400.9-8.600 4.100-9.500 9.500-.9-5.400-4.100-8.600-9.500-9.500 5.400-.9 8.600-4.100 9.500-9.500z"/>',
    pinfill: '<path d="M12 17v5M9 10.800a2 2 0 0 1-1.100 1.800l-1.800.9A2 2 0 0 0 5 15.200V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.8a2 2 0 0 0-1.100-1.800l-1.800-.9A2 2 0 0 1 15 10.800V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" fill="currentColor"/>',
    starfill: '<path d="M12 2.600l2.900 5.900 6.500.9-4.700 4.600 1.100 6.500L12 17.400l-5.800 3.100 1.100-6.500L2.600 9.400l6.500-.9z" fill="currentColor"/>',
    folderfill: '<path d="M2.500 6a2 2 0 0 1 2-2h4.200a2 2 0 0 1 1.600.8L11.500 6.500h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z" fill="currentColor" stroke="none"/>',
    offline: '<path d="M18.500 5.500a9 9 0 0 0-13 12.500M7.500 19.600A9 9 0 0 0 20.300 8.200M20.500 3.500l-17 17"/><path d="M9 12.500a3 3 0 0 1 3.500-3.400"/>',
    pop: '<path d="M4 20v-4M9.300 20v-8M14.600 20V8" /><path d="M20 20V4" opacity=".3"/>',
    dots9: [5, 12, 19].flatMap(y => [5, 12, 19].map(x => `<circle cx="${x}" cy="${y}" r="1.900" fill="currentColor" stroke="none"/>`)).join(''),
    'circle-minus': '<circle cx="12" cy="12" r="9.500"/><path d="M8 12h8"/>',
    'v-bubble': '<path d="M3 3v18h18"/><circle cx="9" cy="14.500" r="2"/><circle cx="15.500" cy="8.500" r="3.500"/>',
    'v-combo': '<path d="M3 3v18h18"/><path d="M7.500 17v-4M12 17v-6M16.500 17v-3"/><path d="M6.500 9l4-3 4 2 5-4"/>',
    'v-hist': '<path d="M3 3v18h18"/><path d="M6 18v-4h3.500v4M9.500 18V8H13v10M13 18v-7h3.500v7M16.500 18v-3H20v3"/>',
    'v-sankey': '<path d="M3 4v9M3 16v4M21 4v5M21 13v7"/><path d="M3 6.500c9 0 9 0 18 0M3 11c9 0 9 5 18 5M3 18c9 0 9 1 18 1" opacity=".75"/>',
    'v-sun': '<circle cx="12" cy="12" r="3"/><path d="M12 6a6 6 0 1 1-5.600 3.800"/><path d="M12 2.500a9.500 9.500 0 0 1 9 12.500M8.500 20.800a9.500 9.500 0 0 1-5-5"/>',
    'v-heat': '<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/><path d="M9 9h6v6H9zM15 3h6v6h-6z" fill="currentColor" fill-opacity=".45" stroke="none"/>',
    synctab: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8.500 4v16M18 9.500h-6M14 7.500l-2 2 2 2M12 15h6"/>',
    dot: '<circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/>',
    boxes3: '<rect x="9" y="2.500" width="6" height="5" rx="1"/><rect x="9" y="9.500" width="6" height="5" rx="1"/><rect x="9" y="16.500" width="6" height="5" rx="1"/>',
    'sort-no': '<path d="M3 6h9M3 12h6M3 18h3M17.500 4v16M14.500 7l3-3 3 3M14.500 17l3 3 3-3"/>',
    'sort-up': '<path d="M3 6h3M3 12h6M3 18h9M17.500 20V4M14 7.500L17.500 4 21 7.500"/>',
    'sort-dn': '<path d="M3 6h9M3 12h6M3 18h3M17.500 4v16M14 16.500l3.500 3.500 3.500-3.500"/>',
    brackets: '<path d="M8 4H5v16h3M16 4h3v16h-3"/>',
    tbl: '<rect x="3" y="3.500" width="18" height="17" rx="1.500"/><path d="M3 9h18M9 9v11.500M15 9v11.500"/>',
    tview: '<path d="M7 17.500H4.500A1.500 1.500 0 0 1 3 16V5a1.500 1.500 0 0 1 1.500-1.500h12A1.500 1.500 0 0 1 18 5v2.500"/><rect x="7" y="7.500" width="14" height="13" rx="1.500"/><path d="M7 12h14M12 12v8.500"/>',
    tmet: '<rect x="3" y="3.500" width="18" height="17" rx="1.500"/><path d="M3 10.500h18M9 10.500v10M15 10.500v10M7.500 3.500v3M12 3.500v4M16.500 3.500v3"/>',
    tmat: '<path d="M20.500 11V5a1.500 1.500 0 0 0-1.500-1.500H4.500A1.500 1.500 0 0 0 3 5v14a1.500 1.500 0 0 0 1.500 1.500H11M3 9h17.500M9 9v11.500"/><path d="M21.500 15.500a4 4 0 0 0-7-.8l-.9 1M13.500 13v2.700h2.700M13.800 18.200a4 4 0 0 0 7 .8l.9-1M21.800 20.700V18h-2.700"/>',
    tstream: '<path d="M20.500 11V5a1.500 1.500 0 0 0-1.500-1.500H4.500A1.500 1.500 0 0 0 3 5v14a1.500 1.500 0 0 0 1.500 1.500H11M3 9h17.500M9 9v11.500"/><path d="M13 15.500c1.500-1.300 2.800-1.300 4.200 0s2.800 1.300 4.300 0M13 19.500c1.500-1.300 2.800-1.300 4.200 0s2.800 1.300 4.300 0"/>',
    volume: '<path d="M21 11V8.500A1.500 1.500 0 0 0 19.500 7H12L9.700 4.500H4.500A1.500 1.500 0 0 0 3 6v12.500A1.500 1.500 0 0 0 4.500 20H10"/><path d="M17.500 13.500l4 2v4l-4 2-4-2v-4zM13.700 15.600l3.800 1.900 3.800-1.900M17.500 17.500v4"/>',
    fx: '<path d="M5 20c2.500 0 3-1.500 3.500-4.500l1.500-8C10.500 4.800 11.500 4 13.500 4M5.500 10h7M14 12l6 7.500M20 12l-6 7.500"/>',
    badge: '<path d="M12 1.800l2.700 2 3.300-.2 1 3.200 2.800 1.900-1.200 3.100 1.200 3.200-2.800 1.900-1 3.200-3.300-.2-2.700 2-2.700-2-3.300.2-1-3.200-2.800-1.900 1.200-3.200L2.200 8.700 5 6.800l1-3.200 3.300.2z" fill="currentColor" stroke="none"/><path d="M8 12l2.800 2.800L16 9.500" stroke="#fff"/>',
    nope: '<circle cx="12" cy="12" r="9.500" fill="currentColor" stroke="none"/><path d="M8 16l8-8" stroke="#fff" stroke-width="2.600"/>',
    bubble: '<path d="M12 20c5 0 9-3.400 9-7.700S17 4.600 12 4.600s-9 3.400-9 7.700c0 1.900.8 3.600 2.100 4.900L4.500 20.500l3.700-1.200c1.200.5 2.500.7 3.800.7z"/><path d="M8 12.200h.01M12 12.200h.01M16 12.200h.01" stroke-width="2.600"/>',
    num: '<path d="M4 9l2.500-2v10M10.500 9a2.200 2.200 0 1 1 4 1.300L10.300 17h4.600M17.500 7.500a2 2 0 1 1 1.500 3.800 2.300 2.300 0 1 1-1.900 4.300"/>',
    abc: '<path d="M2.500 16L6 7.500 9.500 16M3.700 13.300h4.600M12 8v8M12 13.200a2.400 2.400 0 1 1 0 .1M21.500 11.400a2.500 2.500 0 1 0 0 3.500"/>',
    dec: '<path d="M4.500 15.800h.01" stroke-width="2.800"/><path d="M8 9.500a2.300 2.300 0 0 1 4.600 0v4a2.300 2.300 0 0 1-4.600 0zM16 9.500a2.300 2.300 0 0 1 4.600 0v4a2.300 2.300 0 0 1-4.600 0z"/>',
  };
  const svg = (n, size = 16, cls = '') => `<svg class="dic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${OWN[n] || DIC[n] || ''}</svg>`; const hasIcon = n => !!(OWN[n] || DIC[n]); const iconBody = n => OWN[n] || DIC[n] || '';

  /* ---------- event handlers ---------- */
  const REG = new Map(); let seq = 0; let swept = 0;
  const EV = { click: 'dc', change: 'dh', input: 'di', enter: 'de', dbl: 'dd', ctx: 'dm', key: 'dk', blur: 'db', over: 'dv', drag: 'dg', drop: 'dr' };
  const reg = fn => { const id = 'd' + (++seq); REG.set(id, fn); if (seq - swept > 6000) { swept = seq; setTimeout(sweep, 0); } return id; };
  // forget the handlers of elements that are gone; the newest ones may belong to HTML that is not in the page yet
  const sweep = () => { const used = new Set(); $$(Object.values(EV).map(a => `[data-${a}]`).join(',')).forEach(el => Object.values(EV).forEach(a => { if (el.dataset[a]) used.add(el.dataset[a]); })); for (const id of REG.keys()) if (!used.has(id) && +id.slice(1) < seq - 1500) REG.delete(id); };
  const on = Object.fromEntries(Object.entries(EV).map(([k, a]) => [k, fn => `data-${a}="${reg(fn)}"`])); on.drag = fn => `draggable="true" data-dg="${reg(fn)}"`;
  const near = (e, a) => { const t = e.target && e.target.closest ? e.target.closest(`[data-${a}]`) : null; return t && !t.disabled && t.getAttribute('aria-disabled') !== 'true' ? t : null; };
  const run = (e, a, el = near(e, a)) => { const fn = el && REG.get(el.dataset[a]); if (!fn) return false; fn(el, e); return true; };
  document.addEventListener('click', e => { const el = near(e, 'dc'); if (el) { if (el.tagName === 'A' && !el.getAttribute('href')) e.preventDefault(); run(e, 'dc', el); } });
  document.addEventListener('change', e => run(e, 'dh'));
  document.addEventListener('input', e => { run(e, 'di'); const f = e.target.isConnected && e.target.closest('.dfld'); if (f && f.querySelector('.derr') && !e.target.closest('.dsel')) { f.querySelectorAll('.err').forEach(x => x.classList.remove('err')); f.querySelectorAll('.derr').forEach(x => x.remove()); } }); // a message goes away as soon as the text changes
  /* drag and drop: on.drag(() => ({ text, kind, ... })) gives what is dragged, on.drop(f) takes it with f(what, el, e); f.ok(what, el) says
     whether it fits. The text also lands in editors and in other programs. */
  let held = null; const over = el => { $$('.dropon').forEach(x => { if (x !== el) x.classList.remove('dropon'); }); if (el) el.classList.add('dropon'); };
  const target = e => { if (!held) return null; const el = near(e, 'dr'); const f = el && REG.get(el.dataset.dr); return f && (!f.ok || f.ok(held, el)) ? [el, f] : null; };
  document.addEventListener('dragstart', e => { const el = near(e, 'dg'); const f = el && REG.get(el.dataset.dg); const x = f && f(el, e); if (!x) { if (el) e.preventDefault(); return; } held = x; e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData('text/plain', x.text || ''); });
  document.addEventListener('dragover', e => { const t = target(e); over(t && t[0]); if (t) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } });
  document.addEventListener('drop', e => { const t = target(e); const x = held; over(null); held = null; if (t) { e.preventDefault(); t[1](x, t[0], e); } });
  document.addEventListener('dragend', () => { held = null; over(null); });
  document.addEventListener('dblclick', e => run(e, 'dd'));
  document.addEventListener('focusout', e => run(e, 'db'));
  document.addEventListener('mouseover', e => run(e, 'dv'));
  document.addEventListener('contextmenu', e => { if (near(e, 'dm')) { e.preventDefault(); run(e, 'dm'); } });
  document.addEventListener('keydown', e => {
    if (near(e, 'dk')) run(e, 'dk');
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !e.defaultPrevented) { const el = near(e, 'de'); if (el) { e.preventDefault(); run(e, 'de', el); return; } }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role=button][data-dc],[role=menuitem][data-dc],[role=tab][data-dc],[role=treeitem][data-dc],[role=option][data-dc],[role=switch][data-dc]') && !/^(INPUT|TEXTAREA|BUTTON|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); e.target.click(); }
  });

  /* ---------- change a part of the page without losing focus, scrolling or editors ---------- */
  const keyOf = n => n.nodeType === 1 ? n.dataset.k || n.id || '' : '';
  const same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && keyOf(a) === keyOf(b);
  const morph = (from, to) => {
    const oldV = from.getAttribute('value'); if (from.dataset.keep !== undefined && to.dataset.keep !== undefined && from.dataset.keep === to.dataset.keep) return;
    [...from.attributes].forEach(a => { if (!to.hasAttribute(a.name)) from.removeAttribute(a.name); });
    [...to.attributes].forEach(a => { if (from.getAttribute(a.name) !== a.value) from.setAttribute(a.name, a.value); });
    if (from.tagName === 'INPUT') {
      if (from.type === 'checkbox' || from.type === 'radio') from.checked = to.hasAttribute('checked');
      else if (to.hasAttribute('value')) { const v = to.getAttribute('value'); if (from.value !== v && (from.dataset.ctl !== undefined || oldV !== v)) from.value = v; }
      return;
    }
    if (from.tagName === 'TEXTAREA') { const v = to.textContent; if (from.value !== v && (from.dataset.ctl !== undefined || from.textContent !== v)) { from.value = v; from.textContent = v; } return; }
    kids(from, to);
  };
  const kids = (from, to) => {
    let want = null; const wanted = k => { want = want || new Set([...to.childNodes].map(keyOf)); return want.has(k); };
    const keyed = new Map(); [...from.childNodes].forEach(n => { const k = keyOf(n); if (k) keyed.set(k, n); });
    let cur = from.firstChild;
    [...to.childNodes].forEach(n => {
      const k = keyOf(n); let m = null;
      if (k) { m = keyed.get(k); if (m && !same(m, n)) m = null; } else { while (cur && keyOf(cur) && !wanted(keyOf(cur))) { const x = cur.nextSibling; cur.remove(); cur = x; } if (cur && same(cur, n)) m = cur; }
      if (!m) { from.insertBefore(n, cur); return; }
      if (m === cur) cur = cur.nextSibling; else from.insertBefore(m, cur);
      if (m.nodeType === 1) morph(m, n); else if (m.nodeValue !== n.nodeValue) m.nodeValue = n.nodeValue;
    });
    while (cur) { const x = cur.nextSibling; cur.remove(); cur = x; }
  };
  // parts that draw themselves (editors, results tables, charts, graphs): the element and its content stay as long as "keep" is the same
  const HOSTS = new Map();
  const host = (key, mount, o = {}) => { if (HOSTS.size > 600) for (const k of HOSTS.keys()) if (!$(`[data-host="${CSS.escape(k)}"]`)) HOSTS.delete(k); HOSTS.set(key, { mount, upd: o.upd }); return `<div class="${o.cls || ''}" data-k="h-${esc(key)}" data-host="${esc(key)}" data-keep="${esc(o.keep || key)}" ${o.style ? `style="${o.style}"` : ''} ${o.a || ''}></div>`; };
  const hosts = el => $$('[data-host]', el).forEach(x => { const h = HOSTS.get(x.dataset.host); if (!h) return; if (x._host !== x.dataset.keep) { x._host = x.dataset.keep; x.textContent = ''; h.mount(x); } else if (h.upd) h.upd(x); });
  // removing a focused input fires its blur event, and that handler may draw again: such a drawing waits until the running one is done
  let moving = false; const later = [];
  const paint = (el, html) => {
    if (!el) return; if (moving) { later.push([el, html]); return; }
    const t = document.createElement('template'); t.innerHTML = html; moving = true; try { kids(el, t.content); } finally { moving = false; }
    hosts(el); while (later.length) paint(...later.shift());
  };

  /* ---------- small parts ---------- */
  const attrs = o => `${o.id ? `id="${o.id}"` : ''} ${o.key ? `data-k="${esc(o.key)}"` : ''} ${o.tip ? `data-tip="${esc(o.tip)}"` : ''} ${o.a || ''}`;
  // o: { k: primary | link | danger | ghost | tint, icon, end, menu, sm, dis, tip, cls, id, key, a, on }
  const btn = (label, fn, o = {}) => `<button type="button" class="db ${o.k ? 'db-' + o.k : ''} ${o.sm ? 'db-sm' : ''} ${label === '' || label == null ? 'db-ic' : ''} ${o.on ? 'on' : ''} ${o.cls || ''}" ${fn ? on.click(fn) : ''} ${o.dis ? 'disabled' : ''} ${attrs(o)} ${label ? '' : `aria-label="${esc(o.tip || o.icon || '')}"`}>${o.busy ? spin(14) : o.icon ? svg(o.icon, o.is || 16) : ''}${label ? `<span>${label}</span>` : ''}${o.menu ? svg('chevron-down', 14) : o.end ? svg(o.end, 14) : ''}</button>`;
  const link = (label, hrefOrFn, o = {}) => typeof hrefOrFn === 'function' ? `<a class="dl ${o.cls || ''}" role="button" tabindex="0" ${on.click(hrefOrFn)} ${attrs(o)}>${label}</a>` : `<a class="dl ${o.cls || ''}" href="${esc(hrefOrFn)}" ${o.out ? 'target="_blank" rel="noopener"' : ''} ${attrs(o)}>${label}${o.out ? ' ' + svg('external-link', 13) : ''}</a>`;
  const spin = (size = 16) => `<span class="dspin" style="width:${size}px;height:${size}px"></span>`;
  // colour: '' grey, indigo, teal, lime, lemon, coral, pink, purple, turquoise, brown
  const tag = (text, color = '', o = {}) => `<span class="dtag ${color ? 't-' + color : ''} ${o.cls || ''}" ${attrs(o)}>${o.icon ? svg(o.icon, 13) : ''}<span>${text}</span>${o.x ? `<a role="button" tabindex="0" aria-label="Remove" ${on.click(o.x)}>${svg('x', 12)}</a>` : ''}</span>`;
  const COL = ['#434a93', '#137d5a', '#b45091', '#c1666b', '#8a63bf', '#a6630c', '#04867d', '#c83243'];
  const av = (name, size = 24) => { const s = String(name || '?'); let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return `<span class="dav" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.46)}px;background:${COL[h % COL.length]}">${esc(s[0].toUpperCase())}</span>`; };
  const box = (kind, html, o = {}) => `<div class="dbox b-${kind}" role="${kind === 'error' ? 'alert' : 'status'}" ${attrs(o)}>${svg({ info: 'info', warn: 'triangle-alert', error: 'circle-alert', ok: 'circle-check' }[kind] || 'info')}<div class="grow">${o.title ? `<b>${o.title}</b>` : ''}${html ? `<div>${html}</div>` : ''}</div>${o.act || ''}${o.x ? btn('', o.x, { icon: 'x', k: 'ghost', sm: 1, tip: 'Close' }) : ''}</div>`;
  const empty = (icon, title, text = '', act = '') => `<div class="dempty">${icon ? svg(icon, 56) : ''}${title ? `<b>${title}</b>` : ''}${text ? `<p>${text}</p>` : ''}${act}</div>`;
  const kv = (rows, o = {}) => `<dl class="dkv ${o.cls || ''}">${rows.filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v === '' || v == null ? '<span class="dmut">-</span>' : v}</dd>`).join('')}</dl>`;
  const crumb = list => `<nav class="dcrumb" aria-label="Breadcrumb">${list.map(c => `${c.href ? `<a href="${esc(c.href)}">${esc(c.l)}</a>` : c.fn ? `<a role="button" tabindex="0" ${on.click(c.fn)}>${esc(c.l)}</a>` : `<span>${esc(c.l)}</span>`}${svg('chevron-right', 12)}`).join('')}</nav>`;
  // page title: { crumbs, icon, title, after, right, sub }
  const head = o => `<header class="dhead">${o.crumbs ? crumb(o.crumbs) : ''}<div class="dhrow">${o.icon ? `<span class="dhic">${svg(o.icon, 18)}</span>` : ''}<h1>${o.title}</h1>${o.after || ''}<span class="grow"></span>${o.right || ''}</div>${o.sub ? `<div class="dhsub">${o.sub}</div>` : ''}</header>`;
  // fn(id) runs on a click; with o.href(id) the tabs are links
  const tabs = (list, cur, fn, o = {}) => `<div class="dtabs ${o.cls || ''}" role="tablist">${list.filter(Boolean).map(t => { const id = t.id || t; const h = o.href ? o.href(id) : ''; const cls = `${id === cur ? 'on' : ''} ${t.dis ? 'dis' : ''}`; const inner = `${esc(t.l || t)}${t.dot ? '<i class="dnew"></i>' : ''}${t.n != null ? ` <i class="dcnt">${t.n}</i>` : ''}${t.info ? ` <span class="dinfo" data-tip="${esc(t.info)}">${svg('info', 14)}</span>` : ''}`;
    return h && !t.dis ? `<a role="tab" class="${cls}" aria-selected="${id === cur}" href="${esc(h)}" data-k="tab-${esc(id)}">${inner}</a>` : `<a role="tab" class="${cls}" aria-selected="${id === cur}" ${t.dis ? `aria-disabled="true" data-tip="${esc(t.dis === true ? 'Not available' : t.dis)}"` : `tabindex="0" ${on.click(() => fn(id))}`} data-k="tab-${esc(id)}">${inner}</a>`; }).join('')}</div>`;
  const seg = (list, cur, fn, o = {}) => `<div class="dseg ${o.cls || ''}" role="radiogroup">${list.map(t => `<button type="button" role="radio" aria-checked="${t.v === cur}" class="${t.v === cur ? 'on' : ''}" ${t.dis ? 'disabled' : ''} ${t.tip ? `data-tip="${esc(t.tip)}"` : ''} ${on.click(() => fn(t.v))}>${t.icon ? svg(t.icon) : ''}${t.l ? `<span>${esc(t.l)}</span>` : ''}</button>`).join('')}</div>`;
  const pills = (list, cur, fn, o = {}) => `<div class="dpills ${o.sm ? 'sm' : ''}">${list.map(t => `<button type="button" class="dpill ${t.v === cur ? 'on' : ''}" ${on.click(() => fn(t.v))}>${t.icon ? svg(t.icon) : ''}<span>${esc(t.l)}</span>${t.dot ? '<i class="ddot"></i>' : ''}</button>`).join('')}</div>`;

  /* ---------- fields ---------- */
  // o: { v, ph, on (input), enter, blur, type, icon, w, mono, dis, ro, id, key, clear, auto (focus), err, end }
  const inp = (o = {}) => { const h = o.on ? on.input((el, e) => o.on(el.value, el, e)) + ' data-ctl' : '';
    return `<span class="dinp ${o.icon ? 'wi' : ''} ${o.err ? 'err' : ''} ${o.cls || ''}" style="${o.w ? `width:${typeof o.w === 'number' ? o.w + 'px' : o.w}` : ''}">${o.icon ? svg(o.icon) : ''}<input type="${o.type || 'text'}" value="${esc(o.v ?? '')}" placeholder="${esc(o.ph || '')}" ${o.id ? `id="${o.id}"` : ''} data-k="${esc(o.key || o.id || 'i')}" ${o.name ? `name="${o.name}"` : ''} class="${o.mono ? 'mono' : ''}" ${h} ${o.enter ? on.enter(el => o.enter(el.value, el)) : ''} ${o.blur ? on.blur(el => o.blur(el.value, el)) : ''} ${o.chg ? on.change(el => o.chg(el.value, el)) : ''} ${o.dis ? 'disabled' : ''} ${o.ro ? 'readonly' : ''} ${o.auto ? 'data-auto' : ''} ${o.min != null ? `min="${o.min}"` : ''} ${o.max != null ? `max="${o.max}"` : ''} ${o.step ? `step="${o.step}"` : ''} aria-label="${esc(o.al || o.ph || '')}" autocomplete="off" spellcheck="false" ${o.a || ''}>${o.end || ''}${o.clear && o.v ? `<a role="button" tabindex="0" class="dclr" aria-label="Clear" ${on.click(() => o.clear())}>${svg('circle-x', 14)}</a>` : ''}</span>`; };
  const txt = (o = {}) => `<textarea class="dtxt ${o.mono ? 'mono' : ''} ${o.err ? 'err' : ''} ${o.cls || ''}" rows="${o.rows || 3}" placeholder="${esc(o.ph || '')}" ${o.id ? `id="${o.id}"` : ''} data-k="${esc(o.key || o.id || 't')}" ${o.on ? on.input((el, e) => o.on(el.value, el, e)) + ' data-ctl' : ''} ${o.enter ? on.enter(el => o.enter(el.value, el)) : ''} ${o.blur ? on.blur(el => o.blur(el.value, el)) : ''} ${o.dis ? 'disabled' : ''} ${o.ro ? 'readonly' : ''} ${o.auto ? 'data-auto' : ''} aria-label="${esc(o.al || o.ph || '')}" spellcheck="false" ${o.a || ''}>${esc(o.v ?? '')}</textarea>`;
  const chk = (v, fn, label = '', o = {}) => `<label class="dchk ${o.dis ? 'dis' : ''}" ${attrs(o)}><input type="checkbox" ${v === true ? 'checked' : ''} ${v === 'some' ? 'data-some' : ''} ${o.dis ? 'disabled' : ''} ${on.change(el => fn(el.checked, el))} aria-label="${esc(o.al || String(label).replace(/<[^>]+>/g, ''))}"><i>${svg(v === 'some' ? 'minus' : 'check', 12)}</i>${label ? `<span>${label}${o.d ? `<small>${o.d}</small>` : ''}</span>` : ''}</label>`;
  const radio = (list, v, fn, o = {}) => `<div class="drad ${o.tiles ? 'tiles' : ''} ${o.row ? 'row' : ''}" role="radiogroup">${list.map(x => `<label class="${String(x.v) === String(v) ? 'on' : ''} ${x.dis ? 'dis' : ''}"><input type="radio" name="${o.name || 'r' + seq}" ${String(x.v) === String(v) ? 'checked' : ''} ${x.dis ? 'disabled' : ''} ${on.change(() => fn(x.v))}><i></i><span>${x.icon ? svg(x.icon) + ' ' : ''}${x.l}${x.d ? `<small>${x.d}</small>` : ''}</span></label>`).join('')}</div>`;
  const sw = (v, fn, o = {}) => `<span class="dsw ${v ? 'on' : ''} ${o.dis ? 'dis' : ''}" role="switch" aria-checked="${!!v}" aria-label="${esc(o.al || '')}" ${o.dis ? 'aria-disabled="true"' : 'tabindex="0"'} ${on.click(() => fn(!v))} ${attrs(o)}>${o.text === false ? '' : `<b>${v ? o.onT || 'On' : o.offT || 'Off'}</b>`}<i></i></span>`;
  const fld = (label, ctl, o = {}) => `<div class="dfld ${o.cls || ''}" ${o.key ? `data-k="${esc(o.key)}"` : ''}>${label ? `<label>${label}${o.req ? '<em>*</em>' : ''}${o.info ? ` <span class="dinfo" data-tip="${esc(o.info)}" tabindex="0">${svg('info', 13)}</span>` : ''}</label>` : ''}${o.top ? `<div class="dhint">${o.top}</div>` : ''}${ctl}${o.err ? `<div class="derr">${svg('circle-alert', 13)} ${esc(o.err)}</div>` : ''}${o.hint ? `<div class="dhint">${o.hint}</div>` : ''}</div>`;

  /* ---------- layers: menus, popovers and dialogs above the page ---------- */
  const LAYERS = []; let shut = { a: null, t: 0 };
  const closeTo = i => { while (LAYERS.length > i) LAYERS[LAYERS.length - 1].close(); };
  document.addEventListener('pointerdown', e => {
    for (let i = LAYERS.length - 1; i >= 0; i--) { const l = LAYERS[i]; if (l.el.contains(e.target) || l.dlg || l.stay) return; if (l.anchor && l.anchor.contains && l.anchor.contains(e.target)) shut = { a: l.anchor, t: Date.now() }; l.close(); }
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && LAYERS.length) { const l = LAYERS[LAYERS.length - 1]; if (l.noEsc) return; e.preventDefault(); e.stopPropagation(); l.close(true); } }, true);
  window.addEventListener('hashchange', () => { for (let i = LAYERS.length - 1; i >= 0; i--) if (!LAYERS[i].keep) LAYERS[i].close(); });
  const layer = l => { LAYERS.push(l); document.body.appendChild(l.el); return l; };
  const drop = l => { const i = LAYERS.indexOf(l); if (i < 0) return false; closeTo(i + 1); LAYERS.splice(i, 1); l.el.remove(); return true; };
  // next to an element or at a point, always inside the window
  const place = (el, a, o = {}) => {
    if (a.getBoundingClientRect && !a.isConnected) { const n = (a.id && document.getElementById(a.id)) || (a.dataset && a.dataset.k && document.querySelector(`[data-k="${CSS.escape(a.dataset.k)}"]`)); if (!n) return; a = n; } // the page was drawn again
    const r = a.getBoundingClientRect ? a.getBoundingClientRect() : { left: a.x, right: a.x, top: a.y, bottom: a.y, width: 0 }; const pad = 8;
    if (o.match) el.style.minWidth = r.width + 'px';
    el.style.maxHeight = ''; const w = el.offsetWidth; const h = el.offsetHeight; let x; let y;
    if (o.side) { x = r.right + w + 2 > innerWidth - pad ? Math.max(pad, r.left - w - 2) : r.right + 2; y = r.top - 5; }
    else { x = o.align === 'right' ? r.right - w : o.align === 'mid' ? r.left + r.width / 2 - w / 2 : r.left; y = r.bottom + (o.gap ?? 4); const below = innerHeight - y - pad; if (h > below && r.top - pad > below) { const m = Math.min(h, r.top - pad - 4); el.style.maxHeight = m + 'px'; y = r.top - m - 4; } else if (h > below) el.style.maxHeight = below + 'px'; }
    el.style.left = Math.max(pad, Math.min(x, innerWidth - el.offsetWidth - pad)) + 'px'; el.style.top = Math.max(pad, Math.min(y, innerHeight - Math.min(el.offsetHeight, innerHeight - 2 * pad) - pad)) + 'px';
  };
  // o: { w, cls, align, match, onClose, keep }; html may be a function of the popover
  const pop = (anchor, html, o = {}) => {
    if (shut.a === anchor && Date.now() - shut.t < 350) { shut = { a: null, t: 0 }; return null; }
    const el = document.createElement('div'); el.className = 'dlayer dpop ' + (o.cls || ''); if (o.w) el.style.width = typeof o.w === 'number' ? o.w + 'px' : o.w;
    const p = layer({ el, anchor, stay: o.stay, keep: o.keep, close: () => { if (drop(p) && o.onClose) o.onClose(); }, paint: () => { paint(el, typeof html === 'function' ? html(p) : html); if (p.set) place(el, anchor, o); }, place: () => place(el, anchor, o) });
    p.paint(); p.set = true; place(el, anchor, o); focusAuto(el); return p;
  };
  const focusAuto = el => { const f = $('[data-auto]', el); if (f && innerWidth > 700) setTimeout(() => { if (f.isConnected) { f.focus(); if (f.select && f.tagName === 'INPUT') f.select(); } }, 30); };
  // items: null (line) | { h: heading } | { l, d, icon, right, sub: [...], fn, href, dis, danger, on, tip, html }
  const menu = (anchor, items, o = {}) => {
    if (!o.side && shut.a === anchor && Date.now() - shut.t < 350) { shut = { a: null, t: 0 }; return null; }
    const el = document.createElement('div'); el.className = 'dlayer dmenu ' + (o.cls || ''); el.setAttribute('role', 'menu'); if (o.w) el.style.width = o.w + 'px';
    const list = items.filter(x => x !== undefined && x !== false); let open = null; let timer = 0;
    const m = layer({ el, anchor, close: () => { clearTimeout(timer); if (drop(m) && o.onClose) o.onClose(); } });
    const shutAll = () => { const root = o.root || m; root.close(); };
    el.innerHTML = list.map((x, i) => x === null ? '<hr>' : x.h ? `<div class="dmh">${esc(x.h)}</div>` : x.html ? `<div class="dmx">${x.html}</div>`
      : `<${x.href ? `a href="${esc(x.href)}"${x.tab ? ' target="_blank" rel="noopener"' : ''}` : 'div'} role="menuitem" tabindex="-1" class="dmi ${x.danger ? 'danger' : ''} ${x.on ? 'on' : ''}" data-i="${i}" ${x.dis ? 'aria-disabled="true"' : ''} ${x.dis && typeof x.dis === 'string' ? `data-tip="${esc(x.dis)}"` : x.tip ? `data-tip="${esc(x.tip)}"` : ''}>${list.some(y => y && y.on !== undefined) ? `<span class="dmk">${x.on ? svg('check', 14) : ''}</span>` : ''}${x.icon ? svg(x.icon, 16, x.ic || '') : list.some(y => y && y.icon) ? '<span class="dmg"></span>' : ''}<span class="dml">${x.raw || esc(x.l)}${x.d ? `<small>${esc(x.d)}</small>` : ''}</span>${x.right ? `<span class="dmr">${x.right}</span>` : ''}${x.sub ? svg('chevron-right', 14) : ''}</${x.href ? 'a' : 'div'}>`).join('');
    const rows = () => $$('.dmi:not([aria-disabled])', el);
    const sub = (row, x, focus) => { if (open && open.row === row) { if (focus) focusFirst(open.m.el); return; } closeTo(LAYERS.indexOf(m) + 1); open = null; if (x && x.sub && !x.dis) { const s = menu(row, typeof x.sub === 'function' ? x.sub() : x.sub, { side: true, root: o.root || m, cls: o.cls }); open = { row, m: s }; row.classList.add('open'); if (focus) focusFirst(s.el); } $$('.dmi.open', el).forEach(r => { if (r !== row || !open) r.classList.remove('open'); }); };
    const focusFirst = d => { const f = $('.dmi:not([aria-disabled])', d); if (f) f.focus(); };
    el.addEventListener('mouseover', e => { const r = e.target.closest('.dmi'); if (!r || !el.contains(r) || matchMedia('(hover: none)').matches) return; clearTimeout(timer); timer = setTimeout(() => sub(r, list[+r.dataset.i]), 90); });
    el.addEventListener('click', e => { const r = e.target.closest('.dmi'); if (!r || r.getAttribute('aria-disabled')) return; const x = list[+r.dataset.i]; if (x.sub) { sub(r, x); return; } if (x.stay) { x.fn(r); return; } shutAll(); if (x.fn) { e.preventDefault(); x.fn(); } });
    el.addEventListener('keydown', e => { const L = rows(); const i = L.indexOf(document.activeElement); const go2 = n => { e.preventDefault(); e.stopPropagation(); L[(n + L.length) % L.length]?.focus(); };
      if (e.key === 'ArrowDown') go2(i + 1); else if (e.key === 'ArrowUp') go2(i < 0 ? -1 : i - 1); else if (e.key === 'ArrowRight' && i >= 0 && list[+L[i].dataset.i].sub) { e.preventDefault(); sub(L[i], list[+L[i].dataset.i], true); } else if (e.key === 'ArrowLeft' && o.side) { e.preventDefault(); e.stopPropagation(); m.close(); anchor.focus && anchor.focus(); } else if (e.key === 'Enter' || e.key === ' ') { if (i >= 0) { e.preventDefault(); e.stopPropagation(); L[i].click(); } } });
    place(el, anchor, o.side ? { side: true } : o); if (!o.side) setTimeout(() => { if (el.isConnected && !o.nofocus) { el.tabIndex = -1; el.focus({ preventScroll: true }); el.onkeydown = e => { if (e.target === el && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); focusFirst(el); } }; } }, 0);
    return m;
  };
  const kebab = (items, o = {}) => btn('', el => menu(el, typeof items === 'function' ? items() : items, { align: 'right' }), { icon: 'ellipsis-vertical', k: 'ghost', tip: 'More options', ...o });

  /* drop-down list. o: { v, opts: [{ v, l, d, icon, h, dis }] | fn, on, ph, w, multi, chips (each choice with an x), search, dis, pre, foot, sm, cls, k, listW, all } */
  const sel = o => { const get = () => (typeof o.opts === 'function' ? o.opts() : o.opts).map(x => typeof x === 'object' && x ? x : { v: x, l: String(x) }); const cur = get(); const has = x => o.multi ? (o.v || []).includes(x.v) : String(x.v) === String(o.v ?? '');
    const hit = cur.filter(x => !x.h && has(x)); const label = o.multi ? (hit.length ? (o.pre ? `${o.pre} ` : '') + (o.count ? `(${hit.length})` : hit.map(x => x.l).join(', ')) : '') : hit[0] ? (o.pre ? `${o.pre}: ` : '') + hit[0].l : '';
    if (o.multi && o.chips && (o.v || []).length) { const one = v => { const x = hit.find(y => y.v === v); return tag((x && x.ih || '') + esc(x ? x.l : String(v).replace('\u0001', ' : ')), x ? '' : 'coral', { icon: x && x.icon, x: o.dis ? null : () => o.on(o.v.filter(y => y !== v)) }); }; return `<div class="dsel dchips ${o.err ? 'err' : ''} ${o.dis ? 'dis' : ''} ${o.cls || ''}" role="button" ${o.dis ? 'aria-disabled="true"' : 'tabindex="0"'} ${attrs(o)} aria-haspopup="listbox" aria-label="${esc(o.al || o.ph || '')}" style="${o.w ? `width:${typeof o.w === 'number' ? o.w + 'px' : o.w}` : ''}" ${o.dis ? '' : on.click(el => openSel(el, o, get))}><span class="dchs">${o.v.map(one).join('')}</span>${o.clear && !o.dis ? `<a role="button" tabindex="0" class="dclr" aria-label="Clear" ${on.click(() => o.on([]))}>${svg('circle-x', 14)}</a>` : ''}${svg('chevron-down', 14)}</div>`; }
    return `<button type="button" class="dsel ${o.sm ? 'db-sm' : ''} ${o.err ? 'err' : ''} ${hit.length && o.filter ? 'has' : ''} ${o.cls || ''}" ${o.dis ? 'disabled' : ''} ${attrs(o)} aria-haspopup="listbox" aria-label="${esc(o.al || o.ph || o.pre || '')}" style="${o.w ? `width:${typeof o.w === 'number' ? o.w + 'px' : o.w}` : ''}" ${on.click(el => openSel(el, o, get))}>${o.icon ? svg(o.icon) : hit[0] && !o.multi ? hit[0].ih || (hit[0].icon ? svg(hit[0].icon) : '') : ''}<span class="${label ? '' : 'ph'}">${label ? esc(label) : esc(o.ph || 'Select')}</span>${o.right && hit[0] ? `<em>${esc(hit[0].right || '')}</em>` : ''}${o.clear && hit.length ? `<a role="button" tabindex="0" class="dclr" aria-label="Clear" ${on.click(() => o.on(o.multi ? [] : ''))}>${svg('circle-x', 14)}</a>` : ''}${svg('chevron-down', 14)}</button>`; };
  const openSel = (el, o, get) => { let q = ''; let v = o.multi ? [...(o.v || [])] : o.v; const all = get(); const find = o.search ?? all.length > 9;
    const pick = (x, p) => { if (o.multi) { v = v.includes(x.v) ? v.filter(y => y !== x.v) : [...v, x.v]; o.on(v); p.paint(); } else { p.close(); o.on(x.v, x); } };
    const p = pop(el, p => { const L = get().filter(x => x.h || !q || `${x.l} ${x.d || ''}`.toLowerCase().includes(q.toLowerCase())).filter((x, i, a) => !x.h || a[i + 1] && !a[i + 1].h);
      return `${find ? `<div class="dsq">${inp({ v: q, ph: o.sph || 'Search', icon: 'search', on: t => { q = t; p.paint(); }, auto: true, key: 'q', enter: () => { const t = q.trim().toLowerCase(); const f = L.find(x => !x.h && !x.dis && (!o.add || !t || x.l.toLowerCase() === t)); if (f) pick(f, p); else if (o.add && t) { p.close(); o.add(q.trim()); } } })}</div>` : ''}<div class="dsl" role="listbox">${L.map(x => x.h ? `<div class="dmh">${esc(x.h)}</div>` : `<div class="dso ${(o.multi ? v.includes(x.v) : String(x.v) === String(v ?? '')) ? 'on' : ''}" role="option" tabindex="0" ${x.dis ? `aria-disabled="true" ${typeof x.dis === 'string' ? `data-tip="${esc(x.dis)}"` : ''}` : ''} ${on.click(() => pick(x, p))}>${o.multi ? `<i class="dcb">${svg('check', 12)}</i>` : ''}${x.ih || (x.icon ? svg(x.icon) : '')}<span>${x.raw || esc(x.l)}${x.d ? `<small>${esc(x.d)}</small>` : ''}</span>${x.right ? `<em>${esc(x.right)}</em>` : ''}${o.multi ? '' : svg('check', 14, 'tick')}</div>`).join('') || (o.add && q.trim() ? '' : `<div class="dsn">${esc(o.none || 'No results found')}</div>`)}${o.add && q.trim() && !L.some(x => !x.h && x.l.toLowerCase() === q.trim().toLowerCase()) ? `<div class="dso" role="option" tabindex="0" ${on.click(() => { p.close(); o.add(q.trim()); })}>${svg('plus')}<span>${o.addL ? o.addL(q.trim()) : `Use "${esc(q.trim())}"`}</span></div>` : ''}</div>${o.foot ? `<div class="dsf">${typeof o.foot === 'function' ? o.foot(p) : o.foot}</div>` : ''}`; }, { match: true, cls: 'dselp', w: o.listW, align: o.align });
    if (p) p.el.addEventListener('keydown', e => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); const L = $$('.dso:not([aria-disabled])', p.el); const i = L.indexOf(document.activeElement); L[(i + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length]?.focus(); }); };

  /* dialog. o: { title, body: html | fn(d), foot: [{ l, k, fn(d), dis, id }] | fn(d), w, cls, onClose, keep, side (drawer), live (drawn again with the page) }; a button closes the dialog unless its fn returns false */
  const dlg = o => {
    const el = document.createElement('div'); el.className = `dlayer dmask ${o.side ? 'side' : ''}`; const back = document.activeElement;
    el.innerHTML = `<section class="ddlg ${o.cls || ''}" role="dialog" aria-modal="true" aria-label="${esc(String(o.title || '').replace(/<[^>]+>/g, ''))}" style="width:${typeof o.w === 'number' ? o.w + 'px' : o.w || '560px'}"><header></header><div class="ddb"></div><footer></footer></section>`;
    const d = layer({ el, dlg: true, keep: o.keep, live: o.live, noEsc: o.noEsc, st: o.st || {}, close: () => { if (!drop(d)) return; if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); if (o.onClose) o.onClose(d); } });
    // a new error below the visible part of the dialog scrolls into view
    let errs = null; const showErr = () => { const L = $$('.derr,.b-error', $('.ddb', el)); const s = L.map(x => x.textContent).join('|'); if (s && errs !== null && s !== errs) { const f = L[0].closest('.dfld'); (f || L[0]).scrollIntoView({ block: f ? 'nearest' : 'start' }); } errs = s; };
    d.paint = () => { const t = typeof o.title === 'function' ? o.title(d) : o.title; paint($('.ddlg>header', el), `<h2>${t}</h2>${o.headR ? o.headR(d) : ''}${o.noX ? '' : btn('', () => d.close(), { icon: 'x', k: 'ghost', tip: 'Close' })}`); paint($('.ddb', el), typeof o.body === 'function' ? o.body(d) : o.body || ''); const f = typeof o.foot === 'function' ? o.foot(d) : o.foot; const F = $('.ddlg>footer', el); F.hidden = !f; if (f) paint(F, Array.isArray(f) ? f.map(b => typeof b === 'string' ? b : btn(b.l, () => { if (!b.fn || b.fn(d) !== false) d.close(); }, { k: b.k, dis: b.dis, id: b.id, icon: b.icon, busy: b.busy, tip: b.tip, key: 'f-' + b.l })).join('') : f); $$('[data-some]', el).forEach(x => { x.indeterminate = true; }); showErr(); };
    el.addEventListener('keydown', e => { if (e.key !== 'Tab' || LAYERS[LAYERS.length - 1] !== d) return; const L = $$('a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),[tabindex="0"]', el).filter(x => x.offsetParent); if (!L.length) return; const f = document.activeElement; if (e.shiftKey ? f === L[0] || !L.includes(f) : f === L[L.length - 1]) { e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0].focus(); } });
    let down = null; el.addEventListener('pointerdown', e => { down = e.target; }); el.addEventListener('click', e => { if (e.target === el && down === el && !o.modal && (o.side || o.mask)) d.close(); });
    d.paint(); if (o.after) o.after(d); focusAuto(el); if (!$('[data-auto]', el)) $('.ddlg', el).tabIndex = -1, $('.ddlg', el).focus({ preventScroll: true }); return d;
  };
  const ask = (title, html, yes, fn, o = {}) => dlg({ title, body: `<p>${html}</p>`, w: o.w || 480, foot: [{ l: 'Cancel' }, { l: yes, k: o.danger ? 'danger' : 'primary', fn, id: 'dYes' }] });
  /* one-column form in a dialog: f: [{ n, l, ph, req, v, opts, type, hint, info, rows, show(v), check(value, v), html(v, d) }] */
  const formDlg = o => { const v = { ...(o.v || {}) }; (o.f || []).forEach(f => { if (v[f.n] === undefined) v[f.n] = f.v ?? (f.type === 'check' || f.type === 'switch' ? false : ''); }); const err = {}; let msg = '';
    const ctl = (f, d) => { const set = x => { v[f.n] = x; delete err[f.n]; if (o.change) o.change(v, f.n); d.paint(); }; if (f.html) return f.html(v, d, set); if (f.opts) return sel({ v: v[f.n], opts: () => typeof f.opts === 'function' ? f.opts(v) : f.opts, on: set, ph: f.ph, w: '100%', err: err[f.n], dis: f.dis && f.dis(v), search: f.search, multi: f.multi, key: f.n, id: f.id, add: f.add ? set : null }); if (f.type === 'area') return txt({ v: v[f.n], ph: f.ph, rows: f.rows, on: set, key: f.n, id: f.id, err: err[f.n], mono: f.mono, auto: f.auto }); if (f.type === 'radio') return radio(f.list, v[f.n], set, { name: f.n, tiles: f.tiles }); if (f.type === 'check') return chk(v[f.n], set, f.t, { key: f.n, id: f.id }); if (f.type === 'switch') return sw(v[f.n], set, { key: f.n, id: f.id }); return inp({ v: v[f.n], ph: f.ph, on: set, key: f.n, id: f.id, w: '100%', err: err[f.n], type: f.type, auto: f.auto, dis: f.dis && f.dis(v), mono: f.mono, enter: () => ok(d) }); };
    const ok = d => { let bad = false; o.f.filter(f => !f.show || f.show(v)).forEach(f => { const x = typeof v[f.n] === 'string' ? v[f.n].trim() : v[f.n]; const e = f.req && (x === '' || x == null || Array.isArray(x) && !x.length) ? `${f.l || 'This field'} is required.` : f.check && x !== '' ? f.check(x, v) : ''; if (e) { err[f.n] = e; bad = true; } else delete err[f.n]; }); if (bad) { d.paint(); return false; } const r = o.done(v, d); if (typeof r === 'string') { msg = r; d.paint(); return false; } if (r === false) return false; d.close(); return true; };
    return dlg({ title: o.title, w: o.w || 520, cls: o.cls, side: o.side, body: d => (o.intro ? `<p class="dintro">${o.intro}</p>` : '') + o.f.filter(f => !f.show || f.show(v)).map(f => fld(f.l, ctl(f, d), { req: f.req, hint: typeof f.hint === 'function' ? f.hint(v) : f.hint, info: f.info, err: err[f.n], key: 'fl-' + f.n })).join('') + (msg ? box('error', esc(msg)) : ''), foot: d => [{ l: 'Cancel' }, { l: typeof o.ok === 'function' ? o.ok(v) : o.ok || 'Create', k: o.danger ? 'danger' : 'primary', id: 'dOk', fn: () => ok(d), dis: o.dis && o.dis(v) }] }); };

  /* ---------- messages in the corner, copy, tooltips ---------- */
  const note = (title, text = '', kind = 'ok', o = {}) => { let w = $('#dnotes'); if (!w) { w = document.createElement('div'); w.id = 'dnotes'; w.className = 'dlayer'; w.setAttribute('aria-live', 'polite'); document.body.appendChild(w); }
    const n = document.createElement('div'); n.className = 'dnote n-' + kind; n.innerHTML = `${svg({ ok: 'circle-check', info: 'info', warn: 'triangle-alert', error: 'circle-alert' }[kind], 18)}<div><b>${esc(title)}</b>${text ? `<p>${text}</p>` : ''}${o.act || ''}</div>${btn('', () => n.remove(), { icon: 'x', k: 'ghost', sm: 1, tip: 'Close' })}`; w.appendChild(n); if (o.act) n.addEventListener('click', e => { if (e.target.closest('.dl')) setTimeout(() => n.remove(), 0); }); while (w.children.length > 4) w.firstChild.remove(); setTimeout(() => n.remove(), o.ms || (kind === 'error' ? 9000 : 5000)); return n; };
  const copyT = (text, what = '') => { const done = () => note(what ? `${what} copied` : 'Copied to clipboard'); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => old(text) && done()); else if (old(text)) done(); };
  const old = text => { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); let r = false; try { r = document.execCommand('copy'); } catch (e) { /* not allowed */ } t.remove(); return r; };
  const copyB = (text, what, o = {}) => btn('', () => copyT(typeof text === 'function' ? text() : text, what), { icon: 'copy', k: 'ghost', tip: o.tip || 'Copy', ...o });
  let tipEl = null; let tipT = 0; const tipOff = () => { clearTimeout(tipT); if (tipEl) { tipEl.remove(); tipEl = null; } };
  const tipOn = a => { tipOff(); tipT = setTimeout(() => { if (!a.isConnected || !a.dataset.tip) return; tipEl = document.createElement('div'); tipEl.className = 'dlayer dtip'; tipEl.setAttribute('role', 'tooltip'); tipEl.textContent = a.dataset.tip; document.body.appendChild(tipEl); place(tipEl, a, { align: 'mid', gap: 6 }); }, 350); };
  document.addEventListener('mouseover', e => { const a = e.target.closest && e.target.closest('[data-tip]'); if (a) { if (!tipEl || tipEl._a !== a) tipOn(a); } else tipOff(); });
  document.addEventListener('focusin', e => { const a = e.target.closest && e.target.closest('[data-tip]'); if (a && a.matches(':focus-visible')) tipOn(a); }); ['pointerdown', 'focusout', 'keydown'].forEach(ev => document.addEventListener(ev, tipOff, true)); document.addEventListener('scroll', tipOff, true);

  /* ---------- tables: sorting by a click on the header, pages, selection ----------
     cfg: { id, cols: [{ h, f(row), s (sort value) | false, w, al, cls }], rows, key(row), onRow(row), empty, sort: [col, dir], page, sel: Set, onSel, acts(row), actH (head of the column with the actions), rowCls, cls, foot } */
  const TST = {}; const TCFG = {};
  const table = cfg => { TCFG[cfg.id] = cfg; return `<div class="dtw ${cfg.cls || ''}" data-k="tw-${esc(cfg.id)}">${tableIn(cfg)}</div>`; };
  const tableIn = cfg => { const st = TST[cfg.id] = TST[cfg.id] || { sort: cfg.sort || null, p: 0, n: cfg.page || 0 }; let rows = cfg.rows; const cols = cfg.cols.filter(Boolean); if (cfg.page && !st.n) st.n = cfg.page;
    if (st.sort && cols[st.sort[0]]) { const c = cols[st.sort[0]]; const val = c.s || (r => c.f(r)); rows = rows.map((r, i) => [r, i, val(r)]).sort((a, b) => cmp(a[2], b[2]) * st.sort[1] || a[1] - b[1]).map(x => x[0]); }
    const total = rows.length; if (st.n) { if (st.p * st.n >= total) st.p = Math.max(0, Math.ceil(total / st.n) - 1); rows = rows.slice(st.p * st.n, (st.p + 1) * st.n); }
    const again = () => { const w = $(`[data-k="tw-${CSS.escape(cfg.id)}"]`); if (w) paint(w, tableIn(TCFG[cfg.id])); }; const S2 = cfg.sel; const nos = r => !!cfg.selDis && cfg.selDis(r); const ks = S2 ? rows.filter(r => !nos(r)).map(cfg.key) : [];
    return `<div class="dts"><table class="dt"><thead><tr>${S2 ? `<th class="cc">${chk(ks.length && ks.every(k => S2.has(k)) ? true : ks.some(k => S2.has(k)) ? 'some' : false, v => { ks.forEach(k => v ? S2.add(k) : S2.delete(k)); cfg.onSel && cfg.onSel(); again(); }, '', { al: 'Select all', dis: !ks.length })}</th>` : ''}${cols.map((c, i) => `<th class="${c.al === 'r' ? 'ar' : ''} ${c.wr ? 'wr' : ''} ${c.s === false || !c.h ? '' : 'so'}" ${c.w ? `style="width:${typeof c.w === 'number' ? c.w + 'px' : c.w}"` : ''} ${c.s === false || !c.h ? '' : on.click(() => { st.sort = st.sort && st.sort[0] === i ? st.sort[1] === 1 ? [i, -1] : cfg.sort || null : [i, 1]; st.p = 0; again(); })} ${st.sort && st.sort[0] === i ? `aria-sort="${st.sort[1] > 0 ? 'ascending' : 'descending'}"` : ''}>${c.h || ''}${c.info ? ` <span class="dinfo" data-tip="${esc(c.info)}">${svg('info', 13)}</span>` : ''}${st.sort && st.sort[0] === i ? svg(st.sort[1] > 0 ? 'arrow-up' : 'arrow-down', 13) : c.s === false || !c.h ? '' : svg('arrow-up-down', 13, 'dim')}</th>`).join('')}${cfg.acts ? `<th class="ca">${cfg.actH || ''}</th>` : ''}</tr></thead>
      <tbody>${rows.map(r => `<tr data-k="${esc(cfg.key ? cfg.key(r) : '')}" class="${cfg.onRow ? 'cl' : ''} ${cfg.rowCls ? cfg.rowCls(r) : ''}" ${cfg.onRow ? on.click((el, e) => { if (!e.target.closest('a,button,input,label')) cfg.onRow(r); }) : ''} ${cfg.ctx ? on.ctx((el, e) => menu({ x: e.clientX, y: e.clientY }, cfg.ctx(r))) : ''}>${S2 ? `<td class="cc">${chk(S2.has(cfg.key(r)), v => { v ? S2.add(cfg.key(r)) : S2.delete(cfg.key(r)); cfg.onSel && cfg.onSel(); again(); }, '', { al: 'Select row', dis: nos(r) })}</td>` : ''}${cols.map(c => `<td class="${c.al === 'r' ? 'ar' : ''} ${c.cut ? 'cut' : ''} ${c.cls || ''}">${c.f(r) ?? ''}</td>`).join('')}${cfg.acts ? `<td class="ca">${cfg.acts(r)}</td>` : ''}</tr>`).join('')}</tbody></table>${total ? '' : `<div class="dtn">${cfg.empty || empty('', 'No data')}</div>`}</div>
      ${st.n && (total > st.n || cfg.pager) ? `<div class="dpg"><span>${st.p * st.n + 1} - ${Math.min(total, (st.p + 1) * st.n)} of ${total}</span>${btn('', () => { st.p--; again(); }, { icon: 'chevron-left', k: 'ghost', sm: 1, dis: !st.p, tip: 'Previous page' })}<b>${st.p + 1}</b>${btn('', () => { st.p++; again(); }, { icon: 'chevron-right', k: 'ghost', sm: 1, dis: (st.p + 1) * st.n >= total, tip: 'Next page' })}${sel({ v: st.n, sm: 1, opts: [10, 25, 50, 100].map(n => ({ v: n, l: `${n} / page` })), on: n => { st.n = n; st.p = 0; again(); } })}</div>` : ''}`; };
  const cmp = (a, b) => { if (a == null || a === '') return b == null || b === '' ? 0 : 1; if (b == null || b === '') return -1; if (typeof a === 'number' && typeof b === 'number') return a - b; return String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' }); };
  const tableReset = id => { delete TST[id]; };

  /* a row of a tree: { lvl, open (undefined: no arrow), icon, ic, l, right, sel, fn, tw (arrow), ctx, acts, k, cls, tip } */
  const trow = o => `<div class="dtr ${o.sel ? 'sel' : ''} ${o.cls || ''}" role="treeitem" tabindex="0" aria-level="${(o.lvl || 0) + 1}" ${o.open === undefined ? '' : `aria-expanded="${!!o.open}"`} aria-selected="${!!o.sel}" data-k="${esc(o.k)}" style="--l:${o.lvl || 0}" ${o.fn ? on.click(o.fn) : ''} ${o.ctx ? on.ctx((el, e) => menu({ x: e.clientX, y: e.clientY }, o.ctx())) : ''} ${o.a || ''} ${o.dbl ? on.dbl(o.dbl) : ''} ${o.drag ? on.drag(o.drag) : ''} ${o.drop ? on.drop(o.drop) : ''}>${o.open === undefined ? '<i class="dtx"></i>' : `<i class="dtx" ${on.click(o.tw || o.fn)}>${svg(o.open ? 'chevron-down' : 'chevron-right', 14)}</i>`}${o.pre ? `<span class="dpre" ${on.click(() => {})}>${o.pre}</span>` : ''}${o.busy ? spin(14) : o.icon ? svg(o.icon, 16, o.ic || '') : ''}<span class="dtl" ${o.tip ? `data-tip="${esc(o.tip)}"` : ''}>${o.raw || esc(o.l)}</span>${o.right || ''}${o.acts || o.ctx ? `<span class="dta">${o.acts || ''}${o.ctx ? btn('', el => menu(el, o.ctx(), { align: 'right' }), { icon: 'ellipsis-vertical', k: 'ghost', sm: 1, tip: 'More options' }) : ''}</span>` : ''}</div>`;

  /* ---------- times ---------- */
  const ts = iso => { const d = new Date(iso); return isNaN(d) ? '-' : `${d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })}, ${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`; };
  const day = iso => { const d = new Date(iso); return isNaN(d) ? '-' : d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }); };
  const ago = iso => { const s = (Date.now() - new Date(iso)) / 1000; const f = (n, w) => `${n} ${w}${n === 1 ? '' : 's'} ago`; return s < 45 ? 'just now' : s < 3600 ? f(Math.max(1, Math.round(s / 60)), 'minute') : s < 86400 ? f(Math.round(s / 3600), 'hour') : s < 2592000 ? f(Math.round(s / 86400), 'day') : s < 31536000 ? f(Math.round(s / 2592000), 'month') : f(Math.round(s / 31536000), 'year'); };
  // 12/22/26, 1:24 PM (2m ago)
  const at = iso => { const d = new Date(iso); const s = (Date.now() - d) / 1000; return `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(2)}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} (${s < 45 ? 'just now' : s < 3600 ? Math.max(1, Math.round(s / 60)) + 'm ago' : s < 86400 ? Math.round(s / 3600) + 'h ago' : Math.round(s / 86400) + 'd ago'})`; };
  const dur = ms => { if (ms < 999.5) return `${Math.max(1, Math.round(ms))} ms`; if (ms < 59950) return `${(ms / 1000).toFixed(ms < 9995 ? 2 : 1).replace(/\.?0+$/, '')} s`; const s = Math.round(ms / 1000); if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`; const m = Math.round(ms / 60000); return `${Math.floor(m / 60)}h ${m % 60}m`; };
  const size = n => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(1)} GB`;

  /* a border between two panes that can be dragged; the width is kept for the next visit */
  const split = (key, o = {}) => `<div class="dsplit ${o.h ? 'h' : ''}" data-split="${key}" data-min="${o.min || 180}" data-max="${o.max || 700}" data-rev="${o.rev ? 1 : ''}" role="separator" tabindex="-1"></div>`;
  const splitW = (key, def) => +(localStorage.getItem('mybdc-dx-' + key) || def);
  document.addEventListener('pointerdown', e => { const s = e.target.closest && e.target.closest('[data-split]'); if (!s) return; e.preventDefault(); const h = s.classList.contains('h'); const pane = s.dataset.rev ? s.nextElementSibling : s.previousElementSibling; const from = h ? e.clientY : e.clientX; const w0 = h ? pane.offsetHeight : pane.offsetWidth; const dir = s.dataset.rev ? -1 : 1; s.classList.add('on'); document.body.classList.add(h ? 'drag-h' : 'drag-v');
    const mv = ev => { const w = Math.max(+s.dataset.min, Math.min(+s.dataset.max, w0 + ((h ? ev.clientY : ev.clientX) - from) * dir)); pane.style[h ? 'height' : 'width'] = w + 'px'; pane.dataset.w = w; };
    const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); s.classList.remove('on'); document.body.classList.remove('drag-h', 'drag-v'); if (pane.dataset.w) localStorage.setItem('mybdc-dx-' + s.dataset.split, pane.dataset.w); window.dispatchEvent(new Event('resize')); };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); });

  /* coloured code for texts that are only read; lang: sql, python, json, text. The code between $$ in a SQL function is Python */
  const HW = { sql: new Set('add after all alter and any array as asc at between bigint binary boolean by call cascade case cast catalog check cluster column columns comment constraint copy create cross current date day days decimal default delete desc describe distinct double drop dynamic else end escape except execute exists explain extended external false filter first float for foreign from full function generated global grant group grouping having hour if ilike in inner insert int integer intersect interval into is join key language last lateral left like limit location long managed map mask match materialized matched merge minute month natural not null nulls of offset on optimize or order outer over overwrite partition partitioned pivot policy primary properties python qualify range recipient references refresh rename replace restrict return returns revoke right rlike rollup row rows schema select semi set sets share show smallint sort string struct table tables tablesample tag tags tblproperties temp temporary then timestamp to true truncate try_cast union unique unpivot unset update use using values variant version view volume when where window with year'.split(' ')), python: new Set('and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield match case'.split(' ')), json: new Set(['true', 'false', 'null']) };
  const HRE = { sql: /(--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|('(?:[^'\\]|\\[\s\S]|'')*'?|"(?:[^"\\]|\\[\s\S])*"?)|(`[^`]*`?)|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([A-Za-z_]\w*)|(\s+|[\s\S])/g, python: /(#[^\n]*)|((?:\b[rbfuRBFU]{1,2})?(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:[^"\\\n]|\\[\s\S])*"?|'(?:[^'\\\n]|\\[\s\S])*'?))|(@[\w.]+)|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([A-Za-z_]\w*)|(\s+|[\s\S])/g, json: /(\/\/[^\n]*)|("(?:[^"\\]|\\[\s\S])*"?)|(\0)|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|([A-Za-z_]\w*)|(\s+|[\s\S])/g };
  const hl = (code, lang = 'sql') => { const s = String(code ?? ''); const l = String(lang).toLowerCase(); const re = HRE[l]; if (!re) return esc(s); if (l === 'sql' && s.includes('$$')) return s.split('$$').map((x, i) => i % 2 ? hl(x, 'python') : hl(x, 'sql')).join('$$'); const c = (k, x) => `<span class="${k}">${esc(x)}</span>`;
    return s.replace(re, (m, com, str, dec, num, word, rest, at) => com ? c('hc', m) : str ? l === 'json' && /^\s*:/.test(s.slice(at + m.length, at + m.length + 8)) ? c('hk', m) : c('hs', m) : dec ? l === 'python' ? c('hf', m) : esc(m) : num ? c('hn', m) : word ? HW[l].has(l === 'sql' ? m.toLowerCase() : m) && !(l === 'sql' && /^\s*\(/.test(s.slice(at + m.length, at + m.length + 3)) && !/^(in|and|or|not|as|on|using|values|over|exists|when|then|else|with|by|from|select|where|returns|return|decimal|struct|array|map|key|match|columns|partitioned)$/i.test(m)) ? c('hk', m) : s[at + m.length] === '(' ? c('hf', m) : esc(m) : esc(m)); };

  const debounce = (f, ms) => { let t = 0; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
  // opens another page and then does something there, for example opens a dialog (a change of the page closes all dialogs)
  const goThen = (hash, f) => { if (location.hash === hash) { setTimeout(f, 0); return; } window.addEventListener('hashchange', () => setTimeout(f, 0), { once: true }); location.hash = hash; };
  Object.assign(DX, { hasIcon, iconBody, HW, goThen, host, debounce, on, svg, btn, link, spin, tag, av, box, empty, kv, crumb, head, tabs, seg, pills, inp, txt, chk, radio, sw, fld, pop, menu, kebab, sel, dlg, ask, formDlg, note, copyT, copyB, hl, paint, table, tableReset, cmp, trow, ts, day, ago, at, dur, size, split, splitW, place, LAYERS, focusAuto });
})();
