'use strict';
/* SAP Databricks: search. The quick search opens over the search field in the header (Ctrl + P), the page
   "Search results" shows all matches with filters. The filters are part of the query text, for example
   type:table owner:me tag:region certificationStatus:certified trashed:true domain:"Finance/Tax"
   Every object type comes from DX.type (js/dbx-core.js); optional functions of a type: trash(ws) = the
   deleted objects with restore() and purge(). */
(() => {
  const { on, svg, btn, link, sel, box, empty, note } = DX; const CAT = DX.cat; const lc = s => String(s || '').toLowerCase();
  const CERT = 'system.certification_status'; const UC = ['table', 'model', 'volume', 'function', 'schema', 'catalog']; const TAGGED = ['table', 'model', 'volume', 'function', 'notebook'];
  const ORDER = ['table', 'notebook', 'query', 'alert', 'job', 'pipeline', 'experiment', 'model', 'endpoint', 'agent', 'function', 'volume', 'file', 'folder', 'schema', 'catalog'];
  const SEP = '\u0001'; // between several domains: any of them counts
  const types = () => Object.values(DX.types).filter(d => !d.hid).sort((a, b) => (ORDER.indexOf(a.t) + 99) % 99 - (ORDER.indexOf(b.t) + 99) % 99);

  /* ---------- the query text ---------- */
  const TW = {}; const typeWord = w => { if (!Object.keys(TW).length || TW.$ !== Object.keys(DX.types).length) { TW.$ = Object.keys(DX.types).length; Object.values(DX.types).filter(d => !d.hid).forEach(d => { TW[lc(d.t)] = d.t; TW[lc(d.l)] = d.t; TW[lc(d.pl)] = d.t; }); TW.view = TW.views = 'table'; } return TW[lc(w)]; };
  const STOP = new Set('show me find list all about with for from the a an of in on which what should i use my our data some any that contain contains containing have has please can you get where is are there to and or need want look looking search give us we do does by per each'.split(' '));
  const parse = q => {
    const f = { type: '', bad: '', owner: '', tag: '', dom: '', cert: '', trashed: false, loc: '', mod: '', words: [], exact: '', nl: false };
    let s = String(q || '').replace(/(^|\s)(type|owner|tag|domain|certificationStatus|trashed|location|lastModified):("[^"]*"|\S+)/gi, (m, a, k, v) => {
      v = v.replace(/^"|"$/g, ''); k = lc(k); if (k === 'type') { f.type = typeWord(v) || ''; if (!f.type) f.bad = v; } else if (k === 'owner') f.owner = v; else if (k === 'tag') f.tag = v; else if (k === 'domain') f.dom = f.dom ? f.dom + SEP + v : v; else if (k === 'certificationstatus') f.cert = lc(v); else if (k === 'trashed') f.trashed = lc(v) === 'true'; else if (k === 'location') f.loc = v; else f.mod = v; return ' ';
    }).trim();
    const e = s.match(/^"((?:[^"\\]|\\.)*)"$/); if (e) { f.exact = e[1].replace(/\\"/g, '"'); f.text = s; return f; }
    f.text = s; const w = s.split(/[\s,;?!]+/).filter(Boolean); f.words = w.map(lc);
    // words of a sentence: the type in it becomes a filter, small words do not count
    if (w.length > 2 || (w.length === 2 && w.some(x => STOP.has(lc(x))))) { const t = w.map(typeWord).find(Boolean); const rest = f.words.filter(x => !STOP.has(x) && !typeWord(x)); if (rest.length && rest.length < w.length) { f.nl = true; f.words = rest; if (t && !f.type) { f.type = t; f.told = t; } } }
    return f;
  };
  const enc = v => /\s/.test(v) ? `"${v}"` : v;
  const text = f => [f.text, f.type && !f.told && 'type:' + f.type, f.owner && 'owner:' + enc(f.owner), f.mod && 'lastModified:' + f.mod, f.loc && 'location:' + enc(f.loc), f.dom && f.dom.split(SEP).map(x => 'domain:' + enc(x)).join(' '), f.tag && 'tag:' + enc(f.tag), f.cert && 'certificationStatus:' + f.cert, f.trashed && 'trashed:true'].filter(Boolean).join(' ');
  const open = f => { DX.go('search' + (text(f) ? '?q=' + encodeURIComponent(text(f)) : '')); };

  /* ---------- matching ---------- */
  // words with a related meaning, next to the ones that the question engine knows
  const NEAR = ['geography geographies geographic geo place location country nation region city state address zip postal territory continent latitude longitude', 'money amount price cost revenue fee fare sales payment currency turnover', 'people person employee customer contact user workforce staff', 'inspection review check quality feedback', 'food bakery cookie bread franchise', 'transport trip ride taxi delivery logistics shipment carrier', 'finance financial cash account ledger invoice payment budget bank liquidity', 'hr salary workforce compensation position employment', 'stock inventory material warehouse plant', 'selling sales order customer billing revenue quotation', 'buying procurement purchase supplier vendor', 'personal email phone birth address iban name'].map(x => new Set(x.split(' ').flatMap(w => [w, DXNL.stem(w)])));
  const related = w => { const s = DXNL.stem(w); return new Set([...NEAR.filter(g => g.has(s) || g.has(w)).flatMap(g => [...g]), ...DXNL.syn(s)]); };
  const tagsOf = (u, t, x) => { if (!UC.includes(t)) return x.tags || {}; try { return u.tagsOf(t.toUpperCase(), String(x.id).split('.')); } catch (e) { return x.tags || {}; } };
  const DAYS = { '1d': 1, '7d': 7, '30d': 30, '90d': 90, '365d': 365 };
  const hit = (x, w, rel) => {
    const n = lc(x.n); const id = lc(x.id); let s = 0; const why = [];
    if (n === w || id === w) s = 100; else if (n.startsWith(w)) s = 72; else if (n.includes(w) || (w.includes('.') && id.includes(w))) s = 55; else if (x.$w.includes(DXNL.stem(w))) s = 48;
    const cols = (x.cols || []).filter(c => lc(c).includes(w)); if (cols.length) { s = Math.max(s, 26) + 4; why.push(['Columns', cols.slice(0, 4)]); }
    if (Object.entries(x.$t).some(([a, b]) => lc(a) === w || lc(b) === w)) s = Math.max(s, 40); if (lc(x.text).includes(w)) s = Math.max(s, 20) + 3; if (lc(x.ctext).includes(w)) s = Math.max(s, 14); if (x.body && lc(x.body()).includes(w)) { s = Math.max(s, 18); why.push(['Text', [snip(x.body(), w)]]); } if (lc(x.loc).includes(w)) s = Math.max(s, 10);
    if (!s && rel) { if (x.$w.some(y => rel.has(y))) s = 16; const c2 = (x.cols || []).filter(c => DXNL.wordsOf(c).some(y => rel.has(y))); if (c2.length) { s = Math.max(s, 6 + Math.min(8, c2.length * 2)); why.push(['Columns', c2.slice(0, 4)]); } }
    return { s, why };
  };
  const snip = (b, w) => { const i = lc(b).indexOf(w); const a = Math.max(0, i - 30); return (a ? '...' : '') + b.slice(a, i + w.length + 40).replace(/\s+/g, ' ') + (i + w.length + 40 < b.length ? '...' : ''); };
  const find = (c, f) => {
    const u = DX.uc(c.ws); const out = {}; const R = f.words.map(w => [w, f.nl || f.words.length > 1 || w.length > 4 ? related(w) : null]); const seen = new Map(DX.recents(c.ws).map(r => [r.t + r.id, r.seen]));
    const DT = f.dom ? f.dom.split(SEP).flatMap(x => { const D = DX.disc.byText(c.ws, x); return D ? DX.disc.tags(c.ws, D.tag) : []; }) : [];
    types().forEach(d => {
      if (f.type && f.type !== d.t || f.bad) return; if (f.dom && !DX.disc.TAG.includes(d.t)) return; if (f.trashed && !d.trash) return; if (f.tag && !TAGGED.includes(d.t)) return;
      const L = (f.trashed ? d.trash(c.ws) : d.list(c.ws)).map(x => ({ t: d.t, icon: d.icon, ...x, $w: DXNL.wordsOf(x.n).map(DXNL.stem), $t: tagsOf(u, d.t, x), seen: seen.get(d.t + x.id) }));
      out[d.t] = L.filter(x => {
        if (f.owner) { const o = f.owner === 'me' ? DX.me() : f.owner; if (lc(x.owner) !== lc(o) && lc(DX.userName(x.owner)) !== lc(o)) return false; }
        if (f.loc && !(x.loc === f.loc || String(x.loc).startsWith(f.loc + (UC.includes(d.t) ? '.' : '/')) || (UC.includes(d.t) && x.id === f.loc))) return false;
        if (f.mod && DAYS[f.mod] && Date.now() - new Date(x.at) > DAYS[f.mod] * 864e5) return false;
        if (f.cert && lc((x.tags || {})[CERT]) !== f.cert) return false;
        if (f.dom && !DT.some(k => k in x.$t)) return false;
        if (f.tag) { const [k, ...v] = f.tag.split(':'); if (!Object.entries(x.$t).some(([a, b]) => a === k && (!v.length || String(b) === v.join(':')) || a === f.tag)) return false; }
        x.why = []; x.s = 0; if (f.exact) { const e = lc(f.exact); const F = [x.n, x.id, x.text, x.ctext, (x.cols || []).join(' '), x.body ? x.body() : '']; if (!F.some(y => lc(y).includes(e))) return false; x.s = 50; if (x.body && lc(x.body()).includes(e)) x.why.push(['Text', [snip(x.body(), e)]]); return true; }
        if (!R.length) { x.s = 1; return true; } const H = R.map(([w, r]) => hit(x, w, d.t === 'table' ? r : null)); if (f.nl ? !H.some(h => h.s) : H.some(h => !h.s)) return false;
        x.s = H.reduce((a, h) => a + h.s, 0) / H.length; x.top = H.length === 1 && H[0].s === 100 || (lc(x.n) === f.words.join('_')); H.forEach(h => h.why.forEach(y => { if (!x.why.some(z => z[0] === y[0])) x.why.push(y); })); return true;
      });
      out[d.t].forEach(x => { x.s += Math.min(14, (x.pop || 0) / 6) + (x.seen ? 4 : 0) + (x.owner === DX.me() ? 2 : 0) + (lc((x.tags || {})[CERT]) === 'certified' ? 6 : lc((x.tags || {})[CERT]) === 'deprecated' ? -10 : 0); });
    });
    // a sentence finds related words too: leave out what is far from the best result
    if (f.nl) { const best = Math.max(0, ...Object.values(out).flat().map(x => x.s)); Object.keys(out).forEach(k => { out[k] = out[k].filter(x => x.s >= best * .45); }); }
    return out;
  };
  const SORT = { rel: ['Relevance', (a, b) => b.s - a.s || DX.cmp(a.n, b.n)], pop: ['Popularity', (a, b) => (b.pop || 0) - (a.pop || 0) || b.s - a.s], mod: ['Last modified', (a, b) => new Date(b.at) - new Date(a.at)], name: ['Name', (a, b) => DX.cmp(a.n, b.n)] };

  DX.srch = { parse, text, run: find, SORT, types, UC };

  /* ---------- the page ---------- */
  let sort = 'rel'; let more = {}; let vote = {};
  const mark = (s, f) => { const w = (f.exact ? [f.exact] : f.words).filter(x => x.length > 1).sort((a, b) => b.length - a.length); if (!w.length) return esc(s); const re = new RegExp('(' + w.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'ig'); return String(s).split(re).map((p, i) => i % 2 ? `<mark>${esc(p)}</mark>` : esc(p)).join(''); };
  const row = (c, f, x) => { const d = DX.types[x.t]; const tg = Object.entries(x.tags || {}).slice(0, 6); const k = x.t + x.id;
    return `<article class="dsrow" data-k="sr-${esc(k)}"><div class="dsrt">${f.trashed ? `<b>${mark(x.n, f)}</b>` : `<a href="${esc(x.href)}">${mark(x.n, f)}</a>`}${CAT.cert({ tags: x.tags })}${x.pop ? CAT.bars(x.pop, d.l.toLowerCase()) : ''}<span class="grow"></span>${f.trashed ? `${btn('Restore', () => { x.restore(); note(`${d.l} restored`); render(); }, { sm: 1 })}${DX.kebab([{ l: "Go to user's trash folder", fn: () => { location.hash = x.bin; } }, { l: 'Permanently delete', danger: true, fn: () => DX.ask('Permanently delete', `Do you want to delete <b class="i">${esc(x.n)}</b> permanently? This cannot be undone.`, 'Delete', () => { x.purge(); note(`${d.l} deleted`); render(); }, { danger: true }) }])}` : ''}</div>
      <div class="dsrm"><span class="dtag">${svg(x.icon, 14)} ${esc((d.l === 'Table' && { VIEW: 'View', METRIC: 'Metric view' }[x.kind]) || d.l)}</span>${x.loc ? `<i>·</i><span>${svg(UC.includes(x.t) ? x.t === 'schema' ? 'cat-own' : 'schema' : 'folder', 14)} ${esc(x.loc)}</span>` : ''}${DX.pages.discover ? DX.disc.ofTags(c.ws, x.$t).map(y => `<i>·</i><a href="${esc(DX.disc.href(y.tag))}" data-tip="Domain">${svg('shapes', 14)} ${esc(DX.disc.path(c.ws, y.tag, ' › '))}</a>`).join('') : ''}</div>
      ${tg.length ? `<div class="dsrg">${tg.map(([a, b]) => CAT.chip(DX.uc(c.ws), a, b)).join(' ')}</div>` : ''}${x.text ? `<p>${mark(x.text.length > 220 ? x.text.slice(0, 217) + '...' : x.text, f)}</p>` : ''}${x.why.map(([a, L]) => `<div class="dsry">${a}: ${L.map(y => `<code>${mark(y, f)}</code>`).join(' ')}</div>`).join('')}
      <small>${x.owner ? esc(CAT.pname(x.owner)) + ' · ' : ''}Last updated on ${DX.day(x.at)}${x.seen ? ` · Viewed ${DX.ago(x.seen)}` : ''}</small></article>`; };
  // the best table as a card with its description
  const card = (c, f, x) => { const u = DX.uc(c.ws); const p = String(x.id).split('.'); const t = u.get('TABLE', p); const d = x.text && x.text.length > 60 ? x.text : DX.describe(u, 'TABLE', p, t); const v = vote[x.id];
    return `<section class="dsrk" data-k="sk"><header><a href="${esc(x.href)}">${esc(x.n)}</a>${CAT.cert({ tags: x.tags })}<span class="grow"></span>${['up', 'down'].map(y => btn('', () => { vote[x.id] = v === y ? '' : y; render(); if (vote[x.id]) note('Thank you for your feedback'); }, { icon: 'thumbs-' + y, k: 'ghost', tip: y === 'up' ? 'Helpful' : 'Not helpful', on: v === y })).join('')}</header><span class="dtag">${svg('schema', 14)} ${esc(x.loc)}</span><p>${esc(d.replace(/[`*]/g, ''))}</p><div class="dbar">${btn(x.n, () => { location.hash = x.href; }, { icon: 'tbl' })}${DX.copyB(x.id, 'Name', { tip: 'Copy the full name' })}</div></section>`; };
  const filters = (c, f, all) => {
    const set = o => { more = {}; const n = { ...f, ...o }; if (o.type !== undefined) { delete n.told; if (f.told && f.nl) n.text = f.words.join(' '); if (!TAGGED.includes(o.type)) { n.tag = ''; } if (!UC.includes(o.type)) n.cert = ''; if (!DX.disc.TAG.includes(o.type)) n.dom = ''; n.loc = ''; } open(n); }; const L = f.type ? all[f.type] || [] : Object.values(all).flat(); const src = f.type && DX.types[f.type] ? DX.types[f.type].list(c.ws) : [];
    const locs = [...new Set(src.flatMap(x => UC.includes(f.type) ? [String(x.loc).split('.')[0], x.loc] : [x.loc]).filter(Boolean))].sort(DX.cmp); const u = DX.uc(c.ws); const tags = f.type && TAGGED.includes(f.type) ? [...new Set(src.flatMap(x => Object.keys(tagsOf(u, f.type, x))))].sort(DX.cmp) : []; const any = text({ ...f, text: '' }) || f.told; const me = f.owner && lc(f.owner) === lc(DX.me()) ? 'me' : f.owner; void L;
    return `<div class="dbar dsrf">${sel({ v: f.type, pre: 'Type', ph: 'Type', filter: true, clear: true, id: 'srType', opts: types().map(d => ({ v: d.t, l: d.pl, icon: d.icon })), on: v => set({ type: v || '' }) })}
      ${sel({ v: me, pre: 'Owner', ph: 'Owner', filter: true, clear: true, search: true, id: 'srOwner', opts: () => [{ v: 'me', l: 'Me', icon: 'user' }, ...CAT.prins(c.ws, { all: false }).filter(x => x.v !== DX.me())], on: v => set({ owner: v || '' }) })}
      ${sel({ v: f.mod, pre: 'Last modified', ph: 'Last modified', filter: true, clear: true, id: 'srMod', opts: [['1d', 'Last 24 hours'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['90d', 'Last 90 days'], ['365d', 'Last year']].map(([v, l]) => ({ v, l })), on: v => set({ mod: v || '' }) })}
      ${f.type && f.type !== 'catalog' ? sel({ v: f.loc, pre: 'Location', ph: 'Location', filter: true, clear: true, search: true, id: 'srLoc', opts: locs.map(l => ({ v: l, l, icon: UC.includes(f.type) ? l.includes('.') ? 'schema' : 'cat-own' : 'folder' })), on: v => set({ loc: v || '' }) }) : ''}
      ${f.type && TAGGED.includes(f.type) ? sel({ v: f.tag.split(':')[0], pre: 'Tag', ph: 'Tag', filter: true, clear: true, search: true, id: 'srTag', none: 'No tags in use', opts: tags.map(k => ({ v: k, l: k, icon: 'tag' })), on: v => set({ tag: v || '' }) }) : ''}
      ${(!f.type || DX.disc.TAG.includes(f.type)) && DX.pages.discover ? sel({ v: (DX.disc.byText(c.ws, f.dom) || {}).tag || '', pre: 'Domain', ph: 'Domain', filter: true, clear: true, search: true, id: 'srDom', opts: () => DX.disc.opts(c.ws), on: v => set({ dom: v || '' }) }) : ''}
      ${f.type && UC.includes(f.type) ? sel({ v: f.cert, pre: '', ph: 'Certified', filter: true, clear: true, id: 'srCert', opts: [{ v: 'certified', l: 'Certified', icon: 'badge' }, { v: 'deprecated', l: 'Deprecated', icon: 'nope' }], on: v => set({ cert: v || '' }) }) : ''}
      ${DX.isAdmin(c.ws) && types().some(d => d.trash && (!f.type || f.type === d.t)) ? `<button type="button" class="dsel dsrx ${f.trashed ? 'on' : ''}" id="srTrash" ${on.click(() => set({ trashed: !f.trashed }))}>${f.trashed ? svg('check', 14) : ''}<span>Trashed</span></button>` : ''}
      ${f.loc && (!f.type || !UC.includes(f.type)) && f.loc.startsWith('/') && !(f.type && locs.includes(f.loc)) ? `<span class="dqsd">${svg('folder', 14)}<b>${esc(f.loc)}</b><button type="button" id="srDir" aria-label="Search the whole workspace" ${on.click(() => set({ loc: '' }))}>${svg('x', 12)}</button></span>` : ''}
      ${any ? btn('Reset filters', () => { more = {}; open({ text: f.nl && f.told ? f.words.join(' ') : f.text }); }, { k: 'link', id: 'srReset' }) : ''}</div>`;
  };
  DX.page('search', { title: 'Search results', draw(c) {
    const f = parse(c.q.q); const all = find(c, f); const keys = types().filter(d => (all[d.t] || []).length); const total = keys.reduce((a, d) => a + all[d.t].length, 0); const s = SORT[sort] || SORT.rel; const list = f.type ? [...(all[f.type] || [])].sort(s[1]) : []; const top = !f.trashed && f.words.length && (!f.type || f.type === 'table') ? [...(all.table || [])].sort(SORT.rel[1]).find(x => x.top && !['VIEW', 'METRIC'].includes(x.kind)) : null; const counts = f.type ? find(c, { ...f, type: '', told: '', loc: '', cert: '', tag: '', dom: '' }) : all;
    const go1 = t => { more = {}; open({ ...f, type: t, told: '', loc: '', text: f.told ? f.words.join(' ') : f.text }); }; const nav = `<nav class="dsrn" aria-label="Types">${[['', 'All results', 'search'], ...types().filter(d => d.t === f.type || (counts[d.t] || []).length).map(d => [d.t, d.pl, d.icon, (counts[d.t] || []).length])].map(([t, l, i, n]) => `<button type="button" class="${t === f.type ? 'on' : ''}" ${on.click(() => go1(t))}>${svg(i)}<span>${l}</span>${n ? `<small>${n}</small>` : ''}</button>`).join('')}</nav>`;
    const none = f.bad ? empty('search', 'Unknown type', `"${esc(f.bad)}" is no type. Use one of these: ${types().map(d => `<code>type:${d.t}</code>`).join(' ')}`) : empty('search', 'No results', `Nothing found${f.text ? ` for "${esc(f.text)}"` : ''}. Check the spelling, or reset the filters.`);
    const n = more[f.type] || 20; const body = f.type ? `${f.type === 'table' ? `<p class="dsri">${svg('info', 14)} Search with natural language is supported in tables.</p>` : ''}${top ? card(c, f, top) : ''}${list.length ? `<div class="dsrs"><span class="dmut">${plural(list.length, 'result')}</span><span class="grow"></span>${sel({ v: sort, pre: 'Sort', id: 'srSort', opts: Object.entries(SORT).filter(([k]) => k !== 'pop' || f.type === 'table').map(([v, y]) => ({ v, l: y[0] })), on: v => { sort = v; render(); } })}</div>${list.slice(0, n).map(x => row(c, f, x)).join('')}${list.length > n ? btn('Show more', () => { more[f.type] = n + 20; render(); }, { id: 'srMore' }) : ''}` : none}`
      : total ? `${f.trashed ? box('warn', 'Choose a type to see all deleted objects of this type.', { title: 'Limited results shown' }) : ''}${top ? card(c, f, top) : ''}${keys.map(d => `<section class="dsrg1"><header><h2>${d.pl}</h2><span class="grow"></span>${link('View all', () => go1(d.t))}${svg('chevron-right', 14)}</header>${[...all[d.t]].sort(SORT.rel[1]).slice(0, 3).map(x => row(c, f, x)).join('')}</section>`).join('')}` : none;
    return `<div class="dpane dsrp">${DX.head({ title: 'Search results' })}${filters(c, f, all)}<div class="dsrb"><div>${body}</div>${nav}</div></div>`;
  } });

  /* ---------- quick search ---------- */
  let P = null;
  DX.openSearch = el => {
    if (P) { P.close(); return; } const c = DX.ctx(); if (!c) return; const an = el || $('#dSearch') || $('#dtop'); let q = c.route === 'search' ? c.q.q || '' : ''; let ix = 0; let L = [];
    const sp = c.route === 'editor' && DX.fr.space(c.ws); let dir = sp && DX.ob.get(c.ws, sp.f); const read = () => { const f = parse(q); if (dir && !f.loc) f.loc = DX.ob.short(c.ws, dir); return f; }; const inDir = x => !dir || String(x.loc) === DX.ob.short(c.ws, dir) || String(x.loc).startsWith(DX.ob.short(c.ws, dir) + '/');
    const opened = DX.recents(c.ws);
    const rows = () => {
      const f = read(); const nm = x => (DX.types[x.t] || {}).l; if (!q.trim()) return opened.filter(inDir).slice(0, 8).map(x => ({ ...x, h: 'Recents', d: `${nm(x)}${x.loc ? ' · ' + x.loc : ''} · ${x.why || 'viewed'} ${DX.ago(x.seen)}` }));
      const out = [{ all: true, icon: 'search', n: q.trim(), href: DX.href('search?q=' + encodeURIComponent(dir ? text(f) : q.trim())) }]; const m = Object.values(find(c, f)).flat().sort(SORT.rel[1]); const rec = m.filter(x => x.seen).slice(0, 5); return [...out, ...rec.map(x => ({ ...x, h: 'Recents', d: `${nm(x)}${x.loc ? ' · ' + x.loc : ''} · viewed ${DX.ago(x.seen)}` })), ...m.filter(x => !x.seen).slice(0, 9 - rec.length).map(x => ({ ...x, h: 'Suggestions', d: `${nm(x)}${x.loc ? ' · ' + x.loc : ''}` }))];
    };
    const goTo = x => { P.close(); location.hash = x.href; };
    const html = () => { L = rows(); ix = Math.min(ix, Math.max(0, L.length - 1)); const f = parse(q); let h = '';
      return `<div class="dqs"><div class="dqsi">${svg('search')}${dir ? `<span class="dqsd" data-tip="${esc(DX.ob.path(c.ws, dir))}">${svg('folder', 14)}<b>${esc(dir.n)}</b><button type="button" aria-label="Search the whole workspace" ${on.click(() => { dir = null; ix = 0; P.paint(); const i = $('#dqs'); if (i) i.focus(); })}>${svg('x', 12)}</button></span>` : ''}<input type="text" id="dqs" data-auto data-key="dqs" value="${esc(q)}" placeholder="${dir ? 'Search in this folder...' : 'Search data, notebooks, recents, and more...'}" aria-label="Search" autocomplete="off" spellcheck="false" ${on.input(e => { q = e.value; ix = 0; P.paint(); })} ${on.key((e, ev) => { if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); ix = (ix + (ev.key === 'ArrowDown' ? 1 : -1) + L.length) % Math.max(1, L.length); P.paint(); const r = $('.dqsr.on'); if (r) r.scrollIntoView({ block: 'nearest' }); } else if (ev.key === 'Enter') { ev.preventDefault(); if (q.trim() || ix > 0) goTo(L[ix] || { href: DX.href('search') }); else goTo({ href: DX.href('search') }); } })}>${q ? btn('', () => { q = ''; P.paint(); const i = $('#dqs'); if (i) i.focus(); }, { icon: 'x', k: 'ghost', sm: 1, tip: 'Clear' }) : ''}</div>
        <div class="dqsl">${L.map((x, i) => { const hd = x.h && x.h !== h ? `<div class="dmh">${x.h}</div>` : ''; h = x.h || h; return `${hd}<a class="dqsr ${i === ix && (q.trim() || i) ? 'on' : ''}" href="${esc(x.href)}" data-k="q${i}" ${on.click(() => goTo(x))}>${svg(x.icon)}<span><b>${x.all ? esc(x.n) : mark(x.n, f)}</b>${x.d ? `<small>${esc(x.d)}</small>` : ''}</span>${x.all ? '<em>All results</em>' : ''}</a>`; }).join('') || `<p class="dqse">${q ? 'Nothing found' : 'Objects that you open are listed here.'}</p>`}</div>
        <footer>${['type:table', 'owner:me', 'tag:', '"exact phrase"'].map(t => `<button type="button" ${on.click(() => { q = t.startsWith('"') ? `"${q.trim() || 'exact phrase'}"` : `${q.trim()} ${t}`.trim(); P.paint(); const i = $('#dqs'); i.focus(); i.setSelectionRange(q.length, q.length); })}><code>${esc(t)}</code></button>`).join('')}<span class="grow"></span><span class="dmut">Enter: all results</span></footer></div>`; };
    const r = an.getBoundingClientRect(); P = DX.pop(an, html, { w: Math.min(innerWidth - 16, Math.max(r.width, 560)), cls: 'dqsp', align: r.width < 200 ? 'right' : 'mid', gap: -r.height - 1, onClose: () => { P = null; } });
  };
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && lc(e.key) === 'p' && document.body.dataset.shell === 'dbx' && DX.ctx()) { e.preventDefault(); DX.openSearch(); } });
})();
