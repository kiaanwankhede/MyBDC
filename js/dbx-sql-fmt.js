/* Neatly formatted SQL (Format query, Ctrl + Shift + F) with the options of Settings > Developer > SQL Format.
   It works on the words of the text and not on the parsed statement, so that unfinished queries can be formatted as well.
   DXFMT.format(text, options) returns the text unchanged when it cannot be read, for example because of a missing quote. */
'use strict';
const DXFMT = (() => {
  const DEF = { printWidth: 100, indentationStyle: 'spaces', indentationWidth: 2, keywordCasing: 'none', functionNameCasing: 'none', commaPosition: 'end', numNewLinesBetweenStatements: 1, numNewLinesBetweenClauses: 0, shouldExpandExpressions: true, shouldExpandCaseStatements: true, shouldExpandInStatements: false, shouldExpandBetweenConditions: false, shouldBreakOnJoinSections: true };
  const set = s => new Set(s.split(' '));

  /* ---------- layout: SP = blank or line break, CUT = nothing or line break, NL = always a line break,
     I(...) = one level further in, G(...) = in one line if it fits, { c } = a comment ---------- */
  const SP = { l: ' ' }; const CUT = { l: '' }; const NL = { l: '\n', hard: true };
  const hard = d => Array.isArray(d) ? d.some(hard) : !!d && !!d.hard; const G = (...d) => ({ g: d, hard: hard(d) }); const I = (...d) => ({ i: d, hard: hard(d) });
  const print = (doc, o) => {
    const tabs = o.indentationStyle === 'tabs'; const unit = tabs ? '\t' : ' '.repeat(o.indentationWidth); const wide = tabs ? 4 : o.indentationWidth; let out = ''; let col = 0; let pend = false;
    const fits = (d, room) => { const st = [d]; while (st.length) { if (room < 0) return false; const x = st.pop(); if (typeof x === 'string') room -= x.length; else if (Array.isArray(x)) for (let i = x.length - 1; i >= 0; i--) st.push(x[i]); else if (x.l !== undefined) room -= x.l.length; else if (x.c) room -= x.c.length; else st.push(x.g || x.i); } return room >= 0; };
    const br = ind => { out = out.replace(/[ \t]+$/, '') + '\n' + unit.repeat(ind); col = ind * wide; pend = false; };
    const st = [[0, false, doc]];
    while (st.length) { const [ind, flat, d] = st.pop();
      if (typeof d === 'string') { if (!d) continue; if (pend) br(ind); out += d; col += d.length; }
      else if (Array.isArray(d)) for (let i = d.length - 1; i >= 0; i--) st.push([ind, flat, d[i]]);
      else if (d.l !== undefined) { if (flat && d !== NL) { out += d.l; col += d.l.length; } else br(ind); }
      else if (d.c) { if (pend) br(ind); out += d.c; col += d.c.length; pend = !!d.hard; }
      else if (d.i) st.push([ind + 1, flat, d.i]);
      else st.push([ind, flat || (!d.hard && fits(d.g, o.printWidth - col)), d.g]); }
    return out.replace(/[ \t]+$/gm, ''); };

  /* ---------- words: comments put back, :name and {{ name }} as one word, brackets as a tree ---------- */
  const scan = src => { const T = DXL.lex(src); const out = []; let at = 0; let p = null;
    const notes = b => { const re = /--[^\n]*|\/\*[\s\S]*?\*\//g; const t = src.slice(at, b); let m; while ((m = re.exec(t))) { const s = at + m.index; out.push({ k: 'cmt', v: m[0].trimEnd(), line: m[0][1] === '-', own: /(^|\n)[ \t]*$/.test(src.slice(0, s)), s }); } };
    const put = x => { out.push(x); p = x; at = x.e; };
    for (let i = 0; i < T.length; i++) { const x = T[i]; notes(x.s); if (x.k === 'eof') break; const n = T[i + 1];
      if (x.v === '{' && n.v === '{') { let j = i + 2; while (T[j].k !== 'eof' && !(T[j].v === '}' && T[j + 1].v === '}')) j++; if (T[j].k !== 'eof') { put({ k: 'lit', s: x.s, e: T[j + 1].e }); i = j + 1; continue; } }
      if (x.k === 'op' && x.v === ':' && n.k === 'id' && n.s === x.e && !(p && p.e === x.s && (p.k === 'id' || p.v === ']' || p.v === ')'))) { put({ k: 'lit', s: x.s, e: n.e }); i++; continue; }
      if (x.k === 'id' && /^(ARRAY|MAP|STRUCT)$/.test(x.u || '') && n.v === '<') { let j = i + 1; let d = 0; let v = x.v; do { const z = T[j]; if (z.v === '<') d++; if (/^>+$/.test(z.v)) d -= z.v.length; const t = src.slice(z.s, z.e); v += (/[\w`'"]$/.test(v) && /^[\w`'"]/.test(t) ? ' ' : '') + t + (/^[,:]$/.test(t) ? ' ' : ''); j++; } while (d > 0 && T[j].k !== 'eof'); if (d <= 0) { put({ k: 'lit', v, own: v, s: x.s, e: T[j - 1].e }); i = j - 1; continue; } }
      const y = { ...x }; if (p && p.k === 'op' && p.v === '.') y.path = true; if (x.k === 'id' && n.k === 'op' && n.v === '.' && n.s === x.e) y.path = true; put(y); }
    return out; };
  const tree = T => { const root = []; const st = [root]; T.forEach(x => { const top = st[st.length - 1]; if (x.k === 'op' && x.v === '(') { const g = { k: 'par', it: [], s: x.s, e: x.e }; top.push(g); st.push(g.it); } else if (x.k === 'op' && x.v === ')') { if (st.length === 1) throw new Error('bracket'); st.pop(); const up = st[st.length - 1]; up[up.length - 1].e = x.e; } else top.push(x); }); if (st.length > 1) throw new Error('bracket'); return root; };
  const W = x => x && x.k === 'id' && !x.quoted && !x.path ? x.u : ''; const isOp = (x, v) => !!x && x.k === 'op' && x.v === v; const real = L => L.filter(x => x.k !== 'cmt');

  /* ---------- which words are keywords ---------- */
  const KW = set('SELECT FROM WHERE GROUP ORDER BY HAVING QUALIFY LIMIT OFFSET UNION ALL INTERSECT EXCEPT MINUS ON USING JOIN INNER LEFT RIGHT FULL OUTER CROSS SEMI ANTI NATURAL LATERAL PIVOT UNPIVOT WITH RECURSIVE WHEN THEN ELSE END AND OR NOT AS IS IN LIKE ILIKE RLIKE BETWEEN ASC DESC NULLS SET VALUES CASE DISTINCT CREATE INSERT INTO UPDATE DELETE MERGE MATCHED OVER PARTITION NULL TRUE FALSE INTERVAL EXISTS DROP ALTER GRANT REVOKE SHOW DESCRIBE USE ROLLUP CUBE GROUPING SETS TBLPROPERTIES FILTER WITHIN ESCAPE COLLATE TABLESAMPLE DIV SOME ANY WINDOW EXPLAIN TRUNCATE OPTIMIZE RESTORE COPY');
  const DDL = set('TABLE SCHEMA DATABASE CATALOG VOLUME FUNCTION VIEW COLUMN COLUMNS COMMENT REPLACE TEMPORARY TEMP MATERIALIZED EXTERNAL RETURNS RETURN LANGUAGE LOCATION OPTIONS IF ADD RENAME TO OWNER KEY PRIMARY FOREIGN REFERENCES CONSTRAINT CHECK DEFAULT GENERATED ALWAYS IDENTITY TAGS MASK ROW TABLES SCHEMAS CATALOGS VOLUMES FUNCTIONS HISTORY DETAIL EXTENDED FORMATTED VERSION TIMESTAMP OF OVERWRITE FILEFORMAT PATTERN');
  const NOFN = set('IN AND OR NOT ON AS FROM JOIN WHERE BY USING VALUES OVER THEN WHEN ELSE EXISTS INTO SET ALL ANY SOME UNION INTERSECT EXCEPT MINUS FILTER GROUP SELECT DISTINCT BETWEEN LIKE ILIKE RLIKE IS LIMIT TBLPROPERTIES OPTIONS COLUMNS LATERAL PIVOT UNPIVOT FOR WITH HAVING QUALIFY SETS ROLLUP CUBE MATCHED INSERT RETURN DIV CASE CHECK KEY FORMAT_OPTIONS COPY_OPTIONS TAGS LANGUAGE COLLATE ZORDER TABLESAMPLE');
  const JOIN = set('JOIN INNER LEFT RIGHT FULL CROSS SEMI ANTI NATURAL'); const FRAME = set('ROWS RANGE UNBOUNDED PRECEDING FOLLOWING CURRENT ROW GROUPS'); const TWO = { GROUP: 'BY', ORDER: 'BY', SORT: 'BY', DISTRIBUTE: 'BY', CLUSTER: 'BY', PARTITIONED: 'BY', LATERAL: 'VIEW' };

  const make = (src, o) => {
    const cas = (t, m) => m === 'uppercase' ? t.toUpperCase() : m === 'lowercase' ? t.toLowerCase() : t; const raw = x => x.k === 'lit' && x.own ? x.own : src.slice(x.s, x.e);
    // the text of one word; c: { ddl, win, type } = where it stands
    const word = (x, L, i, c) => { const t = raw(x); const u = W(x); if (!u) return t; const n = L[i + 1]; const p = L[i - 1];
      if (n && n.k === 'par' && callable(x, L, i, c)) return cas(t, o.functionNameCasing);
      const key = KW.has(u) || (c.ddl && DDL.has(u) && !(p && isOp(p, ','))) || (c.win && FRAME.has(u)) || ((u === 'FIRST' || u === 'LAST') && W(p) === 'NULLS') || (n && n.k === 'str' && /^(DATE|TIMESTAMP|COMMENT)$/.test(u)) || (c.type && W(p) === 'AS') || (p && (isOp(p, '::') || isOp(p, '?::')));
      return key ? cas(t, o.keywordCasing) : t; };
    const callable = (x, L, i, c) => x.k === 'id' && (x.quoted || x.path || !NOFN.has(x.u)) && !(L[i + 1].gap || (W(L[i - 1]) === 'AS' && !c.type) || (c.list && L[i + 1].e > 0 && L[i + 1].s > x.e));

    /* one expression: words with blanks where they belong */
    const line = (L, c = {}) => { const out = []; let p = null; let btw = 0;
      for (let i = 0; i < L.length; i++) { const x = L[i];
        if (x.k === 'cmt') { out.push(p ? ' ' : '', { c: x.v, hard: x.line }); if (!x.line) p = { k: 'cmt' }; continue; }
        const u = W(x); const v = x.k === 'op' ? x.v : ''; let gap = !!p;
        if (p) { const pv = p.k === 'op' ? p.v : '';
          if ([',', '.', '::', '?::', ']', ';'].includes(v) || (v === ':' && p.e === x.s) || ['.', '::', '?::', '[', '@'].includes(pv) || (pv === ':' && p.e === x.s) || p.un) gap = false;
          if (v === '[' && (p.k === 'id' || p.k === 'par' || pv === ']') && p.e === x.s) gap = false;
          if (x.k === 'str' && p.k === 'id' && p.e === x.s) gap = false; if (x.k === 'par' && callable(p, L, i - 1, c)) gap = false; }
        if ((v === '-' || v === '+' || v === '~' || v === '!') && (!p || (p.k === 'op' && p.v !== ']') || (KW.has(W(p)) && !/^(NULL|TRUE|FALSE|END)$/.test(W(p))))) x.un = true;
        if (u === 'BETWEEN') btw++;
        if (u === 'CASE') { const e = endCase(L, i); out.push(gap ? ' ' : '', caseDoc(L.slice(i, e + 1), c)); i = e; p = L[e]; continue; }
        if (u === 'AND' || u === 'OR') { if (u === 'AND' && btw) { btw--; out.push(o.shouldExpandBetweenConditions ? I(NL, word(x, L, i, c)) : ' ' + word(x, L, i, c)); } else if (u === 'OR' && W(p) === 'CREATE') out.push(' ' + word(x, L, i, c)); else out.push(I(SP), word(x, L, i, c)); p = x; continue; }
        if (gap) out.push(' ');
        if (x.k === 'par') out.push(par(x, p, L, i, c)); else out.push(word(x, L, i, c));
        p = x; }
      return out; };
    const endCase = (L, i) => { let d = 0; for (let k = i; k < L.length; k++) { const u = W(L[k]); if (u === 'CASE') d++; if (u === 'END') { d--; if (!d) return k; } } return L.length - 1; };
    const caseDoc = (L, c) => { const parts = [[]]; let d = 0; L.forEach((x, i) => { const u = W(x); if (u === 'CASE') d++; if (d === 1 && ((u === 'WHEN' || u === 'ELSE') || (u === 'END' && i === L.length - 1))) parts.push([]); if (u === 'END') d--; parts[parts.length - 1].push(x); }); const last = W(L[L.length - 1]) === 'END' ? parts.pop() : null; const [head, ...rest] = parts; const S1 = o.shouldExpandCaseStatements ? NL : SP; return G(head.length === 1 ? word(head[0], head, 0, c) : line1(head, c), I(...rest.map(r => [S1, G(line(r, c))])), last ? [S1, word(last[0], last, 0, c)] : ''); };
    // the first word is CASE itself, the operand follows
    const line1 = (L, c) => [word(L[0], L, 0, c), ' ', line(L.slice(1), c)];

    /* brackets: sub-query, list of IN, window, condition or arguments */
    const isQuery = L => { const r = real(L)[0]; return !!r && (/^(SELECT|WITH|FROM|VALUES|TABLE)$/.test(W(r)) || (r.k === 'par' && isQuery(r.it))); };
    const par = (g, p, L, i, c) => { if (!real(g.it).length && !g.it.length) return '()'; const u = W(p);
      if (isQuery(g.it)) return ['(', I(NL, stmt(g.it)), NL, ')'];
      if (u === 'OVER' || (c.defs && u === 'AS')) return windowDoc(g.it, c);
      const inner = { ...c, list: false, defs: false, type: /^(CAST|TRY_CAST)$/.test(p && p.k === 'id' ? p.u : '') }; const ps = commas(g.it);
      if (u === 'IN' && o.shouldExpandInStatements && ps.length > 1) return ['(', I(NL, listDoc(ps, inner, NL)), NL, ')'];
      if (ps.length === 1 && hasBool(g.it) && o.shouldExpandExpressions && !(p && p.k === 'id' && callable(p, L, i - 1, c))) return ['(', I(NL, bool(g.it, inner)), NL, ')'];
      return G('(', I(CUT, listDoc(ps, inner, SP)), CUT, ')'); };
    const windowDoc = (L, c) => { const cut = []; let from = 0; L.forEach((x, i) => { const u = W(x); if (i && (((u === 'ORDER' || u === 'PARTITION' || u === 'CLUSTER' || u === 'DISTRIBUTE' || u === 'SORT') && W(L[i + 1]) === 'BY') || ((u === 'ROWS' || u === 'RANGE') && /^(BETWEEN|UNBOUNDED|CURRENT)$|^$/.test(W(L[i + 1]))))) { cut.push(L.slice(from, i)); from = i; } }); cut.push(L.slice(from)); return G('(', I(CUT, cut.filter(x => x.length).map((x, i) => [i ? SP : '', winPart(x, { ...c, win: true })])), CUT, ')'); };
    const winPart = (L, c) => W(L[1]) === 'BY' ? [word(L[0], L, 0, c), ' ', word(L[1], L, 1, c), ' ', listDoc(commas(L.slice(2)), c, SP)] : line(L, c).map(x => x === SP ? ' ' : x);
    // a part is what stands between two commas; a comment behind the comma belongs to the part in front of it
    const commas = L => { const out = [{ L: [], tail: [] }]; for (let i = 0; i < L.length; i++) { const x = L[i]; if (isOp(x, ',')) { const a = out[out.length - 1]; while (L[i + 1] && L[i + 1].k === 'cmt' && !L[i + 1].own) a.tail.push(L[++i]); out.push({ L: [], tail: [] }); } else out[out.length - 1].L.push(x); } out.forEach(a => { while (a.L.length && a.L[a.L.length - 1].k === 'cmt' && real(a.L).length) a.tail.unshift(a.L.pop()); }); return out; };
    const listDoc = (ps, c, sep, item) => ps.map((a, i) => { const last = i === ps.length - 1; const lead = []; let k = 0; while (a.L[k] && a.L[k].k === 'cmt') { lead.push({ c: a.L[k].v, hard: a.L[k].line || a.L[k].own }, NL); k++; } const body = item ? item(a.L.slice(k), c) : G(line(a.L.slice(k), c)); const tail = a.tail.map(x => [' ', { c: x.v, hard: x.line }]);
      return o.commaPosition === 'beginning' ? [i ? [sep === SP ? CUT : sep, ', '] : '', lead, body, tail] : [lead, body, last ? '' : ',', tail, last ? '' : sep]; });

    /* conditions: every AND and OR on its own line */
    const cutBool = L => { const out = [{ L: [] }]; let d = 0; let b = 0; L.forEach((x, i) => { const u = W(x); if (u === 'CASE') d++; if (u === 'END' && d) d--; if (!d && u === 'BETWEEN') b++; if (!d && (u === 'AND' || u === 'OR')) { if (u === 'AND' && b) b--; else { out.push({ w: [L, i], L: [] }); return; } } out[out.length - 1].L.push(x); }); return out; };
    const hasBool = L => cutBool(L).length > 1;
    const bool = (L, c = {}) => { const ps = cutBool(L); const S1 = o.shouldExpandExpressions && ps.length > 1 ? NL : SP; const d = ps.map((x, i) => [i ? S1 : '', x.w ? [word(x.w[0][x.w[1]], x.w[0], x.w[1], c), ' '] : '', G(line(x.L, c))]); return S1 === NL ? d : G(d); };

    /* FROM: tables, joins below the first table, conditions below the join */
    const fromItem = (L, c) => { const parts = [[]]; L.forEach((x, i) => { const u = W(x); const pu = W(L[i - 1]); const start = (JOIN.has(u) && !JOIN.has(pu) && pu !== 'OUTER' && !(L[i + 1] && L[i + 1].k === 'par' && u !== 'JOIN')) || (u === 'LATERAL' && W(L[i + 1]) === 'VIEW') || ((u === 'PIVOT' || u === 'UNPIVOT') && i); if (start && real(parts[parts.length - 1]).length) parts.push([]); parts[parts.length - 1].push(x); });
      const [a, ...js] = parts; return [G(line(a, c)), I(...js.map(j => { const k = j.findIndex(x => W(x) === 'ON' || W(x) === 'USING'); const t = k < 0 ? j : j.slice(0, k); if (k < 0) return [NL, line(t, c)]; const cond = W(j[k]) === 'ON' ? [word(j[k], j, k, c), ' ', onDoc(j.slice(k + 1), c)] : line(j.slice(k), c); return [NL, line(t, c), o.shouldBreakOnJoinSections ? I(NL, cond) : [' ', cond]]; }))]; };
    const onDoc = (L, c) => bool(L, c);

    /* ---------- statements: a list of clauses, every clause begins a line ---------- */
    const clauseAt = (L, i, kind) => { const u = W(L[i]); if (!u || (kind === 'when' && u !== 'WHEN')) return 0; const n = W(L[i + 1]); const p = W(L[i - 1]); const g = L[i + 1] && L[i + 1].k === 'par';
      if (u === 'LATERAL') return 0; if (TWO[u] && TWO[u] === n) return 2;
      if (/^(SELECT|WHERE|HAVING|QUALIFY|LIMIT|OFFSET|VALUES|WINDOW)$/.test(u)) return u === 'WINDOW' && !(L[i + 2] && W(L[i + 2]) === 'AS') ? 0 : u === 'VALUES' && isOp(L[i + 1], '.') ? 0 : 1;
      if (u === 'FROM') return p === 'DISTINCT' && /^(IS|NOT)$/.test(W(L[i - 2])) ? 0 : kind === 'delete' && i <= 1 ? 0 : 1;
      if (/^(UNION|INTERSECT|EXCEPT|MINUS)$/.test(u)) return (u === 'EXCEPT' || u === 'MINUS') && g && L[i - 1] && L[i - 1].k === 'op' ? 0 : n === 'ALL' || n === 'DISTINCT' ? 2 : /^(SELECT|WITH|FROM|VALUES|TABLE)$/.test(n) || g ? 1 : 0;
      if (kind === 'update' || kind === 'merge') { if (u === 'SET') return 1; if (u === 'USING' && kind === 'merge') return 1; if (u === 'WHEN' && kind === 'merge') return 1; } if (kind === 'when') return 1;
      if (kind === 'copy' && /^(FILEFORMAT|FORMAT_OPTIONS|COPY_OPTIONS|PATTERN|FILES|VALIDATE)$/.test(u)) return 1;
      if (kind === 'create') { if (/^(TBLPROPERTIES|COMMENT|LOCATION|OPTIONS|USING|RETURNS|RETURN|LANGUAGE)$/.test(u) && !(u === 'RETURN' && p === 'RETURN')) return 1; if (u === 'AS' && (isQuery(L.slice(i + 1)))) return 1; }
      return 0; };
    const stmt = L => { const r = real(L); const u = W(r[0]); const one = c => G(line(L, c));
      if (r[0] && r[0].k === 'par' && r.length === 1) return isQuery(L) ? ['(', I(NL, stmt(r[0].it)), NL, ')'] : one({});
      if (u === 'EXPLAIN') { const k = L.findIndex((x, i) => i && /^(SELECT|WITH|INSERT|FROM|VALUES)$/.test(W(x))); if (k > 0) return [line(L.slice(0, k), { ddl: true }), NL, stmt(L.slice(k))]; }
      const kind = { SELECT: 'query', WITH: 'query', FROM: 'query', VALUES: 'query', TABLE: 'query', INSERT: 'insert', UPDATE: 'update', DELETE: 'delete', MERGE: 'merge', CREATE: 'create', COPY: 'copy' }[u] || (r[0] && r[0].k === 'par' ? 'query' : '');
      if (!kind) return one({ ddl: true });
      if (r.some(x => isOp(x, '|>'))) return pipes(L);
      return clauses(L, kind); };
    const pipes = L => { const ps = [[]]; L.forEach(x => { if (isOp(x, '|>')) ps.push([]); else ps[ps.length - 1].push(x); }); const [a, ...rest] = ps; return [G(line(a, {})), ...rest.map(x => [NL, '|> ', G(line(x, {}))])]; };
    const clauses = (L, kind) => { const out = []; const lead = []; let i = 0; while (L[i] && L[i].k === 'cmt') { lead.push({ c: L[i].v, hard: true }, NL); i++; } const c = { ddl: kind !== 'query', list: kind === 'insert' }; const parts = []; let cur = { n: 0, L: [] }; let cs = 0; let mode = kind;
      for (; i < L.length; i++) { const x = L[i]; const u = W(x);
        if (u === 'WITH' && !cs && (!parts.length || mode === 'insert' || mode === 'create') && !real(cur.L).length) { cur = { n: 1, k: 'WITH', kw: [x], L: [] }; parts.push(cur); mode = 'query'; continue; }
        if (u === 'CASE') cs++; const n = cs ? 0 : clauseAt(L, i, mode); if (u === 'END' && cs) cs--;
        if (n || (!parts.length && !cur.kw)) { cur = n ? { n, k: u, kw: L.slice(i, i + n), L: [] } : { n: 0, kw: [], L: [] }; if (u === 'SELECT' && (W(L[i + 1]) === 'DISTINCT' || W(L[i + 1]) === 'ALL') && !(L[i + 2] && isOp(L[i + 2], ','))) { cur.kw = L.slice(i, i + 2); i++; } else i += Math.max(0, n - 1); if (!n) cur.L.push(x); parts.push(cur); if (u === 'WHEN' && mode === 'merge') mode = 'when'; if (u === 'AS' && mode === 'create') mode = 'query'; else if (u === 'SELECT' && (mode === 'insert' || mode === 'create')) mode = 'query'; continue; }
        cur.L.push(x); }
      const gapL = Array(+o.numNewLinesBetweenClauses || 0).fill(NL); const table = parts[0] && parts[0].L.some(x => x.k === 'par') && kind === 'create'; const flatDdl = kind === 'create' && !parts.some(x => x.k === 'AS' || x.k === 'RETURN') && !(table && W(real(parts[0].L).find(x => /^(TABLE|VIEW)$/.test(W(x)))) === 'TABLE');
      parts.forEach((x, k) => { const f = clause(x, c, kind, k); if (k) { if (x.k === 'AS' && kind === 'create') out.push(' '); else if (flatDdl) out.push(SP); else if (parts[k - 1].k === 'AS') out.push(NL); else out.push(NL, ...gapL); } out.push(f); });
      return [lead, flatDdl ? G(I(out)) : out]; };
    const clause = (x, c0, kind, k) => { const c = { ...c0, list: false }; const L = x.L; const kw = x.kw.map((y, i) => word(y, x.kw, i, { ...c0, ddl: true })).join(' '); const has = real(L).length || L.length;
      if (!x.n) return headDoc(L, c0, kind); if (!has) return kw; const below = d => [kw, I(NL, d)]; const list = (item, cc = c) => listDoc(commas(L), cc, NL, item);
      switch (x.k) {
        case 'SELECT': { const h = []; while (L[0] && L[0].k === 'cmt' && L[0].v.startsWith('/*+')) h.push(' ', { c: L.shift().v }); return [kw, h, I(NL, list())]; }
        case 'WITH': { const rec = W(L[0]) === 'RECURSIVE' ? word(L.shift(), [], 0, c) + ' ' : ''; return [kw, ' ', rec, listDoc(commas(L), { ...c, list: true }, NL, (y, cc) => line(y, cc))]; }
        case 'FROM': return kind === 'copy' ? [kw, ' ', line(L, c)] : below(list(fromItem));
        case 'WHERE': case 'HAVING': case 'QUALIFY': return below(bool(L, c));
        case 'LIMIT': case 'OFFSET': case 'RETURNS': case 'LANGUAGE': case 'COMMENT': case 'LOCATION': case 'TBLPROPERTIES': case 'OPTIONS': case 'FILEFORMAT': case 'FORMAT_OPTIONS': case 'COPY_OPTIONS': case 'PATTERN': case 'FILES': case 'VALIDATE': return [kw, ' ', line(L, { ...c, list: true })];
        case 'RETURN': return isQuery(L) ? [kw, I(NL, stmt(L))] : [kw, ' ', G(line(L, c))];
        case 'AS': return [kw, NL, stmt(L)];
        case 'UNION': case 'INTERSECT': case 'EXCEPT': case 'MINUS': return [kw, NL, stmt(L)];
        case 'USING': { if (kind !== 'merge') return [kw, ' ', line(L, c)]; const j = L.findIndex(y => W(y) === 'ON'); if (j < 0) return [kw, ' ', line(L, c)]; return [kw, ' ', line(L.slice(0, j), c), o.shouldBreakOnJoinSections ? I(NL, word(L[j], L, j, c), ' ', onDoc(L.slice(j + 1), c)) : [' ', word(L[j], L, j, c), ' ', onDoc(L.slice(j + 1), c)]]; }
        case 'WHEN': { const j = L.findIndex(y => W(y) === 'THEN'); if (j < 0) return [kw, ' ', line(L, c)]; const act = L.slice(j + 1); return [kw, ' ', G(line(L.slice(0, j + 1), c)), act.length ? I(NL, action(act, c)) : '']; }
        case 'SET': return below(list());
        case 'VALUES': return below(list());
        case 'WINDOW': return below(list((y, cc) => line(y, { ...cc, defs: true })));
        default: { const r = real(L); if (r.length === 1 && /^(ALL|AUTO|NONE)$/.test(W(r[0]))) return [kw, ' ', line(L, c)]; return kind === 'create' ? [kw, ' ', line(L, { ...c, list: true })] : below(list()); } } };
    // what MERGE does: UPDATE SET a = b, ... or INSERT (...) VALUES (...) or DELETE
    const action = (L, c) => { const j = L.findIndex(y => W(y) === (W(real(L)[0]) === 'UPDATE' ? 'SET' : 'VALUES')); const all = L.slice(j + 1); if (j < 0 || isOp(real(all)[0], '*')) return G(line(L, { ...c, list: true })); return W(L[j]) === 'SET' ? [line(L.slice(0, j + 1), c), I(NL, listDoc(commas(all), c, NL))] : [G(line(L.slice(0, j), { ...c, list: true })), NL, G(line(L.slice(j), { ...c, list: true }))]; };
    // the first line of INSERT, CREATE, UPDATE and so on; the columns of a new table stand below each other
    const headDoc = (L, c, kind) => { const t = real(L); const tab = kind === 'create' && t.some(x => W(x) === 'TABLE') && t.find(x => x.k === 'par'); if (!tab) return G(line(L, { ...c, list: kind !== 'create' || !t.some(x => W(x) === 'FUNCTION') })); const k = L.indexOf(tab); return [G(line(L.slice(0, k), c)), ' (', I(NL, listDoc(commas(tab.it), { ...c, list: true }, NL)), NL, ')', k + 1 < L.length ? [' ', line(L.slice(k + 1), c)] : '']; };
    return stmt; };

  const format = (src, opt = {}) => { const o = { ...DEF, ...opt }; let T; try { T = tree(scan(src)); } catch (e) { return src; } if (!T.length || W(real(T)[0]) === 'BEGIN') return src;
    const stmt = make(src, o); const S = [[]]; T.forEach(x => { if (isOp(x, ';')) { S[S.length - 1].end = true; S.push([]); } else S[S.length - 1].push(x); }); const out = [];
    // comments behind the semicolon belong to the statement in front of it, comments at the end stand behind the semicolon
    for (let i = 0; i < S.length; i++) { const L = S[i]; const tail = []; if (S[i].end) while (S[i + 1][0] && S[i + 1][0].k === 'cmt' && !S[i + 1][0].own) tail.push(S[i + 1].shift()); if (L.end) while (real(L).length && L[L.length - 1].k === 'cmt') tail.unshift(L.pop()); const r = real(L);
      if (!r.length) { if (L.length) out.push(L.map(x => x.v).join('\n')); else if (L.end) out.push(';'); continue; }
      out.push((print(stmt(L), o) + (L.end ? ';' : '') + tail.map(x => ' ' + x.v).join('')).trim()); }
    return out.join('\n' + '\n'.repeat(+o.numNewLinesBetweenStatements || 0)) + (/\n$/.test(src) ? '\n' : ''); };
  return { format, DEF };
})();
