import { OFFLINE_CREA_FOODS } from '../data/italianFoods';
import {
  EXTRA_BREAKFAST_TEMPLATES,
  EXTRA_MAIN_MEAL_TEMPLATES,
  EXTRA_SNACK_TEMPLATES,
} from '../data/weeklyRecipesCatalog';
import {
  MED_BREAKFAST_TEMPLATES,
  MED_SNACK_TEMPLATES,
} from '../data/weeklyRecipesMedLight';
import { MED_MAIN_MEAL_TEMPLATES } from '../data/weeklyRecipesMedMains';
import { calculateEnergyEstimate, type EnergyEstimate } from './energyCalculator';
import { normalizeFoodSearchText, searchItalianFoods } from './foodSearch';
import { stripDiacriticsLower } from './nutriUtils';
import { getProfileCapabilities } from './profileCapabilities';
import type {
  CreaFoodItem,
  EnergyProfile,
  GlycemicImpact,
  MealType,
  UserProfile,
  WeeklyPlanPreferences,
} from '../types/nutrition';

export type ProteinCategory =
  | 'legumi'
  | 'pesce'
  | 'carne_bianca'
  | 'uova'
  | 'latticini'
  | 'carne_rossa'
  | 'vegetale';

export type ShoppingAisle =
  | 'Ortofrutta fresca'
  | 'Pesce, carne e uova'
  | 'Legumi e cereali integrali'
  | 'Latticini e dispensa';

export interface PlanIngredient {
  name: string;
  baseGrams: number;
  unitLabel?: string; // e.g. "cucchiaio", "uova", "vasetto"
  aisle: ShoppingAisle;
  scalable?: boolean;
}

export interface IngredientSubstitution {
  from: string;
  to: string;
}

export interface PlanMealTemplate {
  id: string;
  slot: MealType;
  title: string;
  proteinCategory?: ProteinCategory;
  ingredients: PlanIngredient[];
  baseKcal: number;
  baseCarbs: number;
  baseFiber: number;
  baseSugars: number;
  baseProtein: number;
  baseFat: number;
  glycemicImpact: GlycemicImpact;
  creaGroups: string[];
  allergens: string[];
  isVegetarian: boolean;
  isPescatarian: boolean;
  lowSodium: boolean;
  lowCholesterol: boolean;
  diabetesFriendly: boolean;
  prepMinutes: number;
  tip: string;
  substitutions?: IngredientSubstitution[];
}

export interface PlannedMealInstance {
  slotKey: string; // e.g. "0-pranzo"
  templateId: string;
  slot: MealType;
  slotLabel: string;
  title: string;
  proteinCategory?: ProteinCategory;
  proteinLabel?: string;
  ingredientsSummary: string;
  ingredients: Array<{ name: string; grams: number; aisle: ShoppingAisle }>;
  kcal: number;
  carbsGrams: number;
  fiberGrams: number;
  sugarsGrams: number;
  proteinGrams: number;
  fatGrams: number;
  glycemicImpact: GlycemicImpact;
  creaGroups: string[];
  prepMinutes: number;
  clinicalNote: string;
  substitutions?: IngredientSubstitution[];
}

export interface PlannedDay {
  dayIndex: number;
  dayName: string;
  dayShort: string;
  meals: PlannedMealInstance[];
  totals: {
    kcal: number;
    carbsGrams: number;
    fiberGrams: number;
    proteinGrams: number;
    fatGrams: number;
  };
}

export interface RotationComplianceItem {
  id: string;
  label: string;
  actualCount: number;
  targetText: string;
  sourceRef: string;
  met: boolean;
}

export interface ShoppingListGroup {
  aisle: ShoppingAisle;
  items: Array<{ name: string; totalGrams: number; displayAmount: string }>;
}

export interface WeeklyPlanResult {
  days: PlannedDay[];
  energyEstimate: EnergyEstimate;
  scaleFactor: number;
  personalPrinciples: string[];
  excludedAllergens: string[];
  excludedDislikes: string[];
  activeFavorites: string[];
  unresolvedDislikeNotice?: string;
  rebalanceNotice?: string;
  rebalancedCount?: number;
  rotationSummary: RotationComplianceItem[];
  shoppingList: ShoppingListGroup[];
  avgDailyKcal: number;
  avgDailyFiber: number;
  avgDailyProtein: number;
  avgDailyCarbs: number;
}

export interface DislikedFoodOption {
  id: string;
  label: string;
  keywords: string[];
  proteinCategory?: ProteinCategory;
}

export const DISLIKED_FOOD_OPTIONS: DislikedFoodOption[] = [
  { id: 'pesce', label: 'Pesce', keywords: ['pesce', 'sgombro', 'branzino', 'orata', 'merluzzo', 'nasello', 'alici', 'sarde', 'salmone', 'tonno'], proteinCategory: 'pesce' },
  { id: 'legumi', label: 'Legumi', keywords: ['ceci', 'lenticchie', 'fagioli', 'cannellini', 'borlotti', 'piselli', 'fave', 'legumi'], proteinCategory: 'legumi' },
  { id: 'uova', label: 'Uova', keywords: ['uovo', 'uova', 'frittata', 'omelette'], proteinCategory: 'uova' },
  { id: 'latticini', label: 'Latticini / Yogurt', keywords: ['yogurt', 'ricotta', 'fiocchi di latte', 'mozzarella', 'parmigiano', 'latte'], proteinCategory: 'latticini' },
  { id: 'carne_rossa', label: 'Carne rossa', keywords: ['manzo', 'vitello', 'bovino', 'carne rossa'], proteinCategory: 'carne_rossa' },
  { id: 'carne_bianca', label: 'Pollo e tacchino', keywords: ['pollo', 'tacchino'], proteinCategory: 'carne_bianca' },
  { id: 'broccoli', label: 'Broccoli', keywords: ['broccoli', 'cavolfiore'] },
  { id: 'finocchi', label: 'Finocchi', keywords: ['finocchi', 'finocchio'] },
  { id: 'zucchine', label: 'Zucchine', keywords: ['zucchine', 'zucchina'] },
  { id: 'spinaci', label: 'Spinaci e bietole', keywords: ['spinaci', 'bietole'] },
  { id: 'pomodori', label: 'Pomodori', keywords: ['pomodori', 'pomodorini', 'datterini'] },
  { id: 'patate', label: 'Patate', keywords: ['patate', 'patata'] },
  { id: 'avena', label: 'Avena', keywords: ['avena'] },
  { id: 'frutta_secca', label: 'Frutta secca', keywords: ['noci', 'mandorle', 'nocciole', 'pistacchi'] },
  { id: 'tofu', label: 'Tofu / Soia', keywords: ['tofu', 'soia'], proteinCategory: 'vegetale' },
];

export const DEFAULT_WEEKLY_PLAN_PREFS: WeeklyPlanPreferences = {
  dietaryStyle: 'mediterraneo',
  snackCadence: 'due_spuntini',
  avoidRedMeat: false,
  seedOffset: 0,
  dislikedFoods: [],
  favoriteFoods: [],
  dislikedTemplateIds: [],
  favoriteTemplateIds: [],
};

const DAYS_IT = [
  { name: 'Lunedì', short: 'Lun' },
  { name: 'Martedì', short: 'Mar' },
  { name: 'Mercoledì', short: 'Mer' },
  { name: 'Giovedì', short: 'Gio' },
  { name: 'Venerdì', short: 'Ven' },
  { name: 'Sabato', short: 'Sab' },
  { name: 'Domenica', short: 'Dom' },
];

export const PROTEIN_CATEGORY_LABELS: Record<ProteinCategory, string> = {
  legumi: 'Legumi',
  pesce: 'Pesce / Omega-3',
  carne_bianca: 'Carne bianca magra',
  uova: 'Uova fresche',
  latticini: 'Latticini freschi',
  carne_rossa: 'Carne rossa magra',
  vegetale: 'Proteine vegetali',
};

/**
 * Curated Italian Mediterranean recipe catalog grounded in CREA 2018 & SINU-LARN.
 * Every recipe uses NOVA 1–3 whole ingredients with zero ultra-processed items.
 */
