/* Due scene 3D a livelli, su canvas 2D con proiezione prospettica scritta a mano (nessuna libreria).
   1. atlas(): la mappa delle capacità. Piani e testi vengono dal markup (#map), quindi seguono la lingua
      e restano leggibili anche senza JavaScript.
   2. purdue(): un frame Modbus/TCP scende verso il PLC, una sonda passiva lo copia, il decoder ripete le
      regole di modbus_detail() e DANGEROUS_OPERATIONS in Cybersecurity-AEGIS (site_assessment). */
(function () {
  'use strict';
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var t = function (k) { return window.I18N ? window.I18N.t(k) : k; };
  var MONO = '"IBM Plex Mono", ui-monospace, monospace', SANS = '"Hanken Grotesk", system-ui, sans-serif';
  function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
  function ease(k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  function mix(a, b, k) { return a + (b - a) * k; }

  /* ---- palco comune: dimensioni, camera, trascinamento, ciclo di disegno solo quando visibile ---- */
  function Stage(box, view, render) {
    var cv = box.querySelector('canvas'), ctx = cv.getContext('2d');
    var S = { box: box, ctx: ctx, w: 0, h: 0, view: view, colors: {}, on: false, animate: !reduced, drag: null, moved: false };
    var raf = 0, last = 0;
    function palette() {
      ['--bg', '--surface', '--ink', '--ink-2', '--muted', '--rule', '--rule-strong', '--accent', '--s1', '--s2', '--s3', '--g3', '--g4']
        .forEach(function (k) { S.colors[k.slice(2)] = css(k); });
    }
    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      S.w = box.clientWidth; S.h = box.clientHeight;
      cv.width = Math.round(S.w * dpr); cv.height = Math.round(S.h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function frame(now) {
      raf = 0;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
      if (!S.w) return;
      ctx.clearRect(0, 0, S.w, S.h);
      var more = render(S, dt, now);
      if (S.on && (more || S.animate)) raf = requestAnimationFrame(frame); else last = 0;
    }
    S.draw = function () { if (!raf) raf = requestAnimationFrame(frame); };
    S.proj = function (x, y, z) {
      var a = view.yaw + (view.sway || 0), cy = Math.cos(a), sy = Math.sin(a), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
      var X = cy * x - sy * z, Z = sy * x + cy * z, Y = cp * y - sp * Z;
      Z = sp * y + cp * Z;
      var k = view.scale(S.w, S.h) * view.dist / (view.dist - Z);
      return { x: S.w / 2 + X * k + (view.ox || 0), y: S.h * view.cy - Y * k, k: k / view.scale(S.w, S.h), z: Z };
    };
    box.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      S.drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch }; S.moved = false;
      box.setPointerCapture(e.pointerId);
    });
    box.addEventListener('pointermove', function (e) {
      if (S.drag) {
        var dx = e.clientX - S.drag.x, dy = e.clientY - S.drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) { S.moved = true; box.classList.add('is-drag'); }
        view.yaw = S.drag.yaw - dx * 0.007;
        view.pitch = Math.min(1.2, Math.max(0.12, S.drag.pitch + dy * 0.005));
        S.draw();
      } else if (S.hover) S.hover(e);
    });
    function up(e) { if (S.drag && !S.moved && S.click && e.type === 'pointerup') S.click(e); S.drag = null; box.classList.remove('is-drag'); }
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    box.addEventListener('pointerleave', function () { if (S.leave) S.leave(); });
    box.addEventListener('keydown', function (e) {
      if (e.target !== box) return;
      var k = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key];
      if (!k) return;
      e.preventDefault(); view.yaw += k[0]; view.pitch = Math.min(1.2, Math.max(0.12, view.pitch + k[1])); S.draw();
    });
    window.addEventListener('themechange', function () { palette(); S.draw(); });
    document.addEventListener('langchange', S.draw);
    if ('ResizeObserver' in window) new ResizeObserver(function () { size(); S.draw(); }).observe(box);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { S.on = es[0].isIntersecting; if (S.on) S.draw(); }, { threshold: 0.1 }).observe(box);
    else S.on = true;
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(S.draw);
    palette(); size(); S.draw();
    return S;
  }

  function poly(ctx, pts) { ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }); }

  /* piano di vetro con griglia e bordo luminoso sul lato frontale */
  function plane(S, y, hx, hz, color, strength) {
    var ctx = S.ctx, P = S.proj;
    var q = [P(-hx, y, -hz), P(hx, y, -hz), P(hx, y, hz), P(-hx, y, hz)];
    poly(ctx, q); ctx.closePath();
    ctx.globalAlpha = 0.62; ctx.fillStyle = S.colors.surface; ctx.fill();
    ctx.globalAlpha = 0.05 + 0.1 * strength; ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = color;
    ctx.globalAlpha = 0.1 + 0.08 * strength;
    for (var i = 1; i < 10; i++) { var x = -hx + 2 * hx * i / 10; poly(ctx, [P(x, y, -hz), P(x, y, hz)]); ctx.stroke(); }
    for (i = 1; i < 6; i++) { var z = -hz + 2 * hz * i / 6; poly(ctx, [P(-hx, y, z), P(hx, y, z)]); ctx.stroke(); }
    ctx.globalAlpha = 0.35 + 0.5 * strength; ctx.lineWidth = 1 + 0.6 * strength;
    poly(ctx, q); ctx.closePath(); ctx.stroke();
    ctx.globalAlpha = 1;
    return q;
  }
  function label(S, s, x, y, font, color, align, alpha) {
    var ctx = S.ctx;
    ctx.font = font; ctx.textBaseline = 'middle'; ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    var w = ctx.measureText(s).width, l = align === 'center' ? x - w / 2 : align === 'end' ? x - w : x;
    l = Math.max(6, Math.min(S.w - w - 6, l));
    ctx.textAlign = 'left'; ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = S.colors.surface; ctx.strokeText(s, l, y);
    ctx.fillStyle = color; ctx.fillText(s, l, y); ctx.globalAlpha = 1;
    return { l: l, w: w };
  }
  function ball(S, p, r, color, glow) {
    var ctx = S.ctx, g;
    if (glow > 0) {
      g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4.5);
      g.addColorStop(0, color); g.addColorStop(1, color + '00');   /* i token sono esadecimali: stesso colore, alfa zero */
      ctx.globalAlpha = 0.34 * glow; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r * 4.5, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    }
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fillStyle = color; ctx.fill();
    g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, 0, p.x, p.y, r);
    g.addColorStop(0, 'rgba(255,255,255,.65)'); g.addColorStop(0.6, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fill();
  }

  /* ================================ mappa delle capacità ======================================= */
  function atlas() {
    var root = document.getElementById('map');
    if (!root) return;
    var box = root.querySelector('.atlas__stage'), playBtn = root.querySelector('.atlas__play');
    var projBtns = [].slice.call(root.querySelectorAll('[data-proj]')), capBtns = [].slice.call(root.querySelectorAll('[data-cap]'));
    var rows = [].slice.call(root.querySelectorAll('[data-layer]')), capCard = root.querySelector('.atlas__card--cap');
    var TINT = { agents: 'g3', data: 's3', sim: 's1', ctrl: 'g4', field: 's2' };
    var HX = 1.75, HZ = 0.85, GAP = 0.62, nodes = [], paths = {}, sel = null, hot = null, tour = 0, blend = 1;

    rows.forEach(function (row, li) {
      var btns = [].slice.call(row.querySelectorAll('[data-cap]')), n = btns.length, y = (2 - li) * GAP;
      btns.forEach(function (b, i) {
        var back = i % 2, u = n > 1 ? i / (n - 1) : 0.5;
        nodes.push({ id: b.dataset.cap, btn: b, li: li, tint: TINT[row.dataset.layer], x: (u * 2 - 1) * HX * 0.84, y: y, z: (back ? -0.42 : 0.4) * HZ + ((i * 37) % 5 - 2) * 0.04, projs: b.dataset.p.split(' '), a: 0 });
      });
    });
    projBtns.forEach(function (b) {
      var id = b.dataset.proj, mine = nodes.filter(function (n) { return n.projs.indexOf(id) !== -1; }), out = [], dir = 1;
      /* dal campo verso l’alto, a serpentina: dentro ogni piano si va da un capo all’altro */
      for (var li = rows.length - 1; li >= 0; li--) {
        var lv = mine.filter(function (n) { return n.li === li; }).sort(function (a, b) { return a.x - b.x; });
        if (!lv.length) continue;
        if (out.length) dir = Math.abs(lv[0].x - out[out.length - 1].x) <= Math.abs(lv[lv.length - 1].x - out[out.length - 1].x) ? 1 : -1;
        if (dir < 0) lv.reverse();
        out = out.concat(lv);
      }
      paths[id] = curve(out);
    });
    /* Catmull-Rom centripeta semplificata: passa esattamente per ogni nodo */
    function curve(ns) {
      var r = [], K = 14;
      if (ns.length < 2) return ns.map(function (n) { return [n.x, n.y, n.z]; });
      for (var i = 0; i < ns.length - 1; i++) {
        var p = [ns[Math.max(0, i - 1)], ns[i], ns[i + 1], ns[Math.min(ns.length - 1, i + 2)]];
        for (var j = 0; j < K; j++) r.push(['x', 'y', 'z'].map(function (c) {
          var u = j / K, a = p[0][c], b = p[1][c], d = p[2][c], e = p[3][c], m1 = (d - a) * 0.3, m2 = (e - b) * 0.3;
          var u2 = u * u, u3 = u2 * u;
          return (2 * u3 - 3 * u2 + 1) * b + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * d + (u3 - u2) * m2;
        }));
      }
      var l = ns[ns.length - 1]; r.push([l.x, l.y, l.z]);
      return r;
    }
    function active(n) {
      if (!sel) return false;
      return sel.kind === 'proj' ? n.projs.indexOf(sel.id) !== -1 : n.id === sel.id;
    }
    function projOn(id) {
      if (!sel) return false;
      if (sel.kind === 'proj') return sel.id === id;
      return nodes.some(function (n) { return n.id === sel.id && n.projs.indexOf(id) !== -1; });
    }

    var view = { yaw: 0.42, pitch: 0.36, dist: 7, cy: 0.485, sway: 0, scale: function (w, h) { return Math.min(w / 4.25, h / 4.2); } };
    var S = Stage(box, view, function (S, dt, now) {
      var C = S.colors, small = S.w < 560;
      if (S.animate && !S.drag) {
        view.sway = Math.sin(now / 5200) * 0.16;
        tour += dt;
        if (tour > 6 && playing) next();
      }
      blend = Math.min(1, blend + (reduced ? 1 : dt / 0.9));
      var moving = blend < 1, order = rows.map(function (_, i) { return i; }).reverse();   /* dal basso verso l’alto */
      nodes.forEach(function (n) {
        var to = active(n) || n === hot ? 1 : 0;
        n.a = reduced ? to : n.a + (to - n.a) * Math.min(1, dt * 7);
        if (Math.abs(to - n.a) > 0.01) moving = true;
        n.p = S.proj(n.x, n.y, n.z);
      });
      order.forEach(function (li) {
        var col = C[TINT[rows[li].dataset.layer]], y = (2 - li) * GAP;
        var lit = nodes.some(function (n) { return n.li === li && active(n); }) ? 1 : 0;
        plane(S, y, HX, HZ, col, lit);
        /* tratti dei percorsi appena sopra questo piano */
        Object.keys(paths).forEach(function (id) {
          var on = projOn(id), pts = paths[id], N = pts.length;
          if (N < 2) return;
          var lim = on ? Math.ceil(ease(blend) * (N - 1)) : N - 1;
          for (var i = 0; i < lim; i++) {
            var mid = (pts[i][1] + pts[i + 1][1]) / 2;
            if (Math.max(0, Math.min(rows.length - 1, 2 - Math.floor(mid / GAP + 0.001))) !== li) continue;
            var a = S.proj.apply(null, pts[i]), b = S.proj.apply(null, pts[i + 1]);
            S.ctx.beginPath(); S.ctx.moveTo(a.x, a.y); S.ctx.lineTo(b.x, b.y); S.ctx.lineCap = 'round';
            if (on) { S.ctx.strokeStyle = C.accent; S.ctx.globalAlpha = 0.16; S.ctx.lineWidth = 9; S.ctx.stroke(); }
            S.ctx.strokeStyle = on ? C.accent : C['rule-strong']; S.ctx.globalAlpha = on ? 1 : 0.55; S.ctx.lineWidth = on ? 2.4 : 1; S.ctx.stroke();
          }
          S.ctx.globalAlpha = 1;
        });
        nodes.forEach(function (n) {
          if (n.li === li) ball(S, n.p, (small ? 3.2 : 4.2) * n.p.k * (1 + n.a * 0.75), C[n.tint], n.a);
        });
      });
      /* impulsi che risalgono il percorso scelto */
      if (S.animate) Object.keys(paths).forEach(function (id) {
        var pts = paths[id];
        if (!projOn(id) || pts.length < 2 || blend < 1) return;
        for (var j = 0; j < 3; j++) {
          var u = ((now / 5200 + j / 3) % 1) * (pts.length - 1), i = Math.floor(u), k = u - i, A = pts[i], B = pts[Math.min(i + 1, pts.length - 1)];
          ball(S, S.proj(mix(A[0], B[0], k), mix(A[1], B[1], k), mix(A[2], B[2], k)), 2.6, C.ink, 0.9);
        }
      });
      /* nomi dei piani e, solo per i nodi accesi, delle capacità; le etichette che si toccano si spostano */
      rows.forEach(function (row, li) {
        var y = (2 - li) * GAP, c = [S.proj(-HX, y, HZ), S.proj(HX, y, HZ), S.proj(HX, y, -HZ), S.proj(-HX, y, -HZ)].sort(function (a, b) { return a.x - b.x; })[0];
        label(S, row.querySelector('dt').textContent.toUpperCase(), Math.max(10, c.x - (small ? 0 : 26)), c.y + (small ? 15 : 17), '600 ' + (small ? 9.5 : 11) + 'px ' + MONO, C[TINT[row.dataset.layer]], 'start');
      });
      var used = [];
      nodes.filter(function (n) { return n.a > 0.05; }).sort(function (a, b) { return a.p.y - b.p.y; }).forEach(function (n) {
        var fs = small ? 11.5 : 13.5, ctx = S.ctx, s = n.btn.textContent, y = n.p.y - 17, w;
        ctx.font = '600 ' + fs + 'px ' + SANS; w = ctx.measureText(s).width;
        var l = Math.max(6, Math.min(S.w - w - 6, n.p.x - w / 2));
        for (var g = 0; g < 6; g++) {
          var hit = used.filter(function (u) { return l < u.l + u.w + 8 && l + w + 8 > u.l && Math.abs(y - u.y) < fs + 3; })[0];
          if (!hit) break;
          y = hit.y + fs + 4;
        }
        used.push({ l: l, w: w, y: y });
        label(S, s, n.p.x, y, '600 ' + fs + 'px ' + SANS, C.ink, 'center', n.a);
      });
      return moving;
    });

    function pick(e) {
      var r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = null, d = 22;
      nodes.forEach(function (n) { if (!n.p) return; var q = Math.hypot(n.p.x - x, n.p.y - y); if (q < d) { d = q; best = n; } });
      return best;
    }
    S.hover = function (e) { var n = pick(e); if (n !== hot) { hot = n; box.style.cursor = n ? 'pointer' : ''; S.draw(); } };
    S.leave = function () { if (hot) { hot = null; S.draw(); } };
    S.click = function (e) { var n = pick(e); if (n) choose('cap', n.id, true); };

    function choose(kind, id, byUser) {
      sel = { kind: kind, id: id }; blend = 0; tour = 0;
      if (byUser) setPlaying(false);
      projBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(kind === 'proj' && b.dataset.proj === id)); b.classList.toggle('is-lit', projOn(b.dataset.proj)); });
      capBtns.forEach(function (b, i) { b.setAttribute('aria-pressed', String(kind === 'cap' && b.dataset.cap === id)); b.classList.toggle('is-lit', active(nodes[i])); });
      root.querySelectorAll('[data-card]').forEach(function (c) { c.hidden = kind !== 'proj' || c.dataset.card !== id; });
      capCard.hidden = kind !== 'cap';
      if (kind === 'cap') card();
      S.draw();
    }
    function card() {
      var n = nodes.filter(function (x) { return x.id === sel.id; })[0];
      capCard.textContent = '';
      var h = document.createElement('h3'), p = document.createElement('p'), g = document.createElement('div');
      h.textContent = n.btn.textContent; p.textContent = t('js.at_proven'); g.className = 'atlas__by';
      n.projs.forEach(function (id) {
        var b = document.createElement('button');
        b.type = 'button'; b.textContent = root.querySelector('[data-proj="' + id + '"]').textContent;
        b.addEventListener('click', function () { choose('proj', id, true); root.querySelector('[data-proj="' + id + '"]').focus(); });
        g.appendChild(b);
      });
      capCard.appendChild(h); capCard.appendChild(p); capCard.appendChild(g);
    }
    function next() {
      var i = projBtns.map(function (b) { return b.dataset.proj; }).indexOf(sel && sel.id);
      choose('proj', projBtns[(i + 1) % projBtns.length].dataset.proj, false);
    }
    /* Pausa ferma tutto il movimento; scegliere a mano ferma solo il giro automatico */
    var playing = !reduced;
    function setPlaying(p) { playing = p; text(); }
    function text() { playBtn.textContent = t(playing ? 'js.pause' : 'js.play'); playBtn.setAttribute('aria-pressed', String(!playing)); }
    playBtn.addEventListener('click', function () { setPlaying(!playing); S.animate = playing; tour = 0; S.draw(); });
    projBtns.forEach(function (b) { b.addEventListener('click', function () { choose('proj', b.dataset.proj, true); }); });
    capBtns.forEach(function (b) { b.addEventListener('click', function () { choose('cap', b.dataset.cap, true); }); });
    document.addEventListener('langchange', function () { text(); if (sel && sel.kind === 'cap') card(); });
    root.classList.add('is-ready');
    text(); choose('proj', 'charger', false);
  }

  /* ================================ comando OT sui livelli Purdue =============================== */
  /* DANGEROUS_OPERATIONS["modbus"] di site_assessment/safety.py */
  var RISKY = { 0x05: 'Write Single Coil', 0x06: 'Write Single Register', 0x08: 'Diagnostics', 0x0F: 'Write Multiple Coils', 0x10: 'Write Multiple Registers',
    0x11: 'Report Server ID', 0x15: 'Write File Record', 0x16: 'Mask Write Register', 0x17: 'Read/Write Multiple Registers', 0x18: 'Read FIFO Queue', 0x2B: 'Encapsulated Interface' };
  var READS = { 1: 'Read Coils', 2: 'Read Discrete Inputs', 3: 'Read Holding Registers', 4: 'Read Input Registers' };
  function decode(p) {
    var u16 = function (i) { return p[i] << 8 | p[i + 1]; };
    if (p.length < 8 || u16(2) !== 0) return null;
    var len = u16(4), fc = p[7];
    if (len < 2 || len > 260 || fc < 1 || fc > 127 || len !== p.length - 6) return null;
    var d = { unit: p[6], fc: fc, write: Object.prototype.hasOwnProperty.call(RISKY, fc), name: RISKY[fc] || READS[fc] || '' };
    if (fc <= 4 && p.length >= 12) { d.addr = u16(8); d.qty = u16(10); }
    else if ((fc === 5 || fc === 6) && p.length >= 12) { d.addr = u16(8); d.val = u16(10); }
    else if ((fc === 15 || fc === 16) && p.length >= 13) { d.addr = u16(8); d.qty = u16(10); }
    return d;
  }

  function purdue() {
    var fig = document.querySelector('.purdue');
    if (!fig) return;
    var box = fig.querySelector('.purdue__stage'), ui = fig.querySelector('.purdue__ui');
    var FR = [['js.pu_read', '00 01 00 00 00 06 01 03 00 10 00 02'], ['js.pu_reg', '00 02 00 00 00 06 01 06 00 10 05 DC'],
      ['js.pu_coil', '00 03 00 00 00 06 01 05 00 01 FF 00'], ['js.pu_multi', '00 04 00 00 00 0B 01 10 00 20 00 02 04 00 0A 01 2C']];
    var hex = FR[1][1], d = null, clock = 0, HX = 1.6, HZ = 0.55, GAP = 0.47;
    var y = function (l) { return (l - 2.5) * GAP; };
    var LV = [['js.pu_l0', 's2'], ['js.pu_l1', 's2'], ['js.pu_l2', 's1'], ['js.pu_l3', 's3'], ['js.pu_l4', 'muted'], ['js.pu_l5', 'muted']];
    var N = { erp: [0.2, y(5), 0], hist: [-0.3, y(4), 0.1], scada: [-0.55, y(3), 0.1], plc: [0.1, y(2), 0.05], drive: [0.1, y(1), 0.05], motor: [0.1, y(0), 0.05], tap: [-0.22, y(2.5), 0.08], aegis: [1.25, y(3), 0.1] };
    var view = { yaw: -0.38, pitch: 0.34, dist: 7, cy: 0.485, sway: 0, scale: function (w, h) { return Math.min(w / 3.9, h / 3.45); } };
    var S = Stage(box, view, function (S, dt, now) {
      var C = S.colors, ctx = S.ctx, small = S.w < 560;
      if (S.animate && !S.drag) view.sway = Math.sin(now / 6000) * 0.1;
      clock += dt;
      var T = reduced ? 9 : clock % 6, bad = d && d.write, tone = !d ? C.muted : bad ? C.s2 : C.s3;
      var seg = function (a, b) { return Math.max(0, Math.min(1, (T - a) / (b - a))); };
      var down = ease(seg(0.4, 2.2)), copy = ease(seg(1.4, 2.8)), act = seg(2.2, 3.6), alarm = seg(2.7, 3.2);
      var at = function (n) { return S.proj.apply(null, N[n]); };
      var line = function (a, b, c, w, dash, al) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.setLineDash(dash || []); ctx.globalAlpha = al || 1; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; };
      var links = { 0: ['motor', 'drive'], 1: ['drive', 'plc'], 2: ['plc', 'scada'], 3: ['scada', 'hist'], 4: ['hist', 'erp'] };
      for (var l = 0; l < 6; l++) {
        plane(S, y(l), HX, HZ, C[LV[l][1]], (l === 2 && down >= 1) || l === 3 ? 0.6 : 0);
        Object.keys(N).forEach(function (n) {
          if (n !== 'tap' && Math.abs(N[n][1] - y(l)) < 0.01) ball(S, at(n), n === 'aegis' ? 8 : 5.5, n === 'aegis' ? C.accent : n === 'plc' && down >= 1 ? tone : C['ink-2'], n === 'aegis' ? 0.4 + alarm * 0.6 : n === 'plc' ? down : 0);
        });
        if (links[l]) line(at(links[l][0]), at(links[l][1]), C.muted, 1.2, null, 0.7);
        if (l === 2) line(at('tap'), at('aegis'), C.accent, 1.2, [3, 4], 0.9);
      }
      if (d) {
        var a = at('scada'), b = at('plc'), p = { x: mix(a.x, b.x, down), y: mix(a.y, b.y, down) };
        if (down < 1) ball(S, p, 6, tone, 1);
        var u = at('tap'), v = at('aegis');
        if (copy > 0 && copy < 1) ball(S, { x: mix(u.x, v.x, copy), y: mix(u.y, v.y, copy) }, 4, tone, 1);
        if (bad && alarm > 0) { ctx.beginPath(); ctx.arc(v.x, v.y, 10 + alarm * 12, 0, 7); ctx.strokeStyle = tone; ctx.lineWidth = 2; ctx.globalAlpha = 1 - alarm * 0.4; ctx.stroke(); ctx.globalAlpha = 1; }
      }
      /* il motore: gira solo se il comando è arrivato davvero al processo */
      var m = at('motor'), ang = bad ? act * act * 9 : 0;
      ctx.strokeStyle = bad && act > 0 ? tone : C.muted; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(m.x, m.y, 12, 0, 7); ctx.stroke();
      for (var k = 0; k < 3; k++) line({ x: m.x, y: m.y }, { x: m.x + 12 * Math.cos(ang + k * 2.094), y: m.y + 12 * Math.sin(ang + k * 2.094) }, ctx.strokeStyle, 2);
      LV.forEach(function (L, i) {
        var c = [S.proj(-HX, y(i), HZ), S.proj(HX, y(i), HZ), S.proj(HX, y(i), -HZ), S.proj(-HX, y(i), -HZ)].sort(function (a, b) { return a.x - b.x; })[0];
        label(S, t(L[0]), Math.max(8, c.x + 4), c.y + (small ? 11 : 14), '600 ' + (small ? 9 : 11) + 'px ' + MONO, C[L[1]], 'start');
      });
      var tx = function (n, s, dx, dy, al, c) { var q = at(n); label(S, s, q.x + dx, q.y + dy, '600 ' + (small ? 10.5 : 12.5) + 'px ' + SANS, c || C.ink, al); };
      tx('erp', 'ERP', 12, 0, 'start'); tx('hist', 'Historian', -12, 0, 'end'); tx('scada', 'SCADA', -12, 0, 'end'); tx('plc', 'PLC', 12, -4, 'start'); tx('drive', 'Drive', 12, 0, 'start'); tx('motor', t('js.pu_motor'), 20, 0, 'start');
      tx('aegis', 'AEGIS', 0, -20, 'center', C.accent);
      if (!small) tx('tap', t('js.pu_tap'), 74, -14, 'start', C.muted);
      return !reduced && S.animate;
    });

    function node(tag, cls, txt, parent) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; if (parent) parent.appendChild(n); return n; }
    function build() {
      ui.textContent = '';
      var bar = node('div', 'purdue__bar', undefined, ui), btns = [], out;
      FR.forEach(function (x) {
        var b = node('button', 'mini', t(x[0]), bar); b.type = 'button'; b.dataset.hex = x[1];
        b.addEventListener('click', function () { inp.value = x[1]; send(); }); btns.push(b);
      });
      var form = node('form', 'purdue__form', undefined, ui), lab = node('label', '', undefined, form);
      node('span', '', t('js.pu_bytes'), lab);
      var inp = node('input', 'lab__in', undefined, lab); inp.value = hex; inp.spellcheck = false; inp.autocomplete = 'off';
      var go = node('button', 'mini', t('js.pu_send'), form); go.type = 'submit';
      form.addEventListener('submit', function (e) { e.preventDefault(); send(); });
      out = node('div', 'purdue__out', undefined, ui); out.setAttribute('aria-live', 'polite');
      function send() {
        hex = inp.value; clock = 0;
        var s = hex.replace(/[\s:,-]|0x/gi, ''), ok = s.length % 2 === 0 && /^[0-9a-f]+$/i.test(s);
        d = ok ? decode((s.match(/../g) || []).map(function (h) { return parseInt(h, 16); })) : null;
        btns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.hex === hex)); });
        out.textContent = '';
        out.className = 'purdue__out ' + (!d ? 'is-none' : d.write ? 'is-bad' : 'is-ok');
        if (!d) { node('p', '', t('js.pu_bad'), out); S.draw(); return; }
        var dl = node('dl', '', undefined, out), x4 = function (v) { return '0x' + ('0000' + v.toString(16).toUpperCase()).slice(-4); };
        [['pu_fn', 'FC' + d.fc + (d.name ? ' ' + d.name : '')], ['pu_unit', d.unit], ['pu_addr', d.addr === undefined ? null : x4(d.addr)], ['pu_val', d.val === undefined ? null : d.val], ['pu_qty', d.qty === undefined ? null : d.qty]]
          .concat(d.write ? [['pu_mitre', 'T0855']] : []).forEach(function (r) {
            if (r[1] === null) return;
            var g = node('div', '', undefined, dl); node('dt', '', t('js.' + r[0]), g); node('dd', '', String(r[1]), g);
          });
        node('p', 'purdue__v', t(d.write ? 'js.pu_crit' : 'js.pu_okv'), out);
        if (d.write) node('p', '', t('js.pu_resp'), out);
        S.draw();
      }
      send();
    }
    build();
    document.addEventListener('langchange', build);
  }

  /* voce di menu della sezione in lettura */
  function spy() {
    if (!('IntersectionObserver' in window)) return;
    var links = {}, nav = document.querySelector('.nav');
    [].forEach.call(document.querySelectorAll('.nav a'), function (a) { links[a.hash.slice(1)] = a; });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var a = links[e.target.id];
        if (!e.isIntersecting) { a.removeAttribute('aria-current'); return; }
        a.setAttribute('aria-current', 'location');
        if (nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: a.offsetLeft - nav.clientWidth / 2 + a.offsetWidth / 2, behavior: reduced ? 'auto' : 'smooth' });
      });
    }, { rootMargin: '-30% 0px -69% 0px' });
    Object.keys(links).forEach(function (id) { var s = document.getElementById(id); if (s) io.observe(s); });
  }

  /* l’etichetta dello sfondo si riduce al solo pulsante quando si legge oltre l’apertura */
  function badge() {
    var b = document.querySelector('.bgflow-badge'), h = document.querySelector('.hero');
    if (b && h && 'IntersectionObserver' in window) new IntersectionObserver(function (es) { b.classList.toggle('is-small', !es[0].isIntersecting); }).observe(h);
  }

  function start() { [atlas, purdue, spy, badge].forEach(function (fn) { try { fn(); } catch (e) { if (window.console) console.error(e); } }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
