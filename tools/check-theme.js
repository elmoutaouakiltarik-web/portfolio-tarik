#!/usr/bin/env node
/* Contrasto dei temi (WCAG 2.x), letto da assets/css/main.css.
 *   node tools/check-theme.js
 * Testo (ink, ink-2, muted, accent) ≥ 4,5:1 e serie dei grafici ≥ 3:1, su --bg e su --surface. */
const css = require('fs').readFileSync(require('path').join(__dirname, '../assets/css/main.css'), 'utf8');
const block = (sel) => { const i = css.indexOf(sel + ' {'); if (i < 0) throw new Error('manca ' + sel); const o = {}; for (const m of css.slice(i, css.indexOf('}', i)).matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)) o[m[1]] = m[2]; return o; };
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const base = block(':root'), T = { carta: base, notte: block(':root[data-theme="dark"]'), alluminio: block(':root[data-skin="alu"]'), progetto: block(':root[data-skin="blueprint"]'), circuito: block(':root[data-skin="pcb"]') };
let bad = 0;
for (const [n, t] of Object.entries(T)) {
  let low = [99, ''], lowS = [99, ''];
  for (const bg of ['bg', 'surface']) {
    for (const k of ['ink', 'ink-2', 'muted', 'accent']) { const c = cr(t[k], t[bg]); if (c < low[0]) low = [c, k + ' su ' + bg]; if (c < 4.5) { bad++; console.log(`ERRORE ${n}: ${k} su ${bg} ${c.toFixed(2)}`); } }
    for (const k of ['s1', 's2', 's3', 'g1', 'g2', 'g3', 'g4']) { const c = cr(t[k], t[bg]); if (c < lowS[0]) lowS = [c, k + ' su ' + bg]; if (c < 3) { bad++; console.log(`ERRORE ${n}: ${k} su ${bg} ${c.toFixed(2)}`); } }
  }
  console.log(`${n}: testo minimo ${low[0].toFixed(2)} (${low[1]}) · serie minima ${lowS[0].toFixed(2)} (${lowS[1]})`);
}
if (bad) process.exit(1);
console.log('OK');
