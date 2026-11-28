import { stripDiacriticsLower } from './nutriUtils';
import type { ChatMessage, UserProfile } from '../types/nutrition';

export interface ActiveChatContext {
  topicId: string | null;
  topicLabel: string;
  lastGlucoseValue: number | null;
  lastBp: { systolic: number; diastolic: number } | null;
  mealVariantCount: number;
}

const FOOD_TOPIC_IDS = new Set([
  'pizza',
  'uova',
  'pesce',
  'legumi',
  'yogurt',
  'formaggi',
  'pane',
  'pasta',
  'riso',
  'frutta',
  'frutta_secca',
  'carne',
]);

const TOPIC_DETECTORS: Array<{ id: string; label: string; ofLabel: string; patterns: string[] }> = [
  // 1. Concrete foods beat incidental condition mentions (e.g. "per il colesterolo le uova vanno bene?" -> uova)
  { id: 'pizza', label: 'la pizza', ofLabel: 'alla pizza', patterns: ['pizza', 'focaccia', 'pizzeria'] },
  { id: 'uova', label: 'le uova', ofLabel: 'alle uova', patterns: ['uova', 'uovo', 'frittata', 'omelette'] },
  { id: 'pesce', label: 'il pesce', ofLabel: 'al pesce', patterns: ['pesce', 'salmone', 'sgombro', 'tonno', 'merluzzo', 'orata', 'alici', 'sardine'] },
  { id: 'legumi', label: 'i legumi', ofLabel: 'ai legumi', patterns: ['legumi', 'ceci', 'lenticchie', 'fagioli', 'piselli', 'fave', 'hummus'] },
  { id: 'yogurt', label: 'lo yogurt / kefir', ofLabel: 'allo yogurt / kefir', patterns: ['yogurt', 'kefir', 'fiocchi di latte'] },
  { id: 'formaggi', label: 'i formaggi', ofLabel: 'ai formaggi', patterns: ['formaggi', 'ricotta', 'mozzarella', 'parmigiano', 'stracchino'] },
  { id: 'pane', label: 'il pane', ofLabel: 'al pane', patterns: ['pane', 'fette biscottate', 'gallette', 'grissini', 'piadina'] },
  { id: 'pasta', label: 'la pasta', ofLabel: 'alla pasta', patterns: ['pasta', 'spaghetti', 'penne', 'lasagne', 'gnocchi', 'tortellini'] },
  { id: 'riso', label: 'il riso', ofLabel: 'al riso', patterns: ['riso', 'risotto', 'basmati', 'venere'] },
  { id: 'frutta', label: 'la frutta', ofLabel: 'alla frutta', patterns: ['frutta', 'mela', 'pera', 'banana', 'anguria', 'melone', 'arancia', 'uva'] },
  { id: 'frutta_secca', label: 'la frutta secca', ofLabel: 'alla frutta secca', patterns: ['noci', 'mandorle', 'nocciole', 'pistacchi', 'frutta secca', 'burro di arachidi'] },
  { id: 'carne', label: 'la carne', ofLabel: 'alla carne', patterns: ['carne', 'pollo', 'tacchino', 'manzo', 'bistecca', 'salumi', 'prosciutto'] },
  // 2. Clinical vital signs & biomarkers beat meal-time words (e.g. "glicemia dopo pranzo" -> glicemia)
  { id: 'glicemia', label: 'la glicemia', ofLabel: 'alla glicemia', patterns: ['glicemia', 'glicema', 'mg/dl', 'glicemico', 'glicata', 'hba1c'] },
  { id: 'pressione', label: 'la pressione', ofLabel: 'alla pressione', patterns: ['pressione', 'mmhg', 'ipertensione', 'sistolica'] },
  { id: 'colesterolo', label: 'il colesterolo', ofLabel: 'al colesterolo', patterns: ['colesterolo', 'trigliceridi', 'ldl', 'hdl'] },
  // 3. Meal moments
  { id: 'colazione', label: 'la colazione', ofLabel: 'alla colazione', patterns: ['colazione'] },
  { id: 'pranzo', label: 'il pranzo', ofLabel: 'al pranzo', patterns: ['pranzo', 'pranso', 'piatto unico'] },
  { id: 'cena', label: 'la cena', ofLabel: 'alla cena', patterns: ['cena', 'stasera'] },
  { id: 'spuntino', label: 'lo spuntino', ofLabel: 'allo spuntino', patterns: ['spuntino', 'merenda'] },
];

