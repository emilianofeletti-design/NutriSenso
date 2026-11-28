import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  Ban,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Grid2x2,
  Heart,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBasket,
  SlidersHorizontal,
  ThumbsDown,
  X,
} from 'lucide-react';
import { OFFLINE_CREA_FOODS } from '../data/italianFoods';
import { searchItalianFoods } from '../services/foodSearch';
import { getProfileBadgeLabels } from '../services/nutriUtils';
import { UndoToastBanner } from './UndoToastBanner';
import {
  DEFAULT_WEEKLY_PLAN_PREFS,
  DISLIKED_FOOD_OPTIONS,
  extractIngredientPreferences,
  generateWeeklyMealPlan,
  getAlternativesForSlot,
  getPlanTemplateTitleById,
  getWeeklyRecipeCatalogStats,
  PROTEIN_CATEGORY_LABELS,
  type PlannedMealInstance,
  type PlanMealTemplate,
  type ProteinCategory,
} from '../services/weeklyPlanEngine';
import {
  FOCUS_MODULES,
  getActiveFocusModules,
} from '../services/profileCapabilities';
import type {
  DietaryStyle,
  EnergyProfile,
  MealEntry,
  MealNutritionExtra,
  SnackCadence,
  UserProfile,
  WeeklyPlanPreferences,
} from '../types/nutrition';

const PLAN_PREFS_STORAGE_KEY = 'nutrisenso_weekly_plan_prefs_v1';
const PLAN_OVERRIDES_STORAGE_KEY = 'nutrisenso_weekly_plan_overrides_v1';

interface WeeklyMealPlannerProps {
  profile: UserProfile;
  energyProfile: EnergyProfile;
  onAddMeal: (
    meal: Omit<MealEntry, 'id' | 'userId'>,
    extra?: MealNutritionExtra,
  ) => Promise<MealEntry>;
  onDeleteMeal: (mealId: string) => Promise<void>;
  onOpenProfile: () => void;
}

type PlannerViewMode = 'giorno' | 'settimana' | 'spesa';

const DIETARY_STYLES: Array<{ id: DietaryStyle; label: string }> = [
  { id: 'mediterraneo', label: 'Mediterraneo' },
  { id: 'pescetariano', label: 'Pescetariano' },
  { id: 'vegetariano', label: 'Vegetariano' },
];

const WEIGHT_GOAL_LABELS: Record<EnergyProfile['weightGoal'], string> = {
  mantenimento: 'Mantenimento',
  calo_dolce: 'Calo dolce (-250 kcal)',
  calo_moderato: 'Calo moderato (-400 kcal)',
};

