/* WebGL a distanza: riceve elenchi di chiamate registrate dalla pagina (boot.js, __u.gl) e le esegue qui, in un worker.
   Serve ai due visori di campo (engine3d.js e three-d.js): la pagina non aspetta mai la scheda video. */
'use strict';
var cv = null, gl = null, H = [];
function un(a) { return a && a.h !== undefined && a.h === a.h && a.constructor === Object ? H[a.h] : a; }
onmessage = function (e) {
  var m = e.data;
  if (m === 'hi') { postMessage('hi'); return; }
  if (m.cv) {
    cv = m.cv; gl = cv.getContext('webgl2', m.opt); if (!gl) { postMessage('no'); return; }
    cv.addEventListener('webglcontextlost', function () { postMessage('lost'); }); postMessage('ok'); return;
  }
  if (!gl) return; var drew = false;
  try {
    m.forEach(function (c) {
      if (c[0] === 'size') { cv.width = c[2][0]; cv.height = c[2][1]; return; }
      var r = gl[c[0]].apply(gl, c[2].map(un)); if (c[1] >= 0) H[c[1]] = r; if (c[0] === 'drawElements') drew = true;
      if (c[0] === 'linkProgram' && !gl.getProgramParameter(un(c[2][0]), gl.LINK_STATUS)) throw new Error('link');
    });
  } catch (x) { postMessage('no'); gl = null; return; }
  if (drew) postMessage('drew');
};
