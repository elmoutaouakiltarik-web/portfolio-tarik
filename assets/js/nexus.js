/* Controlli di NEXUS (ponte a 6 tiristori, dati calcolati dal suo solutore), galleria delle schermate,
   tappe di «Chi sono» e passi di SPAZIO. Le scene 3D stanno in scenes3d.js e leggono window.__labS. */
(function () {
  'use strict';
  var doc = document, t = function (k) { return window.I18N ? window.I18N.t(k) : k; }, f = function (n, d) { return window.I18N ? window.I18N.fmt(n, d) : n.toFixed(d); };
  function pub(k, v) { (window.__labS = window.__labS || {})[k] = v; doc.dispatchEvent(new CustomEvent('lab3d', { detail: k })); }
  function el(tag, at, par, tx) { var e = doc.createElementNS('http://www.w3.org/2000/svg', tag); for (var k in at) e.setAttribute(k, at[k]); if (tx !== undefined) e.textContent = tx; if (par) par.appendChild(e); return e; }

  function b6() {
    var host = doc.getElementById('nx-b6'); if (!host || !window.fetch) return; var D = null, cur = 2;
    var inp = host.querySelector('input'), out = host.querySelector('output'), num = host.querySelector('.b6__num'), plot = host.querySelector('.b6__plot');
    function theory(a) { var r = a * Math.PI / 180, k = 3 * Math.sqrt(6) / Math.PI * D.Vrms; return k * (a <= 60 ? Math.cos(r) : 1 + Math.cos(r + Math.PI / 3)); }
    function draw() {
      if (!D) return; var r = D.runs[cur]; out.textContent = 'α = ' + r.a + '°'; inp.setAttribute('aria-valuetext', r.a + '°'); num.textContent = '';
      [[t('js.b6_nx'), f(r.mean, 1) + ' V'], [t('js.b6_th'), f(r.th, 1) + ' V'], [t('js.b6_er'), (r.mean < r.th ? '−' : '+') + f(Math.abs(r.mean / r.th - 1) * 100, 2) + '%']].forEach(function (q) { var p = doc.createElement('p'), b = doc.createElement('b'); p.textContent = q[0]; b.textContent = q[1]; p.appendChild(b); num.appendChild(p); });
      plot.textContent = ''; var W = 440, H = 210, L = 40, B = 28, X = function (a) { return L + a / 90 * (W - L - 12); }, Y = function (v) { return H - B - v / 250 * (H - B - 12); }, s = el('svg', { viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' }, plot), d = '', a;
      [0, 100, 200].forEach(function (v) { el('line', { x1: L, x2: W - 12, y1: Y(v), y2: Y(v), stroke: 'var(--grid)' }, s); el('text', { x: L - 7, y: Y(v) + 4, 'text-anchor': 'end' }, s, v); }); [0, 30, 60, 90].forEach(function (v) { el('text', { x: X(v), y: H - 8, 'text-anchor': 'middle' }, s, v + '°'); });
      for (a = 0; a <= 90; a += 2) d += (a ? 'L' : 'M') + X(a).toFixed(1) + ' ' + Y(theory(a)).toFixed(1); el('path', { d: d, fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2 }, s);
      D.runs.forEach(function (q, i) { var c = el('circle', { cx: X(q.a), cy: Y(q.mean), r: i === cur ? 7 : 4.5, fill: 'var(--s2)', stroke: 'var(--bg)', 'stroke-width': 2 }, s); c.style.cursor = 'pointer'; c.addEventListener('click', function () { set(i); }); });
      el('text', { x: W - 12, y: 14, 'text-anchor': 'end' }, s, t('js.b6_ax')); pub('b6', { a: r.a, vd: r.vd });
    }
    function set(i) { cur = i; inp.value = i; draw(); }
    inp.addEventListener('input', function () { set(+inp.value); }); doc.addEventListener('langchange', draw);
    fetch((window.ROOT || '') + 'assets/data/nexus-b6.json?v=20270105a').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { D = j; set(2); }).catch(function () { host.closest('figure').hidden = true; });
  }

  function viewers() {
    doc.querySelectorAll('.viewer').forEach(function (v) {
      var bs = [].slice.call(v.querySelectorAll('.viewer__nav button')), im = [].slice.call(v.querySelectorAll('.viewer__main figure'));
      bs.forEach(function (b, i) { b.addEventListener('click', function () { bs.forEach(function (x, j) { x.setAttribute('aria-pressed', String(i === j)); im[j].hidden = i !== j; }); }); });
    });
  }
  function path() {
    var li = [].slice.call(doc.querySelectorAll('.steps [data-st]')); if (!li.length) return;
    function set(i) { li.forEach(function (x, j) { x.classList.toggle('on', i === j); }); pub('path', i); }
    li.forEach(function (x, i) { x.addEventListener('pointerenter', function () { set(i); }); x.addEventListener('focusin', function () { set(i); }); });
    doc.addEventListener('pathpick', function (e) { set(e.detail); var a = li[e.detail].querySelector('a'); if (a) a.focus({ preventScroll: false }); });
  }
  function spazio() {
    var bs = [].slice.call(doc.querySelectorAll('[data-sz]')), n = 0; if (!bs.length) return;
    function mark(i) { bs.forEach(function (b, j) { b.setAttribute('aria-pressed', String(i === j)); }); }
    bs.forEach(function (b, i) { b.addEventListener('click', function () { pub('spazio', { step: i, n: ++n }); mark(i); }); });
    doc.addEventListener('spaziostep', function (e) { mark(e.detail); });
  }
  function tilt() {   /* la foto si inclina appena verso il puntatore */
    var p = doc.querySelector('.me__photo'); if (!p || matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(hover: hover)').matches) return;
    p.addEventListener('pointermove', function (e) { var b = p.getBoundingClientRect(); p.style.setProperty('--rx', ((0.5 - (e.clientY - b.top) / b.height) * 9).toFixed(1) + 'deg'); p.style.setProperty('--ry', (((e.clientX - b.left) / b.width - 0.5) * 11).toFixed(1) + 'deg'); });
    p.addEventListener('pointerleave', function () { p.style.removeProperty('--rx'); p.style.removeProperty('--ry'); });
  }
  function start() { [b6, viewers, path, spazio, tilt].forEach(function (g) { try { g(); } catch (e) { if (window.console) console.error(e); } }); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})();
