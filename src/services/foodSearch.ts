import { calculateFoodKcalPer100g } from './energyCalculator';
import type { CreaFoodItem, OpenFoodFactsProduct } from '../types/nutrition';

export function normalizeFoodSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, ' ')
    .replace(/[^a-z0-9\s%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ITALIAN_IRREGULAR_STEMS: Record<string, string> = {
  uovo: 'uov',
  uova: 'uov',
  noce: 'noc',
  noci: 'noc',
  cece: 'cec',
  ceci: 'cec',
  pesce: 'pesc',
  pesci: 'pesc',
  arancia: 'aranc',
  arance: 'aranc',
  ciliegia: 'cilieg',
  ciliegie: 'cilieg',
  bieta: 'biet',
  bietola: 'biet',
  bietole: 'biet',
  pesca: 'pesc',
  pesche: 'pesc',
  albicocca: 'albicocc',
  albicocche: 'albicocc',
  melanzana: 'melanzan',
  melanzane: 'melanzan',
  zucchina: 'zucchin',
  zucchine: 'zucchin',
  carciofo: 'carciof',
  carciofi: 'carciof',
  asparago: 'asparag',
  asparagi: 'asparag',
  finocchio: 'finocch',
  finocchi: 'finocch',
  broccolo: 'broccol',
  broccoli: 'broccol',
  fungo: 'fung',
  funghi: 'fung',
  fico: 'fic',
  fichi: 'fic',
  caco: 'cac',
  cachi: 'cac',
  kaki: 'cac',
  porro: 'porr',
  porri: 'porr',
  peperone: 'peperon',
  peperoni: 'peperon',
  limone: 'limon',
  limoni: 'limon',
  melone: 'melon',
  meloni: 'melon',
  mandarino: 'mandarin',
  mandarini: 'mandarin',
  pomodoro: 'pomodor',
  pomodori: 'pomodor',
  cetriolo: 'cetriol',
  cetrioli: 'cetriol',
  fagiolo: 'fagiol',
  fagioli: 'fagiol',
  fagiolino: 'fagiolin',
  fagiolini: 'fagiolin',
  pisello: 'pisell',
  piselli: 'pisell',
  lenticchia: 'lenticch',
  lenticchie: 'lenticch',
  patata: 'patat',
  patate: 'patat',
  carota: 'carot',
  carote: 'carot',
  cipolla: 'cipoll',
  cipolle: 'cipoll',
  fragola: 'fragol',
  fragole: 'fragol',
  mela: 'mel',
  mele: 'mel',
  pera: 'per',
  pere: 'per',
  banana: 'banan',
  banane: 'banan',
  prugna: 'prugn',
  prugne: 'prugn',
  susina: 'susin',
  susine: 'susin',
  oliva: 'oliv',
  olive: 'oliv',
  mandorla: 'mandorl',
  mandorle: 'mandorl',
  nocciola: 'nocciol',
  nocciole: 'nocciol',
  pistacchio: 'pistacch',
  pistacchi: 'pistacch',
  anacardo: 'anacard',
  anacardi: 'anacard',
  pinolo: 'pinol',
  pinoli: 'pinol',
  arachide: 'arachid',
  arachidi: 'arachid',
  castagna: 'castagn',
  castagne: 'castagn',
  dattero: 'datter',
  datteri: 'datter',
  gambero: 'gamber',
  gamberi: 'gamber',
  gamberetto: 'gamber',
  gamberetti: 'gamber',
  calamaro: 'calamar',
  calamari: 'calamar',
  seppia: 'sepp',
  seppie: 'sepp',
  cozza: 'cozz',
  cozze: 'cozz',
  vongola: 'vongol',
  vongole: 'vongol',
  biscotto: 'biscott',
  biscotti: 'biscott',
  grissino: 'grissin',
  grissini: 'grissin',
  tarallo: 'tarall',
  taralli: 'tarall',
  piadina: 'piadin',
  piadine: 'piadin',
  galletta: 'gallett',
  gallette: 'gallett',
  spinacio: 'spinac',
  spinaci: 'spinac',
  ravanello: 'ravanell',
  ravanelli: 'ravanell',
  barbabietola: 'barbabietol',
  barbabietole: 'barbabietol',
  lampone: 'lampon',
  lamponi: 'lampon',
  mirtillo: 'mirtill',
  mirtilli: 'mirtill',
  mora: 'mor',
  more: 'mor',
  cappero: 'capper',
  capperi: 'capper',
  lupino: 'lupin',
  lupini: 'lupin',
  fava: 'fav',
  fave: 'fav',
};

const SEARCH_STOPWORDS = new Set(['di', 'da', 'del', 'della', 'dello', 'dei', 'degli', 'delle', 'al', 'alla', 'allo', 'con', 'in', 'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'una', 'd', 'e', 'ed']);

export function stemItalianToken(token: string): string {
  if (ITALIAN_IRREGULAR_STEMS[token]) return ITALIAN_IRREGULAR_STEMS[token];
  if (token.length >= 5) {
    if (token.endsWith('chi') || token.endsWith('che') || token.endsWith('ghi') || token.endsWith('ghe')) {
      return token.slice(0, -2);
    }
    if (token.endsWith('ie') || token.endsWith('io') || token.endsWith('ia')) {
      return token.slice(0, -2);
    }
    if (/[aeiou]$/.test(token)) {
      return token.slice(0, -1);
    }
  }
  return token;
}

function isWithinEditDistance1(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a === b) return true;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      edits++;
      if (edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  if (i < a.length || j < b.length) edits++;
  return edits <= 1;
}

function collapseRepeats(value: string): string {
  return value.replace(/(.)\1+/g, '$1');
}

interface IndexedFood {
  food: CreaFoodItem;
  normName: string;
  normAliases: string[];
  normCategory: string;
  normTip: string;
  primaryTokens: string[];
  primaryStems: string[];
  allTokens: string[];
  allStems: string[];
}

const indexCache = new WeakMap<CreaFoodItem[], IndexedFood[]>();

function getIndexedFoods(foods: CreaFoodItem[]): IndexedFood[] {
  const cached = indexCache.get(foods);
  if (cached) return cached;

  const built: IndexedFood[] = foods.map((food) => {
    const normName = normalizeFoodSearchText(food.name || '');
    const normAliases = (food.aliases || []).map(normalizeFoodSearchText).filter(Boolean);
    const normCategory = normalizeFoodSearchText(food.category || '');
    const normTip = normalizeFoodSearchText(food.mindfulTip || '');

    const primaryText = [normName, ...normAliases].join(' ');
    const primaryTokens = primaryText.split(' ').filter(Boolean);
    const primaryStems = primaryTokens.map(stemItalianToken);

    const allText = `${primaryText} ${normCategory}`;
    const allTokens = allText.split(' ').filter(Boolean);
    const allStems = allTokens.map(stemItalianToken);

    return {
      food,
      normName,
      normAliases,
      normCategory,
      normTip,
      primaryTokens,
      primaryStems,
      allTokens,
      allStems,
    };
  });

  indexCache.set(foods, built);
  return built;
}

function tokenMatchesList(
  qToken: string,
  qStem: string,
  tokens: string[],
  stems: string[],
  allowFuzzy: boolean,
): number {
  // 1. Exact token match
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] === qToken) return 30;
  }
  // 2. Prefix match (e.g. "cetr" -> "cetrioli", "zucch" -> "zucchine")
  if (qToken.length >= 3) {
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].startsWith(qToken)) return 24;
    }
  }
  // 3. Morphological stem match (e.g. "cetriolo" <-> "cetrioli", "mela" <-> "mele")
  if (qStem.length >= 3) {
    for (let i = 0; i < stems.length; i++) {
      if (stems[i] === qStem) return 22;
      if (stems[i].length >= 4 && qStem.length >= 4 && (stems[i].startsWith(qStem) || qStem.startsWith(stems[i]))) {
        // Guard against unrelated short stems like "mel" matching "melograno" when user typed "mela"
        if (Math.abs(stems[i].length - qStem.length) <= 2) return 18;
      }
    }
  }
  // 4. Controlled 1-typo Levenshtein tolerance for tokens >= 5 chars (e.g. "cetriolli", "salmome", "zucine")
  if (allowFuzzy && qToken.length >= 5) {
    const qCollapsed = collapseRepeats(qToken);
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].length >= 5) {
        if (isWithinEditDistance1(qToken, tokens[i])) {
          return 12;
        }
        const tCollapsed = collapseRepeats(tokens[i]);
        if (qCollapsed.length >= 5 && tCollapsed.length >= 5 && isWithinEditDistance1(qCollapsed, tCollapsed)) {
          return 10;
        }
      }
    }
  }
  return 0;
}

