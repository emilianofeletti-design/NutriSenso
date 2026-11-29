import type {
  ActivityLevel,
  CreaFoodItem,
  EnergyProfile,
  MealEntry,
  MealNutritionExtra,
  SportDurationMinutes,
  SportSessionsPerWeek,
  SportType,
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
  sportType: 'nessuno',
  sportSessionsPerWeek: 0,
  sportDurationMinutes: 45,
};

export const ACTIVITY_OPTIONS: Array<{
  id: ActivityLevel;
  label: string;
  description: string;
  factor: number;
}> = [
  {
    id: 'sedentario',
    label: 'Poco attivo (LAF 1.25)',
    description: 'Lavoro o vita prevalentemente sedentaria, brevi spostamenti',
    factor: 1.25,
  },
  {
    id: 'leggero',
    label: 'Leggermente attivo (LAF 1.38)',
    description: 'Passeggiate quotidiane (5.000–7.500 passi) o lavori domestici',
    factor: 1.38,
  },
  {
    id: 'moderato',
    label: 'Moderatamente attivo (LAF 1.52)',
    description: 'Vita dinamica in piedi o >8.500 passi al giorno regolari',
    factor: 1.52,
  },
  {
    id: 'attivo',
    label: 'Molto attivo (LAF 1.68)',
    description: 'Lavoro fisico intenso o movimento vigoroso quotidiano',
    factor: 1.68,
  },
];

export const SPORT_TYPE_OPTIONS: Array<{
  id: SportType;
  label: string;
  description: string;
  netMets: number;
  baseProteinPerKg: number;
  seniorProteinPerKg: number;
  clinicalRationale: string;
}> = [
  {
    id: 'nessuno',
    label: 'Nessuno sport strutturato',
    description: 'Solo movimento quotidiano spontaneo o passeggiate leggere',
    netMets: 0,
    baseProteinPerKg: 0.95,
    seniorProteinPerKg: 1.15,
    clinicalRationale: 'SINU-LARN 2024 (0.95 g/kg adulto) · ESPEN/PROT-AGE over 65 (1.15 g/kg)',
  },
  {
    id: 'camminata_posturale',
    label: 'Camminata veloce, Yoga, Pilates o Ginnastica dolce',
    description: 'Mobilità articolare, equilibrio, cammino a passo svelto o bici leggera',
    netMets: 3.0,
    baseProteinPerKg: 1.08,
    seniorProteinPerKg: 1.22,
    clinicalRationale: 'OMS / ESPEN: tutela tono muscolare, sensibilità insulinica e mobilità (1.1–1.2 g/kg)',
  },
  {
    id: 'aerobico_endurance',
    label: 'Corsa, Ciclismo, Nuoto o Cardio (Endurance)',
    description: 'Attività aerobica strutturata per cuore, fiato e resistenza',
    netMets: 5.5,
    baseProteinPerKg: 1.28,
    seniorProteinPerKg: 1.32,
    clinicalRationale: 'ACSM / ISSN Endurance: ripristino glicogeno e riparazione miofibrillare (1.25–1.35 g/kg)',
  },
  {
    id: 'forza_pesi',
    label: 'Sala pesi, Calisthenics, Forza o Tonificazione',
    description: 'Esercizio contro resistenza con pesi, elastici o corpo libero',
    netMets: 4.5,
    baseProteinPerKg: 1.5,
    seniorProteinPerKg: 1.45,
    clinicalRationale: 'ISSN / PROT-AGE Resistance: sintesi proteica miofibrillare e contrasto sarcopenia (1.45–1.6 g/kg)',
  },
  {
    id: 'misto_squadra',
    label: 'Sport misto (Tennis, Padel, Calcetto, Circuito, Cross-training)',
    description: 'Alternanza di scatti aerobici, agilità e lavoro muscolare',
    netMets: 5.2,
    baseProteinPerKg: 1.38,
    seniorProteinPerKg: 1.36,
    clinicalRationale: 'ACSM / SINU Sport misti: supporto combinato energetico e plastico (1.35–1.45 g/kg)',
  },
];

