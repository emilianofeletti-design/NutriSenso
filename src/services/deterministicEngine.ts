import {
  ALLERGEN_CATALOG,
  CREA_GROUP_LABELS,
  HEALTH_CONDITIONS,
  OFFLINE_CREA_FOODS,
  evaluateProductAlerts,
} from '../data/italianFoods';
import type {
  CreaFoodItem,
  GlucoseReading,
  GlycemicImpact,
  MealEntry,
  MealType,
  OpenFoodFactsProduct,
  QualityTier,
  UserProfile,
} from '../types/nutrition';

export interface SelectedMealFood {
  food: CreaFoodItem;
  grams: number;
}

export interface DeterministicMealEvaluation {
  title: string;
  qualityTier: QualityTier;
  novaGroup: number;
  creaGroups: string[];
  carbsGrams: number;
  fiberGrams: number;
  sugarsGrams: number;
  proteinGrams: number;
  fatGrams: number;
  glycemicImpact: GlycemicImpact;
  allergenWarnings: string[];
  insight: string;
}

function categoryToCreaGroup(category: CreaFoodItem['category']): string {
  switch (category) {
    case 'Cereali integrali e Pasta':
      return 'cereali_integrali';
    case 'Legumi':
      return 'legumi';
    case 'Verdure e Ortaggi':
      return 'verdure';
    case 'Frutta fresca':
      return 'frutta';
    case 'Pesce e Proteine':
      return 'proteine';
    case 'Latte e Derivati':
      return 'latticini';
    case 'Olio e Frutta secca':
      return 'olio_evo';
    default:
      return 'verdure';
  }
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

interface KeywordFoodRule {
  keywords: string[];
  carbs: number;
  fiber: number;
  sugars: number;
  protein: number;
  fat: number;
  gi: number;
  nova: 1 | 2 | 3 | 4;
  creaGroup: string;
  allergens: string[];
}

const FREE_TEXT_FOOD_RULES: KeywordFoodRule[] = [
  {
    keywords: ['pasta integrale', 'spaghetti integrali', 'penne integrali', 'farro', 'orzo'],
    carbs: 52,
    fiber: 6.2,
    sugars: 2.4,
    protein: 11,
    fat: 2,
    gi: 45,
    nova: 1,
    creaGroup: 'cereali_integrali',
    allergens: ['glutine'],
  },
  {
    keywords: ['pasta', 'spaghetti', 'penne', 'fusilli', 'lasagne', 'gnocchi'],
    carbs: 58,
    fiber: 2.5,
    sugars: 2.5,
    protein: 10,
    fat: 1.5,
    gi: 55,
    nova: 1,
    creaGroup: 'cereali_integrali',
    allergens: ['glutine'],
  },
  {
    keywords: ['riso integrale', 'riso venere', 'riso rosso', 'basmati'],
    carbs: 56,
    fiber: 3.2,
    sugars: 0.8,
    protein: 6,
    fat: 2,
    gi: 50,
    nova: 1,
    creaGroup: 'cereali_integrali',
    allergens: [],
  },
  {
    keywords: ['riso', 'risotto'],
    carbs: 62,
    fiber: 1.0,
    sugars: 0.6,
    protein: 5.5,
    fat: 2,
    gi: 70,
    nova: 1,
    creaGroup: 'cereali_integrali',
    allergens: [],
  },
  {
    keywords: ['pizza', 'focaccia', 'piadina'],
    carbs: 75,
    fiber: 3.5,
    sugars: 4.5,
    protein: 18,
    fat: 14,
    gi: 72,
    nova: 3,
    creaGroup: 'cereali_integrali',
    allergens: ['glutine', 'latte', 'lattosio'],
  },
  {
    keywords: ['pane integrale', 'fette integrali'],
    carbs: 23,
    fiber: 3.4,
    sugars: 1.2,
    protein: 4.5,
    fat: 1,
    gi: 52,
    nova: 3,
    creaGroup: 'cereali_integrali',
    allergens: ['glutine'],
  },
  {
    keywords: ['pane', 'panino', 'toast', 'cracker', 'grissini'],
    carbs: 32,
    fiber: 1.6,
    sugars: 1.8,
    protein: 5,
    fat: 1.5,
    gi: 70,
    nova: 3,
    creaGroup: 'cereali_integrali',
    allergens: ['glutine'],
  },
  {
    keywords: ['avena', 'porridge', 'grano saraceno', 'quinoa'],
    carbs: 26,
    fiber: 4.2,
    sugars: 0.8,
    protein: 6,
    fat: 2.5,
    gi: 45,
    nova: 1,
    creaGroup: 'cereali_integrali',
    allergens: [],
  },
  {
    keywords: ['ceci', 'lenticchie', 'fagioli', 'piselli', 'fave', 'hummus', 'legumi'],
    carbs: 24,
    fiber: 8.2,
    sugars: 1.5,
    protein: 10.5,
    fat: 2.2,
    gi: 28,
    nova: 1,
    creaGroup: 'legumi',
    allergens: [],
  },
  {
    keywords: [
      'insalata',
      'verdure',
      'zucchine',
      'broccoli',
      'spinaci',
      'finocchi',
      'pomodor',
      'rucola',
      'asparagi',
      'carote',
      'melanzane',
      'peperoni',
      'cavolfiore',
      'minestrone',
      'vellutata',
    ],
    carbs: 5.5,
    fiber: 4.8,
    sugars: 3.2,
    protein: 3,
    fat: 0.5,
    gi: 15,
    nova: 1,
    creaGroup: 'verdure',
    allergens: [],
  },
  {
    keywords: ['patate', 'patata', 'pure'],
    carbs: 32,
    fiber: 3.0,
    sugars: 1.5,
    protein: 3.8,
    fat: 0.4,
    gi: 75,
    nova: 1,
    creaGroup: 'verdure',
    allergens: [],
  },
  {
    keywords: ['mela', 'pera', 'arancia', 'mirtilli', 'frutti di bosco', 'fragole', 'kiwi', 'banana', 'frutta', 'fichi'],
    carbs: 16,
    fiber: 3.4,
    sugars: 13.5,
    protein: 1,
    fat: 0.3,
    gi: 36,
    nova: 1,
    creaGroup: 'frutta',
    allergens: [],
  },
  {
    keywords: ['pesce', 'salmone', 'tonno', 'sgombro', 'branzino', 'orata', 'merluzzo', 'alici', 'sardine'],
    carbs: 0.5,
    fiber: 0,
    sugars: 0,
    protein: 28,
    fat: 9,
    gi: 0,
    nova: 1,
    creaGroup: 'pesce',
    allergens: ['pesce'],
  },
  {
    keywords: ['pollo', 'tacchino', 'uova', 'uovo', 'frittata', 'carne', 'tofu'],
    carbs: 0.8,
    fiber: 0,
    sugars: 0.3,
    protein: 22,
    fat: 6,
    gi: 0,
    nova: 1,
    creaGroup: 'proteine',
    allergens: [],
  },
  {
    keywords: ['yogurt', 'ricotta', 'latte', 'formaggio', 'mozzarella', 'parmigiano', 'stracchino'],
    carbs: 5,
    fiber: 0,
    sugars: 4.5,
    protein: 12,
    fat: 6,
    gi: 20,
    nova: 1,
    creaGroup: 'latticini',
    allergens: ['latte', 'lattosio'],
  },
  {
    keywords: ['olio', 'evo', 'avocado'],
    carbs: 0,
    fiber: 0.5,
    sugars: 0,
    protein: 0,
    fat: 10,
    gi: 0,
    nova: 2,
    creaGroup: 'olio_evo',
    allergens: [],
  },
  {
    keywords: ['noci', 'mandorle', 'nocciole', 'pistacchi', 'frutta secca'],
    carbs: 2,
    fiber: 2.8,
    sugars: 1.0,
    protein: 5.5,
    fat: 17,
    gi: 15,
    nova: 1,
    creaGroup: 'frutta_secca',
    allergens: ['frutta_a_guscio'],
  },
  {
    keywords: ['merendina', 'biscotti', 'cornetto', 'brioche', 'torta', 'gelato', 'cioccolato', 'nutella', 'dolce', 'patatine', 'wurstel', 'bibita', 'succo'],
    carbs: 38,
    fiber: 1.2,
    sugars: 22,
    protein: 4,
    fat: 14,
    gi: 72,
    nova: 4,
    creaGroup: 'cereali_integrali',
    allergens: ['glutine', 'latte', 'lattosio'],
  },
];

function getActiveAllergenIds(profile: UserProfile): Set<string> {
  const active = new Set(profile.allergens);
  if (profile.conditions.includes('celiachia')) {
    active.add('glutine');
  }
  return active;
}

function hasDiabetesCondition(profile: UserProfile): boolean {
  return (
    profile.conditions.includes('diabete_t1') ||
    profile.conditions.includes('diabete_t2') ||
    profile.conditions.includes('diabete_gestazionale') ||
    profile.conditions.includes('insulino_resistenza')
  );
}

function detectAllergensFromIdsAndText(
  allergenIds: string[],
  freeText: string,
  profile: UserProfile,
): string[] {
  const activeAllergens = getActiveAllergenIds(profile);
  const warnings: string[] = [];
  const normText = normalizeText(freeText);

  for (const allergenId of activeAllergens) {
    const def = ALLERGEN_CATALOG.find((a) => a.id === allergenId);
    if (!def) continue;
    const directHit = allergenIds.includes(allergenId);
    const keywordHit =
      normText.length > 0 &&
      def.keywords.some((kw) => normText.includes(normalizeText(kw)));

    if (directHit || keywordHit) {
      warnings.push(`Allergene da verificare: ${def.label}`);
    }
  }
  return Array.from(new Set(warnings));
}

/**
 * 100% Deterministic Meal Evaluator based on selected CREA reference foods
 * and/or Italian meal description. Zero external API or LLM calls.
 */
export function evaluateDeterministicMeal(params: {
  selectedItems: SelectedMealFood[];
  description: string;
  mealType: MealType;
  manualCarbs?: number | null;
  profile: UserProfile;
}): DeterministicMealEvaluation {
  const { selectedItems, description, mealType, manualCarbs, profile } = params;

  let carbs = 0;
  let fiber = 0;
  let sugars = 0;
  let protein = 0;
  let fat = 0;
  let weightedGiNumerator = 0;
  let maxNova = 1;
  const creaGroupsSet = new Set<string>();
  const detectedAllergenIds = new Set<string>();

  if (selectedItems.length > 0) {
    for (const item of selectedItems) {
      const factor = Math.max(0, item.grams) / 100;
      const itemCarbs = item.food.carbsPer100g * factor;
      carbs += itemCarbs;
      fiber += item.food.fiberPer100g * factor;
      sugars += item.food.sugarsPer100g * factor;
      protein += item.food.proteinPer100g * factor;
      fat += item.food.fatPer100g * factor;
      weightedGiNumerator += itemCarbs * item.food.glycemicIndex;
      maxNova = Math.max(maxNova, item.food.novaGroup);

      if (item.food.id === 'sgombro_fresco' || item.food.id === 'branzino_orata') {
        creaGroupsSet.add('pesce');
      } else if (item.food.id === 'noci_sgusciate' || item.food.id === 'mandorle_naturali') {
        creaGroupsSet.add('frutta_secca');
      } else {
        creaGroupsSet.add(categoryToCreaGroup(item.food.category));
      }

      for (const a of item.food.allergens) {
        detectedAllergenIds.add(a);
      }
    }
  } else if (description.trim().length > 0) {
    const normDesc = normalizeText(description);
    const matchedGroups = new Set<string>();

    for (const rule of FREE_TEXT_FOOD_RULES) {
      if (rule.keywords.some((kw) => normDesc.includes(normalizeText(kw)))) {
        // Avoid double-counting overlapping pasta/pane rules
        const key = `${rule.creaGroup}:${rule.nova}`;
        if (matchedGroups.has(key)) continue;
        matchedGroups.add(key);

        carbs += rule.carbs;
        fiber += rule.fiber;
        sugars += rule.sugars;
        protein += rule.protein;
        fat += rule.fat;
        weightedGiNumerator += rule.carbs * rule.gi;
        maxNova = Math.max(maxNova, rule.nova);
        creaGroupsSet.add(rule.creaGroup);
        for (const a of rule.allergens) {
          detectedAllergenIds.add(a);
        }
      }
    }

    if (matchedGroups.size === 0) {
      // Conservative Mediterranean default if unrecognized free text
      carbs = mealType === 'spuntino' ? 18 : 38;
      fiber = mealType === 'spuntino' ? 3 : 5.5;
      sugars = mealType === 'spuntino' ? 8 : 5;
      protein = mealType === 'spuntino' ? 5 : 16;
      fat = mealType === 'spuntino' ? 4 : 9;
      weightedGiNumerator = carbs * 45;
      creaGroupsSet.add('verdure');
    }
  }

  if (manualCarbs !== null && manualCarbs !== undefined && Number.isFinite(manualCarbs)) {
    const prevCarbs = carbs;
    carbs = Math.max(0, Math.min(400, manualCarbs));
    if (prevCarbs > 0) {
      weightedGiNumerator = (weightedGiNumerator / prevCarbs) * carbs;
    } else {
      weightedGiNumerator = carbs * 50;
    }
  }

  carbs = round1(carbs);
  fiber = round1(fiber);
  sugars = round1(sugars);
  protein = round1(protein);
  fat = round1(fat);

  const avgGi = carbs > 0 ? weightedGiNumerator / carbs : 0;
  // Effective glycemic load accounts for fiber, protein, and healthy fats slowing absorption
  const rawGlycemicLoad = (carbs * avgGi) / 100;
  const mitigation = Math.min(8, fiber * 0.45 + protein * 0.08 + fat * 0.1);
  const effectiveGl = Math.max(0, rawGlycemicLoad - mitigation);

  let glycemicImpact: GlycemicImpact = 'basso';
  if (effectiveGl >= 20 || sugars >= 18) {
    glycemicImpact = 'alto';
  } else if (effectiveGl >= 11 || (carbs >= 40 && fiber < 4)) {
    glycemicImpact = 'moderato';
  }

  const creaGroups = Array.from(creaGroupsSet).slice(0, 8);
  const hasPlantFiberBase =
    creaGroups.includes('verdure') ||
    creaGroups.includes('legumi') ||
    creaGroups.includes('frutta') ||
    fiber >= 6;

  let qualityTier: QualityTier = 'equilibrato';
  if (maxNova === 4 || sugars >= 20) {
    qualityTier = 'occasionale';
  } else if (maxNova <= 2 && hasPlantFiberBase && sugars < 15 && (creaGroups.length >= 2 || fiber >= 5)) {
    qualityTier = 'ottimo';
  }

  const allergenWarnings = detectAllergensFromIdsAndText(
    Array.from(detectedAllergenIds),
    description,
    profile,
  );

  // Build deterministic, transparent CREA clinical insight
  const insightParts: string[] = [];
  if (qualityTier === 'ottimo') {
    insightParts.push(
      `Pasto ben bilanciato secondo le linee guida CREA (NOVA ${maxNova}, ${fiber}g fibre, ${carbs}g CHO).`,
    );
  } else if (qualityTier === 'occasionale') {
    insightParts.push(
      `Alimento ad alta lavorazione (NOVA ${maxNova}) o ricco di zuccheri (${sugars}g): le linee guida CREA consigliano un consumo occasionale, affiancandolo a fibre o verdure fresche.`,
    );
  } else {
    insightParts.push(
      `Pasto equilibrato (${carbs}g CHO, ${fiber}g fibre, NOVA ${maxNova}).`,
    );
  }

  if (!creaGroups.includes('verdure') && (mealType === 'pranzo' || mealType === 'cena')) {
    insightParts.push(
      'Suggerimento CREA: aggiungi una porzione di verdure fresche (200g) all’inizio del pasto per aumentare sazietà e fibra.',
    );
  }

  if (hasDiabetesCondition(profile)) {
    if (glycemicImpact === 'alto') {
      insightParts.push(
        `Impatto glicemico stimato alto (${carbs}g CHO, ${sugars}g zuccheri): utili verdure in apertura e 10–15 minuti di camminata leggera dopo il pasto.`,
      );
    } else if (glycemicImpact === 'basso') {
      insightParts.push(
        `Carico glicemico contenuto e protetto dalle fibre (${fiber}g): favorevole alla stabilità post-prandiale.`,
      );
    }
  }

  const generatedTitle =
    description.trim() ||
    (selectedItems.length > 0
      ? selectedItems
          .map((i) => i.food.name.split('(')[0].trim())
          .slice(0, 3)
          .join(', ')
      : `Pasto (${mealType})`);

  return {
    title: generatedTitle.slice(0, 140),
    qualityTier,
    novaGroup: maxNova,
    creaGroups: creaGroups.length > 0 ? creaGroups : ['verdure'],
    carbsGrams: carbs,
    fiberGrams: fiber,
    sugarsGrams: sugars,
    proteinGrams: protein,
    fatGrams: fat,
    glycemicImpact,
    allergenWarnings,
    insight: insightParts.join(' ').slice(0, 1200),
  };
}

function getSafeFoodsForProfile(profile: UserProfile): CreaFoodItem[] {
  const activeAllergens = getActiveAllergenIds(profile);
  return OFFLINE_CREA_FOODS.filter(
    (food) => !food.allergens.some((a) => activeAllergens.has(a)),
  );
}

function formatFoodLine(food: CreaFoodItem): string {
  const portionCarbs = round1((food.carbsPer100g * food.creaPortionGrams) / 100);
  const portionFiber = round1((food.fiberPer100g * food.creaPortionGrams) / 100);
  return `• ${food.name} (${food.creaPortionLabel}): ${portionCarbs}g CHO, ${portionFiber}g fibre, IG ${food.glycemicIndex} (NOVA ${food.novaGroup})`;
}

/**
 * 100% Deterministic, Offline-Capable Mindful Nutrition Guidance Engine.
 * Zero LLM/AI calls, zero hallucination risk, fully aligned with CREA & Ministero della Salute rules.
 */
export function generateDeterministicGuidance(params: {
  message: string;
  profile: UserProfile;
  recentMeals: MealEntry[];
  recentGlucose: GlucoseReading[];
  productContext?: OpenFoodFactsProduct | null;
}): { reply: string; allergenAlert: string } {
  const { message, profile, recentMeals, recentGlucose, productContext } = params;
  const q = normalizeText(message);
  const activeAllergens = getActiveAllergenIds(profile);
  const safeFoods = getSafeFoodsForProfile(profile);
  const hasDiabetes = hasDiabetesCondition(profile);

  // 1. Product context evaluation (from Open Food Facts Scanner)
  if (productContext) {
    const alerts = evaluateProductAlerts(
      productContext,
      profile.allergens,
      profile.conditions,
    );
    const lines: string[] = [
      `Valutazione deterministica CREA per ${productContext.name}${productContext.brand ? ` (${productContext.brand})` : ''}:`,
      `• Classificazione: NOVA ${productContext.novaGroup || 'N/D'}${productContext.nutriScore ? ` · Nutri-Score ${productContext.nutriScore}` : ''}`,
      `• Valori per 100g: ${productContext.carbsPer100g}g carboidrati (${productContext.sugarsPer100g}g zuccheri), ${productContext.fiberPer100g}g fibre, ${productContext.proteinPer100g}g proteine, ${productContext.saltPer100g}g sale.`,
    ];

    if (alerts.critical.length > 0) {
      lines.push(`\nATTENZIONE PROFILO:\n${alerts.critical.map((a) => `• ${a}`).join('\n')}`);
    }
    if (alerts.cautions.length > 0) {
      lines.push(`\nNote di cautela:\n${alerts.cautions.map((c) => `• ${c}`).join('\n')}`);
    }

    if (productContext.novaGroup === 4) {
      lines.push(
        '\nIndicazione CREA: trattandosi di un prodotto ultra-processato (NOVA 4), riservane il consumo a occasioni saltuarie e affiancalo a verdure fresche o una fonte di fibra naturale.',
      );
    } else if (productContext.novaGroup >= 1 && productContext.novaGroup <= 2) {
      lines.push(
        '\nIndicazione CREA: ottima scelta minimamente lavorata (NOVA 1–2), adatta alla rotazione quotidiana nella dieta mediterranea.',
      );
    }

    if (hasDiabetes && productContext.carbsPer100g >= 20) {
      lines.push(
        `Gestione glicemica: abbinalo a verdure o grassi insaturi (es. olio EVO) per rallentare l’assorbimento dei ${productContext.carbsPer100g}g di carboidrati per 100g.`,
      );
    }

    lines.push(
      '\nRicorda di verificare sempre l’etichetta fisica sulla confezione per allergeni e tracce.',
    );

    return {
      reply: lines.join('\n'),
      allergenAlert: alerts.critical.join(' · '),
    };
  }

  // 2. Direct lookup of a specific food in OFFLINE_CREA_FOODS
  const matchedFoods = OFFLINE_CREA_FOODS.filter((food) => {
    const normName = normalizeText(food.name);
    const words = normName.split(/[\s/()]+/).filter((w) => w.length >= 4);
    return words.some((w) => q.includes(w));
  });

  if (
    matchedFoods.length > 0 &&
    !q.includes('riepilogo') &&
    !q.includes('giornata') &&
    !q.includes('piatto unico') &&
    !q.includes('fame nervosa')
  ) {
    const primary = matchedFoods.slice(0, 3);
    const warnings: string[] = [];
    const blocks = primary.map((food) => {
      const hitAllergens = food.allergens.filter((a) => activeAllergens.has(a));
      let alertLine = '';
      if (hitAllergens.length > 0) {
        const labels = hitAllergens.map(
          (id) => ALLERGEN_CATALOG.find((a) => a.id === id)?.label || id,
        );
        const msg = `Attenzione profilo: contiene ${labels.join(', ')}`;
        warnings.push(`${food.name}: ${msg}`);
        alertLine = `\n• ${msg}`;
      }
      return `${formatFoodLine(food)}\n• Frequenza CREA: ${food.frequencyCrea}\n• Consiglio pratico: ${food.mindfulTip}${alertLine}`;
    });

    return {
      reply: `Scheda nutrizionale deterministica (valori di riferimento offline + porzioni CREA):\n\n${blocks.join('\n\n')}`,
      allergenAlert: warnings.join(' · '),
    };
  }

  // 3. Today's deterministic diary & glycemic summary
  if (
    q.includes('riepilogo') ||
    q.includes('giornata') ||
    q.includes('oggi') ||
    q.includes('come sto andando') ||
    q.includes('bilancio')
  ) {
    const todayStr = new Date().toDateString();
    const todayMeals = recentMeals.filter(
      (m) => new Date(m.eatenAt).toDateString() === todayStr,
    );
    const carbsToday = round1(todayMeals.reduce((s, m) => s + m.carbsGrams, 0));
    const fiberToday = round1(todayMeals.reduce((s, m) => s + m.fiberGrams, 0));
    const freshCount = recentMeals.filter((m) => m.novaGroup <= 2).length;
    const freshPct = recentMeals.length > 0 ? Math.round((freshCount / recentMeals.length) * 100) : 100;

    const inRangeCount = recentGlucose.filter(
      (g) => g.valueMgDl >= profile.glycemicTargetMin && g.valueMgDl <= profile.glycemicTargetMax,
    ).length;
    const tirPct =
      recentGlucose.length > 0 ? Math.round((inRangeCount / recentGlucose.length) * 100) : null;

    const missingFiber = Math.max(0, round1(25 - fiberToday));
    const lines = [
      'Riepilogo deterministico del tuo diario:',
      `• Pasti registrati oggi: ${todayMeals.length} · Carboidrati totali: ${carbsToday}g · Fibre: ${fiberToday}g (target CREA: 25–30g/giorno).`,
      `• Qualità NOVA 1–2 nello storico recente: ${freshPct}% di alimenti freschi o minimamente lavorati.`,
    ];
    if (tirPct !== null) {
      lines.push(
        `• Glicemia nel target (${profile.glycemicTargetMin}–${profile.glycemicTargetMax} mg/dL): ${tirPct}% delle rilevazioni (ultima: ${recentGlucose[0].valueMgDl} mg/dL).`,
      );
    }
    if (missingFiber > 0) {
      lines.push(
        `\nProssimo passo pratico: ti mancano circa ${missingFiber}g di fibre per raggiungere la soglia CREA di 25g. Puoi ottenerli con 150g di legumi cotti (~8g fibre) o una porzione abbondante di verdure + un frutto con buccia.`,
      );
    } else {
      lines.push(
        '\nOttimo lavoro sulle fibre oggi: hai già raggiunto la soglia CREA di 25g giornalieri.',
      );
    }

    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 4. Glycemic spike & pasta/carbs management
  if (
    q.includes('picco') ||
    q.includes('glicem') ||
    q.includes('diabet') ||
    q.includes('pasta') ||
    q.includes('carboidrat') ||
    q.includes('glucos')
  ) {
    const latestG = recentGlucose[0];
    const safeCarbs = safeFoods
      .filter((f) => f.category === 'Cereali integrali e Pasta' || f.category === 'Legumi')
      .slice(0, 3);

    const lines = [
      'Strategie deterministiche CREA per modulare il picco glicemico:',
      '1. Ordine del pasto (food sequencing): inizia con 200g di verdure crude o cotte (fibre) prima dei carboidrati.',
      '2. Cottura e integrale: scegli cereali integrali cotti al dente (IG ~42–50) ed evita cotture prolungate.',
      '3. Abbinamento completo: accompagna sempre i carboidrati con olio EVO (1 cucchiaio) e una quota proteica (legumi, pesce, uova o carne bianca).',
      '4. Movimento dolce: 10–15 minuti di camminata dopo il pasto favoriscono la captazione muscolare del glucosio.',
    ];

    if (safeCarbs.length > 0) {
      lines.push(`\nFonti a basso indice glicemico sicure per il tuo profilo:\n${safeCarbs.map(formatFoodLine).join('\n')}`);
    }
    if (latestG) {
      lines.push(
        `\nUltimo dato nel tuo diario glicemico: ${latestG.valueMgDl} mg/dL (target impostato: ${profile.glycemicTargetMin}–${profile.glycemicTargetMax} mg/dL).`,
      );
    }
    lines.push(
      '\nNota di sicurezza: indicazioni educative generali, non calcolano dosi di insulina e non sostituiscono il diabetologo.',
    );

    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 5. Mindful eating & emotional hunger
  if (
    q.includes('fame') ||
    q.includes('nervos') ||
    q.includes('stress') ||
    q.includes('saziet') ||
    q.includes('spuntin') ||
    q.includes('pomeriggio') ||
    q.includes('dolce')
  ) {
    const safeFruit = safeFoods.find((f) => f.category === 'Frutta fresca');
    const safeNuts = safeFoods.find((f) => f.id === 'mandorle_naturali' || f.id === 'noci_sgusciate');
    const safeDairy = safeFoods.find((f) => f.category === 'Latte e Derivati');

    const snackIdeas: string[] = [];
    if (safeFruit && safeNuts) {
      snackIdeas.push(`• ${safeFruit.name} (${safeFruit.creaPortionLabel}) + 15g di ${safeNuts.name.toLowerCase()}`);
    } else if (safeFruit) {
      snackIdeas.push(`• ${safeFruit.name} (${safeFruit.creaPortionLabel}) masticata lentamente`);
    }
    if (safeDairy) {
      snackIdeas.push(`• ${safeDairy.name} (${safeDairy.creaPortionLabel}) con cannella o frutti di bosco`);
    }
    snackIdeas.push('• Finocchi o carote croccanti con 2 cucchiai di hummus di ceci (basso IG, alta fibra)');

    return {
      reply: [
        'Protocollo consapevole per gestire la fame pomeridiana o da stress:',
        '1. Pausa di 5 minuti: bevi un bicchiere d’acqua e chiediti su una scala 1–5 se lo stomaco segnala fame fisica o stanchezza/tensione.',
        '2. Evita zuccheri isolati (NOVA 4): danno un rialzo rapido seguito da un nuovo calo di energia entro 60–90 minuti.',
        '3. Scegli uno spuntino stabilizzante (fibre + grassi buoni/proteine) compatibile col tuo profilo:',
        ...snackIdeas,
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 6. Balanced CREA plate & meal ideas (breakfast / lunch / dinner)
  if (
    q.includes('piatto unico') ||
    q.includes('crea') ||
    q.includes('cena') ||
    q.includes('pranzo') ||
    q.includes('colazion') ||
    q.includes('idee') ||
    q.includes('mangiare') ||
    q.includes('menu')
  ) {
    const safeGrain =
      safeFoods.find((f) => f.category === 'Cereali integrali e Pasta') ||
      OFFLINE_CREA_FOODS.find((f) => f.id === 'riso_venere_integrale')!;
    const safeLegume = safeFoods.find((f) => f.category === 'Legumi');
    const safeProtein =
      safeFoods.find((f) => f.category === 'Pesce e Proteine') ||
      OFFLINE_CREA_FOODS.find((f) => f.id === 'petto_pollo_tacchino')!;
    const safeVeg = safeFoods.find((f) => f.category === 'Verdure e Ortaggi')!;

    const isBreakfast = q.includes('colazion');
    if (isBreakfast) {
      const dairyOrAlt = safeFoods.find((f) => f.category === 'Latte e Derivati');
      const fruit = safeFoods.find((f) => f.id === 'frutti_di_bosco') || safeFoods.find((f) => f.category === 'Frutta fresca');
      const nuts = safeFoods.find((f) => f.id === 'noci_sgusciate' || f.id === 'mandorle_naturali');
      const carb = safeFoods.find((f) => f.id === 'avena_fiocchi' || f.id === 'grano_saraceno') || safeGrain;

      return {
        reply: [
          'Proposta colazione equilibrata CREA (filtrata sui tuoi allergeni):',
          `• Base carboidrati integrali: ${carb.name} (${carb.creaPortionLabel})`,
          dairyOrAlt
            ? `• Quota proteica: ${dairyOrAlt.name} (${dairyOrAlt.creaPortionLabel})`
            : '• Quota proteica senza lattosio/latte: bevanda di soia/avena senza zuccheri aggiunti oppure 1 uovo',
          fruit ? `• Frutta intera: ${fruit.name} (${fruit.creaPortionLabel})` : '',
          nuts ? `• Grassi buoni: 15–20g di ${nuts.name.toLowerCase()}` : '• Grassi buoni: semi di lino o zucca (1 cucchiaio)',
          '\nPerché funziona: unisce fibra solubile, proteine e grassi insaturi evitando zuccheri liberi al risveglio.',
        ]
          .filter(Boolean)
          .join('\n'),
        allergenAlert: '',
      };
    }

    const proteinChoice = q.includes('cena') ? safeProtein : safeLegume || safeProtein;
    const totalCarbs = round1(
      (safeGrain.carbsPer100g * safeGrain.creaPortionGrams) / 100 +
        (proteinChoice.carbsPer100g * proteinChoice.creaPortionGrams) / 100 +
        (safeVeg.carbsPer100g * safeVeg.creaPortionGrams) / 100,
    );
    const totalFiber = round1(
      (safeGrain.fiberPer100g * safeGrain.creaPortionGrams) / 100 +
        (proteinChoice.fiberPer100g * proteinChoice.creaPortionGrams) / 100 +
        (safeVeg.fiberPer100g * safeVeg.creaPortionGrams) / 100,
    );

    return {
      reply: [
        'Composizione del Piatto Unico Mediterraneo (Linee Guida CREA) calibrata sul tuo profilo:',
        `• ½ piatto di verdure (fibre e volume): ${safeVeg.name} (${safeVeg.creaPortionLabel})`,
        `• ¼ piatto di carboidrati integrali: ${safeGrain.name} (${safeGrain.creaPortionLabel})`,
        `• ¼ piatto di proteine sane: ${proteinChoice.name} (${proteinChoice.creaPortionLabel})`,
        '• Condimento: 1 cucchiaio di Olio Extravergine di Oliva a crudo + erbe aromatiche/limone al posto del sale in eccesso.',
        `\nBilancio stimato del piatto: ~${totalCarbs}g CHO · ~${totalFiber}g fibre · NOVA 1–2 · Zero allergeni del tuo profilo.`,
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 7. Specific clinical conditions (hypertension, cholesterol, celiac)
  if (
    q.includes('sale') ||
    q.includes('sodio') ||
    q.includes('ipertension') ||
    q.includes('pression') ||
    q.includes('colesterol') ||
    q.includes('celiach') ||
    q.includes('glutin') ||
    q.includes('lattosi')
  ) {
    const notes: string[] = ['Regole nutrizionali CREA e Ministero della Salute per condizioni specifiche:'];
    if (q.includes('sale') || q.includes('sodio') || q.includes('ipertension') || q.includes('pression')) {
      notes.push(
        '• Ipertensione e sodio: mantieni il sale totale sotto 5g/giorno (2g sodio). Sciacqua i legumi in barattolo (-35% sodio), limita salumi e formaggi stagionati, usa erbe aromatiche, spezie e limone.',
      );
    }
    if (q.includes('colesterol')) {
      notes.push(
        '• Dislipidemia/Colesterolo: punta a 25–30g di fibra/giorno (soprattutto beta-glucani di avena e legumi), pesce azzurro 2–3 volte/settimana e olio EVO come grasso principale.',
      );
    }
    if (q.includes('celiach') || q.includes('glutin')) {
      notes.push(
        '• Senza glutine: cereali naturalmente privi di glutine nel database offline sono Riso Venere/integrale, Grano saraceno e tutti i Legumi. Verifica sempre la spiga barrata sui confezionati.',
      );
    }
    if (q.includes('lattosi')) {
      notes.push(
        '• Lattosio: preferisci yogurt/latte delattosati, bevande vegetali senza zuccheri aggiunti o Parmigiano Reggiano DOP stagionato 24+ mesi (naturalmente privo di lattosio).',
      );
    }
    return { reply: notes.join('\n'), allergenAlert: '' };
  }

  // 8. Clean deterministic guidance directory
  const activeConds = profile.conditions
    .map((id) => HEALTH_CONDITIONS.find((c) => c.id === id)?.label || id)
    .join(', ');
  const activeAlls = Array.from(activeAllergens)
    .map((id) => ALLERGEN_CATALOG.find((a) => a.id === id)?.label || id)
    .join(', ');

  return {
    reply: [
      'Guida Nutrizionale Deterministica NutriSenso (100% locale, senza AI esterna).',
      `Profilo attivo: ${activeConds || 'Generale'}${activeAlls ? ` · Alert allergeni: ${activeAlls}` : ''}.`,
      '\nPuoi chiedermi in qualsiasi momento (anche offline):',
      '• "Riepilogo di oggi" — analisi esatta di carboidrati, fibre, NOVA e glicemia registrati.',
      '• "Idee per colazione / pranzo / cena" — composizione piatto unico CREA filtrata sui tuoi allergeni.',
      '• "Come ridurre il picco glicemico" — regole pratiche su ordine del pasto, fibre e cottura.',
      '• "Fame nervosa nel pomeriggio" — protocollo mindful eating e spuntini stabilizzanti.',
      '• Il nome di un alimento (es. "farro", "ceci", "sgombro", "avena", "parmigiano") per la scheda completa con porzione CREA e indice glicemico.',
    ].join('\n'),
    allergenAlert: '',
  };
}

export function formatCreaGroupList(groups: string[]): string {
  return groups
    .map((g) => CREA_GROUP_LABELS[g] || g)
    .slice(0, 4)
    .join(' · ');
}
