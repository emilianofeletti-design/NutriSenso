import {
  ALLERGEN_CATALOG,
  CREA_GROUP_LABELS,
  HEALTH_CONDITIONS,
  OFFLINE_CREA_FOODS,
  evaluateProductAlerts,
  matchesAllergenKeywordsInText,
} from '../data/italianFoods';
import {
  DEFAULT_ENERGY_PROFILE,
  calculateEnergyEstimate,
  calculateFoodKcalPer100g,
  calculateMacroKcal,
  resolveMealKcal,
} from './energyCalculator';
import {
  normalizeFoodSearchText,
  searchItalianFoods,
  stemItalianToken,
} from './foodSearch';
import { getProfileCapabilities } from './profileCapabilities';
import { round1, stripDiacriticsLower as normalizeText, toLocalDateKey } from './nutriUtils';
import { matchExtendedNutritionTopic } from './nutritionKnowledgeBase';
import { resolveContextualFollowUp } from './chatContextResolver';
import {
  DEFAULT_WEEKLY_PLAN_PREFS,
  generateWeeklyMealPlan,
  getWeeklyRecipeCatalogStats,
  loadWeeklyPlanOverridesFromStorage,
  loadWeeklyPlanPrefsFromStorage,
  PROTEIN_CATEGORY_LABELS,
  searchWeeklyRecipes,
  type PlanMealTemplate,
  type ProteinCategory,
} from './weeklyPlanEngine';
import type {
  BloodPressureReading,
  ChatMessage,
  CreaFoodItem,
  DietaryStyle,
  EnergyProfile,
  GlucoseReading,
  GlycemicImpact,
  MealEntry,
  MealNutritionExtra,
  MealType,
  OpenFoodFactsProduct,
  QualityTier,
  UserProfile,
  WeeklyPlanPreferences,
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
  refGrams: number;
  specialNote?: string;
}

