import { QUICK_ITALIAN_BARCODES } from '../data/italianFoods';
import type {
  GlucoseReading,
  GlycemicImpact,
  MealEntry,
  OpenFoodFactsProduct,
  QualityTier,
  UserProfile,
} from '../types/nutrition';

const OFF_CACHE_KEY = 'nutrisenso_off_cache_v1';
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

function readOffCache(): Record<string, OpenFoodFactsProduct> {
  try {
    const raw = localStorage.getItem(OFF_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, OpenFoodFactsProduct>) : {};
  } catch {
    return {};
  }
}

function writeOffCache(barcode: string, product: OpenFoodFactsProduct) {
  try {
    const current = readOffCache();
    current[barcode] = product;
    const keys = Object.keys(current);
    if (keys.length > 80) {
      delete current[keys[0]];
    }
    localStorage.setItem(OFF_CACHE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function normalizeDirectOffProduct(
  raw: Record<string, unknown>,
  fallbackBarcode: string,
): OpenFoodFactsProduct {
  const nutriments = (raw.nutriments as Record<string, unknown>) || {};
  const num = (key: string): number => {
    const parsed = Number(nutriments[key]);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 10) / 10 : 0;
  };
  const cleanTag = (t: string) =>
    t
      .replace(/^[a-z]{2}:/i, '')
      .replace(/-/g, ' ')
      .trim()
      .toLowerCase();

  const rawAllergens = Array.isArray(raw.allergens_tags) ? (raw.allergens_tags as string[]) : [];
  const rawTraces = Array.isArray(raw.traces_tags) ? (raw.traces_tags as string[]) : [];
  const novaRaw = Number(raw.nova_group || nutriments['nova-group'] || 0);
  const nutriScoreRaw =
    typeof raw.nutriscore_grade === 'string' ? raw.nutriscore_grade.toUpperCase() : '';

  return {
    barcode: String(raw.code || fallbackBarcode),
    name: String(raw.product_name_it || raw.product_name || raw.generic_name_it || 'Prodotto').slice(
      0,
      180,
    ),
    brand: String(raw.brands || '').split(',')[0].trim().slice(0, 120),
    quantity: String(raw.quantity || ''),
    servingSize: String(raw.serving_size || ''),
    imageUrl: String(raw.image_front_small_url || raw.image_front_url || ''),
    ingredientsText: String(raw.ingredients_text_it || raw.ingredients_text || '').slice(0, 1200),
    novaGroup: Number.isFinite(novaRaw) && novaRaw >= 1 && novaRaw <= 4 ? novaRaw : 0,
    nutriScore: ['A', 'B', 'C', 'D', 'E'].includes(nutriScoreRaw) ? nutriScoreRaw : '',
    carbsPer100g: Math.min(100, num('carbohydrates_100g')),
    sugarsPer100g: Math.min(100, num('sugars_100g')),
    fiberPer100g: Math.min(100, num('fiber_100g')),
    proteinPer100g: Math.min(100, num('proteins_100g')),
    fatPer100g: Math.min(100, num('fat_100g')),
    saturatedFatPer100g: Math.min(100, num('saturated-fat_100g')),
    saltPer100g: Math.min(100, num('salt_100g')),
    kcalPer100g: Math.round(num('energy-kcal_100g')),
    allergens: Array.from(new Set(rawAllergens.map(cleanTag).filter(Boolean))),
    traces: Array.from(new Set(rawTraces.map(cleanTag).filter(Boolean))),
    categories: String(raw.categories || '').slice(0, 240),
    source: 'Open Food Facts Italia',
  };
}

async function fetchDirectOpenFoodFactsBarcode(clean: string): Promise<OpenFoodFactsProduct> {
  const url = `https://it.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json`;
  const direct = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!direct.ok) {
    throw new Error('Prodotto non trovato su Open Food Facts Italia.');
  }
  const payload = (await direct.json()) as { status?: number; product?: Record<string, unknown> };
  if (!payload.product || payload.status === 0) {
    throw new Error('Codice a barre non presente nel database Open Food Facts Italia.');
  }
  return normalizeDirectOffProduct(payload.product, clean);
}

export async function lookupBarcodeOpenFoodFacts(barcode: string): Promise<OpenFoodFactsProduct> {
  const clean = barcode.replace(/[^0-9]/g, '');
  if (clean.length < 6) {
    throw new Error('Inserisci un codice a barre valido (almeno 6 cifre).');
  }

  const cached = readOffCache()[clean];
  if (!navigator.onLine) {
    if (cached) return { ...cached, source: 'Cache offline Open Food Facts' };
    const preset = QUICK_ITALIAN_BARCODES.find((p) => p.barcode === clean);
    if (preset) return preset.fallback;
    throw new Error('Sei offline e questo codice non è ancora presente nella cache locale.');
  }

  try {
    const res = await fetch(apiUrl(`/api/openfoodfacts/barcode/${encodeURIComponent(clean)}`));
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const product = (await res.json()) as OpenFoodFactsProduct;
      writeOffCache(clean, product);
      return product;
    }

    // Fallback directly to Open Food Facts API (e.g., when hosted statically on GitHub Pages)
    const directProduct = await fetchDirectOpenFoodFactsBarcode(clean);
    writeOffCache(clean, directProduct);
    return directProduct;
  } catch (err) {
    if (cached) return { ...cached, source: 'Cache locale Open Food Facts' };
    const preset = QUICK_ITALIAN_BARCODES.find((p) => p.barcode === clean);
    if (preset) return preset.fallback;
    throw err instanceof Error ? err : new Error('Errore durante la consultazione di Open Food Facts.');
  }
}

