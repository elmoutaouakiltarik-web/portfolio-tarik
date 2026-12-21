/* Sezione Sistemi e mappa delle capacità, senza librerie.
   Ponte di Wheatstone: analisi nodale modificata (3 nodi + corrente del generatore) risolta con Gauss e pivot
   parziale a ogni modifica; i valori iniziali sono quelli del circuito di riferimento dc_wheatstone_bridge.
   Tempi del solutore: tests/baselines/baseline_latest.md di NEXUS. Accuratezza: registro del notebook. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg', reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var t = function (k) { return window.I18N ? window.I18N.t(k) : k; };
  var f = function (n, d) { return window.I18N ? window.I18N.fmt(n, d) : n.toFixed(d); };
  function css(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  function el(tag, a, p, txt) { var n = document.createElementNS(NS, tag); for (var k in a) n.setAttribute(k, a[k]); if (txt !== undefined) n.textContent = txt; if (p) p.appendChild(n); return n; }
  function h(tag, a, p, txt) { var n = document.createElement(tag); for (var k in a) n.setAttribute(k, a[k]); if (txt !== undefined) n.textContent = txt; if (p) p.appendChild(n); return n; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---- ponte --------------------------------------------------------------------------------- */
  var REF = [100, 200, 300, 400], R = REF.slice(), V = 10, shown = null, bview = { yaw: -0.5, pitch: 0.5 }, bridge = null;
  function gauss(A, b) {
    var n = b.length, M = A.map(function (r, i) { return r.concat(b[i]); });
    for (var c = 0; c < n; c++) {
      var p = c; for (var r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      var s = M[c]; M[c] = M[p]; M[p] = s;
      for (r = c + 1; r < n; r++) { var k = M[r][c] / M[c][c]; for (var j = c; j <= n; j++) M[r][j] -= k * M[c][j]; }
    }
    var x = []; for (r = n - 1; r >= 0; r--) { var q = M[r][n]; for (j = r + 1; j < n; j++) q -= M[r][j] * x[j]; x[r] = q / M[r][r]; }
    return x;
  }
  function mna() {
    var g = R.map(function (r) { return 1 / r; });
    var A = [[g[0] + g[2], -g[0], -g[2], 1], [-g[0], g[0] + g[1], 0, 0], [-g[2], 0, g[2] + g[3], 0], [1, 0, 0, 0]], b = [0, 0, 0, V];
    return { A: A, b: b, x: gauss(A, b) };
  }
  function buildBridge(host) {
    host.textContent = '';
    var grid = h('div', { 'class': 'bridge__grid' }, host), stage = h('div', { 'class': 'bridge__stage' }, grid), cv = h('canvas', { 'aria-hidden': 'true' }, stage);
    var side = h('div', { 'class': 'bridge__side' }, grid), sl = [];
    R.forEach(function (r, i) {
      var l = h('label', { 'class': 'field3d__ctl' }, side); h('span', {}, l, 'R' + (i + 1));
      var inp = h('input', { type: 'range', 'class': 'field3d__range', min: 50, max: 1000, step: 10 }, l), out = h('output', { 'class': 'field3d__out' }, l);
      inp.value = r; inp.addEventListener('input', function () { R[i] = +inp.value; go(); }); sl.push([inp, out]);
    });
    var bar = h('div', { 'class': 'lab__bar' }, side);
    h('button', { type: 'button', 'class': 'mini' }, bar, t('js.nx_bal')).addEventListener('click', function () { var r4 = R[1] * R[2] / R[0]; if (r4 > 1000 || r4 < 50) { R[2] = 300; R[0] = 300; R[3] = R[1]; } else R[3] = r4; go(); });
    h('button', { type: 'button', 'class': 'mini' }, bar, t('js.nx_reset')).addEventListener('click', function () { R = REF.slice(); go(); });
    var line = h('p', { 'class': 'lab__line', 'aria-live': 'polite' }, side), line2 = h('p', { 'class': 'lab__line' }, side);
    h('p', { 'class': 'lab__sub' }, side, t('js.nx_mat'));
    var tb = h('table', { 'class': 'mna' }, side), cur, raf = 0;

    function draw(x) {
      var w = stage.clientWidth, H = stage.clientHeight, d = Math.min(window.devicePixelRatio || 1, 2); if (!w) return;
      if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(H * d); }
      var g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, H);
      var C = { ink: css('--ink'), mut: css('--muted'), rule: css('--rule-strong'), grid: css('--grid'), a: css('--s1'), b: css('--s2'), bg: css('--surface') };
      var cy = Math.cos(bview.yaw), sy = Math.sin(bview.yaw), cp = Math.cos(bview.pitch), sp = Math.sin(bview.pitch), S = Math.min(w * 0.29, H * 0.34);
      var pr = function (p) { var X = cy * p[0] - sy * p[2], Z = sy * p[0] + cy * p[2], Y = p[1] - 0.62, y = cp * Y - sp * Z, z = sp * Y + cp * Z, k = 5.5 / (5.5 - z); return [w / 2 + X * S * k, H * 0.52 - y * S * k]; };
      var path = function (ps, c, lw, dash) { g.beginPath(); ps.forEach(function (p, i) { var q = pr(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.strokeStyle = c; g.lineWidth = lw; g.setLineDash(dash || []); g.lineJoin = 'round'; g.stroke(); g.setLineDash([]); };
      var i, y = function (v) { return v / V * 1.45; };
      for (i = -4; i <= 4; i++) { path([[i * 0.36, 0, -1.44], [i * 0.36, 0, 1.44]], C.grid, 1); path([[-1.44, 0, i * 0.36], [1.44, 0, i * 0.36]], C.grid, 1); }
      var N = { n1: [0, y(x[0]), -1.15], n2: [-1.05, y(x[1]), 0], n3: [1.05, y(x[2]), 0], g: [0, 0, 1.15] };
      ['n1', 'n2', 'n3'].forEach(function (k) { path([[N[k][0], 0, N[k][2]], N[k]], C.rule, 1, [3, 4]); });
      [['n1', 'n2', 'g'], ['n1', 'n3', 'g']].forEach(function (m) { g.beginPath(); m.concat().forEach(function (k, j) { var q = pr(N[k]); if (j) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.globalAlpha = 0.10; g.fillStyle = C.a; g.fill(); g.globalAlpha = 1; });
      g.font = '500 12px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      [['n1', 'n2', 0], ['n2', 'g', 1], ['n1', 'n3', 2], ['n3', 'g', 3]].forEach(function (e) {
        var a = N[e[0]], b = N[e[1]], at = function (u, s) { var dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz); return [a[0] + dx * u - dz / l * s, a[1] + (b[1] - a[1]) * u, a[2] + dz * u + dx / l * s]; };
        var ps = [at(0, 0), at(0.3, 0)]; for (var z = 0; z < 6; z++) ps.push(at(0.3 + (z + 0.5) / 6 * 0.4, z % 2 ? -0.075 : 0.075)); ps.push(at(0.7, 0), at(1, 0));
        path(ps, C.a, 2.2);
        var q = pr(at(0.5, (e[2] < 2 ? 1 : -1) * 0.27)); g.fillStyle = C.mut; g.fillText('R' + (e[2] + 1), q[0], q[1]);
      });
      path([N.n2, N.n3], C.b, 2.2, [6, 4]);
      [['n1', 'N1', x[0]], ['n2', 'N2', x[1]], ['n3', 'N3', x[2]], ['g', 'GND', 0]].forEach(function (k) {
        var q = pr(N[k[0]]); g.beginPath(); g.arc(q[0], q[1], 5, 0, 7); g.fillStyle = C.ink; g.fill(); g.strokeStyle = C.bg; g.lineWidth = 2; g.stroke();
        var s = k[1] + (k[0] === 'g' ? '' : '  ' + f(k[2], 2) + ' V'), left = k[0] === 'n2', right = k[0] === 'n3';
        g.font = '600 12.5px "IBM Plex Mono", monospace'; g.textAlign = left ? 'right' : right ? 'left' : 'center'; g.lineWidth = 4; g.strokeStyle = C.bg;
        var lx = clamp(q[0] + (left ? -10 : right ? 10 : 0), left ? g.measureText(s).width + 4 : 0, right ? w - g.measureText(s).width - 4 : w), ly = q[1] + (left || right ? -12 : k[0] === 'g' ? 18 : -16);
        g.strokeText(s, lx, ly); g.fillStyle = C.ink; g.fillText(s, lx, ly);
      });
    }
    function go() {
      cur = mna();
      sl.forEach(function (s, i) { s[0].value = R[i]; s[1].textContent = f(R[i], 0) + ' Ω'; });
      var dv = cur.x[1] - cur.x[2]; if (Math.abs(dv) < 5e-10) dv = 0;
      line.textContent = t('js.nx_diff') + ': ' + (dv < 0 ? '−' : '') + f(Math.abs(dv), 4) + ' V'; line.className = 'lab__line' + (dv ? '' : ' is-ok');
      line2.textContent = t('js.nx_isrc') + ': ' + f(-cur.x[3] * 1000, 2) + ' mA';
      tb.textContent = ''; var nm = ['N1', 'N2', 'N3', 'iV'];
      cur.A.forEach(function (row, i) {
        var tr = h('tr', {}, tb);
        row.forEach(function (v, j) { var one = i === 3 || j === 3; h('td', v ? {} : { 'class': 'z' }, tr, v ? (one ? '1' : (v < 0 ? '−' : '') + f(Math.abs(v * 1000), 1)) : '0'); });
        h('th', { scope: 'row' }, tr, nm[i]); h('td', { 'class': 'r' + (cur.b[i] ? '' : ' z') }, tr, cur.b[i] ? String(V) : '0');
      });
      var from = shown || cur.x.slice(), to = cur.x.slice(), t0 = performance.now(); cancelAnimationFrame(raf);
      (function step(now) { var u = reduced ? 1 : clamp((now - t0) / 260, 0, 1), e = 1 - Math.pow(1 - u, 3); shown = to.map(function (v, i) { return from[i] + (v - from[i]) * e; }); draw(shown); if (u < 1) raf = requestAnimationFrame(step); })(t0);
    }
    var dr = null;
    stage.addEventListener('pointerdown', function (e) { dr = [e.clientX, e.clientY, bview.yaw, bview.pitch]; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', function (e) { if (!dr) return; bview.yaw = dr[2] + (e.clientX - dr[0]) * 0.008; bview.pitch = clamp(dr[3] + (e.clientY - dr[1]) * 0.006, 0.05, 1.5); draw(shown); });
    ['pointerup', 'pointercancel'].forEach(function (n) { stage.addEventListener(n, function () { dr = null; }); });
    bridge = function () { if (shown) draw(shown); };
    go();
  }

  /* ---- grafici ------------------------------------------------------------------------------- */
  function frame(host, H) { host.textContent = ''; var w = Math.max(260, Math.round(host.clientWidth)); return { w: w, svg: el('svg', { width: w, height: H, viewBox: '0 0 ' + w + ' ' + H, 'aria-hidden': 'true' }, host) }; }
  var BENCH = [[50, 184.54, 1.82], [200, 10437.37, 2.42], [500, 377659.9, 5.38]];
  function ms(v) { return v >= 1000 ? f(v / 1000, v >= 1e5 ? 0 : 1) + ' s' : f(v, v < 100 ? 1 : 0) + ' ms'; }
  function drawBench(host) {
    var c = frame(host, 190), l = c.w < 480 ? 58 : 84, r = 70, x = function (v) { return l + (Math.log(v) / Math.LN10) / 6 * (c.w - l - r); };
    [0, 1, 2, 3, 4, 5, 6].forEach(function (e) { var X = x(Math.pow(10, e)); el('line', { x1: X, x2: X, y1: 6, y2: 164, 'class': 'grid' }, c.svg); if (c.w > 480 || e % 2 === 0) el('text', { x: X, y: 182, 'text-anchor': 'middle' }, c.svg, ['1 ms', '10 ms', '100 ms', '1 s', '10 s', '100 s', '1000 s'][e]); });
    BENCH.forEach(function (b, i) {
      var y = 12 + i * 52; el('text', { x: l - 10, y: y + 22, 'text-anchor': 'end', 'class': 'lbl' }, c.svg, b[0] + ' ' + t('js.nx_nodes'));
      [[b[1], 's2', 0], [b[2], 's1', 18]].forEach(function (q) { el('rect', { x: l, y: y + q[2], width: x(q[0]) - l, height: 14, rx: 2, 'class': q[1] }, c.svg); el('text', { x: x(q[0]) + 7, y: y + q[2] + 11, 'class': 'val' }, c.svg, ms(q[0])); });
    });
  }
  var VAL = [87.35, 92.35, 93.88, 95.41, 94.59, 96.73, 96.63, 96.94, 97.24, 97.55, 97.65, 97.65, 97.65, 97.96, 98.06, 97.96, 98.06, 98.06, 98.47, 98.37];
  var TRN = [55.48, 81.71, 87.84, 91.59, 92.51, 94.23, 94.23, 95.09, 95.59, 96.24, 95.13, 95.84, 96.15, 96.30, 96.53, 96.55, 96.66, 96.85, 97.14, 97.47];
  function drawAcc(host) {
    var H = 230, c = frame(host, H), l = 44, r = 14, T = 10, B = 30, x = function (i) { return l + i / 19 * (c.w - l - r); }, y = function (v) { return T + (100 - v) / 50 * (H - T - B); };
    [50, 60, 70, 80, 90, 100].forEach(function (v) { el('line', { x1: l, x2: c.w - r, y1: y(v), y2: y(v), 'class': 'grid' }, c.svg); el('text', { x: l - 8, y: y(v) + 4, 'text-anchor': 'end' }, c.svg, v + ' %'); });
    [1, 5, 10, 15, 20].forEach(function (e) { el('text', { x: x(e - 1), y: H - 8, 'text-anchor': e === 20 ? 'end' : 'middle' }, c.svg, String(e)); });
    var path = function (a) { return a.map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); }).join(''); };
    el('path', { d: path(TRN), 'class': 's2 line dash' }, c.svg); el('path', { d: path(VAL), 'class': 's1 line' }, c.svg);
    var tip = h('div', { 'class': 'tip' }, host), dot = el('circle', { r: 4.5, 'class': 's1 ring', visibility: 'hidden' }, c.svg);
    var hit = el('rect', { x: l, y: 0, width: c.w - l - r, height: H, 'class': 'hit' }, c.svg);
    hit.addEventListener('pointermove', function (e) {
      var i = clamp(Math.round((e.clientX - host.getBoundingClientRect().left - l) / (c.w - l - r) * 19), 0, 19);
      dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(VAL[i])); dot.setAttribute('visibility', 'visible');
      tip.innerHTML = t('js.vi_epoch') + ' ' + (i + 1) + '<br><i style="background:var(--s1)"></i>' + f(VAL[i], 1) + ' %<br><i style="background:var(--s2)"></i>' + f(TRN[i], 1) + ' %';
      tip.style.left = clamp(x(i), 60, c.w - 60) + 'px'; tip.style.top = (y(VAL[i]) + 100) + 'px'; tip.classList.add('on');
    });
    hit.addEventListener('pointerleave', function () { tip.classList.remove('on'); dot.setAttribute('visibility', 'hidden'); });
  }

  /* ---- mappa delle capacità ------------------------------------------------------------------- */
  function capmap() {
    var box = document.querySelector('.capmap'); if (!box) return null;
    var caps = [].slice.call(box.querySelectorAll('[data-cap]')), projs = [].slice.call(box.querySelectorAll('[data-proj]')), pin = null;
    function light(node) {
      box.classList.toggle('has-on', !!node);
      caps.concat(projs).forEach(function (n) { n.classList.toggle('on', n === node); });
      var ids = !node ? [] : node.hasAttribute('data-cap') ? node.getAttribute('data-to').split(' ') : [node.getAttribute('data-proj')];
      projs.forEach(function (q) { if (ids.indexOf(q.getAttribute('data-proj')) >= 0) q.classList.add('on'); });
      if (node && node.hasAttribute('data-proj')) caps.forEach(function (q) { if (q.getAttribute('data-to').split(' ').indexOf(ids[0]) >= 0) q.classList.add('on'); });
      document.dispatchEvent(new CustomEvent('caps', { detail: ids }));
      caps.forEach(function (c) { c.setAttribute('aria-pressed', String(c === pin)); });
    }
    caps.concat(projs).forEach(function (n) {
      n.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') light(n); });
      n.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') light(pin); });
      n.addEventListener('focus', function () { if (n.matches(':focus-visible')) light(n); });
      n.addEventListener('blur', function () { light(pin); });
    });
    caps.forEach(function (c) { c.addEventListener('click', function () { pin = pin === c ? null : c; light(pin || c); if (!pin) light(null); }); });
    pin = caps[0]; return function () { light(pin); };
  }

  function chrome() {
    document.querySelectorAll('details[data-draw]').forEach(function (d) { d.addEventListener('toggle', function () { var f = window[d.getAttribute('data-draw')]; if (d.open && f) f(); }); });
    var b = document.querySelector('.burger'), n = document.getElementById('menu'); if (!b || !n) return;
    var set = function (o) { b.setAttribute('aria-expanded', String(o)); n.classList.toggle('is-open', o); };
    b.addEventListener('click', function () { set(b.getAttribute('aria-expanded') !== 'true'); }); n.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && n.classList.contains('is-open')) { set(false); b.focus(); } });
    /* voce del menu della sezione che si sta leggendo */
    var L = {}; n.querySelectorAll('a').forEach(function (a) { L[a.getAttribute('href').slice(1)] = a; });
    if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) Object.keys(L).forEach(function (k) { if (k === e.target.id) L[k].setAttribute('aria-current', 'true'); else L[k].removeAttribute('aria-current'); }); }); }, { rootMargin: '-45% 0px -50% 0px' }); Object.keys(L).forEach(function (k) { var x = document.getElementById(k); if (x) io.observe(x); }); }
  }

  function start() {
    chrome();
    var lines = capmap();
    var MOUNT = { 'nx-bridge': buildBridge, 'nx-bench': drawBench, 'vi-acc': drawAcc };
    var all = function () { Object.keys(MOUNT).forEach(function (id) { var n = document.getElementById(id); if (n) MOUNT[id](n); }); if (lines) lines(); };
    all(); document.addEventListener('langchange', all);
    window.addEventListener('themechange', function () { if (bridge) bridge(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (lines) lines(); });
    var W = window.innerWidth, tm = 0;
    window.addEventListener('resize', function () { if (window.innerWidth === W) return; W = window.innerWidth; clearTimeout(tm); tm = setTimeout(all, 140); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
