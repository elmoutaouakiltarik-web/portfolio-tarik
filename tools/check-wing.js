#!/usr/bin/env node
/* La galleria del vento nel browser deve dare gli stessi numeri del calcolo in Python (tools/train-wing.py).
 *   node tools/check-wing.js */
const fs = require('fs'), path = require('path'), r = (p) => path.join(__dirname, '..', p);
const w = require(r('assets/js/wing.js')), T = JSON.parse(fs.readFileSync(r('tools/wing-test.json'), 'utf8'));
const b = fs.readFileSync(r('assets/data/wing-net.bin')); const W = w.load(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
let e = [0, 0, 0, 0, 0];
T.p.forEach((q, i) => { const o = w.solve(...q), n = w.net(...q); [o.cl - T.cl[i], o.cm - T.cm[i], o.cpmin - T.cpmin[i], Math.max(...n.map((v, k) => Math.abs(v - T.net[i][k]))), n[0] - o.cl].forEach((v, k) => { e[k] = Math.max(e[k], Math.abs(v)); }); });
/* lontano dal profilo la velocità deve tornare quella del vento; vicino alla superficie deve seguire il Cp */
const o = w.solve(0.02, 0.4, 0.12, 5), far = w.vel(o, -400, 300); let c = 0;
for (let i = 12; i < 88; i += 5) { const x = o.xc[i] - o.s[i] * 0.0002, y = o.yc[i] + o.c[i] * 0.0002, v = w.vel(o, x, y); c = Math.max(c, Math.abs(Math.hypot(...v) - Math.sqrt(1 - o.cp[i]))); }
const ok = e[0] < 1e-9 && e[1] < 1e-9 && e[2] < 1e-9 && e[3] < 2e-5 && e[4] < 0.015 && Math.abs(Math.hypot(...far) - 1) < 0.002 && c < 0.01;
console.log(`pesi ${W.n} · solutore JS-Python ${e[0].toExponential(1)} · rete JS-Python ${e[3].toExponential(1)} · rete-solutore ${e[4].toFixed(4)} · |V| lontano ${Math.hypot(...far).toFixed(4)} · scarto velocità in superficie ${c.toFixed(3)}`);
console.log(ok ? 'OK' : 'ERRORE'); process.exit(ok ? 0 : 1);
