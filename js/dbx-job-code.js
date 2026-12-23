/* A job as code (page jobs/<id>/code): its settings as YAML, Python and JSON, and the editor for the YAML text.
   The YAML text has the form of a bundle: resources > jobs > <key> > settings. JB.validate checks it, and a mistake is shown at its line.
   JB.asCode(w, J, edit) opens the page, JB.codePage(c, J) draws it. */
'use strict';
(() => {
  const { on, btn, seg, svg, note, ask, head } = DX; const JB = DX.jobs; const OB = DX.ob; const { SPEC } = JB;
  // what the page shows, per job: { tab, py, js, edit, v (text in the editor), src (text at the start), upd (last change of the job at the start), err: { m, line } }
  const ST = {}; const stOf = J => ST[J.id] || (ST[J.id] = { tab: 'yaml', py: 'sdk', js: 'create', edit: false, v: '', src: '', upd: '', err: null });
  const dirty = V => V.edit && V.v !== V.src;

  /* ---------- the texts ---------- */
  // settings without the fields that say nothing
  const idle = (k, v) => (k === 'timeout_seconds' && !v) || (k === 'run_if' && v === 'ALL_SUCCESS') || (v && typeof v === 'object' && !Object.keys(v).length);
  const lean = (y, v) => { if (y[0] === '[' && Array.isArray(v)) return v.map(z => lean(y.slice(1, -1), z)); const F = SPEC[y]; if (!F || !v || typeof v !== 'object') return v; return Object.fromEntries(Object.entries(v).map(([k, z]) => [k, F[k] ? lean(F[k], z) : z]).filter(([k, z]) => !idle(k, z))); };
  const settings = J => lean('JOB', JB.rest(J));
  // the name of the job as a name for a program
  const keyOf = J => { const k = J.set.name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\W+/g, '_').replace(/^_+|_+$/g, ''); return !k ? 'my_job' : /^\d/.test(k) ? '_' + k : k; };
  const yaml = J => Yaml.write({ resources: { jobs: { [keyOf(J)]: settings(J) } } });
  const py = (v, p = '') => { const q = p + '    '; const all = (a, L, b) => L.length ? `${a}\n${L.map(z => q + z + ',\n').join('')}${p}${b}` : a + b; if (v === null) return 'None'; if (v === true) return 'True'; if (v === false) return 'False'; if (Array.isArray(v)) return all('[', v.map(z => py(z, q)), ']'); if (typeof v === 'object') return all('{', Object.entries(v).map(([k, z]) => `${JSON.stringify(k)}: ${py(z, q)}`), '}'); return JSON.stringify(v); };
  const python = (J, how) => {
    const k = keyOf(J); const body = `${k} = Job.from_dict(\n    ${py(settings(J), '    ')}\n)\n`; if (how === 'bundle') return `from databricks.bundles.jobs import Job\n\n\n${body}`;
    return `from databricks.sdk import WorkspaceClient\nfrom databricks.sdk.service.jobs import JobSettings as Job\n\n${body}\nw = WorkspaceClient()\nw.jobs.reset(job_id=${J.id}, new_settings=${k})\n# To make a new job of it instead: w.jobs.create(**${k}.as_shallow_dict())\n`; };
  const json = (w, J, how) => JSON.stringify(how === 'get' ? JB.answer(w, J) : how === 'reset' ? { job_id: Number(J.id), new_settings: settings(J) } : settings(J), null, 2) + '\n';
  const textOf = (w, J, V) => V.tab === 'yaml' ? yaml(J) : V.tab === 'python' ? python(J, V.py) : json(w, J, V.js);

  /* ---------- the check ---------- */
  // { set, acl, name } or { m, line }
  const check = (w, J, text) => {
    let y; try { y = Yaml.parse(text); } catch (e) { if (!e.yaml) throw e; return { m: e.message, line: e.line }; }
    const v = y.v; const map = x => !!x && typeof x === 'object' && !Array.isArray(x); const no = (m, p) => ({ m, line: y.at(p) }); const form = 'The text needs the form resources > jobs > name of the job > settings.';
    if (!map(v) || !map(v.resources)) return no(form, []); const other = Object.keys(v).find(k => k !== 'resources'); if (other) return no(`Unknown field ${other}. ${form}`, [other]); const far = Object.keys(v.resources).find(k => k !== 'jobs'); if (far) return no(`Only the resource jobs is possible here, not ${far}.`, ['resources', far]); if (!map(v.resources.jobs)) return no(form, ['resources', 'jobs']);
    const L = Object.keys(v.resources.jobs); const at = ['resources', 'jobs', L[0]]; if (L.length !== 1) return no(L.length ? 'The text has more than one job. This editor changes one job only.' : form, L.length ? ['resources', 'jobs', L[1]] : ['resources', 'jobs']); const s = v.resources.jobs[L[0]]; if (!map(s)) return no('The settings of the job are missing.', at);
    // bundles call the list of rights permissions, with other names for the levels' field
    const { permissions, ...rest } = s; if (permissions !== undefined) { if (!Array.isArray(permissions)) return no('permissions must be a list.', [...at, 'permissions']); rest.access_control_list = permissions.map(z => { if (!map(z)) return z; const { level, ...q } = z; return level === undefined ? q : { ...q, permission_level: level }; }); }
    try { const { access_control_list: acl, deployment, edit_mode, ...set } = JB.validate(w, rest, { strict: p => y.raw([...at, ...p]), J }); if (!set.name) set.name = J.set.name; return { set, acl }; } catch (e) { if (!e.path) throw e; const p = e.path[0] === 'access_control_list' ? ['permissions', ...e.path.slice(1)] : e.path; return no(e.message, [...at, ...p]); } };

  /* ---------- fields and values that fit at the cursor ---------- */
  const TOP = { resources: { jobs: { '*': 'JOB' } } };
  // the columns of a line: list signs, then the key
  const parts = s => { const m = /^(\s*)((?:- +)*)(.*)$/.exec(s); const col = m[1].length; const dash = [...m[2]].flatMap((x, i) => x === '-' ? [col + i] : []); const rest = m[3]; const k = /^("[^"]*"|'[^']*'|[^\s:#][^:#]*?)\s*:(?=\s|$)\s*(.*)$/.exec(rest); return { dash, at: col + m[2].length, key: k ? k[1].replace(/^["']|["']$/g, '') : '', val: k ? k[2].replace(/(^|\s)#.*$/, '').trim() : '', empty: !rest.trim() || /^\s*#/.test(s) }; };
  // where a place of the text is: { path (names, [] for an item of a list), used (keys that are already in this group), col }
  const spot = (doc, pos) => {
    const l = doc.lineAt(pos); const me = parts(l.text.slice(0, pos - l.from).replace(/^(\s*)-$/, '$1- ')); const path = []; const used = new Set(); let d = me.at; const own = d; let here = true; let list = false; const step = L => { [...L].reverse().forEach(x => { if (x < d) { path.unshift('[]'); d = x; list = true; here = false; } }); }; step(me.dash);
    for (let n = l.number - 1; n > 0 && (d > 0 || list); n--) { const x = parts(doc.line(n).text); if (x.empty) continue; if (x.key && x.at === d && !list) { if (here) used.add(x.key); step(x.dash); continue; } if (x.key && !x.val && (x.at < d || (list && x.at === d))) { path.unshift(x.key); d = x.at; list = false; here = false; step(x.dash); } }
    for (let n = l.number + 1; n <= doc.lines; n++) { const x = parts(doc.line(n).text); if (x.empty) continue; if (x.dash.length ? x.dash[0] < own : x.at < own) break; if (x.key && x.at === own && !x.dash.length) used.add(x.key); }
    return { path, used, col: own }; };
  const typeAt = path => { let t = TOP; for (const p of path) { if (typeof t === 'string') { if (p === '[]') { if (t[0] !== '[') return null; t = t.slice(1, -1); } else if (SPEC[t]) t = SPEC[t][p]; else return null; } else t = p === '[]' ? null : t[p] || t['*']; if (!t) return null; } return t; };
  const names = (doc, k) => [...new Set([...doc.toString().matchAll(new RegExp(`^\\s*(?:- +)*${k}:\\s*["']?([\\w.-]+)`, 'gm'))].map(m => m[1]))];
  const mine = (w, ok) => Object.values(OB.all(w)).filter(o => ok(o) && !o.sys && !OB.binned(w, o) && OB.lvl(w, o) > 0); const files = (w, ok) => mine(w, ok).map(o => { const p = OB.path(w, o); return { l: p, v: p }; }); const things = (w, t) => mine(w, o => o.t === t).map(o => ({ l: o.n, v: o.id, d: o.id }));
  // values for the field k of the group y
  const values = (w, J, doc, y, k) => {
    const t = SPEC[y] && SPEC[y][k]; if (t && t[0] === '=') return t.slice(1).split('|').map(v => ({ l: v, v })); if (t === 'b') return ['true', 'false'].map(v => ({ l: v, raw: v }));
    if (k === 'warehouse_id') return DX.wh.list(w).map(h => ({ l: h.name, v: h.id, d: h.id })); if (k === 'notebook_path') return files(w, o => o.t === 'notebook'); if (k === 'python_file') return files(w, o => o.t === 'file' && /\.py$/.test(o.n)); if (k === 'query_id' || k === 'sql_query_id') return things(w, 'query'); if (k === 'alert_id') return things(w, 'alert');
    if (k === 'job_id') return JB.all(w).filter(z => !z.hid && z.id !== J.id && JB.lvl(w, z)).map(z => ({ l: z.set.name, d: z.id, ...(y === 'RUNJOB' ? { raw: z.id } : { v: z.id }) })); if (k === 'environment_key' && y === 'TASK') return names(doc, 'environment_key').map(v => ({ l: v, v })); if (k === 'task_key' && y === 'DEPENDENCY') return names(doc, 'task_key').map(v => ({ l: v, v })); if (k === 'outcome') return ['true', 'false'].map(v => ({ l: v, v }));
    if (k === 'timezone_id') return DX.sched.zones().map(z => ({ l: z.v || z, v: z.v || z })); if (k === 'budget_policy_id') return DX.pol.list(w).map(p => ({ l: p.n, v: p.id, d: p.id })); if (k === 'id' && y === 'HOOK') return DX.dests(w).map(z => ({ l: z.n, v: z.id, d: z.id })); if (k === 'service_principal_name') return DX.accOf(w).sps.map(z => ({ l: z.name, v: z.id, d: z.id })); if (k === 'user_name') return DX.accOf(w).users.filter(u => u.active).map(u => ({ l: u.mail, v: u.mail }));
    if (k === 'environment_version') return ['5', '4', '3', '2', '1'].map(v => ({ l: v, v })); if (k === 'permission_level' || k === 'level') return ['CAN_VIEW', 'CAN_MANAGE_RUN', 'CAN_MANAGE', 'IS_OWNER'].map(v => ({ l: v, v })); return []; };
  const WHAT = t => t[0] === '[' ? 'list' : t[0] === '{' || SPEC[t] ? 'group' : { s: 'text', n: 'number', i: 'number', b: 'true or false' }[t] || (t[0] === '=' ? 'one of a list' : ''); const HIDE = new Set(['job_clusters', 'new_cluster', 'existing_cluster_id', 'job_cluster_key', 'libraries', 'dashboard', 'deployment', 'edit_mode', 'git_snapshot', 'job_source', 'maintenance_window', 'on_maintenance_start', 'on_maintenance_complete', 'access_control_list', 'usage_policy_id', 'client', 'format', 'trigger', 'schedule', 'continuous']);
  const complete = (w, J) => x => {
    const doc = x.state.doc; const l = doc.lineAt(x.pos); const h = l.text.slice(0, x.pos - l.from); if (/(^|\s)#/.test(h)) return null; const m = /^(\s*(?:- +)*)([\w.-]+):\s+["']?([^"']*)$/.exec(h); const again = v => setTimeout(() => CM.startCompletion(v), 0);
    if (m) { const { path } = spot(doc, l.from + m[1].length); const y = typeAt(path); const L = typeof y === 'string' ? values(w, J, doc, y, m[2]) : []; if (!L.length) return null; const from = l.from + /:\s+/.exec(h).index + /:\s+/.exec(h)[0].length; return { from, options: L.map(o => ({ label: o.l, detail: o.d || '', type: 'type', apply: o.raw || Yaml.word(String(o.v)) })), validFor: /^[^\n]*$/ }; }
    const k = /^\s*(?:- *)*([\w]*)$/.exec(h); if (!k || (!k[1] && !x.explicit && !/^\s+(- )?$/.test(h))) return null; const { path, used, col } = spot(doc, x.pos - k[1].length); let t = typeAt(path); if (!t) return null; let item = ''; if (typeof t === 'string' && t[0] === '[' && SPEC[t.slice(1, -1)]) { t = t.slice(1, -1); item = '- '; } const F = typeof t === 'string' ? SPEC[t] : t['*'] ? null : t; if (!F) return null; const pad = ' '.repeat(col + item.length + 2); const busy = t === 'TASK' && [...used].some(u => /_task$/.test(u));
    const L = Object.keys(F).filter(f => !(item ? false : used.has(f)) && !(typeof t === 'string' && HIDE.has(f) && !(f === 'schedule' || f === 'continuous' ? t === 'JOB' || t === 'ANYTRIGGER' : f === 'trigger')) && !(busy && /_task$/.test(f))); return { from: x.pos - k[1].length, options: L.map((f, i) => { const y = F[f]; const group = typeof y !== 'string' || y[0] === '{' || !!SPEC[y]; const add = item + f + (group ? `:\n${pad}` : y[0] === '[' ? `:\n${pad}- ` : ': '); return { label: f, detail: typeof y === 'string' ? WHAT(y) : 'group', type: 'prm', boost: -i, apply: (v, o, a, b) => { v.dispatch({ changes: { from: a, to: b, insert: add }, selection: { anchor: a + add.length }, userEvent: 'input.complete' }); again(v); } }; }), validFor: /^\w*$/ }; };

  /* ---------- the page ---------- */
  const KEY = J => 'jy-' + J.id;
  JB.asCode = (w, J, edit) => { const V = stOf(J); if (edit) begin(J, V); else if (!dirty(V)) V.edit = false; DX.go(`jobs/${J.id}/code`, w); };
  const begin = (J, V) => { if (dirty(V)) return; V.tab = 'yaml'; V.edit = true; V.v = V.src = yaml(J); V.upd = J.upd || ''; V.err = null; };
  const end = V => { V.edit = false; V.v = V.src = ''; V.err = null; };
  const see = (J, line) => DX.codeDo(KEY(J), v => { const l = v.state.doc.line(Math.min(line, v.state.doc.lines)); v.dispatch({ selection: { anchor: l.from + /^\s*/.exec(l.text)[0].length }, effects: CM.EditorView.scrollIntoView(l.from, { y: 'center' }) }); v.focus(); });
  const store = (w, J, V) => {
    const r = check(w, J, V.v); if (r.m) { V.err = r; render(); see(J, r.line); return; }
    const go = () => { JB.reset(w, J, r.set, r.acl); delete JB.ed[J.id]; end(V); save(); note('Job saved', esc(J.set.name), 'ok'); render(); }; if ((J.upd || '') !== V.upd) ask('Save over the newer settings?', 'The job was changed after you opened the editor. Your text replaces these changes.', 'Save', go); else go(); };
  const leave = V => { const f = () => { end(V); render(); }; if (dirty(V)) ask('Discard the changes?', 'The changes in the text are not saved.', 'Discard', f, { danger: true }); else f(); };
  const HINT = { yaml: 'This is the form of a bundle. A project with Declarative Automation Bundles takes it as a file in its folder resources.', sdk: 'For a notebook or a Python program with the package databricks-sdk.', bundle: 'For a bundle that keeps its resources in Python files, with the package databricks-bundles.' };
  const cmd = { create: () => ['Makes a new job:', 'databricks jobs create --json @job.json'], reset: () => ['Replaces all settings of this job:', 'databricks jobs reset --json @job.json'], get: J => ['The answer of', `databricks jobs get ${J.id}`] };
  JB.codePage = (c, J) => {
    const w = c.ws; const V = stOf(J); const may = JB.lvl(w, J) >= 3; if (V.edit && !may) end(V); const text = V.edit ? V.v : textOf(w, J, V); const set = (k, v) => { V[k] = v; render(); }; const lang = V.edit ? 'yaml' : V.tab; const h = V.tab === 'json' ? cmd[V.js](J) : null;
    const err = V.err; const keys = [{ k: 's', mod: true, run: () => { if (dirty(V)) store(w, J, V); return true; } }];
    const ed = V.edit ? { v: V.v, lang: 'yaml', al: 'Settings of the job as YAML', keys, on: t => { const was = dirty(V); V.v = t; if (dirty(V) !== was) render(); }, complete: complete(w, J), lint: v => { const r = check(w, J, v.state.doc.toString()); const e = r.m ? { m: r.m, line: r.line } : null; if (JSON.stringify(e) !== JSON.stringify(V.err)) { V.err = e; setTimeout(render, 0); } if (!e) return []; const l = v.state.doc.line(Math.min(e.line, v.state.doc.lines)); return [{ from: Math.min(l.to, l.from + /^\s*/.exec(l.text)[0].length), to: l.to, severity: 'error', message: e.m }]; } } : { v: text, lang, ro: true, al: 'The job as code' };
    const right = V.edit ? btn('Cancel', () => leave(V), { id: 'jcNo' }) + btn('Save', () => store(w, J, V), { k: 'primary', id: 'jcSave', dis: !dirty(V) }) : '';
    return `<div class="jbj"><header class="jbjh jcdh">${head({ crumbs: [{ l: 'Jobs & Pipelines', href: c.href('jobs') }, { l: J.set.name, href: JB.href(w, J) }], title: V.edit ? 'Edit as YAML' : 'View as code', icon: 'jobs', right })}</header>
      ${V.edit ? '' : `<div class="jcdz">${seg([{ v: 'yaml', l: 'YAML' }, { v: 'python', l: 'Python' }, { v: 'json', l: 'JSON' }], V.tab, v => set('tab', v))}${V.tab === 'python' ? seg([{ v: 'sdk', l: 'Databricks SDK' }, { v: 'bundle', l: 'Declarative Automation Bundles' }], V.py, v => set('py', v)) : V.tab === 'json' ? seg([{ v: 'create', l: 'Create' }, { v: 'reset', l: 'Reset' }, { v: 'get', l: 'Get' }], V.js, v => set('js', v)) : ''}<span class="grow"></span>${V.tab === 'yaml' && may ? btn('Edit', () => { begin(J, V); render(); DX.codeFocus(KEY(J)); }, { icon: 'pencil', id: 'jcEdit' }) : ''}${btn('Copy', () => DX.copyT(textOf(w, J, V), 'The code'), { icon: 'copy', id: 'jcCopy' })}</div><p class="jcdw">${h ? `${esc(h[0])} <code>${esc(h[1])}</code>` : esc(HINT[V.tab === 'python' ? V.py : 'yaml'])}</p>`}
      <div class="jcde">${DX.code(V.edit ? KEY(J) : 'jyv-' + J.id, ed)}</div>
      ${V.edit ? `<div class="jcdq ${err ? 'bad' : ''}" role="status">${err ? `${svg('circle-x', 16)}<a role="button" tabindex="0" id="jcSee" ${on.click(() => see(J, err.line))}>Line ${err.line}</a><span>${esc(err.m)}</span>` : `${svg('circle-check', 16)}<span>${dirty(V) ? 'No mistakes found' : 'No changes yet'}</span>`}</div>` : ''}</div>`; };
})();