export function extractActiveChatContext(chatHistory: ChatMessage[]): ActiveChatContext {
  const recent = chatHistory.slice(-8);
  let topicId: string | null = null;
  let topicLabel = '';
  let lastGlucoseValue: number | null = null;
  let lastBp: { systolic: number; diastolic: number } | null = null;
  let mealVariantCount = 0;

  // Walk newest -> oldest to capture the most recent concrete topic and vital reading
  for (let i = recent.length - 1; i >= 0; i--) {
    const msg = recent[i];
    const norm = stripDiacriticsLower(msg.content);

    if (msg.role === 'assistant' && norm.includes('piatto unico')) {
      mealVariantCount++;
    }

    const mGluc =
      norm.match(/\b(\d{2,3})\s*mg\/dl\b/) ||
      (norm.includes('glicemi') ? norm.match(/\b([4-9]\d|[1-4]\d{2})\b/) : null);
    // Prefer readings explicitly stated by the user rather than clinical threshold ranges mentioned by assistant
    if (msg.role === 'user' && lastGlucoseValue === null && mGluc) {
      const val = parseInt(mGluc[1], 10);
      if (val >= 35 && val <= 550) lastGlucoseValue = val;
    }

    const mBp = norm.match(/\b(8\d|9\d|1\d{2}|2[0-4]\d)\s*\/\s*([4-9]\d|1[0-4]\d)\b/);
    if (msg.role === 'user' && lastBp === null && mBp) {
      lastBp = { systolic: parseInt(mBp[1], 10), diastolic: parseInt(mBp[2], 10) };
    }

    if (!topicId && msg.role === 'user') {
      // Highest priority: explicit numeric vital sign in user's turn
      if (mBp && (norm.includes('pression') || norm.includes('mmhg') || norm.includes('/'))) {
        topicId = 'pressione';
        topicLabel = 'la pressione';
      } else if (mGluc && norm.includes('glicemi')) {
        topicId = 'glicemia';
        topicLabel = 'la glicemia';
      } else {
        for (const detector of TOPIC_DETECTORS) {
          if (detector.patterns.some((p) => norm.includes(p))) {
            topicId = detector.id;
            topicLabel = detector.label;
            break;
          }
        }
      }
    }
  }

  return { topicId, topicLabel, lastGlucoseValue, lastBp, mealVariantCount };
}

