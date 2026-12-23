/* Refreshes of materialized views and streaming tables: by schedule (SCHEDULE EVERY …, SCHEDULE CRON …), after a change of a source
   (TRIGGER ON UPDATE) and by hand. One tab does the work. After a pause of the browser there is one refresh, not one for each missed time.
   The text of the schedule is in t.sched, as the statement had it; failed refreshes are in t.rfail = [{ at, end, by, msg }], the newest five. */
'use strict';
(() => {
  const UNIT = { HOUR: 36e5, DAY: 864e5, WEEK: 6048e5, MINUTE: 6e4 }; const KIND = { MATERIALIZED_VIEW: 'MATERIALIZED VIEW', STREAMING_TABLE: 'STREAMING TABLE' }; const quoted = p => p.map(x => '`' + String(x).replace(/`/g, '``') + '`').join('.');
  const lastOk = t => { const h = (t.hist || []).filter(x => /^(CREATE|REFRESH)/.test(x.op)); return h.length ? h[h.length - 1].at : t.at || 0; }; const last = t => Math.max(lastOk(t), ...(t.rfail || []).map(f => f.end)); const failed = t => { const f = (t.rfail || [])[0]; return f && f.end > lastOk(t) ? f : null; };
  const read = s => { let m = /^EVERY\s+(\d+)\s+(MINUTE|HOUR|DAY|WEEK)S?$/i.exec(String(s || '').trim()); if (m) return { k: 'every', n: Number(m[1]), u: m[2].toUpperCase() }; m = /^CRON\s+['"]([^'"]+)['"](?:\s+AT\s+TIME\s+ZONE\s+['"]([^'"]+)['"])?$/i.exec(String(s || '').trim()); if (m) return { k: 'cron', cron: m[1], tz: m[2] || 'UTC' }; return /^TRIGGER/i.test(s || '') ? { k: 'update' } : null; };
  // the tables that the definition reads
  const sources = t => { const out = []; const go = n => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach(go); return; } if (n.f === 'table' && Array.isArray(n.name) && n.name.length < 4) out.push(n.name.length === 3 ? n.name : n.name.length === 2 ? [t.view.cat, ...n.name] : [t.view.cat, t.view.sch, ...n.name]); Object.values(n).forEach(go); }; try { go(DXL.parse(t.view.sql)); } catch (e) { return []; } return out; };
  const newest = (u, t) => Math.max(0, ...sources(t).map(p => { let s = null; try { s = u.get('TABLE', p); } catch (e) { s = null; } const h = s && s.hist && s.hist[s.hist.length - 1]; return h ? h.at : 0; }));
  const next = (t, u) => { const s = read(t.sched); if (!s) return null; const l = last(t); if (s.k === 'every') return l + s.n * UNIT[s.u]; if (s.k === 'cron') return DX.sched.next({ cron: s.cron, tz: s.tz }, l); return u && newest(u, t) > l ? Math.max(l + 6e4, 0) : null; };
  const text = t => { const s = read(t.sched); if (!s) return 'None'; if (s.k === 'every') return s.n === 1 ? `Every ${s.u.toLowerCase()}` : `Every ${s.n} ${s.u.toLowerCase()}s`; if (s.k === 'cron') { let x = ''; try { x = DX.sched.text({ cron: s.cron, tz: s.tz }); } catch (e) { x = ''; } return x || `${s.cron} (${s.tz})`; } return 'When a source table changes'; };
  const busy = new Set();
  // refreshes one table as the person given (a schedule runs as the owner) → { ok, msg }
  const refresh = async (w, p, t, o = {}) => {
    if (busy.has(t.id)) return { ok: false, msg: 'The table is being refreshed right now.' }; busy.add(t.id); const at = Date.now(); let r;
    try { r = await DX.query({ ws: w, wh: '', ses: DX.ses(w, `mv:${o.by || DX.me(w)}`, { user: o.by }), by: o.by, sql: `REFRESH ${KIND[t.type]} ${quoted(p)}`, quiet: !!o.quiet }).p; } catch (e) { r = { err: { m: String((e && e.message) || e) } }; } finally { busy.delete(t.id); }
    if (r.err) { const msg = String(r.err.m || r.err.msg || r.err); (t.rfail = t.rfail || []).unshift({ at, end: Date.now(), by: o.by || DX.me(w), msg }); t.rfail.length = Math.min(5, t.rfail.length); save(); return { ok: false, msg }; } return { ok: true };
  };
  let seen = 0; DX.hooks.mv = () => {
    if (Date.now() - seen < 15e3) return false; seen = Date.now(); const done = new Set();
    for (const { w, a } of DX.allWs()) { if (done.has(a.id)) continue; done.add(a.id); const cats = Object.values((a.uc && a.uc.cats) || {}); for (const c of cats) for (const s of Object.values(c.sch || {})) for (const t of Object.values(s.tbl || {})) { if (!KIND[t.type] || !t.sched || t.shared || busy.has(t.id)) continue; const W = [w, ...a.ws.filter(x => x !== w)].find(x => DX.perm(x, t.owner)) || w; const n = next(t, DX.uc(W)); if (n === null || n > Date.now()) continue; refresh(W, [c.n, s.n, t.n], t, { by: t.owner, quiet: true }).then(() => render()); } }
    return false;
  };
  DX.mv = { next, text, last, failed, sources, refresh, is: t => !!KIND[t.type],
    // rows for the column "About this table"
    about: (w, p, t) => { if (!KIND[t.type]) return []; const f = failed(t); const n = next(t, DX.uc(w)); return [['Refresh schedule', esc(text(t))], ['Last refresh', `<span class="dyst ${f ? 'no' : 'ok'}">${DX.svg(f ? 'circle-x' : 'circle-check', 14)}</span> <span data-tip="${esc(f ? f.msg : DX.ts(last(t)))}">${f ? 'Failed ' : ''}${esc(DX.ago(new Date(last(t)).toISOString()))}</span>`], n ? ['Next refresh', esc(DX.ts(Math.max(n, Date.now())))] : null]; },
    // failed refreshes as runs, for the list of pipelines
    runs: t => (t.rfail || []).map((f, i) => ({ id: `${t.id}-f${f.at}-${i}`, at: f.at, end: f.end, st: 'TERMINATED', res: 'FAILED', msg: f.msg, who: f.by, ras: t.owner, prm: {}, k: 'PERIODIC' })) };
})();