/**
 * Accent-insensitive, Italian singular/plural-aware, alias-backed, typo-tolerant
 * food search ranked by relevance across the local CREA/BDA Italian database.
 */
export function searchItalianFoods(
  query: string,
  foods: CreaFoodItem[],
  options?: {
    category?: string;
    limit?: number;
    includeTipFallback?: boolean;
  },
): CreaFoodItem[] {
  const category = options?.category;
  const limit = options?.limit;
  const includeTipFallback = options?.includeTipFallback ?? false;

  const indexed = getIndexedFoods(foods);
  const byCategory =
    category && category !== 'Tutte'
      ? indexed.filter((item) => item.food.category === category)
      : indexed;

  const normQuery = normalizeFoodSearchText(query);
  if (!normQuery) {
    const out = byCategory.map((i) => i.food);
    return limit ? out.slice(0, limit) : out;
  }

  const rawTokens = normQuery.split(' ').filter(Boolean);
  const meaningfulTokens = rawTokens.filter((t) => !SEARCH_STOPWORDS.has(t) || rawTokens.length === 1);
  const qTokens = meaningfulTokens.length > 0 ? meaningfulTokens : rawTokens;
  const qStems = qTokens.map(stemItalianToken);

  const scored: Array<{ food: CreaFoodItem; score: number }> = [];

  for (const item of byCategory) {
    let score = 0;

    // Direct phrase boosts
    if (item.normName === normQuery) score += 200;
    else if (item.normName.startsWith(normQuery)) score += 140;
    else if (item.normAliases.some((a) => a === normQuery)) score += 160;
    else if (item.normAliases.some((a) => a.startsWith(normQuery))) score += 110;
    else if (item.normName.includes(normQuery)) score += 85;
    else if (item.normAliases.some((a) => a.includes(normQuery))) score += 75;

    // Multi-token check against primary (name + aliases) first, then category
    let primaryMatchedAll = true;
    let primaryScore = 0;
    for (let idx = 0; idx < qTokens.length; idx++) {
      const m = tokenMatchesList(qTokens[idx], qStems[idx], item.primaryTokens, item.primaryStems, true);
      if (m === 0) {
        primaryMatchedAll = false;
        break;
      }
      primaryScore += m;
    }

    if (primaryMatchedAll) {
      score += 60 + primaryScore;
    } else {
      // Check against name + aliases + category
      let allMatched = true;
      let allScore = 0;
      for (let idx = 0; idx < qTokens.length; idx++) {
        const m = tokenMatchesList(qTokens[idx], qStems[idx], item.allTokens, item.allStems, true);
        if (m === 0) {
          allMatched = false;
          break;
        }
        allScore += m;
      }
      if (allMatched) {
        score += 20 + allScore;
      } else if (includeTipFallback && normQuery.length >= 4 && item.normTip.includes(normQuery)) {
        score += 8;
      }
    }

    if (score > 0) {
      scored.push({ food: item.food, score });
    }
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.food.novaGroup - b.food.novaGroup ||
      a.food.name.localeCompare(b.food.name, 'it'),
  );
  const results = scored.map((s) => s.food);
  return limit ? results.slice(0, limit) : results;
}

