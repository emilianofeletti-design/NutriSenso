import type {
  ActivityLevel,
  CreaFoodItem,
  EnergyProfile,
  MealEntry,
  MealNutritionExtra,
  WeightGoal,
} from '../types/nutrition';

export const DEFAULT_ENERGY_PROFILE: EnergyProfile = {
  enabled: false,
  sex: 'donna',
  age: 62,
  heightCm: 165,
  weightKg: 74,
  activityLevel: 'leggero',
  weightGoal: 'calo_dolce',
};

export const ACTIVITY_OPTIONS: Array<{
  id: ActivityLevel;
  label: string;
  description: string;
  factor: number;
}> = [
  {
    id: 'sedentario',
    label: 'Poco attivo',
    description: 'Prevalentemente seduto, pochi spostamenti a piedi',
    factor: 1.2,
  },
  {
    id: 'leggero',
    label: 'Leggermente attivo',
    description: 'Passeggiate quotidiane o lavori domestici leggeri',
    factor: 1.375,
  },
  {
    id: 'moderato',
    label: 'Moderatamente attivo',
    description: 'Camminata sostenuta, bici o ginnastica 3–5 volte/sett.',
    factor: 1.55,
  },
  {
    id: 'attivo',
    label: 'Molto attivo',
    description: 'Attività fisica intensa quasi ogni giorno',
    factor: 1.725,
  },
];

export const WEIGHT_GOAL_OPTIONS: Array<{
  id: WeightGoal;
  label: string;
  description: string;
  requestedDeficit: number;
}> = [
  {
    id: 'mantenimento',
    label: 'Mantenimento',
    description: 'Mantenere il peso stabile con pasti equilibrati',
    requestedDeficit: 0,
  },
  {
    id: 'calo_dolce',
    label: 'Calo dolce (−300 kcal)',
    description: 'Ritmo sereno e sostenibile, ideale anche sopra i 65 anni',
    requestedDeficit: 300,
  },
  {
    id: 'calo_moderato',
    label: 'Calo graduale (−450 kcal)',
    description: 'Per adulti in sovrappeso, sempre con pasti sazianti',
    requestedDeficit: 450,
  },
];

