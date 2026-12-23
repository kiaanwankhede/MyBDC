/* MyBDC, SAP Databricks: the built-in language model as a SQL agent. When a chat offers a tool that runs SQL, the model
   works in steps: it looks for tables that fit the question, reads their columns, writes one SELECT with the rules of
   dbx-nl.js (DXNL) and answers from the rows. Every step is one call of the tool, so a trace shows the whole way.
   L.sqlStep({ u, sys, conv, tools }) gives { calls }, { text } or null (the question needs no data). */
(L => {
  const { low, hash, uniq } = L;
  const ARG = /^(?:query|sql|statement|sql_query|sql_statement)$/i;
  const fnOf = t => (t && t.function) || t || {};
  const argOf = f => Object.keys((f.parameters || f.input_schema || f.inputSchema || {}).properties || {}).find(k => ARG.test(k)) || '';
  const isSql = f => !!argOf(f) && (/(?:^|_)(?:execute|run)_(?:sql|query|statement)(?:_|$)|(?:^|_)sql(?:_|$)/i.test(f.name || '') || /\bSQL (?:statement|query)\b/i.test(f.description || ''));
  const PATH = /(?<![\w./@-])`?([A-Za-z_]\w*)`?\.`?([A-Za-z_]\w*)`?\.`?([A-Za-z_]\w*)`?(?![\w/@-]|\.\w)/g;
  const paths = t => { const out = new Map(); for (const m of String(t || '').matchAll(PATH)) { const p = `${m[1]}.${m[2]}.${m[3]}`; if (!out.has(low(p))) out.set(low(p), p); } return [...out.values()]; };
  const norm = s => low(s).replace(/\s+/g, ' ').replace(/;\s*$/, '').trim();

  /* ---------- results of the tool ---------- */
  const cellOf = v => v && typeof v === 'object' && !Array.isArray(v) ? ('null_value' in v || !Object.keys(v).length ? null : Object.values(v)[0]) : v;
  const NUM = /^(?:tinyint|smallint|int|integer|bigint|long|short|byte|float|double|decimal)/i;
  // text of a tool result -> { cols: [{ n, t }], rows } or { err }
  const read = text => {
    let x = null; try { x = JSON.parse(text); } catch { /* no JSON: a table as CSV or an error */ }
    let cols, rows;
    if (x && x.status && x.status.state && x.status.state !== 'SUCCEEDED') return { err: (x.status.error && x.status.error.message) || x.status.state };
    if (x && !Array.isArray(x) && (x.error || x.error_code)) return { err: typeof x.error === 'string' ? x.error : x.message || x.error_code || JSON.stringify(x.error) };
    if (x && x.result && x.manifest) { cols = x.manifest.schema.columns.map(c => ({ n: c.name, t: low(c.type_text || c.type_name || 'string') })); rows = (x.result.data_typed_array || []).map(r => r.values.map(cellOf)); if (!rows.length) rows = x.result.data_array || []; }
    else if (x && Array.isArray(x.columns) && Array.isArray(x.rows)) { cols = x.columns.map(c => typeof c === 'string' ? { n: c, t: '' } : { n: c.name, t: low(c.type || '') }); rows = x.rows; }
    else if (Array.isArray(x) && x.length && x.every(r => r && typeof r === 'object' && !Array.isArray(r))) { cols = Object.keys(x[0]).map(n => ({ n, t: '' })); rows = x.map(r => cols.map(c => r[c.n] ?? null)); }
    else if (Array.isArray(x)) { cols = []; rows = []; }
    else { const v = x && x.format === 'CSV' ? x.value : text; const C = /[,\n]/.test(v) && !/^\s*(?:[Ee]rror|[Ee]xception|\[?[A-Z][A-Z_]{7,})/.test(v) ? L.csv(v) : null; if (!C || !C.length) return { err: String(v || 'The tool gave no result.').split('\n')[0].replace(/^\s*error:\s*/i, '').slice(0, 400) }; cols = C[0].map(n => ({ n, t: '' })); rows = C.slice(1); }
    cols.forEach((c, i) => { const V = rows.map(r => r[i]).filter(v => v !== null && v !== undefined && v !== ''); const n = NUM.test(c.t) || (!c.t && V.length > 0 && V.every(v => /^-?\d+(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(String(v)))); if (!c.t) c.t = n ? 'double' : 'string'; if (n) rows = rows.map(r => r.map((v, k) => k === i && v !== null && v !== '' ? Number(v) : v)); else if (/^(?:date|timestamp)/.test(c.t)) c.t = 'string'; });
    return { cols, rows };
  };
  // all SQL runs of a part of the chat, in order
  const runs = M => { const C = new Map(); const out = []; for (const m of M) { for (const c of m.tool_calls || []) { const f = c.function || c; let a = {}; try { a = typeof f.arguments === 'string' ? JSON.parse(f.arguments || '{}') : f.arguments || {}; } catch { /* a call without readable arguments */ } const k = Object.keys(a).find(z => ARG.test(z)); if (k) C.set(c.id, String(a[k])); } if (m.role === 'tool' && C.has(m.tool_call_id)) out.push({ sql: C.get(m.tool_call_id), ...read(L.textOf(m.content)) }); } return out; };

  /* ---------- which question needs data ---------- */
  const CUE = /\b(?:how many|how much|number of|count|total|sum|average|mean|median|max(?:imum)?|min(?:imum)?|highest|lowest|largest|smallest|biggest|most|least|top|bottom|trend|share|distribution|list|show|which|compare|per (?:month|year|quarter|week|day|\w+)|by (?:month|year|quarter|week|day|country|region|customer|product|supplier|category|type|status|currency|company))\b/i;
  const NUMB = /\b(?:how many|how much|average|mean|median|total|sum|number of|count|highest|lowest|largest|smallest|most|least|max(?:imum)?|min(?:imum)?|per \w+|by \w+|share of|trend|distribution|top \d+)\b/i;
  const TELL = /^\s*(?:what (?:is|are) (?:an? |the )?[\w\s-]{2,40}\?*$|explain\b|define\b|why\b|how (?:do|does|can|should|to)\b|write\b|create\b|generate\b|translate\b|summari[sz]e\b|hi\b|hello\b|thanks?\b)/i;
  const looks = u => CUE.test(u) && (!TELL.test(u) || /^\s*what (?:is|are)\b/i.test(u) && NUMB.test(u)) && !L.maths(u) && L.nWords(u) < 60;
  const LIST = "SELECT table_catalog, table_schema, table_name, comment\nFROM system.information_schema.tables\nWHERE table_schema <> 'information_schema' AND table_catalog <> 'system'";
  // tables whose name, schema or comment has words of the question
  const fitting = (u, R) => {
    const ix = n => R.cols.findIndex(c => low(c.n) === n); const [c, s, t, m] = ['table_catalog', 'table_schema', 'table_name', 'comment'].map(ix); if (t < 0) return [];
    const Q = uniq(low(u).split(/[^\p{L}\d]+/u).filter(w => w.length > 2 && !L.STOP.has(w)).map(DXNL.stem)); const near = Q.map(q => [q, new Set(DXNL.syn(q))]);
    const pts = (W, k) => near.reduce((n, [q, S]) => n + (W.includes(q) ? k : W.some(w => S.has(w)) ? k * .7 : 0), 0);
    return R.rows.map(r => { const w = DXNL.wordsOf(String(r[t])); const n = pts(w, 1); return { p: [r[c], r[s], r[t]].join('.'), s: n + pts(DXNL.wordsOf(String(r[s] || '')), .3) + pts(low(r[m] || '').split(/[^a-z]+/).filter(Boolean).map(DXNL.stem), .5) - w.length * .02 }; }).filter(x => x.s > .4).sort((a, b) => b.s - a.s).filter((x, i, a) => x.s > a[0].s * .55).slice(0, 3).map(x => x.p);
  };

  const few = (R, n) => L.mdTable(R.cols.map(c => c.n), R.rows, n || 20);
  const rowsText = R => !R.cols.length || !R.rows.length ? 'The statement ran and gave back no rows.' : R.rows.length === 1 && R.cols.length === 1 ? `The result is **${typeof R.rows[0][0] === 'number' ? R.rows[0][0].toLocaleString('en-US', { maximumFractionDigits: 4 }) : R.rows[0][0]}**.` : `Here is the result:\n\n${few(R)}${R.rows.length > 20 ? `\n\nThese are the first 20 of ${R.rows.length} rows.` : ''}`;
  const failed = r => { const e = r.err.replace(/\s+/g, ' ').replace(/\s*SQLSTATE.*$/, ''); return /TABLE_OR_VIEW_NOT_FOUND|SCHEMA_NOT_FOUND|NO_SUCH_CATALOG/.test(e) ? `I could not find **${(e.match(/`[^ ]+`/) || ['the table'])[0].replace(/`/g, '')}**. Please check the name of the catalog, the schema and the table, or ask an admin for access.` : /PERMISSION|privilege/i.test(e) ? `You are not allowed to read this data: ${e}` : `The statement did not work: ${e}`; };

  L.sqlStep = ({ u, sys, conv, tools }) => {
    if (typeof DXNL === 'undefined') return null;
    const F = tools.map(fnOf).filter(isSql); if (!F.length) return null;
    const ro = F.find(f => /read_?only/i.test(f.name)) || F[0]; const rw = F.find(f => !/read_?only/i.test(f.name));
    const li = conv.map(m => m.role).lastIndexOf('user'); const now = runs(conv.slice(li + 1)); const old = runs(conv.slice(0, li + 1));
    const ask = (Q, f = ro) => ({ calls: [].concat(Q).map((sql, i) => ({ id: `call_${hash(`${sql}|${conv.length}|${i}`).toString(16).padStart(8, '0')}${hash(`${i}${sql}`).toString(36)}`, type: 'function', function: { name: f.name, arguments: JSON.stringify({ [argOf(f)]: sql }) } })) });
    const ran = sql => now.find(r => norm(r.sql) === norm(sql));

    // the user wrote the statement
    const verb = '(?:select|show|describe|desc|with|explain|insert|create|update|merge|delete|alter|drop|truncate|optimize|values)';
    const own = (/\b(?:run|execute)\b/i.test(u) && (u.match(/```(?:sql)?\s*([\s\S]+?)```/i) || u.match(new RegExp(`\\b(?:run|execute)\\b[^:\\n]{0,40}?:?\\s*(\`?${verb}\\b[\\s\\S]+)$`, 'i')))) || u.match(new RegExp(`^\\s*(${verb}\\s+(?!me\\b|all\\b|the\\b)[\\s\\S]*\\b(?:from|tables?|schemas?|catalogs?|into|as|set|\\d)\\b[\\s\\S]*)$`, 'i'));
    if (own) { const sql = own[1].trim().replace(/^`|`$/g, '').replace(/;\s*$/, ''); const r = ran(sql); if (r) return { text: r.err ? failed(r) : rowsText(r) }; const reads = /^\s*(?:select|show|desc|with|explain|values)/i.test(sql); if (!reads && !rw) return { text: 'This tool can only read data, so I can\'t run a statement that changes something.' }; return ask(sql, reads ? ro : rw); }

    // what is there?
    const what = low(u).match(/\b(?:which|what|list|show)\b.{0,40}?\b(tables?|schemas?|catalogs?|columns?|fields?)\b/); const P0 = paths(u);
    if (what && !P0.length && !/\b(?:has|have|contains?|with)\b/.test(low(u).slice(what.index + what[0].length))) {
      const two = u.match(/(?<![\w.])`?([A-Za-z_]\w*)`?\.`?([A-Za-z_]\w*)`?(?![\w.]*\w)/); const one = u.match(/\b(?:catalog|in|of)\s+`?([a-z_]\w*)`?\s*\??$/i); const sql = /^catalog/.test(what[1]) ? 'SHOW CATALOGS' : /^schema/.test(what[1]) ? one ? `SHOW SCHEMAS IN ${one[1]}` : null : /^table/.test(what[1]) ? two ? `SHOW TABLES IN ${two[1]}.${two[2]}` : LIST + (one && !/^(?:the|this|my|our|workspace|there|here)$/i.test(one[1]) ? ` AND table_catalog = '${one[1]}'` : '') : null;
      if (sql) { const r = ran(sql); if (!r) return ask(sql); if (r.err) return { text: failed(r) }; const n = r.rows.length; return { text: n ? `I found ${n} ${n === 1 ? what[1].replace(/s$/, '') : what[1].replace(/s?$/, 's')}:\n\n${few(r, 40)}` : `There are no ${what[1].replace(/s?$/, 's')}.` }; }
    }

    // a question about the rows of tables
    const known = new Map(); const rowsOf = new Map(); const bad = [];
    for (const r of [...old, ...now]) { const d = r.sql.match(/^\s*desc(?:ribe)?\s+(?:table\s+)?(?:extended\s+)?`?(\w+)`?\.`?(\w+)`?\.`?(\w+)`?\s*$/i); const s = r.sql.match(/^\s*select\s+\*\s+from\s+(\w+\.\w+\.\w+)\s+limit\s+\d+\s*$/i); if (d) { const p = `${d[1]}.${d[2]}.${d[3]}`; if (r.err) bad.push(r); else { const cols = []; for (const x of r.rows) { if (!x[0] || String(x[0]).startsWith('#')) break; cols.push({ n: x[0], t: low(x[1]), cmt: x[2] || '' }); } known.set(low(p), { p, cols }); } } else if (s && !r.err) rowsOf.set(low(s[1]), r); }
    if (bad.length && now.some(r => r === bad[bad.length - 1])) return { text: failed(bad[bad.length - 1]) };
    const table = p => { const k = known.get(low(p)); const s = rowsOf.get(low(p)); return DXNL.table({ p: k.p.split('.'), cols: k.cols, rows: s ? s.rows.map(r => k.cols.map(c => r[s.cols.findIndex(z => low(z.n) === low(c.n))] ?? null)) : [], pk: [], fks: [], cmt: '' }); };
    const Q = u.replace(/(?:\b(?:use|using|from|in|on|with|of|the)\s+)*(?:\btables?\b|\bviews?\b)?\s*[:=]?\s*`?[A-Za-z_]\w*`?\.`?[A-Za-z_]\w*`?\.`?[A-Za-z_]\w*`?(?:\s*(?:,|and|&)\s*(?=`?[A-Za-z_]\w*`?\.))?/g, ' ').replace(/\s+([?.!,])/g, '$1').replace(/\s+/g, ' ').replace(/^\s*(?:and|also|now|then|ok(?:ay)?|so|please)[\s,]+/i, '').trim() || u;
    let T = P0; const list = now.find(r => /information_schema\.tables|^\s*show\s+tables/i.test(r.sql));
    if (!T.length && known.size && !list) { const X = [...known.values()].map(k => table(k.p)); const b = DXNL.pick(Q, X); if (b && b.P.known && !b.P.miss.length && (looks(u) || now.length || /^\s*(?:and|what about|now|only|the same)\b/i.test(u))) T = (b.T.from ? [b.T, ...b.T.join] : [b.T]).map(t => t.p.join('.')); }
    if (!T.length) { const S = paths(sys); if (S.length && (looks(u) || now.length)) T = S.slice(0, 5); }
    if (!T.length) {
      if (!list) { if (!looks(u)) return null; return ask(LIST); }
      if (list.err) return { text: failed(list) };
      T = fitting(Q, list); if (!T.length) return { text: `I looked through ${list.rows.length} tables, but none of them seems to hold data for this question. Which table should I use?` };
    }
    const miss = T.filter(p => !known.has(low(p))); if (miss.length) return ask(miss.map(p => `DESCRIBE TABLE ${p}`));
    const cols = p => `The table **${p}** has these columns:\n\n${L.mdTable(['Column', 'Type', 'Comment'], known.get(low(p)).cols.map(c => [c.n, c.t, c.cmt]), 60)}`;
    if (what && /^(?:column|field)/.test(what[1]) || /^\s*(?:describe|what (?:is|does)|explain)\b.{0,60}\btable\b|^\s*describe\b/i.test(u)) return { text: T.map(cols).join('\n\n') };
    const X = T.map(table); const B = DXNL.pick(Q, X); const P = B && B.P;
    const need = T.filter(p => !rowsOf.has(low(p))); if ((!P || !P.known || P.miss.length || P.unmet || P.guess) && need.length && now.length < 12) return ask(need.map(p => `SELECT * FROM ${p} LIMIT 100`));
    const own1 = new Set(T.flatMap(p => p.split('.').slice(0, 2)).flatMap(n => DXNL.wordsOf(n))); if (P) P.miss = P.miss.filter(w => !own1.has(DXNL.stem(w)));
    if (P && P.unmet) return { text: `${T.length > 1 ? 'The tables' : 'The table'} ${T.map(p => `**${p}**`).join(' and ')} ${T.length > 1 ? 'have' : 'has'} no column with numbers for this question. The columns are ${uniq(X.flatMap(t => t.cols.map(c => c.n))).slice(0, 14).map(n => `\`${n}\``).join(', ')}. Ask about one of them, or name another table.` };
    if (!P || !P.known) { const m = DXNL.meta(Q, X[0]); if (m) return { text: m }; return { text: `I can't answer this with the columns of ${T.map(p => `**${p}**`).join(', ')}. The columns are ${X[0].cols.slice(0, 12).map(c => `\`${c.n}\``).join(', ')}${X[0].cols.length > 12 ? ' and more' : ''}.` }; }
    const sql = DXNL.sql(P); const r = ran(sql); if (!r) return now.length > 14 ? { text: 'I tried several statements, but I did not get to an answer. Can you name the table and the columns?' } : ask(sql);
    if (r.err) return { text: failed(r) };
    let t = ''; try { t = DXNL.say(P, { cols: r.cols, rows: r.rows }); } catch { t = ''; }
    const open = P.miss.filter(w => w.length > 2).slice(0, 3); const wide = r.rows.length > 1 && r.cols.length > 1;
    return { text: `${t || rowsText(r)}${t && wide ? `\n\n${few(r, 12)}${r.rows.length > 12 ? `\n\nThese are the first 12 of ${r.rows.length} rows.` : ''}` : ''}${P.mix ? `\n\nThe amounts are in different currencies, so a sum over all of them has no meaning. Ask for one currency or for the amounts by ${P.mix.ph}.` : ''}${open.length ? `\n\nI did not find anything in the columns for ${open.map(w => `"${w}"`).join(', ')}, so please check the result.` : ''}` };
  };
})(typeof DXLM !== 'undefined' ? DXLM : require('./dbx-llm.js'));
