/* The machine, the comic endings, and the ink-by-ink printing of pictures. */
(function () {
  'use strict';
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* Machine: name the part under the pointer or focus */
  var line = document.querySelector('[data-say-out]');
  if (line) {
    if (matchMedia('(hover: none)').matches) { line.dataset.default = 'Swipe along the machine. Tap a part to see the work behind it.'; line.textContent = line.dataset.default; }
    $$('[data-say]').forEach(function (a) {
      ['pointerenter', 'focus'].forEach(function (e) { a.addEventListener(e, function () { line.textContent = a.dataset.say; }); });
      ['pointerleave', 'blur'].forEach(function (e) { a.addEventListener(e, function () { line.textContent = line.dataset.default; }); });
    });
  }

  function print(a) { a.classList.remove('wait'); a.classList.add('done', 'printing'); setTimeout(function () { a.classList.remove('printing'); }, 900); }
  var arts = $$('.art');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { var a = e.target; if (e.isIntersecting) { if (a.classList.contains('wait')) print(a); a.classList.remove('still'); } else a.classList.add('still'); }); }, { threshold: .15 });
    arts.forEach(function (a) { if (!a.closest('[hidden]')) a.classList.add('wait'); io.observe(a); });
    addEventListener('beforeprint', function () { arts.forEach(function (a) { a.classList.remove('wait'); }); });
  }

  /* Comic: choose an ending and reprint it panel by panel */
  var ends = document.querySelector('[data-endings]');
  if (ends) ends.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    $$('button', ends).forEach(function (o) { o.setAttribute('aria-pressed', o === b); });
    $$('[data-strip]').forEach(function (s) { s.hidden = s.dataset.strip !== b.dataset.end; if (!s.hidden) $$('.art', s).forEach(function (a, i) { a.classList.remove('done'); a.classList.add('wait'); setTimeout(function () { print(a); }, 60 + i * 110); }); });
    document.querySelector('[data-announce]').textContent = 'Showing: ' + b.textContent;
  });
})();