export interface EnergyEstimate {
  bmi: number;
  bmiCategory: 'sottopeso' | 'normopeso' | 'sovrappeso' | 'obesita';
  bmiLabel: string;
  bmrKcal: number;
  tdeeKcal: number;
  appliedDeficit: number;
  targetKcalMid: number;
  targetKcalMin: number;
  targetKcalMax: number;
  proteinTargetGrams: number;
  safetyNote: string;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Deterministic energy & BMI estimator using the validated Mifflin-St Jeor equation
 * with strict clinical safety floors and senior muscle-preservation guardrails.
 */
export function calculateEnergyEstimate(profile: EnergyProfile): EnergyEstimate {
  const age = clamp(Math.round(profile.age), 18, 100);
  const heightCm = clamp(profile.heightCm, 120, 220);
  const weightKg = clamp(profile.weightKg, 35, 220);
  const heightM = heightCm / 100;

  const bmi = Math.round((weightKg / (heightM * heightM)) * 10) / 10;

  let bmiCategory: EnergyEstimate['bmiCategory'] = 'normopeso';
  let bmiLabel = 'Normopeso';
  if (bmi < 18.5) {
    bmiCategory = 'sottopeso';
    bmiLabel = 'Sottopeso';
  } else if (bmi < 25) {
    bmiCategory = 'normopeso';
    bmiLabel = 'Normopeso';
  } else if (bmi < 30) {
    bmiCategory = 'sovrappeso';
    bmiLabel = 'Sovrappeso';
  } else {
    bmiCategory = 'obesita';
    bmiLabel = 'Obesità (consigliato confronto medico)';
  }

  // Mifflin-St Jeor BMR
  const bmrRaw =
    profile.sex === 'uomo'
      ? 10 * weightKg + 6.25 * heightCm - 5 * age + 5
      : 10 * weightKg + 6.25 * heightCm - 5 * age - 161;
  const bmrKcal = Math.max(950, Math.round(bmrRaw));

  const activityFactor =
    ACTIVITY_OPTIONS.find((a) => a.id === profile.activityLevel)?.factor ?? 1.375;
  const tdeeKcal = Math.round(bmrKcal * activityFactor);

  const requestedDeficit =
    WEIGHT_GOAL_OPTIONS.find((g) => g.id === profile.weightGoal)?.requestedDeficit ?? 0;

  const minSafeFloor = profile.sex === 'uomo' ? 1500 : 1250;

  // Clinical guardrails: never push deficit if underweight, cap deficit for 65+ or normoweight
  let effectiveDeficit = requestedDeficit;
  let safetyNote =
    'Stima educativa (formula Mifflin-St Jeor): usala come bussola serena, senza ossessioni. Per un piano dimagrante personalizzato confrontati con il tuo medico o nutrizionista.';

  if (bmiCategory === 'sottopeso') {
    effectiveDeficit = 0;
    safetyNote =
      'Con un IMC sotto 18,5 il calo di peso non è indicato: il calcolo resta in mantenimento. Parlane con il tuo medico per un supporto nutrizionale adeguato.';
  } else if (age >= 65 && requestedDeficit > 300) {
    effectiveDeficit = 300;
    safetyNote =
      'Sopra i 65 anni le linee guida CREA consigliano di evitare diete restrittive: abbiamo moderato automaticamente il deficit a −300 kcal per proteggere forza e massa muscolare.';
  } else if (age >= 65 && requestedDeficit > 0) {
    safetyNote =
      'Sopra i 65 anni punta a un calo molto dolce curando bene proteine (pesce, legumi, uova, latticini) e passeggiate regolari per preservare i muscoli.';
  } else if (bmiCategory === 'normopeso' && requestedDeficit > 250) {
    effectiveDeficit = 200;
    safetyNote =
      'Il tuo IMC rientra già nella fascia normopeso: abbiamo mantenuto un margine molto lieve. Punta soprattutto su qualità mediterranea e movimento.';
  } else if (bmiCategory === 'obesita') {
    safetyNote =
      'Anche una riduzione graduale del 5–10% del peso porta grandi benefici a glicemia, pressione e articolazioni. Condividi sempre il percorso con il tuo medico o diabetologo.';
  }

  const rawTarget = Math.max(minSafeFloor, tdeeKcal - effectiveDeficit);
  // Round to nearest 10 kcal for clean readability
  const targetKcalMid = Math.round(rawTarget / 10) * 10;
  const targetKcalMin = Math.max(minSafeFloor, targetKcalMid - 70);
  const targetKcalMax = targetKcalMid + 70;
  const appliedDeficit = Math.max(0, tdeeKcal - targetKcalMid);

  // Protective daily protein target using adjusted reference weight when BMI > 27
  const idealWeightKg = 23 * heightM * heightM;
  const referenceWeight =
    bmi > 27 ? idealWeightKg + 0.25 * (weightKg - idealWeightKg) : weightKg;
  const proteinPerKg = age >= 65 ? 1.1 : 0.95;
  const proteinTargetGrams = Math.round(clamp(referenceWeight * proteinPerKg, 45, 130));

  return {
    bmi,
    bmiCategory,
    bmiLabel,
    bmrKcal,
    tdeeKcal,
    appliedDeficit,
    targetKcalMid,
    targetKcalMin,
    targetKcalMax,
    proteinTargetGrams,
    safetyNote,
  };
}

export function calculateFoodKcalPer100g(food: Pick<CreaFoodItem, 'carbsPer100g' | 'proteinPer100g' | 'fatPer100g'>): number {
  return Math.round(food.carbsPer100g * 4 + food.proteinPer100g * 4 + food.fatPer100g * 9);
}

export function calculateMacroKcal(carbs: number, protein: number, fat: number): number {
  return Math.max(0, Math.round(carbs * 4 + protein * 4 + fat * 9));
}

/**
 * Returns saved exact kcal for a logged meal, or a sensible deterministic fallback
 * for legacy/cloud-synced meals that only store carbs/fiber/creaGroups.
 */
export function resolveMealKcal(
  meal: MealEntry,
  nutritionMap: Record<string, MealNutritionExtra>,
): number {
  const saved = nutritionMap[meal.id];
  if (saved && Number.isFinite(saved.kcal) && saved.kcal > 0) {
    return Math.round(saved.kcal);
  }
  // Fallback estimate from stored carbs + CREA food groups present
  let estProtein = 8;
  let estFat = 6;
  if (meal.creaGroups.includes('pesce') || meal.creaGroups.includes('proteine')) {
    estProtein += 20;
    estFat += 6;
  }
  if (meal.creaGroups.includes('legumi')) {
    estProtein += 9;
    estFat += 2;
  }
  if (meal.creaGroups.includes('latticini')) {
    estProtein += 10;
    estFat += 5;
  }
  if (meal.creaGroups.includes('olio_evo')) {
    estFat += 10;
  }
  if (meal.creaGroups.includes('frutta_secca')) {
    estProtein += 4;
    estFat += 13;
  }
  if (meal.creaGroups.includes('dolci_snack') || meal.novaGroup === 4) {
    estFat += 10;
  }
  if (meal.mealType === 'spuntino' && meal.carbsGrams < 25) {
    estProtein = Math.min(estProtein, 10);
    estFat = Math.min(estFat, 9);
  }
  return calculateMacroKcal(meal.carbsGrams, estProtein, estFat);
}
