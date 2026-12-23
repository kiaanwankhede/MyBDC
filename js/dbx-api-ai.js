/* REST API of the workspace for agents: the MCP servers under /api/2.0/mcp (JSON-RPC 2.0 over HTTP). The servers themselves are in js/dbx-tool.js. */
'use strict';
(() => {
  const AP = DX.api; const { on, stop } = AP; const TL = DX.tool; const VERSION = '2025-06-18';

  // the address after /mcp/ -> { s: server, x: its object (catalog.schema), one: a single function or index }
  const serverOf = (x, path) => {
    const P = path.split('/').filter(Boolean); const k = P[0] === 'vector-search' ? 'ai-search' : P[0]; const [s] = TL.server(k || ''); if (!s || s.gw) stop(404, 'RESOURCE_DOES_NOT_EXIST', `There is no MCP server at /api/2.0/mcp${path}.`);
    if (!s.needs) { if (P.length > 1) stop(404, 'RESOURCE_DOES_NOT_EXIST', `There is no MCP server at /api/2.0/mcp${path}.`); return { s, x: '', one: '' }; }
    if (P.length < 3 || P.length > 4) stop(400, 'INVALID_PARAMETER_VALUE', `The address needs a catalog and a schema: /api/2.0/mcp/${k}/<catalog>/<schema>.`); const u = x.u; const S = u.sch(P[1], P[2]); if (!S) stop(404, 'SCHEMA_DOES_NOT_EXIST', `Schema '${P[1]}.${P[2]}' does not exist.`); return { s, x: `${P[1]}.${P[2]}`, one: P[3] || '' };
  };
  const toolsOf = (x, S) => { const L = S.s.tools(x.w, S.x); if (!S.one) return L; const n = TL.nameOf([...S.x.split('.'), S.one]); return L.filter(t => t.function.name === n); };
  const reply = async (x, S, m) => {
    const ok = result => ({ jsonrpc: '2.0', id: m.id, result }); const bad = (code, message) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } }); if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return bad(-32600, 'Invalid Request'); if (m.id === undefined) return null; const p = m.params || {};
    if (m.method === 'initialize') return ok({ protocolVersion: p.protocolVersion || VERSION, capabilities: { tools: { listChanged: false } }, serverInfo: { name: `databricks-${S.s.id}`, version: '1.0.0' } }); if (m.method === 'ping') return ok({});
    if (m.method === 'tools/list') return ok({ tools: toolsOf(x, S).map(t => ({ name: t.function.name, description: t.function.description, inputSchema: t.function.parameters })) });
    if (m.method === 'tools/call') { if (!toolsOf(x, S).some(t => t.function.name === p.name)) return bad(-32602, `Unknown tool: ${p.name}`); const r = await S.s.call(x.w, p.name, p.arguments || {}, { ses: 'mcp', as: x.as }, S.x); return ok({ content: [{ type: 'text', text: r.err || r.text }], isError: !!r.err }); }
    return bad(-32601, `Method not found: ${m.method}`);
  };
  on('POST /api/2.0/mcp{+path}', async x => { const S = serverOf(x, x.p.path); const L = Array.isArray(x.b) ? x.b : [x.b]; const out = []; for (const m of L) { const r = await reply(x, S, m); if (r) out.push(r); } return out.length ? (Array.isArray(x.b) ? { $list: out } : out[0]) : { status: 202, bytes: '', headers: {} }; });
  on('GET /api/2.0/mcp{+path}', x => { serverOf(x, x.p.path); stop(405, 'METHOD_NOT_ALLOWED', 'This MCP server answers requests with POST.'); });
  // the usage of the evaluation: counted by the judges already
  on('POST /api/2.0/agents/evaluation-client-usage-events', () => ({}));
})();
