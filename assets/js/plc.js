/* Impianto d'esempio: nastro, sensore, spintore e contapezzi, comandati da sei righe di Ladder.
   scan() è una scansione del PLC (ingressi, logica, uscite) e gira anche in Node: tools/check-plc.js prova tutti gli stati. */
(function (root) {
  'use strict';
  var PT = 500, PV = 5, TICK = 50;
  function fresh() { return { run: false, et: 0, t1: false, y1: false, cv: 0, c1: false, k1: false, h1: false, cu: false }; }
  /* i: marcia, arresto (chiuso a riposo), termico (chiuso a riposo), b1 sensore, reset. dt in ms */
  function scan(i, s, dt) {
    var o = {};
    o.run = (i.start || s.run) && i.stop && i.term && !s.c1;              /* 1: marcia con autoritenuta */
    o.k1 = o.run && !i.b1;                                                 /* 2: motore del nastro */
    o.et = o.run && i.b1 ? Math.min(PT, s.et + dt) : 0; o.t1 = o.et >= PT; /* 3: ritardo TON */
    o.cu = s.y1 && !i.b1; o.cv = i.reset ? 0 : Math.min(PV, s.cv + (o.cu && !s.cu ? 1 : 0)); o.c1 = o.cv >= PV; /* 4: conta quando il pezzo spinto lascia il sensore */
    o.y1 = o.run && o.t1;                                                  /* 5: spintore */
    o.h1 = o.c1;                                                           /* 6: lampada di lotto completo */
    return o;
  }
  /* l'impianto: il pezzo avanza col nastro, scivola sullo scivolo dopo la spinta e ne arriva un altro */
  function plant(p, s) {
    if (s.k1 && p.off < 0.5) p.box += 0.055; if (s.y1 || p.off >= 0.5) p.off += 0.13; if (p.off > 1.7) { p.off = 0; p.box = -2.4; p.id++; }
    return p.off < 0.5 && p.box >= 0.9 && p.box < 1.35;
  }
  var api = { plant: plant, scan: scan, fresh: fresh, PT: PT, PV: PV, TICK: TICK };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  var doc = root.document;
  function T(k) { return root.I18N.t(k); }
  function start() {
    var ui = doc.getElementById('plc-ui'); if (!ui) return;
    var calm = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var inp = { start: false, stop: true, term: true, b1: false, reset: false }, s = fresh(), p = { box: -2.4, off: 0, id: 0 }, vis = false, timer = 0, hold = 0;
    var st = root.__labS = root.__labS || {}, el = {}; [].forEach.call(ui.querySelectorAll('[data-t]'), function (e) { (el[e.getAttribute('data-t')] = el[e.getAttribute('data-t')] || []).push(e); });
    var btn = {}; [].forEach.call(ui.querySelectorAll('[data-b]'), function (b) { btn[b.getAttribute('data-b')] = b; }); var say = ui.querySelector('.plc__say'), et = ui.querySelector('[data-v="et"]'), cv = ui.querySelector('[data-v="cv"]'), last = '';
    function show() {
      var v = { start: inp.start, run: s.run, stop: inp.stop, term: inp.term, nc1: !s.c1, nb1: !inp.b1, b1: inp.b1, k1: s.k1, tt: s.et > 0, t1: s.t1, y1: s.y1, reset: inp.reset, ct: s.cu, c1: s.c1, h1: s.h1 };
      for (var k in el) el[k].forEach(function (e) { e.classList.toggle('is-on', !!v[k]); });
      et.textContent = s.et + ' ms'; cv.textContent = s.cv + ' / ' + PV; btn.term.setAttribute('aria-pressed', String(!inp.term));
      var m = !inp.term ? 'js.pl_term' : s.c1 ? 'js.pl_full' : !s.run ? 'js.pl_off' : s.y1 ? 'js.pl_push' : inp.b1 ? 'js.pl_wait' : 'js.pl_run'; if (m !== last) { last = m; say.textContent = T(m); }
      st.plc = { box: p.box, off: p.off, id: p.id, k1: s.k1, y1: s.y1, b1: inp.b1, h1: s.h1, run: s.run, term: inp.term, cv: s.cv };
      doc.dispatchEvent(new CustomEvent('lab3d', { detail: 'plc' }));
    }
    function step() {
      if (hold > 0 && --hold === 0) { inp.start = false; inp.reset = false; inp.stop = true; }
      s = scan(inp, s, TICK);
      inp.b1 = plant(p, s); show();
    }
    function press(k) { if (k === 'term') inp.term = !inp.term; else { inp.start = k === 'start'; inp.reset = k === 'reset'; inp.stop = k !== 'stop'; hold = 4; } if (!timer) go(); }
    for (var k in btn) (function (k) { btn[k].addEventListener('click', function () { press(k); }); })(k);
    function go() { if (!timer) timer = setInterval(step, TICK); } function halt() { clearInterval(timer); timer = 0; }
    show(); var first = !calm;
    if ('IntersectionObserver' in root) new IntersectionObserver(function (e) { vis = e[0].isIntersecting; if (vis) { go(); if (first) { first = false; press('start'); } } else halt(); }, { threshold: 0.05 }).observe(ui.parentNode); else go();
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) halt(); else if (vis) go(); });
    doc.addEventListener('langchange', function () { last = ''; show(); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
