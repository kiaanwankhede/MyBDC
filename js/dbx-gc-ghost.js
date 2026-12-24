'use strict';
/* SAP Databricks: Genie Code goes on with the code while somebody types. The next piece stands as grey text at the cursor: Tab takes it, Escape hides it,
   Ctrl + Shift + Space (macOS: Option + Shift + Space) asks for one by hand, a tap takes it on a touch screen. The rules that find the text are in js/dbx-gc-next.js.
     DX.ghost(x, CM)   the extensions of one editor; x is its entry in js/dbx-code.js */
(() => {
  const GC = DX.genie; const ED = GC.ed; const NB = DX.nb; const OB = DX.ob; const CODE = /^(?:nb|q)-/; const TOUCH = matchMedia('(pointer: coarse)'); const WAIT = 380; let K = null;

  // the grey text is a small object in the state of the editor: { pos, text }
  const kit = CM => {
    if (K) return K; const set = CM.StateEffect.define();
    class Grey extends CM.WidgetType {
      constructor(t) { super(); this.t = t; }
      eq(o) { return o.t === this.t; }
      get lineBreaks() { return this.t.split('\n').length - 1; }
      toDOM(v) { const e = document.createElement('span'); e.className = 'gngh'; e.setAttribute('aria-label', `Suggestion: ${this.t}`); e.textContent = this.t; if (TOUCH.matches) { const b = document.createElement('span'); b.className = 'gngt'; b.textContent = 'Tap to accept'; e.appendChild(b); } e.onpointerdown = ev => { ev.preventDefault(); if (ev.pointerType === 'mouse' && !ev.target.closest('.gngt')) hide(v); else take(v); }; return e; }
      coordsAt(dom) { const r = dom.getClientRects(); return r.length ? { left: r[0].left, right: r[0].left, top: r[0].top, bottom: r[0].bottom } : null; }
      ignoreEvent() { return true; }
    }
    const field = CM.StateField.define({
      create: () => null,
      update: (g, tr) => {
        for (const e of tr.effects) if (e.is(set)) return e.value; if (!g) return null;
        if (tr.docChanged) { // letters that are the start of the suggestion make it shorter, every other change removes it
          let n = 0; let c = null; tr.changes.iterChanges((a, b, a2, b2, t) => { n++; c = { a, b, t: t.toString() }; }); return n === 1 && c.a === g.pos && c.b === g.pos && c.t && c.t.length < g.text.length && g.text.startsWith(c.t) && tr.newSelection.main.head === g.pos + c.t.length ? { pos: g.pos + c.t.length, text: g.text.slice(c.t.length) } : null;
        } return tr.selection && (!tr.newSelection.main.empty || tr.newSelection.main.head !== g.pos) ? null : g;
      },
      provide: f => CM.EditorView.decorations.from(f, g => g ? CM.Decoration.set([CM.Decoration.widget({ widget: new Grey(g.text), side: 1 }).range(g.pos)]) : CM.Decoration.none)
    }); return K = { set, field, CM };
  };
  const now = v => K ? v.state.field(K.field, false) || null : null; const hide = v => { if (!now(v)) return false; v.dispatch({ effects: K.set.of(null) }); return true; };
  const take = v => { const g = now(v); if (!g) return false; v.dispatch({ changes: { from: g.pos, insert: g.text }, selection: { anchor: g.pos + g.text.length }, effects: K.set.of(null), userEvent: 'input.complete.ghost', scrollIntoView: true }); v.focus(); return true; };

  // the names of the session. A session that is busy with a cell is not waited for
  const names = async (w, h) => { if (!DX.py || !DX.py.vars || NB.rt(h).busy) return []; try { return await Promise.race([DX.py.vars(w, h), new Promise(r => setTimeout(() => r([]), 250))]) || []; } catch (e) { return []; } };
  const ask = async (x, v, o = {}) => {
    const n = ++x.gh.n; const c = DX.ctx(); if (!c || !c.ws || !o.hand && (!DX.ed().ghost || !v.hasFocus)) return false; const st = v.state; const m = st.selection.main; if (st.selection.ranges.length > 1 || !m.empty || st.readOnly || x.o.orig !== undefined && x.o.orig !== null) return false;
    const l = st.doc.lineAt(m.head); if (!/^[)\]}"'`;,:\s]*$/.test(l.text.slice(m.head - l.from))) return false; const f = GC.inl.find(x.key); if (!f || OB.lvl(f.w, f.o) < 3 || !GC.inl.free(f.h) || ED.rec(f.w, f.o, f.id) || GC.inl.BOX.has(`${f.h.id}/${f.id}`)) return false;
    const nb = f.h.t === 'notebook'; const cell = !nb ? null : f.h.file ? f.h.cells[0] : NB.cellOf(f.h, f.id); const text = st.doc.toString(); const head = nb && !f.h.file ? ED.split(f.h, { ...cell, t: text })[0].length : 0; const lang = !nb ? 'sql' : f.h.file ? DX.fe.runs(f.o) : NB.kind(f.h, { ...cell, t: text }); if (!/^(?:sql|python)$/.test(lang) || m.head < head) return false;
    const old = () => n !== x.gh.n || v.state.doc !== st.doc || v.state.selection.main.head !== m.head || !v.dom.isConnected; if (K.CM.completionStatus(st) === 'pending') await new Promise(r => setTimeout(r, 150)); if (old() || K.CM.completionStatus(v.state) === 'active') return false;
    await GC.ready(); await GC.tools(); if (old()) return false; const vars = nb && lang === 'python' ? await names(f.w, f.h) : []; if (old()) return false;
    const cells = nb ? f.h.cells.map(y => ({ id: y.id, t: y.id === cell.id ? text.slice(head) : ED.split(f.h, y)[1], lang: NB.kind(f.h, y) })) : []; let t = '';
    try { t = await GC.next({ w: f.w, lang, code: text.slice(head), pos: m.head - head, ses: nb ? NB.ses(f.w, f.h) : DX.qe.ses(f.w, f.h), vars, cells, id: nb ? cell.id : 'main', name: f.o.n, hand: !!o.hand, more: !!o.more }); } catch (e) { console.error(e); }
    if (!t || old() || K.CM.completionStatus(v.state) === 'active') return false; v.dispatch({ effects: K.set.of({ pos: m.head, text: t }) }); return true;
  };

  DX.ghost = (x, CM) => {
    if (!CODE.test(x.key)) return []; const { field } = kit(CM); x.gh = { n: 0, t: 0 }; const busy = v => CM.completionStatus(v.state) === 'active';
    return [field, CM.Prec.highest(CM.keymap.of([
      { key: 'Tab', run: v => !busy(v) && take(v) }, { key: 'Escape', run: v => !busy(v) && hide(v) },
      { key: 'Ctrl-Shift-Space', mac: 'Alt-Shift-Space', run: v => { ask(x, v, { hand: true }); return true; } }
    ])), CM.EditorView.updateListener.of(u => {
      if (u.docChanged || u.selectionSet) clearTimeout(x.gh.t); if (x.quiet) return; const g = now(u.view); if (g && (busy(u.view) || u.focusChanged && !u.view.hasFocus)) { setTimeout(() => hide(u.view), 0); return; }
      if (!u.docChanged) return; x.gh.n++; const is = e => u.transactions.some(t => t.isUserEvent(e)); if (g || is('input.paste') || !is('input') && !is('delete.backward')) return; const more = is('input.complete.ghost'); x.gh.t = setTimeout(() => ask(x, u.view, { more }), (more ? 120 : WAIT) * GC.pace);
    })];
  };
  GC.ghost = { ask, now, take, hide };
})();
