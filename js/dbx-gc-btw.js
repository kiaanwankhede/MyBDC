'use strict';
/* SAP Databricks: side questions in a chat of Genie Code. "/btw What is a shallow clone?" is answered in a card that floats over the end of the
   conversation. The answer knows everything that was said before, also while another answer is being written, but the question and its answer do
   not become part of the chat. "Continue thread" makes a new chat of both. The cards live in memory only (GC.side in js/dbx-gc.js). */
(() => {
  const GC = DX.genie; const V = GC.ui; const { svg, note } = DX; const redraw = () => GC.pane.redraw(); const clone = o => JSON.parse(JSON.stringify(o)); const M = new Map(); // id of the chat → { c: the temporary chat, u: question, at }
  const B = GC.btw = {}; const home = s => { const e = [...M].find(([, x]) => x.c === s); return e ? e[0] : ''; }; const answerOf = x => { const L = GC.msgs(x.c) || []; return L[L.indexOf(x.u) + 1] || null; };
  B.of = c => (c && M.get(c.id)) || null; B.chat = id => { const x = [...M.values()].find(y => y.c.id === id); return x ? x.c : null; };
  B.shut = c => { const x = M.get(c.id); if (!x) return false; M.delete(c.id); GC.unside(x.c); redraw(); return true; };
  // "/btw" typed in the prompt box: true when the question is on its way
  B.ask = (C, c, t, o = {}) => {
    const old = M.get(c.id); if (!t) { note('The question is missing', 'Write it behind the command, for example: /btw What is a shallow clone?', 'info'); return false; }
    if (old && GC.busy(old.c)) { note('One side question at a time', 'Wait for the answer, or close the card first.', 'info'); return false; }
    if (old) { M.delete(c.id); GC.unside(old.c); }
    GC.side(C.ws, c, t, o).then(x => { if (M.has(c.id)) { GC.unside(x.c); return; } M.set(c.id, x); redraw(); x.p.then(() => { redraw(); const b = document.querySelector(`[data-gc="${x.c.id}"] .gnbwb`); if (b) b.scrollTop = 0; }); }); return true;
  };
  B.html = (C, c) => {
    const x = M.get(c.id); if (!x) return ''; const run = GC.busy(x.c); const m = answerOf(x); const b = (a, icon, l, k) => `<button type="button" class="db db-sm ${k || ''}" data-ga="${a}">${svg(icon, 14)}${l}</button>`;
    return `<div class="gnbwh" data-k="bw-${x.c.id}"><section class="gnbw" data-gc="${x.c.id}" aria-label="Side question"><header>${svg('message-circle-more', 15)}<b class="i">Side question</b><small>Not part of this chat</small>${V.icb('btwx', '', 'x', 'Close (Esc)')}</header><div class="gnbwb"><p class="gnbwq">${V.ownText(x.u.t, x.u.refs)}</p>${m ? V.genV(C, x.c, m, true, false) : '<div class="gnwait"><i></i><i></i><i></i></div>'}</div><div class="gnbwf">${run ? b('btwstop', 'stopfill', 'Stop') : `<span>To keep the answer, go on in a new chat.</span>${b('btwgo', 'git-branch', 'Continue thread')}`}</div></section></div>`;
  };
  // a new chat: the conversation so far, then the side question with its answer
  const goOn = async (w, x, id) => {
    const c = GC.get(w, id); const m = answerOf(x); if (!m) return; const L = c ? (await GC.load(c)).filter(y => !y.wait) : []; const name = GC.title(x.u.t); const last = L[L.length - 1]; const n = c && last ? await GC.copy(w, c, last.id, name) : GC.make(w, { t: name, n: 0 }); if (!last) await GC.load(n); const S = GC.msgs(n); const u = { ...clone(x.u), id: uid('m') }; S.push(u, { ...clone(m), id: uid('m'), to: u.id }); n.t = name; n.n = S.filter(y => y.who === 'u').length; GC.keep(n, true); save(); M.delete(id); GC.unside(x.c); const C = DX.ctx();
    if (C && C.route === 'genie-code') DX.go('genie-code/' + n.id, w); else GC.show(w, n); redraw();
  };
  Object.assign(GC.act, { btwx: ({ w, c }) => { const p = GC.get(w, home(c)); if (p) B.shut(p); }, btwstop: ({ c }) => GC.stop(c), btwgo: ({ w, c }) => { const id = home(c); if (id) goOn(w, M.get(id), id); } });
  GC.cmds.push({ n: 'btw', arg: 'question', d: 'Ask a side question. Question and answer do not become part of this chat', run: A => A.say('Write your question behind the command, for example `/btw What is a shallow clone?`') });
})();
