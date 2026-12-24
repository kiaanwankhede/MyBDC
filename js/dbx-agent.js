/* Playground > Export: the chat (model, system prompt, tools, parameters) becomes an agent in the workspace.
   A folder in Home gets the notebook "driver". It writes the agent as code into agent.py, tests it, logs it with MLflow, evaluates it, registers it in
   Unity Catalog and deploys it. PG.exportBtn(c, P, slot) is the button in the bar of a chat, PG.agentCells(w, P) gives the cells of the notebook.
   TL.kinds[k].agent(tools) -> { imp, code, log, imp2 } writes the Python code for tools of one kind. */
(() => {
  const { btn, note } = DX; const PG = DX.play; const TL = DX.tool; const SV = DX.srv; const OB = DX.ob; const NB = DX.nb; const FM = DX.fm;
  // a value as Python code
  const py = (v, pad = '') => { const deep = pad + '    '; if (v === null || v === undefined) return 'None'; if (v === true) return 'True'; if (v === false) return 'False'; if (typeof v !== 'object') return JSON.stringify(v);
    const L = Array.isArray(v) ? v.map(x => py(x, deep)) : Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${py(x, deep)}`); const [a, b] = Array.isArray(v) ? '[]' : '{}'; const line = a + L.join(', ') + b; return line.length + pad.length < 90 && !line.includes('\n') ? line : `${a}\n${L.map(x => deep + x + ',\n').join('')}${pad}${b}`; };
  const long = s => `"""${s.replace(/\\/g, '\\\\').replace(/"""/g, '\\"\\"\\"').replace(/"$/, '\\"')}"""`;
  const KW = new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' ')); const ident = s => { const t = s.replace(/\W/g, '_').replace(/^(\d)/, '_$1') || 'tool'; return KW.has(t) ? t + '_' : t; };

  /* ---------- the tools ----------
     off: tools that are switched off in the chat stay out */
  const part = {
    uc: L => ({ imp: ['DatabricksFunctionClient', 'UCFunctionToolkit'], code: `# ---------- functions of Unity Catalog ----------
# TODO: add or remove functions. "catalog.schema.*" stands for all functions of a schema
UC_FUNCTIONS = ${py(L.map(t => (t.p.split('.').length === 2 ? t.p + '.*' : t.p)))}

functions = DatabricksFunctionClient()


def run_function(name):
    def run(**arguments):
        result = functions.execute_function(name, arguments)
        return f"Error: {result.error}" if result.error else result.value

    return run


for spec in UCFunctionToolkit(function_names=UC_FUNCTIONS).tools:
    add_tool(spec, run_function(spec["function"]["name"].replace("__", ".")))
`, from: ['UC_FUNCTIONS'], imp2: ['from databricks_openai import UCFunctionToolkit'], res: ['DatabricksFunction'], log: `
# the functions of Unity Catalog that the agent calls
for tool in UCFunctionToolkit(function_names=UC_FUNCTIONS).tools:
    resources.append(DatabricksFunction(function_name=tool["function"]["name"].replace("__", ".")))
` }),
    mcp: (L, w, P) => { const sql = L.some(t => t.id === 'sql'); const T = sql ? tables(P) : []; const h = sql && DX.wh.list(w)[0]; return { imp: ['McpServerToolkit'], sdk: true, code: `# ---------- MCP servers of the workspace ----------
# TODO: add or remove servers: a short name and the address
HOST = WorkspaceClient().config.host
MCP_SERVERS = {
${L.map(t => `    ${JSON.stringify(t.id.split('/').pop().replace(/\W+/g, '_'))}: f"{HOST}/api/2.0/mcp/${t.id.split('/').map((x, i) => (i && t.id.startsWith('functions') ? x.replace(/\./g, '/') : x)).join('/')}",\n`).join('')}}

for name, url in MCP_SERVERS.items():
    for tool in McpServerToolkit(name=name, url=url).get_tools():
        add_tool(tool.spec, tool.execute)
`, from: ['MCP_SERVERS'], imp2: ['from databricks_mcp import DatabricksMCPClient'], res: sql ? ['DatabricksSQLWarehouse', 'DatabricksTable'] : [], log: `
# what the MCP servers need
for url in MCP_SERVERS.values():
    resources += DatabricksMCPClient(server_url=url).get_databricks_resources()
${sql ? `
# TODO: the server "sql" runs its statements on a warehouse. Name the warehouse and all tables that the agent may read
resources.append(DatabricksSQLWarehouse(warehouse_id=${JSON.stringify(h ? h.id : '<warehouse id>')}))
for table in ${py(T.length ? T : ['samples.nyctaxi.trips'])}:
    resources.append(DatabricksTable(table_name=table))
` : ''}` }; },
    def: (L, w, P) => ({ imp: [], code: `# ---------- own functions ----------
# TODO: the Playground knew only the descriptions of these functions. Write their code
${L.map(({ d }) => { const S = (d.parameters || {}).properties || {}; const R = new Set((d.parameters || {}).required || []); const A = Object.keys(S); const K = [...A.filter(a => R.has(a)).map(ident), ...A.filter(a => !R.has(a)).map(a => ident(a) + '=None')]; const was = given(P, d.name); return `def ${ident(d.name)}(${K.join(', ')}):
    """${String(d.description || d.name).replace(/\\/g, '\\\\').replace(/"/g, "'").replace(/\s+/g, ' ').trim()}"""
    ${was === null ? `return "TODO: write the code of ${ident(d.name)}"` : `return ${JSON.stringify(was)}  # the result that you typed in the Playground`}


add_tool({"type": "function", "function": ${py(d)}}, ${ident(d.name)})
`; }).join('\n\n')}` }) };
  Object.entries(part).forEach(([k, f]) => { if (TL.kinds[k]) TL.kinds[k].agent = f; });
  // the tables that the chat has read with the SQL server
  const tables = P => { const out = new Set(); P.msgs.forEach(m => (m.rounds || []).forEach(R => R.calls.forEach(k => { let a = {}; try { a = JSON.parse(k.args); } catch (e) { /* no table */ } const q = a.query || a.statement || ''; for (const m2 of String(q).matchAll(/\b(?:from|join)\s+((?:`[^`]+`|[\w$-]+)(?:\s*\.\s*(?:`[^`]+`|[\w$-]+)){2})/gi)) { const n = m2[1].replace(/`/g, '').replace(/\s*\.\s*/g, '.'); if (!/\.information_schema\./i.test(n)) out.add(n); } }))); return [...out]; };
  // the last result that the person typed in for a function
  const given = (P, name) => { let v = null; P.msgs.forEach(m => (m.rounds || []).forEach(R => R.calls.forEach(k => { if (k.name === name && k.hand && k.st === 'ok') v = String(k.out); }))); return v; };

  /* ---------- agent.py ---------- */
  const code = (w, P, K) => { const prm = { ...P.prm }; if (prm.top_k !== undefined) { prm.extra_body = { top_k: prm.top_k }; delete prm.top_k; } const imp = ['DatabricksOpenAI', ...K.flatMap(k => k.imp)].sort((a, b) => a.localeCompare(b)); return `import json
from typing import Generator
from uuid import uuid4

import mlflow
from databricks_openai import ${imp.join(', ')}
${K.some(k => k.sdk) ? 'from databricks.sdk import WorkspaceClient\n' : ''}from mlflow.entities import SpanType
from mlflow.pyfunc import ResponsesAgent
from mlflow.types.responses import (
    ResponsesAgentRequest,
    ResponsesAgentResponse,
    ResponsesAgentStreamEvent,
    output_to_responses_items_stream,
    to_chat_completions_input,
)

# The endpoint of the language model. TODO: try other models too and compare their results in the evaluation
LLM_ENDPOINT_NAME = ${JSON.stringify(P.ep)}
LLM_PARAMETERS = ${py(prm)}

# TODO: describe what the agent is for, how it answers and what it must not do
SYSTEM_PROMPT = ${long(P.sys || 'You are a helpful assistant.')}

# After so many questions to the model the agent stops, even if the model still wants to call tools
MAX_ROUNDS = 10

# name of a tool -> (its description for the model, the function that runs it)
TOOLS = {}


def add_tool(spec, run):
    TOOLS[spec["function"]["name"]] = (spec, run)

${K.length ? '\n' + K.map(k => k.code).join('\n\n') : `
# TODO: the agent has no tools yet. Add functions of Unity Catalog, MCP servers or own Python functions with add_tool
`}

class ToolAgent(ResponsesAgent):
    """Asks the model, runs the tools that it wants, and asks again until the model answers with text."""

    def __init__(self, endpoint, instructions):
        self.endpoint = endpoint
        self.instructions = instructions
        self.client = DatabricksOpenAI()

    def _ask_model(self, messages, calls):
        """Gives the text of the answer piece by piece and puts the tool calls together: a model can want several at once."""
        options = dict(LLM_PARAMETERS)
        if TOOLS:
            options["tools"] = [spec for spec, _ in TOOLS.values()]
        stream = self.client.chat.completions.create(
            model=self.endpoint, messages=to_chat_completions_input(messages), stream=True, **options
        )
        for chunk in stream:
            chunk = chunk.to_dict()
            for choice in chunk["choices"]:
                for part in choice["delta"].pop("tool_calls", None) or []:
                    call = calls.setdefault(part["index"], {"id": "", "name": "", "arguments": ""})
                    call["id"] = part.get("id") or call["id"]
                    call["name"] += part["function"].get("name") or ""
                    call["arguments"] += part["function"].get("arguments") or ""
            yield chunk

    def _run_tool(self, name, arguments):
        with mlflow.start_span(name=name, span_type=SpanType.TOOL) as span:
            span.set_inputs(arguments)
            try:
                result = TOOLS[name][1](**json.loads(arguments or "{}"))
            except Exception as e:  # the model gets the text of the error and can try something else
                result = f"Error: {e}"
            text = result if isinstance(result, str) else json.dumps(result, default=str)
            span.set_outputs(text)
            return text

    def predict(self, request: ResponsesAgentRequest) -> ResponsesAgentResponse:
        items = [e.item for e in self.predict_stream(request) if e.type == "response.output_item.done"]
        return ResponsesAgentResponse(output=items, custom_outputs=request.custom_inputs)

    def predict_stream(self, request: ResponsesAgentRequest) -> Generator[ResponsesAgentStreamEvent, None, None]:
        messages = [{"role": "system", "content": self.instructions}]
        messages += [item.model_dump() for item in request.input]
        for _ in range(MAX_ROUNDS):
            new, calls = [], {}
            yield from output_to_responses_items_stream(self._ask_model(messages, calls), new)
            for call in calls.values():
                item = self.create_function_call_item(str(uuid4()), call["id"], call["name"], call["arguments"])
                new.append(item)
                yield ResponsesAgentStreamEvent(type="response.output_item.done", item=item)
            messages += new
            if not calls:
                return
            for call in calls.values():
                text = self._run_tool(call["name"], call["arguments"])
                item = self.create_function_call_output_item(call["id"], text)
                messages.append(item)
                yield ResponsesAgentStreamEvent(type="response.output_item.done", item=item)
        text = f"I stopped after {MAX_ROUNDS} rounds without a final answer."
        yield ResponsesAgentStreamEvent(type="response.output_item.done", item=self.create_text_output_item(text, str(uuid4())))


# traces show each question to the model and each tool
mlflow.openai.autolog()
AGENT = ToolAgent(LLM_ENDPOINT_NAME, SYSTEM_PROMPT)
# tells MLflow which object in this file is the model
mlflow.models.set_model(AGENT)
`; };

  // agent.py and what the logging needs: { t: the file, imp, from, res, log }. Genie Code writes agents with it too
  PG.agentParts = (w, P) => { const T = (P.tools || []).filter(t => !t.off && TL.kinds[t.k] && TL.kinds[t.k].agent); const K = [...new Set(T.map(t => t.k))].map(k => TL.kinds[k].agent(T.filter(t => t.k === k), w, P)); return { t: code(w, P, K), res: [...new Set(['DatabricksServingEndpoint', ...K.flatMap(k => k.res || [])])].sort(), from: ['LLM_ENDPOINT_NAME', ...K.flatMap(k => k.from || [])], imp: [...new Set(K.flatMap(k => k.imp2 || []))], log: K.map(k => k.log || '').join('') }; };

  /* ---------- the notebook ---------- */
  PG.agentCells = (w, P) => {
    const E = SV.get(w, P.ep); const m = FM.get(P.ep); const T = (P.tools || []).filter(t => !t.off && TL.kinds[t.k] && TL.kinds[t.k].agent); const Q = PG.agentParts(w, P); const n = E ? TL.all(w, P.tools).length : 0;
    const first = P.msgs.find(x => x.r === 'user' && x.t && x.t.trim()); const ask = first ? first.t.trim().replace(/\s+/g, ' ').slice(0, 400) : T.some(t => t.k === 'uc' && /python_exec$|^system\.ai$/.test(t.p)) ? 'What is the sum of the first 20 prime numbers? Calculate it with Python.' : 'What can you help me with?'; const msg = `[{"role": "user", "content": ${JSON.stringify(ask)}}]`;
    const md = t => ({ t: '%md\n' + t }); const cell = (t, ti) => ({ t, ...(ti ? { ti } : {}) });
    return [
      md(`# Agent from the Playground
This notebook turns the chat that you exported into an agent on a Model Serving endpoint. It works with the model **${m ? m.n : P.ep}** (\`${P.ep}\`)${n ? ` and ${n === 1 ? 'one tool' : n + ' tools'}` : ''}.

1. Define the agent in the file \`agent.py\`
2. Test it here and look at its traces
3. Log it as an MLflow model, together with the resources that it needs
4. Evaluate its answers with judges
5. Load the logged model the way an endpoint does it
6. Register it in Unity Catalog
7. Deploy it

**Before you start**
- Places marked with **TODO** need you: fill them in or adapt them.
- You need a schema in Unity Catalog in which you may create models (\`USE CATALOG\`, \`USE SCHEMA\`, \`CREATE MODEL\`).
- The agent can answer a little differently from the chat in the Playground. Test it and evaluate it before other people use it.`),
      cell(`%pip install -U -qqqq databricks-openai databricks-agents mlflow-skinny[databricks]
dbutils.library.restartPython()`),
      md(`## 1. Define the agent
The next cell writes the file \`agent.py\` next to this notebook. MLflow logs this file later instead of an object in memory (*models from code*), so everything that the agent needs has to be in it.

The class \`ResponsesAgent\` of MLflow gives the agent an interface that the Playground, the evaluation and Model Serving understand.`),
      cell('%%writefile agent.py\n' + Q.t),
      md(`## 2. Test the agent
Restart Python after each change of \`agent.py\`. Otherwise the notebook goes on with the old code.

The trace below a cell shows what the agent did: the questions to the model, the tools with their inputs and outputs, and the time that each step took.`),
      cell('dbutils.library.restartPython()'),
      cell(`from agent import AGENT

result = AGENT.predict({"input": ${msg}})
print(result.output[-1].content[0]["text"])`),
      cell(`# the same agent, piece by piece: applications show the answer while it is written
for event in AGENT.predict_stream({"input": ${msg}}):
    print(event.model_dump(exclude_none=True))`),
      md(`## 3. Log the agent with MLflow
On an endpoint the agent does not run with your permissions. It gets short-lived credentials for the **resources** in this list and for nothing else. A resource that is missing here is the usual reason why an agent works in the notebook and fails on its endpoint.`),
      cell(`import mlflow
from agent import ${Q.from.join(', ')}
${Q.imp.length ? Q.imp.join('\n') + '\n' : ''}from mlflow.models.resources import ${Q.res.join(', ')}

resources = [DatabricksServingEndpoint(endpoint_name=LLM_ENDPOINT_NAME)]
${Q.log}
with mlflow.start_run(run_name="agent"):
    logged_agent = mlflow.pyfunc.log_model(
        name="agent",
        python_model="agent.py",
        resources=resources,
        pip_requirements=["databricks-openai"],
    )
print(logged_agent.model_uri)`),
      md(`## 4. Evaluate the agent
Judges (scorers) read each question with its answer and give a rating with a reason. The results are in the experiment of this notebook under **Evaluation runs**.

**TODO:** add questions that your users really ask, and expected facts for the judge \`Correctness\`.`),
      cell(`import mlflow
from agent import AGENT
from mlflow.genai.scorers import RelevanceToQuery, Safety

# TODO: more questions. "expectations" is optional: {"expected_facts": ["..."]} is what the scorer Correctness reads
questions = [
    {"inputs": {"input": ${msg}}},
]

evaluation = mlflow.genai.evaluate(
    data=questions,
    predict_fn=lambda input: AGENT.predict({"input": input}),
    scorers=[RelevanceToQuery(), Safety()],  # TODO: add scorers that fit to your use case
)
evaluation.metrics`),
      md(`## 5. Load the logged model
This is the last check before the deployment: MLflow loads the logged model with its requirements and sends it a request.`),
      cell(`mlflow.models.predict(
    model_uri=logged_agent.model_uri,
    input_data={"input": [{"role": "user", "content": "Hello!"}]},
    env_manager="uv",
)`),
      md(`## 6. Register the agent in Unity Catalog
**TODO:** fill in the catalog, the schema and a name for the model.`),
      cell(`mlflow.set_registry_uri("databricks-uc")

# TODO: where the model belongs
catalog = ""
schema = ""
model_name = ""
assert catalog and schema and model_name, "Fill in catalog, schema and model_name first."

UC_MODEL_NAME = f"{catalog}.{schema}.{model_name}"
registered = mlflow.register_model(model_uri=logged_agent.model_uri, name=UC_MODEL_NAME)`),
      md(`## 7. Deploy the agent
\`agents.deploy\` creates a serving endpoint for the model. When you run it again with a new version, the same endpoint takes over the new version and moves its traffic there.`),
      cell(`from databricks import agents

deployment = agents.deploy(UC_MODEL_NAME, registered.version, scale_to_zero=True, tags={"endpointSource": "playground"})
print(deployment.endpoint_name)`),
      md(`## Next steps
- Wait until the endpoint is **Ready**, then chat with it: Playground, select the endpoint \`agents_...\`.
- Look at the traces of the endpoint: they go to the experiment of this notebook.
- Let others use the agent: give them **Can Query** in the permissions of the endpoint.
- Call it from an application with the OpenAI client: \`client.responses.create(model="<endpoint name>", input=[...])\`.
- Improve it: change \`agent.py\`, then test, log, evaluate, register and deploy again.`),
    ];
  };

  const two = n => String(n).padStart(2, '0');
  PG.exportBtn = (c, P, slot) => btn('Export', () => {
    const w = c.ws; const home = OB.home(w, DX.me(w)); const d = new Date(); const name = OB.free(w, home.id, `playground-agent-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`);
    const f = OB.mk(w, 'folder', { n: name, p: home.id }); DX.audit(w, 'workspace', 'mkdirs', { path: OB.path(w, f) });
    const o = NB.make(w, { p: f.id, n: 'driver', lang: 'python', cells: PG.agentCells(w, P).map(x => { const k = NB.cell(x.t); if (x.ti) k.ti = x.ti; return k; }) }); save();
    DX.goThen(OB.href(w, o), () => note('Agent exported', `The notebook <b class="i">driver</b> is in the folder ${esc(OB.short(w, f))}. Look for TODO before you run it.`, 'ok'));
  }, { icon: 'file-output', k: 'ghost', id: 'pgExp' + slot, tip: 'Save this chat as an agent in a notebook', cls: 'pgex' });
})();
