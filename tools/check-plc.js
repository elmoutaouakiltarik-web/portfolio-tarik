#!/usr/bin/env node
/* Prova assets/js/plc.js su tutte le combinazioni di ingressi, memorie, tempo e conteggio, anche quelle irraggiungibili.
 *   node tools/check-plc.js */
const { scan, plant, fresh, PT, PV, TICK } = require('../assets/js/plc.js'); let n = 0; const bad = {};
const B = [false, true], no = (k, c) => { if (c) bad[k] = (bad[k] || 0) + 1; };
for (const start of B) for (const stop of B) for (const term of B) for (const b1 of B) for (const reset of B)
  for (const run of B) for (const y1 of B) for (let et = 0; et <= PT; et += TICK) for (let cv = 0; cv <= PV; cv++) {
    const s = { run, et, t1: et >= PT, y1, cv, c1: cv >= PV, cu: false, k1: false, h1: cv >= PV }, o = scan({ start, stop, term, b1, reset }, s, TICK); n++;
    no('arresto o termico aperti: tutto fermo nella stessa scansione', (!stop || !term) && (o.k1 || o.y1 || o.run));
    no('nastro e spintore mai insieme', o.k1 && o.y1);
    no('nessuna ripartenza senza marcia', o.run && !run && !start);
    no('a lotto completo non si muove niente', s.c1 && (o.k1 || o.y1));
    no('lo spintore aspetta il ritardo', o.y1 && et + TICK < PT);
    no('si conta solo un pezzo spinto che ha lasciato il sensore', o.cv > cv && !(y1 && !b1));
    no('conteggio fra 0 e ' + PV, o.cv < 0 || o.cv > PV || o.cv > cv + 1);
  }
/* impianto simulato: 2.000 prove con arresti, termici e marce premuti a caso. Pezzi contati = pezzi scaricati, e a lotto pieno il nastro è libero */
let seed = 7; const R = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; let lots = 0, stops = 0;
for (let q = 0; q < 2000; q++) {
  let s = fresh(), b1 = false, k = 0; const p = { box: -2.4, off: 0, id: 0 };
  for (; k < 6000 && !s.c1; k++) { const stop = R() > 0.004, term = R() > 0.002; if (!stop || !term) stops++; s = scan({ start: R() < 0.05, stop, term, b1, reset: false }, s, TICK); b1 = plant(p, s); }
  for (let j = 0; j < 40; j++) { s = scan({ start: false, stop: true, term: true, b1, reset: false }, s, TICK); b1 = plant(p, s); }
  if (s.c1) lots++; no('pezzi contati = pezzi scaricati', s.cv !== p.id); no('a lotto pieno il sensore è libero', s.c1 && b1);
}
console.log(JSON.stringify({ stati: n, regole: 7, prove: 2000, lotti: lots, interruzioni: stops, violazioni: bad })); if (Object.keys(bad).length) process.exit(1); console.log('OK');
