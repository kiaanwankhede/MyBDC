'use strict';
/* SAP Databricks: questions about one registered model in Genie Code: what it does, how good its versions are, what it was trained on,
   which endpoints serve it, and the lines of code that use it. All models side by side are the job of js/dbx-gc-watch.js. */
(() => {
  const GC = DX.genie; const ML = DX.ml; const SV = DX.srv; const CAT = DX.cat; const lc = s => String(s === undefined || s === null ? '' : s).toLowerCase(); const chip = n => `\`${n}\``; const cell = s => String(s).replace(/\|/g, '\\|');
  const table = (head, rows) => `| ${head.map(h => h.replace(/>$/, '')).join(' | ')} |\n| ${head.map(h => />$/.test(h) ? '---:' : '---').join(' | ')} |\n${rows.map(r => `| ${r.map(cell).join(' | ')} |`).join('\n')}`; const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); const word = (t, s) => new RegExp(`(?:^|[^\\w.])${rx(s)}(?![\\w])`).test(t);
  const num = v => typeof v !== 'number' ? '–' : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-US') : Math.abs(v) >= 1 ? String(+v.toFixed(3)) : String(+v.toPrecision(3));

  // the model of a question: named with @, written in the text, or open on the page
  const own = w => ML.models(w).filter(f => f.p[0] !== 'system' && (f.o.ver || []).length); const full = f => f.p.join('.');
  const at = A => {
    const L = own(A.w); if (!L.length) return null; const by = p => L.find(f => lc(full(f)) === lc([].concat(p).join('.'))) || null; const r = A.refs.find(x => x.k === 'model' && x.p); if (r) return by(r.p); const q = lc(A.q);
    const hit = L.find(f => word(q, lc(full(f)))) || L.find(f => word(q, lc(f.p.slice(1).join('.')))); if (hit) return hit; const short = L.filter(f => f.p[2].length > 3 && word(q, lc(f.p[2])) && (/_/.test(f.p[2]) || /\bmodel\b/.test(q))); if (short.length) return short[0];
    return A.on && A.on.k === 'model' && /\b(?:this|the|it|its)\b/.test(q) ? by(A.on.p) : null;
  };
  // what the question wants to know; '' = something else, for example to train or to deploy the model
  const topic = q => /^(?:please |now |can you |could you )*(?:train|retrain|create|build|write|deploy|serve|register|delete|drop|rename|grant|give|remove|set|change|forecast|predict|compare|check|review|monitor)\b/i.test(q) ? /^(?:please |now |can you |could you )*(?:compare|check|review)\b.*\bversions?\b/i.test(q) ? 'good' : ''
    : /\b(?:how (?:do|can|would|should) (?:i|we|you) (?:use|call|load|run|apply)|code (?:to|for)|load (?:it|the model|this model)|example of)\b/i.test(q) ? 'use'
      : /\b(?:how (?:good|accurate|exact|precise|reliable|well)|accura\w+|quality|metrics?|error|smape|rmse|mae|which version|best version|better|worse|versions?|alias(?:es)?|champion)\b/i.test(q) ? 'good'
        : /\b(?:trained (?:on|with|from)|training data|which (?:data|table)|what data|who (?:trained|made|created|registered|owns|built)|when was|where does|come from|which (?:notebook|experiment|run))\b/i.test(q) ? 'from'
          : /\b(?:endpoints?|served|serving|deployed)\b/i.test(q) ? 'ep' : /\b(?:describe|explain|what(?:'s| is| does| are| can)?|tell me|about|summari[sz]e|overview|purpose|inputs?|outputs?|signature|schema|returns?|expects?)\b/i.test(q) ? 'about' : '';
  const text = d => typeof d === 'string' ? d : new TextDecoder().decode(d); const day = t => DX.day(new Date(t).toISOString());

  const describe = async (A, f, t) => {
    const w = A.w; const m = f.o; const n = full(f); const V = [...m.ver].sort((a, b) => b.v - a.v); const names = v => Object.entries(m.al || {}).filter(([, x]) => +x === +v.v).map(([k]) => k); const main = V.find(v => names(v).includes('champion')) || V.find(v => names(v).length) || V[0]; const R = new Map(); let S = null; let mm = null;
    await A.think(`The question is about the registered model ${n}. I read its versions, the runs that made them and the signature of version ${main.v}.`);
    await A.doing('Reading the model', async () => { await A.wait(450); for (const v of V.slice(0, 6)) { const h = v.run ? await ML.run(w, v.run, 'VIEW', true).catch(() => null) : null; if (h) R.set(v, h.r); } try { mm = Yaml.parse(text(await ML.readVer(m, main, 'MLmodel'))).v || null; } catch (e) { mm = null; } S = mm ? ML.ui.sigOf(mm) : null; return { t: `Read the model ${f.p[2]}` }; });
    const met = r => Object.entries(r && r.met || {}).filter(([k, x]) => typeof x.v === 'number' && !/^system\//.test(k)); const K = [...new Set(V.flatMap(v => met(R.get(v)).map(([k]) => k)))].slice(0, 4); const eps = SV.list(w).filter(E => ((E.cfg || E.pend || {}).ents || []).some(s => lc(s.ent) === lc(n))); const go = [{ l: `Open ${f.p[2]}`, href: CAT.href('MODEL', f.p, '', w) }];
    A.m.mem = { k: 'model', p: n }; const run = R.get(main); const tbl = (main.lin && main.lin.tbl) || []; const nb = main.lin && main.lin.nb && DX.ob.get(w, main.lin.nb); const label = v => `version ${v.v}${names(v).length ? ` (${names(v).join(', ')})` : ''}`;
    const versions = () => A.say(table(['Version', 'Alias', 'Registered', ...K.map(k => k + '>')], V.slice(0, 6).map(v => { const x = Object.fromEntries(met(R.get(v))); return [String(v.v), names(v).join(', ') || '–', `${day(v.at)} by ${DX.userName(v.by)}`, ...K.map(k => x[k] ? num(x[k].v) : '–')]; })));
    const origin = () => A.say(tbl.length || nb ? `${label(main).replace(/^v/, 'V')} was trained${tbl.length ? ` on ${GC.and(tbl.slice(0, 3).map(chip))}` : ''}${nb ? ` in the notebook **${nb.n}**` : ''} on ${day(main.at)} by ${DX.userName(main.by)}.` : `${DX.userName(main.by)} registered ${label(main)} on ${day(main.at)}. The model has no lineage, so I do not know its training data. Log the data with \`mlflow.log_input\` to record it.`);
    const serving = () => A.say(eps.length ? `${GC.and(eps.slice(0, 4).map(E => `The endpoint **${E.n}**`)).replace(/ and The/g, ' and the').replace(/, The/g, ', the')} ${eps.length > 1 ? 'serve' : 'serves'} it.` : 'No endpoint serves it yet. **Serve this model** on its page creates one.');
    const code = async () => {
      const I = S ? S.i.filter(x => x.n[0] !== '-') : []; const val = x => /^(?:long|integer)$/.test(x.t) ? '3' : /^(?:double|float)$/.test(x.t) ? '1.0' : /^boolean$/.test(x.t) ? 'True' : /^(?:datetime)$/.test(x.t) ? 'pd.Timestamp("2027-01-01")' : '"text"'; const use = names(main)[0] ? `@${names(main)[0]}` : `/${main.v}`;
      await A.say(`With these lines you use ${label(main)} in a notebook:`); A.code('python', `import mlflow\nimport pandas as pd\n\nmodel = mlflow.pyfunc.load_model("models:/${n}${use}")\n${I.length ? `data = pd.DataFrame({${I.slice(0, 8).map(x => `"${x.n}": [${val(x)}]`).join(', ')}})\n` : '# "data" has to fit the input schema of the model\n'}model.predict(data)`);
    };
    const words = L => L.slice(0, 8).map(x => x.n[0] === '-' ? x.t : `${chip(x.n)} (${x.t})`); const io = S && (S.i.length || S.o.length) ? `It takes ${S.i.length ? GC.and(words(S.i)) : 'no columns'} and returns ${S.o.length ? GC.and(words(S.o)) : 'its predictions'}.` : '';
    if (t === 'use') { if (io) await A.say(io); await code(); await A.say('In SQL you reach it with `ai_query` as soon as an endpoint serves it.'); }
    else if (t === 'good') {
      await A.say(K.length ? `${main === V[0] ? 'The newest version is' : 'The version in use is'} ${label(main)}${met(run).length ? `: ${GC.and(met(run).slice(0, 4).map(([k, x]) => `${k} ${num(x.v)}`))}` : ''}.${V.length > 1 ? ` These are the last ${Math.min(6, V.length)} versions:` : ''}` : `${chip(n)} has ${V.length} ${V.length === 1 ? 'version' : 'versions'}, but their runs have no metrics. Log some with \`mlflow.log_metric\` when you train the next one.`); await versions();
    } else if (t === 'from') { await origin(); if (main.exp && DX.types.experiment) { const e = DX.ob.get(w, main.exp); if (e && main.run) go.push({ l: 'Open the run', href: DX.href(`ml/experiments/${main.exp}/runs/${main.run}`, w) }); } if (nb) go.push({ l: `Open the notebook ${nb.n}`, href: DX.ob.href(w, nb) }); }
    else if (t === 'ep') { await serving(); if (eps.length) go.push({ l: `Open ${eps[0].n}`, href: DX.href(`ml/serving/${eps[0].n}`, w) }); }
    else { await A.say(`${chip(n)}: ${(m.cmt || DX.describe(A.uc, 'MODEL', f.p, m) || 'a registered model').replace(/[.\s]+$/, '')}. ${io}`.trim()); if (K.length) await versions(); await origin(); await serving(); await code(); }
    A.push({ k: 'go', L: go }); A.sug([t !== 'good' ? 'How good are its versions?' : '', t !== 'use' ? 'How do I use this model in a notebook?' : '', t !== 'from' ? 'What was this model trained on?' : ''].filter(Boolean).map(s => s.replace(/\b(?:this model|its versions)\b/, x => x === 'this model' ? `the model ${f.p[2]}` : `the versions of ${f.p[2]}`)));
  };
  GC.can.push({ k: 'model', fit: A => { if (A.sub) return 0; const t = topic(A.q.trim()); return t && at(A) ? .972 : 0; }, run: A => describe(A, at(A), topic(A.q.trim())) });
})();
