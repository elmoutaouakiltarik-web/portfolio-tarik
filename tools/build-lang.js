#!/usr/bin/env node
/* Scrive en/index.html e fr/index.html da index.html e dai dizionari, così anche chi non esegue JavaScript
 * (motori di ricerca, anteprime, assistenti) legge la pagina nella sua lingua. Senza dipendenze.
 *   node tools/build-lang.js           scrive
 *   node tools/build-lang.js --check   esce con 1 se le pagine non sono aggiornate */
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..'), src = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const URL0 = 'https://elmoutaouakiltarik-web.github.io/portfolio-tarik/', NAME = 'Tarik El Moutaouakil — ';
const META = {
  en: { title: 'Agentic AI Engineer for Industry and Physical AI', og: null, locale: 'en_GB' },
  fr: { title: 'Ingénieur IA agentique, industrie et IA physique', og: 'Je relie l’IA aux vraies machines : agents, réseaux de neurones pour la physique et commande de moteurs, avec des démos 3D en direct. Les résultats viennent d’essais que j’ai exécutés, chacun avec sa limite.', locale: 'fr_FR' }
};
const dict = l => { const t = fs.readFileSync(path.join(root, 'assets/js/lang', l + '.js'), 'utf8'), w = {}; new Function('window', 'DICT', t)(w, w.__DICT = {}); return w.__DICT[l]; };
const esc = v => v.replace(/&(?!#?\w+;)/g, '&amp;').replace(/"/g, '&quot;');
function build(l) {
  const D = dict(l); let out = '', i = 0; const re = /<([a-z][a-z0-9]*)\b((?:[^>"]|"[^"]*")*)>/g; let m;
  while ((m = re.exec(src))) {
    let [tag, name, attrs] = m; const at = attrs.match(/\sdata-i18n-attr="([^"]*)"/), tx = attrs.match(/\sdata-i18n="([^"]*)"/);
    if (!at && !tx) continue;
    if (at) for (const p of at[1].split(';')) { const [a, k] = p.split(':').map(x => x.trim()); if (D[k] === undefined) continue; const r = new RegExp('(\\s' + a + '=")[^"]*"'); tag = r.test(tag) ? tag.replace(r, (_, q) => q + esc(D[k]) + '"') : tag.replace(/>$/, ` ${a}="${esc(D[k])}">`); }
    out += src.slice(i, m.index) + tag; i = m.index + m[0].length;
    if (tx && D[tx[1]] !== undefined) { /* salta fino alla chiusura dello stesso elemento */
      const c = new RegExp('<(/?)' + name + '\\b[^>]*>', 'g'); c.lastIndex = i; let depth = 1, e; while (depth && (e = c.exec(src))) depth += e[1] ? -1 : 1;
      if (!e) throw new Error('chiusura mancante per ' + tx[1]); out += D[tx[1]]; i = e.index; re.lastIndex = i;
    } else re.lastIndex = i;
  }
  out += src.slice(i);
  const M = META[l], sub = (a, b) => { if (!out.includes(a)) throw new Error('non trovato: ' + a); out = out.split(a).join(b); };
  sub('<html lang="it">', `<!-- generata da tools/build-lang.js: modificare index.html e assets/js/lang/${l}.js -->\n<html lang="${l}" data-page-lang="${l}">`);
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${NAME}${M.title}</title>`).replace(/(<meta property="og:title" content=")[^"]*/, `$1${NAME}${M.title}`);
  if (M.og) out = out.replace(/(<meta property="og:description" content=")[^"]*/, `$1${M.og}`);
  sub(`<link rel="canonical" href="${URL0}">`, `<link rel="canonical" href="${URL0}${l}/">`);
  sub(`<meta property="og:url" content="${URL0}">`, `<meta property="og:url" content="${URL0}${l}/">\n<meta property="og:locale" content="${M.locale}">`);
  out = out.replace(/(["\s,])assets\//g, (a, q, off) => /https?:[^"\s]*$/.test(out.slice(Math.max(0, off - 90), off)) ? a : q + '../assets/');
  sub('href="site.webmanifest"', 'href="../site.webmanifest"'); sub('href="llms.txt"', 'href="../llms.txt"');
  sub('href="./?lang=it" data-lang="it" hreflang="it" lang="it" title="Italiano" aria-current="true"', 'href="../?lang=it" data-lang="it" hreflang="it" lang="it" title="Italiano"');
  sub('href="en/" data-lang="en"', 'href="../en/" data-lang="en"' + (l === 'en' ? ' aria-current="true"' : '')); sub('href="fr/" data-lang="fr"', 'href="../fr/" data-lang="fr"' + (l === 'fr' ? ' aria-current="true"' : ''));
  sub('<script src="../assets/js/i18n.js', `<script>window.ROOT = '../';</script>\n<script src="../assets/js/i18n.js`);
  return out;
}
let bad = 0;
for (const l of ['en', 'fr']) {
  const f = path.join(root, l, 'index.html'), html = build(l);
  if (process.argv.includes('--check')) { if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== html) { bad++; console.log(`ERRORE ${l}/index.html non aggiornata: node tools/build-lang.js`); } }
  else { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); }
}
console.log(bad ? '' : 'OK'); process.exit(bad ? 1 : 0);
