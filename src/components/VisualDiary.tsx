import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Minus,
  Plus,
  Search,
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
  evaluateDeterministicMeal,
  type SelectedMealFood,
} from '../services/deterministicEngine';
import type { CreaFoodItem, MealEntry, MealType, UserProfile } from '../types/nutrition';

interface VisualDiaryProps {
  profile: UserProfile;
  meals: MealEntry[];
  onAddMeal: (meal: Omit<MealEntry, 'id' | 'userId'>) => Promise<MealEntry>;
  onDeleteMeal: (mealId: string) => Promise<void>;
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
  meals,
  onAddMeal,
  onDeleteMeal,
}) => {
  const [filterType, setFilterType] = useState<'tutti' | MealType>('tutti');
  const [showComposer, setShowComposer] = useState(false);

  // Deterministic meal composer state (no photo upload needed)
  const [mealType, setMealType] = useState<MealType>('pranzo');
  const [description, setDescription] = useState('');
  const [foodQuery, setFoodQuery] = useState('');
  const [selectedFoods, setSelectedFoods] = useState<SelectedMealFood[]>([]);
  const [notes, setNotes] = useState('');
  const [satietyLevel, setSatietyLevel] = useState(3);
  const [mindfulContext, setMindfulContext] = useState<string>('fame_fisica');
  const [manualCarbs, setManualCarbs] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  const filteredMeals =
    filterType === 'tutti' ? meals : meals.filter((m) => m.mealType === filterType);

  const totalCarbsToday = meals
    .filter((m) => new Date(m.eatenAt).toDateString() === new Date().toDateString())
    .reduce((sum, m) => sum + m.carbsGrams, 0);

  const totalFiberToday = meals
    .filter((m) => new Date(m.eatenAt).toDateString() === new Date().toDateString())
    .reduce((sum, m) => sum + m.fiberGrams, 0);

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
    setNotes('');
    setSatietyLevel(3);
    setMindfulContext('fame_fisica');
    setManualCarbs('');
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

      await onAddMeal({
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
        eatenAt: new Date().toISOString(),
      });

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
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#14241B] tracking-tight">
            Diario Alimentare Consapevole
          </h1>
          <p className="text-sm text-[#596B60] mt-1">
            Componi il pasto dagli alimenti CREA o scrivi cosa hai mangiato: calcolo immediato di
            carboidrati, fibre, NOVA e allergeni anche offline.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowComposer(true)}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17553B] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Registra pasto</span>
        </button>
      </div>

      {/* Compact Daily CREA & Carb Accuracy Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white rounded-2xl border border-[#E4E9E3] p-4 sm:p-5">
        <div>
          <p className="text-xs text-[#596B60]">Carboidrati oggi (CHO)</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-[#14241B] mt-1">
            {Math.round(totalCarbsToday)} g
          </p>
        </div>
        <div>
          <p className="text-xs text-[#596B60]">Fibre oggi (target 25g+)</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-[#1E6B4B] mt-1">
            {Math.round(totalFiberToday * 10) / 10} g
          </p>
        </div>
        <div>
          <p className="text-xs text-[#596B60]">Pasti freschi NOVA 1–2</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-[#14241B] mt-1">
            {meals.filter((m) => m.novaGroup <= 2).length} / {meals.length}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#596B60]">Sazietà media</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-[#14241B] mt-1">
            {meals.length > 0
              ? (meals.reduce((a, b) => a + b.satietyLevel, 0) / meals.length).toFixed(1)
              : '–'}{' '}
            / 5
          </p>
        </div>
      </div>

      {/* Interactive Filter Segmented Control */}
      <div className="flex items-center gap-1 p-1 bg-[#ECEFE9] rounded-xl overflow-x-auto">
        {(['tutti', 'colazione', 'pranzo', 'cena', 'spuntino'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilterType(tab)}
            className={`min-h-[40px] px-4 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              filterType === tab
                ? 'bg-white text-[#14241B] shadow-xs'
                : 'text-[#526358] hover:text-[#14241B]'
            }`}
          >
            {tab === 'tutti' ? 'Tutti i pasti' : MEAL_TYPE_LABELS[tab]}
          </button>
        ))}
      </div>

      {/* Deterministic Meal Cards Grid (Clean typographic cards without unused photo slots) */}
      {filteredMeals.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#E4E9E3] p-10 text-center space-y-3">
          <Utensils className="w-8 h-8 mx-auto text-[#7A8A80]" />
          <p className="text-base font-medium text-[#14241B]">Nessun pasto in questa categoria</p>
          <p className="text-sm text-[#596B60]">
            Registra il tuo prossimo pasto dagli alimenti CREA per calcolare fibre, carboidrati e
            qualità NOVA.
          </p>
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

            return (
              <article
                key={meal.id}
                className="bg-white rounded-3xl border border-[#E4E9E3] p-5 flex flex-col space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-[#596B60] tabular-nums">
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
                    <h3 className="text-base font-semibold text-[#14241B] mt-1 leading-snug">
                      {meal.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteMeal(meal.id)}
                    aria-label={`Elimina ${meal.title}`}
                    className="min-h-[40px] min-w-[40px] -mr-2 -mt-1 flex items-center justify-center rounded-lg text-[#7A8A80] hover:text-[#B91C1C] hover:bg-red-50 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Clean Unboxed Quality Metadata Line */}
                <div className="text-xs text-[#4A5B50] flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    className={
                      meal.qualityTier === 'ottimo'
                        ? 'font-semibold text-[#1E6B4B]'
                        : meal.qualityTier === 'occasionale'
                          ? 'font-semibold text-[#B45309]'
                          : 'font-semibold text-[#14241B]'
                    }
                  >
                    {QUALITY_LABELS[meal.qualityTier]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">NOVA {meal.novaGroup}</span>
                  <span aria-hidden="true">·</span>
                  <span>Impatto glicemico {meal.glycemicImpact}</span>
                </div>

                {/* Precise Carbs & Fiber Row */}
                <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#EDF1EC] text-xs">
                  <div>
                    <span className="text-[#6B7C71] block">Carboidrati</span>
                    <span className="font-mono tabular-nums font-semibold text-[#14241B]">
                      {meal.carbsGrams} g
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6B7C71] block">Fibre</span>
                    <span className="font-mono tabular-nums font-semibold text-[#1E6B4B]">
                      {meal.fiberGrams} g
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6B7C71] block">Zuccheri</span>
                    <span className="font-mono tabular-nums font-semibold text-[#14241B]">
                      {meal.sugarsGrams} g
                    </span>
                  </div>
                </div>

                {creaText && (
                  <p className="text-xs text-[#596B60] pt-1">
                    <span className="text-[#14241B] font-medium">Gruppi CREA:</span> {creaText}
                  </p>
                )}

                {meal.allergenWarnings.length > 0 && (
                  <div className="rounded-xl border border-red-200 bg-red-50/75 px-3 py-2 text-xs text-[#991B1B] flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{meal.allergenWarnings.join(' · ')}</span>
                  </div>
                )}

                {meal.aiInsight && (
                  <p className="text-xs text-[#384A3F] leading-relaxed bg-[#F6F8F5] rounded-xl p-3">
                    {meal.aiInsight}
                  </p>
                )}

                {meal.notes && (
                  <p className="text-xs text-[#596B60] italic">&ldquo;{meal.notes}&rdquo;</p>
                )}

                <div className="mt-auto pt-2.5 border-t border-[#EDF1EC] text-xs text-[#596B60] flex items-center justify-between gap-2">
                  <span>Contesto: {contextLabel}</span>
                  <span className="tabular-nums">
                    Sazietà {meal.satietyLevel}/5 ({SATIETY_LABELS[meal.satietyLevel - 1]})
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Deterministic Meal Builder Modal */}
      {showComposer && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white border border-[#E4E9E3] p-5 sm:p-6 space-y-5">
            <div className="w-10 h-1.5 bg-[#D4DDD3] rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-[#14241B]">Nuovo pasto consapevole</h2>
                <p className="text-xs text-[#596B60] mt-0.5">
                  Calcolo deterministico istantaneo su tabelle CREA offline
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowComposer(false)}
                aria-label="Chiudi modulo pasto"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4A5B50] hover:bg-[#F2F5F1]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveMeal(e)} className="space-y-4">
              {/* Meal type selector */}
              <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#ECEFE9] rounded-xl">
                {(['colazione', 'pranzo', 'cena', 'spuntino'] as MealType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setMealType(type)}
                    className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
                      mealType === type
                        ? 'bg-white text-[#14241B] shadow-xs'
                        : 'text-[#526358] hover:text-[#14241B]'
                    }`}
                  >
                    {MEAL_TYPE_LABELS[type]}
                  </button>
                ))}
              </div>

              {/* Quick CREA Food Picker */}
              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-[#4A5B50]">
                  Aggiungi alimenti dal catalogo CREA (calcolo esatto CHO e fibre)
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#6B7C71] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={foodQuery}
                    onChange={(e) => setFoodQuery(e.target.value)}
                    placeholder="Cerca es. pasta integrale, ceci, broccoli, branzino, yogurt…"
                    className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] pl-10 pr-3.5 py-2 text-sm text-[#14241B] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
                  {foodSuggestions.map((food) => {
                    const portionCarbs = Math.round((food.carbsPer100g * food.creaPortionGrams) / 10) / 10;
                    return (
                      <button
                        key={food.id}
                        type="button"
                        onClick={() => handleAddFoodItem(food)}
                        className="min-h-[44px] text-left rounded-xl border border-[#E4E9E3] bg-[#FAFBF9] hover:bg-[#F2F8F4] hover:border-[#1E6B4B]/40 px-3 py-2 transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-medium text-[#14241B] block truncate">
                            {food.name}
                          </span>
                          <span className="text-[11px] text-[#596B60] font-mono tabular-nums">
                            {food.creaPortionGrams}g · {portionCarbs}g CHO
                          </span>
                        </div>
                        <Plus className="w-4 h-4 text-[#1E6B4B] shrink-0" />
                      </button>
                    );
                  })}
                </div>

                {/* Selected foods with gram steppers */}
                {selectedFoods.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {selectedFoods.map((item) => (
                      <div
                        key={item.food.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#D4DDD3] bg-[#F6F9F5] px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-[#14241B] truncate flex-1">
                          {item.food.name}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleUpdateFoodGrams(item.food.id, -20)}
                            aria-label={`Riduci grammi ${item.food.name}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#D4DDD3] bg-white text-[#14241B]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono tabular-nums font-semibold text-[#14241B] w-12 text-center">
                            {item.grams}g
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateFoodGrams(item.food.id, 20)}
                            aria-label={`Aumenta grammi ${item.food.name}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#D4DDD3] bg-white text-[#14241B]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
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
                  className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3.5 py-2 text-sm text-[#14241B] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                />
              </div>

              {/* Live Deterministic Calculation Preview */}
              {livePreview && (
                <div className="rounded-2xl border border-[#D4DDD3] bg-[#F7FAF6] p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#1E6B4B]">
                      {QUALITY_LABELS[livePreview.qualityTier]} · NOVA {livePreview.novaGroup} ·
                      Impatto {livePreview.glycemicImpact}
                    </span>
                    <span className="font-mono tabular-nums text-[#14241B]">
                      CHO {livePreview.carbsGrams}g · Fibre {livePreview.fiberGrams}g · Zuccheri{' '}
                      {livePreview.sugarsGrams}g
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#4A5B50] mb-1.5">
                    Carboidrati manuali (g, opzionale)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={400}
                    step="1"
                    value={manualCarbs}
                    onChange={(e) => setManualCarbs(e.target.value)}
                    placeholder="Calcolo automatico CREA"
                    className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3.5 py-2 text-sm font-mono tabular-nums text-[#14241B] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A5B50] mb-1.5">
                    Contesto consapevole
                  </label>
                  <select
                    value={mindfulContext}
                    onChange={(e) => setMindfulContext(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3 py-2 text-sm text-[#14241B] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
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
                  Sensazioni o note personali (opzionale)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Come ti sentivi prima e dopo il pasto?"
                  className="w-full rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3.5 py-2 text-sm text-[#14241B] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                />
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
                <span>{isSaving ? 'Salvataggio…' : 'Calcola e salva nel diario'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