const TOPIC_FREQUENCY_AND_PORTION: Record<string, string[]> = {
  pizza: [
    'Per la pizza, la frequenza indicativa CREA è circa 1 volta a settimana come piatto unico conviviale:',
    '• Porzione standard: 1 pizza media (~280–320 g) semplice (Margherita, Marinara o Ortolana); se monitori la glicemia o il peso puoi iniziare con un’insalata verde e gustarne metà o 3/4 lasciando il cornicione più spesso.',
    '• Abbinala sempre ad acqua naturale (contiene già circa 3–4 g di sale!) e considera una breve camminata dopo cena.',
  ],
  uova: [
    'Per le uova, le linee guida CREA indicano 2–4 uova a settimana (equivalenti a 1–2 secondi piatti da 2 uova ciascuno).',
    '• Porzione standard CREA: 1 uovo medio (~50 g) · per un secondo piatto completo: 2 uova.',
    '• Se hai colesterolo alto o diabete: 2–3 uova a settimana vanno benissimo in una dieta povera di grassi saturi (pochi salumi, burro e formaggi stagionati).',
  ],
  pesce: [
    'Per il pesce, le linee guida CREA consigliano 2–3 porzioni a settimana (preferendo pesce azzurro come sgombro, alici, sardine o salmone).',
    '• Porzione standard CREA: 150 g fresco/surgelato (circa un filetto medio) oppure 50 g conservato al naturale (tonno/sgombro in vetro).',
  ],
  legumi: [
    'Per i legumi, il riferimento CREA è 3–4 porzioni a settimana (anche di più se segui uno stile vegetariano!).',
    '• Porzione standard CREA: 50 g secchi oppure 150 g cotti ben sciacquati (circa mezza scatola/barattolo standard).',
  ],
  formaggi: [
    'Per i formaggi, il riferimento CREA è 2–3 volte a settimana come secondo piatto (non in aggiunta a un altro secondo!).',
    '• Porzione CREA: 100 g per formaggi freschi (ricotta, mozzarella, fiocchi di latte) · 50 g per stagionati (Parmigiano, pecorino).',
  ],
  pane: [
    'Per il pane integrale a lievitazione naturale, la porzione standard CREA è 50 g (circa una fetta media o un piccolo panino).',
    '• Se accompagna un secondo + verdure (senza pasta/riso), 50–70 g sono una quota equilibrata; se hai già mangiato pasta o riso nello stesso pasto, meglio limitare o evitare il pane.',
  ],
  pasta: [
    'Per pasta o cereali integrali (farro, orzo, riso integrale), la porzione CREA di riferimento è 80 g a crudo.',
    '• Per un controllo più morbido di peso o glicemia (soprattutto la sera), 60–70 g al dente abbinati a molte verdure e a un secondo leggero sono l’ideale.',
  ],
  riso: [
    'Per il riso (meglio integrale, Venere o Basmati integrale), la porzione CREA è 80 g a crudo (60–70 g se abbinato a un secondo ricco o a cena).',
  ],
  frutta: [
    'Per la frutta fresca, il riferimento CREA è 2–3 porzioni al giorno da 150 g ciascuna (1 mela/pera/arancia media, 2 mandarini o 1 coppetta di frutti di bosco).',
  ],
  frutta_secca: [
    'Per la frutta secca al naturale (noci, mandorle, nocciole, pistacchi non salati), la porzione quotidiana CREA è 30 g al giorno (una piccola manciata: 5–6 noci o 15–20 mandorle).',
  ],
  carne: [
    'Frequenze CREA per la carne (porzione 100 g): carni bianche (pollo, tacchino, coniglio) 1–3 volte a settimana; carni rosse max 1 volta a settimana; salumi e carni lavorate il meno possibile (occasionali).',
  ],
  yogurt: [
    'Per yogurt bianco, yogurt greco o kefir senza zuccheri aggiunti, la porzione CREA è 125–150 g (1 vasetto), consumabile 1–2 volte al giorno.',
  ],
  glicemia: [
    'Ecco le porzioni standard CREA/LARN che aiutano a mantenere stabile la glicemia a ogni pasto:',
    '• Verdure di stagione: almeno 200 g a pranzo e 200 g a cena (metà piatto, da mangiare per prime).',
    '• Cereali integrali (pasta, farro, orzo, riso integrale): 60–70 g a crudo (oppure 50 g di pane integrale se mangi un secondo + verdure).',
    '• Proteine: legumi 150 g cotti (50 g secchi), pesce 150 g, carne magra 100 g, 2 uova oppure 100 g di ricotta fresca.',
    '• Condimento: 1 cucchiaio (10 g) di olio extravergine di oliva a crudo.',
  ],
  pressione: [
    'Ecco le porzioni CREA / DASH utili per tenere serena la pressione arteriosa:',
    '• Verdure e ortaggi ricchi di potassio: 200 g a pranzo e 200 g a cena + 2 porzioni di frutta fresca (150 g ciascuna).',
    '• Sale aggiunto: sotto i 5 g totali al giorno (meno di 1 cucchiaino raso, incluso quello nascosto nei cibi confezionati).',
    '• Legumi 150 g cotti (ben sciacquati se in vetro), pesce 150 g, olio EVO 1 cucchiaio a pasto.',
  ],
  colesterolo: [
    'Porzioni CREA / ESC utili per il controllo del colesterolo:',
    '• Avena/orzo e cereali integrali: 60–80 g · Legumi: 150 g cotti (3–4 volte/sett.) · Pesce azzurro: 150 g (2–4 volte/sett.).',
    '• Frutta secca al naturale (noci/mandorle): 20–30 g/giorno · Olio EVO: 1 cucchiaio a pasto al posto del burro.',
  ],
  pranzo: [
    'Porzioni di riferimento CREA per un pranzo equilibrato (modello Piatto Unico):',
    '• 200 g di verdure fresche o cotte · 60–80 g di cereali integrali a crudo (o 50–60 g di pane integrale) · 150 g di legumi cotti o pesce (oppure 100 g di carne bianca) · 1 cucchiaio di olio EVO.',
  ],
  cena: [
    'Porzioni di riferimento CREA per una cena leggera e digeribile:',
    '• 200 g di verdure cotte o crude · 1 secondo leggero (150 g pesce, 150 g legumi passati, 2 uova o 100 g ricotta/pollo) · 50 g di pane integrale (oppure 60 g di cereale integrale) · 1 cucchiaio di olio EVO.',
  ],
  colazione: [
    'Porzioni CREA per una colazione saziante:',
    '• 125–150 g yogurt bianco naturale (o 1 uovo / 60 g ricotta) · 35–40 g fiocchi d’avena o 50–60 g pane integrale · 1 frutto fresco (150 g) · 15 g frutta secca o semi.',
  ],
  spuntino: [
    'Porzioni CREA per uno spuntino equilibrato: 1 frutto fresco intero (150 g) + 15 g di frutta secca/semi, oppure 125 g di yogurt bianco naturale, oppure verdure croccanti con 50 g di crema di ceci.',
  ],
};

