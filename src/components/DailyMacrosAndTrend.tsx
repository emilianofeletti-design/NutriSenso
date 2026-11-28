import React, { useMemo } from 'react';
import { Flame, TrendingUp } from 'lucide-react';
import { calculateEnergyEstimate, resolveMealKcal } from '../services/energyCalculator';
import type { EnergyProfile, MealEntry, MealNutritionExtra } from '../types/nutrition';

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMealDateKey(meal: MealEntry): string {
  const parsed = new Date(meal.eatenAt);
  if (Number.isNaN(parsed.getTime())) return toLocalDateKey(new Date());
  return toLocalDateKey(parsed);
}

export function estimateMealProteinGrams(
  meal: MealEntry,
  extra?: MealNutritionExtra,
): number {
  if (extra && typeof extra.proteinGrams === 'number' && extra.proteinGrams >= 0) {
    return extra.proteinGrams;
  }
  const hasProteinGroup = meal.creaGroups.some(
    (g) => g === 'proteine' || g === 'legumi' || g === 'latticini',
  );
  return hasProteinGroup ? 18 : 7;
}

export function estimateMealFatGrams(
  meal: MealEntry,
  extra?: MealNutritionExtra,
): number {
  if (extra && typeof extra.fatGrams === 'number' && extra.fatGrams >= 0) {
    return extra.fatGrams;
  }
  const kcal = resolveMealKcal(meal, extra ? { [meal.id]: extra } : {});
  const protein = estimateMealProteinGrams(meal, extra);
  const residualKcal = Math.max(0, kcal - meal.carbsGrams * 4 - protein * 4);
  return Math.round((residualKcal / 9) * 10) / 10;
}

interface DailyMacrosAndTrendProps {
  meals: MealEntry[];
  mealNutritionMap: Record<string, MealNutritionExtra>;
  energyProfile: EnergyProfile;
  selectedDateKey?: string;
  onSelectDateKey?: (dateKey: string) => void;
  showGlycemiaCarbs?: boolean;
  showWeeklyTrend?: boolean;
  compact?: boolean;
}

