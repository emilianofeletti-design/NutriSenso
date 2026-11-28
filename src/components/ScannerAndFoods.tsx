import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  MessageSquare,
  Plus,
  ScanBarcode,
  Search,
  ShieldAlert,
  StopCircle,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ALLERGEN_CATALOG,
  evaluateProductAlerts,
  OFFLINE_CREA_FOODS,
  QUICK_ITALIAN_BARCODES,
} from '../data/italianFoods';
import { lookupBarcodeOpenFoodFacts, searchOpenFoodFacts } from '../services/api';
import { creaFoodToInspectableProduct, searchItalianFoods } from '../services/foodSearch';
import {
  computePortionMacros,
  getDefaultMealTypeByHour,
  MEAL_TYPE_OPTIONS,
} from '../services/nutriUtils';
import { getProfileCapabilities } from '../services/profileCapabilities';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { UndoToastBanner } from './UndoToastBanner';
import type {
  CreaFoodItem,
  MealEntry,
  MealNutritionExtra,
  MealType,
  OpenFoodFactsProduct,
  ScannedProductRecord,
  UserProfile,
} from '../types/nutrition';

interface ScannerAndFoodsProps {
  profile: UserProfile;
  customFoods?: CreaFoodItem[];
  scannedHistory: ScannedProductRecord[];
  onRecordScan: (
    product: OpenFoodFactsProduct,
    alertsFound: string[],
  ) => Promise<ScannedProductRecord>;
  onSendProductToChat: (product: OpenFoodFactsProduct) => void;
  onLogProductAsMeal: (
    meal: Omit<MealEntry, 'id' | 'userId'>,
    extra?: MealNutritionExtra,
  ) => Promise<MealEntry>;
  onDeleteMeal?: (mealId: string) => Promise<void>;
}

const CREA_CATEGORIES = [
  'Tutte',
  'Verdure e Ortaggi',
  'Frutta fresca',
  'Cereali integrali e Pasta',
  'Legumi',
  'Pesce e Proteine',
  'Latte e Derivati',
  'Olio e Frutta secca',
  'Dolci, Condimenti e Bevande',
] as const;

type TrafficLightLevel = 'verde' | 'ambra' | 'rosso';

interface TrafficLightVerdict {
  level: TrafficLightLevel;
  label: string;
  headline: string;
  summary: string;
  containerClass: string;
  titleClass: string;
}

function computeProductTrafficLight(
  product: OpenFoodFactsProduct,
  alerts: { critical: string[]; cautions: string[] },
  profile: UserProfile,
): TrafficLightVerdict {
  const hasDiabetes =
    profile.conditions.includes('diabete_t1') ||
    profile.conditions.includes('diabete_t2') ||
    profile.conditions.includes('diabete_gestazionale') ||
    profile.conditions.includes('insulino_resistenza');
  const hasBp =
    profile.conditions.includes('ipertensione') ||
    profile.goals.includes('controllo_pressione');

  if (alerts.critical.length > 0) {
    return {
      level: 'rosso',
      label: 'SEMAFORO ROSSO · ATTENZIONE',
      headline: 'Non adatto al tuo profilo (allergene o avviso critico)',
      summary: alerts.critical[0],
      containerClass: 'border-[#F2C6C2] bg-[#FFF5F4] text-[#7F1D1D]',
      titleClass: 'text-[#991B1B]',
    };
  }

  if (hasDiabetes && product.sugarsPer100g >= 22.5) {
    return {
      level: 'rosso',
      label: 'SEMAFORO ROSSO · ZUCCHERI MOLTO ALTI',
      headline: `Zuccheri elevati (${product.sugarsPer100g}g per 100g) rispetto al tuo profilo glicemico`,
      summary:
        'Valuta una porzione molto piccola abbinata a fibre o scegli un’alternativa con meno zuccheri aggiunti.',
      containerClass: 'border-[#F2C6C2] bg-[#FFF5F4] text-[#7F1D1D]',
      titleClass: 'text-[#991B1B]',
    };
  }

  if (hasBp && product.saltPer100g >= 1.8) {
    return {
      level: 'rosso',
      label: 'SEMAFORO ROSSO · SALE MOLTO ALTO',
      headline: `Contenuto di sale molto alto (${product.saltPer100g}g per 100g)`,
      summary:
        'Per la pressione arteriosa conviene limitare il sale sotto 5g totali al giorno: preferisci versioni a basso contenuto di sale.',
      containerClass: 'border-[#F2C6C2] bg-[#FFF5F4] text-[#7F1D1D]',
      titleClass: 'text-[#991B1B]',
    };
  }

  const nutriBad = product.nutriScore === 'D' || product.nutriScore === 'E';
  const amberReasons: string[] = [];
  if (alerts.cautions.length > 0) amberReasons.push(alerts.cautions[0]);
  if (product.novaGroup === 4) amberReasons.push('prodotto ultra-processato (NOVA 4)');
  if (product.sugarsPer100g >= 12) amberReasons.push(`zuccheri ${product.sugarsPer100g}g/100g`);
  if (product.saltPer100g >= 1.2) amberReasons.push(`sale ${product.saltPer100g}g/100g`);
  if (nutriBad) amberReasons.push(`Nutri-Score ${product.nutriScore}`);

  if (amberReasons.length > 0) {
    return {
      level: 'ambra',
      label: 'SEMAFORO AMBRA · CONSUMO MODERATO',
      headline: 'Da consumare con moderazione o porzione controllata',
      summary: `Motivo: ${amberReasons.slice(0, 2).join(' · ')}.`,
      containerClass: 'border-[#F3D7A6] bg-[#FFFBF2] text-[#7C4A10]',
      titleClass: 'text-[#8A4216]',
    };
  }

  return {
    level: 'verde',
    label: 'SEMAFORO VERDE · SCELTA EQUILIBRATA',
    headline: 'Buona scelta quotidiana per il tuo profilo',
    summary:
      'Nessun allergene del tuo profilo rilevato, lavorazione contenuta e valori equilibrati di zuccheri e sale. Controlla sempre l’etichetta fisica.',
    containerClass: 'border-[#C8DFCE] bg-[#F2F8F3] text-[#175138]',
    titleClass: 'text-[#1E6B4B]',
  };
}