function loadSavedPrefs(): WeeklyPlanPreferences {
  try {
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

function loadSavedOverrides(): Record<string, string> {
  try {
    const raw = localStorage.getItem(PLAN_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function getTodayMondayIndex(): number {
  const jsDay = new Date().getDay(); // 0 = Sun, 1 = Mon ...
  return jsDay === 0 ? 6 : jsDay - 1;
}

type SwapQuickFilter = 'tutte' | 'preferite' | 'veloci' | 'dolci' | 'salate';

function isSavoryLightTemplate(tpl: PlanMealTemplate): boolean {
  const txt = `${tpl.title} ${tpl.ingredients.map((i) => i.name).join(' ')}`.toLowerCase();
  return /uov|omelette|frittata|salmone|tonno|tacchino|bresaola|avocado|hummus|lupini|edamame|olive|cetriol|sedano|feta|caprese|tofu strapazzato|fagioli|salat|fesa/.test(
    txt,
  );
}

export const WeeklyMealPlanner: React.FC<WeeklyMealPlannerProps> = ({
  profile,
  energyProfile,
  onAddMeal,
  onDeleteMeal,
  onOpenProfile,
}) => {
  const [prefs, setPrefs] = useState<WeeklyPlanPreferences>(() => loadSavedPrefs());
  const [overrides, setOverrides] = useState<Record<string, string>>(() => loadSavedOverrides());
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(() => getTodayMondayIndex());
  const [viewMode, setViewMode] = useState<PlannerViewMode>('giorno');
  const [swappingSlotKey, setSwappingSlotKey] = useState<string | null>(null);
  const [swapSearchQuery, setSwapSearchQuery] = useState('');
  const [swapIncludeAllCategories, setSwapIncludeAllCategories] = useState(false);
  const [swapCategoryFilter, setSwapCategoryFilter] = useState<'all' | ProteinCategory>('all');
  const [swapIncludeCrossLight, setSwapIncludeCrossLight] = useState(false);
  const [swapQuickFilter, setSwapQuickFilter] = useState<SwapQuickFilter>('tutte');
  const [checkedShopping, setCheckedShopping] = useState<Record<string, boolean>>({});
  const [copiedList, setCopiedList] = useState(false);
  const [logToast, setLogToast] = useState<{ message: string; mealId: string } | null>(null);
  const [loggingSlotKey, setLoggingSlotKey] = useState<string | null>(null);
  const [showPrefsPanel, setShowPrefsPanel] = useState(false);
  const [showLarnSummary, setShowLarnSummary] = useState(false);
  const [prefsPanelTab, setPrefsPanelTab] = useState<'preferiti' | 'sgraditi'>('preferiti');
  const [customFoodInput, setCustomFoodInput] = useState('');
  const [rotationNotice, setRotationNotice] = useState<string | null>(null);
  const [tappedIngredient, setTappedIngredient] = useState<{
    slotKey: string;
    ingredientIndex: number;
    items: Array<{ id: string; label: string }>;
  } | null>(null);
  const [prefToast, setPrefToast] = useState<{
    message: string;
    tone: 'favorite' | 'dislike';
    undo: () => void;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(PLAN_PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
  }, [prefs]);

  useEffect(() => {
    try {
      localStorage.setItem(PLAN_OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
    } catch {
      // Ignore storage errors
    }
  }, [overrides]);

  useEffect(() => {
    const handleErase = () => {
      setPrefs(DEFAULT_WEEKLY_PLAN_PREFS);
      setOverrides({});
      setCheckedShopping({});
      setSwappingSlotKey(null);
      setTappedIngredient(null);
      setPrefToast(null);
      setLogToast(null);
    };
    window.addEventListener('nutrisenso:data-erased', handleErase);
    return () => window.removeEventListener('nutrisenso:data-erased', handleErase);
  }, []);

  const activeFocus = useMemo(
    () => getActiveFocusModules(profile, energyProfile),
    [profile, energyProfile],
  );

  const activeFocusLabels = useMemo(
    () =>
      activeFocus.map((id) => {
        if (id === 'peso') {
          return `Gestione peso (${WEIGHT_GOAL_LABELS[energyProfile.weightGoal]})`;
        }
        return FOCUS_MODULES.find((m) => m.id === id)?.label || id;
      }),
    [activeFocus, energyProfile.weightGoal],
  );

  const activeAllergenLabels = useMemo(
    () => getProfileBadgeLabels(profile).allergenLabels,
    [profile],
  );

  const dislikedList = prefs.dislikedFoods ?? [];
  const favoriteList = prefs.favoriteFoods ?? [];
  const dislikedTemplateIds = prefs.dislikedTemplateIds ?? [];
  const favoriteTemplateIds = prefs.favoriteTemplateIds ?? [];

  const favoriteFoodSet = useMemo(() => new Set(favoriteList), [favoriteList]);
  const dislikedFoodSet = useMemo(() => new Set(dislikedList), [dislikedList]);
  const favoriteTemplateSet = useMemo(() => new Set(favoriteTemplateIds), [favoriteTemplateIds]);

  const presetOptionIds = useMemo(
    () => new Set(DISLIKED_FOOD_OPTIONS.map((o) => o.id)),
    [],
  );
  const customDislikes = useMemo(
    () => dislikedList.filter((item) => !presetOptionIds.has(item)),
    [dislikedList, presetOptionIds],
  );
  const customFavorites = useMemo(
    () => favoriteList.filter((item) => !presetOptionIds.has(item)),
    [favoriteList, presetOptionIds],
  );

  const totalFavoritesCount = favoriteList.length + favoriteTemplateIds.length;
  const totalDislikesCount = dislikedList.length + dislikedTemplateIds.length;

  const catalogFoodSuggestions = useMemo(() => {
    const trimmed = customFoodInput.trim();
    if (trimmed.length < 2) return [];
    return searchItalianFoods(trimmed, OFFLINE_CREA_FOODS, {
      limit: 8,
      includeTipFallback: false,
    });
  }, [customFoodInput]);

  const catalogStats = useMemo(() => getWeeklyRecipeCatalogStats(), []);

  const plan = useMemo(
    () => generateWeeklyMealPlan(profile, energyProfile, prefs, overrides),
    [profile, energyProfile, prefs, overrides],
  );

  const activeDay = plan.days[selectedDayIndex] ?? plan.days[0];

  // LARN average daily macronutrient percentages (Carbs 45-60%, Protein 15-20%, Fat 20-35%)
  const larnMacroShares = useMemo(() => {
    const avgFat = Math.round(plan.days.reduce((s, d) => s + d.totals.fatGrams, 0) / 7);
    const carbsKcal = plan.avgDailyCarbs * 4;
    const proteinKcal = plan.avgDailyProtein * 4;
    const fatKcal = avgFat * 9;
    const totalMacroKcal = Math.max(1, carbsKcal + proteinKcal + fatKcal);
    return {
      carbsPct: Math.round((carbsKcal / totalMacroKcal) * 100),
      proteinPct: Math.round((proteinKcal / totalMacroKcal) * 100),
      fatPct: Math.round((fatKcal / totalMacroKcal) * 100),
      avgFat,
    };
  }, [plan]);

  const resetSwapFilters = () => {
    setSwapSearchQuery('');
    setSwapIncludeAllCategories(false);
    setSwapCategoryFilter('all');
    setSwapIncludeCrossLight(false);
    setSwapQuickFilter('tutte');
  };

  const handleRegenerateWeek = () => {
    const nextOffset = prefs.seedOffset + 1;
    setOverrides({});
    setSwappingSlotKey(null);
    resetSwapFilters();
    setTappedIngredient(null);
    setPrefs((prev) => ({ ...prev, seedOffset: nextOffset }));
    setRotationNotice(`Rotazione aggiornata alla variante #${nextOffset + 1} (pranzi, cene e ricette ruotati).`);
  };

  const applyFoodStatus = (
    id: string,
    label: string,
    status: 'favorite' | 'disliked' | 'neutral',
    showFeedback = true,
  ) => {
    const prevPrefs = prefs;
    setSwappingSlotKey(null);
    setTappedIngredient(null);

    const isWholeCategory = DISLIKED_FOOD_OPTIONS.some(
      (opt) => opt.id === id && Boolean(opt.proteinCategory),
    );

    setPrefs((prev) => {
      const nextFavs = (prev.favoriteFoods ?? []).filter((x) => x !== id);
      const nextDislikes = (prev.dislikedFoods ?? []).filter((x) => x !== id);
      if (status === 'favorite') nextFavs.push(id);
      if (status === 'disliked') nextDislikes.push(id);
      return {
        ...prev,
        favoriteFoods: nextFavs,
        dislikedFoods: nextDislikes,
      };
    });

    if (showFeedback) {
      if (status === 'favorite') {
        setPrefToast({
          tone: 'favorite',
          message: `«${label}» segnato tra i preferiti: valorizzato nel menu settimanale.`,
          undo: () => {
            setPrefs(prevPrefs);
            setPrefToast(null);
          },
        });
      } else if (status === 'disliked') {
        setPrefToast({
          tone: 'dislike',
          message: isWholeCategory
            ? `«${label}» escluso: sostituiti i piatti interessati e aggiornata la spesa.`
            : `«${label}» sostituito nei tuoi piatti mantenendo le ricette (spesa aggiornata).`,
          undo: () => {
            setPrefs(prevPrefs);
            setPrefToast(null);
          },
        });
      }
    }
  };

  const handleTogglePresetFood = (id: string, label: string, mode: 'preferiti' | 'sgraditi') => {
    if (mode === 'preferiti') {
      const isFav = favoriteFoodSet.has(id);
      applyFoodStatus(id, label, isFav ? 'neutral' : 'favorite', false);
    } else {
      const isDis = dislikedFoodSet.has(id);
      applyFoodStatus(id, label, isDis ? 'neutral' : 'disliked', false);
    }
  };

  const handleAddCustomFoodPref = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customFoodInput.trim().toLowerCase();
    if (!cleaned) return;
    const displayLabel = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    applyFoodStatus(
      cleaned,
      displayLabel,
      prefsPanelTab === 'preferiti' ? 'favorite' : 'disliked',
      true,
    );
    setCustomFoodInput('');
  };

  const handleToggleFavoriteDish = (meal: PlannedMealInstance) => {
    const prevPrefs = prefs;
    const isFav = favoriteTemplateSet.has(meal.templateId);
    setPrefs((prev) => {
      const currentFavs = prev.favoriteTemplateIds ?? [];
      const nextFavs = isFav
        ? currentFavs.filter((id) => id !== meal.templateId)
        : [...currentFavs, meal.templateId];
      const nextDisliked = (prev.dislikedTemplateIds ?? []).filter(
        (id) => id !== meal.templateId,
      );
      return {
        ...prev,
        favoriteTemplateIds: nextFavs,
        dislikedTemplateIds: nextDisliked,
      };
    });
    setPrefToast({
      tone: 'favorite',
      message: isFav
        ? `Rimosso dai piatti preferiti: ${meal.title}`
        : `Salvato tra i piatti preferiti: ${meal.title}`,
      undo: () => {
        setPrefs(prevPrefs);
        setPrefToast(null);
      },
    });
  };

  const handleDislikeDish = (meal: PlannedMealInstance) => {
    const prevPrefs = prefs;
    const prevOverrides = overrides;
    setSwappingSlotKey(null);
    setTappedIngredient(null);
    setOverrides((prev) => {
      if (prev[meal.slotKey] !== meal.templateId) return prev;
      const next = { ...prev };
      delete next[meal.slotKey];
      return next;
    });
    setPrefs((prev) => {
      const nextDisliked = Array.from(
        new Set([...(prev.dislikedTemplateIds ?? []), meal.templateId]),
      );
      const nextFavs = (prev.favoriteTemplateIds ?? []).filter((id) => id !== meal.templateId);
      return {
        ...prev,
        dislikedTemplateIds: nextDisliked,
        favoriteTemplateIds: nextFavs,
      };
    });
    setPrefToast({
      tone: 'dislike',
      message: `Piatto sostituito automaticamente: «${meal.title}»`,
      undo: () => {
        setPrefs(prevPrefs);
        setOverrides(prevOverrides);
        setPrefToast(null);
      },
    });
  };

  const handleRemoveTemplatePref = (templateId: string, kind: 'favorite' | 'disliked') => {
    setPrefs((prev) =>
      kind === 'favorite'
        ? {
            ...prev,
            favoriteTemplateIds: (prev.favoriteTemplateIds ?? []).filter(
              (id) => id !== templateId,
            ),
          }
        : {
            ...prev,
            dislikedTemplateIds: (prev.dislikedTemplateIds ?? []).filter(
              (id) => id !== templateId,
            ),
          },
    );
  };

  const handleClearPreferences = (scope: 'preferiti' | 'sgraditi' | 'all') => {
    setOverrides({});
    setSwappingSlotKey(null);
    setTappedIngredient(null);
    setPrefs((prev) => ({
      ...prev,
      ...(scope === 'preferiti' || scope === 'all'
        ? { favoriteFoods: [], favoriteTemplateIds: [] }
        : {}),
      ...(scope === 'sgraditi' || scope === 'all'
        ? { dislikedFoods: [], dislikedTemplateIds: [] }
        : {}),
    }));
  };

  const handleApplySwap = (slotKey: string, templateId: string, templateTitle?: string) => {
    const prevOverrides = overrides;
    setOverrides((prev) => ({ ...prev, [slotKey]: templateId }));
    setSwappingSlotKey(null);
    resetSwapFilters();
    if (templateTitle) {
      setPrefToast({
        tone: 'favorite',
        message: `Piatto aggiornato (${templateTitle}): rotazione e spesa ricalcolate.`,
        undo: () => {
          setOverrides(prevOverrides);
          setPrefToast(null);
        },
      });
    }
  };

  const handleSwapBetweenSlots = (
    dayIndex: number,
    slotAKey: string,
    slotBKey: string,
    description: string,
  ) => {
    const targetDay = plan.days[dayIndex];
    const mealA = targetDay?.meals.find((m) => m.slotKey === slotAKey);
    const mealB = targetDay?.meals.find((m) => m.slotKey === slotBKey);
    if (!mealA || !mealB) return;

    const prevOverrides = overrides;
    setSwappingSlotKey(null);
    resetSwapFilters();
    setTappedIngredient(null);
    setOverrides((prev) => ({
      ...prev,
      [slotAKey]: mealB.templateId,
      [slotBKey]: mealA.templateId,
    }));
    setPrefToast({
      tone: 'favorite',
      message: `${description}: rotazione settimanale e spesa riadeguate in automatico.`,
      undo: () => {
        setOverrides(prevOverrides);
        setPrefToast(null);
      },
    });
  };

  const handleResetOverrides = () => {
    const prevOverrides = overrides;
    setOverrides({});
    setSwappingSlotKey(null);
    resetSwapFilters();
    setTappedIngredient(null);
    setPrefToast({
      tone: 'favorite',
      message: 'Ripristinata la rotazione automatica LARN originale.',
      undo: () => {
        setOverrides(prevOverrides);
        setPrefToast(null);
      },
    });
  };

  const handleLogPlannedMeal = async (meal: PlannedMealInstance) => {
    setLoggingSlotKey(meal.slotKey);
    try {
      const created = await onAddMeal(
        {
          title: meal.title,
          mealType: meal.slot,
          notes: `Dal piano settimanale LARN (${activeDay.dayName} · ${meal.ingredientsSummary})`,
          imageDataUrl: '',
          qualityTier: 'ottimo',
          novaGroup: 1,
          creaGroups: meal.creaGroups,
          carbsGrams: meal.carbsGrams,
          fiberGrams: meal.fiberGrams,
          sugarsGrams: meal.sugarsGrams,
          glycemicImpact: meal.glycemicImpact,
          satietyLevel: 4,
          mindfulContext: 'fame_fisica',
          allergenWarnings: [],
          aiInsight: meal.clinicalNote,
          eatenAt: new Date().toISOString(),
        },
        {
          kcal: meal.kcal,
          proteinGrams: meal.proteinGrams,
          fatGrams: meal.fatGrams,
        },
      );
      setLogToast({
        message: `Registrato nel diario di oggi: ${created.title}`,
        mealId: created.id,
      });
    } finally {
      setLoggingSlotKey(null);
    }
  };

  const handleCopyShoppingList = async () => {
    const text = plan.shoppingList
      .map(
        (group) =>
          `${group.aisle.toUpperCase()}\n${group.items
            .map((item) => `- ${item.name}: ${item.displayAmount}`)
            .join('\n')}`,
      )
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedList(true);
      setTimeout(() => setCopiedList(false), 2200);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Profile-Linked LARN Calibration Panel + Rotation & Disliked Foods */}
      <section className="bg-white rounded-3xl border border-[#E8DFD1] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-medium text-[#1E6B4B]">
              Linee Guida SINU-LARN · CREA 2018 · {catalogStats.total} ricette bilanciate
            </p>
            <h2 className="text-xl sm:text-2xl font-semibold text-[#1F2922] tracking-tight">
              Piano alimentare settimanale personalizzato
            </h2>
            <p className="text-sm text-[#56645B] leading-relaxed">
              Calibrato automaticamente su obiettivi e allergeni del Profilo ({catalogStats.breakfasts}{' '}
              colazioni, {catalogStats.snacks} spuntini, {catalogStats.mains} piatti principali). Puoi
              scambiare pranzo e cena o colazione e spuntini e scegliere tra tutte le varianti compatibili.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRegenerateWeek}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17553B] transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            <span>
              Genera nuova rotazione
              {prefs.seedOffset > 0 ? ` (#${prefs.seedOffset + 1})` : ''}
            </span>
          </button>
        </div>

        {/* Single Source of Truth: Linked Profile Objectives Summary */}
        <div className="rounded-2xl border border-[#E8DFD1] bg-[#FAF7F2] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-xs text-[#4A5B50] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-semibold text-[#1F2922]">Obiettivi collegati dal Profilo:</span>
              <span className="font-semibold text-[#1E6B4B]">
                {activeFocusLabels.length > 0
                  ? activeFocusLabels.join(' · ')
                  : 'Benessere generale mediterraneo'}
              </span>
            </div>
            <div className="text-xs text-[#56645B] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
              <span>
                Fascia calibrata: {plan.energyEstimate.targetKcalMin}–{plan.energyEstimate.targetKcalMax}{' '}
                kcal/giorno (porzioni ×{plan.scaleFactor.toFixed(2)})
              </span>
              {activeAllergenLabels.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#991B1B]">
                    Allergeni esclusi: {activeAllergenLabels.join(', ')}
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenProfile}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DDD3C3] bg-white hover:bg-[#F5EFE5] text-xs font-semibold text-[#C4652D] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Modifica obiettivi nel Profilo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {rotationNotice && (
          <div
            role="status"
            className="rounded-xl border border-[#C8DFCE] bg-[#F2F8F3] px-3.5 py-2.5 text-xs text-[#1E6B4B] flex items-center justify-between gap-3"
          >
            <span className="font-medium">{rotationNotice}</span>
            <button
              type="button"
              onClick={() => setRotationNotice(null)}
              aria-label="Chiudi avviso rotazione"
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg hover:bg-white/60"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {plan.rebalanceNotice && (
          <div
            role="status"
            className="rounded-xl border border-[#C8DFCE] bg-[#FAF7F2] px-3.5 py-2.5 text-xs text-[#1F2922] flex flex-wrap items-center justify-between gap-2.5"
          >
            <span className="font-medium text-[#1E6B4B]">{plan.rebalanceNotice}</span>
            <button
              type="button"
              onClick={handleResetOverrides}
              className="min-h-[34px] px-3 py-1 rounded-lg border border-[#DDD3C3] bg-white hover:bg-[#EFE8DC] text-xs font-semibold text-[#1F2922] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Ripristina rotazione base</span>
            </button>
          </div>
        )}

        {/* Style, Cadence & Disliked Foods Controls */}
        <div className="pt-3 border-t border-[#EFE8DC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#EFE8DC] rounded-xl">
              {DIETARY_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setOverrides({});
                    setPrefs((prev) => ({ ...prev, dietaryStyle: st.id }));
                  }}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    prefs.dietaryStyle === st.id
                      ? 'bg-white text-[#1F2922] shadow-xs font-semibold'
                      : 'text-[#56645B] hover:text-[#1F2922]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#EFE8DC] rounded-xl">
              {(
                [
                  { id: 'due_spuntini', label: '2 spuntini' },
                  { id: 'uno_spuntino', label: '1 spuntino' },
                ] as Array<{ id: SnackCadence; label: string }>
              ).map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setPrefs((prev) => ({ ...prev, snackCadence: sc.id }))}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    prefs.snackCadence === sc.id
                      ? 'bg-white text-[#1F2922] shadow-xs font-semibold'
                      : 'text-[#56645B] hover:text-[#1F2922]'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {prefs.dietaryStyle === 'mediterraneo' &&
              !activeFocus.includes('colesterolo') &&
              !activeFocus.includes('pressione') && (
                <button
                  type="button"
                  aria-pressed={prefs.avoidRedMeat}
                  onClick={() => {
                    setOverrides({});
                    setPrefs((prev) => ({ ...prev, avoidRedMeat: !prev.avoidRedMeat }));
                  }}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                    prefs.avoidRedMeat
                      ? 'border-[#1E6B4B] bg-[#F2F8F4] text-[#1E6B4B]'
                      : 'border-[#DDD3C3] bg-white text-[#4A5B50] hover:bg-[#FAF7F2]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{prefs.avoidRedMeat ? 'Carne rossa esclusa' : 'Escludi carne rossa'}</span>
                </button>
              )}

            <button
              type="button"
              aria-expanded={showPrefsPanel}
              onClick={() => setShowPrefsPanel((prev) => !prev)}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                totalFavoritesCount > 0 || totalDislikesCount > 0 || showPrefsPanel
                  ? 'border-[#1E6B4B] bg-[#F2F8F4] text-[#1E6B4B]'
                  : 'border-[#DDD3C3] bg-white text-[#1F2922] hover:bg-[#FAF7F2]'
              }`}
            >
              <Heart className="w-3.5 h-3.5" />
              <span>
                Preferiti e sgraditi
                {totalFavoritesCount > 0 || totalDislikesCount > 0
                  ? ` (${totalFavoritesCount > 0 ? `♥ ${totalFavoritesCount}` : ''}${
                      totalFavoritesCount > 0 && totalDislikesCount > 0 ? ' · ' : ''
                    }${totalDislikesCount > 0 ? `✕ ${totalDislikesCount}` : ''})`
                  : ''}
              </span>
              {showPrefsPanel ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Active Favorites & Dislikes Summary Line when Panel is Collapsed */}
        {!showPrefsPanel && (totalFavoritesCount > 0 || totalDislikesCount > 0) && (
          <div className="text-xs text-[#4A5B50] flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFE8DC]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {(plan.activeFavorites.length > 0 || favoriteTemplateIds.length > 0) && (
                <span>
                  <span className="font-semibold text-[#1E6B4B]">♥ Preferiti:</span>{' '}
                  {[
                    ...plan.activeFavorites,
                    ...(favoriteTemplateIds.length > 0
                      ? [
                          `${favoriteTemplateIds.length} ${
                            favoriteTemplateIds.length === 1 ? 'piatto' : 'piatti'
                          }`,
                        ]
                      : []),
                  ].join(', ')}
                </span>
              )}
              {(plan.excludedDislikes.length > 0 || dislikedTemplateIds.length > 0) && (
                <span>
                  <span className="font-semibold text-[#C4652D]">✕ Esclusi:</span>{' '}
                  {[
                    ...plan.excludedDislikes,
                    ...(dislikedTemplateIds.length > 0
                      ? [
                          `${dislikedTemplateIds.length} ${
                            dislikedTemplateIds.length === 1 ? 'piatto' : 'piatti'
                          }`,
                        ]
                      : []),
                  ].join(', ')}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => handleClearPreferences('all')}
              className="text-xs font-semibold text-[#56645B] hover:text-[#1F2922] hover:underline whitespace-nowrap"
            >
              Ripristina tutto
            </button>
          </div>
        )}

        {/* Expandable Unified Preferiti & Sgraditi Panel */}
        {showPrefsPanel && (
          <div className="pt-4 border-t border-[#EFE8DC] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-[#EFE8DC] rounded-xl">
                <button
                  type="button"
                  onClick={() => setPrefsPanelTab('preferiti')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    prefsPanelTab === 'preferiti'
                      ? 'bg-white text-[#1E6B4B] shadow-xs'
                      : 'text-[#56645B] hover:text-[#1F2922]'
                  }`}
                >
                  <Heart className="w-3.5 h-3.5" />
                  <span>Preferiti ({totalFavoritesCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrefsPanelTab('sgraditi')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    prefsPanelTab === 'sgraditi'
                      ? 'bg-white text-[#C4652D] shadow-xs'
                      : 'text-[#56645B] hover:text-[#1F2922]'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Non voglio mangiare ({totalDislikesCount})</span>
                </button>
              </div>

              {((prefsPanelTab === 'preferiti' && totalFavoritesCount > 0) ||
                (prefsPanelTab === 'sgraditi' && totalDislikesCount > 0)) && (
                <button
                  type="button"
                  onClick={() => handleClearPreferences(prefsPanelTab)}
                  className="min-h-[36px] px-3 rounded-lg border border-[#DDD3C3] bg-white text-xs font-semibold text-[#56645B] hover:text-[#1F2922] whitespace-nowrap"
                >
                  {prefsPanelTab === 'preferiti' ? 'Svuota preferiti' : 'Ripristina esclusi'}
                </button>
              )}
            </div>

            <p className="text-xs text-[#56645B]">
              {prefsPanelTab === 'preferiti'
                ? 'Tocca gli alimenti che ami di più (oppure tocca ♥ sui piatti e sugli ingredienti del menu): li valorizziamo subito nella rotazione settimanale.'
                : 'Tocca un ingrediente che non vuoi mangiare: lo sostituiamo all’interno delle ricette mantenendo i tuoi piatti. Se invece escludi un’intera categoria (es. Pesce) o premi 👎 su un piatto, sostituiamo la ricetta.'}
            </p>

            <div className="flex flex-wrap gap-2">
              {DISLIKED_FOOD_OPTIONS.map((opt) => {
                const isFav = favoriteFoodSet.has(opt.id);
                const isExcluded = dislikedFoodSet.has(opt.id);
                const isActiveInCurrentMode =
                  prefsPanelTab === 'preferiti' ? isFav : isExcluded;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={isActiveInCurrentMode}
                    onClick={() => handleTogglePresetFood(opt.id, opt.label, prefsPanelTab)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      isFav
                        ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white font-semibold'
                        : isExcluded
                          ? 'border-[#C4652D] bg-[#C4652D] text-white font-semibold'
                          : 'border-[#DDD3C3] bg-[#FAF7F2] text-[#1F2922] hover:bg-[#EFE8DC]'
                    }`}
                  >
                    {isFav && <Heart className="w-3.5 h-3.5 fill-white" />}
                    {isExcluded && <X className="w-3.5 h-3.5" />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Custom Free-Text Ingredient Input */}
            <form
              onSubmit={handleAddCustomFoodPref}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1"
            >
              <div className="relative flex-1">
                <input
                  type="text"
                  value={customFoodInput}
                  onChange={(e) => setCustomFoodInput(e.target.value)}
                  placeholder={
                    prefsPanelTab === 'preferiti'
                      ? 'Cerca tra oltre 1.100 alimenti da preferire (es. carciofi, bulgur, lamponi, skyr…)'
                      : 'Cerca tra oltre 1.100 alimenti da escludere (es. carote, farro, sgombro, melanzane…)'
                  }
                  className="w-full min-h-[44px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] pl-3.5 pr-9 py-2 text-xs sm:text-sm text-[#1F2922] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                />
                {customFoodInput && (
                  <button
                    type="button"
                    onClick={() => setCustomFoodInput('')}
                    aria-label="Pulisci ricerca ingrediente"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#56645B] hover:text-[#1F2922]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={!customFoodInput.trim()}
                className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                  prefsPanelTab === 'preferiti'
                    ? 'border-[#1E6B4B] bg-[#F2F8F4] text-[#1E6B4B] hover:bg-[#E4F1E8]'
                    : 'border-[#C4652D] bg-[#FFF8F2] text-[#C4652D] hover:bg-[#FDECE0]'
                }`}
              >
                {prefsPanelTab === 'preferiti' ? 'Aggiungi ai preferiti' : 'Escludi ingrediente'}
              </button>
            </form>

            {/* Live Catalog Typeahead Suggestions (from 1,162 CREA/Italian foods) */}
            {catalogFoodSuggestions.length > 0 && (
              <div className="rounded-xl border border-[#E8DFD1] bg-[#FAF7F2] p-2.5 space-y-1.5">
                <p className="text-[11px] font-medium text-[#56645B]">
                  Suggerimenti dal catalogo alimentare (1 tocco per{' '}
                  {prefsPanelTab === 'preferiti' ? 'preferire' : 'escludere'}):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {catalogFoodSuggestions.map((food) => {
                    const cleanName = food.name.split('(')[0].trim();
                    const prefKey = cleanName.toLowerCase();
                    const isAlreadyActive =
                      prefsPanelTab === 'preferiti'
                        ? favoriteFoodSet.has(prefKey)
                        : dislikedFoodSet.has(prefKey);
                    return (
                      <button
                        key={`sug-${food.id}`}
                        type="button"
                        onClick={() => {
                          applyFoodStatus(
                            prefKey,
                            cleanName,
                            prefsPanelTab === 'preferiti' ? 'favorite' : 'disliked',
                            true,
                          );
                          setCustomFoodInput('');
                        }}
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs inline-flex items-center gap-1.5 transition-colors ${
                          isAlreadyActive
                            ? prefsPanelTab === 'preferiti'
                              ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white font-semibold'
                              : 'border-[#C4652D] bg-[#C4652D] text-white font-semibold'
                            : 'border-[#DDD3C3] bg-white text-[#1F2922] hover:border-[#1E6B4B] hover:bg-[#F2F8F4]'
                        }`}
                      >
                        <Plus className="w-3 h-3 shrink-0" />
                        <span>{cleanName}</span>
                        <span className="text-[10px] opacity-70">{food.category.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Custom Personal Ingredients & Individual Dishes tapped from the menu */}
            {prefsPanelTab === 'preferiti' &&
              (customFavorites.length > 0 || favoriteTemplateIds.length > 0) && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-[#56645B]">Salvati dal menu:</span>
                  {customFavorites.map((item) => (
                    <button
                      key={`cfav-${item}`}
                      type="button"
                      onClick={() => applyFoodStatus(item, item, 'neutral', false)}
                      className="min-h-[36px] px-3 py-1 rounded-xl border border-[#1E6B4B] bg-[#F2F8F4] text-xs font-semibold text-[#1E6B4B] inline-flex items-center gap-1.5 hover:bg-[#E4F1E8]"
                    >
                      <Heart className="w-3 h-3 fill-[#1E6B4B]" />
                      <span>{item}</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ))}
                  {favoriteTemplateIds.map((tplId) => (
                    <button
                      key={`tfav-${tplId}`}
                      type="button"
                      onClick={() => handleRemoveTemplatePref(tplId, 'favorite')}
                      className="min-h-[36px] max-w-full px-3 py-1 rounded-xl border border-[#1E6B4B]/50 bg-white text-xs font-medium text-[#1E6B4B] inline-flex items-center gap-1.5 hover:bg-[#F2F8F4]"
                    >
                      <Heart className="w-3 h-3 fill-[#1E6B4B] shrink-0" />
                      <span className="truncate max-w-[220px]">
                        {getPlanTemplateTitleById(tplId) || tplId}
                      </span>
                      <X className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  ))}
                </div>
              )}

            {prefsPanelTab === 'sgraditi' &&
              (customDislikes.length > 0 || dislikedTemplateIds.length > 0) && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-[#56645B]">Esclusi dal menu:</span>
                  {customDislikes.map((item) => (
                    <button
                      key={`cdis-${item}`}
                      type="button"
                      onClick={() => applyFoodStatus(item, item, 'neutral', false)}
                      className="min-h-[36px] px-3 py-1 rounded-xl border border-[#C4652D] bg-[#FFF8F2] text-xs font-semibold text-[#C4652D] inline-flex items-center gap-1.5 hover:bg-[#FDECE0]"
                    >
                      <span>{item}</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ))}
                  {dislikedTemplateIds.map((tplId) => (
                    <button
                      key={`tdis-${tplId}`}
                      type="button"
                      onClick={() => handleRemoveTemplatePref(tplId, 'disliked')}
                      className="min-h-[36px] max-w-full px-3 py-1 rounded-xl border border-[#C4652D]/50 bg-white text-xs font-medium text-[#C4652D] inline-flex items-center gap-1.5 hover:bg-[#FFF8F2]"
                    >
                      <ThumbsDown className="w-3 h-3 shrink-0" />
                      <span className="truncate max-w-[220px]">
                        {getPlanTemplateTitleById(tplId) || tplId}
                      </span>
                      <X className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
          </div>
        )}

        {/* Graceful Notice when Extreme Dislikes + Allergens Required Fallback */}
        {plan.unresolvedDislikeNotice && (
          <div
            role="status"
            className="rounded-2xl border border-[#E5C9A8] bg-[#FFF8EE] px-4 py-3 text-xs text-[#854D0E] flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#C4652D]" />
            <span>{plan.unresolvedDislikeNotice}</span>
          </div>
        )}
      </section>

      {/* Instant Tap Preference Confirmation Toast with Undo */}
      {prefToast && (
        <UndoToastBanner
          message={prefToast.message}
          tone={prefToast.tone === 'favorite' ? 'favorite' : 'warning'}
          onUndo={prefToast.undo}
          onDismiss={() => setPrefToast(null)}
          dismissAriaLabel="Chiudi conferma preferenza"
        />
      )}

      {/* Confirmation Toast when logging a planned meal directly to Diario */}
      {logToast && (
        <UndoToastBanner
          message={logToast.message}
          tone="success"
          onUndo={() => {
            void onDeleteMeal(logToast.mealId);
            setLogToast(null);
          }}
          onDismiss={() => setLogToast(null)}
          dismissAriaLabel="Chiudi avviso"
        />
      )}

      {/* 2. Compact Collapsible LARN & Weekly Rotation Bar (Keeps Daily Meals Above the Fold) */}
      <div className="bg-white rounded-2xl border border-[#E8DFD1] overflow-hidden">
        <button
          type="button"
          aria-expanded={showLarnSummary}
          onClick={() => setShowLarnSummary((prev) => !prev)}
          className="w-full min-h-[48px] px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-[#FAF7F2] transition-colors"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-semibold text-[#1F2922]">Bilancio LARN & Rotazione 7 giorni</span>
            <span className="font-mono tabular-nums text-[#C4652D] font-semibold">
              ~{plan.avgDailyKcal} kcal/dì
            </span>
            <span className="text-[#56645B] font-mono tabular-nums">
              CHO {larnMacroShares.carbsPct}% · Prot {larnMacroShares.proteinPct}% · Grassi{' '}
              {larnMacroShares.fatPct}% · Fibre {plan.avgDailyFiber}g
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E6B4B] whitespace-nowrap shrink-0">
            <span>{showLarnSummary ? 'Nascondi dettagli' : 'Mostra dettagli'}</span>
            {showLarnSummary ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </button>

        {showLarnSummary && (
          <div className="border-t border-[#EFE8DC] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Balanced Weekly Food Rotation (CREA / LARN) */}
            <div className="lg:col-span-7 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#1F2922]">
                  Rotazione bilanciata degli alimenti nella settimana
                </h3>
                <p className="text-xs text-[#56645B] mt-0.5">
                  Frequenze sui 14 pasti principali (pranzi e cene) secondo CREA 2018 e SINU-LARN
                </p>
              </div>

              <div className="divide-y divide-[#EFE8DC]">
                {plan.rotationSummary.map((item) => {
                  const barPct = Math.min(
                    100,
                    item.id === 'verdure'
                      ? 100
                      : item.id === 'carne_rossa'
                        ? Math.round((item.actualCount / 2) * 100)
                        : Math.round((item.actualCount / 6) * 100),
                  );
                  return (
                    <div key={item.id} className="py-3 first:pt-1 last:pb-1 space-y-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#1F2922]">{item.label}</span>
                        <div className="flex items-center gap-2 text-[#56645B]">
                          <span className="font-mono tabular-nums font-semibold text-[#1F2922]">
                            {item.id === 'verdure'
                              ? `${item.actualCount}/14`
                              : `${item.actualCount} ${item.actualCount === 1 ? 'volta' : 'volte'}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Obiettivo: {item.targetText}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              item.met ? 'font-semibold text-[#1E6B4B]' : 'font-semibold text-[#B45309]'
                            }
                          >
                            {item.met ? 'In linea' : 'Da rivedere'}
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#F2ECE1] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            item.met ? 'bg-[#1E6B4B]' : 'bg-[#C4652D]'
                          }`}
                          style={{ width: `${Math.max(item.actualCount > 0 ? 12 : 4, barPct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: LARN Macronutrient & Fiber Summary + Personal Principles */}
            <div className="lg:col-span-5 lg:border-l lg:border-[#EFE8DC] lg:pl-6 space-y-5">
              <div className="space-y-3">
                <div>
                  <h3 className="text-base font-semibold text-[#1F2922]">
                    Ripartizione media giornaliera (LARN)
                  </h3>
                  <p className="text-xs text-[#56645B] mt-0.5">
                    Media calcolata sui 7 giorni del piano generato
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="rounded-2xl bg-[#FFFBF3] p-3">
                    <p className="text-xs text-[#6B5A45]">Energia media</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-[#C4652D] mt-0.5">
                      ~{plan.avgDailyKcal} kcal
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F4F8F4] p-3">
                    <p className="text-xs text-[#4F6256]">Fibre (LARN ≥ 25g)</p>
                    <p className="text-lg font-semibold font-mono tabular-nums text-[#1E6B4B] mt-0.5">
                      {plan.avgDailyFiber} g
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-[#EFE8DC] text-xs pt-1">
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#4A5B50]">Carboidrati (LARN 45–60%)</span>
                    <span className="font-mono tabular-nums font-semibold text-[#1F2922]">
                      {plan.avgDailyCarbs} g · {larnMacroShares.carbsPct}%
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#4A5B50]">Proteine (LARN 15–20%)</span>
                    <span className="font-mono tabular-nums font-semibold text-[#1F2922]">
                      {plan.avgDailyProtein} g · {larnMacroShares.proteinPct}%
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[#4A5B50]">Grassi buoni (LARN 20–35%)</span>
                    <span className="font-mono tabular-nums font-semibold text-[#1F2922]">
                      {larnMacroShares.avgFat} g · {larnMacroShares.fatPct}%
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#EFE8DC] space-y-2">
                <p className="text-xs font-semibold text-[#1F2922]">Criteri applicati al tuo piano</p>
                <ul className="space-y-1.5 text-xs text-[#4A5B50] leading-relaxed">
                  {plan.personalPrinciples.map((principle, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-[#1E6B4B] font-semibold mt-0.5" aria-hidden="true">
                        ·
                      </span>
                      <span>{principle}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Interactive View Mode Bar (Day / Full 7-Day Matrix / Shopping List) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#EFE8DC] rounded-xl self-start">
          <button
            type="button"
            onClick={() => setViewMode('giorno')}
            className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'giorno'
                ? 'bg-white text-[#1F2922] shadow-xs'
                : 'text-[#56645B] hover:text-[#1F2922]'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>Dettaglio giorno</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('settimana')}
            className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'settimana'
                ? 'bg-white text-[#1F2922] shadow-xs'
                : 'text-[#56645B] hover:text-[#1F2922]'
            }`}
          >
            <Grid2x2 className="w-4 h-4" />
            <span>Vista 7 giorni</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('spesa')}
            className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'spesa'
                ? 'bg-white text-[#1F2922] shadow-xs'
                : 'text-[#56645B] hover:text-[#1F2922]'
            }`}
          >
            <ShoppingBasket className="w-4 h-4" />
            <span>Lista spesa</span>
          </button>
        </div>

        <p className="text-xs text-[#56645B]">
          Piano educativo deterministico (non sostituisce il piano prescritto dal medico o dietista).
        </p>
      </div>

      {/* VIEW A: Single-Day Detailed Meals with Swap & 1-Tap Diary Logging */}
      {viewMode === 'giorno' && (
        <div className="space-y-4">
          {/* Horizontal 7-Day Thumb Selector */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {plan.days.map((day) => {
              const isSelected = day.dayIndex === selectedDayIndex;
              return (
                <button
                  key={day.dayIndex}
                  type="button"
                  onClick={() => {
                    setSelectedDayIndex(day.dayIndex);
                    setSwappingSlotKey(null);
                    resetSwapFilters();
                  }}
                  className={`min-h-[52px] rounded-2xl border px-2 py-2 flex flex-col items-center justify-center transition-colors ${
                    isSelected
                      ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white'
                      : 'border-[#E8DFD1] bg-white text-[#1F2922] hover:bg-[#F5EFE5]'
                  }`}
                >
                  <span className="text-xs font-semibold">{day.dayShort}</span>
                  <span
                    className={`text-[11px] font-mono tabular-nums mt-0.5 hidden sm:inline ${
                      isSelected ? 'text-white/85' : 'text-[#56645B]'
                    }`}
                  >
                    {day.totals.kcal} kcal
                  </span>
                </button>
              );
            })}
          </div>

          {/* Selected Day Summary Bar */}
          <div className="bg-white rounded-2xl border border-[#E8DFD1] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#1F2922]">{activeDay.dayName}</h3>
              <p className="text-xs text-[#56645B]">
                {activeDay.meals.length} pasti bilanciati con verdure e cereali integrali
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-[#384A3F] flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-semibold text-[#C4652D]">~{activeDay.totals.kcal} kcal</span>
              <span aria-hidden="true">·</span>
              <span>CHO {activeDay.totals.carbsGrams}g</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#1E6B4B]">Fibre {activeDay.totals.fiberGrams}g</span>
              <span aria-hidden="true">·</span>
              <span>Prot {activeDay.totals.proteinGrams}g</span>
            </div>
          </div>

          {/* Quick Tap Hint */}
          <p className="text-xs text-[#56645B] px-1">
            Tocca <span className="font-semibold text-[#1E6B4B]">♥</span> o{' '}
            <span className="font-semibold text-[#C4652D]">👎</span> su un piatto, oppure tocca un
            singolo ingrediente per segnarlo come preferito o da evitare in tutta la settimana.
          </p>

          {/* Meal Cards for Selected Day */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {activeDay.meals.map((meal) => {
              const isSwapping = swappingSlotKey === meal.slotKey;
              const isDishFavorite = favoriteTemplateSet.has(meal.templateId);
              const isMainSlot = meal.slot === 'pranzo' || meal.slot === 'cena';
              const rawAlternatives: PlanMealTemplate[] = isSwapping
                ? getAlternativesForSlot(
                    meal.slot,
                    meal.templateId,
                    profile,
                    prefs,
                    meal.proteinCategory,
                    {
                      includeAllCategories: isMainSlot && swapIncludeAllCategories,
                      includeCrossSlotLight: !isMainSlot && swapIncludeCrossLight,
                    },
                  )
                : [];
              const swapQueryNorm = swapSearchQuery.trim().toLowerCase();
              const alternatives = isSwapping
                ? rawAlternatives.filter((alt) => {
                    if (
                      isMainSlot &&
                      swapIncludeAllCategories &&
                      swapCategoryFilter !== 'all' &&
                      alt.proteinCategory !== swapCategoryFilter
                    ) {
                      return false;
                    }
                    if (swapQueryNorm) {
                      const matchesSearch =
                        alt.title.toLowerCase().includes(swapQueryNorm) ||
                        alt.ingredients.some((ing) =>
                          ing.name.toLowerCase().includes(swapQueryNorm),
                        );
                      if (!matchesSearch) return false;
                    }
                    if (swapQuickFilter === 'preferite') {
                      const isFavDish =
                        favoriteTemplateSet.has(alt.id) ||
                        alt.ingredients.some((ing) =>
                          extractIngredientPreferences(ing.name).some((p) =>
                            favoriteFoodSet.has(p.id),
                          ),
                        );
                      if (!isFavDish) return false;
                    } else if (swapQuickFilter === 'veloci') {
                      if (alt.prepMinutes > (isMainSlot ? 15 : 5)) return false;
                    } else if (swapQuickFilter === 'dolci' && !isMainSlot) {
                      if (isSavoryLightTemplate(alt)) return false;
                    } else if (swapQuickFilter === 'salate' && !isMainSlot) {
                      if (!isSavoryLightTemplate(alt)) return false;
                    }
                    return true;
                  })
                : [];
              const activeTappedIng =
                tappedIngredient && tappedIngredient.slotKey === meal.slotKey
                  ? tappedIngredient
                  : null;

              return (
                <article
                  key={meal.slotKey}
                  className="bg-white rounded-3xl border border-[#E8DFD1] p-5 flex flex-col justify-between space-y-3.5"
                >
                  <div className="space-y-2.5">
                    {/* Top Metadata Line + Direct 1-Tap Like/Dislike Dish Buttons */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs text-[#56645B] flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-1">
                        <span className="font-semibold text-[#1E6B4B]">{meal.slotLabel}</span>
                        {meal.proteinLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-[#1F2922]">{meal.proteinLabel}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{meal.prepMinutes} min</span>
                        <span aria-hidden="true">·</span>
                        <span>Impatto {meal.glycemicImpact}</span>
                      </div>

                      <div className="flex items-center gap-1 -mr-1.5 -mt-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleFavoriteDish(meal)}
                          aria-label={
                            isDishFavorite
                              ? `Rimuovi ${meal.title} dai preferiti`
                              : `Segna ${meal.title} come preferito`
                          }
                          aria-pressed={isDishFavorite}
                          title={isDishFavorite ? 'Piatto preferito' : 'Segna piatto preferito'}
                          className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
                            isDishFavorite
                              ? 'bg-[#F2F8F4] text-[#1E6B4B]'
                              : 'text-[#7A8A80] hover:text-[#1E6B4B] hover:bg-[#F2F8F4]'
                          }`}
                        >
                          <Heart
                            className={`w-4 h-4 ${isDishFavorite ? 'fill-[#1E6B4B]' : ''}`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDislikeDish(meal)}
                          aria-label={`Non mi piace ${meal.title}: sostituisci piatto`}
                          title="Non mi piace: sostituisci questo piatto"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#7A8A80] hover:text-[#C4652D] hover:bg-[#FFF8F2] transition-colors"
                        >
                          <ThumbsDown className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <h4 className="text-base font-semibold text-[#1F2922] leading-snug">
                      {meal.title}
                    </h4>

                    {/* Tappable Ingredient List (1 tap -> Preferito or Non lo mangio, with in-place substitution) */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {meal.ingredients.map((ing, idx) => {
                        const prefItems = extractIngredientPreferences(ing.name);
                        const isIngFav = prefItems.some((p) => favoriteFoodSet.has(p.id));
                        const isSelected =
                          activeTappedIng?.ingredientIndex === idx;
                        return (
                          <button
                            key={`${meal.slotKey}-ing-${idx}`}
                            type="button"
                            onClick={() =>
                              setTappedIngredient((prev) =>
                                prev &&
                                prev.slotKey === meal.slotKey &&
                                prev.ingredientIndex === idx
                                  ? null
                                  : { slotKey: meal.slotKey, ingredientIndex: idx, items: prefItems },
                              )
                            }
                            title={`Tocca per segnare «${prefItems.map((p) => p.label).join(' / ')}» come preferito o da sostituire nel piatto`}
                            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] leading-tight inline-flex items-center gap-1 transition-colors ${
                              isSelected
                                ? 'border-[#1F2922] bg-[#1F2922] text-white font-semibold'
                                : isIngFav
                                  ? 'border-[#BBD9C6] bg-[#F2F8F4] text-[#1E6B4B] font-medium'
                                  : 'border-[#EFE8DC] bg-[#FAF7F2] text-[#4A5B50] hover:border-[#C8DFCE] hover:bg-[#F2F8F4] hover:text-[#1F2922]'
                            }`}
                          >
                            {isIngFav && !isSelected && (
                              <Heart className="w-2.5 h-2.5 fill-[#1E6B4B] text-[#1E6B4B] shrink-0" />
                            )}
                            <span>
                              {ing.name} <span className="font-mono">{ing.grams}g</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Subtle In-Place Ingredient Substitution Line (Recipe Preserved!) */}
                    {meal.substitutions && meal.substitutions.length > 0 && (
                      <p className="text-[11px] text-[#1E6B4B] flex items-center gap-1.5 leading-snug">
                        <ArrowLeftRight className="w-3 h-3 shrink-0" />
                        <span>
                          Adattato nel piatto:{' '}
                          <span className="font-medium">
                            {meal.substitutions.map((s) => `${s.from} → ${s.to}`).join(' · ')}
                          </span>
                        </span>
                      </p>
                    )}

                    {/* Inline 2-Tap Action Strip for Tapped Ingredient (supports compound ingredients too) */}
                    {activeTappedIng && (
                      <div className="rounded-xl border border-[#DDD3C3] bg-[#FFFBF3] px-3 py-2 space-y-2">
                        {activeTappedIng.items.map((item, itemIdx) => {
                          const isFav = favoriteFoodSet.has(item.id);
                          return (
                            <div
                              key={item.id}
                              className={`flex flex-wrap items-center justify-between gap-2 ${
                                itemIdx > 0 ? 'pt-2 border-t border-[#EFE8DC]' : ''
                              }`}
                            >
                              <span className="text-xs font-semibold text-[#1F2922]">
                                {item.label}:
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    applyFoodStatus(
                                      item.id,
                                      item.label,
                                      isFav ? 'neutral' : 'favorite',
                                      true,
                                    )
                                  }
                                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                                    isFav
                                      ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white'
                                      : 'border-[#1E6B4B]/40 bg-white text-[#1E6B4B] hover:bg-[#F2F8F4]'
                                  }`}
                                >
                                  <Heart
                                    className={`w-3.5 h-3.5 ${isFav ? 'fill-white' : ''}`}
                                  />
                                  <span>{isFav ? 'Rimuovi preferito' : 'Preferito'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    applyFoodStatus(item.id, item.label, 'disliked', true)
                                  }
                                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#C4652D]/40 bg-white text-xs font-semibold text-[#C4652D] hover:bg-[#FFF8F2] inline-flex items-center gap-1.5 transition-colors"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Non lo mangio</span>
                                </button>
                                {itemIdx === 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setTappedIngredient(null)}
                                    aria-label="Chiudi azione ingrediente"
                                    className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-[#56645B] hover:bg-[#EFE8DC]"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Tabular Macro Strip */}
                  <div className="grid grid-cols-4 gap-2 pt-2.5 border-t border-[#EFE8DC] text-xs">
                    <div>
                      <span className="text-[#56645B] block">Energia</span>
                      <span className="font-mono tabular-nums font-semibold text-[#C4652D]">
                        {meal.kcal} kcal
                      </span>
                    </div>
                    <div>
                      <span className="text-[#56645B] block">Carboidrati</span>
                      <span className="font-mono tabular-nums font-semibold text-[#1F2922]">
                        {meal.carbsGrams} g
                      </span>
                    </div>
                    <div>
                      <span className="text-[#56645B] block">Fibre</span>
                      <span className="font-mono tabular-nums font-semibold text-[#1E6B4B]">
                        {meal.fiberGrams} g
                      </span>
                    </div>
                    <div>
                      <span className="text-[#56645B] block">Proteine</span>
                      <span className="font-mono tabular-nums font-semibold text-[#1F2922]">
                        {meal.proteinGrams} g
                      </span>
                    </div>
                  </div>

                  {/* Clinical / LARN Tip */}
                  <p className="text-xs text-[#384A3F] leading-relaxed bg-[#FAF6EE] rounded-xl px-3.5 py-2.5">
                    {meal.clinicalNote}
                  </p>

                  {/* Action Row: Swap Recipe / Cross-Slot Swap / Log to Today's Diary */}
                  <div className="pt-2 border-t border-[#EFE8DC] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          resetSwapFilters();
                          setSwappingSlotKey((prev) => (prev === meal.slotKey ? null : meal.slotKey));
                        }}
                        className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] hover:bg-[#EFE8DC] text-xs font-semibold text-[#1F2922] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5 text-[#56645B]" />
                        <span>{isSwapping ? 'Chiudi varianti' : 'Cambia piatto'}</span>
                      </button>

                      {meal.slot === 'pranzo' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleSwapBetweenSlots(
                              activeDay.dayIndex,
                              `${activeDay.dayIndex}-pranzo`,
                              `${activeDay.dayIndex}-cena`,
                              `${activeDay.dayName}: scambiati Pranzo e Cena`,
                            )
                          }
                          title="Inverti Pranzo e Cena di oggi e riadatta il piano"
                          className="min-h-[44px] px-2.5 py-1.5 rounded-xl border border-[#DDD3C3] bg-white hover:bg-[#F5EFE5] text-xs font-medium text-[#4A5B50] hover:text-[#1F2922] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                        >
                          <ArrowLeftRight className="w-3 h-3 text-[#C4652D]" />
                          <span>Con Cena</span>
                        </button>
                      )}

                      {meal.slot === 'cena' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleSwapBetweenSlots(
                              activeDay.dayIndex,
                              `${activeDay.dayIndex}-cena`,
                              `${activeDay.dayIndex}-pranzo`,
                              `${activeDay.dayName}: scambiati Cena e Pranzo`,
                            )
                          }
                          title="Inverti Cena e Pranzo di oggi e riadatta il piano"
                          className="min-h-[44px] px-2.5 py-1.5 rounded-xl border border-[#DDD3C3] bg-white hover:bg-[#F5EFE5] text-xs font-medium text-[#4A5B50] hover:text-[#1F2922] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                        >
                          <ArrowLeftRight className="w-3 h-3 text-[#1E6B4B]" />
                          <span>Con Pranzo</span>
                        </button>
                      )}

                      {meal.slot === 'colazione' &&
                        (prefs.snackCadence === 'due_spuntini' ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleSwapBetweenSlots(
                                  activeDay.dayIndex,
                                  `${activeDay.dayIndex}-colazione`,
                                  `${activeDay.dayIndex}-spuntino_mattina`,
                                  `${activeDay.dayName}: scambiate Colazione e Spuntino mattina`,
                                )
                              }
                              title="Scambia Colazione con lo Spuntino di metà mattina"
                              className="min-h-[44px] px-2.5 py-1.5 rounded-xl border border-[#DDD3C3] bg-white hover:bg-[#F5EFE5] text-xs font-medium text-[#4A5B50] hover:text-[#1F2922] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                            >
                              <ArrowLeftRight className="w-3 h-3 text-[#56645B]" />
                              <span>Con sp. mattina</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSwapBetweenSlots(
                                  activeDay.dayIndex,
                                  `${activeDay.dayIndex}-colazione`,
                                  `${activeDay.dayIndex}-merenda`,
                                  `${activeDay.dayName}: scambiate Colazione e Merenda`,
                                )
                              }
                              title="Scambia Colazione con la Merenda pomeridiana"
                              className="min-h-[44px] px-2.5 py-1.5 rounded-xl border border-[#DDD3C3] bg-white hover:bg-[#F5EFE5] text-xs font-medium text-[#4A5B50] hover:text-[#1F2922] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                            >
                              <ArrowLeftRight className="w-3 h-3 text-[#56645B]" />
                              <span>Con Merenda</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleSwapBetweenSlots(
                                activeDay.dayIndex,
                                `${activeDay.dayIndex}-colazione`,
                                `${activeDay.dayIndex}-merenda`,
                                `${activeDay.dayName}: scambiate Colazione e Spuntino`,
                              )
                            }
                            title="Scambia Colazione con lo Spuntino"
                            className="min-h-[44px] px-2.5 py-1.5 rounded-xl border border-[#DDD3C3] bg-white hover:bg-[#F5EFE5] text-xs font-medium text-[#4A5B50] hover:text-[#1F2922] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                          >
                            <ArrowLeftRight className="w-3 h-3 text-[#56645B]" />
                            <span>Con Spuntino</span>
                          </button>
                        ))}

                      {meal.slot === 'spuntino' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleSwapBetweenSlots(
                              activeDay.dayIndex,
                              meal.slotKey,
                              `${activeDay.dayIndex}-colazione`,
                              `${activeDay.dayName}: scambiati ${meal.slotLabel} e Colazione`,
                            )
                          }
                          title={`Scambia ${meal.slotLabel} con Colazione`}
                          className="min-h-[44px] px-2.5 py-1.5 rounded-xl border border-[#DDD3C3] bg-white hover:bg-[#F5EFE5] text-xs font-medium text-[#4A5B50] hover:text-[#1F2922] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                        >
                          <ArrowLeftRight className="w-3 h-3 text-[#56645B]" />
                          <span>Con Colazione</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={loggingSlotKey === meal.slotKey}
                      onClick={() => void handleLogPlannedMeal(meal)}
                      className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-[#1E6B4B] hover:bg-[#17553B] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {loggingSlotKey === meal.slotKey ? 'Salvataggio…' : 'Salva nel diario'}
                      </span>
                    </button>
                  </div>

                  {/* Full Alternative Recipe Browser with Search, Category & Quick Filters */}
                  {isSwapping && (
                    <div className="pt-3 border-t border-[#EFE8DC] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#1F2922]">
                          Varianti disponibili:{' '}
                          <span className="font-mono text-[#1E6B4B]">
                            {alternatives.length}
                            {alternatives.length !== rawAlternatives.length
                              ? ` / ${rawAlternatives.length}`
                              : ''}
                          </span>
                        </p>
                        {isMainSlot ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSwapIncludeAllCategories((prev) => !prev);
                              setSwapCategoryFilter('all');
                            }}
                            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                              swapIncludeAllCategories
                                ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white'
                                : 'border-[#DDD3C3] bg-[#FAF7F2] text-[#1F2922] hover:bg-[#EFE8DC]'
                            }`}
                          >
                            {swapIncludeAllCategories
                              ? 'Tutte le categorie (attivo)'
                              : 'Mostra tutte le categorie proteiche'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSwapIncludeCrossLight((prev) => !prev)}
                            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                              swapIncludeCrossLight
                                ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white'
                                : 'border-[#DDD3C3] bg-[#FAF7F2] text-[#1F2922] hover:bg-[#EFE8DC]'
                            }`}
                          >
                            {swapIncludeCrossLight
                              ? meal.slot === 'colazione'
                                ? 'Colazioni + Spuntini (attivo)'
                                : 'Spuntini + Colazioni (attivo)'
                              : meal.slot === 'colazione'
                                ? 'Includi anche spuntini'
                                : 'Includi anche colazioni'}
                          </button>
                        )}
                      </div>

                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[#7A8A80] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={swapSearchQuery}
                          onChange={(e) => setSwapSearchQuery(e.target.value)}
                          placeholder="Cerca ricetta o ingrediente (es. salmone, ceci, avocado, avena…)"
                          className="w-full min-h-[40px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] pl-8 pr-8 py-1.5 text-xs text-[#1F2922] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                        />
                        {swapSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setSwapSearchQuery('')}
                            aria-label="Pulisci filtro varianti"
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#56645B] hover:text-[#1F2922]"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: 'tutte', label: 'Tutte' },
                            { id: 'preferite', label: 'Preferite' },
                            { id: 'veloci', label: isMainSlot ? 'Veloci (≤15 min)' : 'Veloci (≤5 min)' },
                            ...(!isMainSlot
                              ? [
                                  { id: 'dolci', label: 'Dolci' },
                                  { id: 'salate', label: 'Salate' },
                                ]
                              : []),
                          ] as Array<{ id: SwapQuickFilter; label: string }>
                        ).map((flt) => (
                          <button
                            key={flt.id}
                            type="button"
                            onClick={() => setSwapQuickFilter(flt.id)}
                            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                              swapQuickFilter === flt.id
                                ? 'border-[#1F2922] bg-[#1F2922] text-white font-semibold'
                                : 'border-[#E8DFD1] bg-[#FAF7F2] text-[#4A5B50] hover:bg-[#EFE8DC]'
                            }`}
                          >
                            {flt.label}
                          </button>
                        ))}
                      </div>

                      {isMainSlot && swapIncludeAllCategories && (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(
                              [
                                { id: 'all', label: 'Tutte le proteine' },
                                { id: 'pesce', label: 'Pesce' },
                                { id: 'legumi', label: 'Legumi' },
                                { id: 'carne_bianca', label: 'Carne bianca' },
                                { id: 'uova', label: 'Uova' },
                                { id: 'latticini', label: 'Latticini' },
                                { id: 'vegetale', label: 'Vegetale' },
                              ] as Array<{ id: 'all' | ProteinCategory; label: string }>
                            ).map((catOpt) => (
                              <button
                                key={catOpt.id}
                                type="button"
                                onClick={() => setSwapCategoryFilter(catOpt.id)}
                                className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                                  swapCategoryFilter === catOpt.id
                                    ? 'border-[#1E6B4B] bg-[#F2F8F4] text-[#1E6B4B] font-semibold'
                                    : 'border-[#E8DFD1] bg-white text-[#56645B] hover:bg-[#FAF7F2]'
                                }`}
                              >
                                {catOpt.label}
                              </button>
                            ))}
                          </div>
                          <p className="text-[11px] text-[#1E6B4B] leading-snug">
                            Se scegli una categoria proteica diversa, il resto della settimana si
                            riequilibra automaticamente per rispettare la rotazione LARN.
                          </p>
                        </div>
                      )}

                      {alternatives.length === 0 ? (
                        <p className="text-xs text-[#6B7C71] py-2">
                          Nessuna ricetta trovata con questi filtri. Prova a rimuovere il filtro attivo o
                          includere tutte le categorie.
                        </p>
                      ) : (
                        <div className="max-h-[320px] overflow-y-auto pr-1 space-y-1.5">
                          {alternatives.map((alt) => {
                            const altIsFav = favoriteTemplateSet.has(alt.id);
                            const altKcal = Math.round(alt.baseKcal * plan.scaleFactor);
                            const changesCategory =
                              isMainSlot &&
                              alt.proteinCategory &&
                              meal.proteinCategory &&
                              alt.proteinCategory !== meal.proteinCategory;
                            return (
                              <button
                                key={alt.id}
                                type="button"
                                onClick={() => handleApplySwap(meal.slotKey, alt.id, alt.title)}
                                className="w-full min-h-[48px] text-left rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] hover:border-[#1E6B4B] hover:bg-[#F2F8F4] px-3 py-2 transition-colors flex items-center justify-between gap-2.5"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <span className="text-xs font-semibold text-[#1F2922] leading-snug flex items-center gap-1.5">
                                    {altIsFav && (
                                      <Heart className="w-3 h-3 fill-[#1E6B4B] text-[#1E6B4B] shrink-0" />
                                    )}
                                    <span className="line-clamp-2">{alt.title}</span>
                                  </span>
                                  <span className="text-[11px] text-[#56645B] flex flex-wrap items-center gap-x-1.5 font-mono tabular-nums">
                                    {alt.proteinCategory && (
                                      <span className="font-sans font-medium text-[#384A3F]">
                                        {PROTEIN_CATEGORY_LABELS[alt.proteinCategory]} ·
                                      </span>
                                    )}
                                    <span>{altKcal} kcal</span>
                                    <span>·</span>
                                    <span>{alt.prepMinutes} min</span>
                                    {changesCategory && (
                                      <>
                                        <span>·</span>
                                        <span className="font-sans font-medium text-[#1E6B4B]">
                                          Riequilibra settimana
                                        </span>
                                      </>
                                    )}
                                  </span>
                                </div>
                                <span className="text-[11px] font-semibold text-[#1E6B4B] shrink-0">
                                  Scegli
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW B: 7-Day Full Weekly Rotation Overview with Quick ♥ / 👎 Tap */}
      {viewMode === 'settimana' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3">
          {plan.days.map((day) => {
            const overviewMeals = [
              { label: 'Colazione', color: 'text-[#56645B]', meal: day.meals.find((m) => m.slot === 'colazione') },
              { label: 'Pranzo', color: 'text-[#1E6B4B]', meal: day.meals.find((m) => m.slot === 'pranzo') },
              { label: 'Cena', color: 'text-[#C4652D]', meal: day.meals.find((m) => m.slot === 'cena') },
            ];

            return (
              <div
                key={day.dayIndex}
                className="bg-white rounded-3xl border border-[#E8DFD1] p-4 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-[#EFE8DC]">
                    <h4 className="text-sm font-semibold text-[#1F2922]">{day.dayName}</h4>
                    <span className="text-[11px] font-mono tabular-nums text-[#C4652D] font-semibold">
                      {day.totals.kcal} kcal
                    </span>
                  </div>

                  {overviewMeals.map(({ label, color, meal }, idx) => {
                    if (!meal) return null;
                    const isFav = favoriteTemplateSet.has(meal.templateId);
                    return (
                      <div
                        key={meal.slotKey}
                        className={`space-y-1 ${idx > 0 ? 'pt-2 border-t border-[#F4EEE4]' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <p className={`text-[11px] font-semibold ${color} truncate`}>
                            {label}
                            {meal.proteinLabel ? ` · ${meal.proteinLabel}` : ''}
                          </p>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleFavoriteDish(meal)}
                              aria-label={isFav ? `Rimuovi ${meal.title} dai preferiti` : `Segna ${meal.title} come preferito`}
                              className={`p-1 rounded-md transition-colors ${
                                isFav
                                  ? 'text-[#1E6B4B] bg-[#F2F8F4]'
                                  : 'text-[#8B988F] hover:text-[#1E6B4B]'
                              }`}
                            >
                              <Heart className={`w-3 h-3 ${isFav ? 'fill-[#1E6B4B]' : ''}`} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDislikeDish(meal)}
                              aria-label={`Sostituisci ${meal.title}`}
                              className="p-1 rounded-md text-[#8B988F] hover:text-[#C4652D] transition-colors"
                            >
                              <ThumbsDown className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-[#1F2922] leading-snug">{meal.title}</p>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleSwapBetweenSlots(
                        day.dayIndex,
                        `${day.dayIndex}-pranzo`,
                        `${day.dayIndex}-cena`,
                        `${day.dayName}: scambiati Pranzo e Cena`,
                      )
                    }
                    className="min-h-[38px] w-full rounded-xl border border-[#DDD3C3] bg-white hover:bg-[#F5EFE5] text-[11px] font-medium text-[#4A5B50] inline-flex items-center justify-center gap-1 transition-colors"
                  >
                    <ArrowLeftRight className="w-3 h-3" />
                    <span>Pranzo ↔ Cena</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDayIndex(day.dayIndex);
                      setViewMode('giorno');
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-[#E8DFD1] bg-[#FAF7F2] hover:bg-[#EFE8DC] text-xs font-semibold text-[#1F2922] transition-colors"
                  >
                    Apri dettagli
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW C: Weekly Shopping List by Aisle */}
      {viewMode === 'spesa' && (
        <section className="bg-white rounded-3xl border border-[#E8DFD1] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-[#1F2922]">
                Lista della spesa per i 7 giorni
              </h3>
              <p className="text-xs text-[#56645B] mt-0.5">
                Quantità già calibrate sul tuo piano LARN, ordinate per reparto
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyShoppingList()}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] hover:bg-[#EFE8DC] text-xs font-semibold text-[#1F2922] inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              {copiedList ? (
                <>
                  <ClipboardCheck className="w-4 h-4 text-[#1E6B4B]" />
                  <span>Lista copiata</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#56645B]" />
                  <span>Copia lista</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {plan.shoppingList.map((group) => (
              <div key={group.aisle} className="space-y-2">
                <h4 className="text-sm font-semibold text-[#1E6B4B] pb-1.5 border-b border-[#EFE8DC]">
                  {group.aisle}
                </h4>
                <ul className="divide-y divide-[#F4EEE4]">
                  {group.items.map((item) => {
                    const key = `${group.aisle}::${item.name}`;
                    const checked = Boolean(checkedShopping[key]);
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          onClick={() =>
                            setCheckedShopping((prev) => ({ ...prev, [key]: !prev[key] }))
                          }
                          className="w-full min-h-[44px] py-2 flex items-center justify-between gap-3 text-left text-xs hover:bg-[#FAF7F2] rounded-lg px-2 transition-colors"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                checked
                                  ? 'bg-[#1E6B4B] border-[#1E6B4B] text-white'
                                  : 'border-[#C9BDA8] bg-white'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <span
                              className={`truncate ${
                                checked ? 'line-through text-[#88948B]' : 'text-[#1F2922] font-medium'
                              }`}
                            >
                              {item.name}
                            </span>
                          </span>
                          <span className="font-mono tabular-nums text-[#56645B] shrink-0">
                            {item.displayAmount}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
