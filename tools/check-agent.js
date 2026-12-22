#!/usr/bin/env node
/* Mette alla prova l'agente di dimensionamento (assets/js/agent.js) su veicoli estratti a caso.
 * L'arbitro qui sotto è scritto a parte: ragiona in newton, watt e rad/s, prova 2.000 rapporti per motore e non usa
 * le funzioni dell'agente, tranne targhe e mappe. Esce con 1 se una proposta supera un limite.
 *   node tools/check-agent.js [quanti] */
const fs = require('fs'), path = require('path');
const A = require('../assets/js/agent.js'), B = require('../assets/js/bench.js');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/data/motor-maps.json'), 'utf8')); for (const k in D) D[k].g = B.grid(D[k]);
let s = 20261222; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const U = (a, b) => a + rnd() * (b - a), MG = 0.1;
function peak(k, w) { const m = D[k], n = w * 60 / 2 / Math.PI, st = (m.n1 - m.n0) / (m.ns - 1); let a = Math.min(m.ns - 2, Math.max(0, Math.floor((n - m.n0) / st))); const u = Math.min(1, Math.max(0, (n - m.n0) / st - a)); return m.env[a] * (1 - u) + m.env[a + 1] * u; }
function fits(k, i, v) {
  const p = A.PLATE[k], st = i <= 6 ? 1 : i <= 30 ? 2 : 3, loss = Math.pow(0.97, st), N = v.m * 9.81, up = Math.atan(v.s / 100);
  const force = u => N * v.c + 0.6 * v.a * u * u, rated = 2 * Math.PI * p.n / 60, steady = w => Math.min(p.T, p.P / rated, p.P / w, peak(k, w)), w = u => u / v.r * i, tq = f => f * v.r / (i * loss);
  const vx = v.vx / 3.6, vw = v.vw / 3.6, v0 = Math.min(3, v.vx) / 3.6;
  return w(vx) * 60 / 2 / Math.PI <= p.nmax * (1 + 1e-9) && tq(Math.max(N * (Math.sin(up) + v.c * Math.cos(up)), N * v.c + v.f)) * (1 + MG) <= peak(k, w(v0)) * (1 + 1e-9) && tq(force(vw) + v.f) * (1 + MG) <= steady(w(vw)) * (1 + 1e-9) && tq(force(vx)) <= steady(w(vx)) * (1 + 1e-9);
}
const n = +process.argv[2] || 5000, R = Array.from({ length: 2000 }, (_, j) => 1.5 * Math.pow(80, j / 1999));
let ok = 0, bad = 0, no = 0, missed = 0, bigger = 0, same = 0;
for (let j = 0; j < n; j++) {
  const c = A.CASES[j % 3], v = { m: U(150, 6000), s: U(0, 35), vx: U(10, 180), vw: 0, f: rnd() < 0.5 ? 0 : U(0, 8000), r: c.r, c: c.c, a: c.a }; v.vw = U(5, Math.min(130, v.vx));
  const o = A.run(D, v, MG, B.at), first = A.ORDER.find(k => R.some(i => fits(k, i, v)));
  if (o.best) { ok++; if (!fits(o.best.k, o.best.i, v)) bad++; if (first === o.best.k) same++; else bigger++; } else { no++; if (first) missed++; }
}
console.log(JSON.stringify({ veicoli: n, proposte: ok, fuori_limite: bad, motore_minimo: same, motore_piu_grande: bigger, rinunce: no, rinunce_evitabili: missed }));
A.CASES.forEach((v, i) => { const o = A.run(D, v, MG, B.at); console.log('caso', i, o.best ? `${o.best.k} ${o.best.i.toFixed(1)}:1 ${o.best.eta.toFixed(1)}%` : 'nessuno, vicino ' + o.near.k + ' ' + o.near.gap.toFixed(2), 'scartati', o.redo, 'provati', o.tried); });
if (bad) process.exit(1); console.log('OK');