/**
 * Converts a local CREA/BDA Italian fresh food item into the unified product inspection
 * format so users can inspect portions, allergen traffic lights, and log to diary seamlessly.
 */
export function creaFoodToInspectableProduct(food: CreaFoodItem): OpenFoodFactsProduct {
  const kcalPer100g = calculateFoodKcalPer100g(food);
  const nutriScore =
    food.novaGroup === 1 && food.sugarsPer100g < 14 && (food.saltPer100g || 0) < 0.8
      ? 'A'
      : food.novaGroup <= 2 && (food.saltPer100g || 0) < 1.2
        ? 'B'
        : food.novaGroup === 3
          ? 'C'
          : 'D';

  return {
    barcode: `CREA-${food.id}`,
    name: food.name,
    brand: `${food.category} · Porzione CREA ${food.creaPortionLabel}`,
    quantity: food.creaPortionLabel,
    servingSize: `${food.creaPortionGrams} g`,
    imageUrl: '',
    ingredientsText: `${food.mindfulTip} Frequenza consigliata: ${food.frequencyCrea}.`,
    novaGroup: food.novaGroup,
    nutriScore,
    carbsPer100g: food.carbsPer100g,
    sugarsPer100g: food.sugarsPer100g,
    fiberPer100g: food.fiberPer100g,
    proteinPer100g: food.proteinPer100g,
    fatPer100g: food.fatPer100g,
    saturatedFatPer100g: Math.round(food.fatPer100g * 0.25 * 10) / 10,
    saltPer100g: food.saltPer100g ?? 0.05,
    kcalPer100g,
    allergens: food.allergens,
    traces: [],
    categories: food.category,
    source: 'Database italiano CREA / BDA offline',
  };
}

