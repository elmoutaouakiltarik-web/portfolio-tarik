/* Mappa del second brain: un nodo per file, un filo per collegamento. Posizioni calcolate da graphify-out/graph.json
   (22/10/2026) con un layout a molle; assets/data/brain-graph.json non contiene nomi di file. La scena sta in scenes3d.js. */
(function (root) {
  'use strict';
  var doc = root.document, st = root.__labS = root.__labS || {};
  function bytes(b) { var s = root.atob(b), o = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; }
  function start() {
    var ui = doc.getElementById('brain-ui'), fig = doc.querySelector('[data-s3d="brain"]'); if (!ui || !fig) return;
    var bs = [].slice.call(ui.querySelectorAll('[data-area]')), out = ui.querySelector('p'), D = null, sel = -1;
    function n(x) { return root.I18N.fmt(x, 0); }
    function say() {
      if (!D) return; var me = 0, own = 0, to = 0, i;
      for (i = 0; i < D.n; i++) if (D.a[i] === sel) me++;
      for (i = 0; i < D.e.length; i += 2) { var p = D.a[D.e[i]] === sel, q = D.a[D.e[i + 1]] === sel; if (p && q) own++; else if (p || q) to++; }
      out.textContent = sel < 0 ? root.I18N.t('js.br_all') : root.I18N.t('js.br_sel').replace('{n}', n(me)).replace('{a}', n(own)).replace('{b}', n(to));
    }
    function pick(k) { sel = k === sel ? -1 : k; bs.forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-area') === sel)); }); if (D) { D.sel = sel; D.name = sel < 0 ? '' : bs[sel].textContent; } say(); doc.dispatchEvent(new CustomEvent('lab3d', { detail: 'brain' })); }
    bs.forEach(function (b) { b.addEventListener('click', function () { pick(+b.getAttribute('data-area')); }); });
    function get() {
      fetch((root.ROOT || '') + 'assets/data/brain-graph.json?v=20270104a').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
        var p = bytes(j.p), P = [], i, eb = bytes(j.e); for (i = 0; i < j.n; i++) P.push([(p[i * 3] / 127.5 - 1) * 2.25, 2.0 + (p[i * 3 + 1] / 127.5 - 1) * 1.75, (p[i * 3 + 2] / 127.5 - 1) * 2.25]);
        D = st.brain = { n: j.n, P: P, a: j.a.split('').map(Number), d: bytes(j.d), e: new Uint16Array(eb.buffer), sel: sel, name: sel < 0 ? '' : bs[sel].textContent }; say(); doc.dispatchEvent(new CustomEvent('lab3d', { detail: 'brain' }));
      }).catch(function () { ui.hidden = true; });
    }
    if ('IntersectionObserver' in root) { var io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { io.disconnect(); get(); } }, { rootMargin: '700px' }); io.observe(fig); } else get();
    doc.addEventListener('langchange', function () { if (D && sel >= 0) D.name = bs[sel].textContent; say(); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(window);
