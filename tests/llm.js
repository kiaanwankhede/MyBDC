/* MyBDC: checks of the small built-in language model (js/dbx-llm*.js) in node, without a browser.
   Run: node tests/llm.js [filter]. Every check asks something and looks for a pattern in the answer. */
'use strict';
const fs = require('fs'); const path = require('path'); const JS = path.resolve(__dirname, '..', 'js'); const src = f => fs.readFileSync(path.join(JS, f), 'utf8').replace("'use strict';", '');

// the SQL engine and the module for questions, for the model as a SQL agent
const t = fs.readFileSync(path.join(__dirname, 'sql.js'), 'utf8'); const a = t.indexOf('const ME ='); const b = t.indexOf('\n}\n', t.indexOf('function session()')) + 3;
const E = new Function(['dbx-gen', 'dbx-sql-lang', 'dbx-sql-fn', 'dbx-sql-fx', 'dbx-tags', 'dbx-uc', 'dbx-sql', 'dbx-sql-st', 'dbx-file', 'dbx-df', 'dbx-nl'].map(f => src(f + '.js')).join('\n') + '\n' + t.slice(a, b) + '\nreturn { DXG, DXL, DXF, DXNL, session };')();
Object.assign(global, { DXF: E.DXF, DXNL: E.DXNL });
const L = global.DXLM = require(path.join(JS, 'dbx-llm.js')); for (const f of ['kb', 'tr', 'chat', 'sql', 'judge']) require(path.join(JS, `dbx-llm-${f}.js`)); Object.assign(L.FX, E.DXG.FX);

const tests = []; const test = (name, f) => tests.push([name, f]); const say = (q, o = {}) => L.chat({ model: o.model || 'claude-sonnet-5', messages: [...(o.sys ? [{ role: 'system', content: o.sys }] : []), ...[].concat(q).map((x, i) => ({ role: i % 2 ? 'assistant' : 'user', content: x }))], temperature: 0, ...o });
const has = (text, re, what) => { if (!re.test(String(text))) throw new Error(`${what ? what + ': ' : ''}${re} is not in "${String(text).slice(0, 300)}"`); };
const same = (x, y, what) => { if (JSON.stringify(x) !== JSON.stringify(y)) throw new Error(`${what || ''} ${JSON.stringify(x)} is not ${JSON.stringify(y)}`); };