export async function searchOpenFoodFacts(query: string): Promise<OpenFoodFactsProduct[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  if (!navigator.onLine) {
    const cacheValues = Object.values(readOffCache());
    const presetValues = QUICK_ITALIAN_BARCODES.map((p) => p.fallback);
    const merged = [...cacheValues, ...presetValues];
    const q = trimmed.toLowerCase();
    return merged.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.barcode.includes(q),
    );
  }

  try {
    const res = await fetch(apiUrl(`/api/openfoodfacts/search?q=${encodeURIComponent(trimmed)}`));
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as { products: OpenFoodFactsProduct[] };
      for (const p of data.products) {
        if (p.barcode) writeOffCache(p.barcode, p);
      }
      return data.products;
    }
  } catch {
    // Fall through to direct Open Food Facts API
  }

  const directUrl = `https://it.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(trimmed)}&search_simple=1&action=process&json=1&page_size=10`;
  const directRes = await fetch(directUrl, { headers: { Accept: 'application/json' } });
  if (!directRes.ok) {
    throw new Error('Ricerca Open Food Facts non disponibile.');
  }
  const payload = (await directRes.json()) as { products?: Array<Record<string, unknown>> };
  const products = (payload.products || [])
    .filter((p) => Boolean(p.product_name_it || p.product_name))
    .map((p) => normalizeDirectOffProduct(p, String(p.code || '')));
  for (const p of products) {
    if (p.barcode) writeOffCache(p.barcode, p);
  }
  return products;
}

export async function sendNutritionChat(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  profile: UserProfile;
  recentMeals: MealEntry[];
  recentGlucose: GlucoseReading[];
  imageBase64?: string;
  imageMimeType?: string;
  productContext?: OpenFoodFactsProduct | null;
}): Promise<string> {
  const res = await fetch(apiUrl('/api/chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: params.message,
      history: params.history,
      profile: {
        conditions: params.profile.conditions,
        allergens: params.profile.allergens,
        goals: params.profile.goals,
        glycemicTargetMin: params.profile.glycemicTargetMin,
        glycemicTargetMax: params.profile.glycemicTargetMax,
      },
      recentMeals: params.recentMeals.slice(0, 6).map((m) => ({
        title: m.title,
        mealType: m.mealType,
        qualityTier: m.qualityTier,
        carbsGrams: m.carbsGrams,
        novaGroup: m.novaGroup,
        eatenAt: m.eatenAt,
      })),
      recentGlucose: params.recentGlucose.slice(0, 6).map((g) => ({
        valueMgDl: g.valueMgDl,
        context: g.context,
        recordedAt: g.recordedAt,
      })),
      imageBase64: params.imageBase64,
      imageMimeType: params.imageMimeType,
      productContext: params.productContext || undefined,
    }),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Il backend AI (/api/chat) non è attivo su hosting statico. Collega il backend gratuito (Render/Cloud Run) tramite VITE_API_BASE_URL.',
    );
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Errore nella comunicazione con il coach nutrizionale.');
  }
  const data = (await res.json()) as { reply: string };
  return data.reply;
}