export const SPORT_FREQUENCY_OPTIONS: Array<{
  sessions: SportSessionsPerWeek;
  label: string;
}> = [
  { sessions: 0, label: '0 volte/sett.' },
  { sessions: 2, label: '2 volte/sett.' },
  { sessions: 3, label: '3 volte/sett.' },
  { sessions: 4, label: '4 volte/sett.' },
  { sessions: 5, label: '5 volte/sett.' },
  { sessions: 6, label: '6+ volte/sett.' },
];

export const SPORT_DURATION_OPTIONS: Array<{
  minutes: SportDurationMinutes;
  label: string;
}> = [
  { minutes: 30, label: '30 min a seduta' },
  { minutes: 45, label: '45 min a seduta' },
  { minutes: 60, label: '60 min a seduta' },
  { minutes: 90, label: '90 min a seduta' },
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
  dailySportKcal: number;
  tdeeKcal: number;
  appliedDeficit: number;
  targetKcalMid: number;
  targetKcalMin: number;
  targetKcalMax: number;
  proteinTargetGrams: number;
  proteinPerKgRef: number;
  carbsTargetGrams: number;
  fatTargetGrams: number;
  macroShares: {
    carbsPct: number;
    proteinPct: number;
    fatPct: number;
  };
  scientificRationale: string;
  safetyNote: string;
}

