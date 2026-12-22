/* «Un agente al lavoro»: dimensiona la trazione di un veicolo con le mappe della suite motori (assets/data/motor-maps.json).
   Ciclo: calcola i carichi, propone un motore, prova i rapporti di riduzione, applica i limiti, ricontrolla per altra via,
   poi si ferma e aspetta l'approvazione. Il pianificatore segue regole: nessun modello linguistico, nessuna rete.
   Lo stesso codice gira in Node: tools/check-agent.js lo confronta con una ricerca indipendente. */
(function (root) {
  'use strict';
  /* targa dalla libreria della suite: potenza, giri e coppia nominali; nmax è il campo di prova dichiarato (per trac i giri nominali) */
  var PLATE = { esae: { P: 30000, n: 8000, T: 38, nmax: 10000 }, trac: { P: 50000, n: 6000, T: 80, nmax: 6000 }, moto: { P: 90000, n: 8500, T: 120, nmax: 10000 }, axle: { P: 150000, n: 16000, T: 220, nmax: 18000 } };
  var ORDER = ['esae', 'trac', 'moto', 'axle'], NR = 48, NF = 60, R0 = 1.5, R1 = 120;
  var RATIO = []; for (var q = 0; q < NR; q++) RATIO.push(R0 * Math.pow(R1 / R0, q / (NR - 1)));
  /* m kg, s pendenza %, vx massima e vw di lavoro km/h, f traino N; r raggio ruota m, c rotolamento, a CdA m2 */
  var CASES = [{ m: 2600, s: 20, vx: 18, vw: 8, f: 4000, r: 0.55, c: 0.06, a: 2.5 }, { m: 290, s: 30, vx: 175, vw: 90, f: 0, r: 0.31, c: 0.015, a: 0.6 }, { m: 3500, s: 15, vx: 120, vw: 80, f: 0, r: 0.34, c: 0.012, a: 1.6 }, { m: 3500, s: 25, vx: 120, vw: 80, f: 0, r: 0.34, c: 0.012, a: 1.6 }];
  var G = 9.81, RHO = 1.2;
  function gear(i) { return i <= 6 ? 0.97 : i <= 30 ? 0.97 * 0.97 : 0.97 * 0.97 * 0.97; }   /* uno, due o tre stadi, 97% l'uno */
  function loads(v) {
    var w = v.m * G, th = Math.atan(v.s / 100), air = function (k) { var u = k / 3.6; return 0.5 * RHO * v.a * u * u; }, pt = function (F, k) { return { F: F, T: F * v.r, n: k / 3.6 / v.r * 30 / Math.PI, P: F * k / 3.6 }; }, vw = Math.min(v.vw, v.vx);
    return { start: pt(Math.max(w * (Math.sin(th) + v.c * Math.cos(th)), w * v.c + v.f), Math.min(3, v.vx)), work: pt(w * v.c + v.f + air(vw), vw), top: pt(w * v.c + air(v.vx), v.vx) };
  }
  function cont(k, n) { var p = PLATE[k]; return Math.min(p.T, p.P / (p.n * Math.PI / 30), p.P / (Math.max(n, 1) * Math.PI / 30)); }
  function sx(m, n) { return Math.max(0, Math.min(m.ns - 1.0001, (n - m.n0) / (m.n1 - m.n0) * (m.ns - 1))); }
  function env(m, n) { var x = sx(m, n), i = Math.floor(x); return m.env[i] + (m.env[i + 1] - m.env[i]) * (x - i); }
  /* una prova: motore k, rapporto i, margine mg (0,1 = 10%). why: primo limite superato, gap: quanto manca */
  function trial(D, k, i, L, mg, at) {
    var m = D[k], e = gear(i), s = function (p) { return { T: p.T / i / e, n: p.n * i }; }, a = s(L.start), b = s(L.work), c = s(L.top), p = PLATE[k];
    var u = { speed: c.n / p.nmax, start: a.T * (1 + mg) / env(m, a.n), work: b.T * (1 + mg) / Math.min(cont(k, b.n), env(m, b.n)), top: c.T / Math.min(cont(k, c.n), env(m, c.n)) }, why = null, gap = 0;
    ['speed', 'start', 'work', 'top'].forEach(function (z) { if (!(u[z] <= 1)) { if (!why) why = z; } gap = Math.max(gap, isFinite(u[z]) ? u[z] : 99); });
    var eta = at(m, sx(m, b.n), Math.min(m.nt - 1.0001, b.T / m.t1 * (m.nt - 1))); if (!why && isNaN(eta)) why = 'work';
    return { k: k, i: i, use: u, why: why, gap: gap, eta: why ? NaN : eta * e, em: eta, b: b, a: a, c: c };
  }
  /* controllo per altra via: potenze invece di coppie, e fra i nodi della mappa si prende sempre il peggiore */
  function verify(D, t, L, mg) {
    var m = D[t.k], p = PLATE[t.k], e = gear(t.i), W = function (n) { return n * Math.PI / 30; }, lo = function (n) { var i = Math.floor(sx(m, n)); return Math.min(m.env[i], m.env[i + 1]); };
    var nw = L.work.n * t.i, pw = L.work.T * W(L.work.n) / e, ns = L.start.n * t.i, nt = L.top.n * t.i, pt = L.top.T * W(L.top.n) / e;
    return nt <= p.nmax && L.start.T * W(L.start.n) / e * (1 + mg) <= lo(ns) * W(ns) && pw * (1 + mg) <= Math.min(p.P, Math.min(p.T, p.P / W(p.n)) * W(nw), lo(nw) * W(nw)) && pt <= Math.min(p.P, Math.min(p.T, p.P / W(p.n)) * W(nt), lo(nt) * W(nt));
  }
  function run(D, v, mg, at) {
    var L = loads(v), log = [], best = null, near = null, all = {}, tried = 0, redo = 0;
    for (var o = 0; o < ORDER.length && !best; o++) {
      var k = ORDER[o], ts = RATIO.map(function (i) { return trial(D, k, i, L, mg, at); }), ok = ts.filter(function (t) { return !t.why; }).sort(function (x, y) { return y.eta - x.eta; }), no = { speed: 0, start: 0, work: 0, top: 0 };
      var fine = 0; all[k] = ts;
      if (!ok.length) {   /* nessuno regge ma uno ci va vicino: si infittisce fra i suoi due rapporti accanto */
        var j = 0; ts.forEach(function (t, z) { if (t.gap < ts[j].gap) j = z; });
        if (ts[j].gap < 1.2) { var lo = RATIO[Math.max(0, j - 1)], hi = RATIO[Math.min(NR - 1, j + 1)], xs = []; for (var z = 1; z < NF; z++) xs.push(trial(D, k, lo * Math.pow(hi / lo, z / NF), L, mg, at)); fine = xs.length; ts = ts.concat(xs); ok = xs.filter(function (t) { return !t.why; }).sort(function (x, y) { return y.eta - x.eta; }); }
      }
      tried += ts.length; ts.forEach(function (t) { if (t.why) no[t.why]++; if (!near || t.gap < near.gap) near = t; });
      while (ok.length && !best) { if (verify(D, ok[0], L, mg)) best = ok[0]; else { redo++; ok[0].why = 'verify'; ok.shift(); } }
      log.push({ k: k, fine: fine, n: ts.length, ok: ts.filter(function (t) { return !t.why; }).length, no: no, best: best });
    }
    return { L: L, log: log, best: best, near: near, all: all, tried: tried, redo: redo, mg: mg };
  }
  var api = { PLATE: PLATE, ORDER: ORDER, RATIO: RATIO, CASES: CASES, loads: loads, gear: gear, trial: trial, verify: verify, run: run };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  /* ---------- pagina ---------- */
  var doc = root.document;
  function T(k) { return root.I18N.t(k); }
  function F(n, d) { return root.I18N.fmt(n, d || 0); }
  function fill(s, o) { return s.replace(/\{(\w+)\}/g, function (_, k) { return o[k]; }); }
  function h(tag, cls, par, tx) { var e = doc.createElement(tag); if (cls) e.className = cls; if (tx !== undefined) e.textContent = tx; if (par) par.appendChild(e); return e; }
  function name(k) { return { esae: T('js.ag_esae'), trac: T('js.ag_trac'), moto: T('js.ag_moto'), axle: T('js.ag_axle') }[k]; }
  function lim(z) { return { speed: T('js.ag_l_speed'), start: T('js.ag_l_start'), work: T('js.ag_l_work'), top: T('js.ag_l_top') }[z]; }
  function start() {
    var ui = doc.querySelector('#agent .ag'); if (!ui || !root.fetch || !root.MMAP) return;
    var inp = {}, out = {}, eg = [].slice.call(ui.querySelectorAll('[data-case]')), log = ui.querySelector('.ag__log'), card = ui.querySelector('.ag__card'), yes = ui.querySelector('.ag__yes'), more = ui.querySelector('.ag__more'), copy = ui.querySelector('.ag__copy'), st = ui.querySelector('.ag__state'), D = null, cur = 0, mg = 0.1, res = null, n = 0, done = false;
    ['m', 's', 'vx', 'vw', 'f'].forEach(function (k) { inp[k] = ui.querySelector('[data-in="' + k + '"]'); out[k] = inp[k].parentNode.querySelector('output'); });
    var calm = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches, base = CASES[0];
    function spec() { var v = {}; for (var k in base) v[k] = base[k]; for (var j in inp) v[j] = +inp[j].value; return v; }
    function pct(x) { return F(x * 100, 0) + T('js.ag_pct'); }
    function step(call, tx, cls) { var li = h('li', cls || '', log); h('code', '', li, call); h('span', '', li, tx); }
    function state() { st.textContent = !res.best ? T('js.ag_stop') : done ? T('js.ag_yes') : T('js.ag_wait'); st.className = 'ag__state' + (!res.best ? ' is-no' : done ? ' is-ok' : ''); yes.disabled = !res.best || done; more.disabled = !res.best || mg > 0.2; }
    function report() { return [].slice.call(card.querySelectorAll('h3, div')).map(function (e) { return e.tagName === 'H3' ? e.textContent + '\n' : e.firstChild.textContent + ': ' + e.lastChild.textContent; }).join('\n') + '\n' + st.textContent + '\n\n' + [].slice.call(log.children).map(function (l, i) { return (i + 1) + '. ' + l.firstChild.textContent + '  ' + l.lastChild.textContent; }).join('\n'); }
    function draw() {
      if (!D) return; var v = spec(); if (v.vw > v.vx) v.vw = v.vx; res = run(D, v, mg, root.MMAP.at); done = false; n++;
      out.m.textContent = F(v.m) + ' kg'; out.s.textContent = F(v.s) + T('js.ag_pct'); out.vx.textContent = F(v.vx) + ' km/h'; out.vw.textContent = F(v.vw) + ' km/h'; out.f.textContent = F(v.f) + ' N';
      var L = res.L, b = res.best; log.textContent = '';
      step('road_load', fill(T('js.ag_s1'), { a: F(L.start.T), b: F(L.work.P / 1000, 1), c: F(L.top.P / 1000, 1) }));
      res.log.forEach(function (r) { var top = Object.keys(r.no).sort(function (x, y) { return r.no[y] - r.no[x]; })[0]; step('motor_map(' + r.k + ')', r.best ? fill(T(r.ok === 1 ? 'js.ag_s2o' : 'js.ag_s2y'), { m: name(r.k), n: r.n, y: r.ok }) : fill(T('js.ag_s2n'), { m: name(r.k), n: r.n, w: lim(top) }), r.best ? 'is-ok' : 'is-no'); });
      if (b) { step('verify', fill(T(res.redo ? 'js.ag_s3r' : 'js.ag_s3'), { r: res.redo }), 'is-ok'); step('request_approval', T('js.ag_s4')); } else step('stop', T('js.ag_s5'), 'is-no');
      card.textContent = ''; var dl;
      function kv(a, x) { var d = h('div', '', dl); h('dt', '', d, a); h('dd', '', d, x); }
      if (b) {
        h('h3', '', card, fill(T('js.ag_h'), { m: name(b.k), i: F(b.i, 1) })); dl = h('dl', '', card); var u = Math.max(b.use.start, b.use.work) / (1 + mg);
        kv(T('js.ag_k1'), F(b.eta, 1) + T('js.ag_pct')); kv(T('js.ag_k2'), F(b.a.T, 1) + ' Nm (' + fill(T('js.ag_of'), { p: pct(b.use.start / (1 + mg)) }) + ')'); kv(T('js.ag_k3'), F(b.b.T, 1) + ' Nm, ' + F(Math.round(b.b.n / 10) * 10) + ' ' + T('js.m_rpm') + ' (' + fill(T('js.ag_of'), { p: pct(b.use.work / (1 + mg)) }) + ')'); kv(T('js.ag_k4'), F(Math.round(b.c.n / 10) * 10) + ' ' + T('js.m_rpm') + ' (' + fill(T('js.ag_of'), { p: pct(b.use.speed) }) + ')'); kv(T('js.ag_k5'), pct(Math.max(0, 1 / u - 1)) + ' (' + fill(T('js.ag_min'), { p: pct(mg) }) + ')');
      } else {
        var w = res.near, z = ['speed', 'start', 'work', 'top'].sort(function (x, y) { return w.use[y] - w.use[x]; })[0]; h('h3', '', card, T('js.ag_none')); dl = h('dl', '', card); kv(T('js.ag_n1'), name(w.k) + ', ' + F(w.i, 1) + ':1'); kv(T('js.ag_n2'), lim(z)); kv(T('js.ag_n3'), pct(w.use[z] - 1));
      }
      state(); (root.__labS = root.__labS || {}).agent = { all: res.all, best: b, id: n, order: ORDER, names: ORDER.map(name), nr: NR }; doc.dispatchEvent(new CustomEvent('lab3d', { detail: 'agent' }));
      if (!calm) { ui.classList.remove('is-run'); void ui.offsetWidth; ui.classList.add('is-run'); }
    }
    function load(i) { cur = i; base = CASES[i]; mg = 0.1; for (var k in inp) inp[k].value = base[k]; eg.forEach(function (b, j) { b.setAttribute('aria-pressed', String(j === i)); }); draw(); }
    eg.forEach(function (b, i) { b.addEventListener('click', function () { load(i); }); });
    for (var k in inp) inp[k].addEventListener('input', function () { mg = 0.1; eg.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); }); draw(); });
    yes.addEventListener('click', function () { done = true; state(); }); more.addEventListener('click', function () { mg = 0.25; draw(); });
    copy.addEventListener('click', function () { try { root.navigator.clipboard.writeText(report()).then(function () { copy.textContent = T('js.ag_copied'); setTimeout(function () { copy.textContent = T('js.ag_copy'); }, 1800); }, function () {}); } catch (e) { /* senza permesso non si copia */ } });
    doc.addEventListener('langchange', draw);
    function get() { fetch((root.ROOT || '') + 'assets/data/motor-maps.json?v=20261230a').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) { for (var k in d) d[k].g = root.MMAP.grid(d[k]); D = d; load(0); }).catch(function () { ui.classList.add('is-off'); }); }
    if ('IntersectionObserver' in root) new IntersectionObserver(function (e, io) { if (e[0].isIntersecting) { io.disconnect(); get(); } }, { rootMargin: '700px' }).observe(ui); else get();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
