import { QUICK_ITALIAN_BARCODES } from '../data/italianFoods';
import type { OpenFoodFactsProduct } from '../types/nutrition';

const OFF_CACHE_KEY = 'nutrisenso_off_cache_v1';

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
    // Refresh insertion order for true LRU eviction
    delete current[barcode];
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

export function normalizeDirectOffProduct(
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

  const carbsPer100g = Math.min(100, num('carbohydrates_100g'));
  const sugarsPer100g = Math.min(100, num('sugars_100g'));
  const fiberPer100g = Math.min(100, num('fiber_100g'));
  const proteinPer100g = Math.min(100, num('proteins_100g'));
  const fatPer100g = Math.min(100, num('fat_100g'));
  const saturatedFatPer100g = Math.min(100, num('saturated-fat_100g'));
  const saltPer100g = Math.min(100, num('salt_100g'));

  const directKcal = num('energy-kcal_100g') || num('energy-kcal_value');
  const kj = num('energy-kj_100g') || num('energy_100g');
  const derivedFromKj = kj > 0 ? Math.round(kj / 4.184) : 0;
  const derivedFromMacros = Math.round(carbsPer100g * 4 + proteinPer100g * 4 + fatPer100g * 9);
  const kcalPer100g = Math.round(directKcal || derivedFromKj || derivedFromMacros);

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
    carbsPer100g,
    sugarsPer100g,
    fiberPer100g,
    proteinPer100g,
    fatPer100g,
    saturatedFatPer100g,
    saltPer100g,
    kcalPer100g,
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

  const fields =
    'code,product_name,product_name_it,generic_name_it,brands,quantity,serving_size,image_front_small_url,ingredients_text_it,ingredients_text,nova_group,nutriscore_grade,nutriments,allergens_tags,traces_tags,categories';
  const directUrl = `https://it.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(trimmed)}&search_simple=1&action=process&json=1&page_size=10&fields=${encodeURIComponent(fields)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
  try {
    const directRes = await fetch(directUrl, {
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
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
  } finally {
    if (timer) clearTimeout(timer);
  }
}
