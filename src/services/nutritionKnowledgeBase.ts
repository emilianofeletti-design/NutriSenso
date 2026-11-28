import type { EnergyProfile, UserProfile } from '../types/nutrition';
import { matchClinicalTopicsExtra } from './clinicalTopicsExtra';

export interface KnowledgeContext {
  q: string;
  profile: UserProfile;
  energyProfile?: EnergyProfile;
  activeAllergens: Set<string>;
  hasDiabetes: boolean;
  hasHypertension: boolean;
  hasCholesterol: boolean;
  hasCeliac: boolean;
  hasLactoseIntolerance: boolean;
  hasNutAllergy: boolean;
  hasFishAllergy: boolean;
  hasShellfishAllergy: boolean;
  hasEggAllergy: boolean;
  hasSoyAllergy: boolean;
}

export interface KnowledgeMatch {
  reply: string;
  allergenAlert: string;
}

function hasWord(normalizedQuery: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(normalizedQuery);
}

/**
 * Extended deterministic knowledge base covering real-world Italian everyday
 * nutrition questions, clinical cautions (CKD, gestational diabetes, reflux,
 * gout, triglycerides, anemia, menopause), and myth-busting (CREA 2018,
 * SINU/LARN, SID/AMD, ESH/SIIA, ESC/EAS).
 */
