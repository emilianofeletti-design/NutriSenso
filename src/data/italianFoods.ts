import { CATALOG_A_CEREALI_LEGUMI } from './italianFoodsCatalogA';
import { CATALOG_B_VERDURE_FRUTTA } from './italianFoodsCatalogB';
import { CATALOG_C_PROTEINE_LATTICINI } from './italianFoodsCatalogC';
import { CATALOG_D_OLI_DOLCI_BEVANDE } from './italianFoodsCatalogD';
import { CATALOG_E_PIATTI_EXTRA } from './italianFoodsCatalogE';
import { DISH_AND_EXTRA_ITALIAN_FOODS } from './italianFoodsDishes';
import { EXTENDED_ITALIAN_FOODS } from './italianFoodsExtended';
import { stripDiacriticsLower as normalizeAllergenText } from '../services/nutriUtils';
import type { CreaFoodItem, OpenFoodFactsProduct } from '../types/nutrition';

export interface OptionItem {
  id: string;
  label: string;
  description: string;
}

export const HEALTH_CONDITIONS: OptionItem[] = [
  { id: 'diabete_t1', label: 'Diabete Tipo 1', description: 'Conteggio preciso carboidrati (CHO) e curva CGM' },
  { id: 'diabete_t2', label: 'Diabete Tipo 2', description: 'Controllo carico glicemico, fibre e qualità pasti' },
  { id: 'diabete_gestazionale', label: 'Diabete Gestazionale', description: 'Stabilità glicemica post-prandiale e distribuzione pasti' },
  { id: 'insulino_resistenza', label: 'Insulino-resistenza', description: 'Abbinamento carboidrati integrali, fibre e proteine' },
  { id: 'ipertensione', label: 'Ipertensione', description: 'Attenzione al sodio (< 5g sale/giorno, CREA)' },
  { id: 'dislipidemia', label: 'Colesterolo / Dislipidemia', description: 'Focus su grassi insaturi, omega-3 e fibra solubile' },
  { id: 'celiachia', label: 'Celiachia', description: 'Esclusione rigorosa del glutine e contaminazioni' },
];

export const ALLERGEN_CATALOG: Array<{ id: string; label: string; keywords: string[] }> = [
  {
    id: 'glutine',
    label: 'Glutine',
    keywords: [
      'gluten', 'glutine', 'frumento', 'wheat', 'orzo', 'segale', 'farro', 'kamut', 'avena',
      'pasta', 'spaghetti', 'penne', 'lasagne', 'gnocchi', 'pane', 'panino', 'pizza',
      'focaccia', 'piadina', 'fette biscottate', 'cracker', 'grissini', 'biscotti',
      'cornetto', 'brioche', 'seitan', 'couscous',
    ],
  },
  {
    id: 'lattosio',
    label: 'Lattosio',
    keywords: [
      'lactose', 'lattosio', 'latte', 'milk', 'panna', 'siero', 'burro', 'formaggio',
      'mozzarella', 'ricotta', 'stracchino', 'mascarpone', 'yogurt', 'burrata', 'cappuccino',
    ],
  },
  {
    id: 'latte',
    label: 'Proteine del latte',
    keywords: [
      'milk', 'latte', 'caseina', 'whey', 'latticini', 'formaggio', 'yogurt', 'burro',
      'panna', 'mozzarella', 'ricotta', 'parmigiano', 'grana', 'pecorino', 'stracchino',
      'gorgonzola', 'mascarpone', 'burrata', 'scamorza', 'cappuccino',
    ],
  },
  {
    id: 'uova',
    label: 'Uova',
    keywords: [
      'egg', 'eggs', 'uova', 'uovo', 'albume', 'tuorlo', 'frittata', 'omelette',
      'carbonara', 'maionese', 'meringhe', 'tiramisu', 'zabaione',
    ],
  },
  {
    id: 'frutta_a_guscio',
    label: 'Frutta a guscio',
    keywords: [
      'nuts', 'tree nuts', 'noci', 'noce', 'nocciole', 'nocciola', 'mandorle', 'mandorla',
      'pistacchi', 'pistacchio', 'anacardi', 'pinoli', 'pesto', 'pecan', 'macadamia',
      'hazelnut', 'almond', 'walnut',
    ],
  },
  { id: 'arachidi', label: 'Arachidi', keywords: ['peanut', 'peanuts', 'arachidi', 'arachide'] },
  {
    id: 'soia',
    label: 'Soia',
    keywords: [
      'soy', 'soya', 'soybeans', 'soia', 'lecitina di soia',
      'tofu', 'tempeh', 'edamame', 'miso', 'tamari', 'shoyu',
    ],
  },
  {
    id: 'pesce',
    label: 'Pesce',
    keywords: [
      'fish', 'pesce', 'tonno', 'salmone', 'merluzzo', 'acciughe', 'alici', 'sgombro',
      'sardine', 'orata', 'branzino', 'spigola', 'sogliola', 'baccala', 'trota', 'platessa',
    ],
  },
  {
    id: 'crostacei',
    label: 'Crostacei',
    keywords: ['crustaceans', 'crostacei', 'gamberi', 'gamberetti', 'granchio', 'aragosta', 'scampi', 'mazzancolle', 'astice'],
  },
  { id: 'sesamo', label: 'Sesamo', keywords: ['sesame', 'sesamo', 'tahina'] },
  { id: 'sedano', label: 'Sedano', keywords: ['celery', 'sedano'] },
  { id: 'senape', label: 'Senape', keywords: ['mustard', 'senape'] },
  {
    id: 'molluschi',
    label: 'Molluschi',
    keywords: ['molluscs', 'molluschi', 'cozze', 'vongole', 'calamari', 'polpo', 'seppie', 'ostriche', 'totani', 'capesante'],
  },
  { id: 'lupini', label: 'Lupini', keywords: ['lupin', 'lupini', 'farina di lupini'] },
  { id: 'solfiti', label: 'Anidride solforosa e solfiti', keywords: ['sulphites', 'sulfites', 'solfiti', 'anidride solforosa'] },
];

