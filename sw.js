/* Used by Python in notebooks only. Python runs in a web worker (js/dbx-pyw.js) and has to wait when it asks the page for data.
   Its question comes as a request to .../__py/<session>/<number>: this service worker hands it to the page and returns the answer.
   Every other request goes on to the network, as if this file did not exist. Nothing is stored here. */
'use strict';
const line = new BroadcastChannel('mybdc-py'); const open = new Map(); let n = 0;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
line.onmessage = e => { const m = e.data; const f = m && m.re && open.get(m.re); if (f) { open.delete(m.re); f(m.body); } };
const reply = (body, status = 200) => new Response(body, { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); const i = u.pathname.indexOf('/__py/'); if (i < 0 || u.origin !== self.location.origin) return;
  const [to, no, seq] = u.pathname.slice(i + 6).split('/');
  e.respondWith((async () => {
    if (to === 'ping') return reply('{"pong":1}');
    const body = await e.request.text(); const id = `${Date.now()}-${++n}-${Math.random()}`;
    return new Promise(done => { open.set(id, b => done(reply(b))); line.postMessage({ to, no: Number(no), seq: Number(seq), id, body }); setTimeout(() => { if (open.delete(id)) done(reply('', 504)); }, 40000); });
  })());
});
