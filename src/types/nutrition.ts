export type NavTab = 'chat' | 'diario' | 'scanner' | 'glicemia' | 'profilo';

export type MealType = 'colazione' | 'pranzo' | 'cena' | 'spuntino';
export type QualityTier = 'ottimo' | 'equilibrato' | 'occasionale';
export type GlycemicImpact = 'basso' | 'moderato' | 'alto';
export type GlucoseTrend = 'stabile' | 'salita_lenta' | 'salita_rapida' | 'discesa_lenta' | 'discesa_rapida';
export type GlucoseContext = 'digiuno' | 'pre_pasto' | 'post_pasto_2h' | 'notturno' | 'cgm_continuo' | 'attivita';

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
  category:
    | 'Cereali integrali e Pasta'
    | 'Legumi'
    | 'Verdure e Ortaggi'
    | 'Frutta fresca'
    | 'Pesce e Proteine'
    | 'Latte e Derivati'
    | 'Olio e Frutta secca';
  creaPortionGrams: number;
  creaPortionLabel: string;
  carbsPer100g: number;
  sugarsPer100g: number;
  fiberPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  glycemicIndex: number;
  novaGroup: 1 | 2 | 3;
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
  CHAT_CONTENT_MAX: 4000,
  BARCODE_MAX: 32,
  PRODUCT_NAME_MAX: 180,
  PRODUCT_BRAND_MAX: 120,
} as const;