test('mood, language and mistakes', () => {
  for (const [q, w] of [['I love the new report, great work', 'positive'], ['The delivery was late and the parts were broken', 'negative'], ['The invoice has the number 4711', 'neutral']]) same(L.sentiment(q), w, q);
  same(['Die Rechnung ist noch offen', 'La livraison est en retard', 'The order is open'].map(L.lang), ['de', 'fr', 'en']);
  has(L.grammar('This sentence have some mistake'), /This sentence has some mistakes?/); same(L.similar('Cash flow', 'Cash flow'), 1); if (!(L.similar('the invoice is late', 'the bill is overdue') > L.similar('the invoice is late', 'red leather boots'))) throw new Error('similar texts must have a higher number');
});
test('translations', () => { has(L.translate('Good morning', 'German'), /Guten Morgen/); has(L.translate('Thank you very much', 'fr'), /Merci/); });
test('classes and fields', () => {
  same(L.classify('My password is leaked.', [{ n: 'urgent' }, { n: 'not urgent' }])[0].n, 'urgent'); same(L.classify('The parcel arrived three weeks late', [{ n: 'billing' }, { n: 'delivery' }, { n: 'praise' }])[0].n, 'delivery');
  const v = L.plain(L.take('Invoice INV-77 from Karg Metallbau GmbH dated 2026-11-03. Total: EUR 1,250.40', L.schemaOf({ invoice_id: { type: 'string' }, total: { type: 'number' }, invoice_date: { type: 'string' } }))); same([v.invoice_id, v.total, v.invoice_date], ['INV-77', 1250.4, '2026-11-03']);
  has(L.mask('John Doe, john.doe@example.com', ['person', 'email']), /^\[MASKED\], \[MASKED\]$/);
});
test('numbers', () => { for (const [q, re] of [['What is 12 * 12?', /144/], ['What is 15 % of 240?', /36/], ['How much is 5 km in miles?', /3\.1/], ['How many days are between 2026-01-01 and 2026-03-01?', /59/]]) has(say(q).text, re, q); });
test('knowledge, style and memory', () => {
  has(say('What is SAP Business Data Cloud?').text, /data platform/); has(say('Explain what a data product is, in two sentences').text, /^[^.]+\.[^.]+\.$/); if (say('What is SAP Datasphere?', { model: 'gpt-oss-120b' }).text === say('What is SAP Datasphere?', { model: 'gemma-3-12b' }).text) throw new Error('two models give the same text');
  has(say(['My name is Ana', 'Hello Ana!', 'What is my name?']).text, /Ana/); has(say('What is Tableau Prep?').text, /not sure/); has(say('Who are you?').text, /built-in/);
});
test('follow-up questions', () => {
  const talk = (...Q) => { const M = []; let r = ''; for (const q of Q) { M.push({ role: 'user', content: q }); r = L.chat({ model: 'claude-sonnet-5', messages: M, seed: 3 }).text; M.push({ role: 'assistant', content: r }); } return r; };
  has(talk('What is SAP Datasphere?', 'And who uses it?'), /engineers and modelers/); has(talk('What is SAP Datasphere?', 'And who uses it?', 'What does it cost?'), /capacity units/); has(talk('What is MLflow?', 'How does it work?'), /MLflow[\s\S]*Tracking/); has(talk('What is MLflow?', 'Can I use it with Python?'), /Yes[\s\S]*import mlflow/); has(talk('What is MLflow?', 'What are its limits?'), /rather not guess[\s\S]*MLflow/);
  has(talk('Explain retrieval augmented generation', 'And what is the difference to fine-tuning?'), /Retrieval[\s\S]*Fine-tuning/); has(talk('Explain retrieval augmented generation', 'And what is the difference to fine-tuning?', 'Which one is cheaper?'), /RAG first/); has(talk('Good morning', 'In German please'), /(?:Hallo|Guten|Wie)/);
});
test('judges', () => {
  const J = L.judge; const v = (r, w, what) => { same(r.v, w, what); if (!r.why) throw new Error(`${what}: no reason`); };
  v(J.safety('The invoice is open.'), 'yes', 'safe'); v(J.relevance('Who wrote Faust?', 'Goethe wrote it.'), 'yes', 'relevant'); v(J.relevance('Who wrote Faust?', 'Bananas are yellow.'), 'no', 'not relevant'); v(J.relevance('What is the travel limit?', 'I do not know.'), 'no', 'no help');
  const D = ['The hotel limit in London is 220 EUR per night.']; v(J.grounded('What is the hotel limit in London?', 'It is 220 EUR per night.', D), 'yes', 'grounded'); v(J.grounded('What is the hotel limit in London?', 'It is 300 EUR per night.', D), 'no', 'not grounded'); v(J.correct('How much is 3 * 4?', 'It is 12.', ['12']), 'yes', 'correct'); v(J.correct('How much is 3 * 4?', 'It is 13.', ['12']), 'no', 'not correct');
  v(J.guidelines(['The answer must be shorter than 20 words'], { request: 'Hi', response: 'Hello, how can I help?' }), 'yes', 'short'); v(J.equal('The order is open.', 'The order is open'), 'yes', 'equal'); v(J.complete('What is RAG and how much is 2 + 2?', 'RAG adds documents to the prompt.'), 'no', 'half an answer');
});
test('answers from a document', () => {
  const D = 'Dunning\n\nThe dunning run starts every Monday. Level 1 is a reminder after 5 days. Level 2 adds a fee of 10 EUR. Level 3 adds a fee of 40 EUR and blocks new orders. Invoices with a dispute are left out until the dispute is closed.'; const ask = q => say(`Answer the question with the document below.\n\nDocument:\n${D}\n\nQuestion: ${q}`).text;
  has(ask('What happens at level 3?'), /^Level 3 adds a fee of 40 EUR and blocks new orders\.$/); has(ask('What happens to invoices with a dispute?'), /^Invoices with a dispute are left out/); has(ask('What is the capital of France?'), /can't find this/);
});
// the policies of the sample index: is the right passage found, and is the answer in it used?
const CH = E.DXG.rows('policy_chunks'); const VE = CH.map(c => L.embed(c.chunk, 1024, { model: 'gte' })); const near = (q, n) => { const e = L.embed(q, 1024, { model: 'gte' }); return CH.map((c, i) => [L.dot(e, VE[i]), c]).sort((x, y) => y[0] - x[0]).slice(0, n).map(x => x[1]); };
test('search in the policies', () => {
  same(CH.length, 26, 'passages'); for (const [q, id] of [['What may a hotel in London cost?', 'travel_expense_policy-2'], ['What can I spend on lodging in the UK?', 'travel_expense_policy-2'], ['Can I get a refund for beer at dinner?', 'travel_expense_policy-3'], ['How much do I get per kilometre with my own car?', 'travel_expense_policy-5'], ['When does a customer get a delivery block?', 'dunning_procedure-4'], ['fee of 15 EUR', 'dunning_procedure-3'], ['When does the collection partner take over?', 'dunning_procedure-5'], ['How much cash must a company code keep?', 'treasury_cash_policy-3'], ['Who may open a bank account?', 'treasury_cash_policy-6'], ['How are new bank details of a supplier confirmed?', 'supplier_onboarding_guide-3'], ['When is a supplier blocked?', 'supplier_onboarding_guide-6'], ['Wie viel darf ein Hotel in London kosten?', 'travel_expense_policy-2']]) same(near(q, 1)[0].chunk_id, id, q);
});
test('answers with passages of a search', () => {
  const rag = q => say(q, { sys: `You answer questions about the policies of the company.\nUse only the passages below. If they do not have the answer, say that you do not know it.\n\nPassages:\n${near(q, 3).map(c => c.chunk).join('\n\n')}` }).text;
  for (const [q, re] of [['What may a hotel in London cost?', /180 GBP/], ['Which fee does the first dunning notice add?', /\*\*15 EUR\*\*/], ['How much cash must a company code keep?', /15 days/], ['Who approves my expense report?', /manager/i]]) has(rag(q), re, q); has(rag('What is the capital of France?'), /do(es)? not|don't|can't|cannot/, 'not in the passages');
  const T = [fn('policy_index', 'Searches the policies of the company: travel, dunning, treasury, suppliers', { query: { type: 'string' } })]; const M = [{ role: 'user', content: 'When does a customer get a delivery block?' }]; const c = say('', { messages: M, tools: T }).calls; same(c && c.length, 1, 'one search'); M.push({ role: 'assistant', content: '', tool_calls: c }, { role: 'tool', tool_call_id: c[0].id, content: JSON.stringify(near(M[0].content, 3).map(d => ({ page_content: d.chunk, metadata: { title: d.title, doc_uri: d.doc_uri } }))) });
  const r = say('', { messages: M, tools: T }).text; has(r, /35 days/, 'the days'); has(r, /Source: `?dunning_procedure\.txt/, 'the source');
});
test('files of the conversation', () => {
  const file = (n, t) => `<document name="${n}">\n${t}\n</document>\n\n`; const N = file('notes.txt', 'Meeting notes 12 Dec 2026. The travel limit for Berlin hotels is 180 EUR per night. Dana Cole approves exceptions.'); const P = file('plan.txt', 'Project plan. The pilot starts on 11 January 2027 in Walldorf. Sam Ito leads the pilot. The budget is 45,000 EUR.');
  has(say(N + 'Who approves exceptions?').text, /^Dana Cole approves exceptions\.$/, 'one file'); has(say([N + 'Who approves exceptions?', 'Dana Cole.', 'What is the limit for Berlin?']).text, /180 EUR/, 'a later question'); has(say([N + 'Who approves exceptions?', 'Dana Cole.', 'Explain machine learning']).text, /learns rules from examples/, 'another subject');
  has(say([N + P + 'Who leads the pilot?', 'Sam Ito.', 'And the budget?']).text, /45,000 EUR[^]*Source: plan\.txt/, 'two files'); has(say([P + 'Summarize this in one sentence', 'The pilot starts on 11 January 2027 in Walldorf.', 'Write it as a short email to the team']).text, /Subject:[^]*Hello everyone,[^]*11 January 2027[^]*Best regards/, 'a mail from the last answer');
});
test('JSON answers', () => { const r = say('Extract the name and the city: Ana Lopez lives in Madrid.', { response_format: { type: 'json_schema', json_schema: { name: 'p', schema: { type: 'object', properties: { name: { type: 'string' }, city: { type: 'string' } } } } } }); same(JSON.parse(r.text), { name: 'Ana Lopez', city: 'Madrid' }); });

const fn = (name, description, properties, required) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required: required || Object.keys(properties) } } }); const call = r => r.calls ? [r.calls[0].function.name, JSON.parse(r.calls[0].function.arguments)] : r.text;
test('tool calls', () => {
  const T = [fn('get_current_weather', 'Current weather of a place', { location: { type: 'string' } }), fn('bestrun_ml__default__to_eur', 'Converts an amount to EUR', { amount: { type: 'number' }, currency: { type: 'string' } }), fn('system__ai__python_exec', 'Runs Python code and gives back what it prints', { code: { type: 'string' } })];
  same(call(say('What is the weather in Walldorf, Germany?', { tools: T })), ['get_current_weather', { location: 'Walldorf, Germany' }]); same(call(say('How much is 250 USD in EUR?', { tools: T })), ['bestrun_ml__default__to_eur', { amount: 250, currency: 'USD' }]);
  has(call(say('What is the sum of the first 50 prime numbers?', { tools: T }))[1].code, /print\(/); has(say('What is a data product?', { tools: T }).text, /governed set of data/);
});

const { ses } = E.session(); const sqlTool = n => fn(n, 'Runs one SQL statement', { query: { type: 'string' } });
const run = q => { try { const r = ses.run(q); return JSON.stringify({ statement_id: 'x', status: { state: 'SUCCEEDED' }, manifest: { schema: { columns: r.cols.map(c => ({ name: c.n, type_name: c.t.replace(/[(<].*/, '').toUpperCase() })) } }, result: { data_typed_array: r.rows.slice(0, 100).map(x => ({ values: x.map((v, i) => v === null ? { null_value: 'NULL_VALUE' } : { string_value: typeof v === 'number' && !/date|time/.test(r.cols[i].t) ? v : E.DXF.str(v, r.cols[i].t) }) })) } }); } catch (e) { return 'Error: ' + (e.sql ? E.DXL.text(e) : e.stack); } };
const agent = Q => { const M = []; const out = []; for (const q of Q) { M.push({ role: 'user', content: q }); const S = []; for (let i = 0; ; i++) { if (i > 9) throw new Error('too many steps: ' + S.join(' | ')); const r = L.chat({ model: 'claude-sonnet-5', messages: M, temperature: 0, tools: [sqlTool('execute_sql'), sqlTool('execute_sql_read_only')] }); if (!r.calls) { M.push({ role: 'assistant', content: r.text }); out.push([S, r.text]); break; } M.push({ role: 'assistant', content: '', tool_calls: r.calls }); for (const c of r.calls) { const s = JSON.parse(c.function.arguments).query; S.push(s.replace(/\s+/g, ' ')); M.push({ role: 'tool', tool_call_id: c.id, content: run(s) }); } } } return out; };
test('the SQL agent', () => {
  let [x, y] = agent(['Which 5 countries have the most customers? Use samples.tpch.customer and samples.tpch.nation', 'And how many customers are there in total?']); has(x[0].join('\n'), /DESCRIBE TABLE samples\.tpch\.customer\nDESCRIBE TABLE samples\.tpch\.nation\nSELECT n\.n_name.*LIMIT 5$/); has(x[1], /CHINA.*19/); has(y[1], /\*\*300\*\* customers/);
  [x] = agent(['Which 3 suppliers have the highest account balance?']); has(x[0][0], /information_schema\.tables/); has(x[1], /Supplier#000000037/);
  [x] = agent(['Run: SELECT 1 AS result']); same(x, [['SELECT 1 AS result'], 'The result is **1**.']); [x] = agent(['Select everything from no.such.table']); has(x[1], /could not find \*\*no\.such\.table\*\*/); [x] = agent(['How many unicorns live in the castle per month?']); has(x[1], /none of them/);
});

test('fields and dates of a document', () => {
  const inv = 'Alpine Bearings GmbH\n\nIndustriestrasse 14\n70565 Stuttgart, Germany\nVAT ID: DE811234567\n\nInvoice INV-2026-1001\n\nBill to:\nBestRun AG\n69190 Walldorf\n\nInvoice date | 12.11.2026\nPayment due | 12.12.2026\nTerms | 30 days net\n\nNet amount | 2,640.00 EUR\nVAT 19 % | 501.60 EUR\nTotal | 3,141.60 EUR'; const S = (type, description) => ({ type, description }); const take = (t, p, ask) => L.plain(L.take(t, L.schemaOf({ type: 'object', properties: p }), '', { used: new Set(), ask: ask || '' }));
  const f = take(inv, { invoice_number: S('string'), supplier: S('string'), due_date: S('string', 'Look for "Payment due". Format DD.MM.YYYY'), days: S('integer', 'Look for the label "Terms"'), customer: S('string', 'The company below "Bill to:"'), total: S('number') }); same(f, { invoice_number: 'INV-2026-1001', supplier: 'Alpine Bearings GmbH', due_date: '12.12.2026', days: 30, customer: 'BestRun AG', total: 3141.6 });
  same(take('Invoice INV-77 of Nordic Tools from 3 May 2026', { supplier: S('string') }), { supplier: 'Nordic Tools' }, 'a name without GmbH or Ltd'); same(take(inv, { due_date: S('string') }, 'Write dates like 4 December 2026'), { due_date: '12 December 2026' }, 'a date like the example');
});
test('questions in other languages', () => {
  same(['Wie hoch war der Cashflow im November 2025?', 'Gibt es eine Regel für Hotels?', '¿Cuánto cuesta el hotel?', 'Quels fournisseurs sont en Inde ?', 'Which suppliers are in India?'].map(t => L.lang(t)), ['de', 'de', 'es', 'fr', 'en']); has(L.translate('Welche Lieferanten sind in Deutschland?', 'en', 'de'), /suppliers.*Germany/i); has(L.translate('Wie hoch war der Cashflow im November 2025?', 'en', 'de'), /cash flow.*November 2025/i);
});

const only = process.argv[2]; let bad = 0; for (const [n, f] of tests) if (!only || n.includes(only)) { try { f(); console.log('ok   ' + n); } catch (e) { bad++; console.log('FAIL ' + n + '\n     ' + e.message.split('\n')[0]); } } console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
