import {
  ALLERGEN_CATALOG,
  HEALTH_CONDITIONS,
  MINDFUL_GOALS,
} from '../data/italianFoods';
import { calculateFoodKcalPer100g } from './energyCalculator';
import type { ProfileCapabilities } from './profileCapabilities';
import type { MealType, UserProfile } from '../types/nutrition';

export function stripDiacriticsLower(text = ''): string {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateKey(): string {
  return toLocalDateKey(new Date());
}

export function getLocalDateTimeValue(dateInput?: string | Date): string {
  const parsed = dateInput ? new Date(dateInput) : new Date();
  const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const trimmed = str.trimStart();
  const isFormulaPrefix =
    typeof value === 'string' &&
    /^[=+\-@\t\r]/.test(trimmed) &&
    !/^-\d+(?:[.,]\d+)?$/.test(trimmed);
  const safe = isFormulaPrefix ? `'${str}` : str;
  if (/[",\n\r;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function sortByIsoDateDesc<T>(list: T[], getDate: (item: T) => string): T[] {
  return [...list].sort(
    (a, b) => new Date(getDate(b)).getTime() - new Date(getDate(a)).getTime(),
  );
}

export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  colazione: 'Colazione',
  pranzo: 'Pranzo',
  cena: 'Cena',
  spuntino: 'Spuntino',
};

export const MEAL_TYPE_OPTIONS: Array<{ id: MealType; label: string }> = [
  { id: 'colazione', label: 'Colazione' },
  { id: 'pranzo', label: 'Pranzo' },
  { id: 'cena', label: 'Cena' },
  { id: 'spuntino', label: 'Spuntino' },
];

export function getDefaultMealTypeByHour(date = new Date()): MealType {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return 'colazione';
  if (hour >= 11 && hour < 16) return 'pranzo';
  if (hour >= 19 || hour < 5) return 'cena';
  return 'spuntino';
}

export interface PortionMacroInput {
  carbsPer100g: number;
  fiberPer100g: number;
  sugarsPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  saltPer100g?: number;
  kcalPer100g?: number;
}

export interface PortionMacroSummary {
  grams: number;
  kcalPer100g: number;
  kcal: number;
  carbs: number;
  fiber: number;
  sugars: number;
  protein: number;
  fat: number;
  salt: number;
}

export function computePortionMacros(
  item: PortionMacroInput,
  grams: number,
): PortionMacroSummary {
  const safeGrams = Math.max(0, grams);
  const factor = safeGrams / 100;
  const kcalPer100g =
    typeof item.kcalPer100g === 'number' && item.kcalPer100g > 0
      ? Math.round(item.kcalPer100g)
      : calculateFoodKcalPer100g(item);

  return {
    grams: safeGrams,
    kcalPer100g,
    kcal: Math.round(kcalPer100g * factor),
    carbs: round1(item.carbsPer100g * factor),
    fiber: round1(item.fiberPer100g * factor),
    sugars: round1(item.sugarsPer100g * factor),
    protein: round1(item.proteinPer100g * factor),
    fat: round1(item.fatPer100g * factor),
    salt: Math.round((item.saltPer100g ?? 0) * factor * 100) / 100,
  };
}

export function getProfileBadgeLabels(
  profile: Pick<UserProfile, 'conditions' | 'allergens' | 'goals'>,
  limits?: { conditions?: number; allergens?: number; goals?: number },
): {
  conditionLabels: string[];
  allergenLabels: string[];
  goalLabels: string[];
} {
  const conditionLabels = profile.conditions.map(
    (id) => HEALTH_CONDITIONS.find((c) => c.id === id)?.label || id,
  );
  const allergenLabels = profile.allergens.map(
    (id) => ALLERGEN_CATALOG.find((a) => a.id === id)?.label || id,
  );
  const goalLabels = profile.goals.map(
    (id) => MINDFUL_GOALS.find((g) => g.id === id)?.label || id,
  );

  return {
    conditionLabels:
      typeof limits?.conditions === 'number'
        ? conditionLabels.slice(0, limits.conditions)
        : conditionLabels,
    allergenLabels:
      typeof limits?.allergens === 'number'
        ? allergenLabels.slice(0, limits.allergens)
        : allergenLabels,
    goalLabels:
      typeof limits?.goals === 'number' ? goalLabels.slice(0, limits.goals) : goalLabels,
  };
}

export function buildAdaptiveQuickPrompts(
  capabilities: ProfileCapabilities,
  limit = 4,
): string[] {
  const prompts: string[] = [
    'Come sto andando oggi?',
    'Cosa mangio stasera per restare nei miei obiettivi?',
  ];

  if (capabilities.showGlycemia) {
    prompts.push('Glicemia bassa: cosa faccio subito?');
    if (limit > 4) {
      prompts.push('Posso mangiare pasta o patate?');
    }
  }
  if (capabilities.showBloodPressure) {
    prompts.push('Come va la mia pressione e come ridurre il sale?');
  }
  if (capabilities.hasWeightFocus) {
    prompts.push('Quante kcal dovrei assumere oggi?');
  }
  if (capabilities.hasCholesterol) {
    prompts.push('Quali alimenti aiutano per il colesterolo?');
  }

  for (const fallback of [
    'Idee per un piatto unico equilibrato',
    'Quanta frutta posso mangiare?',
    'Quanta acqua dovrei bere al giorno?',
    'Quante kcal dovrei assumere per il peso?',
  ]) {
    if (prompts.length >= limit) break;
    if (!prompts.includes(fallback)) prompts.push(fallback);
  }

  return prompts.slice(0, limit);
}
