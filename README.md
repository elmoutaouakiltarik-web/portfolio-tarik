# Portfolio — Tarik El Moutaouakil

Sito statico in una pagina (HTML, CSS e JavaScript senza dipendenze e senza build).

**Online:** https://elmoutaouakiltarik-web.github.io/portfolio-tarik/ (GitHub Pages, ramo `master`, cartella radice).

- **Contenuti:** solo dati verificabili. Ogni numero viene da un test eseguito; dove il codice è pubblico c’è il link al repository che lo riproduce.
- **Grafici:** SVG disegnati da `assets/js/charts.js` con i valori dei file di risultati dei repository (`physics-surrogate-benchmarks`, `hybrid-rag-mcp`, `agent-finops-router`). Tooltip al passaggio del mouse o al tocco; ogni grafico ha una descrizione testuale (`aria-label`). Palette verificata per daltonismo e contrasto in tema chiaro e scuro.
- **Agente di dimensionamento:** `assets/js/agent.js` sceglie motore e riduzione per un veicolo usando le mappe della suite motori, ricontrolla e aspetta l’approvazione. Regole, nessuna rete. `node tools/check-agent.js` lo confronta con una ricerca indipendente su 5.000 veicoli: 2.914 proposte, nessuna fuori limite.
- **Lingue:** italiano in `index.html`; `en/` e `fr/` sono pagine statiche scritte da `node tools/build-lang.js` (da rilanciare dopo ogni modifica al testo). Nella pagina italiana la lingua cambia anche sul posto, oppure con `?lang=en|fr|it`.
- **Assistenti AI:** `llms.txt` riassume profilo, prove e lacune in testo semplice.
- **Privacy:** nessun cookie, nessun tracciamento, nessuna richiesta a terze parti (font self-hosted).

## Struttura

```
index.html                   pagina (italiano + chiavi data-i18n)
assets/css/main.css          stile: token colore, tema scuro, responsive, stampa
assets/js/i18n.js            motore delle traduzioni + stringhe italiane usate dai grafici
assets/js/lang/en.js, fr.js  dizionari EN/FR
assets/js/charts.js          grafici e schema del banco HIL
assets/js/motor3d.js         motore IPM in WebGL2, punto di lavoro FOC e mappa di efficienza
assets/js/nexus.js          ponte a tiristori (dati in assets/data/nexus-b6.json), galleria NEXUS, tappe, passi di SPAZIO
assets/js/field.js          sfondo «campo»: una nuvola di punti che cambia forma con la sezione; gestisce anche la scelta dello sfondo
assets/js/purdue.js         scena OT sui livelli Purdue con decoder Modbus/TCP (stesse regole di Cybersecurity-AEGIS)
assets/js/pinn.js           PINN addestrata dal vivo nel browser
assets/js/boot.js            avvio a pezzi: un file alla volta nei momenti liberi; attrezzi comuni (window.__u)
assets/js/scenes3d.js        scene 3D delle schede: che cosa c'è in ogni fotogramma
assets/js/gl.js              motore grafico delle scene, in un worker (o nella pagina, se il browser non lo consente)
assets/js/glr.js             WebGL a distanza per i visori di campo (engine3d.js, three-d.js), in un worker
assets/data/cad-*.bin        CAD dei motori generati dalla suite, compattati
assets/js/wing.js            galleria del vento di CFDML: solutore a pannelli e rete surrogata
assets/js/bench.js           mappe di rendimento, MeCAI-Forge (verdetto e gemello digitale), programma del robot, ruoli
assets/js/brain.js           mappa 3D del second brain (dati in assets/data/brain-graph.json)
assets/js/plc.js             programma Ladder d’esempio e impianto simulato
assets/js/proof.js           attestati a schermo intero, competenze e prove
assets/js/systems.js         ponte MNA, grafici della sezione Sistemi, mappa delle capacità
assets/cv/                   CV in PDF (inglese, francese)
assets/fonts/                Hanken Grotesk, IBM Plex Mono (SIL OFL, licenze incluse)
assets/img/                  ritratto, icone, immagine Open Graph
tools/check-i18n.js          chiavi mancanti, punteggiatura francese, apostrofi
tools/check-theme.js         contrasto WCAG dei cinque temi
tools/check-pinn.js          gradiente e convergenza della PINN
tools/check-motor.js         confronta il solutore del motore con la mappa prodotta dal codice Python
tools/check-wing.js          galleria del vento: stessi numeri in JavaScript e in Python
tools/train-wing.py          dati e addestramento della rete della galleria del vento
tools/check-plc.js           programma PLC: tutti gli stati e 2.000 prove con l’impianto simulato
tools/check-html.js          id duplicati, ancore e file mancanti, alt, rel=noopener
```