/**
 * Word-boundary & negation-aware allergen matcher shared by Meal Evaluator and Barcode Scanner.
 * Respects explicit "senza glutine" / "senza lattosio" and plant-based milks ("latte di soia/avena/mandorla").
 */
export function matchesAllergenKeywordsInText(
  rawText: string,
  allergenId: string,
  keywords: string[],
): boolean {
  if (!rawText) return false;
  let norm = normalizeAllergenText(rawText);

  if (allergenId === 'glutine') {
    if (/\b(senza\s+glutine|gluten[\s-]*free|privo\s+di\s+glutine)\b/.test(norm)) {
      return false;
    }
    norm = norm.replace(
      /\b(?:pasta|spaghetti|penne|fusilli|tagliatelle|pane|cracker|crackers|pizza|biscotti|farina)\s+(?:100%\s+)?(?:di|con|al|alla|ai)?\s*(?:farina\s+di\s+)?(?:legumi|lenticchie(?:\s+rosse)?|ceci|piselli|riso(?:\s+integrale)?|mais|quinoa|grano\s+saraceno|castagne|mandorle|lupini|soia|teff|sorgo|patate)\b/g,
      'neutro',
    );
  }
  if (allergenId === 'lattosio' && /\b(senza\s+lattosio|lactose[\s-]*free|delattosat[oaie]|privo\s+di\s+lattosio)\b/.test(norm)) {
    return false;
  }
  if (allergenId === 'latte' || allergenId === 'lattosio') {
    const dairyToken = '(?:panna|burro|latte|formaggio|latticini|mozzarella|parmigiano|grana|pecorino|ricotta|yogurt|mascarpone|stracchino)';
    norm = norm
      .replace(
        new RegExp(`\\b(?:senza|privo\\s+di|no)\\s+${dairyToken}(?:\\s*(?:,|\\be\\b|\\bed\\b|\\bo\\b)\\s*${dairyToken})*\\b`, 'g'),
        'neutro',
      )
      .replace(
        /\b(?:latte|bevanda)\s+(?:di|d['’])\s*(?:soia|avena|riso|mandorl[ae]|cocco|nocciol[ae]|canapa|piselli|miglio|quinoa|farro|anacardi|pistacchi[o]?|kamut)\b/g,
        'bevandavegetale',
      )
      .replace(
        /\byogurt\s+(?:di|d['’]|al)\s*(?:soia|avena|cocco|mandorl[ae]|riso)\b/g,
        'yogurtvegetale',
      )
      .replace(
        /\bpanna\s+(?:vegetale|di\s+soia|di\s+avena|di\s+riso|di\s+cocco)\b/g,
        'pannavegetale',
      )
      .replace(
        /\bburro\s+(?:di|d['’])\s*(?:arachid[ei]|mandorl[ae]|nocciol[ae]|sesamo|cacao|soia|anacardi|pistacchi[o]?|karite)\b/g,
        'cremavegetale',
      );
  }
  if (allergenId === 'frutta_a_guscio') {
    const nutToken = '(?:frutta\\s+a\\s+guscio|noci|noce|mandorl[ae]|nocciol[ae]|pistacch[io]|pinoli|anacardi|pesto)';
    norm = norm
      .replace(/\bpesc[ae]\s+noc[ei]\b/g, 'nettarina')
      .replace(/\bnoce\s+moscata\b/g, 'spezia')
      .replace(new RegExp(`\\b(?:senza|privo\\s+di|no)\\s+${nutToken}(?:\\s*(?:,|\\be\\b|\\bed\\b|\\bo\\b)\\s*${nutToken})*\\b`, 'g'), 'neutro');
  }
  if (allergenId === 'uova') {
    norm = norm.replace(/\b(?:senza|privo\s+di|no)\s+(?:uova|uovo|maionese)(?:\s*(?:,|\be\b|\bed\b|\bo\b)\s*(?:uova|uovo|maionese))*\b/g, 'neutro');
  }
  if (allergenId === 'soia') {
    norm = norm.replace(/\b(?:senza|privo\s+di|no)\s+(?:soia|tofu|edamame)\b/g, 'neutro');
  }
  if (allergenId === 'pesce') {
    norm = norm.replace(/\b(?:senza|privo\s+di|no)\s+pesce\b/g, 'neutro');
  }
  if (allergenId === 'arachidi') {
    norm = norm.replace(/\b(?:senza|privo\s+di|no)\s+arachid[ei]\b/g, 'neutro');
  }
  if (allergenId === 'sesamo') {
    norm = norm.replace(/\b(?:senza|privo\s+di|no)\s+(?:sesamo|tahina)\b/g, 'neutro');
  }
  if (allergenId === 'sedano') {
    norm = norm.replace(/\b(?:senza|privo\s+di|no)\s+sedano\b/g, 'neutro');
  }
  if (allergenId === 'senape') {
    norm = norm.replace(/\b(?:senza|privo\s+di|no)\s+senape\b/g, 'neutro');
  }
  if (allergenId === 'crostacei') {
    norm = norm.replace(/\b(?:senza|privo\s+di|no)\s+crostacei\b/g, 'neutro');
  }
  if (allergenId === 'molluschi') {
    norm = norm.replace(/\b(?:senza|privo\s+di|no)\s+molluschi\b/g, 'neutro');
  }
  if (allergenId === 'lupini') {
    norm = norm.replace(/\b(?:senza|privo\s+di|no)\s+lupini\b/g, 'neutro');
  }
  if (allergenId === 'solfiti') {
    norm = norm.replace(/\b(?:senza|privo\s+di|no)\s+solfiti\b/g, 'neutro');
  }

  return keywords.some((kw) => {
    const escaped = normalizeAllergenText(kw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`).test(norm);
  });
}

export const MINDFUL_GOALS: OptionItem[] = [
  { id: 'qualita_mediterranea', label: 'Qualità Mediterranea (CREA)', description: 'Più vegetali, legumi, cereali integrali e olio EVO' },
  { id: 'stabilita_glicemica', label: 'Stabilità Glicemica', description: 'Ridurre i picchi post-prandiali con pasti bilanciati' },
  { id: 'gestione_peso', label: 'Gestione del Peso / Sovrappeso', description: 'Calo graduale e sostenibile con stima facoltativa delle kcal' },
  { id: 'controllo_pressione', label: 'Monitoraggio Pressione', description: 'Registra periodicamente la pressione arteriosa e limita il sale' },
  { id: 'meno_ultraprocessati', label: 'Meno Ultra-processati (NOVA 4)', description: 'Preferire ingredienti semplici e ricette casalinghe' },
  { id: 'ascolto_sazieta', label: 'Ascolto di Fame e Sazietà', description: 'Mangiare con calma riconoscendo i segnali del corpo' },
  { id: 'piu_fibre', label: 'Almeno 25-30g di Fibre al giorno', description: 'Supporto al microbiota e rilascio graduale di energia' },
];

export const MINDFUL_CONTEXTS = [
  { id: 'fame_fisica', label: 'Fame fisica' },
  { id: 'piacere', label: 'Piacere e gusto' },
  { id: 'convivialita', label: 'Convivialità' },
  { id: 'fretta', label: 'Pasto veloce' },
  { id: 'stress', label: 'Stress o stanchezza' },
] as const;

export const CREA_GROUP_LABELS: Record<string, string> = {
  verdure: 'Verdure e ortaggi',
  cereali_integrali: 'Cereali integrali',
  amidi_raffinati: 'Cereali raffinati / Patate',
  legumi: 'Legumi',
  pesce: 'Pesce azzurro / mare',
  olio_evo: 'Olio EVO',
  frutta: 'Frutta fresca',
  latticini: 'Latte e derivati',
  frutta_secca: 'Frutta secca / semi',
  proteine: 'Proteine magre',
  dolci_snack: 'Dolci / Alimenti occasionali',
};

/**
 * Curated offline nutritional reference table using public-domain / open-data reference values
 * (USDA FoodData Central CC0 1.0 / Open Food Facts ODbL 1.0), paired with portion sizes and
 * mindful guidance inspired by Linee Guida per una Sana Alimentazione (CREA / Ministero della Salute).
 */
export const OFFLINE_CREA_FOODS: CreaFoodItem[] = [
  // Cereali integrali e Pasta
  {
    id: 'farro_integrale',
    name: 'Farro integrale in chicchi (crudo)',
    category: 'Cereali integrali e Pasta',
    creaPortionGrams: 80,
    creaPortionLabel: '80 g crudo',
    carbsPer100g: 67.1,
    sugarsPer100g: 2.1,
    fiberPer100g: 6.8,
    proteinPer100g: 15.1,
    fatPer100g: 2.5,
    glycemicIndex: 45,
    novaGroup: 1,
    allergens: ['glutine'],
    frequencyCrea: 'Ogni giorno (1-2 porzioni di cereali integrali)',
    mindfulTip: 'Ottima alternativa alla pasta raffinata: la cottura al dente preserva un indice glicemico basso.',
  },
  {
    id: 'pasta_semola_integrale',
    name: 'Pasta di semola integrale (cruda)',
    aliases: ['pasta integrale', 'spaghetti integrali', 'penne integrali'],
    category: 'Cereali integrali e Pasta',
    creaPortionGrams: 80,
    creaPortionLabel: '80 g cruda',
    carbsPer100g: 66.2,
    sugarsPer100g: 3.1,
    fiberPer100g: 7.5,
    proteinPer100g: 13.4,
    fatPer100g: 2.2,
    glycemicIndex: 42,
    novaGroup: 1,
    allergens: ['glutine'],
    frequencyCrea: 'Ogni giorno, preferendo la cottura al dente',
    mindfulTip: 'Abbinala sempre a una generosa porzione di verdure e un filo di olio EVO per modulare la curva glicemica.',
  },
  {
    id: 'riso_venere_integrale',
    name: 'Riso integrale / Venere (crudo)',
    category: 'Cereali integrali e Pasta',
    creaPortionGrams: 80,
    creaPortionLabel: '80 g crudo',
    carbsPer100g: 74.0,
    sugarsPer100g: 0.9,
    fiberPer100g: 3.8,
    proteinPer100g: 7.5,
    fatPer100g: 2.8,
    glycemicIndex: 50,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: '2-3 volte a settimana (naturalmente senza glutine)',
    mindfulTip: 'Ricco di antociani antiossidanti; raffreddato per insalate di riso sviluppa amido resistente.',
  },
  {
    id: 'avena_fiocchi',
    name: 'Fiocchi di avena integrali',
    category: 'Cereali integrali e Pasta',
    creaPortionGrams: 40,
    creaPortionLabel: '40 g (4 cucchiai)',
    carbsPer100g: 60.7,
    sugarsPer100g: 1.1,
    fiberPer100g: 9.7,
    proteinPer100g: 13.5,
    fatPer100g: 6.9,
    glycemicIndex: 45,
    novaGroup: 1,
    allergens: ['glutine'],
    frequencyCrea: 'Ideale a colazione quotidiana',
    mindfulTip: 'I beta-glucani dell’avena rallentano l’assorbimento del glucosio e migliorano il profilo lipidico.',
  },
  {
    id: 'pane_integrale_lievito_madre',
    name: 'Pane integrale a lievitazione naturale',
    category: 'Cereali integrali e Pasta',
    creaPortionGrams: 50,
    creaPortionLabel: '50 g (1 fetta media)',
    carbsPer100g: 45.2,
    sugarsPer100g: 2.3,
    fiberPer100g: 6.5,
    proteinPer100g: 8.8,
    fatPer100g: 1.8,
    glycemicIndex: 52,
    novaGroup: 3,
    allergens: ['glutine'],
    saltPer100g: 1.1,
    frequencyCrea: '1-2 porzioni al giorno secondo fabbisogno',
    mindfulTip: 'La fermentazione con lievito madre riduce leggermente la risposta glicemica rispetto al pane industriale.',
  },
  {
    id: 'grano_saraceno',
    name: 'Grano saraceno in chicchi (crudo)',
    category: 'Cereali integrali e Pasta',
    creaPortionGrams: 80,
    creaPortionLabel: '80 g crudo',
    carbsPer100g: 62.5,
    sugarsPer100g: 1.4,
    fiberPer100g: 10.0,
    proteinPer100g: 12.4,
    fatPer100g: 3.3,
    glycemicIndex: 45,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: 'Ottima alternativa senza glutine',
    mindfulTip: 'Pseudocereale ricchissimo di rutina e fibra: sazia a lungo con impatto glicemico contenuto.',
  },
  {
    id: 'pasta_semola_classica',
    name: 'Pasta di semola classica (cruda)',
    aliases: ['pasta', 'spaghetti', 'penne', 'fusilli', 'rigatoni', 'maccheroni'],
    category: 'Cereali integrali e Pasta',
    creaPortionGrams: 80,
    creaPortionLabel: '80 g cruda (~180 g cotta)',
    carbsPer100g: 71.2,
    sugarsPer100g: 2.8,
    fiberPer100g: 3.0,
    proteinPer100g: 12.5,
    fatPer100g: 1.5,
    glycemicIndex: 55,
    novaGroup: 1,
    allergens: ['glutine'],
    frequencyCrea: 'Meglio alternarla con la versione integrale, cotta al dente',
    mindfulTip: 'Con il diabete è molto utile iniziare il pasto con un contorno di verdure e cuocerla bene al dente.',
  },
  {
    id: 'patate_lesse',
    name: 'Patate lesse o al forno (fonte di amido)',
    category: 'Cereali integrali e Pasta',
    creaPortionGrams: 200,
    creaPortionLabel: '200 g (2 patate medie)',
    carbsPer100g: 17.0,
    sugarsPer100g: 0.8,
    fiberPer100g: 1.8,
    proteinPer100g: 2.0,
    fatPer100g: 0.1,
    glycemicIndex: 75,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: '1–2 volte a settimana al posto di pane o pasta (CREA)',
    mindfulTip: 'Per la glicemia sostituiscono il pane o la pasta, non sono una verdura: raffreddate in insalata hanno impatto più dolce.',
  },
  // Legumi
  {
    id: 'ceci_cotti',
    name: 'Ceci lessati (al naturale)',
    category: 'Legumi',
    creaPortionGrams: 150,
    creaPortionLabel: '150 g cotti (50 g secchi)',
    carbsPer100g: 18.9,
    sugarsPer100g: 1.3,
    fiberPer100g: 5.8,
    proteinPer100g: 7.0,
    fatPer100g: 2.4,
    glycemicIndex: 28,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: 'Almeno 3-4 volte a settimana (CREA)',
    mindfulTip: 'Tra i migliori alleati per il controllo glicemico: rilascio lentissimo e grande sazietà.',
  },
  {
    id: 'lenticchie_cotte',
    name: 'Lenticchie lessate',
    category: 'Legumi',
    creaPortionGrams: 150,
    creaPortionLabel: '150 g cotte (50 g secche)',
    carbsPer100g: 16.3,
    sugarsPer100g: 0.7,
    fiberPer100g: 5.1,
    proteinPer100g: 6.9,
    fatPer100g: 0.4,
    glycemicIndex: 25,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: 'Almeno 3-4 volte a settimana',
    mindfulTip: 'Abbinale a limone o pomodorini (vitamina C) per aumentare la biodisponibilità del ferro vegetale.',
  },
  {
    id: 'fagioli_cannellini',
    name: 'Fagioli cannellini cotti',
    category: 'Legumi',
    creaPortionGrams: 150,
    creaPortionLabel: '150 g cotti',
    carbsPer100g: 17.5,
    sugarsPer100g: 0.9,
    fiberPer100g: 6.4,
    proteinPer100g: 7.4,
    fatPer100g: 0.5,
    glycemicIndex: 28,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: '3-4 volte a settimana',
    mindfulTip: 'Se in barattolo, sciacquali bene sotto acqua corrente per ridurre di oltre il 35% il sodio residuo.',
  },
  // Verdure e Ortaggi
  {
    id: 'broccoli_vapore',
    name: 'Broccoli freschi',
    category: 'Verdure e Ortaggi',
    creaPortionGrams: 200,
    creaPortionLabel: '200 g (1 piatto abbondante)',
    carbsPer100g: 3.1,
    sugarsPer100g: 1.5,
    fiberPer100g: 3.1,
    proteinPer100g: 3.0,
    fatPer100g: 0.4,
    glycemicIndex: 15,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: '2-3 porzioni di verdura ogni giorno',
    mindfulTip: 'Iniziare il pasto con verdure ricche di fibra abbatte significativamente il picco glicemico dei carboidrati successivi.',
  },
  {
    id: 'finocchi_crudi',
    name: 'Finocchi freschi',
    category: 'Verdure e Ortaggi',
    creaPortionGrams: 200,
    creaPortionLabel: '200 g',
    carbsPer100g: 1.8,
    sugarsPer100g: 1.4,
    fiberPer100g: 2.8,
    proteinPer100g: 1.2,
    fatPer100g: 0.2,
    glycemicIndex: 15,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: 'Ogni giorno',
    mindfulTip: 'Croccanti e aromatici: favoriscono una masticazione più lenta e una sazietà più precoce.',
  },
  {
    id: 'pomodori_datterini',
    name: 'Pomodori datterini / ciliegini',
    category: 'Verdure e Ortaggi',
    creaPortionGrams: 200,
    creaPortionLabel: '200 g',
    carbsPer100g: 3.5,
    sugarsPer100g: 3.2,
    fiberPer100g: 1.6,
    proteinPer100g: 1.1,
    fatPer100g: 0.2,
    glycemicIndex: 15,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: 'Ogni giorno in stagione',
    mindfulTip: 'Il licopene viene assorbito molto meglio se condito con olio extravergine di oliva.',
  },
  {
    id: 'rucola_insalata',
    name: 'Rucola e insalate a foglia verde',
    category: 'Verdure e Ortaggi',
    creaPortionGrams: 80,
    creaPortionLabel: '80 g (1 ciotola colma)',
    carbsPer100g: 2.1,
    sugarsPer100g: 1.2,
    fiberPer100g: 1.9,
    proteinPer100g: 2.6,
    fatPer100g: 0.5,
    glycemicIndex: 10,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: 'Ad ogni pasto principale',
    mindfulTip: 'Apporta folati, vitamina K e volume gastrico con impatto glicemico praticamente nullo.',
  },
  {
    id: 'zucchine_fresche',
    name: 'Zucchine fresche (grigliate o in padella)',
    category: 'Verdure e Ortaggi',
    creaPortionGrams: 200,
    creaPortionLabel: '200 g (1 porzione)',
    carbsPer100g: 2.4,
    sugarsPer100g: 1.9,
    fiberPer100g: 1.2,
    proteinPer100g: 1.3,
    fatPer100g: 0.2,
    glycemicIndex: 15,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: 'Ogni giorno tra le verdure di stagione',
    mindfulTip: 'Leggerissime, ricche di acqua e potassio: danno volume e sazietà con pochissime calorie.',
  },
  // Frutta fresca
  {
    id: 'mela_con_buccia',
    name: 'Mela fresca con buccia',
    category: 'Frutta fresca',
    creaPortionGrams: 150,
    creaPortionLabel: '150 g (1 mela media)',
    carbsPer100g: 11.4,
    sugarsPer100g: 10.3,
    fiberPer100g: 2.4,
    proteinPer100g: 0.3,
    fatPer100g: 0.1,
    glycemicIndex: 36,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: '2-3 porzioni di frutta al giorno',
    mindfulTip: 'La pectina nella buccia modera l’assorbimento degli zuccheri; ottima con 3-4 mandorle.',
  },
  {
    id: 'frutti_di_bosco',
    name: 'Mirtilli e frutti di bosco',
    category: 'Frutta fresca',
    creaPortionGrams: 150,
    creaPortionLabel: '150 g (1 coppetta)',
    carbsPer100g: 9.1,
    sugarsPer100g: 7.4,
    fiberPer100g: 3.1,
    proteinPer100g: 0.8,
    fatPer100g: 0.3,
    glycemicIndex: 25,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: 'Ogni giorno tra le porzioni di frutta',
    mindfulTip: 'Bassissimo carico glicemico e altissima concentrazione di polifenoli protettivi.',
  },
  {
    id: 'arancia_fresca',
    name: 'Arancia fresca (a spicchi)',
    category: 'Frutta fresca',
    creaPortionGrams: 150,
    creaPortionLabel: '150 g (1 frutto medio)',
    carbsPer100g: 8.8,
    sugarsPer100g: 7.8,
    fiberPer100g: 2.2,
    proteinPer100g: 0.9,
    fatPer100g: 0.2,
    glycemicIndex: 35,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: 'Preferire il frutto intero alla spremuta',
    mindfulTip: 'Mangiare il frutto intero anziché spremerlo mantiene intatte le fibre che proteggono la glicemia.',
  },
  // Pesce e Proteine
  {
    id: 'sgombro_fresco',
    name: 'Sgombro (pesce azzurro)',
    category: 'Pesce e Proteine',
    creaPortionGrams: 150,
    creaPortionLabel: '150 g filetto',
    carbsPer100g: 0.5,
    sugarsPer100g: 0.0,
    fiberPer100g: 0.0,
    proteinPer100g: 19.0,
    fatPer100g: 11.1,
    glycemicIndex: 0,
    novaGroup: 1,
    allergens: ['pesce'],
    frequencyCrea: '2-3 volte a settimana (pesce azzurro CREA)',
    mindfulTip: 'Fonte eccellente di EPA e DHA (omega-3) antinfiammatori e sostenibile nel Mediterraneo.',
  },
  {
    id: 'branzino_orata',
    name: 'Branzino / Orata al forno',
    aliases: ['spigola', 'branzino', 'orata', 'pesce bianco'],
    category: 'Pesce e Proteine',
    creaPortionGrams: 150,
    creaPortionLabel: '150 g filetto',
    carbsPer100g: 0.6,
    sugarsPer100g: 0.0,
    fiberPer100g: 0.0,
    proteinPer100g: 18.5,
    fatPer100g: 3.8,
    glycemicIndex: 0,
    novaGroup: 1,
    allergens: ['pesce'],
    frequencyCrea: '2-3 volte a settimana',
    mindfulTip: 'Proteine ad alto valore biologico e grassi insaturi, facilmente digeribile anche a cena.',
  },
  {
    id: 'uova_gallina',
    name: 'Uova fresche di gallina',
    category: 'Pesce e Proteine',
    creaPortionGrams: 55,
    creaPortionLabel: '1 uovo medio (55 g)',
    carbsPer100g: 0.7,
    sugarsPer100g: 0.4,
    fiberPer100g: 0.0,
    proteinPer100g: 12.6,
    fatPer100g: 9.5,
    glycemicIndex: 0,
    novaGroup: 1,
    allergens: ['uova'],
    frequencyCrea: '2-4 uova a settimana secondo CREA',
    mindfulTip: 'Ottimo potere saziante grazie a proteine complete e colina; impatto glicemico nullo.',
  },
  {
    id: 'petto_pollo_tacchino',
    name: 'Petto di pollo / tacchino',
    category: 'Pesce e Proteine',
    creaPortionGrams: 100,
    creaPortionLabel: '100 g',
    carbsPer100g: 0.0,
    sugarsPer100g: 0.0,
    fiberPer100g: 0.0,
    proteinPer100g: 23.3,
    fatPer100g: 1.2,
    glycemicIndex: 0,
    novaGroup: 1,
    allergens: [],
    frequencyCrea: '1-2 volte a settimana (carni bianche)',
    mindfulTip: 'Preferisci cotture delicate con erbe aromatiche, limone e olio EVO a crudo.',
  },
  // Latte e Derivati
  {
    id: 'yogurt_greco_bianco',
    name: 'Yogurt greco bianco al naturale (2% grassi)',
    category: 'Latte e Derivati',
    creaPortionGrams: 150,
    creaPortionLabel: '150 g (1 vasetto)',
    carbsPer100g: 3.6,
    sugarsPer100g: 3.6,
    fiberPer100g: 0.0,
    proteinPer100g: 9.9,
    fatPer100g: 2.0,
    glycemicIndex: 15,
    novaGroup: 1,
    allergens: ['latte', 'lattosio'],
    frequencyCrea: '1-2 porzioni di latte/yogurt al giorno',
    mindfulTip: 'Sceglilo sempre bianco senza zuccheri aggiunti e dolcificalo naturalmente con frutta fresca o cannella.',
  },
  {
    id: 'yogurt_senza_lattosio',
    name: 'Yogurt bianco al naturale senza lattosio',
    category: 'Latte e Derivati',
    creaPortionGrams: 125,
    creaPortionLabel: '125 g (1 vasetto)',
    carbsPer100g: 4.1,
    sugarsPer100g: 4.1,
    fiberPer100g: 0.0,
    proteinPer100g: 4.5,
    fatPer100g: 1.8,
    glycemicIndex: 20,
    novaGroup: 1,
    allergens: ['latte'],
    frequencyCrea: '1-2 porzioni al giorno (adatto per intolleranza al lattosio)',
    mindfulTip: 'Alta digeribilità senza zuccheri aggiunti: perfetto con 4–5 noci o un frutto fresco.',
  },
  {
    id: 'parmigiano_reggiano',
    name: 'Parmigiano Reggiano DOP (stagionato 24+ mesi)',
    aliases: ['parmigiano', 'grana', 'grana padano'],
    category: 'Latte e Derivati',
    creaPortionGrams: 30,
    creaPortionLabel: '30 g (o 10 g grattugiato)',
    carbsPer100g: 0.0,
    sugarsPer100g: 0.0,
    fiberPer100g: 0.0,
    proteinPer100g: 32.4,
    fatPer100g: 28.4,
    saltPer100g: 1.6,
    glycemicIndex: 0,
    novaGroup: 3,
    allergens: ['latte'],
    frequencyCrea: '2-3 volte a settimana come secondo (50g) o condimento moderato',
    mindfulTip: 'Naturalmente privo di lattosio grazie alla lunga stagionatura; modera le quantità se soffri di ipertensione.',
  },
  {
    id: 'ricotta_vaccina',
    name: 'Ricotta vaccina fresca',
    category: 'Latte e Derivati',
    creaPortionGrams: 100,
    creaPortionLabel: '100 g',
    carbsPer100g: 3.5,
    sugarsPer100g: 3.5,
    fiberPer100g: 0.0,
    proteinPer100g: 8.8,
    fatPer100g: 10.9,
    glycemicIndex: 25,
    novaGroup: 1,
    allergens: ['latte', 'lattosio'],
    frequencyCrea: 'Tra i latticini freschi 2-3 volte a settimana',
    mindfulTip: 'Sieroproteine ad alta digeribilità e minor contenuto di sale rispetto ai formaggi stagionati.',
  },
  // Olio e Frutta secca
  {
    id: 'olio_evo',
    name: 'Olio Extravergine di Oliva (EVO)',
    aliases: ['olio evo', 'olio extravergine', 'olio d oliva', 'evo'],
    category: 'Olio e Frutta secca',
    creaPortionGrams: 10,
    creaPortionLabel: '10 g (1 cucchiaio)',
    carbsPer100g: 0.0,
    sugarsPer100g: 0.0,
    fiberPer100g: 0.0,
    proteinPer100g: 0.0,
    fatPer100g: 99.9,
    glycemicIndex: 0,
    novaGroup: 2,
    allergens: [],
    frequencyCrea: '3-4 cucchiai al giorno (pilastro Mediterraneo)',
    mindfulTip: 'I polifenoli e l’acido oleico proteggono il sistema cardiovascolare e smorzano la risposta glicemica del pasto.',
  },
  {
    id: 'noci_sgusciate',
    name: 'Noci secche al naturale',
    category: 'Olio e Frutta secca',
    creaPortionGrams: 30,
    creaPortionLabel: '30 g (circa 6-7 noci)',
    carbsPer100g: 5.1,
    sugarsPer100g: 2.6,
    fiberPer100g: 6.2,
    proteinPer100g: 14.3,
    fatPer100g: 68.1,
    glycemicIndex: 15,
    novaGroup: 1,
    allergens: ['frutta_a_guscio'],
    frequencyCrea: '1 porzione (30g) al giorno, non salata',
    mindfulTip: 'Spuntino ideale insieme a un frutto fresco: fonte vegetale di acido alfa-linolenico (omega-3).',
  },
  {
    id: 'mandorle_naturali',
    name: 'Mandorle dolci con pellicina',
    category: 'Olio e Frutta secca',
    creaPortionGrams: 30,
    creaPortionLabel: '30 g (circa 20 mandorle)',
    carbsPer100g: 4.6,
    sugarsPer100g: 3.7,
    fiberPer100g: 12.7,
    proteinPer100g: 22.0,
    fatPer100g: 55.3,
    glycemicIndex: 15,
    novaGroup: 1,
    allergens: ['frutta_a_guscio'],
    frequencyCrea: '1 porzione al giorno',
    mindfulTip: 'Ricche di vitamina E, magnesio e fibre: masticarle lentamente calma la fame nervosa.',
  },
  ...EXTENDED_ITALIAN_FOODS,
  ...DISH_AND_EXTRA_ITALIAN_FOODS,
  ...CATALOG_A_CEREALI_LEGUMI,
  ...CATALOG_B_VERDURE_FRUTTA,
  ...CATALOG_C_PROTEINE_LATTICINI,
  ...CATALOG_D_OLI_DOLCI_BEVANDE,
  ...CATALOG_E_PIATTI_EXTRA,
];

/**
 * Common Italian supermarket barcodes for rapid testing and offline fallback
 * when querying Open Food Facts Italia.
 */
export const QUICK_ITALIAN_BARCODES: Array<{
  barcode: string;
  label: string;
  fallback: OpenFoodFactsProduct;
}> = [
  {
    barcode: '8076809513753',
    label: 'Barilla Pesto alla Genovese',
    fallback: {
      barcode: '8076809513753',
      name: 'Pesto alla genovese',
      brand: 'Barilla',
      quantity: '190 g',
      servingSize: '47.5 g',
      imageUrl: '',
      ingredientsText: 'Olio di semi di girasole, basilico fresco 30%, anacardi, Parmigiano Reggiano DOP 5% (latte), fibra di mais, siero di latte in polvere, sale, proteine del latte, olio extravergine di oliva.',
      novaGroup: 4,
      nutriScore: 'D',
      carbsPer100g: 11.0,
      sugarsPer100g: 5.5,
      fiberPer100g: 2.5,
      proteinPer100g: 4.7,
      fatPer100g: 44.0,
      saturatedFatPer100g: 5.2,
      saltPer100g: 3.25,
      kcalPer100g: 464,
      allergens: ['milk', 'nuts'],
      traces: ['nuts'],
      categories: 'Pesto e salse',
      source: 'Cache locale Open Food Facts Italia',
    },
  },
  {
    barcode: '5201054020265',
    label: 'Fage Total 0% Yogurt Greco',
    fallback: {
      barcode: '5201054020265',
      name: 'Total 0% Yogurt Greco Naturale',
      brand: 'Fage',
      quantity: '170 g',
      servingSize: '170 g',
      imageUrl: '',
      ingredientsText: 'Latte scremato pastorizzato, fermenti lattici vivi.',
      novaGroup: 1,
      nutriScore: 'A',
      carbsPer100g: 3.0,
      sugarsPer100g: 3.0,
      fiberPer100g: 0,
      proteinPer100g: 10.3,
      fatPer100g: 0,
      saturatedFatPer100g: 0,
      saltPer100g: 0.1,
      kcalPer100g: 54,
      allergens: ['milk'],
      traces: [],
      categories: 'Yogurt greco naturale',
      source: 'Cache locale Open Food Facts Italia',
    },
  },
  {
    barcode: '8076809545495',
    label: 'Mulino Bianco Fette Integrali',
    fallback: {
      barcode: '8076809545495',
      name: 'Fette Biscottate Integrali',
      brand: 'Mulino Bianco',
      quantity: '315 g',
      servingSize: '32 g',
      imageUrl: '',
      ingredientsText: 'Farina integrale di grano tenero, olio di girasole, lievito, zucchero, estratto di malto d’orzo e mais, sale.',
      novaGroup: 4,
      nutriScore: 'B',
      carbsPer100g: 65.5,
      sugarsPer100g: 6.0,
      fiberPer100g: 8.0,
      proteinPer100g: 12.5,
      fatPer100g: 6.8,
      saturatedFatPer100g: 0.8,
      saltPer100g: 1.15,
      kcalPer100g: 389,
      allergens: ['gluten'],
      traces: ['nuts', 'milk', 'sesame', 'soybeans', 'eggs'],
      categories: 'Fette biscottate integrali',
      source: 'Cache locale Open Food Facts Italia',
    },
  },
  {
    barcode: '8000500310427',
    label: 'Nutella Biscuits (test alert)',
    fallback: {
      barcode: '8000500310427',
      name: 'Nutella Biscuits',
      brand: 'Ferrero',
      quantity: '304 g',
      servingSize: '13.8 g',
      imageUrl: '',
      ingredientsText: 'Crema spalmabile alle nocciole e al cacao (zucchero, olio di palma, nocciole 13%, latte scremato in polvere, cacao magro, lecitine di soia, vanillina), farina di frumento, grassi vegetali, zucchero di canna, lattosio, crusca di frumento.',
      novaGroup: 4,
      nutriScore: 'E',
      carbsPer100g: 63.3,
      sugarsPer100g: 35.8,
      fiberPer100g: 3.1,
      proteinPer100g: 7.9,
      fatPer100g: 24.8,
      saturatedFatPer100g: 11.5,
      saltPer100g: 0.55,
      kcalPer100g: 515,
      allergens: ['gluten', 'milk', 'nuts', 'soybeans'],
      traces: [],
      categories: 'Biscotti farciti',
      source: 'Cache locale Open Food Facts Italia',
    },
  },
];

/**
 * Evaluates personalized allergen & clinical alerts for a given product
 * against the user's declared allergens and health conditions.
 */
export function evaluateProductAlerts(
  product: {
    name: string;
    ingredientsText?: string;
    allergens: string[];
    traces?: string[];
    sugarsPer100g: number;
    saltPer100g: number;
    novaGroup: number;
    carbsPer100g: number;
    fiberPer100g: number;
  },
  userAllergens: string[],
  userConditions: string[],
): { critical: string[]; cautions: string[] } {
  const critical: string[] = [];
  const cautions: string[] = [];

  const ingredientsHaystack = [
    product.name,
    product.ingredientsText || '',
  ].join(' ');
  const isExplicitLactoseFree = /\b(senza\s+lattosio|lactose[\s-]*free|delattosat[oaie]|privo\s+di\s+lattosio)\b/i.test(
    normalizeAllergenText(ingredientsHaystack),
  );

  const hasCeliachia = userConditions.includes('celiachia');
  const activeAllergens = new Set(userAllergens);
  if (hasCeliachia) activeAllergens.add('glutine');

  for (const allergenId of activeAllergens) {
    const def = ALLERGEN_CATALOG.find((a) => a.id === allergenId);
    if (!def) continue;
    const matchedDirect =
      !(allergenId === 'lattosio' && isExplicitLactoseFree) &&
      product.allergens.some((tag) =>
        matchesAllergenKeywordsInText(tag, allergenId, def.keywords),
      );
    const matchedTrace =
      !(allergenId === 'lattosio' && isExplicitLactoseFree) &&
      (product.traces || []).some((tag) =>
        matchesAllergenKeywordsInText(tag, allergenId, def.keywords),
      );
    const matchedIngredients = matchesAllergenKeywordsInText(
      ingredientsHaystack,
      allergenId,
      def.keywords,
    );

    if (matchedDirect || matchedIngredients) {
      critical.push(`Allergene rilevato: ${def.label}`);
    } else if (matchedTrace) {
      cautions.push(`Possibili tracce di ${def.label}`);
    }
  }

  const hasDiabetes =
    userConditions.includes('diabete_t1') ||
    userConditions.includes('diabete_t2') ||
    userConditions.includes('diabete_gestazionale') ||
    userConditions.includes('insulino_resistenza');

  if (hasDiabetes) {
    if (product.sugarsPer100g >= 15) {
      critical.push(`Zuccheri elevati (${product.sugarsPer100g}g / 100g): forte impatto glicemico`);
    } else if (product.sugarsPer100g >= 8 && product.fiberPer100g < 3) {
      cautions.push(`Zuccheri moderati (${product.sugarsPer100g}g) con poche fibre (${product.fiberPer100g}g)`);
    }

    // Alert also on refined high-starch foods (e.g. crackers, grissini, white breadsticks) with low fiber
    if (product.carbsPer100g >= 45 && product.fiberPer100g < 4) {
      cautions.push(
        `Carboidrati raffinati elevati (${product.carbsPer100g}g / 100g) con poche fibre (${product.fiberPer100g}g): alza la glicemia velocemente — controlla la porzione e abbinalo a verdure o proteine.`,
      );
    }
  }

  if (userConditions.includes('ipertensione') && product.saltPer100g >= 1.2) {
    critical.push(`Sale elevato (${product.saltPer100g}g / 100g): attenzione per ipertensione`);
  }

  if (product.novaGroup === 4) {
    cautions.push('Alimento ultra-processato (NOVA 4): le linee guida CREA suggeriscono un consumo occasionale.');
  }

  return { critical, cautions };
}
