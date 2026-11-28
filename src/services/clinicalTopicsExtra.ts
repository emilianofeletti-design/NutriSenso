import type { KnowledgeContext } from './nutritionKnowledgeBase';

function hasWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(text);
}

/**
 * Extended clinical safety, drug-food interactions, GI/metabolic topics,
 * and evidence-based Italian nutrition myth-busters (CREA / SINU / ESH / ESC / SID).
 */
export function matchClinicalTopicsExtra(
  ctx: KnowledgeContext,
): { reply: string; allergenAlert: string } | null {
  const { q, hasDiabetes, hasHypertension, hasCholesterol: hasHighCholesterol, hasLactoseIntolerance, hasCeliac, hasNutAllergy } = ctx;

  // =========================================================================
  // A. HIGH-PRIORITY DRUG-FOOD INTERACTIONS & CLINICAL SAFETY
  // =========================================================================

  // A1. Statins + Grapefruit (CYP3A4 interaction)
  if (q.includes('statin') || q.includes('pompelm')) {
    return {
      reply: [
        'Attenzione: interazione farmacologica ben documentata tra pompelmo e alcune statine!',
        '• Il succo e il frutto di pompelmo (e l’arancia amara / bergamotto in alte dosi) inibiscono un enzima intestinale (CYP3A4), facendo aumentare troppo la concentrazione nel sangue di alcune statine (in particolare simvastatina, atorvastatina e lovastatina), con maggiore rischio di dolori muscolari ed effetti collaterali.',
        '• Cosa fare: se assumi statine (o alcuni farmaci per la pressione come calcio-antagonisti), evita pompelmo e succo di pompelmo oppure chiedi esplicitamente al medico/farmacista se la tua specifica molecola è sicura.',
        '• Agrumi sicuri al posto del pompelmo: arance dolci, mandarini, clementine e limoni NON hanno questa interazione!',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // A2. Warfarin / Coumadin / Sintrom & Vitamin K (Anticoagulants)
  if (
    q.includes('coumadin') ||
    q.includes('warfarin') ||
    q.includes('sintrom') ||
    q.includes('anticoagulant') ||
    q.includes('vitamina k')
  ) {
    return {
      reply: [
        'Indicazione clinica fondamentale se assumi anticoagulanti anti-vitamina K (Coumadin / warfarin / Sintrom):',
        '• NON devi eliminare del tutto le verdure verdi! Il segreto è la COSTANZA quotidiana: il farmaco viene calibrato sull’INR in base alla tua dieta abituale.',
        '• Evita piuttosto gli sbalzi improvvisi (es. passare da zero verdure a grandi porzioni di spinaci, cavoli, verza, broccoli, cime di rapa, prezzemolo o lattuga scura tutti in un giorno, oppure eliminarli di colpo).',
        '• Fai attenzione anche ad alcol, integratori erboristici (es. iperico, ginkgo, grandi dosi di aglio/zenzero/curcuma in capsule) e mirtillo rosso concentrato: parlane sempre con il centro TAO o il medico.',
        '• Nota: i nuovi anticoagulanti orali (DOAC: apixaban, rivaroxaban, edoxaban, dabigatran) non richiedono restrizioni sulla vitamina K — verifica con il tuo medico quale terapia segui.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // A3. Hypothyroidism / Thyroid & Levothyroxine (Eutirox / Tirosint)
  if (q.includes('tiroid') || q.includes('ipotiroid') || q.includes('ipertiroid') || q.includes('eutirox') || q.includes('levotiroxin')) {
    return {
      reply: [
        'Indicazioni pratiche basate sulle evidenze endocrinologiche per tiroide e ipotiroidismo:',
        '• Se assumi levotiroxina (es. Eutirox): prendila a stomaco vuoto con acqua naturale e attendi almeno 30–60 minuti prima di colazione e caffè (caffè, latte/calcio, integratori di ferro e fibra/soia riducono l’assorbimento del farmaco se presi troppo vicini).',
        '• Sfatiamo un mito: broccoli, cavolfiori, cavoli e verza COTTI in porzioni normali NON danneggiano la tiroide in chi ha un normale apporto di iodio — non serve eliminarli!',
        '• Soia e tiroide: in quantità alimentari normali (es. tofu o bevanda di soia) è sicura, purché tenuta lontana almeno 3–4 ore dalla compressa di levotiroxina.',
        '• Iodio e selenio: usa poco sale ma IODATO (come raccomandato dal Ministero della Salute) e inserisci pesce 2–3 volte a settimana; evita integratori di alghe (kelp/fucus) ad alto iodio senza parere dell’endocrinologo.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // A4. Kidney Stones (Oxalates / Uric stones) — MUST run before osteoporosis ('ossa')!
  if (q.includes('calcoli') || q.includes('ossalato') || q.includes('ossalati')) {
    return {
      reply: [
        'Indicazioni alimentari chiave per prevenire i calcoli renali (soprattutto di ossalato di calcio):',
        '1. Idratazione prima di tutto: bere abbondante acqua (2–2,5 litri al giorno, distribuiti anche la sera, salvo diversa prescrizione medica) è la misura più efficace in assoluto.',
        '2. NON togliere il calcio alimentare! È un errore comune: il calcio assunto nei pasti (yogurt, latte, acqua calcica) si lega agli ossalati nell’intestino e ne impedisce l’assorbimento renale. Riduci invece il SALE (il sodio aumenta il calcio nelle urine!).',
        '3. Modera gli alimenti molto ricchi di ossalati: spinaci, bietole, rabarbaro, cacao amaro in eccesso, tè nero molto carico e grandi quantità di frutta secca — se li consumi, abbinali a una piccola fonte di calcio nello stesso pasto.',
        '4. Alleati utili: succo di limone/arancia nell’acqua (i citrati contrastano la formazione dei calcoli) e proteine animali moderate.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // A5. Diverticulosis / Diverticulitis — MUST run before generic seeds!
  if (q.includes('diverticol')) {
    return {
      reply: [
        'Sui diverticoli del colon le linee guida gastroenterologiche distinguono bene due fasi:',
        '• Diverticolosi (fase tranquilla, senza infiammazione): servono FIBRE graduali (verdure, legumi passati/decorticati, frutta, cereali integrali) e molta acqua (1,5–2 L) per mantenere feci morbide e prevenire la stitichezza.',
        '• Mito sfatato su semi e pomodori: gli studi più recenti dimostrano che semi, pomodori e frutta secca NON causano diverticolite; vanno solo masticati bene (se ti danno fastidio individuale, puoi passare i pomodori o usare semi macinati).',
        '• Diverticolite acuta (dolore addominale forte, febbre): in fase infiammatoria acuta serve invece temporaneamente una dieta povera di fibre/scorie sotto guida diretta del medico.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // A6. Diarrhea / Acute Colitis / Gastroenteritis — MUST run before daily summary ('oggi')!
  if (q.includes('diarrea') || q.includes('colite') || q.includes('gastroenterit') || q.includes('dissenteri')) {
    return {
      reply: [
        'In caso di diarrea o colite acuta, l’obiettivo numero uno è reidratarsi e far riposare l’intestino:',
        '• Reidratazione: acqua a piccoli sorsi, brodo vegetale leggero filtrato, tè leggero senza zucchero o soluzioni reidratanti orali (specie negli anziani).',
        '• Cibi leggeri e astringenti: riso bianco ben cotto con un filo d’olio EVO a crudo, patate lesse, carote lesse, petto di pollo/pesce magro al vapore, mela cotta o grattugiata, banana non troppo matura, pane tostato semplice.',
        '• Cosa sospendere finché non passa: latte e latticini freschi, caffè, alcol, fritti, spezie piccanti, dolci, bevande gassate e grandi quantità di verdure crude o legumi.',
        '\nContatta il medico se la diarrea dura più di 48 ore, se c’è febbre alta, sangue nelle feci o segni di disidratazione.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // A7. Irritable Bowel Syndrome (IBS / Colon irritabile)
  if (q.includes('colon irritabile') || hasWord(q, 'ibs') || q.includes('intestino irritabile') || q.includes('pancia gonfia')) {
    return {
      reply: [
        'Per il colon irritabile (IBS) e la pancia gonfia l’approccio più efficace è pratico e graduale (linee guida gastroenterologiche):',
        '• Abitudini base: pasti regolari, masticazione lenta (riduce l’aria ingerita), evitare bibite gassate, gomme da masticare e dolcificanti polioli (sorbitolo, xilitolo, mannitolo — spesso nei prodotti "senza zucchero"!).',
        '• Cibi spesso più tollerati: riso, avena, patate, zucchine, carote, finocchi, pomodori, banane poco mature, kiwi, agrumi, pesce, uova, carni magre, formaggi stagionati e yogurt senza lattosio.',
        '• Cibi da testare con calma (ricchi di FODMAP): cipolla, aglio, cavoli, legumi con buccia, mele/pere, grandi quantità di grano e latte con lattosio.',
        '• Se i sintomi persistono, un protocollo FODMAP breve va sempre fatto con un dietista/nutrizionista per non eliminare cibi inutilmente.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // A8. Muscle Cramps / Potassium & Magnesium
  if (q.includes('crampi') || (q.includes('potassio') && q.includes('magnesio'))) {
    return {
      reply: [
        'I crampi muscolari notturni o dopo sforzo dipendono spesso da idratazione, affaticamento muscolare, circolazione o carenze di elettroliti:',
        '• Prima verifica l’idratazione: bevi regolarmente acqua durante tutto il giorno (non solo quando hai sete).',
        '• Fonti alimentari di potassio e magnesio (CREA): verdure a foglia verde, zucchine, patate, legumi, banane, kiwi, albicocche, avena, cereali integrali, semi di zucca' +
          (hasNutAllergy ? '.' : ' e una piccola manciata di mandorle/noci non salate.'),
        '• Stretching dolce dei polpacci prima di dormire aiuta molto nei crampi notturni.',
        '\nNota clinica: se assumi diuretici, farmaci per la pressione/cuore o hai problemi renali, non prendere integratori di potassio o magnesio di tua iniziativa — chiedi prima al medico.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // A9. Cystitis Prevention
  if (q.includes('cistit')) {
    return {
      reply: [
        'Supporto alimentare utile per prevenire la cistite ricorrente (in caso di bruciore acuto serve sempre la valutazione del medico):',
        '• Idratazione abbondante: bere 1,5–2 litri di acqua al giorno favorisce lo svuotamento regolare della vescica.',
        '• Regolarità intestinale: combattere la stitichezza con verdure, frutta e cereali integrali riduce la proliferazione batterica.',
        '• Cosa limitare nei periodi sensibili: zuccheri semplici in eccesso, alcolici, caffè molto forte e cibi molto piccanti (possono irritare la mucosa vescicale).',
        '• Mirtillo rosso americano (cranberry) o D-mannosio possono essere utili come supporto preventivo — confrontati col medico o farmacista (attenzione al cranberry concentrato se assumi Coumadin/warfarin!).',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // A10. Migraine / Headache dietary triggers
  if (q.includes('emicrani') || q.includes('mal di testa') || q.includes('cefale')) {
    return {
      reply: [
        'Per chi soffre di emicrania o cefalea frequente, l’alimentazione aiuta soprattutto con la REGOLARITÀ:',
        '• I due fattori scatenanti più comuni non sono singoli cibi, ma il DIGIUNO prolungato (cali glicemici) e la DISIDRATAZIONE: fai pasti regolari e bevi bene tutto il giorno.',
        '• Trigger individuali da osservare (non serve eliminarli tutti preventivamente, ma nota nel diario se scatenano attacchi): alcol (specie vino rosso), formaggi molto stagionati, salumi con nitriti, eccessi o brusca sospensione di caffeina, glutammato in piatti pronti.',
        '• Alimenti ricchi di magnesio e omega-3 (verdure verdi, semi, pesce azzurro, cereali integrali) sono buoni alleati di base.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // A11. Nickel Allergy / Systemic Nickel Allergy Syndrome (SNAS)
  if (q.includes('nichel') || q.includes('nickel') || hasWord(q, 'snas')) {
    return {
      reply: [
        'Per l’allergia al nichel alimentare (SNAS — Sindrome da Allergia Sistemica al Nichel) serve un approccio mirato e senza rinunce inutili:',
        '• Alimenti naturalmente più ricchi di nichel (da moderare o ruotare secondo la soglia individuale): cacao e cioccolato, frutta secca e semi oleosi, legumi (lenticchie, ceci, fagioli, soia), avena, grano saraceno e farine molto integrali, spinaci, pomodori, asparagi, funghi, tè nero/verde e cibi in scatola metallica.',
        '• Alimenti in genere ben tollerati (basso contenuto di nichel): riso bianco/basmati, patate sbucciate, zucchine, finocchi, cetrioli, carote, lattuga, mele, pere, agrumi, pesce fresco, carni magre, uova, latte/yogurt/formaggi freschi e olio extravergine d’oliva.',
        '• Accortezze pratiche in cucina: evita lattine e barattoli metallici (preferisci vetro o fresco), fai scorrere l’acqua del rubinetto qualche secondo prima di usarla per cucinare e prediligi pentole in vetro, ceramica o smaltate (evitando cibi acidi cotti a lungo in acciaio di bassa qualità).',
        '\nConsiglio clinico: evita diete fai-da-te troppo restrittive (possono causare carenze di fibre e micronutrienti) — concorda con allergologo e dietista una rotazione personalizzata sulla tua reale tolleranza.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // =========================================================================
  // B. LAB VALUES, CARDIOMETABOLIC EDUCATION & BLOOD PRESSURE PATTERNS
  // =========================================================================

  // B1. HbA1c (Emoglobina glicata)
  if (q.includes('glicata') || q.includes('hba1c') || q.includes('emoglobina')) {
    return {
      reply: [
        'L’emoglobina glicata (HbA1c) misura la media della glicemia degli ultimi 2–3 mesi:',
        '• Valori di riferimento orientativi (SID / AMD / ADA):',
        '  – Normale: sotto 5,7% (< 39 mmol/mol)',
        '  – Prediabete: 5,7% – 6,4% (39–47 mmol/mol)',
        '  – Diabete: ≥ 6,5% (≥ 48 mmol/mol)',
        '• Per chi ha già il diabete: l’obiettivo classico è spesso sotto 7,0% (< 53 mmol/mol), ma il target esatto viene personalizzato dal diabetologo in base a età e terapia (negli anziani fragili può essere leggermente più morbido per evitare ipoglicemie).',
        '• Come migliorarla con lo stile di vita: verdure prima dei carboidrati, cereali integrali/legumi, riduzione zuccheri/bevande dolci e 15–20 minuti di camminata dopo i pasti.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // B2. HDL vs LDL Cholesterol explanation
  if (q.includes('hdl') || q.includes('ldl') || (q.includes('colesterol') && (q.includes('buono') || q.includes('cattivo') || q.includes('differenz')))) {
    return {
      reply: [
        'Differenza semplice tra colesterolo LDL e HDL (linee guida cardiologiche ESC/EAS):',
        '• LDL ("cattivo"): trasporta il colesterolo verso le arterie; se troppo alto favorisce le placche. Più è basso meglio è (il target dipende dal rischio cardiovascolare individuale definito dal medico: < 116 mg/dL basso rischio, < 100 moderato, < 70 o < 55 alto/molto alto).',
        '• HDL ("buono"): agisce come "spazzino", rimuovendo il colesterolo in eccesso verso il fegato. Desiderabile > 40 mg/dL negli uomini e > 50 mg/dL nelle donne.',
        '• Come abbassare LDL: riduci grassi saturi (burro, salumi, formaggi grassi, merendine) e aumenta fibre solubili (avena, orzo, legumi, mele, verdure).',
        '• Come alzare HDL: attività fisica aerobica regolare (camminata veloce), olio EVO, pesce azzurro, frutta secca e stop al fumo.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // B3. White-Coat Hypertension & Morning Blood Pressure Surge
  if (q.includes('camice bianco') || (q.includes('pression') && (q.includes('dal medico') || q.includes('mattino') || q.includes('mattina') || q.includes('appena sveglio')))) {
    if (q.includes('camice bianco') || q.includes('dal medico')) {
      return {
        reply: [
          'L’effetto "camice bianco" (pressione alta in ambulatorio ma normale a casa) è molto frequente e legato all’emotività della visita:',
          '• Proprio per questo le linee guida ESH/SIIA danno grande valore all’automisurazione domiciliare: misura mattina e sera per 7 giorni prima della visita (2 misure a distanza di 1 minuto, seduto e a riposo da 5 minuti).',
          '• A casa il riferimento normale è sotto 135/85 mmHg (in ambulatorio sotto 140/90 mmHg).',
          '• Usa la scheda "Pressione" di NutriSenso per generare il riepilogo stampabile con la media domiciliare da mostrare al medico!',
        ].join('\n'),
        allergenAlert: '',
      };
    }
    return {
      reply: [
        'La pressione tende fisiologicamente a salire al risveglio ("picco mattutino") per l’attivazione degli ormoni del mattino:',
        '• Come misurarla correttamente al mattino (ESH/SIIA): svuota la vescica, siediti tranquillo per 5 minuti con la schiena appoggiata e il braccio all’altezza del cuore, PRIMA di bere caffè, fumare o fare sforzi (e prima di prendere la terapia, se così ti ha indicato il medico).',
        '• Stile di vita serale che aiuta il mattino: cena leggera e povera di sale, evitare alcol la sera e dormire bene (se russi forte o hai apnee notturne, parlane con il medico: sono una causa frequente di pressione alta al risveglio!).',
        '• Se la pressione mattutina resta spesso ≥ 135/85 mmHg, porta il diario al medico: può valutare orario e copertura della terapia (mai cambiare dosi da soli).',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // B4. Fasting before Blood Tests
  if (q.includes('analisi del sangue') || q.includes('esami del sangue') || q.includes('prelievo')) {
    return {
      reply: [
        'Come prepararsi al meglio prima delle analisi del sangue (glicemia, colesterolo, trigliceridi):',
        '• Digiuno: in genere 8–12 ore prima del prelievo (per i trigliceridi spesso 12 ore). Puoi bere normalmente ACQUA naturale!',
        '• Cosa evitare al mattino prima del prelievo: caffè (anche amaro!), tè, latte, succhi, caramelle o gomme da masticare.',
        '• La sera prima: fai una cena normale e leggera (evita abbuffate, alcolici e cibi molto grassi/zuccherini che possono falsare trigliceridi e glicemia) ed evita attività fisica intensa nelle 24 ore precedenti.',
        '• Per eventuali farmaci del mattino, chiedi sempre al medico o al laboratorio se prenderli prima o subito dopo il prelievo.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // =========================================================================
  // C. SPECIFIC FOODS, CONDIMENTS & EVERYDAY ITALIAN DOUBTS
  // =========================================================================

  // C1. Canned Tuna (Mercury) & Smoked Salmon (Sodium)
  if (q.includes('tonno') || q.includes('mercurio') || q.includes('salmone affumicato')) {
    if (q.includes('salmone affumicato')) {
      return {
        reply: [
          'Il salmone affumicato conserva gli omega-3, ma ha un limite importante: contiene MOLTO SALE (spesso 2,5–3,5 g per 100 g — più di metà del limite giornaliero OMS!):',
          hasHypertension
            ? '• Con la pressione alta: meglio tenerlo come scelta davvero occasionale (piccola porzione 40–50 g, senza aggiungere sale né pane/cracker salati) e preferire nella settimana il salmone fresco o surgelato al naturale, sgombro, alici o merluzzo.'
            : '• Consigli pratici: usalo ogni tanto (50 g) abbinato a verdure fresche e limone, preferendo il pesce fresco o surgelato al naturale per le 2–3 porzioni settimanali CREA.',
        ].join('\n'),
        allergenAlert: '',
      };
    }
    return {
      reply: [
        'Sul tonno in scatola (e il tema del mercurio), le linee guida EFSA/CREA danno indicazioni molto pratiche:',
        '• Pesci predatori grandi (tonno a pinne gialle/rosso, pesce spada) possono accumulare più mercurio: è bene limitare il tonno in scatola a 1 volta a settimana (50 g scolato) e variare con pesci azzurri piccoli (sgombro, alici, sardine, aringhe — ricchissimi di omega-3 e quasi privi di mercurio!).',
        '• Come sceglierlo meglio: preferisci filetti in vaso di vetro, al naturale (o in olio extravergine d’oliva) e con basso contenuto di sale.',
        '• In gravidanza/allattamento: limita ancora di più tonno e pesce spada, preferendo pesce azzurro di piccola taglia, salmone, merluzzo e orata.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // C2. Jam / Marmalade (before zero-sugar sodas!)
  if (q.includes('marmellat') || q.includes('confettur')) {
    return {
      reply: [
        'La marmellata / confettura a colazione va gestita guardando bene l’etichetta:',
        '• Anche le "composte 100% frutta" o "senza zuccheri aggiunti" contengono gli zuccheri concentrati della frutta (spesso 35–45 g di zuccheri per 100 g, invece di 55–60 g delle classiche).',
        '• Come usarla bene: scegli composte con almeno 70–85% di frutta e senza sciroppi aggiunti, usane un velo (1–2 cucchiaini ≈ 15–20 g) su pane integrale abbinato a una proteina/grasso buono (ricotta fresca, yogurt greco' +
          (hasNutAllergy ? ' o semi) ' : ' o qualche mandorla) ') +
          'per frenare l’assorbimento degli zuccheri.',
        hasDiabetes ? '• Con il diabete: meglio alternarla spesso a frutta fresca intera, colazione salata o yogurt bianco con frutti di bosco.' : '',
      ]
        .filter(Boolean)
        .join('\n'),
      allergenAlert: '',
    };
  }

  // C3. Peanut Butter / Nut Butters (before butter vs margarine!)
  if (q.includes('burro di arachidi') || q.includes('burro d arachidi') || q.includes('crema di mandorle') || q.includes('crema di nocciole')) {
    if (hasNutAllergy) {
      return {
        reply: 'Attenzione: nel tuo profilo risulta un’allergia a frutta a guscio o arachidi — evita il burro di arachidi e le creme di frutta secca (valuta invece hummus di ceci, tahina di sesamo o ricotta/avocado se tollerati).',
        allergenAlert: 'Allergene rilevato: Frutta a guscio / Arachidi.',
      };
    }
    return {
      reply: [
        'Il burro di arachidi (o crema di mandorle/nocciole) può essere un alimento sano e molto saziante — a due condizioni:',
        '1. Controlla gli ingredienti: deve contenere SOLO "100% arachidi tostate" (senza olio di palma, senza zucchero aggiunto e senza sale!).',
        '2. Rispetta la porzione: è molto denso di energia (~600 kcal/100 g), quindi la dose ideale è 1 cucchiaino abbondante / 1 cucchiaio raso (15–20 g ≈ 90–120 kcal).',
        '• Perché funziona bene: pochissimi carboidrati, grassi buoni e proteine vegetali — spalmato su 1 fetta di pane integrale con fettine di mela o frutti di bosco dà grande sazietà e glicemia stabile!',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // C4. Olives & Capers (Sodium!)
  if (hasWord(q, 'olive') || q.includes('capperi')) {
    return {
      reply: [
        'Olive e capperi portano i grassi buoni e gli antiossidanti del Mediterraneo, ma hanno un’insidia: il SALE della salamoia!',
        hasHypertension
          ? '• Con la pressione alta: sciacquali molto bene sotto acqua corrente (o lasciali in ammollo 15–20 minuti se sotto sale), usane piccole quantità (es. 5–6 olive o 1 cucchiaino di capperi dissalati) e NON aggiungere altro sale al piatto!'
          : '• Consiglio pratico: sciacquali bene prima dell’uso e sfruttali per insaporire il piatto riducendo il sale aggiunto (5–6 olive apportano ~35–45 kcal di grassi monoinsaturi buoni).',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // C5. Balsamic Vinegar
  if (q.includes('aceto balsamico') || q.includes('glassa')) {
    return {
      reply: [
        'Sull’aceto balsamico la differenza la fa l’etichetta:',
        '• Un cucchiaino di aceto balsamico IGP autentico (senza zuccheri aggiunti, solo mosto e aceto di vino) ha pochissimi carboidrati (~1–2 g a porzione) e NON alza la glicemia — anzi l’acidità aiuta leggermente la risposta glicemica del pasto.',
        '• Attenzione invece alle "glasse all’aceto balsamico" industriali dense: spesso contengono sciroppo di glucosio, caramello e amidi aggiunti (molto più zuccherine). Preferisci aceto di vino, aceto di mele, succo di limone o aceto balsamico semplice con pochi ingredienti.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // C6. Parmigiano / Grana & Lactose
  if ((q.includes('parmigiano') || q.includes('grana')) && (q.includes('lattosi') || hasLactoseIntolerance)) {
    return {
      reply: [
        'Sì, buona notizia: il Parmigiano Reggiano e il Grana Padano stagionati (oltre 24–30 mesi) sono NATURALMENTE PRIVI DI LATTOSIO (il lattosio viene fermentato completamente dai batteri lattici nelle prime ore di produzione)!',
        '• Sono quindi ben tollerati anche da chi è intollerante al lattosio (ATTENZIONE invece se si ha una vera allergia alle proteine del latte, caso in cui vanno evitati!).',
        hasHypertension || hasHighCholesterol
          ? '• Unica accortezza per il tuo profilo: sono ricchi di sale e grassi saturi — usane 1 cucchiaio grattugiato (~10 g) per insaporire oppure max 40–50 g come secondo occasionale.'
          : '• Porzione: 1–2 cucchiaini sulla pasta oppure 50 g come secondo (2–3 volte/sett tra tutti i formaggi).',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // C7. Piadina & Unleavened Bread (Pane azzimo)
  if (q.includes('piadin') || q.includes('pane azzimo')) {
    return {
      reply: [
        'Confronto pratico tra piadina e pane azzimo rispetto al pane integrale:',
        '• Piadina confezionata/da chiosco: una piadina media (110–120 g) apporta circa 350–400 kcal, spesso con strutto o oli raffinati e parecchio sale (1,5–2 g). Se la scegli, preferiscila integrale all’olio extravergine di oliva, farcita con verdure grigliate + ricotta/hummus/pollo/tonno al naturale anziché salumi e formaggi fusi.',
        '• Pane azzimo (senza lievito): essendo sottile e secco ha più calorie per 100 g del pane fresco (meno acqua!), quindi pesa la porzione (40–50 g). Ottima scelta se integrale e senza sale aggiunto.',
      ].join('\n'),
      allergenAlert: hasCeliac ? 'Attenzione celiachia: scegli piadina o pane azzimo certificati senza glutine.' : '',
    };
  }

  // C8. Dried Fruit (Prunes, Dates, Dried Figs, Raisins)
  if (q.includes('prugne secch') || q.includes('fichi secch') || q.includes('datter') || q.includes('uvetta') || q.includes('disidratat') || q.includes('sciroppat')) {
    return {
      reply: [
        'La frutta essiccata/disidratata (prugne secche, datteri, fichi secchi, albicocche secche) è molto diversa dalla frutta fresca:',
        '• Senza acqua, zuccheri e calorie si concentrano moltissimo (~250–300 kcal e 55–65 g di zuccheri per 100 g), anche se mantiene ottime fibre e potassio (le prugne secche aiutano molto la stitichezza!).',
        '• Porzione corretta CREA: piccola — 30 g (es. 2–3 prugne secche, 2 datteri o 2 fichi secchi), scegliendo sempre versioni senza zuccheri aggiunti (evita frutta candita o sciroppata).',
        hasDiabetes
          ? '• Con il diabete: meglio consumarla solo occasionalmente in piccolissima dose (1–2 pezzi) e mai da sola — sempre abbinata a yogurt bianco' + (hasNutAllergy ? ' o semi.' : ' o 4–5 mandorle.')
          : '• Ottima come energia naturale prima di una lunga camminata o a pezzetti nello yogurt bianco.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // C9. Chestnuts (Castagne)
  if (q.includes('castagn') || q.includes('marron')) {
    return {
      reply: [
        'Le castagne sono un frutto autunnale speciale: dal punto di vista nutrizionale si comportano come un CEREALE / AMIDO (simili a pane, pasta o patate), non come frutta secca oleosa!',
        '• Valori indicativi (100 g bollite/arrostite ≈ 6–8 castagne medie): ~170–200 kcal, ~35–42 g di carboidrati, ottime fibre (~5–7 g), pochissimi grassi, tanto potassio e naturalmente senza glutine.',
        '• Indice glicemico moderato (~55–60): se le mangi a pranzo o cena, usale al posto del pane/pasta (es. zuppa di legumi e castagne oppure 5–6 caldarroste dopo una cena leggera di verdure e proteine).',
        hasDiabetes ? '• Con il diabete: rispetta la porzione (5–6 castagne ≈ 70–80 g) evitando di mangiarle dopo un piatto di pasta o pane.' : '',
      ]
        .filter(Boolean)
        .join('\n'),
      allergenAlert: '',
    };
  }

  // C10. Mushrooms (Funghi)
  if (q.includes('fungh')) {
    return {
      reply: [
        'I funghi sono nutrizionalmente molto più simili alle VERDURE che alla carne — un falso mito li definisce "bistecca del bosco":',
        '• Contengono solo ~2–3 g di proteine per 100 g (quindi NON sostituiscono un secondo piatto come pesce, legumi, uova o carne!), ma hanno pochissime calorie (~20–25 kcal/100 g), zero grassi, quasi zero carboidrati, fibre, potassio e vitamina D (se esposti alla luce).',
        '• Come usarli al meglio: ottimi come contorno saporito o nel sugo/risotto per dare tanto gusto riducendo sale e condimenti; cuocili sempre bene per renderli più digeribili.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // C11. Occasional Homemade Frying (Frittura)
  if (q.includes('frittur') || q.includes('friggere') || q.includes('fritto')) {
    return {
      reply: [
        'Una frittura fatta bene in casa ogni tanto (occasione speciale) può rientrare con serenità se si seguono 4 regole d’oro:',
        '1. Olio giusto: usa olio extravergine d’oliva oppure olio di arachidi alto-oleico — hanno un punto di fumo alto (~190–210 °C) e resistono molto meglio al calore rispetto agli oli di semi comuni.',
        '2. Temperatura corretta (~170–180 °C) e olio abbondante: paradossalmente, friggere in poco olio tiepido fa assorbire MOLTO più grasso all’alimento!',
        '3. Mai riutilizzare l’olio già fritto, asciuga bene su carta assorbente e aggiungi un pizzico di sale solo alla fine.',
        '4. Abbina sempre un’insalata verde croccante con limone (antiossidanti + fibre) e tienila come eccezione occasionale (non settimanale se hai colesterolo, reflusso o peso da gestire).',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // C12. Microwave Myth
  if (q.includes('microonde')) {
    return {
      reply: [
        'Sfatiamo un mito molto diffuso: il forno a microonde è sicuro e spesso PRESERVA MEGLIO i nutrienti rispetto alla bollitura!',
        '• Come funziona: usa onde elettromagnetiche non ionizzanti che fanno vibrare le molecole d’acqua per scaldare il cibo — non rende il cibo radioattivo né cancerogeno.',
        '• Vantaggio nutrizionale: tempi brevi e pochissima acqua mantengono intatte vitamina C, folati e antiossidanti delle verdure (molto meglio della bollitura lunga!).',
        '• Unica accortezza pratica: usa sempre contenitori in vetro o ceramica (evita plastiche non idonee al calore) e lascia riposare 1 minuto prima di gustare.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // C13. Spices: Turmeric, Ginger, Cinnamon
  if (q.includes('curcum') || q.includes('zenzer') || q.includes('cannell')) {
    return {
      reply: [
        'Curcuma, zenzero e cannella sono ottime spezie da cucina — utili alleate, senza però attendersi effetti "miracolosi":',
        '• In cucina: insaporiscono moltissimo permettendo di ridurre sale e zucchero! (Es. cannella nello yogurt/avena, zenzero in tisane/verdure/pesce, curcuma con un pizzico di pepe nero e olio EVO su zuppe e legumi).',
        '• Cosa dice la scienza: lo zenzero aiuta davvero nausea e digestione; curcuma e cannella hanno lievi proprietà antinfiammatorie/antiossidanti, ma negli studi clinici NON sostituiscono mai dieta equilibrata né farmaci.',
        '• Prudenza con gli integratori concentrati in capsule: alte dosi di curcuma o zenzero possono interferire con anticoagulanti o dare problemi epatici/biliari — in cucina sono sicure, in integratore chiedi sempre al medico.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // C14. Broth / Vegetable Soup at Dinner (Satiety)
  if ((q.includes('brodo') || q.includes('passato di verdure') || q.includes('vellutat')) && (q.includes('cena') || q.includes('sazia') || q.includes('basta'))) {
    return {
      reply: [
        'Il brodo vegetale o il passato di sole verdure è leggero e idratante, ma DA SOLO sazia poco e dopo 2 ore fa tornare facilmente fame (e non copre il fabbisogno proteico della sera):',
        '• Come trasformarlo in una cena completa, calda e saziante (Piatto Unico):',
        '  1. Aggiungi una proteina direttamente dentro o accanto: legumi (ceci, lenticchie rosse o fagioli frullati nella vellutata!), oppure un filetto di pesce, 1–2 uova o ricotta fresca.',
        '  2. Aggiungi una piccola quota integrale: 1 fetta di pane integrale tostato (50 g) oppure 40–50 g di orzo, farro o pastina integrale.',
        '  3. Completa con 1 cucchiaio di olio extravergine d’oliva a crudo a fine cottura.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // C15. Salad Dressing & Oil Calories
  if (q.includes('condir') && q.includes('insalat')) {
    return {
      reply: [
        'Come condire un’insalata gustosa senza esagerare con le calorie nascoste:',
        '• Misura l’olio con il cucchiaio! Versare "a filo" dalla bottiglia porta facilmente a 3–4 cucchiai (270–360 kcal) senza accorgersene. La dose ideale è 1 cucchiaio di olio EVO (~10 g ≈ 90 kcal).',
        '• Dai volume e gusto a quasi zero calorie: succo di limone, aceto di mele o di vino, un cucchiaino di senape semplice, yogurt greco magro con erba cipollina e limone, origano, basilico e pepe.',
        '• Attenzione alle salse pronte industriali (Caesar, cocktail, maionesi) e ai crostini confezionati: aggiungono molte calorie, grassi saturi e sale.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // =========================================================================
  // D. THE 4 CLASSIC ITALIAN NUTRITION MYTHS & LIFESTYLE QUESTIONS
  // =========================================================================

  // D1. Myth: Drinking water during meals hurts digestion
  if (q.includes('durante i pasti') && (q.includes('acqua') || q.includes('bere'))) {
    return {
      reply: [
        'Falso mito! Le linee guida CREA chiariscono che bere acqua durante i pasti NON fa male alla digestione:',
        '• 1–2 bicchieri d’acqua a temperatura ambiente durante il pasto aiutano anzi a fluidificare il cibo, migliorare la consistenza del bolo alimentare e favorire il senso di sazietà.',
        '• L’unica accortezza è evitare di bere litri tutti insieme o bevande ghiacciate/gassate (soprattutto se soffri di reflusso o gonfiore).',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // D2. Myth: Fruit after meals ferments & causes bloating
  if (q.includes('frutta') && (q.includes('dopo i pasti') || q.includes('ferment') || q.includes('fine pasto'))) {
    return {
      reply: [
        'Sfatiamo uno dei miti più diffusi: per la stragrande maggioranza delle persone, mangiare la frutta a fine pasto NON è sbagliato né "fa male"!',
        '• Anzi, ha due vantaggi concreti: la vitamina C della frutta aiuta ad assorbire meglio il ferro di legumi e verdure, e per chi controlla la glicemia mangiare il frutto dopo un pasto con fibre/proteine rallenta molto l’assorbimento degli zuccheri!',
        '• Quando conviene spostarla allo spuntino? Solo se soffri personalmente di colon irritabile/gonfiore spiccato dopo pasti abbondanti — in quel caso puoi gustarla comodamente a metà mattina o metà pomeriggio.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // D3. Myth: Carbs at night make you gain weight
  if ((q.includes('carboidrat') || q.includes('pasta') || q.includes('pane')) && (q.includes('la sera') || q.includes('di sera')) && (q.includes('ingrass') || q.includes('dimagr') || q.includes('fa male') || q.includes('posso'))) {
    return {
      reply: [
        'Falso mito: i carboidrati la sera NON "si trasformano magicamente in grasso" dopo le 18!',
        '• Ciò che conta per il peso è il bilancio energetico e la qualità dell’intera giornata/settimana, non l’orologio.',
        '• Anzi, una moderata quota di carboidrati complessi integrali a cena (es. 1 fetta di pane integrale o 60 g di farro/pasta integrale con verdure e un secondo leggero) può favorire sazietà serale e un buon riposo notturno.',
        hasDiabetes
          ? '• Unica accortezza con il diabete: la sera siamo più sedentari, quindi tieni la porzione di carboidrati leggermente più moderata rispetto al pranzo, sempre integrali e preceduti dalle verdure.'
          : '• Regola semplice: a cena scegli porzioni equilibrate e condimenti leggeri per digerire bene prima di dormire.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // D4. Myth: Warm water & lemon in the morning burns fat
  if (q.includes('acqua') && q.includes('limone') && (q.includes('mattin') || q.includes('dimagr') || q.includes('depur'))) {
    return {
      reply: [
        'Su acqua tiepida e limone al mattino la scienza è chiara e serena:',
        '• NON fa dimagrire, NON scioglie i grassi e NON "depura" il fegato (ci pensano già fegato e reni in autonomia!).',
        '• È però una piacevole abitudine idratante a zero calorie che aiuta a iniziare la giornata bevendo il primo bicchiere d’acqua.',
        '• Due piccole cautele: se soffri di reflusso/gastrite può dare acidità a digiuno, e per proteggere lo smalto dei denti sciacqua la bocca con acqua semplice dopo averla bevuta.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // D5. Fasted Morning Exercise / Walking
  if ((q.includes('allenar') || q.includes('camminar') || q.includes('correr') || q.includes('palestra')) && q.includes('digiuno')) {
    return {
      reply: [
        'Camminare o fare attività fisica leggera a digiuno al mattino (es. 20–40 minuti di camminata veloce) è generalmente sicuro per una persona sana, con due precisazioni:',
        '• Non fa dimagrire di più a parità di calorie giornaliere, ma è comodissimo se ti fa sentire leggero e costante.',
        '• Bevi sempre 1–2 bicchieri d’acqua prima di uscire e fai poi una colazione completa entro 30–60 minuti (carboidrati integrali + proteine).',
        hasDiabetes
          ? '• ATTENZIONE DIABETE: se assumi insulina o farmaci ipoglicemizzanti (es. sulfaniluree), l’esercizio a digiuno può provocare ipoglicemia — controlla sempre la glicemia prima di partire, porta con te 15 g di zuccheri rapidi e concordalo col diabetologo.'
          : '• Se avverti capogiri o debolezza, mangia un piccolo frutto o 2 biscotti integrali 20–30 minuti prima di muoverti.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // D6. Daily Scale Weight Fluctuations
  if ((q.includes('bilancia') || q.includes('peso')) && (q.includes('oscill') || q.includes('giorno all altro') || q.includes('giorno all’altro') || q.includes('cambia ogni giorno') || q.includes('1 kg') || q.includes('2 kg'))) {
    return {
      reply: [
        'È del tutto NORMALE che il peso sulla bilancia oscilli di 0,5–1,5 kg da un giorno all’altro — quasi mai è grasso corporeo!',
        '• Da cosa dipendono gli sbalzi rapidi: acqua trattenuta dopo un pasto più salato o più ricco di carboidrati (1 g di glicogeno lega circa 3 g di acqua!), transito intestinale, sudorazione, qualità del sonno e ciclo ormonale.',
        '• Come pesarti con serenità: 1 volta a settimana (non tutti i giorni!), al mattino a digiuno, dopo essere andato in bagno e con gli stessi abiti leggeri, guardando il trend su 3–4 settimane.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // D7. Water Retention / Swollen Legs
  if (q.includes('ritenzione') || q.includes('gambe gonfie') || q.includes('caviglie gonfie')) {
    return {
      reply: [
        'Contro la ritenzione idrica lieve contano 4 leve semplici e concrete:',
        '1. Riduci il SALE (il primo vero responsabile!): limita salumi, formaggi stagionati, dadi, snack e piatti pronti.',
        '2. Bevi PIÙ acqua (non meno!): bere 1,5–2 litri al giorno aiuta l’organismo a eliminare il sodio in eccesso.',
        '3. Più potassio naturale: verdure di stagione (finocchi, zucchine, cetrioli, spinaci, radicchio), frutta fresca e legumi.',
        '4. Movimento quotidiano: camminare attiva la pompa muscolare dei polpacci e favorisce il ritorno venoso e linfatico.',
        '\nNota clinica: se noti gonfiore improvviso, persistente, a una sola gamba o associato ad affanno, fallo valutare subito dal medico (per escludere cause venose, cardiache, renali o farmacologiche).',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // D8. Eating on the Road / Autogrill / Train / Plane / Travel
  if (
    q.includes('autogrill') ||
    q.includes('autostrad') ||
    q.includes('in viaggio') ||
    q.includes('viaggio in') ||
    q.includes('quando viaggio') ||
    (q.includes('treno') && (q.includes('mangi') || q.includes('pranz') || q.includes('cen') || q.includes('panin') || q.includes('porto') || q.includes('spuntin'))) ||
    (q.includes('aereo') && (q.includes('mangi') || q.includes('pranz') || q.includes('cen') || q.includes('spuntin')))
  ) {
    return {
      reply: [
        'Mangiare bene in viaggio o in autogrill è più semplice di quanto sembri con 4 scelte pratiche:',
        '• Al banco autogrill / self-service: scegli un’insalatona mista con pollo/tonno/uova/mozzarella e condiscila tu con una bustina di olio EVO (evita salse pronte), oppure un panino semplice con pane rustico/integrale + verdure grigliate + frittata o formaggio fresco (evitando maionese, bacon e doppi salumi).',
        '• Per la merenda o la colazione in sosta: yogurt bianco naturale, macedonia fresca senza sciroppo o frutta intera + acqua naturale (evita brioche glassate, bibite zuccherate e snack salati).',
        '• Se puoi preparare un kit veloce da casa: borraccia d’acqua, 1–2 frutti lavati (mela/pera)' +
          (hasNutAllergy ? ', crackers integrali poco salati ' : ', 20–30 g di mandorle/noci non salate ') +
          'e un panino integrale con hummus/ricotta/pollo e verdure.',
        hasDiabetes
          ? '• Con il diabete: evita succhi e panini molto raffinati a stomaco vuoto, porta sempre uno spuntino di sicurezza per l’ipoglicemia e fai 5–10 minuti di camminata alla sosta.'
          : hasHypertension
            ? '• Con la pressione alta: in autogrill panini e primi pronti sono molto salati — punta su insalatona/verdure + frutto e bevi bene acqua naturale.'
            : '',
      ]
        .filter(Boolean)
        .join('\n'),
      allergenAlert: hasCeliac
        ? 'Attenzione celiachia in viaggio: cerca prodotti confezionati con spiga barrata certificati senza glutine e fai attenzione alle contaminazioni al banco.'
        : '',
    };
  }

  return null;
}
