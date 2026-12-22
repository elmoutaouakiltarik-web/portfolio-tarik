/* Formazione e competenze: attestati a schermo intero e competenze collegate alle loro prove. */
(function () {
  'use strict';
  var doc = document;
  function start() {
    var dlg = doc.getElementById('cert-view'), img = dlg && dlg.querySelector('img'), cap = dlg && dlg.querySelector('p'), sk = [].slice.call(doc.querySelectorAll('[data-sk]'));
    function open(id) {
      var c = doc.querySelector('[data-ct="' + id + '"]'), x = !c && doc.querySelector('[data-open="' + id + '"][data-src]'); if (!dlg) return;
      if (x) { img.src = (window.ROOT || '') + x.getAttribute('data-src'); img.alt = cap.textContent = x.parentNode.querySelector('span').textContent + ' ' + x.textContent; if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); return; }
      if (!c) return; var im = c.querySelector('img'), h = c.querySelector('h4, h3');
      img.src = im.getAttribute('src'); img.alt = im.alt; cap.textContent = h.textContent; if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    }
    doc.querySelectorAll('[data-open]').forEach(function (b) { b.addEventListener('click', function () { open(b.getAttribute('data-open')); }); });
    doc.addEventListener('certpick', function (e) { open(e.detail); });
    if (dlg) dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('button')) dlg.close(); });
    function pub(i) { (window.__labS = window.__labS || {}).graph = i; doc.dispatchEvent(new CustomEvent('lab3d', { detail: 'graph' })); }
    function pick(i) { sk.forEach(function (d, j) { d.open = i === j; }); }
    sk.forEach(function (d, i) { d.addEventListener('toggle', function () { if (d.open) { sk.forEach(function (x) { if (x !== d) x.open = false; }); pub(i); } }); });
    doc.addEventListener('skillpick', function (e) { pick(e.detail); }); pub(0);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})();
