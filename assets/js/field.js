/* Sfondo «campo»: una sola nuvola di punti che cambia forma con la sezione che stai leggendo.
   Le forme sono calcolate qui, non sono immagini: linee di flusso di una macchina a 8 poli, piste di un
   circuito stampato, rete neurale, avvolgimento toroidale, scia di von Kármán (linee di corrente della
   doppia fila di vortici), equazione del calore, tre fasi nello spazio, coppia di ingranaggi, rete di agenti.
   Una chiamata di disegno per fotogramma: il movimento sta nello shader. Questo file gira due volte: nella pagina
   (scelta dello sfondo, eventi) e in un worker, che calcola le forme e disegna senza fermare lo scorrimento. */
(function (self) {
  'use strict';
  var TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
  var seed = 7; function R() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  /* ---- forme: ogni linea è un elenco di punti; col = indice del colore ------------------------------ */
  function pack(lines, N) {           /* distribuisce N punti in proporzione alla lunghezza delle linee */
    var tot = 0, i, o = new Float32Array(N * 4), n = 0;
    lines.forEach(function (l) { l.L = [0]; for (i = 1; i < l.p.length; i++) l.L.push(l.L[i - 1] + Math.hypot(l.p[i][0] - l.p[i - 1][0], l.p[i][1] - l.p[i - 1][1], l.p[i][2] - l.p[i - 1][2])); l.len = l.L[l.L.length - 1] * (l.k || 1); tot += l.len; });
    var acc = 0;
    lines.forEach(function (l) {
      acc += l.len; var end = Math.round(acc / tot * N), m = end - n, j = 0;
      for (var q = 0; q < m; q++) {
        var s = (q + 0.5) / m * l.L[l.L.length - 1]; while (j < l.L.length - 2 && l.L[j + 1] < s) j++;
        var u = (s - l.L[j]) / Math.max(1e-6, l.L[j + 1] - l.L[j]), a = l.p[j], b = l.p[j + 1];
        o[n * 4] = a[0] + (b[0] - a[0]) * u; o[n * 4 + 1] = a[1] + (b[1] - a[1]) * u; o[n * 4 + 2] = a[2] + (b[2] - a[2]) * u;
        o[n * 4 + 3] = l.c + Math.min(0.999, (q + 0.5) / m); n++;
      }
    });
    /* mescola: durante il passaggio i punti arrivano da tutta la figura */
    for (i = N - 1; i > 0; i--) { var r = Math.floor(R() * (i + 1)); for (var k = 0; k < 4; k++) { var x = o[i * 4 + k]; o[i * 4 + k] = o[r * 4 + k]; o[r * 4 + k] = x; } }
    return o;
  }
  var FORM = {
    /* A = r^4 cos 4θ dentro il raggio 1, r^-4 cos 4θ fuori: ogni curva è una linea di flusso chiusa */
    flux: function () {
      var L = []; [-0.42, -0.14, 0.14, 0.42].forEach(function (z) { [0.03, 0.12, 0.28, 0.48, 0.7, 0.88].forEach(function (c) { for (var k = 0; k < 8; k++) {
        var m = Math.acos(c) / 4, p = [], i, a, r; for (i = 0; i <= 40; i++) { a = -m + 2 * m * i / 40; r = Math.pow(c / Math.max(c, cos(4 * a)), 0.25); a += k * TAU / 8; p.push([r * cos(a), r * sin(a), z]); }
        for (i = 40; i >= 0; i--) { a = -m + 2 * m * i / 40; r = Math.pow(Math.max(c, cos(4 * a)) / c, 0.25); a += k * TAU / 8; p.push([r * cos(a), r * sin(a), z]); }
        if (k % 2) p.reverse(); L.push({ p: p, c: k % 2 });
      } }); }); return L;
    },
    pcb: function () {
      var L = [], D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], g = 0.075, i, k;
      for (i = 0; i < 120; i++) {
        var x = Math.round((R() * 5 - 2.5) / g) * g, y = Math.round((R() * 3.4 - 1.7) / g) * g, d = Math.floor(R() * 4) * 2, p = [[x, y, 0]], n = 2 + Math.floor(R() * 4);
        for (k = 0; k < n; k++) { var l = (3 + Math.floor(R() * 10)) * g; x += D[d][0] * l; y += D[d][1] * l; p.push([x, y, 0]); d = (d + (R() < 0.5 ? 1 : 7)) % 8; }
        L.push({ p: p, c: i % 5 === 0 ? 1 : i % 3 === 0 ? 0 : 2 }); [p[0], p[p.length - 1]].forEach(function (q) { var c = []; for (var j = 0; j <= 10; j++) c.push([q[0] + 0.024 * cos(j * TAU / 10), q[1] + 0.024 * sin(j * TAU / 10), 0]); L.push({ p: c, c: 1, k: 1.6 }); });
      }
      [[-1.3, 0.55, 0.42], [0.75, -0.35, 0.55], [1.7, 0.85, 0.3], [-0.7, -0.95, 0.3]].forEach(function (b) {
        [0, 0.07].forEach(function (z) { L.push({ p: [[b[0] - b[2] / 2, b[1] - b[2] / 2, z], [b[0] + b[2] / 2, b[1] - b[2] / 2, z], [b[0] + b[2] / 2, b[1] + b[2] / 2, z], [b[0] - b[2] / 2, b[1] + b[2] / 2, z], [b[0] - b[2] / 2, b[1] - b[2] / 2, z]], c: 0, k: 2 }); });
        for (k = 0; k < 9; k++) { var u = (k / 8 - 0.5) * b[2] * 0.86; [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(function (q) { var a = [b[0] + (q[0] ? q[0] * b[2] / 2 : u), b[1] + (q[1] ? q[1] * b[2] / 2 : u), 0.03]; L.push({ p: [a, [a[0] + q[0] * 0.07, a[1] + q[1] * 0.07, 0]], c: 1, k: 2 }); }); }
      }); return L;
    },
    net: function () {
      var n = [6, 10, 13, 13, 10, 5], A = n.map(function (m, l) { var o = []; for (var i = 0; i < m; i++) o.push([(l - 2.5) * 0.82, (i - (m - 1) / 2) * 0.2, sin(i * 2.4 + l) * 0.42]); return o; }), L = [];
      A.forEach(function (a, l) {
        a.forEach(function (p, i) {
          for (var r = 0; r < 3; r++) { var c = [], e = r * 1.05; for (var j = 0; j <= 12; j++) { var h = j * TAU / 12; c.push([p[0] + 0.036 * cos(h) * cos(e), p[1] + 0.036 * sin(h), p[2] + 0.036 * cos(h) * sin(e)]); } L.push({ p: c, c: l % 3, k: 2.2 }); }
          if (l < 5) A[l + 1].forEach(function (q) { if (R() < 0.34) L.push({ p: [p, q], c: i % 2 ? 0 : 1, k: 0.55 }); });
        });
      }); return L;
    },
    torus: function () {
      var L = [], k, i, a, b; for (k = 0; k < 54; k++) { var p = []; for (i = 0; i <= 34; i++) { b = i / 34 * TAU; a = (k + i / 34) / 54 * TAU; p.push([(1.02 + 0.44 * cos(b)) * cos(a), 0.44 * sin(b), (1.02 + 0.44 * cos(b)) * sin(a)]); } L.push({ p: p, c: Math.floor(k / 9) % 3 }); }
      [0.34, 0.39].forEach(function (r) { for (k = 0; k < 6; k++) { p = []; for (i = 0; i <= 80; i++) { a = i / 80 * TAU; p.push([(1.02 + r * cos(k)) * cos(a), r * sin(k), (1.02 + r * cos(k)) * sin(a)]); } L.push({ p: p, c: 2, k: 0.25 }); } }); return L;
    },
    /* due file di vortici puntiformi alternati, passo a, distanza h = 0,281 a */
    street: function () {
      var a = 1.2, h = 0.281 * a, k = TAU / a, L = [], G = 1;
      function v(x, y) { var o = [0, 0]; [[h / 2, -1, 0], [-h / 2, 1, a / 2]].forEach(function (r) { var X = k * (x - r[2]), Y = k * (y - r[0]), d = Math.cosh(Y) - cos(X) + 0.012; o[0] -= r[1] * G * Math.sinh(Y) / d; o[1] += r[1] * G * sin(X) / d; }); return o; }
      function trace(x, y, z, n, c, m) { var p = [], ds = 0.02; for (var i = 0; i < n; i++) { p.push([x, y, z]); var q = v(x, y), s = Math.hypot(q[0], q[1]) || 1, r = v(x + q[0] / s * ds / 2, y + q[1] / s * ds / 2), u = Math.hypot(r[0], r[1]) || 1; x += r[0] / u * ds; y += r[1] / u * ds; if (Math.abs(y) > 1.5) break; } if (p.length > 6) L.push({ p: p, c: c, k: m }); }
      [-0.24, 0, 0.24].forEach(function (z) { for (var c = -2; c <= 2; c++) { [0.05, 0.1, 0.16, 0.225].forEach(function (r) { var n = Math.round(TAU * r * 1.25 / 0.02); trace(c * a, h / 2 + r, z, n, 0, 1); trace(c * a + a / 2, -h / 2 - r, z, n, 1, 1); }); [0.34, 0.46, 0.6, 0.78, 1].forEach(function (y) { trace(c * a - a / 2, y, z, 90, 2, 0.5); trace(c * a - a / 2, -y, z, 90, 2, 0.5); }); trace(c * a, 0, z, 70, 2, 0.8); } });
      return L;
    },
    heat: function () { var L = [], i, j, p; for (j = 0; j <= 34; j++) { p = []; for (i = 0; i <= 60; i++) p.push([(i / 60 - 0.5) * 4.2, 0, (j / 34 - 0.5) * 2.6]); L.push({ p: p, c: j % 3 === 0 ? 1 : 0 }); } for (i = 0; i <= 42; i++) { p = []; for (j = 0; j <= 30; j++) p.push([(i / 42 - 0.5) * 4.2, 0, (j / 30 - 0.5) * 2.6]); L.push({ p: p, c: 0, k: 0.6 }); } return L; },
    phase: function () { var L = []; [0, 1, 2].forEach(function (c) { for (var s = 0; s < 9; s++) { var p = []; for (var i = 0; i <= 160; i++) { var x = i / 160 * 5 - 2.5, g = x * 3 + c * TAU / 3 + (s - 4) * 0.06; p.push([x, 0.62 * sin(g), 0.62 * cos(g)]); } L.push({ p: p, c: c }); } }); L.push({ p: [[-2.6, 0, 0], [2.6, 0, 0]], c: 2, k: 2 }); return L; },
    gears: function () {
      var L = []; [[-0.62, 24, 0, 0], [0.7, 14, 1, 1]].forEach(function (g) {
        var r0 = g[1] / 24 * 0.82, n = g[1], m = 0.075; [-0.16, 0, 0.16].forEach(function (z) {
          var p = []; for (var i = 0; i <= n * 12; i++) { var a = i / (n * 12) * TAU, q = clampf((g[3] ? -1 : 1) * cos(a * n) * 2.6), r = r0 + m * q; p.push([r * cos(a), r * sin(a), z]); } L.push({ p: p, c: g[2], k: 1.6 });
          [0.24, 0.62, 0.8].forEach(function (f) { var c = []; for (var j = 0; j <= 60; j++) c.push([r0 * f * cos(j / 60 * TAU), r0 * f * sin(j / 60 * TAU), z]); L.push({ p: c, c: g[2] }); });
          for (i = 0; i < 6; i++) { a = i * TAU / 6; L.push({ p: [[r0 * 0.24 * cos(a), r0 * 0.24 * sin(a), z], [r0 * 0.62 * cos(a), r0 * 0.62 * sin(a), z]], c: g[2] }); }
        }); for (var i = 0; i < n * 2; i++) { var a = i / (n * 2) * TAU, r = r0 + ((i + g[3]) % 2 ? -m : m); L.push({ p: [[r * cos(a), r * sin(a), -0.16], [r * cos(a), r * sin(a), 0.16]], c: g[2] }); }
      }); return L;
    },
    globe: function () {
      var P = [], L = [], n = 46, i, j; for (i = 0; i < n; i++) { var y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; P.push([r * cos(a), y, r * sin(a)]); }
      P.forEach(function (p, i) {
        for (var q = 0; q < 2; q++) { var c = [], e = q * 1.57; for (j = 0; j <= 10; j++) { var h = j * TAU / 10; c.push([p[0] * 1.02 + 0.03 * cos(h) * cos(e), p[1] * 1.02 + 0.03 * sin(h), p[2] * 1.02 + 0.03 * cos(h) * sin(e)]); } L.push({ p: c, c: i % 3, k: 2 }); }
        for (j = i + 1; j < n; j++) { var o = P[j], d = p[0] * o[0] + p[1] * o[1] + p[2] * o[2]; if (d > 0.72 || (d > -0.2 && d < 0.1 && R() < 0.1)) { c = []; for (var s = 0; s <= 20; s++) { var u = s / 20, v = [0, 1, 2].map(function (k) { return p[k] + (o[k] - p[k]) * u; }), l = Math.hypot(v[0], v[1], v[2]), H = 1 + (d > 0.72 ? 0 : 0.32) * sin(u * Math.PI); c.push([v[0] / l * H, v[1] / l * H, v[2] / l * H]); } L.push({ p: c, c: d > 0.72 ? 0 : 1, k: d > 0.72 ? 0.6 : 1 }); } }
      }); return L;
    }
  };
  function clampf(v) { return Math.max(-1, Math.min(1, v)); }
  /* sezione → forma, tipo di moto, posizione, scala, inclinazione [beccheggio, imbardata] */
  var SEC = {
    main: ['flux', 0, [0.95, 0.12], 0.95, [0.28, -0.5]], agent: ['flux', 0, [0.95, 0.12], 0.95, [0.28, -0.5]], about: ['gears', 6, [0, 0], 1.18, [0.22, 0.45]], map: ['pcb', 1, [0.1, 0], 1.12, [-1.02, 0.2]], work: ['net', 1, [0, 0], 1.12, [0.12, 0.35]],
    systems: ['torus', 2, [0, 0], 1.22, [0.6, 0]], engine: ['street', 3, [0, 0], 1.05, [-0.5, 0.18]], lab: ['heat', 4, [0, -0.15], 1.08, [0.5, 0.3]],
    experience: ['phase', 5, [0, 0], 1.12, [0.16, 0.4]], education: ['gears', 6, [0, 0], 1.18, [0.22, 0.45]], contact: ['globe', 2, [0.7, 0], 0.98, [0.24, 0]]
  };

  var VS = ['#version 300 es', 'precision highp float;layout(location=0) in vec4 a;layout(location=1) in vec4 b;',
    'uniform float uT,uMix,uAsp,uSize,uMotion;uniform vec2 uK,uPtr;uniform vec4 uPA,uPB;uniform vec2 uRA,uRB;uniform vec3 uC[4];uniform float uSc,uW,uL;uniform vec2 uQ;out vec4 vC;',
    'float h1(float n){return fract(sin(n*127.1)*43758.5453);}',
    'mat2 r2(float g){float c=cos(g),s=sin(g);return mat2(c,s,-s,c);}',
    'vec3 mv(float k,vec4 q){vec3 p=q.xyz;float c=floor(q.w);',
    ' if(k<.5)p.xy=r2(uT*.12)*p.xy;',
    ' else if(k>1.5&&k<2.5)p.xz=r2(uT*.13)*p.xz;',
    ' else if(k>2.5&&k<3.5)p.x=mod(p.x+uT*.16+3.,6.)-3.;',
    ' else if(k>3.5&&k<4.5){float x=p.x/2.1*3.14159,m=.5+.5*cos(uT*.22);float d=mix(.35,1.,m);p.y=.36*d*sin(x+uT*.25)*cos(p.z*1.1)+.2*pow(d,4.)*sin(2.*x-uT*.4+p.z)+.14*pow(d,9.)*sin(3.*x+uT*.5-p.z*2.);}',
    ' else if(k>4.5&&k<5.5)p.yz=r2(uT*.45)*p.yz;',
    /* ingranaggi: 24 e 14 denti, velocità in rapporto inverso ai denti */
    ' else if(k>5.5){if(c<.5){p.xy=r2(uT*.16)*p.xy;p.x-=.56;}else{p.xy=r2(-uT*.16*24./14.)*p.xy;p.x+=.7385;}}',
    ' return p;}',
    'vec3 pl(vec3 p,vec4 P,vec2 r){p*=P.z;p.xz=r2(r.y+uPtr.x*.22)*p.xz;p.yz=r2(r.x-uPtr.y*.16)*p.yz;return p+vec3(P.xy,0.);}',
    'void main(){float id=float(gl_VertexID),h=h1(id),w=smoothstep(0.,1.,clamp(uMix*1.7-h*.7,0.,1.));',
    ' vec3 A=pl(mv(uK.x,a),uPA,uRA),B=pl(mv(uK.y,b),uPB,uRB),p=mix(A,B,w);float mid=4.*w*(1.-w);',
    ' vec3 d=vec3(h1(id+3.),h1(id+7.),h1(id+11.))-.5;p+=d*mid*1.5;p.xy=r2(mid*.5*(h-.5))*p.xy;',
    ' float z=3.4-p.z;float f=1.75/z;vec2 s=p.xy*f;s.x/=uAsp;gl_Position=vec4(s*uSc,0.,z<.3?-1.:1.);',
    ' vec4 q=w<.5?a:b;float ph=fract(q.w),c=floor(q.w);',
    ' float u=fract(ph-uT*.11+h1(c+floor(h*7.))*.0);float g=uMotion*exp(-u*13.);',                                  // impulso che corre lungo ogni linea
    ' vec3 col=c<.5?uC[0]:c<1.5?uC[1]:uC[2];col=mix(col,uC[3],g*.75);',
    ' float dep=clamp((4.7-z)/2.2,.22,1.);float X=s.x*uSc;float quiet=mix(1.,.1+.9*smoothstep(uW-.02,uW+.16,abs(X)),uQ.x)*mix(1.,.14+.86*smoothstep(uL-.12,uL+.22,X),uQ.y);vC=vec4(col,(.5+.5*g+.25*mid)*dep*quiet);gl_PointSize=uSize*(.8+1.5*g+.5*mid)*(2.6/z);}'].join('\n');
  var FS = '#version 300 es\nprecision mediump float;in vec4 vC;uniform float uA;out vec4 o;void main(){vec2 d=gl_PointCoord*2.-1.;float r=dot(d,d);if(r>1.)discard;float a=vC.a*uA*(1.-r*r);o=vec4(vC.rgb*a,a);}';

  /* ---- disegno: riceve messaggi, tiene il proprio ciclo --------------------------------------------- */
  function Core(cv, small, frame, lost) {
    var gl, pr, U = {}, N = 0, vao, bA, bB, buf = {}, from = 'main', to = 'main', want = 'main', k = 1, T = 14, raf = 0, last = 0, on = false, paused = false, still = false, W = 0, H = 0, iw = 1, ih = 1, dr = 1, dpr = 1, col = [], dark = false, px = 0, py = 0, sx = 0, sy = 0, Q = 1, slow = 0, kick2 = 0, odd = 0;
    gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
    var soft = !gl; if (soft) gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false }); if (!gl) throw new Error('webgl2');
    if (soft) Q = 0.5;
    pr = gl.createProgram(); [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(function (s) { var x = gl.createShader(s[0]); gl.shaderSource(x, s[1]); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(pr, x); });
    gl.linkProgram(pr); ['uT', 'uMix', 'uAsp', 'uSize', 'uMotion', 'uK', 'uPtr', 'uPA', 'uPB', 'uRA', 'uRB', 'uC', 'uSc', 'uA', 'uQ', 'uW', 'uL'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    N = small ? 16000 : soft ? 14000 : 44000; vao = gl.createVertexArray(); gl.bindVertexArray(vao); bA = gl.createBuffer(); bB = gl.createBuffer();
    [bA, bB].forEach(function (b, i) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, N * 16, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 0, 0); });
    load(bA, 'main'); load(bB, 'main'); cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); on = false; lost(); });
    function load(b, s) { var f = SEC[s][0]; if (!buf[f]) { seed = 7; buf[f] = pack(FORM[f](), N); } gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf[f]); }
    function size() { dpr = Math.min(dr, 1.5) * Q; W = Math.round(iw * dpr); H = Math.round(ih * dpr); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } }
    function quiet(s) { return s === 'main' ? [0, 1] : [1, 0]; }   /* apertura: si attenua solo a sinistra, dove c'è il testo */
    function place(s) { var c = SEC[s], a = W / H, wide = a > 1.05; return [wide ? c[2][0] * Math.min(1, a / 1.6) : 0, wide ? c[2][1] : c[2][1] + 0.1, c[3] * (wide ? Math.max(0.82, Math.min(1.25, a / 1.6)) : 0.72), 0]; }
    function draw() {
      if (!W || !col.length) return; gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(pr); gl.bindVertexArray(vao); gl.uniform1f(U.uT, T); var q0 = quiet(from), q1 = quiet(to); gl.uniform2f(U.uQ, W / H < 1.05 ? 0.55 : Math.max(q0[0] * Math.min(1, (1 - k) * 4), q1[0] * Math.min(1, k * 4)), W / H < 1.05 ? 0 : q0[1] * (1 - k) + q1[1] * k); gl.uniform1f(U.uW, Math.min(0.86, 1080 / iw)); gl.uniform1f(U.uL, -0.02);  /* dietro al testo i punti si attenuano, ai lati restano pieni */
      gl.uniform1f(U.uMix, k); gl.uniform1f(U.uAsp, W / H); gl.uniform1f(U.uSize, dpr * (iw < 760 ? 2.1 : 2.7)); gl.uniform1f(U.uMotion, 1); gl.uniform1f(U.uSc, 1.72); gl.uniform1f(U.uA, dark ? 0.92 : 0.78);
      gl.uniform2f(U.uK, SEC[from][1], SEC[to][1]); gl.uniform2f(U.uPtr, sx, sy); gl.uniform4fv(U.uPA, place(from)); gl.uniform4fv(U.uPB, place(to)); gl.uniform2fv(U.uRA, SEC[from][4]); gl.uniform2fv(U.uRB, SEC[to][4]); gl.uniform3fv(U.uC, col); gl.drawArrays(gl.POINTS, 0, N);
    }
    function go(s) { want = s; if (!on || k < 1 || s === to) return; from = to; to = s; var b = bA; bA = bB; bB = b; gl.bindVertexArray(vao); [bA, bB].forEach(function (q, i) { gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 0, 0); }); load(bB, s); k = 0; if (still || paused) { k = 1; draw(); } }
    function tick(now) {
      raf = 0; if (!on || paused) { last = 0; return; } raf = frame(tick);
      /* a riposo basta un fotogramma su due: il moto è lento. Nei passaggi di forma tutti */
      if (k === 1 && kick2 < 0.05 && odd++ % 2) return; if (soft && (kick2 > 0.05 || odd++ % 3)) { kick2 *= 0.94; return; }
      var ms = last ? now - last : 16, dt = Math.min(0.06, ms / 1000); last = now;
      if (ms > 60 && ms < 500) { if (++slow > 24) { slow = 0; if (Q > 0.55) { Q -= 0.15; size(); } else if (N > 9000) N = Math.round(N * 0.8); } } else if (slow) slow--;
      T += dt * (1 + kick2 * 5); kick2 *= 0.94; if (k < 1) { k = Math.min(1, k + dt / 1.9); if (k === 1 && want !== to) go(want); } sx += (px - sx) * 0.08; sy += (py - sy) * 0.08; draw();
    }
    function run() { if (!raf && on && !paused && !still) raf = frame(tick); else if (on) draw(); }
    return function (m) {
      if (m.t === 'ptr') { px = m.x; py = m.y; } else if (m.t === 'kick') kick2 = Math.min(1, kick2 + m.v);
      else if (m.t === 'size') { dr = m.dpr; iw = m.w; ih = m.h; size(); if (on) draw(); } else if (m.t === 'col') { col = m.c; dark = m.dark; if (on) draw(); }
      else if (m.t === 'go') go(m.s); else if (m.t === 'run') { on = m.on; paused = m.paused; still = m.still; last = 0; if (on && want !== to) go(want); run(); }
    };
  }

  if (!self.document) {                                                  /* nel worker */
    var C = null; self.onmessage = function (e) {
      var m = e.data; if (m === 'hi') return self.postMessage('hi'); if (m.t !== 'init') { if (C) C(m); return; }
      try { C = Core(m.cv, m.small, self.requestAnimationFrame ? function (f) { return self.requestAnimationFrame(f); } : function (f) { return setTimeout(function () { f(performance.now()); }, 16); }, function () { self.postMessage('lost'); }); self.postMessage('ok'); } catch (x) { self.postMessage('no'); }
    }; return;
  }

  /* ---- pagina: scelta dello sfondo (campo, galleria del vento, nessuno) ed eventi --------------------- */
  var doc = self.document, root = doc.documentElement, cv = doc.querySelector('.bgfield'), K = 'bg', reduced = self.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var badge = doc.querySelector('.bgflow-badge'), btns = [].slice.call(doc.querySelectorAll('.bgflow-badge__btn, .look__pause')), txt = badge && badge.querySelector('.bgflow-badge__name'), t = function (k) { return self.I18N ? self.I18N.t(k) : k; };
  function css(n) { return getComputedStyle(root).getPropertyValue(n).trim(); }
  function rgb(h) { var n = parseInt(h.replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  var mode = 'field', on = false, paused = false, send = null, sec = 'main', FLOW = (self.ROOT || '') + 'assets/js/bg-flow.js?v=20270106a';
  function dead() { on = false; send = null; cv.hidden = true; root.classList.add('no-bgflow'); if (badge) badge.hidden = true; }
  function local() { try { var n = cv.cloneNode(false); cv.replaceWith(n); cv = n; send = Core(cv, innerWidth < 760, function (f) { return doc.hidden ? 0 : requestAnimationFrame(f); }, dead); all(); } catch (e) { dead(); } }
  function init() {
    if (send) return; send = function () {};
    var n = 0, m = doc.querySelector('.motor'); (function wait() { if (n++ < 30 && m && !m.classList.contains('is-drawn') && !root.classList.contains('no-motor')) return setTimeout(wait, 60); light(); })();
  }
  function light() {
    if (!self.Worker || !cv.transferControlToOffscreen) return local();
    self.__u.worker('field', function (w) {
      if (!w) return local(); var o = cv.transferControlToOffscreen();
      w.onmessage = function (e) { if (e.data === 'ok') { send = function (m) { w.postMessage(m); }; all(); } else dead(); };
      w.postMessage({ t: 'init', cv: o, small: innerWidth < 760 }, [o]);
    });
  }
  function colors() { if (send) send({ t: 'col', c: [].concat(rgb(css('--s1')), rgb(css('--s2')), rgb(css('--s3')), rgb(css('--ink'))), dark: !!(self.isDark && self.isDark()) }); }
  function size() { if (send) send({ t: 'size', w: innerWidth, h: innerHeight, dpr: self.devicePixelRatio || 1 }); }
  function run() { if (send) send({ t: 'run', on: on && !doc.hidden, paused: paused, still: !!reduced }); }
  function all() { colors(); size(); send({ t: 'go', s: sec }); run(); }
  function sync() {
    if (badge) { badge.hidden = mode === 'off'; if (txt) txt.textContent = t(mode === 'flow' ? 'js.bg_flow' : 'js.bg_field'); }
    btns.forEach(function (b) { b.hidden = reduced || mode === 'off'; b.textContent = t(paused ? 'js.bg_play' : 'js.bg_pause'); b.setAttribute('aria-pressed', String(paused)); });
    doc.querySelectorAll('[data-bg]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-bg') === mode)); });
  }
  function set(m, save) {
    mode = m; paused = false; if (save) try { localStorage.setItem(K, m); } catch (e) { /* vale solo per questa visita */ }
    /* la galleria del vento si scarica solo se qualcuno la sceglie */
    if (m === 'flow' && !self.__flow) { var x = doc.createElement('script'); x.src = FLOW; x.onload = function () { if (mode === 'flow' && self.__flow) self.__flow.on(); }; doc.head.appendChild(x); }
    var F = self.__flow; if (m === 'flow' && F) F.on(); else if (F) F.off();
    on = m === 'field'; cv.hidden = !on; root.setAttribute('data-bgmode', m); root.classList.toggle('no-bgflow', m === 'off'); if (on) init(); run(); sync();
  }
  self.__bg = { set: set, state: function () { return { mode: mode, on: on, sec: sec, worker: !!(send && self.Worker) }; } };
  function start() {
    if (!cv) return; var s = null; try { s = localStorage.getItem(K); } catch (e) { /* niente memoria */ }
    set(s === 'flow' || s === 'off' ? s : 'field');
    btns.forEach(function (b) { b.addEventListener('click', function () { paused = !paused; if (mode === 'flow' && self.__flow) self.__flow.pause(paused); run(); sync(); }); });
    doc.querySelectorAll('[data-bg]').forEach(function (b) { b.addEventListener('click', function () { set(b.getAttribute('data-bg'), true); }); });
    self.addEventListener('themechange', colors); doc.addEventListener('langchange', sync); doc.addEventListener('visibilitychange', run); self.addEventListener('resize', size);
    /* puntatore e scorrimento: al massimo un messaggio per fotogramma */
    var q = 0, e0 = null, y0 = scrollY, dy = 0; function flush() { q = 0; if (!on || !send) { dy = 0; return; } if (e0) send({ t: 'ptr', x: e0.clientX / innerWidth * 2 - 1, y: 1 - e0.clientY / innerHeight * 2 }); if (dy) send({ t: 'kick', v: dy / 2600 }); e0 = null; dy = 0; }
    function later() { if (!q) q = requestAnimationFrame(flush); }
    self.addEventListener('pointermove', function (e) { e0 = e; later(); }, { passive: true }); self.addEventListener('scroll', function () { dy += Math.abs(scrollY - y0); y0 = scrollY; later(); }, { passive: true });
    if ('IntersectionObserver' in self) { var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { sec = e.target.getAttribute('data-f'); if (send) send({ t: 'go', s: sec }); } }); }, { rootMargin: '-48% 0px -50% 0px' });
      Object.keys(SEC).forEach(function (k) { var el = k === 'main' ? doc.querySelector('.hero') : doc.getElementById(k); if (el) { el.setAttribute('data-f', k); io.observe(el); } }); var be = doc.querySelector('.bench'); if (be) { be.setAttribute('data-f', 'agent'); io.observe(be); } }
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : self);
