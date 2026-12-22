/* «Mettimi alla prova con il tuo annuncio»: legge un annuncio, ne ricava i requisiti e cerca la prova nella pagina.
   Niente rete e niente modello linguistico: regole scritte a mano (KB) che gira anche Node, vedi tools/match-eval.js.
   Stato: y = c'è una prova in pagina, p = solo in parte (la nota dice cosa manca), n = in pagina non c'è. */
(function (root) {
  'use strict';
  var NAMES = { rag: 'hybrid-rag-mcp', finops: 'agent-finops-router', psb: 'physics-surrogate-benchmarks', charger: 'charger_monitor', cfdml: 'CFDML Enterprise', aegis: 'Cybersecurity-AEGIS', nexus: 'NEXUS Cockpit',
    motorlab: 'Suite motori|Motor suite|Suite moteurs', mecai: 'MeCAI-Forge', vision: 'Controllo qualità biscotti|Biscuit quality control|Contrôle qualité biscuits', macelleria: 'Macelleria Pro', fashion: 'Fashion Social AI', spazio: 'SPAZIO',
    engine: 'Il solver, in 3D|The solver, in 3D|Le solveur, en 3D', raw: 'Raw Power', devforge: 'DevForge', education: 'Attestati|Certificates|Attestations', experience: 'Esperienza|Experience|Expérience', contact: 'Contatti|Contact|Contact' };
  /* id, stato, etichetta it|en|fr, espressione (testo minuscolo), prove, nota it|en|fr */
  var KB = [
    ['agents', 'y', 'Agenti AI|AI agents|Agents IA', 'agentic|agentique|(ai|llm|autonomous|intelligent) agents?|agent (systems?|workflows?|platforms?|development)|agenti (ai|llm|autonomi|intelligenti)|agents? (ia|llm|autonomes?|intelligents?)', 'devforge rag'],
    ['multi', 'y', 'Orchestrazione multi-agente|Multi-agent orchestration|Orchestration multi-agents', 'multi[- ]?agents?|multi[- ]?agente|(agent|llm) orchestration|orchestrazione|orchestration', 'devforge'],
    ['tools', 'y', 'Uso di strumenti|Tool use|Appel d’outils', 'function[- ]calling|tool[- ]?(use|usage|calling|execution|integration)s?|chiamate? a(gli)? strumenti|appels? d.outils?', 'rag fashion'],
    ['mcp', 'y', 'MCP', 'mcp|model context protocol', 'rag fashion'],
    ['rag', 'y', 'RAG', 'rag|graphrag|retrieval[- ]augmented( generation)?|hybrid search|ricerca ibrida|recherche hybride|bm25', 'rag'],
    ['vector', 'y', 'Ricerca vettoriale|Vector search|Recherche vectorielle', 'vector (db|dbs|databases?|stores?|search)|embeddings?|database vettorial[ei]|bases? (de données )?vectorielles?|lancedb', 'rag'],
    ['vecdb', 'p', 'Database vettoriali specifici|Specific vector databases|Bases vectorielles précises', 'pinecone|weaviate|qdrant|pgvector|chroma(db)?|milvus|faiss', 'rag', 'Uso LanceDB. Questi motori non li mostro in un progetto.|I use LanceDB. No project here uses these engines.|J’utilise LanceDB. Aucun projet ici n’emploie ces moteurs.'],
    ['evals', 'y', 'Valutazione dei modelli|Model evaluation|Évaluation des modèles', 'evals?|evaluations?|evaluat(e|ing)|valutazion[ei]|valutare|évaluations?|évaluer|benchmarks?|benchmarking', 'rag psb finops'],
    ['cost', 'y', 'Costi, latenza e routing|Cost, latency and routing|Coûts, latence et routage', '(model|llm) (routing|gateway)|cost[- ](optimi[sz]ation|control|efficien(t|cy))|latency|latenza|latence|costi (dei modelli|di inferenza)|token (cost|usage)|circuit breaker|fallback', 'finops'],
    ['guard', 'y', 'Controlli e approvazione umana|Guardrails and human approval|Garde-fous et validation humaine', 'guardrails?|human[- ]in[- ]the[- ]loop|garde-fous|approvazione umana|supervisione umana|quality gates?|supervision humaine', 'devforge finops'],
    ['local', 'y', 'Modelli locali|Local models|Modèles locaux', 'ollama|local (llms?|models?)|self-hosted (llms?|models?)|modelli (llm )?locali|modèles locaux|on-?prem(ise)?s?|llm locali', 'devforge nexus'],
    ['llm', 'y', 'LLM|LLMs|LLM', 'llms?|large language models?|genai|generative ai|gen ai|ai generativa|ia générative|openai|anthropic|claude|gemini|gpt(-?\\d)?', 'devforge finops'],
    ['prompt', 'p', 'Prompt engineering', 'prompt (engineering|design)|prompting|ingénierie de prompts?', 'devforge', 'Lo faccio in DevForge, ma qui non c’è una misura dedicata.|I do it in DevForge, but there is no dedicated measurement here.|Je le fais dans DevForge, mais aucune mesure dédiée ici.'],
    ['frame', 'n', 'Framework per agenti|Agent frameworks|Frameworks d’agents', 'lang(graph|chain)|crew ?ai|autogen|llama ?index|semantic kernel|google adk|openai agents sdk|haystack', 'devforge', 'Il motore di DevForge è scritto senza framework. Questi non li mostro.|DevForge’s engine is written without a framework. I show no work with these.|Le moteur de DevForge est écrit sans framework. Je ne montre rien avec ceux-ci.'],
    ['ft', 'n', 'Fine-tuning di LLM|LLM fine-tuning|Fine-tuning de LLM', 'fine[- ]?tun(ing|e|ed)|(q)?lora|rlhf|dpo', 'psb', 'Ho addestrato reti fisiche e di visione, non LLM.|I have trained physics and vision networks, not LLMs.|J’ai entraîné des réseaux physiques et de vision, pas des LLM.'],
    ['obs', 'p', 'Osservabilità|Observability|Observabilité', 'observability|osservabilità|observabilité|tracing|lang(smith|fuse)|arize|opentelemetry', 'finops', 'Il router registra costi, tentativi e guasti. Nessuno strumento dedicato.|The router logs costs, attempts and failures. No dedicated tool.|Le routeur consigne coûts, tentatives et pannes. Aucun outil dédié.'],
    ['py', 'y', 'Python', 'python|asyncio|pydantic', 'rag finops psb'],
    ['api', 'y', 'API e backend|APIs and backend|API et backend', 'fastapi|rest(ful)?( apis?)?|apis?|back-?end', 'cfdml macelleria'],
    ['front', 'y', 'React e TypeScript|React and TypeScript|React et TypeScript', 'react(\\.?js)?|typescript|front-?end|full[- ]?stack', 'macelleria spazio'],
    ['node', 'y', 'Node.js', 'node(\\.?js)?', 'devforge'],
    ['sql', 'y', 'SQL', 'sql|postgres(ql)?|sqlite|mysql|relational databases?|database relazional[ei]|bases? relationnelles?', 'fashion macelleria'],
    ['redis', 'y', 'Redis', 'redis', 'fashion'],
    ['test', 'y', 'Test automatici|Automated testing|Tests automatisés', 'unit tests?|(automated|integration|software) test(s|ing)|pytest|tdd|test (automatici|automatizzati|unitari)|tests? (automatisés|unitaires)|testing', 'macelleria rag'],
    ['ci', 'y', 'Git e integrazione continua|Git and continuous integration|Git et intégration continue', 'git(hub|lab)?( actions)?|ci ?/ ?cd|continuous integration|integrazione continua|intégration continue', 'rag finops'],
    ['docker', 'y', 'Docker', 'docker|containers?|containeri[sz]ation|container', 'aegis'],
    ['k8s', 'p', 'Kubernetes e calcolo su cluster|Kubernetes and cluster computing|Kubernetes et calcul sur cluster', 'kubernetes|k8s|slurm|hpc', 'cfdml', 'L’invio dei job è scritto, ma non l’ho ancora lanciato su un cluster vero.|Job submission is written, but not yet run on a real cluster.|L’envoi des calculs est écrit, mais pas encore lancé sur un vrai cluster.'],
    ['gpu', 'p', 'GPU e CUDA|GPU and CUDA|GPU et CUDA', 'gpus?|cuda|tensorrt', 'cfdml', 'Il codice prevede la GPU, i risultati in pagina sono su CPU.|The code supports GPUs; the results here were run on CPU.|Le code prévoit le GPU ; les résultats ici sont sur CPU.'],
    ['cloud', 'n', 'Servizi cloud|Cloud services|Services cloud', 'aws|amazon web services|bedrock|sagemaker|azure|gcp|google cloud|vertex ai|cloud (platforms?|ai platforms?|deployment)', '', 'I progetti in pagina girano in locale: nessuno è su questi servizi.|The projects here run locally: none is on these services.|Les projets ici tournent en local : aucun n’est sur ces services.'],
    ['iac', 'n', 'Terraform e Ansible|Terraform and Ansible|Terraform et Ansible', 'terraform|ansible|pulumi', '', 'Non li mostro in un progetto.|No project here shows them.|Aucun projet ici ne les montre.'],
    ['bigdata', 'n', 'Piattaforme dati|Data platforms|Plateformes de données', 'kafka|spark|databricks|snowflake|airflow|hadoop|bigquery', '', 'Non le mostro in un progetto.|No project here shows them.|Aucun projet ici ne les montre.'],
    ['mlops', 'p', 'MLOps', 'mlops|ml ops|mlflow|experiment tracking|model (deployment|monitoring)', 'cfdml', 'Tracciamento con MLflow, senza una messa in produzione su larga scala.|Tracking with MLflow, no large-scale production rollout.|Suivi avec MLflow, sans mise en production à grande échelle.'],
    ['torch', 'y', 'PyTorch', 'pytorch|torch', 'psb cfdml'],
    ['tf', 'y', 'TensorFlow', 'tensorflow|keras', 'vision'],
    ['ml', 'y', 'Machine learning', 'machine learning|deep learning|neural networks?|reti neurali|réseaux de neurones|apprendimento automatico|apprentissage (automatique|profond)|ml (models?|engineer(ing)?)', 'psb vision'],
    ['rl', 'y', 'Apprendimento per rinforzo|Reinforcement learning|Apprentissage par renforcement', 'reinforcement learning|apprendimento per rinforzo|apprentissage par renforcement|ppo', 'cfdml'],
    ['cv', 'y', 'Visione artificiale|Computer vision|Vision par ordinateur', 'computer vision|machine vision|visione artificiale|vision (par ordinateur|industrielle)|image (classification|recognition|processing)|defect detection|(visual|optical) inspection|difetti|opencv', 'vision'],
    ['edge', 'y', 'AI su dispositivo|Edge AI|IA embarquée sur appareil', 'edge ?ai|edge (computing|devices?|deployment|inference)|tflite|tensorflow lite|quanti[sz](ation|zazione)|quantization|tinyml|on-device', 'vision'],
    ['pinn', 'y', 'Physics-ML e surrogati|Physics-ML and surrogates|Physics-ML et substituts', 'pinns?|physics[- ](informed|ml|based (ml|machine learning))|scientific (ml|machine learning)|surrogate( models?| modell?ing)?|modelli surrogati|modèles? (de )?substituts?|neural operators?|operatori neurali|fno|deeponet', 'psb cfdml'],
    ['cfd', 'y', 'CFD', 'cfd|computational fluid dynamics|fluid dynamics|fluidodinamica|mécanique des fluides|openfoam', 'cfdml engine'],
    ['fea', 'p', 'Calcolo strutturale|Structural analysis|Calcul de structures', 'fea|fem|finite elements?|elementi finiti|éléments finis|ansys|abaqus|comsol', 'cfdml', 'CFDML contiene un solver strutturale mio. I programmi commerciali non li mostro.|CFDML includes my own structural solver. I show no commercial packages.|CFDML contient mon propre solveur de structures. Aucun logiciel commercial montré.'],
    ['sim', 'y', 'Simulazione e gemelli digitali|Simulation and digital twins|Simulation et jumeaux numériques', 'simulation|simulat(e|ions?|ors?|ing)|simulazion[ei]|simulatori?|digital twins?|gemell[oi] digital[ei]|jumeaux? numériques?', 'motorlab nexus'],
    ['physai', 'y', 'Physical AI|Physical AI|IA physique', 'physical ai|embodied ai|ia physique|ai fisica', 'cfdml vision motorlab'],
    ['isaac', 'n', 'Isaac, Omniverse, MuJoCo', 'isaac( sim| lab)?|omniverse|mujoco|gazebo', '', 'Non li mostro in un progetto.|No project here shows them.|Aucun projet ici ne les montre.'],
    ['cpp', 'y', 'C++', 'c\\+\\+(\\d\\d)?|cpp', 'charger'],
    ['c', 'y', 'C', 'c(?= ?/ ?c\\+\\+)|(embedded|ansi|linguaggio|langage|bare[- ]metal) c|c (firmware|language|programming|embedded|embarqué)|in c|en c', 'raw mecai'],
    ['rust', 'y', 'Rust', 'rust', 'nexus'],
    ['go', 'y', 'Go', 'golang|go(?= ?[,/)])|go(?= (or|and|e|o|et|ou) (rust|python|java|c\\+\\+))', 'aegis nexus'],
    ['julia', 'y', 'Julia', 'julia', 'nexus cfdml'],
    ['java', 'n', 'Java, C#, .NET', 'java|kotlin|spring boot|c#|\\.net|dotnet|php|ruby|scala|swift', '', 'Non sono linguaggi che mostro qui.|I show no work in these languages.|Je ne montre rien dans ces langages.'],
    ['ang', 'n', 'Angular e Vue|Angular and Vue|Angular et Vue', 'angular|vue(\\.?js)?|svelte', 'macelleria', 'Uso React.|I use React.|J’utilise React.'],
    ['gql', 'n', 'GraphQL', 'graphql', '', 'Le mie API sono REST.|My APIs are REST.|Mes API sont REST.'],
    ['emb', 'y', 'Sistemi embedded|Embedded systems|Systèmes embarqués', 'embedded( systems?| software)?|firmware|micrologiciel|stm32\\w*|microcontroll(er|ers|ore|ori)|microcontrôleurs?|cortex-m\\d?|mcus?|sistemi embedded|(systèmes?|logiciels?) embarqués?', 'raw mecai'],
    ['rtos', 'p', 'RTOS', 'rtos|freertos|zephyr|real-time operating systems?', 'mecai', 'MeCAI-Forge genera lo scheletro FreeRTOS. Non l’ho ancora provato su una scheda.|MeCAI-Forge generates the FreeRTOS skeleton. Not yet tried on a board.|MeCAI-Forge génère le squelette FreeRTOS. Pas encore essayé sur une carte.'],
    ['motor', 'y', 'Controllo motori|Motor control|Commande de moteurs', 'motor (control|drives?)|motion control|foc|field[- ]oriented control|(i)?pmsm|bldc|servo ?(drives?|motors?)|azionament[oi]( elettric[oi])?|controllo (dei )?motor[ei]|controllo vettoriale|commande (de )?moteurs?|commande vectorielle|electric drives?|electric motors?', 'raw motorlab'],
    ['pe', 'y', 'Elettronica di potenza|Power electronics|Électronique de puissance', 'power electronics|elettronica di potenza|électronique de puissance|inverters?|onduleurs?|(power|dc[-/]dc) converters?|convertitori|convertisseurs?|igbt|mosfets?|sic|gan', 'raw nexus'],
    ['plecs', 'y', 'PLECS e RT Box|PLECS and RT Box|PLECS et RT Box', 'plecs|rt box', 'raw'],
    ['hil', 'p', 'Hardware-in-the-loop', 'hil|hardware[- ]in[- ]the[- ]loop', 'raw', 'Banco su RT Box 3 con otto casi definiti. I risultati qui non ci sono ancora.|A bench on RT Box 3 with eight defined cases. Results are not here yet.|Un banc sur RT Box 3 avec huit cas définis. Les résultats n’y sont pas encore.'],
    ['matlab', 'n', 'MATLAB e Simulink|MATLAB and Simulink|MATLAB et Simulink', 'matlab|simulink|labview', 'raw', 'Uso PLECS e Python.|I use PLECS and Python.|J’utilise PLECS et Python.'],
    ['spice', 'y', 'Simulazione di circuiti|Circuit simulation|Simulation de circuits', '(lt|p|ng|h)?spice|circuit (simulation|design|analysis)|simulazione (di )?circuit[oi]|simulation de circuits', 'nexus'],
    ['pcb', 'n', 'Progetto di schede|Board design|Conception de cartes', 'pcbs?( design| layout)?|altium|kicad|eagle', '', 'In pagina non c’è una scheda progettata da me.|There is no board of my own design here.|Aucune carte de ma conception ici.'],
    ['plc', 'y', 'PLC|PLCs|Automates', 'plcs?|tia portal|siemens|omron|sysmac|ladder|structured text|iec 61131(-3)?|automates?( programmables?)?|step ?7|codesys', 'education'],
    ['scada', 'p', 'SCADA e HMI|SCADA and HMI|SCADA et IHM', 'scada|hmis?|ihm|wincc|supervisione impianti', 'education', 'HMI visto nei corsi. SCADA non ancora su un impianto mio.|HMI covered in courses. No SCADA plant of my own yet.|IHM vue en formation. Pas encore de SCADA sur une installation à moi.'],
    ['robot', 'y', 'Robotica|Robotics|Robotique', 'robots?|robotics?|robotica|robotique|kawasaki|cobots?|robotic(i|he)|robotizzat[eio]', 'education'],
    ['brands', 'n', 'Altre marche di robot|Other robot brands|Autres marques de robots', 'kuka|abb|fanuc|universal robots|yaskawa|stäubli|staubli', 'education', 'Ho programmato Kawasaki in linguaggio AS, non queste marche.|I have programmed Kawasaki in AS language, not these brands.|J’ai programmé Kawasaki en langage AS, pas ces marques.'],
    ['ros', 'p', 'ROS 2', 'ros ?2?', 'education', 'È fra le mie competenze, ma qui non c’è un progetto che lo usa.|It is among my skills, but no project here uses it.|Il figure dans mes compétences, mais aucun projet ici ne l’utilise.'],
    ['bus', 'y', 'Reti industriali|Industrial networks|Réseaux industriels', 'profinet|modbus|opc[- ]?ua|mqtt|field ?bus|bus di campo|bus de terrain|industrial (protocols?|networks?|communication)|(protocolli|reti) industriali|(protocoles|réseaux) industriels', 'aegis education'],
    ['can', 'y', 'CAN bus', 'can[- ]?bus|bus can|canopen|j1939', 'charger'],
    ['sec', 'y', 'Sicurezza OT e IT|OT and IT security|Sécurité OT et IT', '(ot|ics|it|industrial|network) (cyber)?security|cyber ?security|cybersicurezza|cybersécurité|sicurezza (informatica|ot|delle reti)|siem|intrusion detection|suricata|wazuh|mitre att&ck', 'aegis'],
    ['ev', 'y', 'Ricarica elettrica|EV charging|Recharge électrique', 'ocpp|ocpi|ev charg(ing|ers?)|charging stations?|colonnin[ae]|bornes? de recharge|ricarica (elettrica|dei veicoli)', 'charger'],
    ['pm', 'p', 'Manutenzione predittiva|Predictive maintenance|Maintenance prédictive', '(predictive|condition[- ]based) maintenance|manutenzione predittiva|maintenance prédictive|condition monitoring', 'education motorlab', 'L’ho studiata nel percorso EQF 6. Nessun progetto su dati di impianto.|Covered in my EQF 6 course. No project on plant data.|Étudiée dans mon parcours CEC 6. Aucun projet sur données d’usine.'],
    ['cad', 'y', 'CAD', 'cad|onshape|3d modell?ing|modellazione 3d|modélisation 3d', 'education motorlab'],
    ['cadx', 'n', 'Altri CAD|Other CAD packages|Autres CAO', 'solid ?works|autocad|catia|inventor|creo|eplan|nx cad', 'education', 'Uso Onshape e CAD generato dal codice.|I use Onshape and code-generated CAD.|J’utilise Onshape et la CAO générée par le code.'],
    ['data', 'y', 'Analisi dei dati|Data analysis|Analyse de données', 'pandas|numpy|data (analysis|analytics)|analisi (dei )?dati|analyse de données|excel', 'education fashion'],
    ['dash', 'y', 'Cruscotti|Dashboards|Tableaux de bord', 'streamlit|dashboards?|cruscotti?|tableaux? de bord|data visuali[sz]ation', 'cfdml fashion'],
    ['web3d', 'y', '3D nel browser|3D in the browser|3D dans le navigateur', 'webgl2?|three\\.?js|webgpu|(interactive )?3d (graphics|visuali[sz]ation)', 'engine spazio'],
    ['pwa', 'y', 'App offline|Offline apps|Applications hors ligne', 'pwas?|offline[- ]first|progressive web apps?|senza rete|hors ligne', 'macelleria'],
    ['linux', 'y', 'Linux', 'linux|unix|bash|wsl2?', 'cfdml aegis'],
    ['erp', 'n', 'SAP e Salesforce|SAP and Salesforce|SAP et Salesforce', 'sap|salesforce|dynamics 365', '', 'Non li mostro in un progetto.|No project here shows them.|Aucun projet ici ne les montre.'],
    ['en', 'y', 'Inglese C1|English C1|Anglais C1', 'english|inglese|anglais', 'contact'],
    ['it', 'y', 'Italiano madrelingua|Native Italian|Italien natif', 'italian|italiano|italien', 'contact'],
    ['fr', 'y', 'Francese B2|French B2|Français B2', 'french|francese|français', 'contact'],
    ['ar', 'y', 'Arabo madrelingua|Native Arabic|Arabe natif', 'arabic|arabo|arabe', 'contact'],
    ['de', 'n', 'Tedesco o spagnolo|German or Spanish|Allemand ou espagnol', 'german|tedesco|allemand|deutsch|spanish|spagnolo|espagnol', 'contact', 'Parlo italiano, arabo, inglese e francese.|I speak Italian, Arabic, English and French.|Je parle italien, arabe, anglais et français.'],
    ['remote', 'y', 'Da remoto o con trasferimento|Remote or with relocation|À distance ou avec mobilité', 'remote(ly)?|relocat(e|ion)|da remoto|smart working|trasferimento|trasferte?|télétravail|à distance|mobilité', 'contact'],
    ['degree', 'p', 'Titolo di studio|Degree|Diplôme', 'bachelor.?s?|master.?s? degree|(university |engineering |bsc|msc |computer science )degree|degree in|laurea( triennale| magistrale)?|laureat[oai]|ph\\.?d|m\\.?sc|b\\.?sc|bac ?\\+ ?\\d|diplôme d.ingénieur|école d.ingénieurs?', 'education', 'Ho una qualifica professionale di livello EQF 6. Non è una laurea.|I hold a vocational qualification at EQF level 6. It is not a university degree.|J’ai une qualification professionnelle de niveau CEC 6. Ce n’est pas un diplôme universitaire.'],
    ['years', 'p', 'Anni di esperienza|Years of experience|Années d’expérience', '\\d+ ?\\+?(?: ?[-–] ?\\d+)? ?\\+? ?(years?|yrs|anni|ans|années)( of| di| d.)?( experience| esperienza| expérience)?', 'experience', 'Gli anni non li conto io: le date sono nella sezione Esperienza.|I do not score years: the dates are in the Experience section.|Je ne note pas les années : les dates sont dans la section Expérience.']
  ];
  var L = 'a-z0-9à-öø-ÿ', RX = KB.map(function (k) { return new RegExp('(^|[^' + L + '])(' + k[3] + ')(?![' + L + '])', 'g'); });
  var NICE = /nice[- ]to[- ]have|preferred|\bplus\b|bonus|a plus|desirable|gradit[aoei]|preferenzial|costituisc|un atout|serait un plus|apprécié|souhaité/i;
  var MUST = /requir|must|responsib|what you.ll|you (have|will)|qualification|requisit|cosa farai|responsabilit|cerchiamo|profil|missions?|compétences|exigé/i;
  var OFFER = /^(what we offer|we offer|benefits|cosa offriamo|offriamo|nous offrons|avantages|perks)/i;
  var NOT = /\b(no|not|without|non|senza|pas de|sans|pas)\b[^,.;]{0,26}$/i, NOTAFTER = /^[^,.;]{0,18}\b(not (required|needed)|non (richiest[oa]|necessari[oa]|serve)|pas (nécessaire|requis))/i;
  var STOP = ' AI ML IT EU US USA UK HR UE RAL CCNL CV PDF OK KPI KPIS CEO CTO B2B SAAS R&D II III IV IA ET SRL SPA GMBH ANNI TEAM DC AC DC/DC ';

  function parse(text) {
    var out = {}, order = [], used = [], nice = false, off = false;
    String(text || '').slice(0, 20000).split(/\n+|(?<=[.;!?])\s+(?=[A-ZÀ-Ý•-])/).forEach(function (line) {
      var raw = line.trim(); if (!raw) return; var low = raw.toLowerCase().replace(/[’`]/g, '’'), head = raw.length < 64 && /:$/.test(raw);
      if (head || raw.length < 34) { if (OFFER.test(raw)) { off = true; } else if (NICE.test(raw)) { nice = true; off = false; } else if (MUST.test(raw)) { nice = false; off = false; } }
      if (off) return;
      var opt = nice || NICE.test(raw);
      KB.forEach(function (k, i) {
        var m, r = RX[i]; r.lastIndex = 0;
        while ((m = r.exec(low))) {
          var a = m.index + m[1].length, b = a + m[2].length; if (r.lastIndex === m.index) r.lastIndex++; else r.lastIndex = b;
          if (NOT.test(low.slice(0, a)) || NOTAFTER.test(low.slice(b))) { used.push(raw.slice(a, b).toLowerCase()); continue; }
          used.push(raw.slice(a, b).toLowerCase());
          if (!out[k[0]]) { out[k[0]] = { id: k[0], st: k[1], k: i, opt: opt, hit: raw.slice(a, b), line: raw }; order.push(k[0]); }
          else { if (!opt) out[k[0]].opt = false; var h = raw.slice(a, b); if ((', ' + out[k[0]].hit.toLowerCase() + ',').indexOf(' ' + h.toLowerCase() + ',') < 0 && out[k[0]].hit.length < 48) out[k[0]].hit += ', ' + h; }
        }
      });
    });
    var all = ' ' + used.join(' ') + ' ', unk = [];
    (String(text || '').match(/\b[A-Za-z]*[A-Z][a-z]*[A-Z0-9][\w+#.]*\b|\b[A-Z]{3,}\d*\b/g) || []).forEach(function (w) { w = w.replace(/\.$/, ''); if (STOP.indexOf(' ' + w.toUpperCase() + ' ') < 0 && all.indexOf(w.toLowerCase()) < 0 && unk.indexOf(w) < 0 && w.length < 22) unk.push(w); });
    return { items: order.map(function (id) { return out[id]; }), unknown: unk.slice(0, 6) };
  }
  var api = { KB: KB, NAMES: NAMES, parse: parse };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  /* ---------- pagina ---------- */
  var doc = root.document;
  function T(k) { return root.I18N.t(k); }
  function li() { return { it: 0, en: 1, fr: 2 }[root.I18N.lang()] || 0; }
  function pick(s) { var a = String(s || '').split('|'); return a[Math.min(li(), a.length - 1)]; }
  function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function fill(s, o) { return s.replace(/\{(\w+)\}/g, function (_, k) { return o[k]; }); }
  function start() {
    var ui = doc.querySelector('#match .mt'); if (!ui) return;
    var ta = ui.querySelector('textarea'), out = ui.querySelector('.mt__out'), sum = ui.querySelector('.mt__sum'), log = ui.querySelector('.mt__log'), ask = ui.querySelector('.mt__ask'), mail = ui.querySelector('.mt__mail'), copy = ui.querySelector('.mt__copy'), eg = [].slice.call(ui.querySelectorAll('[data-eg]')), cur = 0, last = null, timer = 0;
    var calm = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function say(items) { return ['y', 'p', 'n'].map(function (s) { return items.filter(function (x) { return x.st === s; }); }); }
    function row(x) {
      var k = KB[x.k], r = el('li', 'mt__i mt__i--' + x.st), h = el('p', 'mt__h'); h.appendChild(el('span', 'mt__mk')); h.appendChild(el('b', '', pick(k[2]))); if (x.opt) h.appendChild(el('small', '', T('js.mt_opt'))); r.appendChild(h);
      var q = el('p', 'mt__q', [['«', '»'], ['“', '”'], ['« ', ' »']][li()].join(x.hit)); q.title = x.line; r.appendChild(q); if (k[5]) r.appendChild(el('p', 'mt__n', pick(k[5])));
      if (k[4] && x.st !== 'n') { var p = el('p', 'mt__p'); k[4].split(' ').forEach(function (id) { var a = el('a', '', pick(NAMES[id])); a.href = '#' + id; p.appendChild(a); }); r.appendChild(p); }
      return r;
    }
    function text(res) { var g = say(res.items), L1 = [T('js.mt_y'), T('js.mt_p'), T('js.mt_n')], base = root.location.href.split(/[?#]/)[0]; return [sum.textContent, ''].concat(g.map(function (l, i) { return l.length ? L1[i] + '\n' + l.map(function (x) { var k = KB[x.k]; return '- ' + pick(k[2]) + (k[5] ? ': ' + pick(k[5]) : '') + (x.st === 'y' ? ' → ' + base + '#' + k[4].split(' ')[0] : ''); }).join('\n') + '\n' : ''; })).join('\n').trim(); }
    function run() {
      clearTimeout(timer); var t0 = performance.now(), res = parse(ta.value), ms = performance.now() - t0, g = say(res.items), n = res.items.length; last = res;
      out.textContent = ''; ask.hidden = true; mail.parentNode.hidden = !n;
      var steps = [fill(T('js.mt_s1'), { n: (ta.value.match(/\S+/g) || []).length }), fill(T('js.mt_s2'), { n: n, u: res.unknown.length }), fill(T('js.mt_s3'), { n: g[0].length + g[1].length }), fill(T('js.mt_s4'), { n: g[1].length + g[2].length, ms: root.I18N.fmt(Math.max(ms, 0.1), 1) })];
      log.textContent = ''; steps.forEach(function (s) { log.appendChild(el('li', '', s)); });
      sum.textContent = n ? fill(T(n === 1 ? 'js.mt_sum1' : 'js.mt_sum'), { n: n, l: g.map(function (l, i) { return l.length ? l.length + ' ' + [T('js.mt_y'), T('js.mt_p'), T('js.mt_n')][i].toLowerCase() : ''; }).filter(Boolean).join(', ') }) : T(ta.value.trim() ? 'js.mt_none' : 'js.mt_empty');
      [T('js.mt_y'), T('js.mt_p'), T('js.mt_n')].forEach(function (ti, i) { if (!g[i].length) return; var s = el('section', 'mt__g'); s.appendChild(el('h3', '', ti + ' (' + g[i].length + ')')); var u = el('ul'); g[i].forEach(function (x) { u.appendChild(row(x)); }); s.appendChild(u); out.appendChild(s); });
      if (res.unknown.length) { ask.hidden = false; ask.textContent = fill(T('js.mt_unk'), { w: res.unknown.join(', ') }); }
      mail.href = 'mailto:elmoutaouakiltarik@gmail.com?subject=' + encodeURIComponent(T('js.mt_subj')) + '&body=' + encodeURIComponent(text(res).slice(0, 1700));
      (root.__labS = root.__labS || {}).match = { g: g.map(function (l) { return l.map(function (x) { return pick(KB[x.k][2]); }); }), id: (root.__matchN = (root.__matchN || 0) + 1) }; doc.dispatchEvent(new CustomEvent('lab3d', { detail: 'match' }));
      if (!calm) { ui.classList.remove('is-run'); void ui.offsetWidth; ui.classList.add('is-run'); }
    }
    function sample(i) { cur = i; ta.value = [T('js.mt_ad0'), T('js.mt_ad1'), T('js.mt_ad2')][i]; eg.forEach(function (b, j) { b.setAttribute('aria-pressed', String(j === i)); }); run(); }
    eg.forEach(function (b, i) { b.addEventListener('click', function () { sample(i); }); });
    ta.addEventListener('input', function () { cur = -1; eg.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); }); clearTimeout(timer); timer = setTimeout(run, 500); });
    ui.querySelector('.mt__go').addEventListener('click', run);
    ui.querySelector('.mt__clear').addEventListener('click', function () { ta.value = ''; cur = -1; eg.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); }); run(); ta.focus(); });
    copy.addEventListener('click', function () { var ok = function () { copy.textContent = T('js.mt_copied'); setTimeout(function () { copy.textContent = T('js.mt_copy'); }, 1800); }; try { root.navigator.clipboard.writeText(text(last)).then(ok, function () {}); } catch (e) { /* senza permesso resta l’email */ } });
    doc.addEventListener('langchange', function () { if (cur >= 0) sample(cur); else run(); });
    if (doc.documentElement.lang) sample(0);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
