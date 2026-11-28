import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Globe,
  Loader2,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import {
  ALLERGEN_CATALOG,
  CREA_GROUP_LABELS,
  MINDFUL_CONTEXTS,
  OFFLINE_CREA_FOODS,
} from '../data/italianFoods';
import { searchOpenFoodFacts } from '../services/api';
import {
  resolveMealKcal,
} from '../services/energyCalculator';
import {
  evaluateDeterministicMeal,
  type SelectedMealFood,
} from '../services/deterministicEngine';
import {
  openFoodFactsProductToCreaFood,
  searchItalianFoods,
} from '../services/foodSearch';
import {
  computePortionMacros,
  getDefaultMealTypeByHour,
  getLocalDateTimeValue,
  MEAL_TYPE_LABELS,
  toLocalDateKey,
} from '../services/nutriUtils';
import { getProfileCapabilities } from '../services/profileCapabilities';
import {
  DailyMacrosAndTrend,
  getMealDateKey,
} from './DailyMacrosAndTrend';
import { UndoToastBanner } from './UndoToastBanner';
import { WeeklyMealPlanner } from './WeeklyMealPlanner';
import type {
  CreaFoodItem,
  EnergyProfile,
  MealEntry,
  MealNutritionExtra,
  MealType,
  UserProfile,
} from '../types/nutrition';

const FAVORITE_MEALS_KEY = 'nutrisenso_favorite_meals_v1';

interface FavoriteMealTemplate {
  key: string;
  title: string;
  mealType: MealType;
  notes: string;
  qualityTier: MealEntry['qualityTier'];
  novaGroup: number;
  creaGroups: string[];
  carbsGrams: number;
  fiberGrams: number;
  sugarsGrams: number;
  glycemicImpact: MealEntry['glycemicImpact'];
  satietyLevel: number;
  mindfulContext: string;
  allergenWarnings: string[];
  aiInsight: string;
  extra?: MealNutritionExtra;
}

interface VisualDiaryProps {
  profile: UserProfile;
  energyProfile: EnergyProfile;
  mealNutritionMap: Record<string, MealNutritionExtra>;
  meals: MealEntry[];
  customFoods?: CreaFoodItem[];
  initialSection?: 'pasti' | 'piano';
  autoOpenComposer?: boolean;
  onConsumedAutoOpen?: () => void;
  onAddMeal: (
    meal: Omit<MealEntry, 'id' | 'userId'>,
    extra?: MealNutritionExtra,
  ) => Promise<MealEntry>;
  onUpdateMeal?: (
    mealId: string,
    meal: Omit<MealEntry, 'id' | 'userId'>,
    extra?: MealNutritionExtra,
  ) => Promise<MealEntry>;
  onDeleteMeal: (mealId: string) => Promise<void>;
  onAddCustomFood?: (food: Omit<CreaFoodItem, 'id'>) => CreaFoodItem;
  onRemoveCustomFood?: (foodId: string) => void;
  onOpenProfileFromPlanner: () => void;
  onOpenProfile: () => void;
}

function getPortionStep(food: CreaFoodItem): number {
  if (food.creaPortionGrams <= 15) return 5;
  if (food.creaPortionGrams <= 50) return 10;
  if (food.creaPortionGrams <= 120) return 20;
  return 50;
}

function getLocalDateTimeForKey(dateKey: string): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dateKey}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalDateKey(dt);
}

