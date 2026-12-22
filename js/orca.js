/* The frame shared by SAP Business Data Cloud, SAP Datasphere and SAP Analytics Cloud: a white shell bar with the menu
   button, Back, logo, the icon and name of the open app, tools on the right, and a side menu whose groups open as fly-outs.
   Drawn to match the screenshots in SAP Learning's "Basic Trial - SAP Business Data Cloud". */
'use strict';
const OIC = {
  // the "intelligent content" sign: sparkle, bars, trend and pie
  ic: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M4 1v2.2h2.2v1.6H4V7H2.6V4.800H.4V3.200h2.200V1zM9 7V4h1.500v3zm2.600 0V1.500h1.500V7zM14.200 7V3h1.400v4zM.8 9.200h1.500v3.600l3-3 1 1-3 3h3.200V15.200H.8z"/><path d="M12 9.200a3 3 0 1 0 3 3h-1.500A1.500 1.500 0 1 1 12 10.700zM13 9v2.200h2.200A2.300 2.300 0 0 0 13 9z"/></svg>',
  pkg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path d="M8 1.300l2.900 1.600v3.200L8 7.700 5.100 6.100V2.900zM4.300 7.700l2.900 1.600v3.200l-2.900 1.600-2.900-1.600V9.300zM11.700 7.700l2.900 1.600v3.200l-2.900 1.600-2.900-1.600V9.300zM5.100 2.900L8 4.500l2.900-1.600M8 4.500v3.200M1.400 9.300l2.900 1.600 2.900-1.600M4.300 10.900v3.200M8.800 9.300l2.900 1.600 2.900-1.600M11.700 10.900v3.200"/></svg>',
};
const oic = n => OIC[n] ? `<span class="oic">${OIC[n]}</span>` : `<ui5-icon name="${n}"></ui5-icon>`;

