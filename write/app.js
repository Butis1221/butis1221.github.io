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
  var recall = function (k, v) { try { if (v === undefined) return localStorage.getItem('writing.' + k); localStorage.setItem('writing.' + k, v); } catch (e) { /* nothing to remember with */ } return null; };
  var later = function (fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; };

  /* ---------- open, save ---------- */
  function lists() { return call('GET', 'posts').then(function (d) { info = d; var c = $('#category'); c.textContent = ''; d.categories.forEach(function (n) { c.append(new Option(n, n)); }); c.append(new Option('Thêm chuyên mục…', '+')); if (cur && cur.meta.category) c.value = cur.meta.category; }); }
  var picUrl = remote ? remote.picUrl : function (n) { return !n ? '' : /\./.test(n) ? '/assets/images/posts/' + encodeURIComponent(n) : '/picture/' + encodeURIComponent(n); };
  function fields() {
    $$('[data-f]').forEach(function (f) { var v = cur.meta[f.dataset.f] || (f.id === 'status' ? 'draft' : ''); if (f.tagName === 'SELECT' && v && !$$('option', f).some(function (o) { return o.value === v; })) f.append(new Option(v, v)); f.value = v; }); showStatus();
    $('#cover-img').src = picUrl(cur.meta.cover); $('#sample-row').hidden = !cur.meta.sample; $('#sample').checked = !!cur.meta.sample; grow(); summary(); used(); goal(); $('#now-title').textContent = cur.meta.title || cur.slug; document.title = (cur.meta.title || cur.slug) + ', viết bài';
  }
  /* Tags used before, to pick instead of retype. */
  function used() {
    var on = tagList(), g = $('#used-tags'); g.textContent = ''; $('#used').hidden = !info.tags || !info.tags.length;
    (info.tags || []).slice(0, 24).forEach(function (t) { var b = el('button', t); b.type = 'button'; b.setAttribute('aria-pressed', on.some(function (x) { return x.toLowerCase() === t.toLowerCase(); })); b.addEventListener('click', function () {
      var now = tagList(), left = now.filter(function (x) { return x.toLowerCase() !== t.toLowerCase(); }), f = $('#tags'), k = $$('button', g).indexOf(b); f.value = (left.length < now.length ? left : now.concat(t)).join(', '); f.dispatchEvent(new Event('input', { bubbles: true })); $$('button', g)[k].focus(); }); g.append(b); });
  }
  function tagList() { return (cur.meta.tags || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean); }
  function grow() { ['#title', '#summary'].forEach(function (s) { var t = $(s); t.style.height = 'auto'; t.style.height = t.scrollHeight + 1 + 'px'; }); }
  function summary() { var m = cur.meta, n = (m.tags || '').split(',').filter(function (t) { return t.trim(); }).length; $('#info-sum').textContent = 'Thông tin bài'; $('#info-sum').append(el('span', [m.date ? m.date.split('-').reverse().join('/') : 'chưa có ngày', m.category || 'chưa có chuyên mục', n ? n + ' thẻ' : 'chưa có thẻ'].join(', '))); }
  function open(slug) {
    return flush().then(function () { return call('GET', 'post?slug=' + encodeURIComponent(slug)); }).then(function (p) {
      cur = p; dirty = !!p.restored; ta.value = p.body; ta.scrollTop = 0; ta.setSelectionRange(0, 0); fields(); frame.dataset.slug = ''; state(dirty ? 'Đã lấy lại phần viết dở' : 'Đã lưu'); if (dirty) saveSoon(); history.replaceState(null, '', '#' + slug); recall('last', slug); return render();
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
  function changed() { dirty = true; touched = true; goal(); state('Đang viết…'); if (remote) remote.keep(cur.slug, { meta: cur.meta, body: ta.value, stamp: cur.stamp }); renderSoon(); saveSoon(); }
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
    if (!cur) return Promise.resolve(); var n = ++seq, as = cur.meta.status || 'draft'; touched = false;
    return call('POST', 'render', { slug: cur.slug, meta: cur.meta, body: ta.value }).then(function (r) {
      if (n !== seq) return; last = r; last.slug = cur.slug; last.as = as; checks(); goal();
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
  function toIssue(i) { if (i.line) { goLine(i.line); scrollPage(i.line, true); return; } view_(); var f = $('#' + i.field); if (f && f.closest('#more-info')) $('#more-info').open = true; if (f) f.focus(); }
  function checks() {
    var e = last.issues.filter(function (i) { return i.level === 'error'; }), t = last.issues.filter(function (i) { return i.level === 'tip'; }), ul = $('#check-list');
    $('#check-sum').textContent = e.length ? 'Còn ' + e.length + ' việc trước khi đăng' + (t.length ? ', ' + t.length + ' gợi ý' : '') : t.length ? 'Đủ điều kiện đăng, có ' + t.length + ' gợi ý' : cur.meta.status === 'outline' ? 'Dàn ý đã ổn. Muốn đăng cả bài thì mỗi mục cần có nội dung.' : 'Đủ điều kiện đăng';
    ul.textContent = ''; e.concat(t).forEach(function (i) { var li = el('li'), b = el('button'); b.type = 'button'; b.append(el('i', undefined, 'dot ' + i.level), el('span', i.msg)); b.setAttribute('aria-label', (i.level === 'error' ? 'Cần sửa: ' : 'Gợi ý: ') + i.msg); b.addEventListener('click', function () { toIssue(i); }); li.append(b); ul.append(li); });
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
  /* ---------- one main button. It says what will happen on the site, for this article, right now. ---------- */
  function goal() {
    var s = cur.meta.status || 'draft', l = last && last.slug === cur.slug ? last.live : null, g;
    /* The answer about the site is a moment old while typing, or right after the status changed. Never offer the opposite of what was just chosen. */
    if (l && l !== 'off' && last.as !== s) l = last.as === 'outline' && s === 'published' ? 'off' : 'old'; else if (l === 'on' && touched && s === 'published') l = 'old';
    if (s === 'published') g = l === 'on' ? { text: 'Xem bài', see: true } : { text: l === 'old' ? 'Cập nhật bài' : 'Đăng bài', done: l === 'old' ? 'Đã cập nhật bài' : 'Đã đăng bài' };
    else if (s === 'outline') g = l === 'on' ? { text: 'Đăng bài', up: true, done: 'Đã đăng bài' } : { text: l === 'old' ? 'Cập nhật dàn ý' : 'Đăng dàn ý', done: 'Dàn ý đã lên Blog' };
    else g = l === 'old' ? { text: 'Gỡ khỏi web', done: 'Đã gỡ bài khỏi web' } : { text: 'Đăng bài', up: true, done: 'Đã đăng bài' };
    if (!sending) $('#build').textContent = g.text; $('#live').textContent = !l ? '' : l === 'on' ? 'Web đã có bản này' : l === 'old' ? (s === 'draft' ? 'Bài vẫn đang hiện trên web' : 'Web đang là bản cũ') : 'Chưa lên web'; $('#live').title = $('#live').textContent; $('#live').dataset.live = l || ''; return g;
  }
  var sending = false, touched = false;

  /* ---------- typing helpers. insertText keeps undo working. ---------- */
  function insert(text, a, b) { ta.focus(); var s = ta.selectionStart; document.execCommand('insertText', false, text); if (a !== undefined) ta.setSelectionRange(s + a, s + b); follow(); }
  function wrap(m, ph) { var s = ta.value.slice(ta.selectionStart, ta.selectionEnd) || ph; insert(m + s + m, m.length, m.length + s.length); }
  function block(text, pick) { ta.focus(); var v = ta.value, s = ta.selectionStart, before = v.slice(0, s), pre = !before || /\n\n$/.test(before) ? '' : /\n$/.test(before) ? '\n' : '\n\n', post = /^\n\n/.test(v.slice(ta.selectionEnd)) ? '' : /^\n/.test(v.slice(ta.selectionEnd)) ? '\n' : '\n\n', i = pre.length + (pick ? text.indexOf(pick) : text.length); insert(pre + text + post, i, i + (pick ? pick.length : 0)); }
  var ins = {
    h2: function () { block('## Tên mục', 'Tên mục'); }, h3: function () { block('### Tên mục nhỏ', 'Tên mục nhỏ'); }, bold: function () { wrap('**', 'chữ đậm'); }, code: function () { wrap('`', 'code'); },
    link: function () { var s = ta.value.slice(ta.selectionStart, ta.selectionEnd) || 'chữ hiện ra'; insert('[' + s + '](https://)', s.length + 3, s.length + 11); },
    steps: function () { block('1. Bước thứ nhất\n2. Bước thứ hai\n3. Bước thứ ba', 'Bước thứ nhất'); },
    list: function () { block('- Ý thứ nhất\n- Ý thứ hai\n- Ý thứ ba', 'Ý thứ nhất'); }, block: function () { block('```ts ten-file.ts\nconst x = 1;\n```', 'ten-file.ts'); }, diagram: function () { block('```diagram Câu chú thích\nCustomer -> API: request\nAPI -> PostgreSQL: save\nPostgreSQL: one row\n```', 'Câu chú thích'); }, table: function () { block('| Cột 1 | Cột 2 |\n| --- | --- |\n| ô | ô |\n| ô | ô |', 'Cột 1'); },
    note: function () { block('> [!NOTE]\n> **Ý chính.** Phần giải thích.', 'Ý chính.'); }, quote: function () { block('> Một câu đáng nhớ.', 'Một câu đáng nhớ.'); }, image: function () { pictures('body'); }
  };
  var KEYS = { b: 'bold', e: 'code', k: 'link' };
  $$('.bar [data-in]').forEach(function (b) { b.addEventListener('mousedown', function (e) { e.preventDefault(); }); b.addEventListener('click', function () { ins[b.dataset.in](); }); });

  /* ---------- the insert menu: / on an empty line, or "Khối khác" ---------- */
  var BLOCKS = [['h2', 'Mục', 'Tiêu đề lớn, hiện trong mục lục', 'muc tieu de heading h2 section'], ['h3', 'Mục nhỏ', 'Tiêu đề bên trong một mục', 'muc nho tieu de h3 heading'], ['list', 'Danh sách', 'Các ý, mỗi ý một dòng', 'danh sach list y bullet'], ['steps', 'Các bước', 'Danh sách đánh số', 'cac buoc so thu tu steps numbered ol'], ['block', 'Khối code', 'Code có màu, số dòng và tên file', 'khoi code block'], ['diagram', 'Sơ đồ', 'Viết A -> B, hình tự vẽ', 'so do diagram hinh flow'], ['image', 'Ảnh', 'Tải lên hoặc chọn tranh có sẵn', 'anh hinh image picture tranh'], ['table', 'Bảng', 'Hàng và cột', 'bang table'], ['note', 'Ghi chú', 'Ô nổi bật cho một ý cần nhớ', 'ghi chu note luu y'], ['quote', 'Trích dẫn', 'Một câu, chữ rất lớn', 'trich dan quote']];
  var menu = $('#insert'), found = [], at = 0, slash = -1, flat = function (t) { return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase(); };
  function caret() { var s = getComputedStyle(ta), r = ta.getBoundingClientRect(), m = el('span', '\u200b'), o; ghost.style.cssText = 'position:absolute;visibility:hidden;left:-9999px;top:0;white-space:pre-wrap;overflow-wrap:break-word;width:' + ta.clientWidth + 'px;padding:' + s.padding + ';font:' + s.font + ';line-height:' + s.lineHeight; ghost.textContent = ta.value.slice(0, ta.selectionStart); ghost.append(m); o = { x: r.left + m.offsetLeft, y: r.top + m.offsetTop - ta.scrollTop, h: parseFloat(s.lineHeight) || 24 }; ghost.textContent = ''; return o; }
  function menuAt(i) { at = (i + found.length) % found.length; $$('li', menu).forEach(function (l, k) { l.setAttribute('aria-selected', k === at); if (k === at) { ta.setAttribute('aria-activedescendant', l.id); if (l.scrollIntoView && menu.scrollHeight > menu.clientHeight) l.scrollIntoView({ block: 'nearest' }); } }); }
  function menuShow(word, from, box) {
    var w = flat(word); found = BLOCKS.filter(function (b) { return !w || b[3].split(' ').concat(flat(b[1]).replace(/ /g, '')).some(function (x) { return x.indexOf(w) === 0; }); }); if (!found.length) return menuHide(); slash = from; menu.textContent = '';
    found.forEach(function (b, i) { var l = el('li'); l.id = 'in-' + b[0]; l.dataset.in = b[0]; l.setAttribute('role', 'option'); l.append(el('b', b[1]), el('span', b[2])); l.addEventListener('mousemove', function () { if (at !== i) menuAt(i); }); l.addEventListener('mousedown', function (e) { e.preventDefault(); }); l.addEventListener('click', function () { menuPick(i); }); menu.append(l); });
    menu.hidden = false; menu.style.maxHeight = ''; var h = menu.offsetHeight, below = innerHeight - box.y - box.h - 16, above = box.y - 16, up = h > below && above > below; menu.style.maxHeight = Math.max(120, up ? above : below) + 'px'; h = menu.offsetHeight; menu.style.left = Math.max(12, Math.min(box.x, innerWidth - menu.offsetWidth - 20)) + 'px'; menu.style.top = (up ? box.y - h - 6 : box.y + box.h + 6) + 'px';
    $('#more-in').setAttribute('aria-expanded', from < 0); ta.setAttribute('aria-controls', 'insert'); menuAt(0);
  }
  function menuHide() { if (menu.hidden) return; menu.hidden = true; slash = -1; $('#more-in').setAttribute('aria-expanded', 'false'); ta.removeAttribute('aria-activedescendant'); ta.removeAttribute('aria-controls'); }
  function menuPick(i) { var k = found[i][0], from = slash; menuHide(); ta.focus(); if (from >= 0) { ta.setSelectionRange(from, ta.selectionStart); document.execCommand('delete'); } ins[k](); }
  function menuType() {
    var p = ta.selectionStart, v = ta.value, from = v.lastIndexOf('\n', p - 1) + 1, end = v.indexOf('\n', p), m = v.slice(from, p).match(/^\/([^\s/]{0,14})$/);
    if (!m || p !== ta.selectionEnd || v.slice(p, end < 0 ? v.length : end).trim() || (v.slice(0, from).match(/^```/gm) || []).length % 2) return menuHide(); menuShow(m[1], from, caret());
  }
  $('#more-in').addEventListener('mousedown', function (e) { e.preventDefault(); });
  $('#more-in').addEventListener('click', function () { if (!menu.hidden) return menuHide(); ta.focus({ preventScroll: true }); var r = this.getBoundingClientRect(); menuShow('', -1, { x: r.left, y: r.top, h: r.height }); });
  ta.addEventListener('blur', menuHide); ta.addEventListener('scroll', menuHide); ta.addEventListener('click', menuHide); addEventListener('resize', menuHide);

  /* ---------- typing code ---------- */
  var LANG = { ts: 'TypeScript', js: 'JavaScript', sql: 'SQL', go: 'Go', py: 'Python', sh: 'Shell', yaml: 'YAML', json: 'JSON' }, leaving = false;
  function edit(r) {   // one step to undo
    if (r.from !== r.to || r.text) { ta.setSelectionRange(r.from, r.to); if (r.text) document.execCommand('insertText', false, r.text); else document.execCommand('delete'); }
    ta.setSelectionRange(r.caret, r.end === undefined ? r.caret : r.end); follow(); return true;
  }
  function codeBar() { var b = CODE.at(ta.value, ta.selectionStart); $('#text-bar').hidden = !!b; $('#code-bar').hidden = !b; if (b) { $('#code-lang').textContent = LANG[b.lang] || 'Code'; $('[data-code=note]').disabled = !CODE.noteMark(b.lang); ta.setAttribute('aria-description', 'Đang ở trong khối code. Tab để thụt vào. Nhấn Esc rồi Tab để ra khỏi ô.'); } else ta.removeAttribute('aria-description'); }
  var codeDo = {
    tidy: function () { var r = CODE.tidyAt(ta.value, ta.selectionStart); if (!r) return; if (r.error) return say('Chưa căn được. ' + r.error); if (!r.same) edit(r); say(r.kind === 'trim' ? 'Ngôn ngữ này chỉ xoá được khoảng trắng thừa. Căn tự động có cho Go, TypeScript, JavaScript và JSON.' : r.same ? 'Code đã thẳng hàng.' : 'Đã căn lại ' + r.lines + ' dòng. ⌘Z để hoàn tác.'); },
    'in': function () { var r = ta.selectionStart === ta.selectionEnd ? null : CODE.shift(ta.value, ta.selectionStart, ta.selectionEnd); if (!r) { var a = ta.selectionStart, l = ta.value.lastIndexOf('\n', a - 1) + 1; r = CODE.shift(ta.value, l, l); if (r) r.caret = a + r.text.length; } if (r) edit(r); },
    out: function () { var r = CODE.shift(ta.value, ta.selectionStart, ta.selectionEnd, true); if (r) edit(r); }, note: function () { var r = CODE.note(ta.value, ta.selectionStart, ta.selectionEnd); if (r) edit(r); }
  };
  $$('[data-code]').forEach(function (b) { b.addEventListener('mousedown', function (e) { e.preventDefault(); }); b.addEventListener('click', function () { ta.focus({ preventScroll: true }); codeDo[b.dataset.code](); }); });
  document.addEventListener('selectionchange', function () { if (document.activeElement === ta) codeBar(); }); ta.addEventListener('input', codeBar);
  /* Returns true when the key was handled. */
  function codeKey(e, mod, typing) {
    var v = ta.value, a = ta.selectionStart, z = ta.selectionEnd, r; if (typing || !CODE.at(v, a)) { leaving = false; return false; }
    if (e.key === 'Escape') { leaving = true; return false; } if (e.key === 'Shift') return false; if (leaving && e.key === 'Tab') { leaving = false; return true; } leaving = false;
    if (mod && e.key === '/') { codeDo.note(); return 'stop'; } if (e.shiftKey && e.altKey && e.code === 'KeyF') { codeDo.tidy(); return 'stop'; } if (mod) return KEYS[e.key.toLowerCase()] && !e.shiftKey && !e.altKey ? 'stop' : false;
    if (e.key === 'Tab') r = CODE.shift(v, a, z, e.shiftKey); else if (e.key === 'Enter' && a === z) r = CODE.enter(v, a); else if (e.key === 'Backspace' && a === z && !e.altKey) r = CODE.back(v, a); else if (e.key.length === 1) r = CODE.key(v, a, z, e.key);
    if (!r) return false; edit(r); return 'stop';
  }

  ta.addEventListener('keydown', function (e) {
    var mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), typing = e.isComposing || e.keyCode === 229;
    if (!menu.hidden && !typing && !mod) { if (k === 'arrowdown') menuAt(at + 1); else if (k === 'arrowup') menuAt(at - 1); else if (k === 'enter' || k === 'tab') menuPick(at); else if (k === 'escape') menuHide(); else k = ''; if (k) { e.preventDefault(); return; } }
    var done = codeKey(e, mod, typing); if (done === 'stop') e.preventDefault(); if (done) return;
    if (mod && !e.shiftKey && !e.altKey && ins[KEYS[k]]) { e.preventDefault(); ins[KEYS[k]](); }
    else if (e.key === 'Enter' && !mod && !e.shiftKey && !typing && ta.selectionStart === ta.selectionEnd) { var c = PASTE.enter(ta.value, ta.selectionStart); if (c) { e.preventDefault(); ta.setSelectionRange(c.from, ta.selectionStart); if (c.text) document.execCommand('insertText', false, c.text); else document.execCommand('delete'); if (c.caret !== null) ta.setSelectionRange(c.caret, c.caret); follow(); } }
  });
  addEventListener('keydown', function (e) { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(true).catch(function () {}); } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !$('dialog[open]') && cur) { e.preventDefault(); if (!goal().see) send(); } });
  ta.addEventListener('input', changed); ta.addEventListener('input', function (e) { if (!e.isComposing) menuType(); }); ta.addEventListener('compositionend', menuType);
  $$('.names textarea').forEach(function (f) { f.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); (f.id === 'title' ? $('#summary') : ta).focus(); } }); });
  $('#category').addEventListener('input', function (e) { if (this.value !== '+') return; e.stopImmediatePropagation(); this.value = cur.meta.category || ''; $('#cat-err').textContent = ''; $('#cat-name').value = ''; $('#new-cat').showModal(); });
  $('#new-cat form').addEventListener('submit', function (e) { e.preventDefault(); call('POST', 'category', { name: $('#cat-name').value }).then(function (r) { return lists().then(function () { $('#new-cat').close(); var c = $('#category'); c.value = r.name; c.dispatchEvent(new Event('input', { bubbles: true })); c.focus(); }); }).catch(function (x) { $('#cat-err').textContent = x.message; }); });
  $('#today').addEventListener('click', function () { var t = new Date(), f = $('#date'); f.value = [t.getFullYear(), t.getMonth() + 1, t.getDate()].map(function (n) { return String(n).padStart(2, '0'); }).join('-'); f.dispatchEvent(new Event('input', { bubbles: true })); });
  $$('[data-f]').forEach(function (f) { f.addEventListener('input', function () { cur.meta[f.dataset.f] = f.value.replace(/\s*\n\s*/g, ' '); grow(); summary(); if (f.id === 'title') $('#now-title').textContent = f.value || cur.slug; if (f.id === 'tags') used(); if (f.id === 'status') goal(); changed(); }); });

  $('#sample').addEventListener('change', function () { cur.meta.sample = this.checked ? 'yes' : ''; changed(); });

  /* ---------- pictures ---------- */
  function pictures(target) {
    pickFor = target; $('#pic-err').textContent = ''; var g = $('#grid'); g.textContent = '';
    info.uploads.concat(info.drawings).forEach(function (n) { var b = el('button'), i = el('img'); b.type = 'button'; i.src = picUrl(n); i.alt = ''; i.loading = 'lazy'; b.append(i, el('span', n)); if (target === 'cover') b.setAttribute('aria-pressed', n === cur.meta.cover); b.addEventListener('click', function () { choose(n); }); g.append(b); }); $('#pics').showModal();
  }
  function choose(n) { $('#pics').close(); if (pickFor === 'cover') { cur.meta.cover = n; fields(); changed(); } else block('![Mô tả ảnh](' + n + ' "Chú thích")', 'Mô tả ảnh'); }
  /* Photos and screenshots are made smaller first: 1600 px is twice the width of an article. This also leaves out where a photo was taken. */
  function shrink(f) {
    if (!/^image\/(png|jpeg)$/.test(f.type) || !self.createImageBitmap) return Promise.resolve(f);
    return createImageBitmap(f, { imageOrientation: 'from-image' }).then(function (b) {
      var k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement('canvas'); if (k === 1 && f.type === 'image/png' && f.size < 3e5) return f; c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      return new Promise(function (ok) { c.toBlob(ok, 'image/webp', .88); }).then(function (o) { return o && o.type === 'image/webp' && (o.size < f.size || f.type === 'image/jpeg') ? new File([o], (f.name || 'image').replace(/\.[^.]+$/, '') + '.webp', { type: o.type }) : f; });
    }).catch(function () { return f; });
  }
  var weight = function (n) { return n > 1e6 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; };
  function upload(raw) { state('Đang tải ảnh…'); return shrink(raw).then(function (f) { return send_(f).then(function (n) { state(f === raw ? 'Đã tải ảnh' : 'Đã tải ảnh, ' + weight(raw.size) + ' còn ' + weight(f.size)); return n; }); }); }
  function send_(f) { return call('POST', 'image?name=' + encodeURIComponent(f.name || 'image.png'), f).then(function (r) { info.uploads.push(r.name); return r.name; }); }
  $('#cover').addEventListener('click', function () { pictures('cover'); });
  $('#file').addEventListener('change', function () { var f = this.files[0], self = this; if (f) upload(f).then(choose, function (e) { $('#pic-err').textContent = e.message; }).then(function () { self.value = ''; }); });
  function take(files) { pickFor = 'body'; return files.reduce(function (p, f) { return p.then(function () { return upload(f).then(choose); }); }, Promise.resolve()).catch(function (e) { state(e.message); }); }
  var imgs = function (dt) { return Array.prototype.slice.call(dt.files || []).filter(function (f) { return /^image\//.test(f.type); }); };
  ta.addEventListener('paste', function (e) {
    var c = e.clipboardData, plain = c.getData('text/plain'), html = c.getData('text/html'), code = c.getData('vscode-editor-data'), s = ta.selectionStart, end = ta.selectionEnd, inCode = (ta.value.slice(0, s).match(/^```/gm) || []).length % 2;
    var f = imgs(c); if (f.length && !plain.trim()) { e.preventDefault(); take(f); return; } if (inCode) { var put = CODE.paste(ta.value, s, end, plain); if (put) { e.preventDefault(); edit(put); } return; }
    if (/^https?:\/\/\S+$/.test(plain.trim()) && s !== end && !/\n/.test(ta.value.slice(s, end))) { e.preventDefault(); insert('[' + ta.value.slice(s, end) + '](' + plain.trim().replace(/\(/g, '%28').replace(/\)/g, '%29') + ')'); return; }
    if (code) { var mode = 'text'; try { mode = JSON.parse(code).mode; } catch (x) { /* unknown language */ } if (mode === 'markdown' || !/\n/.test(plain.trim())) return; e.preventDefault(); block('```' + PASTE.lang(mode, info.langs) + '\n' + plain.replace(/\r/g, '').replace(/^\n+|\s+$/g, '') + '\n```'); return; }
    if (!html || /^(#{2,3} |```|> \[!)/m.test(plain)) return; var r = PASTE.toMarkdown(html, info.langs); if (!r.rich) return; e.preventDefault();
    if (r.blocks > 1 || /^(#|[-*>|`]|\d+\.)/.test(r.md)) block(r.md); else insert(r.md);
    said = r.images ? 'Đã giữ định dạng. Còn ' + r.images + ' ảnh cần tải lên riêng.' : 'Đã giữ định dạng khi dán'; say(said);
  }); var said, sayT;
  function say(t) { $('#paste-say').textContent = t; clearTimeout(sayT); sayT = setTimeout(function () { $('#paste-say').textContent = ''; }, 7000); }
  ta.addEventListener('dragover', function (e) { if (Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') > -1) { e.preventDefault(); document.body.classList.add('drop'); } }); ta.addEventListener('dragleave', function () { document.body.classList.remove('drop'); });
  ta.addEventListener('drop', function (e) { document.body.classList.remove('drop'); if (e.dataTransfer.files.length) { e.preventDefault(); take(imgs(e.dataTransfer)); } });

  /* ---------- list, new, build ---------- */
  var by = '';
  function rows() {
    var ul = $('#posts'), w = flat($('#find').value.trim()), tabs = $('#by'), keepAt = tabs.contains(document.activeElement); ul.textContent = ''; tabs.textContent = '';
    [['', 'Tất cả'], ['draft', 'Nháp'], ['outline', 'Dàn ý'], ['published', 'Đăng']].forEach(function (s) { var n = info.posts.filter(function (p) { return !s[0] || p.status === s[0]; }).length, b = el('button', s[1] + ' '); b.type = 'button'; b.append(el('span', n)); b.setAttribute('aria-pressed', by === s[0]); b.addEventListener('click', function () { by = s[0]; rows(); }); tabs.append(b); if (keepAt && by === s[0]) b.focus(); });
    var list = info.posts.filter(function (p) { return (!by || p.status === by) && (!w || flat([p.title, p.category, p.slug].join(' ')).indexOf(w) > -1); }); $('#none').hidden = !!list.length;
    list.forEach(function (p) {
      var li = el('li'), b = el('button'), mk = el('i', undefined, 'ink-mark'), note = p.live === 'old' ? (p.status === 'draft' ? 'vẫn đang hiện trên web' : 'web đang là bản cũ') : p.status === 'published' && p.live === 'off' ? 'chưa lên web' : p.errors ? 'còn ' + p.errors + ' việc' : ''; b.type = 'button'; b.className = 'go'; b.dataset.s = p.status; if (cur && p.slug === cur.slug) b.setAttribute('aria-current', 'true');
      b.append(mk, el('b', p.title), el('span', STATUS[p.status] || p.status), el('span', [p.date.split('-').reverse().join('/'), p.category].filter(Boolean).join(', '), 'date'), el('span', note)); b.addEventListener('click', function () { $('#list').close(); open(p.slug).catch(function (e) { state(e.message); }); }); li.append(b);
      if (p.live === 'off') { var x = el('button', 'Xoá', 'del'); x.type = 'button'; x.setAttribute('aria-label', 'Xoá bài ' + p.title); x.addEventListener('click', function () { ask(li, p); }); li.append(x); } ul.append(li);
    });
  }
  function ask(li, p) {
    var q = el('div', undefined, 'sure'), yes = el('button', 'Xoá bài', 'btn'), no = el('button', 'Giữ lại', 'btn plain'); yes.type = no.type = 'button'; q.append(el('p', 'Xoá “' + p.title + '”? ' + (remote ? 'Bản cũ vẫn nằm trong lịch sử kho portfolio-writing trên GitHub.' : 'File được chuyển vào thư mục writing/trash.')), yes, no); li.replaceChildren(q); no.focus();
    no.addEventListener('click', rows); yes.addEventListener('click', function () {
      yes.disabled = no.disabled = true; var mine = cur && cur.slug === p.slug; if (mine) { dirty = false; ++seq; }
      Promise.resolve(saving).catch(function () {}).then(function () { return call('POST', 'remove', { slug: p.slug }); }).then(function () { if (mine) cur = null; return lists(); }).then(function () { rows(); if (mine && info.posts[0]) return open(info.posts[0].slug); }).catch(function (e) { $('p', q).textContent = e.message; no.disabled = false; });
    });
  }
  $('#find').addEventListener('input', rows); $('#find').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var b = $('#posts .go'); if (b && this.value.trim()) b.click(); } });
  function openList() {
    flush().catch(function () {}).then(lists).then(function () {
      rows();
      $('#new-err').textContent = ''; if (!$('#list').open) { $('#find').value = ''; by = ''; rows(); $('#list').showModal(); }
    }).catch(function (e) { state(e.message); });
  }
  $('#open-list').addEventListener('click', openList);
  $('#new').addEventListener('submit', function (e) { e.preventDefault(); var i = $('#new-title'); call('POST', 'new', { title: i.value, kind: $('[name=kind]:checked').value }).then(function (r) { i.value = ''; $('#list').close(); return lists().then(function () { return open(r.slug); }).then(function () { $('#summary').focus(); }); }).catch(function (x) { $('#new-err').textContent = x.message; }); });
  function result(title) { var box = $('#result-in'); box.textContent = ''; box.append(el('h2', title)); return box; }
  function links(box, list) { var ul = el('ul'); list.filter(Boolean).forEach(function (l) { var li = el('li'), a = el(l[2] ? 'button' : 'a', l[1]); if (l[2]) { a.type = 'button'; a.addEventListener('click', l[2]); } else { a.href = l[0]; a.target = '_blank'; } li.append(a); ul.append(li); }); box.append(ul); return ul; }
  /* The checks for a finished article run before anything is saved or sent, so a stop changes nothing. */
  function ready_(meta) {
    return call('POST', 'render', { slug: cur.slug, meta: meta, body: ta.value }).then(function (r) {
      var e = r.issues.filter(function (i) { return i.level === 'error'; }); if (!e.length) return true;
      var box = result('Còn ' + e.length + ' việc trước khi đăng'); box.append(el('p', 'Chọn một dòng để tới đúng chỗ cần sửa.'));
      links(box, e.map(function (i) { return [0, i.msg, function () { $('#result').close(); toIssue(i); }]; })); $('#result').showModal(); return false;
    });
  }
  function send() {
    if (!cur || sending) return; var g = goal(), b = $('#build'), slug = cur.slug; if (g.see) { window.open('/articles/' + slug + '.html', '_blank', 'noopener'); return; }
    sending = true; b.disabled = true; b.textContent = 'Đang làm…'; var meta = Object.assign({}, cur.meta, g.up ? { status: 'published' } : {});
    ready_(meta).then(function (ok) {
      if (!ok) return; if (g.up) { cur.meta.status = 'published'; fields(); dirty = true; }
      return flush().then(function () { if (remote) state('Đang đưa lên mạng…'); return call('POST', 'build', {}); }).then(function (r) {
        state('Đã lưu');
        if (!r.ok) { var bad = result('Trang web chưa thay đổi'); bad.append(el('p', 'Bài khác đang có lỗi nên chưa cập nhật được. Sửa hoặc đổi bài đó về Nháp rồi thử lại.')); links(bad, r.bad.map(function (p) { return [0, p.title + ': ' + p.first, function () { $('#result').close(); open(p.slug).catch(function (e) { state(e.message); }); }]; })); $('#result').showModal(); return; }
        var page = 'articles/' + slug + '.html', up = cur.meta.status === 'published', all = r.changed.concat(r.removed), box = result(all.length ? g.done : 'Trang web đã là bản mới nhất');
        var open_ = [up ? ['/' + page, 'Mở bài này'] : null, ['/blog.html', 'Mở trang Blog'], up && remote ? [0, 'Copy link bài', function () { var me = this; navigator.clipboard.writeText(location.origin + '/' + page).then(function () { me.textContent = 'Đã copy link'; }, function () { me.textContent = location.origin + '/' + page; }); }] : null];
        if (remote && all.length) {
          var p = el('p', 'Đang lên mạng, thường mất khoảng một phút. Bạn có thể đóng ô này và viết tiếp.', 'way'); p.setAttribute('role', 'status'); box.append(p);
          remote.arrived(all.indexOf(page) > -1 ? page : all[0]).then(function (ok) { p.className = ok ? 'way there' : ''; p.textContent = ok ? 'Xong. Ai mở trang cũng thấy bản này.' : 'Lâu hơn bình thường. Hãy mở trang sau ít phút nữa.'; links(box, open_); if (cur.slug === slug && !dirty && !saving) state(ok ? 'Đã lên mạng' : 'Đã lưu'); });
        } else { links(box, open_); if (!remote) box.append(el('p', 'Đây là trang web trên máy bạn. Muốn đăng lên mạng, hãy viết ở butis1221.github.io/write.')); }
        $('#result').showModal();
      });
    }).catch(function (e) { state(e.message); }).then(function () { sending = false; b.disabled = false; goal(); return render(); });
  }
  $('#build').addEventListener('click', send);
  $$('[data-close]').forEach(function (b) { b.addEventListener('click', function () { b.closest('dialog').close(); }); });
  $$('dialog:not(#clash)').forEach(function (d) { d.addEventListener('click', function (e) { if (e.target === d) d.close(); }); }); $('#clash').addEventListener('cancel', function (e) { e.preventDefault(); });

  /* ---------- layout ---------- */
  function press(attr, v) { $$('button[data-' + attr + ']').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset[attr] === v); }); }
  function show(v) { document.body.dataset.view = v; press('view', v); fit(); draw(); }
  $$('button[data-view]').forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.view); }); });
  $$('[data-device]').forEach(function (b) { b.addEventListener('click', function () { look(b.dataset.device); grow(); $('.toc details', doc()).open = device !== 'phone'; fit(); requestAnimationFrame(function () { draw(); scrollPage(lineNow(), true); }); }); });
  function look(v) { document.body.dataset.device = v; press('device', v); device = v === 'none' ? 'desk' : v; recall('device', v); }
  look(innerWidth > 980 && recall('device') === 'none' ? 'none' : 'desk');
  new ResizeObserver(function () { if (cur) grow(); fit(); draw(); }).observe($('main'));

  lists().then(function () { var find = function (w) { return info.posts.filter(function (x) { return x.slug === w; })[0]; }, p = find(location.hash.slice(1)) || find(recall('last')) || info.posts[0]; if (p) return open(p.slug); $('#now-title').textContent = 'Chưa có bài nào'; openList(); }).catch(function (e) { state(e.message); });
})();
