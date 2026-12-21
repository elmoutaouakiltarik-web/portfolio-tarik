#!/usr/bin/env node
/* PINN del browser: gradiente analitico contro differenze finite, poi convergenza su più inizializzazioni.
 *   node tools/check-pinn.js */
const { Net } = require('../assets/js/pinn.js');
const n = new Net(3); for (let i = 0; i < 20; i++) n.step();
n.grad(); const g = Array.from(n.g); let worst = 0;
for (let i = 0; i < g.length; i += 13) { const p = n.p[i], e = 1e-5; n.p[i] = p + e; const a = n.grad(); n.p[i] = p - e; const b = n.grad(); n.p[i] = p; worst = Math.max(worst, Math.abs((a - b) / (2 * e) - g[i]) / (Math.abs(g[i]) + 1e-4)); }
console.log('gradiente, scarto relativo massimo', worst.toExponential(2));
let bad = 0;
for (const s of [7, 248, 279, 310, 341, 372]) {
  const m = new Net(s), t = Date.now(), log = [];
  for (let k = 1; k <= 4000; k++) { m.step(); if ([500, 1000, 2000, 4000].includes(k)) log.push(k + ': ' + (m.err() * 100).toFixed(2) + ' %'); }
  if (m.err() > 0.03) bad++; console.log('seme', s, log.join('  '), (Date.now() - t) + ' ms');
}
process.exit(worst < 1e-3 && !bad ? 0 : 1);
