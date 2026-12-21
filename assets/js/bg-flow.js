/* Live page background: a D2Q9 lattice Boltzmann solver (BGK, halfway bounce-back) stepped on the GPU
   in WebGL2 and shown like a smoke wind tunnel. Tracer particles are released on evenly spaced lanes at
   the inlet, advected through the solver's velocity field (RK2, bilinear) and painted into a fading trail
   texture; the trails lie on a 3D surface whose height and tint are the vorticity, so the vortex street
   behind each cylinder appears as rolled-up streaklines. Nothing is pre-recorded. */
var FLOW = null;
function bootFlow() {
  'use strict';
  var canvas = document.querySelector('.bgflow');
  if (!canvas) return null;
  var root = document.documentElement;
  var badge = null, btn = null;   /* etichetta e pulsante sono gestiti da field.js */
  var t = function (k) { return window.I18N ? window.I18N.t(k) : k; };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function fail() {
    root.classList.add('no-bgflow');
    canvas.hidden = true;
    if (badge) badge.hidden = true;
  }

  var gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) { fail(); return null; }
  var aniso = gl.getExtension('EXT_texture_filter_anisotropic');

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

  // Tracers: texture column = release lane, row = release slot. Each slot is (re)born once per period T
  // at the inlet, so every lane emits particles at an even rate and they draw continuous streaklines.
  var FS_PART = [
    '#version 300 es',
    'precision highp float; precision highp int; precision highp sampler2D;',
    'uniform sampler2D uP, uC;',
    'uniform ivec2 uN;',
    'uniform vec4 uK;',            // clock (steps, mod T), period T, steps this frame, inlet speed U
    'uniform int uLanes, uInit;',
    'out vec4 o;',
    'vec2 vel(vec2 p){ vec2 q=p-.5; ivec2 i=ivec2(floor(q)); vec2 f=q-vec2(i); ivec2 n=uN-1;',
    '  ivec2 a=clamp(i,ivec2(0),n), b=clamp(i+1,ivec2(0),n);',
    '  return mix(mix(texelFetch(uC,a,0).yz,texelFetch(uC,ivec2(b.x,a.y),0).yz,f.x),',
    '             mix(texelFetch(uC,ivec2(a.x,b.y),0).yz,texelFetch(uC,b,0).yz,f.x),f.y); }',
    'bool solid(vec2 p){ return texelFetch(uC,clamp(ivec2(floor(p)),ivec2(0),uN-1),0).w>.5; }',
    'void main(){',
    '  ivec2 id=ivec2(gl_FragCoord.xy);',
    '  float laneY=(float(id.x)+.5)*float(uN.y)/float(uLanes);',
    '  float tb=(float(id.y)+.5)/float(textureSize(uP,0).y)*uK.y;',
    '  float age=mod(uK.x-tb,uK.y);',                                       // steps since this slot was last released
    '  if(uInit==1 || age<uK.z){ float x=.5+uK.w*age; o=vec4(x,laneY,x<float(uN.x)-1.5?1.:0.,0.); return; }',
    '  vec4 s=texelFetch(uP,id,0);',
    '  if(s.z<.5){ o=s; return; }',
    '  vec2 p=s.xy, v1=vel(p);',
    '  p+=uK.z*vel(p+.5*uK.z*v1);',                                         // midpoint rule over the frame
    '  p.y=mod(p.y,float(uN.y));',
    '  bool dead=p.x<0. || p.x>=float(uN.x)-1.5 || solid(p);',
    '  o=vec4(p,dead?0.:1.,0.);',
    '}'
  ].join('\n');

  var VS_SPLAT = [
    '#version 300 es',
    'precision highp float; precision highp int; precision highp sampler2D;',
    'uniform sampler2D uP; uniform ivec2 uN; uniform float uSize;',
    'void main(){ int w=textureSize(uP,0).x; vec4 s=texelFetch(uP,ivec2(gl_VertexID%w,gl_VertexID/w),0);',
    '  gl_Position=s.z>.5?vec4(s.xy/vec2(uN)*2.-1.,0.,1.):vec4(2.,2.,0.,1.); gl_PointSize=uSize; }'
  ].join('\n');
  var FS_SPLAT = '#version 300 es\nprecision mediump float; out vec4 o;\nvoid main(){ vec2 d=gl_PointCoord*2.-1.; float r=1.-dot(d,d); if(r<=0.) discard; o=vec4(.5*r); }';
  var FS_ZERO = '#version 300 es\nprecision mediump float; out vec4 o; void main(){ o=vec4(0.); }';

  var VS_SURF = [
    '#version 300 es',
    'precision highp float; precision highp int; precision highp sampler2D;',
    'in vec2 aCell;',
    'uniform sampler2D uC;',
    'uniform ivec2 uN;',
    'uniform mat4 uMVP;',
    'uniform vec3 uOrg;',          // world x0, z0, cell size
    'uniform vec2 uH;',            // vorticity scale, height amplitude
    'uniform vec3 uCyl[4];',
    'out vec2 vCell; out float vW; out vec3 vPos;',
    'vec2 vel(ivec2 p){ return texelFetch(uC,ivec2(clamp(p.x,0,uN.x-1),(p.y+2*uN.y)%uN.y),0).yz; }',
    'float vort(ivec2 p){ return .5*((vel(p+ivec2(1,0)).y-vel(p-ivec2(1,0)).y)-(vel(p+ivec2(0,1)).x-vel(p-ivec2(0,1)).x)); }',
    'void main(){',
    '  ivec2 p=ivec2(aCell);',
    '  float w=.25*(vort(p)+vort(p-ivec2(1,0))+vort(p-ivec2(0,1))+vort(p-ivec2(1,1)));',
    '  if(texelFetch(uC,min(p,uN-1),0).w>.5) w=0.;',
    '  w=clamp(w*uH.x,-1.,1.);',
    // keep the surface flat around the obstacles: the wall shear would otherwise lift spikes there
    '  float calm=1.; for(int k=0;k<4;k++){ if(uCyl[k].z>0.) calm=min(calm,smoothstep(uCyl[k].z*1.05,uCyl[k].z*2.2,distance(aCell,uCyl[k].xy))); }',
    '  vec3 pos=vec3(uOrg.x+aCell.x*uOrg.z, w*calm*uH.y, uOrg.y+aCell.y*uOrg.z);',
    '  vCell=aCell; vW=w; vPos=pos;',
    '  gl_Position=uMVP*vec4(pos,1.);',
    '}'
  ].join('\n');

  var FS_SURF = [
    '#version 300 es',
    'precision highp float; precision highp int; precision highp sampler2D;',
    'in vec2 vCell; in float vW; in vec3 vPos;',
    'uniform sampler2D uT;',
    'uniform ivec2 uN;',
    'uniform vec3 uEye;',
    'uniform vec2 uFog, uRes;',
    'uniform vec3 uInk, uS1, uS2;',
    'uniform vec3 uCyl[4];',
    'uniform vec4 uLook;',         // smoke alpha, tint alpha, grid alpha, overall gain
    'out vec4 o;',
    'void lay(inout vec4 acc, vec3 c, float a){ acc+=vec4(c,1.)*a*(1.-acc.a); }',   // front-to-back "over"
    'void main(){',
    '  vec2 c=vCell;',
    '  float a=abs(vW);',
    '  vec3 hue=vW>0.?uS2:uS1;',
    '  float tr=texture(uT,c/vec2(uN)).r;',
    '  float smoke=1.-exp(-1.4*tr);',
    '  vec3 n=normalize(cross(dFdx(vPos),dFdy(vPos)));',
    '  float lit=.84+.28*abs(dot(n,normalize(vec3(-.45,1.,.35))));',
    '  vec3 sc=mix(uInk,hue,smoothstep(.12,.65,a))*lit;',
    // reference grid every 8 cells, faded out where it would alias
    '  vec2 fw=fwidth(c); float fm=max(fw.x,fw.y);',
    '  vec2 g=abs(fract(c/8.+.5)-.5)*8./max(fw,vec2(1e-4));',
    '  float grid=(1.-clamp(min(g.x,g.y)-.25,0.,1.))*(1.-smoothstep(.7,2.2,fm));',
    // obstacles: crisp outline plus a faint fill; the pointer stirrer gets the accent colour
    '  float ring=0., disc=0.;',
    '  for(int k=0;k<3;k++){ float d=distance(c,uCyl[k].xy)-uCyl[k].z; ring=max(ring,1.-smoothstep(.35*fm,1.6*fm+.15,abs(d))); disc=max(disc,1.-smoothstep(-fm,0.,d)); }',
    '  float pr=0.; if(uCyl[3].z>0.){ float d=distance(c,uCyl[3].xy)-uCyl[3].z; pr=1.-smoothstep(.35*fm,1.6*fm+.15,abs(d)); }',
    '  vec4 acc=vec4(0.);',
    '  lay(acc,uInk,ring*.55);',
    '  lay(acc,uS2,pr*.5);',
    '  lay(acc,sc,smoke*uLook.x*(.55+.45*smoothstep(.05,.5,a)));',
    '  lay(acc,uInk,grid*uLook.z);',
    '  lay(acc,uInk,disc*.08);',
    '  lay(acc,hue,uLook.y*smoothstep(.1,.85,a));',
    '  float fog=1.-smoothstep(uFog.x,uFog.y,distance(vPos,uEye));',
    '  float edge=smoothstep(0.,12.,c.x)*smoothstep(0.,6.,float(uN.x)-c.x);',
    // reading lane: the centred content column stays calm, the margins carry the effect
    '  float nx=abs(gl_FragCoord.x/uRes.x*2.-1.);',
    '  float lane=mix(.3,1.,smoothstep(.42,.95,nx));',
    '  o=acc*fog*edge*lane*uLook.w;',
    '}'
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

  var P_STEP, P_PART, P_SPLAT, P_FADE, P_SURF;
  try {
    P_STEP = program(VS_FULL, FS_STEP);
    P_PART = program(VS_FULL, FS_PART);
    P_SPLAT = program(VS_SPLAT, FS_SPLAT);
    P_FADE = program(VS_FULL, FS_ZERO);
    P_SURF = program(VS_SURF, FS_SURF);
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
  var S = null;
  var U_LB = 0.1, RE = 100, TRAIL = 3, FADE = 0.9;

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
  // trail: half-float, mipmapped so the far rows of the surface stay smooth instead of shimmering
  function makeTrail(w, h) {
    var tx = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA16F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); // the lattice is periodic in y
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return tx;
  }
  function fbo(texs) {
    var f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    texs.forEach(function (tx, j) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + j, gl.TEXTURE_2D, tx, 0); });
    gl.drawBuffers(texs.map(function (_, j) { return gl.COLOR_ATTACHMENT0 + j; }));
    var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) { gl.deleteFramebuffer(f); return null; }
    return f;
  }

  function destroy() {
    if (!S) return;
    S.tex.forEach(function (set) { set.forEach(function (tx) { gl.deleteTexture(tx); }); });
    S.ptex.forEach(function (tx) { gl.deleteTexture(tx); });
    if (S.trail) gl.deleteTexture(S.trail);
    S.fb.concat(S.pfb, [S.tfb]).forEach(function (f) { if (f) gl.deleteFramebuffer(f); });
    if (S.vMesh) { gl.deleteVertexArray(S.vMesh); gl.deleteBuffer(S.bMesh); gl.deleteBuffer(S.bIdx); }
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

    var r = Math.max(5, Math.round(Math.min(NX, NY) * 0.045));
    var nu = U_LB * 2 * r / RE;
    var s = {
      NX: NX, NY: NY, x0: xmin, z0: zmin, cs: cs, r: r, asp: asp,
      omega: 1 / (3 * nu + 0.5), cur: 0, tex: [], fb: [], ptex: [], pfb: [], cyl: new Float32Array(12),
      // one release lane every ~8 cells; release slots ~0.3 cells apart along each lane, so each lane reads as a line
      L: Math.min(28, Math.max(8, Math.round(NY / 8))), NP: Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 4096, Math.ceil(5 * NX)),
      T: 1.5 * NX / U_LB, clock: 0, pcur: 0, TW: NX * TRAIL, TH: NY * TRAIL
    };
    S = s;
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
      s.fb.push(fbo(s.tex[i]));
      s.ptex.push(makeTex(s.L, s.NP));
      s.pfb.push(fbo([s.ptex[i]]));
    }
    s.trail = makeTrail(s.TW, s.TH);
    s.tfb = fbo([s.trail]);
    if (!s.fb[0] || !s.fb[1] || !s.pfb[0] || !s.pfb[1] || !s.tfb) { fail(); return false; }

    // surface mesh: a vertex every G cells, triangles ordered far to near (no depth buffer needed)
    var G = 2, cx, cy;
    while ((cx = Math.ceil(NX / G) + 1) * (cy = Math.ceil(NY / G) + 1) > 65000) G++;
    var v = new Float32Array(cx * cy * 2), k2 = 0;
    for (var y = 0; y < cy; y++) for (var x = 0; x < cx; x++) { v[k2++] = Math.min(x * G, NX); v[k2++] = Math.min(y * G, NY); }
    var idx = new Uint16Array((cx - 1) * (cy - 1) * 6); k2 = 0;
    for (y = 0; y < cy - 1; y++) for (x = 0; x < cx - 1; x++) {
      var a = y * cx + x, c = a + cx;
      idx[k2++] = a; idx[k2++] = c; idx[k2++] = a + 1;
      idx[k2++] = a + 1; idx[k2++] = c; idx[k2++] = c + 1;
    }
    s.vMesh = gl.createVertexArray();
    gl.bindVertexArray(s.vMesh);
    s.bMesh = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, s.bMesh);
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(P_SURF.p, 'aCell');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    s.bIdx = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.bIdx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    s.nIdx = idx.length;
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

  // advect the tracers by n lattice steps through the current velocity field
  function particlePass(n, initFlag) {
    var u = P_PART.u;
    S.clock = (S.clock + n) % S.T;
    gl.disable(gl.BLEND);
    gl.useProgram(P_PART.p);
    gl.bindVertexArray(emptyVao);
    gl.viewport(0, 0, S.L, S.NP);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.ptex[S.pcur]);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, S.tex[S.cur][2]);
    gl.uniform1i(u.uP, 0); gl.uniform1i(u.uC, 1);
    gl.uniform2i(u.uN, S.NX, S.NY);
    gl.uniform4f(u.uK, S.clock, S.T, n, U_LB);
    gl.uniform1i(u.uLanes, S.L);
    gl.uniform1i(u.uInit, initFlag ? 1 : 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, S.pfb[1 - S.pcur]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    S.pcur = 1 - S.pcur;
  }

  // fade the trail, then splat every live tracer into it
  function trailPass() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, S.tfb);
    gl.viewport(0, 0, S.TW, S.TH);
    gl.bindVertexArray(emptyVao);
    gl.enable(gl.BLEND);
    gl.useProgram(P_FADE.p);
    gl.blendColor(0, 0, 0, FADE);
    gl.blendFunc(gl.ZERO, gl.CONSTANT_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(P_SPLAT.p);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.ptex[S.pcur]);
    gl.uniform1i(P_SPLAT.u.uP, 0);
    gl.uniform2i(P_SPLAT.u.uN, S.NX, S.NY);
    gl.uniform1f(P_SPLAT.u.uSize, 2.2);
    gl.drawArrays(gl.POINTS, 0, S.L * S.NP);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    S.trailDirty = true;
  }

  function init() {
    S.cyl[11] = 0;
    stepPass(1, true);
    S.clock = 0;
    particlePass(0, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, S.tfb);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    S.trailDirty = true;
  }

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
    // light ink smoke on a dark page reads stronger than dark ink on paper: balance the two themes
    col.look = root.getAttribute('data-theme') === 'dark' ? [0.5, 0.09, 0.05, 1] : [0.58, 0.07, 0.06, 1];
  }
  readColors();
  window.addEventListener('themechange', function () { readColors(); if (!running && S) draw(0); });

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
    var mvp = mul(perspective(FOV, W / H, 0.05, 40), lookAt(cam.e, cam.c));
    var farD = Math.hypot(EYE0[1], EYE0[2] - S.z0);

    if (S.trailDirty) { gl.bindTexture(gl.TEXTURE_2D, S.trail); gl.generateMipmap(gl.TEXTURE_2D); S.trailDirty = false; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(P_SURF.p);
    var u = P_SURF.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.tex[S.cur][2]);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, S.trail);
    gl.uniform1i(u.uC, 0); gl.uniform1i(u.uT, 1);
    gl.uniform2i(u.uN, S.NX, S.NY);
    gl.uniformMatrix4fv(u.uMVP, false, new Float32Array(mvp));
    gl.uniform3f(u.uEye, cam.e[0], cam.e[1], cam.e[2]);
    gl.uniform3f(u.uOrg, S.x0, S.z0, S.cs);
    gl.uniform2f(u.uH, 1 / (0.9 * U_LB / S.r), S.cs * 3.5); // vorticity normalised by the cylinder shear scale
    gl.uniform2f(u.uFog, farD * 0.55, farD * 0.98);
    gl.uniform2f(u.uRes, W, H);
    gl.uniform3fv(u.uInk, col.ink); gl.uniform3fv(u.uS1, col.s1); gl.uniform3fv(u.uS2, col.s2);
    gl.uniform3fv(u.uCyl, S.cyl);
    gl.uniform4fv(u.uLook, col.look);
    gl.bindVertexArray(S.vMesh);
    gl.drawElements(gl.TRIANGLES, S.nIdx, gl.UNSIGNED_SHORT, 0);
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

  function advance(n) {
    stepPass(n, false);
    particlePass(n, false);
    trailPass();
  }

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
    advance(n);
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
  if (!build()) return null;
  window.addEventListener('resize', function () { resize(); if (!running && S) draw(0); });
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  syncBtn();

  if (reduced) {
    // still frame: a developed flow and fully drawn streaklines, computed once, then no motion
    var chunks = 6, passes = 8;
    (function warmup() {
      if (chunks > 0) { stepPass(250, false); chunks--; }
      else { for (var i = 0; i < 120; i++) advance(4); passes--; }
      if (chunks > 0 || passes > 0) requestAnimationFrame(warmup); else draw(0);
    })();
  } else {
    window.addEventListener('pointermove', onPointer, { passive: true });
    start();
  }
  root.classList.add('has-bgflow');
  return {
    on: function () { canvas.hidden = false; userPaused = false; if (reduced) draw(0); else start(); },
    off: function () { userPaused = true; stop(); canvas.hidden = true; },
    pause: function (p) { userPaused = p; if (p) stop(); else start(); }
  };
}
window.__flow = {
  on: function () { var c = document.querySelector('.bgflow'); if (c) c.hidden = false; if (!FLOW) FLOW = bootFlow(); else FLOW.on(); },
  off: function () { if (FLOW) FLOW.off(); },
  pause: function (p) { if (FLOW) FLOW.pause(p); }
};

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