const Orca = {
  small: () => innerWidth <= 900, open: innerWidth > 900 && localStorage.getItem('mybdc-nav') !== '0', fly: null, tree: new Set(), best: null, // tree: open groups of the expanded menu
  // o: { cls: the look of another product, mid: html in the middle of the bar, noBack, user: icon in place of the avatar }
  draw(P, ctx, nav, tools, o = {}) {
    document.body.dataset.look = o.cls || '';
    $('#app').innerHTML = `<header class="obar">
        <ui5-button id="oHam" icon="menu2" design="Transparent" tooltip="Expand or collapse the side navigation"></ui5-button>
        ${o.noBack ? '' : '<ui5-button id="oBack" icon="nav-back" design="Transparent" tooltip="Back"></ui5-button>'}
        <a href="${P.homeHash}" class="ologo"><img src="img/logo.svg" alt="MyBDC"></a>
        <div id="oTitle" class="otitle"></div>${o.mid || '<span class="grow"></span>'}
        <ui5-tag design="Critical" hide-state-icon title="Practice copy for learning. Data lives only in this browser.">DUMMY</ui5-tag>
        ${tools.map((t, i) => `<span class="otool"><ui5-button data-t="${i}" icon="${t.icon}" design="Transparent" tooltip="${esc(t.label)}"></ui5-button><b class="ocount" data-c="${i}"></b></span>`).join('')}
        ${o.user ? `<ui5-button id="oMe" icon="${o.user}" design="Transparent" tooltip="Profile"></ui5-button>` : `<ui5-avatar id="oMe" size="XS" interactive initials="${esc(S.me.initials)}" color-scheme="Accent6" accessible-name="Profile"></ui5-avatar>`}
        <ui5-button id="oGrid" icon="grid" design="Transparent" tooltip="Product Switch"></ui5-button>
      </header>
      <div class="body"><nav class="onav ${this.open ? '' : 'closed'}" id="onav" aria-label="Side navigation"></nav><main class="main omain" id="main"></main></div>`;
    $('#oHam').onclick = () => { this.open = !this.open; if (!this.small()) localStorage.setItem('mybdc-nav', this.open ? '1' : '0'); $('#onav').classList.toggle('closed', !this.open); this.redraw(); };
    if (!o.noBack) $('#oBack').onclick = () => history.back();
    $('#oGrid').onclick = e => openSwitcher(e.currentTarget);
    $('#oMe').onclick = e => P.profile(e.currentTarget);
    $$('.otool ui5-button').forEach(b => { b.onclick = () => tools[+b.dataset.t].fn(b); });
    this.mark(ctx, nav);
  },
  mark(ctx, nav) {
    this.closeFly(); const best = activeNav(nav, ctx); const el = $('#onav'); if (!el) return; this.redraw = () => this.mark(ctx, nav);
    if (best !== this.best) { this.best = best; const g = nav.find(n => (n.children || []).includes(best)); if (g) this.tree.add(g.label); }
    const row = (n, i) => { const on = n === best || (n.children || []).includes(best) && !(this.open && this.tree.has(n.label));
      return `<a class="oit ${on ? 'on' : ''}" ${n.children ? 'href="javascript:void 0" aria-haspopup="menu"' : `href="${n.href}"`} data-n="${i}" title="${esc(n.label)}">${oic(n.icon)}<span>${esc(n.label)}</span>${n.children ? `<ui5-icon class="oar" name="${this.open && this.tree.has(n.label) ? 'slim-arrow-down' : 'slim-arrow-right'}"></ui5-icon>` : ''}</a>${n.children && this.open && this.tree.has(n.label) ? n.children.map((c, j) => `<a class="oit osub ${c === best ? 'on' : ''}" href="${c.href || 'javascript:void 0'}" ${c.fn ? `data-fn="${i}.${j}"` : ''} title="${esc(c.label)}"><span>${esc(c.label)}</span></a>`).join('') : ''}`; };
    el.innerHTML = `<div>${nav.map((n, i) => n.low ? '' : n.sect ? `<b class="osect">${esc(n.sect)}</b>` : row(n, i)).join('')}</div><div class="olow">${nav.map((n, i) => n.low ? row(n, i) : '').join('')}</div>`;
    $$('.oit[data-fn]', el).forEach(a => { a.onclick = e => { e.preventDefault(); const [i, j] = a.dataset.fn.split('.'); nav[i].children[j].fn(); }; });
    $$('.oit[aria-haspopup]', el).forEach(a => { a.onclick = e => { e.preventDefault(); e.stopPropagation(); const n = nav[+a.dataset.n]; if (!this.open) return this.toggleFly(a, n, best); this.tree.has(n.label) ? this.tree.delete(n.label) : this.tree.add(n.label); this.mark(ctx, nav); }; });
  },
  toggleFly(a, n, best) {
    const same = this.fly && this.fly.dataset.of === n.label; this.closeFly(); if (same) return;
    const f = document.createElement('div'); f.className = 'ofly'; f.dataset.of = n.label; f.setAttribute('role', 'menu');
    f.innerHTML = `<b class="oflyh">${esc(n.label)}</b>` + n.children.map(c => `<a role="menuitem" class="oit ${c === best ? 'on' : ''}" href="${c.href || 'javascript:void 0'}">${oic(c.icon)}<span>${esc(c.label)}</span></a>`).join('');
    document.body.appendChild(f); const r = a.getBoundingClientRect();
    f.style.left = r.right + 4 + 'px'; f.style.top = Math.min(r.top, innerHeight - f.offsetHeight - 8) + 'px'; this.fly = f;
    $$('a', f).forEach((x, i) => { x.onclick = e => { this.closeFly(); if (n.children[i].fn) { e.preventDefault(); n.children[i].fn(); } }; });
  },
  closeFly() { if (this.fly) this.fly.remove(); this.fly = null; },
  // the open app in the shell bar: [{ icon, label, href }, { label }]
  title(list) {
    const el = $('#oTitle'); if (!el) return;
    el.innerHTML = (list || []).map((x, i) => `${i ? '<i class="osep"></i>' : ''}${x.icon ? oic(x.icon) : ''}${x.href && i < list.length - 1 ? `<a href="${x.href}">${esc(x.label)}</a>` : `<b>${esc(x.label)}</b>`}`).join('');
  },
  // on a small screen the tab strips scroll: show the open tab
  tabs() { $$('#main .otabs > .on').forEach(a => { const b = a.parentElement; if (b.scrollWidth > b.clientWidth) b.scrollLeft = a.offsetLeft - b.offsetLeft - (b.clientWidth - a.offsetWidth) / 2; }); },
  counts(list) { $$('.ocount').forEach(e => { const n = list[+e.dataset.c]; e.textContent = n || ''; e.style.display = n ? '' : 'none'; }); },
};
// on a small screen the side menu lies over the page, so it closes after a tap on an entry or on the page
document.addEventListener('click', e => { if (Orca.open && Orca.small() && !e.target.closest('#oHam, .ofly, .oit[aria-haspopup]') && $('#onav')) { Orca.open = false; $('#onav').classList.add('closed'); } if (Orca.fly && !e.target.closest('.ofly')) Orca.closeFly(); });