export const ScannerAndFoods: React.FC<ScannerAndFoodsProps> = ({
  profile,
  customFoods = [],
  scannedHistory,
  onRecordScan,
  onSendProductToChat,
  onLogProductAsMeal,
  onDeleteMeal,
}) => {
  const isOnline = useOnlineStatus();
  const capabilities = getProfileCapabilities(profile);
  const [subTab, setSubTab] = useState<'scanner' | 'crea'>('scanner');

  // Scanner & Open Food Facts state
  const [barcodeInput, setBarcodeInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<OpenFoodFactsProduct[]>([]);
  const [activeProduct, setActiveProduct] = useState<OpenFoodFactsProduct | null>(null);
  const [portionGrams, setPortionGrams] = useState(100);
  const [portionGramsInput, setPortionGramsInput] = useState('100');
  const [logMealType, setLogMealType] = useState<MealType>(() => getDefaultMealTypeByHour());
  const [isLoadingProduct, setIsLoadingProduct] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [showQuickBarcodes, setShowQuickBarcodes] = useState(false);
  const [loggedToast, setLoggedToast] = useState<{ mealId: string; message: string } | null>(null);

  // Offline CREA tables state
  const [creaSearch, setCreaSearch] = useState('');
  const [creaCategory, setCreaCategory] = useState<(typeof CREA_CATEGORIES)[number]>('Tutte');
  const [visibleCreaCount, setVisibleCreaCount] = useState(40);

  useEffect(() => {
    setVisibleCreaCount(40);
  }, [creaSearch, creaCategory]);

  const combinedLocalFoods = useMemo(
    () => [...customFoods, ...OFFLINE_CREA_FOODS],
    [customFoods],
  );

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
      setPortionGramsInput('100');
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

  const instantLocalSearchMatches = useMemo(() => {
    if (searchQuery.trim().length < 2) return [];
    return searchItalianFoods(searchQuery, combinedLocalFoods, { limit: 6 });
  }, [searchQuery, combinedLocalFoods]);

  const handleSelectLocalFoodForInspection = (food: CreaFoodItem) => {
    const product = creaFoodToInspectableProduct(food);
    setScannerError(null);
    setLoggedToast(null);
    setActiveProduct(product);
    setPortionGrams(food.creaPortionGrams);
    setPortionGramsInput(String(food.creaPortionGrams));
    setSubTab('scanner');
  };

  const handleOffSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setScannerError(null);
    setIsSearching(true);
    try {
      const items = await searchOpenFoodFacts(searchQuery);
      setSearchResults(items);
      if (items.length === 0 && instantLocalSearchMatches.length === 0) {
        setScannerError('Nessun alimento o prodotto confezionato trovato per questa ricerca.');
      }
    } catch (err) {
      if (instantLocalSearchMatches.length === 0) {
        setScannerError(err instanceof Error ? err.message : 'Errore durante la ricerca.');
      }
    } finally {
      setIsSearching(false);
    }
  };

  const activePortion = useMemo(
    () => (activeProduct ? computePortionMacros(activeProduct, portionGrams) : null),
    [activeProduct, portionGrams],
  );

  const handleLogActiveProduct = async () => {
    if (!activeProduct || !activePortion) return;
    const alerts = evaluateProductAlerts(activeProduct, profile.allergens, profile.conditions);
    const { carbs, fiber, sugars, protein, fat, kcal } = activePortion;

    const inferredGroup =
      activeProduct.novaGroup === 4 || activeProduct.sugarsPer100g >= 15
        ? 'dolci_snack'
        : activeProduct.carbsPer100g >= 35 && activeProduct.fiberPer100g < 4
          ? 'amidi_raffinati'
          : activeProduct.proteinPer100g >= 15 && activeProduct.carbsPer100g < 15
            ? 'proteine'
            : 'cereali_integrali';

    const isLocalCatalogFood = activeProduct.barcode.startsWith('CREA-');

    const created = await onLogProductAsMeal(
      {
        title: `${activeProduct.name}${!isLocalCatalogFood && activeProduct.brand ? ` (${activeProduct.brand})` : ''} — ${portionGrams}g`,
        mealType: logMealType,
        notes: isLocalCatalogFood
          ? 'Aggiunto dal catalogo italiano offline CREA/BDA.'
          : `Scansionato via Open Food Facts (EAN ${activeProduct.barcode}).`,
        imageDataUrl: '',
        qualityTier:
          activeProduct.novaGroup <= 2
            ? 'ottimo'
            : activeProduct.novaGroup === 3
              ? 'equilibrato'
              : 'occasionale',
        novaGroup: activeProduct.novaGroup || 3,
        creaGroups: [inferredGroup],
        carbsGrams: carbs,
        fiberGrams: fiber,
        sugarsGrams: sugars,
        glycemicImpact:
          sugars >= 12 || (carbs >= 35 && fiber < 3)
            ? 'alto'
            : carbs >= 20 && fiber < 3
              ? 'moderato'
              : 'basso',
        satietyLevel: 3,
        mindfulContext: 'fame_fisica',
        allergenWarnings: alerts.critical,
        aiInsight:
          activeProduct.novaGroup === 4
            ? 'Prodotto ultra-processato (NOVA 4): ideale abbinarlo a una fonte di fibre fresche o consumarlo occasionalmente.'
            : isLocalCatalogFood
              ? 'Registrato dal catalogo italiano CREA/BDA con porzione e valori verificati.'
              : 'Registrato da etichetta Open Food Facts con conteggio carboidrati verificato.',
        eatenAt: new Date().toISOString(),
      },
      { kcal, proteinGrams: protein, fatGrams: fat },
    );
    const mealLabel =
      MEAL_TYPE_OPTIONS.find((t) => t.id === logMealType)?.label.toLowerCase() || logMealType;
    setLoggedToast({
      mealId: created.id,
      message: `Salvato nel diario come ${mealLabel}: ${activeProduct.name} (${portionGrams}g).`,
    });
  };

  const activeAlerts = activeProduct
    ? evaluateProductAlerts(activeProduct, profile.allergens, profile.conditions)
    : null;

  const activeTrafficLight =
    activeProduct && activeAlerts
      ? computeProductTrafficLight(activeProduct, activeAlerts, profile)
      : null;

  const filteredCreaFoods = useMemo(
    () =>
      searchItalianFoods(creaSearch, combinedLocalFoods, {
        category: creaCategory,
        includeTipFallback: true,
      }),
    [creaSearch, creaCategory, combinedLocalFoods],
  );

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
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#1F2922] tracking-tight">
            Leggi Etichetta & Alimenti
          </h1>
          <p className="text-sm text-[#56645B] mt-1">
            Inquadra il codice a barre di un prodotto al supermercato per controllare zuccheri,
            sale e allergeni, oppure consulta gli alimenti semplici della dieta mediterranea anche
            senza internet.
          </p>
        </div>

        <div className="inline-flex p-1 bg-[#EFE8DC] rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => {
              setSubTab('scanner');
            }}
            className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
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
            className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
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
                    Apri fotocamera e inquadra il codice a barre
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

              {/* Quick Italian Products Barcodes (Collapsible) */}
              <div className="pt-2 border-t border-[#EDF1EC] space-y-2">
                <button
                  type="button"
                  aria-expanded={showQuickBarcodes}
                  onClick={() => setShowQuickBarcodes((prev) => !prev)}
                  className="w-full min-h-[36px] flex items-center justify-between gap-2 text-xs font-medium text-[#596B60] hover:text-[#14241B] transition-colors"
                >
                  <span>Esempi rapidi senza fotocamera</span>
                  {showQuickBarcodes ? (
                    <ChevronUp className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  )}
                </button>
                {showQuickBarcodes && (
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
                )}
              </div>
            </div>

            {/* Unified Food & Packaged Product Search (Local CREA/BDA + Open Food Facts Italia) */}
            <div className="bg-white rounded-3xl border border-[#E4E9E3] p-5 space-y-3.5">
              <div>
                <h2 className="text-base font-semibold text-[#14241B]">
                  Cerca alimento fresco o prodotto confezionato
                </h2>
                <p className="text-xs text-[#596B60] mt-0.5">
                  Trova subito alimenti italiani offline (es. cetrioli, salmone, farro) o cerca prodotti di marca su Open Food Facts.
                </p>
              </div>
              <form onSubmit={(e) => void handleOffSearch(e)} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#7A8A80] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Es. cetrioli, pasta integrale, yogurt greco, ceci…"
                    className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] pl-10 pr-9 py-2 text-sm text-[#14241B] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSearchResults([]);
                      }}
                      aria-label="Pulisci ricerca"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#596B60] hover:text-[#14241B]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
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
                  <span>Offline: disponibili subito gli alimenti italiani CREA/BDA e i prodotti già salvati in cache.</span>
                </p>
              )}

              {/* Instant Offline Italian CREA/BDA Matches */}
              {instantLocalSearchMatches.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1E6B4B]">
                    Alimenti italiani offline ({instantLocalSearchMatches.length})
                  </p>
                  <div className="divide-y divide-[#EDF1EC] rounded-2xl border border-[#E4E9E3] bg-[#FAFBF9] px-2.5">
                    {instantLocalSearchMatches.map((food) => {
                      const { kcalPer100g } = computePortionMacros(food, 100);
                      return (
                        <button
                          key={food.id}
                          type="button"
                          onClick={() => handleSelectLocalFoodForInspection(food)}
                          className="w-full text-left py-2.5 px-1 hover:bg-white flex items-center justify-between gap-3 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#14241B] truncate">{food.name}</p>
                            <p className="text-xs text-[#596B60] truncate">
                              {food.category} · Porzione {food.creaPortionLabel} · NOVA {food.novaGroup}
                            </p>
                          </div>
                          <span className="text-xs font-mono tabular-nums text-[#1E6B4B] font-semibold shrink-0">
                            {capabilities.showGlycemia
                              ? `CHO ${food.carbsPer100g}g`
                              : `${kcalPer100g} kcal`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {searchResults.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#596B60]">
                    Prodotti confezionati · Open Food Facts Italia
                  </p>
                  <div className="divide-y divide-[#EDF1EC] max-h-64 overflow-y-auto">
                    {searchResults.map((p) => (
                      <button
                        key={`${p.barcode}-${p.name}`}
                        type="button"
                        onClick={() => {
                          setLoggedToast(null);
                          setActiveProduct(p);
                          setPortionGrams(100);
                          setPortionGramsInput('100');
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
                          {capabilities.showGlycemia
                            ? `CHO ${p.carbsPer100g}g`
                            : `${computePortionMacros(p, 100).kcal} kcal`}
                        </span>
                      </button>
                    ))}
                  </div>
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
              <div className="bg-white rounded-3xl border border-[#E8DFD1] p-5 sm:p-6 space-y-5">
                {/* Instant Personalized Traffic-Light Verdict Banner */}
                {activeTrafficLight && (
                  <div
                    role="status"
                    className={`rounded-2xl border p-4 flex items-start gap-3 ${activeTrafficLight.containerClass}`}
                  >
                    {activeTrafficLight.level === 'rosso' ? (
                      <ShieldAlert className="w-6 h-6 shrink-0 mt-0.5 text-[#B91C1C]" />
                    ) : activeTrafficLight.level === 'ambra' ? (
                      <AlertCircle className="w-6 h-6 shrink-0 mt-0.5 text-[#C4652D]" />
                    ) : (
                      <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5 text-[#1E6B4B]" />
                    )}
                    <div className="space-y-0.5 min-w-0">
                      <p className={`text-xs font-bold tracking-wide ${activeTrafficLight.titleClass}`}>
                        {activeTrafficLight.label}
                      </p>
                      <p className="text-sm font-semibold leading-snug">
                        {activeTrafficLight.headline}
                      </p>
                      <p className="text-xs leading-relaxed opacity-95">
                        {activeTrafficLight.summary}
                      </p>
                    </div>
                  </div>
                )}

                {/* Product Header */}
                <div className="flex items-start gap-4">
                  {activeProduct.imageUrl ? (
                    <img
                      src={activeProduct.imageUrl}
                      alt={activeProduct.name}
                      referrerPolicy="no-referrer"
                      className="w-20 h-20 rounded-2xl object-contain bg-[#FAF7F2] border border-[#EFE8DC] p-1.5 shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-2xl bg-[#FAF7F2] border border-[#E8DFD1] flex items-center justify-center shrink-0">
                      <ScanBarcode className="w-7 h-7 text-[#1E6B4B]/60" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#56645B] font-mono tabular-nums">
                      {activeProduct.barcode.startsWith('CREA-')
                        ? activeProduct.source
                        : `EAN ${activeProduct.barcode} · ${activeProduct.source}`}
                    </p>
                    <h2 className="text-xl font-semibold text-[#1F2922] mt-0.5 leading-snug">
                      {activeProduct.name}
                    </h2>
                    <p className="text-xs text-[#56645B] mt-1">
                      {activeProduct.brand || 'Produttore non indicato'}
                      {activeProduct.quantity ? ` · ${activeProduct.quantity}` : ''}
                      {activeProduct.novaGroup ? ` · NOVA ${activeProduct.novaGroup}` : ''}
                      {activeProduct.nutriScore ? ` · Nutri-Score ${activeProduct.nutriScore}` : ''}
                    </p>
                  </div>
                </div>

                {/* Personalized Allergen & Clinical Alert Details */}
                {activeAlerts && activeAlerts.critical.length > 0 && (
                  <div className="rounded-2xl border border-red-200 bg-red-50/80 p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#991B1B]">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Dettaglio alert sicurezza per il tuo profilo</span>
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

                {/* Accurate Carb Counter & Portion Calculator */}
                <div className="rounded-2xl bg-[#F8FAF7] border border-[#E6ECE5] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="portion-grams"
                      className="text-xs font-semibold text-[#14241B]"
                    >
                      {capabilities.showGlycemia
                        ? 'Calcolatore accurato carboidrati per porzione'
                        : 'Valori nutrizionali per porzione'}
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[50, 100, 150].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setPortionGrams(preset);
                            setPortionGramsInput(String(preset));
                          }}
                          className={`min-h-[36px] px-2.5 rounded-lg text-xs font-mono tabular-nums font-semibold transition-colors ${
                            portionGrams === preset
                              ? 'bg-[#1E6B4B] text-white'
                              : 'border border-[#D4DDD3] bg-white text-[#384A3F] hover:bg-[#EAF3ED]'
                          }`}
                        >
                          {preset}g
                        </button>
                      ))}
                      <input
                        id="portion-grams"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={1000}
                        step={5}
                        value={portionGramsInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setPortionGramsInput(raw);
                          const parsed = Number(raw);
                          if (raw.trim() !== '' && Number.isFinite(parsed) && parsed >= 1 && parsed <= 1000) {
                            setPortionGrams(Math.round(parsed));
                          }
                        }}
                        onBlur={() => {
                          const parsed = Number(portionGramsInput);
                          const clamped =
                            Number.isFinite(parsed) && parsed >= 1
                              ? Math.min(1000, Math.round(parsed))
                              : 100;
                          setPortionGrams(clamped);
                          setPortionGramsInput(String(clamped));
                        }}
                        className="w-20 min-h-[40px] rounded-lg border border-[#D4DDD3] bg-white px-2.5 py-1 text-sm font-mono tabular-nums text-right text-[#14241B] focus:outline-none focus:border-[#1E6B4B]"
                      />
                      <span className="text-xs text-[#596B60]">g</span>
                    </div>
                  </div>

                  {activePortion && (
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-1 text-xs">
                      <div>
                        <span className="text-[#596B60] block">Energia</span>
                        <span className="text-base font-mono tabular-nums font-semibold text-[#C4652D]">
                          {activePortion.kcal} kcal
                        </span>
                      </div>
                      <div>
                        <span className="text-[#596B60] block">Carboidrati</span>
                        <span className="text-base font-mono tabular-nums font-semibold text-[#14241B]">
                          {activePortion.carbs.toFixed(1)} g
                        </span>
                      </div>
                      <div>
                        <span className="text-[#596B60] block">di cui Zuccheri</span>
                        <span className="text-base font-mono tabular-nums font-semibold text-[#14241B]">
                          {activePortion.sugars.toFixed(1)} g
                        </span>
                      </div>
                      <div>
                        <span className="text-[#596B60] block">Fibre</span>
                        <span className="text-base font-mono tabular-nums font-semibold text-[#1E6B4B]">
                          {activePortion.fiber.toFixed(1)} g
                        </span>
                      </div>
                      <div>
                        <span className="text-[#596B60] block">Proteine</span>
                        <span className="text-base font-mono tabular-nums font-semibold text-[#14241B]">
                          {activePortion.protein.toFixed(1)} g
                        </span>
                      </div>
                      <div>
                        <span className="text-[#596B60] block">Sale</span>
                        <span className="text-base font-mono tabular-nums font-semibold text-[#14241B]">
                          {activePortion.salt.toFixed(2)} g
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Ingredients / CREA Guidance */}
                {activeProduct.ingredientsText && (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#14241B]">
                      {activeProduct.barcode.startsWith('CREA-')
                        ? 'Consiglio pratico CREA'
                        : 'Lista ingredienti'}
                    </p>
                    <p className="text-xs text-[#4A5B50] leading-relaxed">
                      {activeProduct.ingredientsText}
                    </p>
                  </div>
                )}

                {loggedToast && (
                  <UndoToastBanner
                    message={loggedToast.message}
                    tone="success"
                    onUndo={
                      onDeleteMeal
                        ? () => {
                            void onDeleteMeal(loggedToast.mealId);
                            setLoggedToast(null);
                          }
                        : undefined
                    }
                    onDismiss={() => setLoggedToast(null)}
                    dismissAriaLabel="Chiudi conferma pasto"
                  />
                )}

                {/* Meal Type Selector for Direct Diary Logging */}
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] font-medium text-[#596B60]">
                    In quale pasto vuoi aggiungerlo?
                  </p>
                  <div className="grid grid-cols-4 gap-1 p-1 bg-[#F2F5F1] rounded-xl">
                    {MEAL_TYPE_OPTIONS.map((mt) => (
                      <button
                        key={mt.id}
                        type="button"
                        onClick={() => setLogMealType(mt.id)}
                        className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          logMealType === mt.id
                            ? 'bg-white text-[#14241B] shadow-xs'
                            : 'text-[#596B60] hover:text-[#14241B]'
                        }`}
                      >
                        {mt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onSendProductToChat(activeProduct)}
                    className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] text-white text-sm font-semibold px-4 py-2.5 hover:bg-[#17553B] transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Valuta nella Guida CREA</span>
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

                {/* Attribution & Allergen Label Disclaimer */}
                <div className="pt-3 border-t border-[#EDF1EC] space-y-1.5 text-[11px] text-[#596B60] leading-relaxed">
                  {activeProduct.barcode.startsWith('CREA-') ? (
                    <p>
                      Valori nutrizionali medi per 100 g riferiti a tabelle open data (CREA / BDA /
                      USDA FoodData Central CC0) con porzioni e frequenze delle Linee Guida per una
                      Sana Alimentazione.
                    </p>
                  ) : (
                    <>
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
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-3xl border border-[#E4E9E3] p-8 text-center space-y-2.5">
                <ScanBarcode className="w-9 h-9 mx-auto text-[#1E6B4B]/55" />
                <h2 className="text-lg font-semibold text-[#14241B]">
                  Inquadra un codice a barre o seleziona un prodotto
                </h2>
                <p className="text-sm text-[#596B60] max-w-md mx-auto leading-relaxed">
                  {capabilities.showGlycemia
                    ? 'NutriSenso interroga le API ufficiali di Open Food Facts Italia, calcola i carboidrati esatti per porzione e verifica in automatico allergeni, grado NOVA e patologie.'
                    : 'NutriSenso interroga le API ufficiali di Open Food Facts Italia, calcola energia e nutrienti per porzione e verifica in automatico allergeni, sale, zuccheri e grado NOVA.'}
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
                  placeholder="Cerca tra gli alimenti italiani offline (es. cetrioli, salmone, farro, ceci, fragole)…"
                  className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] pl-10 pr-9 py-2 text-sm text-[#14241B] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                />
                {creaSearch && (
                  <button
                    type="button"
                    onClick={() => setCreaSearch('')}
                    aria-label="Pulisci filtro alimenti"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#596B60] hover:text-[#14241B]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <p className="text-xs text-[#1E6B4B] font-medium whitespace-nowrap">
                {filteredCreaFoods.length} alimenti trovati ({combinedLocalFoods.length} totali offline)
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
                  className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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
            {filteredCreaFoods.slice(0, visibleCreaCount).map((food) => {
              const matchedAllergens = hasUserAllergenInCrea(food);
              const {
                carbs: carbsVal,
                fiber: fiberVal,
                kcalPer100g,
                kcal: kcalPerPortion,
              } = computePortionMacros(food, food.creaPortionGrams);
              const carbsPerPortion = carbsVal.toFixed(1);
              const fiberPerPortion = fiberVal.toFixed(1);

              return (
                <article
                  key={food.id}
                  className="bg-white rounded-2xl border border-[#E4E9E3] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#596B60]">
                        {food.category} · NOVA {food.novaGroup}
                        {capabilities.showGlycemia ? ` · IG ${food.glycemicIndex}` : ''}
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
                    {capabilities.showGlycemia ? (
                      <>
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
                      </>
                    ) : (
                      <>
                        <div>
                          <span className="text-[#6B7C71] block">Kcal / 100g</span>
                          <span className="font-mono tabular-nums font-semibold text-[#C4652D]">
                            {kcalPer100g}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#6B7C71] block">Kcal / porz.</span>
                          <span className="font-mono tabular-nums font-semibold text-[#14241B]">
                            {kcalPerPortion}
                          </span>
                        </div>
                      </>
                    )}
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
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <p className="text-[11px] text-[#6B7C71] min-w-0">
                      Frequenza CREA: {food.frequencyCrea}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSelectLocalFoodForInspection(food)}
                      className="shrink-0 min-h-[44px] px-3.5 rounded-lg border border-[#D4DDD3] bg-[#FAFBF9] hover:bg-[#EAF3ED] hover:border-[#1E6B4B]/40 text-xs font-semibold text-[#1E6B4B] transition-colors whitespace-nowrap"
                    >
                      Calcola & aggiungi
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          {filteredCreaFoods.length > visibleCreaCount && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white rounded-2xl border border-[#E4E9E3] px-5 py-3.5">
              <p className="text-xs text-[#596B60]">
                Mostrati{' '}
                <span className="font-mono font-semibold text-[#14241B]">
                  {Math.min(visibleCreaCount, filteredCreaFoods.length)}
                </span>{' '}
                di{' '}
                <span className="font-mono font-semibold text-[#14241B]">
                  {filteredCreaFoods.length}
                </span>{' '}
                alimenti
              </p>
              <button
                type="button"
                onClick={() => setVisibleCreaCount((prev) => prev + 40)}
                className="min-h-[44px] px-4 rounded-xl bg-[#1E6B4B] hover:bg-[#17553B] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                Mostra altri alimenti (+{Math.min(40, filteredCreaFoods.length - visibleCreaCount)})
              </button>
            </div>
          )}
          {filteredCreaFoods.length === 0 && (
            <div className="bg-white rounded-2xl border border-[#E4E9E3] p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-[#14241B]">
                Nessun alimento trovato per &ldquo;{creaSearch}&rdquo; in questa categoria.
              </p>
              <p className="text-xs text-[#596B60]">
                Prova a selezionare &ldquo;Tutte&rdquo; le categorie oppure cerca il prodotto confezionato nella scheda Scanner EAN.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
