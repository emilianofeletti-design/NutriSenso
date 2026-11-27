import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Loader2,
  Plus,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { CREA_GROUP_LABELS, MINDFUL_CONTEXTS } from '../data/italianFoods';
import { analyzeVisualMeal, compressImageFile } from '../services/api';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { MealEntry, MealType, UserProfile } from '../types/nutrition';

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
  const isOnline = useOnlineStatus();
  const [filterType, setFilterType] = useState<'tutti' | MealType>('tutti');
  const [showComposer, setShowComposer] = useState(false);

  // Composer state
  const [mealType, setMealType] = useState<MealType>('pranzo');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [satietyLevel, setSatietyLevel] = useState(3);
  const [mindfulContext, setMindfulContext] = useState<string>('fame_fisica');
  const [photo, setPhoto] = useState<{ dataUrl: string; base64: string; mimeType: string } | null>(
    null,
  );
  const [manualCarbs, setManualCarbs] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredMeals =
    filterType === 'tutti' ? meals : meals.filter((m) => m.mealType === filterType);

  const totalCarbsToday = meals
    .filter((m) => new Date(m.eatenAt).toDateString() === new Date().toDateString())
    .reduce((sum, m) => sum + m.carbsGrams, 0);

  const totalFiberToday = meals
    .filter((m) => new Date(m.eatenAt).toDateString() === new Date().toDateString())
    .reduce((sum, m) => sum + m.fiberGrams, 0);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setComposerError(null);
    try {
      const compressed = await compressImageFile(file);
      setPhoto(compressed);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Errore caricamento immagine.');
    } finally {
      e.target.value = '';
    }
  };

  const resetComposer = () => {
    setDescription('');
    setNotes('');
    setSatietyLevel(3);
    setMindfulContext('fame_fisica');
    setPhoto(null);
    setManualCarbs('');
    setComposerError(null);
  };

  const handleSaveMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() && !photo) {
      setComposerError('Aggiungi una foto del piatto oppure descrivi brevemente cosa hai mangiato.');
      return;
    }

    setIsAnalyzing(true);
    setComposerError(null);

    try {
      let analyzed = {
        title: description.trim().slice(0, 140) || `Pasto (${MEAL_TYPE_LABELS[mealType]})`,
        qualityTier: 'equilibrato' as MealEntry['qualityTier'],
        novaGroup: 1,
        creaGroups: ['verdure'],
        carbsGrams: Number(manualCarbs) || 35,
        fiberGrams: 6,
        sugarsGrams: 4,
        glycemicImpact: 'moderato' as MealEntry['glycemicImpact'],
        allergenWarnings: [] as string[],
        aiInsight: isOnline
          ? ''
          : 'Registrato in modalità offline. Puoi approfondire la qualità del pasto quando torni online.',
      };

      if (isOnline) {
        analyzed = await analyzeVisualMeal({
          description: description.trim(),
          mealType,
          imageBase64: photo?.base64,
          imageMimeType: photo?.mimeType,
          profile,
        });
      }

      if (manualCarbs.trim() !== '' && Number.isFinite(Number(manualCarbs))) {
        analyzed.carbsGrams = Math.max(0, Math.min(400, Number(manualCarbs)));
      }

      await onAddMeal({
        title: analyzed.title,
        mealType,
        notes: notes.trim(),
        imageDataUrl: photo?.dataUrl || '',
        qualityTier: analyzed.qualityTier,
        novaGroup: analyzed.novaGroup,
        creaGroups: analyzed.creaGroups,
        carbsGrams: analyzed.carbsGrams,
        fiberGrams: analyzed.fiberGrams,
        sugarsGrams: analyzed.sugarsGrams,
        glycemicImpact: analyzed.glycemicImpact,
        satietyLevel,
        mindfulContext,
        allergenWarnings: analyzed.allergenWarnings,
        aiInsight: analyzed.aiInsight,
        eatenAt: new Date().toISOString(),
      });

      resetComposer();
      setShowComposer(false);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Errore nel salvataggio del pasto.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Daily Quality Overview */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#14241B] tracking-tight">
            Diario Visivo dei Pasti
          </h1>
          <p className="text-sm text-[#596B60] mt-1">
            Osserva colori, equilibrio mediterraneo, fibre e sazietà senza l&apos;ansia delle calorie.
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

      {/* Visual Diary Grid */}
      {filteredMeals.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#E4E9E3] p-10 text-center space-y-3">
          <Utensils className="w-8 h-8 mx-auto text-[#7A8A80]" />
          <p className="text-base font-medium text-[#14241B]">Nessun pasto in questa categoria</p>
          <p className="text-sm text-[#596B60]">
            Scatta una foto del tuo prossimo piatto per ricevere un feedback qualitativo CREA.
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
                className="bg-white rounded-3xl border border-[#E4E9E3] overflow-hidden flex flex-col"
              >
                {/* 4:3 Editorial Meal Media Slot with Graceful Fallback */}
                <div className="relative aspect-[4/3] bg-[#EEF2EC] overflow-hidden">
                  {meal.imageDataUrl ? (
                    <img
                      src={meal.imageDataUrl}
                      alt={meal.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#EEF3EC] to-[#E2EAE0]">
                      <Utensils className="w-8 h-8 text-[#1E6B4B]/60 mb-2" />
                      <span className="text-xs font-medium text-[#4A5B50]">
                        {MEAL_TYPE_LABELS[meal.mealType]} registrato senza foto
                      </span>
                    </div>
                  )}
                </div>

                {/* Card Body — Zero Pill Metadata Discipline */}
                <div className="p-5 flex-1 flex flex-col space-y-3">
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

                  {/* Precise Carbs & Fiber Row (Essential for Diabetes) */}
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

                  <div className="mt-auto pt-2.5 border-t border-[#EDF1EC] text-xs text-[#596B60] flex items-center justify-between gap-2">
                    <span>Contesto: {contextLabel}</span>
                    <span className="tabular-nums">
                      Sazietà {meal.satietyLevel}/5 ({SATIETY_LABELS[meal.satietyLevel - 1]})
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Bottom Sheet / Modal Composer */}
      {showComposer && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white border border-[#E4E9E3] p-5 sm:p-6 space-y-5">
            <div className="w-10 h-1.5 bg-[#D4DDD3] rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-[#14241B]">Nuovo pasto consapevole</h2>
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

              {/* Photo capture */}
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handlePhotoUpload(e)}
                  className="hidden"
                />
                {photo ? (
                  <div className="relative rounded-2xl overflow-hidden aspect-[4/3] border border-[#E4E9E3]">
                    <img
                      src={photo.dataUrl}
                      alt="Foto del piatto"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPhoto(null)}
                      className="absolute top-3 right-3 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-black/65 text-white hover:bg-black/80"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-[108px] rounded-2xl border border-dashed border-[#C5D1C5] bg-[#F8FAF7] hover:bg-[#F1F5F0] transition-colors flex flex-col items-center justify-center gap-2 text-sm text-[#384A3F]"
                  >
                    <Camera className="w-6 h-6 text-[#1E6B4B]" />
                    <span className="font-medium">Scatta o carica la foto del piatto</span>
                    <span className="text-xs text-[#6B7C71]">
                      Analisi automatica CREA, NOVA e carboidrati
                    </span>
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A5B50] mb-1.5">
                  Cosa hai mangiato?
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Es. Pasta integrale con zucchine, ceci e olio EVO"
                  className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3.5 py-2 text-sm text-[#14241B] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#4A5B50] mb-1.5">
                    Carboidrati stimati (g, opzionale)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={400}
                    step="1"
                    value={manualCarbs}
                    onChange={(e) => setManualCarbs(e.target.value)}
                    placeholder="Auto da AI"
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
                disabled={isAnalyzing}
                className="w-full min-h-[48px] rounded-xl bg-[#1E6B4B] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#17553B] disabled:opacity-50 transition-colors"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analisi nutrizionale CREA in corso…</span>
                  </>
                ) : (
                  <span>Analizza e salva nel diario</span>
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
