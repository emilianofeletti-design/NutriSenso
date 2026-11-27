import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Camera,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Plus,
  ScanBarcode,
  Search,
  StopCircle,
  WifiOff,
} from 'lucide-react';
import {
  ALLERGEN_CATALOG,
  evaluateProductAlerts,
  OFFLINE_CREA_FOODS,
  QUICK_ITALIAN_BARCODES,
} from '../data/italianFoods';
import { lookupBarcodeOpenFoodFacts, searchOpenFoodFacts } from '../services/api';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type {
  CreaFoodItem,
  MealEntry,
  OpenFoodFactsProduct,
  ScannedProductRecord,
  UserProfile,
} from '../types/nutrition';

interface ScannerAndFoodsProps {
  profile: UserProfile;
  scannedHistory: ScannedProductRecord[];
  onRecordScan: (
    product: OpenFoodFactsProduct,
    alertsFound: string[],
  ) => Promise<ScannedProductRecord>;
  onSendProductToChat: (product: OpenFoodFactsProduct) => void;
  onLogProductAsMeal: (meal: Omit<MealEntry, 'id' | 'userId'>) => Promise<MealEntry>;
}

const CREA_CATEGORIES = [
  'Tutte',
  'Cereali integrali e Pasta',
  'Legumi',
  'Verdure e Ortaggi',
  'Frutta fresca',
  'Pesce e Proteine',
  'Latte e Derivati',
  'Olio e Frutta secca',
] as const;

