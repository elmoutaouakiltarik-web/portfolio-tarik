/* Laboratorio: sei demo interattive, senza librerie.
   A: catena di hash (SHA-256 vero via WebCrypto). B: fusione RRF. C: equazione del calore in Fourier.
   D: calcolatore di costo del routing. E: inventario dei 31 moduli di CFDML.
   F: deriva di un accumulatore in virgola mobile (come charger_bench).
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
  /* passa lo stato della demo alla scena 3D gemella (scenes3d.js) */
  function pub(k, v) { (window.__labS = window.__labS || {})[k] = v; document.dispatchEvent(new CustomEvent('lab3d', { detail: k })); }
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
      pub('chain', { st: v.st, kwh: hc.rows.map(function (r) { return r.kwh; }), same: same });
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
    var hit = h('button', { type: 'button', class: 'btn btn--solid lab__hit' }, bar, t('js.hc_hit')), nh = 1;
    hit.addEventListener('click', function () { var i = nh = (nh + 2) % hc.rows.length; hc.rows[i].kwh = Math.round((hc.rows[i].kwh + 10) * 10) / 10; ui.cells[i].input.value = hc.rows[i].kwh.toFixed(1); hcUpdate(); });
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
    pub('rrf', rrfFuse(rrf.k)); var rows = rrfFuse(rrf.k).slice(0, 6), rowH = 38;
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
    var chart = h('div', { class: 'plot', role: 'img', 'aria-label': t('js.lab_rrf_res') }, host);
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
    var curve = h('div', { class: 'plot', role: 'img', 'aria-label': t('js.lab_heat_aria') }, host);
    h('p', { class: 'lab__sub' }, host, t('js.lab_heat_modes'));
    var modes = h('div', { class: 'plot', role: 'img', 'aria-label': t('js.lab_heat_modes') }, host);
    var redraw = function () { heatDraw(curve, modes); pub('heat', { t: heat.t, nu: heat.nu, a: HEAT.a }); };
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
      var n = finN(), base = FIN[0].cost; pub('cost', FIN.map(function (d) { return { c: d.cost, s: usd(n / 1000 * d.cost) }; }));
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
  window.__FAM = FAM;
  var aud = { f: 'all', sel: '', zoom: false };
  var ALL = FAM.reduce(function (a, g) { return a.concat(g.m); }, []);
  var N_REAL = ALL.filter(function (m) { return m.r; }).length;
  var N_LIM = ALL.filter(function (m) { return m.l; }).length;

  var audPick = null;
  document.addEventListener('auditpick', function (e) { if (audPick) audPick(e.detail); });
  function audFamBuild(host) {
    host.textContent = '';
    var board = h('div', { class: 'aud' }, host);
    var top = h('div', { class: 'aud__top' }, board);
    var leg = h('ul', { class: 'aud__leg' }, top);
    var l1 = h('li', {}, leg); h('i', { class: 'aud__dot aud__dot--real' }, l1); h('span', {}, l1, t('js.lab_aud_real') + ' · ' + N_REAL);
    var l2 = h('li', {}, leg); h('i', { class: 'aud__dot aud__dot--part' }, l2); h('span', {}, l2, t('js.lab_aud_part') + ' · ' + N_LIM);
    var det = h('div', { class: 'aud__det' }, board);
    det.setAttribute('aria-live', 'polite');
    var nav = h('div', { class: 'aud__nav' }, top), tiles = [];
    var step = function (d) { var i = ALL.map(function (m) { return m.id; }).indexOf(aud.sel); show(ALL[(i + d + ALL.length) % ALL.length].id, true); };
    [['js.aud_prev', -1], ['js.aud_next', 1]].forEach(function (q) { h('button', { type: 'button', class: 'mini' }, nav, t(q[0])).addEventListener('click', function () { step(q[1]); }); });
    var all = h('button', { type: 'button', class: 'mini' }, nav, t('js.aud_all'));
    all.addEventListener('click', function () { show(aud.sel, false); });
    audPick = function (id) { show(id, !(aud.zoom && aud.sel === id)); };
    var show = function (id, zoom) {
      aud.sel = id; aud.zoom = !!zoom; all.disabled = !zoom; pub('audit', { sel: id, zoom: aud.zoom });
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
        b.addEventListener('click', function () { show(m.id, true); });
        tiles.push(b);
      });
    });
    show(aud.sel && ALL.some(function (x) { return x.id === aud.sel; }) ? aud.sel : 'turbomachinery', aud.zoom);
  }

  /* ---- Fluidi e multifase: una scheda per nucleo ------------------------------------------
     Tutto ciò che compare qui viene dalle descrizioni e dai limiti già dichiarati sopra (lettura
     del codice). Sigle e nomi dei metodi sono uguali in tutte le lingue; dim solo dove il modulo
     la dichiara. g = gruppo fisico, gl = glifo. */
  var FX_G = [
    { id: 'iface', k: 'js.fx_g_iface', c: 'var(--g1)' },
    { id: 'meso', k: 'js.fx_g_meso', c: 'var(--g2)' },
    { id: 'free', k: 'js.fx_g_free', c: 'var(--g3)' },
    { id: 'turb', k: 'js.fx_g_turb', c: 'var(--g4)' }
  ];
  var FX = {
    multiphase: { g: 'iface', n: 'Volume of Fluid', dim: '2D', c: ['VOF', 'CSF', 'SOR'], gl: 'wave' },
    multiphase_3d: { g: 'iface', n: 'Volume of Fluid', dim: '3D', c: ['MAC', 'PCG', 'CSF'], gl: 'wave3' },
    level_set_2d: { g: 'iface', n: 'Level set', dim: '2D', c: ['MUSCL', 'Sussman-Smereka-Osher', 'coarea'], gl: 'ls' },
    cavitation: { g: 'iface', nk: 'js.fn_cav', dim: '1D', c: ['Schnerr-Sauer', 'Rusanov'], gl: 'bub' },
    lbm: { g: 'meso', n: 'Lattice Boltzmann', dim: '2D · 3D', c: ['D2Q9', 'D3Q19', 'BGK', 'MRT', 'Guo'], gl: 'd2q9', val: true },
    lbm_d3q19: { g: 'meso', n: 'Lattice Boltzmann', dim: '3D', c: ['D3Q19', 'BGK', 'Zou-He'], gl: 'cube' },
    sph: { g: 'free', n: 'Smoothed Particle Hydrodynamics', c: ['WCSPH', 'Wendland C2'], gl: 'sph' },
    dns_3d: { g: 'turb', n: 'Direct Numerical Simulation', dim: '3D', c: ['RK4', 'Taylor-Green'], gl: 'tg' },
    des_hybrid: { g: 'turb', n: 'Detached Eddy Simulation', c: ['Spalart-Allmaras', 'DDES', 'IDDES'], gl: 'eddy' },
    turbomachinery: { g: 'turb', nk: 'js.fn_turbo', c: ['MRF', 'Coriolis'], gl: 'rotor' }
  };
  /* glifi 48×48 disegnati a mano: currentColor = colore del gruppo */
  var GLYPH = {
    wave: '<path d="M4 25c6-7 12-7 18 0s12 7 18 0l4-3V44H4z" fill="currentColor" opacity=".22"/><path d="M4 25c6-7 12-7 18 0s12 7 18 0l4-3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="2" fill="currentColor" opacity=".5"/><circle cx="30" cy="9" r="1.4" fill="currentColor" opacity=".4"/>',
    wave3: '<path d="M6 30l10-8h28l-10 8z" fill="currentColor" opacity=".2"/><path d="M6 30c5-4 9-4 14 0s9 4 14 0M16 22c5-4 9-4 14 0s9 4 14 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M6 30v12h28V30M34 42l10-8V22" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".55"/>',
    ls: '<ellipse cx="24" cy="24" rx="19" ry="15" fill="none" stroke="currentColor" stroke-width="1" opacity=".3"/><ellipse cx="24" cy="24" rx="13.5" ry="10.5" fill="none" stroke="currentColor" stroke-width="1.3" opacity=".55"/><ellipse cx="24" cy="24" rx="8" ry="6" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="2.4"/>',
    bub: '<circle cx="15" cy="30" r="8" fill="currentColor" fill-opacity=".15" stroke="currentColor" stroke-width="2"/><circle cx="31" cy="18" r="5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="36" cy="33" r="3" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="22" cy="11" r="2" fill="currentColor" opacity=".6"/><path d="M4 42h40" stroke="currentColor" stroke-width="1.2" opacity=".45"/>',
    d2q9: '<g stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M24 24h14M24 24H10M24 24V10M24 24v14M24 24l10-10M24 24 14 14M24 24l10 10M24 24 14 34"/></g><g fill="currentColor"><circle cx="24" cy="24" r="3.2"/><circle cx="38" cy="24" r="2"/><circle cx="10" cy="24" r="2"/><circle cx="24" cy="10" r="2"/><circle cx="24" cy="38" r="2"/><circle cx="34" cy="14" r="1.7"/><circle cx="14" cy="14" r="1.7"/><circle cx="34" cy="34" r="1.7"/><circle cx="14" cy="34" r="1.7"/></g>',
    cube: '<path d="M10 16l14-8 14 8v16l-14 8-14-8z" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M10 16l14 8 14-8M24 24v16" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".6"/><circle cx="24" cy="24" r="2.6" fill="currentColor"/>',
    sph: '<circle cx="24" cy="24" r="13" fill="currentColor" fill-opacity=".1" stroke="currentColor" stroke-width="1.3" stroke-dasharray="3 3"/><g fill="currentColor"><circle cx="24" cy="24" r="3.4"/><circle cx="33" cy="20" r="2.4"/><circle cx="17" cy="29" r="2.4"/><circle cx="28" cy="32" r="2.2"/><circle cx="18" cy="17" r="2.2"/><circle cx="41" cy="33" r="1.8" opacity=".5"/><circle cx="7" cy="14" r="1.8" opacity=".5"/></g>',
    tg: '<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M14 8a6 6 0 1 1-6 6"/><path d="M34 20a6 6 0 1 1 6-6"/><path d="M14 40a6 6 0 1 1 6-6"/><path d="M34 28a6 6 0 1 1-6 6"/></g><path d="M24 4v40M4 24h40" stroke="currentColor" stroke-width="1" opacity=".3"/>',
    eddy: '<path d="M24 24c0-3 4-3 4 0 0 5-8 5-8 0 0-7 12-7 12 0 0 9-16 9-16 0 0-11 20-11 20 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M4 40c8-3 14-3 22 0s12 2 18-1" fill="none" stroke="currentColor" stroke-width="1.3" opacity=".45"/>',
    rotor: '<g class="fx__spin"><g fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M24 24c2-7 8-12 16-12-2 7-8 11-16 12z"/><path d="M24 24c7 2 12 8 12 16-7-2-11-8-12-16z"/><path d="M24 24c-2 7-8 12-16 12 2-7 8-11 16-12z"/><path d="M24 24c-7-2-12-8-12-16 7 2 11 8 12 16z"/></g><circle cx="24" cy="24" r="4" fill="currentColor"/></g>'
  };

  function audFluidBuild(host) {
    host.textContent = '';
    var g0 = FAM[0], mods = g0.m;
    var nLim = mods.filter(function (m) { return m.l; }).length;
    var box = h('div', { class: 'fx' }, host);

    /* testata: conteggio, copertura dimensionale, spettro dei gruppi */
    var hero = h('div', { class: 'fx__hero' }, box);
    var score = h('div', { class: 'fx__score' }, hero);
    h('b', {}, score, mods.filter(function (m) { return m.r; }).length + '/' + mods.length);
    h('span', {}, score, t('js.fx_real'));
    var facts = h('div', { class: 'fx__facts' }, hero);
    var dims = h('div', { class: 'fx__dims' }, facts);
    ['1D', '2D', '3D'].forEach(function (d) {
      var on = mods.some(function (m) { return (FX[m.id].dim || '').indexOf(d) >= 0; });
      h('span', { class: on ? 'is-on' : '' }, dims, d);
    });
    var lim = h('p', { class: 'fx__limn' }, facts);
    h('i', {}, lim);
    lim.appendChild(document.createTextNode(nLim + ' ' + t('js.fx_lim')));
    var spec = h('div', { class: 'fx__spec' }, hero);
    FX_G.forEach(function (g) {
      var n = mods.filter(function (m) { return FX[m.id].g === g.id; }).length;
      var s = h('a', { class: 'fx__seg', href: '#fx-' + g.id, style: '--g:' + g.c + ';flex:' + n }, spec);
      h('b', {}, s, String(n));
      h('span', {}, s, t(g.k));
    });

    /* gruppi di schede */
    FX_G.forEach(function (g) {
      var sec = h('section', { class: 'fx__grp', id: 'fx-' + g.id, style: '--g:' + g.c }, box);
      h('h4', { class: 'fx__gh' }, sec, t(g.k));
      var grid = h('div', { class: 'fx__grid' }, sec);
      mods.forEach(function (m) {
        var x = FX[m.id];
        if (x.g !== g.id) return;
        var card = h('article', { class: 'fx__card' + (m.l ? ' has-lim' : '') }, grid);
        var hd = h('div', { class: 'fx__head' }, card);
        var gl = h('span', { class: 'fx__gl fx__gl--' + x.gl, 'aria-hidden': 'true' }, hd);
        gl.innerHTML = '<svg viewBox="0 0 48 48">' + GLYPH[x.gl] + '</svg>';
        var nm = h('div', { class: 'fx__nm' }, hd);
        h('b', {}, nm, x.nk ? t(x.nk) : x.n);
        h('code', {}, nm, m.id + '.py');
        if (x.dim) h('span', { class: 'fx__dim' }, hd, x.dim);
        h('p', { class: 'fx__desc' }, card, t(m.d));
        var chips = h('ul', { class: 'fx__chips' }, card);
        x.c.forEach(function (c) { h('li', {}, chips, c); });
        if (x.val) {
          /* numeri riportati nel limite del modulo: canale con il 20 % di bloccaggio e cavità di Ghia */
          var vb = h('div', { class: 'fx__val' }, card);
          h('span', { class: 'fx__vt' }, vb, t('js.fx_val'));
          [['Cd', f(4.2, 1), 'Re 20'], ['St', f(0.237, 3), 'Re 100'], ['Δ Ghia', '≤ ' + f(0.016, 3), t('js.fx_cavity')]].forEach(function (r) {
            var it = h('span', { class: 'fx__vs' }, vb);
            h('em', {}, it, r[0]); h('b', {}, it, r[1]); h('small', {}, it, r[2]);
          });
        }
        var ft = h('div', { class: 'fx__foot' }, card);
        h('span', { class: 'fx__ok' }, ft, t('js.lab_aud_real1'));
        if (m.l) {
          var dt = h('details', { class: 'fx__lim' }, ft);
          h('summary', {}, dt, t('js.fx_more'));
          h('p', {}, dt, t(m.l));
        } else {
          h('span', { class: 'fx__nolim' }, ft, t('js.fx_nolim'));
        }
      });
    });
  }

  /* ---- Cosa fa ogni modulo: filtro per famiglia, stato e testo ------------------------------ */
  function audListBuild(host) {
    host.textContent = '';
    if (!aud.fam) aud.fam = 'all';
    if (aud.f === 'real') aud.f = 'all';
    if (aud.q === undefined) aud.q = '';
    var ctl = h('div', { class: 'mods__ctl' }, host);
    var q = h('input', { type: 'search', class: 'mods__q', placeholder: t('js.lab_aud_q'), 'aria-label': t('js.lab_aud_q'), autocomplete: 'off', spellcheck: 'false' }, ctl);
    q.value = aud.q;
    var bar = h('div', { class: 'mods__bar' }, ctl);
    var famBar = h('div', { class: 'mods__fams' }, host);
    var count = h('p', { class: 'mods__count', 'aria-live': 'polite' }, host);
    var list = h('div', { class: 'mods' }, host);
    var norm = function (s) { return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };
    var draw = function () {
      list.textContent = '';
      var needle = norm(aud.q.trim()), shown = 0;
      FAM.forEach(function (g, gi) {
        if (aud.fam !== 'all' && aud.fam !== String(gi)) return;
        var rows = g.m.filter(function (m) {
          if (aud.f === 'part' && !m.l) return false;
          if (aud.f === 'clean' && m.l) return false;
          if (!needle) return true;
          var hay = norm(m.id + ' ' + t(m.d) + ' ' + (m.l ? t(m.l) : '') + ' ' + (FX[m.id] ? FX[m.id].c.join(' ') : ''));
          return hay.indexOf(needle) >= 0;
        });
        if (!rows.length) return;
        shown += rows.length;
        var sec = h('section', { class: 'mods__fam' }, list);
        var fh = h('div', { class: 'mods__fh' }, sec);
        h('b', {}, fh, t(g.k));
        var nl = g.m.filter(function (m) { return m.l; }).length;
        h('span', {}, fh, g.m.length + ' · ' + nl + ' ' + t('js.lab_aud_part').toLowerCase());
        var ul = h('ul', { class: 'mods__grid' }, sec);
        rows.forEach(function (m) {
          var li = h('li', { class: 'mod' + (m.l ? ' has-lim' : '') }, ul);
          var top = h('div', { class: 'mod__top' }, li);
          h('code', {}, top, m.id + '.py');
          h('span', { class: 'mod__b mod__b--ok' }, top, t('js.lab_aud_real1'));
          if (m.l) h('span', { class: 'mod__b mod__b--lim' }, top, t('js.lab_aud_limit'));
          h('p', { class: 'mod__d' }, li, t(m.d));
          if (m.l) {
            var dt = h('details', { class: 'mod__lim' }, li);
            h('summary', {}, dt, t('js.fx_more'));
            h('p', {}, dt, t(m.l));
          }
        });
      });
      count.textContent = shown + ' / ' + ALL.length + ' ' + t('js.lab_aud_n');
      if (!shown) h('p', { class: 'mods__none' }, list, t('js.lab_aud_none'));
    };
    seg(bar, [
      { id: 'all', label: t('js.lab_aud_all') + ' ' + ALL.length },
      { id: 'clean', label: t('js.lab_aud_nolim') + ' ' + (ALL.length - N_LIM) },
      { id: 'part', label: t('js.lab_aud_part') + ' ' + N_LIM }
    ], aud.f, function (id) { aud.f = id; draw(); });
    seg(famBar, [{ id: 'all', label: t('js.lab_aud_fams') }].concat(FAM.map(function (g, gi) {
      return { id: String(gi), label: t(g.k) + ' ' + g.m.length };
    })), aud.fam, function (id) { aud.fam = id; draw(); });
    q.addEventListener('input', function () { aud.q = q.value; draw(); });
    draw();
  }

  /* ---- deriva del double: le stesse somme di charger_bench ---------------------------------- */
  var dr = { v: 'wh1', n: 1000000 };
  var DR = { wh1: { add: 0.1, micro: 100000, lab: function () { return f(0.1, 1) + ' Wh'; } },
    eur: { add: 0.008333, micro: 8333, lab: function () { return f(0.008333, 6) + ' €'; } },
    wh25: { add: 0.25, micro: 250000, lab: function () { return f(0.25, 2) + ' Wh'; } } };
  function driftBuild(host) {
    host.textContent = '';
    var ctl = h('div', { class: 'lab__ctls' }, host);
    var plot, out;
    seg(ctl, Object.keys(DR).map(function (k) { return { id: k, label: DR[k].lab() }; }), dr.v, function (id) { dr.v = id; draw(); });
    slider(ctl, t('js.dr_n'), 4, 6.7, 0.05, Math.log10(dr.n), function (x) { return f(count(x), 0); }, function (x) { dr.n = count(x); draw(); });
    plot = h('div', { class: 'plot' }, host);
    out = h('p', { class: 'lab__line', 'aria-live': 'polite' }, host);
    function count(x) { return Math.round(Math.pow(10, x) / 1000) * 1000; }
    function draw() {
      var d = DR[dr.v], S = 200, step = dr.n / S, acc = 0, i = 0, pts = [[0, 0]], max = 1.2;
      for (var s = 1; s <= S; s++) {
        for (var end = Math.round(step * s); i < end; i++) acc += d.add;
        var e = acc * 1e6 - i * d.micro;
        pts.push([i, e]); max = Math.max(max, Math.abs(e) * 1.1);
      }
      var c = frame(plot, 200), g = c.svg, m = { l: 52, r: 14, t: 10, b: 24 };
      var sx = function (n) { return m.l + n / dr.n * (c.w - m.l - m.r); };
      var sy = function (v) { return m.t + (max - v) / (2 * max) * (c.h - m.t - m.b); };
      var dg = max < 10 ? 1 : 0;
      [-max / 1.1, 0, max / 1.1].forEach(function (v) {
        el('line', { x1: m.l, x2: c.w - m.r, y1: sy(v), y2: sy(v), class: v ? 'grid' : 'axis' }, g);
        el('text', { x: m.l - 6, y: sy(v) + 4, 'text-anchor': 'end' }, g, (v > 0 ? '+' : v < 0 ? '−' : '') + f(Math.abs(v), dg));
      });
      el('text', { x: c.w - m.r, y: c.h - 6, 'text-anchor': 'end' }, g, f(dr.n, 0) + ' ' + t('js.dr_n'));
      el('line', { x1: m.l, x2: c.w - m.r, y1: sy(0), y2: sy(0), class: 's3 line' }, g);
      el('path', { d: pts.map(function (p, j) { return (j ? 'L' : 'M') + sx(p[0]).toFixed(1) + ' ' + sy(p[1]).toFixed(1); }).join(''), class: 's2 line' }, g);
      var ex = dr.n * d.micro, db = Math.trunc(acc * 1e6), df = db - ex;
      var pk = pts.reduce(function (a, p) { return Math.max(a, Math.abs(p[1])); }, 0); pub('drift', { e: pts.map(function (p) { return pk >= 0.5 ? p[1] / pk : 0; }), lab: df ? (df > 0 ? '+' : '−') + f(Math.abs(df), 0) : '0' });
      out.className = 'lab__line ' + (df ? 'is-bad' : 'is-ok');
      out.textContent = t('js.dr_exact') + ' ' + f(ex, 0) + ' · ' + t('js.dr_double') + ' ' + f(db, 0) + ' · ' +
        (df ? t('js.dr_diff') + ' ' + (df > 0 ? '+' : '−') + f(Math.abs(df), 0) : acc * 1e6 === ex ? t('js.dr_none') : t('js.dr_diff') + ' ' + t('js.dr_hidden'));
    }
    draw();
  }

  /* ---- avvio ------------------------------------------------------------------------------- */
  var MOUNTS = { 'lab-hc': hcBuild, 'lab-dr': driftBuild, 'lab-rrf': rrfBuild, 'lab-heat': heatBuild, 'lab-fin': finBuild, 'lab-aud-fam': audFamBuild, 'lab-aud-fluid': audFluidBuild, 'lab-aud-list': audListBuild };

  function renderAll() {
    Object.keys(MOUNTS).forEach(function (id) {
      var host = document.getElementById(id);
      if (host) MOUNTS[id](host);
    });
  }

  window.__lab = renderAll;
  function start() {
    /* al primo giro un grafico alla volta, nei momenti liberi */
    window.__u.slices(Object.keys(MOUNTS).map(function (id) { return function () { var host = document.getElementById(id); if (host) MOUNTS[id](host); }; }));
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
