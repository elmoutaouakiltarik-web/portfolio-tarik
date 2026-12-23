/* Caricamento a pezzi. Testo, stile e motore dell'intestazione arrivano subito; tutto il resto si scarica in anticipo ma
   si avvia un file alla volta, nei momenti in cui il browser è libero: così il primo scorrimento non trova code. */
(function () {
  'use strict';
  var V = '?v=20270105a', D = (window.ROOT || '') + 'assets/js/', doc = document, moved = false, quiet = [], still = 0;
  var LIST = ['systems', 'scenes3d', 'bench', 'agent', 'charts', 'proof', 'nexus', 'brain', 'three-d', 'engine3d', 'lab', 'pinn', 'wing', 'purdue', 'plc'];
  var idle = window.requestIdleCallback ? function (f) { requestIdleCallback(f, { timeout: 120 }); } : function (f) { setTimeout(f, 16); };
  /* attrezzi comuni: lavoro a fette, avvio in vicinanza dello schermo, shader compilati senza aspettarli */
  window.__u = {
    idle: idle,
    /* un worker dai file del sito; se la finestra è isolata e lo rifiuta, si passa dal suo testo. Risponde null se non si può */
    worker: function (name, cb) {
      var url = D + name + '.js' + V, done = false, tried = false, w = null; if (!window.Worker) return cb(null);
      function end(x) { if (!done) { done = true; clearTimeout(late); cb(x); } }
      function open(u) { try { w = new Worker(u); } catch (e) { return blob(); } w.onerror = function (e) { if (e.preventDefault) e.preventDefault(); if (!done) { w.terminate(); blob(); } }; w.onmessage = function (e) { if (e.data === 'hi') { w.onerror = w.onmessage = null; end(w); } }; w.postMessage('hi'); }
      function blob() { if (tried) return end(null); tried = true; fetch(url).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (t) { open(URL.createObjectURL(new Blob([t], { type: 'text/javascript' }))); }).catch(function () { end(null); }); }
      var late = setTimeout(function () { if (w) w.terminate(); end(null); }, 6000); open(url);
    },
    slices: function (fns) { (function go() { var g = fns.shift(); if (g) { g(); idle(go); } })(); },
    near: function (el, fn, m) { if (!('IntersectionObserver' in window)) return idle(fn); new IntersectionObserver(function (e, io) { if (e[e.length - 1].isIntersecting) { io.disconnect(); idle(fn); } }, { rootMargin: (m || 1400) + 'px 0px' }).observe(el); },
    /* come near, ma parte prima se il lettore è fermo: così la preparazione non cade a metà di uno scorrimento */
    soon: function (el, fn) { var done = false, g = function () { if (done) return false; done = true; fn(); return true; }; window.__u.near(el, g); quiet.push(g); },
    /* WebGL in un worker: stesso oggetto gl, ma le chiamate si registrano e partono in blocco (glr.js). Senza worker, quello vero */
    gl: function (cv, opt, cb) {
      var w = null, done = false, id = 0, q = [], due = false, open = 0;
      function real() { if (done) return; done = true; if (w) w.terminate(); cb(cv.getContext('webgl2', opt)); }
      function flush() { due = false; var b = q; q = []; if (b.some(function (c) { return c[0] === 'drawElements'; })) open++; w.postMessage(b); }
      function rec(n, back) { return function () { var a = [].map.call(arguments, function (v) { return v && v.buffer && v.byteLength < v.buffer.byteLength ? v.slice() : v; }), o = back ? { h: id++ } : null; q.push([n, o ? o.h : -1, a]); if (!due) { due = true; Promise.resolve().then(flush); } return o; }; }
      function remote() {
        var g = {}, C = window.WebGL2RenderingContext, k, W = cv.width, H = cv.height; for (k in C) if (typeof C[k] === 'number') g[k] = C[k];
        ['createProgram', 'createShader', 'createBuffer', 'createVertexArray', 'getUniformLocation', 'getAttribLocation'].forEach(function (n) { g[n] = rec(n, true); });
        ['shaderSource', 'compileShader', 'attachShader', 'linkProgram', 'useProgram', 'bindBuffer', 'bindVertexArray', 'bufferData', 'bufferSubData', 'clear', 'clearColor', 'drawElements', 'enable', 'enableVertexAttribArray', 'vertexAttribPointer', 'viewport', 'uniform1f', 'uniform3fv', 'uniformMatrix4fv', 'size'].forEach(function (n) { g[n] = rec(n, false); });
        g.flush = function () {}; g.getExtension = function () { return null; }; g.isContextLost = function () { return false; }; g.getProgramParameter = function () { return true; }; g.busy = function () { return open > 0; };
        g.canvas = { get width() { return W; }, set width(v) { W = v; g.size(W, H); }, get height() { return H; }, set height(v) { H = v; g.size(W, H); } }; return g;
      }
      if (!window.Worker || !cv.transferControlToOffscreen) return real();
      window.__u.worker('glr', function (x) {
        if (!x) return real(); w = x; done = true; w.onerror = function (e) { if (e.preventDefault) e.preventDefault(); };
        w.onmessage = function (e) {
          if (e.data === 'ok') cb(remote()); else if (e.data === 'drew') open--; else if (e.data === 'no' || e.data === 'lost') cv.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
        };
        var o = cv.transferControlToOffscreen(); w.postMessage({ cv: o, opt: opt }, [o]);
      });
    },
    program: function (gl, vs, fs, ok, bad) {
      var x = gl.getExtension('KHR_parallel_shader_compile'), p = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) { var h = gl.createShader(s[0]); gl.shaderSource(h, s[1]); gl.compileShader(h); gl.attachShader(p, h); }); gl.linkProgram(p); gl.flush();
      (function wait() { if (x && !gl.isContextLost() && !gl.getProgramParameter(p, x.COMPLETION_STATUS_KHR)) return setTimeout(wait, 30); if (gl.getProgramParameter(p, gl.LINK_STATUS)) ok(p); else bad(new Error(gl.getProgramInfoLog(p))); })();
    }
  };
  function next() {
    var n = LIST.shift();
    if (!n) { doc.documentElement.classList.add('is-booted'); calm(); if (location.hash && !moved) { var h = doc.getElementById(decodeURIComponent(location.hash.slice(1))); if (h) h.scrollIntoView({ behavior: 'instant' }); } return; }
    var x = doc.createElement('script'); x.src = D + n + '.js' + V; x.onload = x.onerror = function () { idle(next); }; doc.head.appendChild(x);
  }
  function calm() {
    if (!quiet.length) return; var c = navigator.connection; if ((c && c.saveData) || innerWidth < 760) return;   /* sui telefoni si scarica solo quello che si raggiunge */
    setTimeout(function () { if (!doc.hidden && performance.now() - still > 900) while (quiet.length && !quiet.shift()()) { /* già fatto */ } calm(); }, 450);
  }
  window.addEventListener('scroll', function () { still = performance.now(); }, { passive: true });
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function (e) { window.addEventListener(e, function () { moved = true; }, { passive: true, once: true }); });
  function start() {
    LIST.forEach(function (n) { var l = doc.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = D + n + '.js' + V; l.setAttribute('fetchpriority', 'low'); doc.head.appendChild(l); });
    requestAnimationFrame(function () { idle(next); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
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
