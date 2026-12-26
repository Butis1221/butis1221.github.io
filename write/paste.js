/* Turns text copied from Google Docs, Word, a web page or a chat into the Markdown an article uses. Loaded before app.js. */
window.PASTE = (function () {
  'use strict';
  var LANGS = { typescript: 'ts', tsx: 'ts', javascript: 'js', jsx: 'js', python: 'py', golang: 'go', shell: 'sh', bash: 'sh', shellscript: 'sh', zsh: 'sh', yml: 'yaml', plaintext: 'text', txt: 'text', pgsql: 'sql', postgresql: 'sql' };
  var lang = function (s, known) { s = (s || '').toLowerCase(); s = LANGS[s] || s; return known.indexOf(s) > -1 ? s : 'text'; };
  var BLOCK = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|BODY|DD|DETAILS|DIV|DL|DT|FIGCAPTION|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|SUMMARY|TABLE|TBODY|TD|TFOOT|TH|THEAD|TR|UL)$/, SKIP = /^(SCRIPT|STYLE|META|LINK|TITLE|HEAD|TEMPLATE|SVG|BUTTON|INPUT|SELECT|TEXTAREA|NOSCRIPT|IFRAME|O:P)$/i;
  var kids = function (n) { return Array.prototype.slice.call(n.childNodes); }, css = function (n) { return n.getAttribute ? n.getAttribute('style') || '' : ''; };
  var hasBlock = function (n) { return kids(n).some(function (c) { return c.nodeType === 1 && !SKIP.test(c.tagName) && (BLOCK.test(c.tagName) || hasBlock(c)); }); };
  var around = function (s, m) { var t = s.trim(); return t ? s.match(/^\s*/)[0] + m + t + m + s.match(/\s*$/)[0] : s; };
  function href(a) { var u = a.getAttribute('href') || '', g = u.match(/^https?:\/\/www\.google\.com\/url\?(?:.*&)?q=([^&]+)/); if (g) { try { u = decodeURIComponent(g[1]); } catch (e) { /* keep the long address */ } } return /^(https?:\/\/|mailto:)/.test(u) ? u.replace(/[()\s]/g, function (c) { return c === '(' ? '%28' : c === ')' ? '%29' : '%20'; }) : ''; }

  /* text inside one block */
  function inline(n, on) {
    on = on || {};
    if (n.nodeType === 3) return n.nodeValue.replace(/[\s\u00a0]+/g, ' ').replace(/[*`]/g, '\\$&');
    if (n.nodeType !== 1 || SKIP.test(n.tagName)) return '';
    if (n.tagName === 'BR') return ' '; if (n.tagName === 'IMG') { on.count.images++; return ''; } if (/mso-list:\s*ignore/i.test(css(n))) return '';
    if (/^(CODE|KBD|SAMP|TT)$/.test(n.tagName)) { var c = n.textContent.replace(/\s+/g, ' ').trim(); return c ? '`' + c.replace(/`/g, "'") + '`' : ''; }
    var s = css(n), w = (s.match(/font-weight:\s*(\w+)/) || [])[1], bold = w ? w === 'bold' || w === 'bolder' || +w >= 600 : /^(B|STRONG)$/.test(n.tagName), it = /font-style:\s*italic/.test(s) || (/^(I|EM)$/.test(n.tagName) && !/font-style:\s*normal/.test(s)), u = n.tagName === 'A' ? href(n) : '';
    var next = { count: on.count, bold: on.bold || bold, it: on.it || it, plain: on.plain }, t = kids(n).map(function (k) { return inline(k, next); }).join('');
    if (u && t.trim()) t = around(t, '').replace(/^(\s*)([\s\S]*?)(\s*)$/, function (_, a, b, z) { return a + '[' + b.replace(/[[\]]/g, '') + '](' + u + ')' + z; });
    if (it && !on.it && !on.plain) t = around(t, '*'); if (bold && !on.bold && !on.plain) t = around(t, '**'); return t;
  }
  var clean = function (s) { return s.replace(/\*\*(\s*)\*\*/g, '$1').replace(/ {2,}/g, ' ').trim(); };

  function toMarkdown(html, known) {
    var d = new DOMParser().parseFromString(html, 'text/html'), out = [], count = { images: 0 }, text = function (n, plain) { return clean(inline(n, { count: count, plain: plain })); };
    var big = d.querySelector('h1, h2') ? 2 : d.querySelector('h3') ? 3 : 4, add = function (type, md) { if (md) out.push({ type: type, md: md }); };
    /* Articles have one level of list, so inner items follow the item they belong to. */
    function items(list) { return kids(list).reduce(function (all, li) { if (li.nodeType !== 1) return all; if (/^(UL|OL)$/.test(li.tagName)) return all.concat(items(li)); if (li.tagName !== 'LI') return all; var own = li.cloneNode(true); Array.prototype.forEach.call(own.querySelectorAll('ul, ol'), function (x) { x.remove(); }); Array.prototype.forEach.call(own.querySelectorAll('p, div'), function (x) { x.append(' '); }); var t = text(own); return all.concat(t ? [t] : [], Array.prototype.slice.call(li.querySelectorAll('ul, ol')).filter(function (x) { return x.parentElement.closest('li') === li; }).reduce(function (a, x) { return a.concat(items(x)); }, [])); }, []); }
    function table(t) {
      var rows = Array.prototype.map.call(t.rows, function (r) { return Array.prototype.map.call(r.cells, function (c) { Array.prototype.forEach.call(c.querySelectorAll('p, div, li, br'), function (x) { x.after(' '); }); return text(c, false).replace(/\|/g, '\\|'); }); }).filter(function (r) { return r.some(Boolean); }); if (!rows.length) return;
      var n = Math.max.apply(null, rows.map(function (r) { return r.length; })); if (n < 2) { Array.prototype.forEach.call(t.rows, function (r) { Array.prototype.forEach.call(r.cells, walk); }); return; }
      var line = function (r) { while (r.length < n) r.push(''); return '| ' + r.join(' | ') + ' |'; }; add('table', [line(rows[0].map(function (c) { return c.replace(/^\*\*(.*)\*\*$/, '$1'); })), '|' + ' --- |'.repeat(n)].concat(rows.slice(1).map(line)).join('\n'));
    }
    function pre(n) { var c = n.querySelector('code') || n, m = ((c.className || '') + ' ' + (n.className || '')).match(/(?:language|lang|highlight-source)-([\w+#]+)/), copy = c.cloneNode(true); Array.prototype.forEach.call(copy.querySelectorAll('br'), function (b) { b.replaceWith('\n'); }); var t = copy.textContent.replace(/\u00a0/g, ' ').replace(/^\n+|\s+$/g, ''); if (t) add('code', '```' + lang(m && m[1], known) + '\n' + t.replace(/^```/gm, "'''") + '\n```'); }
    function walk(n) {
      var run = []; function flush() { if (!run.length) return; var box = d.createElement('p'); run.forEach(function (r) { box.append(r.cloneNode(true)); }); run = []; add('p', text(box)); }
      kids(n).forEach(function (c) {
        if (c.nodeType === 8 || (c.nodeType === 1 && SKIP.test(c.tagName))) return;
        if (c.nodeType !== 1 || (!BLOCK.test(c.tagName) && !hasBlock(c))) { if (c.nodeType === 1 && c.tagName === 'BR' && run.length && run[run.length - 1].tagName === 'BR') flush(); else run.push(c); return; }
        flush(); var t = c.tagName, h = t.match(/^H([1-6])$/), word = css(c).match(/mso-list:\s*l/i);
        if (h) add('h', (+h[1] <= big ? '## ' : '### ') + text(c, true)); else if (word) { var mark = c.querySelector('[style*="gnore"]'), num = mark && /\d/.test(mark.textContent); add(num ? 'ol' : 'ul', (num ? '1. ' : '- ') + text(c)); }
        else if (t === 'UL' || t === 'OL') items(c).forEach(function (x, i) { out.push({ type: t.toLowerCase(), md: (t === 'OL' ? i + 1 + '. ' : '- ') + x, first: !i }); });
        else if (t === 'PRE') pre(c); else if (t === 'TABLE') table(c); else if (t === 'HR') return;
        else if (t === 'BLOCKQUOTE') { var keep = out; out = []; walk(c); var inner = out; out = keep; if (inner.every(function (b) { return b.type === 'p'; })) add('quote', inner.map(function (b) { return '> ' + b.md; }).join('\n>\n')); else out = out.concat(inner); }
        else if (hasBlock(c)) walk(c); else add('p', text(c));
      }); flush();
    }
    walk(d.body);
    var md = out.reduce(function (s, b, i) { var p = out[i - 1]; if (p && b.type === p.type && /^[ou]l$/.test(b.type) && !b.first) { if (b.type === 'ol' && /^1\. /.test(b.md)) b.md = b.md.replace(/^1/, +p.md.match(/^\d+/)[0] + 1); return s + '\n' + b.md; } return s + (s ? '\n\n' : '') + b.md; }, '');
    return { md: md, blocks: out.length, images: count.images, rich: out.length > 1 || out.some(function (b) { return b.type !== 'p'; }) || /\*\*|\]\(|`/.test(md) };
  }

  /* Enter inside a list or a quote goes on with it. On an empty item it ends it. Returns what to replace, or null for a normal Enter. */
  function enter(v, at) {
    var from = v.lastIndexOf('\n', at - 1) + 1, line = v.slice(from, at), end = v.indexOf('\n', at), rest = v.slice(at, end < 0 ? v.length : end), fences = (v.slice(0, from).match(/^```/gm) || []).length, m;
    if (!rest && fences % 2 === 0 && /^```\S/.test(line) && (v.slice(at).match(/^```/gm) || []).length % 2 === 0) return { from: at, text: '\n\n```', caret: at + 1 };
    if (fences % 2) return null;
    if ((m = line.match(/^([-*]|\d+\.)(\s+)(.*)$/))) return !m[3].trim() && !rest ? { from: from, text: '', caret: from } : { from: at, text: '\n' + (/\d/.test(m[1]) ? parseInt(m[1], 10) + 1 + '.' : m[1]) + m[2], caret: null };
    if ((m = line.match(/^>\s?(.*)$/)) && !/^\[!\w+\]$/.test(m[1].trim())) return !m[1].trim() && !rest ? { from: from, text: '', caret: from } : { from: at, text: '\n> ', caret: null };
    return /^>/.test(line) ? { from: at, text: '\n> ', caret: null } : null;
  }
  return { toMarkdown: toMarkdown, enter: enter, lang: lang };
})();
