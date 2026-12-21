/* Il motore CFDML in 3D, senza librerie (WebGL2).
   Tre scene costruite con i campi veri prodotti dal solver, non con dati finti:
   1. scia di von Kármán dietro un cilindro (LBM, Re = 100): la vorticità come rilievo, animata;
   2. cavità con coperchio mobile (LBM, Re = 1000): ψ, |u| oppure ω come rilievo;
   3. ottimizzazione topologica di una mensola (SIMP): la densità come rilievo.
   I dati stanno in assets/data/engine-*.bin (Int16 / Uint8) con le dimensioni in engine-meta.json.
   La scena si ferma fuori schermo e con prefers-reduced-motion parte in pausa.
   // ponytail: gli helper di algebra sono copiati da three-d.js, ~40 righe; se serve una terza scena
   // in un altro file, spostarli in un modulo condiviso. */
(function () {
  'use strict';
  var BASE = 'assets/data/', V = '?v=20261221b';
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* page theme (head script in index.html): same shape as a MediaQueryList, follows the manual toggle too */
  var darkMQ = {
    get matches() { return window.isDark ? window.isDark() : !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); },
    addEventListener: function (_, f) { window.addEventListener('themechange', f); }
  };
  var t = function (k) { return window.I18N ? window.I18N.t(k) : k; };
  var f = function (n, d) { return window.I18N ? window.I18N.fmt(n, d) : n.toFixed(d); };

  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function rgb(hex) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex.replace(/./g, '$&$&');
    var n = parseInt(hex, 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  function persp(fy, a, n, fa) {
    var q = 1 / Math.tan(fy / 2), nf = 1 / (n - fa);
    return [q / a, 0, 0, 0, 0, q, 0, 0, 0, 0, (fa + n) * nf, -1, 0, 0, 2 * fa * n * nf, 0];
  }
  function lookAt(e, c, u) {
    var z = norm([e[0] - c[0], e[1] - c[1], e[2] - c[2]]), x = norm(cross(u, z)), y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -dot(x, e), -dot(y, e), -dot(z, e), 1];
  }
  function mul(a, b) {
    var o = new Array(16);
    for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) {
      var s = 0;
      for (var k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k];
      o[i * 4 + j] = s;
    }
    return o;
  }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function ease(k) { return 1 - Math.pow(1 - k, 3); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function orbit(target, view, onChange) {
    var drag = null;
    target.addEventListener('pointerdown', function (e) {
      drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch };
      target.setPointerCapture(e.pointerId);
    });
    target.addEventListener('pointermove', function (e) {
      if (!drag) return;
      view.yaw = drag.yaw - (e.clientX - drag.x) * 0.008;
      view.pitch = clamp(drag.pitch + (e.clientY - drag.y) * 0.006, view.min, view.max);
      target.classList.add('is-drag');
      onChange();
    });
    function end() { drag = null; target.classList.remove('is-drag'); }
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
  }
  function visible(el, cb) {
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(function (es) { cb(es[0].isIntersecting); }, { threshold: 0.1 }).observe(el);
  }

  /* ---- scene: geometria fissa, campi caricati a richiesta ----------------------------------- */
  var SCENES = {
    wake: { file: 'engine-wake.bin', Lx: 3.4, H: 0.42, iso: 5, anim: true, home: { yaw: -0.38, pitch: 0.6, dist: 4.3 } },
    cav: { file: 'engine-cav.bin', Lx: 2.2, H: 0.5, iso: 0, modes: ['psi', 'speed', 'vort'], mode: 'psi', home: { yaw: -0.5, pitch: 0.62, dist: 4.0 } },
    topo: { file: 'engine-topo.bin', Lx: 3.2, H: 0.34, iso: 0, home: { yaw: -0.4, pitch: 0.78, dist: 4.3 } }
  };

  function init() {
    var root = document.querySelector('.engine');
    if (!root) return;
    var stage = root.querySelector('.field3d__stage');
    var back = root.querySelector('.field3d__back'), glc = root.querySelector('.field3d__gl');
    var front = root.querySelector('.field3d__front');
    var tabs = root.querySelectorAll('[data-scene]');
    var modeBox = root.querySelector('.engine__modes'), playBtn = root.querySelector('.engine__play');
    var slider = root.querySelector('.field3d__range'), out = root.querySelector('.field3d__out');
    var ctl = root.querySelector('.field3d__ctl');
    var caps = root.querySelectorAll('[data-cap]');
    var gl = glc.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) { root.classList.add('no-3d'); return; }

    var meta = null, cur = null, col = {}, prog, loc = {};
    var view = { yaw: -0.4, pitch: 0.6, min: 0.1, max: 1.45, dist: 4.3 };
    var mvp = null, cssW = 0, cssH = 0, dpr = 1, queued = false, onScreen = false;
    var playing = false, last = 0;

    function colors() {
      col = {
        neg: rgb(css('--s1')), pos: rgb(css('--s2')), mid: rgb(css('--surface')),
        line: rgb(css('--bg')), body: rgb(css('--ink-2')), ink: css('--ink'), ink2: css('--ink-2'),
        muted: css('--muted'), rule: css('--rule'), rule2: css('--rule-strong'),
        sNeg: css('--s1'), sPos: css('--s2'), sMid: css('--surface'), dark: !!(darkMQ && darkMQ.matches)
      };
    }

    function shader(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    function setupProgram() {
      prog = gl.createProgram();
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, [
        '#version 300 es',
        'in vec3 aP; in vec3 aN; in float aU; uniform mat4 uM;',
        'out vec3 vN; out float vU; out vec3 vP;',
        'void main(){ vN=aN; vU=aU; vP=aP; gl_Position=uM*vec4(aP,1.0); }'].join('\n')));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, [
        '#version 300 es',
        'precision highp float;',
        'in vec3 vN; in float vU; in vec3 vP; out vec4 o;',
        'uniform vec3 uNeg, uMid, uPos, uLine, uBody, uE; uniform float uAmb, uIso, uSpec;',
        'void main(){',
        '  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;',
        /* luce: ambiente emisferico (cielo/suolo), diffusa, speculare Blinn-Phong e un filo di rim */
        '  vec3 L=normalize(vec3(-0.35,1.0,0.55)), V=normalize(uE-vP), Hh=normalize(L+V);',
        '  float d=max(dot(n,L),0.0), hemi=0.82+0.18*n.y;',
        '  float l=uAmb*hemi+(1.0-uAmb)*d;',
        /* speculare anti-aliasing: dove la normale cambia più in fretta di un pixel il riflesso si spegne,
           così il rumore fine del campo non diventa granulato luccicante */
        '  float sp=uSpec*pow(max(dot(n,Hh),0.0),56.0)*step(0.0,d)*clamp(1.0-6.0*length(fwidth(n)),0.0,1.0);',
        '  float rim=pow(1.0-max(dot(n,V),0.0),3.0)*0.10;',
        '  if(vU>1.5){ o=vec4(uBody*(0.55+0.45*l)+sp+rim,1.0); return; }',
        '  float s=clamp(vU,-1.0,1.0);',
        '  vec3 c = s<0.0 ? mix(uMid,uNeg,-s) : mix(uMid,uPos,s);',
        '  c=c*l+sp+rim*c;',
        '  if(uIso>0.0){',
        '    float v=vU*uIso, w=fwidth(v);',
        '    float a=(1.0-clamp(abs(fract(v+0.5)-0.5)/max(w,1e-4)-0.5,0.0,1.0))*step(w,0.35)*step(0.06,abs(vU))*0.5;',
        '    c=mix(c,uLine,a);',
        '  }',
        '  o=vec4(c,1.0);',
        '}'].join('\n')));
      gl.linkProgram(prog);
      ['uM', 'uNeg', 'uMid', 'uPos', 'uLine', 'uBody', 'uAmb', 'uIso', 'uE', 'uSpec'].forEach(function (n) { loc[n] = gl.getUniformLocation(prog, n); });
    }

    /* griglia nx × ny: righe j crescenti = verso il fondo (z negativo), così il coperchio della cavità sta in fondo */
    function build(sc, nx, ny, body) {
      sc.nx = nx; sc.ny = ny;
      sc.Lz = sc.Lx * (ny - 1) / (nx - 1);
      var nv = nx * ny;
      sc.P = new Float32Array(nv * 3); sc.N = new Float32Array(nv * 3); sc.A = new Float32Array(nv);
      var segs = body ? 40 : 0, extra = body ? (segs + 1) * 2 + (segs + 2) : 0, total = nv + extra;
      var Pf = new Float32Array(total * 3), Nf = new Float32Array(total * 3), Af = new Float32Array(total);
      var i, j, k;
      for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
        k = j * nx + i;
        Pf[k * 3] = (i / (nx - 1) - 0.5) * sc.Lx; Pf[k * 3 + 2] = (0.5 - j / (ny - 1)) * sc.Lz;
      }
      var ids = [];
      for (j = 0; j < ny - 1; j++) for (i = 0; i < nx - 1; i++) {
        var a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
        ids.push(a, b, c, b, d, c);
      }
      sc.nSurf = ids.length;
      if (body) {
        var cx = (body.cx / (nx - 1) - 0.5) * sc.Lx, cz = (0.5 - body.cy / (ny - 1)) * sc.Lz;
        var rr = body.r * sc.Lx / (nx - 1), y0 = -0.06, y1 = sc.H * 1.15, base = nv;
        for (k = 0; k <= segs; k++) {
          var an = k / segs * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an);
          [[y0, base + k * 2], [y1, base + k * 2 + 1]].forEach(function (p) {
            Pf[p[1] * 3] = cx + rr * ca; Pf[p[1] * 3 + 1] = p[0]; Pf[p[1] * 3 + 2] = cz + rr * sa;
            Nf[p[1] * 3] = ca; Nf[p[1] * 3 + 1] = 0; Nf[p[1] * 3 + 2] = sa; Af[p[1]] = 2;
          });
        }
        for (k = 0; k < segs; k++) {
          var q = base + k * 2;
          ids.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
        }
        var cap = base + (segs + 1) * 2;
        Pf[cap * 3] = cx; Pf[cap * 3 + 1] = y1; Pf[cap * 3 + 2] = cz; Nf[cap * 3 + 1] = 1; Af[cap] = 2;
        for (k = 0; k <= segs; k++) {
          var an2 = k / segs * Math.PI * 2, p2 = cap + 1 + k;
          Pf[p2 * 3] = cx + rr * Math.cos(an2); Pf[p2 * 3 + 1] = y1; Pf[p2 * 3 + 2] = cz + rr * Math.sin(an2);
          Nf[p2 * 3 + 1] = 1; Af[p2] = 2;
        }
        for (k = 0; k < segs; k++) ids.push(cap, cap + 2 + k, cap + 1 + k);
        sc.body = { cx: cx, cz: cz, r: rr, top: y1 };
      }
      sc.nIdx = ids.length;
      sc.Pf = Pf; sc.Nf = Nf; sc.Af = Af; sc.nv = nv;
      sc.vao = gl.createVertexArray();
      gl.bindVertexArray(sc.vao);
      sc.bufs = {};
      [['aP', Pf, 3], ['aN', Nf, 3], ['aU', Af, 1]].forEach(function (s) {
        var bf = gl.createBuffer(), l = gl.getAttribLocation(prog, s[0]);
        gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.bufferData(gl.ARRAY_BUFFER, s[1], gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s[2], gl.FLOAT, false, 0, 0);
        sc.bufs[s[0]] = bf;
      });
      var ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, nv + extra > 65535 ? new Uint32Array(ids) : new Uint16Array(ids), gl.STATIC_DRAW);
      sc.idxType = nv + extra > 65535 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      sc.idxSize = nv + extra > 65535 ? 4 : 2;
    }

    /* h = altezze in unità mondo, c = valori colore in [−1, 1]; ricalcola le normali e carica i buffer */
    function upload(sc, h, c) {
      var nx = sc.nx, ny = sc.ny, Pf = sc.Pf, Nf = sc.Nf, Af = sc.Af;
      var dx = sc.Lx / (nx - 1), dz = sc.Lz / (ny - 1);
      for (var j = 0; j < ny; j++) {
        var jm = j ? j - 1 : j, jp = j < ny - 1 ? j + 1 : j;
        for (var i = 0; i < nx; i++) {
          var im = i ? i - 1 : i, ip = i < nx - 1 ? i + 1 : i, k = j * nx + i;
          var gx = (h[j * nx + ip] - h[j * nx + im]) / ((ip - im) * dx);
          var gz = (h[jm * nx + i] - h[jp * nx + i]) / ((jp - jm) * dz);   /* z cresce al diminuire di j */
          var inv = 1 / Math.sqrt(gx * gx + 1 + gz * gz);
          Pf[k * 3 + 1] = h[k];
          Nf[k * 3] = -gx * inv; Nf[k * 3 + 1] = inv; Nf[k * 3 + 2] = -gz * inv;
          Af[k] = c[k];
        }
      }
      gl.bindVertexArray(sc.vao);
      var n3 = sc.nv * 3;
      gl.bindBuffer(gl.ARRAY_BUFFER, sc.bufs.aP); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Pf.subarray(0, n3));
      gl.bindBuffer(gl.ARRAY_BUFFER, sc.bufs.aN); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Nf.subarray(0, n3));
      gl.bindBuffer(gl.ARRAY_BUFFER, sc.bufs.aU); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Af.subarray(0, sc.nv));
    }

    /* ---- campi per scena ------------------------------------------------------------------- */
    function fieldsWake(sc) {
      var m = sc.meta, N = m.nx * m.ny, L = m.T, p = sc.phase % L, a = Math.floor(p), b = (a + 1) % L, mx = p - a;
      var Q = sc.data, h = sc.h || (sc.h = new Float32Array(N)), c = sc.c || (sc.c = new Float32Array(N));
      var oa = a * N, ob = b * N;
      for (var k = 0; k < N; k++) {
        var v = (Q[oa + k] * (1 - mx) + Q[ob + k] * mx) / 32767;
        c[k] = v; h[k] = v * sc.H;
      }
      sc.legend = { lo: '−1', hi: '+1', mid: '0', title: 'ω · D / U', div: true };
      out.textContent = 'Δt · U/D = ' + f(p * m.every * m.u_lb / (2 * m.r), 1);
    }
    function fieldsCav(sc) {
      var m = sc.meta, n = m.n, N = n * n, key = sc.mode, idx = { speed: 0, psi: 1, vort: 2 }[key];
      var sl = sc.data.subarray(idx * N, (idx + 1) * N), h = sc.h || (sc.h = new Float32Array(N)), c = sc.c || (sc.c = new Float32Array(N));
      var div = key !== 'speed';
      for (var k = 0; k < N; k++) {
        var v = sl[k] / 32767;
        c[k] = v; h[k] = (key === 'vort' ? clamp(v, -1, 1) : v) * sc.H * (key === 'speed' ? 0.8 : 1);
      }
      var sc2 = m[key];
      sc.legend = key === 'speed'
        ? { lo: '0', hi: f(sc2.max, 2), mid: '', title: '|u| / U', div: false }
        : { lo: key === 'psi' ? f(-sc2.max, 2) : '−' + f(sc2.max, 0), hi: (key === 'psi' ? '+' + f(sc2.max, 2) : '+' + f(sc2.max, 0)), mid: '0',
          title: key === 'psi' ? 'ψ / (U · L)' : 'ω · L / U', div: true };
      sc.iso = key === 'psi' ? 8 : 0;
    }
    /* densità SIMP nx × ny → griglia F volte più fine: bilineare, 2F² passate binomiali (σ ≈ una cella)
       e smoothstep attorno a ρ = 0.5, così il pezzo si legge come un solido estruso e non a gradini */
    function upTopo(src, nx, ny, F) {
      var ux = (nx - 1) * F + 1, uy = (ny - 1) * F + 1, a = new Float32Array(ux * uy), b = new Float32Array(ux * uy), i, j, k;
      for (j = 0; j < uy; j++) {
        var y = j / F, j0 = Math.min(ny - 2, Math.floor(y)), fy = y - j0;
        for (i = 0; i < ux; i++) {
          var x = i / F, i0 = Math.min(nx - 2, Math.floor(x)), fx = x - i0, o = j0 * nx + i0;
          a[j * ux + i] = ((src[o] * (1 - fx) + src[o + 1] * fx) * (1 - fy) + (src[o + nx] * (1 - fx) + src[o + nx + 1] * fx) * fy) / 255;
        }
      }
      for (var pass = 0; pass < 2 * F * F; pass++) {    /* σ = √(passate / 2) celle fini = F = una cella del solver */
        for (j = 0; j < uy; j++) for (i = 0; i < ux; i++) {
          k = j * ux + i;
          b[k] = (a[k - (i > 0)] + 2 * a[k] + a[k + (i < ux - 1)]) / 4;
        }
        for (j = 0; j < uy; j++) for (i = 0; i < ux; i++) {
          k = j * ux + i;
          a[k] = (b[k - (j > 0) * ux] + 2 * b[k] + b[k + (j < uy - 1) * ux]) / 4;
        }
      }
      for (k = 0; k < a.length; k++) { var s = clamp((a[k] - 0.3) / 0.4, 0, 1); a[k] = s * s * (3 - 2 * s); }
      return { rho: a, ux: ux, uy: uy };
    }
    function fieldsTopo(sc) {
      var N = sc.nx * sc.ny, h = sc.h || (sc.h = new Float32Array(N)), c = sc.c || (sc.c = new Float32Array(N));
      for (var k = 0; k < N; k++) {
        var v = sc.rho[k];
        /* colore pieno già dal piede della parete: il pezzo si legge come un solido, non come una sfumatura */
        c[k] = Math.min(1, v * 6); h[k] = v * sc.H;
      }
      sc.legend = { lo: '0', hi: '1', mid: '', title: 'ρ', div: false };
    }
    var FIELDS = { wake: fieldsWake, cav: fieldsCav, topo: fieldsTopo };

    /* ---- disegno ---------------------------------------------------------------------------- */
    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cssW = stage.clientWidth; cssH = stage.clientHeight;
      [back, glc, front].forEach(function (cv) { cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr); });
    }
    function proj(p) {
      var m = mvp, x = p[0], y = p[1], z = p[2];
      var w = m[3] * x + m[7] * y + m[11] * z + m[15];
      return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 * cssW + cssW / 2,
        -(m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5 * cssH + cssH / 2];
    }
    function path(ctx, pts) {
      ctx.beginPath();
      pts.forEach(function (p, i) { var s = proj(p); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); });
    }
    function text(ctx, p, txt, align, dx, dy) {
      var s = proj(p);
      ctx.textAlign = align || 'center';
      /* alone del colore di fondo: l'etichetta resta leggibile anche sopra la superficie */
      ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = col.sMid;
      ctx.strokeText(txt, s[0] + (dx || 0), s[1] + (dy || 0));
      ctx.fillText(txt, s[0] + (dx || 0), s[1] + (dy || 0));
    }

    function render() {
      if (!cur || !cur.ready || !cssW) return;
      var sc = cur, narrow = cssW < 560;
      if (sc.dirty) { FIELDS[sc.key](sc); upload(sc, sc.h, sc.c); sc.dirty = false; }
      var fov = narrow ? 0.62 : 0.5, aspect = cssW / cssH;
      var R = Math.hypot(sc.Lx, sc.Lz) / 2;
      var dd = Math.max(view.dist, R * 1.08 / (Math.tan(fov / 2) * Math.min(aspect, 1.6)) * (aspect < 1.6 ? 1 : 1));
      var e = [dd * Math.cos(view.pitch) * Math.sin(view.yaw), dd * Math.sin(view.pitch), dd * Math.cos(view.pitch) * Math.cos(view.yaw)];
      mvp = mul(persp(fov, aspect, 0.1, 60), lookAt(e, [0, -0.05, 0], [0, 1, 0]));
      var y0 = -0.1, hx = sc.Lx / 2, hz = sc.Lz / 2;

      /* pavimento con griglia */
      var b = back.getContext('2d');
      b.setTransform(dpr, 0, 0, dpr, 0, 0); b.clearRect(0, 0, cssW, cssH);
      b.lineWidth = 1; b.strokeStyle = col.rule;
      var gx = 8, gz = Math.max(2, Math.round(8 * sc.Lz / sc.Lx));
      for (var g = 0; g <= gx; g++) { path(b, [[-hx + sc.Lx * g / gx, y0, -hz], [-hx + sc.Lx * g / gx, y0, hz]]); b.stroke(); }
      for (g = 0; g <= gz; g++) { path(b, [[-hx, y0, -hz + sc.Lz * g / gz], [hx, y0, -hz + sc.Lz * g / gz]]); b.stroke(); }
      b.strokeStyle = col.rule2;
      path(b, [[-hx, y0, -hz], [hx, y0, -hz], [hx, y0, hz], [-hx, y0, hz], [-hx, y0, -hz]]); b.stroke();

      gl.viewport(0, 0, glc.width, glc.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(prog); gl.bindVertexArray(sc.vao);
      gl.uniformMatrix4fv(loc.uM, false, new Float32Array(mvp));
      gl.uniform3fv(loc.uNeg, col.neg); gl.uniform3fv(loc.uPos, col.pos); gl.uniform3fv(loc.uMid, col.mid);
      gl.uniform3fv(loc.uLine, col.line); gl.uniform3fv(loc.uBody, col.body);
      gl.uniform1f(loc.uAmb, col.dark ? 0.55 : 0.6); gl.uniform1f(loc.uIso, sc.iso || 0);
      gl.uniform3fv(loc.uE, e); gl.uniform1f(loc.uSpec, col.dark ? 0.22 : 0.14);
      gl.drawElements(gl.TRIANGLES, sc.nIdx, sc.idxType, 0);

      /* primo piano: etichette e scala dei colori */
      var c = front.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, cssW, cssH);
      c.font = '500 ' + (narrow ? 10.5 : 12) + 'px "IBM Plex Mono", ui-monospace, monospace';
      c.fillStyle = col.muted; c.textBaseline = 'middle';
      if (sc.key === 'wake') {
        text(c, [-hx, y0, hz], t('js.e_flow') + ' →', 'left', 0, 14);
        if (sc.body) text(c, [sc.body.cx, sc.body.top, sc.body.cz], t('js.e_cyl'), 'center', 0, -12);
      } else if (sc.key === 'cav') {
        text(c, [0, y0, -hz], t('js.e_lid') + ' →', 'center', 0, -12);
      } else {
        text(c, [-hx, y0, 0], t('js.e_fix'), 'right', -10, 0);
        /* il carico agisce nel piano, nel verso −y del solver = verso chi guarda: freccia che parte dal nodo caricato */
        var ya = sc.H * 0.6, a0 = proj([hx, ya, 0]), a1 = proj([hx, ya, hz * 0.9]);
        var vx = a1[0] - a0[0], vy = a1[1] - a0[1], vl = Math.hypot(vx, vy) || 1;
        vx /= vl; vy /= vl;
        c.strokeStyle = col.ink; c.fillStyle = col.ink; c.lineWidth = 2.2;
        c.beginPath(); c.moveTo(a0[0], a0[1]); c.lineTo(a1[0] - vx * 8, a1[1] - vy * 8); c.stroke();
        c.beginPath(); c.moveTo(a1[0], a1[1]);
        c.lineTo(a1[0] - vx * 11 - vy * 5, a1[1] - vy * 11 + vx * 5);
        c.lineTo(a1[0] - vx * 11 + vy * 5, a1[1] - vy * 11 - vx * 5); c.closePath(); c.fill();
        c.font = '600 ' + (narrow ? 11 : 12.5) + 'px "IBM Plex Mono", ui-monospace, monospace';
        c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(t('js.e_load'), a1[0] + 8, a1[1]);
      }
      /* scala dei colori */
      var lg = sc.legend;
      if (lg) {
        var bw = narrow ? 96 : 140, bx = 14, by = cssH - 26, grad = c.createLinearGradient(bx, 0, bx + bw, 0);
        if (lg.div) { grad.addColorStop(0, col.sNeg); grad.addColorStop(0.5, col.sMid); grad.addColorStop(1, col.sPos); }
        else { grad.addColorStop(0, col.sMid); grad.addColorStop(1, col.sPos); }
        c.fillStyle = grad; c.fillRect(bx, by, bw, 8);
        c.strokeStyle = col.rule2; c.lineWidth = 1; c.strokeRect(bx + 0.5, by + 0.5, bw - 1, 7);
        c.fillStyle = col.muted; c.textBaseline = 'alphabetic';
        c.textAlign = 'left'; c.fillText(lg.lo, bx, by - 5);
        c.textAlign = 'right'; c.fillText(lg.hi, bx + bw, by - 5);
        if (lg.mid) { c.textAlign = 'center'; c.fillText(lg.mid, bx + bw / 2, by - 5); }
        c.fillStyle = col.ink2; c.textAlign = 'left'; c.fillText(lg.title, bx + bw + 10, by + 8);
      }
    }
    function draw() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; render(); });
    }

    /* ---- animazione della scia ---------------------------------------------------------------- */
    function tick(now) {
      if (!playing || !onScreen || document.hidden || !cur || cur.key !== 'wake' || !cur.ready) { last = 0; return; }
      var dtm = last ? Math.min(100, now - last) : 0;
      last = now;
      cur.phase = (cur.phase + dtm / 1000 * 6) % cur.meta.T;     /* 6 fotogrammi del solver al secondo */
      slider.value = cur.phase;
      cur.dirty = true; render();
      requestAnimationFrame(tick);
    }
    function setPlaying(on) {
      playing = on;
      playBtn.setAttribute('aria-pressed', String(on));
      playBtn.textContent = on ? t('js.pause') : t('js.play');
      last = 0;
      if (on) requestAnimationFrame(tick);
    }

    /* ---- selezione scena e modo ------------------------------------------------------------------ */
    function buildModes() {
      modeBox.textContent = '';
      var sc = cur;
      if (!sc || !sc.modes) { modeBox.hidden = true; return; }
      modeBox.hidden = false;
      sc.modes.forEach(function (m) {
        var bt = document.createElement('button');
        bt.type = 'button'; bt.setAttribute('data-mode', m);
        bt.setAttribute('aria-pressed', String(m === sc.mode));
        bt.textContent = m === 'psi' ? t('js.e_m_psi') : m === 'speed' ? t('js.e_m_speed') : t('js.e_m_vort');
        bt.addEventListener('click', function () {
          sc.mode = m; sc.dirty = true;
          modeBox.querySelectorAll('button').forEach(function (o) { o.setAttribute('aria-pressed', String(o === bt)); });
          setCaption(); draw();
        });
        modeBox.appendChild(bt);
      });
    }
    function setCaption() {
      caps.forEach(function (p) {
        var k = p.getAttribute('data-cap'), on = k === cur.key || (cur.modes && k === cur.key + '-' + cur.mode);
        p.hidden = !on;
      });
    }
    function load(sc) {
      if (sc.promise) return sc.promise;
      sc.promise = fetch(BASE + sc.file + V).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.arrayBuffer();
      }).then(function (buf) {
        var m = meta[sc.key];
        sc.meta = m;
        if (sc.key === 'wake') {
          sc.data = new Int16Array(buf);
          if (sc.data.length !== m.T * m.nx * m.ny) throw new Error('size');
          build(sc, m.nx, m.ny, { cx: m.cx, cy: m.cy, r: m.r });
          sc.phase = 0;
        } else if (sc.key === 'cav') {
          sc.data = new Int16Array(buf);
          if (sc.data.length !== 3 * m.n * m.n) throw new Error('size');
          build(sc, m.n, m.n, null);
        } else {
          sc.data = new Uint8Array(buf);
          if (sc.data.length !== m.nx * m.ny) throw new Error('size');
          var up = upTopo(sc.data, m.nx, m.ny, Math.max(1, Math.min(4, Math.round(384 / m.nx))));
          sc.rho = up.rho;
          build(sc, up.ux, up.uy, null);
        }
        sc.view = { yaw: sc.home.yaw, pitch: sc.home.pitch, dist: sc.home.dist };
        sc.dirty = true; sc.ready = true;
      });
      return sc.promise;
    }
    function select(key) {
      var sc = SCENES[key];
      sc.key = key;
      tabs.forEach(function (bt) { bt.setAttribute('aria-pressed', String(bt.getAttribute('data-scene') === key)); });
      root.setAttribute('data-active', key);
      load(sc).then(function () {
        if (cur && cur.key === 'wake' && key !== 'wake') setPlaying(false);
        cur = sc;
        view.yaw = sc.home.yaw; view.pitch = sc.home.pitch; view.dist = sc.home.dist;
        var wk = key === 'wake';
        ctl.hidden = !wk; playBtn.hidden = !wk;
        if (wk) { slider.max = sc.meta.T; slider.step = 0.05; slider.value = sc.phase; }
        size(); buildModes(); setCaption(); sc.dirty = true; draw();
        if (wk && !reduced && onScreen && !playing) setPlaying(true);
      }).catch(function () { root.classList.add('no-3d'); });
    }

    /* ---- eventi ---------------------------------------------------------------------------------- */
    tabs.forEach(function (bt) { bt.addEventListener('click', function () { select(bt.getAttribute('data-scene')); }); });
    playBtn.addEventListener('click', function () { setPlaying(!playing); });
    slider.addEventListener('input', function () {
      if (!cur || cur.key !== 'wake') return;
      setPlaying(false);
      cur.phase = +slider.value % cur.meta.T; cur.dirty = true; draw();
    });
    orbit(stage, view, draw);
    stage.addEventListener('dblclick', function () {
      if (!cur) return;
      view.yaw = cur.home.yaw; view.pitch = cur.home.pitch; draw();
    });
    stage.addEventListener('keydown', function (e) {
      var k = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key];
      if (e.key === ' ' && cur && cur.key === 'wake') { e.preventDefault(); setPlaying(!playing); return; }
      if (!k) return;
      e.preventDefault();
      view.yaw += k[0]; view.pitch = clamp(view.pitch + k[1], view.min, view.max); draw();
    });
    glc.addEventListener('webglcontextlost', function (e) { e.preventDefault(); root.classList.add('no-3d'); setPlaying(false); });
    document.addEventListener('langchange', function () {
      if (!cur) return;
      buildModes(); playBtn.textContent = playing ? t('js.pause') : t('js.play'); cur.dirty = true; draw();
    });
    document.addEventListener('visibilitychange', function () { if (playing && !document.hidden) requestAnimationFrame(tick); });

    /* ---- avvio ------------------------------------------------------------------------------------- */
    fetch(BASE + 'engine-meta.json' + V).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (m) {
      meta = m;
      root.classList.add('is-3d');
      colors(); setupProgram(); size();
      setPlaying(false);    /* etichetta e aria-pressed coerenti con lo stato reale (con movimento ridotto resta «Riproduci») */
      if (darkMQ) darkMQ.addEventListener('change', function () { colors(); if (cur) { cur.dirty = true; draw(); } });
      if ('ResizeObserver' in window) new ResizeObserver(function () { size(); render(); }).observe(stage);
      var started = false;
      visible(stage, function (on) {
        onScreen = on;
        if (on && !started) { started = true; select('wake'); }
        else if (on && cur && cur.key === 'wake' && !reduced && !playing && !cur.paused) setPlaying(true);
        else if (!on && playing) setPlaying(false);
      });
      /* niente riavvio automatico dopo una pausa dell'utente */
      playBtn.addEventListener('click', function () { if (cur) cur.paused = !playing; });
    }).catch(function () { root.classList.add('no-3d'); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
