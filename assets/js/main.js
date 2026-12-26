/* Menu, search, copy, filters, reading aids, contact form. */
(function () {
  'use strict';
  /* Articles sit one folder down, so links from the search list start from the site folder. */
  var home = new URL('../../', document.currentScript.src).href;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var say = function (t) { var n = $('[data-announce]'); n.textContent = ''; setTimeout(function () { n.textContent = t; }, 30); };

  /* Menu */
  var menu = $('#menu'), mb = $('.menu-btn');
  function setMenu(o) { menu.hidden = !o; mb.setAttribute('aria-expanded', o); mb.textContent = o ? 'Close' : 'Menu'; $('main').hidden = o; $('.foot').hidden = o; if (o) scrollTo(0, 0); }
  mb.addEventListener('click', function () { setMenu(menu.hidden); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); mb.focus(); } });
  matchMedia('(min-width: 1001px)').addEventListener('change', function (e) { if (e.matches && !menu.hidden) setMenu(false); });

  /* Search */
  var dlg = $('dialog.search'), inp = $('#s'), out = $('[data-results]'), none = $('[data-none]'), index = window.SITE_INDEX || [];
  function results() {
    var q = inp.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    var hit = index.filter(function (i) { var h = (i.t + ' ' + i.d + ' ' + i.x).toLowerCase(); return q.every(function (w) { return h.indexOf(w) > -1; }); }).slice(0, q.length ? 8 : 5);
    out.textContent = '';
    hit.forEach(function (i) { var li = document.createElement('li'), a = document.createElement('a'), b = document.createElement('b'), s = document.createElement('span'); a.href = home + i.u; b.textContent = i.t; s.textContent = i.k + '. ' + i.d; a.append(b, s); li.append(a); out.append(li); });
    none.hidden = !!hit.length;
  }
  function openSearch() { if (!dlg.open) { inp.value = ''; results(); dlg.showModal(); inp.focus(); } }
  $('[data-search-open]').addEventListener('click', openSearch); inp.addEventListener('input', results);
  inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var a = $('a', out); if (a && inp.value.trim()) { a.click(); } } });
  out.addEventListener('click', function (e) { if (e.target.closest('a')) dlg.close(); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  document.addEventListener('keydown', function (e) { if (e.key === '/' && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); openSearch(); } });

  /* Copy, with a fallback for file:// */
  function legacy(t) { return new Promise(function (ok, no) { var a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); var d = false; try { d = document.execCommand('copy'); } catch (e) { /* reported below */ } a.remove(); d ? ok() : no(); }); }
  function copy(t) { return navigator.clipboard && isSecureContext ? navigator.clipboard.writeText(t).catch(function () { return legacy(t); }) : legacy(t); }
  function flash(el, t) { if (el.dataset.label === undefined) { el.dataset.label = el.textContent; el.style.minWidth = el.offsetWidth + 'px'; } el.textContent = t; clearTimeout(el._t); el._t = setTimeout(function () { el.textContent = el.dataset.label; }, 1900); }
  $$('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { var n = b.classList.contains('big') ? $('[data-copy-note]') : b; copy(b.dataset.copy).then(function () { flash(n, 'Copied'); say('Email address copied'); }, function () { flash(n, 'Could not copy. Select the address by hand.'); }); }); });
  $$('[data-copy-code]').forEach(function (b) { b.addEventListener('click', function () { copy(b.closest('.code').querySelector('code').textContent).then(function () { flash(b, 'Copied'); say('Code copied'); }, function () { flash(b, 'Failed'); }); }); });
  $$('[data-print]').forEach(function (b) { b.addEventListener('click', function () { print(); }); });

  var press = function (g, v, k) { $$('button', g).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset[k] === v); }); };
  /* Project filter */
  var pf = $('[data-filter="proj"]');
  if (pf) pf.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; press(pf, b.dataset.cat, 'cat'); var n = 0; $$('.proj').forEach(function (p) { p.hidden = !!b.dataset.cat && p.dataset.cat !== b.dataset.cat; if (!p.hidden) n++; }); say(n + (n === 1 ? ' project' : ' projects')); });

  /* Blog list */
  var reveal = null, list = $('[data-list]');
  if (list) {
    var q = $('#q'), bf = $('[data-filter="post"]'), more = $('[data-more]'), clr = $('[data-clear]'), cnt = $('[data-count]'), cat = '', shown = +list.dataset.list, posts = $$('.post', list), lead = list.hasAttribute('data-lead') ? posts[0] : null;
    /* The first article is already the big picture on top, so it only joins the list when someone searches or filters. */
    var draw = function () {
      var w = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean), hit = posts.filter(function (p) { return (cat || w.length || p !== lead) && (!cat || p.dataset.cat === cat) && w.every(function (x) { return p.dataset.text.indexOf(x) > -1; }); }), f = !!(w.length || cat), lim = f ? hit.length : shown, top = f || !lead ? 0 : 1;
      posts.forEach(function (p) { var i = hit.indexOf(p); p.hidden = i < 0 || i >= lim; }); more.hidden = hit.length <= lim; clr.hidden = !f;
      cnt.textContent = hit.length ? 'Showing ' + (Math.min(lim, hit.length) + top) + ' of ' + (hit.length + top) + (f ? ' matching' : '') + (hit.length + top === 1 ? ' article' : ' articles') : 'No articles match. Try a broader word, or clear the filters.';
    };
    q.addEventListener('input', draw);
    bf.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; cat = b.dataset.cat; press(bf, cat, 'cat'); draw(); });
    more.addEventListener('click', function () { var i = shown + (lead ? 1 : 0); shown += 6; draw(); var n = posts[i] && ($('summary', posts[i]) || posts[i]); if (n) n.focus({ preventScroll: true }); });
    clr.addEventListener('click', function () { q.value = ''; cat = ''; press(bf, '', 'cat'); draw(); q.focus(); });
    $$('[data-tag]').forEach(function (t) { t.addEventListener('click', function () { q.value = t.dataset.tag; cat = ''; press(bf, '', 'cat'); draw(); q.scrollIntoView({ block: 'center' }); }); });
    reveal = function (el) { q.value = ''; cat = ''; press(bf, '', 'cat'); shown = posts.length; draw(); el.hidden = false; };
    q.value = new URLSearchParams(location.search).get('tag') || ''; draw();
  }
  function openHash() { var el = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (!el) return; if (el.matches('.post, .proj')) { if (el.hidden && reveal) reveal(el); el.hidden = false; if (el.tagName === 'DETAILS') el.open = true; el.scrollIntoView({ block: 'start' }); } }
  openHash(); addEventListener('hashchange', openHash);

  /* Article */
  var bar = $('[data-progress]');
  if (bar) {
    var body = $('.body'), links = $$('.toc a'), heads = links.map(function (l) { return document.getElementById(l.getAttribute('href').slice(1)); }), t = false; if (innerWidth <= 1000) $('.toc details').open = false;
    var read = function () { t = false; var r = body.getBoundingClientRect(); bar.style.setProperty('--p', Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)))); var c = 0; heads.forEach(function (h, i) { if (h.getBoundingClientRect().top < Math.min(innerHeight * .3, 120)) c = i; }); links.forEach(function (l, i) { i === c ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current'); }); };
    addEventListener('scroll', function () { if (!t) { t = true; requestAnimationFrame(read); } }, { passive: true }); addEventListener('resize', read); read();
  }

  /* Contact. Nothing is sent from this page. */
  var form = $('[data-compose]');
  if (form) {
    var check = function (f) { var bad = !f.value.trim(); f.setAttribute('aria-invalid', bad); $('#' + f.id + '-e').hidden = !bad; return !bad; };
    [form.subject, form.message].forEach(function (f) { f.addEventListener('input', function () { if (f.getAttribute('aria-invalid') === 'true') check(f); }); });
    form.addEventListener('submit', function (e) { e.preventDefault(); var a = check(form.subject), b = check(form.message); if (!a || !b) { (a ? form.message : form.subject).focus(); return; }
      location.href = 'mailto:lhvu12dev@gmail.com?subject=' + encodeURIComponent(form.subject.value.trim()) + '&body=' + encodeURIComponent(form.message.value.trim());
      $('[data-compose-note]').textContent = 'Your email app should be opening. Nothing has been sent yet. If it did not open, copy the address above.'; });
    var ck = $('[data-clock]'), tick = function () { ck.textContent = '(' + new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()) + ' now)'; }; tick(); setInterval(tick, 15000);
  }
})();
