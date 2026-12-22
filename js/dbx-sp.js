'use strict';
/* Spaces of the SAP Databricks editor: a space is a named set of open tabs with a color and a folder. The list behind the button left of the
   tabs switches between Home, the SQL editor and the spaces, and every browser tab goes on in the space it worked in last (FR.enter in js/dbx-ed.js).
   A folder can also be opened as a space directly: DX.fr.asSpace(w, folder). */
(() => {
  const { svg, btn, link, inp, fld, sel, chk, pop, dlg, note, on } = DX; const OB = DX.ob; const FR = DX.fr;
  const COL = FR.colors = [['#2874b2', 'Blue'], ['#c82d4c', 'Red'], ['#2b7b45', 'Green'], ['#bc5127', 'Orange'], ['#d4487f', 'Pink'], ['#f0c084', 'Peach'], ['#b9b9b9', 'Gray'], ['#145489', 'Navy']];
  const list = w => [...FR.state(w).spaces].sort((a, b) => !!b.pin - !!a.pin || String(b.at).localeCompare(String(a.at)));
  const folderOf = (w, s) => { const f = OB.get(w, s.f); return f && !OB.binned(w, f) ? f : OB.home(w); };
  const swatches = (cur, set) => `<div class="spcs" role="radiogroup" aria-label="Color">${COL.map(([v, l]) => `<button type="button" role="radio" aria-checked="${v === cur}" class="${v === cur ? 'on' : ''}" style="--sp:${v}" aria-label="${l}" data-tip="${l}" ${on.click(() => set(v))}></button>`).join('')}</div>`;
  const pickFolder = (w, f, set) => OB.pick({ w, title: 'Select a folder', folder: true, ok: 'Select', start: f, pick: x => { if (x.id === '0' || x.role === 'users') return 'Choose a folder below it.'; set(x); return ''; } });

  /* ---------- switch, create, move tabs, delete ---------- */
  // id: a space, '' = Home, 'sql' = the SQL editor
  const to = FR.spTo = (w, id) => { if (id === 'sql') { go(FR.href(w, 'sql', FR.group(w, 'sql').cur)); return; } FR.enter(w, id); const h = FR.href(w, 'home', FR.group(w, 'home').cur); if (location.hash === h) render(); else go(h); };
  const make = (w, n, color, f) => { const s = { id: uid('sp'), n, color, f, at: now(), tree: { on: true, root: f, open: [], sort: 'name' } }; FR.state(w).spaces.push(s); save(); return s; };
  const nextColor = w => { const L = FR.state(w).spaces; const last = L.length ? COL.findIndex(x => x[0] === L[L.length - 1].color) : -1; return COL[(last + 1) % COL.length][0]; };
  FR.asSpace = (w, f) => { const s = FR.state(w).spaces.find(x => x.f === f.id) || make(w, f.n, nextColor(w), f.id); to(w, s.id); return s; };
  // the tabs of the group g go to the space (or Home) with the id
  const move = (w, g, id) => { const A = FR.group(w, g); const T = [...A.tabs]; const one = A.cur; A.tabs = []; A.cur = A.sp = ''; FR.enter(w, id); const B = FR.group(w, 'home'); B.tabs = [...new Set([...B.tabs, ...T])]; B.cur = one || B.cur; to(w, id); };
  const create = (c, g, x = {}) => {
    const w = c.ws; const v = { n: '', color: nextColor(w), f: OB.home(w), err: '' };
    dlg({ title: 'New Space', w: 480, body: d => `${fld('Name', inp({ v: v.n, icon: 'folder', auto: true, id: 'spName', w: '100%', err: !!v.err, on: t => { v.n = t; if (v.err) { v.err = ''; d.paint(); } }, enter: () => $('#spOk').click() }), { err: v.err })}${fld('Color', swatches(v.color, y => { v.color = y; d.paint(); }))}${fld('Folder', `<div class="spfp"><span data-tip="${esc(OB.path(w, v.f))}">${esc(OB.short(w, v.f))}</span>${link('Change', () => pickFolder(w, v.f, f => { v.f = f; d.paint(); }), { id: 'spFold' })}</div>`)}${x.move ? `<p class="dmut">The space starts with the ${plural(FR.group(w, g).tabs.length, 'open tab')}.</p>` : ''}`,
      foot: [{ l: 'Cancel' }, { l: 'Create', k: 'primary', id: 'spOk', fn: d => { const n = v.n.trim(); if (!n) { v.err = 'Enter a name.'; d.paint(); return false; } const s = make(w, n, v.color, v.f.id); setTimeout(() => { if (x.move) move(w, g, s.id); else to(w, s.id); }, 0); return true; } }] });
  };
  FR.newSpace = create;
  const moveDlg = (c, g) => { const w = c.ws; const here = g === 'home' && FR.space(w); const L = list(w).filter(s => s !== here); let v = L[0] && L[0].id;
    dlg({ title: 'Move open tabs', w: 480, body: d => `<p>${plural(FR.group(w, g).tabs.length, 'open tab')} will move from ${esc(FR.info(w, g).l)} to the space that you select.</p>${fld('Space', sel({ v, id: 'spDest', w: '100%', opts: L.map(s => ({ v: s.id, l: s.n, icon: 'folder' })), on: y => { v = y; d.paint(); } }))}`, foot: [{ l: 'Cancel' }, { l: 'Move tabs', k: 'primary', id: 'spMove', fn: () => { setTimeout(() => move(w, g, v), 0); } }] }); };
  const drop = (c, s) => { const w = c.ws; const del = () => { const E = FR.state(w); const here = FR.space(w) === s; E.spaces = E.spaces.filter(y => y !== s); delete E.groups[s.id]; save(); note('Space deleted', `The notebooks, files and folders of ${esc(s.n)} are still in the workspace.`); if (here && c.route === 'editor') to(w, ''); else { if (here) FR.enter(w, ''); render(); } };
    if (DX.pref().spDel) { del(); return; } let no = false; const n = FR.state(w).groups[s.id]; const k = n ? n.tabs.length : 0;
    dlg({ title: 'Delete space', w: 480, body: d => `<p>Do you want to delete the space <b class="i">${esc(s.n)}</b>?${k ? ` Its ${plural(k, 'saved tab')} will be closed.` : ''} Notebooks, files and folders stay in the workspace.</p>${chk(no, y => { no = y; d.paint(); }, 'Do not show this again', { id: 'spNo' })}`, foot: [{ l: 'Cancel' }, { l: 'Delete', k: 'danger', id: 'spDel', fn: () => { if (no) DX.pref().spDel = true; del(); } }] }); };

  /* ---------- the list ---------- */
  FR.spaces = (c, g, an) => {
    const w = c.ws; let P = null; let F = null; const here = g === 'home' ? FR.space(w) : null; const away = id => { P.close(); to(w, id); };
    const url = id => `${location.href.split('#')[0]}${id === 'sql' ? FR.href(w, 'sql') : DX.href('editor?space=' + (id || ''), w)}`;
    const act = (icon, l, fn, o = {}) => `<${o.href ? `a href="${esc(o.href)}" target="_blank" rel="noopener"` : 'button type="button"'} class="spa" ${o.id ? `id="${o.id}"` : ''} ${on.click(fn)}>${svg(icon, 16)}<span>${l}</span>${o.end || ''}</${o.href ? 'a' : 'button'}>`;
    const shut = () => { if (F) F.close(); };
    // the actions of one row
    const fly = (el, id) => { shut(); const s = FR.state(w).spaces.find(y => y.id === id); const upd = () => { save(); render(); P.paint(); F.paint(); };
      const html = () => { if (!s) return `<div class="spfb">${act('external-link', 'Open in new tab', () => { setTimeout(() => P.close(), 50); }, { href: url(id) })}</div>`; const f = folderOf(w, s); const p = OB.short(w, f);
        return `<div class="spfb">${inp({ v: s.n, id: 'spN', key: 'spN', w: '100%', al: 'Name of the space', on: t => { if (t.trim()) { s.n = t.trim(); save(); render(); P.paint(); } }, enter: () => P.close() })}${swatches(s.color, y => { s.color = y; upd(); })}<div class="spfp"><span data-tip="${esc(OB.path(w, f))}">${esc(p.length > 32 ? '...' + p.slice(-30) : p)}</span>${link('Change', () => { P.close(); pickFolder(w, f, y => { s.f = y.id; s.tree = { on: true, sort: 'name', ...s.tree, root: y.id, open: [] }; save(); render(); }); }, { id: 'spFold' })}</div><hr>${act('pin', s.pin ? 'Unpin' : 'Pin', () => { s.pin = !s.pin; save(); P.paint(); F.paint(); }, { id: 'spPin' })}${act('external-link', 'Open space in new tab', () => { setTimeout(() => P.close(), 50); }, { href: url(id), id: 'spTab' })}<hr>${act('trash-2', 'Delete space', () => { P.close(); drop(c, s); }, { id: 'spKill' })}</div>`; };
      F = pop(el, html, { side: true, cls: 'spfly', w: s ? 300 : 200, onClose: () => { F = null; $$('.spr.open').forEach(y => y.classList.remove('open')); } }); if (F) { F.of = id; el.closest('.spr').classList.add('open'); } };
    const sub = (el, L) => { shut(); F = pop(el, `<div class="spfb">${L.map(x => act(x.icon, x.l, x.dis ? () => {} : () => { P.close(); x.fn(); }, { id: x.id })).join('')}</div>`, { side: true, cls: 'spfly', w: 200, onClose: () => { F = null; } }); if (F) { F.of = 'move'; $$('.spfly .spa').forEach((b, i) => { if (L[i].dis) { b.setAttribute('aria-disabled', 'true'); b.dataset.tip = L[i].dis; } }); } };
    const open = el => { const id = el.dataset.sp; if (F && F.of === id) return; if (id === 'move') sub(el, [{ l: 'Existing space', icon: 'folder', id: 'spOld', dis: list(w).some(s => s !== here) ? '' : 'There is no other space.', fn: () => moveDlg(c, g) }, { l: 'New space', icon: 'folder-plus', id: 'spNew2', fn: () => create(c, g, { move: true }) }]); else fly(el, id); };
    const row = (id, l, icon, o = {}) => { const cur = o.cur; return `<div class="spr ${cur ? 'on' : ''}" role="menuitem" tabindex="0" data-k="spr-${id || 'home'}" ${on.click(() => away(id))}><span class="spt" ${o.color ? `style="--sp:${o.color}"` : ''}>${svg(icon, 18, o.color ? 'spi' : '')}</span><span class="spl">${esc(l)}</span>${o.pin ? svg('pin', 13) : ''}${cur ? svg('check', 17) : ''}${cur && !o.s ? '' : `<button type="button" class="spch" data-sp="${id}" aria-label="More for ${esc(l)}" ${on.click((el, e) => { e.stopPropagation(); open(el); })}>${svg('chevron-right', 16)}</button>`}</div>`; };
    const html = () => { const L = list(w); const n = FR.group(w, g).tabs.length;
      return `<div class="spb"><div>${row('', 'Home', 'house', { cur: g === 'home' && !here })}${DX.pages['sql/editor'] && DX.allowed(w, 'sql/editor') ? row('sql', 'SQL Editor', 'sqled', { cur: g === 'sql' }) : ''}</div>${L.length ? `<hr><div class="spll">${L.map(s => row(s.id, s.n, 'folder', { color: s.color, cur: s === here, pin: s.pin, s })).join('')}</div>` : ''}<hr><button type="button" class="spa" id="spMv" data-sp="move" ${n ? '' : 'aria-disabled="true" data-tip="No tab is open."'} ${on.click(el => { if (n) open(el); })}>${svg('arrow-right', 16)}<span>Move open tabs to...</span>${svg('chevron-right', 16)}</button>${act('folder-plus', 'Create new space', () => { P.close(); create(c, g); }, { id: 'spNew' })}</div>`; };
    P = pop(an, html, { cls: 'spp', w: 340 }); if (!P) return; let T = 0;
    // with a mouse the actions open when the pointer rests on the arrow
    P.el.addEventListener('mouseover', e => { if (matchMedia('(hover: none)').matches) return; clearTimeout(T); const b = e.target.closest('[data-sp]:not([aria-disabled])'); if (b) T = setTimeout(() => { if (b.isConnected && P.el.isConnected) open(b); }, 160); });
  };

  /* ---------- entries of the command palette ---------- */
  FR.spCmds = (c, g) => { const w = c.ws; const here = g === 'home' ? FR.space(w) : null; return [{ l: 'Spaces → Create a new space', icon: 'folder-plus', fn: () => setTimeout(() => create(c, g), 0) }, { l: 'Spaces → Home', on: g === 'home' && !here, fn: () => to(w, '') }, ...list(w).map(s => ({ l: `Spaces → ${s.n}`, on: s === here, fn: () => to(w, s.id) })), ...(FR.group(w, g).tabs.length ? [{ l: 'Spaces → Save the open tabs as a new space', fn: () => setTimeout(() => create(c, g, { move: true }), 0) }] : [])]; };
  // the button above the side panel is as wide as the panel
  window.addEventListener('resize', () => { const b = $('#dqGrp'); if (b && b.style.width && $('.dqe.hasl')) b.style.width = 41 + DX.splitW('eds', 270) + 'px'; });
})();
