import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  ScanBarcode,
  ShieldAlert,
  X,
} from 'lucide-react';
import { ALLERGEN_CATALOG, HEALTH_CONDITIONS } from '../data/italianFoods';
import { generateDeterministicGuidance } from '../services/deterministicEngine';
import { getProfileCapabilities } from '../services/profileCapabilities';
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
  pendingProduct: OpenFoodFactsProduct | null;
  pendingQuickQuestion: string | null;
  onClearPendingProduct: () => void;
  onClearPendingQuickQuestion: () => void;
  onAddMessage: (msg: Omit<ChatMessage, 'id' | 'userId' | 'createdAtIso'>) => Promise<ChatMessage>;
  onNavigate: (tab: NavTab) => void;
}

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  profile,
  energyProfile,
  mealNutritionMap,
  messages,
  meals,
  glucoseReadings,
  bloodPressureReadings,
  pendingProduct,
  pendingQuickQuestion,
  onClearPendingProduct,
  onClearPendingQuickQuestion,
  onAddMessage,
  onNavigate,
}) => {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showMobilePrompts, setShowMobilePrompts] = useState(false);

  const feedRef = useRef<HTMLDivElement>(null);
  const msgRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevCountRef = useRef<number>(messages.length);
  const hasPositionedInitialRef = useRef<boolean>(false);

  // Scroll ONLY the internal chat feed (never the browser window) so the latest question
  // and the start of its answer appear cleanly at the top of the reading area.
  const scrollFeedToLatestExchange = useCallback(
    (behavior: ScrollBehavior) => {
      const feed = feedRef.current;
      if (!feed || messages.length === 0) return;

      const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
      if (lastUserMsg) {
        const el = msgRefs.current.get(lastUserMsg.id);
        if (el) {
          feed.scrollTo({
            top: Math.max(0, el.offsetTop - 16),
            behavior,
          });
          return;
        }
      }
      feed.scrollTo({ top: 0, behavior });
    },
    [messages],
  );

  useEffect(() => {
    if (!hasPositionedInitialRef.current) {
      hasPositionedInitialRef.current = true;
      prevCountRef.current = messages.length;
      if (messages.length > 1) {
        requestAnimationFrame(() => scrollFeedToLatestExchange('auto'));
      }
      return;
    }

    if (messages.length > prevCountRef.current) {
      prevCountRef.current = messages.length;
      requestAnimationFrame(() => scrollFeedToLatestExchange('smooth'));
    } else {
      prevCountRef.current = messages.length;
    }
  }, [messages.length, scrollFeedToLatestExchange]);

  useEffect(() => {
    if (pendingProduct) {
      setInput(
        `Valuta ${pendingProduct.name}${
          pendingProduct.brand ? ` (${pendingProduct.brand})` : ''
        } per il mio profilo.`,
      );
    }
  }, [pendingProduct]);

  const handleSend = useCallback(
    async (customText?: string) => {
      const text = (customText ?? input).trim();
      if (!text || isSending) return;

      setErrorMsg(null);
      setIsSending(true);
      setShowMobilePrompts(false);
      const productToSend = customText ? null : pendingProduct;
      if (!customText) {
        setInput('');
        if (productToSend) onClearPendingProduct();
      }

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
          chatHistory: messages,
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
    },
    [
      bloodPressureReadings,
      energyProfile,
      glucoseReadings,
      input,
      isSending,
      mealNutritionMap,
      meals,
      onAddMessage,
      onClearPendingProduct,
      pendingProduct,
      profile,
    ],
  );

  // Trigger a quick question passed from the Oggi (Home) dashboard
  useEffect(() => {
    if (pendingQuickQuestion && !isSending) {
      const q = pendingQuickQuestion;
      onClearPendingQuickQuestion();
      void handleSend(q);
    }
  }, [pendingQuickQuestion, isSending, onClearPendingQuickQuestion, handleSend]);

  const capabilities = getProfileCapabilities(profile, energyProfile.enabled);

  const quickPrompts: string[] = [
    'Come sto andando oggi?',
    'Cosa mangio stasera per restare nei miei obiettivi?',
  ];
  if (capabilities.showGlycemia) {
    quickPrompts.push('Glicemia bassa: cosa faccio subito?');
    quickPrompts.push('Posso mangiare pasta o patate?');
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
    'Quanta acqua dovrei bere al giorno?',
    'Quante kcal dovrei assumere per il peso?',
  ]) {
    if (quickPrompts.length >= 6) break;
    if (!quickPrompts.includes(fallback)) quickPrompts.push(fallback);
  }

  const activeConditionLabels = profile.conditions
    .map((id) => HEALTH_CONDITIONS.find((c) => c.id === id)?.label || id)
    .slice(0, 3);
  const activeAllergenLabels = profile.allergens
    .map((id) => ALLERGEN_CATALOG.find((a) => a.id === id)?.label || id)
    .slice(0, 4);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Dedicated Self-Contained Chat Viewport (Zero Window Scroll Jump) */}
      <section className="lg:col-span-8 flex flex-col bg-white rounded-3xl border border-[#E8DFD1] h-[calc(100dvh-13.5rem)] sm:h-[calc(100dvh-12.5rem)] lg:h-[calc(100dvh-7.5rem)] min-h-[430px] overflow-hidden">
        {/* Chat Header */}
        <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-[#EFE8DC] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-semibold text-[#1F2922] tracking-tight truncate">
              Guida Alimentare CREA
            </h1>
            <p className="text-xs text-[#56645B] mt-0.5 truncate">
              Risposte locali offline · Adattate al tuo profilo
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowMobilePrompts((prev) => !prev)}
              aria-expanded={showMobilePrompts}
              className="lg:hidden min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[#DDD3C3] bg-[#FFFBF3] px-3 py-2 text-xs font-semibold text-[#1F2922] hover:bg-[#F5EFE5] transition-colors whitespace-nowrap"
            >
              <HelpCircle className="w-4 h-4 text-[#1E6B4B]" />
              <span>Domande</span>
              {showMobilePrompts ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#1F2922] hover:bg-[#F2EBE0] transition-colors whitespace-nowrap"
            >
              <ScanBarcode className="w-4 h-4 text-[#C4652D]" />
              <span className="hidden sm:inline">Leggi etichetta</span>
              <span className="sm:hidden">Etichetta</span>
            </button>
          </div>
        </div>

        {/* Collapsible Mobile Quick Prompts Panel */}
        {showMobilePrompts && (
          <div className="lg:hidden shrink-0 px-4 py-3 border-b border-[#EFE8DC] bg-[#FFFBF3] space-y-2 max-h-[42%] overflow-y-auto">
            <p className="text-xs font-semibold text-[#6B5A45]">
              Tocca una domanda frequente
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {quickPrompts.map((prompt) => {
                const isSafety = prompt.toLowerCase().includes('glicemia bassa');
                return (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void handleSend(prompt)}
                    className={`text-left min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      isSafety
                        ? 'border-[#F2D3B8] bg-[#FFF8F0] text-[#8A4216] hover:bg-[#FCEFD9]'
                        : 'border-[#E8DFD1] bg-white text-[#1F2922] hover:border-[#1E6B4B]/45'
                    }`}
                  >
                    {prompt}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Internally Scrollable Messages Feed */}
        <div
          ref={feedRef}
          className="relative flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 space-y-5"
        >
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                ref={(el) => {
                  if (el) {
                    msgRefs.current.set(msg.id, el);
                  } else {
                    msgRefs.current.delete(msg.id);
                  }
                }}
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
        </div>

        {/* Pending Product Attachment or Error */}
        {(pendingProduct || errorMsg) && (
          <div className="shrink-0 px-4 sm:px-6 pt-2 pb-1 space-y-2 border-t border-[#EFE8DC] bg-[#FFFDF9]">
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

        {/* Fixed Bottom Composer Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="shrink-0 p-3 sm:p-4 border-t border-[#EFE8DC] bg-[#FFFDF9] flex items-end gap-2"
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
            className="flex-1 min-h-[48px] max-h-28 resize-none rounded-xl border border-[#DDD3C3] bg-white px-3.5 py-3 text-[15px] text-[#1F2922] placeholder:text-[#7B847D] focus:outline-none focus:border-[#1E6B4B] transition-colors"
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

      {/* Desktop Companion Rail: Always-Visible Quick Prompts & Active Profile Context */}
      <aside className="hidden lg:flex lg:col-span-4 flex-col gap-5">
        <div className="bg-white rounded-3xl border border-[#E8DFD1] p-5 space-y-3.5">
          <div>
            <h2 className="text-base font-semibold text-[#1F2922]">Domande frequenti</h2>
            <p className="text-xs text-[#56645B] mt-0.5">
              Tocca una voce: la risposta si apre subito qui accanto senza spostare la pagina.
            </p>
          </div>
          <div className="space-y-2">
            {quickPrompts.map((prompt) => {
              const isSafety = prompt.toLowerCase().includes('glicemia bassa');
              return (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void handleSend(prompt)}
                  className={`w-full text-left min-h-[46px] rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isSafety
                      ? 'border-[#F2D3B8] bg-[#FFF8F0] text-[#8A4216] hover:bg-[#FCEFD9]'
                      : 'border-[#E8DFD1] bg-[#FAF7F2]/60 text-[#1F2922] hover:border-[#1E6B4B]/45 hover:bg-[#F5F9F5]'
                  }`}
                >
                  {prompt}
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-[#E8DFD1] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#C4652D]" />
              <h2 className="text-sm font-semibold text-[#1F2922]">Profilo usato dalla Guida</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('profilo')}
              className="text-xs font-semibold text-[#1E6B4B] hover:underline whitespace-nowrap"
            >
              Modifica
            </button>
          </div>
          <div className="space-y-2 text-xs text-[#56645B]">
            <p>
              <strong className="text-[#1F2922]">Salute:</strong>{' '}
              {activeConditionLabels.length > 0
                ? activeConditionLabels.join(' · ')
                : 'Benessere generale'}
            </p>
            <p>
              <strong className="text-[#1F2922]">Allergeni:</strong>{' '}
              {activeAllergenLabels.length > 0
                ? activeAllergenLabels.join(' · ')
                : 'Nessuno impostato'}
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
};
