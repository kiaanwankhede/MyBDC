/* AI Search for language models: the tool "AI Search" of the Playground, the MCP server /api/2.0/mcp/ai-search/<catalog>/<schema>[/<index>]
   and the code that an exported agent gets. A tool choice is { k: 'vs', p: 'catalog.schema.index' }.
   The model writes a question, the index gives the rows that fit best, and the answer names them as sources. */
'use strict';
(() => {
  const VS = DX.vs; const TL = DX.tool; const PG = DX.play; const { sel, tag, btn } = DX; const N = 5;
  const isText = t => /^(string|varchar|char)/.test(t); const find = (w, p) => { const u = DX.uc(w); const q = p.split('.'); const t = u.get('TABLE', q); return t && t.vs && u.browse('TABLE', q) ? t : null; };
  const txtOf = t => t.vs.txt || (t.cols.find(c => isText(c.t) && /text|content|chunk|body|review|description/i.test(c.n)) || t.cols.find(c => isText(c.t) && c.n !== t.vs.pk) || {}).n || '';
  // a question in words works when the index computes its vectors itself, or when it searches for words only
  const usable = t => !!(t.vs.txt || t.vs.sub === 'FULL_TEXT');
  const about = (w, p, t) => { const s = t.vs.src ? DX.uc(w).get('TABLE', t.vs.src.split('.')) : null; const cmt = t.cmt || (s && s.cmt) || ''; return `Searches the index ${p}${t.vs.src ? ` of the table ${t.vs.src}` : ''} and returns the rows that fit best to a question.${cmt ? ` What the rows are about: ${cmt.replace(/\s+/g, ' ').trim()}` : ''}`.slice(0, 1000); };
  const spec = (w, p) => { const t = find(w, p); return { type: 'function', function: { name: TL.nameOf(p.split('.')), description: t ? about(w, p, t) : `Searches the index ${p}.`, parameters: { type: 'object', properties: { query: { type: 'string', description: 'What to look for, as a complete question or a few words' } }, required: ['query'] } } }; };
  // the columns that say where a row comes from: its address and its title
  const col = (t, re) => (t.cols.find(c => isText(c.t) && re.test(c.n)) || {}).n || ''; const URI = /^(doc_?uri|document_?uri|uri|url|source|source_file|path|file_?path|file|link)$/i; const TITLE = /^(doc_?title|document_?title|title|heading|subject|doc_?name|document|file_?name|name)$/i;
  const ask = async (w, p, a, x) => {
    const q = String((a || {}).query || '').trim(); if (!q) return { err: 'The tool needs the argument query.' }; const t = find(w, p); if (!t) return { err: `The index ${p} does not exist, or you may not use it.` }; const X = t.vs; if (!usable(t)) return { err: `The index ${p} has vectors of your own. This tool needs an index that computes its embeddings.` };
    const C = t.cols.map(c => c.n).filter(n => n !== VS.vecName(X) && n !== X.vec); const txt = txtOf(t); let r; try { r = await VS.ask(x || { w, a: DX.accOf(w), u: DX.uc(w), me: DX.me(w), q: {}, b: {}, h: {} }, p, { columns: C, query_text: q, num_results: N, query_type: X.sub === 'FULL_TEXT' ? 'FULL_TEXT' : 'ANN' }); } catch (e) { return { err: e.message || String(e) }; }
    const D = (r.result.data_array || []).map(z => Object.fromEntries([...C, 'score'].map((n, i) => [n, z[i]]))); const U = col(t, URI); const H = col(t, TITLE);
    return { text: JSON.stringify(D.map(d => { const { [txt]: page_content, ...metadata } = d; return { page_content, metadata }; })), docs: D.map(d => ({ t: String(d[H] || d[U] || `${p.split('.')[2]}: ${d[X.pk]}`), u: String(d[U] || `${p} ${X.pk} = ${d[X.pk]}`), x: String(d[txt] ?? '') })), cols: C, rows: D.map(d => C.map(n => d[n])) };
  };
  VS.tool = { find, usable, spec, ask };

  TL.kinds.vs = { l: t => t.p, icon: 'text-search', list: (w, t) => { const s = spec(w, t.p); return [{ name: s.function.name, label: t.p, spec: s, p: t.p, docs: true, run: a => ask(w, t.p, a) }]; } };

  // MCP server: one tool for each index of a schema
  const inSch = (w, x) => VS.of(w).filter(i => i.f.startsWith(x + '.') && DX.uc(w).browse('TABLE', i.p) && usable(i.t)).map(i => i.f);
  TL.servers.push({
    id: 'ai-search', l: 'AI Search', d: 'Searches in the indexes of one schema', url: (w, x) => `/api/2.0/mcp/ai-search/${x.replace('.', '/')}`, needs: 'schema', when: w => VS.of(w).some(i => usable(i.t)), objs: w => [...new Set(VS.of(w).filter(i => DX.uc(w).browse('TABLE', i.p) && usable(i.t)).map(i => i.p.slice(0, 2).join('.')))].sort(), docs: true,
    tools: (w, x) => inSch(w, x).map(f => spec(w, f)), call: (w, n, a, o, x) => { const f = inSch(w, x).find(p => TL.nameOf(p.split('.')) === n); return f ? ask(w, f, a) : Promise.resolve({ err: `The tool ${n} does not exist.` }); }
  });

  // Playground > Add tools
  PG.toolTabs.splice(2, 0, {
    id: 'vs', l: 'AI Search', html: (c, S, d) => { const L = VS.of(c.ws).filter(i => DX.uc(c.ws).browse('TABLE', i.p)).sort((a, b) => a.f.localeCompare(b.f)); const cur = L.find(i => i.f === S.vs);
      return `<p>Choose an index of AI Search. The model writes a question for it, and the answer shows the rows that were found as its sources.</p>${sel({ v: S.vs || '', ph: 'Select an index', search: L.length > 6, opts: L.map(i => ({ v: i.f, l: i.f, icon: 'text-search', d: usable(i.t) ? '' : 'Has vectors of your own: it cannot search with a text', dis: !usable(i.t) })), none: 'No index', on: v => { S.vs = v; S.err = ''; d.paint(); }, w: '100%', id: 'pgIx' })}${!L.length ? `<p class="dmut">There is no index yet. Open a table in Catalog Explorer and choose Create &gt; AI Search index.</p>${btn('Open Catalog Explorer', () => { d.close(); DX.go('explore'); }, { icon: 'external-link', sm: 1 })}` : cur ? `<p class="pgixd">${tag(cur.X.sub === 'FULL_TEXT' ? 'Full text' : 'Vector', 'indigo')} ${(cur.X.n || 0).toLocaleString('en-US')} rows${cur.X.src ? ` of ${esc(cur.X.src)}` : ''}${/^ONLINE/.test(cur.X.st) ? '' : ' · not ready yet'}</p>` : ''}`; },
    take: S => (S.vs ? [{ k: 'vs', p: S.vs }] : [])
  });

  // Playground > Export: the Python code of the tool
  TL.kinds.vs.agent = (L, w) => ({ imp: ['VectorSearchRetrieverTool'], code: `# ---------- AI Search ----------
# TODO: add or remove indexes. The description tells the model what it finds there
RETRIEVERS = [
${L.map(t => { const s = spec(w, t.p).function; const o = find(w, t.p); const uri = o ? col(o, URI) : ''; const ti = o ? col(o, TITLE) : ''; return `    VectorSearchRetrieverTool(
        index_name=${JSON.stringify(t.p)},
        num_results=${N},
${ti ? `        columns=[${JSON.stringify(ti)}],\n` : ''}${uri ? `        doc_uri=${JSON.stringify(uri)},\n` : ''}        tool_name=${JSON.stringify(s.name)},
        tool_description=${JSON.stringify(s.description)},
    ),
`; }).join('')}]

for retriever in RETRIEVERS:
    add_tool(retriever.tool, retriever.execute)
`, from: ['RETRIEVERS'], res: [], log: `
# the indexes that the agent searches
for retriever in RETRIEVERS:
    resources += retriever.resources
` });
})();
