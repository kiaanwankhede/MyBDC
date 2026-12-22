/* SAP Databricks: comments on parts of a text. Queries, notebooks and files show them in the same panel on the right.
   The object keeps them: o.cm = [{ id, cell (only in notebooks), from, to, quote, text, by, at, re: answers [{ id, text, by, at }] }].
   DX.comments({ w, o, r, can, top, href(x), order(a, b), see(x), start(), tag(x) }): r is the state of this visit { cm: chosen comment, draft, rep, repT, ed },
   top = may delete the comments of others, see shows the place in the text, start gives { from, to, quote, cell } of the selection. */
'use strict';
(() => {
  const { btn, link, txt, on, ask, copyT } = DX;
  const people = w => DX.accOf(w).users.filter(u => u.active && DX.perm(w, u.mail)).map(u => u.name);
  const show = (w, t) => { let h = esc(t); people(w).forEach(n => { h = h.split('@' + esc(n)).join(`<span class="dmen">@${esc(n)}</span>`); }); return h; };
  let at = null; // the name that somebody writes after an @: { id (of the field), s (start), q }
  const box = (w, v, set, ok, cancel, l, id) => {
    const type = (x, el) => { set(x); const m = /(^|\s)@([\w.]*(?: [\w.]*)?)$/.exec(x.slice(0, el.selectionStart)); const was = JSON.stringify(at); at = m ? { id, s: el.selectionStart - m[2].length, q: m[2].toLowerCase(), e: el.selectionStart } : null; if (JSON.stringify(at) !== was) render(); };
    const L = at && at.id === id ? people(w).filter(n => n.toLowerCase().includes(at.q) && n.toLowerCase() !== at.q).slice(0, 5) : [];
    const take = n => { const t = `${v.slice(0, at.s)}${n} ${v.slice(at.e)}`; at = null; set(t); render(); setTimeout(() => { const e = $('#' + id); if (e) { e.value = t; e.focus(); } }, 0); };
    return `${txt({ v, rows: 2, ph: 'Write a comment, @ mentions somebody', on: type, auto: true, key: id, id })}${L.length ? `<div class="dmenl">${L.map(n => `<button type="button" ${on.click(() => take(n))}>${DX.av(n, 18)} ${esc(n)}</button>`).join('')}</div>` : ''}<div class="dqcb">${btn('Cancel', () => { at = null; cancel(); }, { k: 'link', sm: 1 })}${btn(l, () => { at = null; ok(); }, { k: 'primary', sm: 1, id: id + 'Ok' })}</div>`; };
  DX.comments = p => {
    const { w, o, r } = p; const me = DX.me(w); const L = [...(o.cm || [])].sort(p.order || ((a, b) => a.from - b.from)); const done = () => { save(); render(); };
    const put = () => { const { text, ...d } = r.draft; const t = text.trim(); if (!t) return; const x = { id: uid(), ...d, text: t, by: me, at: now(), re: [] }; o.cm = [...(o.cm || []), x]; r.draft = null; r.cm = x.id; done(); };
    const see = x => { r.cm = x.id; p.see(x); render(); };
    const del = (x, top) => ask('Delete comment', 'Do you want to delete this comment?', 'Delete', () => { if (top) o.cm = o.cm.filter(y => y !== x); else o.cm.forEach(y => { y.re = (y.re || []).filter(z => z !== x); }); done(); }, { danger: true });
    const one = (x, top) => `<div class="dqch">${DX.av(DX.userName(x.by), 24)}<div><b>${esc(DX.userName(x.by))}</b><small data-tip="${esc(DX.ts(x.at))}">${esc(DX.ago(x.at))}</small></div><span class="grow"></span>${x.by === me || (top && p.top) ? DX.kebab([...(x.by === me ? [{ l: 'Edit', fn: () => { r.ed = { x, t: x.text }; render(); } }] : []), ...(top ? [{ l: 'Copy link', fn: () => copyT(`${location.href.split('#')[0]}${p.href(x)}`, 'Link') }] : []), { l: 'Delete', danger: true, fn: () => del(x, top) }], { sm: 1 }) : ''}</div>${r.ed && r.ed.x === x ? box(w, r.ed.t, v => { r.ed.t = v; }, () => { if (r.ed.t.trim()) x.text = r.ed.t.trim(); r.ed = null; done(); }, () => { r.ed = null; render(); }, 'Save', 'cmE') : `<p>${show(w, x.text)}</p>`}`;
    const start = () => { r.draft = { ...p.start(), text: '' }; r.cm = null; render(); };
    const reply = x => r.rep === x.id ? box(w, r.repT || '', v => { r.repT = v; }, () => { if ((r.repT || '').trim()) x.re = [...(x.re || []), { id: uid(), text: r.repT.trim(), by: me, at: now() }]; r.rep = null; r.repT = ''; done(); }, () => { r.rep = null; render(); }, 'Reply', 'cmR') : link('Reply', () => { r.rep = x.id; r.repT = ''; render(); });
    return `<div class="dqcms">${r.draft ? `<div class="dqc on"><div class="dqch">${DX.av(DX.userName(me), 24)}<b>${esc(DX.userName(me))}</b></div>${r.draft.quote ? `<code>${esc(r.draft.quote)}</code>` : ''}${box(w, r.draft.text, v => { r.draft.text = v; }, put, () => { r.draft = null; render(); }, 'Comment', 'cmN')}</div>` : p.can ? btn('Add a comment', start, { icon: 'message-circle-more', sm: 1, id: 'cmAdd' }) : ''}
      ${L.map(x => `<div class="dqc ${r.cm === x.id ? 'on' : ''}" data-k="cm-${x.id}" ${on.click((el, e) => { if (!e.target.closest('button,textarea,a,[role=menuitem]')) see(x); })}>${one(x, true)}${p.tag ? p.tag(x) : ''}${x.quote ? `<code>${esc(x.quote)}</code>` : ''}${(x.re || []).map(y => `<div class="dqre">${one(y)}</div>`).join('')}${r.cm === x.id && p.can ? reply(x) : ''}</div>`).join('') || (r.draft ? '' : '<p class="dhint">No comments yet. Select a part of the code to comment on it.</p>')}</div>`; };
})();
