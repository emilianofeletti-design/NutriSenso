import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import {
  CREA_GROUP_LABELS,
  MINDFUL_CONTEXTS,
  OFFLINE_CREA_FOODS,
} from '../data/italianFoods';
import {
  calculateEnergyEstimate,
  calculateFoodKcalPer100g,
  resolveMealKcal,
} from '../services/energyCalculator';
import {
  evaluateDeterministicMeal,
  type SelectedMealFood,
} from '../services/deterministicEngine';
import { getProfileCapabilities } from '../services/profileCapabilities';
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
  onAddMeal: (
    meal: Omit<MealEntry, 'id' | 'userId'>,
    extra?: MealNutritionExtra,
  ) => Promise<MealEntry>;
  onDeleteMeal: (mealId: string) => Promise<void>;
  onOpenProfile: () => void;
}

function getPortionStep(food: CreaFoodItem): number {
  if (food.creaPortionGrams <= 15) return 5;
  if (food.creaPortionGrams <= 50) return 10;
  if (food.creaPortionGrams <= 120) return 20;
  return 50;
}

function getLocalDateTimeValue(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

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

const MEAL_TYPE_LABELS: Record<MealType, string> = {
  colazione: 'Colazione',
  pranzo: 'Pranzo',
  cena: 'Cena',
  spuntino: 'Spuntino',
};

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
  onAddMeal,
  onDeleteMeal,
  onOpenProfile,
}) => {
  const [filterType, setFilterType] = useState<'tutti' | MealType>('tutti');
  const [showComposer, setShowComposer] = useState(false);
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [favorites, setFavorites] = useState<FavoriteMealTemplate[]>(() => loadFavorites());
  const [quickToast, setQuickToast] = useState<{ message: string; mealId: string } | null>(null);

  // Deterministic meal composer state (fast defaults, optional details collapsed)
  const [mealType, setMealType] = useState<MealType>('pranzo');
  const [description, setDescription] = useState('');
  const [foodQuery, setFoodQuery] = useState('');
  const [selectedFoods, setSelectedFoods] = useState<SelectedMealFood[]>([]);
  const [eatenAtLocal, setEatenAtLocal] = useState(() => getLocalDateTimeValue());
  const [notes, setNotes] = useState('');
  const [satietyLevel, setSatietyLevel] = useState(3);
  const [mindfulContext, setMindfulContext] = useState<string>('fame_fisica');
  const [manualCarbs, setManualCarbs] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITE_MEALS_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage errors
    }
  }, [favorites]);

  const favoriteKeySet = useMemo(() => new Set(favorites.map((f) => f.key)), [favorites]);

  const filteredMeals =
    filterType === 'tutti' ? meals : meals.filter((m) => m.mealType === filterType);

  const todayMeals = useMemo(
    () => meals.filter((m) => new Date(m.eatenAt).toDateString() === new Date().toDateString()),
    [meals],
  );

  const totalCarbsToday = todayMeals.reduce((sum, m) => sum + m.carbsGrams, 0);
  const totalSugarsToday = todayMeals.reduce((sum, m) => sum + m.sugarsGrams, 0);
  const totalFiberToday = todayMeals.reduce((sum, m) => sum + m.fiberGrams, 0);
  const totalKcalToday = todayMeals.reduce(
    (sum, m) => sum + resolveMealKcal(m, mealNutritionMap),
    0,
  );

  const capabilities = useMemo(
    () => getProfileCapabilities(profile, energyProfile.enabled),
    [profile, energyProfile.enabled],
  );

  const energyEstimate = useMemo(
    () => (energyProfile.enabled ? calculateEnergyEstimate(energyProfile) : null),
    [energyProfile],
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
    const q = foodQuery.trim().toLowerCase();
    const list = q
      ? OFFLINE_CREA_FOODS.filter(
          (f) => f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q),
        )
      : OFFLINE_CREA_FOODS;
    return list.slice(0, 8);
  }, [foodQuery]);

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
    setEatenAtLocal(getLocalDateTimeValue());
    setShowOptionalDetails(false);
    setComposerError(null);
    setShowComposer(true);
  };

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
    setDescription('');
    setFoodQuery('');
    setSelectedFoods([]);
    setEatenAtLocal(getLocalDateTimeValue());
    setNotes('');
    setSatietyLevel(3);
    setMindfulContext('fame_fisica');
    setManualCarbs('');
    setShowOptionalDetails(false);
    setComposerError(null);
  };

  const handleSaveMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFoods.length === 0 && !description.trim()) {
      setComposerError('Seleziona almeno un alimento CREA oppure descrivi cosa hai mangiato.');
      return;
    }

    setIsSaving(true);
    setComposerError(null);

    try {
      const parsedManual =
        manualCarbs.trim() !== '' && Number.isFinite(Number(manualCarbs))
          ? Number(manualCarbs)
          : null;

      const evaluated = evaluateDeterministicMeal({
        selectedItems: selectedFoods,
        description: description.trim(),
        mealType,
        manualCarbs: parsedManual,
        profile,
      });

      const parsedDate = eatenAtLocal ? new Date(eatenAtLocal) : new Date();
      const eatenAtIso = Number.isNaN(parsedDate.getTime())
        ? new Date().toISOString()
        : parsedDate.toISOString();

      await onAddMeal(
        {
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
        },
        {
          kcal: evaluated.kcal,
          proteinGrams: evaluated.proteinGrams,
          fatGrams: evaluated.fatGrams,
        },
      );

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
            {capabilities.showGlycemia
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

      {/* Quick Repeat Confirmation Toast with Undo */}
      {quickToast && (
        <div
          role="status"
          className="rounded-2xl border border-[#C8DFCE] bg-[#F2F8F3] px-4 py-3 text-sm text-[#1E6B4B] flex flex-wrap items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2 font-medium min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">{quickToast.message}</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                void onDeleteMeal(quickToast.mealId);
                setQuickToast(null);
              }}
              className="min-h-[36px] px-3 rounded-lg border border-[#1E6B4B]/30 bg-white text-xs font-semibold text-[#1F2922] hover:bg-[#FAF7F2]"
            >
              Annulla
            </button>
            <button
              type="button"
              onClick={() => setQuickToast(null)}
              aria-label="Chiudi conferma"
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#1E6B4B] hover:bg-white/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Compact Daily Summary tailored to profile */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white rounded-3xl border border-[#E8DFD1] p-4 sm:p-5">
        {capabilities.showGlycemia ? (
          <div className="rounded-2xl bg-[#FFFBF3] p-3">
            <p className="text-xs text-[#6B5A45]">Carboidrati oggi</p>
            <p className="text-xl font-semibold font-mono tabular-nums text-[#C4652D] mt-1">
              {Math.round(totalCarbsToday)} g
            </p>
          </div>
        ) : energyEstimate ? (
          <div className="rounded-2xl bg-[#FFFBF3] p-3">
            <p className="text-xs text-[#6B5A45]">Energia oggi</p>
            <p className="text-xl font-semibold font-mono tabular-nums text-[#C4652D] mt-1">
              ~{totalKcalToday} kcal
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#FFFBF3] p-3">
            <p className="text-xs text-[#6B5A45]">Zuccheri oggi</p>
            <p className="text-xl font-semibold font-mono tabular-nums text-[#C4652D] mt-1">
              {Math.round(totalSugarsToday)} g
            </p>
          </div>
        )}
        <div className="rounded-2xl bg-[#F4F8F4] p-3">
          <p className="text-xs text-[#4F6256]">Fibre oggi (obiettivo 25g)</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-[#1E6B4B] mt-1">
            {Math.round(totalFiberToday * 10) / 10} g
          </p>
        </div>
        <div className="rounded-2xl bg-[#FAF7F2] p-3">
          <p className="text-xs text-[#56645B]">Pasti freschi e genuini</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-[#1F2922] mt-1">
            {meals.filter((m) => m.novaGroup <= 2).length} / {meals.length}
          </p>
        </div>
        <div className="rounded-2xl bg-[#FAF7F2] p-3">
          <p className="text-xs text-[#56645B]">Sazietà media</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-[#1F2922] mt-1">
            {meals.length > 0
              ? (meals.reduce((a, b) => a + b.satietyLevel, 0) / meals.length).toFixed(1)
              : '–'}{' '}
            / 5
          </p>
        </div>
      </div>

      {/* 1-Tap Repeat Favorites & Recent Meals Strip */}
      {quickRepeatItems.length > 0 && (
        <section className="bg-white rounded-3xl border border-[#E8DFD1] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-[#1F2922]">
              Ripeti in un tocco (preferiti e recenti)
            </p>
            <span className="text-xs text-[#56645B]">Salva subito nel diario di oggi</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {quickRepeatItems.map(({ template, isFavorite }) => (
              <button
                key={template.key}
                type="button"
                onClick={() => void handleRepeatTemplate(template)}
                className="min-h-[44px] max-w-full inline-flex items-center gap-2 rounded-xl border border-[#DDD3C3] bg-[#FFFBF3] hover:bg-[#F5EFE5] px-3.5 py-2 text-left text-xs font-medium text-[#1F2922] transition-colors"
              >
                {isFavorite ? (
                  <Star className="w-3.5 h-3.5 text-[#C4652D] fill-[#C4652D] shrink-0" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5 text-[#1E6B4B] shrink-0" />
                )}
                <span className="truncate max-w-[220px]">{template.title}</span>
                <span className="text-[11px] text-[#56645B] shrink-0">
                  · {MEAL_TYPE_LABELS[template.mealType]}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Optional Gentle Energy Balance Card (shown only if enabled in Profile) */}
      {energyEstimate ? (
        <div className="bg-white rounded-3xl border border-[#E8DFD1] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#1F2922]">
                Bilancio energetico stimato oggi
              </p>
              <p className="text-xs text-[#56645B] mt-0.5">
                Fascia serena: {energyEstimate.targetKcalMin}–{energyEstimate.targetKcalMax} kcal ·
                Proteine utili: ~{energyEstimate.proteinTargetGrams}g/giorno
              </p>
            </div>
            <div className="text-right">
              <p className="text-lg font-semibold font-mono tabular-nums text-[#1E6B4B]">
                ~{totalKcalToday} kcal
              </p>
              <button
                type="button"
                onClick={onOpenProfile}
                className="text-xs font-medium text-[#C4652D] hover:underline"
              >
                Modifica fascia nel Profilo
              </button>
            </div>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#EFE8DC] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                totalKcalToday > energyEstimate.targetKcalMax ? 'bg-[#C4652D]' : 'bg-[#1E6B4B]'
              }`}
              style={{
                width: `${Math.min(100, Math.round((totalKcalToday / Math.max(1, energyEstimate.targetKcalMid)) * 100))}%`,
              }}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8DFD1] bg-[#FFFBF3] px-4 py-3 text-xs text-[#56645B]">
          <span>
            Vuoi monitorare anche le kcal giornaliere per gestire il peso con calma?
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

      {/* Interactive Filter Segmented Control */}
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

      {/* Deterministic Meal Cards Grid */}
      {filteredMeals.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#E8DFD1] p-8 sm:p-10 text-center space-y-3.5">
          <Utensils className="w-8 h-8 mx-auto text-[#C4652D]/75" />
          <p className="text-base font-semibold text-[#1F2922]">
            {meals.length === 0
              ? 'Il tuo diario è pronto e pulito'
              : 'Nessun pasto in questa categoria'}
          </p>
          <p className="text-sm text-[#56645B] max-w-md mx-auto leading-relaxed">
            {meals.length === 0
              ? 'Registra il tuo prossimo pasto scegliendo gli alimenti CREA: potrai poi ripeterlo in un solo tocco nei giorni successivi.'
              : 'Registra un pasto o cambia il filtro qui sopra per vedere gli altri pasti salvati.'}
          </p>
          <button
            type="button"
            onClick={openFreshComposer}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17553B] transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Registra il primo pasto</span>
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
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(meal)}
                      aria-label={
                        isFav
                          ? `Rimuovi ${meal.title} dai preferiti`
                          : `Salva ${meal.title} tra i preferiti`
                      }
                      aria-pressed={isFav}
                      className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition-colors ${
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
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#7A8A80] hover:text-[#B91C1C] hover:bg-red-50 transition-colors"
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

      {/* Streamlined 5-Second Meal Builder Modal */}
      {showComposer && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white border border-[#E8DFD1] p-5 sm:p-6 space-y-5">
            <div className="w-10 h-1.5 bg-[#DDD3C3] rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-[#1F2922]">Nuovo pasto</h2>
                <p className="text-xs text-[#56645B] mt-0.5">
                  Scegli gli alimenti CREA o scrivi cosa hai mangiato: calcolo immediato offline
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowComposer(false)}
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

              {/* Quick CREA Food Picker */}
              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-[#4A5B50]">
                  Aggiungi alimenti dal catalogo CREA
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#6B7C71] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={foodQuery}
                    onChange={(e) => setFoodQuery(e.target.value)}
                    placeholder="Cerca es. pasta integrale, ceci, broccoli, branzino, yogurt…"
                    className="w-full min-h-[44px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] pl-10 pr-3.5 py-2 text-sm text-[#1F2922] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                  {foodSuggestions.map((food) => {
                    const portionCarbs =
                      Math.round((food.carbsPer100g * food.creaPortionGrams) / 10) / 10;
                    const portionKcal = Math.round(
                      (calculateFoodKcalPer100g(food) * food.creaPortionGrams) / 100,
                    );
                    return (
                      <button
                        key={food.id}
                        type="button"
                        onClick={() => handleAddFoodItem(food)}
                        className="min-h-[44px] text-left rounded-xl border border-[#E8DFD1] bg-[#FAF7F2] hover:bg-[#F2F8F4] hover:border-[#1E6B4B]/40 px-3 py-2 transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-medium text-[#1F2922] block truncate">
                            {food.name}
                          </span>
                          <span className="text-[11px] text-[#56645B] font-mono tabular-nums">
                            {food.creaPortionGrams}g
                            {capabilities.showGlycemia ? ` · ${portionCarbs}g CHO` : ''}
                            {energyProfile.enabled || !capabilities.showGlycemia
                              ? ` · ~${portionKcal} kcal`
                              : ''}
                          </span>
                        </div>
                        <Plus className="w-4 h-4 text-[#1E6B4B] shrink-0" />
                      </button>
                    );
                  })}
                </div>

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
                <span>{isSaving ? 'Salvataggio…' : 'Salva nel diario'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
