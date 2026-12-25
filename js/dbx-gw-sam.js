/* Samples for the AI Gateway in the workspace bestrun-ml, schema bestrun_ml.gateway: the model service of the service desk assistant with two
   models, limits and a guardrail, the ticket system of the service desk as MCP service, and a function that asks before a tool changes something. */
'use strict';
(() => {
  const OB = DX.ob; const CHAT = '3e8c1b52-6f0d-4a9e-b7c4-51d2a8f09e36'; const DESK = 'a7d40c19-2b85-4e6f-93d1-0f6b7c8e2a54';
  DX.SAM.gw = { chat: { f: 'bestrun_ml.gateway.support_chat', id: CHAT }, desk: { f: 'bestrun_ml.gateway.service_desk', id: DESK }, con: 'bestrun_ml.gateway.service_desk_connection' };
  const ppt = (id, pct) => ({ name: id, destination_type: DX.gw.PPT, pay_per_token_config: { model: `models/system.ai.${id}` }, ...(pct === undefined ? {} : { traffic_percentage: pct }) });
  const limit = (key, requests, more) => ({ key: `RATE_LIMIT_KEY_${key}`, ...more, requests, renewal_period: 'RATE_LIMIT_RENEWAL_PERIOD_MINUTE' });
  // the body has only what the gateway can turn into its own rule language. The function also sees the results of tools, so it looks at the type first
  const ASK = `to_variant_object(named_struct(
  'result', CASE
    WHEN event:type::string = 'request'
      AND event:context.tool.name::string IN ('create_ticket', 'add_comment', 'close_ticket')
    THEN 'ASK' ELSE 'ALLOW' END,
  'reason', 'This tool changes tickets of the service desk.'
))`;
  OB.seed('gateway', w => {
    if (!w.sample || w.name !== 'bestrun-ml') return; const a = DX.accOf(w); const u = DX.uc(w); const ml = a.uc.cats.bestrun_ml; if (!ml) return;
    const me = (a.users.find(x => x.admin) || {}).mail || S.me.email; const day = (d, h = 10, m = 5) => Math.min(Date.now() - 6e4, Date.UTC(2026, 10, d, h, m)); const mk = (o, d, d2) => ({ owner: me, cmt: '', at: d, by: me, upd: d2 || d, updBy: me, tags: {}, grants: {}, ...o });
    // the tables of the gateway came later than the others, so accounts from before need the right of the admin to read them
    const key = 'system.ai_gateway'; const o = a.uc.ovl[key] = a.uc.ovl[key] || {}; if (!o.grants) o.grants = { [me]: ['USE SCHEMA', 'SELECT'] };
    if (!ml.sch.gateway) {
      const n = 'connections/' + DX.SAM.gw.con;
      ml.sch.gateway = mk({
        n: 'gateway', id: u.gid(), cmt: 'Models and tools for the service desk assistant, with limits and guardrails', tbl: {}, vol: {}, mdl: {}, grants: { 'data-scientists': ['USE SCHEMA', 'EXECUTE'] },
        fn: { ask_before_changes: mk({ n: 'ask_before_changes', id: u.gid(), type: 'SCALAR', lang: 'SQL', params: [{ n: 'event', t: 'variant', cmt: 'What the gateway knows about the call' }], ret: 'variant', body: ASK, det: true, cmt: 'Policy rule: a person has to confirm each tool that changes a ticket' }, day(19, 13, 40)) },
        con: { service_desk_connection: mk({ n: 'service_desk_connection', id: u.gid(), type: 'HTTP', auth: 'BEARER_TOKEN', opt: { host: 'https://mcp.bestrun.example', port: '443', base_path: '/servicedesk' }, cmt: 'Ticket system of the service desk, technical user' }, day(19, 11, 10)) },
        svc: {
          support_chat: mk({ n: 'support_chat', id: CHAT, k: 'model', sus: false, cmt: 'Chat model of the service desk assistant', tags: { team: 'service-desk' }, cfg: { routing: { destinations: [ppt('claude-sonnet-4-6', 80), ppt('gpt-oss-120b', 20)], fallback: { destinations: [ppt('meta-llama-3-3-70b-instruct')] } }, rate_limits: [limit('SERVICE', 60), limit('USER_DEFAULT', 20)], inference_table: { parent: 'schemas/bestrun_ml.gateway', table_name_prefix: 'support_chat', table: 'bestrun_ml.gateway.support_chat_payload' } } }, day(17), day(20, 9, 15)),
          service_desk: mk({ n: 'service_desk', id: DESK, k: 'mcp', sus: false, cmt: 'Search, read and change tickets of the IT service desk', tags: { team: 'service-desk' }, cfg: { source_connection: { name: n }, include_tool_selectors: ['search_tickets', 'get_ticket', 'create_ticket', 'add_comment', 'close_ticket'], rate_limits: [limit('SERVICE', 120)] } }, day(19, 11, 25))
        }
      }, day(17, 9, 50)); u.bump();
    }
    const L = a.uc.spol = a.uc.spol || []; const pol = (n, k, p, svc, at, cmt) => { if (!L.some(x => x.n === n && x.on.p.join('.') === p)) L.push({ id: u.gid(), n, cmt, on: { k, p: p.split('.') }, for: k, to: ['account users'], exc: [], svc: { ...svc, mode: 'ENFORCE', stream_mode: 'FULLY_BUFFERED' }, at, by: me, upd: at, updBy: me }); };
    pol('no-harmful-content', 'MODEL_SERVICE', DX.SAM.gw.chat.f, { builtin: { llm_judge: { guardrail: 'UNSAFE_CONTENT', model_service_name: 'model-services/system.ai.claude-haiku-4-5' } }, phases: ['PRE_CALL'] }, day(20, 9, 15), 'Stops requests with violence, hate or other harmful content');
    pol('confirm-new-tickets', 'MCP_SERVICE', DX.SAM.gw.desk.f, { custom: { sql_function: { function_name: 'functions/bestrun_ml.gateway.ask_before_changes' } }, phases: ['PRE_CALL', 'POST_CALL'], rank: 1 }, day(19, 13, 45), 'A person confirms each change of a ticket');
    pol('hide-personal-data', 'MCP_SERVICE', DX.SAM.gw.desk.f, { builtin: { sensitive_data: { classifiers: ['iban_code', 'email_address', 'phone_number'].map(x => ({ classifier_name: `classifiers/system.data_classification.${x}` })), action: 'MASK' } }, phases: ['POST_CALL'], rank: 2 }, day(19, 14, 5), 'Tickets can contain bank accounts and phone numbers of employees');
    DX.usec.samples(w);
  });
})();
