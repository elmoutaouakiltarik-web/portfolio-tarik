/* Live page background: a D2Q9 lattice Boltzmann solver (BGK, halfway bounce-back) stepped on the GPU
   in WebGL2, drawn as a tilted point-cloud terrain whose height and colour are the vorticity.
   Nothing is pre-recorded: every frame is the solver's current state. */
(function () {
  'use strict';
  var canvas = document.querySelector('.bgflow');
  if (!canvas) return;
  var root = document.documentElement;
  var badge = document.querySelector('.bgflow-badge');
  var btn = badge && badge.querySelector('.bgflow-badge__btn');
  var t = function (k) { return window.I18N ? window.I18N.t(k) : k; };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function fail() {
    root.classList.add('no-bgflow');
    canvas.hidden = true;
    if (badge) badge.hidden = true;
  }

  var gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) { fail(); return; }

  /* ---------- shaders ---------- */
  var VS_FULL = '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';

  var FS_STEP = [
    '#version 300 es',
    'precision highp float; precision highp int; precision highp sampler2D;',
    'uniform sampler2D uA, uB, uC;',
    'uniform ivec2 uN;',
    'uniform float uOmega, uU;',
    'uniform vec3 uCyl[4];',      // x, y, r in cells; slot 3 is the pointer cylinder; r <= 0 means off
    'uniform vec2 uWall;',         // pointer cylinder velocity (lattice units per step)
    'uniform int uInit;',
    'layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;',
    'const vec2 E[9] = vec2[9](vec2(0,0),vec2(1,0),vec2(0,1),vec2(-1,0),vec2(0,-1),vec2(1,1),vec2(-1,1),vec2(-1,-1),vec2(1,-1));',
    'const float W[9] = float[9](4./9.,1./9.,1./9.,1./9.,1./9.,1./36.,1./36.,1./36.,1./36.);',
    'const int OPP[9] = int[9](0,3,4,1,2,7,8,5,6);',
    'int solidAt(ivec2 p){ vec2 q=vec2(p)+.5;',
    '  for(int k=0;k<3;k++){ if(uCyl[k].z>0. && distance(q,uCyl[k].xy)<uCyl[k].z) return 1; }',
    '  if(uCyl[3].z>0. && distance(q,uCyl[3].xy)<uCyl[3].z) return 2; return 0; }',
    'float feq(int i,float rho,vec2 u){ float cu=3.*dot(E[i],u); return W[i]*rho*(1.+cu+.5*cu*cu-1.5*dot(u,u)); }',
    'float popAt(ivec2 p,int i){ if(i<4) return texelFetch(uA,p,0)[i]; if(i<8) return texelFetch(uB,p,0)[i-4]; return texelFetch(uC,p,0).x; }',
    'void writeEq(float rho,vec2 u,float s){ float f[9]; for(int i=0;i<9;i++) f[i]=feq(i,rho,u);',
    '  oA=vec4(f[0],f[1],f[2],f[3]); oB=vec4(f[4],f[5],f[6],f[7]); oC=vec4(f[8],u,s); }',
    'void main(){',
    '  ivec2 p=ivec2(gl_FragCoord.xy);',
    '  int s=solidAt(p);',
    '  if(s!=0){ writeEq(1., s==2?uWall:vec2(0.), float(s)); return; }',
    '  if(uInit==1){ writeEq(1., vec2(uU, .1*uU*sin(float(p.x)*.11+float(p.y)*.07)), 0.); return; }',
    '  if(p.x==0){ writeEq(1., vec2(uU,0.), 0.); return; }',                                    // inflow: equilibrium at U
    '  if(p.x==uN.x-1){ writeEq(1., texelFetch(uC,ivec2(p.x-1,p.y),0).yz, 0.); return; }',     // outflow: rho=1, u extrapolated
    '  vec4 a=texelFetch(uA,p,0), b=texelFetch(uB,p,0), c=texelFetch(uC,p,0);',
    '  float own[9]=float[9](a.x,a.y,a.z,a.w,b.x,b.y,b.z,b.w,c.x);',
    '  float f[9];',
    '  for(int i=0;i<9;i++){',
    '    ivec2 q=p-ivec2(E[i]); q.y=(q.y+uN.y)%uN.y;',                                           // periodic in y
    '    int sq=solidAt(q);',
    '    if(sq!=0){ vec2 uw = sq==2?uWall:vec2(0.); f[i]=own[OPP[i]]+6.*W[i]*dot(E[i],uw); }',  // halfway bounce-back, moving wall
    '    else f[i]=popAt(q,i);',
    '  }',
    '  float rho=0.; vec2 m=vec2(0.);',
    '  for(int i=0;i<9;i++){ rho+=f[i]; m+=f[i]*E[i]; }',
    '  vec2 u=m/rho; float um=length(u); if(um>.25) u*=.25/um;',                                // safety clamp, never reached at Re 100
    '  for(int i=0;i<9;i++) f[i]+=uOmega*(feq(i,rho,u)-f[i]);',
    '  oA=vec4(f[0],f[1],f[2],f[3]); oB=vec4(f[4],f[5],f[6],f[7]); oC=vec4(f[8],u,0.);',
    '}'
  ].join('\n');

  var VS_DRAW = [
    '#version 300 es',
    'precision highp float; precision highp int; precision highp sampler2D;',
    'in vec2 aCell;',
    'uniform sampler2D uC;',
    'uniform ivec2 uN;',
    'uniform mat4 uMVP;',
    'uniform vec3 uEye;',
    'uniform vec3 uOrg;',          // world x0, z0, cell size
    'uniform vec4 uP;',            // vorticity scale, height amplitude, point size, line mode
    'uniform vec2 uFog;',
    'uniform vec3 uInk, uS1, uS2;',
    'out vec4 vCol;',
    'float vort(ivec2 p){',
    '  ivec2 n=uN;',
    '  float dvy=texelFetch(uC,ivec2(min(p.x+1,n.x-1),p.y),0).z-texelFetch(uC,ivec2(max(p.x-1,0),p.y),0).z;',
    '  float dux=texelFetch(uC,ivec2(p.x,(p.y+1)%n.y),0).y-texelFetch(uC,ivec2(p.x,(p.y-1+n.y)%n.y),0).y;',
    '  return .5*(dvy-dux); }',
    'void main(){',
    '  ivec2 p=ivec2(aCell);',
    '  vec4 c=texelFetch(uC,p,0);',
    '  bool solid=c.w>.5;',
    '  float w=solid?0.:clamp(vort(p)*uP.x,-1.,1.);',
    '  float a=abs(w);',
    '  float h=solid?uP.y*.55:w*uP.y;',
    '  vec3 pos=vec3(uOrg.x+(aCell.x+.5)*uOrg.z, h, uOrg.y+(aCell.y+.5)*uOrg.z);',
    '  gl_Position=uMVP*vec4(pos,1.);',
    '  float d=distance(pos,uEye);',
    '  float fog=1.-smoothstep(uFog.x,uFog.y,d);',
    '  float edge=smoothstep(0.,10.,aCell.x)*smoothstep(0.,10.,float(uN.x-1)-aCell.x);',
    '  vec3 col=mix(uInk, w>0.?uS2:uS1, smoothstep(.02,.55,a));',
    '  float al;',
    '  if(uP.w>.5) al=.045+.32*a;',
    '  else { al=solid?.38:.06+.56*pow(a,.8); gl_PointSize=max(1.,uP.z/gl_Position.w*(1.+.7*a)); }',
    // reading lane: the centred content column stays calm, the margins carry the effect
    '  float nx=abs(gl_Position.x/gl_Position.w);',
    '  float lane=mix(.3,1.,smoothstep(.5,.95,nx));',
    '  al*=fog*edge*lane;',
    '  vCol=vec4(col*al,al);',
    '}'
  ].join('\n');

  var FS_DRAW = [
    '#version 300 es',
    'precision mediump float;',
    'in vec4 vCol; uniform float uRound; out vec4 o;',
    'void main(){ if(uRound>.5){ vec2 d=gl_PointCoord*2.-1.; float r2=dot(d,d); if(r2>1.) discard; o=vCol*(1.-r2*r2); } else o=vCol; }'
  ].join('\n');

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(vs, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) {
      var name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p: p, u: u };
  }

  var P_STEP, P_DRAW;
  try {
    P_STEP = program(VS_FULL, FS_STEP);
    P_DRAW = program(VS_DRAW, FS_DRAW);
  } catch (e) { fail(); return; }

  /* ---------- small vector / matrix helpers ---------- */
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function perspective(fovy, asp, n, f) {
    var k = 1 / Math.tan(fovy / 2), nf = 1 / (n - f);
    return [k / asp, 0, 0, 0, 0, k, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0];
  }
  function lookAt(e, c) {
    var z = norm(sub(e, c)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
  }
  function mul(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }

  /* ---------- camera ---------- */
  var FOV = 45 * Math.PI / 180;
  var EYE0 = [0, 2.4, 1.6], TGT0 = [0, 0, -0.4];
  // ray from the eye through an NDC point, intersected with the y=0 plane (null if it misses ahead)
  function ground(e, c, asp, nx, ny) {
    var f = norm(sub(c, e)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), th = Math.tan(FOV / 2);
    var d = [f[0] + nx * th * asp * r[0] + ny * th * u[0], f[1] + nx * th * asp * r[1] + ny * th * u[1], f[2] + nx * th * asp * r[2] + ny * th * u[2]];
    if (d[1] > -0.02) return null;
    var k = -e[1] / d[1];
    return [e[0] + k * d[0], e[2] + k * d[2]];
  }

  /* ---------- simulation state ---------- */
  var S = null; // { NX, NY, x0, z0, cs, tex[2][3], fb[2], cur, cyl, r, omega, U, pts, lines, nPts, nLines, asp }
  var U_LB = 0.1, RE = 100;

  function makeTex(w, h) {
    var tx = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tx;
  }

  function destroy() {
    if (!S) return;
    S.tex.forEach(function (set) { set.forEach(function (tx) { gl.deleteTexture(tx); }); });
    S.fb.forEach(function (f) { gl.deleteFramebuffer(f); });
    gl.deleteBuffer(S.bPts); gl.deleteBuffer(S.bLines);
    gl.deleteVertexArray(S.vPts); gl.deleteVertexArray(S.vLines);
    S = null;
  }

  function build() {
    destroy();
    var asp = innerWidth / Math.max(1, innerHeight);
    // terrain extent = what the base camera sees, with margin for sway and parallax
    var xs = [], zs = [], M = 1.3;
    [[-M, -M], [M, -M], [-M, M], [M, M], [0, M], [0, -M]].forEach(function (q) {
      var g = ground(EYE0, TGT0, asp, q[0], q[1]);
      if (!g) g = ground(EYE0, TGT0, asp, q[0], 0.55); // top rays near the horizon: clamp
      if (g) { xs.push(g[0]); zs.push(g[1]); }
    });
    var xmin = Math.min.apply(null, xs), xmax = Math.max.apply(null, xs);
    var zmin = Math.max(Math.min.apply(null, zs), EYE0[2] - 9), zmax = Math.max.apply(null, zs);
    var cells = innerWidth < 760 ? 15000 : 30000;
    var cs = Math.sqrt((xmax - xmin) * (zmax - zmin) / cells);
    var NX = Math.max(64, Math.round((xmax - xmin) / cs)), NY = Math.max(48, Math.round((zmax - zmin) / cs));

    var r = Math.max(5, Math.round(Math.min(NX, NY) * 0.055));
    var nu = U_LB * 2 * r / RE;
    var s = {
      NX: NX, NY: NY, x0: xmin, z0: zmin, cs: cs, r: r, asp: asp,
      omega: 1 / (3 * nu + 0.5), cur: 0, tex: [], fb: [], cyl: new Float32Array(12)
    };
    // obstacles placed in screen space so they are always in view, then converted to lattice cells
    [[-0.62, -0.05], [-0.38, -0.55], [-0.2, 0.32]].forEach(function (q, k) {
      var g = ground(EYE0, TGT0, asp, q[0], q[1]);
      var cx = Math.round((g[0] - xmin) / cs), cy = Math.round((g[1] - zmin) / cs);
      s.cyl[k * 3] = Math.min(Math.max(cx, r + 8), NX - r - 8);
      s.cyl[k * 3 + 1] = Math.min(Math.max(cy, r + 2), NY - r - 2);
      s.cyl[k * 3 + 2] = r;
    });

    for (var i = 0; i < 2; i++) {
      s.tex.push([makeTex(NX, NY), makeTex(NX, NY), makeTex(NX, NY)]);
      var f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      for (var j = 0; j < 3; j++) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + j, gl.TEXTURE_2D, s.tex[i][j], 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); S = s; fail(); return false; }
      s.fb.push(f);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // geometry: one point per cell, plus a wireframe every L cells
    var pts = new Float32Array(NX * NY * 2), k2 = 0;
    for (var y = 0; y < NY; y++) for (var x = 0; x < NX; x++) { pts[k2++] = x; pts[k2++] = y; }
    var L = 8, ln = [];
    for (y = 0; y < NY; y += L) for (x = 0; x < NX - 1; x++) ln.push(x, y, x + 1, y);
    for (x = 0; x < NX; x += L) for (y = 0; y < NY - 1; y++) ln.push(x, y, x, y + 1);
    var lines = new Float32Array(ln);
    var loc = gl.getAttribLocation(P_DRAW.p, 'aCell');
    function vao(data) {
      var v = gl.createVertexArray(), b = gl.createBuffer();
      gl.bindVertexArray(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      return [v, b];
    }
    var a = vao(pts), b = vao(lines);
    s.vPts = a[0]; s.bPts = a[1]; s.nPts = NX * NY;
    s.vLines = b[0]; s.bLines = b[1]; s.nLines = lines.length / 2;
    S = s;
    init();
    return true;
  }

  var emptyVao = gl.createVertexArray();
  var wall = [0, 0];

  function stepPass(n, initFlag) {
    var u = P_STEP.u;
    gl.disable(gl.BLEND);
    gl.useProgram(P_STEP.p);
    gl.bindVertexArray(emptyVao);
    gl.viewport(0, 0, S.NX, S.NY);
    gl.uniform1i(u.uA, 0); gl.uniform1i(u.uB, 1); gl.uniform1i(u.uC, 2);
    gl.uniform2i(u.uN, S.NX, S.NY);
    gl.uniform1f(u.uOmega, S.omega);
    gl.uniform1f(u.uU, U_LB);
    gl.uniform3fv(u.uCyl, S.cyl);
    gl.uniform2f(u.uWall, wall[0], wall[1]);
    gl.uniform1i(u.uInit, initFlag ? 1 : 0);
    for (var k = 0; k < n; k++) {
      var src = S.tex[S.cur];
      for (var j = 0; j < 3; j++) { gl.activeTexture(gl.TEXTURE0 + j); gl.bindTexture(gl.TEXTURE_2D, src[j]); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb[1 - S.cur]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      S.cur = 1 - S.cur;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function init() { S.cyl[11] = 0; stepPass(1, true); }

  function healthy() {
    var px = new Float32Array(4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb[S.cur]);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.readPixels(S.NX >> 1, S.NY >> 1, 1, 1, gl.RGBA, gl.FLOAT, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return isFinite(px[0]) && isFinite(px[3]);
  }

  /* ---------- colours from the page tokens ---------- */
  var col = {};
  function hex(v, fb) {
    var m = /^#?([0-9a-f]{6})$/i.exec((v || '').trim());
    if (!m) return fb;
    var n = parseInt(m[1], 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  function readColors() {
    var cs = getComputedStyle(root);
    col.ink = hex(cs.getPropertyValue('--ink'), [0.09, 0.1, 0.11]);
    col.s1 = hex(cs.getPropertyValue('--s1'), [0.18, 0.39, 0.68]);
    col.s2 = hex(cs.getPropertyValue('--s2'), [0.76, 0.34, 0.1]);
  }
  readColors();
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', function () { readColors(); if (!running) draw(); });
  }

  /* ---------- drawing ---------- */
  var dpr = 1, W = 0, H = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = Math.max(1, Math.round(innerWidth * dpr));
    H = Math.max(1, Math.round(innerHeight * dpr));
    canvas.width = W; canvas.height = H;
    var asp = innerWidth / Math.max(1, innerHeight);
    if (S && Math.abs(Math.log(asp / S.asp)) > 0.22) build(); // big aspect change (rotation): rebuild the lattice
  }

  var ptr = { nx: 0, ny: 0, sx: 0, sy: 0 }; // pointer NDC and smoothed parallax
  var scrollP = 0;
  var cam = { e: EYE0.slice(), c: TGT0.slice() };

  function draw(time) {
    var tm = (time || 0) / 1000;
    ptr.sx += (ptr.nx - ptr.sx) * 0.05;
    ptr.sy += (ptr.ny - ptr.sy) * 0.05;
    var sway = reduced ? 0 : Math.sin(tm * 0.07) * 0.1;
    cam.e = [EYE0[0] + sway + ptr.sx * 0.18, EYE0[1] + 0.3 * scrollP - ptr.sy * 0.08, EYE0[2] - 0.25 * scrollP];
    cam.c = [TGT0[0] + ptr.sx * 0.06, TGT0[1], TGT0[2] - 0.25 * scrollP];
    var asp = W / H;
    var mvp = mul(perspective(FOV, asp, 0.05, 40), lookAt(cam.e, cam.c));
    var farD = Math.hypot(EYE0[1], EYE0[2] - S.z0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(P_DRAW.p);
    var u = P_DRAW.u;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, S.tex[S.cur][2]);
    gl.uniform1i(u.uC, 0);
    gl.uniform2i(u.uN, S.NX, S.NY);
    gl.uniformMatrix4fv(u.uMVP, false, new Float32Array(mvp));
    gl.uniform3f(u.uEye, cam.e[0], cam.e[1], cam.e[2]);
    gl.uniform3f(u.uOrg, S.x0, S.z0, S.cs);
    gl.uniform2f(u.uFog, farD * 0.55, farD * 0.98);
    gl.uniform3fv(u.uInk, col.ink); gl.uniform3fv(u.uS1, col.s1); gl.uniform3fv(u.uS2, col.s2);
    var vs = 1 / (0.9 * U_LB / S.r);                 // vorticity normalised by the cylinder shear scale
    var ptSize = 0.34 * S.cs * H / (2 * Math.tan(FOV / 2));
    gl.uniform4f(u.uP, vs, S.cs * 7, ptSize, 1);
    gl.uniform1f(u.uRound, 0);
    gl.bindVertexArray(S.vLines);
    gl.drawArrays(gl.LINES, 0, S.nLines);
    gl.uniform4f(u.uP, vs, S.cs * 7, ptSize, 0);
    gl.uniform1f(u.uRound, 1);
    gl.bindVertexArray(S.vPts);
    gl.drawArrays(gl.POINTS, 0, S.nPts);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  /* ---------- pointer stirring ---------- */
  var lastMove = -1e9, gPrev = null, gNow = null;
  function onPointer(ev) {
    ptr.nx = ev.clientX / innerWidth * 2 - 1;
    ptr.ny = 1 - ev.clientY / innerHeight * 2;
    lastMove = performance.now();
    var g = ground(cam.e, cam.c, innerWidth / Math.max(1, innerHeight), ptr.nx, ptr.ny);
    gNow = g ? [(g[0] - S.x0) / S.cs, (g[1] - S.z0) / S.cs] : null;
  }

  function updateStirrer(steps) {
    var r = Math.max(4, Math.round(S.r * 0.8));
    var live = gNow && performance.now() - lastMove < 1500 &&
      gNow[0] > r + 4 && gNow[0] < S.NX - r - 5 && gNow[1] > r + 1 && gNow[1] < S.NY - r - 2;
    if (!live) { S.cyl[11] = 0; wall[0] = wall[1] = 0; gPrev = null; return; }
    var vx = 0, vy = 0;
    if (gPrev) {
      vx = (gNow[0] - gPrev[0]) / steps; vy = (gNow[1] - gPrev[1]) / steps;
      var m = Math.hypot(vx, vy);
      if (m > 0.1) { vx *= 0.1 / m; vy *= 0.1 / m; }
    }
    wall[0] = vx; wall[1] = vy;
    S.cyl[9] = gNow[0]; S.cyl[10] = gNow[1]; S.cyl[11] = r;
    gPrev = gNow.slice();
  }

  /* ---------- loop ---------- */
  var running = false, raf = 0, frame = 0, steps = 4, ema = 16, last = 0, warm = reduced ? 0 : 60;

  function tick(time) {
    raf = 0;
    if (!running || !S) return;
    var dt = last ? time - last : 16;
    last = time;
    if (dt < 250) ema += (dt - ema) * 0.05;
    frame++;
    // ponytail: frame-time heuristic only (no GPU timer query); upgrade to EXT_disjoint_timer_query_webgl2 if it misjudges slow GPUs
    if (frame % 60 === 0) {
      if (ema > 34 && steps > 1) steps--;
      else if (ema < 20 && steps < 4) steps++;
    }
    var n = warm > 0 ? 16 : steps;
    if (warm > 0) warm--;
    updateStirrer(n);
    stepPass(n, false);
    if (frame % 300 === 0 && !healthy()) init();
    draw(time);
    raf = requestAnimationFrame(tick);
  }
  function start() {
    if (running || reduced) return;
    running = true; last = 0;
    if (!raf) raf = requestAnimationFrame(tick);
    syncBtn();
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    syncBtn();
  }

  /* ---------- UI: pause button (WCAG 2.2.2), scroll fade ---------- */
  var userPaused = false;
  function syncBtn() {
    if (!btn) return;
    btn.textContent = userPaused ? t('js.bg_play') : t('js.bg_pause');
    btn.setAttribute('aria-pressed', userPaused ? 'true' : 'false');
  }
  if (btn) {
    if (reduced) btn.hidden = true;
    btn.addEventListener('click', function () {
      userPaused = !userPaused;
      if (userPaused) stop(); else start();
      syncBtn();
    });
  }
  document.addEventListener('langchange', syncBtn);

  function onScroll() {
    scrollP = Math.min(1, window.scrollY / Math.max(1, innerHeight));
    canvas.style.opacity = String(1 - 0.62 * scrollP);
    if (!running && S) draw(0);
  }

  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); stop(); fail(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop(); else if (!userPaused) start();
  });

  resize();
  if (!build()) return;
  window.addEventListener('resize', function () { resize(); if (!running && S) draw(0); });
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  syncBtn();

  if (reduced) {
    // still frame: a developed flow, computed once, then no motion
    var chunks = 6;
    (function warmup() {
      stepPass(250, false);
      if (--chunks > 0) requestAnimationFrame(warmup); else draw(0);
    })();
  } else {
    window.addEventListener('pointermove', onPointer, { passive: true });
    start();
  }
  root.classList.add('has-bgflow');
})();

/* Pointer tilt for the hero photo and the solver figures: a few degrees of 3D
   rotation plus a soft light spot that follows the cursor. Fine pointers only,
   off with reduced motion. */
(function () {
  'use strict';
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var MAX = 6; // degrees
  document.querySelectorAll('.hero__photo, .shot picture').forEach(function (el) {
    el.classList.add('tilt');
    var raf = 0, px = .5, py = .5;
    function paint() {
      raf = 0;
      el.style.setProperty('--rx', ((.5 - py) * MAX).toFixed(2) + 'deg');
      el.style.setProperty('--ry', ((px - .5) * MAX).toFixed(2) + 'deg');
      el.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
      el.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
    }
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      px = (e.clientX - r.left) / r.width; py = (e.clientY - r.top) / r.height;
      el.classList.add('is-tilting');
      if (!raf) raf = requestAnimationFrame(paint);
    });
    el.addEventListener('pointerleave', function () {
      px = py = .5; el.classList.remove('is-tilting');
      if (!raf) raf = requestAnimationFrame(paint);
    });
  });
})();
