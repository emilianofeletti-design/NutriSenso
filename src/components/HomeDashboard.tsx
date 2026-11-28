import React from 'react';
import {
  Activity,
  ArrowRight,
  Droplets,
  FileText,
  HeartPulse,
  MessageCircle,
  Minus,
  Plus,
  ScanBarcode,
  ShieldAlert,
  Sun,
  Type as TypeIcon,
  Utensils,
} from 'lucide-react';
import { ALLERGEN_CATALOG, HEALTH_CONDITIONS, MINDFUL_GOALS } from '../data/italianFoods';
import {
  FOCUS_MODULES,
  getActiveFocusModules,
  getProfileCapabilities,
} from '../services/profileCapabilities';
import { DailyMacrosAndTrend } from './DailyMacrosAndTrend';
import type {
  BloodPressureReading,
  EnergyProfile,
  GlucoseReading,
  MealEntry,
  MealNutritionExtra,
  NavTab,
  UserProfile,
} from '../types/nutrition';

interface HomeDashboardProps {
  profile: UserProfile;
  energyProfile: EnergyProfile;
  mealNutritionMap: Record<string, MealNutritionExtra>;
  meals: MealEntry[];
  glucoseReadings: GlucoseReading[];
  bloodPressureReadings: BloodPressureReading[];
  waterGlassesToday: number;
  largeText: boolean;
  onToggleLargeText: () => void;
  onIncrementWater: () => void;
  onDecrementWater: () => void;
  onOpenDoctorReport: () => void;
  onAskQuickQuestion: (question: string) => void;
  onQuickLogMeal: () => void;
  onNavigate: (tab: NavTab) => void;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buongiorno';
  if (hour < 18) return 'Buon pomeriggio';
  return 'Buonasera';
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  profile,
  energyProfile,
  mealNutritionMap,
  meals,
  glucoseReadings,
  bloodPressureReadings,
  waterGlassesToday,
  largeText,
  onToggleLargeText,
  onIncrementWater,
  onDecrementWater,
  onOpenDoctorReport,
  onAskQuickQuestion,
  onQuickLogMeal,
  onNavigate,
}) => {
  const capabilities = getProfileCapabilities(profile, energyProfile.enabled);
  const activeModules = getActiveFocusModules(profile, energyProfile);
  const activeModuleLabels = activeModules.map(
    (id) => FOCUS_MODULES.find((m) => m.id === id)?.label || id,
  );

  const quickPrompts: string[] = [
    'Come sto andando oggi?',
    'Cosa mangio stasera per restare nei miei obiettivi?',
  ];
  if (capabilities.showGlycemia) {
    quickPrompts.push('Glicemia bassa: cosa faccio subito?');
  }
  if (capabilities.showBloodPressure) {
    quickPrompts.push('Come va la mia pressione e come ridurre il sale?');
  }
  if (capabilities.hasWeightFocus) {
    quickPrompts.push('Quante kcal dovrei assumere oggi?');
  }
  if (capabilities.hasCholesterol) {
    quickPrompts.push('Quali alimenti aiutano per il colesterolo?');
  }
  for (const fallback of [
    'Idee per un piatto unico equilibrato',
    'Quanta frutta posso mangiare?',
  ]) {
    if (quickPrompts.length >= 4) break;
    if (!quickPrompts.includes(fallback)) quickPrompts.push(fallback);
  }

  const latestGlucose = glucoseReadings[0];
  const latestBp = bloodPressureReadings[0];
  const todayMeals = meals.filter(
    (m) => new Date(m.eatenAt).toDateString() === new Date().toDateString(),
  );
  const todayMealsCount = todayMeals.length;
  const freshRatio =
    meals.length > 0
      ? Math.round((meals.filter((m) => m.novaGroup <= 2).length / meals.length) * 100)
      : 100;

  const activeConditionLabels = profile.conditions
    .map((id) => HEALTH_CONDITIONS.find((c) => c.id === id)?.label || id)
    .slice(0, 3);
  const activeGoalLabels = profile.goals
    .map((id) => MINDFUL_GOALS.find((g) => g.id === id)?.label || id)
    .slice(0, 3);
  const activeAllergenLabels = profile.allergens
    .map((id) => ALLERGEN_CATALOG.find((a) => a.id === id)?.label || id)
    .slice(0, 4);

  const greetingName =
    profile.displayName && profile.displayName !== 'Ospite'
      ? `, ${profile.displayName.split(' ')[0]}`
      : '';

  return (
    <div className="space-y-5">
      {/* Warm Mediterranean Welcome Strip + 1-Tap Adaptive Focus */}
      <section className="rounded-3xl border border-[#EDE0CA] bg-gradient-to-r from-[#FFFBF3] via-[#FDF7EC] to-[#F4F8F3] px-5 py-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FBEBD4] text-[#C4652D] flex items-center justify-center shrink-0 mt-0.5">
              <Sun className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-editorial text-xl font-semibold text-[#1F2922]">
                {getTimeGreeting()}
                {greetingName}
              </h1>
              <p className="text-sm text-[#56645B] leading-snug mt-0.5">
                Riepilogo di oggi · Linee guida CREA offline.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onQuickLogMeal}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1E6B4B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17553B] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Registra pasto</span>
            </button>
            <button
              type="button"
              onClick={onToggleLargeText}
              aria-pressed={largeText}
              className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                largeText
                  ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white'
                  : 'border-[#DDD3C3] bg-white text-[#1F2922] hover:bg-[#FAF7F2]'
              }`}
            >
              <TypeIcon className="w-4 h-4" />
              <span className="hidden sm:inline">{largeText ? 'Testo grande' : 'Testo +'}</span>
            </button>
          </div>
        </div>

        {/* Single-Source-of-Truth Active Objectives Strip (managed centrally in Profilo) */}
        <div className="pt-2.5 border-t border-[#EDE0CA] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#4A5B50]">
            <span className="font-medium text-[#6B5A45]">Obiettivi dal tuo Profilo:</span>
            <span className="font-semibold text-[#1E6B4B]">
              {activeModuleLabels.length > 0
                ? activeModuleLabels.join(' · ')
                : 'Benessere generale mediterraneo'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('profilo')}
            className="min-h-[40px] inline-flex items-center gap-1 font-semibold text-[#C4652D] hover:underline whitespace-nowrap shrink-0"
          >
            <span>Modifica nel Profilo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Main 2-Column Daily Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Daily Summary & Quick Actions */}
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-white rounded-3xl border border-[#E8DFD1] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#1F2922]">La tua giornata</h2>
              <button
                type="button"
                onClick={() => onNavigate('diario')}
                className="min-h-[40px] px-2 text-xs font-semibold text-[#1E6B4B] hover:underline whitespace-nowrap"
              >
                Vai al diario
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-1">
              <div className="rounded-2xl bg-[#F4F8F4] p-3.5">
                <p className="text-xs text-[#4F6256]">Cibi freschi e genuini</p>
                <p className="text-2xl font-semibold text-[#1E6B4B] font-mono tabular-nums mt-1">
                  {freshRatio}%
                </p>
              </div>
              <div className="rounded-2xl bg-[#FFFBF3] p-3.5">
                <p className="text-xs text-[#6B5A45]">Pasti segnati oggi</p>
                <p className="text-2xl font-semibold text-[#C4652D] font-mono tabular-nums mt-1">
                  {todayMealsCount}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#EFE8DC]">
              <DailyMacrosAndTrend
                meals={meals}
                mealNutritionMap={mealNutritionMap}
                energyProfile={energyProfile}
                showGlycemiaCarbs={capabilities.showGlycemia}
                showWeeklyTrend={false}
                compact
              />
            </div>

            {capabilities.showGlycemia && (
              <div className="pt-3 border-t border-[#EFE8DC] flex items-center justify-between text-sm">
                <span className="text-[#56645B]">Ultima glicemia</span>
                {latestGlucose ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('glicemia')}
                    className="font-mono tabular-nums font-semibold text-[#1F2922] hover:text-[#1E6B4B]"
                  >
                    {latestGlucose.valueMgDl} mg/dL
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('glicemia')}
                    className="text-xs font-semibold text-[#1E6B4B] hover:underline"
                  >
                    Registra misura
                  </button>
                )}
              </div>
            )}

            {capabilities.showBloodPressure && (
              <div className="pt-3 border-t border-[#EFE8DC] flex items-center justify-between text-sm">
                <span className="text-[#56645B]">Ultima pressione</span>
                {latestBp ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('pressione')}
                    className="font-mono tabular-nums font-semibold text-[#1F2922] hover:text-[#1E6B4B]"
                  >
                    {latestBp.systolic}/{latestBp.diastolic} mmHg
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('pressione')}
                    className="text-xs font-semibold text-[#1E6B4B] hover:underline"
                  >
                    Registra misura
                  </button>
                )}
              </div>
            )}

            {/* Daily Hydration Counter */}
            <div className="pt-3 border-t border-[#EFE8DC] space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-1.5 font-medium text-[#1F2922]">
                  <Droplets className="w-4 h-4 text-[#1E6B4B] shrink-0" />
                  <span>Acqua oggi</span>
                </span>
                <span className="font-mono tabular-nums text-xs font-semibold text-[#1E6B4B]">
                  {waterGlassesToday} / 8 bicchieri (~{(waterGlassesToday * 0.2).toFixed(1)} L)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#EFE8DC] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#1E6B4B] transition-all"
                  style={{ width: `${Math.min(100, Math.round((waterGlassesToday / 8) * 100))}%` }}
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onDecrementWater}
                  disabled={waterGlassesToday === 0}
                  aria-label="Rimuovi un bicchiere d'acqua"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] text-[#1F2922] hover:bg-[#F2EBE0] disabled:opacity-40 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onIncrementWater}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#1E6B4B]/30 bg-[#F2F8F4] text-sm font-semibold text-[#1E6B4B] hover:bg-[#E5F2EA] transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>+1 bicchiere</span>
                </button>
              </div>
            </div>

            {(capabilities.showGlycemia || capabilities.showBloodPressure) && (
              <div className="pt-3 border-t border-[#EFE8DC]">
                <button
                  type="button"
                  onClick={onOpenDoctorReport}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDD3C3] bg-[#FFFBF3] px-4 py-2.5 text-sm font-semibold text-[#1F2922] hover:bg-[#F5EFE5] transition-colors"
                >
                  <FileText className="w-4 h-4 text-[#1E6B4B]" />
                  <span>Riepilogo per il medico (Stampa / PDF)</span>
                </button>
              </div>
            )}
          </section>

          {/* Fast Action Shortcuts */}
          <section className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={onQuickLogMeal}
              className="min-h-[64px] rounded-2xl border border-[#E8DFD1] bg-white p-3.5 text-left hover:border-[#1E6B4B]/50 hover:bg-[#F7FAF7] transition-colors flex flex-col justify-between gap-2"
            >
              <Utensils className="w-5 h-5 text-[#1E6B4B]" />
              <span className="text-sm font-semibold text-[#1F2922]">Segna un pasto</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="min-h-[64px] rounded-2xl border border-[#E8DFD1] bg-white p-3.5 text-left hover:border-[#1E6B4B]/50 hover:bg-[#F7FAF7] transition-colors flex flex-col justify-between gap-2"
            >
              <ScanBarcode className="w-5 h-5 text-[#C4652D]" />
              <span className="text-sm font-semibold text-[#1F2922]">Leggi etichetta</span>
            </button>

            {capabilities.showGlycemia ? (
              <button
                type="button"
                onClick={() => onNavigate('glicemia')}
                className="min-h-[64px] col-span-2 sm:col-span-1 rounded-2xl border border-[#E8DFD1] bg-white p-3.5 text-left hover:border-[#1E6B4B]/50 hover:bg-[#F7FAF7] transition-colors flex flex-col justify-between gap-2"
              >
                <Activity className="w-5 h-5 text-[#1E6B4B]" />
                <span className="text-sm font-semibold text-[#1F2922]">Diario glicemia</span>
              </button>
            ) : capabilities.showBloodPressure ? (
              <button
                type="button"
                onClick={() => onNavigate('pressione')}
                className="min-h-[64px] col-span-2 sm:col-span-1 rounded-2xl border border-[#E8DFD1] bg-white p-3.5 text-left hover:border-[#1E6B4B]/50 hover:bg-[#F7FAF7] transition-colors flex flex-col justify-between gap-2"
              >
                <HeartPulse className="w-5 h-5 text-[#C4652D]" />
                <span className="text-sm font-semibold text-[#1F2922]">Registra pressione</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="min-h-[64px] col-span-2 sm:col-span-1 rounded-2xl border border-[#E8DFD1] bg-white p-3.5 text-left hover:border-[#1E6B4B]/50 hover:bg-[#F7FAF7] transition-colors flex flex-col justify-between gap-2"
              >
                <MessageCircle className="w-5 h-5 text-[#1E6B4B]" />
                <span className="text-sm font-semibold text-[#1F2922]">Apri Guida chat</span>
              </button>
            )}
          </section>
        </div>

        {/* Right Column: Dedicated Entry to Chat Guidance + Personal Attention Card */}
        <aside className="lg:col-span-5 space-y-5">
          <section className="bg-white rounded-3xl border border-[#E8DFD1] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#1F2922]">Chiedi alla Guida CREA</h2>
                <p className="text-xs text-[#56645B] mt-0.5">
                  Tocca una domanda per aprire la chat dedicata e leggere subito la risposta.
                </p>
              </div>
              <MessageCircle className="w-5 h-5 text-[#1E6B4B] shrink-0 mt-0.5" />
            </div>

            <div className="space-y-2">
              {quickPrompts.map((prompt) => {
                const isSafety = prompt.toLowerCase().includes('glicemia bassa');
                return (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onAskQuickQuestion(prompt)}
                    className={`w-full text-left min-h-[46px] rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors flex items-center justify-between gap-2 ${
                      isSafety
                        ? 'border-[#F2D3B8] bg-[#FFF8F0] text-[#8A4216] hover:bg-[#FCEFD9]'
                        : 'border-[#E8DFD1] bg-[#FAF7F2]/60 text-[#1F2922] hover:border-[#1E6B4B]/45 hover:bg-[#F5F9F5]'
                    }`}
                  >
                    <span>{prompt}</span>
                    <ArrowRight className="w-4 h-4 shrink-0 opacity-60" />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#17553B] transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Apri la chat completa</span>
            </button>
          </section>

          <section className="bg-white rounded-3xl border border-[#E8DFD1] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#C4652D]" />
                <h2 className="text-base font-semibold text-[#1F2922]">Le tue attenzioni</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('profilo')}
                className="min-h-[40px] px-2 text-xs font-semibold text-[#1E6B4B] hover:underline whitespace-nowrap"
              >
                Modifica
              </button>
            </div>

            <div className="space-y-2.5 text-sm">
              <div>
                <p className="text-xs text-[#56645B]">Salute monitorata</p>
                <p className="text-[#1F2922] mt-0.5">
                  {activeConditionLabels.length > 0
                    ? activeConditionLabels.join(' · ')
                    : 'Benessere generale'}
                </p>
              </div>
              <div className="pt-2 border-t border-[#EFE8DC]">
                <p className="text-xs text-[#56645B]">Allergie e intolleranze</p>
                <p className="text-[#1F2922] mt-0.5">
                  {activeAllergenLabels.length > 0
                    ? activeAllergenLabels.join(' · ')
                    : 'Nessuna impostata'}
                </p>
              </div>
              {capabilities.showGlycemia ? (
                <div className="pt-2 border-t border-[#EFE8DC]">
                  <p className="text-xs text-[#56645B]">Fascia glicemica di riferimento</p>
                  <p className="font-mono tabular-nums text-[#1F2922] mt-0.5">
                    {profile.glycemicTargetMin} – {profile.glycemicTargetMax} mg/dL
                  </p>
                </div>
              ) : (
                <div className="pt-2 border-t border-[#EFE8DC]">
                  <p className="text-xs text-[#56645B]">Obiettivi attivi</p>
                  <p className="text-[#1F2922] mt-0.5">
                    {activeGoalLabels.length > 0
                      ? activeGoalLabels.join(' · ')
                      : 'Qualità Mediterranea (CREA)'}
                  </p>
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
};
