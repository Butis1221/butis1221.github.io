/* Writing screen: text on the left, the real page in the middle, a map of the whole article on the right. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var ta = $('#body'), frame = $('#page'), info = {}, cur = null, last = null, dirty = false, saving = null, seq = 0, device = 'desk', pickFor = null, zoom = 1;
  var STATUS = { draft: 'Nháp', outline: 'Dàn ý', published: 'Đăng' };
  var el = function (tag, text, cls) { var n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  var remote = window.WRITING;   // set by online/online.mjs when this screen runs on the web
  function call(method, path, data) {
    if (remote) return remote.call(method, path, data);
    return fetch('/api/' + path, { method: method, headers: { 'x-writing': '1' }, body: data === undefined ? undefined : data instanceof Blob ? data : JSON.stringify(data) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error); e.code = r.status; throw e; } return j; }); }, function () { throw new Error('Mất kết nối. Công cụ viết bài có thể đã tắt trong Terminal.'); });
  }
  var state = function (t) { $('#save-state').textContent = t; };
  var later = function (fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; };

  /* ---------- open, save ---------- */
  function lists() { return call('GET', 'posts').then(function (d) { info = d; var c = $('#category'); c.textContent = ''; d.categories.forEach(function (n) { c.append(new Option(n, n)); }); }); }
  var picUrl = remote ? remote.picUrl : function (n) { return !n ? '' : /\./.test(n) ? '/assets/images/posts/' + encodeURIComponent(n) : '/picture/' + encodeURIComponent(n); };
  function fields() {
    $$('[data-f]').forEach(function (f) { var v = cur.meta[f.dataset.f] || (f.id === 'status' ? 'draft' : ''); if (f.tagName === 'SELECT' && v && !$$('option', f).some(function (o) { return o.value === v; })) f.append(new Option(v, v)); f.value = v; }); showStatus();
    $('#cover-img').src = picUrl(cur.meta.cover); $('#sample-row').hidden = !cur.meta.sample; $('#sample').checked = !!cur.meta.sample; grow(); summary(); $('#now-title').textContent = cur.meta.title || cur.slug; document.title = (cur.meta.title || cur.slug) + ', viết bài';
  }
  function grow() { ['#title', '#summary'].forEach(function (s) { var t = $(s); t.style.height = 'auto'; t.style.height = t.scrollHeight + 1 + 'px'; }); }
  function summary() { var m = cur.meta, n = (m.tags || '').split(',').filter(function (t) { return t.trim(); }).length; $('#info-sum').textContent = 'Thông tin bài'; $('#info-sum').append(el('span', [m.date ? m.date.split('-').reverse().join('/') : 'chưa có ngày', m.category || 'chưa có chuyên mục', n ? n + ' thẻ' : 'chưa có thẻ'].join(', '))); }
  function open(slug) {
    return flush().then(function () { return call('GET', 'post?slug=' + encodeURIComponent(slug)); }).then(function (p) {
      cur = p; dirty = !!p.restored; ta.value = p.body; ta.scrollTop = 0; ta.setSelectionRange(0, 0); fields(); frame.dataset.slug = ''; state(dirty ? 'Đã lấy lại phần viết dở' : 'Đã lưu'); if (dirty) saveSoon(); history.replaceState(null, '', '#' + slug); return render();
    });
  }
  function reload() { var y = ta.scrollTop, s = ta.selectionStart; return call('GET', 'post?slug=' + cur.slug).then(function (p) { cur = p; dirty = false; ta.value = p.body; ta.setSelectionRange(s, s); ta.scrollTop = y; fields(); state(remote ? 'Đã lấy bản mới nhất' : 'Đã lấy bản mới trên máy'); return render(); }); }
  function save(force) {
    if (!cur || (!dirty && !force)) return Promise.resolve();
    if (saving) return saving.then(function () { return save(); });
    dirty = false; state('Đang lưu…'); var slug = cur.slug;
    saving = call('POST', 'save', { slug: slug, meta: cur.meta, body: ta.value, stamp: cur.stamp, force: !!force }).then(function (r) { saving = null; if (cur.slug === slug) cur.stamp = r.stamp; if (!dirty) state('Đã lưu'); },
      function (e) { saving = null; dirty = true; state('Chưa lưu'); if (e.code === 409) { if (!$('#clash').open) $('#clash').showModal(); } else state('Chưa lưu. ' + e.message); throw e; });
    return saving;
  }
  function flush() { return save(); }
  var saveSoon = later(function () { save().catch(function () {}); }, remote ? remote.pause : 700), renderSoon = later(function () { render(); }, 180);
  function changed() { dirty = true; state('Đang viết…'); if (remote) remote.keep(cur.slug, { meta: cur.meta, body: ta.value, stamp: cur.stamp }); renderSoon(); saveSoon(); }
  addEventListener('beforeunload', function (e) { if (dirty || saving) e.preventDefault(); });
  /* Picks up edits made in another editor, so the page and the map also work next to VS Code. */
  setInterval(function () { if (!cur || dirty || saving || $('#clash').open) return; var s = cur.slug; call('GET', 'stamp?slug=' + s).then(function (r) { if (cur.slug === s && !dirty && !saving && r.stamp && r.stamp !== cur.stamp) reload(); }).catch(function (e) { state(e.message); }); }, remote ? remote.poll : 2000);
  $('#take').addEventListener('click', function () { $('#clash').close(); if (remote) remote.keep(cur.slug, null); reload(); });
  $('#keep').addEventListener('click', function () { $('#clash').close(); save(true).catch(function () {}); });

  if (remote) {
    addEventListener('online', function () { if (dirty) saveSoon(); });
    $('#lock').addEventListener('click', function () { flush().then(remote.lock, function () { state('Chưa lưu xong nên chưa khoá. Kiểm tra mạng rồi thử lại.'); }); });
  }

  /* ---------- the page ---------- */
  var doc = function () { return frame.contentDocument; };
  function render() {
    if (!cur) return Promise.resolve(); var n = ++seq;
    return call('POST', 'render', { slug: cur.slug, meta: cur.meta, body: ta.value }).then(function (r) {
      if (n !== seq) return; last = r; checks();
      var next = new DOMParser().parseFromString(r.html, 'text/html'), d = doc();
      if (frame.dataset.slug === cur.slug && d && $('main', d)) { $('main', d).replaceWith(d.importNode($('main', next), true)); after(); return; }
      return new Promise(function (ok) { frame.onload = function () { frame.dataset.slug = cur.slug; ready(); after(); ok(); }; frame.srcdoc = r.html; });
    }).catch(function (e) { state(e.message); });
  }
  function ready() {
    var d = doc(), st = d.createElement('style'); st.textContent = '[data-l]{cursor:text}[data-now]{outline:2px dashed #b4b4b4;outline-offset:8px}html{scroll-behavior:auto!important}'; d.head.append(st);
    d.addEventListener('click', function (e) {
      var a = e.target.closest('a'), toc = a && a.closest('.toc'); if (a || e.target.closest('summary, button')) e.preventDefault();
      if (toc) { var h = d.getElementById(a.getAttribute('href').slice(1)); if (h) h.scrollIntoView(); return; }
      var b = e.target.closest('[data-l]'); if (b) goLine(+b.dataset.l); else if (e.target.closest('.lead-post h1')) $('#title').focus(); else if (e.target.closest('.stand')) $('#summary').focus();
    });
    frame.contentWindow.addEventListener('scroll', view, { passive: true });
  }
  function after() { fit(); $('.toc details', doc()).open = device !== 'phone'; d_images(); draw(); point(); }
  function d_images() { $$('main img', doc()).forEach(function (i) { i.loading = 'eager'; if (!i.complete) i.addEventListener('load', draw, { once: true }); }); }
  function fit() {
    var s = $('.stage'), w = s.clientWidth, h = s.clientHeight; if (!w) return; var full = device === 'phone' ? 390 : 1200; zoom = Math.min(1, w / full);
    frame.style.width = full + 'px'; frame.style.height = h / zoom + 'px'; frame.style.transform = 'scale(' + zoom + ')'; frame.style.left = Math.max(0, (w - full * zoom) / 2) + 'px';
  }

  /* ---------- the map: drawn from the real positions on the page ---------- */
  var W = 92, scale = .1, top0 = 0, covers = {};
  function thumb(n) { var u = picUrl(n); if (!u) return null; if (!covers[u]) { var i = covers[u] = new Image(); i.onload = draw; i.src = u; } return covers[u].complete && covers[u].naturalWidth ? covers[u] : null; }
  function drawPic(c, img, y, h) { var r = Math.max(W / img.naturalWidth, h / img.naturalHeight), w = W / r, k = h / r; c.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - k) / 2, w, k, 0, y, W, h); }
  function draw() {
    var d = doc(), art = d && $('article', d); if (!art || !last) return;
    var win = frame.contentWindow, sy = win.scrollY, pos = function (n) { var r = n.getBoundingClientRect(); return [r.top + sy, r.height, r.width]; };
    var end = $('.who', d), box = $('.map-scroll'), avail = box.clientHeight - 4; if (avail < 50) return;
    top0 = pos(art)[0]; var e = pos(end), H = e[0] + e[1] - top0; scale = Math.max(.06, Math.min(.2, avail / H));
    var cv = $('#strip'), dpr = devicePixelRatio || 1, ph = Math.ceil(H * scale); cv.width = W * dpr; cv.height = ph * dpr; cv.style.width = W + 'px'; cv.style.height = ph + 'px';
    var c = cv.getContext('2d'); c.scale(dpr, dpr); c.fillStyle = '#fff'; c.fillRect(0, 0, W, ph); var Y = function (y) { return (y - top0) * scale; };
    var lines = function (n, colour, thick, lh) { var p = pos(n), y = Y(p[0]), h = p[1] * scale, k = Math.max(1, Math.round(p[1] / lh)); c.fillStyle = colour; for (var i = 0; i < k; i++) c.fillRect(0, y + h * (i + .5) / k - thick / 2, i === k - 1 && k > 1 ? W * .55 : k === 1 ? Math.min(W, W * Math.max(.3, n.textContent.length / 70)) : W, thick); };
    var pic = $('.lead-post .art', d), pp = pos(pic), im = thumb(cur.meta.cover); if (im) drawPic(c, im, Y(pp[0]), pp[1] * scale); else { c.fillStyle = '#ececec'; c.fillRect(0, Y(pp[0]), W, pp[1] * scale); }
    lines($('.lead-post h1', d), '#000', 5, 48); lines($('.stand', d), '#a8a8a8', 1.5, 28);
    $$('[data-l]', d).forEach(function (n) {
      var p = pos(n), y = Y(p[0]), h = Math.max(2, p[1] * scale), k = n.dataset.k;
      if (k === 'h2') lines(n, '#000', 4, 34); else if (k === 'h3') lines(n, '#000', 2.5, 24); else if (k === 'p') lines(n, '#a8a8a8', 1.5, 29);
      else if (k === 'ul' || k === 'ol') $$('li', n).forEach(function (li) { var q = pos(li), r = Math.max(1, Math.round(q[1] / 29)); for (var i = 0; i < r; i++) { var yy = Y(q[0]) + q[1] * scale * (i + .5) / r; c.fillStyle = '#a8a8a8'; c.fillRect(8, yy - .75, i === r - 1 ? (W - 8) * .6 : W - 8, 1.5); if (!i) { c.fillStyle = '#000'; c.fillRect(1, yy - 1, 3, 2); } } });
      else if (k === 'code') { c.fillStyle = '#141a3c'; c.fillRect(0, y, W, h); c.fillStyle = '#ffe800'; c.fillRect(1, y + 1, W - 2, Math.max(1, 34 * scale)); var src = $('code', n).textContent.split('\n'), g = (h - 4 - 34 * scale) / src.length; y += 34 * scale; c.fillStyle = 'rgb(255 255 255 / .75)'; src.forEach(function (l, i) { var ind = l.search(/\S/); if (ind >= 0) c.fillRect(4 + ind * 1.1, y + 4 + i * g, Math.min(W - 8 - ind * 1.1, (l.length - ind) * 1.1), Math.max(.6, Math.min(1.5, g * .55))); }); }
      else if (k === 'table') { c.strokeStyle = '#000'; c.lineWidth = 1; c.strokeRect(.5, y + .5, W - 1, h - 1); var rows = $$('tr', n), cols = $$('th', n).length; c.fillStyle = '#000'; rows.forEach(function (r, i) { if (i) { c.globalAlpha = i === 1 ? 1 : .3; c.fillRect(0, Y(pos(r)[0]), W, 1); } }); c.globalAlpha = .3; for (var j = 1; j < cols; j++) c.fillRect(W * j / cols, y, 1, h); c.globalAlpha = 1; }
      else if (k === 'quote') lines(n, '#000', 3, 35);
      else if (k === 'note') { c.strokeStyle = '#ff00bc'; c.lineWidth = 2; c.strokeRect(1, y + 1, W - 2, h - 2); c.fillStyle = '#a8a8a8'; for (var q = 1; q * 25 * scale < h - 4; q++) c.fillRect(6, y + q * 25 * scale + 1, W - 14, 1.5); }
      else if (k === 'image' || k === 'diagram') { var f = $$('.art', n).filter(function (q) { return q.offsetWidth; })[0]; if (!f) return; var fp = pos(f), sv = $('svg', f), i2 = $('img', f), col = sv ? '#ffe800' : '#d8d8d8'; if (i2 && i2.naturalWidth) drawPic(c, i2, Y(fp[0]), fp[1] * scale); else { c.fillStyle = col; c.fillRect(0, Y(fp[0]), W, fp[1] * scale); if (sv) { var key = 'svg' + sum(sv.outerHTML); if (!covers[key]) { var ii = covers[key] = new Image(), copy = sv.cloneNode(true), vb = sv.viewBox.baseVal; copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('width', vb.width); copy.setAttribute('height', vb.height); ii.onload = draw; ii.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + vb.width + '" height="' + vb.height + '"><style>.pl{mix-blend-mode:multiply}.press{isolation:isolate}</style>' + copy.outerHTML + '</svg>'); } if (covers[key].naturalWidth) { if (k === 'diagram') c.drawImage(covers[key], 0, Y(fp[0]), W, fp[1] * scale); else drawPic(c, covers[key], Y(fp[0]), fp[1] * scale); } } } }
    });
    /* problems sit on the block they belong to */
    last.issues.filter(function (i) { return i.line; }).sort(function (a) { return a.level === 'error' ? 1 : -1; }).forEach(function (i) { var b = blockAt(i.line); if (!b) return; var y = Math.min(ph - 6, Math.max(6, Y(pos(b)[0]) + 5)); c.beginPath(); c.arc(W - 7, y, 4, 0, 7); c.fillStyle = i.level === 'error' ? '#ff00bc' : '#fff'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#ff00bc'; c.stroke(); });
    /* names, moved down just enough not to overlap */
    var ol = $('#labels'), y1 = 0, active = document.activeElement && document.activeElement.closest('#labels li'), keep = active ? $$('li', ol).indexOf(active) : -1; ol.textContent = '';
    last.sections.forEach(function (s) {
      var h = s.id === 'start' ? blockAt(s.line) : d.getElementById(s.id); if (!h) return; var y = Math.max(y1, Y(pos(h)[0]) - 3), li = el('li', undefined, s.empty ? 'empty' : ''), b = el('button'), err = last.issues.filter(function (i) { return i.level === 'error' && i.line >= s.line && blockSection(i.line) === s; }).length;
      b.type = 'button'; b.append(el('b', s.title), el('span', s.empty ? 'chưa viết' : s.words + ' từ' + (err ? ', ' + err + ' chỗ cần sửa' : ''))); b.title = s.title; b.addEventListener('click', function () { goLine(s.line); scrollPage(s.line, true); }); li.style.top = y + 'px'; li.append(b); ol.append(li); y1 = y + 34;
    });
    $$('li', ol).forEach(function (li, i, a) { var next = a[i + 1]; if (!next || parseFloat(next.style.top) - parseFloat(li.style.top) >= 49) li.className += ' two'; });
    if (keep >= 0 && ol.children[keep]) $('button', ol.children[keep]).focus();
    $('#map').style.height = Math.max(ph, y1) + 'px'; $('#stats').textContent = last.words.toLocaleString('vi-VN') + ' từ, khoảng ' + last.minutes + ' phút đọc'; view(); point();
  }
  function blockSection(line) { return last.sections.filter(function (s) { return s.line <= line; }).pop(); }
  function blockAt(line) { var hit = null; $$('[data-l]', doc()).forEach(function (n) { if (+n.dataset.l <= line) hit = n; }); return hit || $('[data-l]', doc()); }
  function view() {
    var win = frame.contentWindow, f = $('#frame'), max = parseFloat($('#strip').style.height) || 0; if (!win) return;
    var a = Math.max(0, (win.scrollY - top0) * scale), b = Math.min(max, (win.scrollY + win.innerHeight - top0) * scale); f.hidden = b <= a; f.style.top = a + 'px'; f.style.height = Math.max(6, b - a) + 'px';
    var box = $('.map-scroll'); if (box.scrollHeight > box.clientHeight + 2) { if (a < box.scrollTop) box.scrollTop = a - 10; else if (b > box.scrollTop + box.clientHeight) box.scrollTop = b - box.clientHeight + 10; }
  }
  function lineNow() { return ta.value.slice(0, ta.selectionStart).split('\n').length; }
  function point() {
    var d = doc(); if (!d || !last) return; var line = lineNow(), b = blockAt(line), h = $('#here'); $$('[data-now]', d).forEach(function (n) { n.removeAttribute('data-now'); }); h.hidden = !b; if (!b) return;
    if (document.activeElement === ta) b.setAttribute('data-now', ''); var r = b.getBoundingClientRect(); h.style.top = Math.max(5, (r.top + frame.contentWindow.scrollY - top0) * scale + 3) + 'px';
    var s = blockSection(line), k = last.sections.indexOf(s); $$('#labels button').forEach(function (n, i) { i === k ? n.setAttribute('aria-current', 'true') : n.removeAttribute('aria-current'); });
  }
  function scrollPage(line, force) { var b = blockAt(line); if (!b) return; var r = b.getBoundingClientRect(), win = frame.contentWindow; if (force || r.top < 40 || r.top > win.innerHeight * .7) win.scrollTo(0, Math.max(0, r.top + win.scrollY - win.innerHeight * .22)); }
  var strip = $('#strip'); function drag(e) { var y = e.clientY - strip.getBoundingClientRect().top; frame.contentWindow.scrollTo(0, y / scale + top0 - frame.contentWindow.innerHeight / 2); }
  strip.addEventListener('pointerdown', function (e) { strip.setPointerCapture(e.pointerId); drag(e); }); strip.addEventListener('pointermove', function (e) { if (e.buttons) drag(e); });
  strip.addEventListener('click', function (e) { var y = (e.clientY - strip.getBoundingClientRect().top) / scale + top0, sy = frame.contentWindow.scrollY, best = null; $$('[data-l]', doc()).forEach(function (n) { if (n.getBoundingClientRect().top + sy <= y + 10) best = n; }); if (best) place(+best.dataset.l); });

  /* ---------- moving around in the text ---------- */
  var ghost = el('div'); ghost.setAttribute('aria-hidden', 'true'); document.body.append(ghost);
  function place(line) {
    var L = ta.value.split('\n'), at = L.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0), s = getComputedStyle(ta); ta.setSelectionRange(at, at);
    ghost.style.cssText = 'position:absolute;visibility:hidden;left:-9999px;top:0;white-space:pre-wrap;overflow-wrap:break-word;width:' + ta.clientWidth + 'px;padding:' + s.padding + ';font:' + s.font + ';line-height:' + s.lineHeight; ghost.style.paddingBottom = 0;
    ghost.textContent = ta.value.slice(0, at) + '\u200b'; ta.scrollTop = Math.max(0, ghost.offsetHeight - ta.clientHeight * .3); ghost.textContent = ''; point();
  }
  function goLine(line) { view_(); ta.focus({ preventScroll: true }); place(line); }
  function view_() { if (innerWidth <= 980) show('edit'); }
  var follow = later(function () { point(); scrollPage(lineNow()); }, 60);
  ['keyup', 'click'].forEach(function (e) { ta.addEventListener(e, follow); }); ta.addEventListener('blur', point);

  /* ---------- checks ---------- */
  function checks() {
    var e = last.issues.filter(function (i) { return i.level === 'error'; }), t = last.issues.filter(function (i) { return i.level === 'tip'; }), ul = $('#check-list');
    $('#check-sum').textContent = e.length ? 'Còn ' + e.length + ' việc trước khi đăng' + (t.length ? ', ' + t.length + ' gợi ý' : '') : t.length ? 'Đủ điều kiện đăng, có ' + t.length + ' gợi ý' : 'Đủ điều kiện đăng';
    ul.textContent = ''; e.concat(t).forEach(function (i) { var li = el('li'), b = el('button'); b.type = 'button'; b.append(el('i', undefined, 'dot ' + i.level), el('span', i.msg)); b.setAttribute('aria-label', (i.level === 'error' ? 'Cần sửa: ' : 'Gợi ý: ') + i.msg); b.addEventListener('click', function () { if (i.line) { goLine(i.line); scrollPage(i.line, true); } else { var f = $('#' + i.field); if (f && f.closest('#more-info')) $('#more-info').open = true; if (f) f.focus(); } }); li.append(b); ul.append(li); });
    $$('[data-f], #cover').forEach(function (f) { f.classList.toggle('bad', e.some(function (i) { return i.field === f.id; })); });
  }

  function sum(s) { for (var i = 0, h = 5381; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h + '-' + s.length; }
  /* ---------- status: a list we can draw ourselves. The select underneath still holds the value. ---------- */
  function showStatus() { var v = $('#status').value; $('#status-btn').dataset.s = v; $('#status-now').textContent = STATUS[v] || v; $$('#status-list li').forEach(function (l) { l.setAttribute('aria-selected', l.dataset.v === v); }); }
  var stBtn = $('#status-btn'), stList = $('#status-list'), stAt = 0;
  function stMove(i) { var l = $$('li', stList); stAt = (i + l.length) % l.length; l.forEach(function (n, k) { n.classList.toggle('at', k === stAt); }); stList.setAttribute('aria-activedescendant', l[stAt].id); }
  function stOpen(on, back) { stList.hidden = !on; stBtn.setAttribute('aria-expanded', on); if (on) { stMove(Math.max(0, $$('li', stList).findIndex(function (l) { return l.dataset.v === $('#status').value; }))); stList.focus(); } else if (back) stBtn.focus(); }
  function stPick(v) { var s = $('#status'); stOpen(false, true); if (s.value !== v) { s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); } }
  stBtn.addEventListener('click', function () { stOpen(stList.hidden); }); stBtn.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); stOpen(true); } });
  stBtn.addEventListener('mousedown', function (e) { if (!stList.hidden) e.preventDefault(); }); $('#status').addEventListener('input', showStatus);
  stList.addEventListener('focusout', function () { stOpen(false); });
  stList.addEventListener('keydown', function (e) { var k = e.key; if (k === 'ArrowDown') stMove(stAt + 1); else if (k === 'ArrowUp') stMove(stAt - 1); else if (k === 'Home') stMove(0); else if (k === 'End') stMove(-1); else if (k === 'Enter' || k === ' ') stPick($$('li', stList)[stAt].dataset.v); else if (k === 'Escape') stOpen(false, true); else return; e.preventDefault(); });
  $$('li', stList).forEach(function (l, i) { l.addEventListener('mousemove', function () { if (stAt !== i) stMove(i); }); l.addEventListener('mousedown', function (e) { e.preventDefault(); }); l.addEventListener('click', function () { stPick(l.dataset.v); }); });
  /* ---------- typing helpers. insertText keeps undo working. ---------- */
  function insert(text, a, b) { ta.focus(); var s = ta.selectionStart; document.execCommand('insertText', false, text); if (a !== undefined) ta.setSelectionRange(s + a, s + b); follow(); }
  function wrap(m, ph) { var s = ta.value.slice(ta.selectionStart, ta.selectionEnd) || ph; insert(m + s + m, m.length, m.length + s.length); }
  function block(text, pick) { ta.focus(); var v = ta.value, s = ta.selectionStart, before = v.slice(0, s), pre = !before || /\n\n$/.test(before) ? '' : /\n$/.test(before) ? '\n' : '\n\n', post = /^\n\n/.test(v.slice(ta.selectionEnd)) ? '' : /^\n/.test(v.slice(ta.selectionEnd)) ? '\n' : '\n\n', i = pre.length + (pick ? text.indexOf(pick) : text.length); insert(pre + text + post, i, i + (pick ? pick.length : 0)); }
  var ins = {
    h2: function () { block('## Tên mục', 'Tên mục'); }, h3: function () { block('### Tên mục nhỏ', 'Tên mục nhỏ'); }, bold: function () { wrap('**', 'chữ đậm'); }, code: function () { wrap('`', 'code'); },
    link: function () { var s = ta.value.slice(ta.selectionStart, ta.selectionEnd) || 'chữ hiện ra'; insert('[' + s + '](https://)', s.length + 3, s.length + 11); },
    list: function () { block('- Ý thứ nhất\n- Ý thứ hai\n- Ý thứ ba', 'Ý thứ nhất'); }, block: function () { block('```ts ten-file.ts\nconst x = 1;\n```', 'ten-file.ts'); }, diagram: function () { block('```diagram Câu chú thích\nCustomer -> API: request\nAPI -> PostgreSQL: save\nPostgreSQL: one row\n```', 'Câu chú thích'); }, table: function () { block('| Cột 1 | Cột 2 |\n| --- | --- |\n| ô | ô |\n| ô | ô |', 'Cột 1'); },
    note: function () { block('> [!NOTE]\n> **Ý chính.** Phần giải thích.', 'Ý chính.'); }, quote: function () { block('> Một câu đáng nhớ.', 'Một câu đáng nhớ.'); }, image: function () { pictures('body'); }
  };
  $$('[data-in]').forEach(function (b) { b.addEventListener('mousedown', function (e) { e.preventDefault(); }); b.addEventListener('click', function () { ins[b.dataset.in](); }); });
  ta.addEventListener('keydown', function (e) {
    var mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(); if (mod && k === 'b') { e.preventDefault(); ins.bold(); } else if (mod && k === 'e') { e.preventDefault(); ins.code(); }
    /* Tab indents inside code only. Elsewhere it moves on, as it does on any form. */
    else if (e.key === 'Tab' && !e.shiftKey && !mod && (ta.value.slice(0, ta.selectionStart).match(/^```/gm) || []).length % 2) { e.preventDefault(); insert('  '); }
  });
  addEventListener('keydown', function (e) { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(true).catch(function () {}); } });
  ta.addEventListener('input', changed);
  $$('.names textarea').forEach(function (f) { f.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); (f.id === 'title' ? $('#summary') : ta).focus(); } }); });
  $$('[data-f]').forEach(function (f) { f.addEventListener('input', function () { cur.meta[f.dataset.f] = f.value.replace(/\s*\n\s*/g, ' '); grow(); summary(); if (f.id === 'title') $('#now-title').textContent = f.value || cur.slug; changed(); }); });

  $('#sample').addEventListener('change', function () { cur.meta.sample = this.checked ? 'yes' : ''; changed(); });

  /* ---------- pictures ---------- */
  function pictures(target) {
    pickFor = target; $('#pic-err').textContent = ''; var g = $('#grid'); g.textContent = '';
    info.uploads.concat(info.drawings).forEach(function (n) { var b = el('button'), i = el('img'); b.type = 'button'; i.src = picUrl(n); i.alt = ''; i.loading = 'lazy'; b.append(i, el('span', n)); if (target === 'cover') b.setAttribute('aria-pressed', n === cur.meta.cover); b.addEventListener('click', function () { choose(n); }); g.append(b); }); $('#pics').showModal();
  }
  function choose(n) { $('#pics').close(); if (pickFor === 'cover') { cur.meta.cover = n; fields(); changed(); } else block('![Mô tả ảnh](' + n + ' "Chú thích")', 'Mô tả ảnh'); }
  function upload(f) { return call('POST', 'image?name=' + encodeURIComponent(f.name || 'image.png'), f).then(function (r) { info.uploads.push(r.name); return r.name; }); }
  $('#cover').addEventListener('click', function () { pictures('cover'); });
  $('#file').addEventListener('change', function () { var f = this.files[0], self = this; if (f) upload(f).then(choose, function (e) { $('#pic-err').textContent = e.message; }).then(function () { self.value = ''; }); });
  function take(files) { pickFor = 'body'; return files.reduce(function (p, f) { return p.then(function () { return upload(f).then(choose); }); }, Promise.resolve()).catch(function (e) { state(e.message); }); }
  var imgs = function (dt) { return Array.prototype.slice.call(dt.files || []).filter(function (f) { return /^image\//.test(f.type); }); };
  ta.addEventListener('paste', function (e) { var f = imgs(e.clipboardData); if (f.length) { e.preventDefault(); take(f); } });
  ta.addEventListener('dragover', function (e) { if (Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') > -1) { e.preventDefault(); document.body.classList.add('drop'); } }); ta.addEventListener('dragleave', function () { document.body.classList.remove('drop'); });
  ta.addEventListener('drop', function (e) { document.body.classList.remove('drop'); if (e.dataTransfer.files.length) { e.preventDefault(); take(imgs(e.dataTransfer)); } });

  /* ---------- list, new, build ---------- */
  function openList() {
    flush().catch(function () {}).then(lists).then(function () {
      if (cur) $('#category').value = cur.meta.category || ''; var ul = $('#posts'); ul.textContent = '';
      info.posts.forEach(function (p) { var li = el('li'), b = el('button'); b.type = 'button'; b.dataset.s = p.status; var mk = el('i'); mk.className = 'ink-mark'; var dt = el('span', p.date); dt.className = 'date'; b.append(mk, el('b', p.title), el('span', STATUS[p.status] || p.status), dt, el('span', p.errors ? 'còn ' + p.errors + ' việc' : '')); b.addEventListener('click', function () { $('#list').close(); open(p.slug).catch(function (e) { state(e.message); }); }); li.append(b); ul.append(li); });
      $('#new-err').textContent = ''; if (!$('#list').open) $('#list').showModal();
    }).catch(function (e) { state(e.message); });
  }
  $('#open-list').addEventListener('click', openList);
  $('#new').addEventListener('submit', function (e) { e.preventDefault(); var i = $('#new-title'); call('POST', 'new', { title: i.value }).then(function (r) { i.value = ''; $('#list').close(); return lists().then(function () { return open(r.slug); }).then(function () { $('#summary').focus(); }); }).catch(function (x) { $('#new-err').textContent = x.message; }); });
  $('#build').addEventListener('click', function () {
    var b = this, box = $('#result-in'); b.disabled = true; if (remote) state('Đang đưa lên mạng…');
    flush().then(function () { return call('POST', 'build', {}); }).then(function (r) {
      box.textContent = ''; var ul = el('ul');
      if (!r.ok) { box.append(el('h2', 'Trang web chưa thay đổi'), el('p', 'Những bài này còn lỗi. Sửa xong rồi cập nhật lại.')); r.bad.forEach(function (p) { var li = el('li'), a = el('a', p.title); a.href = '#' + p.slug; a.addEventListener('click', function (e) { e.preventDefault(); $('#result').close(); open(p.slug); }); li.append(a, ': ' + p.first); ul.append(li); }); }
      else {
        var n = r.changed.length + r.removed.length, live = cur.meta.status === 'published'; box.append(el('h2', n ? 'Đã cập nhật trang web' : 'Trang web đã là bản mới nhất'));
        box.append(el('p', live ? (remote ? 'Bài này sẽ hiện trên mạng sau khoảng một phút.' : 'Trang web trên máy bạn đã có bài này.') : cur.meta.status === 'outline' ? 'Bài đang mở hiện trên Blog dưới dạng dàn ý.' : 'Bài đang mở là nháp nên chưa hiện trên web. Đổi trạng thái sang Đăng khi bạn sẵn sàng.'));
        [live ? ['/articles/' + cur.slug + '.html', 'Mở bài này'] : null, ['/blog.html', 'Mở trang Blog']].filter(Boolean).forEach(function (l) { var li = el('li'), a = el('a', l[1]); a.href = l[0]; a.target = '_blank'; li.append(a); ul.append(li); });
        box.append(ul); if (!remote) box.append(el('p', 'Muốn người khác thấy, bạn vẫn cần đưa thư mục web lên nơi lưu trữ.')); else if (n && !live) box.append(el('p', 'Thay đổi hiện trên mạng sau khoảng một phút.')); state('Đã lưu'); $('#result').showModal(); return;
      }
      box.append(ul); $('#result').showModal();
    state('Đã lưu'); }).catch(function (e) { state(e.message); }).then(function () { b.disabled = false; });
  });
  $$('[data-close]').forEach(function (b) { b.addEventListener('click', function () { b.closest('dialog').close(); }); });
  $$('dialog:not(#clash)').forEach(function (d) { d.addEventListener('click', function (e) { if (e.target === d) d.close(); }); }); $('#clash').addEventListener('cancel', function (e) { e.preventDefault(); });

  /* ---------- layout ---------- */
  function press(attr, v) { $$('button[data-' + attr + ']').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset[attr] === v); }); }
  function show(v) { document.body.dataset.view = v; press('view', v); fit(); draw(); }
  $$('button[data-view]').forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.view); }); });
  $$('[data-device]').forEach(function (b) { b.addEventListener('click', function () { device = b.dataset.device; press('device', device); $('.toc details', doc()).open = device !== 'phone'; fit(); requestAnimationFrame(function () { draw(); scrollPage(lineNow(), true); }); }); });
  new ResizeObserver(function () { if (cur) grow(); fit(); draw(); }).observe($('main'));

  lists().then(function () { var want = location.hash.slice(1), p = info.posts.filter(function (x) { return x.slug === want; })[0] || info.posts[0]; if (p) return open(p.slug); $('#now-title').textContent = 'Chưa có bài nào'; openList(); }).catch(function (e) { state(e.message); });
})();
