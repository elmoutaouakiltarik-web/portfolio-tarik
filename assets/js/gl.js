/* Motore grafico delle scene 3D. Gira in un processo separato (Web Worker) su una tela fuori schermo: la pagina gli manda
   le istanze di ogni fotogramma e riceve un'immagine già pronta, così lo scorrimento non aspetta mai la grafica.
   Dove il browser non lo consente, scenes3d.js carica lo stesso file nella pagina e lo usa direttamente. */
(function (root) {
  'use strict';
  var TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

  /* ---- shader -------------------------------------------------------------------------------- */
  var ATT = 'layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aK;layout(location=3) in vec4 iA;layout(location=4) in vec4 iB;layout(location=5) in vec4 iC;layout(location=6) in vec4 iK;layout(location=7) in vec2 iM;';
  var VS = '#version 300 es\n' + ATT + 'uniform mat4 uM,uL;uniform vec2 uSpin;out vec3 vN,vP;out vec4 vK;out vec2 vM;out vec4 vS;' +
    'void main(){vec3 q=aP,m=aN;if(aK.a>.5){q.xy=mat2(uSpin.x,uSpin.y,-uSpin.y,uSpin.x)*q.xy;m.xy=mat2(uSpin.x,uSpin.y,-uSpin.y,uSpin.x)*m.xy;}vec4 p=vec4(q,1.);vP=vec3(dot(iA,p),dot(iB,p),dot(iC,p));' +
    'mat3 r=mat3(iA.x,iB.x,iC.x,iA.y,iB.y,iC.y,iA.z,iB.z,iC.z);vec3 s=vec3(dot(r[0],r[0]),dot(r[1],r[1]),dot(r[2],r[2]));vN=r*(m/s);' +
    'vK=vec4(aK.rgb*iK.rgb,iK.a);vM=iM;vS=uL*vec4(vP,1.);gl_Position=uM*vec4(vP,1.);}';
  /* con una scheda video: ombra a 2048 punti e bordo morbido, più l'occlusione del cielo. Quest'ultima viene da una mappa
     vista dall'alto (R: punto più alto, G: punto più basso) letta sfocata, così gli oggetti poggiano davvero a terra */
  var HQ = ['float sh(){vec3 p=vS.xyz/vS.w*.5+.5;if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)return 1.;float s=0.;for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++)s+=texture(uS,vec3(p.xy+vec2(i,j)*1.15/1024.,p.z-.0024));return s/25.;}',
    'uniform sampler2D uH;float oc(vec3 p,vec2 d,float l,float r){vec2 h=textureLod(uH,(p.xz+d*r)*vec2(.5,.5)/5.4+.5,l).rg;return clamp((h.r*6.-p.y-.03)/(r*1.5),0.,1.)*exp(-1.5*max((1.-h.g)*6.-p.y-.05,0.));}',
    'float ao(vec3 p,vec3 n){p.xz+=n.xz*.3;float s=0.,a=.4;for(int i=0;i<6;i++){vec2 d=vec2(cos(a),sin(a));s+=oc(p,d,1.5,.12)*.55+oc(p,d.yx,3.2,.42)*.45;a+=1.0472;}return 1.-s/6.;}'].join('\n');
  var LQ = ['float sh(){vec3 p=vS.xyz/vS.w*.5+.5;if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)return 1.;float s=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(uS,vec3(p.xy+vec2(i,j)*1.4/1024.,p.z-.0022));return s/9.;}',
    'float ao(vec3 p,vec3 n){return 1.;}'].join('\n');
  var FS = ['#version 300 es', 'precision highp float;precision highp sampler2DShadow;', 'in vec3 vN,vP;in vec4 vK;in vec2 vM;in vec4 vS;out vec4 o;',
    'uniform vec3 uE,uF;uniform float uD,uR;uniform sampler2DShadow uS;',
    'const vec3 L=vec3(-.46,.78,.42);',
    '//Q',
    'float bx(vec3 r,vec3 d,float w,float s){return smoothstep(w-s,w+s,dot(r,normalize(d)));}',
    'vec3 env(vec3 r,float ro){float s=.03+ro*.42,k=1./(1.+ro*1.7);',
    ' vec3 c=mix(mix(vec3(.40,.39,.38),vec3(.06,.07,.085),uD),mix(vec3(.70,.74,.80),vec3(.30,.36,.44),uD),smoothstep(-.35-ro*.3,.55+ro*.3,r.y));',
    ' c+=vec3(1.,.97,.93)*2.4*k*bx(r,vec3(-.55,.75,.6),.86,s*.5)+vec3(.75,.86,1.)*1.3*k*bx(r,vec3(.95,.2,.25),.90,s*.5);return c;}',
    'void main(){',
    /* pavimento: colore della superficie, ombra, dissolvenza radiale */
    ' if(vM.x<-.5){float d=length(vP.xz)/uR,a=1.-smoothstep(.45,1.,d),s=sh();float q=ao(vP,vec3(0.,1.,0.));vec3 c=uF*mix(mix(.74,.44,uD),1.,s)*mix(mix(.52,.3,uD),1.,q);a*=mix(1.,.9,uD);o=vec4(c*a,a);return;}',
    ' vec3 n=normalize(vN),v=normalize(uE-vP);if(dot(n,v)<0.)n=-n;float nv=max(dot(n,v),0.),d=max(dot(n,L),0.)*sh(),me=vM.x,ro=vM.y,q=ao(vP,n);',
    ' vec3 b=vK.rgb,am=mix(vec3(.56,.57,.59),vec3(.30,.33,.37),uD)*(.68+.32*n.y)*mix(.5,1.,q);d*=mix(.8,1.,q);',
    ' vec3 F0=mix(vec3(.04),b*1.2,me),F=F0+(1.-F0)*pow(1.-nv,5.)*(1.-ro*.7);',
    ' vec3 c=b*(am+d*mix(.72,.92,uD))*(1.-me*.55)+env(reflect(-v,n),ro)*F*mix(.55,1.,d);',
    ' c=mix(c,b*1.25,vK.a);c=c/(1.+max(max(c.r,c.g),c.b)*.24);o=vec4(pow(c,vec3(.88)),1.);}'].join('\n');
  var VD = '#version 300 es\n' + ATT + 'uniform mat4 uL;uniform vec2 uSpin;void main(){vec3 q=aP;if(aK.a>.5)q.xy=mat2(uSpin.x,uSpin.y,-uSpin.y,uSpin.x)*q.xy;vec4 p=vec4(q,1.);gl_Position=uL*vec4(dot(iA,p),dot(iB,p),dot(iC,p),1.);}';
  var FD = '#version 300 es\nprecision mediump float;void main(){}';
  var VH = '#version 300 es\n' + ATT + 'uniform vec2 uSpin;out float vY;void main(){vec3 q=aP;if(aK.a>.5)q.xy=mat2(uSpin.x,uSpin.y,-uSpin.y,uSpin.x)*q.xy;vec4 p=vec4(q,1.);vY=dot(iB,p);gl_Position=vec4(dot(iA,p)/5.4,dot(iC,p)/5.4,0.,1.);}';
  var FH = '#version 300 es\nprecision mediump float;in float vY;out vec4 o;void main(){float y=clamp(vY/6.,0.,1.);o=vec4(y,1.-y,0.,1.);}';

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

  function GLR(cv, grow, full) {
  var P3, U3 = {}, hm, hmT, hq, SZ = 1024, gl, soft = false, P1, P2, U1 = {}, U2 = {}, mesh = {}, inst, sm, smT, A = { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'high-performance' };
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
  /* senza scheda video vera si disegna via software: niente antialias e risoluzione ridotta */
  A.failIfMajorPerformanceCaveat = true; gl = cv.getContext('webgl2', A);
  if (!gl) { soft = true; A.failIfMajorPerformanceCaveat = false; A.antialias = false; gl = cv.getContext('webgl2', A); } if (!gl) throw new Error('webgl2');
  hq = !soft || full; if (hq) SZ = 2048;
  function light() { P1 = prog(VS, FS.replace('//Q', function () { return hq ? HQ : LQ; }), U1, ['uM', 'uL', 'uE', 'uF', 'uD', 'uR', 'uS', 'uSpin', 'uH']); }
  light(); if (hq) P3 = prog(VH, FH, U3, ['uSpin']); P2 = prog(VD, FD, U2, ['uL', 'uSpin']);
  inst = gl.createBuffer(); Object.keys(GEO).forEach(function (k) { upMesh(k, GEO[k]()); });
  function shadow() {
  smT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, smT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SZ, SZ);
  [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (q) { gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]); });
  sm = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, sm); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, smT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  shadow();
  /* se la macchina non tiene il passo, scenes3d.js chiede la versione leggera: ombra a 1024 punti, niente occlusione */
  function lite() { hq = false; SZ = 1024; gl.deleteTexture(smT); gl.deleteFramebuffer(sm); gl.deleteTexture(hmT); gl.deleteFramebuffer(hm); gl.deleteProgram(P1); shadow(); light(); }
  if (hq) {
    hmT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, hmT); gl.texStorage2D(gl.TEXTURE_2D, 7, gl.RGBA8, 512, 512);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (q) { gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]); });
    hm = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, hm); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, hmT, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function cad(m) {
    var o = { n: m.i.length, vao: gl.createVertexArray(), t: gl.UNSIGNED_SHORT }; gl.bindVertexArray(o.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, true, 12, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 12, 6);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m.k, gl.STATIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 4, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW); bindInst(); mesh[m.name] = o;
  }
  /* m: W, H, keys, cnt (istanze per primitiva), buf (18 numeri per istanza), n, M, Lm, e, floor, d, sp */
  function frame(m) {
    if (m.lite && hq) lite();
    var W = m.W, H = m.H, off = [], n = 0; m.cnt.forEach(function (c, i) { off[i] = n; n += c * 72; });
    if (grow ? cv.width < W || cv.height < H : cv.width !== W || cv.height !== H) { cv.width = grow ? Math.max(cv.width, W) : W; cv.height = grow ? Math.max(cv.height, H) : H; }
    gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, m.buf, gl.DYNAMIC_DRAW, 0, m.n);
    var go = function (skipFloor) { m.keys.forEach(function (k, j) {
      var q = mesh[k]; if (!q || (skipFloor && k === 'floor')) return; gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      for (var i = 0; i < 5; i++) gl.vertexAttribPointer(3 + i, i < 4 ? 4 : 2, gl.FLOAT, false, 72, off[j] + i * 16); if (k.indexOf('cad-')) gl.vertexAttrib4f(2, 1, 1, 1, 0); gl.drawElementsInstanced(gl.TRIANGLES, q.n, q.t, 0, m.cnt[j]);
    }); };
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, sm); gl.viewport(0, 0, SZ, SZ); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P2); gl.uniformMatrix4fv(U2.uL, false, m.Lm); gl.uniform2fv(U2.uSpin, m.sp); go(true);
    if (hq) {
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); gl.bindFramebuffer(gl.FRAMEBUFFER, hm); gl.viewport(0, 0, 512, 512); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(P3); gl.uniform2fv(U3.uSpin, m.sp); go(true); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, hmT); gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE0); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(P1); gl.bindTexture(gl.TEXTURE_2D, smT);
    gl.uniformMatrix4fv(U1.uM, false, m.M); gl.uniformMatrix4fv(U1.uL, false, m.Lm); gl.uniform3fv(U1.uE, m.e); gl.uniform3fv(U1.uF, m.floor); gl.uniform1f(U1.uD, m.d); gl.uniform1f(U1.uR, 4.7); gl.uniform1i(U1.uS, 0); gl.uniform2fv(U1.uSpin, m.sp); if (hq) gl.uniform1i(U1.uH, 1); go(false);
  }
  return { cad: cad, frame: frame, soft: soft };
  }

  if (root.document) { root.GLR = GLR; return; }
  var R = null, oc;
  root.onmessage = function (e) {
    var m = e.data; if (m === 'hi') return root.postMessage('hi');
    if (m.t === 'init') {
      try { oc = new OffscreenCanvas(16, 16); R = GLR(oc, false, m.full); oc.addEventListener('webglcontextlost', function () { root.postMessage({ t: 'lost' }); }); root.postMessage({ t: 'ok', soft: R.soft }); } catch (x) { root.postMessage({ t: 'no' }); }
    } else if (m.t === 'cad') R.cad(m); else if (m.t === 'f') { R.frame(m); var b = oc.transferToImageBitmap(); root.postMessage({ t: 'f', id: m.id, bmp: b, buf: m.buf }, [b, m.buf.buffer]); }
  };
})(typeof self !== 'undefined' ? self : globalThis);