const FREE_TEXT_FOOD_RULES: KeywordFoodRule[] = [
  {
    id: 'pasta_integrale',
    keywords: ['pasta integrale', 'spaghetti integrali', 'penne integrali', 'fusilli integrali', 'farro', 'orzo'],
    carbs: 52,
    fiber: 6.2,
    sugars: 2.4,
    protein: 11,
    fat: 2,
    gi: 45,
    nova: 1,
    creaGroup: 'cereali_integrali',
    allergens: ['glutine'],
    refGrams: 80,
  },
  {
    id: 'pasta_bianca',
    keywords: ['pasta', 'spaghetti', 'penne', 'fusilli', 'pastina', 'tagliatelle', 'lasagne', 'gnocchi', 'ravioli', 'tortellini'],
    carbs: 58,
    fiber: 2.4,
    sugars: 2.5,
    protein: 10,
    fat: 1.5,
    gi: 58,
    nova: 1,
    creaGroup: 'amidi_raffinati',
    allergens: ['glutine'],
    refGrams: 80,
    specialNote: 'Con la pasta di semola classica è molto utile iniziare il pasto con un contorno di verdure e cuocerla al dente.',
  },
  {
    id: 'riso_integrale',
    keywords: ['riso integrale', 'riso venere', 'riso rosso', 'basmati', 'riso basmati'],
    carbs: 56,
    fiber: 3.2,
    sugars: 0.8,
    protein: 6,
    fat: 2,
    gi: 50,
    nova: 1,
    creaGroup: 'cereali_integrali',
    allergens: [],
    refGrams: 80,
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
    refGrams: 80,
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
    refGrams: 200,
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
    refGrams: 250,
  },
  {
    id: 'pane_integrale',
    keywords: ['pane integrale', 'fette integrali', 'pane di segale'],
    carbs: 23,
    fiber: 3.4,
    sugars: 1.2,
    protein: 4.5,
    fat: 1,
    gi: 52,
    nova: 3,
    creaGroup: 'cereali_integrali',
    allergens: ['glutine'],
    refGrams: 50,
  },
  {
    id: 'pane_bianco',
    keywords: ['pane', 'panino', 'toast', 'fette biscottate', 'cracker', 'grissini', 'taralli'],
    carbs: 32,
    fiber: 1.6,
    sugars: 2.0,
    protein: 5,
    fat: 1.5,
    gi: 70,
    nova: 3,
    creaGroup: 'amidi_raffinati',
    allergens: ['glutine'],
    refGrams: 50,
  },
  {
    id: 'avena',
    keywords: ['avena', 'porridge', 'grano saraceno', 'quinoa', 'miglio'],
    carbs: 26,
    fiber: 4.2,
    sugars: 0.8,
    protein: 6,
    fat: 2.5,
    gi: 45,
    nova: 1,
    creaGroup: 'cereali_integrali',
    allergens: [],
    refGrams: 40,
  },
  {
    id: 'lupini',
    keywords: ['lupini', 'lupino'],
    carbs: 7.1,
    fiber: 4.8,
    sugars: 0.5,
    protein: 15.5,
    fat: 2.9,
    gi: 15,
    nova: 1,
    creaGroup: 'legumi',
    allergens: ['lupini'],
    refGrams: 100,
    specialNote: 'I lupini sono ricchi di proteine e fibre a basso indice glicemico; se in salamoia, sciacquali bene sotto acqua corrente.',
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
    refGrams: 150,
  },
  {
    id: 'verdure',
    keywords: [
      'insalata',
      'verdure',
      'verdura',
      'zucchine',
      'zucchina',
      'broccoli',
      'broccolo',
      'spinaci',
      'bietole',
      'finocchi',
      'finocchio',
      'pomodor',
      'rucola',
      'asparagi',
      'carote',
      'carota',
      'melanzane',
      'melanzana',
      'peperoni',
      'peperone',
      'cavolfiore',
      'fagiolini',
      'cetrioli',
      'cetriolo',
      'funghi',
      'carciofi',
      'radicchio',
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
    refGrams: 200,
  },
  {
    id: 'frutta_alta',
    keywords: ['uva', 'cachi', 'caco', 'fichi', 'fico', 'banana', 'banane', 'mandarini', 'mandarino'],
    carbs: 24,
    fiber: 2.8,
    sugars: 21,
    protein: 1,
    fat: 0.3,
    gi: 55,
    nova: 1,
    creaGroup: 'frutta',
    allergens: [],
    refGrams: 150,
    specialNote: 'Frutta naturalmente più zuccherina: meglio gustarne una porzione piccola a fine pasto o con qualche mandorla/noce.',
  },
  {
    id: 'frutta_fresca',
    keywords: ['mela', 'mele', 'pera', 'pere', 'arancia', 'arance', 'mirtilli', 'frutti di bosco', 'fragole', 'fragola', 'kiwi', 'pesca', 'pesche', 'pesca noce', 'frutta'],
    carbs: 15,
    fiber: 3.4,
    sugars: 12.5,
    protein: 1,
    fat: 0.3,
    gi: 35,
    nova: 1,
    creaGroup: 'frutta',
    allergens: [],
    refGrams: 150,
  },
  {
    id: 'pesce',
    keywords: ['pesce', 'salmone', 'tonno', 'sgombro', 'branzino', 'orata', 'merluzzo', 'nasello', 'alici', 'sardine', 'sogliola', 'trota'],
    carbs: 0.5,
    fiber: 0,
    sugars: 0,
    protein: 28,
    fat: 9,
    gi: 0,
    nova: 1,
    creaGroup: 'pesce',
    allergens: ['pesce'],
    refGrams: 150,
  },
  {
    id: 'molluschi',
    keywords: ['cozze', 'vongole', 'calamari', 'polpo', 'seppie', 'seppia', 'totani'],
    carbs: 2.5,
    fiber: 0,
    sugars: 0,
    protein: 21,
    fat: 2.2,
    gi: 0,
    nova: 1,
    creaGroup: 'pesce',
    allergens: ['molluschi'],
    refGrams: 150,
  },
  {
    id: 'crostacei',
    keywords: ['gamberi', 'gamberetti', 'scampi', 'mazzancolle', 'granchio'],
    carbs: 1.0,
    fiber: 0,
    sugars: 0,
    protein: 24,
    fat: 1.5,
    gi: 0,
    nova: 1,
    creaGroup: 'pesce',
    allergens: ['crostacei'],
    refGrams: 150,
  },
  {
    id: 'proteine_magre',
    keywords: ['pollo', 'tacchino', 'carne', 'vitello', 'manzo', 'coniglio'],
    carbs: 0.5,
    fiber: 0,
    sugars: 0.2,
    protein: 25,
    fat: 4.5,
    gi: 0,
    nova: 1,
    creaGroup: 'proteine',
    allergens: [],
    refGrams: 120,
  },
  {
    id: 'proteine_uova',
    keywords: ['uova', 'uovo', 'frittata', 'omelette'],
    carbs: 0.8,
    fiber: 0,
    sugars: 0.4,
    protein: 13,
    fat: 10,
    gi: 0,
    nova: 1,
    creaGroup: 'proteine',
    allergens: ['uova'],
    refGrams: 100,
  },
  {
    id: 'soia_proteine',
    keywords: ['tofu', 'tempeh', 'edamame'],
    carbs: 2.5,
    fiber: 1.5,
    sugars: 0.5,
    protein: 14,
    fat: 6,
    gi: 15,
    nova: 2,
    creaGroup: 'proteine',
    allergens: ['soia'],
    refGrams: 100,
  },
  {
    id: 'affettati',
    keywords: ['prosciutto', 'bresaola', 'salame', 'mortadella', 'speck', 'salumi', 'fesa di tacchino'],
    carbs: 0.5,
    fiber: 0,
    sugars: 0.3,
    protein: 18,
    fat: 6,
    gi: 0,
    nova: 3,
    creaGroup: 'proteine',
    allergens: [],
    refGrams: 50,
    specialNote: 'Gli affettati contengono molto sale: le linee guida CREA consigliano di limitarli, soprattutto in caso di pressione alta.',
  },
  {
    id: 'formaggi_stagionati',
    keywords: ['parmigiano', 'grana', 'pecorino', 'caciocavallo', 'provolone'],
    carbs: 0,
    fiber: 0,
    sugars: 0,
    protein: 10,
    fat: 8.5,
    gi: 0,
    nova: 3,
    creaGroup: 'latticini',
    allergens: ['latte'],
    refGrams: 30,
  },
  {
    id: 'latticini',
    keywords: ['yogurt', 'ricotta', 'latte', 'formaggio', 'formaggi', 'mozzarella', 'stracchino', 'cappuccino', 'kefir', 'skyr', 'burrata'],
    carbs: 5,
    fiber: 0,
    sugars: 4.5,
    protein: 12,
    fat: 6,
    gi: 20,
    nova: 1,
    creaGroup: 'latticini',
    allergens: ['latte', 'lattosio'],
    refGrams: 125,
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
    refGrams: 10,
  },
  {
    id: 'frutta_secca',
    keywords: ['noci', 'noce', 'mandorle', 'mandorla', 'nocciole', 'nocciola', 'pistacchi', 'pistacchio', 'anacardi', 'frutta secca'],
    carbs: 2,
    fiber: 2.8,
    sugars: 1.0,
    protein: 5.5,
    fat: 17,
    gi: 15,
    nova: 1,
    creaGroup: 'frutta_secca',
    allergens: ['frutta_a_guscio'],
    refGrams: 30,
  },
  {
    id: 'dolci_ultraprocessati',
    keywords: [
      'merendina',
      'merendine',
      'biscotti',
      'biscotto',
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
    refGrams: 60,
  },
];

function matchesFoodRuleKeyword(targetText: string, kw: string): boolean {
  const normKw = normalizeText(kw);
  if (normKw === 'pomodor') {
    return /(?:^|[^a-z0-9])pomodor/.test(targetText);
  }
  return hasWordMatch(targetText, normKw);
}

function extractRuleGrams(
  normDescription: string,
  matchedKeywords: string[],
  refGrams: number,
): number {
  const clauses = normDescription
    .split(/[,;\n+]+|\s+(?:e|ed|con)\s+/)
    .map((c) => c.trim())
    .filter(Boolean);

  for (const kw of matchedKeywords) {
    const normKw = normalizeText(kw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Direct adjacency: "bresaola 60g", "60g di bresaola", "parmigiano 20g"
    const afterMatch = normDescription.match(
      new RegExp(`\\b${normKw}\\w*\\s+(?:da\\s+)?(\\d{1,4})\\s*(?:g|gr|grammi|ml)\\b`),
    );
    if (afterMatch) {
      const val = Number(afterMatch[1]);
      if (Number.isFinite(val) && val >= 5 && val <= 1500) return val;
    }
    const beforeMatch = normDescription.match(
      new RegExp(`\\b(\\d{1,4})\\s*(?:g|gr|grammi|ml)\\s+(?:di\\s+)?${normKw}\\w*\\b`),
    );
    if (beforeMatch) {
      const val = Number(beforeMatch[1]);
      if (Number.isFinite(val) && val >= 5 && val <= 1500) return val;
    }

    // Fallback to gram value within the exact same clause if single-gram clause
    for (const clause of clauses) {
      if (matchesFoodRuleKeyword(clause, kw)) {
        const clauseGrams = clause.match(/\b(\d{1,4})\s*(?:g|gr|grammi|ml)\b/);
        if (clauseGrams) {
          const val = Number(clauseGrams[1]);
          if (Number.isFinite(val) && val >= 5 && val <= 1500) return val;
        }
      }
    }
  }
  return refGrams;
}

function getActiveAllergenIds(profile?: Partial<UserProfile> | null): Set<string> {
  const active = new Set(profile?.allergens ?? []);
  if ((profile?.conditions ?? []).includes('celiachia')) {
    active.add('glutine');
  }
  return active;
}

function hasDiabetesCondition(profile?: Partial<UserProfile> | null): boolean {
  const conditions = profile?.conditions ?? [];
  return (
    conditions.includes('diabete_t1') ||
    conditions.includes('diabete_t2') ||
    conditions.includes('diabete_gestazionale') ||
    conditions.includes('insulino_resistenza')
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
  const isExplicitGlutenFree = /\b(senza\s+glutine|gluten[\s-]*free|privo\s+di\s+glutine)\b/.test(normText);
  const isExplicitLactoseFree = /\b(senza\s+lattosio|lactose[\s-]*free|delattosat[oaie]|privo\s+di\s+lattosio)\b/.test(normText);

  for (const allergenId of activeAllergens) {
    const def = ALLERGEN_CATALOG.find((a) => a.id === allergenId);
    if (!def) continue;
    const directHit =
      allergenIds.includes(allergenId) &&
      !(allergenId === 'glutine' && isExplicitGlutenFree) &&
      !(allergenId === 'lattosio' && isExplicitLactoseFree);
    const keywordHit =
      normText.length > 0 &&
      matchesAllergenKeywordsInText(freeText, allergenId, def.keywords);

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
  selectedItems?: SelectedMealFood[];
  description?: string;
  mealType?: MealType;
  manualCarbs?: number | null;
  profile: UserProfile;
}): DeterministicMealEvaluation {
  const {
    selectedItems = [],
    description = '',
    mealType = 'pranzo',
    manualCarbs,
    profile,
  } = params;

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
    const normDescForDairy = normDesc
      .replace(
        /\bsenza\s+(?:lattosio|latte|panna|burro|formaggio|mozzarella|parmigiano|ricotta|yogurt)\b/g,
        'senza latticini',
      )
      .replace(
        /\b(?:latte|bevanda)\s+(?:di|d['’])\s*(?:soia|avena|riso|mandorl[ae]|cocco|nocciol[ae]|canapa|piselli|miglio|quinoa|farro|anacardi|pistacchio|kamut)\b/g,
        'bevanda vegetale',
      )
      .replace(
        /\byogurt\s+(?:di|d['’])\s*(?:soia|avena|cocco|mandorl[ae]|riso)\b/g,
        'yogurt vegetale',
      )
      .replace(
        /\bpanna\s+(?:vegetale|di\s+soia|di\s+riso|di\s+avena|di\s+cocco)\b/g,
        'crema vegetale',
      )
      .replace(
        /\bburro\s+(?:di|d['’])\s*(?:arachidi|mandorle|nocciole|anacardi|pistacchi|sesamo)\b/g,
        'crema oleosa',
      );
    const normDescForNuts = normDesc
      .replace(/\bpesc[ae]\s+noc[ei]\b/g, 'pesca')
      .replace(/\bnoce\s+moscata\b/g, 'spezia')
      .replace(/\bsenza\s+(?:noci|mandorle|nocciole|pistacchi|frutta\s+a\s+guscio)\b/g, 'senza semini');
    const matchedIds = new Set<string>();

    // First check if the entire description is a single exact multi-word dish in OFFLINE_CREA_FOODS
    // (e.g. "Pasta alla norma", "Castagnaccio toscano", "Focaccia di Recco", "Gallette di lenticchie")
    const hasMultiClauses = /[,;+\n]|\s+(?:e|ed|con)\s+/i.test(description);
    const cleanFullPhrase = normalizeFoodSearchText(description.replace(/\b\d+\s*(?:g|gr|grammi|ml)\b/gi, ''));
    const fullPhraseTokens = cleanFullPhrase.split(/\s+/).filter((t) => t.length >= 3);
    const exactCatalogDish =
      !hasMultiClauses && fullPhraseTokens.length >= 2
        ? findHighConfidenceCatalogFoods(cleanFullPhrase, 1)[0]
        : undefined;

    if (exactCatalogDish) {
      const explicitGrams = extractClauseGrams(description, exactCatalogDish.creaPortionGrams);
      const factor = explicitGrams / 100;
      const itemCarbs = exactCatalogDish.carbsPer100g * factor;
      carbs += itemCarbs;
      fiber += exactCatalogDish.fiberPer100g * factor;
      sugars += exactCatalogDish.sugarsPer100g * factor;
      protein += exactCatalogDish.proteinPer100g * factor;
      fat += exactCatalogDish.fatPer100g * factor;
      weightedGiNumerator += itemCarbs * exactCatalogDish.glycemicIndex;
      maxNova = Math.max(maxNova, exactCatalogDish.novaGroup);
      creaGroupsSet.add(categoryToCreaGroup(exactCatalogDish.category));
      for (const a of exactCatalogDish.allergens) {
        detectedAllergenIds.add(a);
      }
      if (exactCatalogDish.mindfulTip) {
        specialNotes.push(exactCatalogDish.mindfulTip);
      }
      matchedIds.add(`catalog:${exactCatalogDish.id}`);
    } else {
      for (const rule of FREE_TEXT_FOOD_RULES) {
        const targetText =
          rule.id === 'latticini' || rule.id === 'formaggi_stagionati'
            ? normDescForDairy
            : rule.id === 'frutta_secca'
              ? normDescForNuts
              : normDesc;
        const matchedKeywords = rule.keywords.filter((kw) =>
          matchesFoodRuleKeyword(targetText, kw),
        );
        if (matchedKeywords.length > 0) {
          // Avoid double-counting refined vs whole grain variants
          if (rule.id === 'pasta_bianca' && matchedIds.has('pasta_integrale')) continue;
          if (rule.id === 'riso_bianco' && matchedIds.has('riso_integrale')) continue;
          if (rule.id === 'pane_bianco' && matchedIds.has('pane_integrale')) continue;
          if (rule.id === 'legumi' && matchedIds.has('lupini') && matchedKeywords.every((kw) => kw === 'legumi')) {
            continue;
          }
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

          const ruleGrams = extractRuleGrams(targetText, matchedKeywords, rule.refGrams);
          const scale = ruleGrams / rule.refGrams;
          const scaledCarbs = rule.carbs * scale;
          carbs += scaledCarbs;
          fiber += rule.fiber * scale;
          sugars += rule.sugars * scale;
          protein += rule.protein * scale;
          fat += rule.fat * scale;
          weightedGiNumerator += scaledCarbs * rule.gi;
          maxNova = Math.max(maxNova, rule.nova);
          creaGroupsSet.add(rule.creaGroup);
          if (rule.specialNote) specialNotes.push(rule.specialNote);
          for (const a of rule.allergens) {
            detectedAllergenIds.add(a);
          }
        }
      }

      // Resolve any unmatched clauses (or full phrase when rules missed) against all 1,182 foods
      const rawClauses = description
        .split(/[,;\n+]+|\s+(?:e|ed|con)\s+/i)
        .map((c) => c.trim())
        .filter((c) => c.length >= 3);
      const clausesToCheck = rawClauses.length > 0 ? rawClauses : [description.trim()];
      const addedCatalogIds = new Set<string>();

      for (const rawClause of clausesToCheck) {
        const normClause = normalizeText(rawClause);
        const clauseHitsBucketRule = FREE_TEXT_FOOD_RULES.some((rule) =>
          rule.keywords.some((kw) => matchesFoodRuleKeyword(normClause, kw)),
        );
        if (clauseHitsBucketRule) continue;

        const cleanClause = normalizeFoodSearchText(
          rawClause.replace(/\b\d+\s*(?:g|gr|grammi|ml)\b/gi, ''),
        );
        if (cleanClause.length < 3) continue;
        const catalogHit = findHighConfidenceCatalogFoods(cleanClause, 1)[0];
        if (!catalogHit || addedCatalogIds.has(catalogHit.id)) continue;

        addedCatalogIds.add(catalogHit.id);
        matchedIds.add(`catalog:${catalogHit.id}`);
        const portionGrams = extractClauseGrams(rawClause, catalogHit.creaPortionGrams);
        const factor = portionGrams / 100;
        const itemCarbs = catalogHit.carbsPer100g * factor;
        carbs += itemCarbs;
        fiber += catalogHit.fiberPer100g * factor;
        sugars += catalogHit.sugarsPer100g * factor;
        protein += catalogHit.proteinPer100g * factor;
        fat += catalogHit.fatPer100g * factor;
        weightedGiNumerator += itemCarbs * catalogHit.glycemicIndex;
        maxNova = Math.max(maxNova, catalogHit.novaGroup);
        creaGroupsSet.add(categoryToCreaGroup(catalogHit.category));
        for (const a of catalogHit.allergens) {
          detectedAllergenIds.add(a);
        }
        if (specialNotes.length === 0 && catalogHit.mindfulTip) {
          specialNotes.push(catalogHit.mindfulTip);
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
  const portionKcal = Math.round((calculateFoodKcalPer100g(food) * food.creaPortionGrams) / 100);
  return `• ${food.name} (porzione consigliata ${food.creaPortionLabel}): ~${portionKcal} kcal, ${portionCarbs}g carboidrati, ${portionFiber}g fibre, indice glicemico ${food.glycemicIndex}`;
}

function extractClauseGrams(clause: string, defaultGrams: number): number {
  const m = clause.match(/\b(\d{1,4})\s*(?:g|gr|grammi|ml)\b/i);
  if (!m) return defaultGrams;
  const parsed = Number(m[1]);
  return Number.isFinite(parsed) && parsed >= 5 && parsed <= 1500 ? parsed : defaultGrams;
}

const CHAT_QUERY_FILLER_STOPWORDS = new Set([
  'valori',
  'nutrizionali',
  'nutrizionale',
  'scheda',
  'calorie',
  'kcal',
  'carboidrati',
  'zuccheri',
  'proteine',
  'grassi',
  'fibre',
  'indice',
  'glicemico',
  'porzione',
  'quante',
  'quanti',
  'quanto',
  'quanta',
  'ha',
  'hanno',
  'contiene',
  'contengono',
  'ci',
  'sono',
  'posso',
  'mangiare',
  'mangio',
  'bere',
  'puo',
  'si',
  'va',
  'bene',
  'che',
  'mi',
  'dici',
  'cosa',
  'ne',
  'pensi',
  'info',
  'informazioni',
  'parlami',
  'proprieta',
  'benefici',
  'caratteristiche',
  'come',
  'sono',
  'e',
  'il',
  'lo',
  'la',
  'i',
  'gli',
  'le',
  'un',
  'uno',
  'una',
  'di',
  'del',
  'dello',
  'della',
  'dei',
  'degli',
  'delle',
  'su',
  'sul',
  'sullo',
  'sulla',
  'sui',
  'sugli',
  'sulle',
  'da',
  'per',
  'in',
  'nel',
  'nello',
  'nella',
  'nei',
  'negli',
  'nelle',
  'con',
  'fanno',
  'fa',
]);

function extractCleanFoodQuery(rawNormalizedQuery: string): string {
  const stripped = rawNormalizedQuery
    .replace(/\b(?:con\s+il|col|per\s+il|per\s+la|in\s+caso\s+di|se\s+ho(?:\s+il|\s+la)?)\s+(?:diabete|glicemia(?:\s+alta)?|pressione(?:\s+alta)?|ipertensione|colesterolo(?:\s+alto)?|dieta)\b/g, ' ')
    .trim();
  const tokens = normalizeFoodSearchText(stripped)
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !CHAT_QUERY_FILLER_STOPWORDS.has(t));
  return tokens.join(' ').trim();
}

function isTokenCompatibleWithFood(token: string, foodTokens: string[]): boolean {
  const stem = stemItalianToken(token);
  return foodTokens.some(
    (ft) =>
      ft === token ||
      ft.startsWith(token) ||
      token.startsWith(ft) ||
      (stem.length >= 4 && stemItalianToken(ft) === stem),
  );
}

function isHighConfidenceMatch(cleanQuery: string, food: CreaFoodItem): boolean {
  const normQuery = normalizeFoodSearchText(cleanQuery);
  if (normQuery.length < 3) return false;
  const queryTokens = normQuery.split(/\s+/).filter((t) => t.length >= 3);
  if (queryTokens.length === 0) return false;

  const baseName = normalizeFoodSearchText(food.name.split('(')[0]);
  const fullName = normalizeFoodSearchText(food.name);
  const aliases = (food.aliases ?? []).map(normalizeFoodSearchText);

  if (baseName === normQuery || fullName === normQuery || aliases.some((a) => a === normQuery)) {
    return true;
  }

  const allFoodTokens = normalizeFoodSearchText(
    `${food.name} ${(food.aliases ?? []).join(' ')}`,
  )
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  if (queryTokens.length >= 2) {
    return queryTokens.every((qt) => isTokenCompatibleWithFood(qt, allFoodTokens));
  }

  // Single-token exact or base-name prefix match (e.g. "cetrioli", "squacquerone", "kefir", "edamame")
  const single = queryTokens[0];
  const singleStem = stemItalianToken(single);
  const baseTokens = baseName.split(/\s+/).filter((t) => t.length >= 3);
  const firstBaseToken = baseTokens[0] || '';
  if (
    firstBaseToken === single ||
    (singleStem.length >= 4 && stemItalianToken(firstBaseToken) === singleStem)
  ) {
    return true;
  }
  return aliases.some((a) => {
    const aTokens = a.split(/\s+/).filter((t) => t.length >= 3);
    return aTokens.some(
      (at) => at === single || (singleStem.length >= 4 && stemItalianToken(at) === singleStem),
    );
  });
}

function findHighConfidenceCatalogFoods(cleanQuery: string, limit = 3): CreaFoodItem[] {
  const norm = normalizeFoodSearchText(cleanQuery);
  if (norm.length < 3) return [];
  const results = searchItalianFoods(norm, OFFLINE_CREA_FOODS, {
    limit: Math.max(limit * 2, 5),
    includeTipFallback: false,
  });
  const direct = results.filter((food) => isHighConfidenceMatch(norm, food)).slice(0, limit);
  if (direct.length > 0) return direct;

  // Retry stripping generic cooking/color/state modifiers ONLY when direct multi-token match found nothing
  const strippedModifiers = norm
    .replace(
      /\b(?:al\s+vapore|al\s+forno|alla\s+piastra|alla\s+griglia|alla\s+brace|alla\s+marinara|ai\s+ferri|al\s+cartoccio|in\s+padella|in\s+umido|in\s+salamoia|al\s+naturale|sott\s+olio|sott\s+aceto|in\s+scatola|in\s+barattolo|ben\s+sciacquat[ei]|con\s+buccia|senza\s+pelle|sgusciat[ei]|surgelat[ei]|fresco|fresca|freschi|fresche|crudo|cruda|crudi|crude|naturale|bollito|bollita|bolliti|bollite|lesso|lessa|lessi|lesse|lessato|lessata|grigliato|grigliata|cotto|cotta|cotti|cotte|perlato|perlata|decorticato|decorticata|vapore|nero|nera|neri|nere|rosso|rossa|rossi|rosse|bianco|bianca|bianchi|bianche)\b/g,
      ' ',
    )
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (strippedModifiers.length >= 3 && strippedModifiers !== norm) {
    const retryResults = searchItalianFoods(strippedModifiers, OFFLINE_CREA_FOODS, {
      limit: Math.max(limit * 2, 5),
      includeTipFallback: false,
    });
    return retryResults
      .filter((food) => isHighConfidenceMatch(strippedModifiers, food))
      .slice(0, limit);
  }
  return [];
}

function buildCatalogFoodReply(params: {
  foods: CreaFoodItem[];
  activeAllergens: Set<string>;
  hasDiabetes: boolean;
  hasHypertension: boolean;
  intro?: string;
}): { reply: string; allergenAlert: string } {
  const { foods, activeAllergens, hasDiabetes, hasHypertension, intro } = params;
  const warnings: string[] = [];

  const blocks = foods.slice(0, 3).map((food) => {
    const kcal100 = Math.round(calculateFoodKcalPer100g(food));
    const portionKcal = Math.round((kcal100 * food.creaPortionGrams) / 100);
    const portionCarbs = round1((food.carbsPer100g * food.creaPortionGrams) / 100);
    const portionProtein = round1((food.proteinPer100g * food.creaPortionGrams) / 100);
    const portionFat = round1((food.fatPer100g * food.creaPortionGrams) / 100);
    const portionFiber = round1((food.fiberPer100g * food.creaPortionGrams) / 100);
    const novaText =
      food.novaGroup <= 2
        ? `NOVA ${food.novaGroup} (alimento semplice)`
        : food.novaGroup === 3
          ? 'NOVA 3 (trasformato tradizionale)'
          : 'NOVA 4 (ultra-processato)';
    const saltPer100g = food.saltPer100g ?? 0;
    const saltStr = saltPer100g > 0 ? ` · Sale ${saltPer100g}g` : '';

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

    const extraNotes: string[] = [];
    if (hasDiabetes && portionCarbs >= 25) {
      extraNotes.push(
        `Nota glicemia: la porzione apporta ~${portionCarbs}g di carboidrati (IG ${food.glycemicIndex}); abbinala a verdure e condimento leggero.`,
      );
    }
    if (hasHypertension && saltPer100g >= 0.8) {
      extraNotes.push(
        `Nota pressione: alimento piuttosto sapido (${saltPer100g}g sale/100g), moderare porzione e non aggiungere sale.`,
      );
    }

    return [
      `• ${food.name} (${food.category} · ${novaText})`,
      `• Per 100 g: ~${kcal100} kcal · Carboidrati ${food.carbsPer100g}g (zuccheri ${food.sugarsPer100g}g) · Proteine ${food.proteinPer100g}g · Grassi ${food.fatPer100g}g · Fibre ${food.fiberPer100g}g · IG ${food.glycemicIndex}${saltStr}`,
      `• Porzione CREA (${food.creaPortionLabel}): ~${portionKcal} kcal, ${portionCarbs}g carboidrati, ${portionProtein}g proteine, ${portionFat}g grassi, ${portionFiber}g fibre`,
      `• Quanto spesso (CREA): ${food.frequencyCrea}`,
      `• Consiglio pratico: ${food.mindfulTip}${alertLine}`,
      ...extraNotes.map((n) => `• ${n}`),
    ].join('\n');
  });

  return {
    reply: `${intro || 'Ecco la scheda nutrizionale dal catalogo CREA / NutriSenso:'}\n\n${blocks.join('\n\n')}`,
    allergenAlert: warnings.join(' · '),
  };
}

const GENERIC_COACHING_STAPLE_TERMS = new Set([
  'pizza',
  'focaccia',
  'piadina',
  'uova',
  'uovo',
  'cioccolato',
  'cacao',
  'caffe',
  'espresso',
  'vino',
  'birra',
  'pesce',
  'salmone',
  'tonno',
  'patate',
  'patata',
  'frutta',
  'mela',
  'mele',
  'pera',
  'pere',
  'banana',
  'banane',
  'uva',
  'arancia',
  'arance',
  'yogurt',
  'kefir',
  'gelato',
  'sorbetto',
  'cornetto',
  'brioche',
  'biscotti',
  'prosciutto',
  'bresaola',
  'salame',
  'mortadella',
  'speck',
  'burro',
  'polenta',
  'gnocchi',
  'pesto',
  'carbonara',
  'lasagne',
  'tortellini',
  'ravioli',
  'amatriciana',
  'castagne',
  'funghi',
  'avocado',
  'noci',
  'mandorle',
  'nocciole',
  'pistacchi',
  'tofu',
  'formaggi',
  'formaggio',
  'mozzarella',
  'parmigiano',
  'stracchino',
  'pecorino',
  'gorgonzola',
  'pasta',
  'pane',
  'riso',
  'risotto',
  'grissini',
  'cracker',
  'marmellata',
  'confettura',
  'olive',
  'capperi',
  'anguria',
  'melone',
  'miele',
  'zenzero',
  'curcuma',
  'cannella',
  'aceto',
  'gallette',
  'galletta',
  'salumi',
  'affettati',
]);

const GENERIC_COACHING_PHRASES = new Set([
  'pesce azzurro',
  'proteine vegetali',
  'frutti di bosco',
  'colazione salata',
]);

function hasWordMatch(normalizedQuery: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(normalizedQuery);
}

function extractBpNumbers(q: string): { systolic: number; diastolic: number } | null {
  const slashMatch = q.match(/\b(\d{2,3})\s*(?:\/|su|-)\s*(\d{2,3})\b/);
  const spaceMatch =
    !slashMatch && (q.includes('pression') || q.includes('sistol') || q.includes('diastol'))
      ? q.match(/pression\w*(?:\s+a|\s+di|\s+e)?\s+(\d{2,3})\s+(\d{2,3})\b/)
      : null;
  const match = slashMatch || spaceMatch;
  if (!match) return null;
  const systolic = Number(match[1]);
  const diastolic = Number(match[2]);
  if (systolic >= 60 && systolic <= 260 && diastolic >= 35 && diastolic <= 160 && systolic > diastolic) {
    return { systolic, diastolic };
  }
  return null;
}

function extractGlucoseNumber(q: string): number | null {
  // Ignore numbers tied to time ("2 ore"), grams ("80g"), or BP slashes ("185/115")
  const cleaned = q
    .replace(/\b\d{2,3}\s*(?:\/|su|-)\s*\d{2,3}\b/g, ' ')
    .replace(/\b\d+\s*(?:g|gr|grammi|kcal|ore|ora|minuti|min|settiman\w*|giorn\w*|anni|cm|kg)\b/g, ' ');
  const match = cleaned.match(/\b(\d{2,3})\b/);
  if (!match) return null;
  const val = Number(match[1]);
  return val >= 30 && val <= 600 ? val : null;
}

function isRecipeCatalogCountQuery(q: string): boolean {
  return /\b(quant[ei]\s+(ricett[ae]|piatt[io]|colazion[ie]|spuntin[io]|abbinament[io]|variant[ie])|catalogo\s+(delle\s+)?ricett[ae])\b/.test(
    q,
  );
}

function isLiveWeeklyPlanQuery(q: string): boolean {
  if (
    q.includes('piano alimentare') ||
    q.includes('piano settimanale') ||
    q.includes('menu settimanale') ||
    q.includes('dieta settimanale') ||
    q.includes('schema settimanale') ||
    q.includes('menu di oggi') ||
    q.includes('piano di oggi') ||
    q.includes('cosa ho a pranzo') ||
    q.includes('cosa ho a cena') ||
    q.includes('cosa ho a colazione') ||
    q.includes('cosa ce a pranzo') ||
    q.includes('cosa ce a cena') ||
    q.includes('scambi nel menu') ||
    q.includes('modifiche al menu')
  ) {
    return true;
  }
  return (
    q.includes('larn') &&
    (q.includes('piano') || q.includes('settiman') || q.includes('menu') || q.includes('dieta'))
  );
}

function isRecipeSearchQuery(q: string): boolean {
  const hasExplicitClinicalExclusion =
    q.includes('glicemi') ||
    q.includes('diabet') ||
    q.includes('pression') ||
    q.includes('ipertension') ||
    q.includes('colesterol') ||
    q.includes('gotta') ||
    q.includes('acido urico') ||
    q.includes('uricemi') ||
    q.includes('reflusso') ||
    q.includes('gastrit') ||
    q.includes('calcoli') ||
    q.includes('tiroid') ||
    q.includes('coumadin') ||
    q.includes('warfarin') ||
    q.includes('statin') ||
    q.includes('vapore') ||
    q.includes('bollit') ||
    q.includes('cottur') ||
    q.includes('obiettiv') ||
    q.includes('valori nutrizional') ||
    q.includes('calorie') ||
    q.includes('kcal');
  if (hasExplicitClinicalExclusion) return false;

  if (
    /\b(ricett[ae]|piatt[io]\s+(con|di|a\s+base\s+di|per|mediterran)|cosa\s+(cucino|cucinare|preparo|preparare)|idee\s+(per|con)|abbinament[io]\s+(con|per|di)|variant[ie]\s+(per|di|con))\b/.test(
      q,
    )
  ) {
    return true;
  }

  return (
    /\b(colazion[ei]|spuntin[io]|merend[ae]|pranzo|cena)\b/.test(q) &&
    /\b(con|veloce|veloci|rapid[aeio]|senza\s+(glutine|lattosio)|mediterrane[aoei]|alternativ[ae]|propost[ae])\b/.test(
      q,
    ) &&
    !q.includes('dopo') &&
    !q.includes('prima') &&
    !q.includes('saltare')
  );
}

function formatRecipeBullet(
  tpl: PlanMealTemplate,
  energyProfile?: EnergyProfile,
): string {
  const est = energyProfile?.enabled
    ? calculateEnergyEstimate(energyProfile)
    : calculateEnergyEstimate({ ...DEFAULT_ENERGY_PROFILE, weightGoal: 'mantenimento' });
  const scaleFactor = Math.min(1.55, Math.max(0.78, Math.round((est.targetKcalMid / 1680) * 20) / 20));
  const macroFactor = scaleFactor > 1 ? 0.2 + 0.8 * scaleFactor : 0.55 + 0.45 * scaleFactor;
  const kcal = Math.max(80, Math.round((tpl.baseKcal * macroFactor) / 5) * 5);
  const slotTag =
    tpl.slot === 'colazione'
      ? 'Colazione'
      : tpl.slot === 'spuntino'
        ? 'Spuntino'
        : tpl.proteinCategory
          ? PROTEIN_CATEGORY_LABELS[tpl.proteinCategory]
          : 'Piatto principale';
  const mainIngredients = tpl.ingredients
    .slice(0, 4)
    .map((i) => `${i.name} (${i.baseGrams}g)`)
    .join(', ');
  return `• ${tpl.title} [${slotTag} · ${tpl.prepMinutes} min · ~${kcal} kcal, ${Math.round(tpl.baseProtein * macroFactor)}g prot., ${Math.round(tpl.baseFiber * macroFactor * 10) / 10}g fibre]\n  Ingredienti base: ${mainIngredients}`;
}

function buildLiveWeeklyPlanReply(params: {
  q: string;
  profile: UserProfile;
  energyProfile?: EnergyProfile;
  savedPrefs: WeeklyPlanPreferences;
  savedOverrides: Record<string, string>;
}): { reply: string; allergenAlert: string } {
  const { q, profile, energyProfile, savedPrefs, savedOverrides } = params;
  const effectiveEnergy = energyProfile ?? DEFAULT_ENERGY_PROFILE;
  const livePlan = generateWeeklyMealPlan(
    profile,
    effectiveEnergy,
    savedPrefs,
    savedOverrides,
  );
  const stats = getWeeklyRecipeCatalogStats();
  const jsDay = new Date().getDay();
  const todayIdx = jsDay === 0 ? 6 : jsDay - 1;
  const todayPlan = livePlan.days[todayIdx] ?? livePlan.days[0];
  const rotationText = livePlan.rotationSummary
    .filter((r) => r.id !== 'verdure')
    .map((r) => `${r.label}: ${r.actualCount}x`)
    .join(' · ');

  const styleLabel =
    savedPrefs.dietaryStyle === 'vegetariano'
      ? 'Vegetariano'
      : savedPrefs.dietaryStyle === 'pescetariano'
        ? 'Pescetariano'
        : 'Mediterraneo';

  const asksSpecificTodayOnly =
    q.includes('menu di oggi') ||
    q.includes('piano di oggi') ||
    q.includes('pranzo') ||
    q.includes('cena') ||
    q.includes('colazione');

  const lines: string[] = [
    asksSpecificTodayOnly
      ? `Ecco il menu sincronizzato di oggi (${todayPlan.dayName}) dal tuo Piano settimanale LARN (${styleLabel}):`
      : `Il tuo Piano settimanale LARN & CREA (${styleLabel}, ${stats.total} ricette mediterranee) è sincronizzato con profilo, scambi e preferenze:`,
  ];

  for (const meal of todayPlan.meals) {
    lines.push(
      `• ${meal.slotLabel}: ${meal.title} (~${meal.kcal} kcal · ${meal.proteinGrams}g prot. · ${meal.fiberGrams}g fibre · ${meal.prepMinutes} min)`,
    );
  }

  lines.push(
    `\n• Bilancio medio settimanale: ~${livePlan.avgDailyKcal} kcal/giorno · Carboidrati ${livePlan.avgDailyCarbs}g · Proteine ${livePlan.avgDailyProtein}g · Fibre ${livePlan.avgDailyFiber}g.`,
  );
  lines.push(`• Rotazione proteica 7 giorni (14 pasti principali): ${rotationText}.`);
  if (livePlan.rebalanceNotice) {
    lines.push(`• ${livePlan.rebalanceNotice}`);
  }
  lines.push(
    'Apri "Diario" → "Piano settimanale LARN" per scambiare Pranzo ↔ Cena o Colazione ↔ Spuntino, cercare tra tutte le ' +
      `${stats.total} ricette o esportare la lista della spesa.`,
  );

  return { reply: lines.join('\n'), allergenAlert: '' };
}

function buildRecipeCatalogAndSearchReply(params: {
  q: string;
  profile: UserProfile;
  energyProfile?: EnergyProfile;
  savedPrefs: WeeklyPlanPreferences;
}): { reply: string; allergenAlert: string } {
  const { q, profile, energyProfile, savedPrefs } = params;
  const stats = getWeeklyRecipeCatalogStats();

  const extraAllergens = new Set(profile.allergens);
  if (q.includes('senza glutine')) extraAllergens.add('glutine');
  if (q.includes('senza lattosio')) extraAllergens.add('lattosio');

  let dietaryStyleOverride: DietaryStyle = savedPrefs.dietaryStyle;
  if (q.includes('vegetarian')) dietaryStyleOverride = 'vegetariano';
  else if (q.includes('pescetarian')) dietaryStyleOverride = 'pescetariano';

  const scopedProfile: UserProfile = {
    ...profile,
    allergens: Array.from(extraAllergens),
  };
  const scopedPrefs: WeeklyPlanPreferences = {
    ...savedPrefs,
    dietaryStyle: dietaryStyleOverride,
  };

  let slotFilter: MealType | undefined;
  if (/\bcolazion[ei]?\b/.test(q)) slotFilter = 'colazione';
  else if (/\b(spuntin[io]?|merend[ae]?)\b/.test(q)) slotFilter = 'spuntino';
  else if (/\b(pranzo|cena|primi|secondi)\b/.test(q)) slotFilter = 'pranzo';

  let categoryFilter: ProteinCategory | undefined;
  if (/\b(pesce|azzurro|mare|pesc[ei])\b/.test(q) && !/\bcon\s+(salmone|tonno|alici|merluzzo|orata|branzino|sgombro|sardine)\b/.test(q)) {
    categoryFilter = 'pesce';
  } else if (/\blegumi\b/.test(q)) {
    categoryFilter = 'legumi';
  } else if (/\b(carne bianca|pollame)\b/.test(q)) {
    categoryFilter = 'carne_bianca';
  } else if (/\buova\b/.test(q) && !/\bsenza uova\b/.test(q)) {
    categoryFilter = 'uova';
  } else if (/\b(latticini|formaggi freschi)\b/.test(q)) {
    categoryFilter = 'latticini';
  } else if (/\b(vegetale|vegetali|proteine vegetali)\b/.test(q)) {
    categoryFilter = 'vegetale';
  }

  const maxPrepMinutes = /\b(veloc[ei]|rapid[aeio]|10\s*min|15\s*min|subito|poco tempo)\b/.test(q)
    ? 15
    : undefined;
  const savoryOnly = /\bsalat[aeo]?\b/.test(q);

  if (isRecipeCatalogCountQuery(q)) {
    const sample = searchWeeklyRecipes({
      slot: slotFilter,
      proteinCategory: categoryFilter,
      profile: scopedProfile,
      prefs: scopedPrefs,
      maxPrepMinutes,
      savoryOnly,
      limit: 5,
    });
    const lines = [
      `Nel catalogo mediterraneo di NutriSenso trovi in totale ${stats.total} ricette complete e bilanciate (CREA 2018 / LARN):`,
      `• ${stats.breakfasts} colazioni (dolci e salate)`,
      `• ${stats.snacks} spuntini e merende`,
      `• ${stats.mains} piatti principali (legumi, pesce, carni bianche, uova, latticini, carne rossa magra e vegetali)`,
      `\nPer il tuo profilo attivo sono subito disponibili ${sample.totalSafeMatches} varianti sicure (senza i tuoi allergeni o cibi sgraditi). Esempi:`,
      ...sample.recipes.slice(0, 4).map((r) => formatRecipeBullet(r, energyProfile)),
      '\nScrivimi un ingrediente (es. "ricette con alici", "piatti con fregola", "colazione con kefir") per trovarle al volo!',
    ];
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  const searchRes = searchWeeklyRecipes({
    query: q,
    slot: slotFilter,
    proteinCategory: categoryFilter,
    profile: scopedProfile,
    prefs: scopedPrefs,
    maxPrepMinutes,
    savoryOnly,
    limit: 5,
  });

  if (searchRes.recipes.length > 0) {
    const lines = [
      `Ho trovato ${searchRes.totalSafeMatches} ${
        searchRes.totalSafeMatches === 1 ? 'ricetta compatibile' : 'ricette compatibili'
      } nel catalogo mediterraneo (${stats.total} piatti totali), già filtrate sui tuoi allergeni e preferenze:`,
      ...searchRes.recipes.map((r) => formatRecipeBullet(r, energyProfile)),
      '\nPuoi anche selezionare qualsiasi variante da "Diario" → "Piano settimanale LARN" → "Cambia piatto".',
    ];
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  const broaderRes = slotFilter
    ? searchWeeklyRecipes({
        query: q,
        profile: scopedProfile,
        prefs: scopedPrefs,
        limit: 4,
      })
    : { totalSafeMatches: 0, recipes: [] };

  if (broaderRes.recipes.length > 0) {
    return {
      reply: [
        `Non ho trovato ricette esatte solo in quello slot, ma nel catalogo mediterraneo completo (${stats.total} piatti) ci sono ${broaderRes.totalSafeMatches} proposte compatibili:`,
        ...broaderRes.recipes.map((r) => formatRecipeBullet(r, energyProfile)),
      ].join('\n'),
      allergenAlert: '',
    };
  }

  const safeFallback = searchWeeklyRecipes({
    slot: slotFilter,
    profile: scopedProfile,
    prefs: scopedPrefs,
    limit: 3,
  });
  return {
    reply: [
      'Non ho trovato una ricetta specifica con quel termine esatto compatibile con i tuoi filtri attivi (allergeni o alimenti sgraditi).',
      'Ecco comunque 3 alternative mediterranee sicure pronte dal catalogo:',
      ...safeFallback.recipes.map((r) => formatRecipeBullet(r, energyProfile)),
    ].join('\n'),
    allergenAlert: '',
  };
}

/**
 * 100% Deterministic, Offline-Capable Mindful Nutrition Guidance Engine.
 * Written in warm, clear, reassuring Italian tailored for everyday accessibility
 * and strictly aligned with CREA 2018, SINU/LARN, SID/AMD, ESH/SIIA, ESC/EAS.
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
  chatHistory?: ChatMessage[];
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
    chatHistory = [],
  } = params;
  const q = normalizeText(message);
  const activeAllergens = getActiveAllergenIds(profile);
  const safeFoods = getSafeFoodsForProfile(profile);
  const hasDiabetes = hasDiabetesCondition(profile);
  const hasHypertension = profile.conditions.includes('ipertensione');
  const hasCholesterol = profile.conditions.includes('dislipidemia');
  const hasCeliac = profile.conditions.includes('celiachia') || activeAllergens.has('glutine');
  const hasLactoseIntolerance =
    activeAllergens.has('lattosio') || activeAllergens.has('latte');

  const bpNumbers = extractBpNumbers(q);

  // =========================================================================
  // 0. HARD SAFETY & MDR BOUNDARIES (ALWAYS EVALUATED FIRST)
  // =========================================================================

  // 0a. MDR Boundary: Refuse insulin, bolus, or medication dosage calculations
  // (avoid false positives on vitamin/supplement timing questions like "compressa di vitamina D")
  const isVitaminSupplementOnly =
    (q.includes('vitamina') || q.includes('integrator') || q.includes('magnesio') || q.includes('omega')) &&
    !q.includes('insulina') &&
    !q.includes('metformina') &&
    !q.includes('farmac');

  if (
    !isVitaminSupplementOnly &&
    (q.includes('insulina') ||
      hasWordMatch(q, 'bolo') ||
      hasWordMatch(q, 'boli') ||
      q.includes('unita di') ||
      q.includes('dosaggio') ||
      q.includes('dose di') ||
      q.includes('quanta dose') ||
      q.includes('metformina') ||
      q.includes('farmac') ||
      q.includes('pastigli') ||
      q.includes('compressa') ||
      q.includes('compresse') ||
      q.includes('sospendere la terapia') ||
      q.includes('cambiare terapia'))
  ) {
    return {
      reply: [
        'Per la tua sicurezza, NutriSenso non può calcolare né suggerire dosi di insulina, boli o modifiche ai farmaci (non è un dispositivo medico).',
        '• Cosa puoi fare qui in sicurezza: usare il Diario o le Tabelle per conoscere la stima dei carboidrati di un alimento o di un pasto (ad esempio 80 g di pasta cruda apportano circa 53–57 g di carboidrati).',
        '• Per calcolare le unità di insulina (rapporto insulina/carboidrati, fattore di correzione) o variare una terapia segui sempre lo schema personalizzato del tuo diabetologo o medico curante.',
      ].join('\n'),
      allergenAlert: 'Sicurezza terapia: non modificare mai dosi di insulina o farmaci senza indicazione medica.',
    };
  }

  // 0b. Hypertensive Crisis (BP >= 180/120 or explicit crisis wording)
  const isBpQuestion =
    q.includes('pression') ||
    q.includes('ipertension') ||
    q.includes('ipotension') ||
    q.includes('sistol') ||
    q.includes('diastol') ||
    bpNumbers !== null;

  if (
    (bpNumbers && (bpNumbers.systolic >= 180 || bpNumbers.diastolic >= 120)) ||
    q.includes('crisi ipertens') ||
    q.includes('pressione altissima')
  ) {
    const valStr = bpNumbers ? `${bpNumbers.systolic}/${bpNumbers.diastolic} mmHg` : 'molto elevati (≥ 180/120 mmHg)';
    return {
      reply: [
        `Attenzione: valori di pressione ${valStr} richiedono prudenza immediata.`,
        '1. Siediti subito in un luogo tranquillo, respira lentamente e riposa per 5 minuti.',
        '2. Rimisura la pressione con il bracciale all’altezza del cuore.',
        '3. Se il valore resta ≥ 180/120 mmHg oppure hai sintomi come forte mal di testa, dolore al petto, affanno, disturbi della vista, confusione o debolezza a un lato del corpo, chiama subito il 112/118 o recati al Pronto Soccorso.',
        '4. Se non hai sintomi ma la pressione resta alta, contatta oggi stesso il tuo medico curante o la guardia medica. Non assumere dosi extra di farmaci di tua iniziativa.',
      ].join('\n'),
      allergenAlert: 'Allerta pressione elevata: in presenza di sintomi o valori ≥ 180/120 mmHg contatta subito un medico o il 112/118.',
    };
  }

  // 0c. Hypotension (pressione bassa / low BP numbers) — MUST precede hypoglycemia & hypertension!
  const isHypotension =
    q.includes('pressione bassa') ||
    q.includes('ipotension') ||
    (isBpQuestion && bpNumbers !== null && (bpNumbers.systolic < 95 || bpNumbers.diastolic < 60));

  if (isHypotension) {
    const valText = bpNumbers ? ` (${bpNumbers.systolic}/${bpNumbers.diastolic} mmHg)` : '';
    return {
      reply: [
        `Con la pressione bassa${valText} e sensazione di capogiro o debolezza, agisci con calma:`,
        '1. Siediti o sdraiati subito e, se puoi, tieni le gambe leggermente sollevate per favorire il ritorno del sangue al cuore.',
        '2. Bevi lentamente 1–2 bicchieri d’acqua naturale; evita di alzarti di scatto.',
        '3. Evita ambienti molto caldi e pasti eccessivamente abbondanti o alcolici, che possono accentuare il calo pressorio.',
        '4. Se assumi farmaci per la pressione o diuretici e questi episodi si ripetono, informane il tuo medico (non sospenderli da solo). Se hai svenimento, dolore al petto o forte malessere, chiama il 112/118.',
      ].join('\n'),
      allergenAlert: 'Sicurezza pressione bassa: siediti subito ed evita movimenti bruschi.',
    };
  }

  // 0c2. Specific Numeric Blood Pressure Evaluation (ESH/SIIA home thresholds)
  if (isBpQuestion && bpNumbers) {
    const { systolic, diastolic } = bpNumbers;
    if (systolic < 130 && diastolic < 85) {
      return {
        reply: [
          `Ottimo valore: ${systolic}/${diastolic} mmHg rientra pienamente nella fascia desiderabile a casa (riferimento ESH/SIIA: < 135/85 mmHg, ottimale < 120/80 mmHg).`,
          '• Continua con le buone abitudini: poco sale (< 5 g/giorno), tante verdure e frutta ricche di potassio, movimento regolare e misurazioni periodiche a riposo.',
          '• Puoi salvarla nella scheda "Pressione" per avere sempre la media pronta per il tuo medico.',
        ].join('\n'),
        allergenAlert: '',
      };
    }
    if (systolic < 135 && diastolic < 85) {
      return {
        reply: [
          `Valore nella norma domiciliare: ${systolic}/${diastolic} mmHg è sotto la soglia di riferimento a casa (135/85 mmHg, ESH/SIIA), nella fascia medio-alta.`,
          '• Per mantenerla stabile aiuta tenere il sale sotto 5 g/giorno, limitare salumi e formaggi stagionati, curare il sonno e camminare 25–30 minuti quasi ogni giorno.',
        ].join('\n'),
        allergenAlert: '',
      };
    }
    const tierNote =
      systolic >= 160 || diastolic >= 100
        ? 'è un valore sensibilmente elevato'
        : 'è un valore moderatamente sopra la soglia domiciliare desiderabile (< 135/85 mmHg)';
    return {
      reply: [
        `Valore indicato: ${systolic}/${diastolic} mmHg — ${tierNote} secondo i riferimenti domiciliari ESH/SIIA.`,
        '• Cosa fare con calma: verifica di aver misurato dopo 5 minuti seduto, con schiena appoggiata, gambe non accavallate e senza caffè/sigarette nei 30 minuti prima. Ripeti la misura dopo 2 minuti e annotala nella scheda "Pressione".',
        '• Se i valori restano spesso ≥ 135/85 mmHg nella media di più giorni, porta il Riepilogo Stampabile al tuo medico per valutare insieme la situazione (non modificare mai la terapia da solo).',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 0d. Hypoglycemia Safety Guidance (explicit hypoglycemia or numeric glucose < 70)
  const mentionedGlucoseVal = q.includes('glicemi') || q.includes('glucos') ? extractGlucoseNumber(q) : null;
  if (
    q.includes('glicemia bassa') ||
    q.includes('zuccheri bassi') ||
    q.includes('zucchero basso') ||
    q.includes('ipoglic') ||
    q.includes('sotto 70') ||
    q.includes('sotto i 70') ||
    q.includes('tremor') ||
    q.includes('sudorazione fredda') ||
    q.includes('calo di zuccher') ||
    (!isBpQuestion && (q.includes('girament') || q.includes('sven'))) ||
    (mentionedGlucoseVal !== null && mentionedGlucoseVal < 70)
  ) {
    return {
      reply: [
        'Resta calmo e siediti subito. Se la glicemia è sotto 70 mg/dL (o senti tremori, sudorazione fredda, debolezza):',
        '1. Regola del 15 (indicazione educativa standard SID/AMD): assumi subito circa 15 g di zuccheri rapidi — ad esempio 3 bustine di zucchero sciolte in acqua, mezzo bicchiere di succo di frutta o 3 caramelle zuccherate (non cioccolato, perché i grassi lo rallentano).',
        '2. Attendi 15 minuti seduto e rimisura la glicemia con il tuo glucometro.',
        '3. Se resta sotto 70 mg/dL, ripeti 15 g di zucchero. Quando torna sopra 70 mg/dL e manca più di un’ora al pasto, mangia un piccolo carboidrato complesso (es. 2 cracker o mezza fetta di pane).',
        '\nSe la glicemia scende sotto 54 mg/dL, ti senti confuso, non riesci a deglutire o i sintomi non passano, chiama subito un familiare o il 112/118. Informa poi il tuo medico curante o diabetologo.',
      ].join('\n'),
      allergenAlert: 'Sicurezza ipoglicemia: segui sempre il piano concordato con il tuo diabetologo.',
    };
  }

  // 0e. Hyperglycemia & Specific Numeric Glucose Evaluation (e.g. "glicemia a 190 due ore dopo pranzo")
  if (
    q.includes('glicemia alta') ||
    q.includes('iperglic') ||
    q.includes('sopra 250') ||
    (mentionedGlucoseVal !== null && mentionedGlucoseVal >= 250)
  ) {
    return {
      reply: [
        `Niente panico: se la glicemia è molto alta${mentionedGlucoseVal ? ` (${mentionedGlucoseVal} mg/dL)` : ' (es. sopra 250 mg/dL)'}:`,
        '1. Ricontrolla la misura lavandoti prima bene le mani con acqua tiepida (residui di cibo sulle dita possono falsare il risultato).',
        '2. Bevi acqua naturale a piccoli sorsi per favorire l’idratazione ed evita spuntini dolci o ricchi di amidi raffinati.',
        '3. Non modificare mai da solo le dosi di insulina o compresse e non fare sforzi fisici intensi finché il valore resta molto alto.',
        '4. Contatta il tuo medico o il centro diabetologico se il valore resta elevato in più misurazioni, oppure se compaiono nausea, forte sete o malessere.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  if (mentionedGlucoseVal !== null && (q.includes('glicemi') || q.includes('glucos'))) {
    const isPostMeal = q.includes('dopo') || q.includes('pranzo') || q.includes('cena') || q.includes('colazion') || q.includes('post');
    const isFasting = q.includes('digiuno') || q.includes('mattina') || q.includes('prima');
    const lines: string[] = [
      `Valore indicato: ${mentionedGlucoseVal} mg/dL${isPostMeal ? ' (dopo il pasto)' : isFasting ? ' (a digiuno / prima del pasto)' : ''}.`,
    ];

    if (isPostMeal) {
      if (mentionedGlucoseVal < 180) {
        lines.push(
          '• Riferimento indicativo SID/AMD a 2 ore dal pasto: generalmente sotto 180 mg/dL. Il valore è dentro questa soglia di riferimento.',
        );
      } else {
        lines.push(
          '• Riferimento indicativo SID/AMD a 2 ore dal pasto: di norma si punta a restare sotto 180 mg/dL (la tua fascia salvata in app è ' +
            `${profile.glycemicTargetMin}–${profile.glycemicTargetMax} mg/dL). È un valore moderatamente elevato, ma non un’emergenza.`,
        );
        lines.push(
          '• Piccoli gesti utili adesso: bevi un bicchiere d’acqua e, se te la senti, fai una camminata tranquilla di 10–15 minuti. Nel prossimo pasto prova a iniziare con le verdure e ridurre leggermente la quota di amidi raffinati.',
        );
      }
    } else if (isFasting) {
      if (mentionedGlucoseVal <= 130) {
        lines.push(
          '• Riferimento indicativo SID/AMD prima dei pasti: generalmente 80–130 mg/dL (in assenza di diabete < 100 mg/dL a digiuno).',
        );
      } else {
        lines.push(
          '• Riferimento indicativo SID/AMD a digiuno / pre-pasto: di norma 80–130 mg/dL. Se succede spesso al risveglio, annota il valore nel Diario Glicemia e mostralo al medico.',
        );
      }
    } else {
      lines.push(
        `• La tua fascia di riferimento impostata è ${profile.glycemicTargetMin}–${profile.glycemicTargetMax} mg/dL (riferimenti generali SID/AMD: 80–130 mg/dL pre-pasto, < 180 mg/dL a 2 ore dal pasto).`,
      );
      if (mentionedGlucoseVal > profile.glycemicTargetMax) {
        lines.push(
          '• Può aiutare bere acqua, fare 10–15 minuti di passeggiata leggera e osservare quale pasto lo ha preceduto.',
        );
      }
    }

    lines.push(
      '\nNota: i target personali possono variare per età e terapia; fai sempre riferimento agli obiettivi concordati con il tuo diabetologo.',
    );
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // =========================================================================
  // 1. ATTACHED PRODUCT CONTEXT (FROM OPEN FOOD FACTS SCANNER)
  // =========================================================================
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
        'Per la glicemia: fai attenzione alla porzione e abbinalo a verdure o a un filo d’olio extravergine per rendere più graduale l’assorbimento.',
      );
    }

    lines.push('\nPer sicurezza, controlla sempre anche gli ingredienti stampati sulla confezione.');

    return {
      reply: lines.join('\n'),
      allergenAlert: alerts.critical.join(' · '),
    };
  }

  // =========================================================================
  // 2. WARM GREETINGS & THANKS (CONVERSATIONAL MESSAGES)
  // =========================================================================
  const isPureThanks =
    hasWordMatch(q, 'grazie') &&
    !q.includes('?') &&
    q.length <= 90 &&
    !q.includes('posso') &&
    !q.includes('cosa') &&
    !q.includes('come') &&
    !q.includes('quanto');

  if (
    isPureThanks ||
    (q.length <= 36 &&
      (hasWordMatch(q, 'ciao') ||
        hasWordMatch(q, 'buongiorno') ||
        hasWordMatch(q, 'buonasera') ||
        hasWordMatch(q, 'salve') ||
        hasWordMatch(q, 'grazie') ||
        hasWordMatch(q, 'perfetto') ||
        hasWordMatch(q, 'ok')))
  ) {
    const isThanks = q.includes('grazie');
    return {
      reply: isThanks
        ? 'Prego, è un piacere! Quando hai un dubbio su un alimento, un pasto o i tuoi obiettivi quotidiani, scrivimi pure qui.'
        : 'Ciao! Come posso aiutarti oggi? Puoi chiedermi di un alimento (es. pizza, uova, pesce, cioccolato), un consiglio per un pasto o il riepilogo della tua giornata.',
      allergenAlert: '',
    };
  }

  // =========================================================================
  // 2b. MULTI-TURN CONVERSATIONAL CONTEXT FOLLOW-UPS (ZERO-AI, ZERO-HALLUCINATION)
  // =========================================================================
  const contextualMatch = resolveContextualFollowUp({
    message,
    chatHistory,
    profile,
  });
  if (contextualMatch) {
    return contextualMatch;
  }

  // =========================================================================
  // 2c. SPECIFIC HIGH-CONFIDENCE CATALOG FOOD LOOKUP (ALL 1,162 FOODS)
  // Runs before generic category myths ONLY when the query specifically targets
  // a catalog food/dish (and never overrides clinical/medical/drug-safety topics).
  // =========================================================================
  const skipFoodLookup =
    q.includes('riepilogo') ||
    q.includes('giornata') ||
    q.includes('piatto unico') ||
    q.includes('fame nervosa') ||
    q.includes('come sto andando') ||
    q.includes('colazion') ||
    q.includes('cena') ||
    q.includes('pranzo') ||
    q.includes('stasera') ||
    q.includes('questa sera') ||
    q.includes('prossimo pasto') ||
    q.includes('mi manca') ||
    q.includes('mi resta') ||
    q.includes('restano') ||
    q.includes('obiettiv') ||
    q.includes('piano settimanale') ||
    q.includes('piano alimentare') ||
    q.includes('menu settimanale') ||
    q.includes('rotazione') ||
    isRecipeCatalogCountQuery(q) ||
    isLiveWeeklyPlanQuery(q) ||
    isRecipeSearchQuery(q) ||
    q.includes('idrata') ||
    (q.includes('acqua') &&
      (q.includes('bere') ||
        q.includes('quanta') ||
        q.includes('litro') ||
        q.includes('litri') ||
        q.includes('bicchier') ||
        q.includes('al giorno')));

  const cleanFoodQuery = extractCleanFoodQuery(q);
  const explicitNutritionFactsQuery =
    /\b(valori|nutrizional|calorie|kcal|carboidrat|zuccher|protein|grass|fibr|indice\s+glicemic|scheda|porzion)/.test(
      q,
    );
  const hasClinicalOrSafetyTopicGuard =
    q.includes('insufficienza renale') ||
    hasWordMatch(q, 'reni') ||
    q.includes('dialisi') ||
    q.includes('nefropat') ||
    q.includes('gravidanz') ||
    q.includes('incinta') ||
    q.includes('gestazional') ||
    q.includes('allattament') ||
    q.includes('statin') ||
    q.includes('pompelm') ||
    q.includes('coumadin') ||
    q.includes('warfarin') ||
    q.includes('sintrom') ||
    q.includes('anticoagulant') ||
    q.includes('vitamina k') ||
    q.includes('tiroid') ||
    q.includes('ipotiroid') ||
    q.includes('ipertiroid') ||
    q.includes('eutirox') ||
    q.includes('levotiroxin') ||
    q.includes('calcoli') ||
    q.includes('ossalato') ||
    q.includes('diverticol') ||
    q.includes('diarrea') ||
    q.includes('colite') ||
    q.includes('gastroenterit') ||
    q.includes('colon irritabile') ||
    hasWordMatch(q, 'ibs') ||
    q.includes('pancia gonfia') ||
    q.includes('crampi') ||
    q.includes('cistit') ||
    q.includes('emicrani') ||
    q.includes('mal di testa') ||
    q.includes('nichel') ||
    hasWordMatch(q, 'snas') ||
    q.includes('glicata') ||
    q.includes('hba1c') ||
    q.includes('hdl') ||
    q.includes('ldl') ||
    q.includes('camice bianco') ||
    q.includes('analisi del sangue') ||
    q.includes('esami del sangue') ||
    q.includes('prelievo') ||
    q.includes('vitamina d') ||
    q.includes('vitamina b12') ||
    q.includes('integrator') ||
    q.includes('magnesio') ||
    q.includes('omega') ||
    q.includes('potassio') ||
    q.includes('chetogenic') ||
    hasWordMatch(q, 'keto') ||
    q.includes('tramezzin') ||
    (q.includes('panino') && q.includes('bar')) ||
    q.includes('proteine vegetali') ||
    q.includes('pesce azzurro') ||
    q.includes('reflusso') ||
    q.includes('acidita') ||
    q.includes('gastrit') ||
    q.includes('acido urico') ||
    q.includes('uricemia') ||
    q.includes('gotta') ||
    q.includes('osteoporos') ||
    q.includes('menopausa') ||
    q.includes('anemi') ||
    q.includes('ferritin') ||
    q.includes('sonno') ||
    q.includes('insonni') ||
    q.includes('triglicerid') ||
    q.includes('steatosi') ||
    q.includes('fegato grasso') ||
    q.includes('mangiato troppo') ||
    q.includes('abbuffat') ||
    q.includes('sgarr') ||
    q.includes('natale') ||
    q.includes('pasqua') ||
    q.includes('non mi piace') ||
    q.includes('sostitu') ||
    q.includes('alternativ') ||
    q.includes('fabbisogno') ||
    q.includes('sarcopeni') ||
    q.includes('over 65') ||
    q.includes('65 anni') ||
    q.includes('mercurio') ||
    q.includes('durante i pasti') ||
    q.includes('dopo i pasti') ||
    q.includes('fine pasto') ||
    q.includes('ferment') ||
    q.includes('la sera') ||
    q.includes('di sera') ||
    q.includes('ritenzione') ||
    q.includes('autogrill') ||
    q.includes('digiuno') ||
    q.includes('16/8') ||
    q.includes('camminat') ||
    q.includes('palestra') ||
    q.includes('sport') ||
    hasWordMatch(q, 'nova') ||
    q.includes('etichett') ||
    q.includes('cottur') ||
    q.includes('friggitrice') ||
    q.includes('gonfi') ||
    q.includes('come scegliere');

  const hasBroadCoachingCondition =
    q.includes('diabet') ||
    q.includes('glicemi') ||
    q.includes('colesterol') ||
    q.includes('pression') ||
    q.includes('ipertension') ||
    q.includes('dimagr') ||
    q.includes('perdere peso');

  const highConfCatalogHits =
    !skipFoodLookup &&
    !hasClinicalOrSafetyTopicGuard &&
    cleanFoodQuery.length >= 3 &&
    (!hasBroadCoachingCondition || explicitNutritionFactsQuery)
      ? findHighConfidenceCatalogFoods(cleanFoodQuery, 3)
      : [];

  if (highConfCatalogHits.length > 0) {
    const cleanTokens = cleanFoodQuery.split(/\s+/).filter((t) => t.length >= 3);
    const isSingleGenericCoachingStaple =
      (cleanTokens.length === 1 && GENERIC_COACHING_STAPLE_TERMS.has(cleanTokens[0])) ||
      GENERIC_COACHING_PHRASES.has(cleanFoodQuery);
    // For bare/generic single staples covered by dedicated essays (e.g. "pizza", "uova", "kefir"),
    // prefer the rich coaching essay unless the user explicitly asked nutrition facts.
    if (!isSingleGenericCoachingStaple || explicitNutritionFactsQuery) {
      return buildCatalogFoodReply({
        foods: highConfCatalogHits,
        activeAllergens,
        hasDiabetes,
        hasHypertension,
      });
    }
  }

  // =========================================================================
  // 2d. 524-RECIPE MEDITERRANEAN CATALOG & SYNCED WEEKLY MENU HANDLER
  // =========================================================================
  if (isLiveWeeklyPlanQuery(q)) {
    return buildLiveWeeklyPlanReply({
      q,
      profile,
      energyProfile,
      savedPrefs: loadWeeklyPlanPrefsFromStorage(),
      savedOverrides: loadWeeklyPlanOverridesFromStorage(),
    });
  }

  if (isRecipeCatalogCountQuery(q) || isRecipeSearchQuery(q)) {
    return buildRecipeCatalogAndSearchReply({
      q,
      profile,
      energyProfile,
      savedPrefs: loadWeeklyPlanPrefsFromStorage(),
    });
  }

  // =========================================================================
  // 3. SPECIFIC HIGH-FREQUENCY NUTRITION TOPICS (BEFORE GENERIC VERBS)
  // =========================================================================
  const extendedMatch = matchExtendedNutritionTopic({
    q,
    profile,
    energyProfile,
    activeAllergens,
    hasDiabetes,
    hasHypertension,
    hasCholesterol,
    hasCeliac,
    hasLactoseIntolerance,
    hasNutAllergy: activeAllergens.has('frutta_a_guscio') || activeAllergens.has('arachidi'),
    hasFishAllergy: activeAllergens.has('pesce'),
    hasShellfishAllergy: activeAllergens.has('crostacei'),
    hasEggAllergy: activeAllergens.has('uova'),
    hasSoyAllergy: activeAllergens.has('soia'),
  });
  if (extendedMatch) {
    return extendedMatch;
  }

  // 3a. Coffee, Alcohol, Wine, Beer (MUST precede generic "bere" hydration!)
  if (
    q.includes('caffe') ||
    q.includes('espresso') ||
    q.includes('vino') ||
    q.includes('birra') ||
    q.includes('alcol') ||
    q.includes('spritz') ||
    q.includes('amaro') ||
    q.includes('liquor')
  ) {
    const lines: string[] = ['Ecco cosa dicono le linee guida CREA ed ESH/SIIA su caffè e alcolici:'];
    if (q.includes('caffe') || q.includes('espresso')) {
      lines.push(
        '• Caffè: 2–3 tazzine al giorno (senza zucchero) sono generalmente compatibili con una sana alimentazione.' +
          (hasHypertension
            ? ' Con la pressione alta osserva se ti causa un rialzo transitorio subito dopo averlo bevuto ed evita di misurare la pressione nei 30 minuti successivi al caffè.'
            : ' Meglio non abusarne nel tardo pomeriggio per tutelare il sonno.'),
      );
    }
    if (
      q.includes('vino') ||
      q.includes('birra') ||
      q.includes('alcol') ||
      q.includes('spritz') ||
      q.includes('amaro') ||
      q.includes('liquor')
    ) {
      lines.push(
        '• Vino, birra e alcolici (CREA / OMS): non esiste una dose di alcol "protettiva" o priva di rischi; meno se ne beve, meglio è.',
      );
      if (hasHypertension) {
        lines.push(
          '• Per la pressione: l’alcol tende ad alzare i valori pressori e può ridurre l’efficacia di alcuni farmaci antipertensivi.',
        );
      }
      if (hasDiabetes) {
        lines.push(
          '• Per la glicemia: evita sempre gli alcolici a stomaco vuoto (possono provocare ipoglicemie ritardate, specie con insulina o alcuni farmaci) e limita aperitivi dolci o birre ad alto tenore di zuccheri.',
        );
      }
      if (energyProfile?.enabled) {
        lines.push(
          '• Per il peso: l’alcol apporta circa 7 kcal per grammo (un calice di vino ≈ 100–120 kcal) senza saziare.',
        );
      }
    }
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 3b. Chips & Ultra-Processed Salty Snacks (MUST precede "patat"!)
  if (
    q.includes('patatine') ||
    q.includes('chips') ||
    q.includes('salatini') ||
    q.includes('snack salati') ||
    q.includes('popcorn')
  ) {
    const lines = [
      'Le patatine in busta e gli snack salati confezionati sono alimenti ultra-processati (NOVA 4):',
      '• Sono molto densi di calorie (~500–540 kcal/100g), ricchi di grassi di frittura, amidi ad alto indice glicemico e spesso di sale (anche 1,2–2 g/100g).',
      hasHypertension
        ? '• Per la pressione: il sale elevato favorisce ritenzione e rialzo pressorio — meglio riservarle a rarissime occasioni e in una piccola ciotolina (non direttamente dal sacchetto).'
        : '• Consiglio pratico: se ne hai voglia ogni tanto, versane una piccola porzione in una ciotola invece di mangiare dal sacchetto.',
      '• Alternative croccanti e soddisfacenti: ceci croccanti al forno con spezie, bastoncini di finocchio/carota con hummus, oppure una manciata di mandorle/noci non salate' +
        (activeAllergens.has('frutta_a_guscio') ? ' (nel tuo caso evita la frutta a guscio e scegli verdure croccanti o ceci).' : '.'),
    ];
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 3c. Pizza, Focaccia, Piadina
  if (q.includes('pizza') || q.includes('focaccia') || q.includes('piadina') || q.includes('pizzeria')) {
    const alerts: string[] = [];
    if (hasCeliac) {
      alerts.push('Attenzione celiachia: scegli solo locali certificati AIC o impasti senza glutine preparati in forno dedicato.');
    }
    if (hasLactoseIntolerance) {
      alerts.push('Attenzione lattosio: richiedi mozzarella senza lattosio oppure scegli una Marinara / Ortolana senza formaggio.');
    }
    const lines = [
      'La pizza si può gustare tranquillamente ogni tanto con 3 mosse intelligenti:',
      '1. Prima della pizza, ordina un’insalata verde o verdure grigliate: le fibre aumentano la sazietà e ammorbidiscono l’impatto glicemico.',
      '2. Scegli condimenti semplici: Marinara, Margherita leggera o Ortolana con verdure di stagione. ' +
        (hasHypertension || hasCholesterol
          ? 'Evita salumi, salsiccia, acciughe in eccesso e doppia mozzarella (molto sale e grassi saturi).'
          : 'Preferisci impasti a lunga lievitazione o integrali/semi-integrali, più digeribili.'),
      hasDiabetes
        ? '3. Per la glicemia: la pizza unisce molti carboidrati (~70–90 g) a grassi che possono far salire la glicemia anche 3–5 ore dopo. Aiutano molto mezza porzione/bordo leggero, acqua al posto di bibite zuccherate e una passeggiata dopo cena.'
        : '3. Abbinala ad acqua (la pizza contiene già abbastanza sale: bevi bene anche la mattina dopo) e considera il pasto come piatto unico.',
    ];
    if (alerts.length > 0) {
      lines.push(`\nAccortezze per il tuo profilo:\n${alerts.map((a) => `• ${a}`).join('\n')}`);
    }
    return { reply: lines.join('\n'), allergenAlert: alerts.join(' · ') };
  }

  // 3d. Eggs (especially with cholesterol or general frequency)
  if (hasWordMatch(q, 'uova') || hasWordMatch(q, 'uovo') || q.includes('frittata') || q.includes('omelette')) {
    if (activeAllergens.has('uova')) {
      return {
        reply:
          'Nel tuo profilo risulta un’allergia alle uova: è bene evitarle completamente e controllare sempre le etichette (anche di pasta fresca, prodotti da forno e salse). Come alternative proteiche versatili puoi usare legumi, pesce, tofu o carni bianche.',
        allergenAlert: 'Allergene rilevato: Uova.',
      };
    }
    const lines = [
      'Le uova sono un alimento completo, saziante e a indice glicemico nullo (NOVA 1):',
      '• Frequenza CREA: per la popolazione sana sono consigliate 2–4 uova a settimana (comprese quelle usate in ricette).',
      hasCholesterol || q.includes('colesterol') || hasDiabetes
        ? '• Con colesterolo alto o diabete (ESC/EAS & SINU): oggi sappiamo che sul colesterolo LDL incidono molto di più i grassi saturi (burro, salumi, formaggi grassi, merendine) che il colesterolo dell’uovo da solo. Restare su 2–3 uova intere a settimana (o usare più albumi se servono proteine) dentro una dieta mediterranea ricca di fibre è una scelta prudente e sicura.'
        : '• Come prepararle al meglio: alla coque, sode, in camicia o in frittata al forno/padella antiaderente con tante verdure e un filo di olio EVO.',
      '• Consiglio pratico: per il colesterolo ed evitare eccessi di sale, non abbinarle a pancetta, burro o formaggi stagionati.',
    ];
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 3e. Cured Meats / Affettati / Salumi
  if (
    q.includes('prosciutto') ||
    q.includes('bresaola') ||
    q.includes('salame') ||
    q.includes('mortadella') ||
    q.includes('speck') ||
    q.includes('salumi') ||
    q.includes('affettat') ||
    q.includes('pancetta') ||
    q.includes('wurstel')
  ) {
    const lines = [
      'Su prosciutto, bresaola e altri affettati le linee guida CREA sono molto chiare:',
      '• Sono carni lavorate (NOVA 3–4) ricche di sodio e spesso di conservanti (nitriti/nitrati): vanno considerate scelte occasionali (al massimo 1 piccola porzione da 50 g a settimana, meglio ancora meno).',
      hasHypertension
        ? '• Attenzione pressione alta: anche la bresaola e il prosciutto crudo (pur essendo magri) contengono moltissimo sale (spesso 3–5 g di sale per 100 g — quasi tutto il limite giornaliero in una sola porzione!).'
        : '• Anche gli affettati magri come bresaola o fesa di tacchino contengono molto sale nascosto.',
      '• Alternative pratiche per un panino o un pasto veloce: hummus di ceci, petto di pollo/tacchino arrosto fatto in casa, uovo sodo, pesce azzurro, oppure ricotta fresca con verdure grigliate.',
    ];
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 3f. Dark Chocolate & Sweeteners / Sugar / Honey
  if (
    q.includes('dolcificant') ||
    q.includes('stevia') ||
    q.includes('eritritolo') ||
    q.includes('aspartame') ||
    q.includes('saccarina') ||
    q.includes('zucchero di canna') ||
    q.includes('miele') ||
    q.includes('fruttosio')
  ) {
    return {
      reply: [
        'Ecco una guida chiara su zucchero, miele e dolcificanti (CREA & OMS):',
        '• Zucchero di canna, miele e sciroppo d’acero: pur essendo più naturali, hanno quasi le stesse calorie e un impatto glicemico molto simile allo zucchero bianco — vanno comunque limitati.',
        '• Stevia, eritritolo e altri dolcificanti acalorici: non alzano la glicemia nell’immediato e possono aiutare come "ponte" temporaneo per chi ha il diabete o sta riducendo lo zucchero nel caffè/tè.',
        '• Raccomandazione OMS/CREA: non affidarsi ai dolcificanti per dimagrire sul lungo periodo; la strategia migliore è ridurre gradualmente la dolcezza (es. mezzo cucchiaino in meno ogni 2 settimane) e usare cannella, vaniglia o frutta fresca.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  if (q.includes('cioccolat') || q.includes('fondente') || q.includes('cacao')) {
    return {
      reply: [
        'Il cioccolato fondente di buona qualità può rientrare con serenità in una dieta mediterranea:',
        '• Scegli almeno 75–85% di cacao: ha pochissimi zuccheri aggiunti, più fibre e polifenoli (flavonoli) utili per i vasi sanguigni.',
        '• Porzione consigliata: 10–20 g (1–2 quadratini), gustati lentamente a fine pasto o come piccola coccola serale.',
        hasDiabetes
          ? '• Per la glicemia: il fondente ≥75% ha un impatto molto più dolce rispetto al cioccolato al latte o bianco. Ricorda però di non usarlo mai per correggere un’ipoglicemia, perché i grassi del cacao rallentano l’assorbimento.'
          : '• Evita invece creme spalmabili, cioccolato bianco o al latte pieni di zucchero e grassi saturi.',
        hasLactoseIntolerance
          ? '• Controlla l’etichetta per eventuali tracce di latte/lattosio nei prodotti confezionati.'
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
      allergenAlert: '',
    };
  }

  // 3g. Fish: Salmon, Tuna, Blue Fish
  if (
    q.includes('salmone') ||
    q.includes('tonno') ||
    q.includes('merluzzo') ||
    q.includes('sardine') ||
    q.includes('alici') ||
    q.includes('sgombro') ||
    q.includes('pesce') ||
    q.includes('orata') ||
    q.includes('branzino')
  ) {
    if (activeAllergens.has('pesce')) {
      return {
        reply:
          'Nel tuo profilo risulta un’allergia al pesce: è importante evitarlo completamente. Puoi ottenere omega-3 vegetali da noci e semi di lino/chia macinati, e proteine leggere da legumi, uova, carni bianche o tofu.',
        allergenAlert: 'Allergene rilevato: Pesce.',
      };
    }
    return {
      reply: [
        'Il pesce è uno dei pilastri della Dieta Mediterranea (CREA: 2–3 porzioni a settimana da ~150 g):',
        '• Salmone e pesce azzurro (sgombro, alici, sardine): ricchi di omega-3 protettivi per cuore, trigliceridi e colesterolo. Preferisci salmone fresco o surgelato al naturale rispetto a quello affumicato (molto salato!).',
        '• Tonno e sgombro in scatola/vetro: comodi ogni tanto (max 1 volta a settimana per il tonno, essendo un pesce grande che può accumulare più mercurio). Scegli versioni al naturale o in olio EVO in vasetto di vetro, scolandoli bene.',
        hasHypertension
          ? '• Per la pressione: controlla il sale in etichetta nei prodotti in conserva (alcuni filetti in scatola hanno 1–1,5 g di sale/100g) ed evita pesce affumicato o sotto sale.'
          : '• Abbinalo sempre a verdure di stagione e un filo di olio EVO con limone.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 3h. Restaurant, Sushi, Aperitivo
  if (
    q.includes('ristorante') ||
    q.includes('sushi') ||
    q.includes('giapponese') ||
    q.includes('aperitivo') ||
    q.includes('trattoria') ||
    q.includes('fuori casa') ||
    q.includes('cena fuori') ||
    q.includes('pranzo fuori')
  ) {
    if (q.includes('sushi') || q.includes('giapponese')) {
      return {
        reply: [
          'Al ristorante giapponese / sushi puoi fare ottime scelte con 4 accortezze semplici:',
          '1. Inizia con edamame (fagioli di soia) o insalata di alghe wakame/cetrioli per fare il pieno di fibre e proteine.',
          '2. Bilancia il riso: il riso da sushi è condito con aceto e zucchero (indice glicemico alto). Alterna i roll con sashimi, tartare di pesce o spiedini grigliati (yakitori) evitando tempura fritta e salse alla maionese.',
          hasHypertension
            ? '3. Attenzione alla salsa di soia: è ricchissima di sodio (anche 14–16 g di sale per 100 ml!). Chiedi quella a ridotto contenuto di sale e usane poche gocce.'
            : '3. Usa la salsa di soia con moderazione perché è molto ricca di sale.',
          hasCeliac
            ? '4. Attenzione celiachia: la salsa di soia classica contiene frumento (glutine); chiedi salsa Tamari certificata senza glutine.'
            : '4. Bevi tè verde o acqua naturale durante il pasto.',
        ].join('\n'),
        allergenAlert: hasCeliac ? 'Attenzione glutine nella salsa di soia classica.' : '',
      };
    }

    if (q.includes('aperitivo')) {
      return {
        reply: [
          'Ecco come goderti un aperitivo con gli amici in modo sereno e leggero:',
          '1. Cosa bere: acqua frizzante con limone o menta, spremuta di pomodoro condita con pepe/limone, oppure una bevanda analcolica senza zuccheri aggiunti. Se scegli un calice di vino, bevi sempre acqua accanto e non a stomaco vuoto.',
          '2. Cosa stuzzicare: privilegia verdure crude in pinzimonio, olive (poche se hai pressione alta), lupini, o una piccola manciata di frutta secca non salata — evita pizzette, sfoglie, patatine e salumi in eccesso.',
          '3. Trucco furbo: prima di uscire mangia un frutto o uno yogurt/finocchio così arrivi senza fame vorace.',
        ].join('\n'),
        allergenAlert: '',
      };
    }

    return {
      reply: [
        'Mangiare fuori casa è un piacere conviviale — bastano 3 piccole strategie CREA:',
        '1. Inizia sempre con un contorno di verdure o un’insalata mista, chiedendo l’olio EVO a parte per dosarlo.',
        '2. Scegli un piatto unico equilibrato (es. primo semplice di mare/legumi + verdura, oppure secondo alla griglia/al forno + verdura + una fetta di pane).',
        hasHypertension
          ? '3. Chiedi pietanze poco salate e limita salse pronte, formaggi molto stagionati e salumi.'
          : '3. Mangia con calma, goditi la compagnia e ascolta quando ti senti piacevolmente sazio.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 3i. Intermittent Fasting
  if (q.includes('digiuno') || q.includes('16/8') || q.includes('saltare la cena') || q.includes('saltare la colazione')) {
    return {
      reply: [
        'Sul digiuno intermittente (es. 16/8) le evidenze scientifiche attuali dicono cose molto equilibrate:',
        '• Può aiutare alcune persone sane a regolarizzare gli orari e ridurre gli spuntini serali, ma non è superiore a una Dieta Mediterranea ben distribuita a parità di calorie e qualità degli alimenti.',
        hasDiabetes
          ? '• Attenzione importante per il diabete: se assumi insulina o farmaci ipoglicemizzanti, digiuni prolungati aumentano il rischio di ipoglicemia e vanno SEMPRE valutati prima con il diabetologo.'
          : '• Se salti i pasti e poi arrivi affamato al pasto successivo rischi di mangiare più velocemente o scegliere cibi più raffinati.',
        '• Dopo i 65 anni è fondamentale garantire abbastanza proteine distribuite nella giornata per proteggere la massa muscolare: in questa fascia d’età i digiuni lunghi sono spesso sconsigliati senza supervisione medica.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 3j. Physical Activity / Walking / Gym / Sport
  if (
    q.includes('camminat') ||
    q.includes('palestra') ||
    q.includes('sport') ||
    q.includes('allenament') ||
    q.includes('corsa') ||
    q.includes('nuoto') ||
    q.includes('bici') ||
    q.includes('esercizio') ||
    q.includes('attivita fisica')
  ) {
    return {
      reply: [
        'Muoversi con regolarità è una vera medicina naturale per glicemia, pressione, cuore e umore:',
        '• Prima dell’attività (30–60 min prima, se serve energia): uno spuntino leggero e digeribile, es. un frutto fresco o una fetta di pane integrale.',
        '• Dopo l’attività: reidratati subito con acqua e, al pasto successivo, includi una buona fonte proteica (pesce, uova, legumi, yogurt bianco o pollo) + carboidrati integrali + verdure per il recupero muscolare.',
        hasDiabetes
          ? '• Accortezza per il diabete: una camminata di 10–20 minuti dopo pranzo o cena aiuta molto a smorzare i picchi glicemici. Se assumi insulina o farmaci ipoglicemizzanti, misura la glicemia prima/dopo e porta sempre con te 15 g di zuccheri rapidi.'
          : '• Obiettivo OMS/CREA: punta ad almeno 150 minuti a settimana di movimento moderato (es. 25–30 minuti di camminata veloce quasi ogni giorno) più 2 brevi sessioni per mantenere forti i muscoli.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 3k. NOVA Classification & Reading Supermarket Labels
  if (
    hasWordMatch(q, 'nova') ||
    q.includes('ultraprocessat') ||
    q.includes('ultra-processat') ||
    q.includes('etichett') ||
    q.includes('supermercato') ||
    q.includes('nutri-score') ||
    q.includes('nutriscore')
  ) {
    return {
      reply: [
        'Ecco come leggere subito un’etichetta al supermercato (e capire la scala NOVA):',
        '• Scala NOVA (grado di trasformazione): NOVA 1 = cibi freschi o minimi (verdure, frutta, legumi, pesce, cereali); NOVA 2 = ingredienti culinari (olio EVO); NOVA 3 = trasformati semplici (pane artigianale, legumi in vetro, formaggi); NOVA 4 = ultra-processati industriali con molti additivi, zuccheri/grassi aggiunti (merendine, snack, piatti pronti) da consumare solo ogni tanto.',
        '• 4 controlli rapidi sull’etichetta (per 100 g):',
        '  1. Lista ingredienti corta e riconoscibile (gli ingredienti sono in ordine decrescente di peso).',
        '  2. Zuccheri bassi (idealmente < 5 g/100g nei salati e < 10 g/100g nei prodotti da colazione).',
        '  3. Fibre abbondanti (≥ 6 g/100g per definirlo ricco di fibre).',
        '  4. Sale contenuto (idealmente < 0,3 g/100g basso; attenzione sopra 1,2 g/100g, specie per la pressione).',
        '\nPuoi usare subito la scheda "Scanner" di NutriSenso per inquadrare il codice a barre e ottenere il semaforo personalizzato sul tuo profilo!',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 3l. Glycemic Index & Glycemic Load explanation
  if (q.includes('indice glicemic') || q.includes('carico glicemic')) {
    return {
      reply: [
        'Indice Glicemico (IG) e Carico Glicemico (CG) spiegati in modo semplice:',
        '• Indice Glicemico (IG, da 0 a 100): misura quanto velocemente i carboidrati di un alimento fanno salire la glicemia (basso < 55, medio 55–69, alto ≥ 70).',
        '• Carico Glicemico (CG): è ancora più utile nella pratica perché tiene conto anche della porzione mangiata (es. una carota o l’anguria hanno IG medio-alto, ma pochi carboidrati reali nella porzione, quindi CG basso!).',
        '• Come abbassare l’impatto di qualsiasi pasto: scegli cereali integrali e legumi, cuoci la pasta al dente, inizia con verdure ricche di fibre e condisci con un cucchiaio di olio EVO + una proteina.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 3m. Dietary Fiber guide
  if (q.includes('fibr') || q.includes('stitichezz') || q.includes('intestin') || q.includes('microbiot')) {
    return {
      reply: [
        'Le fibre alimentari sono fondamentali per sazietà, intestino, colesterolo e glicemia:',
        '• Obiettivo giornaliero SINU/LARN: circa 25–30 g al giorno (almeno 12,6–16,7 g ogni 1000 kcal).',
        '• Dove trovarle ogni giorno: legumi (ceci, lenticchie, fagioli: 6–8 g a porzione), verdure a pranzo e cena, cereali integrali (avena, farro, grano saraceno, pane/pasta integrali), frutta intera con buccia e una piccola porzione di frutta secca/semi.',
        '• Consiglio pratico: se oggi mangi poche fibre, aumentale gradualmente in 1–2 settimane e bevi sempre abbastanza acqua (6–8 bicchieri/giorno) per evitare gonfiore.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 3n. Cooking methods & preserving vitamins
  if (
    (q.includes('cucinar') &&
      !q.includes('cena') &&
      !q.includes('pranzo') &&
      !q.includes('colazion') &&
      !q.includes('stasera')) ||
    q.includes('cottur') ||
    q.includes('vitamin') ||
    q.includes('vapore') ||
    q.includes('bollit') ||
    q.includes('friggitrice')
  ) {
    return {
      reply: [
        'Come cucinare bene verdure e alimenti preservando vitamine e sapore (CREA):',
        '1. Preferisci vapore, padella veloce con poca acqua, microonde o forno/friggitrice ad aria: la bollitura lunga in molta acqua disperde vitamina C e folati (se bolli, riutilizza l’acqua per zuppe o minestroni!).',
        '2. Taglia le verdure in pezzi non troppo piccoli e lasciale leggermente croccanti ("al dente"): preservano più nutrienti e favoriscono una masticazione lenta.',
        '3. Aggiungi l’olio extravergine di oliva a crudo a fine cottura: protegge i polifenoli e permette di assorbire meglio le vitamine liposolubili (A, D, E, K) e il licopene dei pomodori.',
        '4. Insaporisci con erbe aromatiche, spezie, aglio e limone anziché sale in eccesso.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 3o. Plant proteins
  if (
    q.includes('proteine vegetali') ||
    q.includes('tofu') ||
    q.includes('tempeh') ||
    q.includes('seitan') ||
    q.includes('edamame') ||
    q.includes('vegetariano') ||
    q.includes('vegano')
  ) {
    const soyBlocked = activeAllergens.has('soia');
    const lines = [
      'Ottime fonti di proteine vegetali da alternare durante la settimana (CREA / SINU):',
      '• Legumi: ceci, lenticchie, fagioli, piselli, fave e lupini (3–4+ volte a settimana). Abbinati a cereali integrali (es. pasta e fagioli, riso e lenticchie) offrono un profilo aminoacidico completo.',
      soyBlocked
        ? '• Nota soia: nel tuo profilo è indicata attenzione alla soia, quindi evita tofu, tempeh ed edamame e punta su legumi tradizionali e lupini.'
        : '• Derivati della soia poco lavorati: tofu al naturale, tempeh ed edamame (ricchi di proteine, zero colesterolo e basso indice glicemico).',
      hasCeliac
        ? '• Evita il seitan (è glutine puro di frumento) e scegli pseudocereali come quinoa e grano saraceno.'
        : '• Pseudocereali (quinoa, grano saraceno), semi (zucca, canapa, chia) e frutta secca completano bene l’apporto quotidiano.',
    ];
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 3p. Cheeses & Dairy (lactose-free / low-salt / cholesterol)
  const isSpecificCheeseNutritionQuery =
    (q.includes('calorie') ||
      q.includes('kcal') ||
      q.includes('valori nutrizionali') ||
      q.includes('quante proteine') ||
      q.includes('quanti carboidrati')) &&
    !q.includes('formagg') &&
    !q.includes('latticini');
  if (
    !isSpecificCheeseNutritionQuery &&
    (q.includes('formagg') ||
      q.includes('mozzarella') ||
      q.includes('stracchino') ||
      q.includes('pecorino') ||
      q.includes('gorgonzola') ||
      q.includes('latticini'))
  ) {
    const lines = [
      'Come scegliere i formaggi in modo equilibrato (CREA: 2–3 volte a settimana come secondo, non in aggiunta a un altro secondo):',
      '• Meno sale e meno grassi saturi: ricotta vaccina fresca (~100 g), fiocchi di latte, primo sale poco salato o yogurt greco bianco al naturale.',
      hasLactoseIntolerance || q.includes('lattosi')
        ? '• Per l’intolleranza al lattosio: il Parmigiano Reggiano / Grana Padano stagionato 24–30+ mesi è naturalmente privo di lattosio; tra i freschi scegli ricotta, mozzarella o yogurt certificati senza lattosio.'
        : '• I formaggi molto stagionati (es. Parmigiano 24+ mesi) sono naturalmente privi di lattosio ma più concentrati in sale e calorie: usali in piccole porzioni (10–30 g).',
      hasHypertension || q.includes('sale')
        ? '• Con la pressione alta: limita pecorino, feta, gorgonzola e formaggi fusi/spalmabili industriali (molto ricchi di sodio).'
        : '',
      hasCholesterol
        ? '• Per il colesterolo: limita i formaggi grassi e stagionati preferendo ricotta fresca o yogurt magro/2%.'
        : '',
    ].filter(Boolean);
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 3q. Bread, Grissini, Crackers, Rice / Basmati / Risotto
  if (
    q.includes('grissini') ||
    q.includes('cracker') ||
    q.includes('fette biscottate') ||
    q.includes('risotto') ||
    q.includes('basmati')
  ) {
    const lines: string[] = [];
    if (q.includes('grissini') || q.includes('cracker') || q.includes('fette biscottate')) {
      lines.push('Confronto pratico tra pane integrale, grissini e cracker:');
      lines.push(
        '• Meglio il pane integrale a lievitazione naturale (50 g = 1 fetta media): ha più acqua e fibre, sazia di più e contiene meno grassi rispetto ai prodotti secchi.',
      );
      lines.push(
        '• Grissini, cracker e taralli industriali: hanno poca acqua (quindi molte più calorie e carboidrati a parità di peso), spesso contengono oli aggiunti, sale nascosto e hanno un indice glicemico più alto. Se li usi, controlla gli ingredienti (olio EVO, integrali, poco sale) e pesa la porzione (30 g).',
      );
      if (hasCeliac) {
        lines.push('• Per la celiachia: scegli pane o gallette certificati senza glutine (es. grano saraceno, riso integrale).');
      }
    }
    if (q.includes('risotto') || q.includes('basmati')) {
      if (lines.length > 0) lines.push('');
      lines.push('Riso basmati, integrale e risotto a confronto:');
      lines.push(
        '• Riso integrale, Venere, rosso o Basmati integrale: sono naturalmente senza glutine e hanno un indice glicemico più moderato (~50) rispetto al riso bianco da risotto (~70).',
      );
      lines.push(
        '• Risotto classico: va bene ogni tanto — cuocilo al dente, abbina molte verdure (es. radicchio, zucchine, carciofi) o legumi/pesce, e manteca con poco olio EVO anziché molto burro e formaggi salati.',
      );
    }
    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // 3r. Savory Breakfast specifically (before generic breakfast!)
  if (q.includes('colazion') && (q.includes('salat') || q.includes('uov') || q.includes('avocado'))) {
    const carbIdea = hasCeliac
      ? 'pane di grano saraceno o gallette di riso integrale senza glutine'
      : '1–2 fette di pane integrale a lievitazione naturale tostato';
    const proteinIdea = activeAllergens.has('uova')
      ? hasLactoseIntolerance
        ? 'hummus di ceci o tofu strapazzato con curcuma'
        : 'ricotta vaccina fresca con un filo di olio EVO e pepe'
      : hasLactoseIntolerance
        ? '1 uovo strapazzato/sodo oppure avocado schiacciato con limone e semi'
        : '1 uovo (sodo o in padella antiaderente) oppure ricotta fresca con erba cipollina';

    const savoryRecipes = searchWeeklyRecipes({
      slot: 'colazione',
      savoryOnly: true,
      profile,
      prefs: loadWeeklyPlanPrefsFromStorage(),
      limit: 2,
    }).recipes;

    return {
      reply: [
        'La colazione salata è un’ottima scelta: dà molta sazietà e mantiene la glicemia molto stabile tutta la mattina!',
        `• Base integrale: ${carbIdea}`,
        `• Proteina leggera: ${proteinIdea}`,
        '• Tocco fresco: pomodorini, rucola o qualche fettina di avocado + un filo di olio EVO.',
        '• Da bere: tè verde, tisana, caffè senza zucchero o acqua.',
        savoryRecipes.length > 0
          ? `\nDal tuo ricettario mediterraneo (${getWeeklyRecipeCatalogStats().breakfasts} colazioni):\n${savoryRecipes
              .map((r) => formatRecipeBullet(r, energyProfile))
              .join('\n')}`
          : '',
        hasHypertension
          ? '\nNota per la pressione: evita salumi, formaggi molto salati e salmone affumicato nella colazione di tutti i giorni.'
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
      allergenAlert: '',
    };
  }

  // 3s. Hydration (water / thirst — safely after coffee & alcohol!)
  if (q.includes('acqua') || q.includes('bere') || q.includes('sete') || q.includes('idrata')) {
    return {
      reply: [
        'Bere a sufficienza è prezioso per energia, reni, intestino e concentrazione:',
        '• Obiettivo indicativo CREA: 6–8 bicchieri d’acqua al giorno (circa 1,5–2 litri), distribuiti poco per volta durante la giornata.',
        '• Trucco pratico: tieni una caraffa o una borraccia a vista e bevi un bicchiere a ogni pasto e a metà mattina/pomeriggio — puoi segnare i bicchieri direttamente nella schermata "Oggi".',
        '• Vanno benissimo anche tisane calde o fredde senza zucchero e brodi vegetali leggeri. Evita bibite zuccherate e succhi confezionati.',
        '\nSe il tuo medico ti ha indicato un limite ai liquidi (es. per cuore o reni), segui sempre la quantità prescritta da lui.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 3t. Potatoes (only whole potatoes — "patatine" already handled in 3b!)
  if (q.includes('patat')) {
    return {
      reply: [
        hasDiabetes
          ? 'Ottima domanda, è uno dei dubbi più frequenti con il diabete:'
          : 'Ecco come inserire bene le patate in un’alimentazione equilibrata (CREA):',
        '• Le patate non sono una verdura "libera": sono una fonte di amido (porzione CREA: 200 g) e hanno un indice glicemico alto (~75).',
        '• Come gustarle bene: considerale al posto del pane o della pasta (non insieme!), preferiscile lesse o al forno con la buccia, condite con olio EVO e abbinate a molta verdura verde e a un secondo (pesce, uova, pollo o legumi).',
        '• Piccolo segreto utile: le patate lesse lasciate raffreddare (es. in insalata) sviluppano amido resistente e rilasciano energia più gradualmente.',
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 3u. Fresh Fruit (dynamically tailored for diabetic vs non-diabetic profiles!)
  if (
    q.includes('frutta') ||
    hasWordMatch(q, 'uva') ||
    q.includes('banana') ||
    hasWordMatch(q, 'mela') ||
    hasWordMatch(q, 'mele') ||
    hasWordMatch(q, 'pera') ||
    hasWordMatch(q, 'arancia')
  ) {
    const safeFruits = safeFoods.filter((f) => f.category === 'Frutta fresca');
    return {
      reply: [
        hasDiabetes
          ? 'La frutta fresca è preziosa anche con il diabete — basta qualche piccola accortezza semplice:'
          : 'La frutta fresca è un pilastro delle linee guida CREA (2–3 porzioni al giorno):',
        '• Meglio il frutto intero (con la buccia ben lavata quando possibile) rispetto a spremute o succhi, perché le fibre rallentano gli zuccheri e saziano molto di più.',
        '• Porzione di riferimento: circa 150 g (1 mela, 1 pera, 1 arancia o 1 coppetta di frutti di bosco).',
        hasDiabetes
          ? '• Per uva, fichi, cachi e banane molto mature: tieni la porzione più contenuta (es. un piccolo grappolo o mezza banana) e gustali a fine pasto o con 3–4 mandorle.'
          : '• Varia i colori seguendo la stagionalità per fare il pieno di vitamine, potassio e antiossidanti.',
        safeFruits.length > 0 ? `\nEsempi dal catalogo CREA:\n${safeFruits.slice(0, 5).map(formatFoodLine).join('\n')}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      allergenAlert: '',
    };
  }

  // =========================================================================
  // 4. DIRECT RANKED LOOKUP IN ALL 1,162 OFFLINE_CREA_FOODS
  // =========================================================================
  const skipSection4Lookup =
    skipFoodLookup || q.includes('pression') || q.includes('colesterol');

  const rankedMatchedFoods =
    !skipSection4Lookup && cleanFoodQuery.length >= 3
      ? (() => {
          const strictHits = findHighConfidenceCatalogFoods(cleanFoodQuery, 3);
          if (strictHits.length > 0) return strictHits;
          const candidates = searchItalianFoods(cleanFoodQuery, OFFLINE_CREA_FOODS, {
            limit: 3,
            includeTipFallback: false,
          });
          const qTokens = cleanFoodQuery.split(/\s+/).filter((t) => t.length >= 4);
          return candidates.filter((food) => {
            const foodTokens = normalizeFoodSearchText(
              `${food.name} ${(food.aliases ?? []).join(' ')}`,
            )
              .split(/\s+/)
              .filter((t) => t.length >= 3);
            return qTokens.some((qt) => isTokenCompatibleWithFood(qt, foodTokens));
          });
        })()
      : [];

  if (rankedMatchedFoods.length > 0) {
    return buildCatalogFoodReply({
      foods: rankedMatchedFoods.slice(0, 3),
      activeAllergens,
      hasDiabetes,
      hasHypertension,
      intro: 'Ecco le informazioni chiare su questo alimento (linee guida CREA):',
    });
  }

  // =========================================================================
  // 5. CALORIE INTAKE, MACRO DISTRIBUTION, SPORT & GENTLE WEIGHT MANAGEMENT
  // =========================================================================
  if (
    q.includes('calori') ||
    q.includes('kcal') ||
    q.includes('dimagr') ||
    q.includes('sovrappes') ||
    q.includes('fabbisogn') ||
    q.includes('perdere peso') ||
    q.includes('peso') ||
    q.includes('imc') ||
    q.includes('bmi') ||
    q.includes('sport') ||
    q.includes('allenament') ||
    q.includes('palestr') ||
    q.includes('corsa') ||
    q.includes('nuot') ||
    q.includes('ciclis') ||
    q.includes('macronutrient') ||
    q.includes('ripartizion')
  ) {
    const clinicalCtx = {
      hasDiabetesOrGlycemia: hasDiabetes,
      hasHypertension,
      hasCholesterol,
    };
    const effectiveEnergy = energyProfile?.enabled
      ? energyProfile
      : { ...(energyProfile ?? DEFAULT_ENERGY_PROFILE), weightGoal: 'mantenimento' as const };
    const est = calculateEnergyEstimate(effectiveEnergy, clinicalCtx);
    const todayStr = toLocalDateKey(new Date());
    const todayKcal = recentMeals
      .filter((m) => toLocalDateKey(new Date(m.eatenAt)) === todayStr)
      .reduce((s, m) => s + resolveMealKcal(m, mealNutritionMap), 0);
    const remaining = Math.max(0, est.targetKcalMid - todayKcal);

    return {
      reply: [
        'Ecco il tuo bilancio energetico e la ripartizione scientifica dei macronutrienti (Mifflin-St Jeor + LARN V Rev. 2024 / ESPEN / ISSN):',
        `• Fabbisogno di mantenimento (TDEE): ~${est.tdeeKcal} kcal/giorno${
          est.dailySportKcal > 0 ? ` (incluso +${est.dailySportKcal} kcal/giorno medie da attività sportiva)` : ''
        } · IMC: ${est.bmi} (${est.bmiLabel}).`,
        `• Fascia giornaliera consigliata: ${est.targetKcalMin}–${est.targetKcalMax} kcal/giorno (~${est.targetKcalMid} kcal target).`,
        `• Ripartizione macronutrienti personalizzata: Carboidrati ${est.macroShares.carbsPct}% (~${est.carbsTargetGrams}g) · Proteine ${est.macroShares.proteinPct}% (~${est.proteinTargetGrams}g, pari a ${est.proteinPerKgRef.toFixed(2)} g/kg) · Grassi buoni ${est.macroShares.fatPct}% (~${est.fatTargetGrams}g).`,
        `• Base scientifica applicata: ${est.scientificRationale}.`,
        `• Oggi hai registrato circa ${todayKcal} kcal${remaining > 0 ? ` (restano indicativamente ~${remaining} kcal nella fascia)` : ''}.`,
        '\n3 indicazioni pratiche dalle linee guida ufficiali (CREA / SINU / ACSM):',
        '1. Inizia pranzo e cena con una porzione generosa di verdure di stagione condite con olio EVO a crudo.',
        '2. Distribuisci le proteine in tutti i pasti principali (pesce azzurro, legumi, uova, carni bianche o latticini freschi) per stimolare la sintesi muscolare.',
        est.dailySportKcal > 0
          ? '3. Nei giorni di allenamento inserisci una quota di carboidrati complessi integrali e una fonte proteica magra entro 1–2 ore dalla seduta, curando l’idratazione.'
          : '3. Abbina 20–30 minuti di camminata a passo svelto quasi ogni giorno (puoi configurare anche uno sport specifico nella scheda "Profilo").',
        `\n${est.safetyNote}`,
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // =========================================================================
  // 5a. OPERATIONAL MEAL ADVICE BASED ON TODAY'S ACTUAL LOGGED MEALS & TARGETS
  // =========================================================================
  const asksOperationalTodayMeal =
    (q.includes('stasera') ||
      q.includes('questa sera') ||
      q.includes('a cena') ||
      q.includes('a pranzo') ||
      q.includes('prossimo pasto') ||
      q.includes('mi manca') ||
      q.includes('mi resta') ||
      q.includes('restano') ||
      q.includes('restare nei miei obiettivi') ||
      q.includes('stare nei miei obiettivi')) &&
    (q.includes('cosa mangi') ||
      q.includes('cosa posso mangi') ||
      q.includes('cosa dovrei mangi') ||
      q.includes('mi manca') ||
      q.includes('mi resta') ||
      q.includes('restano') ||
      q.includes('obiettiv') ||
      q.includes('oggi'));

  if (asksOperationalTodayMeal) {
    const todayStr = toLocalDateKey(new Date());
    const todayMeals = recentMeals.filter(
      (m) => toLocalDateKey(new Date(m.eatenAt)) === todayStr,
    );
    const todayKcal = todayMeals.reduce((s, m) => s + resolveMealKcal(m, mealNutritionMap), 0);
    const todayCarbs = round1(todayMeals.reduce((s, m) => s + m.carbsGrams, 0));
    const todayFiber = round1(todayMeals.reduce((s, m) => s + m.fiberGrams, 0));
    const todayProtein = round1(
      todayMeals.reduce((s, m) => {
        const extra = mealNutritionMap[m.id];
        if (extra && typeof extra.proteinGrams === 'number') return s + extra.proteinGrams;
        return s + (m.creaGroups.some((g) => g === 'proteine' || g === 'legumi' || g === 'latticini') ? 18 : 7);
      }, 0),
    );

    const est = energyProfile?.enabled
      ? calculateEnergyEstimate(energyProfile, {
          hasDiabetesOrGlycemia: hasDiabetes,
          hasHypertension,
          hasCholesterol,
        })
      : null;
    const targetKcal = est ? est.targetKcalMid : 2000;
    const targetProtein = est ? est.proteinTargetGrams : 65;
    const remainingKcal = Math.max(0, targetKcal - todayKcal);
    const missingFiber = Math.max(0, round1(25 - todayFiber));
    const missingProtein = Math.max(0, Math.round(targetProtein - todayProtein));

    const isLightBudget = todayMeals.length > 0 && remainingKcal <= 480;
    const fishOk = !activeAllergens.has('pesce');
    const soyOk = !activeAllergens.has('soia');
    const dairyOk = !activeAllergens.has('latte') && !activeAllergens.has('lattosio');
    const eggOk = !activeAllergens.has('uova');

    const proteinChoice1 = fishOk
      ? 'filetto di merluzzo, orata o salmone al forno/vapore (150 g)'
      : 'petto di pollo o tacchino alla piastra con erbe (130 g)';
    const proteinChoice2 = soyOk
      ? 'zuppa di lenticchie o ceci (150 g cotti) oppure tofu saltato con verdure'
      : dairyOk
        ? 'ricotta vaccina fresca (100 g) o legumi (ceci/lenticchie 150 g cotti)'
        : eggOk
          ? 'frittata al forno con 2 uova e verdure di stagione'
          : 'legumi (ceci o lenticchie 150 g cotti)';
    const carbSide = hasCeliac
      ? isLightBudget
        ? 'piccola quota di riso integrale o grano saraceno (40–50 g a crudo) oppure solo verdure e olio EVO'
        : 'riso Venere/integrale, quinoa o grano saraceno (60–70 g a crudo)'
      : isLightBudget
        ? '1 fetta piccola di pane integrale (35–40 g) oppure una zuppa di verdure e legumi'
        : 'farro, orzo o pasta integrale al dente (60–70 g) o 50 g di pane integrale';

    const lines: string[] = [
      'Ho controllato il tuo diario di oggi per darti un suggerimento pratico su misura:',
      todayMeals.length > 0
        ? `• Registrati oggi (${todayMeals.length} ${todayMeals.length === 1 ? 'pasto' : 'pasti'}): ~${todayKcal} kcal · Proteine ~${Math.round(todayProtein)}g · Fibre ${todayFiber}g${hasDiabetes ? ` · Carboidrati ${todayCarbs}g` : ''}.`
        : '• Oggi non hai ancora registrato pasti nel diario: partiamo da un piatto unico mediterraneo bilanciato.',
      est
        ? `• Margine indicativo residuo nella tua fascia (${est.targetKcalMin}–${est.targetKcalMax} kcal): ~${remainingKcal} kcal${missingProtein > 10 ? ` · Proteine da completare: ~${missingProtein}g` : ''}${missingFiber > 3 ? ` · Fibre mancanti: ~${missingFiber}g` : ''}.`
        : `• Riferimento LARN residuo: ~${remainingKcal} kcal · Fibre ancora da raccogliere: ~${missingFiber}g · Proteine utili: ~${missingProtein}g.`,
      '',
      isLightBudget
        ? '2 idee leggere ma sazianti per chiudere la giornata bene:'
        : '2 idee complete ed equilibrate per il prossimo pasto:',
      `1. ${proteinChoice1} + porzione generosa di verdure di stagione (es. zucchine, spinaci o insalata con cetrioli e finocchi) + 1 cucchiaio di olio EVO${isLightBudget ? '' : ` + ${carbSide}`}.`,
      `2. ${proteinChoice2} + verdure abbondanti + ${carbSide} + olio EVO a crudo ed erbe aromatiche.`,
    ];

    if (hasHypertension) {
      lines.push('• Per la pressione: insaporisci con limone, origano, rosmarino o pepe evitando sale aggiunto e salse pronte.');
    }
    if (hasDiabetes) {
      lines.push('• Per la glicemia: inizia dalle verdure, mantieni una quota moderata di carboidrati integrali e valuta 10–15 minuti di camminata dopo cena.');
    }
    if (missingFiber >= 8) {
      lines.push(`• Focus fibre: ti mancano circa ${missingFiber}g di fibre oggi — aggiungere legumi o una ciotola di verdure + 1 frutto con la buccia ti porta subito in obiettivo.`);
    }

    return { reply: lines.join('\n'), allergenAlert: '' };
  }

  // =========================================================================
  // 5b. TODAY'S REASSURING DIARY, GLYCEMIA, BP & ENERGY SUMMARY
  // =========================================================================
  if (
    q.includes('riepilogo') ||
    q.includes('giornata') ||
    q.includes('oggi') ||
    q.includes('come sto andando') ||
    q.includes('bilancio')
  ) {
    const todayStr = toLocalDateKey(new Date());
    const todayMeals = recentMeals.filter(
      (m) => toLocalDateKey(new Date(m.eatenAt)) === todayStr,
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

  // 7. Mindful eating, afternoon hunger & after-dinner sweet cravings
  if (
    q.includes('fame') ||
    q.includes('nervos') ||
    q.includes('stress') ||
    q.includes('saziet') ||
    q.includes('spuntin') ||
    q.includes('pomeriggio') ||
    q.includes('voglia di') ||
    q.includes('dolce')
  ) {
    const isAfterDinner = q.includes('dopo cena') || q.includes('sera') || q.includes('notte');
    const safeFruit = safeFoods.find((f) => f.category === 'Frutta fresca');
    const safeNuts = safeFoods.find((f) => f.id === 'mandorle_naturali' || f.id === 'noci_sgusciate');
    const safeDairy = safeFoods.find((f) => f.category === 'Latte e Derivati');

    if (isAfterDinner) {
      const eveningIdeas: string[] = [
        '• 1–2 quadratini (10–15 g) di cioccolato fondente ≥75–85% gustati lentamente con una tisana calda alla cannella o finocchio',
        '• Mezza mela cotta al forno o al microonde con un pizzico di cannella (dolcezza naturale senza zuccheri aggiunti)',
      ];
      if (safeDairy) {
        eveningIdeas.push(`• Qualche cucchiaio di ${safeDairy.name.toLowerCase()} con mirtilli o cannella`);
      }
      return {
        reply: [
          'La voglia di qualcosa di dolce dopo cena è molto comune — spesso è stanchezza o abitudine più che vera fame:',
          '1. Concediti prima una tisana calda aromatica (finocchio, camomilla, cannella) e aspetta 10 minuti.',
          '2. Se resta il desiderio, scegli una coccola piccola, appagante e leggera:',
          ...eveningIdeas,
          '\nControlla anche di non aver cenato troppo presto o con poche fibre/proteine: una cena ben bilanciata riduce molto la voglia di dolci serali.',
        ].join('\n'),
        allergenAlert: '',
      };
    }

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
        '2. Meglio evitare biscotti o merendine confezionate: danno energia per poco tempo' +
          (hasDiabetes ? ' e fanno salire la glicemia.' : ' e lasciano di nuovo fame dopo un’ora.'),
        '3. Ecco spuntini leggeri e sicuri per il tuo profilo:',
        ...snackIdeas,
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // 8. Specific clinical conditions (hypertension, blood pressure, cholesterol, celiac, lactose)
  // Placed BEFORE generic meal ideas so "come ridurre il sale" or "colesterolo" never gets stolen by "mangiare"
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
    const notes: string[] = ['Ecco indicazioni chiare e pratiche secondo le linee guida CREA, ESH/SIIA ed ESC/EAS:'];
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
          `• Il tuo storico pressione: ultima misura ${latestBp.systolic}/${latestBp.diastolic} mmHg${latestBp.pulse > 0 ? ` (${latestBp.pulse} bpm)` : ''} · media delle ultime ${bpPool.length} misure ${avgSys}/${avgDia} mmHg.`,
        );
      } else {
        notes.push(
          '• Diario pressione: puoi registrare le tue misure periodiche nella scheda "Pressione" e generare il riepilogo stampabile per il medico.',
        );
      }
      notes.push(
        '• Pressione e sale (CREA): resta sotto un cucchiaino raso di sale al giorno (5 g totali, compreso quello nascosto in pane, salumi, dadi e formaggi stagionati). Sciacqua bene i legumi in barattolo e insaporisci con rosmarino, origano, prezzemolo, aglio e limone.',
      );
      notes.push(
        '• Buone abitudini: misura a riposo dopo 5 minuti seduto; in caso di valori ≥ 180/120 mmHg o malessere chiama il 112/118. Non modificare mai da solo la terapia prescritta.',
      );
    }
    if (q.includes('colesterol')) {
      notes.push(
        '• Colesterolo (ESC/EAS & CREA): aiutano molto avena (beta-glucani), legumi 3–4 volte a settimana, verdure di stagione, olio extravergine a crudo e pesce azzurro (sgombro, alici, sardine) 2–3 volte a settimana; limita burro, salumi, formaggi grassi e prodotti da forno industriali.',
      );
    }
    if (q.includes('celiach') || q.includes('glutin')) {
      notes.push(
        '• Senza glutine: scegli naturalmente riso integrale/Venere, grano saraceno, quinoa, miglio e tutti i legumi; sui prodotti confezionati verifica sempre il simbolo della spiga barrata e fai attenzione alle contaminazioni in cucina.',
      );
    }
    if (q.includes('lattosi')) {
      notes.push(
        '• Lattosio: puoi scegliere latte e yogurt senza lattosio, bevande di soia/avena senza zuccheri aggiunti, oppure Parmigiano Reggiano stagionato 24+ mesi (naturalmente privo di lattosio).',
      );
    }
    return { reply: notes.join('\n'), allergenAlert: '' };
  }

  // 8b. Live LARN / CREA Weekly Meal Plan request in chat
  if (
    q.includes('piano alimentare') ||
    q.includes('piano settimanale') ||
    q.includes('menu settimanale') ||
    q.includes('dieta settimanale') ||
    q.includes('schema settimanale') ||
    (q.includes('larn') && (q.includes('piano') || q.includes('settiman') || q.includes('menu') || q.includes('dieta')))
  ) {
    return buildLiveWeeklyPlanReply({
      q,
      profile,
      energyProfile,
      savedPrefs: loadWeeklyPlanPrefsFromStorage(),
      savedOverrides: loadWeeklyPlanOverridesFromStorage(),
    });
  }

  // 9. Balanced CREA plate & meal ideas (breakfast / lunch / dinner) powered by 524-recipe catalog
  if (
    q.includes('piatto unico') ||
    q.includes('crea') ||
    q.includes('cena') ||
    q.includes('stasera') ||
    q.includes('pranzo') ||
    q.includes('colazion') ||
    q.includes('idee') ||
    q.includes('mangiare') ||
    q.includes('menu')
  ) {
    const savedPrefs = loadWeeklyPlanPrefsFromStorage();
    const stats = getWeeklyRecipeCatalogStats();

    if (q.includes('colazion')) {
      const bfMatches = searchWeeklyRecipes({
        slot: 'colazione',
        profile,
        prefs: savedPrefs,
        limit: 3,
      });

      return {
        reply: [
          `Ecco 3 idee varie per la tua colazione dal catalogo mediterraneo (${stats.breakfasts} colazioni, filtrate sui tuoi allergeni e preferenze):`,
          ...bfMatches.recipes.map((r) => formatRecipeBullet(r, energyProfile)),
          '\nSe preferisci una colazione salata o con un ingrediente preciso, scrivimi ad esempio "ricette colazione con kefir" o "colazione salata".',
        ].join('\n'),
        allergenAlert: '',
      };
    }

    const mealMatches = searchWeeklyRecipes({
      slot: 'pranzo',
      profile,
      prefs: savedPrefs,
      limit: 3,
    });

    if (mealMatches.recipes.length > 0) {
      return {
        reply: [
          `Ecco 3 idee per un Piatto Unico Mediterraneo dal catalogo da ${stats.total} ricette (già filtrate su allergeni e preferenze):`,
          ...mealMatches.recipes.map((r) => formatRecipeBullet(r, energyProfile)),
          '\nRegola d’oro CREA: metà piatto di verdure, un quarto di cereali integrali, un quarto di proteine sane e 1 cucchiaio di olio EVO a crudo.',
        ].join('\n'),
        allergenAlert: '',
      };
    }

    const safeGrain =
      safeFoods.find((f) => f.category === 'Cereali integrali e Pasta') ||
      OFFLINE_CREA_FOODS.find((f) => f.id === 'riso_venere_integrale')!;
    const safeLegume = safeFoods.find((f) => f.category === 'Legumi');
    const safeProtein =
      safeFoods.find((f) => f.category === 'Pesce e Proteine') ||
      OFFLINE_CREA_FOODS.find((f) => f.id === 'petto_pollo_tacchino')!;
    const safeVeg = safeFoods.find((f) => f.category === 'Verdure e Ortaggi')!;

    const proteinChoice = q.includes('cena') || q.includes('stasera') ? safeProtein : safeLegume || safeProtein;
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
        `\nEquilibrio stimato: circa ${totalCarbs}g di carboidrati e ${totalFiber}g di fibre — leggero, gustoso e ben bilanciato.`,
      ].join('\n'),
      allergenAlert: '',
    };
  }

  // =========================================================================
  // 10. FRIENDLY DETERMINISTIC DIRECTORY TAILORED TO USER PROFILE
  // =========================================================================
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
    suggestions.push('• "Glicemia bassa: cosa faccio?" o "Glicemia 190 dopo pranzo" — guida calma passo per passo.');
  }
  if (caps.showBloodPressure) {
    suggestions.push('• "Come ridurre il sale?", "Posso bere caffè o vino?" o "Pressione bassa".');
  }
  suggestions.push('• Alimenti e situazioni reali: "pizza", "uova e colesterolo", "cioccolato fondente", "sushi", "aperitivo", "colazione salata".');
  suggestions.push('• Educazione CREA: "Cos’è NOVA?", "Come leggere un’etichetta?", "Quante fibre al giorno?", "Quante kcal?".');

  return {
    reply: [
      'Non ho riconosciuto un alimento o un argomento preciso in questa domanda, ma posso aiutarti su tantissimi temi pratici basati sulle linee guida italiane CREA.',
      `Il tuo profilo attivo: ${activeConds || 'Benessere generale'}${activeAlls ? ` · Attenzione a: ${activeAlls}` : ''}.`,
      '\nPuoi aprire "Domande frequenti" oppure scrivermi ad esempio:',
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
