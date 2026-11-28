import {
  ALLERGEN_CATALOG,
  CREA_GROUP_LABELS,
  HEALTH_CONDITIONS,
  OFFLINE_CREA_FOODS,
  evaluateProductAlerts,
} from '../data/italianFoods';
import {
  calculateEnergyEstimate,
  calculateMacroKcal,
  resolveMealKcal,
} from './energyCalculator';
import { getProfileCapabilities } from './profileCapabilities';
import type {
  BloodPressureReading,
  CreaFoodItem,
  EnergyProfile,
  GlucoseReading,
  GlycemicImpact,
  MealEntry,
  MealNutritionExtra,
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
  kcal: number;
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
  id: string;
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
  specialNote?: string;
}

const FREE_TEXT_FOOD_RULES: KeywordFoodRule[] = [
  {
    id: 'pasta_integrale',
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
    id: 'pasta_bianca',
    keywords: ['pasta', 'spaghetti', 'penne', 'fusilli', 'pastina', 'tagliatelle', 'lasagne', 'gnocchi'],
    carbs: 58,
    fiber: 2.4,
    sugars: 2.5,
    protein: 10,
    fat: 1.5,
    gi: 58,
    nova: 1,
    creaGroup: 'amidi_raffinati',
    allergens: ['glutine'],
    specialNote: 'Con la pasta di semola classica è molto utile iniziare il pasto con un contorno di verdure e cuocerla al dente.',
  },
  {
    id: 'riso_integrale',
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
    id: 'riso_bianco',
    keywords: ['riso', 'risotto', 'polenta', 'semolino'],
    carbs: 62,
    fiber: 1.2,
    sugars: 0.6,
    protein: 5.5,
    fat: 2,
    gi: 70,
    nova: 1,
    creaGroup: 'amidi_raffinati',
    allergens: [],
    specialNote: 'Riso bianco, polenta e semolino alzano più rapidamente la glicemia: abbinali sempre a verdure e proteine.',
  },
  {
    id: 'patate',
    keywords: ['patate', 'patata', 'pure'],
    carbs: 32,
    fiber: 3.0,
    sugars: 1.5,
    protein: 3.8,
    fat: 0.4,
    gi: 75,
    nova: 1,
    creaGroup: 'amidi_raffinati',
    allergens: [],
    specialNote: 'Attenzione utile: per la glicemia le patate non contano come verdura, ma sostituiscono il pane o la pasta.',
  },
  {
    id: 'pizza',
    keywords: ['pizza', 'focaccia', 'piadina'],
    carbs: 75,
    fiber: 3.5,
    sugars: 4.5,
    protein: 18,
    fat: 14,
    gi: 72,
    nova: 3,
    creaGroup: 'amidi_raffinati',
    allergens: ['glutine', 'latte', 'lattosio'],
  },
  {
    id: 'pane_integrale',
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
    id: 'pane_bianco',
    keywords: ['pane', 'panino', 'toast', 'fette biscottate', 'cracker', 'grissini'],
    carbs: 32,
    fiber: 1.6,
    sugars: 2.0,
    protein: 5,
    fat: 1.5,
    gi: 70,
    nova: 3,
    creaGroup: 'amidi_raffinati',
    allergens: ['glutine'],
  },
  {
    id: 'avena',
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
    id: 'legumi',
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
    id: 'verdure',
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
      'fagiolini',
      'minestrone',
      'minestra',
      'vellutata',
      'brodo',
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
    id: 'frutta_alta',
    keywords: ['uva', 'cachi', 'fichi', 'banana', 'mandarini'],
    carbs: 24,
    fiber: 2.8,
    sugars: 21,
    protein: 1,
    fat: 0.3,
    gi: 55,
    nova: 1,
    creaGroup: 'frutta',
    allergens: [],
    specialNote: 'Frutta naturalmente più zuccherina: meglio gustarne una porzione piccola a fine pasto o con qualche mandorla/noce.',
  },
  {
    id: 'frutta_fresca',
    keywords: ['mela', 'pera', 'arancia', 'mirtilli', 'frutti di bosco', 'fragole', 'kiwi', 'pesca', 'frutta'],
    carbs: 15,
    fiber: 3.4,
    sugars: 12.5,
    protein: 1,
    fat: 0.3,
    gi: 35,
    nova: 1,
    creaGroup: 'frutta',
    allergens: [],
  },
  {
    id: 'pesce',
    keywords: ['pesce', 'salmone', 'tonno', 'sgombro', 'branzino', 'orata', 'merluzzo', 'alici', 'sardine', 'sogliola'],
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
    id: 'proteine_magre',
    keywords: ['pollo', 'tacchino', 'uova', 'uovo', 'frittata', 'carne', 'vitello', 'tofu'],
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
    id: 'affettati',
    keywords: ['prosciutto', 'bresaola', 'salame', 'mortadella', 'speck', 'salumi'],
    carbs: 0.5,
    fiber: 0,
    sugars: 0.3,
    protein: 18,
    fat: 8,
    gi: 0,
    nova: 3,
    creaGroup: 'proteine',
    allergens: [],
    specialNote: 'Gli affettati contengono molto sale: le linee guida CREA consigliano di limitarli, soprattutto in caso di pressione alta.',
  },
  {
    id: 'latticini',
    keywords: ['yogurt', 'ricotta', 'latte', 'formaggio', 'mozzarella', 'parmigiano', 'stracchino', 'cappuccino'],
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
    id: 'olio_evo',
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
    id: 'frutta_secca',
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
    id: 'dolci_ultraprocessati',
    keywords: [
      'merendina',
      'biscotti',
      'cornetto',
      'brioche',
      'torta',
      'gelato',
      'cioccolato',
      'nutella',
      'dolce',
      'marmellata',
      'patatine',
      'wurstel',
      'bibita',
      'succo',
    ],
    carbs: 36,
    fiber: 1.2,
    sugars: 22,
    protein: 3.5,
    fat: 12,
    gi: 72,
    nova: 4,
    creaGroup: 'dolci_snack',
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
      warnings.push(`Controlla etichetta/ingredienti per: ${def.label}`);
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
  const specialNotes: string[] = [];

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
      } else if (item.food.id === 'patate_lesse' || item.food.id === 'pasta_semola_classica') {
        creaGroupsSet.add('amidi_raffinati');
      } else {
        creaGroupsSet.add(categoryToCreaGroup(item.food.category));
      }

      for (const a of item.food.allergens) {
        detectedAllergenIds.add(a);
      }
    }
  } else if (description.trim().length > 0) {
    const normDesc = normalizeText(description);
    const matchedIds = new Set<string>();

    for (const rule of FREE_TEXT_FOOD_RULES) {
      const matchedKeywords = rule.keywords.filter((kw) => normDesc.includes(normalizeText(kw)));
      if (matchedKeywords.length > 0) {
        // Avoid double-counting refined vs whole grain variants
        if (rule.id === 'pasta_bianca' && matchedIds.has('pasta_integrale')) continue;
        if (rule.id === 'riso_bianco' && matchedIds.has('riso_integrale')) continue;
        if (rule.id === 'pane_bianco' && matchedIds.has('pane_integrale')) continue;
        // Allow combining specific fruits (e.g. "uva e mela"), only skip generic "frutta"
        if (
          rule.id === 'frutta_fresca' &&
          matchedIds.has('frutta_alta') &&
          matchedKeywords.every((kw) => kw === 'frutta')
        ) {
          continue;
        }
        if (matchedIds.has(rule.id)) continue;
        matchedIds.add(rule.id);

        carbs += rule.carbs;
        fiber += rule.fiber;
        sugars += rule.sugars;
        protein += rule.protein;
        fat += rule.fat;
        weightedGiNumerator += rule.carbs * rule.gi;
        maxNova = Math.max(maxNova, rule.nova);
        creaGroupsSet.add(rule.creaGroup);
        if (rule.specialNote) specialNotes.push(rule.specialNote);
        for (const a of rule.allergens) {
          detectedAllergenIds.add(a);
        }
      }
    }

    if (matchedIds.size === 0) {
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

  const caps = getProfileCapabilities(profile);

  // Build calm, reassuring, plain-Italian CREA guidance tailored to user profile
  const insightParts: string[] = [];
  if (qualityTier === 'ottimo') {
    insightParts.push(
      caps.showGlycemia
        ? `Ottima scelta! Pasto genuino e ben bilanciato (${carbs}g di carboidrati, ${fiber}g di fibre).`
        : `Ottima scelta! Pasto fresco e ben bilanciato (${fiber}g di fibre, ~${calculateMacroKcal(carbs, protein, fat)} kcal).`,
    );
  } else if (qualityTier === 'occasionale') {
    insightParts.push(
      `È un alimento più elaborato o ricco di zuccheri (${sugars}g): va bene ogni tanto senza sensi di colpa, meglio se affiancato a fibre o verdure fresche.`,
    );
  } else {
    insightParts.push(
      caps.showGlycemia
        ? `Buon equilibrio (${carbs}g di carboidrati, ${fiber}g di fibre).`
        : `Buon equilibrio (${fiber}g di fibre, ~${calculateMacroKcal(carbs, protein, fat)} kcal).`,
    );
  }

  if (specialNotes.length > 0) {
    insightParts.push(specialNotes[0]);
  }

  if (!creaGroups.includes('verdure') && (mealType === 'pranzo' || mealType === 'cena')) {
    insightParts.push(
      caps.showGlycemia
        ? 'Consiglio semplice: aggiungere un contorno di verdura all’inizio del pasto aiuta a saziarsi bene e rende più dolce l’andamento della glicemia.'
        : 'Consiglio semplice: aggiungere un contorno di verdure all’inizio del pasto aumenta il senso di sazietà e completa i micronutrienti.',
    );
  }

  if (caps.hasDiabetesCondition) {
    if (glycemicImpact === 'alto') {
      insightParts.push(
        'Dopo questo pasto può aiutare molto una passeggiata tranquilla di 10–15 minuti e bere un bicchiere d’acqua.',
      );
    } else if (glycemicImpact === 'basso') {
      insightParts.push(
        'Le fibre presenti aiutano a mantenere la glicemia stabile dopo mangiato.',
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

  const kcal = calculateMacroKcal(carbs, protein, fat);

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
    kcal,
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
  return `• ${food.name} (porzione consigliata ${food.creaPortionLabel}): ${portionCarbs}g carboidrati, ${portionFiber}g fibre, indice glicemico ${food.glycemicIndex}`;
}

/**
 * 100% Deterministic, Offline-Capable Mindful Nutrition Guidance Engine.
 * Written in warm, clear, reassuring Italian tailored for everyday accessibility
 * (including older adults living with diabetes).
 */
export function generateDeterministicGuidance(params: {
  message: string;
  profile: UserProfile;
  recentMeals: MealEntry[];
  recentGlucose: GlucoseReading[];
  recentBloodPressure?: BloodPressureReading[];
  productContext?: OpenFoodFactsProduct | null;
  energyProfile?: EnergyProfile;
  mealNutritionMap?: Record<string, MealNutritionExtra>;
}): { reply: string; allergenAlert: string } {
  const {
    message,
    profile,
    recentMeals,
    recentGlucose,
    recentBloodPressure = [],
    productContext,
    energyProfile,
    mealNutritionMap = {},
  } = params;
  const q = normalizeText(message);
  const activeAllergens = getActiveAllergenIds(profile);
  const safeFoods = getSafeFoodsForProfile(profile);
  const hasDiabetes = hasDiabetesCondition(profile);

  // 0. URGENT CALM SAFETY GUIDANCE: Hypoglycemia (precise phrases to avoid "pressione bassa" false positives)
  if (
    q.includes('glicemia bassa') ||
    q.includes('zuccheri bassi') ||
    q.includes('zucchero basso') ||
    q.includes('ipoglic') ||
    q.includes('sotto 70') ||
    q.includes('sotto i 70') ||
    q.includes('tremor') ||
    q.includes('girament') ||
    q.includes('sven') ||
    q.includes('sudorazione fredda') ||
    q.includes('calo di zuccher')
  ) {
    return {
      reply: [
        'Resta calmo e siediti subito. Se la glicemia è sotto 70 mg/dL (o senti tremori, sudorazione fredda, debolezza):',
        '1. Regola del 15 (indicazione educativa standard): assumi subito circa 15g di zuccheri rapidi — ad esempio 3 bustine di zucchero sciolte in acqua, oppure mezzo bicchiere di succo di frutta o 3 caramelle zuccherate (non cioccolato, perché i grassi lo rallentano).',
        '2. Attendi 15 minuti seduto e rimisura la glicemia con il tuo glucometro.',
        '3. Se resta sotto 70 mg/dL, ripeti 15g di zucchero. Quando torna sopra 70 mg/dL e manca più di un’ora al pasto, mangia un piccolo carboidrato complesso (es. 2 cracker o mezza fetta di pane).',
        '\nSe la glicemia scende sotto 54 mg/dL, ti senti confuso, non riesci a deglutire o i sintomi non passano, chiama subito un familiare o il 112/118. Informa poi il tuo medico curante o diabetologo.',
      ].join('\n'),
      allergenAlert: 'Sicurezza ipoglicemia: segui sempre il piano concordato con il tuo diabetologo.',
    };
  }

  // 0b. CALM SAFETY GUIDANCE: High blood sugar (glicemia alta)
  if (
    q.includes('glicemia alta') ||
    q.includes('iperglic') ||
    q.includes('troppo alta') ||
    q.includes('sopra 250') ||
    q.includes('300')
  ) {
    return {
      reply: [
        'Niente panico: se la glicemia è molto alta (es. sopra 250 mg/dL):',
        '1. Ricontrolla la misura lavandoti prima bene le mani con acqua tiepida (residui di cibo sulle dita possono falsare il risultato).',
        '2. Bevi acqua naturale a piccoli sorsi per aiutare l’idratazione ed evita spuntini dolci.',
        '3. Non modificare mai da solo le dosi di insulina o compresse e non fare sforzi fisici intensi finché il valore resta molto alto.',
        '4. Contatta il tuo medico o il centro diabetologico se il valore resta elevato in più misurazioni, oppure se compaiono nausea, forte sete o malessere.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 1. Product context evaluation (from Open Food Facts Scanner)
  if (productContext) {
    const alerts = evaluateProductAlerts(
      productContext,
      profile.allergens,
      profile.conditions,
    );
    const lines: string[] = [
      `Ecco la scheda chiara per ${productContext.name}${productContext.brand ? ` (${productContext.brand})` : ''}:`,
      `• Per 100g contiene: ${productContext.carbsPer100g}g di carboidrati (di cui ${productContext.sugarsPer100g}g zuccheri), ${productContext.fiberPer100g}g di fibre, ${productContext.proteinPer100g}g di proteine e ${productContext.saltPer100g}g di sale.`,
      `• Lavorazione: ${
        productContext.novaGroup === 1 || productContext.novaGroup === 2
          ? 'alimento semplice e poco lavorato (NOVA 1–2)'
          : productContext.novaGroup === 3
            ? 'alimento trasformato (NOVA 3)'
            : productContext.novaGroup === 4
              ? 'prodotto industriale molto lavorato (NOVA 4)'
              : 'grado di lavorazione non indicato'
      }${productContext.nutriScore ? ` · Nutri-Score ${productContext.nutriScore}` : ''}.`,
    ];

    if (alerts.critical.length > 0) {
      lines.push(`\nAttenzione per il tuo profilo:\n${alerts.critical.map((a) => `• ${a}`).join('\n')}`);
    }
    if (alerts.cautions.length > 0) {
      lines.push(`\nPiccole accortezze:\n${alerts.cautions.map((c) => `• ${c}`).join('\n')}`);
    }

    if (productContext.novaGroup === 4) {
      lines.push(
        '\nConsiglio sereno: meglio riservarlo a momenti saltuari, abbinandolo a un frutto fresco o a delle verdure.',
      );
    } else if (productContext.novaGroup >= 1 && productContext.novaGroup <= 2) {
      lines.push(
        '\nOttima scelta genuina: si inserisce molto bene nella spesa di tutti i giorni.',
      );
    }

    if (hasDiabetes && productContext.carbsPer100g >= 20) {
      lines.push(
        `Per la glicemia: fai attenzione alla porzione e abbinalo a verdure o a un filo d’olio extravergine per rendere più graduale l’assorbimento.`,
      );
    }

    lines.push('\nPer sicurezza, controlla sempre anche gli ingredienti stampati sulla confezione.');

    return {
      reply: lines.join('\n'),
      allergenAlert: alerts.critical.join(' · '),
    };
  }

  // 2. Hydration for seniors (often forgotten!)
  if (q.includes('acqua') || q.includes('bere') || q.includes('sete') || q.includes('idrata')) {
    return {
      reply: [
        'Bere a sufficienza è prezioso, soprattutto con il passare degli anni quando lo stimolo della sete diminuisce:',
        '• Obiettivo indicativo CREA: 6–8 bicchieri d’acqua al giorno (circa 1,5 litri), distribuiti poco per volta durante la giornata.',
        '• Trucco pratico: tieni una caraffa o una bottiglietta a vista in cucina e bevi un bicchiere a ogni pasto e a metà mattina/pomeriggio.',
        '• Vanno benissimo anche tisane calde o fredde senza zucchero e brodi vegetali leggeri. Evita bibite zuccherate e succhi confezionati.',
        '\nSe il tuo medico ti ha indicato un limite ai liquidi (es. per cuore o reni), segui sempre la quantità prescritta da lui.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 3. Potatoes & Fruit common diabetic questions
  if (q.includes('patat')) {
    return {
      reply: [
        'Ottima domanda, è uno dei dubbi più frequenti con il diabete:',
        '• Le patate non sono una verdura "libera": sono ricche di amido e hanno un indice glicemico alto (~75).',
        '• Come gustarle bene: considerale al posto del pane o della pasta (non insieme!), preferiscile lesse o al forno con la buccia, condite con olio EVO e abbinate a molta verdura verde e a un secondo (pesce, uova, pollo o legumi).',
        '• Piccolo segreto: le patate lesse lasciate raffreddare (es. in insalata) sviluppano amido resistente e fanno salire la glicemia più lentamente.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  if (q.includes('frutta') || q.includes('uva') || q.includes('banana') || q.includes('mela')) {
    const safeFruits = safeFoods.filter((f) => f.category === 'Frutta fresca');
    return {
      reply: [
        'La frutta fresca è preziosa anche con il diabete — basta qualche piccola accortezza semplice:',
        '• Meglio il frutto intero (con la buccia ben lavata quando possibile) rispetto a spremute o succhi, perché le fibre rallentano gli zuccheri.',
        '• Porzione serena: circa 150g (1 mela, 1 pera, 1 arancia o 1 coppetta di frutti di bosco), 2 volte al giorno.',
        '• Per uva, fichi, cachi e banane molto mature: tieni la porzione più piccola (es. un piccolo grappolo o mezza banana) e mangiali a fine pasto.',
        safeFruits.length > 0 ? `\nScelte molto gentili con la glicemia:\n${safeFruits.map(formatFoodLine).join('\n')}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      allergenAlert: '',
    };
  }

  // 4. Direct lookup of a specific food in OFFLINE_CREA_FOODS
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
    !q.includes('fame nervosa') &&
    !q.includes('come sto andando')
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
        const msg = `Attenzione per il tuo profilo: contiene ${labels.join(', ')}`;
        warnings.push(`${food.name}: ${msg}`);
        alertLine = `\n• ${msg}`;
      }
      return `${formatFoodLine(food)}\n• Quanto spesso (CREA): ${food.frequencyCrea}\n• Consiglio pratico: ${food.mindfulTip}${alertLine}`;
    });

    return {
      reply: `Ecco le informazioni chiare su questo alimento (linee guida CREA):\n\n${blocks.join('\n\n')}`,
      allergenAlert: warnings.join(' · '),
    };
  }

  // 5. Today's reassuring diary & glycemic summary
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

    const todayKcal = todayMeals.reduce(
      (s, m) => s + resolveMealKcal(m, mealNutritionMap),
      0,
    );
    const missingFiber = Math.max(0, round1(25 - fiberToday));
    const caps = getProfileCapabilities(profile, Boolean(energyProfile?.enabled));
    const lines = [
      'Ecco come sta andando la tua giornata, con serenità:',
      caps.showGlycemia
        ? `• Pasti segnati oggi: ${todayMeals.length} · Carboidrati: ${carbsToday}g · Fibre: ${fiberToday}g (obiettivo consigliato: circa 25g al giorno).`
        : `• Pasti segnati oggi: ${todayMeals.length} · Fibre: ${fiberToday}g (obiettivo consigliato: circa 25g al giorno).`,
      `• Scelte fresche e naturali: ${freshPct}% dei tuoi pasti recenti.`,
    ];
    if (energyProfile?.enabled) {
      const est = calculateEnergyEstimate(energyProfile);
      lines.push(
        `• Bilancio energetico stimato oggi: ~${todayKcal} kcal (fascia indicativa giornaliera: ${est.targetKcalMin}–${est.targetKcalMax} kcal).`,
      );
    }
    if (caps.showGlycemia && tirPct !== null) {
      lines.push(
        `• Glicemia nella tua fascia sicura (${profile.glycemicTargetMin}–${profile.glycemicTargetMax} mg/dL): ${tirPct}% delle misure (ultima: ${recentGlucose[0].valueMgDl} mg/dL).`,
      );
    }
    if (caps.showBloodPressure && recentBloodPressure.length > 0) {
      const latestBp = recentBloodPressure[0];
      const last7 = recentBloodPressure.filter(
        (r) => new Date(r.recordedAt).getTime() >= Date.now() - 7 * 24 * 3600 * 1000,
      );
      const bpPool = last7.length > 0 ? last7 : recentBloodPressure.slice(0, 7);
      const avgSys = Math.round(bpPool.reduce((s, r) => s + r.systolic, 0) / bpPool.length);
      const avgDia = Math.round(bpPool.reduce((s, r) => s + r.diastolic, 0) / bpPool.length);
      lines.push(
        `• Pressione arteriosa: ultima misura ${latestBp.systolic}/${latestBp.diastolic} mmHg${latestBp.pulse > 0 ? ` (${latestBp.pulse} bpm)` : ''} · media recente ${avgSys}/${avgDia} mmHg (soglia di riferimento a casa < 135/85 mmHg).`,
      );
    }
    if (missingFiber > 0) {
      lines.push(
        `\nUn piccolo gesto per completare la giornata: ti mancano circa ${missingFiber}g di fibre. Un bel piatto di verdure, una zuppa di legumi o una mela con la buccia ti aiuteranno a raggiungerli facilmente.`,
      );
    } else {
      lines.push(
        '\nBravissimo! Oggi hai già raggiunto un ottimo apporto di fibre naturali.',
      );
    }

    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 5b. Calorie intake & gentle overweight management (optional Mifflin-St Jeor guidance)
  if (
    q.includes('calori') ||
    q.includes('kcal') ||
    q.includes('dimagr') ||
    q.includes('sovrappes') ||
    q.includes('fabbisogn') ||
    q.includes('perdere peso') ||
    q.includes('peso') ||
    q.includes('imc') ||
    q.includes('bmi')
  ) {
    if (energyProfile?.enabled) {
      const est = calculateEnergyEstimate(energyProfile);
      const todayStr = new Date().toDateString();
      const todayKcal = recentMeals
        .filter((m) => new Date(m.eatenAt).toDateString() === todayStr)
        .reduce((s, m) => s + resolveMealKcal(m, mealNutritionMap), 0);
      const remaining = Math.max(0, est.targetKcalMid - todayKcal);

      return {
        reply: [
          'Ecco il tuo bilancio energetico stimato (formula Mifflin-St Jeor, in ottica serena e sostenibile):',
          `• Fabbisogno di mantenimento stimato (TDEE): ~${est.tdeeKcal} kcal/giorno · IMC: ${est.bmi} (${est.bmiLabel}).`,
          `• Fascia giornaliera consigliata: ${est.targetKcalMin}–${est.targetKcalMax} kcal/giorno · Proteine utili per preservare i muscoli: ~${est.proteinTargetGrams}g/giorno.`,
          `• Oggi hai registrato circa ${todayKcal} kcal${remaining > 0 ? ` (restano indicativamente ~${remaining} kcal nella fascia)` : ''}.`,
          '\n3 strategie CREA per calare gradualmente senza soffrire la fame:',
          '1. Inizia pranzo e cena con una porzione abbondante di verdure: riempiono bene e aiutano anche la glicemia.',
          '2. Inserisci una fonte proteica ad ogni pasto (pesce, legumi, uova, pollo, yogurt bianco) e misura l’olio EVO a cucchiai (1 cucchiaio = ~90 kcal).',
          '3. Abbina 15–30 minuti di camminata tranquilla quasi ogni giorno.',
          `\n${est.safetyNote}`,
        ].join('\n'),
        allergenAlert: '',
      };
    }

    return {
      reply: [
        'Anche un calo graduale del 5–10% del peso porta grandi benefici a glicemia, pressione ed energia quotidiana — senza diete punitive.',
        '• Puoi attivare il calcolatore facoltativo delle kcal nella scheda "Profilo" (sezione "Fabbisogno Energetico & Gestione del Peso"): inserendo età, altezza, peso e livello di movimento, NutriSenso stima una fascia calorica sicura e mostra automaticamente le kcal nel Diario.',
        '• Consigli pratici immediati (CREA): riempi metà piatto di verdure, scegli cereali integrali e legumi, dosa l’olio extravergine con il cucchiaio ed evita bevande zuccherate e snack confezionati.',
        '\nPer un piano nutrizionale dimagrante personalizzato, soprattutto in presenza di diabete o terapia farmacologica, confrontati sempre con il medico o nutrizionista.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 6. Glycemic spike & pasta/carbs management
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
      '4 trucchi semplici e scientifici per tenere la glicemia serena dopo i pasti:',
      '1. Prima la verdura: inizia il pasto con un’insalata o verdura cotta; le fibre creano una "rete" naturale che rallenta gli zuccheri.',
      '2. Pasta al dente e integrale: preferisci pasta integrale, farro o legumi, evitando di scuocerli.',
      '3. Piatto completo: abbina sempre il primo a un cucchiaio di olio extravergine e a una proteina (pesce, legumi, uova o pollo).',
      '4. Una passeggiata dolce: anche 10–15 minuti di cammino tranquillo dopo mangiato fanno benissimo alla glicemia.',
    ];

    if (safeCarbs.length > 0) {
      lines.push(`\nIdee adatte al tuo profilo:\n${safeCarbs.map(formatFoodLine).join('\n')}`);
    }
    if (latestG) {
      lines.push(
        `\nLa tua ultima misura segnata è ${latestG.valueMgDl} mg/dL (la tua fascia di riferimento: ${profile.glycemicTargetMin}–${profile.glycemicTargetMax} mg/dL).`,
      );
    }
    lines.push(
      '\nRicorda: questi consigli affiancano il tuo benessere quotidiano, ma per la terapia e le dosi fa sempre fede il tuo medico.',
    );

    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 7. Mindful eating & afternoon hunger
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
      snackIdeas.push(`• ${safeFruit.name} + una piccola manciata (4–5) di ${safeNuts.name.toLowerCase()}`);
    } else if (safeFruit) {
      snackIdeas.push(`• ${safeFruit.name} gustata con calma`);
    }
    if (safeDairy) {
      snackIdeas.push(`• ${safeDairy.name} con un pizzico di cannella`);
    }
    snackIdeas.push('• Finocchi o carote croccanti con un cucchiaio di crema di ceci (hummus)');

    return {
      reply: [
        'Quando arriva un po’ di fame nel pomeriggio, prenditi un momento di calma:',
        '1. Bevi prima un bicchiere d’acqua o una tisana calda: spesso scambiamo la sete per fame.',
        '2. Meglio evitare biscotti o merendine confezionate: danno energia per poco tempo e fanno salire la glicemia.',
        '3. Ecco spuntini leggeri e sicuri per il tuo profilo:',
        ...snackIdeas,
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 8. Balanced CREA plate & meal ideas (breakfast / lunch / dinner)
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

    if (q.includes('colazion')) {
      const dairyOrAlt = safeFoods.find((f) => f.category === 'Latte e Derivati');
      const fruit =
        safeFoods.find((f) => f.id === 'frutti_di_bosco') ||
        safeFoods.find((f) => f.category === 'Frutta fresca');
      const nuts = safeFoods.find((f) => f.id === 'noci_sgusciate' || f.id === 'mandorle_naturali');
      const carb = safeFoods.find((f) => f.id === 'avena_fiocchi' || f.id === 'grano_saraceno') || safeGrain;

      return {
        reply: [
          'Un’idea semplice e nutriente per la tua colazione (senza i tuoi allergeni):',
          `• Base di cereali integrali: ${carb.name} (${carb.creaPortionLabel})`,
          dairyOrAlt
            ? `• Proteine leggere: ${dairyOrAlt.name} (${dairyOrAlt.creaPortionLabel})`
            : '• Proteine leggere senza lattosio: yogurt di soia al naturale senza zuccheri oppure un uovo',
          fruit ? `• Frutta fresca: ${fruit.name}` : '',
          nuts ? `• Grassi buoni: 3–4 ${nuts.name.toLowerCase()}` : '',
          '\nTi dà energia dolce e costante per tutta la mattina senza picchi di zucchero.',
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
        'Ecco un’idea semplice per il tuo Piatto Unico Mediterraneo (già filtrato sui tuoi allergeni):',
        `• Metà piatto di verdure fresche o cotte: ${safeVeg.name} (${safeVeg.creaPortionLabel})`,
        `• Un quarto di cereali integrali: ${safeGrain.name} (${safeGrain.creaPortionLabel})`,
        `• Un quarto di proteine leggere: ${proteinChoice.name} (${proteinChoice.creaPortionLabel})`,
        '• Un cucchiaio di Olio Extravergine di Oliva a crudo, erbe aromatiche e limone al posto del sale in eccesso.',
        `\nEquilibrio stimato: circa ${totalCarbs}g di carboidrati e ${totalFiber}g di fibre — leggero, gustoso e gentile con la glicemia.`,
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 9. Specific clinical conditions (hypertension, blood pressure, cholesterol, celiac, lactose)
  if (
    q.includes('sale') ||
    q.includes('sodio') ||
    q.includes('ipertension') ||
    q.includes('pression') ||
    q.includes('sistol') ||
    q.includes('diastol') ||
    q.includes('colesterol') ||
    q.includes('celiach') ||
    q.includes('glutin') ||
    q.includes('lattosi')
  ) {
    const notes: string[] = ['Ecco qualche indicazione semplice e chiara secondo le linee guida CREA e SIIA:'];
    if (
      q.includes('sale') ||
      q.includes('sodio') ||
      q.includes('ipertension') ||
      q.includes('pression') ||
      q.includes('sistol') ||
      q.includes('diastol')
    ) {
      if (recentBloodPressure.length > 0) {
        const latestBp = recentBloodPressure[0];
        const bpPool = recentBloodPressure.slice(0, 14);
        const avgSys = Math.round(bpPool.reduce((s, r) => s + r.systolic, 0) / bpPool.length);
        const avgDia = Math.round(bpPool.reduce((s, r) => s + r.diastolic, 0) / bpPool.length);
        notes.push(
          `• Il tuo storico pressione: ultima misura ${latestBp.systolic}/${latestBp.diastolic} mmHg${latestBp.pulse > 0 ? ` (${latestBp.pulse} bpm)` : ''} · media delle ultime ${bpPool.length} misure ${avgSys}/${avgDia} mmHg (a casa il riferimento desiderabile è sotto 135/85 mmHg).`,
        );
      } else {
        notes.push(
          '• Diario pressione: puoi registrare le tue misure periodiche nella scheda "Pressione" e scaricare il file CSV pronto per il medico.',
        );
      }
      notes.push(
        '• Pressione e sale (CREA): resta sotto un cucchiaino raso di sale al giorno (5g totali, compreso quello nascosto in pane, salumi e formaggi stagionati). Sciacqua bene i legumi in barattolo e insaporisci con rosmarino, origano, prezzemolo, aglio e limone.',
      );
      notes.push(
        '• Buone abitudini: misura a riposo dopo 5 minuti seduto; in caso di valori ≥ 180/120 mmHg o malessere (dolore al petto, affanno, forte mal di testa) chiama il 112/118. Non modificare mai da solo la terapia prescritta dal medico.',
      );
    }
    if (q.includes('colesterol')) {
      notes.push(
        '• Colesterolo: aiutano molto avena, legumi, verdure di stagione, olio extravergine a crudo e pesce azzurro (come sgombro o alici) 2–3 volte a settimana.',
      );
    }
    if (q.includes('celiach') || q.includes('glutin')) {
      notes.push(
        '• Senza glutine: puoi scegliere tranquillamente riso integrale/Venere, grano saraceno e tutti i legumi; sui prodotti confezionati verifica sempre il simbolo della spiga barrata.',
      );
    }
    if (q.includes('lattosi')) {
      notes.push(
        '• Lattosio: puoi scegliere latte e yogurt senza lattosio oppure Parmigiano Reggiano stagionato 24+ mesi, che ne è naturalmente privo.',
      );
    }
    return { reply: notes.join('\n'), allergenAlert: '' };
  }

  // 10. Friendly deterministic directory tailored to user profile
  const caps = getProfileCapabilities(profile, Boolean(energyProfile?.enabled));
  const activeConds = profile.conditions
    .map((id) => HEALTH_CONDITIONS.find((c) => c.id === id)?.label || id)
    .join(', ');
  const activeAlls = Array.from(activeAllergens)
    .map((id) => ALLERGEN_CATALOG.find((a) => a.id === id)?.label || id)
    .join(', ');

  const suggestions: string[] = [
    '• "Come sto andando oggi?" — riepilogo sereno della tua giornata.',
  ];
  if (caps.showGlycemia) {
    suggestions.push('• "Glicemia bassa: cosa faccio?" o "Glicemia alta" — guida calma passo per passo.');
    suggestions.push('• "Posso mangiare le patate?" o "Quanta frutta posso mangiare?"');
  } else {
    suggestions.push('• "Quante kcal dovrei assumere?" — stima del fabbisogno e consigli per il peso.');
    suggestions.push('• "Come ridurre il sale?" o "Alimenti per il colesterolo" — consigli CREA.');
  }
  suggestions.push('• "Idee per cena / pranzo / colazione" — proposte adatte ai tuoi allergeni.');
  suggestions.push('• Il nome di un alimento (es. "farro", "ceci", "sgombro", "parmigiano") per la scheda chiara.');

  return {
    reply: [
      'Sono qui per aiutarti con consigli semplici, sicuri e basati sulle linee guida italiane CREA.',
      `Il tuo profilo attivo: ${activeConds || 'Benessere generale'}${activeAlls ? ` · Attenzione a: ${activeAlls}` : ''}.`,
      '\nPuoi toccare uno dei pulsanti rapidi qui sotto oppure scrivermi:',
      ...suggestions,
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
