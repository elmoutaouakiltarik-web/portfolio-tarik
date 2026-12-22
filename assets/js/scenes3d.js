/* Le scene 3D delle schede, senza librerie. Un solo contesto WebGL2 disegna tutte le scene visibili e le copia
   nelle loro tele 2D: così la pagina non supera il limite di contesti dei telefoni.
   Primitive istanziate, materiali metallo/ruvidità, una luce con mappa d'ombra, pavimento che sfuma.
   Le scene sono illustrazioni animate, tranne i motori: quelli sono i CAD generati dalla suite (assets/data/cad-*.bin). */
(function () {
  'use strict';
  var doc = document, reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var t = function (k) { return window.I18N ? window.I18N.t(k) : k; };
  var V = '?v=20261230a', TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
  function css(n) { return getComputedStyle(doc.documentElement).getPropertyValue(n).trim(); }
  function rgb(h) { var n = parseInt(h.replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mix(a, b, k) { return a + (b - a) * k; }
  function mix3(a, b, k) { return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]; }
  function ease(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }
  function win(x, a, b) { return ease((x - a) / (b - a)); }
  function rnd(i) { var x = sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function mul(a, b) { var o = new Float32Array(16); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) for (var k = 0; k < 4; k++) o[i * 4 + j] += a[k * 4 + j] * b[i * 4 + k]; return o; }
  function persp(fy, a, n, f) { var q = 1 / Math.tan(fy / 2), d = 1 / (n - f); return [q / a, 0, 0, 0, 0, q, 0, 0, 0, 0, (f + n) * d, -1, 0, 0, 2 * f * n * d, 0]; }
  function look(e, c) { var z = norm(sub(e, c)), x = norm(cross([0, 1, 0], z)), y = cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]; }

  /* ---- shader -------------------------------------------------------------------------------- */
  var ATT = 'layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aK;layout(location=3) in vec4 iA;layout(location=4) in vec4 iB;layout(location=5) in vec4 iC;layout(location=6) in vec4 iK;layout(location=7) in vec2 iM;';
  var VS = '#version 300 es\n' + ATT + 'uniform mat4 uM,uL;uniform vec2 uSpin;out vec3 vN,vP;out vec4 vK;out vec2 vM;out vec4 vS;' +
    'void main(){vec3 q=aP,m=aN;if(aK.a>.5){q.xy=mat2(uSpin.x,uSpin.y,-uSpin.y,uSpin.x)*q.xy;m.xy=mat2(uSpin.x,uSpin.y,-uSpin.y,uSpin.x)*m.xy;}vec4 p=vec4(q,1.);vP=vec3(dot(iA,p),dot(iB,p),dot(iC,p));' +
    'mat3 r=mat3(iA.x,iB.x,iC.x,iA.y,iB.y,iC.y,iA.z,iB.z,iC.z);vec3 s=vec3(dot(r[0],r[0]),dot(r[1],r[1]),dot(r[2],r[2]));vN=r*(m/s);' +
    'vK=vec4(aK.rgb*iK.rgb,iK.a);vM=iM;vS=uL*vec4(vP,1.);gl_Position=uM*vec4(vP,1.);}';
  var FS = ['#version 300 es', 'precision highp float;precision highp sampler2DShadow;', 'in vec3 vN,vP;in vec4 vK;in vec2 vM;in vec4 vS;out vec4 o;',
    'uniform vec3 uE,uF;uniform float uD,uR;uniform sampler2DShadow uS;',
    'const vec3 L=vec3(-.46,.78,.42);',
    'float sh(){vec3 p=vS.xyz/vS.w*.5+.5;if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)return 1.;float s=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(uS,vec3(p.xy+vec2(i,j)*1.4/1024.,p.z-.0022));return s/9.;}',
    'float bx(vec3 r,vec3 d,float w,float s){return smoothstep(w-s,w+s,dot(r,normalize(d)));}',
    'vec3 env(vec3 r,float ro){float s=.03+ro*.42,k=1./(1.+ro*1.7);',
    ' vec3 c=mix(mix(vec3(.40,.39,.38),vec3(.06,.07,.085),uD),mix(vec3(.70,.74,.80),vec3(.30,.36,.44),uD),smoothstep(-.35-ro*.3,.55+ro*.3,r.y));',
    ' c+=vec3(1.,.97,.93)*2.4*k*bx(r,vec3(-.55,.75,.6),.86,s*.5)+vec3(.75,.86,1.)*1.3*k*bx(r,vec3(.95,.2,.25),.90,s*.5);return c;}',
    'void main(){',
    /* pavimento: colore della superficie, ombra, dissolvenza radiale */
    ' if(vM.x<-.5){float d=length(vP.xz)/uR,a=1.-smoothstep(.45,1.,d),s=sh();vec3 c=uF*mix(mix(.72,.42,uD),1.,s);a*=mix(1.,.9,uD);o=vec4(c*a,a);return;}',
    ' vec3 n=normalize(vN),v=normalize(uE-vP);if(dot(n,v)<0.)n=-n;float nv=max(dot(n,v),0.),d=max(dot(n,L),0.)*sh(),me=vM.x,ro=vM.y;',
    ' vec3 b=vK.rgb,am=mix(vec3(.56,.57,.59),vec3(.30,.33,.37),uD)*(.68+.32*n.y);',
    ' vec3 F0=mix(vec3(.04),b*1.2,me),F=F0+(1.-F0)*pow(1.-nv,5.)*(1.-ro*.7);',
    ' vec3 c=b*(am+d*mix(.72,.92,uD))*(1.-me*.55)+env(reflect(-v,n),ro)*F*mix(.55,1.,d);',
    ' c=mix(c,b*1.25,vK.a);c=c/(1.+max(max(c.r,c.g),c.b)*.24);o=vec4(pow(c,vec3(.88)),1.);}'].join('\n');
  var VD = '#version 300 es\n' + ATT + 'uniform mat4 uL;uniform vec2 uSpin;void main(){vec3 q=aP;if(aK.a>.5)q.xy=mat2(uSpin.x,uSpin.y,-uSpin.y,uSpin.x)*q.xy;vec4 p=vec4(q,1.);gl_Position=uL*vec4(dot(iA,p),dot(iB,p),dot(iC,p),1.);}';
  var FD = '#version 300 es\nprecision mediump float;void main(){}';

  /* ---- primitive ----------------------------------------------------------------------------- */
  function Mesh() { this.v = []; this.i = []; }
  Mesh.prototype.p = function (x, y, z, a, b, c) { this.v.push(x, y, z, a, b, c); return this.v.length / 6 - 1; };
  function rbox(b) {                                                  /* cubo unitario con spigoli smussati */
    var m = new Mesh(), h = 0.5, k = h - b;
    [[0, 1, 2], [1, 2, 0], [2, 0, 1]].forEach(function (ax) {
      [-1, 1].forEach(function (s) {
        var U = [-h, -k, k, h], base = m.v.length / 6;
        for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) {
          var p = [0, 0, 0]; p[ax[0]] = s * h; p[ax[1]] = U[i]; p[ax[2]] = U[j];
          var c = p.map(function (q) { return clamp(q, -k, k); }), n = norm(sub(p, c));
          m.p(c[0] + n[0] * b, c[1] + n[1] * b, c[2] + n[2] * b, n[0], n[1], n[2]);
        }
        for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) { var a = base + i * 4 + j; m.i.push(a, a + 1, a + 5, a, a + 5, a + 4); }
      });
    });
    return m;
  }
  function lathe(pr, S) {
    var m = new Mesh();
    for (var q = 0; q < pr.length - 1; q++) {
      var a = pr[q], b = pr[q + 1], d = norm([b[1] - a[1], a[0] - b[0], 0]), B = m.v.length / 6;
      for (var k = 0; k <= S; k++) { var g = k / S * TAU, c = cos(g), s = sin(g); m.p(a[0] * c, a[1], a[0] * s, d[0] * c, d[1], d[0] * s); m.p(b[0] * c, b[1], b[0] * s, d[0] * c, d[1], d[0] * s); }
      for (k = 0; k < S; k++) { var i = B + k * 2; m.i.push(i, i + 1, i + 3, i, i + 3, i + 2); }
    }
    return m;
  }
  function param(U, W, f) {
    var m = new Mesh();
    for (var i = 0; i <= U; i++) for (var j = 0; j <= W; j++) { var q = f(i / U * TAU, j / W); m.p.apply(m, q); }
    for (i = 0; i < U; i++) for (j = 0; j < W; j++) { var a = i * (W + 1) + j; m.i.push(a, a + 1, a + W + 2, a, a + W + 2, a + W + 1); }
    return m;
  }
  var GEO = {
    box: function () { return rbox(0.045); }, slab: function () { return rbox(0.015); },
    cyl: function () { return lathe([[0.0001, -0.5], [0.47, -0.5], [0.5, -0.47], [0.5, 0.47], [0.47, 0.5], [0.0001, 0.5]], 40); },
    cone: function () { return lathe([[0.0001, -0.5], [0.5, -0.5], [0.0001, 0.5]], 32); },
    sph: function () { return param(28, 16, function (u, w) { var h = w * Math.PI, x = sin(h) * cos(u), y = cos(h), z = sin(h) * sin(u); return [x / 2, y / 2, z / 2, x, y, z]; }); },
    tor: function () { return param(44, 14, function (u, w) { var g = w * TAU, c = cos(g), s = sin(g), r = 0.42 + 0.08 * c; return [r * cos(u), 0.08 * s, r * sin(u), c * cos(u), s, c * sin(u)]; }); },
    dot: function () { return param(12, 8, function (u, w) { var h = w * Math.PI, x = sin(h) * cos(u), y = cos(h), z = sin(h) * sin(u); return [x / 2, y / 2, z / 2, x, y, z]; }); },
    wire: function () { return lathe([[0.5, -0.5], [0.5, 0.5]], 4); },
    floor: function () { var m = new Mesh(); m.p(-1, 0, -1, 0, 1, 0); m.p(1, 0, -1, 0, 1, 0); m.p(1, 0, 1, 0, 1, 0); m.p(-1, 0, 1, 0, 1, 0); m.i = [0, 1, 2, 0, 2, 3]; return m; }
  };

  var gl, glc, P1, P2, U1 = {}, U2 = {}, mesh = {}, inst, sm, smT, C = {}, live = [], FL = 18;
  function prog(vs, fs, u, names) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) { var x = gl.createShader(s[0]); gl.shaderSource(x, s[1]); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); });
    gl.linkProgram(p); names.forEach(function (n) { u[n] = gl.getUniformLocation(p, n); }); return p;
  }
  function bindInst() { gl.bindBuffer(gl.ARRAY_BUFFER, inst); for (var k = 0; k < 5; k++) { gl.enableVertexAttribArray(3 + k); gl.vertexAttribDivisor(3 + k, 1); } }
  function upMesh(name, m) {
    var o = { n: m.i.length, vao: gl.createVertexArray(), t: gl.UNSIGNED_SHORT }; gl.bindVertexArray(o.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.i), gl.STATIC_DRAW); bindInst(); mesh[name] = o;
  }
  function setup() {
    glc = doc.createElement('canvas'); gl = glc.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true }); if (!gl) return false;
    P1 = prog(VS, FS, U1, ['uM', 'uL', 'uE', 'uF', 'uD', 'uR', 'uS', 'uSpin']); P2 = prog(VD, FD, U2, ['uL', 'uSpin']);
    inst = gl.createBuffer(); Object.keys(GEO).forEach(function (k) { upMesh(k, GEO[k]()); });
    smT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, smT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 1024, 1024);
    [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (q) { gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]); });
    sm = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, sm); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, smT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return true;
  }
  function theme() {
    var d = window.isDark && window.isDark();
    C = { d: d ? 1 : 0, s1: rgb(css('--s1')), s2: rgb(css('--s2')), s3: rgb(css('--s3')), g3: rgb(css('--g3')), floor: rgb(css('--surface')).map(function (v) { return d ? v * 1.12 + 0.012 : v * 0.985; }), ink: css('--ink'), bg: css('--bg'),
      steel: d ? [0.52, 0.56, 0.62] : [0.55, 0.58, 0.62], dark: d ? [0.17, 0.19, 0.22] : [0.22, 0.24, 0.27], pale: d ? [0.72, 0.74, 0.76] : [0.93, 0.93, 0.92], white: [0.95, 0.95, 0.94], black: [0.05, 0.055, 0.065] };
  }

  /* ---- penna: le scene la usano per aggiungere istanze ------------------------------------------ */
  function Pen() { this.b = {}; this.l = []; this.spin = 0; }
  Pen.prototype.raw = function (g, m, c, o) { o = o || {}; (this.b[g] || (this.b[g] = [])).push(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], c[0], c[1], c[2], o.e || 0, o.m === undefined ? 0.1 : o.m, o.r === undefined ? 0.5 : o.r); };
  /* posizione, scala, colore, opzioni { ry, rx, rz, e: emissione, m: metallo, r: ruvidità } */
  Pen.prototype.add = function (g, p, s, c, o) {
    o = o || {}; var a = o.ry || 0, b = o.rx || 0, d = o.rz || 0, ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b), cd = cos(d), sd = sin(d);
    this.raw(g, [(ca * cd + sa * sb * sd) * s[0], (-ca * sd + sa * sb * cd) * s[1], sa * cb * s[2], p[0], cb * sd * s[0], cb * cd * s[1], -sb * s[2], p[1], (-sa * cd + ca * sb * sd) * s[0], (sa * sd + ca * sb * cd) * s[1], ca * cb * s[2], p[2]], c, o);
  };
  Pen.prototype.rod = function (a, b, r, c, o, g) {
    var d = sub(b, a), l = Math.hypot(d[0], d[1], d[2]); if (l < 1e-4) return; var y = norm(d), x = norm(cross(Math.abs(y[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], y)), z = cross(x, y), w = r * 2;
    this.raw(g || 'cyl', [x[0] * w, y[0] * l, z[0] * w, (a[0] + b[0]) / 2, x[1] * w, y[1] * l, z[1] * w, (a[1] + b[1]) / 2, x[2] * w, y[2] * l, z[2] * w, (a[2] + b[2]) / 2], c, o);
  };
  Pen.prototype.label = function (p, s, strong) { this.l.push([p, s, strong]); };

  var MET = { m: 0.85, r: 0.35 }, MAT = { m: 0, r: 0.75 }, SAT = { m: 0.1, r: 0.38 };
  function opt(a, b) { var o = {}; for (var k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }
  function arc(a, b, k, h) { return [mix(a[0], b[0], k), mix(a[1], b[1], k) + sin(k * Math.PI) * h, mix(a[2], b[2], k)]; }

  /* ============================================ scene ============================================ */
  var S = {};

  /* ricerca ibrida: 14 documenti, due motori, un risultato fuso */
  S.rag = { cam: [0.5, 0.36, 9.6], at: [0, 1.25, 0], hero: 2.6, draw: function (g, T) {
    var D = [], i; for (i = 0; i < 14; i++) { var a = i * 2.399, r = 0.75 + 1.95 * Math.sqrt((i + 0.6) / 14); D.push([cos(a) * r, 0.85 + 1.25 * rnd(i + 3), sin(a) * r]); }
    var n = Math.floor(T / 4.2), u = T / 4.2 - n, Qa = [2.2 * (rnd(n + 40) - 0.5), 1.5 + 0.5 * rnd(n + 60), 2.2 * (rnd(n + 80) - 0.5)], Qb = [2.2 * (rnd(n + 41) - 0.5), 1.5 + 0.5 * rnd(n + 61), 2.2 * (rnd(n + 81) - 0.5)], q = mix3(Qa, Qb, win(u, 0.84, 1));
    var by = D.map(function (d, k) { return [Math.hypot(d[0] - Qa[0], d[1] - Qa[1], d[2] - Qa[2]), k]; }).sort(function (x, y) { return x[0] - y[0]; }), ve = by.slice(0, 3).map(function (x) { return x[1]; });
    var bm = [ve[1], by[3][1], by[5][1]], show = win(u, 0.08, 0.3) * (1 - win(u, 0.8, 0.86)), fuse = win(u, 0.42, 0.58) * (1 - win(u, 0.8, 0.88));
    D.forEach(function (d, k) {
      var isV = ve.indexOf(k) >= 0, isB = bm.indexOf(k) >= 0, top = k === ve[1], y = d[1] + sin(T * 0.8 + k) * 0.05 + (top ? fuse * 0.35 : 0), c = mix3(C.pale, isV ? C.s1 : isB ? C.s2 : C.pale, (isV || isB) ? show : 0); if (top) c = mix3(c, C.s3, fuse);
      var s = 1 + (top ? fuse * 0.45 : 0), ry = Math.atan2(d[0], d[2]) * 0.5 + 0.35;
      g.add('slab', [d[0], y, d[2]], [0.5 * s, 0.66 * s, 0.05], c, { ry: ry, r: 0.55, e: top ? fuse * 0.35 : 0 });
      for (var l = 0; l < 3; l++) g.add('slab', [d[0] + sin(ry) * 0.032 - cos(ry) * 0.05 * (l === 2 ? 1 : 0) * s, y + (0.17 - l * 0.13) * s, d[2] + cos(ry) * 0.032 + sin(ry) * 0.05 * (l === 2 ? 1 : 0) * s], [(l === 2 ? 0.24 : 0.34) * s, 0.04, 0.012], C.dark, { ry: ry, r: 0.8 });
      if (isV && show > 0.02) g.rod(q, mix3(q, [d[0], y, d[2]], show), 0.017, C.s1, { e: 0.6 });
      if (isB && show > 0.02) g.rod([q[0], q[1] - 0.05, q[2]], mix3([q[0], q[1] - 0.05, q[2]], [d[0], y - 0.1, d[2]], show), 0.017, C.s2, { e: 0.6 });
      if (top && fuse > 0.5) g.label([d[0], y + 0.62, d[2]], t('js.s_fused'), 1);
    });
    g.add('sph', q, [0.34, 0.34, 0.34], C.white, { m: 0.2, r: 0.15 }); g.add('tor', q, [0.62, 0.62, 0.62], C.steel, { rx: T * 0.7, rz: T * 0.4, m: 0.9, r: 0.2 }); g.label([q[0], q[1] + 0.38, q[2]], t('js.s_query'));
  } };

  /* instradamento: tre fornitori, uno si guasta, l'interruttore apre */
  S.finops = { asp: 1.45, cam: [-0.42, 0.44, 11.6], at: [0.1, 0.7, 0], hero: 6.2, draw: function (g, T) {
    var Z = [-1.9, 0, 1.9], cy = T % 12, down = cy > 4 && cy < 9.4, lv = win(cy, 4, 4.5) * (1 - win(cy, 9.2, 9.7)), H = [0.7, 1.15, 1.9], cs = [C.s3, C.s1, C.g3], i, k;
    g.add('box', [-2.9, 0.42, 0], [0.7, 0.84, 1.3], C.dark, SAT); g.add('slab', [-2.54, 0.5, 0], [0.03, 0.46, 0.9], C.s1, { e: 0.55 });
    g.add('cyl', [0, 0.14, 0], [1.25, 0.28, 1.25], C.steel, MET); g.add('tor', [0, 0.5, 0], [1.3, 1.3, 1.3], C.steel, { rx: Math.PI / 2, ry: Math.PI / 2, m: 0.9, r: 0.2 });
    Z.forEach(function (z, j) {
      var bad = j === 0 ? lv : 0, c = mix3(cs[j], C.s2, bad), h = H[j];
      g.add('cyl', [2.75, h / 2, z], [1, h, 1], mix3(C.pale, c, 0.75), SAT); g.add('tor', [2.75, h + 0.02, z], [1.05, 1.05, 1.05], c, { e: 0.35 + bad * 0.4 });
      g.add('box', [1.35, 0.12, z * 0.72], [0.18, 0.24, 0.18], C.dark, SAT); g.rod([1.35, 0.26, z * 0.72], [1.35 + 0.1, 0.26 + 0.55 * (j === 0 ? lv : 0) + 0.02, z * 0.72 + 0.62 * (1 - (j === 0 ? lv * 0.55 : 0))], 0.035, j === 0 ? mix3(C.s3, C.s2, lv) : C.s3, { e: 0.4 });
      g.label([2.75, h + (j === 0 && down ? 0.85 : 0.3), z], j === 0 && down ? t('js.s_open') : ['$', '$$', '$$$'][j], j === 0 && down);
    });
    for (i = 0; i < 16; i++) {
      var f = (T * 0.42 + i / 16) % 1, id = Math.floor(T * 0.42 + i / 16) * 16 + i, born = T - f / 0.42, bc = ((born % 12) + 12) % 12 + 0.95, tgt = rnd(id) < 0.62 ? 0 : 1, rer = tgt === 0 && bc > 4 && bc < 9.4; if (rer) tgt = rnd(id + 9) < 0.75 ? 1 : 2;
      var p = f < 0.4 ? [mix(-2.5, 0, f / 0.4), 0.5, 0] : f < 0.62 ? [mix(0, 1.35, (f - 0.4) / 0.22), 0.5, mix(0, Z[tgt] * 0.72, ease((f - 0.4) / 0.22))] : arc([1.35, 0.5, Z[tgt] * 0.72], [2.75, H[tgt] + 0.05, Z[tgt]], (f - 0.62) / 0.38, 0.55);
      k = Math.min(1, f * 12, (1 - f) * 12); g.add('sph', p, [0.2 * k, 0.2 * k, 0.2 * k], f < 0.4 ? C.white : cs[tgt], { m: 0.2, r: 0.2, e: 0.15 });
    }
  } };

  /* registro a catena: tocca un blocco per manometterlo */
  S.charger = { asp: 1.5, cam: [0.36, 0.34, 10.6], at: [0.1, 0.75, 0], hero: 5.4, pick: true, draw: function (g, T, st) {
    var N = 6, cy = T % 11, bad = st.pick !== undefined ? st.pick : 3, k = st.pick !== undefined ? win(T - st.pt, 0.05, 0.5) * (1 - win(T - st.pt, 5, 5.6)) : win(cy, 4, 4.5) * (1 - win(cy, 9, 9.6)); st.hit = [];
    if (st.pick !== undefined && T - st.pt > 5.7) st.pick = undefined;
    /* colonnina e cavo */
    g.add('box', [-3.05, 0.95, 0], [0.75, 1.9, 0.6], C.pale, SAT); g.add('slab', [-3.05, 1.38, 0.31], [0.5, 0.36, 0.03], C.black, { r: 0.2 }); g.add('slab', [-3.05, 1.38, 0.33], [0.42 * (0.25 + 0.75 * ((T * 0.25) % 1)), 0.1, 0.012], C.s3, { e: 0.8 });
    g.add('box', [-2.62, 1.0, 0.1], [0.14, 0.3, 0.16], C.dark, SAT); var a = [-2.55, 0.9, 0.1]; for (var i = 1; i <= 10; i++) { var u = i / 10, b = [mix(-2.55, -1.95, u), 0.9 - sin(u * Math.PI) * 0.65 - u * 0.3, 0.1 + 0.3 * sin(u * 3)]; g.rod(a, b, 0.035, C.black, SAT); a = b; }
    var scan = (T * 0.55) % 1.35 * N;
    for (i = 0; i < N; i++) {
      var x = -1.55 + i * 0.98, brk = i >= bad ? k : 0, y = 0.55 + (i === bad ? brk * 0.5 : 0), z = i > bad ? brk * 0.16 : 0, c = mix3(C.s1, C.s2, i === bad ? k : 0); if (i > bad) c = mix3(C.s1, C.steel, k);
      var gl0 = Math.max(0, 1 - Math.abs(scan - i - 0.5) * 1.3) * (i > bad ? 1 - k : 1);
      g.add('box', [x, y, z], [0.66, 0.66, 0.66], c, { m: 0.35, r: 0.3, e: gl0 * 0.4 + (i === bad ? k * 0.3 : 0), ry: i === bad ? k * 0.35 : 0, rz: i === bad ? k * 0.12 : 0 });
      for (var l = 0; l < 3; l++) g.add('slab', [x, y + 0.16 - l * 0.15, z + 0.335], [0.42 - (l * 7 + i * 3) % 4 * 0.05, 0.05, 0.02], C.white, { ry: i === bad ? k * 0.35 : 0, e: 0.2 });
      if (i < N - 1) { var br = i >= bad - 1 && i <= bad ? k : 0; g.add('tor', [x + 0.4 - br * 0.04, 0.55 - br * 0.38, 0], [0.34, 0.34, 0.34], mix3(C.steel, C.s2, br), { rx: Math.PI / 2, rz: br * 0.6, m: 0.95, r: 0.2 }); g.add('tor', [x + 0.58 + br * 0.04, 0.55 - br * 0.42, 0], [0.34, 0.34, 0.34], mix3(C.steel, C.s2, br), { rz: br * 0.8, m: 0.95, r: 0.2 }); }
      st.hit.push([x, y, z]);
    }
    if (k > 0.5) g.label([-1.55 + bad * 0.98, 1.65, 0], t('js.s_tamper'), 1);
  } };

  /* difesa: cinque strumenti, un piano di controllo, rete industriale osservata in sola lettura */
  S.aegis = { cam: [0.6, 0.6, 11], at: [0, 0.65, 0], hero: 5.2, draw: function (g, T) {
    var N = ['Wazuh', 'Suricata', 'CrowdSec', 'MISP', 'Sigma'], cy = T % 7, al = win(cy, 1, 1.4) * (1 - win(cy, 5.2, 5.8)), sr = 1, i;
    g.add('cyl', [0, 0.16, 0], [1.5, 0.32, 1.5], C.dark, MET); g.add('cyl', [0, 0.62, 0], [0.9, 0.62, 0.9], mix3(C.s1, C.s2, al * 0.8), { m: 0.3, r: 0.3, e: 0.12 }); g.add('sph', [0, 1.22, 0], [0.62, 0.62, 0.62], C.white, { m: 0.3, r: 0.12 });
    g.add('tor', [0, 1.22, 0], [1.05, 1.05, 1.05], C.steel, { rx: T * 0.8, rz: T * 0.5, m: 0.95, r: 0.2 }); g.label([0, 1.78, 0], 'AEGIS', 1);
    N.forEach(function (n, k) {
      var a = k / 5 * TAU + 0.35, p = [cos(a) * 2.15, 0, sin(a) * 2.15], hot = k === sr ? al : 0;
      g.add('box', [p[0], 0.4, p[2]], [0.68, 0.8, 0.68], mix3(C.pale, C.s2, hot), { ry: -a, m: 0.1, r: 0.4, e: hot * 0.3 }); g.add('slab', [p[0] * 0.838, 0.52, p[2] * 0.838], [0.03, 0.12, 0.42], mix3(C.s3, C.s2, hot), { ry: -a, e: 0.75 });
      g.rod([p[0] * 0.84, 0.16, p[2] * 0.84], [cos(a) * 0.74, 0.16, sin(a) * 0.74], 0.028, C.steel, MET); g.label([p[0], 0.98, p[2]], n);
      for (var j = 0; j < 2; j++) { var f = (T * 0.45 + k * 0.23 + j * 0.5) % 1; g.add('sph', [p[0] * mix(0.84, 0.36, f), 0.16, p[2] * mix(0.84, 0.36, f)], [0.13, 0.13, 0.13], hot > 0.3 ? C.s2 : C.s3, { e: 0.7 }); }
    });
    for (i = 0; i < 12; i++) { var b = i / 12 * TAU + 0.1, q = [cos(b) * 3.45, 0, sin(b) * 3.45], h = i === 4 ? al : 0; g.add('box', [q[0], 0.17, q[2]], [0.36, 0.34, 0.24], mix3(C.dark, C.s2, h), { ry: -b, m: 0.2, r: 0.5, e: h * 0.5 }); g.add('sph', [q[0], 0.38, q[2]], [0.08, 0.08, 0.08], h > 0.3 ? C.s2 : C.s3, { e: 0.9 }); }
    var w = win(cy, 2.6, 4.6); if (w > 0 && w < 1) g.add('tor', [0, 0.1, 0], [8 * w + 1, 0.5, 8 * w + 1], C.s3, { e: 0.8 });
  } };

  /* sciame di agenti: compiti distribuiti, controllo qualità, consegna */
  S.devforge = { asp: 1.95, cam: [0.3, 0.4, 7.6], at: [0.2, 0.85, 0], hero: 7, draw: function (g, T) {
    var n = 7, i, A = []; for (i = 0; i < n; i++) { var a = i / n * TAU + T * 0.16; A.push([cos(a) * 1.65 - 1.1, 0.95 + 0.18 * sin(T * 1.3 + i * 2), sin(a) * 1.65]); }
    g.add('sph', [-1.1, 1.35, 0], [0.8, 0.8, 0.8], C.white, { m: 0.25, r: 0.14 }); g.add('tor', [-1.1, 1.35, 0], [1.3, 1.3, 1.3], C.s1, { rx: 0.4 + T * 0.4, rz: T * 0.3, m: 0.8, r: 0.25 }); g.add('cyl', [-1.1, 0.1, 0], [4.2, 0.12, 4.2], C.dark, { m: 0.4, r: 0.5 }); g.label([-1.1, 2.05, 0], t('js.s_lead'), 1);
    A.forEach(function (p, k) { var c = [C.s1, C.s3, C.g3][k % 3]; g.add('sph', p, [0.42, 0.42, 0.42], c, SAT); g.add('tor', [p[0], p[1], p[2]], [0.62, 0.62, 0.62], C.steel, MET); g.rod([-1.1, 1.35, 0], p, 0.011, C.steel, MET); });
    /* varco di qualità */
    var gx = 1.55, lit = 0; [-0.62, 0.62].forEach(function (z) { g.add('box', [gx, 0.75, z], [0.2, 1.5, 0.2], C.steel, MET); }); g.add('box', [gx, 1.56, 0], [0.24, 0.2, 1.48], C.steel, MET); g.label([gx, 1.86, 0], t('js.s_gate'));
    for (i = 0; i < 6; i++) {
      var f = (T * 0.17 + i / 6) % 1, id = Math.floor(T * 0.17 + i / 6) * 6 + i, ag = Math.floor(rnd(id) * n), bad = rnd(id + 5) < 0.28, s = 0.3 * Math.min(1, f * 14, (1 - f) * 14), p;
      if (f < 0.22) p = mix3([-1.1, 1.35, 0], [A[ag][0], A[ag][1] + 0.4, A[ag][2]], ease(f / 0.22)); else if (f < 0.42) p = [A[ag][0], A[ag][1] + 0.4 + 0.05 * sin(f * 60), A[ag][2]];
      else if (f < 0.66) p = arc([A[ag][0], A[ag][1] + 0.4, A[ag][2]], [gx, 0.7, 0], ease((f - 0.42) / 0.24), 0.6); else if (bad) p = arc([gx, 0.7, 0], [A[ag][0], A[ag][1] + 0.4, A[ag][2]], ease((f - 0.66) / 0.34), 1.3); else p = [mix(gx, 3.1, ease((f - 0.66) / 0.3)), mix(0.7, 0.35, ease((f - 0.66) / 0.3)), 0];
      if (Math.abs(p[0] - gx) < 0.25 && f > 0.6) lit = bad ? 2 : 1; g.add('box', p, [s, s, s], f < 0.6 ? C.pale : bad ? C.s2 : C.s3, { ry: T + i, r: 0.4, e: f > 0.6 ? 0.3 : 0 });
    }
    g.add('slab', [gx + 0.13, 1.56, 0], [0.02, 0.08, 1.2], lit === 2 ? C.s2 : C.s3, { e: lit ? 1 : 0.35 });
    for (i = 0; i < 9; i++) g.add('box', [3.1 + (i % 3) * 0.34 - 0.2, 0.16 + Math.floor(i / 6) * 0.3, (Math.floor(i / 3) % 2 - 0.5) * 0.36 - 0.05], [0.29, 0.29, 0.29], C.s3, { r: 0.45 });
  } };

  /* CAD generato dalla suite motori */
  var MATS = [[0.42, 0.46, 0.52, 0.9, 0.35], [0.38, 0.41, 0.46, 0.9, 0.4], [0.46, 0.49, 0.55, 0.85, 0.45], [0.62, 0.64, 0.67, 0.7, 0.55], [0.45, 0.47, 0.5, 0.8, 0.5], [0.8, 0.18, 0.18, 0.3, 0.6], [0.18, 0.34, 0.8, 0.3, 0.6], [0.75, 0.76, 0.78, 0.95, 0.25], [0.12, 0.13, 0.15, 0.4, 0.6], [0.36, 0.38, 0.42, 0.85, 0.45], [0.78, 0.46, 0.2, 0.6, 0.45], [0.8, 0.82, 0.85, 0.95, 0.15]];
  function loadCad(n, cb) {
    if (mesh['cad-' + n]) { cb(); return; }
    fetch((window.ROOT || '') + 'assets/data/cad-' + n + '.bin' + V).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(function (b) {
      var h = new Uint32Array(b, 0, 2), nv = h[0], ni = h[1], dv = new DataView(b), K = new Uint8Array(nv * 4), i;
      for (i = 0; i < nv; i++) { var m = dv.getUint8(8 + i * 12 + 9), q = MATS[(m & 31) % 12]; K[i * 4] = q[0] * 255; K[i * 4 + 1] = q[1] * 255; K[i * 4 + 2] = q[2] * 255; K[i * 4 + 3] = m & 32 ? 255 : 0; }
      var o = { n: ni, vao: gl.createVertexArray(), t: gl.UNSIGNED_SHORT }; gl.bindVertexArray(o.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(b, 8, nv * 12), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, true, 12, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 12, 6);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, K, gl.STATIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 4, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(b.slice(8 + nv * 12)), gl.STATIC_DRAW); bindInst(); mesh['cad-' + n] = o; cb();
    }).catch(function () { cb(); });
  }
  S.motorlab = { cam: [1.05, 0.38, 5.2], at: [0, 1.0, 0], hero: 1, auto: 0.18, draw: function (g, T, st) {
    var n = 'cad-' + (st.sel || 'traction'); g.spin = T * 1.6; g.add('cyl', [0, 0.05, 0], [2.9, 0.1, 2.9], C.dark, MET); g.add('tor', [0, 0.09, 0], [2.95, 0.5, 2.95], C.steel, MET);
    if (!mesh[n]) return; var k = st.st === undefined ? 1 : ease((T - st.st) / 0.5); if (reduced) k = 1; g.add(n, [0, 1.12, 0], [k * 0.98, k * 0.98, k * 0.98], [1.45, 1.45, 1.45], { m: 0.5, r: 0.36 });
  } };

  /* dal file YAML al firmware: gli strati si posano sulla scheda */
  S.mecai = { cam: [0.62, 0.62, 7.6], at: [0, 0.85, 0], hero: 1.8, draw: function (g, T) {
    var cy = T % 10, i, k, N = [['HAL', C.steel], ['RTOS', C.s1], ['FOC', C.s2], [t('js.s_ai'), C.s3]];
    g.add('slab', [0, 0.12, 0], [4.2, 0.12, 2.9], C.d ? [0.07, 0.2, 0.22] : [0.1, 0.33, 0.34], { m: 0.1, r: 0.45 });
    for (i = 0; i < 4; i++) g.add('cyl', [i & 1 ? 1.92 : -1.92, 0.19, i & 2 ? 1.27 : -1.27], [0.24, 0.03, 0.24], [0.85, 0.66, 0.3], MET);
    g.add('box', [0, 0.27, 0], [1.25, 0.2, 1.25], C.black, { r: 0.35 }); g.add('cyl', [-0.48, 0.375, 0.48], [0.1, 0.02, 0.1], C.steel, MAT);
    for (i = 0; i < 12; i++) for (k = 0; k < 4; k++) { var o = (i - 5.5) * 0.095, r = 0.7; g.add('slab', k < 2 ? [o, 0.2, k ? r : -r] : [k === 2 ? r : -r, 0.2, o], k < 2 ? [0.045, 0.04, 0.2] : [0.2, 0.04, 0.045], [0.78, 0.8, 0.82], MET); }
    [[-1.45, -0.75], [-1.45, -0.25], [-1.45, 0.25]].forEach(function (p) { g.add('cyl', [p[0], 0.4, p[1]], [0.36, 0.45, 0.36], C.steel, MET); g.add('cyl', [p[0], 0.25, p[1]], [0.38, 0.1, 0.38], C.black, SAT); });
    for (i = 0; i < 6; i++) { g.add('box', [1.2 + (i % 2) * 0.42, 0.25, -0.9 + Math.floor(i / 2) * 0.55], [0.3, 0.14, 0.38], C.black, { r: 0.4 }); g.add('slab', [1.2 + (i % 2) * 0.42, 0.21, -0.68 + Math.floor(i / 2) * 0.55], [0.2, 0.03, 0.08], C.steel, MET); }
    for (i = 0; i < 9; i++) { var z = -1.0 + i * 0.25; g.rod([0.85, 0.185, z * 0.6], [1.0, 0.185, z], 0.012, [0.85, 0.66, 0.3], MET); }
    g.add('box', [-0.2, 0.3, 1.32], [1.1, 0.26, 0.24], C.pale, SAT);
    N.forEach(function (n, j) { var a = win(cy, 0.6 + j * 0.8, 1.7 + j * 0.8), d = win(cy, 8.6, 9.6), y = 0.62 + j * 0.34 + (1 - a) * (1.6 + j * 0.2) + d * 1.2, s = Math.max(0.001, a * (1 - d)); g.add('slab', [0, y, 0], [1.75 * s, 0.13, 1.75 * s], n[1], { m: 0.25, r: 0.3, e: 0.08 }); if (s > 0.85) g.label([1.1, y, 0.9], n[0], 1); });
    for (i = 0; i < 10; i++) { var f = (T * 0.5 + i / 10) % 1; g.add('sph', [mix(1.0, 0.1, f), 0.2, -1.05 + (i % 5) * 0.5], [0.06, 0.06, 0.06], C.s3, { e: 0.9 }); }
  } };

  /* linea di ispezione */
  S.vision = { cam: [0.4, 0.42, 9.2], at: [0, 0.75, 0], hero: 3.55, draw: function (g, T) {
    var sp = 0.62, W = 1.5, i, off = T * sp, cur = null;
    g.add('box', [0, 0.42, 0], [7, 0.2, 1.7], C.dark, SAT); for (i = 0; i < 6; i++) g.add('box', [-3 + i * 1.2, 0.16, 0], [0.14, 0.32, 1.5], C.steel, MET);
    for (i = 0; i < 18; i++) { var x0 = ((i * 0.4 + off) % 7.2) - 3.6; if (Math.abs(x0) < 3.45) g.add('slab', [x0, 0.525, 0], [0.03, 0.012, 1.55], C.steel, MAT); }
    [-0.88, 0.88].forEach(function (z) { g.rod([-3.5, 0.6, z], [3.5, 0.6, z], 0.05, C.steel, MET); });
    var bis = [0.80, 0.58, 0.32];
    for (i = 0; i < 6; i++) {
      var s = off / W + i, id = Math.floor(s / 6) * 6 + (5 - i) + 600, u = (s % 6) / 6, x = mix(-3.9, 5.1, u), kind = id % 9 === 3 ? 1 : id % 9 === 6 ? 2 : id % 9 === 8 ? 3 : 0, y = 0.58, z = 0, c = bis; if (x > 3.9 || x < -3.55) continue;
      if (Math.abs(x) < 0.55) cur = kind; if (kind && x > 1.15) { var q = clamp((x - 1.15) / 0.55, 0, 1); z = q * 1.75; y = 0.58 - Math.max(0, q - 0.55) * 0.9; if (q >= 1) continue; }
      if (kind === 2) c = [0.27, 0.15, 0.08];
      g.add('cyl', [x, y, z], [kind === 1 ? 0.92 : 0.8, 0.13, kind === 1 ? 0.5 : 0.8], c, { r: 0.8, m: 0 }); for (var d = 0; d < 7; d++) { var a = d * 0.9 + id, r = d ? 0.22 : 0; g.add('sph', [x + cos(a) * r * (kind === 1 ? 1.1 : 1), y + 0.065, z + sin(a) * r * (kind === 1 ? 0.6 : 1)], [0.085, 0.05, 0.085], [c[0] * 0.55, c[1] * 0.5, c[2] * 0.45], { r: 0.9, m: 0 }); }
      if (kind === 3) { g.add('cyl', [x + 0.12, y + 0.11, z - 0.05], [0.2, 0.09, 0.2], C.steel, MET); g.add('cyl', [x + 0.12, y + 0.18, z - 0.05], [0.09, 0.16, 0.09], C.steel, MET); }
    }
    [-1.05, 1.05].forEach(function (z) { g.add('box', [0, 1.15, z], [0.16, 2.3, 0.16], C.steel, MET); }); g.add('box', [0, 2.3, 0], [0.24, 0.2, 2.3], C.steel, MET); g.add('box', [0, 2.02, 0], [0.42, 0.42, 0.42], C.black, { r: 0.3 }); g.add('cyl', [0, 1.74, 0], [0.26, 0.2, 0.26], C.dark, MET);
    var col = cur === null ? C.pale : cur ? C.s2 : C.s3; g.add('tor', [0, 1.62, 0], [1.05, 1.05, 1.05], col, { e: cur === null ? 0.3 : 0.95 });
    if (cur !== null) g.label([0, 2.68, 0], t(['js.s_v0', 'js.s_v1', 'js.s_v2', 'js.s_v3'][cur]), 1);
    var arm = 0; for (i = 0; i < 6; i++) { s = off / W + i; id = Math.floor(s / 6) * 6 + (5 - i) + 600; x = mix(-3.9, 5.1, (s % 6) / 6); if ((id % 9 === 3 || id % 9 === 6 || id % 9 === 8) && x > 0.95 && x < 1.9) arm = x < 1.6 ? win(x, 0.95, 1.5) : 1 - win(x, 1.6, 1.9); }
    g.add('box', [1.45, 0.72, -1.25], [0.5, 0.36, 0.5], C.dark, SAT); g.rod([1.45, 0.72, -1.1], [1.45, 0.72, -0.75 + arm * 1.05], 0.06, C.steel, MET); g.add('box', [1.45, 0.72, -0.72 + arm * 1.05], [0.7, 0.26, 0.08], C.s2, SAT);
    g.add('box', [1.6, 0.04, 1.85], [1.3, 0.08, 0.9], C.dark, SAT); [[1.6, 2.27, 1.3, 0.06], [0.97, 1.85, 0.06, 0.9], [2.23, 1.85, 0.06, 0.9]].forEach(function (b) { g.add('box', [b[0], 0.2, b[1]], [b[2], 0.4, b[3]], C.dark, SAT); });
  } };

  /* cella frigo: esce prima il lotto che scade prima */
  S.macelleria = { cam: [0.4, 0.3, 9.2], at: [0.35, 1.1, 0], hero: 2.2, draw: function (g, T) {
    var n = Math.floor(T / 3.6), u = T / 3.6 - n, slots = [], i; for (i = 0; i < 8; i++) slots.push([i % 4 * 1.02 - 1.53, 0.62 + Math.floor(i / 4) * 1.02, 0]);
    [-2.12, 2.12].forEach(function (x) { [-0.45, 0.45].forEach(function (z) { g.add('box', [x, 1.2, z], [0.1, 2.4, 0.1], C.steel, MET); }); }); [0.24, 1.26, 2.28].forEach(function (y) { g.add('box', [0, y, 0], [4.4, 0.07, 1.05], C.steel, MET); });
    /* ogni lotto resta 8 turni: i giorni residui scendono e quello a zero esce */
    for (i = 0; i < 9; i++) {
      var born = n - i, slot = ((born * 3) % 8 + 8) % 8, left = 8 - i, p = slots[slot], z = 0, x = p[0], y = p[1], s = 1; if (left <= 0) continue;
      if (left === 1) { z = win(u, 0.15, 0.45) * 1.35; x = mix(x, 3.1, win(u, 0.45, 0.85)); y = mix(y, 0.32, win(u, 0.45, 0.85)); s = 1 - win(u, 0.92, 1); } else if (i === 0) { z = -1.3 * (1 - win(u, 0.55, 0.95)); s = win(u, 0.5, 0.65); } if (s < 0.01) continue;
      var c = left <= 2 ? C.s2 : left <= 4 ? mix3(C.s2, C.s3, 0.5) : C.s3; g.add('box', [x, y, z], [0.8 * s, 0.6 * s, 0.76 * s], C.pale, { r: 0.6 }); g.add('box', [x, y + 0.24 * s, z], [0.83 * s, 0.13 * s, 0.79 * s], c, { r: 0.45, e: left === 1 ? 0.35 : 0 }); g.add('slab', [x, y - 0.06, z + 0.385 * s], [0.44 * s, 0.24 * s, 0.015], C.white, MAT);
      for (var b = 0; b < 7; b++) g.add('slab', [x + (b - 3) * 0.05 * s, y - 0.05, z + 0.395 * s], [(b * 3 + born * 5) % 3 * 0.008 * s + 0.01, 0.14 * s, 0.012], C.black, MAT);
      if (left === 1 && u > 0.12) g.label([x, y + 0.55, z], t('js.s_fefo'), 1); else if (left > 1 && i > 0) g.label([x, y - 0.18, 0.42], (left - 1) * 2 + ' ' + t('js.s_days'));
    }
    g.add('box', [3.1, 0.06, 1.35], [1.2, 0.12, 1.1], C.dark, SAT);
  } };

  /* paesaggio delle tendenze */
  S.fashion = { cam: [0.72, 0.6, 9.8], at: [0, 0.55, 0], hero: 9, draw: function (g, T) {
    var X = 13, Z = 9, best = [-1, 0, 0]; for (var i = 0; i < X; i++) for (var j = 0; j < Z; j++) {
      var a = i / (X - 1) - 0.5, b = j / (Z - 1) - 0.5, h = 0.12; [[sin(T * 0.21) * 0.32, cos(T * 0.17) * 0.3, 1.7], [cos(T * 0.13 + 2) * 0.36, sin(T * 0.23 + 1) * 0.34, 1.15], [sin(T * 0.11 + 4) * 0.4, sin(T * 0.19 + 3) * 0.2, 0.9]].forEach(function (q) { h += q[2] * Math.exp(-((a - q[0]) * (a - q[0]) + (b - q[1]) * (b - q[1])) * 26); });
      var k = clamp(h / 1.9, 0, 1), c = k < 0.5 ? mix3(C.pale, C.s1, k * 2) : mix3(C.s1, C.s2, k * 2 - 1), x = a * 5.4, z = b * 3.7; g.add('box', [x, h / 2, z], [0.36, h, 0.36], c, { m: 0.1, r: 0.35, e: k * 0.12 }); if (h > best[0]) best = [h, x, z];
    } g.label([best[1], best[0] + 0.25, best[2]], t('js.s_trend'), 1);
  } };

  /* robot antropomorfo: cinematica inversa vera su spalla e gomito */
  var asLn = -1;
  S.robot = { asp: 1.75, cam: [-0.55, 0.34, 7.6], at: [0, 1.15, 0], hero: 2.7, draw: function (g, T) {
    var L0 = window.__labS = window.__labS || {}; L0.asT = T; var c = (T + (L0.asOff || 0)) % 8, A = [1.9, 0.62, 1.1], B = [1.9, 0.62, -1.2], up = 1.5, hold = c > 1.6 && c < 4.9, p, n = Math.floor(T / 8) % 3;
    var K = [[0, [1.9, up, 1.1]], [1.2, A], [1.8, A], [2.8, [1.9, up, 1.1]], [3.9, [1.9, up, -1.2]], [4.6, B], [5.1, B], [6, [1.9, up, -1.2]], [8, [1.9, up, 1.1]]]; for (var i = 0; i < K.length - 1; i++) if (c <= K[i + 1][0]) { p = mix3(K[i][1], K[i + 1][1], ease((c - K[i][0]) / (K[i + 1][0] - K[i][0]))); break; }
    if (c > 2.8 && c < 3.9) { var kk = ease((c - 2.8) / 1.1); p[0] += sin(kk * Math.PI) * 0.45; } p[1] += n * 0.0;
    var ln = c < 1.2 ? 4 : c < 1.8 ? 5 : c < 2.8 ? 6 : c < 3.9 ? 7 : c < 4.6 ? 9 : c < 5.1 ? 10 : c < 6 ? 11 : c < 7.5 ? 1 : 2; if (ln !== asLn) { asLn = ln; doc.dispatchEvent(new CustomEvent('asline', { detail: ln })); }
    var w = [p[0], p[1] + 0.62, p[2]], bx = -0.6, sh = [bx, 1.05, 0], yaw = Math.atan2(w[2], w[0] - bx), R = Math.hypot(w[0] - bx, w[2]) - 0.25, Y = w[1] - sh[1], L1 = 1.7, L2 = 1.75, d = Math.min(L1 + L2 - 0.01, Math.hypot(R, Y)), q1 = Math.atan2(Y, R) + Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    var at = function (r, y) { return [bx + cos(yaw) * (r + 0.25), sh[1] + y, sin(yaw) * (r + 0.25)]; }, S0 = at(0, 0), E = at(cos(q1) * L1, sin(q1) * L1), W0 = at(R, Y), sd = [-sin(yaw), 0, cos(yaw)], O = C.d ? [0.88, 0.89, 0.9] : [0.97, 0.97, 0.96];
    var hub = function (q, r, l) { g.rod([q[0] - sd[0] * l, q[1], q[2] - sd[2] * l], [q[0] + sd[0] * l, q[1], q[2] + sd[2] * l], r, C.dark, SAT); };
    g.add('cyl', [bx, 0.12, 0], [1.35, 0.24, 1.35], C.dark, SAT); g.add('cyl', [bx, 0.5, 0], [0.95, 0.6, 0.95], O, SAT); g.add('box', [bx + cos(yaw) * 0.12, 0.95, sin(yaw) * 0.12], [0.8, 0.5, 0.62], O, { ry: -yaw, r: 0.35 });
    hub(S0, 0.3, 0.42); g.rod(S0, E, 0.19, O, SAT); hub(E, 0.25, 0.36); g.rod(E, W0, 0.14, O, SAT); hub(W0, 0.15, 0.22); g.rod(W0, [W0[0], W0[1] - 0.36, W0[2]], 0.1, C.steel, MET);
    var gr = hold ? 0.17 : 0.25, hy = W0[1] - 0.4; g.add('box', [W0[0], hy, W0[2]], [0.3, 0.09, 0.62], C.dark, SAT); [-1, 1].forEach(function (s) { g.add('box', [W0[0], hy - 0.17, W0[2] + s * gr], [0.14, 0.3, 0.05], C.steel, MET); });
    [[1.1, C.s1], [-1.2, C.s3]].forEach(function (q, k) { g.add('box', [1.9, 0.18, q[0]], [1.15, 0.36, 1.15], C.dark, SAT); g.add('slab', [1.9, 0.37, q[0]], [1.0, 0.03, 1.0], q[1], { r: 0.5 }); });
    var pos = hold ? [W0[0], W0[1] - 0.62, W0[2]] : c <= 1.6 ? A : B; if (c > 7) pos = [1.9, mix(2.6, 0.62, 1), 1.1]; var sc = c > 6.6 ? (c > 7 ? win(c, 7, 7.6) : 1 - win(c, 6.6, 7)) : 1; if (sc > 0.01) g.add('box', [pos[0], pos[1] - 0.06, pos[2]], [0.36 * sc, 0.36 * sc, 0.3 * sc], C.s2, { r: 0.4 });
  } };

  /* isola: ogni progetto è un oggetto; la capacità scelta solleva i suoi */
  var IS = ['raw', 'motorlab', 'mecai', 'nexus', 'cfdml', 'psb', 'devforge', 'rag', 'finops', 'vision', 'charger', 'aegis', 'macelleria', 'fashion', 'spazio', 'brain', 'dataforge'];
  var POS = (function () { var o = [], rows = [4, 4, 4, 5]; rows.forEach(function (n, r) { for (var i = 0; i < n; i++) o.push([(i - (n - 1) / 2) * 1.62, (r - 1.5) * 1.62]); }); return o; })();
  var MINI = {
    brain: function (g, p, T, c) { var Q = [], i; for (i = 0; i < 9; i++) { var a = i * 2.399 + T * 0.25, h = 0.16 + i * 0.085, r = 0.44 * Math.sqrt(1 - Math.pow(i / 4 - 1, 2) * 0.8); Q.push(p(cos(a) * r, h, sin(a) * r)); } Q.forEach(function (q, k) { g.add('sph', q, [0.15, 0.15, 0.15], k % 3 ? C.s1 : c, { m: 0.1, r: 0.25, e: 0.15 }); g.rod(q, Q[(k + 2) % 9], 0.012, C.steel, MET); if (k % 2) g.rod(q, Q[(k + 5) % 9], 0.012, C.steel, MET); }); },
    dataforge: function (g, p, T, c) { [0.25, 0.5, 0.78, 0.6, 0.32].forEach(function (h, i) { g.add('box', p(-0.42 + i * 0.21, h / 2, 0), [0.16, h, 0.4], i === 2 ? c : C.s1, SAT); }); var u = (T * 0.4) % 1; g.add('box', p(0, 1.05 - 0.24 * Math.min(1, u * 2), 0), [0.13, 0.13, 0.13], C.white, { ry: T }); },
    raw: function (g, p, T, c) { g.add('slab', p(-0.12, 0.08, 0.1), [0.75, 0.06, 0.6], [0.09, 0.3, 0.31], SAT); g.add('box', p(-0.12, 0.15, 0.1), [0.26, 0.08, 0.26], C.black, SAT); g.rod(p(0.1, 0.32, -0.3), p(0.5, 0.32, -0.3), 0.2, C.steel, MET); g.add('tor', p(0.52, 0.32, -0.3), [0.34, 0.34, 0.34], c, { rz: Math.PI / 2, rx: T * 3, m: 0.6, r: 0.3 }); },
    motorlab: function (g, p, T, c) { g.rod(p(-0.38, 0.42, 0), p(0.3, 0.42, 0), 0.33, C.steel, MET); for (var i = 0; i < 8; i++) { var a = i * TAU / 8; g.add('box', p(-0.04, 0.42 + 0.34 * sin(a), 0.34 * cos(a)), [0.6, 0.05, 0.1], C.dark, { rx: a, m: 0.7, r: 0.4 }); } g.rod(p(0.3, 0.42, 0), p(0.6, 0.42, 0), 0.07, c, MET); },
    mecai: function (g, p, T, c) { g.add('slab', p(0, 0.06, 0), [1.05, 0.06, 1.05], [0.09, 0.3, 0.31], SAT); g.add('box', p(0, 0.16, 0), [0.5, 0.14, 0.5], C.black, SAT); [C.s1, C.s2, C.s3].forEach(function (q, i) { g.add('slab', p(0, 0.36 + i * 0.16 + 0.03 * sin(T * 1.5 + i), 0), [0.62, 0.06, 0.62], q, SAT); }); },
    nexus: function (g, p, T, c) { g.add('box', p(0, 0.42, 0), [1.0, 0.72, 0.42], C.dark, SAT); g.add('slab', p(-0.12, 0.46, 0.215), [0.62, 0.5, 0.02], C.black, { r: 0.2 }); for (var i = 0; i < 12; i++) g.add('box', p(-0.38 + i * 0.047, 0.46 + 0.15 * sin(i * 0.65 + T * 3), 0.235), [0.04, 0.04, 0.02], c, { e: 0.9 }); g.add('cyl', p(0.36, 0.56, 0.23), [0.13, 0.06, 0.13], C.steel, { rx: Math.PI / 2, m: 0.9, r: 0.3 }); g.add('cyl', p(0.36, 0.34, 0.23), [0.13, 0.06, 0.13], C.steel, { rx: Math.PI / 2, m: 0.9, r: 0.3 }); },
    cfdml: function (g, p, T, c) { g.add('cyl', p(-0.25, 0.3, 0), [0.3, 0.6, 0.3], C.pale, SAT); for (var j = 0; j < 5; j++) for (var i = 0; i < 6; i++) { var u = (i / 6 + T * 0.22 + j * 0.13) % 1, x = -0.62 + u * 1.25, z = (j - 2) * 0.2, d = Math.exp(-(x + 0.25) * (x + 0.25) * 9); z += (z >= 0 ? 1 : -1) * d * 0.16 + (x > 0 ? 0.09 * sin(x * 9 - T * 4) : 0); var q = Math.min(1, u * 8, (1 - u) * 8); g.add('sph', p(x, 0.3, z), [0.09 * q, 0.07 * q, 0.07 * q], j < 2 ? C.s1 : j > 2 ? C.s2 : C.pale, { e: 0.25 }); } },
    psb: function (g, p, T, c) { for (var i = 0; i < 9; i++) for (var j = 0; j < 4; j++) { var x = (i - 4) / 4, h = 0.34 - 0.24 * Math.tanh(x * (1 + j * 2.2)) * (1 - Math.abs(x) * 0.7); g.add('box', p(x * 0.5, h / 2, (j - 1.5) * 0.24), [0.105, h, 0.2], x < 0 ? C.s1 : C.s2, SAT); } },
    devforge: function (g, p, T, c) { g.add('sph', p(0, 0.5, 0), [0.4, 0.4, 0.4], C.white, { m: 0.2, r: 0.15 }); for (var i = 0; i < 6; i++) { var a = i * TAU / 6 + T * 0.5; g.add('sph', p(cos(a) * 0.5, 0.5 + 0.1 * sin(a * 2 + T), sin(a) * 0.5), [0.17, 0.17, 0.17], [C.s1, C.s3, C.g3][i % 3], SAT); } g.add('tor', p(0, 0.5, 0), [1.12, 0.35, 1.12], C.steel, MET); },
    rag: function (g, p, T, c) { [[-0.34, 0, C.pale], [0, 0.1, c], [0.34, 0, C.pale]].forEach(function (q, i) { g.add('slab', p(q[0], 0.42 + q[1], (i - 1) * 0.12), [0.32, 0.5, 0.04], q[2], { ry: 0.3, r: 0.5 }); for (var l = 0; l < 3; l++) g.add('slab', p(q[0] + 0.008, 0.54 + q[1] - l * 0.1, (i - 1) * 0.12 + 0.028), [0.2, 0.03, 0.01], C.dark, { ry: 0.3 }); }); },
    finops: function (g, p, T, c) { [[-0.36, 3, C.s3], [0, 5, C.s1], [0.36, 8, C.g3]].forEach(function (q) { for (var i = 0; i < q[1]; i++) g.add('cyl', p(q[0], 0.05 + i * 0.09, 0), [0.32, 0.08, 0.32], q[2], { m: 0.6, r: 0.3 }); }); },
    vision: function (g, p, T, c) { g.add('cyl', p(0, 0.08, 0), [0.7, 0.12, 0.7], [0.8, 0.58, 0.32], MAT); for (var i = 0; i < 6; i++) g.add('sph', p(cos(i * 1.05) * 0.2, 0.145, sin(i * 1.05) * 0.2), [0.08, 0.05, 0.08], [0.4, 0.25, 0.13], MAT); g.add('box', p(-0.48, 0.45, 0), [0.08, 0.9, 0.08], C.steel, MET); g.add('box', p(-0.22, 0.88, 0), [0.6, 0.08, 0.08], C.steel, MET); g.add('box', p(0, 0.76, 0), [0.2, 0.2, 0.2], C.black, SAT); g.add('tor', p(0, 0.6, 0), [0.5, 0.5, 0.5], c, { e: 0.8 }); },
    charger: function (g, p, T, c) { g.add('box', p(-0.36, 0.42, 0), [0.3, 0.84, 0.28], C.pale, SAT); g.add('slab', p(-0.36, 0.62, 0.145), [0.2, 0.15, 0.02], C.s3, { e: 0.6 }); [0.05, 0.45].forEach(function (x) { g.add('box', p(x, 0.2, 0.1), [0.28, 0.28, 0.28], c, { m: 0.3, r: 0.3 }); }); g.add('tor', p(0.25, 0.2, 0.1), [0.2, 0.2, 0.2], C.steel, { rx: Math.PI / 2, m: 0.9, r: 0.2 }); },
    aegis: function (g, p, T, c) { g.add('cyl', p(0, 0.25, 0), [0.4, 0.5, 0.4], c, SAT); g.add('sph', p(0, 0.62, 0), [0.28, 0.28, 0.28], C.white, { r: 0.15 }); g.add('tor', p(0, 0.62, 0), [0.55, 0.55, 0.55], C.steel, { rx: T, rz: 0.5, m: 0.9, r: 0.2 }); for (var i = 0; i < 5; i++) { var a = i * TAU / 5; g.add('box', p(cos(a) * 0.52, 0.1, sin(a) * 0.52), [0.17, 0.2, 0.17], C.dark, SAT); } },
    macelleria: function (g, p, T, c) { [0.06, 0.46, 0.86].forEach(function (y) { g.add('box', p(0, y, 0), [1.1, 0.04, 0.45], C.steel, MET); }); [-0.53, 0.53].forEach(function (x) { g.add('box', p(x, 0.44, 0), [0.05, 0.88, 0.42], C.steel, MET); }); [[-0.3, 0.2, C.s3], [0.05, 0.2, C.s2], [-0.12, 0.6, C.s3], [0.25, 0.6, C.s3]].forEach(function (q) { g.add('box', p(q[0], q[1], 0), [0.28, 0.22, 0.34], C.pale, SAT); g.add('box', p(q[0], q[1] + 0.1, 0), [0.3, 0.05, 0.36], q[2], SAT); }); },
    spazio: function (g, p, T, c) { g.add('box', p(0, 0.04, 0), [1.05, 0.08, 0.9], [0.66, 0.49, 0.33], MAT); g.add('box', p(0, 0.34, -0.43), [1.05, 0.6, 0.05], C.pale, MAT); g.add('box', p(-0.5, 0.34, 0), [0.05, 0.6, 0.9], C.pale, MAT); g.add('box', p(-0.2, 0.16, -0.22), [0.42, 0.18, 0.28], C.s1, MAT); g.rod(p(-0.45, 0.12, 0.38), p(0.5, 0.12, 0.38), 0.025, c, { e: 0.8 }); g.add('box', p(0.42, 0.42, 0.16), [0.2, 0.38, 0.04], C.black, { ry: 0.5, r: 0.25 }); g.add('slab', p(0.43, 0.42, 0.185), [0.16, 0.32, 0.01], C.s3, { ry: 0.5, e: 0.6 }); },
    fashion: function (g, p, T, c) { for (var i = 0; i < 5; i++) for (var j = 0; j < 4; j++) { var h = 0.12 + 0.55 * Math.max(0, sin(i * 0.9 + T * 0.5) * cos(j * 0.9 - T * 0.3)); g.add('box', p((i - 2) * 0.22, h / 2, (j - 1.5) * 0.22), [0.18, h, 0.18], mix3(C.s1, C.s2, h * 1.4), SAT); } }
  };
  S.island = { cam: [0.3, 0.74, 14.6], at: [0.05, 0.3, 0.3], asp: 1.36, hero: 2, hover: true, draw: function (g, T, s) {
    s.up = s.up || IS.map(function () { return 0; }); s.hit = []; var on = s.ids || [], any = on.length > 0, dt = s.lt === undefined ? 1 : Math.min(0.1, Math.abs(T - s.lt)); s.lt = T;
    IS.forEach(function (id, i) {
      var want = on.indexOf(id) >= 0 ? 1 : 0; s.up[i] = !s.play ? want : s.up[i] + (want - s.up[i]) * Math.min(1, dt * 7); var u = s.up[i], hv = s.hv === i ? 1 : 0, y = 0.14 + u * 0.55 + hv * 0.1, q = POS[i], n = new Pen(), z = 0.92;
      g.add('box', [q[0], y - 0.12, q[1]], [1.5, 0.2, 1.5], mix3(C.d ? [0.24, 0.27, 0.31] : [0.86, 0.86, 0.85], C.s2, u * 0.85 + hv * (1 - u) * 0.25), { r: 0.5, e: u * 0.12 }); if (u > 0.02) g.add('box', [q[0], (y - 0.2) / 2, q[1]], [0.5, Math.max(0.01, y - 0.2), 0.5], C.dark, SAT);
      MINI[id](n, function (a, b, c) { return [q[0] + a * z, y - 0.02 + b * z, q[1] + c * z]; }, T + i, u > 0.5 ? C.s2 : C.s1);
      var dim = any ? 1 - (1 - u) * (hv ? 0 : 0.5) : 1; Object.keys(n.b).forEach(function (kk) { var a = n.b[kk], o = g.b[kk] || (g.b[kk] = []); for (var m = 0; m < a.length; m += 18) { for (var r = 0; r < 18; r++) { var v = a[m + r]; if (r >= 12 && r < 15) v = mix(C.d ? 0.2 : 0.8, v, dim); if (r === 15) v *= dim; o.push(v); } } });
      s.hit.push([q[0], y + 0.4, q[1]]); if ((u > 0.6 && s.w > 520) || hv) g.label([q[0], y + 1.12, q[1]], s.names ? s.names[id] : id, 1);
    });
  } };

  /* banco HIL: scheda di controllo vera, motore simulato dalla RT Box */
  S.hil = { cam: [0.24, 0.36, 8.4], at: [0.05, 0.8, 0], asp: 1.9, hero: 3.3, draw: function (g, T) {
    var i, k; g.add('slab', [-2.5, 0.16, 0], [2.0, 0.12, 1.5], C.d ? [0.85, 0.87, 0.88] : [0.96, 0.96, 0.95], SAT); g.add('box', [-2.35, 0.29, 0], [0.62, 0.14, 0.62], C.black, SAT); for (i = 0; i < 8; i++) for (k = 0; k < 2; k++) g.add('slab', [-2.35 + (i - 3.5) * 0.07, 0.24, k ? 0.36 : -0.36], [0.035, 0.03, 0.12], C.steel, MET);
    [-0.62, 0.62].forEach(function (z) { g.add('box', [-2.5, 0.3, z], [1.6, 0.16, 0.12], C.black, SAT); for (i = 0; i < 14; i++) g.add('box', [-3.2 + i * 0.108, 0.42, z], [0.03, 0.12, 0.03], [0.85, 0.66, 0.3], MET); }); g.add('box', [-3.4, 0.28, 0], [0.3, 0.16, 0.3], C.steel, MET); g.add('sph', [-1.75, 0.26, 0.3], [0.1, 0.1, 0.1], C.s3, { e: 0.5 + 0.5 * sin(T * 6) }); g.label([-2.5, 0.95, 0], 'STM32', 1);
    /* RT Box */
    g.add('box', [2.1, 0.72, 0], [2.5, 1.36, 1.7], C.dark, { m: 0.5, r: 0.4 }); g.add('slab', [2.1, 0.86, 0.86], [2.1, 0.86, 0.03], C.black, { r: 0.18 }); for (i = 0; i < 3; i++) for (k = 0; k < 34; k++) g.add('box', [1.14 + k * 0.058, 0.88 + 0.27 * sin(k * 0.28 - T * 3.2 - i * TAU / 3), 0.885], [0.05, 0.035, 0.02], [C.s1, C.s2, C.s3][i], { e: 0.95 });
    for (i = 0; i < 9; i++) g.add('cyl', [1.15 + i * 0.235, 0.27, 0.86], [0.1, 0.05, 0.1], i % 3 ? C.steel : C.s3, { rx: Math.PI / 2, m: 0.8, r: 0.3 }); g.label([2.1, 1.75, 0], 'RT Box', 1);
    /* PWM verso destra, misure di ritorno */
    var way = function (u, b) { return [mix(-1.5, 0.85, u), 0.36 + sin(u * Math.PI) * (b ? 0.12 : 0.75), b ? 0.55 : -0.35]; };
    [0, 1].forEach(function (b) { for (i = 0; i < 14; i++) g.rod(way(i / 14, b), way((i + 1) / 14, b), 0.028, C.black, SAT); });
    for (i = 0; i < 18; i++) { var u = (i / 18 + T * 0.3) % 1, wd = 0.5 + 0.5 * sin(u * 9 - T * 2); if (i % 2 === 0) { var p = way(u, 0); g.add('box', [p[0], p[1] + 0.02, p[2]], [0.05 + wd * 0.14, 0.13, 0.1], C.s1, { e: 0.6 }); } var v = (i / 18 + T * 0.24) % 1, q = way(1 - v, 1); if (i % 3 === 0) g.add('sph', q, [0.14, 0.14, 0.14], C.s2, { e: 0.55 }); }
    g.label([-0.32, 1.42, -0.35], 'PWM'); g.label([-0.32, 0.12, 0.95], t('js.s_meas'));
  } };

  /* ---- laboratorio: scene pilotate dallo stato vero delle demo (window.__labS, scritto da lab.js) ---- */
  function LS(k, d) { return (window.__labS && window.__labS[k]) || d; }
  function lerpTo(s, k, to) { var a = s['_' + k]; if (!a || a.length !== to.length || !s.play) { s['_' + k] = to.slice(); return s['_' + k]; } var dt = s.fdt; for (var i = 0; i < to.length; i++) a[i] += (to[i] - a[i]) * Math.min(1, dt * 6); return a; }

  /* catena di hash: i blocchi e gli anelli seguono la verifica SHA-256 fatta nella demo */
  S.chain = { asp: 2.7, cam: [-0.12, 0.34, 8.3], at: [0.55, 0.75, 0.6], hero: 1, draw: function (g, T, s) {
    var d = LS('chain', { st: ['ok', 'ok', 'ok', 'ok', 'ok', 'ok'], kwh: [18.4, 42.1, 7.9, 31.6, 25, 12.3], id: [1, 2, 3, 4, 5, 6], same: true }), n = d.st.length, i;
    var bad = lerpTo(s, 'bad', d.st.map(function (x) { return x === 'ok' ? 0 : 1; })), anc = lerpTo(s, 'anc', [d.same ? 0 : 1]);
    var P = function (i) { var a = (i - 2.5) * 0.42; return [sin(a) * 4.1, 0.62, 2.6 - cos(a) * 3.2]; };
    for (i = 0; i < n; i++) {
      var p = P(i), b = bad[i], ry = (i - 2.5) * -0.42, y = p[1] + b * 0.32, c = mix3(C.s1, C.s2, b);
      g.add('box', [p[0], y, p[2]], [0.82, 0.82, 0.82], c, { ry: ry + b * 0.35, rz: b * 0.16, m: 0.25, r: 0.32 });
      g.add('slab', [p[0] + sin(ry) * 0.42, y, p[2] + cos(ry) * 0.42], [0.5, 0.34, 0.03], C.black, { ry: ry + b * 0.35, r: 0.3 });
      if (s.w > 560 || b > 0.5) g.label([p[0], y + 0.68, p[2]], f1(d.kwh[i]) + ' kWh', b > 0.5);
      if (i) { var q = P(i - 1), br = d.st[i] === 'link' || d.st[i - 1] === 'hash' ? Math.max(b, bad[i - 1]) : 0; [0.3, 0.5, 0.7].forEach(function (u, j) { var m = mix3(q, p, u), o = (u - 0.5) * br; g.add('tor', [m[0] + o * 0.5, m[1] - (j === 1 ? br * 0.52 : 0), m[2]], [0.3, 0.3, 0.3], mix3(C.steel, C.s2, br), { ry: ry + 0.21, rx: j % 2 ? 0 : Math.PI / 2, rz: br * (u - 0.4) * 3, m: 0.9, r: 0.22 }); }); }
    }
    /* ancora esterna: un faro che confronta la testa della catena */
    var e = P(5), a = [e[0] + 1.35, 0, e[2] + 0.55], ac = mix3(C.s3, C.s2, anc[0]); g.add('cyl', [a[0], 0.12, a[2]], [0.7, 0.24, 0.7], C.dark, MET); g.add('cyl', [a[0], 0.6, a[2]], [0.12, 0.9, 0.12], C.steel, MET); g.add('sph', [a[0], 1.16, a[2]], [0.36, 0.36, 0.36], ac, { e: 0.6 }); g.add('tor', [a[0], 1.16, a[2]], [0.66, 0.66, 0.66], C.steel, { rx: T * 0.8, rz: 0.4, m: 0.9, r: 0.2 });
    g.rod([a[0], 1.16, a[2]], mix3([a[0], 1.16, a[2]], [e[0], 0.7 + bad[5] * 0.3, e[2]], 0.75), 0.02, ac, { e: 0.8 }); g.label([a[0], 1.72, a[2]], t('js.s_anchor'), d.same ? 0 : 1); s.lt = T;
  } };
  function f1(n) { return window.I18N ? window.I18N.fmt(n, 1) : n.toFixed(1); }

  /* RRF: altezza = punteggio fuso, blu il contributo dei vettori, arancio quello di BM25 */
  S.rrf = { asp: 1.5, cam: [0.3, 0.32, 11.4], at: [0, 1.05, 0], hero: 1, draw: function (g, T, s) {
    var d = LS('rrf', null); if (!d) return; var mx = d[0].total, id = d.map(function (r) { return r.d; }).sort(), to = [];
    id.forEach(function (k) { var r = d.filter(function (x) { return x.d === k; })[0], i = d.indexOf(r); to.push(i, r.sv / mx, r.sb / mx); }); var v = lerpTo(s, 'v', to);
    id.forEach(function (k, j) { var i = v[j * 3], x = (i - (id.length - 1) / 2) * 0.92, z = 0.35 * sin(Math.min(Math.abs(i - to[j * 3]), 1) * Math.PI), a = v[j * 3 + 1] * 2.1, b = v[j * 3 + 2] * 2.1, win1 = to[j * 3] === 0;
      g.add('cyl', [x, 0.06, z], [0.78, 0.12, 0.78], win1 ? C.s3 : C.dark, SAT); if (a > 0.01) g.add('box', [x, 0.12 + a / 2, z], [0.52, a, 0.52], C.s1, SAT); if (b > 0.01) g.add('box', [x, 0.14 + a + b / 2, z], [0.52, b, 0.52], C.s2, SAT);
      var y = 0.5 + a + b + 0.04 * sin(T * 1.6 + j); g.add('slab', [x, y, z], [0.44, 0.56, 0.05], win1 ? C.s3 : C.pale, { ry: 0.25, r: 0.5, e: win1 ? 0.3 : 0 }); for (var l = 0; l < 3; l++) g.add('slab', [x + 0.01, y + 0.13 - l * 0.12, z + 0.035], [0.28, 0.035, 0.012], C.dark, { ry: 0.25 }); g.label([x, y + 0.46, z], k, win1); }); s.lt = T;
  } };

  /* superficie u(x, t): il piano luminoso è l'istante scelto con il cursore */
  S.heat = { asp: 1.5, cam: [0.62, 0.52, 11], at: [0, 0.75, 0], hero: 1, draw: function (g, T, s) {
    var d = LS('heat', { t: 0.15, nu: 0.01, a: [1, 0.5, 0.35] }), NX = 38, NZ = 17, tt = lerpTo(s, 'tn', [d.t, d.nu]);
    for (var j = 0; j < NZ; j++) { var q = j / (NZ - 1), near = Math.max(0, 1 - Math.abs(q - tt[0]) * (NZ - 1)); for (var i = 0; i < NX; i++) { var x = i / (NX - 1), u = 0; d.a.forEach(function (a, k) { var w = TAU * (k + 1); u += a * Math.exp(-tt[1] * w * w * q) * sin(w * x); }); var h = 0.95 + u * 0.56 + near * 0.05, c = u > 0 ? mix3(C.pale, C.s2, Math.min(1, u / 1.3)) : mix3(C.pale, C.s1, Math.min(1, -u / 1.3)); g.add('box', [(x - 0.5) * 5.2, h / 2, (q - 0.5) * 3.3], [0.128, h, 0.17], mix3(c, C.white, near * 0.35), { r: 0.45, e: near * 0.75 }); } }
    g.label([3.05, 0.1, -1.6], 't = 0'); g.label([3.05, 0.1, 1.7], 't = 1'); g.label([2.9, 1.75, (tt[0] - 0.5) * 3.3], 't = ' + (window.I18N ? window.I18N.fmt(d.t, 2) : d.t), 1); s.lt = T;
  } };

  /* costo: una moneta vale quanto spende la strategia più economica */
  S.cost = { asp: 1.5, cam: [-0.4, 0.32, 9.4], at: [0, 1.15, 0], hero: 3, draw: function (g, T, s) {
    var d = LS('cost', null); if (!d) return; var lo = Math.min.apply(null, d.map(function (r) { return r.c; }));
    d.forEach(function (r, j) { var n = r.c / lo, x = (j - 1) * 1.95, c = [C.s2, C.s1, C.s3][j], k = Math.max(0, Math.min(1, (T - 0.2) * 0.8 - j * 0.15)); if (!s.play) k = 1; g.add('cyl', [x, 0.05, 0], [1.35, 0.1, 1.35], C.dark, SAT);
      for (var i = 0; i < Math.ceil(n * k - 1e-6); i++) { var th = Math.min(1, n - i) * 0.078; g.add('cyl', [x + (rnd(i + j * 40) - 0.5) * 0.07, 0.1 + i * 0.084 + th / 2, (rnd(i + j * 40 + 9) - 0.5) * 0.07], [0.98, th, 0.98], c, { m: 0.72, r: 0.26 }); }
      g.label([x, 0.45 + Math.ceil(n * k) * 0.084, 0], r.s, 1); g.label([x, 0.12, 1.05], '×' + (window.I18N ? window.I18N.fmt(n, n < 9.95 ? 1 : 0) : n.toFixed(1))); });
  } };

  /* i 31 moduli di CFDML: un modellino animato per ciascuno, con la fisica che risolve */
  var B2 = function (g, p, c, o) { return function (x, y, z, a, b, d, k, q) { g.add('box', p(x, y, z), [a, b, d], k || c, q || o || SAT); }; };
  function grid2(n, f) { for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) f(i, j, (i - (n - 1) / 2) / n, (j - (n - 1) / 2) / n); }
  var MOD = {
    multiphase: function (g, p, T, c) { for (var i = 0; i < 9; i++) { var h = 0.24 + 0.09 * sin(i * 0.8 - T * 2.4); g.add('box', p((i - 4) * 0.085, h / 2, 0), [0.083, h, 0.6], C.s1, SAT); } var u = (T * 0.6) % 1; g.add('sph', p(0.05, 0.72 - u * u * 0.42, 0), [0.13, 0.15, 0.13], C.s1, SAT); },
    multiphase_3d: function (g, p, T, c) { g.add('box', p(0, 0.2, 0), [0.74, 0.4, 0.74], C.s1, { r: 0.15 }); for (var i = 0; i < 7; i++) { var u = (T * 0.32 + rnd(i)) % 1, r = 0.07 + 0.09 * rnd(i + 5); g.add('sph', p((rnd(i + 9) - 0.5) * 0.55, 0.38 + u * 0.4, (rnd(i + 19) - 0.5) * 0.55), [r, r, r], C.white, { r: 0.12 }); } },
    level_set_2d: function (g, p, T) { for (var i = 0; i < 4; i++) { var w = 0.28 + i * 0.17, e = 1 + 0.16 * sin(T * 2 + i * 0.5); g.add('tor', p(0, 0.08 + (3 - i) * 0.1, 0), [w * e, 0.34, w / e], [C.s2, C.s1, C.s3, C.steel][i], { e: i ? 0.1 : 0.5 }); } },
    cavitation: function (g, p, T) { g.add('sph', p(-0.02, 0.32, 0), [0.8, 0.16, 0.5], C.steel, { rz: 0.2, m: 0.85, r: 0.3 }); for (var i = 0; i < 9; i++) { var u = (T * 0.45 + i / 9) % 1, r = 0.17 * sin(u * Math.PI) * (0.5 + rnd(i)); g.add('sph', p(-0.25 + u * 0.65, 0.42 + 0.05 * sin(i * 3), (rnd(i + 3) - 0.5) * 0.4), [r, r, r], C.white, { r: 0.1 }); } },
    lbm: function (g, p, T) { for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) { var q = 0.5 + 0.5 * sin(T * 3 + i + j * 2), a = p(i * 0.3, 0.25, j * 0.3); g.add('sph', a, [0.12 + q * 0.05, 0.12 + q * 0.05, 0.12 + q * 0.05], i || j ? C.s1 : C.s2, { e: q * 0.4 }); if (i || j) g.rod(p(0, 0.25, 0), a, 0.014, C.steel, MET); } },
    lbm_d3q19: function (g, p, T) { for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) for (var k = -1; k <= 1; k++) { var m = Math.abs(i) + Math.abs(j) + Math.abs(k); if (m > 2) continue; var a = p(i * 0.27, 0.42 + j * 0.27, k * 0.27), q = 0.5 + 0.5 * sin(T * 3 - m * 2 + i); g.add('sph', a, [0.11, 0.11, 0.11], m === 0 ? C.s2 : m === 1 ? C.s1 : C.s3, { e: q * 0.4 }); if (m) g.rod(p(0, 0.42, 0), a, 0.01, C.steel, MET); } },
    sph: function (g, p, T) { for (var i = 0; i < 26; i++) { var x = (i % 7 - 3) * 0.12, l = Math.floor(i / 7), w = 0.09 * sin(T * 2.2 - x * 6); g.add('sph', p(x + 0.03 * l, 0.07 + l * 0.11 + Math.max(0, w * (l + 1) * 0.6 + 0.05), (rnd(i) - 0.5) * 0.4), [0.14, 0.14, 0.14], mix3(C.s1, C.white, Math.max(0, w * 5)), SAT); } },
    dns_3d: function (g, p, T) { for (var i = 0; i < 27; i++) { var a = i % 3 - 1, b = Math.floor(i / 3) % 3 - 1, d = Math.floor(i / 9) - 1, q = sin(T * 1.8 + a * 2 + b * 1.3 + d * 2.2); g.add('box', p(a * 0.24, 0.4 + b * 0.24, d * 0.24), [0.17, 0.17, 0.17], q > 0 ? mix3(C.pale, C.s2, q) : mix3(C.pale, C.s1, -q), { ry: T * 0.6 + i, rx: T * 0.4, m: 0.1, r: 0.4 }); } },
    des_hybrid: function (g, p, T) { g.add('cyl', p(-0.25, 0.3, 0), [0.26, 0.6, 0.26], C.steel, MET); g.add('tor', p(-0.25, 0.3, 0), [0.4, 0.3, 0.4], C.s3, { e: 0.4 }); for (var i = 0; i < 9; i++) { var u = (T * 0.25 + i / 9) % 1, s = (i % 2 ? 1 : -1); g.add('tor', p(-0.1 + u * 0.55, 0.3, s * (0.08 + u * 0.12)), [0.1 + u * 0.16, 0.2, 0.1 + u * 0.16], s > 0 ? C.s1 : C.s2, { r: 0.4 }); } },
    turbomachinery: function (g, p, T) { g.add('cyl', p(0, 0.34, 0), [0.28, 0.24, 0.28], C.steel, MET); g.add('cone', p(0, 0.55, 0), [0.28, 0.2, 0.28], C.s2, SAT); for (var i = 0; i < 9; i++) { var a = i * TAU / 9 + T * 2.2; g.add('slab', p(cos(a) * 0.27, 0.34, sin(a) * 0.27), [0.3, 0.2, 0.025], C.s1, { ry: -a, rx: 0.7, m: 0.7, r: 0.3 }); } g.add('tor', p(0, 0.34, 0), [1.02, 0.5, 1.02], C.dark, MET); },
    lagrangian_particles: function (g, p, T) { for (var i = 0; i < 16; i++) { var u = (T * 0.16 + i / 16) % 1, a = u * 11, r = 0.36 * (1 - u * 0.7), k = 0.06 + 0.05 * rnd(i); g.add('sph', p(cos(a) * r, 0.1 + u * 0.75, sin(a) * r), [k * 1.4, k * 1.4, k * 1.4], i % 3 ? C.s1 : C.s2, SAT); } },
    dem_granular: function (g, p, T) { [[5, 0], [4, 1], [3, 2], [2, 3], [1, 4]].forEach(function (l) { for (var i = 0; i < l[0]; i++) for (var j = 0; j < Math.min(2, l[0]); j++) g.add('sph', p((i - (l[0] - 1) / 2) * 0.155, 0.08 + l[1] * 0.125, (j - (Math.min(2, l[0]) - 1) / 2) * 0.16), [0.155, 0.155, 0.155], mix3([0.78, 0.6, 0.38], C.pale, rnd(i + l[1] * 7 + j)), MAT); }); var u = (T * 0.7) % 1; g.add('sph', p(0, 1 - u * 0.3, 0), [0.14, 0.14, 0.14], C.s2, MAT); },
    nbody_barnes_hut: function (g, p, T) { g.add('sph', p(0, 0.4, 0), [0.2, 0.2, 0.2], [1, 0.8, 0.45], { e: 0.8 }); for (var i = 0; i < 9; i++) { var r = 0.2 + i * 0.035, a = T * (1.5 / (1 + i * 0.3)) + i * 2.1, k = 0.05 + 0.05 * rnd(i); g.add('sph', p(cos(a) * r, 0.4 + 0.1 * sin(a + i), sin(a) * r), [k, k, k], i % 2 ? C.s1 : C.g3, { e: 0.3 }); } [[0.86, 0], [0.43, 0.215]].forEach(function (q) { [-1, 1].forEach(function (s) { g.add('slab', p(q[1] + s * q[0] / 2, 0.06, q[1]), [0.02, 0.02, q[0]], C.s3, { e: 0.6 }); g.add('slab', p(q[1], 0.06, q[1] + s * q[0] / 2), [q[0], 0.02, 0.02], C.s3, { e: 0.6 }); }); }); },
    population_balance: function (g, p, T) { var m = 3 + 1.6 * sin(T * 0.8); for (var i = 0; i < 8; i++) { var h = 0.06 + 0.62 * Math.exp(-Math.pow((i - m) / 1.7, 2)); g.add('box', p((i - 3.5) * 0.1, h / 2, 0), [0.085, h, 0.36], mix3(C.s1, C.g3, i / 7), SAT); } },
    combustion: function (g, p, T) { g.add('cyl', p(0, 0.08, 0), [0.4, 0.16, 0.4], C.dark, MET); [[0.42, 0.62, [0.95, 0.42, 0.12]], [0.3, 0.46, [1, 0.66, 0.2]], [0.16, 0.26, [0.55, 0.75, 1]]].forEach(function (q, i) { var f = 1 + 0.12 * sin(T * 9 + i * 2) + 0.06 * sin(T * 17); g.add('cone', p(0.02 * sin(T * 7 + i), 0.16 + q[1] * f / 2 + i * 0.001, 0.05 * i), [q[0], q[1] * f, q[0]], q[2], { e: 0.95 }); }); },
    reactive_transport: function (g, p, T) { for (var i = 0; i < 9; i++) for (var j = 0; j < 3; j++) { var x = i / 8, f = (T * 0.2) % 1.3, k = 1 / (1 + Math.exp((x - f + 0.07 * sin(j * 2)) * 18)), h = 0.16 + 0.26 * Math.exp(-Math.pow((x - f) * 6, 2)); g.add('box', p((i - 4) * 0.09, h / 2, (j - 1) * 0.22), [0.085, h, 0.2], mix3(C.s1, C.s2, k), SAT); } },
    phase_field_solidification: function (g, p, T) { var k = 0.55 + 0.45 * sin(T * 0.5); g.add('sph', p(0, 0.3, 0), [0.14, 0.14, 0.14], C.white, SAT); for (var i = 0; i < 6; i++) { var a = i * TAU / 6, L = 0.42 * (0.4 + 0.6 * k); g.rod(p(0, 0.3, 0), p(cos(a) * L, 0.3, sin(a) * L), 0.028, C.white, SAT); [0.4, 0.62, 0.82].forEach(function (u, j) { [-1, 1].forEach(function (s) { var b = a + s * 1.05, l = 0.15 * (1 - u * 0.6) * k, o = [cos(a) * L * u, sin(a) * L * u]; g.rod(p(o[0], 0.3, o[1]), p(o[0] + cos(b) * l, 0.3, o[1] + sin(b) * l), 0.017, C.s1, SAT); }); }); } },
    poisson_nernst_planck: function (g, p, T) { [-1, 1].forEach(function (s) { g.add('slab', p(s * 0.38, 0.35, 0), [0.05, 0.66, 0.6], s > 0 ? C.s1 : C.s2, MET); }); for (var i = 0; i < 12; i++) { var s = i % 2 ? 1 : -1, u = (T * 0.22 + rnd(i)) % 1; g.add('sph', p(s * (u - 0.5) * 0.62, 0.1 + 0.5 * rnd(i + 4), (rnd(i + 8) - 0.5) * 0.5), [0.1, 0.1, 0.1], s > 0 ? C.s2 : C.s1, { e: 0.35 }); } },
    battery_p2d: function (g, p, T) { [[-0.36, 0.05, [0.8, 0.48, 0.25]], [-0.22, 0.2, C.dark], [0, 0.1, C.white], [0.2, 0.2, C.s1], [0.36, 0.05, C.steel]].forEach(function (q) { g.add('box', p(q[0], 0.3, 0), [q[1], 0.58, 0.55], q[2], SAT); }); for (var i = 0; i < 6; i++) { var u = (T * 0.28 + i / 6) % 1; g.add('sph', p(-0.28 + u * 0.56, 0.64 + 0.09 * sin(u * Math.PI), (i % 3 - 1) * 0.17), [0.09, 0.09, 0.09], C.s3, { e: 0.6 }); } },
    radiation_dom: function (g, p, T) { g.add('sph', p(0, 0.42, 0), [0.24, 0.24, 0.24], [1, 0.72, 0.3], { e: 0.95 }); for (var i = 0; i < 16; i++) { var y = 1 - 2 * (i + 0.5) / 16, r = Math.sqrt(1 - y * y), a = i * 2.4, q = 0.17 + 0.05 * ((T * 1.5 + i * 0.3) % 1), L = 0.36; g.rod(p(cos(a) * r * q, 0.42 + y * q, sin(a) * r * q), p(cos(a) * r * L, 0.42 + y * L, sin(a) * r * L), 0.012, [1, 0.6, 0.25], { e: 0.9 }); } },
    fsi: function (g, p, T) { g.add('box', p(-0.34, 0.2, 0), [0.1, 0.4, 0.5], C.dark, SAT); var a = p(-0.3, 0.3, 0); for (var i = 1; i <= 8; i++) { var x = i / 8, b = p(-0.3 + x * 0.7, 0.3 + 0.2 * x * x * sin(T * 2.4), 0); [-0.18, 0, 0.18].forEach(function (z) { g.rod([a[0], a[1], a[2] + z], [b[0], b[1], b[2] + z], 0.03, mix3(C.s1, C.s2, x * Math.abs(sin(T * 2.4))), SAT); }); a = b; } },
    mhd_2d: function (g, p, T) { [-1, 1].forEach(function (s) { g.add('box', p(0, 0.35 + s * 0.28, 0), [0.6, 0.14, 0.6], s > 0 ? C.s2 : C.s1, SAT); }); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { var u = ((T * 0.3 + i / 4) % 1) - 0.5; g.add('sph', p(u * 0.85, 0.35, (j - 1.5) * 0.14 * (1 - 0.4 * cos(u * 4))), [0.08, 0.08, 0.08], C.s3, { e: 0.4 }); } },
    acoustics: function (g, p, T) { g.add('sph', p(0, 0.16, 0), [0.16, 0.16, 0.16], C.s2, { e: 0.4 }); for (var i = 0; i < 4; i++) { var u = (T * 0.4 + i / 4) % 1; g.add('tor', p(0, 0.16, 0), [0.18 + u * 0.8, 0.5 * (1 - u) + 0.05, 0.18 + u * 0.8], mix3(C.s1, C.steel, u), { e: 0.4 * (1 - u) }); } },
    acoustic_helmholtz: function (g, p, T) { grid2(7, function (i, j, x, z) { var a = sin((i + 1) / 8 * TAU) * sin((j + 1) / 8 * TAU), h = 0.3 + 0.24 * a * cos(T * 2.4); g.add('box', p(x * 0.84, h / 2, z * 0.84), [0.105, h, 0.105], a > 0 ? mix3(C.pale, C.s2, a) : mix3(C.pale, C.s1, -a), SAT); }); },
    gaussian_plume: function (g, p, T) { g.add('cyl', p(-0.36, 0.24, 0), [0.14, 0.48, 0.14], C.s2, SAT); for (var i = 0; i < 9; i++) { var u = (T * 0.16 + i / 9) % 1, r = 0.08 + u * 0.26; g.add('sph', p(-0.36 + u * 0.72, 0.52 + 0.16 * Math.sqrt(u), 0.05 * sin(i * 4) * u), [r * 1.2, r * 0.8, r], mix3(C.dark, C.pale, 0.4 + u * 0.6), MAT); } },
    city_wind: function (g, p, T) { [[-0.22, 0.62, -0.18], [0.12, 0.38, -0.24], [0.3, 0.78, 0.02], [-0.08, 0.3, 0.12], [-0.3, 0.44, 0.24], [0.16, 0.5, 0.28]].forEach(function (b, i) { g.add('box', p(b[0], b[1] / 2, b[2]), [0.19, b[1], 0.19], i % 2 ? C.pale : C.steel, SAT); }); for (var i = 0; i < 8; i++) { var u = (T * 0.35 + i / 8) % 1, z = (i % 4 - 1.5) * 0.2; g.rod(p(-0.45 + u * 0.8, 0.26 + 0.1 * (i % 3), z), p(-0.33 + u * 0.8, 0.26 + 0.1 * (i % 3), z), 0.014, C.s1, { e: 0.8 }); } },
    pipe_network: function (g, p, T) { var N = [[-0.34, -0.3], [0.05, -0.3], [0.36, -0.05], [-0.34, 0.1], [0.05, 0.1], [0.2, 0.36]], E = [[0, 1], [1, 2], [0, 3], [1, 4], [3, 4], [4, 5], [2, 5]]; E.forEach(function (e, i) { var a = N[e[0]], b = N[e[1]], u = (T * 0.5 + i * 0.3) % 1; g.rod(p(a[0], 0.24, a[1]), p(b[0], 0.24, b[1]), 0.04, C.steel, MET); g.add('sph', p(mix(a[0], b[0], u), 0.24, mix(a[1], b[1], u)), [0.12, 0.12, 0.12], C.s1, { e: 0.6 }); }); N.forEach(function (n) { g.add('sph', p(n[0], 0.24, n[1]), [0.15, 0.15, 0.15], C.dark, MET); }); },
    adjoint: function (g, p, T) { g.add('sph', p(0, 0.34, 0), [0.8, 0.2, 0.5], C.steel, { rz: 0.12, m: 0.8, r: 0.3 }); for (var i = 0; i < 6; i++) { var x = (i - 2.5) * 0.13, l = 0.1 + 0.12 * Math.abs(sin(T * 1.5 + i)), y = 0.4 + 0.05 * cos(x * 3); g.rod(p(x, y, 0), p(x, y + l, 0), 0.012, C.s3, { e: 0.6 }); g.add('cone', p(x, y + l + 0.04, 0), [0.07, 0.09, 0.07], C.s3, { e: 0.6 }); } },
    topology_opt: function (g, p, T) { var N = [[-0.4, 0.08], [-0.15, 0.08], [0.15, 0.08], [0.4, 0.08], [-0.28, 0.5], [0, 0.62], [0.28, 0.5]], k = 0.5 + 0.5 * sin(T * 0.9); [[0, 1, 1], [1, 2, 1], [2, 3, 1], [0, 4, 2], [4, 5, 2], [5, 6, 2], [6, 3, 2], [4, 1, 0.6], [1, 5, 0.7], [5, 2, 0.7], [2, 6, 0.6]].forEach(function (e) { [-0.14, 0.14].forEach(function (z) { g.rod(p(N[e[0]][0], N[e[0]][1], z), p(N[e[1]][0], N[e[1]][1], z), 0.016 + 0.016 * e[2] * (0.6 + 0.4 * k), e[2] > 1.5 ? C.s2 : C.s1, SAT); }); }); },
    fea: function (g, p, T) { var q = 0.16 * (0.5 + 0.5 * sin(T * 1.6)); g.add('box', p(-0.4, 0.38, 0), [0.07, 0.66, 0.5], C.dark, SAT); for (var i = 0; i < 6; i++) { var x = (i + 0.5) / 6, y = 0.42 - q * x * x * 1.4; g.add('box', p(-0.36 + x * 0.76, y, 0), [0.122, 0.2, 0.3], mix3(C.s2, C.s1, x), { rz: -q * x * 2.4, r: 0.4 }); } g.add('cone', p(0.36, 0.76 - q, 0), [0.12, 0.18, 0.12], C.s3, { rx: Math.PI, e: 0.5 }); },
    postprocess: function (g, p, T) { g.add('box', p(0, 0.44, 0), [0.84, 0.6, 0.08], C.dark, SAT); g.add('box', p(0, 0.07, 0), [0.3, 0.14, 0.24], C.steel, MET); for (var i = 0; i < 8; i++) for (var j = 0; j < 5; j++) { var q = 0.5 + 0.5 * sin(i * 0.7 + T * 1.4) * cos(j * 0.9 - T * 0.5); g.add('slab', p((i - 3.5) * 0.095, 0.44 + (j - 2) * 0.1, 0.05), [0.09, 0.094, 0.015], q > 0.5 ? mix3(C.s3, C.s2, q * 2 - 1) : mix3(C.s1, C.s3, q * 2), { e: 0.75 }); } }
  };
  var AU = null, AUn = null;
  function auditLayout(nar) {
    var F = window.__FAM; if (!F) return null; var o = [], fam = [], ph = 0.88, rows = nar ? [[[0, 5]], [[1, 2], [4, 2]], [[2, 3], [3, 2]], [[5, 4]]] : [[[0, 5], [1, 2], [4, 2]], [[2, 3], [3, 2], [5, 2]]], Z = nar ? [-3.7, -1.4, 0.9, 3.2] : [-1.85, 0.95];
    rows.forEach(function (r, ri) { var w = r.reduce(function (a, q) { return a + q[1]; }, 0) + (r.length - 1) * 0.55, x = -w / 2; r.forEach(function (q) { var m = F[q[0]].m; m.forEach(function (d, i) { o.push({ id: d.id, lim: !!d.l, x: (x + 0.5 + i % q[1]) * ph, z: (Z[ri] + Math.floor(i / q[1])) * ph }); }); fam.push({ k: F[q[0]].k, x: (x + q[1] / 2) * ph, z: (Z[ri] + 1.5) * ph }); x += q[1] + 0.55; }); });
    return { m: o, fam: fam };
  }
  S.audit = { cam: [0.1, 0.86, 10.6], at: [0, 0.1, 0.05], asp: 1.86, hero: 1.4, hot: 0.034, tap: function (s, i) { doc.dispatchEvent(new CustomEvent('auditpick', { detail: AU.m[i].id })); },
    view: function (s) { var d = LS('audit', { sel: '', zoom: false }), m = AU && AU.m.filter(function (q) { return q.id === d.sel; })[0], z = m && d.zoom, v = lerpTo(s, 'cam', z ? [m.x, 0.46, m.z, AUn ? 0.2 : 0.36] : AUn ? [0, 0.1, 0, 0.6] : [0, 0.1, 0.05, 1]); return { at: v.slice(0, 3), k: v[3] }; },
    draw: function (g, T, s) {
      var nar = s.w < 560; if (!AU || AUn !== nar) { AU = auditLayout(nar); AUn = nar; } if (!AU) return; var d = LS('audit', { sel: '', zoom: false }), up = lerpTo(s, 'up', AU.m.map(function (m, i) { return m.id === d.sel ? 1 : s.hv === i ? 0.45 : 0; })), foc = lerpTo(s, 'foc', [d.zoom ? 1 : 0])[0]; s.hit = [];
      AU.m.forEach(function (m, i) {
        var u = up[i], y = 0.12 + u * 0.16, n = new Pen(), z = 0.8, dim = 1 - foc * (1 - u) * 0.55;
        g.add('box', [m.x, y - 0.07, m.z], [0.8, 0.14, 0.8], mix3(mix3(C.floor, C.d ? C.white : C.dark, C.d ? 0.1 : 0.05), C.s3, u * 0.35), { r: 0.5 });
        if (m.lim) [-1, 1].forEach(function (k) { g.add('slab', [m.x + k * 0.385, y + 0.012, m.z], [0.035, 0.03, 0.8], C.s2, { e: 0.7 }); g.add('slab', [m.x, y + 0.012, m.z + k * 0.385], [0.8, 0.03, 0.035], C.s2, { e: 0.7 }); });
        /* da lontano si anima tutto; da vicino gli altri modellini restano fermi e più spenti */
        MOD[m.id](n, function (a, b, c) { return [m.x + a * z, y + b * z, m.z + c * z]; }, (foc > 0.5 && u < 0.3 ? 1.4 : T) + i * 0.7, C.s1);
        Object.keys(n.b).forEach(function (kk) { var a = n.b[kk], o = g.b[kk] || (g.b[kk] = []); for (var r = 0; r < a.length; r += 18) for (var q = 0; q < 18; q++) { var v = a[r + q]; if (q % 4 !== 3 && q < 11) v *= z; if (q >= 12 && q < 15) v = mix(C.d ? 0.17 : 0.82, v, dim); if (q === 15) v *= dim; o.push(v); } });
        s.hit.push([m.x, y + 0.25, m.z]); if (s.hv === i || (m.id === d.sel && foc < 0.5)) g.label([m.x, y + 0.98, m.z], m.id, 1);
      });
      if (foc < 0.4 && !nar) AU.fam.forEach(function (f) { g.label([f.x, 0.05, f.z + 0.14], t(f.k)); }); s.lt = T;
    } };

  /* timbra un modellino (coordinate locali) nel mondo: posizione, scala, luminosità */
  function stamp(g, fn, x, y, z, k, T, c, dim) {
    var n = new Pen(); fn(n, function (a, b, d) { return [x + a * k, y + b * k, z + d * k]; }, T, c); dim = dim === undefined ? 1 : dim;
    Object.keys(n.b).forEach(function (kk) { var a = n.b[kk], o = g.b[kk] || (g.b[kk] = []); for (var r = 0; r < a.length; r += 18) for (var q = 0; q < 18; q++) { var v = a[r + q]; if (q < 11 && q % 4 !== 3) v *= k; if (q >= 12 && q < 15) v = mix(C.d ? 0.2 : 0.82, v, dim); if (q === 15) v *= dim; o.push(v); } });
  }
  /* chi sono: quattro tappe, un solo cavo */
  var STEP = [
    function (g, p, T, c) { g.add('box', p(-0.28, 0.55, -0.15), [0.62, 1.1, 0.34], C.pale, SAT); g.add('box', p(-0.28, 0.55, 0.03), [0.52, 0.98, 0.02], C.dark, SAT); [0.82, 0.55, 0.28].forEach(function (y, r) { for (var i = 0; i < 5; i++) { g.add('box', p(-0.48 + i * 0.1, y, 0.07), [0.085, 0.18, 0.07], [C.steel, C.s1, C.steel, C.s3, C.steel][(i + r) % 5], SAT); g.add('sph', p(-0.48 + i * 0.1, y + 0.05, 0.11), [0.025, 0.025, 0.025], C.s3, { e: Math.sin(T * 5 + i * 2 + r * 3) > 0 ? 1 : 0.1 }); } }); g.add('box', p(0.42, 0.22, 0.28), [0.95, 0.07, 0.34], C.black, SAT); [0, 0.35, 0.8].forEach(function (x) { g.add('box', p(x + 0.02, 0.1, 0.28), [0.05, 0.2, 0.3], C.steel, MET); }); for (var i = 0; i < 3; i++) { var u = (T * 0.22 + i / 3) % 1, s = Math.min(1, u * 8, (1 - u) * 8); g.add('box', p(-0.02 + u * 0.88, 0.34, 0.28), [0.17 * s, 0.17 * s, 0.17 * s], c, SAT); } },
    function (g, p, T, c) { var a = 0.5 * sin(T * 0.9), s = 1.05 + 0.18 * sin(T * 1.3), e = -1.35 + 0.3 * sin(T * 1.3 + 1), sh = [0, 0.42, 0], el = [sin(a) * cos(s) * 0.52, 0.42 + sin(s) * 0.52, cos(a) * cos(s) * 0.52], w = [el[0] + sin(a) * cos(s + e) * 0.46, el[1] + sin(s + e) * 0.46, el[2] + cos(a) * cos(s + e) * 0.46], P = function (q) { return p(q[0], q[1], q[2] - 0.2); }; g.add('cyl', p(0, 0.08, -0.2), [0.62, 0.16, 0.62], C.dark, MET); g.add('cyl', p(0, 0.27, -0.2), [0.36, 0.26, 0.36], c, SAT); g.add('sph', P(sh), [0.3, 0.3, 0.3], C.dark, SAT); g.rod(P(sh), P(el), 0.085, c, SAT); g.add('sph', P(el), [0.22, 0.22, 0.22], C.dark, SAT); g.rod(P(el), P(w), 0.06, c, SAT); g.add('sph', P(w), [0.14, 0.14, 0.14], C.steel, MET); [-0.05, 0.05].forEach(function (d) { g.add('box', p(w[0] + d, w[1] - 0.12, w[2] - 0.2), [0.025, 0.17, 0.05], C.steel, MET); }); g.add('box', p(0.55, 0.12, 0.35), [0.24, 0.24, 0.24], C.pale, SAT); },
    function (g, p, T, c) { g.add('slab', p(-0.35, 0.07, 0.3), [0.72, 0.06, 0.6], [0.09, 0.3, 0.31], SAT); g.add('box', p(-0.35, 0.14, 0.3), [0.24, 0.08, 0.24], C.black, SAT); for (var i = 0; i < 6; i++) g.add('cyl', p(-0.62 + i * 0.1, 0.16, 0.06), [0.07, 0.13, 0.07], C.steel, MET); g.rod(p(-0.2, 0.55, -0.35), p(0.45, 0.55, -0.35), 0.38, C.steel, MET); for (i = 0; i < 12; i++) { var a = i * TAU / 12; g.add('box', p(0.12, 0.55 + 0.4 * sin(a), -0.35 + 0.4 * cos(a)), [0.58, 0.05, 0.09], C.dark, { rx: -a, m: 0.7, r: 0.4 }); } g.add('tor', p(0.47, 0.55, -0.35), [0.62, 0.9, 0.62], [0.8, 0.48, 0.25], { rz: Math.PI / 2, m: 0.7, r: 0.35 }); g.rod(p(0.4, 0.55, -0.35), p(0.78, 0.55, -0.35), 0.07, C.pale, MET); for (i = 0; i < 3; i++) { a = T * 3 + i * TAU / 3; g.add('box', p(0.8, 0.55 + 0.13 * sin(a), -0.35 + 0.13 * cos(a)), [0.05, 0.07, 0.07], c, { rx: -a, e: 0.3 }); } },
    function (g, p, T, c) { g.add('cyl', p(0, 0.08, 0), [1.15, 0.12, 1.15], C.dark, SAT); g.add('sph', p(0, 0.62, 0), [0.4, 0.4, 0.4], C.white, { m: 0.2, r: 0.15 }); g.add('tor', p(0, 0.62, 0), [0.62, 0.5, 0.62], c, { rx: 0.4, rz: T * 0.6, e: 0.4 }); for (var i = 0; i < 6; i++) { var a = i * TAU / 6 + T * 0.35, q = p(cos(a) * 0.6, 0.55 + 0.16 * sin(a * 2 + T), sin(a) * 0.6); g.add('box', q, [0.2, 0.2, 0.2], [C.s1, C.s3, C.g3][i % 3], { ry: -a, m: 0.2, r: 0.3 }); g.rod(p(0, 0.62, 0), q, 0.012, C.steel, MET); var u = (T * 0.7 + i / 6) % 1; g.add('sph', mix3(p(0, 0.62, 0), q, i % 2 ? u : 1 - u), [0.07, 0.07, 0.07], C.s2, { e: 0.9 }); } }
  ];
  S.path = { asp: 2.5, cam: [0.1, 0.34, 7.3], at: [0, 0.62, 0.1], hero: 1, hot: 0.09, view: function (s) { return s.w < 560 ? { at: [0, 0.35, 0], k: 0.6 } : { at: [0, 0.62, 0.1], k: 1 }; }, tap: function (s, i) { doc.dispatchEvent(new CustomEvent('pathpick', { detail: i })); }, draw: function (g, T, s) {
    var sel = LS('path', -1), nar = s.w < 560, X = nar ? [[-1.15, -1.3], [1.15, -1.3], [-1.15, 1.25], [1.15, 1.25]] : [[-3.55, 0.25], [-1.2, -0.25], [1.2, 0.25], [3.55, -0.25]], up = lerpTo(s, 'up', X.map(function (q, i) { return i === sel ? 1 : s.hv === i ? 0.5 : 0; })), i, k; s.hit = [];
    var way = function (u) { var f = Math.max(0, Math.min(2.999, u * 3)), j = Math.floor(f), w = f - j, a = X[j], b = X[j + 1]; w = w * w * (3 - 2 * w); return [mix(a[0], b[0], f - j), 0.05, mix(a[1], b[1], w) + 0.72]; };
    for (i = 0; i < 48; i++) g.rod(way(i / 48), way((i + 1) / 48), 0.035, C.dark, SAT); for (i = 0; i < 14; i++) { k = (i / 14 + T * 0.07) % 1; var q = way(k); g.add('sph', [q[0], 0.09, q[2]], [0.11, 0.11, 0.11], C.s2, { e: 0.9 }); }
    X.forEach(function (q, j) { var u = up[j], y = 0.1 + u * 0.22; g.add('cyl', [q[0], y - 0.06, q[1]], [1.95, 0.12, 1.95], mix3(C.floor, C.d ? C.white : C.dark, 0.1), { r: 0.5 }); g.add('tor', [q[0], y, q[1]], [1.98, 0.6, 1.98], mix3(C.steel, C.s2, u), { e: u * 0.6 }); stamp(g, STEP[j], q[0], y, q[1], 1.02, T + j, [C.s1, C.s2, C.s2, C.s3][j], 1); s.hit.push([q[0], y + 0.6, q[1]]); });
  } };

  /* ponte trifase a tiristori: la tensione d'uscita è quella calcolata da NEXUS (assets/data/nexus-b6.json) */
  S.b6 = { asp: 1.9, cam: [0.3, 0.42, 11.6], at: [0, 1.15, -0.4], hero: 2.2, view: function (s) { return { at: [0, 1.15, -0.4], k: s.w < 560 ? 0.8 : 1 }; }, draw: function (g, T, s) {
    var d = LS('b6', null); if (!d) return; var N = d.vd.length, per = 7, u = (T / per) % 1, ix = Math.floor(u * N) % N, vd = d.vd[ix], al = d.a / 360, i, k, PH = [-Math.PI, Math.PI / 3, -Math.PI / 3], pc = [C.s1, C.s2, C.s3], cu = [0.78, 0.5, 0.28];
    var ph = function (k, x) { return Math.sin(TAU * x + PH[k]); }, best = function (x, sg) { var b = 0, m = -9; for (var k = 0; k < 3; k++) { var v = sg * ph(k, x); if (v > m) { m = v; b = k; } } return b; }, on = vd > 4, up = best(u - al, 1), lo = best(u - al, -1), X = [-1.25, 0, 1.25];
    g.add('slab', [0.2, 0.05, 0], [7.8, 0.08, 3.7], C.d ? [0.06, 0.16, 0.15] : [0.16, 0.36, 0.33], SAT);
    /* sorgenti, sbarre, tiristori */
    X.forEach(function (x, k) { var z = (k - 1) * 1.05, yb = 1.02 + k * 0.17, xs = -2.55 + k * 0.17, act = on && (up === k || lo === k), w = { m: 0.8, r: 0.3, e: act ? 0.12 : 0 }; for (i = 0; i < 6; i++) g.add('tor', [-3.2, 0.2 + i * 0.095, z], [0.62, 1.1, 0.62], mix3(pc[k], C.dark, 0.12), { m: 0.4, r: 0.35, e: 0.1 + 0.25 * Math.max(0, ph(k, u)) }); g.rod([-3.2, 0.1, z], [-3.2, yb, z], 0.07, C.steel, MET);
      [[[-3.2, yb, z], [xs, yb, z]], [[xs, yb, z], [xs, yb, 0]], [[xs, yb, 0], [x, yb, 0]], [[x, yb, 0], [x, 0.16, 0]], [[x, 0.16, -1.5], [x, 0.16, 1.5]]].forEach(function (q) { g.rod(q[0], q[1], 0.034, cu, w); });
      [[-0.78, up], [0.78, lo]].forEach(function (q) { var a = on && q[1] === k; g.add('cyl', [x, 0.3, q[0]], [0.66, 0.16, 0.66], C.dark, MET); g.add('cyl', [x, 0.41, q[0]], [0.52, 0.1, 0.52], a ? pc[k] : C.steel, a ? { e: 0.85 } : MET); g.add('cyl', [x, 0.5, q[0]], [0.62, 0.09, 0.62], C.steel, MET); if (a) g.add('tor', [x, 0.42, q[0]], [0.86, 0.5, 0.86], pc[k], { e: 0.9 }); });
      g.label([-3.2, yb + 0.28, z], ['A', 'B', 'C'][k], act); });
    g.rod([-1.5, 0.16, -1.5], [3.2, 0.16, -1.5], 0.05, cu, MET); g.rod([-1.5, 0.16, 1.5], [3.2, 0.16, 1.5], 0.05, cu, MET); g.rod([3.2, 0.16, -1.5], [3.2, 0.16, -0.6], 0.05, cu, MET); g.rod([3.2, 0.16, 0.6], [3.2, 0.16, 1.5], 0.05, cu, MET); g.label([2.1, 0.42, -1.5], '+'); g.label([2.1, 0.42, 1.5], '−');
    var h = Math.pow(vd / 245, 2); g.rod([3.2, 0.42, -0.6], [3.2, 0.42, 0.6], 0.2, mix3(C.pale, [1, 0.45, 0.15], h * 0.8), { e: h * 0.75 }); for (i = 0; i < 5; i++) g.add('tor', [3.2, 0.42, -0.46 + i * 0.23], [0.52, 0.52, 0.52], C.steel, { rx: Math.PI / 2, m: 0.9, r: 0.3 });
    /* corrente: solo lungo la strada che conduce davvero */
    if (on) { var side = function (k, sg) { var x = X[k], z = (k - 1) * 1.05, yb = 1.02 + k * 0.17, xs = -2.55 + k * 0.17; return [[-3.2, yb, z], [xs, yb, z], [xs, yb, 0], [x, yb, 0], [x, 0.24, 0], [x, 0.58, sg * 0.78], [x, 0.24, sg * 1.5], [3.2, 0.24, sg * 1.5], [3.2, 0.42, 0]]; }, L = side(up, -1).concat(side(lo, 1).reverse().slice(1)), D = [0]; for (i = 1; i < L.length; i++) D.push(D[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1], L[i][2] - L[i - 1][2])); var tot = D[D.length - 1]; for (k = 0; k < 34; k++) { var w = ((k / 34 + T * 0.09) % 1) * tot, j = 0; while (D[j + 1] < w) j++; var p = mix3(L[j], L[j + 1], (w - D[j]) / (D[j + 1] - D[j])), r = 0.08 + 0.05 * vd / 245; g.add('sph', [p[0], p[1] + 0.05, p[2]], [r, r, r], [1, 0.86, 0.5], { e: 1 }); } }
    /* oscilloscopio sul fondo */
    var Wx = function (q) { return -3.35 + q * 6.9; }, Wy = function (v) { return 1.72 + v / 245 * 0.92; }, zw = -2.32; g.add('slab', [0.1, 1.95, zw - 0.09], [7.3, 2.2, 0.08], C.black, { r: 0.25 }); g.add('slab', [0.1, Wy(0), zw - 0.035], [6.9, 0.012, 0.01], C.steel, { e: 0.25 });
    for (k = 0; k < 3; k++) for (i = 0; i < 70; i++) { var a0 = i / 70, a1 = (i + 1) / 70; g.rod([Wx(a0), Wy(141.4 * ph(k, a0)), zw], [Wx(a1), Wy(141.4 * ph(k, a1)), zw], 0.011, pc[k], { e: 0.6 }, 'box'); }
    for (i = 0; i < 199; i++) { var b0 = d.vd[Math.floor(i / 200 * N)], b1 = d.vd[Math.floor((i + 1) / 200 * N)], past = i / 200 < u; g.rod([Wx(i / 200), Wy(b0), zw + 0.03], [Wx((i + 1) / 200), Wy(b1), zw + 0.03], past ? 0.024 : 0.012, past ? [1, 0.86, 0.5] : C.steel, { e: past ? 1 : 0.35 }, 'box'); }
    g.add('sph', [Wx(u), Wy(vd), zw + 0.06], [0.13, 0.13, 0.13], C.white, { e: 1 }); g.label([Wx(u), Wy(vd) + 0.24, zw], (window.I18N ? window.I18N.fmt(vd, 0) : vd) + ' V', 1);
  } };

  /* deriva: la fila blu è il contatore intero, quella arancio il double con lo scarto calcolato nella demo */
  S.drift = { asp: 1.5, cam: [-0.5, 0.36, 9.8], at: [0, 0.6, 0], hero: 1, draw: function (g, T, s) {
    var d = LS('drift', null); if (!d) return; var n = 30, e = lerpTo(s, 'e', Array.apply(null, Array(n)).map(function (_, i) { return d.e[Math.round(i / (n - 1) * (d.e.length - 1))]; })), run = (T * 0.22) % 1.25, i;
    g.add('slab', [0, 0.03, 0], [7.2, 0.05, 2.9], C.dark, SAT); for (i = 0; i <= 10; i++) g.add('slab', [-3.4 + i * 0.68, 0.06, 0], [0.015, 0.012, 2.7], C.steel, { e: 0.15 });
    for (i = 0; i < n; i++) { var x = -3.35 + i * 0.231, q = i / (n - 1), li = Math.max(0, 1 - Math.abs(q - run) * 14), dv = e[i], y = 0.62; g.add('box', [x, y, -0.62], [0.19, 0.19, 0.42], C.s1, { m: 0.3, r: 0.3, e: li * 0.7 }); g.add('box', [x, y + dv * 0.95, 0.62], [0.19, 0.19, 0.42], mix3(C.s1, C.s2, Math.min(1, Math.abs(dv) * 2)), { m: 0.3, r: 0.3, e: li * 0.7, rz: i ? (dv - e[i - 1]) * 2 : 0 }); g.add('slab', [x, y, 0.62], [0.19, 0.012, 0.42], C.steel, { e: 0.2 }); if (Math.abs(dv) > 0.02) g.rod([x, y, 0.86], [x, y + dv * 0.95, 0.86], 0.012, C.s2, { e: 0.6 }); }
    g.label([-3.2, 1.05, -0.62], t('js.s_int')); g.label([-3.2, 1.05, 0.62], 'double'); g.label([3.5, 0.62 + e[n - 1] * 0.95 + (e[n - 1] < 0 ? -0.34 : 0.34), 0.62], d.lab, 1); s.lt = T;
  } };

  /* SPAZIO: misura, arreda, prova, cambia stile */
  var PAL = [[[0.66, 0.49, 0.33], [0.2, 0.42, 0.46], [0.94, 0.92, 0.88]], [[0.82, 0.72, 0.58], [0.72, 0.36, 0.24], [0.86, 0.9, 0.84]], [[0.5, 0.52, 0.54], [0.84, 0.62, 0.2], [0.93, 0.88, 0.83]], [[0.34, 0.25, 0.2], [0.33, 0.45, 0.34], [0.78, 0.83, 0.88]]];
  S.spazio = { cam: [0.72, 0.6, 9.4], at: [0, 0.65, 0], hero: 8.5, draw: function (g, T, s) {
    var o = LS('spazio', null), st, tt; if (o && o.step >= 0) { if (s.stN !== o.n) { s.stN = o.n; s.st0 = T; } st = o.step; tt = T - s.st0; } else { st = Math.floor(T / 6) % 4; tt = T % 6; }
    if (!s.play) tt = [3, 5, 1.9, 1][st]; if (s.shown !== st) { s.shown = st; doc.dispatchEvent(new CustomEvent('spaziostep', { detail: st })); }
    var fp = st === 3 ? tt / 1.5 : 0, a = PAL[Math.floor(fp) % 4], b = PAL[(Math.floor(fp) + 1) % 4], f = win(fp % 1, 0.7, 1), fl = mix3(a[0], b[0], f), so = mix3(a[1], b[1], f), wa = mix3(a[2], b[2], f); if (C.d) wa = mix3(wa, [0, 0, 0], 0.22);
    g.add('box', [0, 0.05, 0], [4.4, 0.1, 3.4], fl, MAT); for (var i = 0; i < 8; i++) g.add('slab', [0, 0.103, -1.5 + i * 0.43], [4.35, 0.008, 0.012], mix3(fl, [0, 0, 0], 0.3), MAT);
    g.add('box', [0, 1.05, -1.7], [4.4, 1.9, 0.1], wa, MAT); g.add('box', [-2.2, 1.05, 0], [0.1, 1.9, 3.4], wa, MAT); g.add('box', [0.9, 1.25, -1.64], [1.3, 0.9, 0.06], C.dark, SAT); g.add('slab', [0.9, 1.25, -1.605], [1.18, 0.78, 0.03], [0.62, 0.8, 0.95], { e: 0.45 }); g.add('box', [0.9, 1.25, -1.58], [0.04, 0.8, 0.03], C.dark, SAT);
    var drop = function (j) { return st === 0 ? -1 : st === 1 ? win(tt, 0.3 + j * 0.5, 0.95 + j * 0.5) : 1; }, put = function (j, fn) { var k = drop(j); if (k <= 0.01) return; fn((1 - k) * (1 - k) * 2.4, k); };
    put(0, function (y) { g.add('slab', [0.35, 0.115 + y, 0.35], [2.0, 0.02, 1.35], mix3(so, C.white, 0.55), MAT); });
    /* prova: il divano scorre, tocca il tavolino, torna dove ci sta */
    var sx = 0.35, sz = -0.85, hit = 0; if (st === 2) { var m = tt % 5, go = win(m, 0.4, 1.5) * (1 - win(m, 2.7, 3.7)); sz = -0.85 + go * 0.72; hit = sz > -0.42 ? 1 : 0; }
    var sc = hit ? mix3(so, C.s2, 0.85) : so, se = hit ? { m: 0, r: 0.7, e: 0.25 } : MAT;
    put(1, function (y) { g.add('box', [sx, 0.32 + y, sz], [1.7, 0.28, 0.78], sc, se); g.add('box', [sx, 0.58 + y, sz - 0.32], [1.7, 0.5, 0.18], sc, se); [-0.8, 0.8].forEach(function (d) { g.add('box', [sx + d, 0.45 + y, sz], [0.16, 0.42, 0.78], sc, se); }); [-0.38, 0.38].forEach(function (d) { g.add('box', [sx + d, 0.5 + y, sz + 0.05], [0.7, 0.13, 0.6], mix3(sc, C.white, 0.14), se); }); });
    put(2, function (y) { g.add('box', [0.35, 0.4 + y, 0.4], [0.95, 0.06, 0.55], [0.55, 0.38, 0.25], SAT); [[-0.4, -0.2], [0.4, -0.2], [-0.4, 0.2], [0.4, 0.2]].forEach(function (q) { g.add('box', [0.35 + q[0], 0.24 + y, 0.4 + q[1]], [0.05, 0.28, 0.05], C.dark, SAT); }); g.add('cyl', [0.5, 0.49 + y, 0.4], [0.16, 0.12, 0.16], C.white, SAT); });
    put(3, function (y) { g.add('box', [-1.85, 0.62 + y, 0.2], [0.42, 1.04, 1.3], [0.62, 0.46, 0.32], SAT); [0.35, 0.68, 1.0].forEach(function (h) { g.add('box', [-1.66, h + y, 0.2], [0.1, 0.24, 1.18], C.dark, MAT); for (var i = 0; i < 8; i++) g.add('box', [-1.65, h - 0.02 + y, -0.3 + i * 0.13], [0.13, 0.16 + 0.05 * rnd(i + h * 9), 0.07], [so, C.pale, C.s2, C.s3][Math.floor(rnd(i * 3 + h) * 4)], MAT); }); });
    put(4, function (y) { g.add('cyl', [1.75, 0.13 + y, -1.2], [0.34, 0.05, 0.34], C.dark, MET); g.rod([1.75, 0.13 + y, -1.2], [1.75, 1.25 + y, -1.2], 0.022, C.steel, MET); g.add('cone', [1.75, 1.35 + y, -1.2], [0.46, 0.34, 0.46], [1, 0.88, 0.64], { e: 0.75 }); });
    put(5, function (y) { g.add('cyl', [1.75, 0.22 + y, 1.15], [0.34, 0.26, 0.34], C.pale, SAT); for (var i = 0; i < 9; i++) { var a = i * 2.4, r = 0.13 + 0.12 * rnd(i); g.add('sph', [1.75 + cos(a) * r, 0.55 + y + 0.32 * rnd(i + 4), 1.15 + sin(a) * r], [0.24, 0.2, 0.24], mix3([0.2, 0.45, 0.25], [0.45, 0.65, 0.3], rnd(i + 8)), MAT); } });
    if (st === 2) { var lb = hit ? 1 : 0; g.add('slab', [sx, 0.13, sz], [1.86, 0.015, 0.94], hit ? C.s2 : C.s3, { e: 0.8 }); g.label([sx, 1.15, sz], t(lb ? 'js.sz_hit' : 'js.sz_fit'), lb); }
    if (st === 0) { var ph = [2.3, 1.25, 1.55]; g.add('box', ph, [0.5, 0.96, 0.07], C.black, { ry: 0.72, rx: -0.12, r: 0.25 }); g.add('slab', [ph[0] + 0.027, ph[1] + 0.005, ph[2] + 0.03], [0.44, 0.86, 0.02], C.s3, { ry: 0.72, rx: -0.12, e: 0.55 });
      [[[-2.1, 0.16, 1.5], [2.1, 0.16, 1.5], 0.3, 4.2], [[2.05, 0.16, -1.6], [2.05, 0.16, 1.4], 1.4, 3.2], [[-2.08, 0.12, -1.58], [-2.08, 1.98, -1.58], 2.5, 1.9]].forEach(function (q) { var k = win(tt, q[2], q[2] + 0.9); if (k < 0.02) return; var e = mix3(q[0], q[1], k); g.rod(q[0], e, 0.022, C.s2, { e: 0.9 }); [q[0], e].forEach(function (w) { g.add('sph', w, [0.12, 0.12, 0.12], C.s2, { e: 0.8 }); }); g.rod(ph, e, 0.006, C.s2, { e: 0.8 }); if (k > 0.8) g.label(mix3(q[0], q[1], 0.5).map(function (v, j) { return v + (j === 1 ? 0.24 : 0); }), (window.I18N ? window.I18N.fmt(q[3], 2) : q[3]) + ' m', 1); }); }
  } };

  /* galleria del vento: contorno, pressioni e linee di corrente vengono dal solutore a pannelli in wing.js */
  S.wing = { asp: 1.9, cam: [0.42, 0.24, 9.4], at: [0, 1.5, 0], hero: 2, view: function (s) { return s.w < 560 ? { at: [0, 1.45, 0], k: 0.72 } : { at: [0, 1.5, 0], k: 1 }; }, draw: function (g, T, s) {
    var o = LS('wing', null), K = 3.1, Y0 = 1.55, D = 1.9, i, j; if (!o || !o.lines) return;
    var P = function (x, y) { var d = x - 0.5; return [K * (d * o.ca + y * o.sa), Y0 + K * (-d * o.sa + y * o.ca)]; };
    /* camera di prova e nido d'ape all'ingresso */
    [-1.25, 1.25].forEach(function (z) { [0.18, 2.95].forEach(function (y) { g.rod([-3.7, y, z], [3.7, y, z], 0.035, C.steel, MET); }); [-3.7, 3.7].forEach(function (x) { g.rod([x, 0, z], [x, 2.95, z], 0.05, C.steel, MET); }); });
    [-3.7, 3.7].forEach(function (x) { [0.18, 2.95].forEach(function (y) { g.rod([x, y, -1.25], [x, y, 1.25], 0.035, C.steel, MET); }); });
    for (i = 1; i < 8; i++) g.add('box', [-3.7, 0.18 + i * 0.346, 0], [0.3, 0.022, 2.44], C.dark, SAT); for (i = 1; i < 8; i++) g.add('box', [-3.7, 1.565, -1.25 + i * 0.3125], [0.3, 2.74, 0.022], C.dark, SAT);
    /* ala: un pannello, una piastra colorata dalla sua pressione */
    for (i = 0; i < o.cp.length; i++) { var a = P(o.xc[i], o.yc[i]), q = o.cp[i], c = q < 0 ? mix3(C.pale, C.s2, Math.min(1, -q / 2.2)) : mix3(C.pale, C.s1, Math.min(1, q)); g.add('slab', [a[0], a[1], 0], [o.L[i] * K * 1.35 + 0.012, 0.03, D], c, { rz: Math.atan2(o.s[i], o.c[i]) - o.al, m: 0.15, r: 0.36, e: 0.06 }); }
    var n = o.X.length - 1, h = n / 2; for (i = 2; i < h - 1; i++) { var xl = o.X[h - i], yl = o.Y[h - i], xu = o.X[h + i], yu = o.Y[h + i], m = P((xl + xu) / 2, (yl + yu) / 2), w = (o.X[h - i - 1] - o.X[h - i + 1]) / 2 * K; g.add('slab', [m[0], m[1], 0], [w * 1.25, Math.max(0.004, (yu - yl) * K - 0.03), D - 0.02], C.steel, { rz: -o.al, m: 0.3, r: 0.5 }); }
    g.rod([P(0.3, 0)[0], Y0 + K * 0.2 * o.sa, -1.25], [P(0.3, 0)[0], Y0 + K * 0.2 * o.sa, -D / 2], 0.09, C.steel, MET);
    /* fili di fumo: ogni tratto dura lo stesso tempo, quindi è lungo quanto l'aria è veloce */
    var sm = C.d ? [0.62, 0.66, 0.72] : [0.6, 0.62, 0.65], zs = s.w < 560 ? [D / 2 + 0.05] : [D / 2 + 0.05, -D / 2 - 0.1]; zs.forEach(function (z, k) { o.lines.forEach(function (l, li) { if (k && li % 2) return; if (!k) for (j = 0; j < l.length - 6; j += 6) { var a0 = l[j], b0 = l[j + 6], vm = a0[2], cm = vm > 1 ? mix3(sm, C.s2, Math.min(1, (vm - 1) / 0.32)) : mix3(sm, C.s1, Math.min(1, (1 - vm) / 0.28)); g.rod([K * a0[0], Y0 + K * a0[1], z], [K * b0[0], Y0 + K * b0[1], z], 0.007, cm, { e: 0.35 }); } var gap = 24, off = (T * 34 + li * 9 + k * 5) % gap; for (j = 0; j * gap + off < l.length - 9; j++) { var u = j * gap + off, f = Math.floor(u), r = u - f, A = l[f], B = l[f + 1], E = l[f + 7], G = l[f + 8], v = A[2], e = v > 1 ? mix3(sm, C.s2, Math.min(1, (v - 1) / 0.32)) : mix3(sm, C.s1, Math.min(1, (1 - v) / 0.28)), fd = Math.min(1, u / 14, (l.length - u) / 14);
      g.rod([K * mix(A[0], B[0], r), Y0 + K * mix(A[1], B[1], r), z], [K * mix(E[0], G[0], r), Y0 + K * mix(E[1], G[1], r), z], (k ? 0.01 : 0.018) * fd, e, { e: 0.75 }); } }); });
    /* portanza: blu il solutore, arancio la rete */
    var bs = Math.max.apply(null, [0.22, 0.3, 0.4].map(function (x) { return P(x, 0)[1]; })) + 0.24, cl = [[o.cl, C.s1, -0.3], [o.net, C.s2, 0.12]]; cl.forEach(function (q) { var x = P(0.25, 0)[0], L = q[0] * 0.62, up = q[0] >= 0 ? 1 : -1, y = up > 0 ? bs : bs - 0.75; if (Math.abs(L) < 0.05) return; g.rod([x, y, q[2]], [x, y + L, q[2]], 0.045, q[1], { e: 0.35 }); g.add('cone', [x, y + L + 0.09 * up, q[2]], [0.2, 0.2, 0.2], q[1], { rx: up > 0 ? 0 : Math.PI, e: 0.35 }); });
    g.label([P(0.25, 0)[0], Math.min(3.25, bs + Math.max(0, o.cl) * 0.62 + 0.42), 0], 'Cl ' + (window.I18N ? window.I18N.fmt(o.cl, 2) : o.cl.toFixed(2)).replace('-', '−'), 1);
  } };

  /* ore di formazione: ogni piastra vale dieci ore */
  var HRS = [['ial', 122, 0], ['robb', 40, 1], ['plc', 168, 0], ['data', 200, 2], ['cad', 24, 3], ['i40', 24, 2], ['ener', 24, 3], ['robr', 40, 1], ['eqf6', 500, 0], ['caio', 10, 2]];
  S.hours = { asp: 2.3, cam: [0.16, 0.3, 11.2], at: [0, 1.15, 0], hero: 9, hot: 0.05, tap: function (s, i) { doc.dispatchEvent(new CustomEvent('certpick', { detail: HRS[i][0] })); }, view: function (s) { return s.w < 560 ? { at: [0, 1.15, 0], k: 0.52 } : { at: [0, 1.15, 0], k: 1 }; }, draw: function (g, T, s) {
    var col = [C.s1, C.s2, C.s3, C.g3], nar = s.w < 560; s.hit = []; HRS.forEach(function (h, i) {
      var x = nar ? (i % 5 - 2) * 0.98 : (i - 4.5) * 1.04, z = nar ? (i < 5 ? 1.2 : -1.1) : 0.5 * cos((i - 4.5) * 0.5) - 0.3, n = h[1] / 10, k = s.play ? clamp((T - 0.15 * i) * 1.1, 0, 1) : 1, hv = s.hv === i ? 1 : 0, c = col[h[2]], p = 0.052, up = 0;
      g.add('cyl', [x, 0.05, z], [0.86, 0.1, 0.86], C.dark, SAT);
      for (var j = 0; j < Math.ceil(n * k - 1e-6); j++) { var th = Math.min(1, n - j), lift = hv * 0.012 * j, sh = Math.max(0, 1 - Math.abs((T * 14) % 70 - j - i * 2) / 3); g.add('cyl', [x, 0.1 + j * p + th * p / 2 + lift, z], [0.7, th * p * 0.82, 0.7], mix3(c, C.white, j % 10 === 9 ? 0.45 : 0), { m: 0.35, r: 0.32, e: 0.05 + hv * 0.2 + sh * 0.35 }); up = 0.1 + (j + th) * p + lift; }
      s.hit.push([x, Math.max(0.25, up * 0.55), z]); if (!nar || h[1] > 100 || hv) g.label([x, up + 0.24, z], h[1] + ' h', hv || i === 8); if (!nar || hv) g.label([x, nar || i % 2 ? -0.02 : -0.3, z + 0.72], [t('js.h_ial'), t('js.h_robb'), t('js.h_plc'), t('js.h_data'), t('js.h_cad'), t('js.h_i40'), t('js.h_ener'), t('js.h_robr'), t('js.h_eqf6'), t('js.h_caio')][i], hv);
    });
  } };

  /* agente di dimensionamento: una fila per motore, una colonna per rapporto; altezza = rendimento se regge (stato da agent.js) */
  S.agent = { asp: 1.7, cam: [-0.3, 0.52, 9.9], at: [-0.75, 0.6, 0], hero: 9, view: function (s) { return s.w < 520 ? { at: [0, 0.75, 0], k: 0.96 } : { at: [-0.6, 0.85, 0], k: 1.15 }; }, draw: function (g, T, s) {
    var d = LS('agent', null); if (!d) return; if (s.aid !== d.id) { s.aid = d.id; s.at0 = T; } var tt = T - s.at0, W = 6.0, st = s.w < 520 ? 2 : 1, NB = Math.ceil(d.nr / st), to = [], col = [], seen = 0;
    d.order.forEach(function (k, r) { var a = d.all[k]; for (var i = 0; i < NB; i++) { var h = 0.07, c = mix3(C.steel, C.floor, 0.45); if (a) { var u = a[i * st]; for (var q = 1; q < st; q++) if (a[i * st + q] && !a[i * st + q].why) u = a[i * st + q]; if (u.why) { h = 0.07 + 0.72 * clamp(1 / u.gap, 0, 1); c = mix3(C.steel, C.s2, 0.35 + 0.65 * clamp(1 / u.gap, 0, 1)); } else { h = 0.95 + clamp((u.eta - 75) / 20, 0, 1) * 0.75; c = C.s3; } } if (s.play && tt < r * 0.35 + i / NB * 0.5 && a) { h = 0.07; c = mix3(C.steel, C.floor, 0.45); } to.push(h); col.push(c); } if (a) seen = r; });
    var H = lerpTo(s, 'ah', to); g.add('box', [0, 0.02, 0], [W + 0.4, 0.04, 3.7], C.dark, SAT);
    d.order.forEach(function (k, r) { var z = -1.26 + r * 0.84; for (var i = 0; i < NB; i++) { var n = r * NB + i, x = (i + 0.5) / NB * W - W / 2; g.add('box', [x, 0.04 + H[n] / 2, z], [W / NB * 0.78, H[n], 0.5], col[n], { m: 0.15, r: 0.42, e: d.all[k] ? 0.06 : 0 }); } });
    if (d.best) { var r = d.order.indexOf(d.best.k), x = Math.log(d.best.i / 1.5) / Math.log(80) * W * (1 - 1 / NB) - W / 2 + W / NB / 2, z = -1.26 + r * 0.84, y = 0.04 + 0.95 + clamp((d.best.eta - 75) / 20, 0, 1) * 0.75; if (!s.play || tt > r * 0.35 + 0.7) { g.rod([x, y, z], [x, 2.25, z], 0.022, C.white, { e: 0.6 }); g.add('sph', [x, y + 0.1, z], [0.2, 0.2, 0.2], C.white, { r: 0.2, e: 0.4 }); g.label([x, 2.43, z], (s.w < 520 ? d.names[r] + ', ' : '') + (window.I18N ? window.I18N.fmt(d.best.i, 1) : d.best.i.toFixed(1)) + ':1', 1); } }
    if (s.w >= 520) d.order.forEach(function (k, r) { g.label([-W / 2 - 1.05, 0.1, -1.26 + r * 0.84], d.names[r], d.best && d.best.k === k); }); g.label([0, -0.05, 2.3], t('js.ag_ax')); g.label([-W / 2, -0.05, 2.12], '1,5'.replace(',', window.I18N && window.I18N.lang() === 'en' ? '.' : ',')); g.label([W / 2, -0.05, 2.12], '120');
  } };

  /* competenze al centro, progetti fuori, attestati in alto: i fili sono le prove */
  var GR = null;
  function graph() {
    var b = [].slice.call(doc.querySelectorAll('[data-sk]')); if (!b.length) return null; var S0 = b.map(function (x, i) { return { a: i / b.length * TAU, p: x.getAttribute('data-p').split(' ').filter(Boolean), c: x.getAttribute('data-c').split(' ').filter(Boolean) }; });
    var ring = function (key) { var m = {}; S0.forEach(function (q, i) { q[key].forEach(function (id) { (m[id] = m[id] || []).push(i); }); }); return Object.keys(m).map(function (id) { var x = 0, y = 0; m[id].forEach(function (i) { x += cos(S0[i].a); y += sin(S0[i].a); }); return { id: id, s: m[id], a: Math.atan2(y, x) }; }).sort(function (u, v) { return u.a - v.a; }).map(function (o, i, all) { o.a = -Math.PI + (i + 0.5) / all.length * TAU; return o; }); };
    return { s: S0, p: ring('p'), c: ring('c') };
  }
  S.graph = { asp: 1.15, cam: [0.3, 0.5, 11.2], at: [0, 1.0, 0], hero: 1, auto: 0.05, hot: 0.06, tap: function (s, i) { doc.dispatchEvent(new CustomEvent('skillpick', { detail: i })); }, draw: function (g, T, s) {
    GR = GR || graph(); if (!GR) return; var on = LS('graph', 0), up = lerpTo(s, 'up', GR.s.map(function (q, i) { return i === on ? 1 : s.hv === i ? 0.4 : 0; })), hue = [C.s1, C.s2, C.s3, C.g3]; s.hit = [];
    var A = function (q, r, y) { return [cos(q.a) * r, y, sin(q.a) * r]; };
    g.add('cyl', [0, 0.05, 0], [6.6, 0.06, 6.6], mix3(C.floor, C.steel, 0.16), { r: 0.6 }); g.add('tor', [0, 0.1, 0], [3.4, 0.25, 3.4], C.steel, MET);
    var S1 = GR.s.map(function (q, i) { var u = up[i], p = A(q, 1.42, 0.78 + u * 0.4), c = hue[i % 4]; g.rod([p[0], 0.08, p[2]], p, 0.03, C.steel, MET); g.add('sph', p, [0.4 + u * 0.24, 0.4 + u * 0.24, 0.4 + u * 0.24], c, { m: 0.1, r: 0.22, e: u * 0.3 }); if (u > 0.05) g.add('tor', p, [0.95 * u, 0.95 * u, 0.95 * u], C.steel, { rx: T * 0.9, rz: 0.5, m: 0.9, r: 0.2 }); s.hit.push(p); return p; });
    var side = function (list, r, y, doct) { list.forEach(function (q, k) {
      var u = 0; q.s.forEach(function (i) { u = Math.max(u, i === on ? up[i] : 0); }); var p = A(q, r, y + u * (doct ? 0.1 : 0.22) + (doct ? 0.05 * sin(T * 1.3 + k) : 0)), base = C.d ? [0.3, 0.33, 0.37] : [0.8, 0.8, 0.78], c = mix3(base, doct ? C.s3 : C.s1, u);
      if (doct) { var ry = Math.PI / 2 - q.a; g.add('slab', p, [0.42 + u * 0.12, 0.54 + u * 0.14, 0.04], mix3(base, C.white, 0.5 + u * 0.5), { ry: ry, r: 0.5, e: u * 0.2 }); var nx = sin(ry) * 0.026, nz = cos(ry) * 0.026; g.add('slab', [p[0] + nx, p[1] + 0.13, p[2] + nz], [0.28, 0.05, 0.01], c, { ry: ry, e: u * 0.4 }); g.add('cyl', [p[0] + nx, p[1] - 0.12, p[2] + nz], [0.13, 0.02, 0.13], mix3(base, C.s2, u), { ry: ry, rx: Math.PI / 2, e: u * 0.3 }); }
      else { g.add('box', [p[0], p[1] / 2, p[2]], [0.44, p[1], 0.44], c, { ry: -q.a, r: 0.42, e: u * 0.15 }); }
      q.s.forEach(function (i) { var h = i === on ? up[i] : 0, a = S1[i], b = doct ? [p[0], p[1] - 0.2, p[2]] : [p[0], p[1] + 0.04, p[2]]; g.rod(a, b, 0.006 + h * 0.014, mix3(base, doct ? C.s3 : C.s1, h), { e: h * 0.7 }); if (h > 0.5) for (var j = 0; j < 2; j++) { var f = (T * 0.35 + j * 0.5 + k * 0.13) % 1; g.add('sph', mix3(b, a, f), [0.1, 0.1, 0.1], C.white, { e: 0.6 }); } });
      if (u > 0.5 && s.w > 420) { var el = doct ? doc.querySelector('[data-ct="' + q.id + '"]') : doc.querySelector('[data-proj="' + q.id + '"]'); if (el) g.label([p[0], p[1] + (doct ? 0.52 : 0.26), p[2]], el.getAttribute('data-short') ? t(el.getAttribute('data-short')) : el.textContent); }
    }); };
    side(GR.p, 2.75, 0.34, false); side(GR.c, 2.1, 2.25, true);
  } };

  /* mappa di rendimento: una colonna per ogni punto velocità-coppia calcolato dalla suite motori */
  S.effmap = { asp: 1.9, cam: [-0.5, 0.52, 10.8], at: [0, 0.6, 0], hero: 1, auto: 0.03, view: function (s) { return s.w < 560 ? { at: [0, 0.7, 0], k: 0.78 } : { at: [0, 0.6, 0], k: 1 }; }, draw: function (g, T, s) {
    var o = LS('effmap', null), NX = s.w < 560 ? 22 : 34, NY = s.w < 560 ? 16 : 22, W = 5.6, D = 3.5, i, j; if (!o) return; var m = o.m, H = function (e) { return 0.05 + Math.pow(clamp((e - 60) / 40, 0, 1), 1.5) * 2.0; };
    if (s.mk !== o.id + NX) { s.mk = o.id + NX; s.to = []; s.ev = []; for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) { var a = Math.round(i / (NX - 1) * (m.ns - 1)), b = Math.round((j + 0.5) / NY * (m.nt - 1)), v = m.g[b * m.ns + a]; s.to.push(isNaN(v) ? 0 : Math.max(50, v)); } }
    var P = lerpTo(s, 'em', s.to), px = function (u) { return (u - 0.5) * W; }, pz = function (u) { return (0.5 - u) * D; };
    g.add('box', [0, 0.02, 0], [W + 0.5, 0.04, D + 0.5], C.dark, SAT);
    for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) { var e = P[j * NX + i]; if (e < 45) continue; var h = H(e) * Math.min(1, e / 50), q = clamp((e - 80) / 18, 0, 1), c = q < 0.5 ? mix3(C.s1, C.s3, q * 2) : mix3(C.s3, C.s2, q * 2 - 1); g.add('box', [px((i + 0.5) / NX), 0.04 + h / 2, pz((j + 0.5) / NY)], [W / NX * 0.9, h, D / NY * 0.9], c, { m: 0.15, r: 0.42, e: 0.05 }); }
    for (i = 0; i < m.ns - 1; i++) g.rod([px(i / (m.ns - 1)), 0.09, pz(m.env[i] / m.t1) - 0.05], [px((i + 1) / (m.ns - 1)), 0.09, pz(m.env[i + 1] / m.t1) - 0.05], 0.022, C.white, { e: 0.7 });
    var x = px(o.x / (m.ns - 1)), z = pz(o.y / (m.nt - 1)), y = 0.04 + H(o.e); g.rod([x, y, z], [x, 2.75, z], 0.02, C.white, { e: 0.6 }); g.add('sph', [x, y + 0.12, z], [0.24, 0.24, 0.24], C.white, { m: 0.1, r: 0.15, e: 0.35 }); g.add('tor', [x, y + 0.12, z], [0.5, 0.5, 0.5], C.steel, { rx: Math.PI / 2 + 0.3 * sin(T), m: 0.9, r: 0.2 });
    g.label([x, 2.95, z], (window.I18N ? window.I18N.fmt(o.e, 1) : o.e.toFixed(1)) + '%', 1); g.label([0, -0.05, D / 2 + 0.62], t('js.m_ax')); g.label([-W / 2 - 0.55, 0.05, 0], t('js.m_ay'));
  } };

  /* second brain: 485 file veri collegati fra loro; le posizioni arrivano da brain.js */
  S.brain = { asp: 1.5, cam: [0.4, 0.16, 9.4], at: [0, 1.95, 0], hero: 3, auto: 0.07, view: function (s) { return { at: [0, s.w < 520 ? 1.9 : 1.95, 0], k: s.w < 520 ? 0.82 : 0.9 }; }, draw: function (g, T, s) {
    var o = LS('brain', null), i, j; if (!o) return; var on = o.sel, few = s.w < 520, W = []; for (i = 0; i < 6; i++) W.push(i === on ? 1 : 0); var up = lerpTo(s, 'br', W), any = lerpTo(s, 'ba', [on < 0 ? 0 : 1])[0], base = C.d ? [0.36, 0.42, 0.5] : [0.7, 0.75, 0.8];
    var y = function (k) { var p = o.P[k]; return [p[0], p[1] + 0.03 * sin(T * 0.9 + k), p[2]]; }, U = function (k) { return up[o.a[k]] || 0; };
    for (j = 0; j < o.e.length; j += 2) { var a = o.e[j], b = o.e[j + 1], u = Math.max(U(a), U(b)); if (few && u < 0.1 && j % 4) continue; g.rod(y(a), y(b), 0.0045 + 0.006 * u, mix3(base, C.s2, u), { e: 0.1 + u * 0.5, m: 0 }, 'wire'); }
    for (i = 0; i < o.n; i++) { var v = U(i), big = 0.05 + 0.042 * Math.pow(o.d[i], 0.42), z = big * (1 + v * 0.5); g.add('dot', y(i), [z, z, z], mix3(mix3(C.s1, base, any * 0.75), C.s2, v), { m: 0.1, r: 0.3, e: 0.12 + v * 0.35 }); }
    /* un agente che naviga: segue i collegamenti veri, uno dopo l'altro */
    if (!s.ad || s.adn !== o.n) { s.adn = o.n; s.ad = []; for (i = 0; i < o.n; i++) s.ad.push([]); for (j = 0; j < o.e.length; j += 2) { s.ad[o.e[j]].push(o.e[j + 1]); s.ad[o.e[j + 1]].push(o.e[j]); } }
    for (i = 0; i < 3; i++) { var st = Math.floor(T * 0.8), f = T * 0.8 - st, k0 = (i * 97) % o.n; for (j = Math.max(0, st - 5); j < st; j++) k0 = s.ad[k0][Math.floor(rnd(j * 7 + i * 31) * s.ad[k0].length)]; var k1 = s.ad[k0][Math.floor(rnd(st * 7 + i * 31) * s.ad[k0].length)], q = mix3(y(k0), y(k1), ease(f)); g.add('sph', q, [0.13, 0.13, 0.13], C.white, { e: 0.7 }); }
    if (on >= 0 && o.name) { var c = [0, 0, 0], m = 0, hi = 0; for (i = 0; i < o.n; i++) if (o.a[i] === on) { m++; hi = Math.max(hi, o.P[i][1]); c[0] += o.P[i][0]; c[2] += o.P[i][2]; } g.label([c[0] / m, Math.min(3.75, hi + 0.2), c[2] / m], o.name, 1); }
  } };

  /* dati: righe sparse che si ordinano in colonne; i valori anomali restano fuori */
  S.dataforge = { asp: 1.45, cam: [-0.4, 0.34, 9.6], at: [0, 1.0, 0], hero: 5.4, draw: function (g, T) {
    var N = 7, H = [4, 8, 12, 14, 10, 6, 3], cy = T % 10, k = 0, c, h; g.add('box', [0, 0.05, 0], [5.4, 0.1, 1.7], C.dark, SAT);
    for (c = 0; c < N; c++) for (h = 0, lv = 0; h < H[c]; h++, k++) {
      var out = k % 19 === 7, lv, u = win(cy, 1 + k * 0.045, 1.9 + k * 0.045) * (1 - win(cy, 8.6 + rnd(k) * 0.4, 9.4 + rnd(k) * 0.4)), a = rnd(k) * TAU + T * 0.12, r = 0.6 + 2.1 * rnd(k + 50), A = [cos(a) * r, 0.5 + 2.1 * rnd(k + 90) + 0.08 * sin(T * 1.4 + k), sin(a) * r * 0.75], B = out ? [2.2 + 0.55 * rnd(k), 0.13, 1.35 + 0.5 * rnd(k + 5)] : [(c - 3) * 0.72, 0.2 + (out ? lv : lv++) * 0.172, 0];
      var q = arc(A, B, u, 0.35); g.add('box', q, [mix(0.17, out ? 0.17 : 0.6, u), 0.15, mix(0.17, out ? 0.17 : 0.8, u)], out ? mix3(C.pale, C.s2, u) : mix3(C.pale, C.s1, u), { ry: (1 - u) * (T * 0.7 + k), rx: (1 - u) * k, m: 0.1, r: 0.4, e: u * 0.08 });
    }
  } };

  /* impianto comandato dal programma Ladder di plc.js */
  S.plc = { asp: 1.9, cam: [0.42, 0.42, 9.2], at: [-0.1, 0.75, 0.25], hero: 1, view: function (s) { return s.w < 560 ? { at: [0, 0.65, 0.45], k: 0.86 } : { at: [-0.1, 0.62, 0.5], k: 1.06 }; }, draw: function (g, T, s) {
    var o = LS('plc', { box: -2.4, off: 0, id: 0, k1: 0, y1: 0, b1: 0, h1: 0, run: 0, term: 1, cv: 0 }), i, k = s.play ? Math.min(1, s.fdt * 16) : 1;
    if (s.bid !== o.id || s.bx === undefined) { s.bid = o.id; s.bx = o.box; s.bz = o.off; } s.bx += (o.box - s.bx) * k; s.bz += (o.off - s.bz) * k; s.pu = (s.pu || 0) + ((o.y1 ? 1 : 0) - (s.pu || 0)) * k; s.rl = (s.rl || 0) + (o.k1 ? s.fdt * 3.6 : 0);
    g.add('box', [-0.4, 0.5, 0], [5.2, 0.1, 0.9], C.black, { r: 0.85 }); [-0.5, 0.5].forEach(function (z) { g.add('box', [-0.4, 0.5, z], [5.3, 0.2, 0.06], C.steel, MET); }); [-2.7, -0.4, 1.9].forEach(function (x) { [-0.4, 0.4].forEach(function (z) { g.add('box', [x, 0.2, z], [0.09, 0.4, 0.09], C.steel, MET); }); });
    for (i = 0; i < 13; i++) { var x = -2.95 + ((i * 0.4 + s.rl * 0.306) % 5.1); g.add('box', [x, 0.555, 0], [0.05, 0.012, 0.84], C.dark, MAT); }
    g.rod([-2.95, 0.5, 0.52], [-2.95, 0.5, 0.95], 0.16, o.k1 ? C.s3 : C.steel, { m: 0.5, r: 0.35, e: o.k1 ? 0.2 : 0 }); g.add('box', [-2.95, 0.5 + 0.19, 0.74], [0.16, 0.1, 0.24], C.dark, SAT); g.label([-2.95, 1.0, 0.74], 'K1');
    [-0.72, 0.72].forEach(function (z) { g.rod([1.18, 0, z], [1.18, 0.95, z], 0.04, C.steel, MET); g.add('box', [1.18, 0.83, z], [0.14, 0.2, 0.14], C.black, SAT); }); g.rod([1.18, 0.83, -0.65], [1.18, 0.83, 0.65], 0.012, o.b1 ? C.s2 : C.s3, { e: 0.9 }); g.label([1.18, 1.18, 0.72], 'B1');
    var ps = s.pu * 0.75; g.add('box', [0.95, 0.8, -1.55], [0.34, 0.34, 0.8], C.pale, SAT); g.rod([0.95, 0.8, -1.2], [0.95, 0.8, -0.72 + ps], 0.05, C.steel, MET); g.add('box', [0.95, 0.8, -0.7 + ps], [0.4, 0.36, 0.08], o.y1 ? C.s2 : C.s1, SAT); g.add('box', [0.95, 0.32, -1.55], [0.2, 0.62, 0.5], C.dark, SAT); g.label([0.95, 1.22, -1.5], 'Y1');
    g.add('box', [0.95, 0.42, 0.98], [0.75, 0.05, 1.0], C.steel, { rx: 0.42, m: 0.8, r: 0.3 }); g.add('box', [0.95, 0.04, 1.95], [1.3, 0.08, 1.0], C.dark, SAT); [[0.3, 1.95, 0.06, 1.0], [1.6, 1.95, 0.06, 1.0], [0.95, 2.45, 1.3, 0.06]].forEach(function (q) { g.add('box', [q[0], 0.22, q[1]], [q[2], 0.4, q[3]], C.steel, MET); });
    var P5 = [[0.55, 0.24, 1.72], [0.95, 0.24, 1.72], [1.35, 0.24, 1.72], [0.72, 0.24, 2.14], [1.16, 0.24, 2.14]], fl = o.off > 0.6, nb = Math.max(0, o.cv - (fl ? 1 : 0)); for (i = 0; i < nb; i++) g.add('box', P5[i], [0.32, 0.32, 0.32], C.s1, SAT);
    var v = clamp((s.bz - 0.5) / 1.2, 0, 1), f = win(s.bx, -2.4, -2.1), tg = P5[Math.max(0, Math.min(4, o.cv - 1))]; if (f > 0.01) g.add('box', v > 0 ? [mix(s.bx, tg[0], v), mix(0.75, tg[1], v * v), mix(0.5, tg[2], v)] : [s.bx, 0.56 + 0.19 * f, s.bz], [0.38 * f, 0.38 * f, 0.38 * f], C.s1, { m: 0.1, r: 0.38, rx: v * 0.5 });
    g.rod([-1.55, 0, -1.4], [-1.55, 1.0, -1.4], 0.05, C.steel, MET); [[o.term ? 0 : 1, C.s2], [o.h1 ? 1 : 0, C.s1], [o.run ? 1 : 0, C.s3]].forEach(function (q, n) { g.add('cyl', [-1.55, 1.58 - n * 0.22, -1.4], [0.24, 0.2, 0.24], q[0] ? q[1] : mix3(q[1], C.dark, 0.7), { e: q[0] ? 0.85 : 0, r: 0.3 }); }); g.label([-1.55, 1.92, -1.4], 'H1');
    g.add('box', [-2.75, 0.7, -1.4], [1.0, 1.4, 0.5], C.pale, SAT); g.add('box', [-2.75, 0.85, -1.13], [0.62, 0.4, 0.06], C.black, { r: 0.3 }); for (i = 0; i < 6; i++) g.add('box', [-2.98 + i * 0.092, 0.95, -1.09], [0.045, 0.045, 0.02], [o.run, o.k1, o.b1, o.y1, o.cv > 0, o.h1][i] ? C.s3 : C.dark, { e: [o.run, o.k1, o.b1, o.y1, o.cv > 0, o.h1][i] ? 0.9 : 0 }); g.label([-2.75, 1.62, -1.4], 'PLC');
  } };

  /* ---- disegno ---------------------------------------------------------------------------------- */
  function render(s) {
    var w = s.w, h = s.h; if (!w || !h) return; var dpr = s.dpr * (s.play ? Q : 1), W = Math.round(w * dpr), H = Math.round(h * dpr), sc = S[s.key], g = new Pen(); s.fdt = s.ft === undefined ? 1 : Math.min(0.1, Math.abs(s.T - s.ft)); s.ft = s.T; sc.draw(g, s.T, s);
    g.add('floor', [0, 0, 0], [FL / 2, 1, FL / 2], [1, 1, 1], { m: -1 });
    if (glc.width < W || glc.height < H) { glc.width = Math.max(glc.width, W); glc.height = Math.max(glc.height, H); }
    var asp = w / h, fov = 0.5, vw = sc.view ? sc.view(s) : null, dist = (vw ? vw.k : 1) * sc.cam[2] * Math.max(1, (sc.asp || 1.36) / asp), yw = s.yaw, c = vw ? vw.at : sc.at, e = [c[0] + dist * cos(s.pitch) * sin(yw), c[1] + dist * sin(s.pitch), c[2] + dist * cos(s.pitch) * cos(yw)];
    var M = mul(persp(fov, asp, 0.3, 60), look(e, c)), R = 4.9, lp = [-0.46 * 12, 0.78 * 12, 0.42 * 12], ort = [1 / R, 0, 0, 0, 0, 1 / R, 0, 0, 0, 0, -2 / 23, 0, 0, 0, -25 / 23, 1], Lm = mul(ort, look(lp, [0, 0.6, 0]));
    var keys = Object.keys(g.b).filter(function (k) { return mesh[k]; }), n = 0, off = {}; keys.forEach(function (k) { off[k] = n; n += g.b[k].length; }); var buf = new Float32Array(n); keys.forEach(function (k) { buf.set(g.b[k], off[k]); });
    gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.DYNAMIC_DRAW);
    var go = function (skipFloor) { keys.forEach(function (k) {
      if (skipFloor && k === 'floor') return; var m = mesh[k], b = off[k] * 4; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      [4, 4, 4, 4, 2].forEach(function (z, i) { gl.vertexAttribPointer(3 + i, z, gl.FLOAT, false, 72, b + i * 16); }); if (k.indexOf('cad-')) gl.vertexAttrib4f(2, 1, 1, 1, 0); gl.drawElementsInstanced(gl.TRIANGLES, m.n, m.t, 0, g.b[k].length / 18);
    }); };
    var sp = [cos(g.spin), sin(g.spin)];
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, sm); gl.viewport(0, 0, 1024, 1024); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P2); gl.uniformMatrix4fv(U2.uL, false, Lm); gl.uniform2fv(U2.uSpin, sp); go(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(P1); gl.bindTexture(gl.TEXTURE_2D, smT);
    gl.uniformMatrix4fv(U1.uM, false, M); gl.uniformMatrix4fv(U1.uL, false, Lm); gl.uniform3fv(U1.uE, e); gl.uniform3fv(U1.uF, C.floor); gl.uniform1f(U1.uD, C.d); gl.uniform1f(U1.uR, 4.7); gl.uniform1i(U1.uS, 0); gl.uniform2fv(U1.uSpin, sp); go(false);
    var x = s.ctx; if (s.cv.width !== W || s.cv.height !== H) { s.cv.width = W; s.cv.height = H; } x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); x.drawImage(glc, 0, glc.height - H, W, H, 0, 0, W, H);
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    var pj = function (p) { var q = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15]; return [((M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]) / q * 0.5 + 0.5) * w, (0.5 - (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]) / q * 0.5) * h]; };
    g.l.forEach(function (l) { var q = pj(l[0]); x.font = (l[2] ? '650 ' : '550 ') + (w < 460 ? 12.5 : 14.5) + 'px "Hanken Grotesk", sans-serif'; var hw = x.measureText(l[1]).width / 2 + w * 0.06, X = clamp(q[0], hw, w - hw); x.lineWidth = 4; x.strokeStyle = C.bg; x.strokeText(l[1], X, q[1]); x.fillStyle = C.ink; x.fillText(l[1], X, q[1]); });
    if (s.hit) s.hitP = s.hit.map(pj);
  }

  var raf = 0, last = 0, Q = 1, slow = 0, fast = 0;
  function tick(now) {
    raf = 0; var ms = last ? now - last : 0, dt = Math.min(0.05, ms / 1000); last = now;
    /* qualità automatica: se i fotogrammi arrivano in ritardo scende la risoluzione, se avanzano risale */
    if (ms > 30 && ms < 400) { fast = 0; if (++slow > 24 && Q > 0.5) { Q = Math.max(0.5, Q - 0.17); slow = 0; } } else if (ms && ms < 19) { slow = Math.max(0, slow - 1); if (++fast > 480 && Q < 1) { Q = Math.min(1, Q + 0.17); fast = 0; } }
    if (doc.hidden) { last = 0; return; }
    /* al massimo due scene per fotogramma: quelle più vicine al centro dello schermo */
    var run = live.filter(function (s) { return s.on; }).sort(function (a, b) { return b.ratio - a.ratio; }), more = false;
    run.forEach(function (s, i) { if (s.play) { s.T += dt; if (S[s.key].auto && !s.drag && !s.touched) s.yaw += dt * S[s.key].auto; more = true; } if ((s.play && i < 2) || s.dirty) { s.dirty = false; render(s); } });
    if (more) kick(); else last = 0;
  }
  function kick() { if (!raf) raf = requestAnimationFrame(tick); }

  function mount(el) {
    var key = el.getAttribute('data-s3d'), sc = S[key], cv = el.querySelector('canvas'), btn = el.querySelector('.s3d__btn'), s = { key: key, cv: cv, ctx: cv.getContext('2d'), T: sc.hero, yaw: sc.cam[0], pitch: sc.cam[1], play: !reduced, on: false, ratio: 0, dirty: true, dpr: 1 };
    function size() { s.dpr = Math.min(window.devicePixelRatio || 1, 1.75); s.w = cv.clientWidth; s.h = cv.clientHeight; s.dirty = true; kick(); }
    function lab() { btn.setAttribute('aria-pressed', String(!s.play)); btn.setAttribute('aria-label', t(s.play ? 'js.pause' : 'js.play')); btn.classList.toggle('is-off', !s.play); }
    btn.addEventListener('click', function () { s.play = !s.play; lab(); kick(); });
    cv.addEventListener('pointerdown', function (e) { s.drag = [e.clientX, e.clientY, s.yaw, s.pitch]; cv.setPointerCapture(e.pointerId); });
    function near(e, bd) { var b = cv.getBoundingClientRect(), bi = -1; (s.hitP || []).forEach(function (p, i) { var d = Math.hypot(p[0] - e.clientX + b.left, p[1] - e.clientY + b.top); if (d < bd) { bd = d; bi = i; } }); return bi; }
    if (sc.hot || sc.hover) cv.addEventListener('pointerleave', function () { s.hv = -1; s.dirty = true; kick(); });
    if (sc.hover) {
      doc.addEventListener('caps', function (e) { s.ids = e.detail; s.dirty = true; kick(); });
      s.redoNames = function () { s.names = {}; IS.forEach(function (id) { var a = doc.querySelector('[data-proj="' + id + '"]'); s.names[id] = a ? a.textContent : id; }); }; s.redoNames();
    }
    cv.addEventListener('pointermove', function (e) { if (!s.drag) { if ((sc.hover || sc.hot) && e.pointerType === 'mouse') { var n = near(e, s.w * (sc.hot || 0.07)); if (n !== s.hv) { s.hv = n; cv.style.cursor = n >= 0 ? 'pointer' : ''; s.dirty = true; kick(); } } return; } s.touched = true; s.yaw = s.drag[2] - (e.clientX - s.drag[0]) * 0.008; s.pitch = clamp(s.drag[3] + (e.clientY - s.drag[1]) * 0.006, 0.04, 1.4); s.dirty = true; kick(); });
    ['pointerup', 'pointercancel'].forEach(function (n) { cv.addEventListener(n, function (e) {
      var tap = n === 'pointerup' && s.drag && Math.hypot(e.clientX - s.drag[0], e.clientY - s.drag[1]) < 6, bi = tap ? near(e, sc.hot ? Math.max(22, s.w * 0.045) : sc.hover ? s.w * 0.07 : 46) : -1;
      if (bi >= 0 && sc.tap) sc.tap(s, bi); else if (bi >= 0 && sc.pick) { s.pick = bi; s.pt = s.play ? s.T : s.T - 1; s.dirty = true; kick(); } else if (bi >= 0 && sc.hover) { var to = doc.getElementById(IS[bi]); if (to) to.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); }
      s.drag = null;
    }); });
    cv.addEventListener('dblclick', function () { s.yaw = sc.cam[0]; s.pitch = sc.cam[1]; s.touched = false; s.dirty = true; kick(); });
    cv.addEventListener('keydown', function (e) { var k = { ArrowLeft: [-0.14, 0], ArrowRight: [0.14, 0], ArrowUp: [0, 0.09], ArrowDown: [0, -0.09] }[e.key]; if (!k) return; e.preventDefault(); s.touched = true; s.yaw += k[0]; s.pitch = clamp(s.pitch + k[1], 0.04, 1.4); s.dirty = true; kick(); });
    el.querySelectorAll('[data-cad]').forEach(function (b, i, all) { b.addEventListener('click', function () { all.forEach(function (q) { q.setAttribute('aria-pressed', String(q === b)); }); var n = b.getAttribute('data-cad'); loadCad(n, function () { s.sel = n; s.st = s.T; s.dirty = true; kick(); }); }); });
    s.redo = function () { if (s.redoNames) s.redoNames(); lab(); size(); }; live.push(s); lab(); el.classList.add('is-ready'); size();
    if ('ResizeObserver' in window) new ResizeObserver(size).observe(cv);
    new IntersectionObserver(function (es) { var e = es[es.length - 1]; s.on = e.isIntersecting; s.ratio = e.intersectionRatio; if (s.on) { if (key === 'motorlab' && !s.asked) { s.asked = 1; loadCad('traction', function () { s.dirty = true; kick(); }); } s.dirty = true; kick(); } }, { threshold: [0, 0.25, 0.5, 0.75, 1] }).observe(el);
    return s;
  }
  function start() {
    var els = doc.querySelectorAll('[data-s3d]'); if (!els.length) return;
    try { if (!setup()) throw 0; } catch (e) { doc.documentElement.classList.add('no-s3d'); if (e && window.console) console.error(e); return; }
    theme(); [].forEach.call(els, mount); var again = function () { theme(); live.forEach(function (s) { s.redo(); }); };
    window.addEventListener('themechange', again); doc.addEventListener('lab3d', function (e) { live.forEach(function (s) { if (s.key === e.detail) { s.dirty = true; kick(); } }); }); doc.addEventListener('langchange', again); doc.addEventListener('visibilitychange', kick); if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(again);
    glc.addEventListener('webglcontextlost', function (e) { e.preventDefault(); doc.documentElement.classList.add('no-s3d'); live.forEach(function (s) { s.on = false; }); });
    window.__s3d = { live: live, render: render };
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})();
