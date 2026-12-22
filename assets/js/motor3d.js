/* Il motore sincrono a magneti interni dell'intestazione, in WebGL2 e senza librerie.
   Geometria: 48 cave, 8 poli, avvolgimento embricato a doppio strato con passo 5. È illustrativa.
   Elettromagnetismo: parametri e perdite di PMSM_traction_50kW dalla libreria della suite motori; la mappa di
   efficienza è l'uscita di ml/motor/efficiency_map.py (48 × 60, quantizzata a 8 bit), non un disegno.
   Il punto di lavoro (id, iq) si ricalcola qui con le stesse equazioni: coppia, limite di corrente, limite di
   tensione, perdita minima. Controllo: node tools/check-motor.js */
(function (root) {
  'use strict';

  /* ---- modello ------------------------------------------------------------------------------- */
  var M = { Rs: 0.012, Ld: 0.00018, Lq: 0.0004, lpm: 0.085, P: 4, I: 180, V: 400 / Math.sqrt(3), B: 0.0005 };
  M.kfe = 0.02 * 50000 / Math.pow(M.P * 6000 * Math.PI / 30, 2);
  var MAP = {"eff":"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","env":[99.89,99.89,99.89,99.89,99.89,99.89,99.89,99.89,99.89,99.89,99.89,99.89,99.89,99.89,99.89,99.89,99.89,99.89,99.89,99.89,98.98,96.29,93.03,89.53,85.33,80.72,75.95,71.04,66.62,61.12,56.55,50.74,44.99,39.05,32.02,24.85,15.61,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],"n0":120.0,"n1":16800.0,"Tmax":99.89,"base":5491.5};
  var NT = 48, NS = 60;

  function envelope(n) {
    var x = Math.max(0, Math.min(NS - 1.001, (n - MAP.n0) / (MAP.n1 - MAP.n0) * (NS - 1))), i = Math.floor(x), k = x - i;
    return MAP.env[i] * (1 - k) + MAP.env[i + 1] * k;
  }
  /* minima perdita che dà la coppia T a n giri/min, dentro i limiti di corrente e tensione */
  function solve(n, T) {
    var wm = n * Math.PI / 30, we = M.P * wm, best = null, N = 360;
    for (var k = 0; k <= N; k++) {
      var id = -M.I * k / N, iq = T / (1.5 * M.P * (M.lpm + (M.Ld - M.Lq) * id));
      var i2 = id * id + iq * iq;
      if (i2 > M.I * M.I * 1.0001) continue;
      var fd = M.Ld * id + M.lpm, fq = M.Lq * iq, v = we * Math.sqrt(fd * fd + fq * fq);
      if (v > M.V * 1.0001) continue;
      var loss = 1.5 * M.Rs * i2 + M.kfe * we * we + M.B * wm * wm;
      if (!best || loss < best.loss) best = { id: id, iq: iq, v: v, loss: loss };
    }
    if (!best) return null;
    best.n = n; best.T = T; best.p = T * wm; best.eta = best.p > 0 ? best.p / (best.p + best.loss) : 0;
    return best;
  }
  function limitTorque(n) {
    var hi = MAP.Tmax, lo = 0;
    if (solve(n, hi)) return hi;
    for (var k = 0; k < 18; k++) { var m = (lo + hi) / 2; if (solve(n, m)) lo = m; else hi = m; }
    return lo;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { solve: solve, limitTorque: limitTorque, MAP: MAP, NT: NT, NS: NS }; return; }

  var doc = root.document, SRC = (root.ROOT || '') + 'assets/js/motor3d.js?v=20261231a', reduced = root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var t = function (k) { return root.I18N ? root.I18N.t(k) : k; };
  var f = function (n, d) { return root.I18N ? root.I18N.fmt(n, d) : n.toFixed(d); };
  function sg(n) { return (n < -0.5 ? '−' : '') + f(Math.abs(n), 0); }
  function css(n) { return getComputedStyle(doc.documentElement).getPropertyValue(n).trim(); }
  function rgb(h) { var n = parseInt(h.replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function mul(a, b) {
    var o = new Float32Array(16);
    for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) for (var k = 0; k < 4; k++) o[i * 4 + j] += a[k * 4 + j] * b[i * 4 + k];
    return o;
  }
  function persp(fy, a, n, fa) { var q = 1 / Math.tan(fy / 2), nf = 1 / (n - fa); return [q / a, 0, 0, 0, 0, q, 0, 0, 0, 0, (fa + n) * nf, -1, 0, 0, 2 * fa * n * nf, 0]; }
  function lookAt(e, c) {
    var z = norm(sub(e, c)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
  }

  /* ---- geometria: ogni pezzo è una lista di triangoli con normale, occlusione e indice di fase --- */
  var TAU = Math.PI * 2, L = 0.55;
  function mesh() { return { v: [] }; }
  function vtx(m, p, n, ao, id) { m.v.push(p[0], p[1], p[2], n[0], n[1], n[2], ao, id); }
  function quad(m, a, b, c, d, n, ao, id) {
    n = n || norm(cross(sub(b, a), sub(d, a))); id = id || 0;
    var o = ao instanceof Array ? ao : [ao, ao, ao, ao];
    vtx(m, a, n, o[0], id); vtx(m, b, n, o[1], id); vtx(m, c, n, o[2], id);
    vtx(m, a, n, o[0], id); vtx(m, c, n, o[2], id); vtx(m, d, n, o[3], id);
  }
  function P(r, a, z) { return [r * Math.cos(a), r * Math.sin(a), z]; }
  /* superficie di rivoluzione liscia da un profilo [(r, z)…] fra gli angoli a0 e a1 */
  function lathe(m, prof, a0, a1, seg, ao) {
    for (var i = 0; i < prof.length - 1; i++) {
      var p = prof[i], q = prof[i + 1], dr = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dr, dz) || 1, nr = dz / l, nz = -dr / l;
      for (var k = 0; k < seg; k++) {
        var a = a0 + (a1 - a0) * k / seg, b = a0 + (a1 - a0) * (k + 1) / seg;
        var na = [nr * Math.cos(a), nr * Math.sin(a), nz], nb = [nr * Math.cos(b), nr * Math.sin(b), nz];
        var A = P(p[0], a, p[1]), B = P(p[0], b, p[1]), C = P(q[0], b, q[1]), D = P(q[0], a, q[1]);
        vtx(m, A, na, ao, 0); vtx(m, B, nb, ao, 0); vtx(m, C, nb, ao, 0);
        vtx(m, A, na, ao, 0); vtx(m, C, nb, ao, 0); vtx(m, D, na, ao, 0);
      }
    }
  }
  function box(m, c, ux, uy, uz, ao) {
    var s = [-1, 1], add = function (a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; };
    [[ux, uy, uz], [uy, uz, ux], [uz, ux, uy]].forEach(function (q) {
      s.forEach(function (k) {
        var o = add(c, q[0], k), n = norm([q[0][0] * k, q[0][1] * k, q[0][2] * k]);
        quad(m, add(add(o, q[1], -1), q[2], -1), add(add(o, q[1], 1), q[2], -1), add(add(o, q[1], 1), q[2], 1), add(add(o, q[1], -1), q[2], 1), n, ao);
      });
    });
  }

  function stator() {
    var m = mesh(), S = 48, p = TAU / S, ro = 1, rs = 0.81, ri = 0.62, tw = 0.044;
    for (var i = 0; i < S; i++) {
      var c = (i + 0.5) * p, h1 = tw / 2 / rs, h0 = tw / 2 / ri * 1.35;              /* dente fra due cave */
      var a = c - p / 2, b = c + p / 2;
      [-L, L].forEach(function (z) {
        var n = [0, 0, z > 0 ? 1 : -1];
        quad(m, P(rs, a, z), P(rs, b, z), P(ro, b, z), P(ro, a, z), n, [0.55, 0.55, 1, 1]);
        quad(m, P(ri, c - h0, z), P(ri, c + h0, z), P(rs, c + h1, z), P(rs, c - h1, z), n, [1, 1, 0.8, 0.8]);
      });
      quad(m, P(ri, c - h0, -L), P(ri, c + h0, -L), P(ri, c + h0, L), P(ri, c - h0, L), [-Math.cos(c), -Math.sin(c), 0], 0.8);
      quad(m, P(ri, c + h0, -L), P(rs, c + h1, -L), P(rs, c + h1, L), P(ri, c + h0, L), [-Math.sin(c), Math.cos(c), 0], [0.7, 0.3, 0.3, 0.7]);
      quad(m, P(ri, c - h0, -L), P(rs, c - h1, -L), P(rs, c - h1, L), P(ri, c - h0, L), [Math.sin(c), -Math.cos(c), 0], [0.7, 0.3, 0.3, 0.7]);
      quad(m, P(rs, a, -L), P(rs, c - h1, -L), P(rs, c - h1, L), P(rs, a, L), [-Math.cos(a), -Math.sin(a), 0], 0.25);
      quad(m, P(rs, c + h1, -L), P(rs, b, -L), P(rs, b, L), P(rs, c + h1, L), [-Math.cos(b), -Math.sin(b), 0], 0.25);
    }
    lathe(m, [[ro, -L], [ro, L]], 0, TAU, 96, 0.9);
    return m;
  }
  /* bobine embricate: lato esterno nella cava c, lato interno nella cava c + 5 */
  function coils() {
    var m = mesh(), S = 48, p = TAU / S, SEQ = [0, 2, 1], SD = 8, AR = 14;
    for (var c = 0; c < S; c++) {
      var id = SEQ[Math.floor(c / 2) % 3] + 1, a = c * p, pts = [], u, k;
      for (k = 0; k <= AR; k++) { u = k / AR; pts.push([0.768 - 0.082 * u, a + 5 * p * u, L + 0.05 + 0.25 * (1 - Math.pow(Math.abs(2 * u - 1), 1.7))]); }
      for (k = 0; k <= AR; k++) { u = k / AR; pts.push([0.686 + 0.082 * u, a + 5 * p * (1 - u), -L - 0.05 - 0.25 * (1 - Math.pow(Math.abs(2 * u - 1), 1.7))]); }
      var n = pts.length, X = pts.map(function (q) { return P(q[0], q[1], q[2]); }), rings = [];
      for (k = 0; k < n; k++) {
        var T = norm(sub(X[(k + 1) % n], X[(k + n - 1) % n])), R = [Math.cos(pts[k][1]), Math.sin(pts[k][1]), 0];
        var d = dot(R, T); R = norm([R[0] - T[0] * d, R[1] - T[1] * d, R[2] - T[2] * d]);
        var Bn = cross(T, R), ring = [];
        for (var s = 0; s <= SD; s++) {
          var g = s / SD * TAU, cg = Math.cos(g), sg = Math.sin(g), nn = norm([0, 1, 2].map(function (j) { return R[j] * cg / 0.033 + Bn[j] * sg / 0.019; }));
          ring.push([[0, 1, 2].map(function (j) { return X[k][j] + R[j] * cg * 0.033 + Bn[j] * sg * 0.019; }), nn]);
        }
        rings.push(ring);
      }
      for (k = 0; k < n; k++) {
        var A = rings[k], B = rings[(k + 1) % n], oa = Math.abs(pts[k][2]) > L + 0.12 ? 1 : 0.6;
        for (s = 0; s < SD; s++) {
          [A[s], A[s + 1], B[s + 1], A[s], B[s + 1], B[s]].forEach(function (q) { vtx(m, q[0], q[1], oa, id); });
        }
      }
    }
    return m;
  }
  function vmag(fn) {
    for (var i = 0; i < 8; i++) [-1, 1].forEach(function (s) {
      var a = i * TAU / 8, w = s * 0.62, cx = 0.452, cy = s * 0.096;                    /* V con vertice verso l'albero */
      var ux = [Math.cos(w), Math.sin(w), 0], uy = [-Math.sin(w), Math.cos(w), 0];
      var rot = function (v) { return [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]]; };
      fn(rot([cx, cy, 0]), rot(ux), rot(uy));
    });
  }
  function sc(v, k) { return [v[0] * k, v[1] * k, v[2] * k]; }
  function magnets() { var m = mesh(); vmag(function (c, x, y) { box(m, c, sc(x, 0.1), sc(y, 0.02), [0, 0, L + 0.012], 1); }); return m; }
  function rotor() { var m = mesh(); lathe(m, [[0.21, -L], [0.603, -L], [0.603, L], [0.21, L]], 0, TAU, 96, 0.95); return m; }
  function pockets() { var m = mesh(); vmag(function (c, x, y) { box(m, c, sc(x, 0.112), sc(y, 0.026), [0, 0, L + 0.004], 0.35); }); return m; }
  function shaft() {
    var m = mesh();
    lathe(m, [[0.001, -1.02], [0.15, -1.02], [0.165, -1.0], [0.165, -0.8], [0.21, -0.78], [0.21, 0.78], [0.165, 0.8], [0.165, 1.06], [0.13, 1.08], [0.13, 1.42], [0.115, 1.44], [0.001, 1.44]], 0, TAU, 48, 1);
    box(m, [0, 0.13, 1.27], [0.028, 0, 0], [0, 0.022, 0], [0, 0, 0.11], 1);
    return m;
  }
  function bearing() {
    var m = mesh(), z = 0.055;
    lathe(m, [[0.17, -z], [0.215, -z], [0.215, z], [0.17, z], [0.17, -z]], 0, TAU, 48, 0.95);
    lathe(m, [[0.285, -z], [0.335, -z], [0.335, z], [0.285, z], [0.285, -z]], 0, TAU, 48, 0.95);
    for (var i = 0; i < 10; i++) {
      var c = P(0.25, i * TAU / 10, 0), N = 8, K = 12, r = 0.036;
      for (var j = 0; j < N; j++) for (var k = 0; k < K; k++) {
        var g = function (jj, kk) { var th = jj / N * Math.PI, ph = kk / K * TAU; return [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)]; };
        [[j, k], [j + 1, k], [j + 1, k + 1], [j, k], [j + 1, k + 1], [j, k + 1]].forEach(function (q) {
          var n = g(q[0], q[1]); vtx(m, [c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r], n, 0.9, 0);
        });
      }
    }
    return m;
  }
  /* carcassa aperta: manca il settore rivolto a chi guarda, così il pacco e le testate restano visibili */
  function housing() {
    var m = mesh(), a0 = 0.62 * Math.PI, a1 = 1.93 * Math.PI, ri = 1.015, ro = 1.075, z0 = -1.02, z1 = 0.96, k;
    lathe(m, [[ri, z1], [ri, z0 + 0.07]], a0, a1, 72, 0.5);
    lathe(m, [[ro, z0], [ro, z1], [ri, z1]], a0, a1, 72, 0.75);
    lathe(m, [[0.34, z0], [ro, z0]], 0, TAU, 72, 0.9);
    lathe(m, [[ro, z0 + 0.07], [0.34, z0 + 0.07], [0.34, z0]], 0, TAU, 72, 0.6);
    lathe(m, [[ro, z0], [ro, z0 + 0.07]], 0, TAU, 72, 0.9);
    [a0, a1].forEach(function (a, i) { var s = i ? 1 : -1; quad(m, P(ri, a, z0), P(ro, a, z0), P(ro, a, z1), P(ri, a, z1), [-Math.sin(a) * s, Math.cos(a) * s, 0], 1); });
    for (k = 0; k <= 34; k++) {
      var a = a0 + 0.03 + (a1 - a0 - 0.06) * k / 34, e = [Math.cos(a), Math.sin(a), 0], tg = [-Math.sin(a), Math.cos(a), 0];
      box(m, sc(e, 1.12).slice(0, 2).concat([-0.06]), sc(e, 0.05), sc(tg, 0.012), [0, 0, 0.84], 0.85);
    }
    return m;
  }

  /* materiale: colore, metallo, rugosità, lamierini; off = spostamento assiale a esploso completo */
  var PARTS = [
    { key: 'housing', geo: housing, col: [0.50, 0.53, 0.57], metal: 0.85, rough: 0.5, off: -2.1, label: 'js.mt_housing', at: [0, 1.17, -0.3] },
    { key: 'stator', geo: stator, col: [0.44, 0.46, 0.49], metal: 0.9, rough: 0.42, lam: 1, off: -0.35, label: 'js.mt_stator', at: [0, 1.0, -0.35] },
    { key: 'coils', geo: coils, col: [0.72, 0.41, 0.24], metal: 0.7, rough: 0.34, off: -0.35, label: 'js.mt_coils', at: [0, 0.77, 0.8] },
    { key: 'rotor', geo: rotor, col: [0.36, 0.38, 0.42], metal: 0.9, rough: 0.4, lam: 1, off: 1.55, spin: 1, label: 'js.mt_rotor', at: [0, 0.6, -0.2] },
    { key: 'pockets', geo: pockets, col: [0.07, 0.075, 0.085], metal: 0.1, rough: 0.9, off: 1.55, spin: 1 },
    { key: 'magnets', geo: magnets, col: [0.80, 0.81, 0.80], metal: 1, rough: 0.22, off: 2.95, spin: 1, label: 'js.mt_magnets', at: [0, 0.56, 0.2] },
    { key: 'shaft', geo: shaft, col: [0.66, 0.68, 0.71], metal: 1, rough: 0.24, off: 2.6, spin: 1, label: 'js.mt_shaft', at: [0, 0.14, 1.36] },
    { key: 'bearA', geo: bearing, col: [0.70, 0.72, 0.75], metal: 1, rough: 0.2, z: 0.9, off: 3.25 },
    { key: 'bearB', geo: bearing, col: [0.70, 0.72, 0.75], metal: 1, rough: 0.2, z: -0.9, off: -0.9 }
  ];

  var VS = '#version 300 es\nin vec3 aP;in vec3 aN;in vec2 aX;uniform mat4 uM;uniform vec2 uR;uniform float uZ;out vec3 vN;out vec3 vP;out vec3 vL;out vec2 vX;' +
    'void main(){mat2 r=mat2(uR.x,uR.y,-uR.y,uR.x);vec3 p=vec3(r*aP.xy,aP.z+uZ);vN=vec3(r*aN.xy,aN.z);vP=p;vL=aP;vX=aX;gl_Position=uM*vec4(p,1.);}';
  var FS = ['#version 300 es', 'precision highp float;',
    'in vec3 vN;in vec3 vP;in vec3 vL;in vec2 vX;out vec4 o;',
    'uniform vec3 uE,uC,uI,uPh[3];uniform float uMet,uRo,uLam,uDark,uCoil;',
    /* studio fotografico procedurale: cielo, terra, un softbox grande, due strisce */
    'float box(vec3 r,vec3 d,float w,float s){float c=dot(r,normalize(d));return smoothstep(w-s,w+s,c);}',
    'vec3 env(vec3 r,float ro){float s=.03+ro*.42;',
    '  vec3 sky=mix(vec3(.62,.66,.72),vec3(.34,.40,.48),uDark),gr=mix(vec3(.34,.33,.32),vec3(.07,.08,.095),uDark);',
    '  vec3 c=mix(gr,sky,smoothstep(-.35-ro*.3,.55+ro*.3,r.y));',
    '  float k=1./(1.+ro*1.6);',
    '  c+=vec3(1.,.97,.93)*2.6*k*box(r,vec3(-.55,.75,.6),.86,s*.5);',
    '  c+=vec3(.75,.86,1.)*1.5*k*box(r,vec3(.95,.15,.25),.90,s*.5);',
    '  c+=vec3(1.)*.7*k*smoothstep(.14+s,.0,abs(r.y-.18))*smoothstep(-.1,.6,-r.x);',
    '  return c;}',
    'void main(){',
    '  vec3 n=normalize(vN),v=normalize(uE-vP);if(dot(n,v)<0.)n=-n;',
    '  vec3 base=uC;float ro=uRo,glow=0.;vec3 pc=vec3(0.);',
    '  if(uCoil>.5){int k=int(vX.y+.5)-1;pc=uPh[k];glow=abs(uI[k]);base=mix(uC*.62,pc*.8,.35+.45*glow);}',
    /* lamierini: righe sottili lungo l'asse, spente quando sono più fitte di un pixel */
    '  if(uLam>.5&&abs(vN.z)<.5){float q=vL.z*70.,w=fwidth(q);float l=smoothstep(.0,.35,abs(fract(q)-.5));base*=mix(.86,1.-.32*(1.-l),clamp(1.3-w,0.,1.));}',
    '  float ao=vX.x,nv=max(dot(n,v),0.);vec3 L1=normalize(vec3(-.55,.75,.6));',
    '  float d=max(dot(n,L1),0.);',
    '  vec3 amb=mix(vec3(.50,.51,.53),vec3(.27,.30,.34),uDark)*(.7+.3*n.y);',
    '  vec3 diff=base*(amb+d*mix(.75,.85,uDark))*(1.-uMet*.55);',
    '  vec3 F0=mix(vec3(.04),base*1.25,uMet),F=F0+(1.-F0)*pow(1.-nv,5.)*(1.-ro*.6);',
    '  vec3 c=(diff+env(reflect(-v,n),ro)*F)*mix(.25,1.,ao);',
    '  c+=pc*glow*glow*mix(.30,.95,uDark)*(.55+.45*ao);',
    '  c=c/(1.+max(max(c.r,c.g),c.b)*.28);',
    '  o=vec4(pow(c,vec3(.86)),1.);}'].join('\n');

  /* disegno del motore: gira in un worker (questo stesso file) oppure, se non si può, nella pagina */
  function Motor(cv) {
    var gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true }), soft = !gl; if (soft) gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true }); if (!gl) throw new Error('webgl2');
    function sh(ty, s) { var x = gl.createShader(ty); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; }
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    var U = {}; ['uM', 'uR', 'uZ', 'uE', 'uC', 'uI', 'uPh', 'uMet', 'uRo', 'uLam', 'uDark', 'uCoil'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    PARTS.forEach(function (p) {
      var a = new Float32Array(p.geo().v); p.n = a.length / 8; p.vao = gl.createVertexArray(); gl.bindVertexArray(p.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
      [['aP', 3, 0], ['aN', 3, 12], ['aX', 2, 24]].forEach(function (s) { var l = gl.getAttribLocation(pr, s[0]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s[1], gl.FLOAT, false, 32, s[2]); });
    });
    var draw = function (m) {
      if (cv.width !== m.W || cv.height !== m.H) { cv.width = m.W; cv.height = m.H; }
      gl.viewport(0, 0, m.W, m.H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      gl.useProgram(pr); gl.uniformMatrix4fv(U.uM, false, m.vp); gl.uniform3fv(U.uE, m.e); gl.uniform3fv(U.uI, m.I); gl.uniform3fv(U.uPh, m.ph); gl.uniform1f(U.uDark, m.dark);
      PARTS.forEach(function (p) {
        gl.uniform2f(U.uR, p.spin ? Math.cos(m.ra) : 1, p.spin ? Math.sin(m.ra) : 0);
        gl.uniform1f(U.uZ, (p.z || 0) + p.off * m.x);
        gl.uniform3fv(U.uC, p.col); gl.uniform1f(U.uMet, p.metal); gl.uniform1f(U.uRo, p.rough); gl.uniform1f(U.uLam, p.lam || 0); gl.uniform1f(U.uCoil, p.key === 'coils' ? 1 : 0);
        gl.bindVertexArray(p.vao); gl.drawArrays(gl.TRIANGLES, 0, p.n);
      });
    };
    draw.soft = soft; return draw;
  }
  if (!doc) {
    var D = null, next = null, wait = false; root.onmessage = function (e) {
      var m = e.data; if (m.cv) { try { D = Motor(m.cv); m.cv.addEventListener('webglcontextlost', function () { root.postMessage({ t: 'lost' }); }); root.postMessage({ t: 'ok', soft: D.soft }); } catch (x) { root.postMessage({ t: 'no' }); } return; }
      /* si disegna solo lo stato più recente: niente coda se la scheda video è lenta */
      next = m; if (!wait && D) { wait = true; var f = function () { wait = false; D(next); }; if (root.requestAnimationFrame) root.requestAnimationFrame(f); else setTimeout(f, 0); }
    }; return;
  }

  function init() {
    var host = doc.querySelector('.motor'); if (!host) return;
    var stage = host.querySelector('.motor__stage'), cv = stage.querySelector('.motor__gl'), fr = stage.querySelector('.motor__front');
    var con = doc.querySelector('.bench'), pad = con.querySelector('.bench__map'), out = con.querySelector('.bench__out');
    var sN = con.querySelector('[data-in="n"]'), sT = con.querySelector('[data-in="t"]'), sX = con.querySelector('[data-in="x"]'), play = con.querySelector('.bench__play');
    var send = null, seenS = true, seenC = true, geom = null, beat = 0, half = 1;
    function dead() { doc.documentElement.classList.add('no-motor'); st.playing = false; send = function () {}; }
    function local() { try { var n = cv.cloneNode(false); cv.replaceWith(n); cv = n; var d = Motor(cv); if (d.soft) { QL = 0.5; half = 2; } send = d; n.addEventListener('webglcontextlost', function (e) { e.preventDefault(); dead(); }); draw(); } catch (e) { dead(); } }
    function engine() {
      if (!root.Worker || !cv.transferControlToOffscreen) return local();
      try {
        var w = new Worker(SRC), ok = false, bad = function () { if (ok) return; ok = true; w.terminate(); local(); }, late = setTimeout(bad, 6000);
        w.onerror = function (e) { if (e.preventDefault) e.preventDefault(); bad(); };
        w.onmessage = function (e) { clearTimeout(late); if (e.data.t === 'ok') { ok = true; if (e.data.soft) { QL = 0.5; half = 2; } send = function (m) { w.postMessage(m); }; size(); draw(); host.classList.add('is-drawn'); } else if (e.data.t === 'no') bad(); else dead(); };
        var o = cv.transferControlToOffscreen(); w.postMessage({ cv: o }, [o]);
      } catch (e) { local(); }
    }

    var HOME = { yaw: 0.66, pitch: 0.3 }, view = { yaw: HOME.yaw, pitch: HOME.pitch };
    var st = { n: 4200, frac: 0.72, ex: reduced ? 0 : 1, th: 0.4, op: null, manual: false, playing: !reduced, on: true, t: 0, intro: reduced ? 1 : 0 };
    var QL = 1, slow = 0, C = {}, w = 0, h = 0, dpr = 1, md = 1, last = 0, raf = 0, NMAX = 9800, mapImg = null;

    function theme() {
      var dark = root.isDark && root.isDark();
      C = { dark: dark ? 1 : 0, ph: [rgb(css('--s1')), rgb(css('--s2')), rgb(css('--s3'))], ink: css('--ink'), muted: css('--muted'), bg: css('--bg'), rule: css('--rule-strong'), surf: css('--surface'), s1: css('--s1') };
      mapImg = null;
    }
    function size() {
      var d0 = Math.min(root.devicePixelRatio || 1, 2), w0 = stage.clientWidth, h0 = stage.clientHeight, W0 = pad.clientWidth, H0 = pad.clientHeight; dpr = Math.min(d0, 1.75) * QL; w = w0; h = h0;
      if (fr.width !== Math.round(w * d0) || fr.height !== Math.round(h * d0)) { fr.width = Math.round(w * d0); fr.height = Math.round(h * d0); } md = d0;
      if (!geom || geom.W !== W0 || geom.H !== H0) { geom = { W: W0, H: H0, l: 34, r: 8, t: 8, b: 22 }; mapImg = null; }
    }
    function ez(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

    function operate() {
      var lim = limitTorque(st.n);
      st.op = solve(st.n, Math.min(lim, Math.max(1, st.frac * lim)) * 0.9995) || st.op;
    }
    function currents() {
      var th = st.th * M.P, o = st.op, al = o.id * Math.cos(th) - o.iq * Math.sin(th), be = o.id * Math.sin(th) + o.iq * Math.cos(th);
      return [al, -al / 2 + Math.sqrt(3) / 2 * be, -al / 2 - Math.sqrt(3) / 2 * be];
    }

    function draw() {
      if (!w || !st.op) return;
      var x = st.ex, asp = w / h, fov = 0.46;
      var need = Math.max((1.35 + 0.1 * x) / Math.tan(fov / 2), (1.62 + 2.3 * x) / (Math.tan(fov / 2) * asp));
      var ctr = [0, 0, 0.18 + 0.5 * x], cp = Math.cos(view.pitch);
      var yaw = view.yaw + x * 0.36, e = [ctr[0] + need * cp * Math.sin(yaw), need * Math.sin(view.pitch), ctr[2] + need * cp * Math.cos(yaw)];
      var vp = mul(persp(fov, asp, 0.1, 80), lookAt(e, ctr)), i = currents(), I = i.map(function (q) { return q / M.I; });
      if (send) send({ W: Math.round(w * dpr), H: Math.round(h * dpr), x: x, vp: vp, e: e, I: I, ph: [].concat(C.ph[0], C.ph[1], C.ph[2]), dark: C.dark, ra: st.th + Math.PI / 8 });  /* asse d: 90° elettrici oltre l'asse della cava 0 */
      var al = clamp((x - 0.62) / 0.3, 0, 1); if (!al && !st.lab) return; st.lab = al > 0;
      var g = fr.getContext('2d'); g.setTransform(md, 0, 0, md, 0, 0); g.clearRect(0, 0, w, h);
      if (al > 0) {
        g.globalAlpha = al; g.font = '500 ' + (w < 520 ? 10.5 : 12.5) + 'px "Hanken Grotesk", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        PARTS.forEach(function (p, k) {
          if (!p.label) return;
          var q = [p.at[0], p.at[1], p.at[2] + (p.z || 0) + p.off * x], W = vp[3] * q[0] + vp[7] * q[1] + vp[11] * q[2] + vp[15];
          var sx = ((vp[0] * q[0] + vp[4] * q[1] + vp[8] * q[2] + vp[12]) / W * 0.5 + 0.5) * w, sy = (0.5 - (vp[1] * q[0] + vp[5] * q[1] + vp[9] * q[2] + vp[13]) / W * 0.5) * h;
          var ly = sy - (k % 2 ? 34 : 18), s = t(p.label), half = g.measureText(s).width / 2 + 4;
          g.strokeStyle = C.muted; g.lineWidth = 1; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx, ly + 4); g.stroke();
          g.fillStyle = C.ink; g.fillText(s, clamp(sx, half, w - half), ly);
        });
        g.globalAlpha = 1;
      }
    }

    /* ---- mappa di efficienza: bande come nei datasheet ----------------------------------------- */
    var BANDS = [50, 80, 88, 92, 94, 96, 97], raw = root.atob(MAP.eff);
    /* solo per il disegno: media 5 × 5 pesata, così le bande non mostrano i gradini della griglia di Python */
    var smooth = (function () {
      var o = new Float32Array(NT * NS);
      for (var j = 0; j < NT; j++) for (var i = 0; i < NS; i++) {
        if (!raw.charCodeAt(j * NS + i)) continue; var s = 0, wt = 0;
        for (var dj = -2; dj <= 2; dj++) for (var di = -2; di <= 2; di++) {
          var y = j + dj, x = i + di; if (y < 1 || y >= NT || x < 0 || x >= NS) continue; var z = raw.charCodeAt(y * NS + x); if (!z) continue;
          var k = (3 - Math.abs(di)) * (3 - Math.abs(dj)); s += k * (50 + (z - 1) / 254 * 50); wt += k;
        }
        o[j * NS + i] = wt ? s / wt : 0;
      }
      return o;
    })();
    function mapGeom() { return geom; }
    function drawMap() {
      var q = mapGeom(), g = pad.getContext('2d'), iw = q.W - q.l - q.r, ih = q.H - q.t - q.b; if (iw < 20) return;
      if (!mapImg) {
        mapImg = doc.createElement('canvas'); pad.width = mapImg.width = Math.round(q.W * md); pad.height = mapImg.height = Math.round(q.H * md);
        var m = mapImg.getContext('2d'), IW = Math.round(iw * md), IH = Math.round(ih * md), im = m.createImageData(IW, IH), a = rgb(C.surf), b = C.ph[0];
        var env = new Float32Array(IW), dt = im.data; for (var x = 0; x < IW; x++) env[x] = envelope(x / IW * NMAX);
        for (var y = 0; y < IH; y++) for (x = 0; x < IW; x++) {
          var n = x / IW * NMAX, T = (1 - y / IH) * MAP.Tmax * 1.04; if (T > env[x]) continue;
          var u = clamp((n - MAP.n0) / (MAP.n1 - MAP.n0) * (NS - 1), 0, NS - 1.001), v = clamp(T / MAP.Tmax * NT - 0.5, 1, NT - 1.001);
          var i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0, q0 = j0 * NS + i0, s = 0, wt = 0, z, g0;
          if ((z = smooth[q0])) { g0 = (1 - fu) * (1 - fv); s += z * g0; wt += g0; } if ((z = smooth[q0 + 1])) { g0 = fu * (1 - fv); s += z * g0; wt += g0; }
          if ((z = smooth[q0 + NS])) { g0 = (1 - fu) * fv; s += z * g0; wt += g0; } if ((z = smooth[q0 + NS + 1])) { g0 = fu * fv; s += z * g0; wt += g0; }
          if (!wt) continue;
          var ef = s / wt, bd = 0; while (bd < BANDS.length && ef >= BANDS[bd]) bd++;
          var k = 0.12 + 0.88 * bd / BANDS.length, o = (y * IW + x) * 4;
          for (var c = 0; c < 3; c++) dt[o + c] = 255 * (a[c] + (b[c] - a[c]) * k); dt[o + 3] = 255;
        }
        m.putImageData(im, Math.round(q.l * md), Math.round(q.t * md)); m.scale(md, md);
        m.strokeStyle = C.ink; m.lineWidth = 1.5; m.beginPath();
        for (x = 0; x <= iw; x += 2) { var ye = q.t + ih * (1 - envelope(x / iw * NMAX) / (MAP.Tmax * 1.04)); if (x) m.lineTo(q.l + x, ye); else m.moveTo(q.l, ye); } m.stroke();
        m.fillStyle = C.muted; m.font = '500 10.5px "IBM Plex Mono", monospace'; m.textAlign = 'right'; m.textBaseline = 'middle';
        [0, 50, 100].forEach(function (T) { m.fillText(String(T), q.l - 6, q.t + ih * (1 - T / (MAP.Tmax * 1.04))); });
        m.textAlign = 'center'; m.textBaseline = 'top'; [0, 3000, 6000, 9000].forEach(function (n) { m.fillText(f(n, 0), q.l + iw * n / NMAX + (n ? 0 : 6), q.H - q.b + 7); });
      }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, pad.width, pad.height); g.drawImage(mapImg, 0, 0); g.setTransform(md, 0, 0, md, 0, 0);
      var px = q.l + iw * st.op.n / NMAX, py = q.t + ih * (1 - st.op.T / (MAP.Tmax * 1.04));
      g.beginPath(); g.arc(px, py, 6, 0, TAU); g.fillStyle = css('--s2'); g.fill(); g.lineWidth = 2; g.strokeStyle = C.bg; g.stroke();
    }
    var cells = {};
    function readout() {
      var o = st.op, v = { eta: f(o.eta * 100, 1) + ' %', p: f(o.p / 1000, 1) + ' kW', n: f(o.n, 0), t: f(o.T, 0) + ' Nm', id: sg(o.id) + ' A', iq: f(o.iq, 0) + ' A', v: f(o.v, 0) + ' V' };
      Object.keys(v).forEach(function (k) { var el = cells[k] || (cells[k] = out.querySelector('[data-o="' + k + '"]')); if (el && el.textContent !== v[k]) el.textContent = v[k]; });
      out.classList.toggle('is-fw', o.v > M.V * 0.985);
    }
    function syncInputs() { sN.value = Math.round(st.n); sT.value = Math.round(st.frac * 100); sX.value = Math.round(st.ex * 100); }
    function refresh() { operate(); draw(); drawMap(); readout(); }
    /* a ogni fotogramma il motore; mappa, numeri e cursori un fotogramma su tre e solo se si vedono */
    function step() { operate(); if (seenS && beat % half === 0) draw(); if (seenC && beat % 3 === 0) { drawMap(); readout(); if (!st.manual && st.playing) { sN.value = Math.round(st.n); sT.value = Math.round(st.frac * 100); } } beat++; }

    /* ciclo di guida finché nessuno tocca i comandi: spunto, accelerazione sull'inviluppo, crociera, rilascio */
    var CYC = [[0, 900, 0.95], [5, 5200, 1], [9, 8200, 1], [12, 6400, 0.45], [17, 3000, 0.3], [20, 900, 0.95]];
    function cycle(tt) {
      tt %= 20; for (var k = 0; k < CYC.length - 1; k++) if (tt <= CYC[k + 1][0]) { var a = CYC[k], b = CYC[k + 1], u = (tt - a[0]) / (b[0] - a[0]); u = u * u * (3 - 2 * u); st.n = a[1] + (b[1] - a[1]) * u; st.frac = a[2] + (b[2] - a[2]) * u; return; }
    }
    function tick(now) {
      raf = 0; if (!st.on || doc.hidden) { last = 0; return; }
      var ms = last ? now - last : 0, dt = Math.min(0.05, ms / 1000); last = now;
      if (ms > 30 && ms < 400) { if (++slow > 24 && QL > 0.5) { QL = Math.max(0.5, QL - 0.17); slow = 0; size(); } } else if (slow) slow--;
      if (st.intro < 1) { st.intro = Math.min(1, st.intro + dt / 2.6); if (!st.touchX) { st.ex = 1 - ez(clamp((st.intro - 0.15) / 0.85, 0, 1)); sX.value = Math.round(st.ex * 100); } }
      if (st.playing) {
        if (!st.manual) { st.t += dt; cycle(st.t); }
        st.th += st.n * Math.PI / 30 / 600 * dt;
      }
      step();
      if (st.playing || st.intro < 1) kick();
    }
    function kick() { if (!raf) raf = requestAnimationFrame(tick); }
    function setPlay(p) { st.playing = p; last = 0; play.textContent = t(p ? 'js.pause' : 'js.play'); play.setAttribute('aria-pressed', String(!p)); if (p) kick(); }

    sN.max = NMAX;
    sN.addEventListener('input', function () { st.manual = true; st.n = +sN.value; refresh(); });
    sT.addEventListener('input', function () { st.manual = true; st.frac = +sT.value / 100; refresh(); });
    sX.addEventListener('input', function () { st.touchX = true; st.ex = +sX.value / 100; draw(); });
    play.addEventListener('click', function () { if (!st.playing) st.manual = false; setPlay(!st.playing); });
    function pick(e) {
      var b = pad.getBoundingClientRect(), q = mapGeom();
      st.manual = true; st.n = clamp((e.clientX - b.left - q.l) / (q.W - q.l - q.r), 0.02, 1) * NMAX;
      var T = (1 - (e.clientY - b.top - q.t) / (q.H - q.t - q.b)) * MAP.Tmax * 1.04, lim = limitTorque(st.n);
      st.frac = lim > 0 ? clamp(T / lim, 0.02, 1) : 0.02; syncInputs(); refresh();
    }
    pad.addEventListener('pointerdown', function (e) { pad.setPointerCapture(e.pointerId); pick(e); });
    pad.addEventListener('pointermove', function (e) { if (e.buttons) pick(e); });
    /* scorrendo il motore si apre; se il visitatore usa il cursore, comanda lui */
    var sq = 0; if (!reduced) root.addEventListener('scroll', function () {
      if (sq || st.touchX || st.intro < 1) return; sq = requestAnimationFrame(function () { sq = 0; var x = ez(clamp((root.scrollY - 40) / Math.max(360, h * 0.85), 0, 1)); if (Math.abs(x - st.ex) < 0.002) return; st.ex = x; sX.value = Math.round(x * 100); if (!st.playing) draw(); });
    }, { passive: true });
    var dr = null;
    stage.addEventListener('pointerdown', function (e) { dr = [e.clientX, e.clientY, view.yaw, view.pitch]; stage.setPointerCapture(e.pointerId); stage.classList.add('is-drag'); });
    stage.addEventListener('pointermove', function (e) { if (!dr) return; view.yaw = dr[2] - (e.clientX - dr[0]) * 0.008; view.pitch = clamp(dr[3] + (e.clientY - dr[1]) * 0.006, -0.9, 1.3); draw(); });
    ['pointerup', 'pointercancel'].forEach(function (n) { stage.addEventListener(n, function () { dr = null; stage.classList.remove('is-drag'); }); });
    stage.addEventListener('dblclick', function () { view.yaw = HOME.yaw; view.pitch = HOME.pitch; draw(); });
    stage.addEventListener('keydown', function (e) {
      var k = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key]; if (!k) return;
      e.preventDefault(); view.yaw += k[0]; view.pitch = clamp(view.pitch + k[1], -0.9, 1.3); draw();
    });
    root.addEventListener('themechange', function () { theme(); mapImg = null; refresh(); });
    doc.addEventListener('langchange', function () { mapImg = null; play.textContent = t(st.playing ? 'js.pause' : 'js.play'); refresh(); });
    doc.addEventListener('visibilitychange', function () { if (!doc.hidden) kick(); });
    theme(); size(); operate(); draw(); readout(); syncInputs(); setPlay(st.playing); engine(); kick(); seenC = false; setTimeout(function () { drawMap(); }, 60);
    if ('ResizeObserver' in root) new ResizeObserver(function () { size(); refresh(); }).observe(host);
    if ('IntersectionObserver' in root) {
      var seen = {}; var io = new IntersectionObserver(function (es) { es.forEach(function (e) { seen[e.target.className] = e.isIntersecting; if (e.target === con) seenC = e.isIntersecting; else seenS = e.isIntersecting; }); st.on = Object.keys(seen).some(function (k) { return seen[k]; }); if (st.on) kick(); }, { threshold: 0.05 });
      io.observe(stage); io.observe(con);
    }
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { mapImg = null; refresh(); });
    root.__motor = { state: st, view: view, draw: refresh };
  }
  function start() { try { init(); } catch (e) { doc.documentElement.classList.add('no-motor'); if (root.console) console.error(e); } }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