function formatDateKeyLabel(dateKey: string, todayKey: string, yesterdayKey: string): string {
  if (dateKey === todayKey) return 'Oggi';
  if (dateKey === yesterdayKey) return 'Ieri';
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('it-IT', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

const CUSTOM_FOOD_CATEGORIES: CreaFoodItem['category'][] = [
  'Cereali integrali e Pasta',
  'Verdure e Ortaggi',
  'Frutta fresca',
  'Pesce e Proteine',
  'Legumi',
  'Latte e Derivati',
  'Olio e Frutta secca',
  'Dolci, Condimenti e Bevande',
];

function normalizeMealKey(title: string, mealType: MealType): string {
  return `${mealType}::${title.trim().toLowerCase()}`;
}

function loadFavorites(): FavoriteMealTemplate[] {
  try {
    const raw = localStorage.getItem(FAVORITE_MEALS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FavoriteMealTemplate[]) : [];
  } catch {
    return [];
  }
}

const QUALITY_LABELS: Record<MealEntry['qualityTier'], string> = {
  ottimo: 'Qualità ottima',
  equilibrato: 'Equilibrato',
  occasionale: 'Consumo occasionale',
};

const SATIETY_LABELS = ['Molto leggero', 'Leggero', 'Sazio', 'Ben sazio', 'Appesantito'];

export const VisualDiary: React.FC<VisualDiaryProps> = ({
  profile,
  energyProfile,
  mealNutritionMap,
  meals,
  customFoods = [],
  initialSection = 'pasti',
  autoOpenComposer = false,
  onConsumedAutoOpen,
  onAddMeal,
  onUpdateMeal,
  onDeleteMeal,
  onAddCustomFood,
  onRemoveCustomFood,
  onOpenProfileFromPlanner,
  onOpenProfile,
}) => {
  const todayKey = toLocalDateKey(new Date());
  const yesterdayKey = shiftDateKey(todayKey, -1);

  const [activeSection, setActiveSection] = useState<'pasti' | 'piano'>(initialSection);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [showAllDays, setShowAllDays] = useState<boolean>(false);
  const [filterType, setFilterType] = useState<'tutti' | MealType>('tutti');

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  const [showComposer, setShowComposer] = useState(false);
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [editingSnapshot, setEditingSnapshot] = useState<{
    title: string;
    manualCarbs: string;
    qualityTier: MealEntry['qualityTier'];
    novaGroup: number;
    creaGroups: string[];
    carbsGrams: number;
    fiberGrams: number;
    sugarsGrams: number;
    glycemicImpact: MealEntry['glycemicImpact'];
    allergenWarnings: string[];
    aiInsight: string;
    extra?: MealNutritionExtra;
  } | null>(null);
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [favorites, setFavorites] = useState<FavoriteMealTemplate[]>(() => loadFavorites());
  const [quickToast, setQuickToast] = useState<{ message: string; mealId: string } | null>(null);

  // Deterministic meal composer state (fast defaults, optional details collapsed)
  const [mealType, setMealType] = useState<MealType>(() => getDefaultMealTypeByHour());
  const [description, setDescription] = useState('');
  const [foodQuery, setFoodQuery] = useState('');
  const [foodCategory, setFoodCategory] = useState<string>('Tutte');
  const [onlineFoodResults, setOnlineFoodResults] = useState<CreaFoodItem[]>([]);
  const [isSearchingOnline, setIsSearchingOnline] = useState(false);
  const [onlineSearchError, setOnlineSearchError] = useState<string | null>(null);
  const [selectedFoods, setSelectedFoods] = useState<SelectedMealFood[]>([]);
  const [eatenAtLocal, setEatenAtLocal] = useState(() => getLocalDateTimeValue());
  const [notes, setNotes] = useState('');
  const [satietyLevel, setSatietyLevel] = useState(3);
  const [mindfulContext, setMindfulContext] = useState<string>('fame_fisica');
  const [manualCarbs, setManualCarbs] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  // Inline "I miei alimenti / ricette" creator inside composer
  const [showCustomFoodForm, setShowCustomFoodForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPortion, setCustomPortion] = useState('100');
  const [customCarbs, setCustomCarbs] = useState('0');
  const [customProtein, setCustomProtein] = useState('0');
  const [customFat, setCustomFat] = useState('0');
  const [customFiber, setCustomFiber] = useState('0');
  const [customCategory, setCustomCategory] = useState<CreaFoodItem['category']>(
    'Cereali integrali e Pasta',
  );
  const [customAllergens, setCustomAllergens] = useState<string[]>([]);
  const [customFoodError, setCustomFoodError] = useState<string | null>(null);

  useEffect(() => {
    if (!showComposer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingMealId(null);
        setEditingSnapshot(null);
        setShowComposer(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showComposer]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITE_MEALS_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage errors
    }
  }, [favorites]);

  const favoriteKeySet = useMemo(() => new Set(favorites.map((f) => f.key)), [favorites]);

  const combinedLocalFoods = useMemo(
    () => [...customFoods, ...OFFLINE_CREA_FOODS],
    [customFoods],
  );

  const customFoodIdSet = useMemo(
    () => new Set(customFoods.map((f) => f.id)),
    [customFoods],
  );

  const dayScopedMeals = useMemo(
    () => (showAllDays ? meals : meals.filter((m) => getMealDateKey(m) === selectedDateKey)),
    [meals, showAllDays, selectedDateKey],
  );

  const filteredMeals = useMemo(
    () =>
      filterType === 'tutti'
        ? dayScopedMeals
        : dayScopedMeals.filter((m) => m.mealType === filterType),
    [dayScopedMeals, filterType],
  );

  const capabilities = useMemo(
    () => getProfileCapabilities(profile, energyProfile.enabled),
    [profile, energyProfile.enabled],
  );

  // Deduplicated quick-repeat items: Favorites first, then up to 4 recent meals
  const quickRepeatItems = useMemo(() => {
    const items: Array<{ template: FavoriteMealTemplate; isFavorite: boolean }> = [];
    const seen = new Set<string>();

    for (const fav of favorites.slice(0, 6)) {
      seen.add(fav.key);
      items.push({ template: fav, isFavorite: true });
    }

    for (const meal of meals) {
      if (items.length >= 6) break;
      const key = normalizeMealKey(meal.title, meal.mealType);
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({
        isFavorite: false,
        template: {
          key,
          title: meal.title,
          mealType: meal.mealType,
          notes: meal.notes,
          qualityTier: meal.qualityTier,
          novaGroup: meal.novaGroup,
          creaGroups: meal.creaGroups,
          carbsGrams: meal.carbsGrams,
          fiberGrams: meal.fiberGrams,
          sugarsGrams: meal.sugarsGrams,
          glycemicImpact: meal.glycemicImpact,
          satietyLevel: meal.satietyLevel,
          mindfulContext: meal.mindfulContext,
          allergenWarnings: meal.allergenWarnings,
          aiInsight: meal.aiInsight,
          extra: mealNutritionMap[meal.id],
        },
      });
    }
    return items;
  }, [favorites, meals, mealNutritionMap]);

  const foodSuggestions = useMemo(() => {
    const trimmed = foodQuery.trim();
    if (foodCategory === '__custom__') {
      return searchItalianFoods(trimmed, customFoods, {
        category: 'Tutte',
        limit: 24,
        includeTipFallback: true,
      });
    }
    const scoped = searchItalianFoods(trimmed, combinedLocalFoods, {
      category: foodCategory,
      limit: trimmed ? 24 : 18,
      includeTipFallback: true,
    });
    // If user typed a query while on a narrow category chip and got 0 hits, fall back across all categories
    if (trimmed.length >= 2 && foodCategory !== 'Tutte' && scoped.length === 0) {
      return searchItalianFoods(trimmed, combinedLocalFoods, {
        category: 'Tutte',
        limit: 24,
        includeTipFallback: true,
      });
    }
    return scoped;
  }, [foodQuery, foodCategory, combinedLocalFoods, customFoods]);

  const handleSearchOnlineFoods = async () => {
    const trimmed = foodQuery.trim();
    if (trimmed.length < 2) return;
    setIsSearchingOnline(true);
    setOnlineSearchError(null);
    try {
      const products = await searchOpenFoodFacts(trimmed);
      const converted = products.slice(0, 8).map(openFoodFactsProductToCreaFood);
      setOnlineFoodResults(converted);
      if (converted.length === 0) {
        setOnlineSearchError('Nessun prodotto trovato online su Open Food Facts Italia per questa ricerca.');
      }
    } catch (err) {
      setOnlineFoodResults([]);
      setOnlineSearchError(
        err instanceof Error ? err.message : 'Ricerca online non disponibile al momento.',
      );
    } finally {
      setIsSearchingOnline(false);
    }
  };

  const livePreview = useMemo(() => {
    if (selectedFoods.length === 0 && !description.trim()) return null;
    const parsedManual =
      manualCarbs.trim() !== '' && Number.isFinite(Number(manualCarbs))
        ? Number(manualCarbs)
        : null;
    return evaluateDeterministicMeal({
      selectedItems: selectedFoods,
      description: description.trim(),
      mealType,
      manualCarbs: parsedManual,
      profile,
    });
  }, [selectedFoods, description, mealType, manualCarbs, profile]);

  const openFreshComposer = () => {
    setEditingMealId(null);
    setEditingSnapshot(null);
    setDescription('');
    setFoodQuery('');
    setSelectedFoods([]);
    setMealType(getDefaultMealTypeByHour());
    setEatenAtLocal(
      showAllDays ? getLocalDateTimeValue() : getLocalDateTimeForKey(selectedDateKey),
    );
    setNotes('');
    setSatietyLevel(3);
    setMindfulContext('fame_fisica');
    setManualCarbs('');
    setShowOptionalDetails(false);
    setShowCustomFoodForm(false);
    setCustomAllergens([]);
    setComposerError(null);
    setShowComposer(true);
  };

  const openEditMeal = (meal: MealEntry) => {
    setEditingMealId(meal.id);
    setEditingSnapshot({
      title: meal.title,
      manualCarbs: String(meal.carbsGrams),
      qualityTier: meal.qualityTier,
      novaGroup: meal.novaGroup,
      creaGroups: meal.creaGroups,
      carbsGrams: meal.carbsGrams,
      fiberGrams: meal.fiberGrams,
      sugarsGrams: meal.sugarsGrams,
      glycemicImpact: meal.glycemicImpact,
      allergenWarnings: meal.allergenWarnings,
      aiInsight: meal.aiInsight,
      extra: mealNutritionMap[meal.id],
    });
    setMealType(meal.mealType);
    setDescription(meal.title);
    setFoodQuery('');
    setSelectedFoods([]);
    const dt = new Date(meal.eatenAt);
    setEatenAtLocal(
      Number.isNaN(dt.getTime()) ? getLocalDateTimeValue() : getLocalDateTimeValue(dt),
    );
    setNotes(meal.notes || '');
    setSatietyLevel(meal.satietyLevel || 3);
    setMindfulContext(meal.mindfulContext || 'fame_fisica');
    setManualCarbs(String(meal.carbsGrams));
    setShowOptionalDetails(true);
    setShowCustomFoodForm(false);
    setCustomAllergens([]);
    setComposerError(null);
    setShowComposer(true);
  };

  useEffect(() => {
    if (!autoOpenComposer) return;
    setActiveSection('pasti');
    openFreshComposer();
    onConsumedAutoOpen?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenComposer]);

  const handleToggleFavorite = (meal: MealEntry) => {
    const key = normalizeMealKey(meal.title, meal.mealType);
    setFavorites((prev) => {
      if (prev.some((f) => f.key === key)) {
        return prev.filter((f) => f.key !== key);
      }
      const nextFav: FavoriteMealTemplate = {
        key,
        title: meal.title,
        mealType: meal.mealType,
        notes: meal.notes,
        qualityTier: meal.qualityTier,
        novaGroup: meal.novaGroup,
        creaGroups: meal.creaGroups,
        carbsGrams: meal.carbsGrams,
        fiberGrams: meal.fiberGrams,
        sugarsGrams: meal.sugarsGrams,
        glycemicImpact: meal.glycemicImpact,
        satietyLevel: meal.satietyLevel,
        mindfulContext: meal.mindfulContext,
        allergenWarnings: meal.allergenWarnings,
        aiInsight: meal.aiInsight,
        extra: mealNutritionMap[meal.id],
      };
      return [nextFav, ...prev].slice(0, 12);
    });
  };

  const handleRepeatTemplate = async (template: FavoriteMealTemplate) => {
    const created = await onAddMeal(
      {
        title: template.title,
        mealType: template.mealType,
        notes: template.notes,
        imageDataUrl: '',
        qualityTier: template.qualityTier,
        novaGroup: template.novaGroup,
        creaGroups: template.creaGroups,
        carbsGrams: template.carbsGrams,
        fiberGrams: template.fiberGrams,
        sugarsGrams: template.sugarsGrams,
        glycemicImpact: template.glycemicImpact,
        satietyLevel: template.satietyLevel,
        mindfulContext: template.mindfulContext,
        allergenWarnings: template.allergenWarnings,
        aiInsight: template.aiInsight,
        eatenAt: new Date().toISOString(),
      },
      template.extra,
    );
    setQuickToast({
      message: `Pasto ripetuto per oggi: ${created.title}`,
      mealId: created.id,
    });
  };

  const handleRepeatExistingMeal = async (meal: MealEntry) => {
    await handleRepeatTemplate({
      key: normalizeMealKey(meal.title, meal.mealType),
      title: meal.title,
      mealType: meal.mealType,
      notes: meal.notes,
      qualityTier: meal.qualityTier,
      novaGroup: meal.novaGroup,
      creaGroups: meal.creaGroups,
      carbsGrams: meal.carbsGrams,
      fiberGrams: meal.fiberGrams,
      sugarsGrams: meal.sugarsGrams,
      glycemicImpact: meal.glycemicImpact,
      satietyLevel: meal.satietyLevel,
      mindfulContext: meal.mindfulContext,
      allergenWarnings: meal.allergenWarnings,
      aiInsight: meal.aiInsight,
      extra: mealNutritionMap[meal.id],
    });
  };

  const handleAddFoodItem = (food: CreaFoodItem) => {
    setComposerError(null);
    setSelectedFoods((prev) => {
      const existing = prev.find((i) => i.food.id === food.id);
      if (existing) {
        return prev.map((i) =>
          i.food.id === food.id ? { ...i, grams: i.grams + food.creaPortionGrams } : i,
        );
      }
      return [...prev, { food, grams: food.creaPortionGrams }];
    });
  };

  const handleUpdateFoodGrams = (foodId: string, delta: number) => {
    setSelectedFoods((prev) =>
      prev
        .map((i) => (i.food.id === foodId ? { ...i, grams: Math.max(0, i.grams + delta) } : i))
        .filter((i) => i.grams > 0),
    );
  };

  const resetComposer = () => {
    setEditingMealId(null);
    setEditingSnapshot(null);
    setDescription('');
    setFoodQuery('');
    setSelectedFoods([]);
    setEatenAtLocal(getLocalDateTimeValue());
    setNotes('');
    setSatietyLevel(3);
    setMindfulContext('fame_fisica');
    setManualCarbs('');
    setShowOptionalDetails(false);
    setShowCustomFoodForm(false);
    setCustomAllergens([]);
    setCustomFoodError(null);
    setComposerError(null);
  };

  const handleCreateCustomFood = () => {
    if (!onAddCustomFood) return;
    const trimmedName = customName.trim();
    if (trimmedName.length < 2) {
      setCustomFoodError('Inserisci almeno 2 caratteri per il nome dell’alimento o ricetta.');
      return;
    }
    if (
      customFoods.some((f) => f.name.trim().toLowerCase() === trimmedName.toLowerCase())
    ) {
      setCustomFoodError(`Hai già salvato «${trimmedName}» tra I miei cibi.`);
      return;
    }
    const portion = Math.max(5, Math.min(1000, Math.round(Number(customPortion) || 100)));
    const carbs = Math.max(0, Math.min(100, Number(customCarbs) || 0));
    const protein = Math.max(0, Math.min(100, Number(customProtein) || 0));
    const fat = Math.max(0, Math.min(100, Number(customFat) || 0));
    const fiber = Math.max(0, Math.min(100, Number(customFiber) || 0));
    const created = onAddCustomFood({
      name: trimmedName,
      category: customCategory,
      creaPortionGrams: portion,
      creaPortionLabel: `${portion}g (porzione personale)`,
      carbsPer100g: carbs,
      fiberPer100g: fiber,
      sugarsPer100g: Math.min(carbs, Math.round(carbs * 0.25 * 10) / 10),
      proteinPer100g: protein,
      fatPer100g: fat,
      novaGroup: 1,
      glycemicIndex: carbs >= 35 && fiber < 3 ? 60 : 40,
      allergens: customAllergens,
      frequencyCrea: 'Alimento personale',
      mindfulTip: 'Alimento o ricetta personale salvata nel tuo diario offline.',
    });

    handleAddFoodItem(created);
    setCustomName('');
    setCustomPortion('100');
    setCustomCarbs('0');
    setCustomProtein('0');
    setCustomFat('0');
    setCustomFiber('0');
    setCustomAllergens([]);
    setCustomFoodError(null);
    setShowCustomFoodForm(false);
  };

  const handleSaveMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFoods.length === 0 && !description.trim()) {
      setComposerError('Seleziona almeno un alimento oppure descrivi cosa hai mangiato.');
      return;
    }

    setIsSaving(true);
    setComposerError(null);

    try {
      const parsedManual =
        manualCarbs.trim() !== '' && Number.isFinite(Number(manualCarbs))
          ? Number(manualCarbs)
          : null;

      const parsedDate = eatenAtLocal ? new Date(eatenAtLocal) : new Date();
      const eatenAtIso = Number.isNaN(parsedDate.getTime())
        ? new Date().toISOString()
        : parsedDate.toISOString();

      const isMetadataOnlyEdit =
        Boolean(editingMealId && editingSnapshot) &&
        selectedFoods.length === 0 &&
        description.trim() === editingSnapshot!.title.trim() &&
        manualCarbs === editingSnapshot!.manualCarbs;

      let mealPayload: Omit<MealEntry, 'id' | 'userId'>;
      let extraPayload: MealNutritionExtra | undefined;

      if (isMetadataOnlyEdit && editingSnapshot) {
        mealPayload = {
          title: editingSnapshot.title,
          mealType,
          notes: notes.trim(),
          imageDataUrl: '',
          qualityTier: editingSnapshot.qualityTier,
          novaGroup: editingSnapshot.novaGroup,
          creaGroups: editingSnapshot.creaGroups,
          carbsGrams: editingSnapshot.carbsGrams,
          fiberGrams: editingSnapshot.fiberGrams,
          sugarsGrams: editingSnapshot.sugarsGrams,
          glycemicImpact: editingSnapshot.glycemicImpact,
          satietyLevel,
          mindfulContext,
          allergenWarnings: editingSnapshot.allergenWarnings,
          aiInsight: editingSnapshot.aiInsight,
          eatenAt: eatenAtIso,
        };
        extraPayload = editingSnapshot.extra;
      } else {
        const evaluated = evaluateDeterministicMeal({
          selectedItems: selectedFoods,
          description: description.trim(),
          mealType,
          manualCarbs: parsedManual,
          profile,
        });

        mealPayload = {
          title: evaluated.title,
          mealType,
          notes: notes.trim(),
          imageDataUrl: '',
          qualityTier: evaluated.qualityTier,
          novaGroup: evaluated.novaGroup,
          creaGroups: evaluated.creaGroups,
          carbsGrams: evaluated.carbsGrams,
          fiberGrams: evaluated.fiberGrams,
          sugarsGrams: evaluated.sugarsGrams,
          glycemicImpact: evaluated.glycemicImpact,
          satietyLevel,
          mindfulContext,
          allergenWarnings: evaluated.allergenWarnings,
          aiInsight: evaluated.insight,
          eatenAt: eatenAtIso,
        };
        extraPayload = {
          kcal: evaluated.kcal,
          proteinGrams: evaluated.proteinGrams,
          fatGrams: evaluated.fatGrams,
        };
      }

      if (editingMealId && onUpdateMeal) {
        const updated = await onUpdateMeal(editingMealId, mealPayload, extraPayload);
        if (!showAllDays) {
          setSelectedDateKey(getMealDateKey(updated));
        }
      } else {
        const created = await onAddMeal(mealPayload, extraPayload);
        if (!showAllDays) {
          setSelectedDateKey(getMealDateKey(created));
        }
      }

      resetComposer();
      setShowComposer(false);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Errore nel salvataggio del pasto.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#1F2922] tracking-tight">
            Diario Alimentare Consapevole
          </h1>
          <p className="text-sm text-[#56645B] mt-1">
            {activeSection === 'piano'
              ? 'Genera il tuo piano settimanale LARN e CREA con rotazione bilanciata degli alimenti in base ai tuoi obiettivi.'
              : capabilities.showGlycemia
                ? 'Componi il pasto dagli alimenti CREA o ripeti un pasto abituale in un tocco: calcolo immediato di carboidrati, fibre, NOVA e allergeni anche offline.'
                : 'Componi il pasto dagli alimenti CREA o ripeti un pasto abituale in un tocco: valuta subito qualità mediterranea, fibre, grado NOVA e allergeni anche offline.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openFreshComposer}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17553B] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Registra pasto</span>
        </button>
      </div>

      {/* Dedicated Diario Section Switcher: Logged Meals vs Weekly LARN Meal Plan */}
      <div
        role="tablist"
        aria-label="Sezioni del Diario"
        className="inline-flex items-center gap-1 p-1 bg-[#EFE8DC] rounded-xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'pasti'}
          onClick={() => setActiveSection('pasti')}
          className={`min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
            activeSection === 'pasti'
              ? 'bg-white text-[#1F2922] shadow-xs'
              : 'text-[#56645B] hover:text-[#1F2922]'
          }`}
        >
          <Utensils className="w-4 h-4" />
          <span>Pasti registrati</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'piano'}
          onClick={() => setActiveSection('piano')}
          className={`min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
            activeSection === 'piano'
              ? 'bg-white text-[#1F2922] shadow-xs'
              : 'text-[#56645B] hover:text-[#1F2922]'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          <span>Piano settimanale LARN</span>
        </button>
      </div>

      {activeSection === 'piano' ? (
        <WeeklyMealPlanner
          profile={profile}
          energyProfile={energyProfile}
          onAddMeal={onAddMeal}
          onDeleteMeal={onDeleteMeal}
          onOpenProfile={onOpenProfileFromPlanner}
        />
      ) : (
        <div className="space-y-6">

      {/* Quick Repeat Confirmation Toast with Undo */}
      {quickToast && (
        <UndoToastBanner
          message={quickToast.message}
          tone="success"
          onUndo={() => {
            void onDeleteMeal(quickToast.mealId);
            setQuickToast(null);
          }}
          onDismiss={() => setQuickToast(null)}
          dismissAriaLabel="Chiudi conferma"
        />
      )}

      {/* Day Navigator Bar */}
      <div className="bg-white rounded-3xl border border-[#E8DFD1] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSelectedDateKey((prev) => shiftDateKey(prev, -1));
              setShowAllDays(false);
            }}
            aria-label="Giorno precedente"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[#E8DFD1] bg-[#FAF7F2] text-[#1F2922] hover:bg-[#EFE8DC] transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedDateKey(todayKey);
              setShowAllDays(false);
            }}
            className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold transition-colors ${
              !showAllDays && selectedDateKey === todayKey
                ? 'bg-[#1E6B4B] text-white'
                : 'border border-[#E8DFD1] bg-[#FAF7F2] text-[#4A5B50] hover:text-[#1F2922]'
            }`}
          >
            Oggi
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedDateKey(yesterdayKey);
              setShowAllDays(false);
            }}
            className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold transition-colors ${
              !showAllDays && selectedDateKey === yesterdayKey
                ? 'bg-[#1E6B4B] text-white'
                : 'border border-[#E8DFD1] bg-[#FAF7F2] text-[#4A5B50] hover:text-[#1F2922]'
            }`}
          >
            Ieri
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedDateKey((prev) => shiftDateKey(prev, 1));
              setShowAllDays(false);
            }}
            aria-label="Giorno successivo"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[#E8DFD1] bg-[#FAF7F2] text-[#1F2922] hover:bg-[#EFE8DC] transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="relative inline-flex items-center">
            <Calendar className="w-3.5 h-3.5 text-[#56645B] absolute left-3 pointer-events-none" />
            <input
              type="date"
              aria-label="Seleziona data del diario"
              value={selectedDateKey}
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedDateKey(e.target.value);
                  setShowAllDays(false);
                }
              }}
              className="min-h-[40px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] pl-8 pr-2.5 py-1.5 text-xs font-mono tabular-nums text-[#1F2922] focus:outline-none focus:border-[#1E6B4B]"
            />
          </label>

          <button
            type="button"
            onClick={() => setShowAllDays((prev) => !prev)}
            className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              showAllDays
                ? 'bg-[#1F2922] text-white'
                : 'border border-[#DDD3C3] bg-[#FAF7F2] text-[#4A5B50] hover:text-[#1F2922]'
            }`}
          >
            {showAllDays ? `Tutti i giorni (${meals.length})` : 'Mostra tutti i giorni'}
          </button>
        </div>
      </div>

      {/* Visual Daily Macros + Interactive 7-Day Trend */}
      <DailyMacrosAndTrend
        meals={meals}
        mealNutritionMap={mealNutritionMap}
        energyProfile={energyProfile}
        selectedDateKey={selectedDateKey}
        onSelectDateKey={(key) => {
          setSelectedDateKey(key);
          setShowAllDays(false);
        }}
        showGlycemiaCarbs={capabilities.showGlycemia}
        showWeeklyTrend
      />

      {!energyProfile.enabled && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8DFD1] bg-[#FFFBF3] px-4 py-3 text-xs text-[#56645B]">
          <span>
            Vuoi personalizzare la fascia calorica e proteica su peso, altezza ed età?
          </span>
          <button
            type="button"
            onClick={onOpenProfile}
            className="font-semibold text-[#1E6B4B] hover:underline whitespace-nowrap"
          >
            Attiva nel Profilo
          </button>
        </div>
      )}

      {/* 1-Tap Repeat Favorites & Recent Meals Compact Horizontal Strip */}
      {quickRepeatItems.length > 0 && (
        <section className="rounded-2xl border border-[#E8DFD1] bg-white px-4 py-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#1F2922]">
              Ripeti in un tocco per oggi
            </p>
            <span className="text-[11px] text-[#56645B]">Preferiti e recenti</span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {quickRepeatItems.map(({ template, isFavorite }) => (
              <button
                key={template.key}
                type="button"
                onClick={() => void handleRepeatTemplate(template)}
                className="min-h-[40px] shrink-0 inline-flex items-center gap-2 rounded-xl border border-[#DDD3C3] bg-[#FFFBF3] hover:bg-[#F5EFE5] px-3 py-1.5 text-left text-xs font-medium text-[#1F2922] transition-colors"
              >
                {isFavorite ? (
                  <Star className="w-3.5 h-3.5 text-[#C4652D] fill-[#C4652D] shrink-0" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5 text-[#1E6B4B] shrink-0" />
                )}
                <span className="truncate max-w-[190px]">{template.title}</span>
                <span className="text-[11px] text-[#56645B] shrink-0">
                  · {MEAL_TYPE_LABELS[template.mealType]}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Interactive Filter Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-[#EFE8DC] rounded-xl overflow-x-auto">
          {(['tutti', 'colazione', 'pranzo', 'cena', 'spuntino'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterType(tab)}
              className={`min-h-[40px] px-4 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                filterType === tab
                  ? 'bg-white text-[#1F2922] shadow-xs'
                  : 'text-[#56645B] hover:text-[#1F2922]'
              }`}
            >
              {tab === 'tutti' ? 'Tutti i pasti' : MEAL_TYPE_LABELS[tab]}
            </button>
          ))}
        </div>
        <span className="text-xs text-[#56645B] font-medium">
          {showAllDays
            ? `${filteredMeals.length} pasti in archivio`
            : `${formatDateKeyLabel(selectedDateKey, todayKey, yesterdayKey)} · ${filteredMeals.length} ${filteredMeals.length === 1 ? 'pasto' : 'pasti'}`}
        </span>
      </div>

      {/* Deterministic Meal Cards Grid */}
      {filteredMeals.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#E8DFD1] p-8 sm:p-10 text-center space-y-3.5">
          <Utensils className="w-8 h-8 mx-auto text-[#C4652D]/75" />
          <p className="text-base font-semibold text-[#1F2922]">
            {meals.length === 0
              ? 'Il tuo diario è pronto e pulito'
              : showAllDays
                ? 'Nessun pasto in questa categoria'
                : `Nessun pasto registrato per ${formatDateKeyLabel(selectedDateKey, todayKey, yesterdayKey)}`}
          </p>
          <p className="text-sm text-[#56645B] max-w-md mx-auto leading-relaxed">
            {meals.length === 0
              ? 'Registra il tuo prossimo pasto scegliendo gli alimenti offline o creando le tue ricette: potrai ripeterli in un solo tocco.'
              : 'Registra un pasto per questa giornata, cambia giorno qui sopra oppure attiva «Mostra tutti i giorni».'}
          </p>
          <button
            type="button"
            onClick={openFreshComposer}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17553B] transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Registra pasto</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredMeals.map((meal) => {
            const contextLabel =
              MINDFUL_CONTEXTS.find((c) => c.id === meal.mindfulContext)?.label ||
              meal.mindfulContext;
            const creaText = meal.creaGroups
              .map((g) => CREA_GROUP_LABELS[g] || g)
              .slice(0, 4)
              .join(' · ');
            const isFav = favoriteKeySet.has(normalizeMealKey(meal.title, meal.mealType));

            return (
              <article
                key={meal.id}
                className="bg-white rounded-3xl border border-[#E8DFD1] p-5 flex flex-col space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-[#56645B] tabular-nums">
                      {MEAL_TYPE_LABELS[meal.mealType]} ·{' '}
                      {new Date(meal.eatenAt).toLocaleDateString('it-IT', {
                        day: '2-digit',
                        month: 'short',
                      })}{' '}
                      {new Date(meal.eatenAt).toLocaleTimeString('it-IT', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                    <h3 className="text-base font-semibold text-[#1F2922] mt-1 leading-snug">
                      {meal.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-0.5 -mr-2 -mt-1 shrink-0">
                    {onUpdateMeal && (
                      <button
                        type="button"
                        onClick={() => openEditMeal(meal)}
                        aria-label={`Modifica ${meal.title}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#7A8A80] hover:text-[#1E6B4B] hover:bg-[#F2F8F4] transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(meal)}
                      aria-label={
                        isFav
                          ? `Rimuovi ${meal.title} dai preferiti`
                          : `Salva ${meal.title} tra i preferiti`
                      }
                      aria-pressed={isFav}
                      className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg transition-colors ${
                        isFav
                          ? 'text-[#C4652D] bg-[#FFFBF3]'
                          : 'text-[#7A8A80] hover:text-[#C4652D] hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${isFav ? 'fill-[#C4652D]' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteMeal(meal.id)}
                      aria-label={`Elimina ${meal.title}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#7A8A80] hover:text-[#B91C1C] hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Clean Unboxed Quality Metadata Line */}
                <div className="text-xs text-[#4A5B50] flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    className={
                      meal.qualityTier === 'ottimo'
                        ? 'font-semibold text-[#1E6B4B]'
                        : meal.qualityTier === 'occasionale'
                          ? 'font-semibold text-[#B45309]'
                          : 'font-semibold text-[#1F2922]'
                    }
                  >
                    {QUALITY_LABELS[meal.qualityTier]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">NOVA {meal.novaGroup}</span>
                  {capabilities.showGlycemia && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Impatto glicemico {meal.glycemicImpact}</span>
                    </>
                  )}
                </div>

                {/* Nutritive Row adapted to profile */}
                <div
                  className={`grid gap-2 pt-2.5 border-t border-[#EFE8DC] text-xs ${
                    capabilities.showGlycemia && energyProfile.enabled ? 'grid-cols-4' : 'grid-cols-3'
                  }`}
                >
                  {capabilities.showGlycemia && (
                    <div>
                      <span className="text-[#56645B] block">Carboidrati</span>
                      <span className="font-mono tabular-nums font-semibold text-[#1F2922]">
                        {meal.carbsGrams} g
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-[#56645B] block">Fibre</span>
                    <span className="font-mono tabular-nums font-semibold text-[#1E6B4B]">
                      {meal.fiberGrams} g
                    </span>
                  </div>
                  <div>
                    <span className="text-[#56645B] block">Zuccheri</span>
                    <span className="font-mono tabular-nums font-semibold text-[#1F2922]">
                      {meal.sugarsGrams} g
                    </span>
                  </div>
                  {(energyProfile.enabled || !capabilities.showGlycemia) && (
                    <div>
                      <span className="text-[#56645B] block">
                        {energyProfile.enabled ? 'Energia' : 'Carboidrati'}
                      </span>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          energyProfile.enabled ? 'text-[#C4652D]' : 'text-[#1F2922]'
                        }`}
                      >
                        {energyProfile.enabled
                          ? `~${resolveMealKcal(meal, mealNutritionMap)} kcal`
                          : `${meal.carbsGrams} g`}
                      </span>
                    </div>
                  )}
                </div>

                {creaText && (
                  <p className="text-xs text-[#56645B] pt-1">
                    <span className="text-[#1F2922] font-medium">Gruppi CREA:</span> {creaText}
                  </p>
                )}

                {meal.allergenWarnings.length > 0 && (
                  <div className="rounded-xl border border-red-200 bg-red-50/75 px-3 py-2 text-xs text-[#991B1B] flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{meal.allergenWarnings.join(' · ')}</span>
                  </div>
                )}

                {meal.aiInsight && (
                  <p className="text-xs text-[#384A3F] leading-relaxed bg-[#FAF6EE] border border-[#EFE6D7] rounded-xl p-3">
                    {meal.aiInsight}
                  </p>
                )}

                {meal.notes && (
                  <p className="text-xs text-[#56645B] italic">&ldquo;{meal.notes}&rdquo;</p>
                )}

                <div className="mt-auto pt-2.5 border-t border-[#EFE8DC] flex items-center justify-between gap-2 text-xs text-[#56645B]">
                  <span className="truncate">
                    {contextLabel} · Sazietà {meal.satietyLevel}/5
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRepeatExistingMeal(meal)}
                    className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#DDD3C3] bg-[#FFFBF3] text-xs font-semibold text-[#1E6B4B] hover:bg-[#F5EFE5] transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Ripeti oggi</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
        </div>
      )}

      {/* Streamlined 5-Second Meal Builder Modal */}
      {showComposer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingMealId ? 'Modifica pasto' : 'Nuovo pasto'}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setEditingMealId(null);
              setEditingSnapshot(null);
              setShowComposer(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs sm:p-4"
        >
          <div className="w-full sm:max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white border border-[#E8DFD1] p-5 sm:p-6 space-y-5">
            <div className="w-10 h-1.5 bg-[#DDD3C3] rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-[#1F2922]">
                  {editingMealId ? 'Modifica pasto' : 'Nuovo pasto'}
                </h2>
                <p className="text-xs text-[#56645B] mt-0.5">
                  {editingMealId
                    ? 'Aggiorna alimenti, orario, carboidrati o note del pasto registrato'
                    : 'Scegli gli alimenti offline, crea una ricetta o scrivi cosa hai mangiato'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingMealId(null);
                  setEditingSnapshot(null);
                  setShowComposer(false);
                }}
                aria-label="Chiudi modulo pasto"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4A5B50] hover:bg-[#FAF7F2]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveMeal(e)} className="space-y-4">
              {/* Meal type selector */}
              <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#EFE8DC] rounded-xl">
                {(['colazione', 'pranzo', 'cena', 'spuntino'] as MealType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setMealType(type)}
                    className={`min-h-[42px] rounded-lg text-xs font-semibold transition-colors ${
                      mealType === type
                        ? 'bg-white text-[#1F2922] shadow-xs'
                        : 'text-[#56645B] hover:text-[#1F2922]'
                    }`}
                  >
                    {MEAL_TYPE_LABELS[type]}
                  </button>
                ))}
              </div>

              {/* Quick CREA + Personal Foods + Open Food Facts Hybrid Food Picker */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-[#4A5B50]">
                    Aggiungi alimenti ({combinedLocalFoods.length} offline + Open Food Facts)
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[#56645B] font-mono tabular-nums">
                      {foodQuery.trim()
                        ? `${foodSuggestions.length} trovati offline`
                        : `${
                            foodCategory === '__custom__'
                              ? customFoods.length
                              : foodCategory === 'Tutte'
                                ? combinedLocalFoods.length
                                : combinedLocalFoods.filter((f) => f.category === foodCategory).length
                          } disponibili`}
                    </span>
                    {onAddCustomFood && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowCustomFoodForm((prev) => !prev);
                          setCustomFoodError(null);
                        }}
                        className="min-h-[30px] px-2.5 rounded-lg border border-[#1E6B4B]/40 bg-[#F2F8F4] text-[11px] font-semibold text-[#1E6B4B] hover:bg-[#E4F1E8] transition-colors whitespace-nowrap"
                      >
                        {showCustomFoodForm ? 'Chiudi nuovo cibo' : '+ Nuovo alimento'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Personal Food / Recipe Creator */}
                {showCustomFoodForm && onAddCustomFood && (
                  <div className="rounded-2xl border border-[#C8DFCE] bg-[#F4F8F4] p-3.5 space-y-3">
                    <p className="text-xs font-semibold text-[#1E6B4B]">
                      Crea alimento o ricetta personale (salvato offline tra «I miei cibi»)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        placeholder="Nome (es. Bowl avena casa)"
                        className="sm:col-span-2 min-h-[40px] rounded-xl border border-[#D4E6DA] bg-white px-3 py-1.5 text-xs text-[#1F2922] focus:outline-none focus:border-[#1E6B4B]"
                      />
                      <select
                        value={customCategory}
                        onChange={(e) => setCustomCategory(e.target.value as CreaFoodItem['category'])}
                        className="min-h-[40px] rounded-xl border border-[#D4E6DA] bg-white px-2.5 py-1.5 text-xs text-[#1F2922] focus:outline-none focus:border-[#1E6B4B]"
                      >
                        {CUSTOM_FOOD_CATEGORIES.map((catLabel) => (
                          <option key={catLabel} value={catLabel}>
                            {catLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      <div>
                        <label className="block text-[10px] text-[#4A5B50] mb-0.5">Porz. (g)</label>
                        <input
                          type="number"
                          min={5}
                          max={1000}
                          value={customPortion}
                          onChange={(e) => setCustomPortion(e.target.value)}
                          className="w-full min-h-[36px] rounded-lg border border-[#D4E6DA] bg-white px-2 text-xs font-mono text-[#1F2922]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#4A5B50] mb-0.5">CHO/100g</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.1"
                          value={customCarbs}
                          onChange={(e) => setCustomCarbs(e.target.value)}
                          className="w-full min-h-[36px] rounded-lg border border-[#D4E6DA] bg-white px-2 text-xs font-mono text-[#1F2922]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#4A5B50] mb-0.5">Prot/100g</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.1"
                          value={customProtein}
                          onChange={(e) => setCustomProtein(e.target.value)}
                          className="w-full min-h-[36px] rounded-lg border border-[#D4E6DA] bg-white px-2 text-xs font-mono text-[#1F2922]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#4A5B50] mb-0.5">Grassi</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.1"
                          value={customFat}
                          onChange={(e) => setCustomFat(e.target.value)}
                          className="w-full min-h-[36px] rounded-lg border border-[#D4E6DA] bg-white px-2 text-xs font-mono text-[#1F2922]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#4A5B50] mb-0.5">Fibre</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.1"
                          value={customFiber}
                          onChange={(e) => setCustomFiber(e.target.value)}
                          className="w-full min-h-[36px] rounded-lg border border-[#D4E6DA] bg-white px-2 text-xs font-mono text-[#1F2922]"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[11px] font-medium text-[#4A5B50]">
                        Allergeni presenti (opzionale)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {ALLERGEN_CATALOG.map((al) => {
                          const active = customAllergens.includes(al.id);
                          return (
                            <button
                              key={al.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                setCustomAllergens((prev) =>
                                  prev.includes(al.id)
                                    ? prev.filter((x) => x !== al.id)
                                    : [...prev, al.id],
                                )
                              }
                              className={`min-h-[30px] px-2 rounded-lg text-[11px] font-medium border transition-colors ${
                                active
                                  ? 'border-[#B91C1C] bg-red-50 text-[#991B1B]'
                                  : 'border-[#D4E6DA] bg-white text-[#4A5B50] hover:bg-[#FAF7F2]'
                              }`}
                            >
                              {al.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {customFoodError && (
                      <p className="text-[11px] text-[#991B1B] font-medium">{customFoodError}</p>
                    )}
                    <button
                      type="button"
                      onClick={handleCreateCustomFood}
                      className="w-full min-h-[44px] rounded-xl bg-[#1E6B4B] text-white text-xs font-semibold hover:bg-[#17553B] transition-colors"
                    >
                      Salva alimento e aggiungilo al pasto
                    </button>
                  </div>
                )}

                <div className="relative">
                  <Search className="w-4 h-4 text-[#6B7C71] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={foodQuery}
                    onChange={(e) => {
                      setFoodQuery(e.target.value);
                      if (onlineFoodResults.length > 0 || onlineSearchError) {
                        setOnlineFoodResults([]);
                        setOnlineSearchError(null);
                      }
                    }}
                    placeholder={`Cerca tra ${combinedLocalFoods.length} alimenti e piatti (es. cetrioli, pasta al pomodoro, skyr, salmone)…`}
                    className="w-full min-h-[44px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] pl-10 pr-10 py-2 text-sm text-[#1F2922] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                  />
                  {foodQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setFoodQuery('');
                        setOnlineFoodResults([]);
                        setOnlineSearchError(null);
                      }}
                      aria-label="Pulisci ricerca alimenti"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#56645B] hover:text-[#1F2922]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Quick Category Chips for Effortless Browsing */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {[
                    { id: 'Tutte', label: 'Tutti' },
                    ...(customFoods.length > 0
                      ? [{ id: '__custom__', label: `I miei cibi (${customFoods.length})` }]
                      : []),
                    { id: 'Verdure e Ortaggi', label: 'Verdure' },
                    { id: 'Frutta fresca', label: 'Frutta' },
                    { id: 'Cereali integrali e Pasta', label: 'Cereali & Piatti' },
                    { id: 'Pesce e Proteine', label: 'Pesce & Carni' },
                    { id: 'Legumi', label: 'Legumi' },
                    { id: 'Latte e Derivati', label: 'Latticini' },
                    { id: 'Olio e Frutta secca', label: 'Oli & Semi' },
                    { id: 'Dolci, Condimenti e Bevande', label: 'Dolci & Extra' },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setFoodCategory(cat.id)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        foodCategory === cat.id
                          ? 'bg-[#1E6B4B] text-white'
                          : 'bg-[#FAF7F2] text-[#4A5B50] border border-[#E8DFD1] hover:bg-[#EFE8DC]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {foodSuggestions.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-1">
                    {foodSuggestions.map((food) => {
                      const portion = computePortionMacros(food, food.creaPortionGrams);
                      const isCustom = customFoodIdSet.has(food.id);
                      return (
                        <div
                          key={food.id}
                          className="min-h-[44px] rounded-xl border border-[#E8DFD1] bg-[#FAF7F2] hover:bg-[#F2F8F4] hover:border-[#1E6B4B]/40 transition-colors flex items-center justify-between gap-1"
                        >
                          <button
                            type="button"
                            onClick={() => handleAddFoodItem(food)}
                            className="flex-1 min-w-0 text-left px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="text-xs font-medium text-[#1F2922] block truncate">
                                {food.name}
                              </span>
                              <span className="text-[11px] text-[#56645B] font-mono tabular-nums">
                                {isCustom ? 'Personale · ' : ''}
                                {food.creaPortionGrams}g
                                {capabilities.showGlycemia ? ` · ${portion.carbs}g CHO` : ''}
                                {energyProfile.enabled || !capabilities.showGlycemia
                                  ? ` · ~${portion.kcal} kcal`
                                  : ''}
                              </span>
                            </div>
                            <Plus className="w-4 h-4 text-[#1E6B4B] shrink-0" />
                          </button>
                          {isCustom && onRemoveCustomFood && (
                            <button
                              type="button"
                              onClick={() => onRemoveCustomFood(food.id)}
                              aria-label={`Elimina alimento personale ${food.name}`}
                              className="min-h-[38px] min-w-[34px] mr-1 flex items-center justify-center rounded-lg text-[#7A8A80] hover:text-[#B91C1C] hover:bg-red-50 transition-colors shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#E8DFD1] bg-[#FAF7F2] px-3.5 py-3 text-xs text-[#4A5B50]">
                    Nessun alimento offline trovato per «{foodQuery.trim()}». Puoi crearlo subito con «+ Nuovo alimento», cercarlo online su Open Food Facts Italia qui sotto oppure descriverlo nel campo testo.
                  </div>
                )}

                {/* Free Online Fallback Search (Open Food Facts Italia) */}
                {foodQuery.trim().length >= 2 && (
                  <div className="space-y-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => void handleSearchOnlineFoods()}
                      disabled={isSearchingOnline}
                      className={`w-full min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
                        foodSuggestions.length === 0
                          ? 'border-[#1E6B4B] bg-[#F2F8F4] text-[#1E6B4B] hover:bg-[#E4F1E8]'
                          : 'border-[#DDD3C3] bg-white text-[#4A5B50] hover:bg-[#FAF7F2]'
                      }`}
                    >
                      {isSearchingOnline ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Ricerca su Open Food Facts Italia…</span>
                        </>
                      ) : (
                        <>
                          <Globe className="w-3.5 h-3.5" />
                          <span>
                            Cerca «{foodQuery.trim()}» online su Open Food Facts Italia (prodotti di marca)
                          </span>
                        </>
                      )}
                    </button>

                    {onlineSearchError && (
                      <p className="text-xs text-[#B45309]">{onlineSearchError}</p>
                    )}

                    {onlineFoodResults.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#56645B]">
                          Risultati online · Open Food Facts Italia ({onlineFoodResults.length})
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                          {onlineFoodResults.map((food) => {
                            const portion = computePortionMacros(food, food.creaPortionGrams);
                            return (
                              <button
                                key={food.id}
                                type="button"
                                onClick={() => handleAddFoodItem(food)}
                                className="min-h-[44px] text-left rounded-xl border border-[#D4E6DA] bg-white hover:bg-[#F2F8F4] px-3 py-2 transition-colors flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <span className="text-xs font-medium text-[#1F2922] block truncate">
                                    {food.name}
                                  </span>
                                  <span className="text-[11px] text-[#56645B] font-mono tabular-nums">
                                    {food.creaPortionGrams}g
                                    {capabilities.showGlycemia ? ` · ${portion.carbs}g CHO` : ''}
                                    {` · ~${portion.kcal} kcal`}
                                  </span>
                                </div>
                                <Plus className="w-4 h-4 text-[#1E6B4B] shrink-0" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Selected foods with adaptive gram steppers */}
                {selectedFoods.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {selectedFoods.map((item) => {
                      const step = getPortionStep(item.food);
                      return (
                        <div
                          key={item.food.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#DDD3C3] bg-[#F4F8F4] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-medium text-[#1F2922] truncate block">
                              {item.food.name}
                            </span>
                            <span className="text-[11px] text-[#56645B]">
                              Passo ±{step}g (porzione CREA: {item.food.creaPortionLabel})
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleUpdateFoodGrams(item.food.id, -step)}
                              aria-label={`Riduci di ${step}g ${item.food.name}`}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#DDD3C3] bg-white text-[#1F2922]"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="font-mono tabular-nums font-semibold text-[#1F2922] w-12 text-center">
                              {item.grams}g
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateFoodGrams(item.food.id, step)}
                              aria-label={`Aumenta di ${step}g ${item.food.name}`}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#DDD3C3] bg-white text-[#1F2922]"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A5B50] mb-1.5">
                  Titolo o descrizione del pasto {selectedFoods.length > 0 ? '(opzionale)' : ''}
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Es. Pasta integrale con zucchine, ceci e olio EVO"
                  className="w-full min-h-[44px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] px-3.5 py-2 text-sm text-[#1F2922] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                />
              </div>

              {/* Live Deterministic Calculation Preview */}
              {livePreview && (
                <div className="rounded-2xl border border-[#C8DFCE] bg-[#F4F8F4] p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#1E6B4B]">
                      {QUALITY_LABELS[livePreview.qualityTier]} · NOVA {livePreview.novaGroup}
                      {capabilities.showGlycemia ? ` · Impatto ${livePreview.glycemicImpact}` : ''}
                    </span>
                    <span className="font-mono tabular-nums text-[#1F2922]">
                      {capabilities.showGlycemia ? `CHO ${livePreview.carbsGrams}g · ` : ''}
                      Fibre {livePreview.fiberGrams}g · Zuccheri {livePreview.sugarsGrams}g
                      {energyProfile.enabled ? ` · ~${livePreview.kcal} kcal` : ''}
                    </span>
                  </div>
                  {livePreview.allergenWarnings.length > 0 && (
                    <div className="text-[#991B1B] font-medium flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{livePreview.allergenWarnings.join(' · ')}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Progressive Disclosure for Secondary Details (Date/Time, Satiety, Context, Notes) */}
              <div className="rounded-2xl border border-[#E8DFD1] bg-[#FAF7F2]">
                <button
                  type="button"
                  aria-expanded={showOptionalDetails}
                  onClick={() => setShowOptionalDetails((prev) => !prev)}
                  className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#4A5B50] hover:text-[#1F2922]"
                >
                  <span>Aggiungi data/ora, sazietà o note (facoltativo)</span>
                  {showOptionalDetails ? (
                    <ChevronUp className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  )}
                </button>

                {showOptionalDetails && (
                  <div className="px-4 pb-4 pt-2 border-t border-[#EFE8DC] space-y-4">
                    <div>
                      <label
                        htmlFor="meal-eaten-at"
                        className="block text-xs font-medium text-[#4A5B50] mb-1.5"
                      >
                        Data e ora del pasto
                      </label>
                      <input
                        id="meal-eaten-at"
                        type="datetime-local"
                        value={eatenAtLocal}
                        onChange={(e) => setEatenAtLocal(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-[#DDD3C3] bg-white px-3 py-2 text-sm font-mono tabular-nums text-[#1F2922] focus:outline-none focus:border-[#1E6B4B]"
                      />
                    </div>

                    <div
                      className={`grid grid-cols-1 gap-3 ${
                        capabilities.showGlycemia ? 'sm:grid-cols-2' : ''
                      }`}
                    >
                      {capabilities.showGlycemia && (
                        <div>
                          <label className="block text-xs font-medium text-[#4A5B50] mb-1.5">
                            Carboidrati manuali (g)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={400}
                            step="1"
                            value={manualCarbs}
                            onChange={(e) => setManualCarbs(e.target.value)}
                            placeholder="Calcolo automatico CREA"
                            className="w-full min-h-[44px] rounded-xl border border-[#DDD3C3] bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-[#1F2922] focus:outline-none focus:border-[#1E6B4B]"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-medium text-[#4A5B50] mb-1.5">
                          Contesto consapevole
                        </label>
                        <select
                          value={mindfulContext}
                          onChange={(e) => setMindfulContext(e.target.value)}
                          className="w-full min-h-[44px] rounded-xl border border-[#DDD3C3] bg-white px-3 py-2 text-sm text-[#1F2922] focus:outline-none focus:border-[#1E6B4B]"
                        >
                          {MINDFUL_CONTEXTS.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium text-[#4A5B50]">Sensazione di sazietà</span>
                        <span className="font-medium text-[#1E6B4B] tabular-nums">
                          {satietyLevel}/5 · {SATIETY_LABELS[satietyLevel - 1]}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        value={satietyLevel}
                        onChange={(e) => setSatietyLevel(Number(e.target.value))}
                        className="w-full accent-[#1E6B4B] h-2"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#4A5B50] mb-1.5">
                        Sensazioni o note personali
                      </label>
                      <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Come ti sentivi prima e dopo il pasto?"
                        className="w-full rounded-xl border border-[#DDD3C3] bg-white px-3.5 py-2 text-sm text-[#1F2922] focus:outline-none focus:border-[#1E6B4B]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {composerError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#991B1B] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{composerError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSaving}
                className="w-full min-h-[48px] rounded-xl bg-[#1E6B4B] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#17553B] disabled:opacity-50 transition-colors"
              >
                <span>
                  {isSaving
                    ? 'Salvataggio…'
                    : editingMealId
                      ? 'Salva modifiche'
                      : 'Salva nel diario'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
