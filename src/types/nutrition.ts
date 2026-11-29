export type NavTab =
  | 'home'
  | 'chat'
  | 'diario'
  | 'piano'
  | 'scanner'
  | 'glicemia'
  | 'pressione'
  | 'profilo';

export type MealType = 'colazione' | 'pranzo' | 'cena' | 'spuntino';
export type QualityTier = 'ottimo' | 'equilibrato' | 'occasionale';
export type GlycemicImpact = 'basso' | 'moderato' | 'alto';
export type GlucoseTrend = 'stabile' | 'salita_lenta' | 'salita_rapida' | 'discesa_lenta' | 'discesa_rapida';
export type GlucoseContext = 'digiuno' | 'pre_pasto' | 'post_pasto_2h' | 'notturno' | 'cgm_continuo' | 'attivita';
export type BloodPressureContext =
  | 'mattina_riposo'
  | 'sera_riposo'
  | 'post_attivita'
  | 'sintomi'
  | 'controllo_medico';
export type BloodPressureArm = 'sinistro' | 'destro';

export type BiologicalSex = 'donna' | 'uomo';
export type ActivityLevel = 'sedentario' | 'leggero' | 'moderato' | 'attivo';
export type WeightGoal = 'mantenimento' | 'calo_dolce' | 'calo_moderato';
export type SportType =
  | 'nessuno'
  | 'camminata_posturale'
  | 'aerobico_endurance'
  | 'forza_pesi'
  | 'misto_squadra';
export type SportSessionsPerWeek = 0 | 2 | 3 | 4 | 5 | 6;
export type SportDurationMinutes = 30 | 45 | 60 | 90;

export type DietaryStyle = 'mediterraneo' | 'pescetariano' | 'vegetariano';
export type SnackCadence = 'due_spuntini' | 'uno_spuntino';

export interface WeeklyPlanPreferences {
  dietaryStyle: DietaryStyle;
  snackCadence: SnackCadence;
  avoidRedMeat: boolean;
  seedOffset: number;
  dislikedFoods?: string[];
  favoriteFoods?: string[];
  dislikedTemplateIds?: string[];
  favoriteTemplateIds?: string[];
}

export interface EnergyProfile {
  enabled: boolean;
  sex: BiologicalSex;
  age: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  weightGoal: WeightGoal;
  sportType?: SportType;
  sportSessionsPerWeek?: SportSessionsPerWeek;
  sportDurationMinutes?: SportDurationMinutes;
}

export interface MealNutritionExtra {
  kcal: number;
  proteinGrams: number;
  fatGrams: number;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  conditions: string[];
  allergens: string[];
  goals: string[];
  glycemicTargetMin: number;
  glycemicTargetMax: number;
  wearableSource: string;
  consentVersion: string;
  consentAcceptedAt: string;
}

export interface MealEntry {
  id: string;
  userId: string;
  title: string;
  mealType: MealType;
  notes: string;
  imageDataUrl: string;
  qualityTier: QualityTier;
  novaGroup: number;
  creaGroups: string[];
  carbsGrams: number;
  fiberGrams: number;
  sugarsGrams: number;
  glycemicImpact: GlycemicImpact;
  satietyLevel: number;
  mindfulContext: string;
  allergenWarnings: string[];
  aiInsight: string;
  eatenAt: string;
}

export interface GlucoseReading {
  id: string;
  userId: string;
  valueMgDl: number;
  trend: GlucoseTrend;
  context: GlucoseContext;
  source: string;
  carbsContextGrams: number;
  note: string;
  recordedAt: string;
}

export interface BloodPressureReading {
  id: string;
  userId: string;
  systolic: number;
  diastolic: number;
  pulse: number;
  context: BloodPressureContext;
  arm: BloodPressureArm;
  note: string;
  recordedAt: string;
}

export interface ChatMessage {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  attachedProductBarcode: string;
  attachedMealTitle: string;
  allergenAlert: string;
  createdAtIso: string;
}

export interface OpenFoodFactsProduct {
  barcode: string;
  name: string;
  brand: string;
  quantity: string;
  servingSize: string;
  imageUrl: string;
  ingredientsText: string;
  novaGroup: number;
  nutriScore: string;
  carbsPer100g: number;
  sugarsPer100g: number;
  fiberPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  saturatedFatPer100g: number;
  saltPer100g: number;
  kcalPer100g: number;
  allergens: string[];
  traces: string[];
  categories: string;
  source: string;
}

export interface ScannedProductRecord {
  id: string;
  userId: string;
  barcode: string;
  name: string;
  brand: string;
  novaGroup: number;
  nutriScore: string;
  carbsPer100g: number;
  sugarsPer100g: number;
  fiberPer100g: number;
  proteinPer100g: number;
  saltPer100g: number;
  allergensFound: string[];
  scannedAtIso: string;
}

export interface CreaFoodItem {
  id: string;
  name: string;
  aliases?: string[];
  category:
    | 'Cereali integrali e Pasta'
    | 'Legumi'
    | 'Verdure e Ortaggi'
    | 'Frutta fresca'
    | 'Pesce e Proteine'
    | 'Latte e Derivati'
    | 'Olio e Frutta secca'
    | 'Dolci, Condimenti e Bevande';
  creaPortionGrams: number;
  creaPortionLabel: string;
  carbsPer100g: number;
  sugarsPer100g: number;
  fiberPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  saltPer100g?: number;
  glycemicIndex: number;
  novaGroup: 1 | 2 | 3 | 4;
  allergens: string[];
  frequencyCrea: string;
  mindfulTip: string;
}

/**
 * Volumetric limits mirrored verbatim from firebase-blueprint.json & firestore.rules
 */
export const SCHEMA_LIMITS = {
  DISPLAY_NAME_MAX: 100,
  CONDITIONS_MAX: 12,
  ALLERGENS_MAX: 16,
  GOALS_MAX: 8,
  WEARABLE_SOURCE_MAX: 60,
  MEAL_TITLE_MAX: 140,
  MEAL_NOTES_MAX: 1000,
  MEAL_IMAGE_MAX: 350000,
  CREA_GROUPS_MAX: 8,
  AI_INSIGHT_MAX: 1200,
  GLUCOSE_NOTE_MAX: 300,
  BP_NOTE_MAX: 300,
  CHAT_CONTENT_MAX: 4000,
  BARCODE_MAX: 32,
  PRODUCT_NAME_MAX: 180,
  PRODUCT_BRAND_MAX: 120,
} as const;