/**
 * Converts a live Open Food Facts Italia product into a CreaFoodItem so users
 * can add any branded supermarket product directly inside the VisualDiary meal composer.
 */
export function openFoodFactsProductToCreaFood(product: OpenFoodFactsProduct): CreaFoodItem {
  const parsedServing = Number((product.servingSize || '').match(/(\d+(?:[.,]\d+)?)/)?.[1]?.replace(',', '.'));
  const portionGrams =
    Number.isFinite(parsedServing) && parsedServing >= 10 && parsedServing <= 400
      ? Math.round(parsedServing)
      : 100;

  const nova: 1 | 2 | 3 | 4 =
    product.novaGroup === 1 || product.novaGroup === 2 || product.novaGroup === 3 || product.novaGroup === 4
      ? product.novaGroup
      : 3;

  const allergenMap: Record<string, string> = {
    gluten: 'glutine',
    wheat: 'glutine',
    milk: 'latte',
    lactose: 'lattosio',
    eggs: 'uova',
    nuts: 'frutta_a_guscio',
    peanuts: 'arachidi',
    soybeans: 'soia',
    fish: 'pesce',
    crustaceans: 'crostacei',
    molluscs: 'molluschi',
    sesame: 'sesamo',
    'sesame seeds': 'sesamo',
    celery: 'sedano',
    mustard: 'senape',
    lupin: 'lupini',
  };

  const mappedAllergens = Array.from(
    new Set(
      product.allergens
        .map((a) => allergenMap[a.toLowerCase()] || a.toLowerCase())
        .filter(Boolean),
    ),
  );

  const labelName = product.brand ? `${product.name} (${product.brand})` : product.name;
  const inferredCategory: CreaFoodItem['category'] =
    nova === 4 || product.sugarsPer100g >= 18
      ? 'Dolci, Condimenti e Bevande'
      : product.proteinPer100g >= 15 && product.carbsPer100g < 15
        ? 'Pesce e Proteine'
        : product.carbsPer100g >= 35
          ? 'Cereali integrali e Pasta'
          : 'Latte e Derivati';

  return {
    id: `off_${product.barcode || normalizeFoodSearchText(labelName).replace(/\s+/g, '_')}`,
    name: labelName,
    category: inferredCategory,
    creaPortionGrams: portionGrams,
    creaPortionLabel: `${portionGrams} g (Open Food Facts)`,
    carbsPer100g: product.carbsPer100g,
    sugarsPer100g: product.sugarsPer100g,
    fiberPer100g: product.fiberPer100g,
    proteinPer100g: product.proteinPer100g,
    fatPer100g: product.fatPer100g,
    saltPer100g: product.saltPer100g,
    glycemicIndex: product.sugarsPer100g >= 15 ? 65 : product.carbsPer100g >= 35 && product.fiberPer100g < 3 ? 62 : 35,
    novaGroup: nova,
    allergens: mappedAllergens,
    frequencyCrea: 'Prodotto da Open Food Facts Italia',
    mindfulTip: product.ingredientsText
      ? `Ingredienti: ${product.ingredientsText.slice(0, 140)}`
      : 'Dati nutrizionali da Open Food Facts Italia.',
  };
}
