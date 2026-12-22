#!/usr/bin/env node
/* Misura le regole di assets/js/match.js su annunci etichettati a mano.
 *   node tools/match-eval.js            annunci di prova (tools/match-holdout.json), scritti dopo aver chiuso le regole
 *   node tools/match-eval.js dev        annunci usati per scrivere le regole
 * Trovati = requisiti giusti sul totale di quelli etichettati; precisione = giusti sul totale di quelli segnalati. */
const fs = require('fs'), path = require('path');
const { parse, KB } = require('../assets/js/match.js');
const file = path.join(__dirname, process.argv[2] === 'dev' ? 'match-dev.json' : 'match-holdout.json');
const ids = new Set(KB.map(k => k[0]));
let tp = 0, fp = 0, fn = 0, clean = 0; const ads = JSON.parse(fs.readFileSync(file, 'utf8')).ads;
ads.forEach((ad, i) => {
  const got = new Set(parse(ad.text).items.map(x => x.id)), want = new Set(ad.ids);
  for (const x of want) if (!ids.has(x)) throw new Error('etichetta sconosciuta: ' + x);
  const miss = [...want].filter(x => !got.has(x)), extra = [...got].filter(x => !want.has(x));
  tp += want.size - miss.length; fn += miss.length; fp += extra.length; if (!miss.length && !extra.length) clean++;
  console.log(`${i + 1} ${ad.lang}  ${want.size - miss.length}/${want.size}` + (miss.length ? '  persi: ' + miss : '') + (extra.length ? '  di troppo: ' + extra : ''));
});
console.log(JSON.stringify({ annunci: ads.length, senza_errori: clean, etichette: tp + fn, trovati: tp, di_troppo: fp, richiamo: +(tp / (tp + fn)).toFixed(3), precisione: +(tp / (tp + fp)).toFixed(3) }));
