import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Check,
  Droplets,
  FileText,
  Minus,
  Plus,
  ScanBarcode,
  ShieldAlert,
  Sun,
  Type as TypeIcon,
  X,
} from 'lucide-react';
import { ALLERGEN_CATALOG, HEALTH_CONDITIONS, MINDFUL_GOALS } from '../data/italianFoods';
import { generateDeterministicGuidance } from '../services/deterministicEngine';
import { calculateEnergyEstimate, resolveMealKcal } from '../services/energyCalculator';
import {
  FOCUS_MODULES,
  getActiveFocusModules,
  getProfileCapabilities,
  type FocusModuleId,
} from '../services/profileCapabilities';
import type {
  BloodPressureReading,
  ChatMessage,
  EnergyProfile,
  GlucoseReading,
  MealEntry,
  MealNutritionExtra,
  NavTab,
  OpenFoodFactsProduct,
  UserProfile,
} from '../types/nutrition';

interface ChatWorkspaceProps {
  profile: UserProfile;
  energyProfile: EnergyProfile;
  mealNutritionMap: Record<string, MealNutritionExtra>;
  messages: ChatMessage[];
  meals: MealEntry[];
  glucoseReadings: GlucoseReading[];
  bloodPressureReadings: BloodPressureReading[];
  waterGlassesToday: number;
  pendingProduct: OpenFoodFactsProduct | null;
  largeText: boolean;
  onToggleLargeText: () => void;
  onToggleFocusModule: (moduleId: FocusModuleId) => Promise<void>;
  onResetWellness: () => Promise<void>;
  onIncrementWater: () => void;
  onDecrementWater: () => void;
  onOpenDoctorReport: () => void;
  onClearPendingProduct: () => void;
  onAddMessage: (msg: Omit<ChatMessage, 'id' | 'userId' | 'createdAtIso'>) => Promise<ChatMessage>;
  onNavigate: (tab: NavTab) => void;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buongiorno';
  if (hour < 18) return 'Buon pomeriggio';
  return 'Buonasera';
}

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  profile,
  energyProfile,
  mealNutritionMap,
  messages,
  meals,
  glucoseReadings,
  bloodPressureReadings,
  waterGlassesToday,
  pendingProduct,
  largeText,
  onToggleLargeText,
  onToggleFocusModule,
  onResetWellness,
  onIncrementWater,
  onDecrementWater,
  onOpenDoctorReport,
  onClearPendingProduct,
  onAddMessage,
  onNavigate,
}) => {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  useEffect(() => {
    if (pendingProduct) {
      setInput(
        `Valuta ${pendingProduct.name}${
          pendingProduct.brand ? ` (${pendingProduct.brand})` : ''
        } per il mio profilo.`,
      );
    }
  }, [pendingProduct]);

  const handleSend = async (customText?: string) => {
    const text = (customText ?? input).trim();
    if (!text || isSending) return;

    setErrorMsg(null);
    setIsSending(true);
    const productToSend = pendingProduct;
    setInput('');
    if (productToSend) onClearPendingProduct();

    try {
      await onAddMessage({
        role: 'user',
        content: text,
        attachedProductBarcode: productToSend?.barcode || '',
        attachedMealTitle: '',
        allergenAlert: '',
      });

      const { reply, allergenAlert } = generateDeterministicGuidance({
        message: text,
        profile,
        recentMeals: meals,
        recentGlucose: glucoseReadings,
        recentBloodPressure: bloodPressureReadings,
        productContext: productToSend,
        energyProfile,
        mealNutritionMap,
      });

      await onAddMessage({
        role: 'assistant',
        content: reply,
        attachedProductBarcode: productToSend?.barcode || '',
        attachedMealTitle: '',
        allergenAlert,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossibile elaborare la richiesta.');
    } finally {
      setIsSending(false);
    }
  };

  const capabilities = getProfileCapabilities(profile, energyProfile.enabled);
  const activeModules = getActiveFocusModules(profile, energyProfile);
  const isGeneralWellness = activeModules.length === 0;

  const quickPrompts: string[] = ['Come sto andando oggi?'];
  if (capabilities.showGlycemia) {
    quickPrompts.push('Glicemia bassa: cosa faccio subito?');
    quickPrompts.push('Posso mangiare pasta o patate?');
  }
  if (capabilities.showBloodPressure) {
    quickPrompts.push('Come va la mia pressione e come ridurre il sale?');
  }
  if (capabilities.hasWeightFocus) {
    quickPrompts.push('Quante kcal dovrei assumere oggi?');
    quickPrompts.push('Come gestire la fame nel pomeriggio?');
  }
  if (capabilities.hasCholesterol) {
    quickPrompts.push('Quali alimenti aiutano per il colesterolo?');
  }
  for (const fallback of [
    'Idee per un piatto unico equilibrato',
    'Quanta frutta posso mangiare?',
    'Idee per una cena leggera e sicura',
    'Quanta acqua dovrei bere al giorno?',
    'Quante kcal dovrei assumere per il peso?',
  ]) {
    if (quickPrompts.length >= 6) break;
    if (!quickPrompts.includes(fallback)) quickPrompts.push(fallback);
  }

  const latestGlucose = glucoseReadings[0];
  const latestBp = bloodPressureReadings[0];
  const todayMeals = meals.filter(
    (m) => new Date(m.eatenAt).toDateString() === new Date().toDateString(),
  );
  const todayMealsCount = todayMeals.length;
  const todayFiber = Math.round(todayMeals.reduce((s, m) => s + m.fiberGrams, 0) * 10) / 10;
  const todayKcal = todayMeals.reduce((s, m) => s + resolveMealKcal(m, mealNutritionMap), 0);
  const energyEstimate = energyProfile.enabled ? calculateEnergyEstimate(energyProfile) : null;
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
      {/* Warm, Reassuring Mediterranean Welcome Strip + 1-Tap Adaptive Focus */}
      <div className="rounded-3xl border border-[#EDE0CA] bg-gradient-to-r from-[#FFFBF3] via-[#FDF7EC] to-[#F4F8F3] px-5 py-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FBEBD4] text-[#C4652D] flex items-center justify-center shrink-0 mt-0.5">
              <Sun className="w-5 h-5" />
            </div>
            <div>
              <p className="font-editorial text-lg font-semibold text-[#1F2922]">
                {getTimeGreeting()}
                {greetingName}
              </p>
              <p className="text-sm text-[#56645B] leading-snug mt-0.5">
                Consigli chiari e sicuri basati sulle linee guida CREA, adattati al tuo profilo
                anche senza internet.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLargeText}
            aria-pressed={largeText}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              largeText
                ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white'
                : 'border-[#DDD3C3] bg-white text-[#1F2922] hover:bg-[#FAF7F2]'
            }`}
          >
            <TypeIcon className="w-4 h-4" />
            <span>{largeText ? 'Testo grande: attivo' : 'Ingrandisci testo'}</span>
          </button>
        </div>

        {/* Multi-Select Adaptive Focus Bar: combine Diabetes + Weight + Blood Pressure + Cholesterol freely */}
        <div className="pt-2.5 border-t border-[#EDE0CA] flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#6B5A45] mr-1">
            I tuoi obiettivi (anche multipli):
          </span>
          <button
            type="button"
            onClick={() => void onResetWellness()}
            aria-pressed={isGeneralWellness}
            className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              isGeneralWellness
                ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white'
                : 'border-[#DDD3C3] bg-white/90 text-[#1F2922] hover:bg-[#F5EFE5]'
            }`}
          >
            {isGeneralWellness && <Check className="w-3.5 h-3.5" />}
            <span>Benessere generale</span>
          </button>
          {FOCUS_MODULES.map((mod) => {
            const selected = activeModules.includes(mod.id);
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => void onToggleFocusModule(mod.id)}
                aria-pressed={selected}
                className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  selected
                    ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white'
                    : 'border-[#DDD3C3] bg-white/90 text-[#1F2922] hover:bg-[#F5EFE5]'
                }`}
              >
                {selected && <Check className="w-3.5 h-3.5" />}
                <span>{mod.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Reassuring Guidance Column */}
        <section className="lg:col-span-8 flex flex-col bg-white rounded-3xl border border-[#E8DFD1] min-h-[calc(100dvh-16rem)] lg:min-h-[calc(100dvh-13.5rem)] overflow-hidden">
          {/* Editorial Context Header */}
          <div className="px-5 py-4 border-b border-[#EFE8DC] flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-xl font-semibold text-[#1F2922] tracking-tight truncate">
                Guida Alimentare Quotidiana
              </h1>
              <p className="text-xs text-[#56645B] mt-0.5 truncate">
                Linee guida italiane CREA · Nessun giudizio, solo chiarezza
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] px-3.5 py-2 text-xs font-semibold text-[#1F2922] hover:bg-[#F2EBE0] transition-colors whitespace-nowrap shrink-0"
            >
              <ScanBarcode className="w-4 h-4 text-[#C4652D]" />
              <span>Leggi etichetta</span>
            </button>
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[84%] rounded-2xl px-4 py-3.5 text-[15px] leading-relaxed whitespace-pre-line ${
                      isUser
                        ? 'bg-[#1E6B4B] text-white'
                        : 'bg-[#FAF6EE] text-[#1F2922] border border-[#EDE3D4]'
                    }`}
                  >
                    {msg.attachedProductBarcode && (
                      <div
                        className={`mb-2 text-xs font-mono tabular-nums ${
                          isUser ? 'text-white/85' : 'text-[#6B5A45]'
                        }`}
                      >
                        Codice prodotto {msg.attachedProductBarcode}
                      </div>
                    )}
                    <p>{msg.content}</p>
                    {!isUser && msg.allergenAlert && (
                      <div className="mt-3 rounded-xl border border-[#F2C6C2] bg-[#FFF5F4] px-3 py-2 text-xs text-[#991B1B] flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{msg.allergenAlert}</span>
                      </div>
                    )}
                  </div>
                  <span className="mt-1.5 px-1 text-xs text-[#66736A] tabular-nums">
                    {isUser ? 'Tu' : 'Guida NutriSenso'} ·{' '}
                    {new Date(msg.createdAtIso).toLocaleTimeString('it-IT', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              );
            })}

            {/* Always-accessible friendly quick questions */}
            <div className="pt-2 space-y-2.5">
              <p className="text-xs font-semibold text-[#6B5A45]">
                Domande frequenti (tocca per leggere subito la risposta)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {quickPrompts.map((prompt) => {
                  const isSafety = prompt.toLowerCase().includes('glicemia bassa');
                  return (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void handleSend(prompt)}
                      className={`text-left min-h-[48px] rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        isSafety
                          ? 'border-[#F2D3B8] bg-[#FFF8F0] text-[#8A4216] hover:bg-[#FCEFD9]'
                          : 'border-[#E8DFD1] bg-white text-[#1F2922] hover:border-[#1E6B4B]/45 hover:bg-[#F5F9F5]'
                      }`}
                    >
                      {prompt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div ref={scrollEndRef} />
          </div>

          {/* Pending Product Attachment or Error */}
          {(pendingProduct || errorMsg) && (
            <div className="px-4 sm:px-6 pb-2 space-y-2">
              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-[#F2C6C2] bg-[#FFF5F4] px-3.5 py-2.5 text-xs text-[#991B1B]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="flex-1">{errorMsg}</span>
                  <button
                    type="button"
                    onClick={() => setErrorMsg(null)}
                    aria-label="Chiudi avviso"
                    className="text-[#991B1B] hover:opacity-75"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {pendingProduct && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#DDD3C3] bg-[#FFFBF3] px-3.5 py-2 text-xs text-[#1F2922]">
                  <span className="truncate">
                    Prodotto scelto: <strong>{pendingProduct.name}</strong> · Carboidrati{' '}
                    <span className="font-mono tabular-nums">{pendingProduct.carbsPer100g}g</span>
                    /100g
                  </span>
                  <button
                    type="button"
                    onClick={onClearPendingProduct}
                    aria-label="Rimuovi prodotto"
                    className="p-1 text-[#56645B] hover:text-[#1F2922]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Composer Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="p-3 sm:p-4 border-t border-[#EFE8DC] bg-[#FFFDF9] flex items-end gap-2"
          >
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              rows={1}
              placeholder="Scrivi un alimento (es. patate, mela, ceci) o una domanda…"
              className="flex-1 min-h-[48px] max-h-32 resize-none rounded-xl border border-[#DDD3C3] bg-white px-3.5 py-3 text-[15px] text-[#1F2922] placeholder:text-[#7B847D] focus:outline-none focus:border-[#1E6B4B] transition-colors"
            />

            <button
              type="submit"
              disabled={isSending || !input.trim()}
              aria-label="Invia domanda"
              className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl bg-[#1E6B4B] text-white hover:bg-[#17553B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
          </form>
        </section>

        {/* Contextual Reassuring Summary Rail */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="bg-white rounded-3xl border border-[#E8DFD1] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#1F2922]">La tua giornata</h2>
              <button
                type="button"
                onClick={() => onNavigate('diario')}
                className="text-xs font-semibold text-[#1E6B4B] hover:underline whitespace-nowrap"
              >
                Vai al diario
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-1">
              <div className="rounded-2xl bg-[#F4F8F4] p-3">
                <p className="text-xs text-[#4F6256]">Cibi freschi e genuini</p>
                <p className="text-2xl font-semibold text-[#1E6B4B] font-mono tabular-nums mt-1">
                  {freshRatio}%
                </p>
              </div>
              <div className="rounded-2xl bg-[#FFFBF3] p-3">
                <p className="text-xs text-[#6B5A45]">Pasti segnati oggi</p>
                <p className="text-2xl font-semibold text-[#C4652D] font-mono tabular-nums mt-1">
                  {todayMealsCount}
                </p>
              </div>
            </div>

            {capabilities.showGlycemia ? (
              <div className="pt-3 border-t border-[#EFE8DC] flex items-center justify-between text-xs">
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
                  <span className="text-[#66736A]">Nessuna misura</span>
                )}
              </div>
            ) : (
              <div className="pt-3 border-t border-[#EFE8DC] flex items-center justify-between text-xs">
                <span className="text-[#56645B]">Fibre oggi (obiettivo 25g)</span>
                <button
                  type="button"
                  onClick={() => onNavigate('diario')}
                  className="font-mono tabular-nums font-semibold text-[#1E6B4B] hover:underline"
                >
                  {todayFiber} g
                </button>
              </div>
            )}

            {capabilities.showBloodPressure && (
              <div className="pt-3 border-t border-[#EFE8DC] flex items-center justify-between text-xs">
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
                    className="text-[#1E6B4B] font-semibold hover:underline"
                  >
                    Registra misura
                  </button>
                )}
              </div>
            )}

            {energyEstimate && (
              <div className="pt-3 border-t border-[#EFE8DC] flex items-center justify-between text-xs">
                <span className="text-[#56645B]">Energia stimata oggi</span>
                <button
                  type="button"
                  onClick={() => onNavigate('diario')}
                  className="font-mono tabular-nums font-semibold text-[#C4652D] hover:underline"
                >
                  ~{todayKcal} / {energyEstimate.targetKcalMin}–{energyEstimate.targetKcalMax} kcal
                </button>
              </div>
            )}

            {/* Daily Hydration Counter (+1 bicchiere, target 8 bicchieri ~ 1,6 L) */}
            <div className="pt-3 border-t border-[#EFE8DC] space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-[#1F2922]">
                  <Droplets className="w-4 h-4 text-[#1E6B4B] shrink-0" />
                  <span>Acqua oggi</span>
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#1E6B4B]">
                  {waterGlassesToday} / 8 bicchieri (~{(waterGlassesToday * 0.2).toFixed(1)} L)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#EFE8DC] overflow-hidden">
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
                  className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] text-[#1F2922] hover:bg-[#F2EBE0] disabled:opacity-40 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onIncrementWater}
                  className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#1E6B4B]/30 bg-[#F2F8F4] text-xs font-semibold text-[#1E6B4B] hover:bg-[#E5F2EA] transition-colors"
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
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDD3C3] bg-[#FFFBF3] px-3.5 py-2 text-xs font-semibold text-[#1F2922] hover:bg-[#F5EFE5] transition-colors"
                >
                  <FileText className="w-4 h-4 text-[#1E6B4B]" />
                  <span>Riepilogo per il medico (Stampa / PDF)</span>
                </button>
              </div>
            )}
          </div>

          <div className="bg-white rounded-3xl border border-[#E8DFD1] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#C4652D]" />
                <h2 className="text-base font-semibold text-[#1F2922]">Le tue attenzioni</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('profilo')}
                className="text-xs font-semibold text-[#1E6B4B] hover:underline whitespace-nowrap"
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
          </div>
        </aside>
      </div>
    </div>
  );
};