export const ScannerAndFoods: React.FC<ScannerAndFoodsProps> = ({
  profile,
  scannedHistory,
  onRecordScan,
  onSendProductToChat,
  onLogProductAsMeal,
}) => {
  const isOnline = useOnlineStatus();
  const [subTab, setSubTab] = useState<'scanner' | 'crea'>('scanner');

  // Scanner & Open Food Facts state
  const [barcodeInput, setBarcodeInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<OpenFoodFactsProduct[]>([]);
  const [activeProduct, setActiveProduct] = useState<OpenFoodFactsProduct | null>(null);
  const [portionGrams, setPortionGrams] = useState(100);
  const [isLoadingProduct, setIsLoadingProduct] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [loggedToast, setLoggedToast] = useState<string | null>(null);

  // Offline CREA tables state
  const [creaSearch, setCreaSearch] = useState('');
  const [creaCategory, setCreaCategory] = useState<(typeof CREA_CATEGORIES)[number]>('Tutte');

  const scannerInstanceRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);

  const stopCamera = async () => {
    if (scannerInstanceRef.current) {
      try {
        await scannerInstanceRef.current.stop();
        scannerInstanceRef.current.clear();
      } catch {
        // Ignore cleanup errors
      }
      scannerInstanceRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const fetchBarcode = async (code: string) => {
    setScannerError(null);
    setIsLoadingProduct(true);
    setLoggedToast(null);
    try {
      const product = await lookupBarcodeOpenFoodFacts(code);
      setActiveProduct(product);
      setPortionGrams(100);
      const alerts = evaluateProductAlerts(product, profile.allergens, profile.conditions);
      await onRecordScan(product, [...alerts.critical, ...alerts.cautions]);
    } catch (err) {
      setScannerError(err instanceof Error ? err.message : 'Codice non trovato.');
    } finally {
      setIsLoadingProduct(false);
    }
  };

  const startCameraScanner = async () => {
    setScannerError(null);
    setCameraActive(true);
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
      // Wait one animation frame for DOM node mount
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const qr = new Html5Qrcode('nutrisenso-barcode-reader', {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
        ],
        verbose: false,
      });
      scannerInstanceRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 140 } },
        (decodedText) => {
          setBarcodeInput(decodedText);
          void stopCamera();
          void fetchBarcode(decodedText);
        },
        () => {
          // Ignore frame-by-frame scan misses
        },
      );
    } catch (err) {
      setCameraActive(false);
      setScannerError(
        err instanceof Error
          ? `Fotocamera non disponibile (${err.message}). Puoi inserire il codice EAN manualmente o cercare per nome.`
          : 'Impossibile avviare la fotocamera. Inserisci il codice a barre manualmente.',
      );
    }
  };

  const handleOffSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setScannerError(null);
    setIsSearching(true);
    try {
      const items = await searchOpenFoodFacts(searchQuery);
      setSearchResults(items);
      if (items.length === 0) {
        setScannerError('Nessun prodotto trovato su Open Food Facts Italia per questa ricerca.');
      }
    } catch (err) {
      setScannerError(err instanceof Error ? err.message : 'Errore durante la ricerca.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleLogActiveProduct = async () => {
    if (!activeProduct) return;
    const factor = portionGrams / 100;
    const alerts = evaluateProductAlerts(activeProduct, profile.allergens, profile.conditions);
    const carbs = Math.round(activeProduct.carbsPer100g * factor * 10) / 10;
    const fiber = Math.round(activeProduct.fiberPer100g * factor * 10) / 10;
    const sugars = Math.round(activeProduct.sugarsPer100g * factor * 10) / 10;

    await onLogProductAsMeal({
      title: `${activeProduct.name}${activeProduct.brand ? ` (${activeProduct.brand})` : ''} — ${portionGrams}g`,
      mealType: 'spuntino',
      notes: `Scansionato via Open Food Facts (EAN ${activeProduct.barcode}).`,
      imageDataUrl: '',
      qualityTier:
        activeProduct.novaGroup <= 2
          ? 'ottimo'
          : activeProduct.novaGroup === 3
            ? 'equilibrato'
            : 'occasionale',
      novaGroup: activeProduct.novaGroup || 3,
      creaGroups: ['cereali_integrali'],
      carbsGrams: carbs,
      fiberGrams: fiber,
      sugarsGrams: sugars,
      glycemicImpact: sugars >= 12 ? 'alto' : carbs >= 30 && fiber < 3 ? 'moderato' : 'basso',
      satietyLevel: 3,
      mindfulContext: 'fame_fisica',
      allergenWarnings: alerts.critical,
      aiInsight:
        activeProduct.novaGroup === 4
          ? 'Prodotto ultra-processato (NOVA 4): ideale abbinarlo a una fonte di fibre fresche o consumarlo occasionalmente.'
          : 'Registrato da etichetta Open Food Facts con conteggio carboidrati verificato.',
      eatenAt: new Date().toISOString(),
    });
    setLoggedToast('Prodotto salvato nel tuo diario visivo.');
  };

  const activeAlerts = activeProduct
    ? evaluateProductAlerts(activeProduct, profile.allergens, profile.conditions)
    : null;

  const filteredCreaFoods = OFFLINE_CREA_FOODS.filter((item) => {
    const matchCategory = creaCategory === 'Tutte' || item.category === creaCategory;
    const q = creaSearch.trim().toLowerCase();
    const matchQuery =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.mindfulTip.toLowerCase().includes(q);
    return matchCategory && matchQuery;
  });

  const hasUserAllergenInCrea = (food: CreaFoodItem): string[] => {
    const active = new Set(profile.allergens);
    if (profile.conditions.includes('celiachia')) active.add('glutine');
    return food.allergens
      .filter((a) => active.has(a))
      .map((a) => ALLERGEN_CATALOG.find((item) => item.id === a)?.label || a);
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#14241B] tracking-tight">
            Scanner & Tabelle Alimenti
          </h1>
          <p className="text-sm text-[#596B60] mt-1">
            API ufficiali Open Food Facts Italia (ODbL 1.0) per i prodotti confezionati e tabelle di
            riferimento open data con porzioni secondo Linee Guida CREA disponibili offline.
          </p>
        </div>

        <div className="inline-flex p-1 bg-[#ECEFE9] rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => {
              setSubTab('scanner');
            }}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
              subTab === 'scanner'
                ? 'bg-white text-[#14241B] shadow-xs'
                : 'text-[#526358] hover:text-[#14241B]'
            }`}
          >
            <ScanBarcode className="w-4 h-4" />
            <span>Scanner EAN</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void stopCamera();
              setSubTab('crea');
            }}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
              subTab === 'crea'
                ? 'bg-white text-[#14241B] shadow-xs'
                : 'text-[#526358] hover:text-[#14241B]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Tabelle CREA Offline</span>
          </button>
        </div>
      </div>

      {subTab === 'scanner' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Camera Scanner + Manual EAN + Open Food Facts Search */}
          <div className="lg:col-span-5 space-y-5">
            {/* Live Camera Barcode Scanner */}
            <div className="bg-white rounded-3xl border border-[#E4E9E3] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#14241B]">Scansione codice a barre</h2>
                {cameraActive && (
                  <button
                    type="button"
                    onClick={() => void stopCamera()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B91C1C] hover:underline"
                  >
                    <StopCircle className="w-4 h-4" />
                    <span>Ferma</span>
                  </button>
                )}
              </div>

              {cameraActive ? (
                <div className="rounded-2xl overflow-hidden bg-black aspect-[4/3] relative">
                  <div id="nutrisenso-barcode-reader" className="w-full h-full" />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCameraScanner()}
                  className="w-full min-h-[120px] rounded-2xl border border-dashed border-[#1E6B4B]/40 bg-[#F4F8F5] hover:bg-[#EAF3ED] transition-colors flex flex-col items-center justify-center gap-2 p-5 text-center"
                >
                  <Camera className="w-7 h-7 text-[#1E6B4B]" />
                  <span className="text-sm font-semibold text-[#14241B]">
                    Avvia fotocamera scanner EAN-13
                  </span>
                  <span className="text-xs text-[#596B60]">
                    Inquadra il codice a barre su qualsiasi prodotto italiano
                  </span>
                </button>
              )}

              {/* Manual EAN Lookup */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void fetchBarcode(barcodeInput);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  inputMode="numeric"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="Oppure digita EAN (es. 8076809513753)"
                  className="flex-1 min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3.5 py-2 text-sm font-mono tabular-nums text-[#14241B] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={isLoadingProduct || barcodeInput.trim().length < 6}
                  className="min-h-[44px] px-4 rounded-xl bg-[#1E6B4B] text-white text-sm font-medium hover:bg-[#17553B] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  {isLoadingProduct ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Cerca EAN'}
                </button>
              </form>

              {/* Quick Italian Products Barcodes */}
              <div className="pt-2 border-t border-[#EDF1EC] space-y-2">
                <p className="text-xs text-[#596B60]">Test rapido prodotti italiani comuni</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {QUICK_ITALIAN_BARCODES.map((item) => (
                    <button
                      key={item.barcode}
                      type="button"
                      onClick={() => {
                        setBarcodeInput(item.barcode);
                        void fetchBarcode(item.barcode);
                      }}
                      className="text-left min-h-[44px] rounded-xl border border-[#E4E9E3] px-3 py-2 text-xs text-[#26382E] hover:border-[#1E6B4B]/50 hover:bg-[#F7FAF6] transition-colors"
                    >
                      <span className="font-medium block truncate">{item.label}</span>
                      <span className="font-mono text-[11px] text-[#6B7C71] tabular-nums">
                        {item.barcode}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Text Search on Open Food Facts Italia */}
            <div className="bg-white rounded-3xl border border-[#E4E9E3] p-5 space-y-3.5">
              <h2 className="text-base font-semibold text-[#14241B]">
                Cerca su Open Food Facts Italia
              </h2>
              <form onSubmit={(e) => void handleOffSearch(e)} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#7A8A80] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Es. pasta integrale, yogurt greco, ceci…"
                    className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] pl-10 pr-3.5 py-2 text-sm text-[#14241B] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSearching || searchQuery.trim().length < 2}
                  className="min-h-[44px] px-4 rounded-xl border border-[#D4DDD3] bg-white text-[#14241B] text-sm font-medium hover:bg-[#F2F5F1] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Cerca'}
                </button>
              </form>

              {!isOnline && (
                <p className="text-xs text-[#B45309] flex items-center gap-1.5">
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Offline: la ricerca consulta i prodotti già salvati in cache locale.</span>
                </p>
              )}

              {searchResults.length > 0 && (
                <div className="divide-y divide-[#EDF1EC] max-h-64 overflow-y-auto">
                  {searchResults.map((p) => (
                    <button
                      key={`${p.barcode}-${p.name}`}
                      type="button"
                      onClick={() => {
                        setActiveProduct(p);
                        setPortionGrams(100);
                        const alerts = evaluateProductAlerts(
                          p,
                          profile.allergens,
                          profile.conditions,
                        );
                        void onRecordScan(p, [...alerts.critical, ...alerts.cautions]);
                      }}
                      className="w-full text-left py-2.5 px-1 hover:bg-[#F7FAF6] flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#14241B] truncate">{p.name}</p>
                        <p className="text-xs text-[#596B60] truncate">
                          {p.brand || 'Marca n.d.'} · NOVA {p.novaGroup || 'n.d.'}
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-[#14241B] shrink-0">
                        CHO {p.carbsPer100g}g
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Detailed Product Inspection + Allergen Alerts + Portion Carb Calculator */}
          <div className="lg:col-span-7 space-y-5">
            {scannerError && (
              <div className="rounded-2xl border border-red-200 bg-red-50/80 p-4 text-sm text-[#991B1B] flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{scannerError}</span>
              </div>
            )}

            {activeProduct ? (
              <div className="bg-white rounded-3xl border border-[#E4E9E3] p-5 sm:p-6 space-y-5">
                {/* Product Header */}
                <div className="flex items-start gap-4">
                  {activeProduct.imageUrl ? (
                    <img
                      src={activeProduct.imageUrl}
                      alt={activeProduct.name}
                      referrerPolicy="no-referrer"
                      className="w-20 h-20 rounded-2xl object-contain bg-[#F6F8F5] border border-[#EDF1EC] p-1.5 shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-2xl bg-[#F4F7F3] border border-[#E6ECE5] flex items-center justify-center shrink-0">
                      <ScanBarcode className="w-7 h-7 text-[#1E6B4B]/60" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#596B60] font-mono tabular-nums">
                      EAN {activeProduct.barcode} · {activeProduct.source}
                    </p>
                    <h2 className="text-xl font-semibold text-[#14241B] mt-0.5 leading-snug">
                      {activeProduct.name}
                    </h2>
                    <p className="text-xs text-[#596B60] mt-1">
                      {activeProduct.brand || 'Produttore non indicato'}
                      {activeProduct.quantity ? ` · ${activeProduct.quantity}` : ''}
                      {activeProduct.novaGroup ? ` · NOVA ${activeProduct.novaGroup}` : ''}
                      {activeProduct.nutriScore ? ` · Nutri-Score ${activeProduct.nutriScore}` : ''}
                    </p>
                  </div>
                </div>

                {/* Personalized Allergen & Clinical Alert System */}
                {activeAlerts && activeAlerts.critical.length > 0 && (
                  <div className="rounded-2xl border border-red-200 bg-red-50/80 p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#991B1B]">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Alert Sicurezza per il tuo profilo</span>
                    </div>
                    <ul className="text-xs text-[#991B1B] space-y-1 pl-6 list-disc">
                      {activeAlerts.critical.map((alert) => (
                        <li key={alert}>{alert}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeAlerts && activeAlerts.cautions.length > 0 && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/75 p-4 space-y-1">
                    <p className="text-xs font-semibold text-[#92400E]">
                      Note di qualità e attenzione
                    </p>
                    <ul className="text-xs text-[#92400E] space-y-1 pl-5 list-disc">
                      {activeAlerts.cautions.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeAlerts &&
                  activeAlerts.critical.length === 0 &&
                  activeAlerts.cautions.length === 0 && (
                    <div className="rounded-2xl border border-[#CDE2D5] bg-[#F2F8F4] p-3.5 flex items-center gap-2.5 text-xs text-[#1E6B4B] font-medium">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        Compatibile con gli allergeni e le patologie impostate nel tuo profilo.
                      </span>
                    </div>
                  )}

                {/* Accurate Carb Counter & Portion Calculator */}
                <div className="rounded-2xl bg-[#F8FAF7] border border-[#E6ECE5] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="portion-grams"
                      className="text-xs font-semibold text-[#14241B]"
                    >
                      Calcolatore accurato carboidrati per porzione
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="portion-grams"
                        type="number"
                        min={5}
                        max={500}
                        step={5}
                        value={portionGrams}
                        onChange={(e) =>
                          setPortionGrams(Math.max(1, Math.min(500, Number(e.target.value) || 100)))
                        }
                        className="w-20 min-h-[38px] rounded-lg border border-[#D4DDD3] bg-white px-2.5 py-1 text-sm font-mono tabular-nums text-right text-[#14241B]"
                      />
                      <span className="text-xs text-[#596B60]">g</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1 text-xs">
                    <div>
                      <span className="text-[#596B60] block">Carboidrati</span>
                      <span className="text-base font-mono tabular-nums font-semibold text-[#14241B]">
                        {((activeProduct.carbsPer100g * portionGrams) / 100).toFixed(1)} g
                      </span>
                    </div>
                    <div>
                      <span className="text-[#596B60] block">di cui Zuccheri</span>
                      <span className="text-base font-mono tabular-nums font-semibold text-[#14241B]">
                        {((activeProduct.sugarsPer100g * portionGrams) / 100).toFixed(1)} g
                      </span>
                    </div>
                    <div>
                      <span className="text-[#596B60] block">Fibre</span>
                      <span className="text-base font-mono tabular-nums font-semibold text-[#1E6B4B]">
                        {((activeProduct.fiberPer100g * portionGrams) / 100).toFixed(1)} g
                      </span>
                    </div>
                    <div>
                      <span className="text-[#596B60] block">Proteine</span>
                      <span className="text-base font-mono tabular-nums font-semibold text-[#14241B]">
                        {((activeProduct.proteinPer100g * portionGrams) / 100).toFixed(1)} g
                      </span>
                    </div>
                    <div>
                      <span className="text-[#596B60] block">Sale</span>
                      <span className="text-base font-mono tabular-nums font-semibold text-[#14241B]">
                        {((activeProduct.saltPer100g * portionGrams) / 100).toFixed(2)} g
                      </span>
                    </div>
                  </div>
                </div>

                {/* Ingredients */}
                {activeProduct.ingredientsText && (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#14241B]">Lista ingredienti</p>
                    <p className="text-xs text-[#4A5B50] leading-relaxed">
                      {activeProduct.ingredientsText}
                    </p>
                  </div>
                )}

                {loggedToast && (
                  <p className="text-xs font-medium text-[#1E6B4B]">{loggedToast}</p>
                )}

                {/* Actions */}
                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => onSendProductToChat(activeProduct)}
                    className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] text-white text-sm font-semibold px-4 py-2.5 hover:bg-[#17553B] transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Chiedi consiglio in Chat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLogActiveProduct()}
                    className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4DDD3] bg-white text-[#14241B] text-sm font-semibold px-4 py-2.5 hover:bg-[#F2F5F1] transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Aggiungi al diario ({portionGrams}g)</span>
                  </button>
                </div>

                {/* Mandatory ODbL Attribution & Allergen Label Disclaimer */}
                <div className="pt-3 border-t border-[#EDF1EC] space-y-1.5 text-[11px] text-[#596B60] leading-relaxed">
                  <p>
                    <strong className="text-[#14241B]">
                      Sicurezza allergeni (Reg. UE 1169/2011):
                    </strong>{' '}
                    i dati collaborativi possono variare per cambio ricetta. In caso di allergie o
                    celiachia verifica sempre l&apos;etichetta fisica sulla confezione.
                  </p>
                  <p>
                    Contiene informazioni da{' '}
                    <a
                      href={`https://it.openfoodfacts.org/product/${encodeURIComponent(activeProduct.barcode)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1E6B4B] underline"
                    >
                      Open Food Facts Italia
                    </a>
                    , disponibili con licenza Open Database License (ODbL 1.0); immagini prodotto CC
                    BY-SA 3.0.
                  </p>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-3xl border border-[#E4E9E3] p-8 text-center space-y-2.5">
                <ScanBarcode className="w-9 h-9 mx-auto text-[#1E6B4B]/55" />
                <h2 className="text-lg font-semibold text-[#14241B]">
                  Inquadra un codice a barre o seleziona un prodotto
                </h2>
                <p className="text-sm text-[#596B60] max-w-md mx-auto leading-relaxed">
                  NutriSenso interroga le API ufficiali di Open Food Facts Italia, calcola i
                  carboidrati esatti per porzione e verifica in automatico allergeni, grado NOVA e
                  patologie.
                </p>
              </div>
            )}

            {/* Recent Scanned History */}
            {scannedHistory.length > 0 && (
              <div className="bg-white rounded-3xl border border-[#E4E9E3] p-5 space-y-3">
                <h3 className="text-sm font-semibold text-[#14241B]">Scansioni recenti</h3>
                <div className="divide-y divide-[#EDF1EC]">
                  {scannedHistory.slice(0, 6).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void fetchBarcode(item.barcode)}
                      className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAF7] px-1 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#14241B] truncate">{item.name}</p>
                        <p className="text-xs text-[#596B60] truncate">
                          {item.brand || 'Open Food Facts'} · NOVA {item.novaGroup || 'n.d.'}
                          {item.allergensFound.length > 0
                            ? ` · ${item.allergensFound.length} avvisi`
                            : ''}
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-[#14241B] shrink-0">
                        CHO {item.carbsPer100g}g/100g
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Offline Italian CREA / BDA Foundational Foods Table */
        <div className="space-y-5">
          <div className="bg-white rounded-3xl border border-[#E4E9E3] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#7A8A80] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={creaSearch}
                  onChange={(e) => setCreaSearch(e.target.value)}
                  placeholder="Cerca nelle tabelle CREA offline (es. farro, ceci, sgombro, noci)…"
                  className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] pl-10 pr-4 py-2 text-sm text-[#14241B] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                />
              </div>
              <p className="text-xs text-[#1E6B4B] font-medium whitespace-nowrap">
                {filteredCreaFoods.length} alimenti di base disponibili offline
              </p>
            </div>
            <p className="text-[11px] text-[#6B7C71]">
              Valori nutrizionali medi di riferimento open data (USDA FoodData Central CC0 / Open
              Food Facts ODbL) con porzioni e frequenze ispirate alle Linee Guida per una Sana
              Alimentazione (CREA / Ministero della Salute).
            </p>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {CREA_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCreaCategory(cat)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    creaCategory === cat
                      ? 'bg-[#1E6B4B] text-white'
                      : 'bg-[#F2F5F1] text-[#384A3F] hover:bg-[#E6ECE5]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCreaFoods.map((food) => {
              const matchedAllergens = hasUserAllergenInCrea(food);
              const carbsPerPortion = ((food.carbsPer100g * food.creaPortionGrams) / 100).toFixed(1);
              const fiberPerPortion = ((food.fiberPer100g * food.creaPortionGrams) / 100).toFixed(1);

              return (
                <article
                  key={food.id}
                  className="bg-white rounded-2xl border border-[#E4E9E3] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#596B60]">
                        {food.category} · NOVA {food.novaGroup} · IG {food.glycemicIndex}
                      </p>
                      <h3 className="text-base font-semibold text-[#14241B] mt-0.5">{food.name}</h3>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#1E6B4B] font-semibold whitespace-nowrap">
                      Porzione {food.creaPortionLabel}
                    </span>
                  </div>

                  {matchedAllergens.length > 0 && (
                    <div className="rounded-xl border border-red-200 bg-red-50/80 px-3 py-2 text-xs text-[#991B1B] flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Allergene del tuo profilo: {matchedAllergens.join(', ')}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[#EDF1EC] text-xs">
                    <div>
                      <span className="text-[#6B7C71] block">CHO / 100g</span>
                      <span className="font-mono tabular-nums font-semibold text-[#14241B]">
                        {food.carbsPer100g} g
                      </span>
                    </div>
                    <div>
                      <span className="text-[#6B7C71] block">CHO / porz.</span>
                      <span className="font-mono tabular-nums font-semibold text-[#14241B]">
                        {carbsPerPortion} g
                      </span>
                    </div>
                    <div>
                      <span className="text-[#6B7C71] block">Fibre / porz.</span>
                      <span className="font-mono tabular-nums font-semibold text-[#1E6B4B]">
                        {fiberPerPortion} g
                      </span>
                    </div>
                    <div>
                      <span className="text-[#6B7C71] block">Prot. / 100g</span>
                      <span className="font-mono tabular-nums font-semibold text-[#14241B]">
                        {food.proteinPer100g} g
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-[#4A5B50] leading-relaxed">{food.mindfulTip}</p>
                  <p className="text-[11px] text-[#6B7C71]">
                    Frequenza CREA: {food.frequencyCrea}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
