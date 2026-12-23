/* Banchi di prova: mappe di rendimento della suite motori, scelta del microcontrollore e gemello digitale di
   MeCAI-Forge, programma AS del robot. Le mappe (assets/data/motor-maps.json) e le classifiche (MCU) escono dai
   due programmi; twin() è il porting di mecai_forge/twin.py, confrontato in tools/check-twin.js. */
(function (root) {
  'use strict';
  /* PMSM da 1 kW, 8 poli: stesse equazioni, stessi parametri e stesso passo (100 us) del gemello in Python */
  function twin(kp, kiw, T) {
    var dt = 1e-4, n = Math.round(T / dt), Ld = 8e-3, Lq = 12e-3, Rs = 0.6, psi = 60e-3 * 60 / (2 * Math.PI), J = 5e-4, B = 1e-4, P = 4, ki = 220, kpw = 0.005, w = 0, d = 0, q = 0, sd = 0, sq = 0, sw = 0, rpm = new Float64Array(n), iq = new Float64Array(n);
    for (var k = 0; k < n; k++) {
      var t = k * dt, tl = t < 0.15 ? 0 : 0.5, ew = 1500 * Math.min(1, t / 0.05) * 2 * Math.PI / 60 - w; sw = Math.max(-10, Math.min(10, sw + ew * dt)); var r = Math.max(-6, Math.min(6, kpw * ew + kiw * sw)), ed = -d, eq = r - q; sd += ed * dt; sq += eq * dt;
      var vd = Rs * d - w * P * Lq * q + kp * ed + ki * sd, vq = Rs * q + w * P * (Ld * d + psi) + kp * eq + ki * sq, dd = (vd - Rs * d + w * P * Lq * q) / Ld * dt, dq = (vq - Rs * q - w * P * Ld * d - w * P * psi) / Lq * dt; d += dd; q += dq;
      w += (1.5 * P * psi * q - tl - B * w) / J * dt; rpm[k] = w * 60 / (2 * Math.PI); iq[k] = q;
    }
    return { rpm: rpm, iq: iq, dt: dt };
  }
  function grid(m) { var b = root.atob ? root.atob(m.eff) : Buffer.from(m.eff, 'base64').toString('binary'), g = new Float64Array(b.length); for (var i = 0; i < b.length; i++) { var c = b.charCodeAt(i); g[i] = c ? 50 + (c - 1) / 254 * 50 : NaN; } return g; }
  function at(m, x, y) {   /* x: indice di velocità, y: indice di coppia; media pesata dei quattro nodi validi */
    var i = Math.min(m.ns - 2, Math.floor(x)), j = Math.min(m.nt - 2, Math.floor(y)), s = 0, w = 0; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (o) { var v = m.g[(j + o[1]) * m.ns + i + o[0]], k = Math.max(0, (o[0] ? x - i : 1 - x + i) * (o[1] ? y - j : 1 - y + j)); if (!isNaN(v)) { s += v * k; w += k; } }); return w > 1e-6 ? s / w : NaN;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { twin: twin, grid: grid, at: at }; return; }
  root.MMAP = { grid: grid, at: at };

  var doc = document, t = function (k) { return root.I18N ? root.I18N.t(k) : k; }, f = function (n, d) { return root.I18N ? root.I18N.fmt(n, d) : n.toFixed(d); };
  function el(tag, at, par, tx) { var e = doc.createElementNS('http://www.w3.org/2000/svg', tag); for (var k in at) e.setAttribute(k, at[k]); if (tx !== undefined) e.textContent = tx; if (par) par.appendChild(e); return e; }
  function h(tag, cls, par, tx) { var e = doc.createElement(tag); if (cls) e.className = cls; if (tx !== undefined) e.textContent = tx; if (par) par.appendChild(e); return e; }
  function nums(box, list) { box.textContent = ''; list.forEach(function (q) { var p = h('p', '', box, q[0]); h('b', '', p, q[1]); }); }
  function pub(k, v) { (root.__labS = root.__labS || {})[k] = v; doc.dispatchEvent(new CustomEvent('lab3d', { detail: k })); }
  function press(all, b) { all.forEach(function (q) { q.setAttribute('aria-pressed', String(q === b)); }); }
  function later(node, fn) { if (!('IntersectionObserver' in root)) return fn(); new IntersectionObserver(function (e, io) { if (e[0].isIntersecting) { io.disconnect(); fn(); } }, { rootMargin: '900px' }).observe(node); }

  function maps() {
    var ui = doc.getElementById('map-ui'); if (!ui || !root.fetch) return; var D = null, sel = 'esae', bt = [].slice.call(doc.querySelectorAll('[data-map]')), inp = [].slice.call(ui.querySelectorAll('input')), out = ui.querySelectorAll('output'), num = ui.querySelector('.b6__num');
    function draw() {
      if (!D) return; var m = D[sel], x = 1 + inp[0].value / 100 * (m.top - 1), n = m.n0 + (m.n1 - m.n0) * x / (m.ns - 1), i = Math.min(m.ns - 2, Math.floor(x)), lim = m.env[i] + (m.env[i + 1] - m.env[i]) * (x - i), T = lim * inp[1].value / 100, y = T / m.t1 * (m.nt - 1), e = at(m, x, y), P = T * n * Math.PI / 30;
      out[0].textContent = f(Math.round(n / 10) * 10, 0) + ' ' + t('js.m_rpm'); out[1].textContent = f(T, 1) + ' Nm';
      nums(num, [[t('js.m_eta'), isNaN(e) ? '–' : f(e, 1) + '%'], [t('js.m_pow'), f(P / 1000, 1) + ' kW'], [t('js.m_loss'), isNaN(e) ? '–' : f(P * (100 / e - 1), 0) + ' W'], [t('js.m_best'), f(m.peak[0], 1) + '%']]); pub('effmap', { m: m, x: x, y: y, e: isNaN(e) ? 60 : e, id: sel });
    }
    bt.forEach(function (b) { b.addEventListener('click', function () { sel = b.getAttribute('data-map'); press(bt, b); draw(); }); }); inp.forEach(function (i) { i.addEventListener('input', draw); }); doc.addEventListener('langchange', draw);
    later(ui, function () { fetch((window.ROOT || '') + 'assets/data/motor-maps.json?v=20270105a').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) { for (var k in d) { d[k].g = grid(d[k]); d[k].top = d[k].env.filter(function (v) { return v > 0.05 * d[k].t1; }).length - 1; } D = d; draw(); }).catch(function () { ui.closest('figure').hidden = true; }); });
  }

  /* uscite di `mecai analyze` e `mecai select --top 5` sui tre esempi del progetto (22/12/2026) */
  var MCU = [{"yaml": "motor:\n  topology: PMSM\n  rated_power_kw: 1.0\n  rated_speed_rpm: 3000\ncontrol:\n  algorithm: FOC\n  foc_rate_khz: 20.0\nai:\n  task: Predictive_Maintenance\n  inference_rate_hz: 10.0\nsafety:\n  sil_target: SIL-3\nhardware:\n  mcu_hint: TI_AM13E23019", "b": {"mcu": "TI AM13E23019", "cpu": 9.5, "ai": 0.013, "per": 100.0, "ok": true}, "r": [["TI AM13E23019", 0.96, true], ["TI MSPM0G5187", 0.661, true], ["NXP IMX RT700", 0.636, true], ["Renesas RA8T1", 0.623, true], ["Infineon PSOC C3", 0.605, true]]}, {"yaml": "motor:\n  topology: BLDC\n  rated_power_kw: 0.5\n  rated_speed_rpm: 6000\ncontrol:\n  algorithm: FOC\n  foc_rate_khz: 25.0\nai:\n  task: MTPA_Optimization\n  inference_rate_hz: 50.0\nsafety:\n  sil_target: SIL-2\nhardware:\n  mcu_hint: STM32G474RE", "b": {"mcu": "STM32G474RE", "cpu": 16.2, "ai": 47.059, "per": 20.0, "ok": false}, "r": [["NXP IMX RT700", 0.598, true], ["TI AM13E23019", 0.595, true], ["TI MSPM0G5187", 0.533, true], ["Renesas RA8T1", 0.759, false], ["STM32H735", 0.531, false]]}, {"yaml": "motor:\n  topology: Stepper\n  rated_power_kw: 0.05\n  rated_speed_rpm: 600\ncontrol:\n  algorithm: Microstep\n  foc_rate_khz: 8.0\nai:\n  task: Anomaly_Detection\n  inference_rate_hz: 5.0\nsafety:\n  sil_target: None\nhardware:\n  mcu_hint: ESP32_S3", "b": {"mcu": "ESP32 S3", "cpu": 3.3, "ai": 50.0, "per": 200.0, "ok": true}, "r": [["STM32G474RE", 0.846, true], ["ESP32 S3", 0.797, true], ["STM32H735", 0.597, true], ["TI AM13E23019", 0.593, true], ["NXP IMX RT700", 0.591, true]]}];
  function forge() {
    var ui = doc.getElementById('forge-ui'); if (!ui) return; var bt = [].slice.call(ui.querySelectorAll('[data-spec]')), pre = ui.querySelector('pre'), ver = ui.querySelector('.forge__v'), rk = ui.querySelector('.forge__r'), sel = 1;
    function draw() {
      var m = MCU[sel], b = m.b; pre.textContent = m.yaml; ver.className = 'forge__v' + (b.ok ? '' : ' is-no'); ver.textContent = ''; h('b', '', ver, t(b.ok ? 'js.f_ok' : 'js.f_no')); h('span', '', ver, t(b.ok ? 'js.f_okt' : 'js.f_not').replace('{m}', b.mcu).replace('{c}', f(b.cpu, 1)).replace('{a}', f(b.ai, b.ai < 1 ? 3 : 0)).replace('{p}', f(b.per, 0)));
      rk.textContent = ''; m.r.forEach(function (r) { var li = h('li', r[2] ? '' : 'is-no', rk); li.style.setProperty('--v', r[1]); h('span', '', li, r[0]); h('b', '', li, r[2] ? f(r[1], 2) : t('js.f_out')); h('i', '', li); });
    }
    bt.forEach(function (b, i) { b.addEventListener('click', function () { sel = i; press(bt, b); draw(); }); }); doc.addEventListener('langchange', draw); draw();
  }
  function tune() {
    var ui = doc.getElementById('twin-ui'); if (!ui) return; var inp = [].slice.call(ui.querySelectorAll('input')), out = ui.querySelectorAll('output'), num = ui.querySelector('.b6__num'), plot = ui.querySelector('.b6__plot');
    function draw() {
      var kp = +inp[0].value, kw = +inp[1].value, o = twin(kp, kw, 1), n = o.rpm.length, a = 1e9, b = -1e9, i, set = 0; out[0].textContent = f(kp, 1); out[1].textContent = f(kw, 2);
      for (i = Math.floor(n * 0.8); i < n; i++) { a = Math.min(a, o.rpm[i]); b = Math.max(b, o.rpm[i]); } var pk = 0; for (i = 0; i < n; i++) { pk = Math.max(pk, o.rpm[i]); if (Math.abs(o.rpm[i] - 1500) > 30) set = i * o.dt; } var ok = b - a < 30 && set < 0.8, no = b - a > 300;
      nums(num, [[t('js.t_state'), t(ok ? 'js.t_ok' : no ? 'js.t_no' : 'js.t_slow')], [t('js.t_peak'), no ? '–' : f(Math.max(0, pk / 15 - 100), 0) + '%'], [t('js.t_set'), ok ? f(set * 1000, 0) + ' ms' : '–']]); num.className = 'b6__num' + (ok ? ' is-ok' : no ? ' is-no' : '');
      plot.textContent = ''; var W = 440, H = 240, L = 46, B = 28, X = function (s) { return L + s * (W - L - 14); }, Y = function (v) { return H - B - Math.max(-60, Math.min(3060, v)) / 3000 * (H - B - 20); }, s = el('svg', { viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' }, plot), d = '';
      [0, 1500, 3000].forEach(function (v) { el('line', { x1: L, x2: W - 14, y1: Y(v), y2: Y(v), stroke: v === 1500 ? 'var(--s3)' : 'var(--grid)', 'stroke-dasharray': v === 1500 ? '5 4' : '' }, s); el('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, s, f(v, 0)); }); [0, 0.5, 1].forEach(function (v) { el('text', { x: X(v), y: H - 8, 'text-anchor': v === 1 ? 'end' : 'middle' }, s, f(v, v === 0.5 ? 1 : 0) + ' s'); });
      el('line', { x1: X(0.15), x2: X(0.15), y1: 20, y2: H - B, stroke: 'var(--rule-strong)' }, s); el('text', { x: X(0.15) + 5, y: H - B - 8 }, s, t('js.t_load')); el('text', { x: W - 14, y: 12, 'text-anchor': 'end' }, s, t('js.t_ax'));
      for (i = 0; i < n; i += 10) d += (i ? 'L' : 'M') + X(i / n).toFixed(1) + ' ' + Y(o.rpm[i]).toFixed(1); el('path', { d: d, fill: 'none', stroke: no ? 'var(--s2)' : 'var(--s1)', 'stroke-width': 2.4, 'stroke-linejoin': 'round' }, s);
    }
    inp.forEach(function (i) { i.addEventListener('input', draw); }); ui.querySelectorAll('[data-tune]').forEach(function (b) { b.addEventListener('click', function () { var v = b.getAttribute('data-tune').split(','); inp[0].value = v[0]; inp[1].value = v[1]; draw(); }); }); doc.addEventListener('langchange', draw); draw();
  }

  /* il robot 3D annuncia la riga in esecuzione; un clic su una riga porta lì il braccio */
  function robot() {
    var ls = [].slice.call(doc.querySelectorAll('#as-code [data-at]')); if (!ls.length) return;
    doc.addEventListener('asline', function (e) { ls.forEach(function (l) { l.classList.toggle('is-on', +l.getAttribute('data-i') === e.detail); }); });
    ls.forEach(function (l) { l.addEventListener('click', function () { var S = root.__labS = root.__labS || {}; S.asOff = ((+l.getAttribute('data-at') + 0.02 - (S.asT || 0)) % 8 + 8) % 8 + 8; doc.dispatchEvent(new CustomEvent('lab3d', { detail: 'robot' })); }); });
  }
  function roles() { var b = [].slice.call(doc.querySelectorAll('[data-role]')), p = [].slice.call(doc.querySelectorAll('.role')); b.forEach(function (x, i) { x.addEventListener('click', function () { press(b, x); p.forEach(function (q, j) { q.hidden = i !== j; }); }); }); [].forEach.call(doc.querySelectorAll('[data-goto]'), function (a) { a.addEventListener('click', function () { b[+a.getAttribute('data-goto')].click(); }); }); }
  function start() { maps(); forge(); tune(); robot(); roles(); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
