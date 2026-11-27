import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Camera,
  Loader2,
  ScanBarcode,
  ShieldAlert,
  X,
} from 'lucide-react';
import { ALLERGEN_CATALOG, HEALTH_CONDITIONS } from '../data/italianFoods';
import { compressImageFile, sendNutritionChat } from '../services/api';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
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
  'Idee per una cena mediterranea a basso indice glicemico',
  'Come comporre il piatto unico secondo le linee guida CREA?',
  'Ho fame nervosa nel pomeriggio: come gestirla con consapevolezza?',
  'Quali abbinamenti riducono il picco glicemico dopo la pasta?',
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
  const isOnline = useOnlineStatus();
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attachedPhoto, setAttachedPhoto] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  useEffect(() => {
    if (pendingProduct) {
      setInput(
        `Valuta questo prodotto per il mio profilo: ${pendingProduct.name}${
          pendingProduct.brand ? ` (${pendingProduct.brand})` : ''
        }. Come si inserisce secondo le linee guida CREA e il mio carico glicemico?`,
      );
    }
  }, [pendingProduct]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressImageFile(file);
      setAttachedPhoto(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore nel caricamento della foto.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSend = async (customText?: string) => {
    const text = (customText ?? input).trim();
    if ((!text && !attachedPhoto) || isSending) return;

    if (!isOnline) {
      setErrorMsg(
        'La chat con il coach richiede connessione. Puoi comunque consultare le tabelle CREA offline nella sezione Scanner & Alimenti.',
      );
      return;
    }

    setErrorMsg(null);
    setIsSending(true);
    const photoToSend = attachedPhoto;
    const productToSend = pendingProduct;
    setInput('');
    setAttachedPhoto(null);
    if (productToSend) onClearPendingProduct();

    try {
      await onAddMessage({
        role: 'user',
        content: text || 'Ho inviato una foto del mio pasto per un consiglio consapevole.',
        attachedProductBarcode: productToSend?.barcode || '',
        attachedMealTitle: photoToSend ? 'Foto pasto allegata' : '',
        allergenAlert: '',
      });

      const history = messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const reply = await sendNutritionChat({
        message: text || 'Analizza questa foto del mio pasto secondo le linee guida CREA.',
        history,
        profile,
        recentMeals: meals,
        recentGlucose: glucoseReadings,
        imageBase64: photoToSend?.base64,
        imageMimeType: photoToSend?.mimeType,
        productContext: productToSend,
      });

      const hasAlertMention =
        /allergen|attenzion|glutine|lattosio|picco glicemico|zuccheri elevati/i.test(reply);

      await onAddMessage({
        role: 'assistant',
        content: reply,
        attachedProductBarcode: productToSend?.barcode || '',
        attachedMealTitle: '',
        allergenAlert: hasAlertMention ? 'Verifica le note di sicurezza nel messaggio.' : '',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossibile inviare il messaggio.');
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
      {/* Main Conversational Column */}
      <section className="lg:col-span-8 flex flex-col bg-white rounded-3xl border border-[#E4E9E3] min-h-[calc(100dvh-11.5rem)] lg:min-h-[calc(100dvh-8.5rem)] overflow-hidden">
        {/* Subtle Editorial Context Header */}
        <div className="px-5 py-4 border-b border-[#EDF1EC] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-[#14241B] tracking-tight truncate">
              Dialogo Nutrizionale
            </h1>
            <p className="text-xs text-[#596B60] mt-0.5 truncate">
              Linee guida CREA · Ministero della Salute · Qualità NOVA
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
                  className={`max-w-[88%] sm:max-w-[80%] rounded-2xl px-4 py-3.5 text-[15px] leading-relaxed whitespace-pre-line ${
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
                  {msg.attachedMealTitle && (
                    <div
                      className={`mb-2 text-xs font-medium ${
                        isUser ? 'text-white/85' : 'text-[#1E6B4B]'
                      }`}
                    >
                      {msg.attachedMealTitle}
                    </div>
                  )}
                  <p>{msg.content}</p>
                </div>
                <span className="mt-1.5 px-1 text-[11px] text-[#6B7C71] tabular-nums">
                  {isUser ? 'Tu' : 'NutriSenso'} ·{' '}
                  {new Date(msg.createdAtIso).toLocaleTimeString('it-IT', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            );
          })}

          {isSending && (
            <div className="flex items-start">
              <div className="rounded-2xl bg-[#F4F7F3] border border-[#E6ECE5] px-4 py-3 flex items-center gap-2.5 text-sm text-[#4A5B50]">
                <Loader2 className="w-4 h-4 animate-spin text-[#1E6B4B]" />
                <span>Sto consultando le linee guida CREA per il tuo profilo…</span>
              </div>
            </div>
          )}

          {/* Contextual Starter Prompts when chat is fresh */}
          {messages.length <= 2 && !isSending && (
            <div className="pt-2 space-y-2">
              <p className="text-xs font-medium text-[#596B60]">Spunti rapidi</p>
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
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Pending Product or Photo Attachment Preview */}
        {(attachedPhoto || pendingProduct || errorMsg) && (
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

            {attachedPhoto && (
              <div className="flex items-center gap-3 rounded-xl border border-[#D4DDD3] bg-[#F4F7F3] p-2">
                <img
                  src={attachedPhoto.dataUrl}
                  alt="Anteprima foto piatto"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg object-cover"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-[#14241B] truncate">
                    Foto piatto pronta per l&apos;analisi
                  </p>
                  <p className="text-[11px] text-[#596B60]">
                    Valutazione qualità CREA, NOVA e carboidrati
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachedPhoto(null)}
                  aria-label="Rimuovi foto"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#596B60] hover:text-[#14241B]"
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
          className="p-3 sm:p-4 border-t border-[#EDF1EC] bg-white flex items-end gap-2"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handlePhotoSelect(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Allega foto del pasto"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#D4DDD3] text-[#33463A] hover:bg-[#F2F5F1] transition-colors shrink-0"
          >
            <Camera className="w-5 h-5" />
          </button>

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
            placeholder="Scrivi cosa hai mangiato o chiedi un consiglio…"
            className="flex-1 min-h-[44px] max-h-32 resize-none rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3.5 py-2.5 text-[15px] text-[#14241B] placeholder:text-[#7A8A80] focus:outline-none focus:border-[#1E6B4B] focus:bg-white transition-colors"
          />

          <button
            type="submit"
            disabled={isSending || (!input.trim() && !attachedPhoto)}
            aria-label="Invia messaggio"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#1E6B4B] text-white hover:bg-[#17553B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
        </form>
      </section>

      {/* Desktop Contextual Mindful Summary Rail (also stacks cleanly below on mobile) */}
      <aside className="lg:col-span-4 space-y-5">
        {/* Daily Quality Balance */}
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

        {/* Active Clinical & Allergen Guard */}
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
