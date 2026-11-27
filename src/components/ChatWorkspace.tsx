import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  ScanBarcode,
  ShieldAlert,
  X,
} from 'lucide-react';
import { ALLERGEN_CATALOG, HEALTH_CONDITIONS } from '../data/italianFoods';
import { generateDeterministicGuidance } from '../services/deterministicEngine';
import type {
  ChatMessage,
  GlucoseReading,
  MealEntry,
  NavTab,
  OpenFoodFactsProduct,
  UserProfile,
} from '../types/nutrition';

interface ChatWorkspaceProps {
  profile: UserProfile;
  messages: ChatMessage[];
  meals: MealEntry[];
  glucoseReadings: GlucoseReading[];
  pendingProduct: OpenFoodFactsProduct | null;
  onClearPendingProduct: () => void;
  onAddMessage: (msg: Omit<ChatMessage, 'id' | 'userId' | 'createdAtIso'>) => Promise<ChatMessage>;
  onNavigate: (tab: NavTab) => void;
}

const QUICK_PROMPTS = [
  'Riepilogo di oggi',
  'Come comporre il piatto unico CREA?',
  'Idee per una cena mediterranea sicura',
  'Come ridurre il picco glicemico dopo la pasta?',
  'Ho fame nervosa nel pomeriggio: cosa faccio?',
  'Scheda nutrizionale ceci e farro integrale',
];

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  profile,
  messages,
  meals,
  glucoseReadings,
  pendingProduct,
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
        } secondo le regole CREA e il mio profilo.`,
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
        productContext: productToSend,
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

  const latestGlucose = glucoseReadings[0];
  const todayMealsCount = meals.filter(
    (m) => new Date(m.eatenAt).toDateString() === new Date().toDateString(),
  ).length;
  const freshRatio =
    meals.length > 0
      ? Math.round((meals.filter((m) => m.novaGroup <= 2).length / meals.length) * 100)
      : 100;

  const activeConditionLabels = profile.conditions
    .map((id) => HEALTH_CONDITIONS.find((c) => c.id === id)?.label || id)
    .slice(0, 3);
  const activeAllergenLabels = profile.allergens
    .map((id) => ALLERGEN_CATALOG.find((a) => a.id === id)?.label || id)
    .slice(0, 4);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Deterministic Guidance Column */}
      <section className="lg:col-span-8 flex flex-col bg-white rounded-3xl border border-[#E4E9E3] min-h-[calc(100dvh-11.5rem)] lg:min-h-[calc(100dvh-8.5rem)] overflow-hidden">
        {/* Editorial Context Header */}
        <div className="px-5 py-4 border-b border-[#EDF1EC] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-[#14241B] tracking-tight truncate">
              Guida Nutrizionale CREA
            </h1>
            <p className="text-xs text-[#596B60] mt-0.5 truncate">
              Regole deterministiche offline · Ministero della Salute · Qualità NOVA
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('scanner')}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#D4DDD3] px-3.5 py-2 text-xs font-medium text-[#14241B] hover:bg-[#F2F5F1] transition-colors whitespace-nowrap shrink-0"
          >
            <ScanBarcode className="w-4 h-4 text-[#1E6B4B]" />
            <span>Scansiona</span>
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
                  className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3.5 text-[15px] leading-relaxed whitespace-pre-line ${
                    isUser
                      ? 'bg-[#1E6B4B] text-white'
                      : 'bg-[#F4F7F3] text-[#14241B] border border-[#E6ECE5]'
                  }`}
                >
                  {msg.attachedProductBarcode && (
                    <div
                      className={`mb-2 text-xs font-mono tabular-nums ${
                        isUser ? 'text-white/80' : 'text-[#596B60]'
                      }`}
                    >
                      Prodotto EAN {msg.attachedProductBarcode}
                    </div>
                  )}
                  <p>{msg.content}</p>
                  {!isUser && msg.allergenAlert && (
                    <div className="mt-3 rounded-xl border border-red-200 bg-red-50/80 px-3 py-2 text-xs text-[#991B1B] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{msg.allergenAlert}</span>
                    </div>
                  )}
                </div>
                <span className="mt-1.5 px-1 text-[11px] text-[#6B7C71] tabular-nums">
                  {isUser ? 'Tu' : 'Guida CREA'} ·{' '}
                  {new Date(msg.createdAtIso).toLocaleTimeString('it-IT', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            );
          })}

          {/* Always-accessible quick deterministic queries */}
          <div className="pt-2 space-y-2">
            <p className="text-xs font-medium text-[#596B60]">Consultazione rapida (funziona anche offline)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void handleSend(prompt)}
                  className="text-left min-h-[44px] rounded-xl border border-[#E4E9E3] bg-white px-3.5 py-2.5 text-xs text-[#26382E] hover:border-[#1E6B4B]/40 hover:bg-[#F7FAF6] transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <div ref={scrollEndRef} />
        </div>

        {/* Pending Product Attachment or Error */}
        {(pendingProduct || errorMsg) && (
          <div className="px-4 sm:px-6 pb-2 space-y-2">
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/80 px-3.5 py-2.5 text-xs text-[#991B1B]">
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
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D4DDD3] bg-[#F4F7F3] px-3.5 py-2 text-xs text-[#14241B]">
                <span className="truncate">
                  Prodotto allegato: <strong>{pendingProduct.name}</strong> · CHO{' '}
                  <span className="font-mono tabular-nums">{pendingProduct.carbsPer100g}g</span>/100g
                </span>
                <button
                  type="button"
                  onClick={onClearPendingProduct}
                  aria-label="Rimuovi prodotto allegato"
                  className="p-1 text-[#596B60] hover:text-[#14241B]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Composer Bar (No photo button, works 100% deterministically offline) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-3 sm:p-4 border-t border-[#EDF1EC] bg-white flex items-end gap-2"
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
            placeholder="Cerca un alimento (es. farro, ceci) o chiedi una regola CREA…"
            className="flex-1 min-h-[44px] max-h-32 resize-none rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3.5 py-2.5 text-[15px] text-[#14241B] placeholder:text-[#7A8A80] focus:outline-none focus:border-[#1E6B4B] focus:bg-white transition-colors"
          />

          <button
            type="submit"
            disabled={isSending || !input.trim()}
            aria-label="Invia richiesta"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#1E6B4B] text-white hover:bg-[#17553B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
        </form>
      </section>

      {/* Contextual Mindful Summary Rail */}
      <aside className="lg:col-span-4 space-y-5">
        <div className="bg-white rounded-3xl border border-[#E4E9E3] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#14241B]">Bussola di oggi</h2>
            <button
              type="button"
              onClick={() => onNavigate('diario')}
              className="text-xs font-medium text-[#1E6B4B] hover:underline whitespace-nowrap"
            >
              Apri diario
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-1">
            <div>
              <p className="text-xs text-[#596B60]">Cibi freschi NOVA 1–2</p>
              <p className="text-2xl font-semibold text-[#14241B] font-mono tabular-nums mt-1">
                {freshRatio}%
              </p>
            </div>
            <div>
              <p className="text-xs text-[#596B60]">Pasti oggi</p>
              <p className="text-2xl font-semibold text-[#14241B] font-mono tabular-nums mt-1">
                {todayMealsCount}
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#EDF1EC] flex items-center justify-between text-xs">
            <span className="text-[#596B60]">Ultima glicemia</span>
            {latestGlucose ? (
              <button
                type="button"
                onClick={() => onNavigate('glicemia')}
                className="font-mono tabular-nums font-semibold text-[#14241B] hover:text-[#1E6B4B]"
              >
                {latestGlucose.valueMgDl} mg/dL · {latestGlucose.source}
              </button>
            ) : (
              <span className="text-[#6B7C71]">Nessun dato</span>
            )}
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-[#E4E9E3] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#1E6B4B]" />
              <h2 className="text-base font-semibold text-[#14241B]">Protezione attiva</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('profilo')}
              className="text-xs font-medium text-[#1E6B4B] hover:underline whitespace-nowrap"
            >
              Modifica
            </button>
          </div>

          <div className="space-y-2.5 text-sm">
            <div>
              <p className="text-xs text-[#596B60]">Patologie monitorate</p>
              <p className="text-[#14241B] mt-0.5">
                {activeConditionLabels.length > 0
                  ? activeConditionLabels.join(' · ')
                  : 'Nessuna patologia selezionata'}
              </p>
            </div>
            <div className="pt-2 border-t border-[#EDF1EC]">
              <p className="text-xs text-[#596B60]">Alert allergeni e intolleranze</p>
              <p className="text-[#14241B] mt-0.5">
                {activeAllergenLabels.length > 0
                  ? activeAllergenLabels.join(' · ')
                  : 'Nessun allergene impostato'}
              </p>
            </div>
            <div className="pt-2 border-t border-[#EDF1EC]">
              <p className="text-xs text-[#596B60]">Intervallo glicemico target</p>
              <p className="font-mono tabular-nums text-[#14241B] mt-0.5">
                {profile.glycemicTargetMin} – {profile.glycemicTargetMax} mg/dL
              </p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
