#!/usr/bin/env node
/* Il gemello digitale nel browser deve seguire mecai_forge/twin.py; le mappe devono decodificarsi e avere il picco dichiarato.
 *   node tools/check-twin.js */
const fs = require('fs'), path = require('path'), r = (p) => path.join(__dirname, '..', p), b = require(r('assets/js/bench.js'));
const R = JSON.parse(fs.readFileSync(r('tools/twin-ref.json'))), M = JSON.parse(fs.readFileSync(r('assets/data/motor-maps.json'))); let bad = 0;
for (const k in R) { const o = b.twin(R[k].kw.kp_iq || 0.4, R[k].kw.ki_speed || 0.5, 1); const e = Math.max(...R[k].rpm.map((v, i) => Math.abs(v - o.rpm[i * 500]) / Math.max(1, Math.abs(v)))); if (e > 1e-6) bad++; console.log('gemello', k, 'scarto relativo', e.toExponential(1)); }
for (const k in M) { const g = b.grid(M[k]), m = Math.max(...g.filter((x) => !isNaN(x))); if (g.length !== M[k].ns * M[k].nt || Math.abs(m - M[k].peak[0]) > 0.15) bad++; console.log('mappa', k, m.toFixed(1), M[k].peak[0]); }
console.log(bad ? 'ERRORE' : 'OK'); process.exit(bad ? 1 : 0);
