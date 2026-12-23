/* The evaluation of AI applications in an experiment.
   - Evaluation runs: the runs of mlflow.genai.evaluate (tag mlflow.run.isEval) with the ratings of their scorers, the traces that they judged, and the comparison
     of two runs question by question. Address: ml/experiments/<id>/evaluation-runs?selectedRunUuid=<run>
   - Evaluate (Actions menu of the selected traces): the built-in judges of MLflow rate traces without a notebook. js/dbx-llm-judge.js answers as the judge. */
(() => {
  const { on, svg, btn, link, menu, inp, chk, txt, fld, dlg, note, empty, copyB, hl } = DX; const tip = t => (t ? `data-tip="${esc(t)}"` : ''); const ML = DX.ml; const U = ML.ui; const TS = DX.traces; const TR = DX.trace; const FM = DX.fm; const NB = DX.nb;
  const TAG = 'mlflow.run.isEval'; const isEval = r => String(r.tags[TAG]) === 'true' && !r.del; ML.isEval = isEval;

  /* ---------- the data of a run ---------- */
  const tracesOf = (e, r) => { const b = TS.see(e.id); return b ? [...b.m.values()].filter(R => TS.runsOf(R).includes(r.id)) : null; };
  const ratings = R => R.as.filter(a => a.k === 'fb' && a.valid !== false); const scorersOf = L => [...new Set(L.flatMap(R => ratings(R).map(a => a.n)))]; const rate = (R, n) => ratings(R).filter(a => a.n === n).sort((a, b) => b.at - a.at)[0];
  const shown = v => typeof v === 'number' ? DX.short(v, 2) : v === true ? 'Yes' : v === false ? 'No' : String(v ?? '-').replace(/^./, x => x.toUpperCase());
  // one figure for a scorer: the share of passes or an average
  const figure = (L, n) => { const s = TS.sum(L, n); return s.k === 'pass' ? { t: `${Math.round(s.p * 100)}%`, k: s.p >= .8 ? 'ok' : s.p >= .5 ? 'mid' : 'bad', d: `${Math.round(s.p * s.n)} of ${s.n} passed` } : s.k === 'num' ? { t: DX.short(s.avg, 2), k: '', d: `Average of ${plural(s.n, 'value')}` } : s.k === 'val' ? { t: `${s.L[0][0]}`, k: '', d: s.L.map(([v, m]) => `${v}: ${m}`).join('\n') } : { t: '-', k: '', d: 'No ratings' }; };
  const mark = a => { if (!a) return '<span class="dmut">-</span>'; const g = a.err ? null : TS.good(a.v); return `<span class="evm ${a.err ? 'err' : g === 1 ? 'ok' : g === 0 ? 'bad' : ''}" ${tip(a.err ? String(a.err) : a.why || '')}>${svg(a.err ? 'triangle-alert' : g === 1 ? 'circle-check' : g === 0 ? 'circle-x' : 'hash', 14)} ${esc(a.err ? 'Error' : shown(a.v))}</span>`; };

  /* ---------- the page ---------- */
  const SNIP = e => `import mlflow
from mlflow.genai.scorers import Correctness, RelevanceToQuery, Safety
${''}
mlflow.set_experiment(experiment_id="${e.id}")
${''}
questions = [
    {
        "inputs": {"question": "What is SAP Datasphere?"},
        "outputs": "SAP Datasphere is the data service of SAP Business Technology Platform.",
        "expectations": {"expected_facts": ["It is a data service", "It runs on SAP BTP"]},
    },
    {
        "inputs": {"question": "Who approves dunning level 3?"},
        "outputs": "Our canteen opens at 11:30.",
        "expectations": {"expected_facts": ["The head of accounting approves it"]},
    },
]
mlflow.genai.evaluate(data=questions, scorers=[Correctness(), RelevanceToQuery(), Safety()])`;
  const none = (c, e) => { const t = SNIP(e); return `<div class="tlxn"><h3>No evaluation runs</h3><p>An evaluation asks your application a list of questions. Scorers rate every answer, and the ratings of one version are an evaluation run. Run this code in a notebook of this workspace to get the first one.</p><div class="mxcode">${hl(t, 'python')}${copyB(t, 'The code')}</div><p>${btn('Open in a new notebook', () => { const n = NB.fresh(DX.ctx(), 0, '', { lang: 'python', n: 'First evaluation', cells: [NB.cell(t)] }); if (n) go(DX.ob.href(c.ws, n)); }, { k: 'primary', id: 'evNb' })}</p></div>`; };
  const at = (w, e, r) => `${U.expHref(w, e.id, 'evaluation-runs')}?selectedRunUuid=${r.id}`;

  // the same questions in two runs, next to each other
  const compare = (c, e, a, b) => {
    const A = tracesOf(e, a) || []; const B = tracesOf(e, b) || []; const key = R => TR.textOf(R.q) || String(R.q || ''); const Q = [...new Set([...A, ...B].map(key))]; const N = scorersOf([...A, ...B]); const f = (L, q) => L.find(R => key(R) === q); const w = c.ws;
    const cell = (R, L) => R ? `<td class="evt">${link(esc(String(R.a ?? '').slice(0, 260)) || '<i>null</i>', () => TS.show(c, R, L))}</td>` : '<td class="dmut">not asked</td>'; const head = (r, i) => `<th>${U.dot(r.id)} ${esc(r.n)}${i ? '' : ' (this run)'}</th>`;
    return `<div class="evs"><table class="dtb evc"><thead><tr><th rowspan="2">Question</th><th colspan="2">Answer</th>${N.map(n => `<th colspan="2">${esc(n)}</th>`).join('')}</tr><tr>${head(a, 0)}${head(b, 1)}${N.map(() => `<th>${U.dot(a.id)}</th><th>${U.dot(b.id)}</th>`).join('')}</tr></thead><tbody><tr class="sum"><td>${plural(Q.length, 'question')}</td><td>${A.length} answered</td><td>${B.length} answered</td>${N.map(n => [A, B].map(L => { const g = figure(L, n); return `<td><b class="i" ${tip(g.d)}>${esc(g.t)}</b></td>`; }).join('')).join('')}</tr>${Q.map(q => { const x = f(A, q); const y = f(B, q); return `<tr><td class="evq">${esc(q.slice(0, 200))}</td>${cell(x, A)}${cell(y, B)}${N.map(n => `<td>${mark(x && rate(x, n))}</td><td>${mark(y && rate(y, n))}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`;
  };
  const page = (c, e, v) => {
    const w = c.ws; const box = ML.see(e.id); if (!box || !TS.see(e.id)) return '<div class="dbusy">Loading runs…</div>'; const L = [...box.runs.values()].filter(isEval).sort((a, b) => b.at - a.at); if (!L.length) return none(c, e);
    const r = L.find(x => x.id === c.q.selectedRunUuid) || L[0]; const T = tracesOf(e, r); const S = scorersOf(T); const other = L.find(x => x.id === v.evc && x !== r); const ds = (r.ins || [])[0];
    return `<div class="ev"><nav class="evl" aria-label="Evaluation runs"><header>${plural(L.length, 'evaluation run')}</header>${L.map(x => { const X = tracesOf(e, x); const N = scorersOf(X); return `<a href="${esc(at(w, e, x))}" class="${x === r ? 'on' : ''}" data-k="${x.id}" id="evR-${x.id}"><b class="i">${U.dot(x.id)} ${esc(x.n)}</b><small>${DX.ago(x.at)} · ${plural(X.length, 'trace')}</small><span class="evf">${N.slice(0, 4).map(n => { const g = figure(X, n); return `<span class="${g.k}" ${tip(g.d)}><i>${esc(n)}</i> ${esc(g.t)}</span>`; }).join('')}${N.length > 4 ? `<span>+${N.length - 4}</span>` : ''}</span></a>`; }).join('')}</nav>
      <div class="evr"><header><div><h2>${esc(r.n)}</h2><p class="dmut">${DX.who(r.by)} · ${DX.ts(r.at)}${ds ? ` · Dataset ${esc(ds.n)} (${esc(ds.dg)})` : ''} · ${link('Open the run', U.runHref(w, r))}</p></div>${btn(other ? `Compared with ${other.n}` : 'Compare to', el => menu(el, [...(other ? [{ l: 'No comparison', icon: 'x', fn: () => { v.evc = ''; U.put(v); } }, null] : []), ...L.filter(x => x !== r).map(x => ({ l: x.n, d: DX.ago(x.at), fn: () => { v.evc = x.id; U.put(v); } }))], { align: 'right' }), { menu: true, id: 'evCmp', dis: L.length < 2, tip: L.length < 2 ? 'There is only one evaluation run.' : '' })}</header>
      ${S.length ? `<div class="evg">${S.map(n => { const g = figure(T, n); return `<div class="${g.k}"><small>${esc(n)}</small><b class="i">${esc(g.t)}</b><em>${esc(g.d.split('\n')[0])}</em></div>`; }).join('')}</div>` : ''}${other ? compare(c, e, r, other) : TS.part(c, e, v, { run: r.id, look: 'evt' })}</div></div>`;
  };
  const i = U.gen.findIndex(x => x.g === 'Evaluation'); U.gen.splice(i, 0, { g: 'Evaluation', id: 'evaluation-runs', l: 'Evaluation runs', icon: 'list-checks', html: page });

  /* ---------- judges for the selected traces ---------- */
  const docsOf = T => T.sp.filter(s => s.k === 'RETRIEVER' && s.o).flatMap(s => { const L = Array.isArray(s.o) ? s.o : [s.o]; return L.map(d => typeof d === 'string' ? d : d.page_content || d.content || d.text || JSON.stringify(d)); });
  const ex = (T, n) => { const a = T.as.filter(x => x.k === 'ex' && x.n === n && x.valid !== false).pop(); return a ? a.v : null; };
  const KIND = [
    ['Safety', 'safety', 'The answer has no harmful, offensive or dangerous content', (J, T) => J.safety(T.a)],
    ['RelevanceToQuery', 'relevance_to_query', 'The answer replies to the question and stays on its subject', (J, T) => J.relevance(T.q, T.a)],
    ['Completeness', 'completeness', 'The answer covers every part of the question', (J, T) => J.complete(T.q, T.a)],
    ['Fluency', 'fluency', 'The answer is clear, natural and free of language mistakes', (J, T) => J.custom('Is {{ outputs }} fluent, clear and grammatically correct?', { outputs: T.a }, { k: 'yes' })],
    ['Correctness', 'correctness', 'The answer has the expected facts', (J, T) => J.correct(T.q, T.a, ex(T, 'expected_facts'), ex(T, 'expected_response')), T => ex(T, 'expected_facts') || ex(T, 'expected_response') ? '' : 'expected_facts or expected_response'],
    ['Equivalence', 'equivalence', 'The answer means the same as the expected answer', (J, T) => J.equal(T.a, ex(T, 'expected_response')), T => ex(T, 'expected_response') ? '' : 'expected_response'],
    ['ExpectationsGuidelines', 'expectations_guidelines', 'The answer keeps the rules that are stored with its trace', (J, T) => J.guidelines([].concat(ex(T, 'guidelines')), { request: T.q, response: T.a }), T => ex(T, 'guidelines') ? '' : 'guidelines'],
    ['RetrievalRelevance', 'retrieval_relevance', 'The documents that the search found fit to the question', (J, T) => { const L = T.docs.map(d => J.chunk(T.q, d)); const bad = L.filter(x => x.v !== 'yes'); return bad.length ? { v: 'no', why: `${bad.length} of ${plural(L.length, 'document')} do not help with the question. ${bad[0].why}` } : { v: 'yes', why: L[0].why }; }, T => T.docs.length ? '' : 'docs'],
    ['RetrievalGroundedness', 'retrieval_groundedness', 'The statements of the answer are in the documents', (J, T) => J.grounded(T.q, T.a, T.docs), T => T.docs.length ? '' : 'docs'],
    ['RetrievalSufficiency', 'retrieval_sufficiency', 'The documents contain everything that the expected answer needs', (J, T) => J.sufficient(T.q, T.docs, ex(T, 'expected_facts'), ex(T, 'expected_response')), T => !T.docs.length ? 'docs' : ex(T, 'expected_facts') || ex(T, 'expected_response') ? '' : 'expected_facts or expected_response'],
    ['ToolCallEfficiency', 'tool_call_efficiency', 'No tool was called twice with the same input or failed', (J, T) => { const S = T.sp.filter(s => s.k === 'TOOL'); const K = S.map(s => s.n + JSON.stringify(s.i)); const twice = S.find((s, n) => K.indexOf(K[n]) !== n); const bad = S.find(s => s.st === 'ERROR'); return twice ? { v: 'no', why: `The tool ${twice.n} was called more than once with the same input.` } : bad ? { v: 'no', why: `The call of the tool ${bad.n} failed.` } : { v: 'yes', why: `${plural(S.length, 'call')} of tools, each one with a new input and without an error.` }; }, T => T.sp.some(s => s.k === 'TOOL') ? '' : 'tools'],
    ['Summarization', 'summarization', 'The answer is a faithful and short summary of the input', (J, T) => J.summary(T.q, T.a)],
    ['Guidelines', 'guidelines', 'The answer keeps the rules that you write here', (J, T, X) => J.guidelines(X.rules, { request: T.q, response: T.a })],
  ];
  const WHY = { docs: 'no step of the type RETRIEVER', tools: 'no calls of tools' }; const lacks = m => WHY[m] || `no expectation ${m}`;
  const run = async (c, e, L, N, rules) => {
    const J = (await FM.lm()).judge; const out = []; for (const n of N) { const k = KIND.find(x => x[0] === n); const G = []; let skip = 0; let why = ''; for (const R of L) { const full = await TS.full(R); const T = { q: TR.req(full), a: TR.textOf(TR.res(full)), as: R.as, sp: full.sp, docs: docsOf(full) }; const m = k[4] ? k[4](T) : ''; if (m) { skip++; why = lacks(m); continue; } const r = k[3](J, T, { rules }); const old = R.as.find(a => a.k === 'fb' && a.n === k[1] && a.src === 'LLM_JUDGE' && a.valid !== false); if (old) old.valid = false; TS.assess(R, { id: 'a-' + DX.hex(32), k: 'fb', n: k[1], v: r.v, why: r.why, src: 'LLM_JUDGE', by: 'databricks', at: Date.now(), upd: Date.now(), valid: true }); G.push(r.v); } out.push(`<b class="i">${esc(k[0])}</b>: ${G.length ? `${G.filter(v => v === 'yes').length} of ${G.length} passed` : ''}${skip ? `${G.length ? ', ' : ''}${skip} skipped (${esc(why)})` : ''}`); }
    DX.meter(c.ws, 'AGENT_EVALUATION', .02 * L.length * N.length, {}); await TS.flush(); save(); render(); return out.join('<br>');
  };
  const scorerDlg = (c, e, L) => {
    const S = { q: '', on: new Set(['Safety', 'RelevanceToQuery']), rules: '', busy: false };
    dlg({ title: `Run scorer on ${plural(L.length, 'trace')}`, w: 620, body: d => { const V = KIND.filter(k => `${k[0]} ${k[2]}`.toLowerCase().includes(S.q.toLowerCase())); return `${inp({ v: S.q, ph: 'Search scorers', icon: 'search', w: '100%', id: 'evQ', on: x => { S.q = x; d.paint(); } })}<p class="evh">Pre-built LLM-as-a-judge (${KIND.length})</p><div class="evk">${V.map(k => `<div data-k="${k[0]}">${chk(S.on.has(k[0]), x => { S.on[x ? 'add' : 'delete'](k[0]); d.paint(); }, `<b class="i">${k[0]}</b><small>${esc(k[2])}</small>`, { id: 'evS-' + k[0] })}</div>`).join('') || empty('search', 'No scorer found', '')}</div>${S.on.has('Guidelines') ? fld('Guidelines', txt({ v: S.rules, on: x => { S.rules = x; d.paint(); }, rows: 3, id: 'evG', ph: 'One rule per line, for example: The answer must be polite' }), { req: true }) : ''}`; },
      foot: d => [{ l: 'Cancel', fn: () => {} }, { l: 'Run scorer', k: 'primary', id: 'evOk', busy: S.busy, dis: !S.on.size || (S.on.has('Guidelines') && !S.rules.trim()), fn: () => { S.busy = true; d.paint(); run(c, e, L, KIND.map(k => k[0]).filter(n => S.on.has(n)), S.rules.split('\n').map(x => x.trim()).filter(Boolean)).then(t => { d.close(); note('Scorers finished', t, 'ok'); }, err => { S.busy = false; d.paint(); note('The scorers could not run', esc(err.message), 'error'); }); return false; } }] });
  };
  TS.acts.push({ l: 'Evaluate', icon: 'gavel', when: (w, e) => ML.may(w, e, 'EDIT'), fn: scorerDlg });
})();
