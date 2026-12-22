/* SQL > Queries: the list of all saved queries of the workspace. */
'use strict';
(() => {
  const { svg, btn, inp, tag, pills, table, empty, head, kebab } = DX; const OB = DX.ob; const st = { v: 'mine', q: '' };
  const VIEWS = [{ v: 'mine', l: 'My queries' }, { v: 'fav', l: 'Favorites' }, { v: 'all', l: 'All queries' }];
  const make = () => DX.sqlOpen('');
  DX.page('sql/queries', { title: () => 'Queries', draw: c => {
    const w = c.ws; const me = DX.me(w); const live = Object.values(OB.all(w)).filter(o => o.t === 'query' && !OB.binned(w, o) && OB.may(w, o, 'VIEW')); const L = live.filter(o => st.v === 'mine' ? o.own === me : st.v === 'fav' ? DX.isFav(w, 'query', o.id) : true); const q = st.q.trim().toLowerCase(); const rows = q ? L.filter(o => [o.n, ...(o.tags || []), o.own, OB.pname(w, o.own)].some(x => String(x).toLowerCase().includes(q))) : L;
    const none = q ? empty('search', 'No queries match your filter', 'The filter looks at the name, the tags and the owner.', btn('Clear filter', () => { st.q = ''; render(); })) : st.v === 'fav' ? empty('star', 'No favorites yet', 'Click the star beside a query to keep it here.') : empty('queries', 'No queries yet', 'A query keeps its SQL, its parameters, its results and its charts together.', btn('Create query', () => make(), { k: 'primary' }));
    return `<div class="dpane">${head({ title: 'Queries', right: btn('Create query', () => make(), { k: 'primary', id: 'qlNew' }) })}<div class="dbar">${inp({ v: st.q, ph: 'Filter queries', icon: 'search', w: 260, on: v => { st.q = v; render(); }, clear: () => { st.q = ''; render(); }, id: 'qlF' })}${pills(VIEWS, st.v, v => { st.v = v; render(); })}</div>${table({ id: 'qls', cls: 'wide', key: o => o.id, rows, sort: [3, -1], page: 25, empty: none, ctx: o => OB.menu(c, o), cols: [
      { h: 'Name', f: o => `<span class="dqln">${DX.star(w, 'query', o.id)}${svg(OB.icon(o), 16)}<a href="${esc(OB.href(w, o))}" class="dl">${esc(o.n)}</a>${(o.tags || []).map(t => tag(esc(t), 'turquoise')).join('')}</span>`, s: o => o.n }, { h: 'Schedule', f: o => { const S = (o.sched || []).filter(s => s.on !== false); return S.length ? `<span class="dqlt">${svg('calendar', 14)} ${esc(DX.sched.text(S[0]))}${S.length > 1 ? ` +${S.length - 1}` : ''}</span>` : ''; }, s: o => (o.sched || []).length, w: 190 },
      { h: 'Owner', f: o => DX.cat.who(o.own), s: o => OB.pname(w, o.own), w: 230 }, { h: 'Created at', f: o => DX.at(o.at), s: o => o.at, w: 230 }], acts: o => kebab(() => OB.menu(c, o)) })}</div>`;
  } });
})();
