/* Markdown and safe HTML of the SAP Databricks screens: descriptions of catalog objects, Markdown files, notification texts of alerts and, later, Markdown cells.
   DX.md(text, { breaks })            Markdown (headings, lists, tables, quotes, code, links, pictures, simple HTML) as safe HTML
   DX.clean(html, { tags, attrs })    keeps only the tags and attributes of a list, everything else becomes plain text
   DX.plain(html)                     the text of a piece of HTML, with line breaks */
'use strict';
(() => {
  const TAGS = 'a b blockquote br code dd del details div dl dt em h1 h2 h3 h4 h5 h6 hr i img kbd li mark ol p pre s small span strong sub summary sup table tbody td tfoot th thead tr u ul'.split(' ');
  const ATTRS = { a: ['href', 'title'], img: ['src', 'alt', 'title', 'width', 'height'], ol: ['start'], td: ['colspan', 'rowspan', 'align'], th: ['colspan', 'rowspan', 'align'] };
  const VOID = ['br', 'hr', 'img']; const GONE = ['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript', 'svg', 'math', 'form', 'link', 'meta', 'title'];
  // an address of a workspace leads to its page here; other hosts that end with .example do not exist, so they stay text
  const here = u => { try { const x = new URL(u); if (!x.hostname.endsWith('.example')) return u; const w = DX.wsAt(x.hostname); return w ? (DX.urlOf && DX.urlOf(w, x)) || DX.href('home', w) : ''; } catch (e) { return ''; } };
  const href = u => { const s = String(u || '').trim(); return /^https?:/i.test(s) ? here(s) : /^(mailto:|#)/i.test(s) ? s : /^[a-z][\w+.-]*:/i.test(s) ? '' : s; }; const pict = u => /^(https:|data:image\/(png|jpeg|gif|webp);)/i.test(String(u || '').trim()) ? String(u).trim() : '';
  const out = u => /^https?:/i.test(u) ? ' target="_blank" rel="noopener noreferrer"' : '';

  DX.clean = (html, o = {}) => {
    const T = new Set(o.tags || TAGS); const A = o.attrs || ATTRS; const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    const walk = n => { if (n.nodeType === 3) return esc(n.data); if (n.nodeType !== 1) return ''; const t = n.localName; if (GONE.includes(t)) return ''; const kids = () => [...n.childNodes].map(walk).join(''); if (!T.has(t)) return kids();
      const at = (A[t] || []).map(k => { if (!n.hasAttribute(k)) return ''; let v = n.getAttribute(k); if (k === 'href') v = href(v); if (k === 'src') v = pict(v); return v || k === 'alt' ? ` ${k}="${esc(v)}"` : ''; }).join(''); return VOID.includes(t) ? `<${t}${at}>` : `<${t}${at}${t === 'a' ? out(n.getAttribute('href') || '') : ''}>${kids()}</${t}>`; };
    return [...doc.body.childNodes].map(walk).join(''); };
  DX.plain = html => { const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html'); const walk = n => n.nodeType === 3 ? n.data.replace(/\s+/g, ' ') : n.nodeType !== 1 || GONE.includes(n.localName) ? '' : n.localName === 'br' ? '\n' : n.localName === 'li' ? `• ${[...n.childNodes].map(walk).join('').trim()}\n` : /^(td|th)$/.test(n.localName) ? `${[...n.childNodes].map(walk).join('').trim()}\t` : /^(p|div|h[1-6]|tr|ul|ol|table|blockquote|pre|hr)$/.test(n.localName) ? `${[...n.childNodes].map(walk).join('').replace(/\t$/, '')}\n` : [...n.childNodes].map(walk).join(''); return [...doc.body.childNodes].map(walk).join('').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim(); };

  /* ---------- inside a line ---------- */
  const INL = 'a b br code del em i img kbd mark s small span strong sub sup u'.split(' ');
  const line = (src, o) => {
    const keep = []; const put = h => `\u0001${keep.push(h) - 1}\u0002`; const a = (u, t, tip) => { const h = href(u); return h ? `<a href="${esc(h)}"${tip ? ` title="${tip}"` : ''}${out(h)}>${t}</a>` : t; };
    let s = String(src).replace(/[\u0001\u0002]/g, '').replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, (_, c) => put(esc(c))).replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, t, c) => put(`<code>${esc(c.replace(/\s+/g, ' ').trim())}</code>`))
      .replace(/<(https?:\/\/[^\s<>]+)>/g, (_, u) => put(a(u, esc(u)))).replace(/<(\/?)([a-z][a-z0-9]*)((?:\s[^<>]*)?)\/?>/gi, (m, end, t) => { const k = t.toLowerCase(); if (!INL.includes(k)) return m; if (end) return put(VOID.includes(k) ? '' : `</${k}>`); const h = DX.clean(m); return put(VOID.includes(k) ? h : h.replace(/<\/[a-z]+>$/, '')); });
    s = esc(s).replace(/&amp;(#\d{1,7}|#x[\da-f]{1,6}|[a-z][a-z\d]{1,31});/gi, '&$1;').replace(/!\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+&quot;(.*?)&quot;)?\)/g, (_, t, u, tip) => { const p = pict(u.replace(/&amp;/g, '&')); return p ? put(`<img src="${esc(p)}" alt="${t}"${tip ? ` title="${tip}"` : ''}>`) : t; })
      .replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+&quot;(.*?)&quot;)?\)/g, (_, t, u, tip) => { const h = a(u.replace(/&amp;/g, '&'), '\u0003', tip).split('\u0003'); return h.length === 2 ? put(h[0]) + t + put(h[1]) : t; })
      .replace(/(^|[\s(])(https?:\/\/[^\s<\u0001]*[^\s<\u0001.,;:!?)])/g, (_, p, u) => p + put(a(u.replace(/&amp;/g, '&'), u)))
      .replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, '<strong><em>$1</em></strong>').replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1(?!\1)/g, '<strong>$2</strong>').replace(/(^|[^\w*])\*(?=[^\s*])([\s\S]*?[^\s*])\*(?!\w)/g, '$1<em>$2</em>').replace(/(^|[^\w])_(?=[^\s_])([\s\S]*?[^\s_])_(?!\w)/g, '$1<em>$2</em>').replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>').replace(/ {2,}\n/g, '<br>\n');
    if (o.breaks) s = s.replace(/(?<!<br>)\n/g, '<br>\n'); for (let i = 0; i < 4 && s.includes('\u0001'); i++) s = s.replace(/\u0001(\d+)\u0002/g, (_, n) => keep[+n]); return s; };

  /* ---------- blocks ---------- */
  const FENCE = /^\s{0,3}(`{3,}|~{3,})\s*([\w+#.-]*)[^`]*$/; const HEAD = /^\s{0,3}(#{1,6})(?:\s+(.*?))?\s*#*\s*$/; const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/; const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(.*)$/; const SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/; const HTML = /^\s{0,3}<(\/?(?:blockquote|center|details|div|dl|h[1-6]|hr|ol|p|pre|table|ul)\b|!--)/i;
  const cells = l => { const L = []; let c = ''; const s = l.trim().replace(/^\|/, '').replace(/([^\\])\|$/, '$1'); let code = false; for (let i = 0; i < s.length; i++) { if (s[i] === '\\' && s[i + 1] === '|') { c += '|'; i++; } else if (s[i] === '`') { code = !code; c += '`'; } else if (s[i] === '|' && !code) { L.push(c); c = ''; } else c += s[i]; } L.push(c); return L.map(x => x.trim()); };
  const isTab = (L, i) => i + 1 < L.length && L[i].includes('|') && L[i + 1].includes('-') && SEP.test(L[i + 1]) && cells(L[i]).length === cells(L[i + 1]).length;
  const starts = (L, i) => FENCE.test(L[i]) || HEAD.test(L[i]) || RULE.test(L[i]) || /^\s{0,3}>/.test(L[i]) || HTML.test(L[i]) || isTab(L, i) || (ITEM.test(L[i]) && !/^\s*\d+[.)]/.test(L[i])) || /^\s{0,3}1[.)]\s/.test(L[i]);
  const blocks = (L, o, tight) => {
    const H = []; let i = 0;
    while (i < L.length) {
      const l = L[i]; let m;
      if (!l.trim()) { i++; continue; }
      if ((m = FENCE.exec(l))) { const B = []; const e = new RegExp(`^\\s{0,3}${m[1][0]}{${m[1].length},}\\s*$`); i++; while (i < L.length && !e.test(L[i])) B.push(L[i++]); i++; const t = B.join('\n'); H.push(`<pre><code>${m[2] ? DX.hl(t, m[2].toLowerCase()) : esc(t)}</code></pre>`); continue; }
      if ((m = HEAD.exec(l))) { const t = (m[2] || '').trim(); H.push(`<h${m[1].length}>${line(t, o)}</h${m[1].length}>`); i++; continue; }
      if (RULE.test(l)) { H.push('<hr>'); i++; continue; }
      if (/^\s{0,3}>/.test(l)) { const B = []; while (i < L.length && L[i].trim() && (/^\s{0,3}>/.test(L[i]) || !starts(L, i))) B.push(L[i++].replace(/^\s{0,3}> ?/, '')); H.push(`<blockquote>${blocks(B, o)}</blockquote>`); continue; }
      if (HTML.test(l)) { const B = []; while (i < L.length && L[i].trim()) B.push(L[i++]); H.push(DX.clean(B.join('\n'))); continue; }
      if (isTab(L, i)) { const h = cells(L[i]); const al = cells(L[i + 1]).map(x => /^:.*:$/.test(x) ? 'center' : /:$/.test(x) ? 'right' : ''); i += 2; const R = []; while (i < L.length && L[i].trim() && L[i].includes('|')) R.push(cells(L[i++])); /* a date or a number with dashes stays in one line */ const c = (t, x, k) => `<${t}${al[k] ? ` align="${al[k]}"` : ''}${t === 'td' && /^[\w.:+]+(?:-[\w.:+]+)+$/.test(x || '') && x.length < 17 ? ' class="nw"' : ''}>${line(x || '', o)}</${t}>`; H.push(`<table><thead><tr>${h.map((x, k) => c('th', x, k)).join('')}</tr></thead><tbody>${R.map(r => `<tr>${h.map((_, k) => c('td', r[k], k)).join('')}</tr>`).join('')}</tbody></table>`); continue; }
      if ((m = ITEM.exec(l))) { const [h, n] = list(L, i, o); H.push(h); i = n; continue; }
      if (/^ {4,}\S/.test(l)) { const B = []; while (i < L.length && (!L[i].trim() || /^ {4}/.test(L[i]))) B.push(L[i++].slice(4)); while (B.length && !B[B.length - 1].trim()) B.pop(); H.push(`<pre><code>${esc(B.join('\n'))}</code></pre>`); continue; }
      const P = [l]; i++; while (i < L.length && L[i].trim() && !/^\s{0,3}(=+|-{2,})\s*$/.test(L[i]) && !starts(L, i)) P.push(L[i++]); const u = i < L.length && /^\s{0,3}(=+|-{2,})\s*$/.exec(L[i]); if (u) i++;
      const t = line(P.map(x => x.replace(/^\s+/, '')).join('\n').replace(/\s+$/, ''), o); H.push(u ? `<h${u[1][0] === '=' ? 1 : 2}>${t}</h${u[1][0] === '=' ? 1 : 2}>` : tight ? t : `<p>${t}</p>`);
    }
    return H.join(tight ? '\n' : ''); };
  // a list from line i on: every item takes the lines below it that are indented further
  const list = (L, i, o) => { const m0 = ITEM.exec(L[i]); const ind = m0[1].length; const num = /\d/.test(m0[2]); const items = []; let loose = false;
    while (i < L.length) { const m = ITEM.exec(L[i]); if (!m || m[1].length !== ind || /\d/.test(m[2]) !== num || RULE.test(L[i])) break; const w = ind + m[2].length + Math.min(m[3].length, 4); const B = [m[4]]; i++; let gap = false;
      while (i < L.length) { const l = L[i]; if (!l.trim()) { gap = true; B.push(''); i++; continue; } const d = /^\s*/.exec(l)[0].length; if (d > ind) { B.push(l.slice(Math.min(d, w))); if (gap) loose = true; gap = false; i++; continue; } if (!gap && !ITEM.test(l) && !starts(L, i)) { B.push(l.trim()); i++; continue; } break; }
      const n = i < L.length && ITEM.exec(L[i]); if (gap && n && n[1].length === ind && /\d/.test(n[2]) === num) loose = true; while (B.length && !B[B.length - 1].trim()) B.pop(); items.push(B); }
    const st = num ? parseInt(m0[2], 10) : 1; const li = B => { const k = /^\[([ xX])\]\s+/.exec(B[0]); if (k) B = [B[0].slice(k[0].length), ...B.slice(1)]; return `<li${k ? ' class="dmdt"' : ''}>${k ? `<input type="checkbox" disabled${k[1] === ' ' ? '' : ' checked'}> ` : ''}${blocks(B, o, !loose)}</li>`; };
    return [`<${num ? `ol${st !== 1 ? ` start="${st}"` : ''}` : 'ul'}>${items.map(li).join('')}</${num ? 'ol' : 'ul'}>`, i]; };
  DX.md = (t, o = {}) => blocks(String(t ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n'), o, false);
})();