const TOPIC_COOKING_TIPS: Record<string, string[]> = {
  uova: [
    'Ecco i modi migliori e più digeribili per cucinare le uova (senza aggiungere grassi saturi):',
    '• Alla coque (3–4 min) o in camicia: albume ben cotto (più digeribile e sicuro) e tuorlo morbido che preserva vitamine e antiossidanti.',
    '• Sode (8–9 min): pratiche da portare al lavoro o da tagliare nell’insalata.',
    '• Strapazzate o frittata in padella antiaderente / al forno: con un solo cucchiaino di olio EVO e tante verdure (zucchine, spinaci, cipolla, asparagi) — evita burro e frittura.',
  ],
  pesce: [
    'I metodi di cottura migliori per il pesce (preservando gli omega-3 delicati):',
    '• Al cartoccio, al vapore o al forno a temperatura moderata (170–180 °C) con limone, origano, prezzemolo, pomodorini e un filo di olio EVO a crudo.',
    '• In padella con coperchio e un goccio d’acqua/vino bianco + erbe aromatiche: rapido, tenero e senza fumi di frittura.',
  ],
  legumi: [
    'Come preparare al meglio i legumi per renderli gustosi e digeribili:',
    '• Se secchi: ammollo 12–24 ore cambiando acqua, poi cottura lenta con alloro, rosmarino o alga kombu e sale solo a fine cottura.',
    '• Se in vetro: sciacquali molto bene sotto acqua corrente per eliminare il sale e gli oligosaccaridi del liquido di conserva.',
    '• Idee veloci: vellutata passata con olio EVO, hummus con limone, oppure saltati in padella con pomodorini e rosmarino.',
  ],
  carne: [
    'Per cucinare al meglio la carne magra (pollo, tacchino):',
    '• Preferisci piastra non bruciata, padella con limone/erbe aromatiche, forno o spezzatino leggero con verdure — evita croste carbonizzate, impanature fritte e salse ricche di burro.',
  ],
  pasta: [
    'Trucchi per cucinare al meglio la pasta (e ridurre il picco glicemico):',
    '• Cuocila sempre bene al dente (mai scotta: la cottura eccessiva alza l’indice glicemico!).',
    '• Condiscila con verdure di stagione + olio EVO a crudo + una fonte proteica (legumi, pesce o ricotta).',
  ],
};

/**
 * Resolves pronoun-dependent or elliptical follow-up turns in a multi-turn conversation
 * strictly deterministically (zero AI, zero hallucinations).
 */