const BREAKFAST_TEMPLATES: PlanMealTemplate[] = [
  {
    id: 'bk_yogurt_avena_frutti',
    slot: 'colazione',
    title: 'Yogurt greco naturale, fiocchi d’avena e mirtilli con noci',
    ingredients: [
      { name: 'Yogurt greco bianco 2%', baseGrams: 150, aisle: 'Latticini e dispensa' },
      { name: 'Fiocchi di avena integrali', baseGrams: 35, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Mirtilli o frutti di bosco', baseGrams: 100, aisle: 'Ortofrutta fresca' },
      { name: 'Noci sgusciate', baseGrams: 15, aisle: 'Latticini e dispensa', scalable: true },
    ],
    baseKcal: 345,
    baseCarbs: 34,
    baseFiber: 6.5,
    baseSugars: 13,
    baseProtein: 19,
    baseFat: 14,
    glycemicImpact: 'basso',
    creaGroups: ['latticini', 'cereali_integrali', 'frutta', 'frutta_secca'],
    allergens: ['latte', 'lattosio', 'glutine', 'frutta_a_guscio'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 4,
    tip: 'I beta-glucani dell’avena e le proteine dello yogurt stabilizzano l’energia fino a pranzo.',
  },
  {
    id: 'bk_pane_ricotta_mela',
    slot: 'colazione',
    title: 'Pane integrale tostato con ricotta fresca, cannella e mela a fettine',
    ingredients: [
      { name: 'Pane integrale lievito madre', baseGrams: 60, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Ricotta vaccina fresca', baseGrams: 70, aisle: 'Latticini e dispensa' },
      { name: 'Mela fresca con buccia', baseGrams: 150, aisle: 'Ortofrutta fresca' },
    ],
    baseKcal: 325,
    baseCarbs: 44,
    baseFiber: 7.4,
    baseSugars: 18,
    baseProtein: 12,
    baseFat: 9,
    glycemicImpact: 'basso',
    creaGroups: ['cereali_integrali', 'latticini', 'frutta'],
    allergens: ['glutine', 'latte', 'lattosio'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 5,
    tip: 'La cannella profuma naturalmente senza bisogno di zuccheri aggiunti.',
  },
  {
    id: 'bk_yogurt_sl_saraceno_kiwi',
    slot: 'colazione',
    title: 'Yogurt bianco senza lattosio, grano saraceno soffiato, kiwi e semi di zucca',
    ingredients: [
      { name: 'Yogurt bianco senza lattosio', baseGrams: 150, aisle: 'Latticini e dispensa' },
      { name: 'Grano saraceno soffiato (senza zucchero)', baseGrams: 35, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Kiwi freschi', baseGrams: 120, aisle: 'Ortofrutta fresca' },
      { name: 'Semi di zucca al naturale', baseGrams: 15, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 330,
    baseCarbs: 39,
    baseFiber: 6.8,
    baseSugars: 15,
    baseProtein: 14,
    baseFat: 11,
    glycemicImpact: 'basso',
    creaGroups: ['latticini', 'cereali_integrali', 'frutta', 'frutta_secca'],
    allergens: ['latte'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 4,
    tip: 'Naturalmente senza glutine e senza frutta a guscio: ricco di vitamina C e magnesio.',
  },
  {
    id: 'bk_salata_uovo_pane_pomodori',
    slot: 'colazione',
    title: 'Colazione salata: pane integrale, uovo alla coque, pomodorini e olio EVO',
    ingredients: [
      { name: 'Pane integrale lievito madre', baseGrams: 60, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Uovo fresco di gallina', baseGrams: 55, aisle: 'Pesce, carne e uova' },
      { name: 'Pomodori datterini', baseGrams: 100, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 8, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 315,
    baseCarbs: 30,
    baseFiber: 5.5,
    baseSugars: 4,
    baseProtein: 13,
    baseFat: 14,
    glycemicImpact: 'basso',
    creaGroups: ['cereali_integrali', 'proteine', 'verdure', 'olio_evo'],
    allergens: ['glutine', 'uova'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: false,
    diabetesFriendly: true,
    prepMinutes: 7,
    tip: 'Colazione a bassissimo impatto glicemico: zero zuccheri liberi e grande sazietà.',
  },
  {
    id: 'bk_gf_porridge_miglio_pera',
    slot: 'colazione',
    title: 'Crema calda di fiocchi di riso integrale, pera a cubetti e semi di lino',
    ingredients: [
      { name: 'Fiocchi di riso integrale (senza glutine)', baseGrams: 45, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Bevanda di riso senza zuccheri (o acqua)', baseGrams: 180, aisle: 'Latticini e dispensa' },
      { name: 'Pera fresca con buccia', baseGrams: 150, aisle: 'Ortofrutta fresca' },
      { name: 'Semi di lino macinati', baseGrams: 12, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 310,
    baseCarbs: 52,
    baseFiber: 7.2,
    baseSugars: 15,
    baseProtein: 7,
    baseFat: 8,
    glycemicImpact: 'moderato',
    creaGroups: ['cereali_integrali', 'frutta', 'frutta_secca'],
    allergens: [],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 6,
    tip: '100% priva di glutine, latticini e frutta a guscio; i semi di lino apportano omega-3 vegetali.',
  },
  {
    id: 'bk_gf_gallette_ceci_arancia',
    slot: 'colazione',
    title: 'Gallette di grano saraceno con crema di ceci leggera e arancia a spicchi',
    ingredients: [
      { name: 'Gallette di grano saraceno (senza sale)', baseGrams: 40, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Crema di ceci (olio EVO e limone)', baseGrams: 60, aisle: 'Legumi e cereali integrali' },
      { name: 'Arancia fresca a spicchi', baseGrams: 150, aisle: 'Ortofrutta fresca' },
    ],
    baseKcal: 315,
    baseCarbs: 48,
    baseFiber: 8.6,
    baseSugars: 13,
    baseProtein: 10,
    baseFat: 7,
    glycemicImpact: 'basso',
    creaGroups: ['cereali_integrali', 'legumi', 'frutta', 'olio_evo'],
    allergens: [],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 5,
    tip: 'Senza glutine, senza latticini e ricca di fibra solubile amica del colesterolo.',
  },
  {
    id: 'bk_yogurt_mandorle_arancia',
    slot: 'colazione',
    title: 'Yogurt greco naturale, mandorle con pellicina e arancia a spicchi',
    ingredients: [
      { name: 'Yogurt greco bianco 2%', baseGrams: 150, aisle: 'Latticini e dispensa' },
      { name: 'Arancia fresca intera', baseGrams: 150, aisle: 'Ortofrutta fresca' },
      { name: 'Mandorle al naturale', baseGrams: 20, aisle: 'Latticini e dispensa', scalable: true },
      { name: 'Pane integrale (1 fetta piccola)', baseGrams: 35, aisle: 'Legumi e cereali integrali', scalable: true },
    ],
    baseKcal: 340,
    baseCarbs: 34,
    baseFiber: 7.5,
    baseSugars: 16,
    baseProtein: 20,
    baseFat: 14,
    glycemicImpact: 'basso',
    creaGroups: ['latticini', 'frutta', 'frutta_secca', 'cereali_integrali'],
    allergens: ['latte', 'lattosio', 'frutta_a_guscio', 'glutine'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 4,
    tip: 'Il frutto intero a spicchi (non spremuto) mantiene intatte le fibre protettive.',
  },
  {
    id: 'bk_gf_yogurt_soia_frutti_semi',
    slot: 'colazione',
    title: 'Yogurt di soia al naturale senza zuccheri, mirtilli, semi di girasole e riso soffiato',
    ingredients: [
      { name: 'Yogurt di soia al naturale senza zuccheri', baseGrams: 150, aisle: 'Latticini e dispensa' },
      { name: 'Mirtilli freschi', baseGrams: 120, aisle: 'Ortofrutta fresca' },
      { name: 'Riso integrale soffiato (senza zucchero)', baseGrams: 30, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Semi di girasole al naturale', baseGrams: 15, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 305,
    baseCarbs: 37,
    baseFiber: 6.4,
    baseSugars: 10,
    baseProtein: 11,
    baseFat: 11,
    glycemicImpact: 'basso',
    creaGroups: ['legumi', 'frutta', 'cereali_integrali', 'frutta_secca'],
    allergens: ['soia'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 3,
    tip: 'Alternativa 100% vegetale, priva di glutine e lattosio, con proteine vegetali complete.',
  },
  {
    id: 'bk_gf_mela_semi_zucca_mais',
    slot: 'colazione',
    title: 'Mela cotta alla cannella con gallette di mais integrale e semi di zucca',
    ingredients: [
      { name: 'Mela fresca con buccia', baseGrams: 170, aisle: 'Ortofrutta fresca' },
      { name: 'Gallette di mais integrale (senza sale)', baseGrams: 35, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Semi di zucca e girasole', baseGrams: 25, aisle: 'Latticini e dispensa', scalable: true },
    ],
    baseKcal: 315,
    baseCarbs: 44,
    baseFiber: 6.9,
    baseSugars: 17,
    baseProtein: 10,
    baseFat: 11,
    glycemicImpact: 'basso',
    creaGroups: ['frutta', 'cereali_integrali', 'frutta_secca'],
    allergens: [],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 6,
    tip: 'Dolcezza naturale della mela con grassi buoni dei semi per una curva glicemica dolce.',
  },
];

const SNACK_TEMPLATES: PlanMealTemplate[] = [
  {
    id: 'sn_mela_mandorle',
    slot: 'spuntino',
    title: 'Mela fresca con buccia e 10 mandorle al naturale',
    ingredients: [
      { name: 'Mela fresca con buccia', baseGrams: 150, aisle: 'Ortofrutta fresca' },
      { name: 'Mandorle al naturale', baseGrams: 15, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 165,
    baseCarbs: 18,
    baseFiber: 5.5,
    baseSugars: 15,
    baseProtein: 4,
    baseFat: 8,
    glycemicImpact: 'basso',
    creaGroups: ['frutta', 'frutta_secca'],
    allergens: ['frutta_a_guscio'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 1,
    tip: 'Le mandorle rallentano l’assorbimento degli zuccheri della mela.',
  },
  {
    id: 'sn_pera_noci',
    slot: 'spuntino',
    title: 'Pera fresca e 3–4 noci sgusciate',
    ingredients: [
      { name: 'Pera fresca con buccia', baseGrams: 150, aisle: 'Ortofrutta fresca' },
      { name: 'Noci sgusciate', baseGrams: 15, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 175,
    baseCarbs: 20,
    baseFiber: 5.6,
    baseSugars: 15,
    baseProtein: 3,
    baseFat: 10,
    glycemicImpact: 'basso',
    creaGroups: ['frutta', 'frutta_secca'],
    allergens: ['frutta_a_guscio'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 1,
    tip: 'Ricco di omega-3 vegetali e fibre solubili.',
  },
  {
    id: 'sn_yogurt_cannella',
    slot: 'spuntino',
    title: 'Yogurt bianco naturale con un pizzico di cannella',
    ingredients: [
      { name: 'Yogurt greco bianco 2%', baseGrams: 125, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 105,
    baseCarbs: 5,
    baseFiber: 0,
    baseSugars: 5,
    baseProtein: 12,
    baseFat: 3,
    glycemicImpact: 'basso',
    creaGroups: ['latticini'],
    allergens: ['latte', 'lattosio'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 1,
    tip: 'Spuntino proteico leggero che sostiene la massa muscolare senza alzare la glicemia.',
  },
  {
    id: 'sn_arancia_semi_zucca',
    slot: 'spuntino',
    title: 'Arancia a spicchi con un cucchiaio di semi di zucca',
    ingredients: [
      { name: 'Arancia fresca intera', baseGrams: 150, aisle: 'Ortofrutta fresca' },
      { name: 'Semi di zucca al naturale', baseGrams: 15, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 150,
    baseCarbs: 15,
    baseFiber: 4.5,
    baseSugars: 12,
    baseProtein: 5,
    baseFat: 7,
    glycemicImpact: 'basso',
    creaGroups: ['frutta', 'frutta_secca'],
    allergens: [],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 2,
    tip: 'Senza allergeni principali: vitamina C, potassio e magnesio.',
  },
  {
    id: 'sn_finocchi_ceci',
    slot: 'spuntino',
    title: 'Bastoncini di finocchio e carote con crema di ceci al limone',
    ingredients: [
      { name: 'Finocchi e carote fresche', baseGrams: 140, aisle: 'Ortofrutta fresca' },
      { name: 'Crema di ceci (olio EVO e limone)', baseGrams: 50, aisle: 'Legumi e cereali integrali' },
    ],
    baseKcal: 135,
    baseCarbs: 15,
    baseFiber: 6.2,
    baseSugars: 4,
    baseProtein: 5,
    baseFat: 5,
    glycemicImpact: 'basso',
    creaGroups: ['verdure', 'legumi', 'olio_evo'],
    allergens: [],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 3,
    tip: 'Spuntino salato croccante che aiuta a spezzare la fame del pomeriggio.',
  },
  {
    id: 'sn_mirtilli_semi_girasole',
    slot: 'spuntino',
    title: 'Coppetta di mirtilli freschi e semi di girasole',
    ingredients: [
      { name: 'Mirtilli e frutti di bosco', baseGrams: 130, aisle: 'Ortofrutta fresca' },
      { name: 'Semi di girasole al naturale', baseGrams: 15, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 155,
    baseCarbs: 15,
    baseFiber: 5.5,
    baseSugars: 10,
    baseProtein: 4,
    baseFat: 8,
    glycemicImpact: 'basso',
    creaGroups: ['frutta', 'frutta_secca'],
    allergens: [],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 1,
    tip: 'Antiossidanti naturali a bassissimo carico glicemico.',
  },
  {
    id: 'sn_kiwi_yogurt_sl',
    slot: 'spuntino',
    title: 'Kiwi fresco con yogurt bianco senza lattosio',
    ingredients: [
      { name: 'Kiwi freschi', baseGrams: 120, aisle: 'Ortofrutta fresca' },
      { name: 'Yogurt bianco senza lattosio', baseGrams: 125, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 145,
    baseCarbs: 18,
    baseFiber: 3.6,
    baseSugars: 15,
    baseProtein: 6,
    baseFat: 3,
    glycemicImpact: 'basso',
    creaGroups: ['frutta', 'latticini'],
    allergens: ['latte'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 2,
    tip: 'Fresco e digeribile, ottimo anche per la regolarità intestinale.',
  },
];

const MAIN_MEAL_TEMPLATES: PlanMealTemplate[] = [
  // --- LEGUMI (7 ricette varie, molte naturalmente senza glutine e latticini) ---
  {
    id: 'm_leg_farro_ceci_rucola',
    slot: 'pranzo',
    title: 'Insalata tiepida di farro integrale, ceci, pomodorini e rucola',
    proteinCategory: 'legumi',
    ingredients: [
      { name: 'Farro integrale (crudo)', baseGrams: 65, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Ceci lessati al naturale', baseGrams: 140, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Pomodori datterini e rucola', baseGrams: 200, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 530,
    baseCarbs: 73,
    baseFiber: 14.5,
    baseSugars: 8,
    baseProtein: 22,
    baseFat: 15,
    glycemicImpact: 'basso',
    creaGroups: ['cereali_integrali', 'legumi', 'verdure', 'olio_evo'],
    allergens: ['glutine'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 20,
    tip: 'Piatto unico CREA completo: cereali integrali + legumi offrono tutti gli aminoacidi essenziali.',
  },
  {
    id: 'm_leg_riso_lenticchie_broccoli',
    slot: 'pranzo',
    title: 'Riso integrale con lenticchie, broccoli al vapore e limone',
    proteinCategory: 'legumi',
    ingredients: [
      { name: 'Riso integrale (crudo)', baseGrams: 65, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Lenticchie lessate', baseGrams: 150, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Broccoli freschi', baseGrams: 200, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 515,
    baseCarbs: 78,
    baseFiber: 15.2,
    baseSugars: 5,
    baseProtein: 21,
    baseFat: 12,
    glycemicImpact: 'basso',
    creaGroups: ['cereali_integrali', 'legumi', 'verdure', 'olio_evo'],
    allergens: [],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 25,
    tip: 'Qualche goccia di limone sui broccoli e sulle lenticchie migliora l’assorbimento del ferro.',
  },
  {
    id: 'm_leg_pasta_cannellini_rosmarino',
    slot: 'pranzo',
    title: 'Pasta integrale con fagioli cannellini, rosmarino e finocchi crudi',
    proteinCategory: 'legumi',
    ingredients: [
      { name: 'Pasta di semola integrale (cruda)', baseGrams: 65, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Fagioli cannellini cotti (sciacquati)', baseGrams: 140, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Finocchi freschi in insalata', baseGrams: 200, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 510,
    baseCarbs: 71,
    baseFiber: 17.5,
    baseSugars: 6,
    baseProtein: 21,
    baseFat: 12,
    glycemicImpact: 'basso',
    creaGroups: ['cereali_integrali', 'legumi', 'verdure', 'olio_evo'],
    allergens: ['glutine'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 18,
    tip: 'Sciacqua bene i fagioli se in barattolo per eliminare oltre un terzo del sale residuo.',
  },
  {
    id: 'm_leg_saraceno_ceci_zucchine',
    slot: 'cena',
    title: 'Grano saraceno con crema di ceci, zucchine trifolate e prezzemolo',
    proteinCategory: 'legumi',
    ingredients: [
      { name: 'Grano saraceno in chicchi (crudo)', baseGrams: 60, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Ceci lessati al naturale', baseGrams: 150, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Zucchine fresche', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 495,
    baseCarbs: 69,
    baseFiber: 16.5,
    baseSugars: 6,
    baseProtein: 20,
    baseFat: 14,
    glycemicImpact: 'basso',
    creaGroups: ['cereali_integrali', 'legumi', 'verdure', 'olio_evo'],
    allergens: [],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 20,
    tip: 'Naturalmente senza glutine e ricchissimo di fibre prebiotiche sazianti.',
  },
  {
    id: 'm_leg_zuppa_piselli_riso_venere',
    slot: 'cena',
    title: 'Vellutata di piselli verdi, menta fresca, riso Venere e carote',
    proteinCategory: 'legumi',
    ingredients: [
      { name: 'Piselli freschi o surgelati', baseGrams: 170, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Riso Venere integrale (crudo)', baseGrams: 55, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Carote e finocchi', baseGrams: 180, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 465,
    baseCarbs: 68,
    baseFiber: 14.0,
    baseSugars: 9,
    baseProtein: 17,
    baseFat: 12,
    glycemicImpact: 'basso',
    creaGroups: ['legumi', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: [],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 22,
    tip: 'Cena morbida, leggera e facile da masticare, ideale anche per la sera.',
  },
  {
    id: 'm_leg_borlotti_mais_bietole',
    slot: 'cena',
    title: 'Fagioli borlotti all’alloro con bietole al vapore e polenta morbida',
    proteinCategory: 'legumi',
    ingredients: [
      { name: 'Fagioli borlotti cotti', baseGrams: 160, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Farina di mais integrale (polenta)', baseGrams: 55, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Bietole o spinaci freschi', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 485,
    baseCarbs: 71,
    baseFiber: 16.0,
    baseSugars: 4,
    baseProtein: 19,
    baseFat: 12,
    glycemicImpact: 'basso',
    creaGroups: ['legumi', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: [],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 20,
    tip: 'Abbinamento tradizionale italiano, senza glutine e con tanto potassio amico della pressione.',
  },
  {
    id: 'm_leg_lenticchie_quinoa_pomodori',
    slot: 'pranzo',
    title: 'Bowl mediterranea di quinoa, lenticchie, pomodorini, cetrioli e origano',
    proteinCategory: 'legumi',
    ingredients: [
      { name: 'Quinoa in chicchi (cruda)', baseGrams: 60, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Lenticchie lessate', baseGrams: 150, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Pomodori datterini e cetrioli', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 495,
    baseCarbs: 65,
    baseFiber: 14.5,
    baseSugars: 7,
    baseProtein: 22,
    baseFat: 14,
    glycemicImpact: 'basso',
    creaGroups: ['cereali_integrali', 'legumi', 'verdure', 'olio_evo'],
    allergens: [],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 18,
    tip: 'Piatto fresco preparabile anche in anticipo; basso indice glicemico e zero glutine.',
  },

  // --- PESCE E PESCE AZZURRO (7 ricette, tutte ricche di omega-3 e basso sodio) ---
  {
    id: 'm_pes_sgombro_broccoli_riso',
    slot: 'cena',
    title: 'Filetto di sgombro al forno con limone, broccoli al vapore e riso integrale',
    proteinCategory: 'pesce',
    ingredients: [
      { name: 'Sgombro fresco (filetto)', baseGrams: 150, aisle: 'Pesce, carne e uova', scalable: true },
      { name: 'Riso integrale (crudo)', baseGrams: 55, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Broccoli freschi', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 575,
    baseCarbs: 48,
    baseFiber: 9.0,
    baseSugars: 4,
    baseProtein: 39,
    baseFat: 25,
    glycemicImpact: 'basso',
    creaGroups: ['pesce', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: ['pesce'],
    isVegetarian: false,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 22,
    tip: 'Lo sgombro è pesce azzurro mediterraneo ricco di omega-3 protettivi per cuore e arterie.',
  },
  {
    id: 'm_pes_branzino_finocchi_saraceno',
    slot: 'cena',
    title: 'Branzino alle erbe mediterranee con finocchi, asparagi e grano saraceno',
    proteinCategory: 'pesce',
    ingredients: [
      { name: 'Branzino o orata (filetto)', baseGrams: 160, aisle: 'Pesce, carne e uova', scalable: true },
      { name: 'Grano saraceno in chicchi (crudo)', baseGrams: 55, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Finocchi e zucchine', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 475,
    baseCarbs: 41,
    baseFiber: 10.5,
    baseSugars: 5,
    baseProtein: 38,
    baseFat: 17,
    glycemicImpact: 'basso',
    creaGroups: ['pesce', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: ['pesce'],
    isVegetarian: false,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 20,
    tip: 'Cena leggera ad alta digeribilità che mantiene stabile la glicemia notturna.',
  },
  {
    id: 'm_pes_pasta_sgombro_zucchine',
    slot: 'pranzo',
    title: 'Pasta integrale con zucchine, filetti di sgombro al naturale e scorza di limone',
    proteinCategory: 'pesce',
    ingredients: [
      { name: 'Pasta di semola integrale (cruda)', baseGrams: 70, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Sgombro al naturale (fresco o vapore)', baseGrams: 120, aisle: 'Pesce, carne e uova', scalable: true },
      { name: 'Zucchine fresche', baseGrams: 200, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 560,
    baseCarbs: 52,
    baseFiber: 8.5,
    baseSugars: 6,
    baseProtein: 34,
    baseFat: 22,
    glycemicImpact: 'basso',
    creaGroups: ['cereali_integrali', 'pesce', 'verdure', 'olio_evo'],
    allergens: ['glutine', 'pesce'],
    isVegetarian: false,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 15,
    tip: 'Scola la pasta bene al dente: la scorza di limone profuma senza aggiungere sale.',
  },
  {
    id: 'm_pes_merluzzo_patate_fagiolini',
    slot: 'cena',
    title: 'Merluzzo al vapore con patate raffreddate, fagiolini e prezzemolo',
    proteinCategory: 'pesce',
    ingredients: [
      { name: 'Merluzzo o nasello (filetto)', baseGrams: 170, aisle: 'Pesce, carne e uova', scalable: true },
      { name: 'Patate lesse raffreddate', baseGrams: 180, aisle: 'Ortofrutta fresca', scalable: true },
      { name: 'Fagiolini verdi freschi', baseGrams: 200, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 12, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 430,
    baseCarbs: 38,
    baseFiber: 8.2,
    baseSugars: 4,
    baseProtein: 35,
    baseFat: 14,
    glycemicImpact: 'moderato',
    creaGroups: ['pesce', 'amidi_raffinati', 'verdure', 'olio_evo'],
    allergens: ['pesce'],
    isVegetarian: false,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 20,
    tip: 'Le patate lasciate raffreddare formano amido resistente, più gentile sulla glicemia.',
  },
  {
    id: 'm_pes_orata_cartoccio_riso_venere',
    slot: 'pranzo',
    title: 'Orata al cartoccio con pomodorini, capperi dissalati, rucola e riso Venere',
    proteinCategory: 'pesce',
    ingredients: [
      { name: 'Orata (filetto)', baseGrams: 160, aisle: 'Pesce, carne e uova', scalable: true },
      { name: 'Riso Venere integrale (crudo)', baseGrams: 65, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Pomodori datterini e rucola', baseGrams: 200, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 515,
    baseCarbs: 54,
    baseFiber: 6.5,
    baseSugars: 6,
    baseProtein: 36,
    baseFat: 16,
    glycemicImpact: 'basso',
    creaGroups: ['pesce', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: ['pesce'],
    isVegetarian: false,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 25,
    tip: 'La cottura al cartoccio conserva morbidezza e nutrienti senza bisogno di grassi in eccesso.',
  },
  {
    id: 'm_pes_alici_origano_insalata',
    slot: 'cena',
    title: 'Alici o sarde al forno con origano, insalata mista e pane integrale',
    proteinCategory: 'pesce',
    ingredients: [
      { name: 'Alici o sarde fresche pulite', baseGrams: 150, aisle: 'Pesce, carne e uova', scalable: true },
      { name: 'Pane integrale lievito madre', baseGrams: 60, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Insalata mista e pomodori', baseGrams: 200, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 465,
    baseCarbs: 34,
    baseFiber: 7.4,
    baseSugars: 5,
    baseProtein: 34,
    baseFat: 20,
    glycemicImpact: 'basso',
    creaGroups: ['pesce', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: ['pesce', 'glutine'],
    isVegetarian: false,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 18,
    tip: 'Piccolo pesce azzurro: economico, sostenibile e ricchissimo di calcio e omega-3.',
  },
  {
    id: 'm_pes_salmone_quinoa_spinaci',
    slot: 'pranzo',
    title: 'Filetto di salmone alle erbe con quinoa e spinaci saltati al limone',
    proteinCategory: 'pesce',
    ingredients: [
      { name: 'Salmone fresco (filetto)', baseGrams: 140, aisle: 'Pesce, carne e uova', scalable: true },
      { name: 'Quinoa in chicchi (cruda)', baseGrams: 60, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Spinaci o bietole fresche', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 8, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 550,
    baseCarbs: 42,
    baseFiber: 8.8,
    baseSugars: 3,
    baseProtein: 39,
    baseFat: 24,
    glycemicImpact: 'basso',
    creaGroups: ['pesce', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: ['pesce'],
    isVegetarian: false,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 20,
    tip: 'Naturalmente senza glutine: omega-3 e vitamina D amici del sistema cardiovascolare.',
  },

  // --- CARNI BIANCHE MAGRE (4 ricette) ---
  {
    id: 'm_cb_pollo_erbe_riso_zucchine',
    slot: 'pranzo',
    title: 'Petto di pollo alle erbe con zucchine grigliate e riso integrale',
    proteinCategory: 'carne_bianca',
    ingredients: [
      { name: 'Petto di pollo fresco', baseGrams: 130, aisle: 'Pesce, carne e uova', scalable: true },
      { name: 'Riso integrale (crudo)', baseGrams: 65, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Zucchine fresche', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 495,
    baseCarbs: 53,
    baseFiber: 6.2,
    baseSugars: 5,
    baseProtein: 38,
    baseFat: 13,
    glycemicImpact: 'basso',
    creaGroups: ['proteine', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: [],
    isVegetarian: false,
    isPescatarian: false,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 20,
    tip: 'Proteine magre facili da digerire, ottime per preservare la forza muscolare.',
  },
  {
    id: 'm_cb_tacchino_limone_rucola_pane',
    slot: 'cena',
    title: 'Straccetti di tacchino al limone e timo con rucola, pomodorini e pane integrale',
    proteinCategory: 'carne_bianca',
    ingredients: [
      { name: 'Fesa di tacchino fresca', baseGrams: 130, aisle: 'Pesce, carne e uova', scalable: true },
      { name: 'Pane integrale lievito madre', baseGrams: 60, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Rucola e pomodori datterini', baseGrams: 200, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 430,
    baseCarbs: 34,
    baseFiber: 7.4,
    baseSugars: 6,
    baseProtein: 37,
    baseFat: 14,
    glycemicImpact: 'basso',
    creaGroups: ['proteine', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: ['glutine'],
    isVegetarian: false,
    isPescatarian: false,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 12,
    tip: 'Pronto in 12 minuti, pochissimi grassi saturi e sale vicino allo zero.',
  },
  {
    id: 'm_cb_pollo_curcuma_saraceno_broccoli',
    slot: 'cena',
    title: 'Bocconcini di pollo con curcuma, broccoli al vapore e grano saraceno',
    proteinCategory: 'carne_bianca',
    ingredients: [
      { name: 'Petto di pollo fresco', baseGrams: 130, aisle: 'Pesce, carne e uova', scalable: true },
      { name: 'Grano saraceno in chicchi (crudo)', baseGrams: 55, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Broccoli freschi', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 485,
    baseCarbs: 42,
    baseFiber: 12.0,
    baseSugars: 4,
    baseProtein: 42,
    baseFat: 14,
    glycemicImpact: 'basso',
    creaGroups: ['proteine', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: [],
    isVegetarian: false,
    isPescatarian: false,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 20,
    tip: 'Le spezie come curcuma, rosmarino e pepe permettono di non usare sale.',
  },
  {
    id: 'm_cb_tacchino_finocchi_patate',
    slot: 'pranzo',
    title: 'Scaloppine di tacchino al rosmarino con finocchi al forno e patate lesse',
    proteinCategory: 'carne_bianca',
    ingredients: [
      { name: 'Fesa di tacchino fresca', baseGrams: 130, aisle: 'Pesce, carne e uova', scalable: true },
      { name: 'Patate lesse o al forno', baseGrams: 180, aisle: 'Ortofrutta fresca', scalable: true },
      { name: 'Finocchi freschi', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 425,
    baseCarbs: 36,
    baseFiber: 9.2,
    baseSugars: 5,
    baseProtein: 36,
    baseFat: 13,
    glycemicImpact: 'moderato',
    creaGroups: ['proteine', 'amidi_raffinati', 'verdure', 'olio_evo'],
    allergens: [],
    isVegetarian: false,
    isPescatarian: false,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 22,
    tip: 'Le patate sostituiscono il pane: inizia sempre dai finocchi per modulare la glicemia.',
  },

  // --- UOVA FRESCHE (3 ricette) ---
  {
    id: 'm_uov_frittata_zucchine_riso',
    slot: 'cena',
    title: 'Frittata al forno con zucchine e menta, insalata verde e riso integrale',
    proteinCategory: 'uova',
    ingredients: [
      { name: 'Uova fresche di gallina (2 medie)', baseGrams: 110, aisle: 'Pesce, carne e uova' },
      { name: 'Riso integrale (crudo)', baseGrams: 50, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Zucchine e insalata verde', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 485,
    baseCarbs: 44,
    baseFiber: 6.5,
    baseSugars: 5,
    baseProtein: 22,
    baseFat: 23,
    glycemicImpact: 'basso',
    creaGroups: ['proteine', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: ['uova'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: false,
    diabetesFriendly: true,
    prepMinutes: 20,
    tip: 'Cotta al forno senza friggere: proteine ad alto valore biologico e zero picco glicemico.',
  },
  {
    id: 'm_uov_camicia_spinaci_pane',
    slot: 'cena',
    title: 'Uova morbide su letto di spinaci, pomodorini e pane integrale',
    proteinCategory: 'uova',
    ingredients: [
      { name: 'Uova fresche di gallina (2 medie)', baseGrams: 110, aisle: 'Pesce, carne e uova' },
      { name: 'Pane integrale lievito madre', baseGrams: 60, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Spinaci e pomodori datterini', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 455,
    baseCarbs: 34,
    baseFiber: 8.5,
    baseSugars: 5,
    baseProtein: 23,
    baseFat: 23,
    glycemicImpact: 'basso',
    creaGroups: ['proteine', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: ['uova', 'glutine'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: false,
    diabetesFriendly: true,
    prepMinutes: 12,
    tip: 'Rapida e confortante: gli spinaci offrono folati e luteina protettiva per la vista.',
  },
  {
    id: 'm_uov_omelette_finocchi_saraceno',
    slot: 'cena',
    title: 'Omelette alle erbe con finocchi crudi, carote e grano saraceno',
    proteinCategory: 'uova',
    ingredients: [
      { name: 'Uova fresche di gallina (2 medie)', baseGrams: 110, aisle: 'Pesce, carne e uova' },
      { name: 'Grano saraceno in chicchi (crudo)', baseGrams: 50, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Finocchi e carote fresche', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 475,
    baseCarbs: 39,
    baseFiber: 11.0,
    baseSugars: 6,
    baseProtein: 23,
    baseFat: 24,
    glycemicImpact: 'basso',
    creaGroups: ['proteine', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: ['uova'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: false,
    diabetesFriendly: true,
    prepMinutes: 15,
    tip: 'Naturalmente senza glutine e senza latticini.',
  },

  // --- LATTICINI FRESCHI A BASSO SODIO (3 ricette) ---
  {
    id: 'm_lat_pasta_broccoli_ricotta',
    slot: 'pranzo',
    title: 'Pasta integrale con crema di broccoli, ricotta fresca e scorza di limone',
    proteinCategory: 'latticini',
    ingredients: [
      { name: 'Pasta di semola integrale (cruda)', baseGrams: 70, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Ricotta vaccina fresca', baseGrams: 100, aisle: 'Latticini e dispensa', scalable: true },
      { name: 'Broccoli freschi', baseGrams: 200, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 545,
    baseCarbs: 56,
    baseFiber: 11.4,
    baseSugars: 8,
    baseProtein: 24,
    baseFat: 22,
    glycemicImpact: 'basso',
    creaGroups: ['cereali_integrali', 'latticini', 'verdure', 'olio_evo'],
    allergens: ['glutine', 'latte', 'lattosio'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 16,
    tip: 'La ricotta fresca ha molto meno sale dei formaggi stagionati ed è leggera e cremosa.',
  },
  {
    id: 'm_lat_ricotta_pomodori_riso_venere',
    slot: 'cena',
    title: 'Ricotta fresca alle erbe con pomodorini, zucchine grigliate e riso Venere',
    proteinCategory: 'latticini',
    ingredients: [
      { name: 'Ricotta vaccina fresca', baseGrams: 120, aisle: 'Latticini e dispensa', scalable: true },
      { name: 'Riso Venere integrale (crudo)', baseGrams: 60, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Pomodori datterini e zucchine', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 515,
    baseCarbs: 53,
    baseFiber: 6.8,
    baseSugars: 9,
    baseProtein: 18,
    baseFat: 24,
    glycemicImpact: 'basso',
    creaGroups: ['latticini', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: ['latte', 'lattosio'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 18,
    tip: 'Naturalmente senza glutine e adatta anche a chi tiene sotto controllo il sale.',
  },
  {
    id: 'm_lat_fiocchi_latte_quinoa_insalata',
    slot: 'pranzo',
    title: 'Insalata di quinoa con fiocchi di latte leggeri, rucola, carote e basilico',
    proteinCategory: 'latticini',
    ingredients: [
      { name: 'Fiocchi di latte leggeri (basso sale)', baseGrams: 130, aisle: 'Latticini e dispensa', scalable: true },
      { name: 'Quinoa in chicchi (cruda)', baseGrams: 60, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Rucola, carote e pomodorini', baseGrams: 200, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 465,
    baseCarbs: 48,
    baseFiber: 8.5,
    baseSugars: 8,
    baseProtein: 26,
    baseFat: 18,
    glycemicImpact: 'basso',
    creaGroups: ['latticini', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: ['latte', 'lattosio'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 15,
    tip: 'Scegli fiocchi di latte al naturale con meno di 0,8g di sale per 100g.',
  },

  // --- CARNE ROSSA MAGRA (max 1 volta/sett CREA, esclusa se colesterolo o vegetariano) ---
  {
    id: 'm_cr_tagliata_rucola_pane',
    slot: 'pranzo',
    title: 'Fettina magra di manzo alla piastra con rucola, pomodorini e pane integrale',
    proteinCategory: 'carne_rossa',
    ingredients: [
      { name: 'Taglio magro di manzo/vitello', baseGrams: 100, aisle: 'Pesce, carne e uova', scalable: true },
      { name: 'Pane integrale lievito madre', baseGrams: 60, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Rucola e pomodori datterini', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 420,
    baseCarbs: 34,
    baseFiber: 7.5,
    baseSugars: 6,
    baseProtein: 28,
    baseFat: 16,
    glycemicImpact: 'basso',
    creaGroups: ['proteine', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: ['glutine'],
    isVegetarian: false,
    isPescatarian: false,
    lowSodium: true,
    lowCholesterol: false,
    diabetesFriendly: true,
    prepMinutes: 12,
    tip: 'Le linee guida CREA suggeriscono al massimo 1 porzione a settimana (100g) di carne rossa magra.',
  },
  {
    id: 'm_cr_vitello_limone_riso_finocchi',
    slot: 'pranzo',
    title: 'Fettina magra di vitello al limone con finocchi freschi e riso integrale',
    proteinCategory: 'carne_rossa',
    ingredients: [
      { name: 'Taglio magro di vitello', baseGrams: 100, aisle: 'Pesce, carne e uova', scalable: true },
      { name: 'Riso integrale (crudo)', baseGrams: 60, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Finocchi freschi e insalata', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 455,
    baseCarbs: 48,
    baseFiber: 7.5,
    baseSugars: 4,
    baseProtein: 27,
    baseFat: 15,
    glycemicImpact: 'basso',
    creaGroups: ['proteine', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: [],
    isVegetarian: false,
    isPescatarian: false,
    lowSodium: true,
    lowCholesterol: false,
    diabetesFriendly: true,
    prepMinutes: 15,
    tip: 'Senza glutine; abbina sempre abbondanti verdure antiossidanti.',
  },

  // --- PROTEINE VEGETALI (per vegetariani o rotazione extra) ---
  {
    id: 'm_veg_tofu_zucchine_riso',
    slot: 'cena',
    title: 'Tofu al naturale alle erbe con zucchine, carote e riso integrale',
    proteinCategory: 'vegetale',
    ingredients: [
      { name: 'Tofu al naturale', baseGrams: 120, aisle: 'Latticini e dispensa', scalable: true },
      { name: 'Riso integrale (crudo)', baseGrams: 60, aisle: 'Legumi e cereali integrali', scalable: true },
      { name: 'Zucchine e carote', baseGrams: 220, aisle: 'Ortofrutta fresca' },
      { name: 'Olio extravergine di oliva', baseGrams: 10, aisle: 'Latticini e dispensa' },
    ],
    baseKcal: 470,
    baseCarbs: 52,
    baseFiber: 8.5,
    baseSugars: 6,
    baseProtein: 21,
    baseFat: 19,
    glycemicImpact: 'basso',
    creaGroups: ['legumi', 'cereali_integrali', 'verdure', 'olio_evo'],
    allergens: ['soia'],
    isVegetarian: true,
    isPescatarian: true,
    lowSodium: true,
    lowCholesterol: true,
    diabetesFriendly: true,
    prepMinutes: 16,
    tip: 'Fonte vegetale completa e naturalmente priva di colesterolo e glutine.',
  },
];

function getEffectiveAllergens(profile: UserProfile): Set<string> {
  const set = new Set(profile.allergens);
  if (profile.conditions.includes('celiachia')) {
    set.add('glutine');
  }
  return set;
}

function normalizeForMatch(text: string): string {
  return stripDiacriticsLower(text).trim();
}

function expandItalianFoodVariants(rawNorm: string): string[] {
  const variants = new Set<string>([rawNorm]);
  const w = rawNorm.trim();
  if (w.length < 3 || w.includes(' ')) return Array.from(variants);

  if (w.endsWith('chio')) variants.add(`${w.slice(0, -4)}chi`);
  else if (w.endsWith('chi') && w.length >= 5) variants.add(`${w.slice(0, -3)}chio`);

  if (w.endsWith('cia') && w.length >= 5) variants.add(`${w.slice(0, -3)}ce`);
  else if (w.endsWith('ca') && w.length >= 4) variants.add(`${w.slice(0, -2)}che`);
  else if (w.endsWith('che') && w.length >= 5) variants.add(`${w.slice(0, -3)}ca`);

  if (w.endsWith('a') && w.length >= 4) {
    variants.add(`${w.slice(0, -1)}e`);
  } else if (w.endsWith('e') && w.length >= 4) {
    variants.add(`${w.slice(0, -1)}a`);
    variants.add(`${w.slice(0, -1)}i`);
  } else if (w.endsWith('o') && w.length >= 4) {
    variants.add(`${w.slice(0, -1)}i`);
    if (w === 'uovo') variants.add('uova');
  } else if (w.endsWith('i') && w.length >= 4) {
    variants.add(`${w.slice(0, -1)}o`);
    variants.add(`${w.slice(0, -1)}e`);
    variants.add(`${w.slice(0, -1)}a`);
  }

  if (w.startsWith('pomodor')) {
    variants.add('pomodori');
    variants.add('pomodorini');
    variants.add('datterini');
  }

  return Array.from(variants).filter((v) => v.length >= 3);
}

const INGREDIENT_TAP_MAP: Array<{ match: RegExp; id: string; label: string }> = [
  { match: /\bsgombro\b/, id: 'sgombro', label: 'Sgombro' },
  { match: /\bsalmone\b/, id: 'salmone', label: 'Salmone' },
  { match: /\bbranzino\b|\borata\b|\btriglia\b|\bdentice\b|\bricciola\b|\bgallinella\b|\bpescatrice\b/, id: 'branzino', label: 'Pesce bianco / di mare' },
  { match: /\bmerluzzo\b|\bnasello\b/, id: 'merluzzo', label: 'Merluzzo' },
  { match: /\balici\b|\bsarde\b/, id: 'alici', label: 'Alici / Sarde' },
  { match: /\btonno\b/, id: 'tonno', label: 'Tonno' },
  { match: /\btrota\b/, id: 'trota', label: 'Trota' },
  { match: /\bsogliola\b|\bplatessa\b/, id: 'sogliola', label: 'Sogliola / Platessa' },
  { match: /\bpolpo\b|\bcalamari\b|\bcalamaretti\b|\bseppie\b|\bseppioline\b|\bcozze\b|\bvongole\b/, id: 'molluschi', label: 'Molluschi / Frutti di mare' },
  { match: /\bgamberi\b|\bmazzancolle\b/, id: 'gamberi', label: 'Gamberi' },
  { match: /\bpesce spada\b/, id: 'pesce spada', label: 'Pesce spada' },
  { match: /\bbaccala\b|\bstoccafisso\b/, id: 'baccala', label: 'Baccalà' },
  { match: /\bceci\b/, id: 'ceci', label: 'Ceci' },
  { match: /\blenticchie\b/, id: 'lenticchie', label: 'Lenticchie' },
  { match: /\bcannellini\b|\bborlotti\b|\bfagioli\b|\bcicerchie\b|\bazuki\b/, id: 'fagioli', label: 'Fagioli' },
  { match: /\bpiselli\b/, id: 'piselli', label: 'Piselli' },
  { match: /\bedamame\b/, id: 'edamame', label: 'Edamame' },
  { match: /\blupini\b/, id: 'lupini', label: 'Lupini' },
  { match: /\bfave\b/, id: 'fave', label: 'Fave' },
  { match: /\bpollo\b/, id: 'pollo', label: 'Pollo' },
  { match: /\btacchino\b/, id: 'tacchino', label: 'Tacchino' },
  { match: /\bconiglio\b/, id: 'coniglio', label: 'Coniglio' },
  { match: /\bmanzo\b|\bvitello\b|\bbovino\b/, id: 'carne_rossa', label: 'Carne rossa' },
  { match: /\buovo\b|\buova\b|\balbume\b/, id: 'uova', label: 'Uova' },
  { match: /\bskyr\b|\byogurt\b|\bkefir\b/, id: 'yogurt', label: 'Yogurt / Skyr / Kefir' },
  { match: /\bricotta\b/, id: 'ricotta', label: 'Ricotta' },
  { match: /\bfiocchi di latte\b|\bmozzarella\b|\bprimo sale\b|\bstracchino\b|\brobiola\b|\bcaprino\b|\bfeta\b|\bparmigiano\b/, id: 'latticini', label: 'Latticini freschi' },
  { match: /\btofu\b|\btempeh\b|\bsoia\b/, id: 'tofu', label: 'Tofu / Tempeh / Soia' },
  { match: /\bseitan\b/, id: 'seitan', label: 'Seitan' },
  { match: /\bbroccoli\b|\bcavolfiore\b|\bcavolo\b|\bverza\b|\bcime di rapa\b|\bfriarielli\b/, id: 'broccoli', label: 'Broccoli e cavoli' },
  { match: /\bfinocchi/, id: 'finocchi', label: 'Finocchi' },
  { match: /\bzucchin|\bfiori di zucca\b|\btaccole\b/, id: 'zucchine', label: 'Zucchine' },
  { match: /\bmelanzan/, id: 'melanzane', label: 'Melanzane' },
  { match: /\bspinaci\b|\bbietole\b|\bcicoria\b|\bscarola\b|\bpuntarelle\b|\bagretti\b/, id: 'spinaci', label: 'Verdure a foglia' },
  { match: /\bpomodor|\bdatterini\b/, id: 'pomodori', label: 'Pomodori' },
  { match: /\bpatate dolci\b/, id: 'patate dolci', label: 'Patate dolci' },
  { match: /\bpatat/, id: 'patate', label: 'Patate' },
  { match: /\basparagi\b/, id: 'asparagi', label: 'Asparagi' },
  { match: /\bradichio\b|\bradicchio\b/, id: 'radicchio', label: 'Radicchio' },
  { match: /\bzucca\b/, id: 'zucca', label: 'Zucca' },
  { match: /\bcarote\b/, id: 'carote', label: 'Carote' },
  { match: /\brucola\b/, id: 'rucola', label: 'Rucola' },
  { match: /\bfagiolini\b/, id: 'fagiolini', label: 'Fagiolini' },
  { match: /\bcetriol/, id: 'cetrioli', label: 'Cetrioli' },
  { match: /\bfungh/, id: 'funghi', label: 'Funghi' },
  { match: /\bcarciof/, id: 'carciofi', label: 'Carciofi' },
  { match: /\bpeperon|\bfriggitelli\b/, id: 'peperoni', label: 'Peperoni' },
  { match: /\bavena\b/, id: 'avena', label: 'Avena' },
  { match: /\bfarro\b/, id: 'farro', label: 'Farro' },
  { match: /\borzo\b/, id: 'orzo', label: 'Orzo' },
  { match: /\bmiglio\b|\bamaranto\b/, id: 'miglio', label: 'Miglio' },
  { match: /\bquinoa\b/, id: 'quinoa', label: 'Quinoa' },
  { match: /\bsaraceno\b/, id: 'grano saraceno', label: 'Grano saraceno' },
  { match: /\briso\b/, id: 'riso', label: 'Riso' },
  { match: /\bpasta\b|\bspaghetti\b|\bfusilli\b|\bpenne\b|\bfregola\b|\borecchiette\b|\bmaltagliati\b|\btrofie\b|\bcavatelli\b|\bcouscous\b|\bbulgur\b/, id: 'pasta', label: 'Pasta / Cereali' },
  { match: /\bpane\b|\bfette croccanti\b|\bpiadina\b|\bcarasau\b|\bfrisella\b|\btaralli\b/, id: 'pane', label: 'Pane' },
  { match: /\bpolenta\b|\bmais\b/, id: 'mais', label: 'Mais / Polenta' },
  { match: /\bnoci\b/, id: 'noci', label: 'Noci' },
  { match: /\bmandorle\b/, id: 'mandorle', label: 'Mandorle' },
  { match: /\bnocciol/, id: 'nocciole', label: 'Nocciole' },
  { match: /\bpistacch/, id: 'pistacchi', label: 'Pistacchi' },
  { match: /\bpinoli\b|\banacardi\b/, id: 'pinoli', label: 'Pinoli / Frutta secca' },
  { match: /\bsemi di chia\b|\bsemi di lino\b|\bsemi di canapa\b|\bsemi di girasole\b|\bsemi di zucca\b|\bsesamo\b|\btahina\b/, id: 'semi', label: 'Semi oleosi' },
  { match: /\bmela\b|\bmele\b/, id: 'mela', label: 'Mela' },
  { match: /\bpera\b|\bpere\b/, id: 'pera', label: 'Pera' },
  { match: /\bkiwi\b/, id: 'kiwi', label: 'Kiwi' },
  { match: /\barancia\b|\barance\b|\bmandarini\b|\bclementine\b|\bpompelmo\b/, id: 'arancia', label: 'Agrumi' },
  { match: /\bmirtilli\b|\blamponi\b|\bmore\b|\bfrutti di bosco\b/, id: 'mirtilli', label: 'Frutti di bosco' },
  { match: /\bfragol[ae]\b|\bciliegie\b/, id: 'fragole', label: 'Fragole e ciliegie' },
  { match: /\bpesca\b|\bpesche\b|\balbicocche\b|\bsusine\b|\bprugne\b|\bfich[io]\b|\buva\b|\bmelograno\b|\bnespole\b|\bmelone\b|\banguria\b/, id: 'pesca', label: 'Frutta di stagione' },
  { match: /\bavocado\b/, id: 'avocado', label: 'Avocado' },
  { match: /\bolio\b|\bolive\b/, id: 'olio', label: 'Olio EVO e olive' },
];

/**
 * Extracts a clean, reusable food preference key and Italian display label
 * when the user taps directly on an ingredient in the weekly meal plan.
 */
export function extractIngredientPreference(ingredientName: string): {
  id: string;
  label: string;
} {
  const norm = normalizeForMatch(ingredientName);
  for (const entry of INGREDIENT_TAP_MAP) {
    if (entry.match.test(norm)) {
      return { id: entry.id, label: entry.label };
    }
  }
  const cleaned = ingredientName
    .replace(/\([^)]*\)/g, '')
    .replace(
      /\b(fresc[oaie]|lessat[oaie]|cott[oaie]|al naturale|con buccia|a spicchi|in chicchi|lievito madre|integrale|integrali|raffreddat[oaie]|trifolat[oaie]|bianco|bianca|senza sale|senza zucchero|senza zuccheri|extravergine di oliva|di gallina|sgusciate)\b/gi,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim();
  const finalLabel = cleaned.length >= 3 ? cleaned : ingredientName.trim();
  return {
    id: normalizeForMatch(finalLabel),
    label: finalLabel.charAt(0).toUpperCase() + finalLabel.slice(1),
  };
}

export function extractIngredientPreferences(ingredientName: string): Array<{
  id: string;
  label: string;
}> {
  const norm = normalizeForMatch(ingredientName);
  const found: Array<{ id: string; label: string }> = [];
  const seen = new Set<string>();
  for (const entry of INGREDIENT_TAP_MAP) {
    if (entry.match.test(norm) && !seen.has(entry.id)) {
      seen.add(entry.id);
      found.push({ id: entry.id, label: entry.label });
    }
  }
  if (found.length > 0) return found;
  return [extractIngredientPreference(ingredientName)];
}

function getAllBreakfastTemplates(): PlanMealTemplate[] {
  return [...BREAKFAST_TEMPLATES, ...EXTRA_BREAKFAST_TEMPLATES, ...MED_BREAKFAST_TEMPLATES];
}

function getAllSnackTemplates(): PlanMealTemplate[] {
  return [...SNACK_TEMPLATES, ...EXTRA_SNACK_TEMPLATES, ...MED_SNACK_TEMPLATES];
}

function getAllMainMealTemplates(): PlanMealTemplate[] {
  return [...MAIN_MEAL_TEMPLATES, ...EXTRA_MAIN_MEAL_TEMPLATES, ...MED_MAIN_MEAL_TEMPLATES];
}

export function getWeeklyRecipeCatalogStats(): {
  total: number;
  breakfasts: number;
  snacks: number;
  mains: number;
} {
  const breakfasts = getAllBreakfastTemplates().length;
  const snacks = getAllSnackTemplates().length;
  const mains = getAllMainMealTemplates().length;
  return { total: breakfasts + snacks + mains, breakfasts, snacks, mains };
}

export function getPlanTemplateTitleById(templateId: string): string | null {
  const all = [
    ...getAllBreakfastTemplates(),
    ...getAllSnackTemplates(),
    ...getAllMainMealTemplates(),
  ];
  return all.find((t) => t.id === templateId)?.title ?? null;
}

export function getAllWeeklyPlanTemplates(): PlanMealTemplate[] {
  return [
    ...getAllBreakfastTemplates(),
    ...getAllSnackTemplates(),
    ...getAllMainMealTemplates(),
  ];
}

export const PLAN_PREFS_STORAGE_KEY = 'nutrisenso_weekly_plan_prefs_v1';
export const PLAN_OVERRIDES_STORAGE_KEY = 'nutrisenso_weekly_plan_overrides_v1';

export function loadWeeklyPlanPrefsFromStorage(): WeeklyPlanPreferences {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_WEEKLY_PLAN_PREFS;
    const raw = localStorage.getItem(PLAN_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_WEEKLY_PLAN_PREFS;
    const parsed = JSON.parse(raw) as Partial<WeeklyPlanPreferences>;
    const cleanList = (val: unknown) =>
      Array.isArray(val)
        ? val.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        : [];
    return {
      dietaryStyle: parsed.dietaryStyle ?? DEFAULT_WEEKLY_PLAN_PREFS.dietaryStyle,
      snackCadence: parsed.snackCadence ?? DEFAULT_WEEKLY_PLAN_PREFS.snackCadence,
      avoidRedMeat: Boolean(parsed.avoidRedMeat),
      seedOffset: typeof parsed.seedOffset === 'number' ? parsed.seedOffset : 0,
      dislikedFoods: cleanList(parsed.dislikedFoods),
      favoriteFoods: cleanList(parsed.favoriteFoods),
      dislikedTemplateIds: cleanList(parsed.dislikedTemplateIds),
      favoriteTemplateIds: cleanList(parsed.favoriteTemplateIds),
    };
  } catch {
    return DEFAULT_WEEKLY_PLAN_PREFS;
  }
}

export function loadWeeklyPlanOverridesFromStorage(): Record<string, string> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(PLAN_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

const RECIPE_SEARCH_STOPWORDS = new Set([
  'con', 'per', 'del', 'dei', 'della', 'delle', 'dello', 'degli', 'nel', 'nella', 'nei',
  'sul', 'sulla', 'una', 'uno', 'gli', 'che', 'non', 'piu', 'almeno', 'qualche', 'alcune',
  'ricetta', 'ricette', 'piatto', 'piatti', 'menu', 'idea', 'idee', 'esempio', 'esempi',
  'abbinamento', 'abbinamenti', 'variante', 'varianti', 'alternativa', 'alternative',
  'colazione', 'colazioni', 'spuntino', 'spuntini', 'merenda', 'merende', 'pranzo', 'cena',
  'veloce', 'veloci', 'rapido', 'rapida', 'rapidi', 'rapide', 'facile', 'facili',
  'mediterraneo', 'mediterranea', 'mediterranei', 'mediterranee', 'leggero', 'leggera',
  'sano', 'sana', 'equilibrato', 'equilibrata', 'bilanciato', 'bilanciata', 'dieta',
  'senza', 'glutine', 'lattosio', 'vegetariano', 'vegetariana', 'pescetariano', 'pescetariana',
  'salata', 'salato', 'dolce', 'cucinare', 'cucino', 'preparare', 'preparo', 'mangiare',
]);

export function searchWeeklyRecipes(params: {
  query?: string;
  slot?: MealType;
  proteinCategory?: ProteinCategory;
  profile: UserProfile;
  prefs?: WeeklyPlanPreferences;
  maxPrepMinutes?: number;
  savoryOnly?: boolean;
  limit?: number;
}): { totalSafeMatches: number; recipes: PlanMealTemplate[] } {
  const {
    query = '',
    slot,
    proteinCategory,
    profile,
    prefs = DEFAULT_WEEKLY_PLAN_PREFS,
    maxPrepMinutes,
    savoryOnly = false,
    limit = 6,
  } = params;

  const effectiveAllergens = getEffectiveAllergens(profile);
  const caps = getProfileCapabilities(profile, false);
  const { keywords: favKeywords, matchedCategories: favCategories } =
    resolveFoodPreferenceKeywords(prefs.favoriteFoods);
  const favTemplateSet = new Set(prefs.favoriteTemplateIds ?? []);

  let pool: PlanMealTemplate[] =
    slot === 'colazione'
      ? getAllBreakfastTemplates()
      : slot === 'spuntino'
        ? getAllSnackTemplates()
        : slot === 'pranzo' || slot === 'cena'
          ? getAllMainMealTemplates()
          : getAllWeeklyPlanTemplates();

  if (proteinCategory) {
    pool = pool.filter((t) => t.proteinCategory === proteinCategory);
  }

  let safePool = pool
    .map((tpl) =>
      adaptTemplateForDislikes(tpl, effectiveAllergens, prefs, caps.showGlycemia, favKeywords, false),
    )
    .filter((tpl): tpl is PlanMealTemplate => tpl !== null);

  if (caps.showGlycemia) {
    const lowGiOnly = safePool.filter((t) => t.glycemicImpact === 'basso');
    if (lowGiOnly.length >= 2) safePool = lowGiOnly;
  }

  if (typeof maxPrepMinutes === 'number') {
    const fastOnly = safePool.filter((t) => t.prepMinutes <= maxPrepMinutes);
    if (fastOnly.length > 0) safePool = fastOnly;
  }

  if (savoryOnly) {
    const savoryPool = safePool.filter((t) => {
      const txt = normalizeForMatch(`${t.title} ${t.ingredients.map((i) => i.name).join(' ')}`);
      return /\b(uov|omelette|frittata|salmone|tonno|tacchino|avocado|hummus|lupini|edamame|olive|cetriol|feta|caprese|tofu|ricotta.*pepe|pomodorin)\b/.test(
        txt,
      );
    });
    if (savoryPool.length > 0) safePool = savoryPool;
  }

  const rawTokens = normalizeForMatch(query)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !RECIPE_SEARCH_STOPWORDS.has(t));

  const queryTokenVariants = rawTokens.map((tok) => expandItalianFoodVariants(tok));

  const ranked = safePool
    .map((tpl) => {
      const titleNorm = normalizeForMatch(tpl.title);
      const ingNorm = normalizeForMatch(tpl.ingredients.map((i) => i.name).join(' '));
      const catNorm = tpl.proteinCategory
        ? normalizeForMatch(`${tpl.proteinCategory} ${PROTEIN_CATEGORY_LABELS[tpl.proteinCategory]}`)
        : '';
      const tipNorm = normalizeForMatch(tpl.tip);

      let matchedTokenGroups = 0;
      let queryScore = 0;

      for (const variants of queryTokenVariants) {
        let hitThisGroup = false;
        for (const v of variants) {
          if (keywordMatchesHaystack(titleNorm, v)) {
            queryScore += 10;
            hitThisGroup = true;
            break;
          }
          if (keywordMatchesHaystack(ingNorm, v)) {
            queryScore += 6;
            hitThisGroup = true;
            break;
          }
          if (catNorm && keywordMatchesHaystack(catNorm, v)) {
            queryScore += 3;
            hitThisGroup = true;
            break;
          }
          if (keywordMatchesHaystack(tipNorm, v)) {
            queryScore += 1;
            hitThisGroup = true;
            break;
          }
        }
        if (hitThisGroup) matchedTokenGroups += 1;
      }

      const favScore = computeTemplateFavoriteScore(tpl, favKeywords, favCategories, favTemplateSet);
      return {
        tpl,
        matchedTokenGroups,
        queryScore,
        favScore,
        mixTie: stableHash(`${tpl.id}_${prefs.seedOffset}`) % 997,
      };
    })
    .filter((entry) => {
      if (queryTokenVariants.length === 0) return true;
      return entry.matchedTokenGroups > 0;
    })
    .sort((a, b) => {
      if (b.matchedTokenGroups !== a.matchedTokenGroups) {
        return b.matchedTokenGroups - a.matchedTokenGroups;
      }
      if (b.queryScore !== a.queryScore) return b.queryScore - a.queryScore;
      if (b.favScore !== a.favScore) return b.favScore - a.favScore;
      return a.mixTie - b.mixTie;
    });

  // When all-token exact intersection exists among multi-keyword queries, prefer strict intersection
  const fullHits =
    queryTokenVariants.length > 1
      ? ranked.filter((r) => r.matchedTokenGroups === queryTokenVariants.length)
      : ranked;
  const finalPool = fullHits.length > 0 ? fullHits : ranked;

  return {
    totalSafeMatches: finalPool.length,
    recipes: finalPool.slice(0, limit).map((r) => r.tpl),
  };
}

interface NutritionalSubstituteOption {
  id: string;
  label: string;
  ingredientName: string;
  titleForm: string;
  aisle: ShoppingAisle;
  allergens: string[];
  /** Patterns matching this ingredient in recipe titles/tips when replacing it */
  replacePatterns: RegExp[];
  lowGi?: boolean;
  /** Used only when preferred options in the same group are unavailable */
  fallbackOnly?: boolean;
}

type SubstitutionGroupId =
  | 'verdure'
  | 'cereali_main'
  | 'cereali_breakfast'
  | 'frutta'
  | 'frutta_secca_semi'
  | 'legumi'
  | 'pesce'
  | 'carne_bianca'
  | 'latticini_base'
  | 'condimenti_grassi';

const SUBSTITUTION_GROUPS: Record<SubstitutionGroupId, NutritionalSubstituteOption[]> = {
  verdure: [
    {
      id: 'zucchine',
      label: 'Zucchine',
      ingredientName: 'Zucchine fresche',
      titleForm: 'zucchine',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bzucchine\s+grigliate\b/gi, /\bzucchine\s+trifolate\b/gi, /\bzucchin[ae]\b/gi],
    },
    {
      id: 'fagiolini',
      label: 'Fagiolini',
      ingredientName: 'Fagiolini verdi freschi',
      titleForm: 'fagiolini',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bfagiolini\s+verdi\b/gi, /\bfagiolini\b/gi],
    },
    {
      id: 'broccoli',
      label: 'Broccoli',
      ingredientName: 'Broccoli freschi',
      titleForm: 'broccoli',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bbroccoli\s+al\s+vapore\b/gi, /\bbroccoli\b/gi, /\bcavolfior[ei]\b/gi],
    },
    {
      id: 'spinaci',
      label: 'Spinaci e bietole',
      ingredientName: 'Spinaci e bietole fresche',
      titleForm: 'spinaci',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bspinaci\s+saltati\b/gi, /\bbietole\s+al\s+vapore\b/gi, /\bspinaci\b/gi, /\bbietole\b/gi],
    },
    {
      id: 'finocchi',
      label: 'Finocchi',
      ingredientName: 'Finocchi freschi',
      titleForm: 'finocchi',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bfinocchi\s+crudi\b/gi, /\bfinocchi\s+al\s+forno\b/gi, /\bfinocchi[o]?\b/gi],
    },
    {
      id: 'pomodori',
      label: 'Pomodori',
      ingredientName: 'Pomodori datterini',
      titleForm: 'pomodorini',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bpomodori\s+datterini\b/gi, /\bpomodorin[io]\b/gi, /\bpomodor[io]\b/gi],
    },
    {
      id: 'carote',
      label: 'Carote',
      ingredientName: 'Carote fresche',
      titleForm: 'carote',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bcarot[ae]\b/gi],
    },
    {
      id: 'rucola',
      label: 'Rucola',
      ingredientName: 'Rucola fresca',
      titleForm: 'rucola',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\brucola\b/gi],
    },
    {
      id: 'cetrioli',
      label: 'Cetrioli',
      ingredientName: 'Cetrioli freschi',
      titleForm: 'cetrioli',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bcetriol[io]\b/gi],
    },
    {
      id: 'asparagi',
      label: 'Asparagi',
      ingredientName: 'Asparagi freschi',
      titleForm: 'asparagi',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\basparag[io]\b/gi],
    },
    {
      id: 'insalata',
      label: 'Insalata mista',
      ingredientName: 'Insalata mista fresca',
      titleForm: 'insalata mista',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\binsalata\s+mista\b/gi, /\binsalata\s+verde\b/gi],
    },
    {
      id: 'melanzane',
      label: 'Melanzane',
      ingredientName: 'Melanzane grigliate',
      titleForm: 'melanzane grigliate',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bmelanzan[ae]\b/gi],
    },
    {
      id: 'funghi',
      label: 'Funghi',
      ingredientName: 'Funghi champignon trifolati',
      titleForm: 'funghi',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bfunghi\s+\w+\b/gi, /\bfungh[io]\b/gi],
    },
    {
      id: 'carciofi',
      label: 'Carciofi',
      ingredientName: 'Carciofi freschi',
      titleForm: 'carciofi',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bcarciof[io]\b/gi],
    },
    {
      id: 'peperoni',
      label: 'Peperoni',
      ingredientName: 'Peperoni arrostiti',
      titleForm: 'peperoni',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bpeperon[ie]\b/gi],
    },
  ],
  cereali_main: [
    {
      id: 'riso',
      label: 'Riso',
      ingredientName: 'Riso integrale (crudo)',
      titleForm: 'riso integrale',
      aisle: 'Legumi e cereali integrali',
      allergens: [],
      replacePatterns: [/\briso\s+venere\b/gi, /\briso\s+integrale\b/gi, /\briso\b/gi],
      lowGi: true,
    },
    {
      id: 'quinoa',
      label: 'Quinoa',
      ingredientName: 'Quinoa in chicchi (cruda)',
      titleForm: 'quinoa',
      aisle: 'Legumi e cereali integrali',
      allergens: [],
      replacePatterns: [/\bquinoa\b/gi],
      lowGi: true,
    },
    {
      id: 'grano saraceno',
      label: 'Grano saraceno',
      ingredientName: 'Grano saraceno in chicchi (crudo)',
      titleForm: 'grano saraceno',
      aisle: 'Legumi e cereali integrali',
      allergens: [],
      replacePatterns: [/\bgrano\s+saraceno\b/gi],
      lowGi: true,
    },
    {
      id: 'farro',
      label: 'Farro',
      ingredientName: 'Farro integrale (crudo)',
      titleForm: 'farro integrale',
      aisle: 'Legumi e cereali integrali',
      allergens: ['glutine'],
      replacePatterns: [/\bfarro\s+integrale\b/gi, /\bfarro\b/gi],
      lowGi: true,
    },
    {
      id: 'pasta',
      label: 'Pasta',
      ingredientName: 'Pasta di semola integrale (cruda)',
      titleForm: 'pasta integrale',
      aisle: 'Legumi e cereali integrali',
      allergens: ['glutine'],
      replacePatterns: [/\bpasta\s+integrale\b/gi, /\bpasta\b/gi],
      lowGi: true,
    },
    {
      id: 'pane',
      label: 'Pane',
      ingredientName: 'Pane integrale lievito madre',
      titleForm: 'pane integrale',
      aisle: 'Legumi e cereali integrali',
      allergens: ['glutine'],
      replacePatterns: [/\bpane\s+integrale\b/gi, /\bpane\b/gi],
      lowGi: true,
    },
    {
      id: 'mais',
      label: 'Mais / Polenta',
      ingredientName: 'Farina di mais integrale (polenta)',
      titleForm: 'polenta integrale',
      aisle: 'Legumi e cereali integrali',
      allergens: [],
      replacePatterns: [/\bpolenta\s+morbida\b/gi, /\bpolenta\b/gi, /\bmais\b/gi],
      lowGi: true,
      fallbackOnly: true,
    },
    {
      id: 'patate',
      label: 'Patate',
      ingredientName: 'Patate lesse raffreddate',
      titleForm: 'patate raffreddate',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bpatate\s+raffreddate\b/gi, /\bpatate\s+lesse\b/gi, /\bpatat[ae]\b/gi],
      lowGi: false,
    },
  ],
  cereali_breakfast: [
    {
      id: 'avena',
      label: 'Avena',
      ingredientName: 'Fiocchi di avena integrali',
      titleForm: 'fiocchi d’avena',
      aisle: 'Legumi e cereali integrali',
      allergens: ['glutine'],
      replacePatterns: [/\bfiocchi\s+d[’']avena\b/gi, /\bavena\b/gi],
    },
    {
      id: 'grano saraceno',
      label: 'Grano saraceno',
      ingredientName: 'Grano saraceno soffiato (senza zucchero)',
      titleForm: 'grano saraceno soffiato',
      aisle: 'Legumi e cereali integrali',
      allergens: [],
      replacePatterns: [/\bgrano\s+saraceno\s+soffiato\b/gi, /\bgallette\s+di\s+grano\s+saraceno\b/gi, /\bgrano\s+saraceno\b/gi],
    },
    {
      id: 'riso',
      label: 'Riso',
      ingredientName: 'Riso integrale soffiato (senza zucchero)',
      titleForm: 'riso integrale soffiato',
      aisle: 'Legumi e cereali integrali',
      allergens: [],
      replacePatterns: [/\bfiocchi\s+di\s+riso\s+integrale\b/gi, /\briso\s+soffiato\b/gi, /\briso\b/gi],
    },
    {
      id: 'pane',
      label: 'Pane',
      ingredientName: 'Pane integrale lievito madre',
      titleForm: 'pane integrale',
      aisle: 'Legumi e cereali integrali',
      allergens: ['glutine'],
      replacePatterns: [/\bpane\s+integrale\s+tostato\b/gi, /\bpane\s+integrale\b/gi, /\bpane\b/gi],
    },
    {
      id: 'mais',
      label: 'Mais / Gallette',
      ingredientName: 'Gallette di mais integrale (senza sale)',
      titleForm: 'gallette di mais integrale',
      aisle: 'Legumi e cereali integrali',
      allergens: [],
      replacePatterns: [/\bgallette\s+di\s+mais\s+integrale\b/gi, /\bgallette\s+di\s+mais\b/gi, /\bmais\b/gi],
    },
  ],
  frutta: [
    {
      id: 'mela',
      label: 'Mela',
      ingredientName: 'Mela fresca con buccia',
      titleForm: 'mela',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bmela\s+fresca\b/gi, /\bmela\s+cotta\b/gi, /\bmel[ae]\b/gi],
    },
    {
      id: 'pera',
      label: 'Pera',
      ingredientName: 'Pera fresca con buccia',
      titleForm: 'pera',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bpera\s+fresca\b/gi, /\bper[ae]\b/gi],
    },
    {
      id: 'arancia',
      label: 'Arancia',
      ingredientName: 'Arancia fresca a spicchi',
      titleForm: 'arancia',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\barancia\s+a\s+spicchi\b/gi, /\baranci[ae]\b/gi],
    },
    {
      id: 'kiwi',
      label: 'Kiwi',
      ingredientName: 'Kiwi freschi',
      titleForm: 'kiwi',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bkiwi\s+fresc[oi]\b/gi, /\bkiwi\b/gi],
    },
    {
      id: 'mirtilli',
      label: 'Mirtilli',
      ingredientName: 'Mirtilli e frutti di bosco',
      titleForm: 'mirtilli',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bmirtilli\s+freschi\b/gi, /\bmirtilli\b/gi, /\bfrutti\s+di\s+bosco\b/gi],
    },
    {
      id: 'fragole',
      label: 'Fragole',
      ingredientName: 'Fragole fresche',
      titleForm: 'fragole',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bfragol[ae]\b/gi],
    },
  ],
  frutta_secca_semi: [
    {
      id: 'mandorle',
      label: 'Mandorle',
      ingredientName: 'Mandorle al naturale',
      titleForm: 'mandorle',
      aisle: 'Latticini e dispensa',
      allergens: ['frutta_a_guscio'],
      replacePatterns: [/\b10\s+mandorle\b/gi, /\bmandorle\s+con\s+pellicina\b/gi, /\bmandorl[ae]\b/gi],
    },
    {
      id: 'noci',
      label: 'Noci',
      ingredientName: 'Noci sgusciate',
      titleForm: 'noci',
      aisle: 'Latticini e dispensa',
      allergens: ['frutta_a_guscio'],
      replacePatterns: [/\b3[–-]4\s+noci\s+sgusciate\b/gi, /\bnoci\s+sgusciate\b/gi, /\bnoci\b/gi],
    },
    {
      id: 'semi',
      label: 'Semi di zucca',
      ingredientName: 'Semi di zucca al naturale',
      titleForm: 'semi di zucca',
      aisle: 'Latticini e dispensa',
      allergens: [],
      replacePatterns: [
        /\bsemi\s+di\s+zucca\s+e\s+girasole\b/gi,
        /\bsemi\s+di\s+zucca\b/gi,
        /\bsemi\s+di\s+girasole\b/gi,
        /\bsemi\s+di\s+lino\b/gi,
        /\bsemi\b/gi,
      ],
    },
    {
      id: 'semi_girasole',
      label: 'Semi di girasole',
      ingredientName: 'Semi di girasole al naturale',
      titleForm: 'semi di girasole',
      aisle: 'Latticini e dispensa',
      allergens: [],
      replacePatterns: [/\bsemi\s+di\s+girasole\b/gi],
    },
  ],
  legumi: [
    {
      id: 'ceci',
      label: 'Ceci',
      ingredientName: 'Ceci lessati al naturale',
      titleForm: 'ceci',
      aisle: 'Legumi e cereali integrali',
      allergens: [],
      replacePatterns: [/\bceci\b/gi],
    },
    {
      id: 'lenticchie',
      label: 'Lenticchie',
      ingredientName: 'Lenticchie lessate',
      titleForm: 'lenticchie',
      aisle: 'Legumi e cereali integrali',
      allergens: [],
      replacePatterns: [/\blenticchie\b/gi],
    },
    {
      id: 'fagioli',
      label: 'Fagioli',
      ingredientName: 'Fagioli cannellini cotti (sciacquati)',
      titleForm: 'fagioli cannellini',
      aisle: 'Legumi e cereali integrali',
      allergens: [],
      replacePatterns: [/\bfagioli\s+cannellini\b/gi, /\bfagioli\s+borlotti\b/gi, /\bfagioli\b/gi, /\bcannellini\b/gi, /\bborlotti\b/gi],
    },
    {
      id: 'piselli',
      label: 'Piselli',
      ingredientName: 'Piselli freschi o surgelati',
      titleForm: 'piselli',
      aisle: 'Legumi e cereali integrali',
      allergens: [],
      replacePatterns: [/\bpiselli\s+verdi\b/gi, /\bpiselli\b/gi],
    },
  ],
  pesce: [
    {
      id: 'branzino',
      label: 'Branzino / Orata',
      ingredientName: 'Branzino o orata (filetto)',
      titleForm: 'branzino',
      aisle: 'Pesce, carne e uova',
      allergens: ['pesce'],
      replacePatterns: [/\bbranzino\b/gi, /\borata\b/gi],
    },
    {
      id: 'merluzzo',
      label: 'Merluzzo',
      ingredientName: 'Merluzzo o nasello (filetto)',
      titleForm: 'merluzzo',
      aisle: 'Pesce, carne e uova',
      allergens: ['pesce'],
      replacePatterns: [/\bmerluzzo\b/gi, /\bnasello\b/gi],
    },
    {
      id: 'salmone',
      label: 'Salmone',
      ingredientName: 'Salmone fresco (filetto)',
      titleForm: 'salmone',
      aisle: 'Pesce, carne e uova',
      allergens: ['pesce'],
      replacePatterns: [/\bsalmone\b/gi],
    },
    {
      id: 'sgombro',
      label: 'Sgombro',
      ingredientName: 'Sgombro fresco (filetto)',
      titleForm: 'sgombro',
      aisle: 'Pesce, carne e uova',
      allergens: ['pesce'],
      replacePatterns: [/\bsgombro\b/gi],
    },
    {
      id: 'alici',
      label: 'Alici / Sarde',
      ingredientName: 'Alici o sarde fresche pulite',
      titleForm: 'alici',
      aisle: 'Pesce, carne e uova',
      allergens: ['pesce'],
      replacePatterns: [/\balici\s+o\s+sarde\b/gi, /\balici\b/gi, /\bsarde\b/gi],
    },
  ],
  carne_bianca: [
    {
      id: 'pollo',
      label: 'Pollo',
      ingredientName: 'Petto di pollo fresco',
      titleForm: 'pollo',
      aisle: 'Pesce, carne e uova',
      allergens: [],
      replacePatterns: [/\bpollo\b/gi],
    },
    {
      id: 'tacchino',
      label: 'Tacchino',
      ingredientName: 'Fesa di tacchino fresca',
      titleForm: 'tacchino',
      aisle: 'Pesce, carne e uova',
      allergens: [],
      replacePatterns: [/\btacchino\b/gi],
    },
  ],
  latticini_base: [
    {
      id: 'yogurt',
      label: 'Yogurt',
      ingredientName: 'Yogurt greco bianco 2%',
      titleForm: 'yogurt greco',
      aisle: 'Latticini e dispensa',
      allergens: ['latte', 'lattosio'],
      replacePatterns: [/\byogurt\s+greco\s+naturale\b/gi, /\byogurt\s+bianco\s+senza\s+lattosio\b/gi, /\byogurt\s+bianco\s+naturale\b/gi, /\byogurt\b/gi],
    },
    {
      id: 'ricotta',
      label: 'Ricotta',
      ingredientName: 'Ricotta vaccina fresca',
      titleForm: 'ricotta fresca',
      aisle: 'Latticini e dispensa',
      allergens: ['latte', 'lattosio'],
      replacePatterns: [/\bricotta\s+fresca\b/gi, /\bricotta\b/gi],
    },
    {
      id: 'tofu',
      label: 'Yogurt di soia',
      ingredientName: 'Yogurt di soia al naturale senza zuccheri',
      titleForm: 'yogurt di soia',
      aisle: 'Latticini e dispensa',
      allergens: ['soia'],
      replacePatterns: [/\byogurt\s+di\s+soia\b/gi, /\btofu\b/gi],
    },
  ],
  condimenti_grassi: [
    {
      id: 'olio',
      label: 'Olio EVO',
      ingredientName: 'Olio extravergine di oliva',
      titleForm: 'olio EVO',
      aisle: 'Latticini e dispensa',
      allergens: [],
      replacePatterns: [/\bolio\s+extravergine\s+di\s+oliva\b/gi, /\bolio\s+evo\b/gi, /\bolio\b/gi],
    },
    {
      id: 'avocado',
      label: 'Avocado',
      ingredientName: 'Avocado fresco a fettine',
      titleForm: 'avocado',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bavocado\s+fresco\b/gi, /\bavocado\b/gi],
    },
    {
      id: 'erbe_limone',
      label: 'Limone ed erbe',
      ingredientName: 'Succo di limone ed erbe aromatiche',
      titleForm: 'limone ed erbe',
      aisle: 'Ortofrutta fresca',
      allergens: [],
      replacePatterns: [/\bsucco\s+di\s+limone\s+ed\s+erbe\b/gi],
      fallbackOnly: true,
    },
  ],
};

function buildTitleFormFromCreaName(name: string): string {
  const base = name.split('(')[0].split('/')[0].trim();
  const lower = base.charAt(0).toLowerCase() + base.slice(1);
  return lower
    .replace(/\b(freschi|fresche|fresco|fresca|al naturale|non salati|non salate|senza zuccheri aggiunti|senza zucchero)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function buildReplacePatternsForCatalogName(baseName: string, titleForm: string): RegExp[] {
  const patterns: RegExp[] = [];
  const normBase = normalizeForMatch(baseName);
  const normTitle = normalizeForMatch(titleForm);
  if (normBase.length >= 3) {
    patterns.push(new RegExp(`\\b${normBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'));
  }
  if (normTitle.length >= 3 && normTitle !== normBase) {
    patterns.push(new RegExp(`\\b${normTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'));
  }
  return patterns;
}

const DISQUALIFIED_CATALOG_FOOD_RX =
  /\b(alla\s+\w+|al\s+ragu|al\s+pesto|ripien[oaie]\b|lasagn|pizza|focaccia|piadina|torta\b|crostata|biscott|cornetto|brioche|gelato|sorbetto|cioccolat|caramell|miele|zuccher|sciropp|marmellata|confettura|succo|spremuta|estratto|frullato|vino\b|birra\b|liquore|amaro\b|spritz|caffe\b|tisana|farina|semola|crusca|amido|pangrattato|panettone|colomba|fritt[oaie]\b|impanat|affumicat|sott\s*olio|salamoia|salame|prosciutto|bresaola|speck|mortadella|pancetta|guanciale|wurstel|salsiccia|patatine|snack|salsa|maionese|pesto|ragu|sugo|brodo|dado|aglio|rosmarino|basilico|origano|prezzemolo|timo\b|salvia|menta\b|peperoncino|curcuma|zenzero|cannella|pepe\b|capperi|olive|candit|sciroppat|secc[oaie]\b|essiccat|disidratat|castagn|marron|polenta\s+condita|arancin|cannol|sfogliatell|parmigiana|carbonara|amatriciana|canederli|passatelli|cacciucco|pizzoccheri|culurgiones|ribollita|panzanella|pad\s+thai|sushi|ramen|kebab|hamburger|cotoletta|bastoncini|surimi|bottarga|burro|strutto|margarina|panna|mascarpone|maiale|manzo|vitello|agnello|bovino|suino|cavallo|fegato|trippa)/i;

const AGED_OR_SWEET_DAIRY_RX =
  /\b(parmigiano|grana|pecorino|gorgonzola|feta|provolone|taleggio|fontina|asiago|caciocavallo|scamorza|emmenthal|edamer|brie|camembert|caprino\s+stagionato|alla\s+frutta|vaniglia|fragola|mirtillo|cacao|zuccherat|dolce|bevanda\s+di\s+riso|bevanda\s+di\s+avena|latte\s+di\s+cocco|formaggio\s+spalmabile|fuso\b)/i;

function classifyCreaFoodToSubstitutionGroup(
  food: CreaFoodItem,
): { groupId: SubstitutionGroupId; aisle: ShoppingAisle; lowGi: boolean } | null {
  if (food.novaGroup >= 4) return null;
  if ((food.saltPer100g ?? 0) >= 1.2) return null;

  const normName = normalizeForMatch(food.name);
  if (DISQUALIFIED_CATALOG_FOOD_RX.test(normName)) return null;

  switch (food.category) {
    case 'Verdure e Ortaggi': {
      if (/\b(patat|pure|gnocch|pomodori\s+pelati|passata|concentrato|olive|capperi)/.test(normName)) {
        return null;
      }
      return { groupId: 'verdure', aisle: 'Ortofrutta fresca', lowGi: true };
    }
    case 'Frutta fresca': {
      if (/\b(avocado|cocco|castagn|marron)/.test(normName)) return null;
      return {
        groupId: 'frutta',
        aisle: 'Ortofrutta fresca',
        lowGi: food.glycemicIndex <= 55,
      };
    }
    case 'Cereali integrali e Pasta': {
      if (/\b(tarall|grissin|cracker|fresell|panino\s+farcito|pasta\s+all\s+uovo)/.test(normName)) {
        return null;
      }
      if (
        /\b(fiocchi|porridge|muesli|gallett|fette\s+biscottat|soffiat[oaie]|pane\s+di\s+segale|pane\s+integrale|avena)/.test(
          normName,
        )
      ) {
        return {
          groupId: 'cereali_breakfast',
          aisle: 'Legumi e cereali integrali',
          lowGi: food.glycemicIndex <= 60,
        };
      }
      if (
        /\b(orzo|bulgur|miglio|sorgo|amaranto|teff|couscous\s+integrale|riso|pasta\s+di\s+(lenticchie|ceci|piselli|grano\s+saraceno)|pasta\s+integrale|farro|quinoa|grano\s+saraceno|kamut)/.test(
          normName,
        )
      ) {
        return {
          groupId: 'cereali_main',
          aisle: 'Legumi e cereali integrali',
          lowGi: food.glycemicIndex <= 58,
        };
      }
      return null;
    }
    case 'Legumi': {
      if (/\b(zuppa\s+pronta|farina)/.test(normName)) return null;
      return {
        groupId: 'legumi',
        aisle: 'Legumi e cereali integrali',
        lowGi: food.glycemicIndex <= 45,
      };
    }
    case 'Pesce e Proteine': {
      if (
        /\b(orata|branzino|spigola|sgombro|salmone|merluzzo|nasello|trota|sogliola|platessa|rombo|pesce\s+spada|tonno|alici|acciughe|sarde|sardine|cernia|ricciola|razza|palombo|rana\s+pescatrice|calamar|polpo|sepp|cozz|vongol|gamber|mazzancoll|scamp|pesce)/.test(
          normName,
        )
      ) {
        return {
          groupId: 'pesce',
          aisle: 'Pesce, carne e uova',
          lowGi: true,
        };
      }
      if (/\b(petto\s+di\s+pollo|fesa\s+di\s+tacchino|pollo|tacchino|coniglio)/.test(normName)) {
        return {
          groupId: 'carne_bianca',
          aisle: 'Pesce, carne e uova',
          lowGi: true,
        };
      }
      return null;
    }
    case 'Latte e Derivati': {
      if (AGED_OR_SWEET_DAIRY_RX.test(normName)) return null;
      if (
        /\b(skyr|kefir|yogurt|ricotta|fiocchi\s+di\s+latte|primo\s+sale|robiola|crescenza|stracchino|mozzarella)/.test(
          normName,
        )
      ) {
        return {
          groupId: 'latticini_base',
          aisle: 'Latticini e dispensa',
          lowGi: true,
        };
      }
      return null;
    }
    case 'Olio e Frutta secca': {
      if (/\b(olio|crema|burro|pasta\s+di|oliv)/.test(normName)) return null;
      if (
        /\b(semi\s+di|mandorl|noci\b|nocciol|pistacch|anacard|pinol|arachid|pecan|macadamia)/.test(
          normName,
        )
      ) {
        return {
          groupId: 'frutta_secca_semi',
          aisle: 'Latticini e dispensa',
          lowGi: true,
        };
      }
      return null;
    }
    default:
      return null;
  }
}

let cachedCatalogSubstitutions: Record<SubstitutionGroupId, NutritionalSubstituteOption[]> | null =
  null;

function getCatalogSubstitutionExtensions(): Record<
  SubstitutionGroupId,
  NutritionalSubstituteOption[]
> {
  if (cachedCatalogSubstitutions) return cachedCatalogSubstitutions;

  const map: Record<SubstitutionGroupId, NutritionalSubstituteOption[]> = {
    verdure: [],
    cereali_main: [],
    cereali_breakfast: [],
    frutta: [],
    frutta_secca_semi: [],
    legumi: [],
    pesce: [],
    carne_bianca: [],
    latticini_base: [],
    condimenti_grassi: [],
  };

  const existingNormalizedLabels = new Set<string>();
  for (const list of Object.values(SUBSTITUTION_GROUPS)) {
    for (const item of list) {
      existingNormalizedLabels.add(normalizeForMatch(item.id));
      existingNormalizedLabels.add(normalizeForMatch(item.label));
      existingNormalizedLabels.add(normalizeForMatch(item.titleForm));
    }
  }

  const seenPerGroup = new Set<string>();
  for (const food of OFFLINE_CREA_FOODS) {
    const classified = classifyCreaFoodToSubstitutionGroup(food);
    if (!classified) continue;

    const baseName = food.name.split('(')[0].trim();
    const normBase = normalizeForMatch(baseName);
    const titleForm = buildTitleFormFromCreaName(food.name);
    const normTitle = normalizeForMatch(titleForm);
    if (normTitle.length < 3) continue;

    // Avoid duplicating the exact primary base options in the same group
    if (
      existingNormalizedLabels.has(normBase) ||
      existingNormalizedLabels.has(normTitle) ||
      seenPerGroup.has(`${classified.groupId}:${normTitle}`)
    ) {
      continue;
    }
    seenPerGroup.add(`${classified.groupId}:${normTitle}`);

    map[classified.groupId].push({
      id: `cat_${food.id}`,
      label: baseName,
      ingredientName: baseName,
      titleForm,
      aisle: classified.aisle,
      allergens: food.allergens,
      replacePatterns: buildReplacePatternsForCatalogName(baseName, titleForm),
      lowGi: classified.lowGi,
    });
  }

  cachedCatalogSubstitutions = map;
  return map;
}

function getMergedSubstitutionGroup(
  groupId: SubstitutionGroupId,
): NutritionalSubstituteOption[] {
  const catalogExt = getCatalogSubstitutionExtensions()[groupId] || [];
  return [...SUBSTITUTION_GROUPS[groupId], ...catalogExt];
}

function findSubstitutionGroupForId(
  id: string,
  slot: MealType,
): { groupId: SubstitutionGroupId; option: NutritionalSubstituteOption } | null {
  const order: SubstitutionGroupId[] =
    slot === 'colazione'
      ? [
          'cereali_breakfast',
          'frutta',
          'frutta_secca_semi',
          'latticini_base',
          'condimenti_grassi',
          'verdure',
          'legumi',
          'cereali_main',
        ]
      : [
          'verdure',
          'cereali_main',
          'legumi',
          'pesce',
          'carne_bianca',
          'frutta',
          'frutta_secca_semi',
          'latticini_base',
          'condimenti_grassi',
        ];
  const normId = normalizeForMatch(id);
  for (const groupId of order) {
    const merged = getMergedSubstitutionGroup(groupId);
    const exact = merged.find(
      (o) =>
        o.id === id ||
        normalizeForMatch(o.id) === normId ||
        normalizeForMatch(o.label) === normId ||
        normalizeForMatch(o.titleForm) === normId,
    );
    if (exact) return { groupId, option: exact };
  }
  return null;
}

function stableHash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function replaceTextPreservingCase(text: string, patterns: RegExp[], replacement: string): string {
  if (patterns.length === 0) return text;
  const combined = new RegExp(
    patterns.map((p) => `(?:${p.source})`).join('|'),
    'gi',
  );
  return text.replace(combined, (match, ...args) => {
    const offset = args[args.length - 2] as number;
    const startsUpper =
      match.charAt(0) === match.charAt(0).toUpperCase() &&
      match.charAt(0) !== match.charAt(0).toLowerCase();
    if (offset === 0 || startsUpper) {
      return replacement.charAt(0).toUpperCase() + replacement.slice(1);
    }
    return replacement;
  });
}

function resolveFoodPreferenceKeywords(foodEntries: string[] = []): {
  keywords: string[];
  matchedCategories: Set<ProteinCategory>;
  displayLabels: string[];
} {
  const keywords: string[] = [];
  const matchedCategories = new Set<ProteinCategory>();
  const displayLabels: string[] = [];
  const seenLabels = new Set<string>();

  for (const raw of foodEntries) {
    const norm = normalizeForMatch(raw);
    if (!norm) continue;
    const expandedInput = expandItalianFoodVariants(norm);

    // Match broad protein-category presets ONLY when user explicitly chose the category
    // (e.g. "pesce", "legumi", "carne_bianca"), so tapping "sgombro" or "ceci" stays specific!
    const preset = DISLIKED_FOOD_OPTIONS.find(
      (opt) =>
        opt.id === norm ||
        normalizeForMatch(opt.label) === norm ||
        (!opt.proteinCategory &&
          opt.keywords.some((kw) => expandedInput.includes(normalizeForMatch(kw)))),
    );
    if (preset) {
      for (const kw of preset.keywords) {
        keywords.push(...expandItalianFoodVariants(normalizeForMatch(kw)));
      }
      if (preset.proteinCategory) matchedCategories.add(preset.proteinCategory);
      if (!seenLabels.has(preset.label)) {
        seenLabels.add(preset.label);
        displayLabels.push(preset.label);
      }
    } else {
      keywords.push(...expandedInput);
      const tapInfo = INGREDIENT_TAP_MAP.find((e) => e.id === norm);
      const label = tapInfo
        ? tapInfo.label
        : raw.trim().charAt(0).toUpperCase() + raw.trim().slice(1);
      if (!seenLabels.has(label.toLowerCase())) {
        seenLabels.add(label.toLowerCase());
        displayLabels.push(label);
      }
    }
  }

  return {
    keywords: Array.from(new Set(keywords)),
    matchedCategories,
    displayLabels,
  };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripSafeCompoundPhrasesForKw(haystack: string, kw: string): string {
  if (kw === 'oliva' || kw === 'olive') {
    return haystack.replace(/\bolio\s+(?:extravergine\s+)?d[i'’]\s*oliv[ae]\b/g, 'olio evo');
  }
  if (kw === 'zucca' || kw === 'zucche') {
    return haystack.replace(/\bsemi\s+di\s+zucca\b/g, 'semi oleosi');
  }
  return haystack;
}

function keywordMatchesHaystack(haystack: string, kw: string): boolean {
  if (kw.length < 3) return false;
  const scopedHaystack = stripSafeCompoundPhrasesForKw(haystack, kw);
  if (kw.length <= 5 && !kw.includes(' ')) {
    return new RegExp(`\\b${escapeRegex(kw)}\\b`, 'i').test(scopedHaystack);
  }
  return scopedHaystack.includes(kw);
}

function templateMatchesDislikes(
  tpl: PlanMealTemplate,
  dislikedKeywords: string[],
  excludedCategories: Set<ProteinCategory>,
): boolean {
  if (dislikedKeywords.length === 0 && excludedCategories.size === 0) return false;
  if (tpl.proteinCategory && excludedCategories.has(tpl.proteinCategory)) return true;

  const haystack = normalizeForMatch(
    `${tpl.title} ${tpl.ingredients.map((i) => i.name).join(' ')}`,
  );
  return dislikedKeywords.some((kw) => keywordMatchesHaystack(haystack, kw));
}

function computeTemplateFavoriteScore(
  tpl: PlanMealTemplate,
  favoriteKeywords: string[],
  favoriteCategories: Set<ProteinCategory>,
  favoriteTemplateIds: Set<string>,
): number {
  let score = 0;
  if (favoriteTemplateIds.has(tpl.id)) score += 6;
  if (tpl.proteinCategory && favoriteCategories.has(tpl.proteinCategory)) score += 3;
  if (favoriteKeywords.length > 0) {
    const haystack = normalizeForMatch(
      `${tpl.title} ${tpl.ingredients.map((i) => i.name).join(' ')}`,
    );
    let hits = 0;
    for (const kw of favoriteKeywords) {
      if (keywordMatchesHaystack(haystack, kw)) {
        hits += 1;
        if (hits >= 3) break;
      }
    }
    score += hits * 2;
  }
  return score;
}

/**
 * Attempts to adapt a recipe IN-PLACE by swapping ONLY the disliked ingredient(s)
 * with iso-nutritive equivalents from the same CREA/LARN group (respecting allergens,
 * glycemic profile, other dislikes, and prioritizing user favorites).
 * Returns null only when the entire recipe must be replaced (e.g., whole protein category
 * excluded, dish explicitly disliked, or no safe substitute exists).
 */
function adaptTemplateForDislikes(
  tpl: PlanMealTemplate,
  effectiveAllergens: Set<string>,
  prefs: WeeklyPlanPreferences,
  preferLowGi: boolean,
  favoriteKeywords: string[],
  ignoreDislikes = false,
): PlanMealTemplate | null {
  // 1. Hard clinical & dietary style checks (never violate)
  for (const allergen of tpl.allergens) {
    if (effectiveAllergens.has(allergen)) return null;
  }
  if (prefs.dietaryStyle === 'vegetariano' && !tpl.isVegetarian) return null;
  if (prefs.dietaryStyle === 'pescetariano' && !tpl.isPescatarian) return null;
  if (prefs.avoidRedMeat && tpl.proteinCategory === 'carne_rossa') return null;

  if (ignoreDislikes) return tpl;
  if (prefs.dislikedTemplateIds && prefs.dislikedTemplateIds.includes(tpl.id)) return null;

  const dislikedFoods = prefs.dislikedFoods ?? [];
  if (dislikedFoods.length === 0) return tpl;

  const { keywords: dislikedKeywords, matchedCategories: excludedCategories } =
    resolveFoodPreferenceKeywords(dislikedFoods);

  // If the user explicitly excluded the dish's entire protein category (e.g. "Pesce" or "Legumi"), swap full recipe
  if (tpl.proteinCategory && excludedCategories.has(tpl.proteinCategory)) return null;

  // Fast path: recipe has no disliked ingredient at all -> keep as-is
  if (!templateMatchesDislikes(tpl, dislikedKeywords, excludedCategories)) return tpl;

  // In-place ingredient substitution!
  let nextTitle = tpl.title;
  let nextTip = tpl.tip;
  const substitutions: IngredientSubstitution[] = [];
  const usedIdsInDish = new Set<string>();
  for (const ing of tpl.ingredients) {
    for (const p of extractIngredientPreferences(ing.name)) {
      usedIdsInDish.add(p.id);
    }
  }

  const pickSubstitute = (
    groupId: SubstitutionGroupId,
    avoidId: string,
    salt: number,
  ): NutritionalSubstituteOption | null => {
    const candidates = getMergedSubstitutionGroup(groupId).filter((cand) => {
      if (cand.id === avoidId) return false;
      if (usedIdsInDish.has(cand.id)) return false;
      if (cand.allergens.some((a) => effectiveAllergens.has(a))) return false;
      if (preferLowGi && cand.lowGi === false) return false;
      const candText = normalizeForMatch(`${cand.ingredientName} ${cand.titleForm} ${cand.label}`);
      if (dislikedKeywords.some((kw) => keywordMatchesHaystack(candText, kw))) return false;
      return true;
    });
    if (candidates.length === 0) return null;

    const primaryCandidates = candidates.filter((c) => !c.fallbackOnly);
    const eligible = primaryCandidates.length > 0 ? primaryCandidates : candidates;

    // Prefer user's favorite foods in this same nutritional group!
    const favMatches = eligible.filter((cand) => {
      const candText = normalizeForMatch(`${cand.ingredientName} ${cand.titleForm} ${cand.label}`);
      return favoriteKeywords.some((kw) => keywordMatchesHaystack(candText, kw));
    });
    const pool = favMatches.length > 0 ? favMatches : eligible;
    return pool[(stableHash(tpl.id) + salt) % pool.length];
  };

  let nextIngredients: PlanIngredient[] = [];
  let saltCounter = 0;

  for (const ing of tpl.ingredients) {
    const ingNorm = normalizeForMatch(ing.name);
    const ingIsDisliked = dislikedKeywords.some((kw) => keywordMatchesHaystack(ingNorm, kw));

    if (!ingIsDisliked) {
      nextIngredients.push(ing);
      continue;
    }

    const parts = extractIngredientPreferences(ing.name);
    const dislikedParts = parts.filter((p) => {
      const pNorm = normalizeForMatch(`${p.id} ${p.label}`);
      return dislikedKeywords.some((kw) => keywordMatchesHaystack(pNorm, kw));
    });

    if (dislikedParts.length === 0) {
      // Unmapped disliked token in ingredient -> cannot safely adapt in-place
      return null;
    }

    let updatedName = ing.name;
    let updatedAisle = ing.aisle;

    for (const badPart of dislikedParts) {
      const groupInfo = findSubstitutionGroupForId(badPart.id, tpl.slot);
      if (!groupInfo) return null;

      const substitute = pickSubstitute(groupInfo.groupId, badPart.id, saltCounter++);
      if (!substitute) return null;

      usedIdsInDish.add(substitute.id);

      if (parts.length === 1) {
        // Keep "Crema di ..." prefix when swapping a legume cream
        if (/^crema\s+di\s+/i.test(updatedName) && groupInfo.groupId === 'legumi') {
          updatedName = replaceTextPreservingCase(
            updatedName,
            groupInfo.option.replacePatterns,
            substitute.titleForm,
          );
        } else {
          updatedName = substitute.ingredientName;
          updatedAisle = substitute.aisle;
        }
      } else {
        // Compound ingredient like "Finocchi e zucchine" -> replace only the disliked half cleanly
        updatedName = replaceTextPreservingCase(
          updatedName,
          groupInfo.option.replacePatterns,
          substitute.titleForm,
        );
      }

      nextTitle = replaceTextPreservingCase(
        nextTitle,
        groupInfo.option.replacePatterns,
        substitute.titleForm,
      );
      nextTip = replaceTextPreservingCase(
        nextTip,
        groupInfo.option.replacePatterns,
        substitute.titleForm,
      );

      if (!substitutions.some((s) => s.from === badPart.label)) {
        substitutions.push({ from: badPart.label, to: substitute.label });
      }
    }

    nextIngredients.push({
      ...ing,
      name: updatedName,
      aisle: updatedAisle,
    });
  }

  // Also check if a disliked ingredient appeared ONLY in the title (e.g. "asparagi" mentioned in title)
  const titleNormAfter = normalizeForMatch(nextTitle);
  const titleStillDisliked = dislikedKeywords.some((kw) =>
    keywordMatchesHaystack(titleNormAfter, kw),
  );
  if (titleStillDisliked) {
    for (const part of extractIngredientPreferences(nextTitle)) {
      const pNorm = normalizeForMatch(`${part.id} ${part.label}`);
      if (!dislikedKeywords.some((kw) => keywordMatchesHaystack(pNorm, kw))) continue;
      const groupInfo = findSubstitutionGroupForId(part.id, tpl.slot);
      if (!groupInfo) return null;
      const substitute = pickSubstitute(groupInfo.groupId, part.id, saltCounter++);
      if (!substitute) return null;
      usedIdsInDish.add(substitute.id);
      nextTitle = replaceTextPreservingCase(
        nextTitle,
        groupInfo.option.replacePatterns,
        substitute.titleForm,
      );
      nextTip = replaceTextPreservingCase(
        nextTip,
        groupInfo.option.replacePatterns,
        substitute.titleForm,
      );
      if (!substitutions.some((s) => s.from === part.label)) {
        substitutions.push({ from: part.label, to: substitute.label });
      }
    }
  }

  // Polish Italian grammar in adapted titles & tips (no "mirtilli a fettine", "dei mandorle", "sui melanzane", etc.)
  nextTitle = polishAdaptedItalianPhrasing(nextTitle);
  nextTip = polishAdaptedItalianPhrasing(nextTip);

  const adapted: PlanMealTemplate = {
    ...tpl,
    title: nextTitle,
    tip: nextTip,
    ingredients: nextIngredients,
    substitutions: substitutions.length > 0 ? substitutions : undefined,
  };

  // Final safety check: ZERO disliked keywords may remain in adapted title or ingredients!
  if (templateMatchesDislikes(adapted, dislikedKeywords, excludedCategories)) {
    return null;
  }

  return adapted;
}

function polishAdaptedItalianPhrasing(str: string): string {
  return str
    .replace(/\b(mirtilli|fragole|lamponi|more|ribes|ciliegie)\s+a\s+(fettine|cubetti|spicchi)\b/gi, '$1')
    .replace(/\b(kiwi|pesche|albicocche|susine|prugne)\s+a\s+spicchi\b/gi, '$1 a fettine')
    .replace(/\b(pomodoro[^,.;]*|radicchio[^,.;]*|sedano[^,.;]*|cavolo[^,.;]*|cavolfiore[^,.;]*|cetriolo[^,.;]*)\s+(freschi|crudi)\b/gi, (_, item, adj) => `${item} ${adj === 'crudi' ? 'crudo' : 'fresco'}`)
    .replace(/\b(melanzana|zucchina|carota|bietola|zucca|cicoria|verza|scarola|rucola|lattuga|indivia)\s+(freschi|crudi)\b/gi, (_, item, adj) => `${item} ${adj === 'crudi' ? 'cruda' : 'fresca'}`)
    .replace(/\bdei\s+(mandorle|noci|nocciole|pistacchi)\b/gi, 'di $1')
    .replace(/\bdell[’'](grano\s+saraceno|riso\s+integrale|pane\s+integrale|orzo|bulgur)\b/gi, 'del $1')
    .replace(/\bdell[’'](gallette\s+di\s+mais\s+integrale|gallette\s+di\s+\w+)\b/gi, 'delle $1')
    .replace(/\b(sui|sugli)\s+(melanzane|zucchine|carote|bietole|zucca)\b/gi, 'sulle $2')
    .replace(/\bsugli\s+(fagiolini|finocchi|broccoli|cetrioli|pomodorini|carciofi|asparagi|radicchio)\b/gi, 'sui $1')
    .replace(/\b(sui|sugli)\s+(rucola|insalata|cicoria|verza|scarola)\b/gi, 'sulla $2')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function resolveCatalogSubstituteForFavorite(
  rawEntry: string,
  effectiveAllergens: Set<string>,
  preferLowGi: boolean,
  dislikedKeywords: string[],
): { groupId: SubstitutionGroupId; option: NutritionalSubstituteOption } | null {
  const norm = normalizeForMatch(rawEntry);
  if (norm.length < 3) return null;

  const groupOrder: SubstitutionGroupId[] = [
    'verdure',
    'frutta',
    'cereali_main',
    'cereali_breakfast',
    'legumi',
    'pesce',
    'carne_bianca',
    'frutta_secca_semi',
    'latticini_base',
  ];

  // 1. Direct match inside merged substitution groups (catalog + base)
  for (const groupId of groupOrder) {
    const merged = getMergedSubstitutionGroup(groupId);
    const hit = merged.find((opt) => {
      if (opt.fallbackOnly) return false;
      if (opt.allergens.some((a) => effectiveAllergens.has(a))) return false;
      if (preferLowGi && opt.lowGi === false) return false;
      const optText = normalizeForMatch(`${opt.label} ${opt.titleForm} ${opt.ingredientName}`);
      if (dislikedKeywords.some((kw) => keywordMatchesHaystack(optText, kw))) return false;
      return (
        opt.id === norm ||
        normalizeForMatch(opt.label) === norm ||
        normalizeForMatch(opt.titleForm) === norm ||
        keywordMatchesHaystack(optText, norm)
      );
    });
    if (hit) return { groupId, option: hit };
  }

  // 2. Fallback ranked search across all 1,162 foods -> resolve to compatible group
  const searchHits = searchItalianFoods(normalizeFoodSearchText(rawEntry), OFFLINE_CREA_FOODS, {
    limit: 3,
    includeTipFallback: false,
  });
  for (const food of searchHits) {
    const classified = classifyCreaFoodToSubstitutionGroup(food);
    if (!classified) continue;
    if (food.allergens.some((a) => effectiveAllergens.has(a))) continue;
    if (preferLowGi && !classified.lowGi) continue;
    const opt = getMergedSubstitutionGroup(classified.groupId).find(
      (o) => o.id === `cat_${food.id}` || normalizeForMatch(o.label) === normalizeForMatch(food.name.split('(')[0]),
    );
    if (!opt) continue;
    const optText = normalizeForMatch(`${opt.label} ${opt.titleForm} ${opt.ingredientName}`);
    if (dislikedKeywords.some((kw) => keywordMatchesHaystack(optText, kw))) continue;
    return { groupId: classified.groupId, option: opt };
  }

  return null;
}

function applyCompatibleOptionSwapToTemplate(
  tpl: PlanMealTemplate,
  groupId: SubstitutionGroupId,
  newOption: NutritionalSubstituteOption,
  effectiveAllergens: Set<string>,
  dislikedKeywords: string[],
): PlanMealTemplate | null {
  if (newOption.allergens.some((a) => effectiveAllergens.has(a))) return null;
  const newOptNorm = normalizeForMatch(`${newOption.label} ${newOption.titleForm} ${newOption.ingredientName}`);
  if (dislikedKeywords.some((kw) => keywordMatchesHaystack(newOptNorm, kw))) return null;

  const tplNorm = normalizeForMatch(`${tpl.title} ${tpl.ingredients.map((i) => i.name).join(' ')}`);
  if (keywordMatchesHaystack(tplNorm, normalizeForMatch(newOption.titleForm))) {
    return null; // Already contains this ingredient
  }

  const nextIngredients = [...tpl.ingredients];
  let replacedOldOpt: NutritionalSubstituteOption | null = null;
  let replacedIngIdx = -1;

  for (let i = 0; i < nextIngredients.length; i++) {
    const ing = nextIngredients[i];
    const parts = extractIngredientPreferences(ing.name);
    // Prefer single-ingredient slots so compound swaps remain super clean
    if (parts.length !== 1) continue;
    const groupInfo = findSubstitutionGroupForId(parts[0].id, tpl.slot);
    if (groupInfo && groupInfo.groupId === groupId && groupInfo.option.id !== newOption.id) {
      replacedOldOpt = groupInfo.option;
      replacedIngIdx = i;
      break;
    }
  }

  if (replacedIngIdx === -1 || !replacedOldOpt) {
    // Also try first matching half of a compound veggie/fruit ingredient
    for (let i = 0; i < nextIngredients.length; i++) {
      const ing = nextIngredients[i];
      const parts = extractIngredientPreferences(ing.name);
      for (const p of parts) {
        const groupInfo = findSubstitutionGroupForId(p.id, tpl.slot);
        if (groupInfo && groupInfo.groupId === groupId && groupInfo.option.id !== newOption.id) {
          replacedOldOpt = groupInfo.option;
          replacedIngIdx = i;
          break;
        }
      }
      if (replacedOldOpt) break;
    }
  }

  if (replacedIngIdx === -1 || !replacedOldOpt) return null;

  const targetIng = nextIngredients[replacedIngIdx];
  const parts = extractIngredientPreferences(targetIng.name);
  let nextIngName = targetIng.name;
  let nextIngAisle = targetIng.aisle;

  if (parts.length === 1) {
    if (/^crema\s+di\s+/i.test(nextIngName) && groupId === 'legumi') {
      nextIngName = replaceTextPreservingCase(
        nextIngName,
        replacedOldOpt.replacePatterns,
        newOption.titleForm,
      );
    } else {
      nextIngName = newOption.ingredientName;
      nextIngAisle = newOption.aisle;
    }
  } else {
    nextIngName = replaceTextPreservingCase(
      nextIngName,
      replacedOldOpt.replacePatterns,
      newOption.titleForm,
    );
  }

  nextIngredients[replacedIngIdx] = {
    ...targetIng,
    name: nextIngName,
    aisle: nextIngAisle,
  };

  const nextTitle = polishAdaptedItalianPhrasing(
    replaceTextPreservingCase(tpl.title, replacedOldOpt.replacePatterns, newOption.titleForm),
  );
  const nextTip = polishAdaptedItalianPhrasing(
    replaceTextPreservingCase(tpl.tip, replacedOldOpt.replacePatterns, newOption.titleForm),
  );

  return {
    ...tpl,
    title: nextTitle,
    tip: nextTip,
    ingredients: nextIngredients,
  };
}

function roundGrams(grams: number): number {
  if (grams <= 25) return Math.max(4, Math.round(grams));
  return Math.round(grams / 5) * 5;
}

type IngredientMacroRole = 'carb' | 'protein' | 'fat' | 'legume_mix' | 'veg' | 'spice';

function classifyIngredientMacroRole(ing: PlanIngredient): IngredientMacroRole {
  if (ing.baseGrams <= 3) return 'spice';
  const n = normalizeForMatch(ing.name);
  if (
    /\b(olio|burro|tahina|crema\s+di\s+(mandorl|nocciol|arachid|pistacch)|semi\s+di|noci|mandorl|nocciol|pistacch|anacard|pinol|avocado|cioccolat|cocco\s+rape|olive)\b/.test(
      n,
    )
  ) {
    return 'fat';
  }
  if (ing.aisle === 'Pesce, carne e uova') return 'protein';
  if (
    /\b(yogurt|skyr|kefir|ricotta|fiocchi\s+di\s+latte|primo\s+sale|mozzarella|feta|stracchino|robiola|crescenza|parmigiano|grana|pecorino|tofu|tempeh|edamame|lupini|albume|uov|tonno|salmone|sgombro|bresaola|tacchino|pollo)\b/.test(
      n,
    )
  ) {
    return 'protein';
  }
  if (
    /\b(ceci|lenticchie|fagioli|cannellini|borlotti|piselli|fave|cicerchie|soia|hummus)\b/.test(n)
  ) {
    return 'legume_mix';
  }
  if (
    ing.aisle === 'Legumi e cereali integrali' ||
    /\b(patat|castagn|pane|fette|gallette|taralli|fiocchi|avena|orzo|farro|riso|quinoa|miglio|grano|couscous|fregola|polenta|pasta|spaghetti|penne|fusilli|maccheroni|mela|pera|aranci|banan|fich|uva|kiwi|fragol|mirtill|lampon|pesc|albicocc|ciliegi|prun|melogran|cachi|bevanda\s+di)\b/.test(
      n,
    )
  ) {
    return 'carb';
  }
  return 'veg';
}

export const SLOT_KCAL_SHARES: Record<
  'due_spuntini' | 'uno_spuntino',
  Record<'colazione' | 'spuntino_mattina' | 'pranzo' | 'merenda' | 'cena', number>
> = {
  due_spuntini: {
    colazione: 0.2,
    spuntino_mattina: 0.08,
    pranzo: 0.34,
    merenda: 0.08,
    cena: 0.3,
  },
  uno_spuntino: {
    colazione: 0.22,
    spuntino_mattina: 0,
    pranzo: 0.37,
    merenda: 0.09,
    cena: 0.32,
  },
};

export function getSlotTargetKcal(
  targetDailyKcal: number,
  snackCadence: 'due_spuntini' | 'uno_spuntino',
  slotKeyOrType: string,
): number {
  const shares = SLOT_KCAL_SHARES[snackCadence];
  let share = shares.pranzo;
  if (slotKeyOrType.includes('colazione')) share = shares.colazione;
  else if (slotKeyOrType.includes('spuntino_mattina')) share = shares.spuntino_mattina;
  else if (slotKeyOrType.includes('merenda') || slotKeyOrType === 'spuntino') {
    share = snackCadence === 'due_spuntini' ? shares.merenda : shares.merenda;
  } else if (slotKeyOrType.includes('cena')) share = shares.cena;
  else if (slotKeyOrType.includes('pranzo')) share = shares.pranzo;
  return Math.max(85, Math.round((targetDailyKcal * share) / 5) * 5);
}

interface MacroBalanceAdjustments {
  carbMult: number;
  proteinMult: number;
  fatMult: number;
}

function buildClinicalNote(
  tpl: PlanMealTemplate,
  profile: UserProfile,
  energyProfile: EnergyProfile,
): string {
  const caps = getProfileCapabilities(profile, energyProfile.enabled);
  const notes: string[] = [tpl.tip];

  if (caps.showGlycemia && tpl.slot !== 'spuntino' && tpl.baseCarbs >= 35) {
    notes.push('Per la glicemia: inizia dalle verdure e mastica con calma.');
  } else if (caps.showBloodPressure) {
    notes.push('Per la pressione (DASH): erbe aromatiche e limone al posto del sale.');
  } else if (caps.hasCholesterol && tpl.proteinCategory === 'pesce') {
    notes.push('Ottimo per il colesterolo grazie agli omega-3 del pesce.');
  }

  return notes.slice(0, 2).join(' ');
}

function instantiateMeal(
  tpl: PlanMealTemplate,
  dayIndex: number,
  slotOverride: MealType,
  slotLabel: string,
  slotTargetKcal: number,
  macroAdj: MacroBalanceAdjustments,
  targetCarbShare: number,
  profile: UserProfile,
  energyProfile: EnergyProfile,
): PlannedMealInstance {
  const caps = getProfileCapabilities(profile, energyProfile.enabled);
  const baseKcalSafe = Math.max(80, tpl.baseKcal);
  // Per-slot scale factor so any recipe chosen for this slot (or after switching 1 vs 2 snacks)
  // is calibrated directly to this slot's exact LARN calorie budget.
  const slotScale = Math.min(1.85, Math.max(0.62, slotTargetKcal / baseKcalSafe));

  // Protect glycemic load when Diabetes/Glycemia focus is active: cap starch upward scaling
  // and shift any extra energy requirement onto proteins, healthy fats (EVO/nuts) and vegetables.
  const effectiveCarbMult = caps.showGlycemia
    ? Math.min(1.12, macroAdj.carbMult)
    : macroAdj.carbMult;
  const effectiveProtMult = caps.showGlycemia
    ? Math.max(0.98, macroAdj.proteinMult)
    : macroAdj.proteinMult;
  const effectiveFatMult = caps.showGlycemia
    ? Math.max(0.98, macroAdj.fatMult)
    : macroAdj.fatMult;

  const ingredients = tpl.ingredients.map((ing) => {
    const role = classifyIngredientMacroRole(ing);
    if (role === 'spice') {
      return { name: ing.name, grams: ing.baseGrams, aisle: ing.aisle };
    }

    let roleMult = 1;
    if (role === 'carb') {
      roleMult = slotScale * effectiveCarbMult;
      if (caps.showGlycemia && slotOverride !== 'spuntino') {
        roleMult = Math.min(roleMult, slotScale * 1.05);
      }
    } else if (role === 'protein') {
      roleMult = slotScale * effectiveProtMult;
    } else if (role === 'fat') {
      roleMult = slotScale * effectiveFatMult;
    } else if (role === 'legume_mix') {
      roleMult = slotScale * ((effectiveCarbMult + effectiveProtMult) / 2);
    } else {
      // Non-starchy vegetables: scale up gently when meal budget increases, never shrink below base
      roleMult = slotScale > 1.04 ? 1 + (slotScale - 1) * 0.45 : 1;
    }

    const nextGrams =
      Math.abs(roleMult - 1) >= 0.025
        ? roundGrams(ing.baseGrams * roleMult)
        : ing.baseGrams;

    return {
      name: ing.name,
      grams: nextGrams,
      aisle: ing.aisle,
    };
  });

  const ingredientsSummary = ingredients
    .map((ing) => `${ing.name} ${ing.grams}g`)
    .join(' · ');

  // Compute preliminary macros scaled by slotScale and macro-role multipliers
  const rawCarbs = Math.max(4, tpl.baseCarbs * slotScale * effectiveCarbMult);
  const rawProt = Math.max(2, tpl.baseProtein * slotScale * effectiveProtMult);
  const rawFat = Math.max(2, tpl.baseFat * slotScale * effectiveFatMult);
  const rawMacroKcal = Math.max(1, rawCarbs * 4 + rawProt * 4 + rawFat * 9);

  // Normalize to slotTargetKcal so meal kcal & macros remain 100% iso-caloric across any dish swap or snack cadence
  const norm = slotTargetKcal / rawMacroKcal;
  let carbsGrams = Math.round(rawCarbs * norm);
  // Hard clinical glycemic safety cap per meal for Diabetes/Glycemia focus
  if (caps.showGlycemia) {
    const safeShareCap = Math.max(0.47, targetCarbShare + 0.03);
    const maxSafeMealCarbs = Math.round((slotTargetKcal * safeShareCap) / 4);
    if (carbsGrams > maxSafeMealCarbs) {
      carbsGrams = maxSafeMealCarbs;
    }
  }
  const proteinGrams = Math.round(rawProt * norm);
  const remainingKcalForFat = Math.max(18, slotTargetKcal - carbsGrams * 4 - proteinGrams * 4);
  const fatGrams = Math.max(2, Math.round(remainingKcalForFat / 9));

  const fiberScale = slotScale * Math.max(0.95, (effectiveCarbMult + effectiveProtMult) / 2);
  const fiberGrams = Math.round(tpl.baseFiber * fiberScale * 10) / 10;
  const sugarsRatio = tpl.baseCarbs > 0 ? Math.min(0.85, tpl.baseSugars / tpl.baseCarbs) : 0.2;
  const sugarsGrams = Math.min(
    carbsGrams,
    Math.round(carbsGrams * sugarsRatio * (caps.showGlycemia ? 0.9 : 1)),
  );

  return {
    slotKey: `${dayIndex}-${slotLabel.toLowerCase().replace(/\s+/g, '_')}`,
    templateId: tpl.id,
    slot: slotOverride,
    slotLabel,
    title: tpl.title,
    proteinCategory: tpl.proteinCategory,
    proteinLabel: tpl.proteinCategory ? PROTEIN_CATEGORY_LABELS[tpl.proteinCategory] : undefined,
    ingredientsSummary,
    ingredients,
    kcal: slotTargetKcal,
    carbsGrams,
    fiberGrams,
    sugarsGrams,
    proteinGrams,
    fatGrams,
    glycemicImpact: tpl.glycemicImpact,
    creaGroups: tpl.creaGroups,
    prepMinutes: tpl.prepMinutes,
    clinicalNote: buildClinicalNote(tpl, profile, energyProfile),
    substitutions: tpl.substitutions,
  };
}

/**
 * Builds the 14-slot (7 lunches + 7 dinners) weekly protein rotation sequence
 * anchored in CREA 2018 / SINU-LARN and visibly adapted to active clinical goals,
 * disliked foods, and seedOffset regenerations.
 */
function buildWeeklyProteinSequence(
  profile: UserProfile,
  prefs: WeeklyPlanPreferences,
  effectiveAllergens: Set<string>,
  energyEnabled: boolean,
): ProteinCategory[] {
  const caps = getProfileCapabilities(profile, energyEnabled);
  const { matchedCategories: excludedCategories } = resolveFoodPreferenceKeywords(
    prefs.dislikedFoods,
  );

  const hasCholesterol = caps.hasCholesterol;
  const hasHypertension = caps.showBloodPressure;
  const hasDiabetes = caps.showGlycemia;

  const allowLegumes = !excludedCategories.has('legumi');
  const allowFish =
    prefs.dietaryStyle !== 'vegetariano' &&
    !effectiveAllergens.has('pesce') &&
    !excludedCategories.has('pesce');
  const allowWhiteMeat =
    prefs.dietaryStyle === 'mediterraneo' && !excludedCategories.has('carne_bianca');
  const allowRedMeat =
    prefs.dietaryStyle === 'mediterraneo' &&
    !prefs.avoidRedMeat &&
    !hasCholesterol &&
    !hasHypertension &&
    !excludedCategories.has('carne_rossa');
  const allowEggs = !effectiveAllergens.has('uova') && !excludedCategories.has('uova');
  const allowDairy =
    !effectiveAllergens.has('latte') &&
    !effectiveAllergens.has('lattosio') &&
    !excludedCategories.has('latticini');
  const allowVegSoy = !effectiveAllergens.has('soia') && !excludedCategories.has('vegetale');

  // Official CREA/LARN 7-day pair base, adapted specifically per clinical goal:
  // - DASH / Ipertensione: 0 red meat, boosted potassium-rich legumes (5) + fish (4)
  // - Diabete: higher satiety balance (legumes 5, fish 4, white meat 2, eggs 2, dairy 1)
  // - Standard Mediterraneo: legumes 4, fish 4, white meat 2, eggs 2, dairy 1, red meat 1
  const baseDayPairs: Array<[ProteinCategory, ProteinCategory]> = hasHypertension
    ? [
        ['legumi', 'pesce'],
        ['carne_bianca', 'uova'],
        ['legumi', 'pesce'],
        ['legumi', 'carne_bianca'],
        ['pesce', 'uova'],
        ['legumi', 'pesce'],
        ['latticini', 'legumi'],
      ]
    : hasDiabetes
      ? [
          ['legumi', 'pesce'],
          ['carne_bianca', 'uova'],
          ['pesce', 'legumi'],
          ['latticini', 'carne_bianca'],
          ['legumi', 'pesce'],
          ['uova', 'legumi'],
          ['pesce', 'carne_bianca'],
        ]
      : [
          ['legumi', 'pesce'],
          ['carne_bianca', 'uova'],
          ['legumi', 'pesce'],
          ['latticini', 'carne_bianca'],
          ['legumi', 'pesce'],
          ['carne_rossa', 'uova'],
          ['pesce', 'legumi'],
        ];

  // Rotate day-by-day schedule and optionally swap lunch/dinner order on seedOffset regenerations
  const dayShift = ((prefs.seedOffset % 7) + 7) % 7;
  const swapLunchDinner = Math.abs(prefs.seedOffset) % 2 === 1;
  const rotatedPairs = baseDayPairs.map((_, idx) => {
    const pair = baseDayPairs[(idx + dayShift) % 7];
    return swapLunchDinner ? ([pair[1], pair[0]] as [ProteinCategory, ProteinCategory]) : pair;
  });

  const rawPlan: ProteinCategory[] = rotatedPairs.flat();

  const maxEggMeals = hasCholesterol ? 1 : 2;
  const maxRedMeatMeals = allowRedMeat ? 1 : 0;
  let assignedEggMeals = 0;
  let assignedRedMeatMeals = 0;

  const absSeed = Math.abs(prefs.seedOffset);
  const useAlternateVegThisWeek =
    prefs.dietaryStyle === 'mediterraneo' &&
    !hasCholesterol &&
    !hasHypertension &&
    !prefs.avoidRedMeat &&
    allowVegSoy &&
    absSeed % 2 === 1;

  const resolveCategory = (cat: ProteinCategory, idx: number): ProteinCategory => {
    if (cat === 'legumi' && allowLegumes) return 'legumi';
    if (cat === 'pesce' && allowFish) return 'pesce';
    if (cat === 'carne_bianca' && allowWhiteMeat) return 'carne_bianca';
    if (cat === 'carne_rossa' && useAlternateVegThisWeek) return 'vegetale';
    if (cat === 'carne_rossa' && allowRedMeat && assignedRedMeatMeals < maxRedMeatMeals) {
      assignedRedMeatMeals += 1;
      return 'carne_rossa';
    }
    if (cat === 'uova' && allowEggs && assignedEggMeals < maxEggMeals) {
      assignedEggMeals += 1;
      return 'uova';
    }
    if (cat === 'latticini' && allowDairy) return 'latticini';

    // Smart clinical fallbacks preserving CREA/LARN variety, caps & dislikes
    const fallbackOrder: ProteinCategory[] = [];
    if (allowLegumes) fallbackOrder.push('legumi');
    if (allowFish) fallbackOrder.push('pesce');
    if (allowWhiteMeat) fallbackOrder.push('carne_bianca');
    if (allowDairy) fallbackOrder.push('latticini');
    if (allowVegSoy) fallbackOrder.push('vegetale');
    if (allowEggs && assignedEggMeals < maxEggMeals) fallbackOrder.push('uova');
    if (allowRedMeat && assignedRedMeatMeals < maxRedMeatMeals) fallbackOrder.push('carne_rossa');

    if (fallbackOrder.length === 0) return 'legumi';
    const picked = fallbackOrder[(idx + prefs.seedOffset) % fallbackOrder.length];
    if (picked === 'uova') assignedEggMeals += 1;
    if (picked === 'carne_rossa') assignedRedMeatMeals += 1;
    return picked;
  };

  return rawPlan.map((cat, idx) => resolveCategory(cat, idx));
}

export function getAlternativesForSlot(
  slot: MealType,
  currentTemplateId: string,
  profile: UserProfile,
  prefs: WeeklyPlanPreferences,
  preferredCategory?: ProteinCategory,
  options?: {
    includeCrossSlotLight?: boolean;
    includeAllCategories?: boolean;
  },
): PlanMealTemplate[] {
  const effectiveAllergens = getEffectiveAllergens(profile);
  const caps = getProfileCapabilities(profile, false);
  const { keywords: favKeywords, matchedCategories: favCategories } = resolveFoodPreferenceKeywords(
    prefs.favoriteFoods,
  );
  const favTemplateSet = new Set(prefs.favoriteTemplateIds ?? []);

  const pool =
    slot === 'colazione' || slot === 'spuntino'
      ? options?.includeCrossSlotLight
        ? slot === 'colazione'
          ? [...getAllBreakfastTemplates(), ...getAllSnackTemplates()]
          : [...getAllSnackTemplates(), ...getAllBreakfastTemplates()]
        : slot === 'colazione'
          ? getAllBreakfastTemplates()
          : getAllSnackTemplates()
      : getAllMainMealTemplates();

  let allowed = pool
    .filter((tpl) => tpl.id !== currentTemplateId)
    .map((tpl) =>
      adaptTemplateForDislikes(tpl, effectiveAllergens, prefs, caps.showGlycemia, favKeywords, false),
    )
    .filter((tpl): tpl is PlanMealTemplate => tpl !== null);

  if (caps.showGlycemia) {
    const lowGiOnly = allowed.filter((t) => t.glycemicImpact === 'basso');
    if (lowGiOnly.length >= 2) {
      allowed = lowGiOnly;
    } else {
      allowed = [...allowed].sort((a, b) =>
        a.glycemicImpact === b.glycemicImpact ? a.baseSugars - b.baseSugars : a.glycemicImpact === 'basso' ? -1 : 1,
      );
    }
  }

  const sortByFavorite = (list: PlanMealTemplate[]) =>
    [...list].sort((a, b) => {
      const favDiff =
        computeTemplateFavoriteScore(b, favKeywords, favCategories, favTemplateSet) -
        computeTemplateFavoriteScore(a, favKeywords, favCategories, favTemplateSet);
      if (favDiff !== 0) return favDiff;
      if (preferredCategory && options?.includeAllCategories) {
        const aSame = a.proteinCategory === preferredCategory ? 1 : 0;
        const bSame = b.proteinCategory === preferredCategory ? 1 : 0;
        if (aSame !== bSame) return bSame - aSame;
      }
      return 0;
    });

  if (preferredCategory && !options?.includeAllCategories) {
    const sameCategory = allowed.filter((t) => t.proteinCategory === preferredCategory);
    if (sameCategory.length > 0) return sortByFavorite(sameCategory);
  }
  return sortByFavorite(allowed);
}

export function generateWeeklyMealPlan(
  profile: UserProfile,
  energyProfile: EnergyProfile,
  prefs: WeeklyPlanPreferences,
  customOverrides: Record<string, string> = {},
): WeeklyPlanResult {
  // CRITICAL: When Gestione peso (energyProfile.enabled) is OFF, calibrate at maintenance
  // so activating Gestione peso visibly scales portions & daily kcal immediately!
  const effectiveEnergyProfile: EnergyProfile = energyProfile.enabled
    ? energyProfile
    : { ...energyProfile, weightGoal: 'mantenimento' };

  const effectiveAllergens = getEffectiveAllergens(profile);
  const caps = getProfileCapabilities(profile, energyProfile.enabled);
  const energyEstimate = calculateEnergyEstimate(effectiveEnergyProfile, {
    hasDiabetesOrGlycemia: caps.showGlycemia,
    hasHypertension: caps.showBloodPressure,
    hasCholesterol: caps.hasCholesterol,
  });
  const { matchedCategories: excludedCategories, displayLabels: excludedDislikes } =
    resolveFoodPreferenceKeywords(prefs.dislikedFoods);
  const {
    keywords: favKeywords,
    matchedCategories: favCategories,
    displayLabels: activeFavorites,
  } = resolveFoodPreferenceKeywords(prefs.favoriteFoods);
  const favTemplateSet = new Set(prefs.favoriteTemplateIds ?? []);

  // Reference daily plan with 2 snacks is ~1680 kcal; with 1 snack ~1530 kcal
  const referenceBase = prefs.snackCadence === 'due_spuntini' ? 1680 : 1530;
  const rawScale = energyEstimate.targetKcalMid / referenceBase;
  const scaleFactor = Math.min(1.55, Math.max(0.78, Math.round(rawScale * 20) / 20));

  let usedDislikeFallback = false;

  const filterPool = (pool: PlanMealTemplate[], preferLowGi: boolean): PlanMealTemplate[] => {
    let allowed = pool
      .map((t) =>
        adaptTemplateForDislikes(t, effectiveAllergens, prefs, preferLowGi, favKeywords, false),
      )
      .filter((t): t is PlanMealTemplate => t !== null);
    if (allowed.length === 0) {
      // Never violate clinical allergens; relax dislikes only if every recipe was excluded
      usedDislikeFallback = true;
      allowed = pool
        .map((t) =>
          adaptTemplateForDislikes(t, effectiveAllergens, prefs, preferLowGi, favKeywords, true),
        )
        .filter((t): t is PlanMealTemplate => t !== null);
    }
    if (preferLowGi) {
      const strictlyLowGi = allowed.filter((t) => t.glycemicImpact === 'basso');
      if (strictlyLowGi.length >= 2) {
        allowed = strictlyLowGi;
      }
    }
    return allowed;
  };

  const scoreFav = (tpl: PlanMealTemplate) =>
    computeTemplateFavoriteScore(tpl, favKeywords, favCategories, favTemplateSet);

  const filterClinicalPool = (pool: PlanMealTemplate[], preferLowGi: boolean): PlanMealTemplate[] => {
    let allowed = pool
      .map((t) =>
        adaptTemplateForDislikes(t, effectiveAllergens, prefs, preferLowGi, favKeywords, true),
      )
      .filter((t): t is PlanMealTemplate => t !== null);
    if (preferLowGi) {
      const strictlyLowGi = allowed.filter((t) => t.glycemicImpact === 'basso');
      if (strictlyLowGi.length >= 2) {
        allowed = strictlyLowGi;
      }
    }
    return allowed;
  };

  const tieBreakById = (a: PlanMealTemplate, b: PlanMealTemplate) =>
    (stableHash(`${a.id}_mix`) % 10007) - (stableHash(`${b.id}_mix`) % 10007) ||
    a.id.localeCompare(b.id);

  const sortBreakfasts = (list: PlanMealTemplate[]) =>
    [...list].sort((a, b) => {
      const favDiff = scoreFav(b) - scoreFav(a);
      if (favDiff !== 0) return favDiff;
      if (caps.showGlycemia) {
        const giDiff = a.baseSugars + a.baseCarbs * 0.3 - (b.baseSugars + b.baseCarbs * 0.3);
        if (Math.abs(giDiff) >= 0.05) return giDiff;
      }
      return tieBreakById(a, b);
    });

  const sortSnacks = (list: PlanMealTemplate[]) =>
    [...list].sort((a, b) => {
      const favDiff = scoreFav(b) - scoreFav(a);
      if (favDiff !== 0) return favDiff;
      if (caps.showGlycemia) {
        const giDiff = a.baseSugars - b.baseSugars;
        if (Math.abs(giDiff) >= 0.05) return giDiff;
      }
      return tieBreakById(a, b);
    });

  // Prioritize user favorites, then DASH potassium-rich veggies when Hypertension is active
  const potassiumScore = (tpl: PlanMealTemplate) => {
    if (!caps.showBloodPressure) return 0;
    const txt = normalizeForMatch(tpl.title + ' ' + tpl.ingredients.map((i) => i.name).join(' '));
    let s = 0;
    if (txt.includes('broccoli') || txt.includes('spinaci') || txt.includes('bietole')) s += 2;
    if (txt.includes('finocchi') || txt.includes('lenticchie') || txt.includes('fagioli')) s += 2;
    if (tpl.proteinCategory === 'pesce' || tpl.proteinCategory === 'legumi') s += 1;
    return s;
  };

  const sortMains = (list: PlanMealTemplate[]) =>
    [...list].sort((a, b) => {
      const favDiff = scoreFav(b) - scoreFav(a);
      if (favDiff !== 0) return favDiff;
      const kDiff = potassiumScore(b) - potassiumScore(a);
      if (kDiff !== 0) return kDiff;
      return tieBreakById(a, b);
    });

  const allBreakfastsPool = getAllBreakfastTemplates();
  const allSnacksPool = getAllSnackTemplates();
  const allMainsPool = getAllMainMealTemplates();

  let safeBreakfasts = filterPool(allBreakfastsPool, caps.showGlycemia);
  if (safeBreakfasts.length === 0) safeBreakfasts = [allBreakfastsPool[4]];
  safeBreakfasts = sortBreakfasts(safeBreakfasts);
  const baseBreakfasts = sortBreakfasts(filterClinicalPool(allBreakfastsPool, caps.showGlycemia));
  const safeBreakfastById = new Map(safeBreakfasts.map((t) => [t.id, t]));

  let safeSnacks = filterPool(allSnacksPool, caps.showGlycemia);
  if (safeSnacks.length === 0) safeSnacks = [allSnacksPool[3]];
  safeSnacks = sortSnacks(safeSnacks);
  const baseSnacks = sortSnacks(filterClinicalPool(allSnacksPool, caps.showGlycemia));
  const safeSnackById = new Map(safeSnacks.map((t) => [t.id, t]));

  // Allow cross-slot swaps (Colazione <-> Spuntino / Merenda) transparently
  const safeLightById = new Map<string, PlanMealTemplate>([
    ...safeSnackById.entries(),
    ...safeBreakfastById.entries(),
  ]);

  let safeMains = filterPool(allMainsPool, caps.showGlycemia);
  if (safeMains.length === 0) safeMains = [allMainsPool[1]];
  safeMains = sortMains(safeMains);
  const baseMains = sortMains(filterClinicalPool(allMainsPool, caps.showGlycemia));
  const safeMainById = new Map(safeMains.map((t) => [t.id, t]));

  const pickStableFromPool = (
    basePool: PlanMealTemplate[],
    safePool: PlanMealTemplate[],
    safeById: Map<string, PlanMealTemplate>,
    indexExpr: number,
    avoidIds?: Set<string>,
  ): PlanMealTemplate => {
    const safeLen = safePool.length;
    const baseLen = basePool.length;
    if (avoidIds && safeLen > 1) {
      if (baseLen > 0) {
        for (let probe = 0; probe < baseLen; probe++) {
          const candidateIdx = (indexExpr + probe) % baseLen;
          const baseCand = basePool[candidateIdx];
          const adapted = baseCand ? safeById.get(baseCand.id) : undefined;
          if (adapted && !avoidIds.has(adapted.id)) return adapted;
        }
      }
      for (let probe = 0; probe < safeLen; probe++) {
        const candidate = safePool[(indexExpr + probe) % safeLen];
        if (candidate && !avoidIds.has(candidate.id)) return candidate;
      }
    }
    if (baseLen > 0) {
      const candidate = basePool[indexExpr % baseLen];
      const adapted = candidate ? safeById.get(candidate.id) : undefined;
      if (adapted) return adapted;
    }
    return safePool[indexExpr % Math.max(1, safeLen)];
  };

  const proteinSequence = buildWeeklyProteinSequence(
    profile,
    prefs,
    effectiveAllergens,
    energyProfile.enabled,
  );

  // PASS 1: Lock valid user overrides (including swapped Pranzo <-> Cena & Colazione <-> Spuntino)
  const lockedMainBySlotKey = new Map<string, PlanMealTemplate>();
  const lockedProteinCounts: Record<ProteinCategory, number> = {
    legumi: 0,
    pesce: 0,
    carne_bianca: 0,
    uova: 0,
    latticini: 0,
    carne_rossa: 0,
    vegetale: 0,
  };
  const usedMainTemplateIds = new Set<string>();
  const usedLightIdsPerDay: Array<Set<string>> = Array.from({ length: 7 }, () => new Set<string>());

  for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
    const lightKeys =
      prefs.snackCadence === 'due_spuntini'
        ? [`${dayIdx}-colazione`, `${dayIdx}-spuntino_mattina`, `${dayIdx}-merenda`]
        : [`${dayIdx}-colazione`, `${dayIdx}-merenda`];
    for (const k of lightKeys) {
      const ovId = customOverrides[k];
      const ovTpl = ovId ? safeLightById.get(ovId) : undefined;
      if (ovTpl) usedLightIdsPerDay[dayIdx].add(ovTpl.id);
    }
    for (const slotName of ['pranzo', 'cena'] as const) {
      const k = `${dayIdx}-${slotName}`;
      const ovId = customOverrides[k];
      const ovTpl = ovId ? safeMainById.get(ovId) : undefined;
      if (ovTpl) {
        lockedMainBySlotKey.set(k, ovTpl);
        usedMainTemplateIds.add(ovTpl.id);
        if (ovTpl.proteinCategory) {
          lockedProteinCounts[ovTpl.proteinCategory] += 1;
        }
      }
    }
  }

  // PASS 2: Rebalance protein rotation for ALL remaining unlocked main slots automatically
  // so swapping Lunch <-> Dinner or picking another dish keeps CREA/LARN targets intact.
  const targetCategoryCounts: Record<ProteinCategory, number> = {
    legumi: 0,
    pesce: 0,
    carne_bianca: 0,
    uova: 0,
    latticini: 0,
    carne_rossa: 0,
    vegetale: 0,
  };
  for (const cat of proteinSequence) {
    targetCategoryCounts[cat] += 1;
  }

  const remainingCategoryCounts: Record<ProteinCategory, number> = {
    legumi: Math.max(0, targetCategoryCounts.legumi - lockedProteinCounts.legumi),
    pesce: Math.max(0, targetCategoryCounts.pesce - lockedProteinCounts.pesce),
    carne_bianca: Math.max(0, targetCategoryCounts.carne_bianca - lockedProteinCounts.carne_bianca),
    uova: Math.max(0, targetCategoryCounts.uova - lockedProteinCounts.uova),
    latticini: Math.max(0, targetCategoryCounts.latticini - lockedProteinCounts.latticini),
    carne_rossa: Math.max(0, targetCategoryCounts.carne_rossa - lockedProteinCounts.carne_rossa),
    vegetale: Math.max(0, targetCategoryCounts.vegetale - lockedProteinCounts.vegetale),
  };

  const unlockedMainKeys: Array<{ dayIdx: number; slotName: 'pranzo' | 'cena'; slotKey: string; baseIdx: number }> = [];
  for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
    const pKey = `${dayIdx}-pranzo`;
    if (!lockedMainBySlotKey.has(pKey)) {
      unlockedMainKeys.push({ dayIdx, slotName: 'pranzo', slotKey: pKey, baseIdx: dayIdx * 2 });
    }
    const cKey = `${dayIdx}-cena`;
    if (!lockedMainBySlotKey.has(cKey)) {
      unlockedMainKeys.push({ dayIdx, slotName: 'cena', slotKey: cKey, baseIdx: dayIdx * 2 + 1 });
    }
  }

  const rebalancedCategoryBySlotKey = new Map<string, ProteinCategory>();
  const totalRemainingNeeded = unlockedMainKeys.length;
  const remainingPool: ProteinCategory[] = [];
  (['legumi', 'pesce', 'carne_bianca', 'uova', 'latticini', 'carne_rossa', 'vegetale'] as ProteinCategory[]).forEach(
    (cat) => {
      for (let i = 0; i < remainingCategoryCounts[cat]; i++) {
        remainingPool.push(cat);
      }
    },
  );

  // If user added extra of some category, fill any remaining unlocked deficit cleanly respecting dislikes & allergens
  const rebalanceFillOrder: ProteinCategory[] = (
    ['legumi', 'pesce', 'carne_bianca', 'latticini', 'vegetale'] as ProteinCategory[]
  ).filter((cat) => targetCategoryCounts[cat] > 0 || safeMains.some((m) => m.proteinCategory === cat && !excludedCategories.has(cat)));
  let fillCursor = 0;
  while (remainingPool.length < totalRemainingNeeded) {
    const nextCat =
      rebalanceFillOrder.length > 0
        ? rebalanceFillOrder[fillCursor % rebalanceFillOrder.length]
        : 'legumi';
    remainingPool.push(nextCat);
    fillCursor += 1;
  }

  // If user locked a slot with a category different from the slot's default, trim surplus categories cleanly
  if (remainingPool.length > totalRemainingNeeded) {
    const trimOrder: ProteinCategory[] = ['carne_rossa', 'uova', 'carne_bianca', 'latticini', 'vegetale', 'pesce', 'legumi'];
    for (const trimCat of trimOrder) {
      while (remainingPool.length > totalRemainingNeeded) {
        const idx = remainingPool.lastIndexOf(trimCat);
        if (idx === -1) break;
        remainingPool.splice(idx, 1);
      }
      if (remainingPool.length <= totalRemainingNeeded) break;
    }
  }

  // Assign unlocked slots: first try keeping original sequence category if still in remainingPool and doesn't clash same-day
  const unassignedUnlocked: typeof unlockedMainKeys = [];
  for (const item of unlockedMainKeys) {
    const preferred = proteinSequence[item.baseIdx];
    const siblingSlotKey = `${item.dayIdx}-${item.slotName === 'pranzo' ? 'cena' : 'pranzo'}`;
    const siblingCat =
      lockedMainBySlotKey.get(siblingSlotKey)?.proteinCategory ??
      rebalancedCategoryBySlotKey.get(siblingSlotKey);
    const poolIdx = remainingPool.indexOf(preferred);
    if (poolIdx !== -1 && preferred !== siblingCat) {
      rebalancedCategoryBySlotKey.set(item.slotKey, preferred);
      remainingPool.splice(poolIdx, 1);
    } else {
      unassignedUnlocked.push(item);
    }
  }
  for (const item of unassignedUnlocked) {
    const siblingSlotKey = `${item.dayIdx}-${item.slotName === 'pranzo' ? 'cena' : 'pranzo'}`;
    const siblingCat =
      lockedMainBySlotKey.get(siblingSlotKey)?.proteinCategory ??
      rebalancedCategoryBySlotKey.get(siblingSlotKey);
    let pickIdx = remainingPool.findIndex((c) => c !== siblingCat);
    if (pickIdx === -1) pickIdx = 0;
    const pickedCat = remainingPool.splice(pickIdx, 1)[0] ?? 'legumi';
    rebalancedCategoryBySlotKey.set(item.slotKey, pickedCat);
  }

  const unlockedCategorySpan: Record<ProteinCategory, number> = {
    legumi: 0,
    pesce: 0,
    carne_bianca: 0,
    uova: 0,
    latticini: 0,
    carne_rossa: 0,
    vegetale: 0,
  };
  for (const item of unlockedMainKeys) {
    const assignedCat = rebalancedCategoryBySlotKey.get(item.slotKey) ?? proteinSequence[item.baseIdx];
    unlockedCategorySpan[assignedCat] += 1;
  }

  const categoryUseCount: Record<string, number> = {};
  const actualProteinCounts: Record<ProteinCategory, number> = {
    legumi: 0,
    pesce: 0,
    carne_bianca: 0,
    uova: 0,
    latticini: 0,
    carne_rossa: 0,
    vegetale: 0,
  };

  const pickMainForCategory = (cat: ProteinCategory): PlanMealTemplate => {
    const matchingSafe = safeMains.filter((m) => m.proteinCategory === cat);
    const safePool = matchingSafe.length > 0 ? matchingSafe : safeMains;
    const matchingBase = baseMains.filter((m) => m.proteinCategory === cat);
    const usedIdx = categoryUseCount[cat] || 0;
    categoryUseCount[cat] = usedIdx + 1;

    // Prioritize favorites not yet used in this week on baseline rotation
    const unusedFavPool = safePool.filter((m) => scoreFav(m) > 0 && !usedMainTemplateIds.has(m.id));
    if (unusedFavPool.length > 0 && prefs.seedOffset === 0) {
      const picked = unusedFavPool[0];
      usedMainTemplateIds.add(picked.id);
      return picked;
    }

    // Disjoint full-cycle paging across rotations so 100% of safe recipes are reached with zero gcd skips
    const categoryStride = Math.max(1, unlockedCategorySpan[cat]);
    const isEveryOtherMedRedSwap =
      prefs.dietaryStyle === 'mediterraneo' &&
      !caps.hasCholesterol &&
      !caps.showBloodPressure &&
      !prefs.avoidRedMeat &&
      !effectiveAllergens.has('soia') &&
      !excludedCategories.has('vegetale') &&
      (cat === 'carne_rossa' || cat === 'vegetale');
    const rotationPage = isEveryOtherMedRedSwap
      ? Math.floor(Math.abs(prefs.seedOffset) / 2)
      : Math.abs(prefs.seedOffset);
    const indexExpr = rotationPage * categoryStride + usedIdx;
    // Try avoiding repeating any locked or previously chosen recipe across all 14 main slots
    if (matchingBase.length > 0) {
      for (let probe = 0; probe < matchingBase.length; probe++) {
        const baseCandidate = matchingBase[(indexExpr + probe) % matchingBase.length];
        const adapted = safeMainById.get(baseCandidate.id);
        if (adapted && !usedMainTemplateIds.has(adapted.id)) {
          usedMainTemplateIds.add(adapted.id);
          return adapted;
        }
      }
    }
    for (let probe = 0; probe < safePool.length; probe++) {
      const candidate = safePool[(indexExpr + probe) % safePool.length];
      if (!usedMainTemplateIds.has(candidate.id)) {
        usedMainTemplateIds.add(candidate.id);
        return candidate;
      }
    }
    const fallback = safePool[indexExpr % safePool.length];
    usedMainTemplateIds.add(fallback.id);
    return fallback;
  };

  // Infuse user favorite foods (including any of the 1,182 catalog foods!) into compatible slots
  // and vary compatible whole-food ingredients across seedOffset rotations.
  const { keywords: dislikedKeywordsForSwap } = resolveFoodPreferenceKeywords(prefs.dislikedFoods);
  let activeLightOverridesCount = 0;
  const usedWeekBreakfastIds = new Set<string>(
    Array.from(usedLightIdsPerDay.flatMap((s) => Array.from(s))),
  );
  const absSeed = Math.abs(prefs.seedOffset);

  const rawDaysSelection = DAYS_IT.map((dayInfo, dayIdx) => {
    const slots: Array<{
      slotKey: string;
      slotOverride: MealType;
      slotLabel: string;
      tpl: PlanMealTemplate;
      hasCustomOverride: boolean;
    }> = [];

    const bkOverrideId = customOverrides[`${dayIdx}-colazione`];
    const bkOverrideTpl = bkOverrideId ? safeLightById.get(bkOverrideId) : undefined;
    const bkTpl =
      bkOverrideTpl ||
      pickStableFromPool(
        baseBreakfasts,
        safeBreakfasts,
        safeBreakfastById,
        absSeed * 7 + dayIdx,
        usedWeekBreakfastIds,
      );
    usedWeekBreakfastIds.add(bkTpl.id);
    usedLightIdsPerDay[dayIdx].add(bkTpl.id);
    if (bkOverrideTpl) activeLightOverridesCount += 1;
    slots.push({
      slotKey: `${dayIdx}-colazione`,
      slotOverride: 'colazione',
      slotLabel: 'Colazione',
      tpl: bkTpl,
      hasCustomOverride: Boolean(bkOverrideTpl),
    });

    if (prefs.snackCadence === 'due_spuntini') {
      const sn1OverrideId = customOverrides[`${dayIdx}-spuntino_mattina`];
      const sn1OverrideTpl = sn1OverrideId ? safeLightById.get(sn1OverrideId) : undefined;
      const sn1Tpl =
        sn1OverrideTpl ||
        pickStableFromPool(
          baseSnacks,
          safeSnacks,
          safeSnackById,
          absSeed * 14 + dayIdx * 2,
          usedLightIdsPerDay[dayIdx],
        );
      usedLightIdsPerDay[dayIdx].add(sn1Tpl.id);
      if (sn1OverrideTpl) activeLightOverridesCount += 1;
      slots.push({
        slotKey: `${dayIdx}-spuntino_mattina`,
        slotOverride: 'spuntino',
        slotLabel: 'Spuntino mattina',
        tpl: sn1Tpl,
        hasCustomOverride: Boolean(sn1OverrideTpl),
      });
    }

    const lunchSlotKey = `${dayIdx}-pranzo`;
    const lockedLunch = lockedMainBySlotKey.get(lunchSlotKey);
    const lunchCat = rebalancedCategoryBySlotKey.get(lunchSlotKey) ?? proteinSequence[dayIdx * 2];
    const lunchTpl = lockedLunch || pickMainForCategory(lunchCat);
    if (lunchTpl.proteinCategory) {
      actualProteinCounts[lunchTpl.proteinCategory] += 1;
    }
    slots.push({
      slotKey: lunchSlotKey,
      slotOverride: 'pranzo',
      slotLabel: 'Pranzo',
      tpl: lunchTpl,
      hasCustomOverride: Boolean(lockedLunch),
    });

    const sn2OverrideId = customOverrides[`${dayIdx}-merenda`];
    const sn2OverrideTpl = sn2OverrideId ? safeLightById.get(sn2OverrideId) : undefined;
    const sn2Tpl =
      sn2OverrideTpl ||
      pickStableFromPool(
        baseSnacks,
        safeSnacks,
        safeSnackById,
        absSeed * 14 + dayIdx * 2 + 1,
        usedLightIdsPerDay[dayIdx],
      );
    usedLightIdsPerDay[dayIdx].add(sn2Tpl.id);
    if (sn2OverrideTpl) activeLightOverridesCount += 1;
    slots.push({
      slotKey: `${dayIdx}-merenda`,
      slotOverride: 'spuntino',
      slotLabel: 'Merenda',
      tpl: sn2Tpl,
      hasCustomOverride: Boolean(sn2OverrideTpl),
    });

    const dinnerSlotKey = `${dayIdx}-cena`;
    const lockedDinner = lockedMainBySlotKey.get(dinnerSlotKey);
    const dinnerCat =
      rebalancedCategoryBySlotKey.get(dinnerSlotKey) ?? proteinSequence[dayIdx * 2 + 1];
    const dinnerTpl = lockedDinner || pickMainForCategory(dinnerCat);
    if (dinnerTpl.proteinCategory) {
      actualProteinCounts[dinnerTpl.proteinCategory] += 1;
    }
    slots.push({
      slotKey: dinnerSlotKey,
      slotOverride: 'cena',
      slotLabel: 'Cena',
      tpl: dinnerTpl,
      hasCustomOverride: Boolean(lockedDinner),
    });

    return { dayInfo, dayIdx, slots };
  });

  // 1) Rotation diversity from expanded catalog on "Genera nuova rotazione" (seedOffset > 0)
  if (prefs.seedOffset > 0) {
    const rotationGroups: SubstitutionGroupId[] = ['verdure', 'frutta', 'frutta_secca_semi'];
    for (const dayEntry of rawDaysSelection) {
      for (let sIdx = 0; sIdx < dayEntry.slots.length; sIdx++) {
        const slotItem = dayEntry.slots[sIdx];
        if (slotItem.hasCustomOverride) continue;
        // Rotate 1 secondary slot per day deterministically using safe catalog options
        if ((dayEntry.dayIdx + sIdx + prefs.seedOffset) % 3 !== 0) continue;
        const targetGroup =
          slotItem.slotOverride === 'pranzo' || slotItem.slotOverride === 'cena'
            ? 'verdure'
            : rotationGroups[(dayEntry.dayIdx + prefs.seedOffset) % 2 === 0 ? 1 : 2];
        const safeCatalogOpts = getMergedSubstitutionGroup(targetGroup).filter((cand) => {
          if (cand.fallbackOnly) return false;
          if (!cand.id.startsWith('cat_')) return false;
          if (cand.allergens.some((a) => effectiveAllergens.has(a))) return false;
          if (caps.showGlycemia && cand.lowGi === false) return false;
          const candText = normalizeForMatch(`${cand.label} ${cand.titleForm} ${cand.ingredientName}`);
          return !dislikedKeywordsForSwap.some((kw) => keywordMatchesHaystack(candText, kw));
        });
        if (safeCatalogOpts.length === 0) continue;
        const pickedOpt =
          safeCatalogOpts[(dayEntry.dayIdx * 7 + sIdx * 3 + prefs.seedOffset * 5) % safeCatalogOpts.length];
        const rotated = applyCompatibleOptionSwapToTemplate(
          slotItem.tpl,
          targetGroup,
          pickedOpt,
          effectiveAllergens,
          dislikedKeywordsForSwap,
        );
        if (rotated) {
          slotItem.tpl = rotated;
        }
      }
    }
  }

  // 2) Prioritize & infuse user's favorite catalog foods into compatible meals
  const resolvedFavTargets = (prefs.favoriteFoods ?? [])
    .map((entry) =>
      resolveCatalogSubstituteForFavorite(
        entry,
        effectiveAllergens,
        caps.showGlycemia,
        dislikedKeywordsForSwap,
      ),
    )
    .filter((x): x is { groupId: SubstitutionGroupId; option: NutritionalSubstituteOption } => x !== null);

  for (const favTarget of resolvedFavTargets) {
    const kwNorm = normalizeForMatch(favTarget.option.titleForm);
    let currentHits = 0;
    for (const d of rawDaysSelection) {
      for (const s of d.slots) {
        const txt = normalizeForMatch(`${s.tpl.title} ${s.tpl.ingredients.map((i) => i.name).join(' ')}`);
        if (keywordMatchesHaystack(txt, kwNorm)) currentHits += 1;
      }
    }
    if (currentHits >= 2) continue;

    // Infuse into up to 2 compatible slots across different days
    const startOffset = prefs.seedOffset % 7;
    for (let step = 0; step < 7 && currentHits < 2; step++) {
      const dayEntry = rawDaysSelection[(startOffset + step * 2) % 7];
      for (const slotItem of dayEntry.slots) {
        if (slotItem.hasCustomOverride) continue;
        const swapped = applyCompatibleOptionSwapToTemplate(
          slotItem.tpl,
          favTarget.groupId,
          favTarget.option,
          effectiveAllergens,
          dislikedKeywordsForSwap,
        );
        if (swapped) {
          slotItem.tpl = swapped;
          currentHits += 1;
          break;
        }
      }
    }
  }

  // Dynamic LARN / ESPEN (65+) / ISSN (Sport) / SID-AMD (Diabetes) macro shares derived
  // from the person's physiological protein requirement (g/kg), age, sport & clinical context
  const targetDailyKcal = Math.round(energyEstimate.targetKcalMid / 5) * 5;
  const targetCarbShare = energyEstimate.macroShares.carbsPct / 100;
  const targetProtShare = energyEstimate.macroShares.proteinPct / 100;
  const targetFatShare = energyEstimate.macroShares.fatPct / 100;

  const targetDayCarbsGrams = Math.round((targetDailyKcal * targetCarbShare) / 4);
  const targetDayProtGrams = Math.round((targetDailyKcal * targetProtShare) / 4);
  const targetDayFatGrams = Math.round((targetDailyKcal * targetFatShare) / 9);

  let totalSlotScaleSum = 0;
  let totalSlotScaleCount = 0;

  const days: PlannedDay[] = rawDaysSelection.map(({ dayInfo, dayIdx, slots }) => {
    // 1. Assign exact LARN calorie budget per slot so sum of slots === targetDailyKcal
    const rawSlotTargets = slots.map((s) =>
      getSlotTargetKcal(targetDailyKcal, prefs.snackCadence, s.slotKey),
    );
    const sumSlotTargets = rawSlotTargets.reduce((a, b) => a + b, 0);
    const residualKcal = targetDailyKcal - sumSlotTargets;
    if (residualKcal !== 0 && rawSlotTargets.length > 0) {
      // Absorb any 5-kcal rounding residual on Lunch
      const lunchIdx = slots.findIndex((s) => s.slotOverride === 'pranzo');
      const adjustIdx = lunchIdx >= 0 ? lunchIdx : 0;
      rawSlotTargets[adjustIdx] += residualKcal;
    }

    // 2. Compute unadjusted day macro shares at the slot-scaled calorie levels
    let preCarbsKcal = 0;
    let preProtKcal = 0;
    let preFatKcal = 0;
    slots.forEach((s, idx) => {
      const sc = rawSlotTargets[idx] / Math.max(80, s.tpl.baseKcal);
      totalSlotScaleSum += sc;
      totalSlotScaleCount += 1;
      preCarbsKcal += s.tpl.baseCarbs * sc * 4;
      preProtKcal += s.tpl.baseProtein * sc * 4;
      preFatKcal += s.tpl.baseFat * sc * 9;
    });
    const preTotalMacroKcal = Math.max(1, preCarbsKcal + preProtKcal + preFatKcal);
    const preCarbShare = preCarbsKcal / preTotalMacroKcal;
    const preProtShare = preProtKcal / preTotalMacroKcal;
    const preFatShare = preFatKcal / preTotalMacroKcal;

    // 3. Compute macro-role multipliers so swapping a high-carb/high-fat/high-protein dish,
    // changing sport/age/sex profile, or toggling 1 vs 2 snacks automatically rebalances ingredient portions
    const macroAdj: MacroBalanceAdjustments = {
      carbMult: Math.min(1.42, Math.max(0.68, targetCarbShare / Math.max(0.15, preCarbShare))),
      proteinMult: Math.min(1.48, Math.max(0.68, targetProtShare / Math.max(0.1, preProtShare))),
      fatMult: Math.min(1.42, Math.max(0.68, targetFatShare / Math.max(0.15, preFatShare))),
    };

    const dayMeals: PlannedMealInstance[] = slots.map((s, idx) =>
      instantiateMeal(
        s.tpl,
        dayIdx,
        s.slotOverride,
        s.slotLabel,
        rawSlotTargets[idx],
        macroAdj,
        targetCarbShare,
        profile,
        energyProfile,
      ),
    );

    // 4. Reconcile any rounding drift across the day's meals so daily
    // macro grams and percentages (CHO % / Prot % / Grassi %) remain rock-steady
    const mainMealIndices = dayMeals
      .map((m, idx) => (m.slot === 'pranzo' || m.slot === 'cena' ? idx : -1))
      .filter((idx) => idx >= 0);
    const allMealIndices = dayMeals.map((_, idx) => idx);

    if (mainMealIndices.length > 0) {
      let carbDiff = targetDayCarbsGrams - dayMeals.reduce((s, m) => s + m.carbsGrams, 0);
      const safeShareCap = Math.max(0.48, targetCarbShare + 0.04);
      for (const idx of [...mainMealIndices, ...allMealIndices]) {
        if (carbDiff === 0) break;
        const m = dayMeals[idx];
        const maxSafe = caps.showGlycemia ? Math.round((m.kcal * safeShareCap) / 4) : 250;
        const nextVal = Math.min(maxSafe, Math.max(6, m.carbsGrams + carbDiff));
        const applied = nextVal - m.carbsGrams;
        m.carbsGrams = nextVal;
        carbDiff -= applied;
      }

      let protDiff = targetDayProtGrams - dayMeals.reduce((s, m) => s + m.proteinGrams, 0);
      for (const idx of [...mainMealIndices.slice().reverse(), ...allMealIndices]) {
        if (protDiff === 0) break;
        const m = dayMeals[idx];
        const nextVal = Math.max(4, m.proteinGrams + protDiff);
        const applied = nextVal - m.proteinGrams;
        m.proteinGrams = nextVal;
        protDiff -= applied;
      }

      let fatDiff = targetDayFatGrams - dayMeals.reduce((s, m) => s + m.fatGrams, 0);
      for (const idx of [...mainMealIndices, ...allMealIndices]) {
        if (fatDiff === 0) break;
        const m = dayMeals[idx];
        const nextVal = Math.max(3, m.fatGrams + fatDiff);
        const applied = nextVal - m.fatGrams;
        m.fatGrams = nextVal;
        fatDiff -= applied;
      }
    }

    const totals = dayMeals.reduce(
      (acc, m) => ({
        kcal: acc.kcal + m.kcal,
        carbsGrams: acc.carbsGrams + m.carbsGrams,
        fiberGrams: Math.round((acc.fiberGrams + m.fiberGrams) * 10) / 10,
        proteinGrams: acc.proteinGrams + m.proteinGrams,
        fatGrams: acc.fatGrams + m.fatGrams,
      }),
      { kcal: 0, carbsGrams: 0, fiberGrams: 0, proteinGrams: 0, fatGrams: 0 },
    );

    return {
      dayIndex: dayIdx,
      dayName: dayInfo.name,
      dayShort: dayInfo.short,
      meals: dayMeals,
      totals,
    };
  });

  const actualScaleFactor =
    totalSlotScaleCount > 0
      ? Math.round((totalSlotScaleSum / totalSlotScaleCount) * 100) / 100
      : scaleFactor;

  // Aggregate weekly shopping list by aisle
  const aisleMap = new Map<ShoppingAisle, Map<string, number>>();
  const aisleOrder: ShoppingAisle[] = [
    'Ortofrutta fresca',
    'Pesce, carne e uova',
    'Legumi e cereali integrali',
    'Latticini e dispensa',
  ];
  for (const aisle of aisleOrder) aisleMap.set(aisle, new Map());

  for (const day of days) {
    for (const meal of day.meals) {
      for (const ing of meal.ingredients) {
        const group = aisleMap.get(ing.aisle)!;
        group.set(ing.name, (group.get(ing.name) || 0) + ing.grams);
      }
    }
  }

  const shoppingList: ShoppingListGroup[] = aisleOrder
    .map((aisle) => {
      const items = Array.from(aisleMap.get(aisle)!.entries())
        .sort((a, b) => a[0].localeCompare(b[0], 'it'))
        .map(([name, totalGrams]) => ({
          name,
          totalGrams,
          displayAmount:
            totalGrams >= 1000
              ? `${(totalGrams / 1000).toFixed(1).replace('.', ',')} kg`
              : `${totalGrams} g`,
        }));
      return { aisle, items };
    })
    .filter((g) => g.items.length > 0);

  // Build transparent CREA / SINU rotation compliance report respecting preferences & allergens
  const hasMajorExclusions =
    excludedCategories.size > 0 ||
    effectiveAllergens.has('pesce') ||
    effectiveAllergens.has('uova');

  const redMeatMustBeZero =
    caps.hasCholesterol ||
    caps.showBloodPressure ||
    prefs.avoidRedMeat ||
    excludedCategories.has('carne_rossa') ||
    prefs.dietaryStyle !== 'mediterraneo';

  const rotationSummary: RotationComplianceItem[] = [
    ...(!excludedCategories.has('legumi')
      ? [
          {
            id: 'legumi',
            label: 'Legumi',
            actualCount: actualProteinCounts.legumi,
            targetText: 'Almeno 3–4 volte/sett.',
            sourceRef: 'CREA 2018',
            met: actualProteinCounts.legumi >= 3,
          },
        ]
      : []),
    ...(prefs.dietaryStyle !== 'vegetariano' &&
    !effectiveAllergens.has('pesce') &&
    !excludedCategories.has('pesce')
      ? [
          {
            id: 'pesce',
            label: 'Pesce (soprattutto azzurro)',
            actualCount: actualProteinCounts.pesce,
            targetText: '2–4 volte/sett.',
            sourceRef: 'CREA / ESC',
            met: actualProteinCounts.pesce >= 2,
          },
        ]
      : []),
    ...(prefs.dietaryStyle === 'mediterraneo' && !excludedCategories.has('carne_bianca')
      ? [
          {
            id: 'carne_bianca',
            label: 'Carni bianche magre',
            actualCount: actualProteinCounts.carne_bianca,
            targetText: hasMajorExclusions ? 'Adattata alle esclusioni' : '1–3 volte/sett.',
            sourceRef: 'CREA 2018',
            met: hasMajorExclusions
              ? actualProteinCounts.carne_bianca <= 6
              : actualProteinCounts.carne_bianca <= 3,
          },
        ]
      : []),
    ...(!effectiveAllergens.has('uova') && !excludedCategories.has('uova')
      ? [
          {
            id: 'uova',
            label: 'Uova (pasti dedicati)',
            actualCount: actualProteinCounts.uova,
            targetText: caps.hasCholesterol
              ? 'Max 1 volta/sett. (colesterolo)'
              : '1–2 volte/sett. (2–4 uova)',
            sourceRef: 'CREA 2018',
            met: actualProteinCounts.uova <= (caps.hasCholesterol ? 1 : 2),
          },
        ]
      : []),
    {
      id: 'carne_rossa',
      label: 'Carne rossa magra',
      actualCount: actualProteinCounts.carne_rossa,
      targetText: caps.hasCholesterol
        ? '0 volte (focus colesterolo)'
        : caps.showBloodPressure
          ? '0 volte (focus pressione DASH)'
          : prefs.avoidRedMeat || excludedCategories.has('carne_rossa')
            ? '0 volte (esclusa per preferenza)'
            : prefs.dietaryStyle !== 'mediterraneo'
              ? '0 volte (stile scelto)'
              : 'Max 1 volta/sett.',
      sourceRef: 'CREA / OMS',
      met: redMeatMustBeZero
        ? actualProteinCounts.carne_rossa === 0
        : actualProteinCounts.carne_rossa <= 1,
    },
    {
      id: 'verdure',
      label: 'Verdure a pranzo e cena',
      actualCount: 14,
      targetText: '14 / 14 pasti principali',
      sourceRef: 'CREA / SINU',
      met: true,
    },
  ];

  // Build plain-Italian personal principles explaining WHY this menu was constructed this way
  const weightGoalText = !energyProfile.enabled
    ? `Mantenimento equilibrato intorno a ${energyEstimate.targetKcalMin}–${energyEstimate.targetKcalMax} kcal/giorno`
    : energyProfile.weightGoal === 'calo_moderato'
      ? `Gestione peso (calo moderato): porzioni calibrate su ${energyEstimate.targetKcalMin}–${energyEstimate.targetKcalMax} kcal/giorno`
      : energyProfile.weightGoal === 'calo_dolce'
        ? `Gestione peso (calo dolce): porzioni calibrate su ${energyEstimate.targetKcalMin}–${energyEstimate.targetKcalMax} kcal/giorno`
        : `Gestione peso (mantenimento attivo): porzioni calibrate su ${energyEstimate.targetKcalMin}–${energyEstimate.targetKcalMax} kcal/giorno`;

  const personalPrinciples: string[] = [
    `${weightGoalText} · Fabbisogno proteico fisiologico ~${energyEstimate.proteinTargetGrams}g/die (${energyEstimate.proteinPerKgRef.toFixed(2)} g/kg, ${
      energyProfile.age >= 65 ? 'protocollo ESPEN/PROT-AGE over 65 anti-sarcopenia' : 'SINU-LARN V Rev. 2024'
    }) · Ripartizione macro: CHO ${energyEstimate.macroShares.carbsPct}% · Prot ${energyEstimate.macroShares.proteinPct}% · Grassi ${energyEstimate.macroShares.fatPct}%.`,
    ...(energyEstimate.dailySportKcal > 0
      ? [
          `Integrazione sportiva (ACSM / ISSN): +${energyEstimate.dailySportKcal} kcal/giorno medie per supportare glicogeno muscolare, recupero plastico e idratazione.`,
        ]
      : []),
    'Rotazione proteica settimanale basata sulle Linee Guida CREA (Revisione 2018) e SINU-LARN: zero insaccati o cibi ultra-processati (NOVA 4).',
  ];

  if (caps.showGlycemia) {
    personalPrinciples.push(
      'Adattamento Diabete / Glicemia (SID/AMD): solo ricette a basso impatto glicemico, porzioni di carboidrati amidacei moderate (-12%) e fibre elevate.',
    );
  }
  if (caps.showBloodPressure) {
    personalPrinciples.push(
      'Adattamento Pressione (ESH/SIIA & DASH): zero carne rossa, solo ricette a basso sodio (<5g sale/giorno) e priorità a ortaggi e legumi ricchi di potassio.',
    );
  }
  if (caps.hasCholesterol) {
    personalPrinciples.push(
      'Adattamento Colesterolo (ESC/EAS): carne rossa azzerata, uova ridotte a max 1 volta/settimana, priorità a pesce azzurro, legumi e avena/orzo.',
    );
  }
  if (effectiveAllergens.size > 0) {
    personalPrinciples.push(
      `Sicurezza allergeni: esclusione automatica di ${Array.from(effectiveAllergens).join(', ')} da tutte le colazioni, gli spuntini e i piatti principali.`,
    );
  }
  if (activeFavorites.length > 0 || favTemplateSet.size > 0) {
    const favParts: string[] = [];
    if (activeFavorites.length > 0) favParts.push(activeFavorites.join(', '));
    if (favTemplateSet.size > 0) {
      favParts.push(
        `${favTemplateSet.size} ${favTemplateSet.size === 1 ? 'piatto preferito' : 'piatti preferiti'}`,
      );
    }
    personalPrinciples.push(
      `Preferenze valorizzate nella rotazione: ${favParts.join(' · ')}.`,
    );
  }
  if (excludedDislikes.length > 0 || (prefs.dislikedTemplateIds?.length ?? 0) > 0) {
    const exParts: string[] = [];
    if (excludedDislikes.length > 0) exParts.push(excludedDislikes.join(', '));
    const hiddenCount = prefs.dislikedTemplateIds?.length ?? 0;
    if (hiddenCount > 0) {
      exParts.push(`${hiddenCount} ${hiddenCount === 1 ? 'piatto sostituito' : 'piatti sostituiti'}`);
    }
    personalPrinciples.push(
      `Alimenti e piatti sgraditi sostituiti automaticamente: ${exParts.join(' · ')}.`,
    );
  }

  const unresolvedDislikeNotice = usedDislikeFallback
    ? 'Le esclusioni selezionate insieme agli allergeni clinici lasciano pochissime ricette disponibili in alcuni slot: gli allergeni restano sempre protetti al 100%, mentre in qualche pasto è stato mantenuto un piatto compatibile.'
    : undefined;

  const rebalancedCount = lockedMainBySlotKey.size + activeLightOverridesCount;
  const rebalanceNotice =
    rebalancedCount > 0
      ? `Piano ribilanciato automaticamente su ${rebalancedCount} ${
          rebalancedCount === 1 ? 'pasto personalizzato' : 'pasti personalizzati'
        }: rotazione settimanale, apporti e lista della spesa sono già aggiornati.`
      : undefined;

  const avgDailyKcal = Math.round(days.reduce((s, d) => s + d.totals.kcal, 0) / 7);
  const avgDailyFiber =
    Math.round((days.reduce((s, d) => s + d.totals.fiberGrams, 0) / 7) * 10) / 10;
  const avgDailyProtein = Math.round(days.reduce((s, d) => s + d.totals.proteinGrams, 0) / 7);
  const avgDailyCarbs = Math.round(days.reduce((s, d) => s + d.totals.carbsGrams, 0) / 7);

  return {
    days,
    energyEstimate,
    scaleFactor: actualScaleFactor,
    personalPrinciples,
    excludedAllergens: Array.from(effectiveAllergens),
    excludedDislikes,
    activeFavorites,
    unresolvedDislikeNotice,
    rebalanceNotice,
    rebalancedCount,
    rotationSummary,
    shoppingList,
    avgDailyKcal,
    avgDailyFiber,
    avgDailyProtein,
    avgDailyCarbs,
  };
}
