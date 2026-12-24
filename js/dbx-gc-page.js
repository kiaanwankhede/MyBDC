'use strict';
/* SAP Databricks: the full page of Genie Code (route genie-code). The chat is in the middle. On the left a bar with the chats, on the right the
   notebooks, queries and files that belong to the chat, as tabs in the frame of js/dbx-ed.js (tab group 'genie', kept in c.tb of the chat).
   Addresses: genie-code = new chat, genie-code/<chat>[?o=<object>], genie-code/customizations/<tab>, genie-code/schedules[/<task>],
   genie-code/settings. On a small screen the page shows the chat or, with ?o=, the object; the bar lies over the page. */
(() => {
  const GC = DX.genie; const V = GC.ui; const FR = DX.fr; const OB = DX.ob; const { svg, btn, menu, empty } = DX; const { icb } = V; const lc = s => String(s === undefined || s === null ? '' : s).toLowerCase();
  const VIEW = { customizations: 'cust', schedules: 'sched', settings: 'set' }; const PATH = { cust: 'customizations', sched: 'schedules', set: 'settings' };
  const narrow = () => innerWidth <= 900; const TRUST = 'Only use the agent with code and data that you trust';
  const full = C => !!C && C.route === 'genie-code'; const at = GC.at = C => { const p = C.parts[0] || ''; return VIEW[p] ? { v: VIEW[p] } : { v: 'chat', id: p }; };

  /* ---------- the chat of the page and what is open beside it ---------- */
  let pg = null; // the empty chat behind the address without an id: { w, id }
  GC.chatAt = C => { const a = at(C); if (a.v !== 'chat') return null; if (a.id) return GC.get(C.ws, a.id); const p = pg && pg.w === C.ws.id && GC.get(C.ws, pg.id); if (p) return p; const c = GC.fresh(C.ws); pg = { w: C.ws.id, id: c.id }; return c; };
  const chatOf = w => { const C = DX.ctx(); return full(C) && C.ws === w && GC.chatAt(C) || GC.cur(w); };
  const TMP = new Map(); const NONE = () => ({ tabs: [], cur: '', sp: '' });
  // the tabs beside the chat; for a chat of somebody else they are only kept in this browser tab
  GC.desk = (w, c = chatOf(w)) => { if (!c) return NONE(); if (GC.lvl(w, c) < 2) { if (!TMP.has(c.id)) TMP.set(c.id, NONE()); return TMP.get(c.id); } return c.tb = c.tb || NONE(); };
  GC.hrefOf = (w, id, c = chatOf(w)) => DX.href(`genie-code${c ? '/' + c.id : ''}${id ? '?o=' + encodeURIComponent(id) : ''}`, w);
  // the folder in which the work of a chat goes, when the user chose one
  GC.dirOf = (C, c = GC.chatAt(C)) => { const f = c && c.dir && OB.get(C.ws, c.dir); return f && !OB.binned(C.ws, f) && OB.lvl(C.ws, f) >= OB.RANK.EDIT ? f.id : ''; };
  // an object that a chat made or changed: beside the chat when the full page is open. A chat that is not on the screen keeps it for later
  GC.pageOpen = (w, o, c) => { const C = DX.ctx(); if (!full(C) || C.ws !== w || !FR.kinds[o.t]) return false; const on = GC.chatAt(C); if (c && on !== c) { const D = GC.desk(w, c); if (!D.tabs.includes(o.id)) D.tabs.push(o.id); D.cur = o.id; save(); return true; } FR.open(w, o.id, 'genie'); return true; };

  /* ---------- the bar with the chats ---------- */
  const wide = C => { if (narrow()) return !!V.over; const s = GC.pane.get(C.ws); return s.bar === undefined ? innerWidth >= 1680 || !(at(C).v === 'chat' && GC.desk(C.ws).tabs.length) : !!s.bar; };
  const list = C => {
    const w = C.ws; const a = at(C); const on = GC.chatAt(C); const q = lc(V.hq).trim(); const fits = c => !q || lc(c.t).includes(q) || lc(GC.first(c)).includes(q); const all = GC.list(w, true).filter(c => c.n && fits(c)); const me = DX.me(w); const S = GC.sched ? GC.sched.latest(w).filter(fits) : []; const mine = all.filter(c => c.by === me && !c.sch); const oth = all.filter(c => c.by !== me);
    const part = (h, L) => L.length ? `<b class="gnhh" data-k="h-${h}">${h}</b>${L.map(c => GC.rowV(C, c, a.v === 'chat' && c === on)).join('')}` : '';
    return part('Scheduled', S) + part('Chats', mine) + part('Shared with me', oth) || `<p class="gnno">${q ? 'No chat fits.' : 'Your chats appear here.'}</p>`;
  };
  const bar = C => {
    const a = at(C); const on = GC.chatAt(C); const I = [['new', 'square-pen', 'New chat', a.v === 'chat' && !!on && !on.n], ['gocust', 'library', 'Customizations', a.v === 'cust'], ...(GC.views.sched ? [['gosched', 'calendar-clock', 'Schedules', a.v === 'sched']] : [])];
    if (!wide(C)) return `${icb('barx', '', 'panel-left', 'Open the chat bar', { s: 17, id: 'gnBar' })}${I.map(([k, icon, l, o]) => icb(k, '', icon, l, { s: 17, on: o, id: 'gnP-' + k })).join('')}`;
    return `<header><b>Genie Code</b>${icb('barx', '', 'panel-left', 'Close the chat bar', { s: 17, id: 'gnBar' })}${icb('barmenu', '', 'ellipsis-vertical', 'More options', { s: 16, id: 'gnBarM' })}</header>
      <nav aria-label="Genie Code">${I.map(([k, icon, l, o]) => `<button type="button" class="gnpi ${o ? 'on' : ''}" data-ga="${k}" id="gnP-${k}" ${o ? 'aria-current="page"' : ''}>${svg(icon, 17)}<span>${l}</span></button>`).join('')}</nav>
      <label class="gnse">${svg('search', 15)}<input type="text" id="gnHq" placeholder="Search chats" aria-label="Search chats" value="${esc(V.hq)}" ${DX.on.input(el => { V.hq = el.value; GC.pageDraw(); })}></label><div class="gnsl" data-stay="1">${list(C)}</div>`;
  };

  /* ---------- the middle: the chat, or one of the views ---------- */
  const mid = C => {
    const w = C.ws; const a = at(C); const c = GC.chatAt(C); const small = narrow(); const more = small ? icb('barx', '', 'panel-left', 'Chats', { s: 17, id: 'gnBarO' }) : ''; const back = icb('small', '', 'minimize-2', 'Open in the side pane', { id: 'gnSmall' });
    if (a.v !== 'chat') { const T = a.v === 'set' ? { l: 'Settings', html: GC.setV } : GC.views[a.v]; return `<header class="gnh">${more}${icb('backc', '', 'arrow-left', 'Back to the chat', { id: 'gnBack' })}<b class="gnhn">${T ? T.l : ''}</b>${back}</header>${T ? T.html(C) : ''}`; }
    if (!c) return `<header class="gnh">${more}${back}</header><div class="gnv">${empty('message-square', 'This chat is not available', 'Somebody deleted it, or it is not shared with you.', btn('New chat', () => { GC.act.new({ C, w }); }, { k: 'primary', icon: 'square-pen' }))}</div>`;
    const D = GC.desk(w, c); const own = GC.lvl(w, c) > 1; const f = c.dir && OB.get(w, c.dir);
    const low = !c.n && own ? `<div class="gnlow"><button type="button" class="gnmo" id="gnDir" data-ga="dir" aria-haspopup="menu" data-tip="New notebooks, queries and files go to this folder">${svg('folder', 15)}${esc(f ? f.n : 'Home')}${svg('chevron-down', 14)}</button></div>` : '';
    return `<header class="gnh">${more}${back}${c.n ? `<button type="button" class="gnpt" data-ga="chatmenu" data-gi="${c.id}" id="gnTitle" aria-haspopup="menu">${GC.sign(c)}<b>${esc(c.t)}</b>${svg('chevron-down', 14)}</button>` : ''}<span class="grow"></span>${GC.exec ? GC.exec.dot(C, c) : ''}${small && D.tabs.length ? `<button type="button" class="db db-sm" id="gnDesk" data-ga="todesk">${svg('columns-2', 15)}${D.tabs.length}</button>` : ''}${small ? icb('new', '', 'square-pen', 'New chat', { s: 17 }) : ''}</header>${GC.chatV(C, c, { low, foot: TRUST, left: icb('atobj', '', 'at-sign', 'Reference an object', { s: 16, id: 'gnAt' }) })}`;
  };

  /* ---------- the page ---------- */
  DX.page('genie-code', { full: true,
    title: C => { const a = at(C); if (a.v !== 'chat') return a.v === 'set' ? 'Settings of Genie Code' : (GC.views[a.v] || {}).l || 'Genie Code'; const c = a.id && GC.get(C.ws, a.id); return c && c.n ? c.t : 'Genie Code'; },
    draw: C => {
      const a = at(C); const c = GC.chatAt(C); const D = a.v === 'chat' && c ? FR.draw(C, 'genie', C.q.o) : { html: '', side: '', rail: '' }; const one = narrow() && !!C.q.o && !!D.html; const px = DX.splitW('gdsk', 0);
      return `<div class="gnpage ${wide(C) ? '' : 'slim'} ${D.html ? 'two' : ''} ${one ? 'one' : ''}">${narrow() && V.over ? '<i class="gnscrim" data-ga="barx"></i>' : ''}<aside class="gnside" data-k="gnside" aria-label="Chats">${bar(C)}</aside><section class="gn gnmid" data-k="gnmid" aria-label="Genie Code">${mid(C)}</section>${D.html ? `${DX.split('gdsk', { min: 380, max: Math.max(500, innerWidth - 420), rev: true })}<div class="gndesk" data-k="gndesk" ${px ? `style="width:${Math.min(px, Math.max(380, innerWidth - 420))}px"` : ''}>${D.html}</div>` : ''}${D.side}${D.rail}</div>`;
    },
    after: C => {
      const w = C.ws; const c = GC.chatAt(C); GC.scroll(); if (FR.at(C)) FR.seen(C, 'genie'); if (c && (GC.my(w).cur !== c.id || c.done)) setTimeout(() => { if (GC.get(w, c.id)) GC.show(w, c); }, 0);
      if (V.lists !== w.id) { V.lists = w.id; GC.list(w, true).slice(0, 30).forEach(x => { if (!GC.msgs(x)) GC.load(x); }); }
      const k = c ? c.id : a0(C); if (V.on !== k) { V.on = k; if (c && !narrow()) GC.focus(); }
    } });
  const a0 = C => C.parts.join('/');
  // while an answer grows only the bar and the chat are drawn again, not the editors
  GC.pageDraw = () => {
    const C = DX.ctx(); const el = full(C) && document.querySelector('.gnpage'); if (!el) return; const c = GC.chatAt(C);
    if (pg && c && c.n && !C.parts[0]) { pg = null; history.replaceState(null, '', GC.hrefOf(C.ws, '', c)); render(); return; } // the first message gives the chat its address
    DX.paint(el.querySelector('.gnside'), bar(C)); DX.paint(el.querySelector('.gnmid'), mid(C)); GC.scroll();
  };

  /* ---------- actions ---------- */
  const over = v => { V.over = v; }; const goView = (w, v, t) => { over(false); DX.go(`genie-code/${PATH[v]}${t ? '/' + t : ''}`, w); };
  Object.assign(GC.act, {
    barx: ({ C }) => { if (narrow()) over(!V.over); else { const s = wide(C) ? 0 : 1; GC.pane.set(C.ws, { bar: s }); } render(); },
    gocust: ({ w }) => goView(w, 'cust'), gosched: ({ w }) => goView(w, 'sched'), backc: ({ w }) => { const c = GC.cur(w); DX.go(c ? 'genie-code/' + c.id : 'genie-code', w); },
    atobj: (x, el) => el.closest('.gnbox').querySelector('.gnih')._at(), todesk: ({ w }) => { const D = GC.desk(w); go(GC.hrefOf(w, D.cur || D.tabs[0])); },
    barmenu: ({ w }, el) => menu(el, [{ l: 'Settings', icon: 'settings', fn: () => goView(w, 'set') }, { l: 'Keyboard shortcuts', icon: 'command', fn: keys }, { l: 'What can Genie Code do?', icon: 'circle-help', fn: () => { const c = GC.fresh(w); DX.goThen(GC.hrefOf(w, '', c), () => GC.send(w, c, { t: 'What can Genie Code do?' })); } }], { align: 'right', w: 230 }),
    // back to the pane: the open object, or the page from which the user came
    small: ({ C, w }) => { const a = at(C); const c = GC.chatAt(C); const D = c && GC.desk(w, c); const o = D && D.cur && OB.get(w, D.cur); if (c) GC.show(w, c); GC.pane.set(w, { on: 1, v: a.v, ...(a.v === 'cust' ? { ct: C.parts[1] || 'skills' } : a.v === 'sched' ? { st: C.parts[1] || '' } : {}) }); go(o ? OB.href(w, o) : V.back || DX.href('home', w)); },
    // from the pane to the full page. What is open in the editor stands beside the chat
    big: ({ C, w }, el) => { const c = GC.get(w, el.dataset.gi); if (!c) return; const o = FR.at(C) && FR.cur(w, FR.gOf(C)); const s = GC.pane.get(w); const v = s.v && s.v !== 'chat' && s.v !== 'hist' && PATH[s.v]; GC.close(w); if (v) { goView(w, s.v, s.v === 'cust' ? s.ct : s.v === 'sched' ? s.st : ''); return; } if (o) { const D = GC.desk(w, c); if (!D.tabs.includes(o.id)) D.tabs.push(o.id); D.cur = o.id; save(); } go(GC.hrefOf(w, o ? o.id : '', c)); },
    dir: ({ C, w, c }, el) => { const set = id => { if (id) c.dir = id; else delete c.dir; save(); render(); }; const R = []; const add = f => { if (f && !R.includes(f) && f.id !== '0' && !f.home && !/\/\./.test(OB.path(w, f)) && !OB.binned(w, f) && OB.lvl(w, f) >= OB.RANK.EDIT) R.push(f); }; GC.list(w).forEach(x => add(x.dir && OB.get(w, x.dir))); Object.values(OB.all(w)).filter(f => f.t === 'folder' && f.own === DX.me(w)).sort((a, b) => String(b.upd).localeCompare(String(a.upd))).slice(0, 6).forEach(add); menu(el, [{ l: 'Home', icon: 'house', on: !c.dir, fn: () => set('') }, ...R.slice(0, 5).map(f => ({ l: f.n, d: OB.short(w, f), icon: 'folder', on: c.dir === f.id, fn: () => set(f.id) })), null, { l: 'Choose a folder...', icon: 'folder-open', fn: () => OB.pick({ w, title: 'Folder for this chat', folder: true, note: 'New notebooks, queries and files go to this folder. An AGENTS.md file in it counts for the chat.', ok: 'Select', pick: f => { if (OB.lvl(w, f) < OB.RANK.EDIT) return 'You cannot create anything in this folder.'; set(f.id); return ''; } }) }], { w: 260 }); void C; },
  });
  const KEYS = [['Send the message', 'Enter'], ['Start a new line', 'Shift+Enter'], ['Go through your last prompts', '↑ or ↓'], ['Mention a table, a notebook or another object', '@'], ['Use a command', '/'], ['Add a line to your instructions', '#'], ['Allow an action that waits', 'Ctrl+Enter'], ['Skip an action that waits', 'Esc']];
  const keys = () => DX.dlg({ title: 'Keyboard shortcuts', w: 460, body: () => `<div class="dkeys gnkeys"><section>${KEYS.map(([t, k]) => `<div><span>${esc(t)}</span>${/ or /.test(k) ? k.split(' or ').map(x => FR.kbd(x)).join(' ') : FR.kbd(k)}</div>`).join('')}</section></div>` });

  // links of the chat: notebooks, queries and files open beside it. For every other page the chat goes on in the pane
  document.addEventListener('click', e => {
    const x = e.target.closest && e.target.closest('.gnpage .gn a[href]'); if (!x || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || x.target === '_blank') return; const C = DX.ctx(); if (!full(C)) return; const h = x.getAttribute('href'); if (!h.startsWith(C.base)) return; const w = C.ws; const m = /^\/(?:sql\/editor|editor)\/([^/?]+)(?:\?(.*))?$/.exec(h.slice(C.base.length)); const o = m && OB.get(w, decodeURIComponent(m[1]));
    if (o && FR.kinds[o.t]) { e.preventDefault(); FR.open(w, o.id, 'genie', m[2] ? () => { const u = FR.link(w, 'genie', o.id, m[2]); history.replaceState(null, '', u); render(); } : undefined); return; }
    if (/^\/genie-code(?:\/|$)/.test(h.slice(C.base.length))) return; const c = GC.chatAt(C); if (c) GC.show(w, c); Object.assign(GC.pane.get(w), { on: 1, v: 'chat' }); GC.pane.keep(w);
  });
  addEventListener('hashchange', () => { const C = DX.ctx(); V.over = false; if (pg && !/\/genie-code\/?$/.test(location.hash.split('?')[0])) pg = null; void C; });
})();
