/* Lingua del sito. L’italiano è nel markup (chiavi data-i18n); qui ci sono il motore e le
   stringhe italiane usate da charts.js. Inglese e francese stanno in lang/ e si caricano solo
   quando servono. Dopo ogni modifica: node tools/check-i18n.js */
var DICT = window.__DICT = {
 "it": {
  "js.h_saf": "Sicurezza",
  "js.lab_heat_aria": "Soluzione u(x): profilo iniziale, soluzione esatta al tempo scelto e campioni",
  "js.br_all": "485 file uniti da 2.133 collegamenti. Gli altri 843 file dell’archivio non sono ancora in questa rete.",
  "js.br_sel": "{n} file, {a} collegamenti al loro interno e {b} verso le altre aree.",
  "js.pl_off": "Impianto fermo. Premi Marcia.",
  "js.pl_run": "Il nastro porta il pezzo verso il sensore.",
  "js.pl_wait": "Pezzo al sensore: nastro fermo, il ritardo conta.",
  "js.pl_push": "Lo spintore scarica il pezzo.",
  "js.pl_full": "Lotto completo: cinque pezzi. Azzera il conteggio, poi premi Marcia.",
  "js.pl_term": "Termico scattato: tutto fermo. Ripristinalo, poi premi Marcia.",
 "js.mt_housing": "carcassa",
 "js.mt_stator": "statore, 48 cave",
 "js.mt_coils": "avvolgimento",
 "js.mt_rotor": "rotore",
 "js.mt_magnets": "magneti",
 "js.mt_shaft": "albero",
 "js.ag_esae": "Trazione 30 kW",
 "js.ag_trac": "Trazione 50 kW",
 "js.ag_moto": "Moto 90 kW",
 "js.ag_axle": "Assale 150 kW",
 "js.ag_pct": "%",
 "js.ag_l_speed": "troppi giri alla velocità massima",
 "js.ag_l_start": "coppia di spunto insufficiente",
 "js.ag_l_work": "coppia continua insufficiente",
 "js.ag_l_top": "potenza insufficiente alla velocità massima",
 "js.ag_s1": "Alla ruota servono {a} Nm allo spunto, {b} kW al lavoro e {c} kW alla velocità massima.",
 "js.ag_s2n": "{m}: {n} rapporti provati, nessuno regge. Motivo più frequente: {w}.",
 "js.ag_s2o": "{m}: {n} rapporti provati, uno solo dentro i limiti. Lo tengo.",
 "js.ag_s2y": "{m}: {n} rapporti provati, {y} dentro i limiti. Tengo quello che rende di più.",
 "js.ag_s3": "Conti rifatti con le potenze al posto delle coppie: tutti i limiti tornano.",
 "js.ag_s3r": "Conti rifatti con le potenze: {r} proposte scartate, questa torna.",
 "js.ag_s4": "Proposta pronta. Aspetto una persona.",
 "js.ag_s5": "Nessun motore della suite regge. Mi fermo invece di proporre qualcosa che non funziona.",
 "js.ag_h": "{m}, riduzione {i}:1",
 "js.ag_of": "{p} del limite",
 "js.ag_min": "richiesto {p}",
 "js.ag_k1": "Rendimento al lavoro",
 "js.ag_k2": "Coppia allo spunto",
 "js.ag_k3": "Punto di lavoro",
 "js.ag_k4": "Alla velocità massima",
 "js.ag_k5": "Margine di coppia",
 "js.ag_none": "Nessuna proposta",
 "js.ag_n1": "La combinazione più vicina",
 "js.ag_n2": "Che cosa la ferma",
 "js.ag_n3": "Oltre il limite del",
 "js.ag_wait": "In attesa di approvazione",
 "js.ag_yes": "Approvata da te",
 "js.ag_stop": "Fermo: nessuna soluzione nei limiti",
 "js.ag_copy": "Copia il rapporto",
 "js.ag_copied": "Copiato",
 "js.ag_ax": "rapporto di riduzione",
  "js.exact": "Esatta",
  "js.diff": "Differenza",
  "js.err": "Errore L2 relativo",
  "js.grid": "Griglia",
  "js.points": "punti",
  "js.trained": "risoluzione di addestramento",
  "js.wasted": "tentativi sprecati",
  "js.cost": "Costo",
  "js.hybrid": "Ibrida (RRF)",
  "js.vector": "Solo vettori",
  "js.bm25": "Solo BM25",
  "js.hil_tool": "Toolchain Python",
  "js.hil_tool2": "simulazione → codice → deploy",
  "js.hil_mcu2": "firmware FOC in C",
  "js.hil_rt2": "modello PLECS in tempo reale",
  "js.hil_rt3": "inverter + IPMSM 30 kW (50 kW picco)",
  "js.hil_pwm": "PWM 100 kHz",
  "js.hil_meas": "misure",
  "js.hil_flash": "carica il firmware",
  "js.hil_cases": "8 casi di test HIL · bus 96 V",
  "js.play": "Avvia",
  "js.pause": "Pausa",
  "js.view_top": "Vista dall’alto",
  "js.view_tilt": "Vista inclinata",
  "js.lab_nocrypto": "Questa demo richiede WebCrypto (HTTPS e un browser recente).",
  "js.lab_hc_kwh": "kWh",
  "js.lab_hc_prev": "prec.",
  "js.lab_hc_hash": "hash",
  "js.lab_hc_s_ok": "valida",
  "js.lab_hc_s_hash": "hash non valido",
  "js.lab_hc_s_link": "legame rotto",
  "js.lab_hc_reset": "Ripristina",
  "js.lab_hc_fix1": "Riscrivi l’hash della riga alterata",
  "js.lab_hc_fixall": "Riscrivi la catena da lì",
  "js.lab_hc_anchor": "Ancora esterna (simulata)",
  "js.lab_hc_sum_ok": "Catena integra.",
  "js.lab_hc_sum_bad": "Prima riga alterata: #",
  "js.lab_hc_anc_ok": "Ancora: la testa coincide.",
  "js.lab_hc_anc_bad": "Ancora: la testa non coincide, riscrittura rilevata.",
  "js.lab_rrf_k": "k",
  "js.lab_rrf_vec": "Vettori",
  "js.lab_rrf_bm": "BM25",
  "js.lab_rrf_res": "Classifica fusa",
  "js.lab_heat_t": "tempo t",
  "js.lab_heat_nu": "viscosità ν",
  "js.lab_heat_n": "campioni",
  "js.lab_heat_init": "t = 0",
  "js.lab_heat_now": "soluzione esatta",
  "js.lab_heat_modes": "Ampiezza residua di ogni modo",
  "js.lab_heat_mode": "modo",
  "js.lab_fin_n": "richieste al mese",
  "js.lab_fin_save": "risparmio",
  "js.lab_fin_att": "tentativi ogni 1.000 richieste",
  "js.lab_fin_wasted": "sprecati",
  "js.lab_aud_all": "Tutti",
  "js.lab_aud_real": "Reali",
  "js.lab_aud_part": "Con limite",
  "js.lab_aud_real1": "Reale",
  "js.lab_aud_part1": "Parziale",
  "js.lab_aud_limit": "Limite",
  "js.lab_aud_nolim": "Senza limite",
  "js.lab_aud_fams": "Tutte le famiglie",
  "js.lab_aud_q": "Cerca un modulo o un metodo",
  "js.lab_aud_n": "moduli",
  "js.lab_aud_none": "Nessun modulo corrisponde alla ricerca.",
  "js.fx_g_iface": "Interfacce e cambio di fase",
  "js.fx_g_meso": "Mesoscala: lattice Boltzmann",
  "js.fx_g_free": "Senza griglia",
  "js.fx_g_turb": "Turbolenza e macchine rotanti",
  "js.fx_real": "nuclei reali",
  "js.fx_lim": "con limite dichiarato",
  "js.fx_val": "Verifica nel modulo",
  "js.fx_more": "Leggi il limite",
  "js.fx_nolim": "Nessun limite segnalato dall'audit",
  "js.fx_cavity": "cavità",
  "js.fn_cav": "Cavitazione",
  "js.fn_turbo": "Turbomacchine (MRF)",
  "js.fam_fluid": "Fluidi e multifase",
  "js.fam_part": "Particelle e granulari",
  "js.fam_react": "Reazioni, trasporto, energia",
  "js.fam_coup": "Campi accoppiati e acustica",
  "js.fam_env": "Ambiente e reti",
  "js.fam_opt": "Strutture e ottimizzazione",
  "js.m_multiphase": "VOF 2D con tensione superficiale CSF, avvezione compressiva e proiezione SOR",
  "js.m_multiphase_3d": "VOF 3D a due fasi su griglia MAC, proiezione con CG precondizionato e tensione superficiale CSF bilanciata",
  "js.m_level_set_2d": "Level set 2D con avvezione MUSCL, reinizializzazione di Sussman-Smereka-Osher e perimetro per formula di coarea",
  "js.m_cavitation": "Cavitazione 1D conservativa con trasferimento di massa Schnerr-Sauer e flusso di Rusanov con pressione locale",
  "js.m_lbm": "Lattice Boltzmann D2Q9 e D3Q19 con collisione BGK o MRT, forzante di Guo, ingressi e uscite di non-equilibrio e forze per scambio di quantità di moto",
  "js.m_lbm_d3q19": "Lattice Boltzmann D3Q19 BGK con coperchio mobile di Zou-He",
  "js.m_sph": "SPH debolmente comprimibile, kernel Wendland C2 e lista a celle",
  "js.m_dns_3d": "DNS pseudo-spettrale 3D, RK4, dealiasing 2/3, Taylor-Green",
  "js.m_des_hybrid": "Detached Eddy Simulation con Spalart-Allmaras e schermatura DDES/IDDES",
  "js.m_turbomachinery": "Turbomacchine con sistema di riferimento multiplo, Coriolis e coppia",
  "js.m_lagrangian_particles": "Particelle lagrangiane a una via con resistenza di Schiller-Naumann",
  "js.m_dem_granular": "Elementi discreti Hertz-Mindlin con liste di Verlet",
  "js.m_nbody_barnes_hut": "N corpi O(N log N) con albero di Barnes-Hut e leap-frog",
  "js.m_population_balance": "Bilancio di popolazione 0-D con QMOM (Golub-Welsch) e metodo dei pivot fissi che conserva numero e volume",
  "js.m_combustion": "Combustione EDM con NOx di Zeldovich e precursore di fuliggine",
  "js.m_reactive_transport": "Trasporto reattivo 1D con cinetica di Arrhenius",
  "js.m_phase_field_solidification": "Solidificazione dendritica anisotropa, modello di Kobayashi 1993",
  "js.m_poisson_nernst_planck": "Elettrocinetica 1D di Poisson-Nernst-Planck",
  "js.m_battery_p2d": "Batteria Li-ion a particella singola con diffusione sferica conservativa nel solido e cinetica di Butler-Volmer",
  "js.m_radiation_dom": "Irraggiamento a ordinate discrete S-N con sweep upwind",
  "js.m_gaussian_plume": "Dispersione atmosferica a pennacchio gaussiano con coefficienti di Briggs",
  "js.m_fsi": "FSI partizionata: fluido incomprimibile su griglia MAC, trave di Hermite con Newmark, accoppiamento con rilassamento di Aitken",
  "js.m_mhd_2d": "Magnetoidrodinamica resistiva 2D su griglia sfalsata con forza di Lorentz",
  "js.m_acoustics": "Aeroacustica con analogia di Lighthill e Ffowcs Williams-Hawkings",
  "js.m_acoustic_helmholtz": "Acustica 2D in frequenza (Helmholtz) e modi di una stanza",
  "js.m_city_wind": "Vento urbano 3D LES/RANS da GeoJSON, con voxelizzazione e profilo log-law",
  "js.m_pipe_network": "Reti di tubazioni con il metodo di Hardy Cross",
  "js.m_adjoint": "Ottimizzazione di forma con aggiunto continuo e L-BFGS-B",
  "js.m_topology_opt": "Ottimizzazione topologica SIMP 2D/3D con filtro di densità",
  "js.m_fea": "Elementi finiti 2D in tensione piana Q4 con carico termico",
  "js.m_postprocess": "Post-processing: linee di corrente RK4, Cp, sforzo di taglio, strato limite, Nusselt",
  "js.l_multiphase_3d": "Primo ordine in tempo e convezione upwind (diffusiva); nessuna ricostruzione PLIC, interfaccia diffusa su 2-3 celle; correnti parassite della tensione superficiale: livello studio di concetto, non sostituisce OpenFOAM o Basilisk.",
  "js.l_level_set_2d": "Scatola periodica; la massa non è conservata in senso stretto, a differenza del VOF.",
  "js.l_cavitation": "1D, senza viscosità, senza termine di dinamica di bolla né effetti termici; serve un nucleo di vapore iniziale.",
  "js.l_population_balance": "0-D, ben miscelato: i tassi dei kernel li fornisce l’utente; per momenti non realizzabili riduce il numero di nodi.",
  "js.l_lbm": "Con il 20% di bloccaggio Cd a Re 20 esce 4,2 e St a Re 100 esce 0,237 (circa 0,165 in dominio libero); la cavità si scosta dai dati di Ghia di 0,016 al massimo (valore adimensionale).",
  "js.l_fsi": "Trave lineare (valida fino a circa il 20% della lunghezza) su una piastra immersa penalizzata alla Brinkman, senza mesh mobile; solo carico per salto di pressione, 2D laminare, upwind del primo ordine.",
  "js.l_battery_p2d": "Non è un vero P2D: mancano i profili di concentrazione e potenziale dell’elettrolita nello spessore, la distribuzione nell’elettrodo poroso e l’accoppiamento termico.",
  "js.e_flow": "flusso",
  "js.e_cyl": "cilindro",
  "js.e_lid": "parete mobile",
  "js.e_fix": "incastro",
  "js.e_load": "carico",
  "js.e_m_psi": "Corrente ψ",
  "js.e_m_speed": "Velocità",
  "js.e_m_vort": "Vorticità ω",
  "js.bg_pause": "Ferma",
  "js.bg_play": "Riprendi",
  "js.nx_bal": "Bilancia il ponte",
  "js.nx_reset": "Valori di riferimento",
  "js.nx_diff": "Tensione fra N2 e N3",
  "js.nx_isrc": "Corrente del generatore",
  "js.nx_mat": "Sistema MNA: G · x = b (conduttanze in mS)",
  "js.nx_nodes": "nodi",
  "js.nx_times": "volte più veloce",
  "js.vi_epoch": "epoca",
  "js.s_fused": "risultato fuso",
  "js.s_query": "domanda",
  "js.s_open": "guasto, circuito aperto",
  "js.s_tamper": "manomesso",
  "js.s_lead": "capo squadra",
  "js.s_gate": "controllo qualità",
  "js.s_ai": "AI sul chip",
  "js.s_v0": "integro",
  "js.s_v1": "forma sbagliata",
  "js.s_v2": "colore sbagliato",
  "js.s_v3": "corpo estraneo",
  "js.s_fefo": "scade prima, esce prima",
  "js.s_days": "gg",
  "js.s_trend": "in crescita",
  "js.s_meas": "misure",
  "js.pn_step": "Passi",
  "js.pn_err": "Errore rispetto alla soluzione esatta",
  "js.pn_go": "Avvia l’addestramento",
  "js.pn_again": "Addestra di nuovo",
  "js.dr_n": "letture",
  "js.dr_exact": "interi",
  "js.dr_double": "double",
  "js.dr_diff": "scarto",
  "js.dr_none": "nessuno scarto",
  "js.dr_hidden": "sotto l’unità",
  "js.sp_step": "passo",
  "js.sp_x": "ms per query",
  "js.pu_read": "Lettura FC3",
  "js.pu_reg": "Scrittura registro FC6",
  "js.pu_coil": "Scrittura bobina FC5",
  "js.pu_multi": "Scrittura multipla FC16",
  "js.pu_bytes": "Byte del frame",
  "js.pu_send": "Invia",
  "js.pu_bad": "Non è un frame Modbus/TCP valido: servono almeno 8 byte, identificatore di protocollo 0 e lunghezza coerente.",
  "js.pu_fn": "Funzione",
  "js.pu_unit": "Unità",
  "js.pu_addr": "Indirizzo",
  "js.pu_val": "Valore",
  "js.pu_qty": "Quantità",
  "js.pu_okv": "Nessun allarme: non è tra le operazioni che modificano il processo.",
  "js.pu_crit": "Critico: operazione di scrittura o a rischio osservata verso il PLC.",
  "js.pu_mitre": "MITRE ATT&CK for ICS",
  "js.pu_resp": "Playbook PB-OT-002: avviso e ticket. Nessun comando inviato all’impianto: decide una persona.",
  "js.pu_l5": "L5 · Impresa",
  "js.pu_l4": "L4 · Sito",
  "js.pu_l3": "L3 · Supervisione",
  "js.pu_l2": "L2 · Controllo d’area",
  "js.pu_l1": "L1 · Controllo di base",
  "js.pu_l0": "L0 · Processo",
  "js.pu_tap": "sonda passiva",
  "js.pu_motor": "motore",
  "js.s_anchor": "ancora esterna",
  "js.aud_prev": "Precedente",
  "js.aud_next": "Successivo",
  "js.aud_all": "Vedi tutti",
  "js.bg_field": "Sfondo: migliaia di punti che ridisegnano, sezione per sezione, campo magnetico, circuiti, reti neurali e vortici",
  "js.bg_flow": "Sfondo: fluido Lattice Boltzmann D2Q9 calcolato dal vivo sulla tua GPU, Re ≈ 100. Muovi il mouse per mescolarlo",
  "js.b6_nx": "NEXUS",
  "js.b6_th": "Teoria",
  "js.b6_er": "Differenza",
  "js.b6_ax": "Tensione media in uscita, V (linea: teoria; punti: NEXUS)",
  "js.s_int": "contatore intero",
  "js.sz_hit": "Si toccano",
  "js.sz_fit": "Ci sta",
  "js.hc_hit": "Manometti una sessione",
  "js.eg_w": "Una sonda nella scia",
  "js.eg_wp": "Vorticità ω·D/U in un punto tre diametri dietro il cilindro. Ogni onda è una coppia di vortici che passa. In orizzontale il tempo t·U/D.",
  "js.eg_c": "Il confronto con il 1982",
  "js.eg_cp": "Velocità u lungo la mezzeria verticale. La linea è il mio solver, i punti sono la tabella di Ghia, il riferimento classico. Lontano dalle pareti lo scarto massimo è 0,006.",
  "js.eg_t": "Pieno o vuoto, quasi niente in mezzo",
  "js.w_sol": "Cl del solver",
  "js.w_net": "Cl della rete",
  "js.w_err": "Differenza",
  "js.w_fast": "Rete più veloce",
  "js.w_ax": "Portanza Cl e angolo (linea: rete; punti: solver)",
  "js.h_ial": "Automazione",
  "js.h_robb": "Robot, base",
  "js.h_plc": "PLC",
  "js.h_data": "Dati",
  "js.h_cad": "CAD",
  "js.h_i40": "Industria 4.0",
  "js.h_ener": "Energia",
  "js.h_robr": "Robot, avanzato",
  "js.h_eqf6": "Qualifica EQF 6",
  "js.h_caio": "AI in azienda",
  "js.h_on1": "Onshape CAD",
  "js.h_on2": "Onshape rilasci",
  "js.m_rpm": "giri/min",
  "js.m_eta": "Rendimento",
  "js.m_pow": "Potenza",
  "js.m_loss": "Calore perso",
  "js.m_best": "Punto migliore",
  "js.m_ax": "velocità",
  "js.m_ay": "coppia",
  "js.f_ok": "Approvato",
  "js.f_no": "Bocciato",
  "js.f_okt": "{m}: il controllo del motore occupa il {c}% del processore e l’AI risponde in {a} ms, con {p} disponibili.",
  "js.f_not": "{m}: l’AI impiegherebbe {a} ms ma ne ha solo {p}. Disturberebbe il controllo del motore.",
  "js.f_out": "troppo lento",
  "js.t_state": "Esito",
  "js.t_ok": "Stabile",
  "js.t_no": "Instabile",
  "js.t_slow": "Oscilla ancora",
  "js.t_peak": "Sovraelongazione",
  "js.t_set": "Assestamento",
  "js.t_load": "carico",
  "js.t_ax": "Velocità in giri/min",
  "js.eg_tp": "Quante celle hanno una certa densità. Le barre ai due estremi dicono che il pezzo si può costruire: il materiale c’è o non c’è."
 }
};