export interface MealAnalysisResult {
  title: string;
  qualityTier: QualityTier;
  novaGroup: number;
  creaGroups: string[];
  carbsGrams: number;
  fiberGrams: number;
  sugarsGrams: number;
  glycemicImpact: GlycemicImpact;
  allergenWarnings: string[];
  aiInsight: string;
}

export async function analyzeVisualMeal(params: {
  description: string;
  mealType: string;
  imageBase64?: string;
  imageMimeType?: string;
  profile: UserProfile;
}): Promise<MealAnalysisResult> {
  const res = await fetch(apiUrl('/api/analyze-meal'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      description: params.description,
      mealType: params.mealType,
      imageBase64: params.imageBase64,
      imageMimeType: params.imageMimeType,
      profile: {
        conditions: params.profile.conditions,
        allergens: params.profile.allergens,
        goals: params.profile.goals,
        glycemicTargetMin: params.profile.glycemicTargetMin,
        glycemicTargetMax: params.profile.glycemicTargetMax,
      },
    }),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Analisi AI non disponibile su hosting statico: configura VITE_API_BASE_URL o esegui il server Node.js.',
    );
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Impossibile completare l’analisi visiva del pasto.');
  }
  const raw = (await res.json()) as Partial<MealAnalysisResult>;
  const qualityTier: QualityTier =
    raw.qualityTier === 'ottimo' || raw.qualityTier === 'equilibrato' || raw.qualityTier === 'occasionale'
      ? raw.qualityTier
      : 'equilibrato';
  const glycemicImpact: GlycemicImpact =
    raw.glycemicImpact === 'basso' || raw.glycemicImpact === 'moderato' || raw.glycemicImpact === 'alto'
      ? raw.glycemicImpact
      : 'moderato';

  return {
    title: String(raw.title || params.description || 'Pasto registrato').slice(0, 140),
    qualityTier,
    novaGroup: Math.min(4, Math.max(1, Number(raw.novaGroup) || 1)),
    creaGroups: Array.isArray(raw.creaGroups)
      ? raw.creaGroups.map((s) => String(s).slice(0, 50)).slice(0, 8)
      : ['verdure'],
    carbsGrams: Math.min(400, Math.max(0, Math.round((Number(raw.carbsGrams) || 0) * 10) / 10)),
    fiberGrams: Math.min(120, Math.max(0, Math.round((Number(raw.fiberGrams) || 0) * 10) / 10)),
    sugarsGrams: Math.min(250, Math.max(0, Math.round((Number(raw.sugarsGrams) || 0) * 10) / 10)),
    glycemicImpact,
    allergenWarnings: Array.isArray(raw.allergenWarnings)
      ? raw.allergenWarnings.map((s) => String(s).slice(0, 60)).slice(0, 12)
      : [],
    aiInsight: String(raw.aiInsight || '').slice(0, 1200),
  };
}

/**
 * Compresses a user-selected photo to a crisp JPEG data URL strictly below Firestore's
 * volumetric limit (max ~220KB) and returns both dataUrl and raw base64 for Gemini.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 760,
  quality = 0.72,
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossibile leggere il file immagine.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato immagine non supportato.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas non disponibile sul dispositivo.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ dataUrl, base64, mimeType: 'image/jpeg' });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
