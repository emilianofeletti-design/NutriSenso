import { SCHEMA_LIMITS, type EnergyProfile, type UserProfile } from '../types/nutrition';

export type FocusModuleId = 'peso' | 'diabete' | 'pressione' | 'colesterolo';

export interface ProfileCapabilities {
  /** Shows Glicemia section, glycemic target settings, carb-counting UI, and hypo/hyper guides */
  showGlycemia: boolean;
  /** Shows Pressione section with periodic BP logging, chart, history and CSV export */
  showBloodPressure: boolean;
  /** True specifically when clinical diabetes or insulin resistance is active */
  hasDiabetesCondition: boolean;
  /** True when user enabled kcal tracking or selected weight management goal */
  hasWeightFocus: boolean;
  hasHypertension: boolean;
  hasCholesterol: boolean;
  hasCeliacOrAllergens: boolean;
}

export const FOCUS_MODULES: Array<{
  id: FocusModuleId;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'peso',
    label: 'Controllo peso (kcal)',
    shortDesc: 'Bilancio kcal sereno, sazietà e proteine',
  },
  {
    id: 'diabete',
    label: 'Diabete / Glicemia',
    shortDesc: 'Attiva diario Glicemia, target e carboidrati',
  },
  {
    id: 'pressione',
    label: 'Pressione',
    shortDesc: 'Attiva diario Pressione, storico e avvisi sale',
  },
  {
    id: 'colesterolo',
    label: 'Colesterolo',
    shortDesc: 'Attenzione a grassi saturi, omega-3 e fibre',
  },
];

const DIABETES_CONDITIONS = [
  'diabete_t1',
  'diabete_t2',
  'diabete_gestazionale',
  'insulino_resistenza',
] as const;

export function getProfileCapabilities(
  profile: Pick<UserProfile, 'conditions' | 'allergens' | 'goals'>,
  energyEnabled = false,
): ProfileCapabilities {
  const hasDiabetesCondition = DIABETES_CONDITIONS.some((c) => profile.conditions.includes(c));
  const showGlycemia = hasDiabetesCondition || profile.goals.includes('stabilita_glicemica');

  const hasHypertension = profile.conditions.includes('ipertensione');
  const showBloodPressure = hasHypertension || profile.goals.includes('controllo_pressione');

  const hasWeightFocus = energyEnabled || profile.goals.includes('gestione_peso');
  const hasCholesterol = profile.conditions.includes('dislipidemia');
  const hasCeliacOrAllergens =
    profile.conditions.includes('celiachia') || profile.allergens.length > 0;

  return {
    showGlycemia,
    showBloodPressure,
    hasDiabetesCondition,
    hasWeightFocus,
    hasHypertension,
    hasCholesterol,
    hasCeliacOrAllergens,
  };
}

export function getActiveFocusModules(
  profile: Pick<UserProfile, 'conditions' | 'allergens' | 'goals'>,
  energyProfile: Pick<EnergyProfile, 'enabled'>,
): FocusModuleId[] {
  const caps = getProfileCapabilities(profile, energyProfile.enabled);
  const active: FocusModuleId[] = [];
  if (caps.hasWeightFocus) active.push('peso');
  if (caps.showGlycemia) active.push('diabete');
  if (caps.showBloodPressure) active.push('pressione');
  if (caps.hasCholesterol) active.push('colesterolo');
  return active;
}

function addUniqueCapped(list: string[], value: string, max: number): string[] {
  if (list.includes(value)) return list;
  const next = [...list, value];
  return next.length <= max ? next : [...next.slice(next.length - max)];
}

/**
 * Toggles a single clinical/wellness focus module ON or OFF independently,
 * allowing users to freely combine multiple goals (e.g. Diabetes + Weight + Blood Pressure)
 * while preserving unrelated conditions and all allergens.
 */
export function computeToggledFocusState(
  profile: UserProfile,
  energyProfile: EnergyProfile,
  moduleId: FocusModuleId,
): { nextProfile: UserProfile; nextEnergy: EnergyProfile } {
  const active = getActiveFocusModules(profile, energyProfile);
  const isCurrentlyActive = active.includes(moduleId);

  let conditions = [...profile.conditions];
  let goals = [...profile.goals];
  let nextEnergy = { ...energyProfile };

  if (moduleId === 'diabete') {
    if (isCurrentlyActive) {
      conditions = conditions.filter((c) => !(DIABETES_CONDITIONS as readonly string[]).includes(c));
      goals = goals.filter((g) => g !== 'stabilita_glicemica');
    } else {
      const hasAnyDiabetes = DIABETES_CONDITIONS.some((c) => conditions.includes(c));
      if (!hasAnyDiabetes) {
        conditions = addUniqueCapped(conditions, 'diabete_t2', SCHEMA_LIMITS.CONDITIONS_MAX);
      }
      goals = addUniqueCapped(goals, 'stabilita_glicemica', SCHEMA_LIMITS.GOALS_MAX);
    }
  } else if (moduleId === 'peso') {
    if (isCurrentlyActive) {
      goals = goals.filter((g) => g !== 'gestione_peso');
      nextEnergy = { ...nextEnergy, enabled: false };
    } else {
      goals = addUniqueCapped(goals, 'gestione_peso', SCHEMA_LIMITS.GOALS_MAX);
      nextEnergy = {
        ...nextEnergy,
        enabled: true,
        weightGoal: nextEnergy.weightGoal === 'mantenimento' ? 'calo_dolce' : nextEnergy.weightGoal,
      };
    }
  } else if (moduleId === 'pressione') {
    if (isCurrentlyActive) {
      conditions = conditions.filter((c) => c !== 'ipertensione');
      goals = goals.filter((g) => g !== 'controllo_pressione');
    } else {
      conditions = addUniqueCapped(conditions, 'ipertensione', SCHEMA_LIMITS.CONDITIONS_MAX);
      goals = addUniqueCapped(goals, 'controllo_pressione', SCHEMA_LIMITS.GOALS_MAX);
    }
  } else if (moduleId === 'colesterolo') {
    if (isCurrentlyActive) {
      conditions = conditions.filter((c) => c !== 'dislipidemia');
    } else {
      conditions = addUniqueCapped(conditions, 'dislipidemia', SCHEMA_LIMITS.CONDITIONS_MAX);
    }
  }

  if (goals.length === 0) {
    goals = ['qualita_mediterranea'];
  }

  return {
    nextProfile: {
      ...profile,
      conditions,
      goals,
    },
    nextEnergy,
  };
}

/**
 * Resets to clean General Wellness (hiding Glycemia, Blood Pressure and kcal tracking)
 * while preserving safety-critical allergens and celiac disease.
 */
export function computeResetWellnessState(
  profile: UserProfile,
  energyProfile: EnergyProfile,
): { nextProfile: UserProfile; nextEnergy: EnergyProfile } {
  const preservedConditions = profile.conditions.filter((c) => c === 'celiachia');
  return {
    nextProfile: {
      ...profile,
      conditions: preservedConditions,
      goals: ['qualita_mediterranea', 'meno_ultraprocessati', 'piu_fibre'],
    },
    nextEnergy: {
      ...energyProfile,
      enabled: false,
    },
  };
}