(function () {
  'use strict';
  var LANGS = ['it', 'en', 'fr'];
  var STORE = 'portfolio-lang';
  var root = document.documentElement;
  var current = 'it';
  var PAGE = root.getAttribute('data-page-lang'); /* en/ e fr/: pagine già tradotte da tools/build-lang.js */
  var originals = null;

  function t(key) {
    var d = DICT[current] || {};
    if (Object.prototype.hasOwnProperty.call(d, key)) return d[key];
    return DICT.it[key] !== undefined ? DICT.it[key] : key;
  }

  function fmt(n, digits) {
    var loc = current === 'en' ? 'en-GB' : current === 'fr' ? 'fr-FR' : 'it-IT';
    return Number(n).toLocaleString(loc, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  function parseSpec(el) {
    var out = {};
    el.getAttribute('data-i18n-attr').split(';').forEach(function (pair) {
      var p = pair.split(':');
      if (p.length === 2) out[p[0].trim()] = p[1].trim();
    });
    return out;
  }

  function snapshot() {
    originals = { text: [], attr: [] };
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      originals.text.push({ el: el, key: el.getAttribute('data-i18n'), val: el.innerHTML });
    });
    document.querySelectorAll('[data-i18n-attr]').forEach(function (el) {
      var spec = parseSpec(el);
      Object.keys(spec).forEach(function (attr) {
        originals.attr.push({ el: el, attr: attr, key: spec[attr], val: el.getAttribute(attr) });
      });
    });
  }

  function apply(lang) {
    current = lang;
    var d = lang === 'it' ? null : DICT[lang];
    originals.text.forEach(function (r) {
      r.el.innerHTML = d && d[r.key] !== undefined ? d[r.key] : r.val;
    });
    originals.attr.forEach(function (r) {
      r.el.setAttribute(r.attr, d && d[r.key] !== undefined ? d[r.key] : r.val);
    });
    root.lang = lang;
    document.querySelectorAll('[data-lang]').forEach(function (b) {
      if (b.getAttribute('data-lang') === lang) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    try { localStorage.setItem(STORE, lang); } catch (e) { /* senza storage la scelta vale solo per questa visita */ }
    document.dispatchEvent(new CustomEvent('langchange', { detail: { lang: lang } }));
  }

  function load(lang) {
    if (lang === 'it' || DICT[lang]) { apply(lang); return; }
    var s = document.createElement('script');
    s.src = (window.ROOT || '') + 'assets/js/lang/' + lang + '.js?v=20270106a';
    s.onload = function () { apply(DICT[lang] ? lang : 'it'); };
    s.onerror = function () { apply('it'); };
    document.head.appendChild(s);
  }

  function initial() {
    if (LANGS.indexOf(PAGE) !== -1) return PAGE;
    var q = new URLSearchParams(location.search).get('lang');
    if (LANGS.indexOf(q) !== -1) return q;
    try {
      var saved = localStorage.getItem(STORE);
      if (LANGS.indexOf(saved) !== -1) return saved;
    } catch (e) { /* ignora */ }
    var nav = (navigator.language || 'it').slice(0, 2).toLowerCase();
    if (nav === 'it') return 'it';
    return nav === 'fr' ? 'fr' : 'en';
  }

  window.I18N = { t: t, fmt: fmt, lang: function () { return current; } };

  function start() {
    snapshot();
    document.querySelectorAll('[data-lang]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        /* nella radice c'è l'originale italiano: si cambia sul posto. In en/ e fr/ si segue il link. */
        if (PAGE || e.ctrlKey || e.metaKey || e.shiftKey) { try { localStorage.setItem(STORE, b.getAttribute('data-lang')); } catch (err) { /* ignora */ } return; }
        e.preventDefault(); var l = b.getAttribute('data-lang'); load(l);
        try { history.replaceState(null, '', '?lang=' + l + location.hash); } catch (err) { /* ignora */ }
      });
    });
    load(initial());
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