export function resolveContextualFollowUp(params: {
  message: string;
  chatHistory: ChatMessage[];
  profile: UserProfile;
}): { reply: string; allergenAlert: string } | null {
  const { message, chatHistory, profile } = params;
  if (!chatHistory || chatHistory.length === 0) return null;

  const q = stripDiacriticsLower(message.trim());
  if (q.length === 0) return null;

  const ctx = extractActiveChatContext(chatHistory);
  const activeAllergens = new Set(profile.allergens);
  const hasDiabetes =
    profile.conditions.includes('diabete_t1') ||
    profile.conditions.includes('diabete_t2') ||
    profile.conditions.includes('diabete_gestazionale') ||
    profile.conditions.includes('insulino_resistenza') ||
    profile.goals.includes('stabilita_glicemica');
  const hasHypertension =
    profile.conditions.includes('ipertensione') ||
    profile.goals.includes('controllo_pressione');
  const hasLactoseIntolerance =
    activeAllergens.has('lattosio') || activeAllergens.has('latte');
  const hasCeliac = profile.conditions.includes('celiachia') || activeAllergens.has('glutine');

  const wordCount = q.split(/\s+/).filter(Boolean).length;

  // Detect if message ALREADY introduces a standalone topic — if so, let the main engine handle it directly
  const mentionsNewFoodOrCondition =
    /\b(colazion|pranz|cen[ae]\b|stasera|spuntin|merend|uov[ao]\b|pesce|salmon|sgombr|tonn[oi]\b|merluzz|orat|branzin|alici|legum|ceci\b|lenticch|fagiol|pisell|pan[ei]\b|fette|gallett|past[ae]\b|ris[oi]\b|frutt[ao]|formagg|ricott|mozzarell|parmigian|yogurt|kefir|carn[ei]\b|poll[oi]\b|tacchin|manz[oi]\b|salum|affettat|bresaol|prosciutt|insaccat|olio\b|evo\b|burro\b|pression|glicem|diabet|colesterol|triglicerid|tiroid|refluss|calcol|diverticol|diarre|stitic|microond|gelat|pizz|sushi|aperitiv|mensa|bar\b|spesa\b|organizz|batch|piano\b|settimanale|rotazion|caff[eè]|vino\b|alcol|birr|cioccolat|surgelat|acqu[ae]\b|tisan|dolcificant|stevia|eritritol|miele\b|zuccher|latt[ei]\b|soia\b|avena\b|sport|allen|cammin|anzian|sarcopen|gravidanz|incint|fegat|steatos|uric|gott|ferro\b|ferritin|anemi|vitamin|calcio\b|osteoporos|b12\b|celiach|glutin|lattos|etichett|friggitric|vapor|cottur|amid[oi]\b|insulina|statin|pompelm|farmac|verdur|patat|digiun|chetogen|keto\b|fame nervos|analisi|nichel|nickel|autogrill|autostrad|viaggi|treno|aereo)/i.test(
      q,
    );

  // 1. Follow-up reassurance / "Devo preoccuparmi o fare qualcosa subito?" after a glucose or BP reading
  if (
    !mentionsNewFoodOrCondition &&
    (q.includes('preoccupar') ||
      q.includes('cosa faccio') ||
      q.includes('fare qualcosa') ||
      q.includes('e grave') ||
      q.includes('è grave') ||
      q.includes('devo andare') ||
      q.includes('che faccio'))
  ) {
    if (ctx.topicId === 'glicemia' && ctx.lastGlucoseValue !== null) {
      const val = ctx.lastGlucoseValue;
      if (val < 70) {
        return {
          reply: [
            `Con la glicemia a ${val} mg/dL (ipoglicemia) sì, va corretta subito con calma:`,
            '• Applica la Regola del 15: 15 g di zuccheri semplici (es. mezzo bicchiere di succo o 3 bustine di zucchero in acqua), riposa 15 minuti e rimisura.',
            '• Se hai sintomi importanti (confusione, svenimento) o il valore non risale, chiedi aiuto subito o chiama il 112/118.',
          ].join('\n'),
          allergenAlert: '',
        };
      }
      if (val >= 250) {
        return {
          reply: [
            `Con una glicemia a ${val} mg/dL serve attenzione:`,
            '• Bevi acqua naturale, evita cibi zuccherati o attività fisica intensa e segui il piano che ti ha lasciato il diabetologo.',
            '• Se avverti nausea, vomito, dolore addominale, respiro affannoso o il valore resta sopra 250 mg/dL, contatta subito il medico o il 112/118.',
          ].join('\n'),
          allergenAlert: '',
        };
      }
      if (val > 180) {
        return {
          reply: [
            `Con ${val} mg/dL non serve andare nel panico, ma è un segnale utile da gestire con calma:`,
            '• Bevi un bicchiere d’acqua e, se ti senti bene, fai una passeggiata tranquilla di 15–20 minuti (aiuta naturalmente i muscoli ad assorbire il glucosio).',
            '• Annota il valore e cosa hai mangiato nel Diario: se gli episodi sopra 180 mg/dL si ripetono spesso, mostrali al medico o al diabetologo.',
            '\nNutriSenso non modifica mai farmaci o dosi di insulina.',
          ].join('\n'),
          allergenAlert: '',
        };
      }
      return {
        reply: [
          `Con la glicemia a ${val} mg/dL non c’è alcuna emergenza — è un valore lievemente sopra il target ottimale (o nella fascia accettabile post-pasto fino a 160–180 mg/dL secondo le indicazioni SID/AMD per molti adulti).`,
          '• Cosa puoi fare di semplice adesso: bevi un bicchiere d’acqua naturale e, se ti va, fai 10–15 minuti di camminata leggera dopo il pasto.',
          '• Al prossimo pasto parti da una bella porzione di verdure con olio EVO e tieni i carboidrati in versione integrale.',
          '• Continua a registrare l’andamento nella scheda "Glicemia": conta la tendenza nel tempo, non un singolo numero isolato.',
        ].join('\n'),
        allergenAlert: '',
      };
    }

    if (ctx.topicId === 'pressione' && ctx.lastBp !== null) {
      const { systolic, diastolic } = ctx.lastBp;
      if (systolic >= 180 || diastolic >= 120) {
        return {
          reply: `Con ${systolic}/${diastolic} mmHg sì, serve prudenza immediata: rimani seduto a riposo, rimisura dopo 5 minuti e contatta subito il medico o il 112/118 se il valore resta così alto o hai sintomi (dolore al petto, affanno, forte mal di testa, disturbi visivi).`,
          allergenAlert: '',
        };
      }
      if (systolic >= 140 || diastolic >= 90) {
        return {
          reply: [
            `Un singolo valore di ${systolic}/${diastolic} mmHg senza sintomi non è un’emergenza:`,
            '• Riposa seduto 5 minuti in silenzio e ripeti la misurazione per verificare se scende.',
            '• Registra la misura nella scheda "Pressione" e controlla l’andamento su 5–7 giorni (mattina e sera): se la media domiciliare resta sopra 135/85 mmHg, portala al tuo medico senza modificare i farmaci da solo.',
          ].join('\n'),
          allergenAlert: '',
        };
      }
      return {
        reply: `Con ${systolic}/${diastolic} mmHg non devi preoccuparti: è un valore nella norma domiciliare. Continua con le buone abitudini (poco sale, verdure, camminata quotidiana) e le misurazioni periodiche.`,
        allergenAlert: '',
      };
    }
  }

  // 2. Follow-up: "Quante a settimana?" / "Quanto ne posso mangiare?" / "Che porzione?"
  if (
    !mentionsNewFoodOrCondition &&
    wordCount <= 9 &&
    ctx.topicId &&
    TOPIC_FREQUENCY_AND_PORTION[ctx.topicId] &&
    (q.includes('quante') ||
      q.includes('quanto') ||
      q.includes('quanta') ||
      q.includes('porzion') ||
      q.includes('settimana') ||
      q.includes('spesso') ||
      q.includes('esattamente'))
  ) {
    const ofLabel =
      TOPIC_DETECTORS.find((d) => d.id === ctx.topicId)?.ofLabel || `a ${ctx.topicLabel}`;
    return {
      reply: [
        `Riguardo ${ofLabel}:`,
        ...TOPIC_FREQUENCY_AND_PORTION[ctx.topicId],
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 3. Follow-up: "E come le cucino meglio?" / "Come lo preparo?"
  if (
    !mentionsNewFoodOrCondition &&
    wordCount <= 9 &&
    ctx.topicId &&
    TOPIC_COOKING_TIPS[ctx.topicId] &&
    (q.includes('cucin') || q.includes('prepar') || q.includes('cottur') || q.includes('come le ') || q.includes('come li ') || q.includes('come lo '))
  ) {
    return {
      reply: TOPIC_COOKING_TIPS[ctx.topicId].join('\n'),
      allergenAlert: '',
    };
  }

  // 4. Follow-up: "Posso abbinarle agli spinaci?" / "Con cosa lo abbino?" (ONLY for concrete food topics!)
  if (
    !mentionsNewFoodOrCondition &&
    ctx.topicId &&
    FOOD_TOPIC_IDS.has(ctx.topicId) &&
    (q.includes('abbinar') || q.includes('abbino') || q.includes('insieme a') || q.includes('con gli ') || q.includes('con le ') || q.includes('con la ') || q.includes('con il '))
  ) {
    const mentionsSpinachOrVeg =
      q.includes('spinac') ||
      q.includes('zucchin') ||
      q.includes('insalat') ||
      q.includes('broccol') ||
      q.includes('pomodor') ||
      q.includes('verdur') ||
      q.includes('carciof') ||
      q.includes('asparag') ||
      q.includes('finocch');
    if (mentionsSpinachOrVeg) {
      return {
        reply: [
          `Sì, abbinare ${ctx.topicLabel} con quelle verdure è un’ottima scelta equilibrata!`,
          '• Le fibre e i polifenoli della verdura migliorano sazietà, digestione e stabilità glicemica.',
          q.includes('spinac')
            ? '• Piccolo trucco per gli spinaci: aggiungi qualche goccia di limone (vitamina C) per assorbire meglio il ferro vegetale e cuocili velocemente al vapore o in padella.'
            : '• Condisci con 1 cucchiaio di olio extravergine di oliva a crudo e spezie/erbe aromatiche al posto del sale in eccesso.',
          hasCeliac
            ? '• Per completare il Piatto Unico aggiungi una piccola porzione di cereale senza glutine (riso integrale, grano saraceno o pane certificato GF).'
            : '• Per completare il Piatto Unico aggiungi 1 fetta di pane integrale (50 g) o una piccola quota di cereali integrali.',
        ].join('\n'),
        allergenAlert: '',
      };
    }

    return {
      reply: [
        `Per abbinare bene ${ctx.topicLabel} secondo il Piatto Unico Mediterraneo (CREA):`,
        '• Aggiungi sempre una generosa porzione di verdure di stagione (crude o cotte al vapore/padella) + olio extravergine d’oliva a crudo.',
        '• Bilancia con l’elemento complementare: se è una proteina (uova, pesce, legumi, formaggio), affianca 1 fetta di pane integrale o 60–70 g di cereale integrale; se è un cereale (pasta, riso, pane), affianca legumi, pesce, uova o verdure ricche.',
        hasDiabetes ? '• Nota glicemia: iniziare il pasto dalle verdure riduce sensibilmente il picco glicemico.' : '',
      ]
        .filter(Boolean)
        .join('\n'),
      allergenAlert: '',
    };
  }

  // 5. Follow-up: "Un'altra idea?" / "Altro esempio?" / "Alternativa?"
  if (
    !mentionsNewFoodOrCondition &&
    ctx.topicId &&
    (q.includes('altra idea') ||
      q.includes('altre idee') ||
      q.includes('un altra') ||
      q.includes('un’altra') ||
      q.includes('altro esempio') ||
      q.includes('altre opzion') ||
      q.includes('cos altro') ||
      q.includes('cos’altro') ||
      q.includes('cosa altro') ||
      q.includes('alternativ') ||
      q.includes('non mi piace'))
  ) {
    if (ctx.topicId === 'colazione' || ctx.topicId === 'yogurt') {
      const dairyAlt = hasLactoseIntolerance
        ? 'bevanda di soia senza zuccheri con fiocchi d’avena e 1 frutto fresco'
        : 'latte parzialmente scremato o ricotta fresca su pane integrale con cannella e 1 frutto';
      const eggAlt = activeAllergens.has('uova')
        ? 'pane integrale tostato con hummus di ceci e pomodorini'
        : '1 uovo alla coque o strapazzato con pane integrale e pomodorini';
      return {
        reply: [
          'Ecco 3 valide alternative senza yogurt per una colazione equilibrata e saziante:',
          `1. Dolce leggera: ${dairyAlt}.`,
          `2. Salata mediterranea: ${eggAlt}.`,
          '3. Veloce: pane integrale a lievitazione naturale (o fette integrali senza zuccheri) con 1 cucchiaio di crema 100% frutta secca/semi + 1 frutto fresco di stagione + caffè/tè senza zucchero.',
        ].join('\n'),
        allergenAlert: '',
      };
    }

    if (ctx.topicId === 'pranzo' || ctx.topicId === 'cena') {
      const carb = hasCeliac ? 'riso Venere o grano saraceno' : 'farro o pasta integrale (70 g)';
      const ideas = [
        `• Opzione A (veloce): insalatona di ceci o lenticchie + ${carb} + pomodorini, rucola e olio EVO.`,
        `• Opzione B (mare): filetto di sgombro o merluzzo al forno con zucchine e patate lesse (al posto del pane) + limone e prezzemolo.`,
        `• Opzione C (leggera): frittata al forno con erbette/zucchine (o ricotta fresca con erba cipollina) + insalata croccante + 1 fetta di pane integrale.`,
      ];
      return {
        reply: [`Ecco altre idee equilibrate per ${ctx.topicLabel} (modello Piatto Unico CREA):`, ...ideas].join('\n'),
        allergenAlert: '',
      };
    }

    return {
      reply: [
        `Se preferisci variare rispetto a ${ctx.topicLabel}, puoi ruotare tra le altre famiglie CREA della settimana:`,
        '• Proteine: legumi (3–4x), pesce azzurro (2–3x), uova (2–4/sett), carni bianche (1–2x), ricotta/formaggi freschi (1–2x) o tofu al naturale.',
        '• Carboidrati: avena, farro, orzo, riso integrale/Venere, grano saraceno, pane integrale a lievitazione naturale.',
        hasHypertension ? '• Scegli sempre versioni al naturale, non affumicate e con poco sale.' : '',
      ]
        .filter(Boolean)
        .join('\n'),
      allergenAlert: '',
    };
  }

  // 6. Follow-up: "Ma va bene anche la sera?" / "Anche a cena?" / "Di sera?"
  if (
    !mentionsNewFoodOrCondition &&
    wordCount <= 9 &&
    ctx.topicId &&
    (q.includes('la sera') ||
      q.includes('di sera') ||
      q.includes('va bene anche') ||
      q.includes('anche alla sera') ||
      q.includes('anche al mattino'))
  ) {
    const isEvening = q.includes('sera');
    return {
      reply: [
        isEvening
          ? `Sì, riguardo ${TOPIC_DETECTORS.find((d) => d.id === ctx.topicId)?.ofLabel || ctx.topicLabel}, vale lo stesso principio anche la sera con una piccola accortezza in più:`
          : `Sì, riguardo ${TOPIC_DETECTORS.find((d) => d.id === ctx.topicId)?.ofLabel || ctx.topicLabel}, puoi adattarlo tranquillamente anche in quel momento della giornata:`,
        isEvening
          ? '• A cena scegli porzioni leggermente più morbide di carboidrati (es. 50–60 g di pane o cereali integrali) abbinati a tante verdure cotte o crude e a una proteina facile da digerire (pesce, legumi passati, uova o carne bianca).'
          : '• Mantieni l’equilibrio tra fibre, proteine e una piccola quota di carboidrati integrali senza zuccheri aggiunti.',
        hasDiabetes
          ? '• Per la glicemia serale aiuta molto cenare almeno 2–3 ore prima di dormire e, se possibile, fare 10 minuti di camminata leggera dopo cena.'
          : '• Cerca di cenare con calma almeno 2–3 ore prima di coricarti per favorire digestione e riposo.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  return null;
}