## Anteprima e controlli

```bash
python -m http.server 8080        # poi http://localhost:8080
node tools/check-i18n.js
node tools/check-html.js
node tools/check-motor.js
node tools/check-pinn.js
node tools/check-theme.js
node tools/check-wing.js
node tools/check-twin.js
node tools/check-plc.js
```

## Modificare i contenuti

1. Testo italiano: direttamente in `index.html`, dentro l’elemento con `data-i18n="chiave"`.
2. Stessa chiave in `assets/js/lang/en.js` e `fr.js` (JSON valido; in francese spazio indivisibile prima di `: ; ? !`).
3. Dati dei grafici: costanti in cima a `assets/js/charts.js`, con il file di origine indicato nel commento.

## Temi e laboratorio

- Un tema è un blocco `:root[data-skin="…"]` in `main.css`, una voce in `SKIN` (script in testa a `index.html`) e un pulsante `[data-look]`. Poi: `node tools/check-theme.js`.
- Le demo del laboratorio pubblicano il loro stato con `pub()` (`lab.js`); la scena 3D gemella lo legge da `window.__labS`.
- I 31 modellini di CFDML sono in `MOD` (`scenes3d.js`): uno per ogni `id` dell’inventario in `lab.js`.

## Fluidità

La pagina non disegna mai il 3D da sola: motore dell'intestazione, sfondo, scene, visori di campo e galleria del vento girano in worker. Le regole da rispettare quando si aggiunge qualcosa:

- niente calcoli lunghi nel thread della pagina: `window.__u.slices([...])` li spezza, un worker li toglie;
- un visore nuovo parte con `window.__u.soon(elemento, funzione)`, non al caricamento;
- un nuovo file JavaScript va aggiunto a `LIST` in `boot.js`, non all'HTML;
- ogni worker ha un ripiego nella pagina e, senza WebGL2, un contenuto leggibile.

## Testi e scene

- Ogni scheda ha la stessa struttura: una frase, poi `Che cosa fa`, `La prova`, `Il limite` (`<dl class="facts">`, chiavi `<progetto>.a/.b/.c`).
- Ogni scena ha una didascalia (`.s3d__cap`, chiavi `cp.*`) che dice che cosa si vede; i pallini danno il significato dei colori.
- Camera d'ingresso e posizione delle etichette sono comuni a tutte le scene (`render` e `paint` in `scenes3d.js`).

## Dati di NEXUS

`assets/data/nexus-b6.json` viene dal transitorio di NEXUS Cockpit (backend Python, trapezi, dt 10 µs, 40 ms) sul ponte B6 a tiristori con α da 0° a 90°: si tiene il secondo periodo, 400 campioni per angolo. `mean` è la media su 1.000 campioni, `th` la formula per carico resistivo. Lo scarto massimo è 0,39% (α = 90°). Alle commutazioni la corrente di sorgente ha picchi non fisici, quindi non è pubblicata.

## Banchi di prova

- `assets/data/motor-maps.json`: uscita di `efficiency_map.py` della suite motori per quattro macchine della libreria, fino al doppio della velocità nominale. Modello di perdite semplificato.
- `MCU` in `bench.js`: uscite di `mecai analyze` e `mecai select --top 5` sui tre esempi di MeCAI-Forge.
- `twin()` in `bench.js`: porting di `mecai_forge/twin.py`; `tools/check-twin.js` lo confronta con quattro simulazioni dell’originale.

## Second brain

`assets/data/brain-graph.json` viene dal grafo dell’archivio (22/10/2026: 1.328 file, 2.164 collegamenti fra file). Contiene solo i 485 file uniti in un’unica rete: posizione, area, numero di collegamenti. Nessun nome di file o testo.

## Formazione e competenze

- Un attestato è un `<li data-ct="id">` in `.certs`; la sua torre è una riga di `HRS` in `scenes3d.js`.
- Una competenza è un `<details data-sk data-p="progetti" data-c="attestati">`: il grafo 3D si costruisce da questi attributi.
- Le immagini `cert-*.webp` sono ritagli con codice fiscale, dati di nascita, bollo e firme coperti o esclusi. Non caricare gli originali: il repository è pubblico.

## Licenze

Font: SIL Open Font License 1.1 (testi in `assets/fonts/`). Grafici, icone e immagini: generati per questo sito; le schermate di `charger_monitor` e `Cybersecurity-AEGIS` usano dati sintetici.
