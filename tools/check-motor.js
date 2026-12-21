#!/usr/bin/env node
/* Confronta il punto di lavoro ricalcolato nel browser (motor3d.js) con la mappa di efficienza
 * prodotta da efficiency_map.py. Esce con 1 se lo scarto supera la risoluzione della griglia Python.
 *   node tools/check-motor.js */
const m = require('../assets/js/motor3d.js');
const raw = Buffer.from(m.MAP.eff, 'base64');
let n = 0, sum = 0, max = 0, env = 0, at = null;
for (let s = 3; s < m.NS; s++) {
  const rpm = m.MAP.n0 + (m.MAP.n1 - m.MAP.n0) * s / (m.NS - 1);
  if (m.MAP.env[s] < 5) continue;
  env = Math.max(env, Math.abs(m.limitTorque(rpm) - m.MAP.env[s]));
  for (let b = 6; b < m.NT; b++) {
    const q = raw[b * m.NS + s];
    const T = (b + 0.5) * m.MAP.Tmax / m.NT;
    if (!q || T > m.MAP.env[s] * 0.97) continue;
    const o = m.solve(rpm, T);
    if (!o) continue;
    const d = Math.abs(o.eta * 100 - (50 + (q - 1) / 254 * 50));
    n++; sum += d; if (d > max) { max = d; at = [rpm.toFixed(0), T.toFixed(1)]; }
  }
}
console.log(`${n} punti · scarto medio ${(sum / n).toFixed(3)} pt · massimo ${max.toFixed(3)} pt a ${at} · inviluppo ±${env.toFixed(2)} Nm`);
process.exit(sum / n < 0.3 && max < 1.5 && env < 1.5 ? 0 : 1);
