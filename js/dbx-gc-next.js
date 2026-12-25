'use strict';
/* SAP Databricks: Genie Code, the next piece of code while somebody types (the grey text of js/dbx-gc-ghost.js). Works on texts, no DOM.
     GC.next(X)   gives the text that goes in at the cursor, or ''
   X = { w, lang ('sql' | 'python'), code, pos (place of the cursor), ses, vars (variables of the session), cells [{ id, t, lang }], id (this cell), name (of the notebook),
         hand (asked with the key), more (the last suggestion was just taken) }
   The rules read the words before the cursor and the tables behind them: the columns for a join, the groups for a total, a name for a sum, the code for a comment. */
(() => {
  const GC = DX.genie; const CD = GC.code; const { stmts, tree, chain } = GC.pyr; const { toks } = GC.pyx; const { lex, op, wd, nameAt, block, clauses, parts, closing } = GC.sqlx;
  const lc = s => String(s === undefined || s === null ? '' : s).toLowerCase(); const uniq = L => [...new Set(L)]; const rx = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); const id = n => DXNL.id(n); const snake = s => lc(s).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'value';
  const lit = s => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`; const last = L => L[L.length - 1]; const END = { k: 'op', v: ';', s: 1e9, e: 1e9 }; const plural = s => /s$/.test(s) ? s : DXNL.plural(s); const MODEL = GC.lib.MODEL;

  /* ---------- what the columns hold ---------- */
  const home = (T, c) => T.one ? T.one.find(t => t.cols.includes(c)) || T : T; const rowsOf = (T, c) => { const t = home(T, c); return c.i === undefined ? [] : (t.rows || []).map(r => r[c.i]).filter(v => v !== null && v !== undefined && v !== ''); };
  const ref = c => c.x ? c.x(c.a ? c.a + '.' : '') : (c.a ? c.a + '.' : '') + id(c.n);
  const often = (T, c, n = 1) => { const m = new Map(); rowsOf(T, c).forEach(v => m.set(v, (m.get(v) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(z => z[0]); };
  const nice = v => { const a = Math.abs(v); if (!a) return 0; const p = Math.pow(10, Math.floor(Math.log10(a))); return +(Math.sign(v) * Math.max(1, Math.floor(a / p)) * p).toPrecision(2); };
  const usual = (T, c) => { const L = rowsOf(T, c).filter(v => typeof v === 'number'); return L.length ? nice(L.reduce((a, b) => a + b, 0) / L.length) : 100; };
  const lastDay = (T, c) => { const L = rowsOf(T, c); if (!L.length) return Date.UTC(2026, 11, 1); let m = L[0]; for (const v of L) if (v > m) m = v; return c.kind === 'date' ? m * 864e5 : +m; }; const iso = ms => new Date(ms).toISOString().slice(0, 10); const month1 = (ms, d = 0) => { const x = new Date(ms); return iso(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + d, 1)); };
  const isDay = c => c.kind === 'ts' || c.kind === 'date'; const plain = T => T.cols.filter(c => !c.x);
  const cats = T => { const L = plain(T).filter(c => c.kind === 'str' && !c.id && !c.free); const A = L.filter(c => c.dist > 1 && c.dist <= 40); return A.length ? A : L.filter(c => !c.dist && /category|type|status|product|country|region|city|department|currency|name|class|group/i.test(c.n)); };
  const meas = T => T.meas || plain(T).find(c => c.kind === 'num' && !c.id) || null; const nums = T => plain(T).filter(c => c.kind === 'num' && !c.id); const day = T => T.date || plain(T).find(isDay) || null;
  const long = (T, c) => { const L = rowsOf(T, c).slice(0, 60); return L.length ? L.reduce((a, v) => a + String(v).length, 0) / L.length : 0; };
  const prose = T => { const L = plain(T).filter(c => c.kind === 'str' && !c.id); const B = L.map(c => ({ c, l: long(T, c) })).sort((a, b) => b.l - a.l)[0]; return B && B.l >= 25 ? B.c : L.find(c => /text|review|comment|description|feedback|message|body|note|subject|question/i.test(c.n)) || L[0] || null; };
  const words = c => c.w && c.w.length ? c.w : snake(c.n).split('_'); const dayName = c => { const L = words(c).filter(w => !/^(date|time|datetime|timestamp|day|at|on)$/.test(w)); return snake([...L, 'date'].join(' ')); };
  const ents = T => { const e = (T.one ? T.one[0] : T).ent || []; return e.length ? snake(plural(last(e))) : 'total_rows'; };

  /* ---------- the tables that are near ---------- */
  const tabs = X => X.TB || (X.TB = new Map(DX.types.table.list(X.w).map(x => [lc(x.id), x]))); const full = (X, p) => { const C = X.ses ? X.ses.C : {}; const P = p.length === 3 ? p : p.length === 2 ? [C.cat, ...p] : [C.cat, C.sch, ...p]; return P.length === 3 && P.every(Boolean) ? P : null; }; const quoted = n => String(n).split('.').map(id).join('.');
  const NAMES = /\b(?:from|join|table|into|update|describe|detail|history)\s+((?:`[^`]+`|[\w-]+)(?:\.(?:`[^`]+`|[\w-]+)){0,2})|\btable\(\s*["']([\w.`-]+)["']/gi;
  // all tables that the notebook or the query names: the nearest first, then the ones of the last queries of this user
  const near = X => {
    if (X.NE) return X.NE; const out = []; const add = t => { const f = full(X, String(t).replace(/`/g, '').split('.')); const k = f && tabs(X).get(lc(f.join('.'))); if (k && !out.includes(k.id)) out.push(k.id); }; const scan = t => [...String(t || '').matchAll(NAMES)].map(m => m[1] || m[2]).reverse(); const L = X.cells || []; const i = L.findIndex(c => c.id === X.id);
    scan(X.code).forEach(add); (i < 0 ? L : L.slice(0, i)).slice().reverse().forEach(c => scan(c.t).forEach(add)); if (i >= 0) L.slice(i + 1).forEach(c => scan(c.t).forEach(add)); const me = DX.me(X.w); DX.hist(X.w).slice(0, 60).filter(h => h.by === me).forEach(h => (h.reads || []).forEach(add)); return X.NE = out;
  };
  // the table that the workspace works with, or a sample for somebody who has not used any table yet
  const main = X => near(X)[0] || (tabs(X).get('samples.nyctaxi.trips') || {}).id || '';
  // the table that has these columns
  const having = (X, names) => { const L = near(X); if (!names.length) return main(X); const at = x => { const i = L.indexOf(x.id); return i < 0 ? 1e6 : i; }; const R = [...tabs(X).values()].map(x => { const C = new Set((x.cols || []).map(lc)); return { x, s: names.filter(n => C.has(n)).length }; }).filter(z => z.s && z.s >= names.length * .6).sort((a, b) => b.s - a.s || at(a.x) - at(b.x) || (b.x.pop || 0) - (a.x.pop || 0)); return R.length ? R[0].x.id : ''; };
  const tab = async (X, n) => { if (!n) return null; try { return await DX.nl.desc(X.w, n.split('.')); } catch (e) { return null; } };

  /* ---------- the code for a request in words ---------- */
  const write = async (X, q, lang, code = '') => { if (q.split(/\s+/).length < 2) return null; const w = X.w; const A = { w, q, race: p => p, refs: [], tabs: [], files: [], texts: [], on: null, uc: DX.uc(w), me: DX.me(w), LM: DXLM, c: { made: [] }, m: { parts: [] } }; try { const r = await CD.write({ ...X, A, q, raw: q, lang, code, refs: [] }); return r && r.code && r.lang === lang ? r : null; } catch (e) { return null; } };
  const said = L => L.map(l => l.replace(/^\s*(?:--+|#+)\s?/, '').replace(/^(?:TODO|NOTE|STEP \d+)\s*[:.-]?\s*/i, '').replace(/^\d+[.)]\s*/, '').replace(/[=*_#-]{3,}/g, ' ').trim()).filter(Boolean).join(' ').trim(); const spoken = n => String(n).split('.').pop().replace(/`/g, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/\b(?:df|sdf|pdf|tbl|table|view|v|vw|temp|tmp|cte|gold|silver|bronze|final|result|results)\b/gi, ' ').replace(/\s+/g, ' ').trim();

  /* ==================== SQL ==================== */
  const JOINS = /^(JOIN|INNER|LEFT|RIGHT|FULL|CROSS|OUTER|SEMI|ANTI|NATURAL|LATERAL)$/; const NOALIAS = /^(JOIN|INNER|LEFT|RIGHT|FULL|CROSS|OUTER|SEMI|ANTI|NATURAL|LATERAL|ON|USING|TABLESAMPLE|PIVOT|UNPIVOT|GROUP|ORDER|WHERE|HAVING|LIMIT|VERSION|TIMESTAMP|WINDOW|QUALIFY|UNION|EXCEPT|INTERSECT|AS)$/;
  // the tables of a FROM clause: [{ p (name), al (alias), sub, fn, jn (kind of join), on, s, ne (end of the name), e }]
  const entries = (T, i, j) => {
    const L = []; let k = i; let jn = '';
    while (k < j) {
      const w = wd(T[k]); if (op(T[k], ',')) { k++; continue; } if (JOINS.test(w)) { jn = `${jn} ${w}`.trim(); k++; continue; }
      if (w === 'ON') { let d = 0; const a = k; k++; while (k < j && (d || !(JOINS.test(wd(T[k])) && !op(T[k + 1], '(') || op(T[k], ',')))) { if (op(T[k], '(')) d++; else if (op(T[k], ')')) d--; k++; } if (L.length) { const z = last(L); z.on = k > a + 1; z.e = T[k - 1].e; } continue; }
      if (w === 'USING') { const z = op(T[k + 1], '(') ? closing(T, k + 1) : -1; if (L.length) { last(L).on = true; if (z > 0) last(L).e = T[z].e; } if (z < 0) break; k = z + 1; continue; }
      if (NOALIAS.test(w)) { k++; continue; } let x;
      if (op(T[k], '(')) { const z = closing(T, k); if (z < 0) break; x = { sub: true, p: [], s: T[k].s, e: T[z].e }; k = z + 1; } else { const nm = nameAt(T, k); if (!nm) { k++; continue; } x = { p: nm.p, s: nm.s, e: nm.e }; k = nm.j + 1; if (op(T[k], '(')) { x.fn = true; const z = closing(T, k); if (z < 0) { L.push(x); break; } x.e = T[z].e; k = z + 1; } }
      x.ne = x.e; x.jn = jn; jn = ''; if (k < j && wd(T[k]) === 'AS') { x.as = true; k++; } if (k < j && T[k] && T[k].k === 'id' && !NOALIAS.test(wd(T[k]))) { x.al = T[k].v; x.e = T[k].e; k++; } L.push(x);
    }
    L.jn = jn; return L;
  };
  const qual = x => id(x.al || last(x.p) || 't'); const NOCOL = /^(DISTINCT|ALL|AS|CASE|WHEN|THEN|ELSE|END|AND|OR|NOT|NULL|TRUE|FALSE|IS|IN|LIKE|ILIKE|BETWEEN|INTERVAL|DATE|TIMESTAMP|OVER|PARTITION|BY|ORDER|ASC|DESC|DAY|DAYS|MONTH|MONTHS|YEAR|YEARS|HOUR|HOURS|SELECT|STRING|INT|DOUBLE|DECIMAL|BIGINT|ARRAY|EXCEPT|FILTER|WHERE|ROWS|RANGE|UNBOUNDED|PRECEDING|FOLLOWING|CURRENT|ROW|NULLS|FIRST|LAST)$/;
  const colsIn = (T, i, j) => { const L = []; for (let k = i; k < j; k++) { const x = T[k]; if (x.k !== 'id' || op(T[k + 1], '(') || op(T[k + 1], '.') || wd(T[k - 1]) === 'AS' || !x.quoted && NOCOL.test(x.u)) continue; L.push(lc(x.v)); } return uniq(L); };
  const agg = f => /^(count|sum|avg|mean|min|max|median|stddev|stddev_samp|stddev_pop|variance|var_samp|percentile|percentile_approx|approx_percentile|collect_list|collect_set|array_agg|any_value|first|last|mode|count_if|approx_count_distinct)$/i.test(f);

  // a name for a value: SUM(totalPrice) → total_price
  const nameFor = (x, T) => {
    const t = x.trim(); let m; const own = s => { const n = s.trim().replace(/`/g, '').split('.').pop(); const c = T && plain(T).find(y => lc(y.n) === lc(n)); return c ? snake(words(c).join('_')) : snake(n.replace(/([a-z])([A-Z])/g, '$1_$2')); }; const one = s => /^[\w.`]+$/.test(s.trim());
    if (/^count\s*\(\s*(?:\*|1)\s*\)$/i.test(t)) return T ? ents(T) : 'total_rows'; if ((m = /^count\s*\(\s*distinct\s+([\w.`]+)\s*\)$/i.exec(t))) return plural(own(m[1]).replace(/_(?:id|key|number|code)$/, '')); if ((m = /^(?:round|coalesce|nvl|ifnull|cast)\s*\((.+?),?[^,()]*\)$/i.exec(t)) && /^cast/i.test(t) === false && /\(/.test(m[1])) { const z = nameFor(m[1], T); if (z) return z; }
    if ((m = /^cast\s*\(\s*([\w.`]+)\s+as\s+date\s*\)$/i.exec(t)) || (m = /^(?:date|to_date)\s*\(\s*([\w.`]+)\s*(?:,[^)]*)?\)$/i.exec(t))) { const c = T && plain(T).find(y => lc(y.n) === lc(m[1].replace(/`/g, '').split('.').pop())); return c ? dayName(c) : `${own(m[1]).replace(/_?(?:date_?time|timestamp|time|date)$/, '')}_date`.replace(/^_/, 'order_'); }
    if ((m = /^date_trunc\s*\(\s*'(\w+)'/i.exec(t))) return lc(m[1]); if ((m = /^date_format\s*\([^,]+,\s*'([^']+)'/i.exec(t))) return /d/.test(m[1]) ? 'day' : /M/.test(m[1]) ? 'month' : /H/.test(m[1]) ? 'hour' : 'period'; if ((m = /^(year|month|quarter|hour|minute|weekofyear|dayofweek|weekday|dayofmonth|dayname|monthname)\s*\(/i.exec(t)) && !/[-+*/]\s*\w/.test(t)) return { weekofyear: 'week', dayofweek: 'weekday', dayofmonth: 'day', dayname: 'weekday', monthname: 'month' }[lc(m[1])] || lc(m[1]);
    if ((m = /^ai_(\w+)\s*\(/i.exec(t))) return { query: 'answer', classify: 'category', summarize: 'summary', translate: 'translation', analyze_sentiment: 'sentiment', extract: 'fields', mask: 'masked_text', fix_grammar: 'corrected_text', gen: 'text', similarity: 'similarity' }[lc(m[1])] || lc(m[1]);
    if (/\bover\s*\(/i.test(t)) { m = /^(\w+)\s*\(\s*([\w.`]*)/.exec(t) || []; const f = lc(m[1]); return /^(rank|dense_rank)$/.test(f) ? 'rank' : f === 'row_number' ? 'row_number' : /^(lag|lead)$/.test(f) ? `${f === 'lag' ? 'previous' : 'next'}_${own(m[2])}` : f === 'sum' ? `running_${own(m[2]).replace(/^(?!total)/, 'total_')}` : f === 'avg' ? `moving_avg_${own(m[2])}` : f === 'count' ? 'running_count' : f || 'value'; }
    if ((m = /^(\w+)\s*\(\s*([\w.`]+)\s*(?:,[^()]*)?\)$/i.exec(t)) && one(m[2])) { const c = own(m[2]); const f = lc(m[1]); if (f === 'sum') return /^total_/.test(c) ? c : `total_${c}`; if (/^(avg|mean)$/.test(f)) return `avg_${c}`; if (/^(min|max|median|stddev|variance|mode)$/.test(f)) return `${f}_${c}`; if (/^(upper|lower|trim|initcap|coalesce|nvl|ifnull|round|abs|first|last|any_value|cast)$/.test(f)) return c; if (/^(length|char_length)$/.test(f)) return `${c}_length`; if (f === 'count') return plural(c.replace(/_(?:id|key|number|code)$/, '')); if (f === 'collect_set' || f === 'collect_list' || f === 'array_agg') return plural(c); return c; }
    if (/^case\b[\s\S]*\bend$/i.test(t)) return 'category'; if (/^concat(?:_ws)?\s*\(/i.test(t)) return /first.*last|last.*first/i.test(t) ? 'full_name' : 'label'; if (/^[\w.`]+\s*\*\s*[\w.`]+$/.test(t)) return 'amount'; if (/^timestampdiff|^datediff|^date_diff/i.test(t)) { m = /\(\s*(\w+)\s*,/.exec(t); return m && /^(second|minute|hour|day|week|month|year)$/i.test(m[1]) ? lc(m[1]) + 's' : 'days'; } if (/[)\w]\s*\/\s*[(\w]/.test(t)) return 'ratio'; return '';
  };
  // the next condition that nobody has written yet
  const condition = (T, used) => {
    const has = c => used.has(lc(c.n)); const d = day(T); if (d && !has(d)) return `${ref(d)} >= '${month1(lastDay(T, d))}'`; const c = cats(T).find(x => !has(x)); if (c) { const v = often(T, c)[0]; if (v !== undefined) return `${ref(c)} = ${lit(v)}`; } const m = [meas(T), ...nums(T)].find(x => x && !has(x)); return m ? `${ref(m)} > ${usual(T, m)}` : '';
  };
  // the value behind a comparison: product = 'Golden Gate Ginger'
  const valueFor = (T, c, o) => { const O = o.toUpperCase(); if (O === 'IS') return 'NOT NULL'; if (isDay(c)) { const m = lastDay(T, c); return O === 'BETWEEN' ? `'${month1(m)}' AND '${iso(m)}'` : /^(<|<=)$/.test(O) ? `'${month1(m, 1)}'` : O === '=' ? `'${iso(m)}'` : `'${month1(m)}'`; } const V = often(T, c, 3); if (c.kind === 'str') { if (/LIKE/.test(O)) { const w = V.length ? String(V[0]).split(/\W+/).sort((a, b) => b.length - a.length)[0] : ''; return w ? lit(`%${w}%`) : ''; } return V.length ? lit(V[0]) : ''; } if (c.kind === 'bool') return 'true'; const u = c.id || /^(=|<>|!=)$/.test(O) ? V[0] : usual(T, c); if (u === undefined) return ''; return O === 'BETWEEN' ? `${u} AND ${nice(u * 3)}` : String(u); };

  // what goes into the brackets of a function. k = number of the argument, dist = behind DISTINCT
  const argsFor = async (X, f, k, T, dist) => {
    const m = T && meas(T); const d = T && day(T); const c = T && cats(T)[0]; const M = m && ref(m); const DD = d && ref(d); const s = T && prose(T); const P = s && ref(s); const key = T && (plain(T).find(x => x.id && !/^(transaction|line|row)/.test(words(x)[0])) || plain(T).find(x => x.id) || c);
    if (f === 'count') return dist ? key ? `${ref(key)})` : '' : k ? '' : '*)'; if (/^(sum|avg|mean|median|stddev|variance|percentile|percentile_approx|abs)$/.test(f)) return k ? /^percentile/.test(f) ? '0.5)' : '' : M ? /^percentile/.test(f) ? `${M}, 0.5)` : `${M})` : ''; if (/^(min|max)$/.test(f)) return k ? '' : M || DD ? `${M || DD})` : ''; if (f === 'count_if') return m ? `${M} > ${usual(T, m)})` : '';
    if (f === 'round') return k ? '2)' : M ? `AVG(${M}), 2)` : ''; if (/^(year|month|day|quarter|hour|minute|dayofweek|weekday|weekofyear|dayofmonth|last_day|date|to_date|dayname|monthname|unix_timestamp)$/.test(f)) return k || !d ? '' : `${DD})`; if (f === 'date_trunc') return !d ? '' : k ? `${DD})` : `'month', ${DD})`; if (f === 'date_format') return !d ? '' : k ? "'yyyy-MM')" : `${DD}, 'yyyy-MM')`;
    if (/^(date_add|date_sub|dateadd)$/.test(f)) return k ? '7)' : 'current_date(), 7)'; if (f === 'add_months') return k ? '-1)' : 'current_date(), -1)'; if (/^(datediff|date_diff)$/.test(f)) return k || !d ? d ? `${DD})` : '' : `current_date(), ${DD})`; if (f === 'timestampdiff') { const L = T ? plain(T).filter(x => x.kind === 'ts') : []; return L.length > 1 && !k ? `MINUTE, ${ref(L[0])}, ${ref(L[1])})` : ''; }
    if (/^(upper|lower|trim|initcap|length|char_length|reverse|md5|sha2)$/.test(f)) return k ? f === 'sha2' ? '256)' : '' : c || s ? `${c ? ref(c) : P}${f === 'sha2' ? ', 256' : ''})` : ''; if (/^(coalesce|nvl|ifnull)$/.test(f)) return k ? '0)' : M ? `${M}, 0)` : ''; if (f === 'cast' || f === 'try_cast') return k ? '' : d ? `${DD} AS DATE)` : M ? `${M} AS DECIMAL(18, 2))` : ''; if (/^(collect_list|collect_set|array_agg|any_value|first|last|mode|approx_count_distinct)$/.test(f)) return k || !(c || key) ? '' : `${ref(f === 'approx_count_distinct' ? key : c || key)})`;
    if (f === 'concat' && T) { const a = plain(T).find(x => /first_?name/i.test(x.n)); const b = plain(T).find(x => /last_?name/i.test(x.n)); return a && b && !k ? `${ref(a)}, ' ', ${ref(b)})` : ''; } if (/^(lag|lead)$/.test(f)) return k ? '1)' : M ? `${M}, 1)` : '';
    if (/^ai_/.test(f)) { const g = f.slice(3); const more = { classify: "ARRAY('positive', 'neutral', 'negative'))", extract: "ARRAY('person', 'location', 'organization'))", mask: "ARRAY('person', 'email', 'phone'))", translate: "'en')", summarize: '30)', similarity: "'late delivery')" }[g]; if (g === 'query') { const ask = P ? `CONCAT('Summarize in one sentence: ', ${P}))` : "'What is a data product?')"; return k === 0 ? `'${MODEL}', ${ask}` : k === 1 ? ask : ''; } if (g === 'forecast') { const n = near(X)[0]; const t = T || await tab(X, n); const y = t && day(t); const v = t && meas(t); return k || !y || !v ? '' : `TABLE(SELECT DATE(${ref(y)}) AS ds, SUM(${ref(v)}) AS total FROM ${quoted(t.p.join('.'))} GROUP BY ds), horizon => '${iso(lastDay(t, y) + 14 * 864e5)}', time_col => 'ds', value_col => 'total')`; } if (!P) return ''; return k ? more || '' : `${P}${more ? `, ${more}` : ')'}`; }
    if (f === 'vector_search') { const x = [...tabs(X).values()].find(z => { const t = X.ses && X.ses.C.uc.get('TABLE', z.id.split('.')); return t && t.vs; }); return x && !k ? `index => '${x.id}', query_text => 'Which expenses need an approval?', num_results => 3)` : ''; } if (f === 'read_files') { const L = files(X, /\.(?:csv|json|parquet)$/i); return L.length && !k ? `'${L[0]}', format => '${/(\w+)$/.exec(L[0])[1].toLowerCase()}'${/csv$/i.test(L[0]) ? ', header => true' : ''})` : ''; } return '';
  };
  // files in the volumes that this user can read
  const files = (X, re) => { const u = DX.uc(X.w); return DX.types.volume.list(X.w).flatMap(v => { const root = `/Volumes/${v.id.split('.').join('/')}`; try { return Object.keys(u.files.loc(root, null, 'READ VOLUME').v.files).filter(f => re.test(f)).map(f => `${root}/${f}`); } catch (e) { return []; } }); };

  const KW = new Set('select from where group by order having limit join on as and or desc asc count sum avg min max median round date date_trunc date_format case when then else end over partition between in like is not null array concat cast current_date distinct using left inner table tables decimal minute values into rank'.split(' ')); const small = t => t.replace(/'(?:[^'\\]|\\.)*'|`[^`]*`|\b[A-Z][A-Z_]*\b/g, z => /^['`]/.test(z) || !KW.has(lc(z)) ? z : lc(z)); const isLow = t => /\b(?:select|from|join|with|where|create)\b/.test(t) && !/\b(?:SELECT|FROM|JOIN|WITH|WHERE|CREATE)\b/.test(t);
  // is the cursor behind "--"?
  const inNote = (l, mark) => { for (let i = l.indexOf(mark); i >= 0; i = l.indexOf(mark, i + 1)) if (mark === '--' ? lex(l.slice(0, i)) : !openQuote(l.slice(0, i))) return true; return false; };

  /* all = the text with the statement, p = place of the cursor, o.line = everything stays on one line */
  const sqlNext = async (X, all, p, o = {}) => {
    const b0 = all.slice(0, p); const T0 = lex(b0); if (!T0 || inNote(b0.slice(b0.lastIndexOf('\n') + 1), '--')) return ''; let a = 0; T0.forEach(x => { if (op(x, ';')) a = x.e; }); const B0 = b0.slice(a); const R0 = lex(all.slice(p)); let aft = ''; if (R0) { const z = R0.find(x => op(x, ';')); aft = all.slice(p, z ? p + z.s : undefined); }
    const TB = lex(B0); if (!TB.length) { const m = /((?:(?:^|\n)[ \t]*--[^\n]*)+)\n[ \t]*$/.exec(B0); if (aft.trim()) return ''; if (m) { const r = await write(X, said(m[1].trim().split('\n')), 'sql'); return r ? r.code.replace(/;\s*$/, '') : ''; } if (!X.hand) return ''; const n = main(X); return n ? `SELECT *\nFROM ${quoted(n)}\nLIMIT 10` : ''; }
    const low = isLow(B0); const show = s => low ? small(s) : s; const typed = /[A-Za-z_]\w*$/.exec(B0);
    if (typed) { const s = show(await core(X, B0.slice(0, typed.index), aft, o)); if (s && lc(s).startsWith(lc(typed[0])) && s.length > typed[0].length) return s.slice(typed[0].length); if (!X.hand && !X.more) return ''; }
    if (/\s$|[(]$/.test(B0)) return show(await core(X, B0, aft, o)); const s = show(await core(X, `${B0} `, aft, o)); if (!s) return ''; return /[,=<>]$/.test(B0) || X.hand || X.more ? /^\n/.test(s) ? s : ` ${s}` : '';
  };

  // B = the statement up to the cursor, it ends with a space, a new line or an open bracket
  const core = async (X, B, aft, o) => {
    const T = lex(B); if (!T || !T.length) return ''; const n = T.length; const u = wd(last(T)); const NL = /\n[ \t]*$/.test(B); const block1 = !o.line && (NL || /\n/.test(B.trim())); const SEP = block1 ? '\n' : ' '; const first = !NL && block1 ? '\n' : ''; const rest = aft.trim();
    const own = await statement(X, B, T, NL, rest, o); if (own !== null) return own;
    const [a0] = block([...T, END], n); const C = clauses(T, a0, n); if (!C.length) return ''; const c = last(C); const all = B + aft; const TF = lex(all) || T; const [fa, fb] = block(TF, n - 1); const CF = clauses(TF, fa, fb); const F = CF.find(x => x.k === 'FROM'); const G = CF.find(x => x.k === 'GROUP'); const behind = k => CF.some(x => x.k === k && x.i >= n);
    // the tables of the query. In an unfinished FROM clause only the part before the cursor counts
    const E = F ? entries(TF, F.i + 1, c.k === 'FROM' && !behind('FROM') ? n : F.j) : []; const cte = wd(TF[0]) === 'WITH' && fa === 0 && CF.length ? all.slice(TF[0].s, TF[CF[0].i].s) : ''; const memo = new Map(); const table = (t, key = t) => { if (!memo.has(key)) memo.set(key, CD.srcOf(X, `${cte}SELECT * FROM ${t}`).catch(() => null)); return memo.get(key); }; const solo = x => table(all.slice(x.s, x.ne));
    const src = async (L = E) => { L = L.filter((x, i) => !i || x.on || /CROSS|NATURAL/.test(x.jn) || !x.jn); return L.length ? table(all.slice(L[0].s, last(L).e)) : null; };
    const items = CD.items({ t: all, T: TF, a: fa, b: fb, C: CF }).filter(i => i.t.trim()); const sel = CF.find(x => x.k === 'SELECT'); const total = items.some(i => i.agg); const star = items.some(i => i.star); const keys = star ? [] : items.filter(i => !i.agg && !i.over && !/^(?:'[^']*'|[\d.]+)$/.test(i.x)).map(i => i.as ? id(i.as) : i.x);
    // the columns while there is no FROM yet: of the table that the notebook works with
    const guess = async () => { const L = sel ? colsIn(TF, sel.i + 1, Math.min(sel.j, n)) : []; return tab(X, having(X, L)); }; const cols = async () => F ? src() : guess();
    const groups = () => total && keys.length ? `GROUP BY ${keys.join(', ')}` : '';
    const order = T1 => { const g = items.find(i => i.agg); const time = items.find(i => !i.agg && !i.over && /date|month|day|week|year|quarter|hour|time|period/i.test(i.name || i.x)); if (g) return time ? time.name ? id(time.name) : time.x : `${g.name ? id(g.name) : g.x} DESC`; const has = c1 => star || items.some(i => lc(i.name) === lc(c1.n)); const d = T1 && day(T1); if (d && has(d)) return `${ref(d)} DESC`; const m = T1 && meas(T1); if (m && has(m)) return `${ref(m)} DESC`; const f = items.find(i => i.name && !i.star); return f ? id(f.name) : T1 ? ref(plain(T1)[0]) : ''; };
    const onFor = async k => { const x = E[k]; const TBx = await solo(x); if (!TBx) return ''; for (const y of E.slice(0, k)) { const TA = await solo(y); if (!TA) continue; let J = DXNL.joinOn(TA, TBx); if (!J) { const r = DXNL.joinOn(TBx, TA); if (r) J = { on: r.on.map(([g, h]) => [h, g]), con: [] }; } if (J) return [...J.on.map(([g, h]) => `${qual(y)}.${id(g.n)} = ${qual(x)}.${id(h.n)}`), ...J.con.map(([h, v]) => `${qual(x)}.${id(h.n)} ${v}`)].join(' AND '); } return ''; };
    const tail = t => `FROM ${quoted(t.p.join('.'))}${groups() ? SEP + groups() : ''}`; const more = (L, s) => L.filter(Boolean).join(s);

    /* in the brackets of a function */
    const st = []; for (let i = c.i; i < n; i++) { if (op(T[i], '(') || op(T[i], '[')) st.push(i); else if (op(T[i], ')') || op(T[i], ']')) st.pop(); } const open = st.length ? last(st) : -1;
    if (open > 0) {
      const f = T[open - 1]; const F1 = wd(f); const P = parts(T, open + 1, n); const k = P.length - (op(last(T), ',') || op(last(T), '(') ? 0 : 1); const free = op(last(T), '(') || op(last(T), ',');
      if (F1 === 'OVER' || F1 === 'PARTITION') { const S = await cols(); if (!S) return ''; const cat = cats(S)[0]; const m = meas(S); const by = u === 'BY' ? wd(T[n - 2]) : ''; const od = m ? `${ref(m)} DESC` : day(S) ? ref(day(S)) : ''; if (op(last(T), '(')) return od ? `${cat ? `PARTITION BY ${ref(cat)} ` : ''}ORDER BY ${od})` : ''; if (u === 'PARTITION') return cat ? `BY ${ref(cat)} ORDER BY ${od})` : ''; if (by === 'PARTITION') return cat ? `${ref(cat)} ORDER BY ${od})` : ''; if (u === 'ORDER') return od ? `BY ${od})` : ''; if (by === 'ORDER') return od ? `${od})` : ''; return /\bORDER\b/i.test(B.slice(T[open].e)) ? '' : od ? `ORDER BY ${od})` : ''; }
      if (F1 === 'IN') { if (!op(last(T), '(')) return ''; const nm = T[open - (wd(T[open - 2]) === 'NOT' ? 3 : 2)]; const S = await cols(); const col = S && nm && plain(S).find(x => lc(x.n) === lc(nm.v)); const V = col ? often(S, col, 3) : []; return V.length ? `${V.map(v => typeof v === 'number' ? isDay(col) ? `'${iso(col.kind === 'date' ? v * 864e5 : v)}'` : v : lit(v)).join(', ')})` : ''; }
      if (F1 === 'USING') { const e = last(E); const A = E.length > 1 && await solo(E[E.length - 2]); const D = e && await solo(e); const J = A && D && DXNL.joinOn(A, D); const L = J ? J.on.filter(([g, h]) => lc(g.n) === lc(h.n)) : []; return L.length ? `${L.map(([g]) => id(g.n)).join(', ')})` : ''; }
      if (f.k !== 'id' || NOCOL.test(F1) && F1 !== 'DATE') return ''; const dist = u === 'DISTINCT'; if (!free && !dist) return ''; const S = await cols(); let r = await argsFor(X, lc(f.v), k, S, dist); if (!r) return '';
      // a complete value of the select list gets a name
      const top = st.length === 1 && c.k === 'SELECT' && (() => { const q = T[open - 2]; return q && (wd(q) === 'SELECT' || wd(q) === 'DISTINCT' || op(q, ',')); })(); if (top && !/^\s*\)/.test(aft)) { const nm = nameFor(`${f.v}(${T.slice(open + 1).length ? B.slice(T[open + 1].s) : ''}${r}`, S); if (nm) r += ` AS ${id(nm)}`; } return r;
    }

    /* behind a word that needs something */
    const by = u === 'BY' ? wd(T[n - 2]) : ''; const usedIn = () => new Set(colsIn(TF, c.i + 1, Math.min(c.j, n)));
    if (c.k === 'SELECT') {
      const none = u === 'SELECT' || u === 'DISTINCT';
      if (none || op(last(T), ',')) {
        const S = await cols(); if (!S) return ''; const seen = new Set(colsIn(TF, sel.i + 1, n)); const kb = G ? CD.items({ t: all, T: TF, a: fa, b: fb, C: [{ k: 'SELECT', i: G.i + 1, j: G.j }] }).map(i => i.t) : []; const m = meas(S); const free = (sel.i + 1 <= n ? items.filter(i => i.s < B.length) : []);
        if (u === 'DISTINCT') { const z = cats(S)[0] || plain(S)[0]; return more([ref(z), F ? '' : `FROM ${quoted(S.p.join('.'))}`], SEP); }
        if (none && !F) return `*${SEP}FROM ${quoted(S.p.join('.'))}${SEP}LIMIT 10`; if (none && kb.length) return `${kb.join(', ')}, ${m ? `SUM(${ref(m)}) AS ${nameFor(`SUM(${m.n})`, S)}` : `COUNT(*) AS ${ents(S)}`}`; if (none) return plain(S).filter(x => !x.free).slice(0, 4).map(ref).join(', ');
        const cnt = free.some(i => /^count\s*\(/i.test(i.x)); const sum = free.some(i => /^(?:sum|avg|round)\s*\(/i.test(i.x)); const group = free.some(i => i.agg) || kb.length || !F && free.length && free.every(i => !i.agg && (cats(S).some(x => lc(x.n) === lc(i.name)) || /\(/.test(i.x)));
        if (group) { const x = m && !sum ? `SUM(${ref(m)}) AS ${nameFor(`SUM(${m.n})`, S)}` : !cnt ? `COUNT(*) AS ${ents(S)}` : m ? `ROUND(AVG(${ref(m)}), 2) AS ${nameFor(`AVG(${m.n})`, S)}` : ''; if (!x) return ''; const kk = keys.length ? `${SEP}GROUP BY ${keys.join(', ')}` : ''; return F ? x : `${x}${SEP}FROM ${quoted(S.p.join('.'))}${kk}`; }
        const nx = plain(S).filter(x => !x.free && !seen.has(lc(x.n))); return nx.length ? nx.slice(0, 2).map(ref).join(', ') : '';
      }
      if (u === 'AS') { const i = [...items].reverse().find(x => x.s < B.length); if (!i) return ''; const x = all.slice(i.s, last(T).s).trim(); return nameFor(x, await cols()); }
      if (u === 'CASE') { const S = await cols(); const m = S && meas(S); if (!m) return ''; const v = usual(S, m); return `WHEN ${ref(m)} > ${v} THEN 'high' ELSE 'low' END AS ${snake(words(m).join('_'))}_level`; }
      if (/^(WHEN|THEN|ELSE|AND|OR|NOT)$/.test(u) || /^[-+*/%=<>|]/.test(last(T).v) && !op(last(T), '*')) return '';
      if (op(last(T), '*') && !(wd(T[n - 2]) === 'SELECT' || op(T[n - 2], ',') || op(T[n - 2], '.') || wd(T[n - 2]) === 'DISTINCT')) return '';
      // the list is complete. A total without a name gets one
      const it = [...items].reverse().find(x => x.s < B.length); const nm = !NL && it && !it.as && !it.star && /\)$|\bEND$/i.test(it.x) ? nameFor(it.x, await cols()) : ''; if (F) return nm ? `AS ${id(nm)}` : ''; if (rest) return ''; if (nm) it.as = nm; const S = await guess(); if (!S) return nm ? `AS ${id(nm)}` : ''; if (star && !total) return `${first}FROM ${quoted(S.p.join('.'))}${SEP}LIMIT 10`; return `${nm ? `AS ${id(nm)}` : ''}${nm ? SEP : first}${tail(S)}`;
    }
    if (c.k === 'FROM') {
      const e = last(E);
      if (u === 'FROM') { const L = sel ? colsIn(TF, sel.i + 1, sel.j) : []; const t = having(X, L); if (!t) return ''; const S = await tab(X, t); if (!S || rest) return quoted(t); return `${quoted(t)}${groups() ? (block1 || /\n/.test(B) ? '\n' : ' ') + groups() : star && !total ? `${SEP}LIMIT 10` : ''}`; }
      if (u === 'JOIN' && E.length) return partner(X, E, solo, e);
      if (u === 'ON' && E.length > 1) return onFor(E.length - 1); if (u === 'AS' && e) return alias(E, e);
      if (/^(INNER|LEFT|RIGHT|FULL|CROSS|OUTER|SEMI|ANTI)$/.test(u) && E.length) { const s = await partner(X, E, solo, e); return s ? `${/^(LEFT|RIGHT|FULL)$/.test(u) ? '' : ''}JOIN ${s}` : ''; }
      if (/^(GROUP|ORDER)$/.test(u)) { if (u === 'GROUP') { const g = groups(); return g ? g.slice(6) : ''; } const g = order(await src()); return g ? `BY ${g}` : ''; }
      if (/^(AND|OR|USING|TABLESAMPLE|VERSION|TIMESTAMP|OF|NATURAL|LATERAL)$/.test(u) || !e || op(last(T), ',')) return ''; if (/^(=|<|>|<=|>=|<>|!=)$/.test(last(T).v)) { const J = await onFor(E.length - 1); const m = /^(\S+) = (\S+)$/.exec(J); const lf = B.slice(last(T).s - 60 > 0 ? last(T).s - 60 : 0, last(T).s).trim().split(/\s+/).pop(); return m ? lc(lf) === lc(m[1]) ? m[2] : lc(lf) === lc(m[2]) ? m[1] : '' : ''; }
      if (e.jn && !e.on && !/CROSS|NATURAL/.test(e.jn)) { const J = await onFor(E.length - 1); return J ? `ON ${J}` : ''; } if (rest) return '';
      const g = groups(); if (g && !G) return first + g; if (total) return ''; if (star) return `${first}LIMIT 10`; const S = await src(); const w = S && condition(S, new Set()); return w ? `${first}WHERE ${w}` : '';
    }
    if (c.k === 'WHERE' || c.k === 'HAVING' || c.k === 'QUALIFY') {
      const S = await src(); if (!S) return ''; const op1 = last(T).k === 'op' && /^(=|<|>|<=|>=|<>|!=)$/.test(last(T).v) ? last(T).v : /^(LIKE|ILIKE|BETWEEN|IS)$/.test(u) ? u : ''; const need = u === c.k || /^(AND|OR|NOT)$/.test(u);
      if (c.k === 'HAVING') { const g = items.find(i => i.agg); if (need && g) return /^count/i.test(g.x) ? `${g.as ? id(g.as) : g.x} > 10` : `${g.as ? id(g.as) : g.x} > ${(() => { const m = meas(S); return m ? usual(S, m) : 100; })()}`; if (need || op1) return ''; if (rest) return ''; return `${first}ORDER BY ${order(S)}`; } if (c.k === 'QUALIFY') return need ? `ROW_NUMBER() OVER (${cats(S)[0] ? `PARTITION BY ${ref(cats(S)[0])} ` : ''}ORDER BY ${meas(S) ? `${ref(meas(S))} DESC` : ref(plain(S)[0])}) = 1` : '';
      if (u === 'BETWEEN' || op1) { const nm = T[n - (wd(T[n - 2]) === 'NOT' ? 3 : 2)]; const col = nm && nm.k === 'id' && plain(S).find(x => lc(x.n) === lc(nm.v)); return col ? valueFor(S, col, op1 || u) : ''; }
      if (need) return condition(S, usedIn()); if (u === 'IN') return ''; if (/^(GROUP|ORDER)$/.test(u)) { if (u === 'GROUP') { const g = groups(); return g ? g.slice(6) : ''; } return `BY ${order(S)}`; } if (rest || /^[-+*/%|(]/.test(last(T).v)) return ''; if (last(T).k === 'id' && !/^(NULL|TRUE|FALSE)$/.test(u)) { const col = plain(S).find(x => lc(x.n) === lc(last(T).v)); if (col) return isDay(col) ? `>= '${month1(lastDay(S, col))}'` : col.kind === 'str' ? `= ${valueFor(S, col, '=')}` : col.id ? `= ${valueFor(S, col, '=')}` : `> ${usual(S, col)}`; return ''; }
      const g = groups(); if (g) return first + g; const od = order(S); return total || !od ? '' : `${first}ORDER BY ${od}`;
    }
    if (c.k === 'GROUP') { if (by === 'GROUP') return keys.length ? keys.join(', ') : ''; if (op(last(T), ',')) { const have = B.slice(T[c.i].s); const L = keys.filter(k => !lc(have).includes(lc(k))); return L.join(', '); } if (/^(HAVING)$/.test(u) || rest) return ''; if (u === 'ORDER') return `BY ${order(null)}`; const od = order(await src()); return od ? `${first}ORDER BY ${od}` : ''; }
    if (c.k === 'ORDER') { if (by === 'ORDER') return order(await src()); if (op(last(T), ',') || rest) return ''; return `${first}LIMIT 10`; }
    if (c.k === 'LIMIT') return u === 'LIMIT' ? '10' : ''; return '';
  };

  // another table that fits: the one whose key is a column of the tables that are there
  const partner = async (X, E, solo) => {
    const A = []; for (const x of E) { const t = await solo(x); if (t) A.push([x, t]); } if (!A.length) return ''; const have = new Set(E.map(x => { const f = x.p.length && full(X, x.p); return f ? lc(f.join('.')) : ''; })); const [x0] = A[0]; const f0 = x0.p.length ? full(X, x0.p) : null; const nr = near(X); const L = [...tabs(X).values()].filter(z => !have.has(lc(z.id)) && (f0 && lc(z.id).startsWith(lc(f0.slice(0, 2).join('.')) + '.') || nr.includes(z.id))).sort((a, b) => (nr.includes(b.id) ? 1 : 0) - (nr.includes(a.id) ? 1 : 0)).slice(0, 14); let best = null;
    for (const z of L) { const B = await tab(X, z.id); if (!B) continue; for (const [x, t] of A) { const J = DXNL.joinOn(t, B); if (!J) continue; const key = J.on.every(([, h]) => { const v = rowsOf(B, h); return v.length && new Set(v).size === v.length; }); const s = (key ? 2 : 0) + (nr.includes(z.id) ? 1 : 0) + J.on.length * .1; if (!best || s > best.s) best = { s, z, x, J }; } } if (!best) return '';
    const n = { p: best.z.id.split('.') }; if (x0.al) n.al = alias([...E, n], n); const q = qual(n); return `${quoted(best.z.id)}${n.al ? `${x0.as ? ' AS' : ''} ${n.al}` : ''} ON ${[...best.J.on.map(([g, h]) => `${qual(best.x)}.${id(g.n)} = ${q}.${id(h.n)}`), ...best.J.con.map(([h, v]) => `${q}.${id(h.n)} ${v}`)].join(' AND ')}`;
  };
  // a short name for a table: sales_customers → c. The first letter of its last word, or more letters when this one is taken
  const alias = (E, e) => { const used = new Set(E.filter(x => x !== e).map(x => lc(x.al || ''))); const W = snake(last(e.p) || 't').split('_').filter(Boolean); const L = [last(W)[0], W.map(w => w[0]).join(''), last(W).slice(0, 2), last(W).slice(0, 3), 'x']; return L.find(z => z && !used.has(z)) || 'x'; };

  // statements that are no query, and the start of a query with a name. null = the query rules go on
  const statement = async (X, B, T, NL, rest, o) => {
    let m; const w0 = wd(T[0]); const n0 = () => near(X)[0] || ''; const C = X.ses ? X.ses.C : {}; const flat = s => o.line ? s.replace(/\s*\n\s*/g, ' ') : s; if (/^(DELETE|UPDATE|MERGE|DROP|TRUNCATE|VACUUM|ALTER|REVOKE)$/.test(w0)) return '';
    const byName = async n => { const q = spoken(n); const r = q && await write(X, q, 'sql'); return r && r.sure !== false && r.gq ? r.code.replace(/;\s*$/, '') : ''; };
    if ((m = /^\s*create\s+(?:or\s+replace\s+)?(?:(?:global\s+)?temp(?:orary)?\s+)?(?:materialized\s+view|table|view)\s+(?:if\s+not\s+exists\s+)?([\w.`-]+)\s+as\s*$/i.exec(B))) { if (rest) return ''; const r = await byName(m[1]) || (n0() ? `SELECT *\nFROM ${quoted(n0())}` : ''); return r ? flat((NL || o.line ? '' : '\n') + r) : ''; }
    if ((m = /(?:^\s*with|[,)])\s*(?:recursive\s+)?(\w+)\s+as\s*\(\s*$/i.exec(B)) && (w0 === 'WITH' || /\bwith\b/i.test(B))) { if (rest.replace(/^\)/, '').trim()) return ''; const r = await byName(m[1]) || (n0() ? `SELECT *\nFROM ${quoted(n0())}` : ''); if (!r) return ''; const pad = NL ? /[ \t]*$/.exec(B)[0] : '  '; return flat(`${NL ? '' : `\n${pad}`}${r.replace(/\n/g, `\n${pad}`)}\n)`); }
    if (w0 === 'WITH' && op(last(T), ')')) { let d = 0; let main = false; T.forEach(x => { if (op(x, '(')) d++; else if (op(x, ')')) d--; else if (!d && wd(x) === 'SELECT') main = true; }); if (!d && !main && !rest) { const L = [...B.matchAll(/\b(\w+)\s+as\s*\(/gi)].map(z => z[1]); return L.length ? flat(`${NL || o.line ? '' : '\n'}SELECT *\nFROM ${last(L)}`) : ''; } }
    if (/^\s*(?:describe|desc)\s+(?:table\s+)?(?:detail\s+|history\s+|extended\s+)?$/i.test(B)) return n0() ? quoted(n0()) : ''; if (/^\s*show\s+$/i.test(B)) { const p = n0().split('.'); return p.length === 3 ? `TABLES IN ${quoted(p.slice(0, 2).join('.'))}` : 'CATALOGS'; } if (/^\s*show\s+(?:tables|views|volumes|functions|user functions)\s+(?:in|from)\s+$/i.test(B)) { const p = n0().split('.'); return quoted(p.length === 3 ? p.slice(0, 2).join('.') : `${C.cat}.${C.sch}`); } if (/^\s*show\s+(?:schemas|databases)\s+(?:in|from)\s+$/i.test(B)) return id(n0().split('.')[0] || C.cat || 'samples');
    if (/^\s*use\s+catalog\s+$/i.test(B)) return X.w.cat ? id(X.w.cat) : ''; if (/^\s*use\s+(?:schema|database)\s+$/i.test(B)) return 'default'; if (/^\s*(?:optimize|analyze\s+table|refresh\s+table)\s+$/i.test(B)) return n0() ? quoted(n0()) : ''; if (w0 === 'GRANT') { if (/^\s*grant\s+$/i.test(B)) return n0() ? `SELECT ON TABLE ${quoted(n0())} TO \`data-scientists\`` : ''; if (/\bon\s+table\s+$/i.test(B)) return n0() ? `${quoted(n0())} TO \`data-scientists\`` : ''; if (/\bto\s+$/i.test(B)) return '`data-scientists`'; return ''; }
    if ((m = /^\s*insert\s+into\s+(?:table\s+)?([\w.`-]+)\s+$/i.exec(B))) { const f = full(X, m[1].replace(/`/g, '').split('.')); const S = f && await tab(X, f.join('.')); if (!S) return ''; const L = plain(S); if (L.length > 9) return ''; const r = (S.rows || [])[0]; const v = c => { const y = r ? r[c.i] : null; if (isDay(c)) return c.kind === 'date' ? 'current_date()' : 'current_timestamp()'; if (y === null || y === undefined || typeof y === 'object') return 'NULL'; return typeof y === 'string' ? lit(y) : String(y); }; return `(${L.map(ref).join(', ')})${o.line ? ' ' : '\n'}VALUES (${L.map(v).join(', ')})`; } if (w0 === 'INSERT' && /\bvalues\b/i.test(B)) return '';
    if (/^(SHOW|USE|DESCRIBE|DESC|SET|EXPLAIN|CALL|COMMENT|REFRESH|COPY|OPTIMIZE|ANALYZE|RESTORE|UNDROP|DECLARE)$/.test(w0)) return ''; return null;
  };

  // is the end of this line inside quotes?
  const openQuote = l => { let q = ''; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === '\\') i++; else if (l.startsWith(q, i)) { i += q.length - 1; q = ''; } } else if (c === '#') return ''; else if (c === '"' || c === "'") { q = l.startsWith(c.repeat(3), i) ? c.repeat(3) : c; i += q.length - 1; } } return q; };

  // brackets and quotes that the editor has closed already are not written twice
  const OPEN = { '(': ')', '[': ']', '{': '}' }; const fit = (t, aft) => { const r = (/^[)\]}"'`]/.exec(aft) || [''])[0]; if (!t || !r) return t; const st = []; let q = ''; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; } if (!st.length && c === r) return t.slice(0, i); if (c === '"' || c === "'" || c === '`') { q = c; continue; } if (OPEN[c]) st.push(OPEN[c]); else if (c === last(st)) st.pop(); } return t; };

  GC.next = async X => {
    const aft = X.code.slice(X.pos); let t = X.lang === 'sql' ? await sqlNext(X, X.code, X.pos) : GC.nextPy ? await GC.nextPy(X) : ''; t = fit(t || '', aft).replace(/[ \t]+$/gm, ''); return t.trim() ? t : '';
  };
  GC.nx = { sqlNext, write, said, spoken, near, main, having, tab, tabs, quoted, files, often, usual, nice, lastDay, iso, month1, isDay, plain, cats, meas, nums, day, prose, words, dayName, ents, nameFor, valueFor, openQuote, inNote, snake, plural, MODEL };
})();
