/* Laboratorio: cinque demo interattive, senza librerie.
   A: catena di hash (SHA-256 vero via WebCrypto). B: fusione RRF. C: equazione del calore in Fourier.
   D: calcolatore di costo del routing. E: inventario dei 31 moduli di CFDML.
   Tutto si ricostruisce al cambio di lingua e alla larghezza reale del contenitore. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';

  var t = function (k) { return window.I18N ? window.I18N.t(k) : k; };
  var f = function (n, d) { return window.I18N ? window.I18N.fmt(n, d) : n.toFixed(d); };
  var usd = function (n) {
    var lang = window.I18N ? window.I18N.lang() : 'it';
    var s = f(n, n >= 1000 ? 0 : 2);
    return lang === 'en' ? '$' + s : s + ' $';
  };

  function el(tag, attrs, parent, text) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) n.setAttribute(k, attrs[k]);
    if (text !== undefined) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function h(tag, attrs, parent, text) {
    var n = document.createElement(tag);
    for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) {
      if (k === 'class') n.className = attrs[k]; else n.setAttribute(k, attrs[k]);
    }
    if (text !== undefined) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function frame(host, hgt) {
    host.textContent = '';
    var w = Math.max(260, Math.round(host.clientWidth));
    var svg = el('svg', { width: w, height: hgt, viewBox: '0 0 ' + w + ' ' + hgt, 'aria-hidden': 'true', focusable: 'false' }, host);
    var tip = h('div', { class: 'tip' }, host);
    return { svg: svg, w: w, h: hgt, tip: tip };
  }
  function showTip(c, x, y, html) {
    c.tip.innerHTML = html;
    c.tip.style.left = Math.min(Math.max(x, 70), c.w - 70) + 'px';
    c.tip.style.top = y + 'px';
    c.tip.classList.add('on');
  }
  function hideTip(c) { c.tip.classList.remove('on'); }
  function dot(cls) { return '<i style="background:var(--' + cls + ')"></i>'; }
  function hover(node, c, on) {
    node.addEventListener('mouseenter', on);
    node.addEventListener('mouseleave', function () { hideTip(c); });
    node.addEventListener('touchstart', on, { passive: true });
    node.addEventListener('touchend', function () { hideTip(c); });
  }
  /* cursore a scorrimento con etichetta e valore (riusa gli stili .field3d__ctl) */
  function slider(parent, label, min, max, step, value, fmtOut, onInput) {
    var box = h('label', { class: 'field3d__ctl' }, parent);
    h('span', {}, box, label);
    var inp = h('input', { type: 'range', class: 'field3d__range', min: min, max: max, step: step }, box);
    inp.value = value;
    var out = h('output', { class: 'field3d__out' }, box);
    var sync = function () { out.textContent = fmtOut(parseFloat(inp.value)); };
    inp.addEventListener('input', function () { sync(); onInput(parseFloat(inp.value)); });
    sync();
    return inp;
  }
  function seg(parent, items, current, onPick) {
    var box = h('div', { class: 'seg', role: 'group' }, parent), btns = [];
    items.forEach(function (it) {
      var b = h('button', { type: 'button', 'aria-pressed': String(it.id === current) }, box, it.label);
      b.addEventListener('click', function () {
        btns.forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true');
        onPick(it.id);
      });
      btns.push(b);
    });
    return box;
  }

  /* ============================================================================================
     A. Catena di hash. Riga: id;kWh. hash = SHA256(prev TAB contenuto). Genesi: 64 zeri.
     Versione semplificata del journal di charger_monitor (niente HMAC, niente marca RFC 3161).
     ============================================================================================ */
  var ZERO = new Array(65).join('0');
  var HC_IDS = ['S-0412', 'S-0413', 'S-0414', 'S-0415', 'S-0416', 'S-0417'];
  var HC_KWH = [18.4, 42.1, 7.9, 31.6, 25.0, 12.3];
  var hc = { rows: [], anchor: '', ready: false, seq: 0, ui: null, first: -1 };

  function sha(s) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    });
  }
  function hcContent(r) { return r.id + ';' + r.kwh.toFixed(1); }
  function short(s) { return s.slice(0, 10) + '…'; }

  function hcReset() {
    hc.ready = false;
    hc.rows = HC_IDS.map(function (id, i) { return { id: id, kwh: HC_KWH[i], prev: ZERO, hash: ZERO }; });
    return hc.rows.reduce(function (p, r) {
      return p.then(function (prevHash) {
        r.prev = prevHash;
        return sha(r.prev + '\t' + hcContent(r)).then(function (x) { r.hash = x; return x; });
      });
    }, Promise.resolve(ZERO)).then(function (head) { hc.anchor = head; hc.ready = true; });
  }

  function hcVerify() {
    var rows = hc.rows;
    return Promise.all(rows.map(function (r) { return sha(r.prev + '\t' + hcContent(r)); })).then(function (calc) {
      var st = rows.map(function (r, i) {
        var link = i === 0 ? r.prev === ZERO : r.prev === rows[i - 1].hash;
        if (calc[i] !== r.hash) return 'hash';
        return link ? 'ok' : 'link';
      });
      var first = -1;
      for (var i = 0; i < st.length; i++) if (st[i] !== 'ok') { first = i; break; }
      return { st: st, first: first };
    });
  }

  function hcRewrite(from, to) {
    var rows = hc.rows;
    var p = Promise.resolve();
    for (var i = from; i <= to; i++) (function (i) {
      p = p.then(function () {
        var r = rows[i];
        r.prev = i === 0 ? ZERO : rows[i - 1].hash;
        return sha(r.prev + '\t' + hcContent(r)).then(function (x) { r.hash = x; });
      });
    })(i);
    return p.then(hcUpdate);
  }

  function hcUpdate() {
    var ui = hc.ui;
    if (!ui) return;
    var seq = ++hc.seq;
    hcVerify().then(function (v) {
      if (seq !== hc.seq || ui !== hc.ui) return;
      hc.first = v.first;
      hc.rows.forEach(function (r, i) {
        var c = ui.cells[i], s = v.st[i], ok = s === 'ok';
        c.prev.textContent = short(r.prev); c.prev.title = r.prev;
        c.hash.textContent = short(r.hash); c.hash.title = r.hash;
        c.row.classList.toggle('is-bad', !ok);
        c.st.textContent = (ok ? '✓ ' : '✕ ') + t(ok ? 'js.lab_hc_s_ok' : s === 'hash' ? 'js.lab_hc_s_hash' : 'js.lab_hc_s_link');
      });
      var intact = v.first < 0;
      ui.sum.textContent = intact ? t('js.lab_hc_sum_ok') : t('js.lab_hc_sum_bad') + (v.first + 1);
      ui.sum.className = 'lab__line ' + (intact ? 'is-ok' : 'is-bad');
      ui.fix1.disabled = ui.fixAll.disabled = intact;
      var head = hc.rows[hc.rows.length - 1].hash, same = head === hc.anchor;
      ui.anc.textContent = t('js.lab_hc_anchor') + ' ' + short(hc.anchor) + '. ' + t(same ? 'js.lab_hc_anc_ok' : 'js.lab_hc_anc_bad');
      ui.anc.className = 'lab__line ' + (same ? 'is-ok' : 'is-bad');
    });
  }

  function hcBuild(host) {
    host.textContent = '';
    hc.ui = null;
    if (!(window.crypto && window.crypto.subtle && window.TextEncoder && window.Promise)) {
      h('p', { class: 'callout' }, host, t('js.lab_nocrypto'));
      return;
    }
    var ui = { cells: [] };
    var list = h('div', { class: 'lab__rows' }, host);
    HC_IDS.forEach(function (id, i) {
      var row = h('div', { class: 'lab__row' }, list), c = { row: row };
      h('span', { class: 'lab__n' }, row, String(i + 1));
      h('span', { class: 'lab__id' }, row, id);
      var kw = h('label', { class: 'lab__kw' }, row);
      c.input = h('input', { type: 'number', min: '0', max: '999', step: '0.1', class: 'lab__in', 'aria-label': id + ' ' + t('js.lab_hc_kwh') }, kw);
      c.input.value = hc.rows[i] ? hc.rows[i].kwh.toFixed(1) : HC_KWH[i].toFixed(1);
      h('span', {}, kw, t('js.lab_hc_kwh'));
      c.input.addEventListener('input', function () {
        var v = parseFloat(c.input.value);
        hc.rows[i].kwh = isNaN(v) ? 0 : Math.max(0, Math.min(999, v));
        hcUpdate();
      });
      var p = h('span', { class: 'lab__hs' }, row); h('i', { class: 'lab__k' }, p, t('js.lab_hc_prev')); c.prev = h('code', {}, p, '…');
      var q = h('span', { class: 'lab__hs' }, row); h('i', { class: 'lab__k' }, q, t('js.lab_hc_hash')); c.hash = h('code', {}, q, '…');
      c.st = h('span', { class: 'lab__st' }, row, '…');
      ui.cells.push(c);
    });
    var bar = h('div', { class: 'lab__bar' }, host);
    ui.fix1 = h('button', { type: 'button', class: 'mini' }, bar, t('js.lab_hc_fix1'));
    ui.fixAll = h('button', { type: 'button', class: 'mini' }, bar, t('js.lab_hc_fixall'));
    var rs = h('button', { type: 'button', class: 'mini' }, bar, t('js.lab_hc_reset'));
    ui.sum = h('p', { class: 'lab__line', 'aria-live': 'polite' }, host);
    ui.anc = h('p', { class: 'lab__line' }, host);
    ui.fix1.addEventListener('click', function () { if (hc.first >= 0) hcRewrite(hc.first, hc.first); });
    ui.fixAll.addEventListener('click', function () { if (hc.first >= 0) hcRewrite(hc.first, hc.rows.length - 1); });
    rs.addEventListener('click', function () {
      hcReset().then(function () {
        ui.cells.forEach(function (c, i) { c.input.value = hc.rows[i].kwh.toFixed(1); });
        hcUpdate();
      });
    });
    hc.ui = ui;
    if (hc.ready) hcUpdate();
    else hcReset().then(function () { ui.cells.forEach(function (c, i) { c.input.value = hc.rows[i].kwh.toFixed(1); }); hcUpdate(); });
  }

  /* ============================================================================================
     B. Reciprocal Rank Fusion: score = somma 1/(k + posizione), posizione da 1 (Cormack et al. 2009)
     ============================================================================================ */
  var RRF = { vec: ['C', 'A', 'B', 'D', 'E', 'F'], bm: ['D', 'G', 'A', 'E', 'B', 'H'] };
  var rrf = { k: 60 };

  function rrfFuse(k) {
    var all = {}, order = [];
    [['v', RRF.vec], ['b', RRF.bm]].forEach(function (L) {
      L[1].forEach(function (d, i) {
        if (!all[d]) { all[d] = { d: d, v: 0, b: 0, sv: 0, sb: 0 }; order.push(d); }
        all[d][L[0]] = i + 1;
        all[d]['s' + L[0]] = 1 / (k + i + 1);
      });
    });
    return order.map(function (d) { var r = all[d]; r.total = r.sv + r.sb; return r; })
      .sort(function (a, b) { return b.total - a.total; });
  }

  function rrfDraw(host) {
    var rows = rrfFuse(rrf.k).slice(0, 6), rowH = 38;
    var c = frame(host, rows.length * rowH + 6);
    var narrow = c.w < 440, m = { l: narrow ? 86 : 104, r: narrow ? 56 : 64 };
    var iw = c.w - m.l - m.r, max = rows[0].total, g = c.svg;
    rows.forEach(function (r, i) {
      var y = 4 + i * rowH, by = y + 8, bh = 16;
      var w1 = r.sv / max * iw, w2 = r.sb / max * iw;
      el('text', { x: 0, y: y + 14, class: 'lbl' }, g, 'doc-' + r.d);
      el('text', { x: 0, y: y + 28, class: 't-body' }, g, 'v' + (r.v || '–') + ' · b' + (r.b || '–'));
      var hit = el('rect', { x: 0, y: y, width: c.w, height: rowH - 4, class: 'hit' }, g);
      var mk = el('g', { class: 'mark' }, g);
      if (w1 > 0) el('rect', { x: m.l, y: by, width: Math.max(2, w1), height: bh, class: 's1' }, mk);
      if (w2 > 0) el('rect', { x: m.l + w1, y: by, width: Math.max(2, w2), height: bh, class: 's2' }, mk);
      el('text', { x: m.l + w1 + w2 + 6, y: by + 12, class: 'val' }, g, f(r.total, 4));
      hover(hit, c, function () {
        mk.classList.add('on');
        showTip(c, m.l + (w1 + w2) / 2, by - 2,
          dot('s1') + t('js.lab_rrf_vec') + ' ' + f(r.sv, 4) + '<br>' + dot('s2') + t('js.lab_rrf_bm') + ' ' + f(r.sb, 4));
      });
    });
  }

  function rrfBuild(host) {
    host.textContent = '';
    [['js.lab_rrf_vec', RRF.vec, 's1'], ['js.lab_rrf_bm', RRF.bm, 's2']].forEach(function (L) {
      var line = h('div', { class: 'lab__list' }, host);
      h('b', {}, line, t(L[0]));
      var ol = h('ol', {}, line);
      L[1].forEach(function (d) { h('li', { class: 'lab__chip lab__chip--' + L[2] }, ol, 'doc-' + d); });
    });
    var ctl = h('div', { class: 'lab__ctls' }, host);
    h('p', { class: 'lab__sub' }, host, t('js.lab_rrf_res'));
    var chart = h('div', { class: 'plot', role: 'img' }, host);
    slider(ctl, t('js.lab_rrf_k'), 1, 120, 1, rrf.k, function (v) { return String(v); }, function (v) { rrf.k = v; rrfDraw(chart); });
    rrfDraw(chart);
  }

  /* ============================================================================================
     C. Equazione del calore periodica: û_k(t) = exp(-ν (2πk)² t) û_k(0). Tre modi sin(2πkx).
     ============================================================================================ */
  var HEAT = { a: [1.0, 0.5, 0.35], K: [1, 2, 3] };
  var heat = { t: 0.15, nu: 0.01, n: 64 };

  function heatU(x, tt) {
    var s = 0;
    HEAT.K.forEach(function (k, i) {
      var w = 2 * Math.PI * k;
      s += HEAT.a[i] * Math.exp(-heat.nu * w * w * tt) * Math.sin(w * x);
    });
    return s;
  }

  function heatDraw(host, modes) {
    var c = frame(host, c0h(host));
    var m = { l: 34, r: 10, t: 10, b: 26 };
    var iw = c.w - m.l - m.r, ih = c.h - m.t - m.b, ymax = 1.9, g = c.svg;
    var sx = function (x) { return m.l + x * iw; };
    var sy = function (y) { return m.t + (ymax - y) / (2 * ymax) * ih; };
    [-1, 0, 1].forEach(function (v) {
      el('line', { x1: m.l, x2: c.w - m.r, y1: sy(v), y2: sy(v), class: v === 0 ? 'axis' : 'grid' }, g);
      el('text', { x: m.l - 6, y: sy(v) + 4, 'text-anchor': 'end' }, g, f(v, 0));
    });
    [0, 0.5, 1].forEach(function (v) {
      el('text', { x: sx(v), y: c.h - 8, 'text-anchor': v === 0 ? 'start' : v === 1 ? 'end' : 'middle' }, g, (v === 1 ? 'x = ' : '') + f(v, 1));
    });
    var path = function (tt) {
      var d = '';
      for (var i = 0; i <= 200; i++) { var x = i / 200; d += (i ? 'L' : 'M') + sx(x).toFixed(1) + ' ' + sy(heatU(x, tt)).toFixed(1); }
      return d;
    };
    el('path', { d: path(0), class: 'line dash s2' }, g);
    el('path', { d: path(heat.t), class: 'line s1' }, g);
    var r = heat.n === 64 ? 3 : heat.n === 128 ? 2.2 : 1.6;
    for (var j = 0; j < heat.n; j++) {
      var x = j / heat.n;
      el('circle', { cx: sx(x), cy: sy(heatU(x, heat.t)), r: r, class: 's1' }, g);
    }
    heatModes(modes);
  }
  function c0h(host) { return host.clientWidth < 420 ? 200 : 240; }

  function heatModes(host) {
    var rowH = 26, c = frame(host, HEAT.K.length * rowH + 6);
    var m = { l: 56, r: 56 }, iw = c.w - m.l - m.r, g = c.svg, cls = ['s1', 's2', 's3'];
    HEAT.K.forEach(function (k, i) {
      var w = 2 * Math.PI * k, frac = Math.exp(-heat.nu * w * w * heat.t), y = 4 + i * rowH;
      el('text', { x: 0, y: y + 15, class: 'lbl' }, g, t('js.lab_heat_mode') + ' ' + k);
      el('line', { x1: m.l, x2: m.l + iw, y1: y + 10, y2: y + 10, class: 'grid' }, g);
      var bar = el('rect', { x: m.l, y: y + 3, width: Math.max(2, frac * iw), height: 14, class: cls[i] + ' mark' }, g);
      el('text', { x: m.l + Math.max(2, frac * iw) + 6, y: y + 15, class: 'val' }, g, f(frac * 100, frac < 0.1 ? 1 : 0) + ' %');
      var hit = el('rect', { x: 0, y: y, width: c.w, height: rowH, class: 'hit' }, g);
      hover(hit, c, function () {
        bar.classList.add('on');
        showTip(c, m.l + frac * iw, y, t('js.lab_heat_mode') + ' ' + k + '<br>exp(−ν(2π' + k + ')²t) = ' + f(frac, 4));
      });
    });
  }

  function heatBuild(host) {
    host.textContent = '';
    var ctl = h('div', { class: 'lab__ctls' }, host);
    var curve = h('div', { class: 'plot', role: 'img' }, host);
    h('p', { class: 'lab__sub' }, host, t('js.lab_heat_modes'));
    var modes = h('div', { class: 'plot', role: 'img' }, host);
    var redraw = function () { heatDraw(curve, modes); };
    slider(ctl, t('js.lab_heat_t'), 0, 1, 0.01, heat.t, function (v) { return f(v, 2); }, function (v) { heat.t = v; redraw(); });
    slider(ctl, t('js.lab_heat_nu'), 0.002, 0.03, 0.001, heat.nu, function (v) { return f(v, 3); }, function (v) { heat.nu = v; redraw(); });
    var sg = h('div', { class: 'lab__seg' }, ctl);
    h('span', {}, sg, t('js.lab_heat_n'));
    seg(sg, [64, 128, 256].map(function (n) { return { id: n, label: String(n) }; }), heat.n, function (n) { heat.n = n; redraw(); });
    redraw();
  }

  /* ============================================================================================
     D. Costo del routing: numeri di benchmarks/results.json (seed 42, 1000 richieste, provider simulati)
     ============================================================================================ */
  var FIN = [
    { key: 'priority', cost: 21.469483, att: 1005, w: 5 },
    { key: 'latency_optimized', cost: 2.507315, att: 1126, w: 126 },
    { key: 'cost_optimized', cost: 0.711629, att: 1149, w: 149 }
  ];
  var fin = { s: 5 };
  function finN() { return Number(Math.pow(10, fin.s).toPrecision(2)); }

  function finBuild(host) {
    host.textContent = '';
    var ctl = h('div', { class: 'lab__ctls' }, host);
    var out = h('div', { class: 'lab__fin' }, host), rows = [];
    FIN.forEach(function (d) {
      var r = h('div', { class: 'lab__frow' }, out);
      var top = h('div', { class: 'lab__ftop' }, r);
      h('code', {}, top, d.key);
      var val = h('b', {}, top);
      var track = h('div', { class: 'lab__track' }, r);
      var fill = h('i', {}, track);
      fill.style.background = d.key === 'priority' ? 'var(--s2)' : d.key === 'cost_optimized' ? 'var(--s3)' : 'var(--s1)';
      var meta = h('p', { class: 'lab__meta' }, r);
      rows.push({ d: d, val: val, fill: fill, meta: meta });
    });
    var upd = function () {
      var n = finN(), base = FIN[0].cost;
      rows.forEach(function (r) {
        var spend = n / 1000 * r.d.cost;
        r.val.textContent = usd(spend);
        r.fill.style.width = Math.max(0.6, r.d.cost / base * 100) + '%';
        var txt = f(r.d.att, 0) + ' ' + t('js.lab_fin_att') + ' · ' + f(r.d.w, 0) + ' ' + t('js.lab_fin_wasted');
        if (r.d !== FIN[0]) txt = t('js.lab_fin_save') + ' ' + f((1 - r.d.cost / base) * 100, 1) + ' % · ' + txt;
        r.meta.textContent = txt;
      });
    };
    slider(ctl, t('js.lab_fin_n'), 3, 7, 0.05, fin.s, function () { return f(finN(), 0); }, function (v) { fin.s = v; upd(); });
    upd();
  }

  /* ============================================================================================
     E. Inventario CFDML: 31 moduli solver (lettura del codice). r = nucleo reale, l = limite.
     ============================================================================================ */
  var FAM = [
    { k: 'js.fam_fluid', m: [
      { id: 'multiphase', r: 1, d: 'js.m_multiphase' },
      { id: 'multiphase_3d', r: 1, d: 'js.m_multiphase_3d', l: 'js.l_multiphase_3d' },
      { id: 'level_set_2d', r: 1, d: 'js.m_level_set_2d', l: 'js.l_level_set_2d' },
      { id: 'cavitation', r: 1, d: 'js.m_cavitation', l: 'js.l_cavitation' },
      { id: 'lbm', r: 1, d: 'js.m_lbm', l: 'js.l_lbm' },
      { id: 'lbm_d3q19', r: 1, d: 'js.m_lbm_d3q19' },
      { id: 'sph', r: 1, d: 'js.m_sph' },
      { id: 'dns_3d', r: 1, d: 'js.m_dns_3d' },
      { id: 'des_hybrid', r: 1, d: 'js.m_des_hybrid' },
      { id: 'turbomachinery', r: 1, d: 'js.m_turbomachinery' }] },
    { k: 'js.fam_part', m: [
      { id: 'lagrangian_particles', r: 1, d: 'js.m_lagrangian_particles' },
      { id: 'dem_granular', r: 1, d: 'js.m_dem_granular' },
      { id: 'nbody_barnes_hut', r: 1, d: 'js.m_nbody_barnes_hut' },
      { id: 'population_balance', r: 1, d: 'js.m_population_balance', l: 'js.l_population_balance' }] },
    { k: 'js.fam_react', m: [
      { id: 'combustion', r: 1, d: 'js.m_combustion' },
      { id: 'reactive_transport', r: 1, d: 'js.m_reactive_transport' },
      { id: 'phase_field_solidification', r: 1, d: 'js.m_phase_field_solidification' },
      { id: 'poisson_nernst_planck', r: 1, d: 'js.m_poisson_nernst_planck' },
      { id: 'battery_p2d', r: 1, d: 'js.m_battery_p2d', l: 'js.l_battery_p2d' },
      { id: 'radiation_dom', r: 1, d: 'js.m_radiation_dom' }] },
    { k: 'js.fam_coup', m: [
      { id: 'fsi', r: 1, d: 'js.m_fsi', l: 'js.l_fsi' },
      { id: 'mhd_2d', r: 1, d: 'js.m_mhd_2d' },
      { id: 'acoustics', r: 1, d: 'js.m_acoustics' },
      { id: 'acoustic_helmholtz', r: 1, d: 'js.m_acoustic_helmholtz' }] },
    { k: 'js.fam_env', m: [
      { id: 'gaussian_plume', r: 1, d: 'js.m_gaussian_plume' },
      { id: 'city_wind', r: 1, d: 'js.m_city_wind' },
      { id: 'pipe_network', r: 1, d: 'js.m_pipe_network' }] },
    { k: 'js.fam_opt', m: [
      { id: 'adjoint', r: 1, d: 'js.m_adjoint' },
      { id: 'topology_opt', r: 1, d: 'js.m_topology_opt' },
      { id: 'fea', r: 1, d: 'js.m_fea' },
      { id: 'postprocess', r: 1, d: 'js.m_postprocess' }] }
  ];
  var aud = { f: 'all', sel: '' };
  var ALL = FAM.reduce(function (a, g) { return a.concat(g.m); }, []);
  var N_REAL = ALL.filter(function (m) { return m.r; }).length;
  var N_LIM = ALL.filter(function (m) { return m.l; }).length;

  function audDonut(parent) {
    var NS = 'http://www.w3.org/2000/svg', R = 44, C = 2 * Math.PI * R;
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 120 120');
    svg.setAttribute('class', 'aud__donut');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', N_REAL + '/' + ALL.length + ' ' + t('js.lab_aud_real'));
    var arc = function (cls, len, off) {
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', 60); c.setAttribute('cy', 60); c.setAttribute('r', R);
      c.setAttribute('class', cls);
      c.setAttribute('stroke-dasharray', len + ' ' + (C - len));
      c.setAttribute('stroke-dashoffset', -off);
      svg.appendChild(c);
    };
    var real = C * N_REAL / ALL.length;
    arc('aud__arc aud__arc--real', N_REAL === ALL.length ? C : real - 2, 0);
    if (N_REAL < ALL.length) arc('aud__arc aud__arc--part', C - real - 2, real);
    parent.appendChild(svg);
  }

  function audFamBuild(host) {
    host.textContent = '';
    var board = h('div', { class: 'aud' }, host);
    var top = h('div', { class: 'aud__top' }, board);
    var ring = h('div', { class: 'aud__ring' }, top);
    audDonut(ring);
    var num = h('div', { class: 'aud__num' }, ring);
    h('b', {}, num, String(N_REAL));
    h('span', {}, num, '/ ' + ALL.length);
    var leg = h('ul', { class: 'aud__leg' }, top);
    var l1 = h('li', {}, leg); h('i', { class: 'aud__dot aud__dot--real' }, l1); h('span', {}, l1, t('js.lab_aud_real') + ' · ' + N_REAL);
    var l2 = h('li', {}, leg); h('i', { class: 'aud__dot aud__dot--part' }, l2); h('span', {}, l2, t('js.lab_aud_part') + ' · ' + N_LIM);
    var det = h('div', { class: 'aud__det' }, board);
    det.setAttribute('aria-live', 'polite');
    var tiles = [];
    var show = function (id) {
      aud.sel = id;
      tiles.forEach(function (b) { var on = b.getAttribute('data-id') === id; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      var m = ALL.filter(function (x) { return x.id === id; })[0];
      det.textContent = '';
      det.className = 'aud__det ' + (m.r ? 'is-real' : 'is-part');
      var hd = h('div', { class: 'aud__dh' }, det);
      h('code', {}, hd, m.id + '.py');
      h('em', {}, hd, m.r ? t('js.lab_aud_real1') : t('js.lab_aud_part1'));
      h('p', {}, det, t(m.d));
      if (m.l) {
        var lim = h('p', { class: 'aud__lim' }, det);
        h('b', {}, lim, t('js.lab_aud_limit') + ': ');
        lim.appendChild(document.createTextNode(t(m.l)));
      }
    };
    var grid = h('div', { class: 'aud__grid' }, board);
    board.insertBefore(grid, det);
    FAM.forEach(function (g) {
      var real = g.m.filter(function (m) { return m.r; }).length;
      var card = h('section', { class: 'aud__fam' }, grid);
      var hd = h('div', { class: 'aud__fh' }, card);
      h('b', {}, hd, t(g.k));
      h('span', {}, hd, real + '/' + g.m.length);
      var bar = h('div', { class: 'aud__bar' }, card);
      h('i', { style: 'width:' + Math.round(100 * real / g.m.length) + '%' }, bar);
      var ul = h('div', { class: 'aud__tiles' }, card);
      g.m.forEach(function (m) {
        var b = h('button', { type: 'button', class: 'aud__t ' + (m.r ? 'is-real' : 'is-part') + (m.l ? ' has-lim' : ''), 'data-id': m.id }, ul, m.id);
        b.addEventListener('click', function () { show(m.id); });
        tiles.push(b);
      });
    });
    show(aud.sel && ALL.some(function (x) { return x.id === aud.sel; }) ? aud.sel : 'multiphase_3d');
  }

  function audListBuild(host) {
    host.textContent = '';
    var bar = h('div', { class: 'field3d__bar' }, host);
    var list = h('ul', { class: 'lab__mods' }, host);
    var draw = function () {
      list.textContent = '';
      ALL.forEach(function (m) {
        if (aud.f === 'real' && !m.r) return;
        if (aud.f === 'part' && !m.l) return;
        var li = h('li', { class: m.r ? 'is-real' : 'is-part' }, list);
        h('code', {}, li, m.id + '.py');
        var d = h('span', { class: 'lab__md' }, li, t(m.d));
        if (m.l) {
          var lim = h('span', { class: 'lab__lim' }, d);
          h('b', {}, lim, t('js.lab_aud_limit') + ': ');
          lim.appendChild(document.createTextNode(t(m.l)));
        }
      });
    };
    seg(bar, [
      { id: 'all', label: t('js.lab_aud_all') + ' ' + ALL.length },
      { id: 'real', label: t('js.lab_aud_real') + ' ' + N_REAL },
      { id: 'part', label: t('js.lab_aud_part') + ' ' + N_LIM }
    ], aud.f, function (id) { aud.f = id; draw(); });
    draw();
  }

  /* ---- avvio ------------------------------------------------------------------------------- */
  var MOUNTS = { 'lab-hc': hcBuild, 'lab-rrf': rrfBuild, 'lab-heat': heatBuild, 'lab-fin': finBuild, 'lab-aud-fam': audFamBuild, 'lab-aud-list': audListBuild };

  function renderAll() {
    Object.keys(MOUNTS).forEach(function (id) {
      var host = document.getElementById(id);
      if (host) MOUNTS[id](host);
    });
  }

  function start() {
    renderAll();
    document.addEventListener('langchange', renderAll);
    var lastW = window.innerWidth, timer = 0;
    window.addEventListener('resize', function () {
      if (window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      clearTimeout(timer);
      timer = setTimeout(renderAll, 150);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
