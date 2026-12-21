/* Una PINN vera, piccola, addestrata nel browser: rete 1-24-24-1 tanh, nessuna libreria e nessun dato.
   Problema: oscillatore smorzato u'' + 2δu' + ω²u = 0, u(0) = 1, u'(0) = 0 su t ∈ [0, 1].
   La rete vede solo l'equazione in 48 punti e le due condizioni iniziali; la soluzione esatta serve solo al confronto.
   Derivate rispetto a t in avanti (u, u', u''), gradiente dei pesi all'indietro scritto a mano, Adam.
   Controllo dei gradienti e della convergenza: node tools/check-pinn.js */
(function (root) {
  'use strict';
  var D = 1.6, W0 = 11, NC = 48, H = 24, WD = Math.sqrt(W0 * W0 - D * D);
  function exact(t) { return Math.exp(-D * t) * (Math.cos(WD * t) + D / WD * Math.sin(WD * t)); }

  function Net(seed) {
    var s = seed || 7, rnd = function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }, g = function () { return Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.283185 * rnd()); };
    this.sz = [1, H, H, 1]; this.off = []; var n = 0, l;
    for (l = 0; l < 3; l++) { this.off.push(n); n += (this.sz[l] + 1) * this.sz[l + 1]; }
    this.p = new Float64Array(n); this.g = new Float64Array(n); this.m = new Float64Array(n); this.v = new Float64Array(n); this.k = 0; this.loss = NaN; this.r = new Float64Array(NC);
    for (l = 0; l < 3; l++) { var a = this.sz[l], b = this.sz[l + 1], o = this.off[l]; for (var i = 0; i < b; i++) { for (var j = 0; j < a; j++) this.p[o + i * (a + 1) + j] = l === 0 ? g() * 3 : g() * Math.sqrt(1 / a); this.p[o + i * (a + 1) + a] = l === 0 ? (rnd() * 2 - 1) * 3 : 0; } }
    this.T = []; for (l = 0; l < 4; l++) this.T.push([0, 1, 2, 3, 4, 5].map(function () { return new Float64Array(H); }));   /* h h' h'' z z' z'' */
    this.B = []; for (l = 0; l < 4; l++) this.B.push([0, 1, 2].map(function () { return new Float64Array(H); }));
  }
  /* ingresso normalizzato x = 2t − 1, quindi d/dt = 2 d/dx */
  Net.prototype.fwd = function (t) {
    var T = this.T, p = this.p; T[0][0][0] = 2 * t - 1; T[0][1][0] = 2; T[0][2][0] = 0;
    for (var l = 0; l < 3; l++) {
      var a = this.sz[l], b = this.sz[l + 1], o = this.off[l], A = T[l], Z = T[l + 1];
      for (var i = 0; i < b; i++) {
        var q = o + i * (a + 1), z = p[q + a], z1 = 0, z2 = 0; for (var j = 0; j < a; j++) { var w = p[q + j]; z += w * A[0][j]; z1 += w * A[1][j]; z2 += w * A[2][j]; }
        Z[3][i] = z; Z[4][i] = z1; Z[5][i] = z2;
        if (l < 2) { var h = Math.tanh(z), s = 1 - h * h; Z[0][i] = h; Z[1][i] = s * z1; Z[2][i] = s * z2 - 2 * h * s * z1 * z1; } else { Z[0][i] = z; Z[1][i] = z1; Z[2][i] = z2; }
      }
    }
    return [T[3][0][0], T[3][1][0], T[3][2][0]];
  };
  Net.prototype.bwd = function (d0, d1, d2) {
    var B = this.B, T = this.T, p = this.p, g = this.g, i, j; B[3][0][0] = d0; B[3][1][0] = d1; B[3][2][0] = d2;
    for (var l = 2; l >= 0; l--) {
      var a = this.sz[l], b = this.sz[l + 1], o = this.off[l], A = T[l], Z = T[l + 1], O = B[l + 1], I = B[l];
      for (j = 0; j < a; j++) I[0][j] = I[1][j] = I[2][j] = 0;
      for (i = 0; i < b; i++) {
        var y0 = O[0][i], y1 = O[1][i], y2 = O[2][i];
        if (l < 2) { var h = Z[0][i], s = 1 - h * h, s2 = -2 * h * s, s3 = -2 * s * s + 4 * h * h * s, z1 = Z[4][i], z2 = Z[5][i], n0 = y0 * s + y1 * s2 * z1 + y2 * (s2 * z2 + s3 * z1 * z1), n1 = y1 * s + y2 * 2 * s2 * z1, n2 = y2 * s; y0 = n0; y1 = n1; y2 = n2; }
        var q = o + i * (a + 1); g[q + a] += y0;
        for (j = 0; j < a; j++) { var w = p[q + j]; g[q + j] += y0 * A[0][j] + y1 * A[1][j] + y2 * A[2][j]; I[0][j] += y0 * w; I[1][j] += y1 * w; I[2][j] += y2 * w; }
      }
    }
  };
  Net.prototype.grad = function () {
    this.g.fill(0); var L = 0, w2 = W0 * W0, i, u, r, c;
    for (i = 0; i < NC; i++) { u = this.fwd(i / (NC - 1)); r = (u[2] + 2 * D * u[1] + w2 * u[0]) / w2; this.r[i] = r; L += r * r / NC; c = 2 * r / NC; this.bwd(c, c * 2 * D / w2, c / w2); }
    u = this.fwd(0); var a = u[0] - 1, b = u[1] / W0; L += a * a + b * b; this.bwd(2 * a, 2 * b / W0, 0);
    return (this.loss = L);
  };
  Net.prototype.step = function () {
    this.grad(); var k = ++this.k, lr = 0.006 * Math.pow(0.5, k / 1500), c1 = 1 - Math.pow(0.9, k), c2 = 1 - Math.pow(0.999, k), p = this.p, g = this.g, m = this.m, v = this.v;
    for (var i = 0; i < p.length; i++) { m[i] = 0.9 * m[i] + 0.1 * g[i]; v[i] = 0.999 * v[i] + 0.001 * g[i] * g[i]; p[i] -= lr * (m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8); }
  };
  Net.prototype.err = function () { var a = 0, b = 0; for (var i = 0; i <= 100; i++) { var e = exact(i / 100), d = this.fwd(i / 100)[0] - e; a += d * d; b += e * e; } return Math.sqrt(a / b); };
  if (typeof module !== 'undefined' && module.exports) { module.exports = { Net: Net, exact: exact }; return; }

  var doc = root.document, reduced = root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, MAX = 4000;
  var t = function (k) { return root.I18N ? root.I18N.t(k) : k; }, f = function (n, d) { return root.I18N ? root.I18N.fmt(n, d) : n.toFixed(d); };
  function css(n) { return getComputedStyle(doc.documentElement).getPropertyValue(n).trim(); }
  function init() {
    var host = doc.getElementById('pinn-live'); if (!host) return;
    var cv = host.querySelector('canvas'), out = host.querySelector('.pinn__out'), go = host.querySelector('[data-act="go"]'), re = host.querySelector('[data-act="new"]'), g = cv.getContext('2d');
    var net = new Net(7), seed = 7, run = false, on = false, raf = 0, started = false, w = 0, h = 0, dpr = 1, budget = 6;
    function size() { dpr = Math.min(root.devicePixelRatio || 1, 2); w = cv.clientWidth; h = cv.clientHeight; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); draw(); }
    function draw() {
      if (!w) return; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      var C = { ink: css('--ink'), mut: css('--muted'), grid: css('--grid'), a: css('--s1'), b: css('--s2') }, nar = w < 620, i, j, k;
      /* rete: spessore e colore di ogni filo sono il peso in quel momento */
      var nw = nar ? w : w * 0.36, nh = nar ? h * 0.36 : h, X = [0.07, 0.38, 0.68, 0.95].map(function (q) { return q * nw; }), Y = function (l, q) { var n = net.sz[l]; return n === 1 ? nh / 2 : 14 + (nh - 28) * q / (n - 1); };
      net.fwd(0.35);
      for (k = 0; k < 3; k++) for (i = 0; i < net.sz[k + 1]; i++) for (j = 0; j < net.sz[k]; j++) { var v = net.p[net.off[k] + i * (net.sz[k] + 1) + j], m = Math.min(1, Math.abs(v) / (k === 0 ? 6 : 0.8)); if (m < 0.12) continue; g.globalAlpha = m * (k === 1 ? 0.5 : 0.8); g.strokeStyle = v > 0 ? C.a : C.b; g.lineWidth = 0.4 + m * 1.6; g.beginPath(); g.moveTo(X[k], Y(k, j)); g.lineTo(X[k + 1], Y(k + 1, i)); g.stroke(); }
      g.globalAlpha = 1; for (k = 0; k < 4; k++) for (i = 0; i < net.sz[k]; i++) { var act = net.T[k][0][i]; g.beginPath(); g.arc(X[k], Y(k, i), net.sz[k] === 1 ? 7 : 3.6, 0, 7); g.fillStyle = net.sz[k] === 1 ? C.ink : act > 0 ? C.a : C.b; g.fill(); }
      var l = nar ? 34 : w * 0.43, r = w - 10, T = nar ? h * 0.42 : 12, B = h - 26, x = function (q) { return l + q * (r - l); }, y = function (u) { return T + (1.2 - u) / 2.4 * (B - T); };
      g.font = '500 11.5px "IBM Plex Mono", monospace'; g.fillStyle = C.mut; g.lineWidth = 1; g.strokeStyle = C.grid; g.textAlign = 'right'; g.textBaseline = 'middle';
      [-1, 0, 1].forEach(function (u) { g.beginPath(); g.moveTo(l, y(u)); g.lineTo(r, y(u)); g.stroke(); g.fillText(u < 0 ? '−1' : String(u), l - 8, y(u)); }); g.textBaseline = 'top'; g.textAlign = 'left'; g.fillText('t = 0', l, B + 8); g.textAlign = 'right'; g.fillText('t = 1', r, B + 8);
      /* residuo dell'equazione nei 48 punti: è l'unica cosa che la rete vede */
      if (net.k) for (i = 0; i < NC; i++) { var a = Math.min(1, Math.abs(net.r[i]) * 1.5); g.fillStyle = C.b; g.globalAlpha = 0.18 + 0.4 * a; g.fillRect(x(i / (NC - 1)) - 2, y(0), 4, -net.r[i] * 40 * (net.r[i] > 0 ? 1 : 1) || 1); } g.globalAlpha = 1;
      var line = function (fn, c, lw, d) { g.beginPath(); for (var q = 0; q <= 140; q++) { var yy = Math.max(T - 6, Math.min(B + 6, y(fn(q / 140)))); if (q) g.lineTo(x(q / 140), yy); else g.moveTo(x(0), yy); } g.strokeStyle = c; g.lineWidth = lw; g.setLineDash(d || []); g.lineJoin = 'round'; g.stroke(); g.setLineDash([]); };
      line(exact, C.mut, 2, [5, 5]); line(function (q) { return net.fwd(q)[0]; }, C.a, 3);
      out.innerHTML = '<span>' + t('js.pn_step') + ' <b>' + f(net.k, 0) + '</b></span><span>' + t('js.pn_err') + ' <b>' + f(net.err() * 100, net.err() < 0.1 ? 2 : 0) + ' %</b></span>';
    }
    function lab() { go.textContent = t(run ? 'js.pause' : net.k >= MAX ? 'js.pn_again' : net.k ? 'js.play' : 'js.pn_go'); }
    function tick() {
      raf = 0; if (!run || !on || doc.hidden) return; var t0 = performance.now();
      do { net.step(); } while (performance.now() - t0 < budget && net.k < MAX && net.k % 12);
      if (net.k >= MAX) { run = false; lab(); } draw(); if (run) raf = requestAnimationFrame(tick);
    }
    function kick() { if (!raf && run) raf = requestAnimationFrame(tick); }
    function fresh() { net = new Net(++seed * 31); started = true; run = true; lab(); kick(); }
    go.addEventListener('click', function () { if (net.k >= MAX) { fresh(); return; } started = true; run = !run; lab(); kick(); }); re.addEventListener('click', fresh);
    root.addEventListener('themechange', draw); doc.addEventListener('langchange', function () { lab(); draw(); }); doc.addEventListener('visibilitychange', kick);
    new IntersectionObserver(function (e) { on = e[0].isIntersecting; if (on && !started && !reduced) { started = true; run = true; lab(); } kick(); }, { threshold: 0.45 }).observe(cv);
    if ('ResizeObserver' in root) new ResizeObserver(size).observe(cv); lab(); size(); root.__pinn = function () { return net; };
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);