export interface ClinicalMacroContext {
  hasDiabetesOrGlycemia?: boolean;
  hasHypertension?: boolean;
  hasCholesterol?: boolean;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Deterministic energy, BMI, and LARN/ESPEN/ISSN/SID macronutrient estimator using:
 * - Mifflin-St Jeor BMR equation
 * - Daily Non-Exercise Activity Thermogenesis (LAF) + Compendium of Physical Activities (METs) for sport
 * - Adjusted body weight when BMI > 27 (ESPEN/SINU obesity protocol)
 * - Age-stratified protein g/kg (SINU-LARN 2024 for adults, ESPEN/PROT-AGE 1.15–1.45 g/kg for 65+, ISSN for strength/endurance)
 * - LARN V Rev. AMDR constraints (CHO 45–60% or 40–45% in T2D/SID-AMD; Fat 25–35%; Protein 14–26% derived from physiological g/kg)
 */
export function calculateEnergyEstimate(
  profile: EnergyProfile,
  clinical?: ClinicalMacroContext,
): EnergyEstimate {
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

  // 1. Mifflin-St Jeor BMR
  const bmrRaw =
    profile.sex === 'uomo'
      ? 10 * weightKg + 6.25 * heightCm - 5 * age + 5
      : 10 * weightKg + 6.25 * heightCm - 5 * age - 161;
  const bmrKcal = Math.max(950, Math.round(bmrRaw));

  // 2. Adjusted reference weight when BMI > 27 (prevents overestimating protein & sport MET cost in obesity)
  const idealWeightKg = (age >= 65 ? 23.5 : 22.5) * heightM * heightM;
  const referenceWeight =
    bmi > 27 ? idealWeightKg + 0.3 * (weightKg - idealWeightKg) : weightKg;

  // 3. Base NEAT/LAF + Structured Sport Expenditure (Ainsworth Compendium of Physical Activities)
  const activityFactor =
    ACTIVITY_OPTIONS.find((a) => a.id === profile.activityLevel)?.factor ?? 1.38;
  const baseNeatTdee = bmrKcal * activityFactor;

  const sportType: SportType = profile.sportType ?? 'nessuno';
  const sportOpt = SPORT_TYPE_OPTIONS.find((s) => s.id === sportType) ?? SPORT_TYPE_OPTIONS[0];
  const sportSessions: number =
    sportType === 'nessuno' ? 0 : clamp(profile.sportSessionsPerWeek ?? 3, 0, 7);
  const sportMinutes: number = clamp(profile.sportDurationMinutes ?? 45, 20, 120);

  // Net kcal per session = netMETs * referenceWeightKg * (minutes / 60), averaged over 7 days
  // If user already picked "Molto attivo (1.68)" as daily lifestyle, discount 35% of sport METs to avoid double-counting
  const overlapDiscount = profile.activityLevel === 'attivo' ? 0.65 : 1.0;
  const dailySportKcal =
    sportType !== 'nessuno' && sportSessions > 0
      ? Math.round(
          ((sportOpt.netMets * referenceWeight * (sportMinutes / 60) * sportSessions) / 7) *
            overlapDiscount,
        )
      : 0;

  const tdeeKcal = Math.round(baseNeatTdee + dailySportKcal);

  const requestedDeficit =
    WEIGHT_GOAL_OPTIONS.find((g) => g.id === profile.weightGoal)?.requestedDeficit ?? 0;

  const minSafeFloor = profile.sex === 'uomo' ? 1500 : 1250;

  // 4. Clinical guardrails: never push deficit if underweight, cap deficit for 65+ or normoweight
  let effectiveDeficit = requestedDeficit;
  let safetyNote =
    'Stima scientifica (Mifflin-St Jeor + LARN V Rev. 2024): usala come riferimento sereno. Per piani clinici personalizzati confrontati con il tuo medico o nutrizionista.';

  if (bmiCategory === 'sottopeso') {
    effectiveDeficit = 0;
    safetyNote =
      'Con un IMC sotto 18,5 il calo di peso non è indicato: il calcolo resta in mantenimento per tutelare massa magra ed energia.';
  } else if (age >= 65 && requestedDeficit > 300) {
    effectiveDeficit = 300;
    safetyNote =
      'Sopra i 65 anni le linee guida ESPEN/PROT-AGE e CREA sconsigliano deficit severi: abbiamo moderato il taglio a −300 kcal con quota proteica protettiva anti-sarcopenia.';
  } else if (age >= 65 && requestedDeficit > 0) {
    safetyNote =
      'Sopra i 65 anni (studio PROT-AGE) manteniamo un calo dolce con ~1,15–1,35 g/kg di proteine per proteggere forza, equilibrio e massa muscolare.';
  } else if (bmiCategory === 'normopeso' && requestedDeficit > 250) {
    effectiveDeficit = 200;
    safetyNote =
      'Il tuo IMC è già nella fascia normopeso: abbiamo applicato solo una lieve rifinitura (−200 kcal) privilegiando qualità mediterranea e tono muscolare.';
  } else if (bmiCategory === 'obesita') {
    safetyNote =
      'Anche una riduzione graduale del 5–10% del peso migliora sensibilmente glicemia, pressione e lipidi. Proteine calcolate sul peso di riferimento corretto (protocollo ESPEN).';
  }

  const rawTarget = Math.max(minSafeFloor, tdeeKcal - effectiveDeficit);
  const targetKcalMid = Math.round(rawTarget / 10) * 10;
  const targetKcalMin = Math.max(minSafeFloor, targetKcalMid - 70);
  const targetKcalMax = targetKcalMid + 70;
  const appliedDeficit = Math.max(0, tdeeKcal - targetKcalMid);

  // 5. Physiological Protein Target (g/kg reference weight) based on Age, Sport & Caloric Deficit
  const isSenior = age >= 65;
  let proteinPerKg = isSenior ? sportOpt.seniorProteinPerKg : sportOpt.baseProteinPerKg;

  // Scale slightly by training frequency (e.g. 2x/week vs 5x/week)
  if (sportType !== 'nessuno' && sportSessions > 0) {
    const freqAdj = (sportSessions - 3) * 0.04;
    proteinPerKg = clamp(proteinPerKg + freqAdj, 1.0, 1.65);
  } else if (profile.activityLevel === 'moderato') {
    proteinPerKg += 0.08;
  } else if (profile.activityLevel === 'attivo') {
    proteinPerKg += 0.16;
  }

  // Muscle preservation boost during caloric deficit (+0.12 g/kg per ESPEN/ISSN weight-loss guidelines)
  if (appliedDeficit >= 200) {
    proteinPerKg += 0.12;
  }

  proteinPerKg = Math.round(clamp(proteinPerKg, 0.95, 1.65) * 100) / 100;
  const rawProteinGrams = referenceWeight * proteinPerKg;

  // Enforce LARN / ISSN safe percentage bounds (14% to 25% of total kcal) and absolute safety floor/ceiling
  const minProtFromPct = (targetKcalMid * (isSenior ? 0.16 : 0.14)) / 4;
  const maxProtFromPct = (targetKcalMid * 0.25) / 4;
  const proteinTargetGrams = Math.round(
    clamp(rawProteinGrams, Math.max(50, minProtFromPct), Math.min(165, maxProtFromPct)),
  );

  // 6. Compute exact LARN / SID-AMD / ISSN Macronutrient Shares from physiological protein + clinical/sport profile
  const proteinPct = clamp(Math.round(((proteinTargetGrams * 4) / targetKcalMid) * 100), 14, 25);

  const hasGlycemia = Boolean(clinical?.hasDiabetesOrGlycemia);
  const hasEnduranceOrMixedSport =
    sportSessions > 0 &&
    (sportType === 'aerobico_endurance' || sportType === 'misto_squadra');
  const hasStrengthSport = sportSessions > 0 && sportType === 'forza_pesi';

  // Target Carbohydrate %:
  // - SID/AMD Diabetes/Glycemia: 41–44% (slightly higher 44% if practicing endurance/mixed sport to prevent exercise hypoglycemia)
  // - Endurance / Mixed sport (without diabetes): 50–53% (SINU/ACSM glycogen support)
  // - Strength sport: 46–48%
  // - Sedentary / light adult or senior: 45–48% (LARN Mediterranean baseline)
  let targetCarbsPct = 47;
  if (hasGlycemia) {
    targetCarbsPct = hasEnduranceOrMixedSport ? 44 : hasStrengthSport ? 42 : 41;
  } else if (hasEnduranceOrMixedSport) {
    targetCarbsPct = sportSessions >= 4 ? 52 : 50;
  } else if (hasStrengthSport) {
    targetCarbsPct = 47;
  } else if (profile.activityLevel === 'sedentario' && sportSessions === 0) {
    targetCarbsPct = isSenior ? 45 : 46;
  } else if (profile.activityLevel === 'attivo') {
    targetCarbsPct = 50;
  }

  // Remaining share goes to Mediterranean unsaturated fats (EVO oil, nuts, oily fish), clamped to LARN 26–37%
  let fatPct = 100 - proteinPct - targetCarbsPct;
  const minFatPct = 26;
  const maxFatPct = hasGlycemia ? 37 : 35;
  if (fatPct < minFatPct) {
    fatPct = minFatPct;
    targetCarbsPct = 100 - proteinPct - fatPct;
  } else if (fatPct > maxFatPct) {
    fatPct = maxFatPct;
    targetCarbsPct = 100 - proteinPct - fatPct;
  }

  const carbsTargetGrams = Math.round((targetKcalMid * (targetCarbsPct / 100)) / 4);
  const fatTargetGrams = Math.round((targetKcalMid * (fatPct / 100)) / 9);

  const rationaleParts: string[] = [];
  if (isSenior) {
    rationaleParts.push(`Over 65 ESPEN/PROT-AGE (${proteinPerKg.toFixed(2)} g/kg prot)`);
  } else {
    rationaleParts.push(`SINU-LARN 2024 (${proteinPerKg.toFixed(2)} g/kg prot)`);
  }
  if (sportType !== 'nessuno' && sportSessions > 0) {
    rationaleParts.push(
      `Sport ${sportSessions}x${sportMinutes}min (+${dailySportKcal} kcal/die, protocollo ISSN/ACSM)`,
    );
  }
  if (hasGlycemia) {
    rationaleParts.push(`Controllo glicemico SID/AMD (CHO ${targetCarbsPct}% a basso IG)`);
  } else {
    rationaleParts.push(`Ripartizione mediterranea CHO ${targetCarbsPct}% · Prot ${proteinPct}% · Grassi ${fatPct}%`);
  }

  return {
    bmi,
    bmiCategory,
    bmiLabel,
    bmrKcal,
    dailySportKcal,
    tdeeKcal,
    appliedDeficit,
    targetKcalMid,
    targetKcalMin,
    targetKcalMax,
    proteinTargetGrams,
    proteinPerKgRef: proteinPerKg,
    carbsTargetGrams,
    fatTargetGrams,
    macroShares: {
      carbsPct: targetCarbsPct,
      proteinPct,
      fatPct,
    },
    scientificRationale: rationaleParts.join(' · '),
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
