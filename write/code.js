/* Typing help inside a code block: indents, closes brackets, tidies a whole block. Pure functions: each returns the edit to make, or null to leave the key alone. Loaded before app.js. */
window.CODE = (function () {
  'use strict';
  var OPEN = { '(': ')', '[': ']', '{': '}' }, CLOSE = { ')': '(', ']': '[', '}': '{' }, NOTE = { ts: '//', js: '//', go: '//', sql: '--', py: '#', sh: '#', yaml: '#' }, TIDY = /^(go|ts|js|json)$/;
  var ALIAS = { typescript: 'ts', javascript: 'js', golang: 'go', python: 'py', bash: 'sh', shell: 'sh', yml: 'yaml', txt: 'text' };
  var lead = function (s) { return s.match(/^[ \t]*/)[0]; }, rep = function (s, n) { return new Array(Math.max(0, n) + 1).join(s); };

  /* The code block around a position: its language and where its text starts and ends. */
  function at(v, pos) {
    var re = /^```(.*)$/gm, m, open = null;
    while ((m = re.exec(v))) {
      if (!open) { if (m.index >= pos) return null; open = { lang: (m[1].trim().split(/\s+/)[0] || '').toLowerCase(), start: m.index + m[0].length + 1 }; }
      else if (/^```\s*$/.test(m[0])) { if (pos >= open.start && pos < m.index) return done(open, m.index - 1); open = null; }
    }
    return open && pos >= open.start ? done(open, v.length) : null;
    function done(o, end) { var l = ALIAS[o.lang] || o.lang; return l === 'diagram' ? null : { lang: l, start: o.start, end: Math.max(o.start, end), text: v.slice(o.start, Math.max(o.start, end)) }; }
  }

  /* Marks which characters are inside text or notes, so brackets there do not count. open: what the end of the source is still inside of. */
  function scan(src, lang) {
    var mask = new Uint8Array(src.length + 1), i = 0, st = null, tpl = [], c, note = NOTE[lang], braces = /^(go|ts|js|json|sql)$/.test(lang), prev = '';
    while (i < src.length) {
      c = src[i];
      if (st) {
        mask[i] = st === '*' ? 2 : 1;
        if (st === '/') { if (c === '\n') { mask[i] = 0; st = null; } }
        else if (st === '*') { if (c === '*' && src[i + 1] === '/') { mask[++i] = 2; st = null; } }
        else if (st === '`' && c === '$' && src[i + 1] === '{' && lang !== 'go') { mask[++i] = 1; tpl.push(0); st = null; }
        else if (c === '\\' && !(st === '`' && lang === 'go')) { mask[++i] = 1; }
        else if (st.length === 3 ? src.substr(i, 3) === st : c === st) { if (st.length === 3) { mask[i + 1] = mask[i + 2] = 1; i += 2; } st = null; prev = '"'; }
        else if (c === '\n' && st !== '`' && st.length === 1) { mask[i] = 0; st = null; }
        i++; continue;
      }
      if (tpl.length) mask[i] = 1;
      if (note && src.substr(i, note.length) === note && (note !== '#' || !i || /\s/.test(src[i - 1]))) { st = '/'; mask[i] = 1; }
      else if (braces && lang !== 'json' && c === '/' && src[i + 1] === '*') { st = '*'; mask[i] = mask[++i] = 2; }
      else if (lang === 'py' && /^("""|''')/.test(src.substr(i, 3))) { st = src.substr(i, 3); mask[i] = mask[i + 1] = mask[i + 2] = 1; i += 2; }
      else if (c === '"' || (c === "'" && lang !== 'json') || (c === '`' && /^(go|ts|js)$/.test(lang))) { if (lang !== 'text' && lang !== 'yaml') { st = c; mask[i] = 1; } }
      else if (/^(ts|js)$/.test(lang) && c === '/' && (/[=(,:[!&|?{};>\n]/.test(prev) || !prev || /(^|[^\w$.])(return|typeof|case|in|of|delete|void|do|else)\s*$/.test(src.slice(Math.max(0, i - 14), i)))) { var r = src.slice(i).match(/^\/(?![*\/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^\/\\\n[])+\/[a-z]*/); if (r) { for (var k = 0; k < r[0].length; k++) mask[i + k] = 1; i += r[0].length - 1; prev = '"'; } }
      else if (tpl.length && c === '{') tpl[tpl.length - 1]++;
      else if (tpl.length && c === '}') { if (tpl[tpl.length - 1]) tpl[tpl.length - 1]--; else { tpl.pop(); st = '`'; } }
      if (!/[ \t]/.test(c) && !st && mask[i] !== 1) prev = c; i++;
    }
    return { mask: mask, open: st || (tpl.length ? '`' : null) };
  }
  var inside = function (b, pos) { return scan(b.text.slice(0, pos - b.start), b.lang).open; };

  /* The step this block already uses, else the one every article uses. */
  function unit(b) { var m = b.text.match(/^(\t| {2,8})(?=\S)/gm), n; if (!m || !/^\S/m.test(b.text)) return b.lang === 'py' ? '    ' : '  '; if (m[0] === '\t') return '\t'; n = Math.min.apply(null, m.map(function (x) { return x.length; })); return rep(' ', n > 4 ? 2 : n); }
  function lineAt(v, pos) { var a = v.lastIndexOf('\n', pos - 1) + 1, z = v.indexOf('\n', pos); return { from: a, to: z < 0 ? v.length : z }; }

  function enter(v, pos) {
    var b = at(v, pos); if (!b) return null;
    var l = lineAt(v, pos), head = v.slice(l.from, pos), tail = v.slice(pos, l.to), base = lead(head), u = unit(b), eat = lead(tail).length, st = inside(b, pos), code, last, more;
    if (st && st !== '/') return { from: pos, to: pos, text: '\n' + base, caret: pos + 1 + base.length };
    var s = scan(b.text.slice(0, pos - b.start), b.lang).mask, off = l.from - b.start; code = head.split('').filter(function (c, i) { return !s[off + i]; }).join('').trim(); last = code.slice(-1);
    more = OPEN[last] || (last === ':' && (/^(py|yaml)$/.test(b.lang) || /^(case\b.*|default\s*):$/.test(code))) || (b.lang === 'sh' && /\b(then|do|else)$/.test(code));
    var next = '\n' + base + (more ? u : ''), rest = tail.trim();
    if (OPEN[last] && rest[0] === OPEN[last]) return { from: pos, to: pos + eat, text: next + '\n' + base, caret: pos + next.length };
    return { from: pos, to: pos + eat, text: next, caret: pos + next.length };
  }

  function count(b, c) { var m = scan(b.text, b.lang).mask, n = 0; for (var i = 0; i < b.text.length; i++) if (b.text[i] === c && !m[i]) n++; return n; }
  function key(v, a, z, c) {
    var b = at(v, a), quote = /^["'`]$/.test(c); if (!b || z > b.end || !(OPEN[c] || CLOSE[c] || quote)) return null; if (quote && (/^(text|yaml)$/.test(b.lang) || (c === '`' && !/^(go|ts|js|sh|sql)$/.test(b.lang)) || (c === "'" && b.lang === 'json'))) return null;
    var next = v[z] || '', prev = v[a - 1] || '', st = inside(b, a);
    if (a !== z) return OPEN[c] || quote ? { from: a, to: z, text: c + v.slice(a, z) + (OPEN[c] || c), caret: a + 1, end: z + 1 } : null;
    if (quote) { if (next === c && st === c) return { from: a, to: a, text: '', caret: a + 1 }; if (st || /[\w"'`\\]/.test(prev) || (next && !/[\s)\]},;:]/.test(next))) return null; return { from: a, to: a, text: c + c, caret: a + 1 }; }
    if (st) return null;
    if (OPEN[c]) return next && !/[\s)\]},;:]/.test(next) || count(b, OPEN[c]) > count(b, c) ? null : { from: a, to: a, text: c + OPEN[c], caret: a + 1 };
    if (next === c && count(b, c) >= count(b, CLOSE[c])) return { from: a, to: a, text: '', caret: a + 1 };
    /* A closing bracket on an empty line lines up with the line that opened it. */
    var l = lineAt(v, a), head = v.slice(l.from, a); if (head.trim() || !head) return null;
    var src = b.text.slice(0, l.from - b.start), m = scan(src, b.lang).mask, d = 0; for (var i = src.length - 1; i >= 0; i--) { if (m[i]) continue; if (CLOSE[src[i]]) d++; else if (OPEN[src[i]]) { if (!d) { var o = lead(src.slice(src.lastIndexOf('\n', i) + 1)); return { from: l.from, to: a, text: o + c, caret: l.from + o.length + 1 }; } d--; } }
    return null;
  }
  function back(v, pos) {
    var b = at(v, pos); if (!b || pos <= b.start) return null; var p = v[pos - 1], n = v[pos], l = lineAt(v, pos), head = v.slice(l.from, pos), u = unit(b);
    if (n && (OPEN[p] === n || (/["'`]/.test(p) && p === n && v[pos - 2] !== p && !/^(text|yaml)$/.test(b.lang)))) return { from: pos - 1, to: pos + 1, text: '', caret: pos - 1 };
    if (head && !head.trim() && u !== '\t' && !/\t/.test(head) && head.length > 1) { var cut = head.length % u.length || u.length; return { from: pos - cut, to: pos, text: '', caret: pos - cut }; } return null;
  }

  /* Every line the selection touches. */
  function lines(v, a, z, b, f) { var from = lineAt(v, a).from, to = lineAt(v, z > a && v[z - 1] === '\n' ? z - 1 : z).to, was = v.slice(from, to).split('\n'), now = f(was), text = now.join('\n'); if (from < b.start || to > b.end || text === was.join('\n')) return { from: a, to: a, text: '', caret: a, end: z }; var d = now[0].length - was[0].length; return { from: from, to: to, text: text, caret: a === z ? Math.max(from, a + d) : from, end: a === z ? Math.max(from, a + d) : from + text.length }; }
  function shift(v, a, z, out) {
    var b = at(v, a); if (!b || z > b.end) return null; var u = unit(b);
    if (!out && !/\n/.test(v.slice(a, z))) { var col = a - lineAt(v, a).from; var t = u === '\t' ? u : rep(' ', u.length - col % u.length); return { from: a, to: z, text: t, caret: a + t.length }; }
    return lines(v, a, z, b, function (L) { return L.map(function (s) { return out ? s.replace(u === '\t' ? /^(\t| {1,4})/ : new RegExp('^(\\t| {1,' + u.length + '})'), '') : s && u + s; }); });
  }
  function note(v, a, z) {
    var b = at(v, a), n = b && NOTE[b.lang]; if (!n || z > b.end) return null;
    return lines(v, a, z, b, function (L) { var full = L.filter(function (s) { return s.trim(); }), on = full.length && full.every(function (s) { return s.trim().indexOf(n) === 0; }), k = Math.min.apply(null, full.map(function (s) { return lead(s).length; })); return L.map(function (s) { if (!s.trim()) return s; if (!on) return s.slice(0, k) + n + ' ' + s.slice(k); var i = s.indexOf(n); return s.slice(0, i) + s.slice(i + n.length).replace(/^ /, ''); }); });
  }

  /* ---------- tidy a whole block ---------- */
  function tidy(src, lang) {
    src = src.replace(/\r/g, '').replace(/\u00a0/g, ' '); if (!TIDY.test(lang)) return { text: src.replace(/[ \t]+$/gm, ''), kind: 'trim' };
    var sc = scan(src, lang), m = sc.mask, L = src.split('\n'), out = [], lv = [], stack = [], tops = [], pos = 0, before = '', err = null, delta = 0, U = '  ';
    if (sc.open === '*' || sc.open === '`') return { error: 'Có một ghi chú hoặc chuỗi chưa được đóng.' };
    for (var i = 0; i < L.length && !err; i++) {
      var s = L[i], start = pos; pos += s.length + 1;
      var held = start && m[start - 1] && s.length + 1 && m[start - 1] !== 0 ? m[start - 1] : 0;
      if (held === 1) { out.push(s); lv.push(null); tops.push(null); } else if (held === 2) { out.push(s.trim() ? (rep(' ', Math.max(0, lead(s).replace(/\t/g, U).length + delta)) + s.trim()) : ''); lv.push(null); tops.push(null); }
      var w = lead(s).length, body = s.trim(), code = ''; for (var j = 0; j < s.length; j++) code += m[start + j] ? (m[start + j] === 2 || /^(\/\/)/.test(s.slice(j)) ? ' ' : '"') : s[j]; code = code.replace(/\s*"*\s*$/, function (x) { return /\/\//.test(s) ? '' : x; }).trim();
      var top = stack[stack.length - 1], level = 0;
      if (!held) {
        if (CLOSE[code[0]]) { var k = 0, p = stack.length; while (CLOSE[code[k]] && p) { p--; k++; } level = stack[p] ? stack[p].base : 0; }
        else { level = top ? top.base + 1 : 0; if (top && top.sw) { var cs = /^(case\b|default\s*:)/.test(code); level = lang === 'go' ? top.base + (cs ? 0 : 1) : top.base + (cs ? 1 : 2); }
          if (lang !== 'json' && (/^(\.(?!\.)|\?(?!\.)|:)/.test(code) || /(^|[^=!<>])=$|[\w)\]]\.$|=>$/.test(before) || (!(top && top.c === '(') && (/^(&&|\|\|?|[+*%](?![+*]))/.test(code) || /&&$|\|\|$|[^+]\+$/.test(before))))) level++; }
        out.push(body ? rep(U, level) + body : ''); lv.push(level); tops.push(top || null); delta = level * 2 - lead(s).replace(/\t/g, U).length; w = 0;
      }
      var base = held ? (top ? top.base + 1 : 0) : level;
      for (j = 0; j < s.length; j++) { if (m[start + j]) continue; var c = s[j]; if (OPEN[c]) stack.push({ c: c, base: base, line: i, sw: c === '{' && /(^|\s)(switch|select)\b/.test(code), struct: c === '{' && /\bstruct\s*\{$/.test(code) }); else if (CLOSE[c]) { var o = stack.pop(); if (!o || o.c !== CLOSE[c]) { err = o ? 'Dòng ' + (i + 1) + ': dấu ' + c + ' không khớp với dấu ' + o.c + ' ở dòng ' + (o.line + 1) + '.' : 'Dòng ' + (i + 1) + ': dấu ' + c + ' không có dấu mở.'; break; } base = Math.min(base, o.base); } }
      if (code) before = code;
    }
    if (!err && stack.length) err = 'Dòng ' + (stack[stack.length - 1].line + 1) + ': dấu ' + stack[stack.length - 1].c + ' chưa được đóng.';
    if (err) return { error: err };
    if (lang === 'go') { out = out.map(function (s, i) { return lv[i] === null || !/[^\s]/.test(s) ? s : s.replace(/^(\s*[\w.,\s]*(?::=|=|return)\s*&?(?:\[\])?[A-Z][\w.]*) +\{$/, function (x, a) { return /^\s*(if|for|switch|select)\b/.test(a) ? x : a + '{'; }); }); columns(out, lv, tops); }
    return { text: out.join('\n').replace(/^\n+|\s+$/g, ''), kind: 'tidy' };
  }
  /* Go lines up the types of a struct, and the values of a literal. */
  function columns(out, lv, tops) {
    var run = [], mode = null; function flush() { if (run.length > 1) { var w = Math.max.apply(null, run.map(function (r) { return r.a.length; })), t = Math.max.apply(null, run.map(function (r) { return r.tag ? r.b.length : 0; })); run.forEach(function (r) { out[r.i] = r.pad + r.a + rep(' ', w - r.a.length + 1) + (r.tag ? r.b + rep(' ', t - r.b.length + 1) + r.tag : r.b); }); } run = []; }
    out.forEach(function (s, i) {
      var top = tops[i], kind = lv[i] === null || !top || top.c !== '{' || top.sw ? null : top.struct ? 'f' : 'k', x = kind === 'f' ? s.match(/^(\s*)([A-Za-z_]\w*(?:,\s*[A-Za-z_]\w*)*)\s+([^\s`=:(][^`{]*?)\s*(`[^`]*`)?$/) : kind === 'k' ? s.match(/^(\s*)((?:"[^"]*"|[\w.]+):)\s+(\S.*,(?:\s*\/\/.*)?)()$/) : null;
      if (x && /^\s*(\/\/|return\b|case\b|default\b)/.test(s)) x = null; if (!x || mode !== top) flush(); mode = top; if (x) run.push({ i: i, pad: x[1], a: x[2], b: x[3], tag: x[4] || '' });
    }); flush();
  }
  function tidyAt(v, pos) {
    var b = at(v, pos); if (!b) return null; var r = tidy(b.text, b.lang); if (r.error) return { error: r.error };
    var row = v.slice(b.start, pos).split('\n').length - 1, was = lineAt(v, pos), old = v.slice(was.from, was.to), into = Math.max(0, pos - was.from - lead(old).length), L = r.text.split('\n'), gone = b.text.match(/^\n*/)[0].length; row = Math.min(L.length - 1, Math.max(0, row - (r.kind === 'tidy' ? gone : 0)));
    var caret = b.start + L.slice(0, row).reduce(function (n, s) { return n + s.length + 1; }, 0) + Math.min(L[row].length, lead(L[row]).length + into); return { from: b.start, to: b.end, text: r.text, caret: caret, same: r.text === b.text, kind: r.kind, lines: L.length };
  }
  /* Pasted code keeps its shape, one step in from where it lands. */
  function paste(v, a, z, t) {
    var b = at(v, a); if (!b || z > b.end) return null; t = t.replace(/\r/g, '').replace(/\u00a0/g, ' '); if (!/\n/.test(t.trim()) || /^```/m.test(t)) return null; var st = inside(b, a); if (st) return null;
    t = t.replace(/^\n+|\s+$/g, ''); var r = tidy(t, b.lang), L, l = lineAt(v, a), pad = lead(v.slice(l.from, a)), alone = !v.slice(l.from, a).trim();
    if (!r.error && r.kind === 'tidy') { L = r.text.split('\n'); } else { L = t.split('\n'); var k = Math.min.apply(null, L.filter(function (s) { return s.trim(); }).map(function (s) { return lead(s).length; })); L = L.map(function (s) { return s.slice(k); }); }
    var m = scan(L.join('\n'), b.lang).mask, p = 0; L = L.map(function (s, i) { var held = p && m[p - 1] === 1; p += s.length + 1; return i && s && alone && !held ? pad + s : s; }); var text = L.join('\n'); return { from: a, to: z, text: text, caret: a + text.length };
  }
  return { at: at, enter: enter, key: key, back: back, shift: shift, note: note, tidy: tidy, tidyAt: tidyAt, paste: paste, canTidy: function (l) { return TIDY.test(l); }, noteMark: function (l) { return NOTE[l] || ''; } };
})();