export function matchExtendedNutritionTopic(ctx: KnowledgeContext): KnowledgeMatch | null {
  const {
    q,
    hasDiabetes,
    hasHypertension,
    hasCholesterol,
    hasCeliac,
    hasLactoseIntolerance,
    hasNutAllergy,
    hasFishAllergy,
    hasShellfishAllergy,
    hasEggAllergy,
    hasSoyAllergy,
  } = ctx;

  // 1. Chronic Kidney Disease / Renal caution (HIGH PRIORITY SAFETY)
  if (
    q.includes('insufficienza renale') ||
    q.includes('problemi ai reni') ||
    q.includes('malattia renale') ||
    q.includes('nefropat') ||
    q.includes('dialisi') ||
    (hasWord(q, 'reni') && (q.includes('problem') || q.includes('malatt') || q.includes('consigli') || q.includes('dieta')))
  ) {
    return {
      reply: [
        'In presenza di insufficienza renale o patologie dei reni, l’alimentazione richiede un piano strettamente personalizzato dal nefrologo e dal dietista renale.',
        '• Perché serve prudenza: molti consigli generici della Dieta Mediterranea (come aumentare molto legumi, cereali integrali, frutta/verdura ricche di potassio, proteine o bere 2 litri di acqua) possono NON essere adatti a seconda dello stadio renale e degli esami (creatinina, potassio, fosforo, azotemia).',
        '• Cosa puoi fare in sicurezza con NutriSenso: usarlo solo come diario personale di pasti, pressione o glicemia da mostrare al tuo nefrologo, senza applicare in autonomia target generici di proteine, fibre o liquidi.',
      ].join('\n'),
      allergenAlert: 'Attenzione clinica: in caso di malattia renale segui solo le indicazioni di nefrologo e dietista.',
    };
  }

  // 2. Pregnancy & Gestational Diabetes (HIGH PRIORITY)
  if (
    q.includes('gravidanz') ||
    q.includes('incinta') ||
    q.includes('gestazional') ||
    q.includes('allattament')
  ) {
    return {
      reply: [
        'In gravidanza (e ancor più in caso di diabete gestazionale) la priorità è la stabilità dolce e sicura per te e il bambino:',
        '1. Fraziona bene i pasti: 3 pasti principali + 2–3 piccoli spuntini equilibrati aiuta a evitare sia i picchi post-prandiali sia digiuni troppo lunghi (che possono generare chetoni).',
        '2. Composizione del piatto: abbina sempre carboidrati integrali in porzione moderata a verdure, una proteina ben cotta e olio EVO. La colazione spesso richiede carboidrati più contenuti e abbinati a proteine/grassi buoni.',
        '3. Sicurezza alimentare in gravidanza: evita carni/pesci crudi, uova crude, formaggi non pastorizzati, affettati crudi e alcol (tolleranza zero); lava sempre con cura frutta e verdura.',
        '\nSegui sempre lo schema glicemico e nutrizionale definito dal tuo ginecologo e dal centro diabetologico.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 2b. Drug-food interactions, GI/thyroid/renal stone guidance, biomarkers & Italian myths
  const extraMatch = matchClinicalTopicsExtra(ctx);
  if (extraMatch) {
    return extraMatch;
  }

  // 3. Supplements & Omega-3: distinguish whole-food Omega-3 questions from supplement pill timing
  const isOmegaFoodQuestion =
    (q.includes('omega 3') || q.includes('omega-3') || hasWord(q, 'omega')) &&
    (q.includes('dove') ||
      q.includes('alimenti') ||
      q.includes('cibi') ||
      q.includes('mangiare') ||
      q.includes('fonti') ||
      q.includes('trova'));
  if (isOmegaFoodQuestion) {
    const fishPart = hasFishAllergy
      ? '• Fonti vegetali di Omega-3 (ALA, adatte al tuo profilo senza pesce): noci' +
        (hasNutAllergy ? ' (evita noci per allergia)' : '') +
        ', semi di lino macinati al momento, semi di chia, olio di semi di lino a crudo ed edamame/soia.'
      : '• Migliori fonti marine (EPA e DHA, CREA 2–3 volte/sett.): piccolo pesce azzurro (sgombro, alici, sardine), salmone fresco/surgelato, trota e aringa.';
    const plantPart = hasNutAllergy
      ? '• Fonti vegetali complementari: 1 cucchiaino di semi di lino macinati o semi di chia nello yogurt/insalata.'
      : '• Fonti vegetali complementari (ALA): 4–5 noci al giorno, 1 cucchiaino di semi di lino macinati o semi di chia nello yogurt o sulle verdure.';
    return {
      reply: [
        'Gli Omega-3 sono acidi grassi essenziali preziosi per cuore, trigliceridi, cervello e vasi sanguigni:',
        fishPart,
        plantPart,
        '• Consiglio di cottura: cuoci il pesce a vapore, al cartoccio o al forno moderato (evitando fritture) per proteggere questi grassi delicati.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  if (
    q.includes('integrator') ||
    q.includes('vitamina d') ||
    q.includes('vitamina b12') ||
    hasWord(q, 'b12') ||
    q.includes('omega 3') ||
    q.includes('omega-3') ||
    q.includes('magnesio')
  ) {
    const lines = [
      'Sugli integratori alimentari le linee guida SINU/CREA consigliano un approccio mirato e senza fai-da-te:',
      '• Vitamina D: è liposolubile, quindi si assorbe meglio se assunta durante un pasto che contiene grassi buoni (es. a pranzo o cena con olio EVO). Il dosaggio va sempre basato sugli esami del sangue e sull’indicazione del medico.',
      '• Vitamina B12: è indispensabile per chi segue un’alimentazione vegana, spesso utile dopo i 60 anni o per chi assume metformina da lungo tempo (verifica periodicamente i livelli con il medico).',
      '• Omega-3 e Magnesio: con 2–3 porzioni di pesce azzurro a settimana, verdure a foglia verde, legumi e frutta secca spesso il fabbisogno è già coperto; eventuali integratori vanno concordati con il medico (specie se assumi anticoagulanti o farmaci).',
    ];
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 4. Apple Cider Vinegar (BEFORE "mele" fruit!)
  if (q.includes('aceto')) {
    return {
      reply: [
        'Cosa dice davvero la scienza sull’aceto di mele (o di vino) prima dei pasti:',
        '• Alcuni piccoli studi mostrano che 1 cucchiaio di aceto usato per condire l’insalata o le verdure a inizio pasto può attenuare leggermente la salita della glicemia post-prandiale (grazie all’acido acetico che rallenta lo svuotamento gastrico).',
        '• Non è una cura miracolosa né fa dimagrire da solo: il beneficio maggiore viene sempre dall’insieme del pasto (verdure + fibre + proteine + camminata).',
        '• Sicurezza: non berlo mai puro (può danneggiare lo smalto dei denti e irritare esofago/stomaco, specie se soffri di reflusso o gastrite); usalo semplicemente come condimento insieme all’olio EVO.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 5. Overeating / Holidays / Christmas / Easter / Punitive Fasting (BEFORE generic "oggi" & "digiuno")
  if (
    q.includes('mangiato troppo') ||
    q.includes('abbuffat') ||
    q.includes('sgarrat') ||
    q.includes('sgarro') ||
    q.includes('natale') ||
    q.includes('pasqua') ||
    q.includes('panettone') ||
    q.includes('colomba') ||
    q.includes('tiramisu') ||
    q.includes('feste') ||
    q.includes('festa') ||
    q.includes('buffet')
  ) {
    return {
      reply: [
        'Dopo un pasto abbondante o nei giorni di festa, la regola d’oro è la serenità (niente punizioni né digiuni drastici!):',
        '1. Non saltare i pasti per "compensare": il digiuno punitivo aumenta la fame serale e (con il diabete) può destabilizzare la glicemia.',
        '2. Al pasto successivo torna con semplicità a un piatto leggero e ricco di verdure, una proteina digeribile (es. vellutata + pesce o legumi), acqua abbondante e una passeggiata di 20–30 minuti.',
        '3. Conta ciò che fai nei 350 giorni normali dell’anno, non 2 o 3 pranzi festivi condivisi con piacere!',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 6. Disliking Fish — Smart Substitutions (BEFORE generic fish praise!)
  if (
    (q.includes('non mi piace') || q.includes('odio') || q.includes('sostituis') || q.includes('al posto del')) &&
    q.includes('pesce')
  ) {
    return {
      reply: [
        'Se non ti piace il pesce, puoi comunque seguire un’ottima alimentazione equilibrata:',
        '• Per le proteine leggere: alterna legumi (3–4 volte a settimana), uova (2–4/settimana), carni bianche (pollo/tacchino), tofu/tempeh' +
          (hasLactoseIntolerance ? ' e latticini senza lattosio.' : ' e latticini freschi come ricotta o yogurt greco.'),
        '• Per gli omega-3 vegetali (ALA): ' +
          (hasNutAllergy
            ? 'usa 1 cucchiaio al giorno di semi di lino macinati freschi o semi di chia ammollati (nello yogurt o sulle verdure).'
            : 'usa 1 cucchiaio di semi di lino macinati/chia oppure 3–4 noci al giorno.'),
        '• Se desideri una fonte diretta di EPA/DHA senza mangiare pesce, chiedi al tuo medico se può essere utile un integratore a base di microalghe.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 7. Legumes & Bloating / Gas
  if (
    (q.includes('legum') || q.includes('ceci') || q.includes('fagiol') || q.includes('lenticch')) &&
    (q.includes('gonfi') || q.includes('pancia') || q.includes('aria') || q.includes('diger') || q.includes('fastidi') || q.includes('intestin'))
  ) {
    return {
      reply: [
        'È normalissimo che i legumi diano un po’ di gonfiore all’inizio: l’intestino si abitua gradualmente in 2–3 settimane! Ecco 5 trucchi pratici che funzionano davvero:',
        '1. Inizia dai più digeribili: lenticchie rosse decorticate (senza buccia), hummus di ceci o legumi passati al passaverdure (non frullati con tutta la buccia).',
        '2. Parti con piccole porzioni (2–3 cucchiai, 2 volte a settimana) e aumenta piano piano.',
        '3. Se usi legumi secchi: ammollo di 12–24 ore cambiando l’acqua almeno 2 volte, poi cuocili in acqua nuova con alloro, semi di finocchio, cumino o un pezzetto di alga kombu.',
        '4. Se usi legumi in vetro/barattolo: sciacquali molto bene sotto acqua corrente (elimini sia il sodio sia parte degli oligosaccaridi che fermentano).',
        '5. Mastica lentamente e bevi acqua durante la giornata.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 8. Yogurt alla frutta & Kefir (BEFORE generic "frutta"!)
  if (q.includes('yogurt') || q.includes('kefir')) {
    if (q.includes('non mi piace') || q.includes('non sopporto') || q.includes('alternativ') || q.includes('sostituir')) {
      const dairyAlt = hasLactoseIntolerance
        ? 'bevanda di soia al naturale senza zuccheri aggiunti (arricchita di calcio)'
        : 'latte parzialmente scremato oppure ricotta vaccina fresca su pane integrale';
      const eggAlt = hasEggAllergy
        ? 'pane integrale tostato con hummus di ceci e pomodorini'
        : '1 uovo alla coque o strapazzato con 1 fetta di pane integrale';
      return {
        reply: [
          'Nessun problema se lo yogurt non ti piace! Ecco ottime alternative equilibrate per colazione o spuntino:',
          `• Opzione dolce leggera: ${dairyAlt} con fiocchi d’avena e 1 frutto fresco.`,
          `• Opzione salata saziante: ${eggAlt}.`,
          '• Opzione veloce: 1 fetta di pane integrale a lievitazione naturale con ricotta o crema 100% frutta secca/semi + 1 frutto di stagione.',
        ].join('\n'),
        allergenAlert: '',
      };
    }
    const lines = [
      'Yogurt bianco, yogurt greco e kefir sono ottime scelte quotidiane (CREA: 1–2 porzioni/giorno), ma attenzione a quelli alla frutta:',
      '• Yogurt alla frutta confezionato: spesso contiene 10–15 g di zuccheri aggiunti per vasetto (l’equivalente di 2–3 cucchiaini di zucchero!), aromi e poca frutta reale.',
      '• Scelta migliore: prendi yogurt bianco al naturale (o greco 0–2%) oppure kefir bianco, e aggiungi tu frutta fresca a pezzetti e un pizzico di cannella.',
      '• Kefir: è un latte fermentato ricco di probiotici vivi utili per il microbiota e, grazie alla fermentazione, contiene naturalmente meno lattosio (ma se sei molto sensibile scegli versioni senza lattosio o kefir vegetale).',
    ];
    if (hasLactoseIntolerance) {
      lines.push('• Per il tuo profilo (lattosio): scegli yogurt bianco certificato senza lattosio oppure yogurt di soia al naturale senza zuccheri aggiunti.');
    }
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 9. Fruit Juices, Squeezes, Smoothies vs Whole Fruit (BEFORE generic "frutta"!)
  if (q.includes('spremut') || q.includes('frullat') || q.includes('estratt') || q.includes('centrifug') || q.includes('succo')) {
    return {
      reply: [
        'Spremute, estratti e succhi NON equivalgono al frutto intero dal punto di vista nutrizionale (CREA / OMS):',
        '• Spremuta d’arancia, estratto o succo 100%: tolgono quasi tutte le fibre e concentrano gli zuccheri di 2–3 frutti in un bicchiere che si beve in pochi secondi → picco glicemico rapido e pochissima sazietà.',
        '• Frullato intero: mantiene le fibre, quindi è meglio della spremuta, ma essendo liquido si consuma più in fretta del frutto masticato. Se lo prepari ogni tanto, usa 1 sola porzione di frutta + yogurt bianco o verdure/semi e bevilo lentamente.',
        '• Scelta migliore ogni giorno: il frutto intero (con la buccia ben lavata quando possibile).',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 10. Watermelon & Melon (Glycemic Index vs Glycemic Load myth)
  if (q.includes('anguria') || q.includes('cocomero') || q.includes('melone')) {
    return {
      reply: [
        'Sfatiamo un falso mito molto diffuso su anguria, melone e frutta di stagione:',
        '• Anguria e melone hanno un Indice Glicemico abbastanza alto (~65–72), MA sono composti per oltre il 90% da acqua! In una porzione normale (150–200 g = 1 fetta media) apportano solo 8–14 g di carboidrati, quindi hanno un Carico Glicemico basso.',
        '• Fragole, kiwi e frutti di bosco sono ricchissimi di vitamina C e fibre con un impatto glicemico ancora più dolce.',
        hasDiabetes
          ? '• Consiglio pratico con il diabete: rispetta la porzione da 150–200 g (evita di mangiare mezza anguria tutta insieme) e gustali preferibilmente a fine pasto o abbinati a qualche mandorla/yogurt.'
          : '• Sono idratanti, ricchi di potassio e perfetti nelle giornate calde dentro le 2–3 porzioni quotidiane di frutta.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 11. Cow Milk vs Plant Drinks (Oat, Soy, Almond, Rice)
  if (
    (q.includes('latte') || q.includes('bevanda') || q.includes('bevande')) &&
    (q.includes('avena') || q.includes('soia') || q.includes('mandorla') || q.includes('riso') || q.includes('vaccino') || q.includes('vegetal'))
  ) {
    const lines = [
      'Confronto chiaro tra latte vaccino e bevande vegetali (controlla sempre "senza zuccheri aggiunti" e "arricchito con calcio"):',
      '• Latte vaccino (o senza lattosio): buona fonte naturale di proteine (~3,3 g/100ml) e calcio. Preferisci parzialmente scremato se controlli colesterolo o kcal.',
      hasSoyAllergy
        ? '• Bevanda di soia: nel tuo profilo è presente attenzione alla soia, quindi evitala.'
        : '• Bevanda di soia al naturale (senza zuccheri): è l’alternativa vegetale più simile al latte per proteine (~3 g/100ml) e ha basso indice glicemico.',
      '• Bevanda di avena o di riso: hanno pochissime proteine e più carboidrati/zuccheri naturali (quella di riso ha un indice glicemico alto — prudenza se controlli la glicemia).',
      hasNutAllergy
        ? '• Bevanda di mandorla: da evitare nel tuo profilo per allergia alla frutta a guscio.'
        : '• Bevanda di mandorla senza zuccheri: molto leggera in calorie e carboidrati, ma povera di proteine (abbinala a una fonte proteica a colazione).',
    ];
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 12. Diet Sodas (Coca Zero, sugar-free drinks) & Sparkling Water & Tea/Herbal Teas
  if (
    q.includes('coca') ||
    q.includes('bibit') ||
    q.includes('bevande zero') ||
    ((q.includes('senza zucchero') || q.includes('zero zuccheri')) &&
      (q.includes('bevand') || q.includes('bibit') || q.includes('cola') || q.includes('aranciata') || q.includes('bere')))
  ) {
    return {
      reply: [
        'Su bibite "zero" (es. Coca Zero, aranciata senza zuccheri) e bevande industriali:',
        '• Non contengono zucchero né calorie, quindi non causano picchi glicemici immediati e sono preferibili alle bibite zuccherate classiche.',
        '• Restano però prodotti ultra-processati (NOVA 4) acidi per lo smalto dentale e possono mantenere alta l’abitudine al gusto molto dolce (OMS/CREA).',
        '• Consiglio pratico: usale solo ogni tanto come alternativa occasionale; nella quotidianità scegli acqua naturale/frizzante con limone o menta, tè o tisane non zuccherate.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  if (q.includes('acqua frizzante') || q.includes('acqua gassata') || q.includes('frizzante')) {
    return {
      reply: [
        'L’acqua frizzante ha esattamente 0 calorie e NON fa ingrassare:',
        '• Idrata esattamente come l’acqua naturale e per molti aiuta anche a percepire prima un po’ di sazietà.',
        '• Può dare solo una leggera sensazione temporanea di gonfiore in chi soffre di reflusso gastroesofageo o colon irritabile: in quel caso meglio acqua naturale o leggermente effervescente.',
        hasHypertension
          ? '• Se hai la pressione alta, dai un’occhiata all’etichetta: la maggior parte delle acque in bottiglia ha pochissimo sodio (< 20 mg/L), evita solo quelle molto ricche di bicarbonato di sodio.'
          : '• Scegli tranquillamente quella che ti fa bere di più e più volentieri durante la giornata!',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  if (hasWord(q, 'te') || q.includes('te verde') || q.includes('tisana') || q.includes('tisane') || q.includes('infuso') || q.includes('camomilla')) {
    return {
      reply: [
        'Tè verde, tè nero, tisane e infusi non zuccherati sono ottimi alleati dell’idratazione quotidiana (0 kcal):',
        '• Tè verde: ricco di polifenoli (catechine) con azione antiossidante. Contiene una quota moderata di caffeina (teina), quindi meglio gustarlo al mattino o nel primo pomeriggio.',
        '• Tisane (finocchio, camomilla, melissa, zenzero, rooibos): prive di caffeina, ideali la sera o per calmare la voglia di stuzzicare dopo cena.',
        '• Piccola attenzione: evita di bere tè forte proprio durante un pasto ricco di ferro (es. legumi o carne) perché i tannini riducono leggermente l’assorbimento del ferro; meglio lontano dai pasti.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 13. Gelato / Sorbetto
  if (q.includes('gelato') || q.includes('sorbetto') || q.includes('ghiacciolo')) {
    return {
      reply: [
        'Il gelato d’estate può essere un piacere occasionale sereno (non un cibo vietato!):',
        '• Preferisci una coppetta piccola artigianale (1–2 gusti, ~100–130 g) anziché coni industriali farciti o grandi coppe ricche di topping.',
        hasDiabetes
          ? '• Curiosità utile per la glicemia: un gelato artigianale al cioccolato fondente, nocciola o yogurt ha un po’ di grassi/proteine che rallentano leggermente gli zuccheri rispetto a un sorbetto alla frutta puro (che è quasi solo acqua e zucchero). Gustalo preferibilmente a fine pasto o prima di una passeggiata!'
          : '• I gusti alla frutta/sorbetti sono più leggeri in grassi saturi e calorie (~130–160 kcal) rispetto alle creme (~220–260 kcal), ma ricordati che sono comunque dolci ricchi di zuccheri.',
        hasLactoseIntolerance
          ? '• Per il lattosio: scegli gusti certificati senza lattosio, fondente all’acqua o sorbetti alla frutta.'
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
      allergenAlert: '',
    };
  }

  // 14. Italian Bar Breakfast: Cornetto, Brioche, Biscotti
  if (
    q.includes('cornetto') ||
    q.includes('brioche') ||
    q.includes('croissant') ||
    q.includes('biscott') ||
    q.includes('merendin')
  ) {
    return {
      reply: [
        'Cornetto al bar e biscotti confezionati sono la colazione più diffusa, ma hanno 2 limiti pratici:',
        '• Uniscono farina raffinata, molti zuccheri e grassi saturi (spesso 350–450 kcal per un cornetto farcito) con pochissime fibre e proteine → picco di zuccheri seguito da calo di energia e fame già alle 10:30.',
        '• Vale la stessa regola per molti "biscotti integrali" da supermercato: controlla in etichetta che la farina integrale sia il 1° ingrediente e che gli zuccheri siano bassi (idealmente < 12–15 g/100g).',
        '• Compromesso realistico: riserva il cornetto al bar a 1 volta a settimana come piacere; negli altri giorni scegli fiocchi d’avena, pane integrale tostato o yogurt bianco' +
          (hasLactoseIntolerance ? ' senza lattosio/soia' : '') +
          ' con frutta fresca (o una colazione salata!).',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 15. Red Meat (bistecca, manzo, maiale, tagliata)
  if (
    q.includes('carne rossa') ||
    q.includes('bistecca') ||
    q.includes('tagliata') ||
    q.includes('manzo') ||
    q.includes('maiale') ||
    q.includes('hamburger') ||
    q.includes('fiorentina')
  ) {
    return {
      reply: [
        'Sulla carne rossa (manzo, vitellone, maiale, agnello) le linee guida CREA e WCRF sono chiare:',
        '• Frequenza consigliata: al massimo 1 porzione a settimana (circa 100 g a crudo) — evitando cotture bruciate alla brace.',
        hasCholesterol
          ? '• Per il colesterolo: scegli tagli magri ben sgrassati (es. filetto, lombata, fettina magra) e privilegia durante la settimana pesce azzurro, legumi e carni bianche.'
          : '• Alterna con pesce (2–3 volte), legumi (3–4 volte), carni bianche (1–2 volte) e uova.',
        '• Abbina sempre la carne a un’abbondante porzione di verdure fresche o cotte e limone (i composti antiossidanti delle verdure proteggono l’intestino).',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 16. Fats comparison: Butter, Margarine, Seed Oil vs EVO Oil
  if (
    q.includes('burro') ||
    q.includes('margarina') ||
    q.includes('olio di semi') ||
    q.includes('strutto') ||
    q.includes('olio di palma') ||
    q.includes('olio di cocco')
  ) {
    return {
      reply: [
        'Confronto pratico tra i grassi da condimento e cottura (CREA / ESC-EAS):',
        '1. Olio Extravergine di Oliva (EVO): la scelta numero uno sia a crudo sia per cucinare (ha un buon punto di fumo ed è ricco di acido oleico e polifenoli protettivi). Dose indicativa: 2–4 cucchiai al giorno.',
        '2. Olio di semi: se serve per una frittura occasionale scegli olio di arachidi o girasole alto-oleico (più stabili al calore rispetto a mais/soia/semi vari).',
        '3. Burro e olio di cocco: ricchi di grassi saturi — vanno riservati a piccole quantità occasionali' +
          (hasCholesterol ? ', specialmente con il colesterolo alto.' : '.'),
        '4. Margarina industriale e grassi parzialmente idrogenati: meglio evitarli (alimenti ultra-processati, NOVA 4).',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 17. Italian Comfort Starches & Sauces (Polenta, Gnocchi, Pesto, Carbonara, Lasagne, Tortellini)
  if (
    q.includes('polenta') ||
    q.includes('gnocchi') ||
    q.includes('pesto') ||
    q.includes('carbonara') ||
    q.includes('lasagn') ||
    q.includes('tortellin') ||
    q.includes('raviol') ||
    q.includes('amatriciana')
  ) {
    const lines = ['I grandi classici della cucina italiana si possono gustare con buon senso nelle occasioni speciali:'];
    if (q.includes('polenta') || q.includes('gnocchi')) {
      lines.push(
        '• Polenta e gnocchi di patate: hanno un indice glicemico piuttosto alto (~70–75). Per renderli più equilibrati inizia con una bella insalata/verdure, scegli condimenti leggeri (pomodoro, funghi, legumi o pesce anziché formaggi fusi e salsiccia) e controlla la porzione.',
      );
      if (hasCeliac) {
        lines.push('• Per la celiachia: la farina di mais per polenta è naturalmente senza glutine (controlla assenza di contaminazioni); gli gnocchi classici contengono invece farina di grano!');
      }
    }
    if (q.includes('pesto') || q.includes('carbonara') || q.includes('amatriciana')) {
      lines.push(
        '• Pesto, carbonara e condimenti ricchi: il pesto fatto in casa con olio EVO ha grassi buoni ma è molto calorico (e quello industriale in vasetto è spesso ricco di sale — 2–3 g/100g!). Carbonara e amatriciana uniscono guanciale e pecorino (molti grassi saturi e sodio): gustali come piatto unico occasionale preceduto da verdure, evitando un secondo pesante.',
      );
      if (hasNutAllergy && q.includes('pesto')) {
        lines.push('• Attenzione allergia frutta a guscio: il pesto contiene pinoli e spesso anacardi/noci — verifica sempre gli ingredienti!');
      }
    }
    if (q.includes('lasagn') || q.includes('tortellin') || q.includes('raviol')) {
      lines.push(
        '• Lasagne, tortellini e pasta ripiena (pranzo della domenica): considerali un piatto unico completo (contengono già carboidrati, proteine e grassi). Accompagnali con un contorno abbondante di verdure fresche o cotte, senza aggiungere pane e secondo.',
      );
    }
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 18. Pink Salt, Low-Sodium Salt, Bouillon Cubes, Spices
  if (
    q.includes('sale rosa') ||
    q.includes('himalaya') ||
    q.includes('sale iposodico') ||
    q.includes('dado') ||
    q.includes('spezie') ||
    q.includes('erbe aromatiche')
  ) {
    const lines = ['Chiarezza su sale rosa, dadi da brodo e spezie (CREA / SIIA):'];
    if (q.includes('sale rosa') || q.includes('himalaya') || q.includes('sale iposodico')) {
      lines.push(
        '• Sale rosa dell’Himalaya / sale marino integrale: contengono comunque circa il 97–98% di cloruro di sodio, esattamente come il sale normale! Non abbassano la pressione e non sostituiscono la riduzione del sale (< 5 g/giorno). Meglio il sale iodato in piccole quantità.',
      );
      lines.push(
        '• Sale iposodico (a base di potassio): può ridurre il sodio, ma va sempre concordato prima con il medico se assumi farmaci per la pressione o hai problemi renali.',
      );
    }
    if (q.includes('dado')) {
      lines.push(
        '• Dado da brodo industriale: è una vera "bomba di sodio" (spesso 40–55% di sale!). Molto meglio un brodo vegetale fatto in casa (carota, sedano, cipolla, prezzemolo — congelabile in cubetti) oppure un dado vegetale biologico senza sale aggiunto.',
      );
    }
    lines.push(
      '• Spezie ed erbe al posto del sale: rosmarino, salvia, origano, basilico, timo, prezzemolo, aglio, cipolla, pepe, curcuma, zenzero, paprika, succo di limone e scorza d’arancia danno tantissimo sapore con zero sodio.',
    );
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 19. High Triglycerides & Fatty Liver (Steatosi epatica)
  if (q.includes('triglicerid') || q.includes('fegato grasso') || q.includes('steatosi')) {
    return {
      reply: [
        'Per trigliceridi alti e fegato grasso (steatosi epatica) alimentazione e movimento fanno una differenza enorme:',
        '1. Taglia zuccheri semplici e bevande dolci: bibite, succhi di frutta, dolci industriali e alcolici (l’alcol è il primo stimolatore di trigliceridi e grasso nel fegato!).',
        '2. Riduci i carboidrati raffinati (pane bianco, riso bianco, snack) passando a cereali integrali, legumi e verdure a ogni pasto.',
        '3. Aumenta i grassi protettivi: pesce azzurro (sgombro, sardine, alici, salmone) 2–3 volte a settimana per gli omega-3 + olio EVO a crudo.',
        '4. Movimento e peso: anche un calo moderato del 5–7% del peso (se in sovrappeso) e 30 minuti di camminata veloce riducono nettamente il grasso epatico e i trigliceridi.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 20. Acid Reflux / GERD / Gastritis
  if (q.includes('reflusso') || q.includes('acidita') || q.includes('gastrit') || q.includes('bruciore di stomaco')) {
    return {
      reply: [
        'Accortezze alimentari utili in caso di reflusso gastroesofageo o acidità di stomaco:',
        '1. Pasti più piccoli e ben masticati: evitare di riempire troppo lo stomaco riduce subito la pressione sulla valvola esofagea.',
        '2. Tempistiche: cena leggera almeno 2–3 ore prima di sdraiarti o andare a dormire.',
        '3. Alimenti che spesso peggiorano i sintomi (osserva la tua tolleranza): fritture, piatti molto grassi, cioccolato, menta, caffè in eccesso, alcolici, bevande gassate, pomodoro molto acido, agrumi e cibi piccanti.',
        '4. Scelte spesso più gentili: verdure cotte delicate (zucchine, finocchi, carote), cereali semplici, pesce o pollo al vapore/forno, banana matura, mela cotta e tisana alla malva o camomilla.',
        '\nSe il bruciore è frequente o persistente, parlane sempre con il tuo medico.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 21. High Uric Acid / Gout
  if (q.includes('acido urico') || q.includes('uricemia') || hasWord(q, 'gotta')) {
    return {
      reply: [
        'Indicazioni alimentari di riferimento per tenere sotto controllo l’acido urico (iperuricemia / gotta):',
        '• Da limitare molto: frattaglie, selvaggina, alcolici (soprattutto birra e superalcolici!), bevande zuccherate ricche di fruttosio, estratti/brodi di carne concentrati, crostacei e pesce azzurro in grandi quantità durante le fasi acute.',
        '• Da moderare: carni rosse e salumi.',
        '• Alleati utili: ottima idratazione (circa 2 litri d’acqua al giorno, salvo limiti medici), verdure (anche quelle tradizionalmente temute come spinaci o legumi, in porzioni normali, non risultano aumentare il rischio di gotta come carne e birra!), ciliegie/frutti di bosco, cereali integrali e latticini magri.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 22. Menopause, Osteoporosis & Bone Calcium
  if (q.includes('menopausa') || q.includes('osteoporos') || hasWord(q, 'ossa') || hasWord(q, 'calcio')) {
    return {
      reply: [
        'Per proteggere le ossa (soprattutto in menopausa e dopo i 50–60 anni) contano 4 pilastri (SINU / LARN):',
        '1. Calcio quotidiano (~1000–1200 mg/giorno): ' +
          (hasLactoseIntolerance
            ? 'scegli yogurt/latte senza lattosio, Parmigiano Reggiano 24+ mesi (naturalmente senza lattosio, piccole porzioni), bevanda di soia arricchita di calcio, acqua minerale calcica (> 200–300 mg/L di calcio), broccoli, rucola, cicoria e semi di sesamo.'
            : 'yogurt bianco, latte, kefir, Parmigiano in piccole porzioni, acqua minerale ricca di calcio (> 200–300 mg/L), broccoli, rucola, legumi e mandorle.'),
        '2. Vitamina D: esposizione moderata alla luce solare + controllo dei livelli nel sangue con il medico.',
        '3. Proteine sufficienti a ogni pasto e poco sale (il sodio in eccesso fa perdere più calcio con le urine!).',
        '4. Movimento con carico: camminata veloce e leggeri esercizi di forza 2 volte a settimana stimolano direttamente il tessuto osseo.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 23. Iron Deficiency / Anemia
  if (q.includes('ferro') || q.includes('anemi') || q.includes('ferritin')) {
    return {
      reply: [
        'Come migliorare l’assorbimento del ferro con l’alimentazione (da affiancare sempre al parere del medico se l’anemia è accertata):',
        '• Fonti di ferro vegetale (non-eme): lenticchie, ceci, fagioli, spinaci, radicchio verde, avena, semi di zucca e sesamo.',
        '• Trucco chiave — Vitamina C nello stesso pasto: aggiungi succo di limone sulle lenticchie/verdure, oppure peperoni, pomodori, kiwi o un’arancia nello stesso pasto → aumenta anche di 3–4 volte l’assorbimento del ferro vegetale!',
        '• Cosa allontanare dal pasto: tè, caffè e integratori di calcio riducono l’assorbimento del ferro; meglio consumarli almeno 1–2 ore prima o dopo.',
        '• Fonti animali (ferro eme, molto biodisponibile): pesce, carne magra e tuorlo d’uovo.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 24. Frozen Vegetables vs Fresh
  if (q.includes('surgelat') || q.includes('congelat')) {
    return {
      reply: [
        'Le verdure (e il pesce) surgelati al naturale sono un’ottima scelta pratica e sana!',
        '• Nutrizione: le verdure surgelate vengono raccolte mature e abbattute in poche ore, quindi mantengono vitamine, minerali e fibre pari (e a volte superiori!) a quelle fresche conservate diversi giorni in frigorifero.',
        '• Cosa controllare in etichetta: scegli buste con 100% verdure semplici (NOVA 1), evitando preparati già conditi con salse, olio di bassa qualità o molto sale.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 25. Avocado & Chia/Flax/Pumpkin Seeds
  if (q.includes('avocado') || q.includes('semi di chia') || q.includes('semi di lino') || q.includes('semi di zucca') || hasWord(q, 'semi')) {
    const lines: string[] = [];
    if (q.includes('avocado')) {
      lines.push('L’avocado è un frutto ricco di grassi buoni monoinsaturi (simili a quelli dell’olio EVO), fibre e potassio:');
      lines.push('• È alleato di cuore, colesterolo e sazietà e ha pochissimi carboidrati (impatto glicemico bassissimo).');
      lines.push('• Essendo calorico (~160 kcal/100g), la porzione equilibrata è circa 1/4 – 1/2 avocado (~50–70 g), riducendo di un cucchiaio l’olio del pasto.');
    }
    if (q.includes('chia') || q.includes('lino') || q.includes('zucca') || hasWord(q, 'semi')) {
      if (lines.length > 0) lines.push('');
      lines.push('Semi di chia, lino e zucca sono piccoli concentrati di fibra e grassi essenziali (1–2 cucchiaini al giorno):');
      lines.push('• Semi di lino: vanno sempre macinati al momento (interi attraversano l’intestino senza rilasciare gli omega-3 vegetali!).');
      lines.push('• Semi di chia: ricchi di omega-3 e fibra solubile — meglio ammollati in yogurt, latte o acqua per 15 minuti.');
      lines.push('• Semi di zucca e girasole (non salati): ottima fonte di magnesio, zinco e vitamina E su insalate e vellutate.');
    }
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 26. Shellfish / Prawns / Squid & Cholesterol
  if (q.includes('crostacei') || q.includes('gamber') || q.includes('calamar') || q.includes('polpo') || q.includes('cozze') || q.includes('vongole') || q.includes('molluschi')) {
    if (hasShellfishAllergy) {
      return {
        reply: 'Nel tuo profilo risulta un’allergia ai crostacei: evitali rigorosamente e fai attenzione anche a brodi di pesce, salse e fritture miste al ristorante.',
        allergenAlert: 'Allergene rilevato: Crostacei.',
      };
    }
    return {
      reply: [
        'Gamberi, calamari, polpo e molluschi sono spesso temuti per il colesterolo, ma le linee guida moderne (ESC/EAS) chiariscono bene il quadro:',
        '• Pur contenendo colesterolo alimentare (soprattutto gamberi e calamari), hanno pochissimi grassi saturi e apportano proteine magre, iodio e omega-3.',
        '• Polpo, seppie, cozze e vongole sono molto leggeri. Consumati ogni tanto (1 volta a settimana) cotti al vapore, alla griglia o in umido leggero — evitando fritture e salse ricche — rientrano serenamente nella Dieta Mediterranea.',
        hasHypertension ? '• Nota pressione: molluschi e crostacei sono naturalmente un po’ più ricchi di sodio, quindi non aggiungere sale in cottura.' : '',
      ]
        .filter(Boolean)
        .join('\n'),
      allergenAlert: '',
    };
  }

  // 27. Toasted Bread & Rice/Corn Cakes Myth
  if (q.includes('pane tostato') || q.includes('gallette') || q.includes('galletta')) {
    return {
      reply: [
        'Due falsi miti molto comuni su pane tostato e gallette:',
        '• Pane tostato vs pane fresco: tostare il pane fa evaporare solo un po’ d’acqua! Le calorie e i carboidrati restano esattamente identici (può solo risultare leggermente più digeribile).',
        '• Gallette di riso o mais: pesano poco (1 galletta ≈ 7–9 g ≈ 30 kcal), quindi sembrano "leggere", ma per 100 g hanno circa 80 g di carboidrati e un Indice Glicemico alto (~75–85) con scarsa sazietà.',
        '• Come usarle bene: non mangiarle da sole; abbina 2–3 gallette (meglio integrali o di grano saraceno) a una proteina e grassi buoni (hummus, ricotta, uovo o avocado) — oppure preferisci una fetta di pane integrale a lievitazione naturale.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 28. Sleep & Late Dinner
  if (q.includes('sonno') || q.includes('insonni') || q.includes('dormir') || q.includes('sera tardi') || q.includes('torno tardi')) {
    return {
      reply: [
        'Alimentazione, cena tardiva e qualità del sonno sono strettamente collegati:',
        '• Se torni tardi la sera: scegli una cena leggera e digeribile (es. vellutata di verdure + pesce al forno o 1–2 uova o ricotta fresca, oppure insalata + legumi passati + 1 fetta di pane integrale), evitando fritture, formaggi pesanti, grandi porzioni di pasta e alcol.',
        '• Per dormire meglio: evita caffè/tè dopo le 14–15, cena idealmente 2–3 ore prima di coricarti e concludi con una tisana calda rilassante (camomilla, melissa, tiglio).',
        '• L’alcol la sera può dare sonnolenza iniziale, ma frammenta il sonno profondo nella seconda metà della notte.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 29. Evening TV Mindless Snacking (distinct from sweet craving)
  if (q.includes('davanti alla tv') || q.includes('divano') || (q.includes('fame') && q.includes('sera'))) {
    return {
      reply: [
        'La fame sul divano davanti alla TV è quasi sempre abitudine o bisogno di relax dopo una lunga giornata:',
        '1. Verifica la cena: hai mangiato abbastanza verdure e proteine? Una cena troppo povera o solo carboidrati fa tornare fame dopo 2 ore.',
        '2. Cambia rituale: prepara una tisana calda profumata (finocchio, cannella, camomilla) e evita di portare pacchetti aperti sul divano.',
        '3. Se hai davvero un po’ di fame fisica, scegli una porzione definita in una ciotolina: bastoncini di finocchio/carota, 1 piccolo frutto o qualche cucchiaio di yogurt bianco' +
          (hasLactoseIntolerance ? ' senza lattosio/soia.' : '.'),
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 30. Gluten-Free Pasta (Celiac specifically)
  if ((q.includes('senza glutine') || hasCeliac) && q.includes('pasta')) {
    return {
      reply: [
        'Consigli pratici per scegliere bene la pasta senza glutine:',
        '• Attenzione alla pasta classica di solo mais e riso bianco: ha spesso poche fibre e un indice glicemico più alto rispetto alla pasta di grano.',
        '• Scelte migliori: pasta di grano saraceno, riso integrale, oppure pasta 100% di legumi (lenticchie rosse, ceci, piselli — ricchissima di proteine e fibre, con indice glicemico molto basso!).',
        '• Porzione indicativa: circa 70–80 g a crudo (anche 60 g a cena se associata a un secondo), cotta al dente e sempre preceduta da verdure + olio EVO.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 31. DASH Diet
  if (hasWord(q, 'dash')) {
    return {
      reply: [
        'La dieta DASH (Dietary Approaches to Stop Hypertension) è il modello alimentare più studiato insieme alla Dieta Mediterranea per abbassare naturalmente la pressione:',
        '• Pilastri quotidiani: abbondanti verdure e frutta (ricche di potassio e magnesio), cereali integrali, legumi, pesce, carni bianche, frutta secca non salata e latticini magri.',
        '• Cosa riduce: sale (< 5 g/giorno, idealmente 3–4 g), salumi, cibi ultra-processati, dolci zuccherati, carni rosse grasse e alcol.',
        '• Secondo gli studi ESH/SIIA, unita a 30 minuti di camminata quotidiana, può ridurre la pressione sistolica anche di 6–11 mmHg in modo del tutto naturale (sempre in affiancamento alle cure del medico).',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 32. Harvard Healthy Plate / Mediterranean Plate
  if (q.includes('harvard') || q.includes('piatto sano') || q.includes('piatto mediterraneo')) {
    return {
      reply: [
        'Il Piatto Sano (Harvard / modello Mediterraneo CREA) è il metodo visivo più semplice per bilanciare pranzo e cena senza pesare tutto al grammo:',
        '• 1/2 del piatto: verdure e ortaggi vari di stagione (crudi o cotti — le patate NON contano come verdura!).',
        '• 1/4 del piatto: cereali integrali (pasta integrale, farro, riso integrale/Venere, orzo, grano saraceno, pane integrale).',
        '• 1/4 del piatto: proteine sane a rotazione (legumi 3–4x/sett, pesce 2–3x, carni bianche 1–2x, uova 2–4/sett, formaggi freschi 1–2x, carne rossa max 1x).',
        '• Condimento e bevanda: olio extravergine di oliva a crudo, erbe/spezie al posto del sale, e acqua naturale.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 33. Budget-Friendly Healthy Weekly Shopping
  if (q.includes('spesa') || q.includes('spendere') || q.includes('economi') || q.includes('risparmi')) {
    return {
      reply: [
        'Mangiare bene secondo le linee guida CREA può essere anche molto economico! Ecco una spesa intelligente:',
        '• Proteine sane e convenienti: legumi secchi o in vetro (ceci, lenticchie, fagioli), uova, pesce azzurro (sgombro, alici, sardine freschi o surgelati), petto di pollo/tacchino.',
        '• Cereali base: fiocchi d’avena integrali, pasta integrale, riso integrale, orzo e farro.',
        '• Verdura e frutta: scegli sempre prodotti di stagione locali (costano la metà e hanno più nutrienti) + verdure surgelate al naturale come scorta anti-spreco.',
        '• Risparmio nascosto: tagliare bibite, merendine, snack confezionati e piatti pronti (NOVA 4) fa risparmiare molto nel carrello e migliora subito la qualità della settimana.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 34. Mediterranean Diet & Food Pyramid
  if (q.includes('dieta mediterranea') || q.includes('piramide alimentare') || q.includes('modello mediterraneo')) {
    return {
      reply: [
        'La Dieta Mediterranea (modello CREA / SINU riconosciuto dall’OMS) non è una dieta restrittiva, ma uno stile alimentare semplice e vario:',
        '• Ogni giorno: 2–3 porzioni di verdure di stagione, 2–3 di frutta fresca, cereali integrali (pane, pasta, farro, orzo, avena), olio extravergine d’oliva come grasso principale, acqua in abbondanza e poco sale (erbe e spezie).',
        '• A rotazione nella settimana: legumi 3–4 volte, pesce (soprattutto azzurro) 2–3 volte, carni bianche 1–2 volte, uova 2–4 a settimana, formaggi freschi 1–2 volte, frutta secca non salata (se non allergico).',
        '• Occasionali: carni rosse (max 1 volta a settimana), salumi, dolci e prodotti ultra-processati.',
        '• Parte integrante: movimento quotidiano, stagionalità e calma a tavola.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 35. Protein Needs & Over-65 / Muscle Preservation (SINU LARN)
  const isSingleFoodProteinQuestion =
    /quante\s+proteine\s+(ha|hanno|contiene|contengono|ci\s+sono\s+(in|nel|nella|nello|nei|negli|nelle))/.test(q);
  if (
    !isSingleFoodProteinQuestion &&
    (q.includes('fabbisogno proteic') ||
      q.includes('sarcopeni') ||
      q.includes('massa muscolare') ||
      q.includes('over 65') ||
      q.includes('65 anni') ||
      (q.includes('protein') &&
        (q.includes('quante') ||
          q.includes('giorno') ||
          q.includes('servono') ||
          q.includes('assumere') ||
          q.includes('anzian') ||
          q.includes('anni'))))
  ) {
    return {
      reply: [
        'Ecco i riferimenti SINU / LARN sul fabbisogno quotidiano di proteine (per persone senza patologie renali):',
        '• Adulto sano (18–64 anni): circa 0,9 g di proteine per kg di peso corporeo ideale al giorno.',
        '• Over 65 anni: circa 1,0–1,2 g per kg di peso al giorno, utili per proteggere la massa muscolare, la forza e l’autonomia (prevenzione della sarcopenia).',
        '• Come distribuirle bene: non concentrarle solo a cena — inserisci una piccola quota proteica anche a colazione (yogurt bianco/greco, latte o bevanda di soia, uovo o ricotta) e a pranzo/cena alternando legumi, pesce, uova, carni bianche e latticini freschi.',
        '\nNota di sicurezza: in caso di insufficienza renale cronica il fabbisogno proteico può essere diverso e va definito solo dal nefrologo o dal dietista.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 36. Weekly Meal Plan & CREA Rotation
  if (
    q.includes('piano settimanale') ||
    q.includes('menu della settimana') ||
    q.includes('menù della settimana') ||
    q.includes('organizzare i pasti') ||
    q.includes('organizzare la settimana') ||
    q.includes('rotazione')
  ) {
    return {
      reply: [
        'Organizzare la settimana in anticipo è il segreto più efficace per mangiare bene senza stress e senza sprechi:',
        '• Rotazione CREA dei secondi (14 pasti tra pranzi e cene): 3–4 volte legumi, 2–3 volte pesce, 2 volte uova, 2 volte formaggi freschi/ricotta, 2 volte carni bianche, max 1 volta carne rossa.',
        '• Usa la sezione "Diario → Piano settimanale LARN" di NutriSenso: crea automaticamente un menu settimanale vario di 7 giorni basato su LARN e CREA, già tarato sui tuoi obiettivi (diabete, ipertensione, gestione peso, colesterolo) e sui tuoi allergeni, con lista della spesa e possibilità di cambiare piatto.',
        '• Trucco pratico: prepara una base di verdure lavate/cotte e un cereale integrale (es. farro o orzo) la domenica o il mercoledì per assemblare i pasti in 10 minuti.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 37. General Legumes Guide (after bloating-specific check)
  if (q.includes('legum')) {
    return {
      reply: [
        'I legumi sono uno degli alimenti migliori della Dieta Mediterranea (linee guida CREA: almeno 3–4 porzioni a settimana):',
        '• Tutti i legumi sono ottimi, ma variare è l’ideale: lenticchie (soprattutto rosse decorticate, velocissime e digeribili), ceci, fagioli cannellini o borlotti, piselli, fave e lupini.',
        '• Porzione CREA: 50 g secchi oppure 150 g cotti (in barattolo di vetro ben sciacquati dal liquido di conserva per ridurre il sale).',
        '• Vantaggi clinici: indice glicemico molto basso (25–35), tanta fibra solubile che aiuta a ridurre il colesterolo LDL, proteine vegetali e grande sazietà.',
        '• Abbinamento classico: legumi + cereale integrale (es. pasta e ceci, riso integrale e lenticchie, zuppa di farro e fagioli) completano tutti gli aminoacidi essenziali.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 38. Nuts & Tree Nuts (with strict allergy check!)
  if (
    q.includes('frutta secca') ||
    hasWord(q, 'noci') ||
    hasWord(q, 'noce') ||
    q.includes('mandorl') ||
    q.includes('nocciol') ||
    q.includes('pistacch') ||
    q.includes('anacard') ||
    q.includes('arachid') ||
    q.includes('pinol')
  ) {
    if (hasNutAllergy) {
      return {
        reply: [
          'Attenzione: nel tuo profilo risulta un’allergia alla frutta a guscio o alle arachidi.',
          '• Evita rigorosamente noci, mandorle, nocciole, pistacchi, anacardi, pinoli e creme/pesti che li contengono (controlla sempre anche le tracce in etichetta).',
          '• Alternative sicure e nutrienti per grassi buoni e croccantezza: olio extravergine d’oliva, semi (es. zucca, girasole, lino o chia, se tollerati), olive non salate o ceci croccanti al forno.',
        ].join('\n'),
        allergenAlert: 'Allergene rilevato: Frutta a guscio / Arachidi.',
      };
    }
    return {
      reply: [
        'Noci, mandorle, nocciole e pistacchi al naturale sono un eccellente alleato di cuore, colesterolo e glicemia (linee guida CREA):',
        '• Porzione quotidiana consigliata: circa 30 g al giorno (una piccola manciata: es. 5–6 noci oppure 15–20 mandorle/nocciole/pistacchi).',
        '• Come sceglierli: sempre al naturale, non salati e non tostati nell’olio o zuccherati' +
          (hasHypertension ? ' (fondamentale per la pressione: i pistacchi/arachidi salati contengono molto sodio!).' : '.'),
        '• Perché funzionano così bene come spuntino: hanno pochissimi carboidrati, molti grassi buoni (omega-3 nelle noci!), fibre e magnesio, e abbinati a un frutto fresco rendono la glicemia molto più stabile.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 39. Ketogenic / Extreme Low-Carb Diet Balance
  if (q.includes('chetogenic') || hasWord(q, 'keto') || q.includes('chetosi') || q.includes('togliere i carboidrati')) {
    return {
      reply: [
        'Sulla dieta chetogenica (eliminazione quasi totale dei carboidrati), le società scientifiche italiane (CREA, SINU, SID/AMD) invitano a prudenza:',
        '• Pro: nel breve periodo può far calare peso e glicemia rapidamente, soprattutto per la riduzione calorica e dei carboidrati raffinati.',
        '• Contro e limiti: è difficile da mantenere nel tempo, riduce spesso fibre protettive (cereali integrali, legumi, frutta) utili al microbiota e può aumentare grassi saturi e colesterolo LDL se basata su carni grasse e formaggi.',
        hasDiabetes
          ? '• Sicurezza importante per il diabete: con insulina o alcuni farmaci orali (specie inibitori SGLT2) diete molto povere di carboidrati possono aumentare il rischio di ipoglicemia o chetoacidosi — NON iniziarla mai senza guida del diabetologo.'
          : '• Alternativa sostenibile: una Dieta Mediterranea moderata nei carboidrati integrali, ricca di verdure, legumi e olio EVO raggiunge ottimi risultati metabolici restando sicura e piacevole tutto l’anno.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 40. Potassium-Rich Foods & DASH Pressure Balance
  if (q.includes('potassio')) {
    return {
      reply: [
        'Il potassio è un minerale alleato della pressione arteriosa (modello DASH / ESH-SIIA) perché aiuta a controbilanciare l’effetto del sodio:',
        '• Dove trovarlo ogni giorno (CREA): verdure a foglia verde (spinaci, bietole, rucola), broccoli, finocchi, zucchine, pomodori, legumi (ceci, lenticchie, fagioli), patate con buccia, avocado, kiwi, banane e pesce azzurro.',
        '• Cottura intelligente: per evitare che il potassio si perda nell’acqua di bollitura, cuoci le verdure al vapore, in padella o mangiale crude.',
        '\nNota di sicurezza clinica: se soffri di insufficienza renale o assumi farmaci che trattengono il potassio (es. alcuni antipertensivi risparmiatori di potassio), chiedi sempre al medico la quantità sicura per te.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 41. Bar / Quick Italian Lunch (Tramezzino vs Panino)
  if (q.includes('tramezzin') || (q.includes('panino') && q.includes('bar')) || q.includes('pausa pranzo al bar')) {
    return {
      reply: [
        'Tra tramezzino e panino al bar per una pausa pranzo veloce c’è una grande differenza nutrizionale:',
        '• Tramezzino classico: usa pane in cassetta molto raffinato (spesso con zuccheri, oli/strutto e additivi) ed è farcito con abbondante maionese, tonno sott’olio o salumi — sazia poco e ha un impatto alto su glicemia, grassi saturi e sale.',
        '• Scelta migliore al bar: un panino integrale o ai cereali (o una focaccia semplice piccola) farcito con bresaola/tacchino al naturale o tonno/uovo/mozzarella leggera + abbondante verdura (pomodori, rucola, verdure grigliate) chiedendo zero o pochissima maionese.',
        hasCeliac ? '• Per la celiachia: chiedi insalatona + secondo semplice oppure opzioni certificate senza glutine confezionate.' : '',
      ]
        .filter(Boolean)
        .join('\n'),
      allergenAlert: '',
    };
  }

  return null;
}
