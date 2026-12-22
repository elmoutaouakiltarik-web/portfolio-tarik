/* Galleria del vento di CFDML: un solutore a pannelli (sorgenti + vortice, condizione di Kutta) e una rete
   surrogata a blocchi residui che impara da lui. Tutti e due girano qui, senza server.
   Pesi in assets/data/wing-net.bin, addestramento in tools/train-wing.py. La scena 3D sta in scenes3d.js. */
(function (root) {
  'use strict';
  var N = 100, PI = Math.PI;

  /* ---- solutore ------------------------------------------------------------------------------- */
  function foil(m, p, t) {
    var X = new Float64Array(N + 1), Y = new Float64Array(N + 1), h = N / 2, i;
    for (i = 0; i <= h; i++) {
      var x = 0.5 * (1 - Math.cos(PI * i / h)), yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.1260 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1036 * x * x * x * x);
      var a = x < p ? m / (p * p) : m / ((1 - p) * (1 - p)), yc = x < p ? a * (2 * p * x - x * x) : a * (1 - 2 * p + 2 * p * x - x * x), th = Math.atan(2 * a * (p - x)), s = Math.sin(th), c = Math.cos(th);
      X[h - i] = x + yt * s; Y[h - i] = yc - yt * c; X[h + i] = x - yt * s; Y[h + i] = yc + yt * c;
    }
    X[0] = X[N] = 1; Y[0] = Y[N] = 0; return { X: X, Y: Y };
  }
  function gauss(A, b, n) {
    for (var k = 0; k < n; k++) {
      var pv = k, i, j; for (i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[pv][k])) pv = i;
      var r = A[k]; A[k] = A[pv]; A[pv] = r; var q = b[k]; b[k] = b[pv]; b[pv] = q;
      for (i = k + 1; i < n; i++) { var f = A[i][k] / A[k][k]; if (!f) continue; for (j = k; j < n; j++) A[i][j] -= f * A[k][j]; b[i] -= f * b[k]; }
    }
    for (k = n - 1; k >= 0; k--) { for (j = k + 1; j < n; j++) b[k] -= A[k][j] * b[j]; b[k] /= A[k][k]; } return b;
  }
  function solve(m, p, t, deg) {
    var g = foil(m, p, t), X = g.X, Y = g.Y, al = deg * PI / 180, ca = Math.cos(al), sa = Math.sin(al), i, j, s = [], c = [], xc = [], yc = [], L = [], M = [], At = [], bt = new Float64Array(N), b = new Float64Array(N + 1);
    for (i = 0; i < N; i++) { var dx = X[i + 1] - X[i], dy = Y[i + 1] - Y[i]; L[i] = Math.hypot(dx, dy); s[i] = dy / L[i]; c[i] = dx / L[i]; xc[i] = (X[i] + X[i + 1]) / 2; yc[i] = (Y[i] + Y[i + 1]) / 2; }
    for (i = 0; i < N; i++) {
      var R = M[i] = new Float64Array(N + 1), T = At[i] = new Float64Array(N), bn = 0;
      for (j = 0; j < N; j++) {
        var rx = xc[i] - X[j], ry = yc[i] - Y[j], r2 = xc[i] - X[j + 1], q2 = yc[i] - Y[j + 1], ln = 0.5 * Math.log((r2 * r2 + q2 * q2) / (rx * rx + ry * ry)), be = i === j ? PI : Math.atan2(q2 * rx - r2 * ry, r2 * rx + q2 * ry);
        var sij = s[i] * c[j] - c[i] * s[j], cij = c[i] * c[j] + s[i] * s[j]; R[j] = (sij * ln + cij * be) / (2 * PI); T[j] = (sij * be - cij * ln) / (2 * PI); bn += (cij * ln - sij * be) / (2 * PI); bt[i] += (sij * ln + cij * be) / (2 * PI);
      }
      R[N] = bn; b[i] = s[i] * ca - c[i] * sa;
    }
    var K = M[N] = new Float64Array(N + 1); for (j = 0; j < N; j++) K[j] = At[0][j] + At[N - 1][j]; K[N] = bt[0] + bt[N - 1]; b[N] = -(c[0] * ca + s[0] * sa) - (c[N - 1] * ca + s[N - 1] * sa);
    var q = gauss(M, b, N + 1), cp = [], fx = 0, fy = 0, cm = 0, mn = 9;
    for (i = 0; i < N; i++) { var v = c[i] * ca + s[i] * sa + q[N] * bt[i]; for (j = 0; j < N; j++) v += At[i][j] * q[j]; var k = cp[i] = 1 - v * v; mn = Math.min(mn, k); fx += k * s[i] * L[i]; fy -= k * c[i] * L[i]; cm += k * c[i] * L[i] * (xc[i] - 0.25) + k * s[i] * L[i] * yc[i]; }
    return { X: X, Y: Y, xc: xc, yc: yc, s: s, c: c, L: L, q: q, cp: cp, ca: ca, sa: sa, al: al, cl: fy * ca - fx * sa, cm: cm, cpmin: mn };
  }
  /* velocità in un punto del fluido, nel riferimento del profilo */
  function vel(o, x, y) {
    var u = o.ca, v = o.sa, G = o.q[N];
    for (var j = 0; j < N; j++) {
      var rx = x - o.X[j], ry = y - o.Y[j], r2 = x - o.X[j + 1], q2 = y - o.Y[j + 1], ln = 0.5 * Math.log((r2 * r2 + q2 * q2) / (rx * rx + ry * ry)), be = Math.atan2(q2 * rx - r2 * ry, r2 * rx + q2 * ry);
      var ul = (-o.q[j] * ln + G * be) / (2 * PI), vl = (o.q[j] * be + G * ln) / (2 * PI); u += ul * o.c[j] - vl * o.s[j]; v += ul * o.s[j] + vl * o.c[j];
    }
    return [u, v];
  }

  /* ---- rete ------------------------------------------------------------------------------------ */
  var H = 48, W = null;
  function load(buf) {
    var a = new Float32Array(buf), o = 6, take = function (n) { o += n; return a.subarray(o - n, o); }, lin = function (i, j) { return { w: take(i * j), b: take(j), i: i, j: j }; }, ln = function () { return { g: take(H), b: take(H) }; };
    W = { mu: a.subarray(0, 3), sd: a.subarray(3, 6), p: lin(4, H), k: [0, 1].map(function () { return [lin(H, H), ln(), lin(H, H), ln()]; }), a: lin(H, 32), z: lin(32, 3) }; W.n = a.length - 6; return W;
  }
  function erf(x) { var t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x < 0 ? -y : y; }
  function gelu(v) { for (var i = 0; i < v.length; i++) v[i] *= 0.5 * (1 + erf(v[i] * Math.SQRT1_2)); return v; }
  function lin(l, x) { var y = new Float64Array(l.j), k = 0; for (var j = 0; j < l.j; j++) { var s = l.b[j]; for (var i = 0; i < l.i; i++) s += l.w[k++] * x[i]; y[j] = s; } return y; }
  function norm(l, x) { var m = 0, v = 0, i; for (i = 0; i < H; i++) m += x[i]; m /= H; for (i = 0; i < H; i++) v += (x[i] - m) * (x[i] - m); v = Math.sqrt(v / H + 1e-5); for (i = 0; i < H; i++) x[i] = (x[i] - m) / v * l.g[i] + l.b[i]; return x; }
  function net(m, p, t, deg) {
    var x = gelu(lin(W.p, [m / 0.06 * 2 - 1, (p - 0.4) / 0.2, (t - 0.135) / 0.075, (deg - 3) / 9]));
    W.k.forEach(function (b) { var y = norm(b[3], lin(b[2], gelu(norm(b[1], lin(b[0], x))))); for (var i = 0; i < H; i++) x[i] += y[i]; gelu(x); });
    var o = lin(W.z, gelu(lin(W.a, x))); return [0, 1, 2].map(function (i) { return o[i] * W.sd[i] + W.mu[i]; });
  }

  var api = { solve: solve, vel: vel, net: net, load: load, N: N };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  /* ---- calcolo pesante: in un worker (questo stesso file), così i cursori restano fluidi ---------------- */
  function lines(o) {   /* linee di corrente a passo di tempo costante, nel riferimento del vento */
    var L = [], i, k; for (i = 0; i < 15; i++) {
      var y0 = (i - 7) * 0.075 + 0.02, X = -1.15, w = y0, a = [], n = 0; var x = 0.5 + (X * o.ca - w * o.sa), y = X * o.sa + w * o.ca;
      while (n++ < 190) { var d = x - 0.5, wx = d * o.ca + y * o.sa, wy = -d * o.sa + y * o.ca; if (wx > 1.2) break; var v = vel(o, x, y); a.push([wx, wy, Math.hypot(v[0], v[1])]); k = vel(o, x + v[0] * 0.008, y + v[1] * 0.008); x += k[0] * 0.016; y += k[1] * 0.016; }
      L.push(a);
    } return L;
  }
  function work(q, pts) {
    var t0 = performance.now(), o = solve(q.m, 0.4, q.th, q.a), ms = performance.now() - t0, i; if (!pts) { pts = {}; for (i = -6; i <= 12; i += 3) pts[i] = solve(q.m, 0.4, q.th, i).cl; }
    t0 = performance.now(); solve(q.m, 0.4, q.th, q.a); ms = Math.min(ms, performance.now() - t0); o.lines = lines(o); return { o: o, pts: pts, ms: ms, m: q.m, th: q.th, a: q.a };
  }
  if (!root.document) { var pk = '', pp = null; root.onmessage = function (e) { var k = e.data.m + '|' + e.data.th, w = work(e.data, k === pk ? pp : null); pk = k; pp = w.pts; root.postMessage(w); }; return; }

  /* ---- pagina ----------------------------------------------------------------------------------- */
  var doc = document, t = function (k) { return root.I18N ? root.I18N.t(k) : k; }, f = function (n, d) { return root.I18N ? root.I18N.fmt(n, d) : n.toFixed(d); };
  function sg(n, d) { return (n < -0.5 * Math.pow(10, -d) ? '−' : '') + f(Math.abs(n), d); }
  function el(tag, at, par, tx) { var e = doc.createElementNS('http://www.w3.org/2000/svg', tag); for (var k in at) e.setAttribute(k, at[k]); if (tx !== undefined) e.textContent = tx; if (par) par.appendChild(e); return e; }
  function start() {
    var host = doc.getElementById('wing-ui'); if (!host || !root.fetch) return;
    var inp = [].slice.call(host.querySelectorAll('input')), out = [].slice.call(host.querySelectorAll('output')), num = host.querySelector('.b6__num'), plot = host.querySelector('.b6__plot'), name = host.querySelector('.wing__name'), seen = false;
    function draw() {
      if (!W || !R) return; var m = R.m, th = R.th, a = R.a, o = R.o, pts = R.pts, p = net(m, 0.4, th, a), i, d; if (!netms) { var t1 = performance.now(); for (i = 0; i < 60; i++) net(m, 0.4, th, a); netms = (performance.now() - t1) / 60; }
      name.textContent = 'NACA ' + (m ? inp[0].value + '4' : '00') + ('0' + inp[1].value).slice(-2); out[0].textContent = inp[0].value + '%'; out[1].textContent = inp[1].value + '%'; out[2].textContent = sg(a, 0) + '°'; num.textContent = '';
      [[t('js.w_sol'), sg(o.cl, 3)], [t('js.w_net'), sg(p[0], 3)], [t('js.w_err'), sg(p[0] - o.cl, 3)], [t('js.w_fast'), '×' + f(R.ms / netms, 0)]].forEach(function (q) { var e = doc.createElement('p'), b = doc.createElement('b'); e.textContent = q[0]; b.textContent = q[1]; e.appendChild(b); num.appendChild(e); });
      plot.textContent = ''; var Wd = 440, Hh = 220, L = 44, B = 30, X = function (v) { return L + (v + 6) / 18 * (Wd - L - 14); }, Y = function (v) { return Hh - B - (v + 1) / 3.5 * (Hh - B - 14); }, s = el('svg', { viewBox: '0 0 ' + Wd + ' ' + Hh, 'aria-hidden': 'true' }, plot), d = '';
      [-1, 0, 1, 2].forEach(function (v) { el('line', { x1: L, x2: Wd - 14, y1: Y(v), y2: Y(v), stroke: v ? 'var(--grid)' : 'var(--rule-strong)' }, s); el('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, s, v < 0 ? '−1' : v); });
      [-6, 0, 6, 12].forEach(function (v) { el('text', { x: X(v), y: Hh - 9, 'text-anchor': 'middle' }, s, (v < 0 ? '−6' : v) + '°'); });
      for (i = -6; i <= 12; i += 0.5) d += (i > -6 ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(net(m, 0.4, th, i)[0]).toFixed(1); el('path', { d: d, fill: 'none', stroke: 'var(--s2)', 'stroke-width': 2.5 }, s);
      for (i = -6; i <= 12; i += 3) el('circle', { cx: X(i), cy: Y(pts[i]), r: 4.5, fill: 'var(--s1)', stroke: 'var(--bg)', 'stroke-width': 1.5 }, s);
      el('line', { x1: X(a), x2: X(a), y1: 14, y2: Hh - B, stroke: 'var(--ink)', 'stroke-dasharray': '3 4' }, s); el('circle', { cx: X(a), cy: Y(o.cl), r: 7, fill: 'var(--s1)', stroke: 'var(--bg)', 'stroke-width': 2 }, s); el('text', { x: Wd - 14, y: 12, 'text-anchor': 'end' }, s, t('js.w_ax'));
      o.net = p[0]; (root.__labS = root.__labS || {}).wing = o; doc.dispatchEvent(new CustomEvent('lab3d', { detail: 'wing' }));
    }
    /* una richiesta alla volta: se nel frattempo il cursore si è mosso, vale l'ultima posizione */
    var R = null, wk = null, busy = false, again = false, netms = 0;
    function got(w) { busy = false; R = w; draw(); if (again) { again = false; ask(); } }
    function ask() { if (!W) return; if (busy) { again = true; return; } busy = true; var q = { m: inp[0].value / 100, th: inp[1].value / 100, a: +inp[2].value }; if (wk) wk.postMessage(q); else setTimeout(function () { got(work(q)); }, 0); }
    try { wk = new Worker((root.ROOT || '') + 'assets/js/wing.js?v=20261231a'); wk.onmessage = function (e) { got(e.data); }; wk.onerror = function (e) { if (e.preventDefault) e.preventDefault(); wk = null; busy = false; ask(); }; } catch (e) { wk = null; }
    inp.forEach(function (i) { i.addEventListener('input', ask); }); doc.addEventListener('langchange', draw);
    function go() { if (seen) return; seen = true; fetch((window.ROOT || '') + 'assets/data/wing-net.bin?v=20261231a').then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) { load(b); ask(); }).catch(function () { host.closest('figure').hidden = true; }); }
    if ('IntersectionObserver' in root) new IntersectionObserver(function (e, io) { if (e[0].isIntersecting) { io.disconnect(); go(); } }, { rootMargin: '900px' }).observe(host); else go();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