export const DailyMacrosAndTrend: React.FC<DailyMacrosAndTrendProps> = ({
  meals,
  mealNutritionMap,
  energyProfile,
  selectedDateKey,
  onSelectDateKey,
  showGlycemiaCarbs = false,
  showWeeklyTrend = true,
  compact = false,
}) => {
  const todayKey = toLocalDateKey(new Date());
  const activeKey = selectedDateKey || todayKey;

  const energyEstimate = useMemo(
    () => (energyProfile.enabled ? calculateEnergyEstimate(energyProfile) : null),
    [energyProfile],
  );

  // Reference targets (personalized when energyProfile is active, otherwise SINU/LARN adult reference)
  const targetKcal = energyEstimate ? energyEstimate.targetKcalMid : 2000;
  const targetProtein = energyEstimate ? energyEstimate.proteinTargetGrams : 65;
  const targetCarbs = Math.round((targetKcal * 0.5) / 4);
  const targetFat = Math.round((targetKcal * 0.28) / 9);
  const targetFiber = 25;

  const dayTotals = useMemo(() => {
    const dayMeals = meals.filter((m) => getMealDateKey(m) === activeKey);
    const kcal = dayMeals.reduce((s, m) => s + resolveMealKcal(m, mealNutritionMap), 0);
    const carbs = Math.round(dayMeals.reduce((s, m) => s + m.carbsGrams, 0) * 10) / 10;
    const fiber = Math.round(dayMeals.reduce((s, m) => s + m.fiberGrams, 0) * 10) / 10;
    const protein =
      Math.round(
        dayMeals.reduce((s, m) => s + estimateMealProteinGrams(m, mealNutritionMap[m.id]), 0) * 10,
      ) / 10;
    const fat =
      Math.round(
        dayMeals.reduce((s, m) => s + estimateMealFatGrams(m, mealNutritionMap[m.id]), 0) * 10,
      ) / 10;
    const freshCount = dayMeals.filter((m) => m.novaGroup <= 2).length;
    return {
      count: dayMeals.length,
      kcal,
      carbs,
      fiber,
      protein,
      fat,
      freshPct: dayMeals.length > 0 ? Math.round((freshCount / dayMeals.length) * 100) : 0,
    };
  }, [meals, mealNutritionMap, activeKey]);

  const weeklySeries = useMemo(() => {
    const days: Array<{
      key: string;
      shortDay: string;
      dayNum: string;
      kcal: number;
      mealsCount: number;
      freshRatio: number;
    }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(12, 0, 0, 0);
      d.setDate(now.getDate() - i);
      const key = toLocalDateKey(d);
      const list = meals.filter((m) => getMealDateKey(m) === key);
      const kcal = list.reduce((s, m) => s + resolveMealKcal(m, mealNutritionMap), 0);
      const freshCount = list.filter((m) => m.novaGroup <= 2).length;
      days.push({
        key,
        shortDay: d.toLocaleDateString('it-IT', { weekday: 'short' }).slice(0, 3),
        dayNum: String(d.getDate()),
        kcal,
        mealsCount: list.length,
        freshRatio: list.length > 0 ? freshCount / list.length : 0,
      });
    }
    return days;
  }, [meals, mealNutritionMap]);

  const maxWeeklyKcal = Math.max(
    targetKcal,
    ...weeklySeries.map((d) => d.kcal),
    1200,
  );
  const loggedDays7 = weeklySeries.filter((d) => d.mealsCount > 0).length;
  const avgKcal7 =
    loggedDays7 > 0
      ? Math.round(weeklySeries.reduce((s, d) => s + d.kcal, 0) / loggedDays7)
      : 0;

  const macroBars = [
    {
      label: 'Proteine',
      value: Math.round(dayTotals.protein),
      target: targetProtein,
      unit: 'g',
      color: 'bg-[#1E6B4B]',
      pct: Math.min(100, Math.round((dayTotals.protein / Math.max(1, targetProtein)) * 100)),
    },
    {
      label: showGlycemiaCarbs ? 'Carboidrati (CHO)' : 'Carboidrati',
      value: Math.round(dayTotals.carbs),
      target: targetCarbs,
      unit: 'g',
      color: 'bg-[#C4652D]',
      pct: Math.min(100, Math.round((dayTotals.carbs / Math.max(1, targetCarbs)) * 100)),
    },
    {
      label: 'Grassi',
      value: Math.round(dayTotals.fat),
      target: targetFat,
      unit: 'g',
      color: 'bg-[#B47B38]',
      pct: Math.min(100, Math.round((dayTotals.fat / Math.max(1, targetFat)) * 100)),
    },
    {
      label: 'Fibre (LARN)',
      value: dayTotals.fiber,
      target: targetFiber,
      unit: 'g',
      color: 'bg-[#2E7D5B]',
      pct: Math.min(100, Math.round((dayTotals.fiber / targetFiber) * 100)),
    },
  ];

  const kcalPct = Math.min(100, Math.round((dayTotals.kcal / Math.max(1, targetKcal)) * 100));
  const isOverKcal = energyEstimate ? dayTotals.kcal > energyEstimate.targetKcalMax : false;

  return (
    <div className={compact ? 'space-y-3.5' : 'grid grid-cols-1 lg:grid-cols-12 gap-4'}>
      {/* Daily Macro & Energy Progress Bars */}
      <div
        className={
          compact
            ? 'space-y-3'
            : `${showWeeklyTrend ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white rounded-3xl border border-[#E8DFD1] p-5 space-y-3.5`
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#C4652D]" />
            <span className="text-sm font-semibold text-[#1F2922]">
              Bilancio nutrizionale {activeKey === todayKey ? 'di oggi' : 'del giorno'}
            </span>
          </div>
          <span
            className={`text-xs font-mono tabular-nums font-semibold ${
              isOverKcal ? 'text-[#B45309]' : 'text-[#1E6B4B]'
            }`}
          >
            ~{dayTotals.kcal} / {energyEstimate ? `${energyEstimate.targetKcalMin}–${energyEstimate.targetKcalMax}` : targetKcal} kcal
          </span>
        </div>

        {/* Energy bar */}
        <div className="h-2.5 w-full rounded-full bg-[#EFE8DC] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              isOverKcal ? 'bg-[#D97706]' : 'bg-[#1E6B4B]'
            }`}
            style={{ width: `${kcalPct}%` }}
          />
        </div>

        {/* 4 Macro Bars */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-0.5">
          {macroBars.map((bar) => (
            <div key={bar.label} className="space-y-1">
              <div className="flex items-baseline justify-between gap-1 text-[11px]">
                <span className="text-[#56645B] truncate">{bar.label}</span>
                <span className="font-mono tabular-nums font-semibold text-[#1F2922] shrink-0">
                  {bar.value}
                  <span className="text-[#6B7C71] font-normal">/{bar.target}{bar.unit}</span>
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#EFE8DC] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${bar.color}`}
                  style={{ width: `${bar.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 7-Day Visual Mini-Trend */}
      {showWeeklyTrend && (
        <div className="lg:col-span-5 bg-white rounded-3xl border border-[#E8DFD1] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#1E6B4B]" />
              <span className="text-sm font-semibold text-[#1F2922]">Ultimi 7 giorni</span>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[#56645B]">
              {loggedDays7 > 0 ? `Media ~${avgKcal7} kcal` : 'Nessun pasto'}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 items-end h-24 pt-2">
            {weeklySeries.map((day) => {
              const heightPct =
                day.kcal > 0
                  ? Math.max(14, Math.min(100, Math.round((day.kcal / maxWeeklyKcal) * 100)))
                  : 8;
              const isSelected = day.key === activeKey;
              const barColor =
                day.mealsCount === 0
                  ? 'bg-[#EFE8DC]'
                  : day.freshRatio >= 0.65
                    ? 'bg-[#1E6B4B]'
                    : 'bg-[#C4652D]';

              return (
                <button
                  key={day.key}
                  type="button"
                  onClick={() => onSelectDateKey?.(day.key)}
                  title={`${day.shortDay} ${day.dayNum}: ${day.mealsCount} pasti · ~${day.kcal} kcal`}
                  className={`group flex flex-col items-center justify-end gap-1 h-full rounded-xl px-0.5 py-1 transition-colors ${
                    isSelected ? 'bg-[#F2F8F4] ring-1 ring-[#1E6B4B]/40' : 'hover:bg-[#FAF7F2]'
                  }`}
                >
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      className={`w-4 sm:w-5 rounded-t-md transition-all ${barColor}`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span
                    className={`text-[10px] leading-none capitalize ${
                      isSelected ? 'font-bold text-[#1E6B4B]' : 'text-[#56645B]'
                    }`}
                  >
                    {day.shortDay}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#56645B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#1E6B4B]" />
              Prevalenza freschi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#C4652D]" />
              Misto / processati
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
