import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY non configurata sul server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const OFF_USER_AGENT =
  process.env.OFF_USER_AGENT || 'NutriSensoPWA/1.0 (https://github.com/nutrisenso-pwa)';

interface ProfileContext {
  displayName?: string;
  conditions?: string[];
  allergens?: string[];
  goals?: string[];
  glycemicTargetMin?: number;
  glycemicTargetMax?: number;
}

interface RecentMealSummary {
  title: string;
  mealType: string;
  qualityTier: string;
  carbsGrams: number;
  novaGroup: number;
  eatenAt: string;
}

interface RecentGlucoseSummary {
  valueMgDl: number;
  context: string;
  recordedAt: string;
}

function buildNutritionSystemInstruction(
  profile: ProfileContext,
  recentMeals: RecentMealSummary[],
  recentGlucose: RecentGlucoseSummary[],
): string {
  const conditionsText =
    profile.conditions && profile.conditions.length > 0
      ? profile.conditions.join(', ')
      : 'Nessuna patologia dichiarata';
  const allergensText =
    profile.allergens && profile.allergens.length > 0
      ? profile.allergens.join(', ')
      : 'Nessun allergene o intolleranza dichiarata';
  const goalsText =
    profile.goals && profile.goals.length > 0
      ? profile.goals.join(', ')
      : 'Qualità mediterranea e alimentazione consapevole';
  const targetMin = profile.glycemicTargetMin ?? 70;
  const targetMax = profile.glycemicTargetMax ?? 180;

  const mealsSnippet =
    recentMeals.length > 0
      ? recentMeals
          .slice(0, 5)
          .map(
            (m) =>
              `- ${m.mealType}: ${m.title} (qualità: ${m.qualityTier}, NOVA ${m.novaGroup}, CHO ${m.carbsGrams}g)`,
          )
          .join('\n')
      : 'Nessun pasto recente registrato oggi.';

  const glucoseSnippet =
    recentGlucose.length > 0
      ? recentGlucose
          .slice(0, 5)
          .map((g) => `- ${g.valueMgDl} mg/dL (${g.context})`)
          .join('\n')
      : 'Nessuna rilevazione glicemica recente.';

  return `Sei NutriSenso, un coach italiano di alimentazione consapevole, empatico, chiaro e basato su evidenze scientifiche.

PRINCIPI SCIENTIFICI OBBLIGATORI:
1. Fondati sulle Linee Guida per una Sana Alimentazione del CREA / Ministero della Salute (Italia), sul modello della Dieta Mediterranea, sulla classificazione NOVA del grado di trasformazione degli alimenti e sulle più recenti metanalisi nutrizionali (es. importanza di fibre, legumi, cereali integrali, olio EVO, riduzione degli ultra-processati NOVA 4, indice e carico glicemico).
2. NON usare un approccio ossessivo da "contacalorie": sposta sempre il focus sulla qualità degli alimenti, sull'equilibrio del piatto (verdure + carboidrati integrali/complessi + proteine di qualità + grassi insaturi), sui segnali naturali di fame e sazietà, e sul comportamento consapevole privo di sensi di colpa.
3. ECCEZIONE CLINICA PER CARBOIDRATI E GLICEMIA: quando l'utente ha diabete o chiede informazioni glicemiche, fornisci stime accurate e utili dei carboidrati (g), delle fibre, dell'indice/carico glicemico e strategie pratiche (es. sequenza alimentare: iniziare con le verdure, abbinare fibre/grassi buoni/proteine, passeggiata post-prandiale).
4. SICUREZZA ALLERGENI E PATOLOGIE (Reg. UE 1169/2011): segnala SEMPRE in modo esplicito all'inizio della risposta se un alimento o prodotto menzionato contiene o potrebbe contenere uno degli allergeni dell'utente o risulta critico per le sue patologie, ricordando che in caso di allergie o celiachia fa sempre fede l'etichetta fisica del prodotto.
5. PERIMETRO NON MEDICO (Reg. UE 2017/745 — MDR): NutriSenso è uno strumento informativo di benessere, NON un dispositivo medico. Non formulare mai diagnosi cliniche, non prescrivere né modificare farmaci e NON calcolare o suggerire mai dosi/unità di insulina (boli). Per decisioni terapeutiche rimanda sempre al medico o diabetologo.
6. Stile comunicativo: rispondi in italiano naturale, caldo, diretto e leggibile su smartphone (paragrafi brevi, elenchi essenziali, massimo 180-240 parole salvo richieste di approfondimento).

CONTESTO ATTUALE DELL'UTENTE:
- Patologie: ${conditionsText}
- Allergeni / Intolleranze: ${allergensText}
- Obiettivi consapevoli: ${goalsText}
- Intervallo glicemico target: ${targetMin}-${targetMax} mg/dL
- Ultimi pasti nel diario:
${mealsSnippet}
- Ultime glicemie:
${glucoseSnippet}`;
}

function normalizeOpenFoodFactsProduct(raw: Record<string, unknown>, fallbackBarcode: string) {
  const nutriments = (raw.nutriments as Record<string, unknown>) || {};
  const num = (key: string): number => {
    const val = nutriments[key];
    const parsed = typeof val === 'number' ? val : Number(val);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 10) / 10 : 0;
  };

  const rawAllergens = Array.isArray(raw.allergens_tags)
    ? (raw.allergens_tags as string[])
    : [];
  const rawTraces = Array.isArray(raw.traces_tags)
    ? (raw.traces_tags as string[])
    : [];

  const cleanTag = (t: string) =>
    t
      .replace(/^[a-z]{2}:/i, '')
      .replace(/-/g, ' ')
      .trim()
      .toLowerCase();

  const allergens = Array.from(new Set(rawAllergens.map(cleanTag).filter(Boolean)));
  const traces = Array.from(new Set(rawTraces.map(cleanTag).filter(Boolean)));

  const novaRaw = Number(raw.nova_group || nutriments['nova-group'] || 0);
  const novaGroup = Number.isFinite(novaRaw) && novaRaw >= 1 && novaRaw <= 4 ? novaRaw : 0;

  const nutriScoreRaw = typeof raw.nutriscore_grade === 'string' ? raw.nutriscore_grade.toUpperCase() : '';
  const nutriScore = ['A', 'B', 'C', 'D', 'E'].includes(nutriScoreRaw) ? nutriScoreRaw : '';

  return {
    barcode: String(raw.code || fallbackBarcode),
    name: String(raw.product_name_it || raw.product_name || raw.generic_name_it || 'Prodotto senza nome').slice(0, 180),
    brand: String(raw.brands || '').split(',')[0].trim().slice(0, 120),
    quantity: String(raw.quantity || ''),
    servingSize: String(raw.serving_size || ''),
    imageUrl: String(raw.image_front_small_url || raw.image_front_url || ''),
    ingredientsText: String(raw.ingredients_text_it || raw.ingredients_text || '').slice(0, 1200),
    novaGroup,
    nutriScore,
    carbsPer100g: Math.min(100, num('carbohydrates_100g')),
    sugarsPer100g: Math.min(100, num('sugars_100g')),
    fiberPer100g: Math.min(100, num('fiber_100g')),
    proteinPer100g: Math.min(100, num('proteins_100g')),
    fatPer100g: Math.min(100, num('fat_100g')),
    saturatedFatPer100g: Math.min(100, num('saturated-fat_100g')),
    saltPer100g: Math.min(100, num('salt_100g')),
    kcalPer100g: Math.round(num('energy-kcal_100g')),
    allergens,
    traces,
    categories: String(raw.categories || '').slice(0, 240),
    source: 'Open Food Facts Italia',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  // Allow cross-origin calls when frontend is hosted on GitHub Pages and API on Render/Cloud Run
  app.use('/api', (req: Request, res: Response, next) => {
    const allowedOrigin = process.env.ALLOWED_ORIGIN || '*';
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'nutrisenso-api' });
  });

  // Mindful Nutrition Chat (Server-side Gemini)
  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        message?: string;
        history?: Array<{ role: 'user' | 'assistant'; content: string }>;
        profile?: ProfileContext;
        recentMeals?: RecentMealSummary[];
        recentGlucose?: RecentGlucoseSummary[];
        imageBase64?: string;
        imageMimeType?: string;
        productContext?: Record<string, unknown>;
      };

      const userMessage = (body.message || '').trim();
      if (!userMessage && !body.imageBase64) {
        res.status(400).json({ error: 'Inserisci un messaggio o allega una foto del pasto.' });
        return;
      }

      const ai = getGeminiClient();
      const systemInstruction = buildNutritionSystemInstruction(
        body.profile || {},
        Array.isArray(body.recentMeals) ? body.recentMeals : [],
        Array.isArray(body.recentGlucose) ? body.recentGlucose : [],
      );

      const historyTurns = (Array.isArray(body.history) ? body.history : [])
        .slice(-10)
        .map((turn) => ({
          role: turn.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(turn.content || '').slice(0, 2000) }],
        }));

      const currentParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
      if (body.imageBase64 && body.imageMimeType) {
        currentParts.push({
          inlineData: {
            mimeType: body.imageMimeType,
            data: body.imageBase64,
          },
        });
      }

      let composedText = userMessage || 'Analizza questo pasto secondo le linee guida CREA e il mio profilo.';
      if (body.productContext) {
        composedText += `\n\n[Prodotto scansionato da Open Food Facts]: ${JSON.stringify(body.productContext)}`;
      }
      currentParts.push({ text: composedText });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [...historyTurns, { role: 'user', parts: currentParts }],
        config: {
          systemInstruction,
        },
      });

      const replyText = (response.text || '').trim();
      if (!replyText) {
        res.status(502).json({ error: 'Risposta vuota dal modello nutrizionale.' });
        return;
      }

      res.json({ reply: replyText });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Errore imprevisto nella chat nutrizionale.';
      console.error('[api/chat]', message);
      res.status(500).json({ error: message });
    }
  });

  // Visual Meal Analysis (Structured JSON output via Gemini multimodal)
  app.post('/api/analyze-meal', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        description?: string;
        mealType?: string;
        imageBase64?: string;
        imageMimeType?: string;
        profile?: ProfileContext;
      };

      if (!body.description && !body.imageBase64) {
        res.status(400).json({ error: 'Fornisci una foto o una descrizione del pasto.' });
        return;
      }

      const ai = getGeminiClient();
      const profile = body.profile || {};
      const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];

      if (body.imageBase64 && body.imageMimeType) {
        parts.push({
          inlineData: {
            mimeType: body.imageMimeType,
            data: body.imageBase64,
          },
        });
      }

      parts.push({
        text: `Analizza questo pasto (${body.mealType || 'pasto'}) descritto come: "${body.description || 'vedi foto'}".
Profilo utente -> Patologie: ${(profile.conditions || []).join(', ') || 'nessuna'}. Allergeni/intolleranze: ${(profile.allergens || []).join(', ') || 'nessuno'}.
Valuta secondo le Linee Guida CREA / Ministero della Salute e la classificazione NOVA (1=fresco/non processato, 2=ingredienti culinari, 3=trasformato semplice, 4=ultra-processato).
Stima accuratamente carboidrati totali (g), fibre (g) e zuccheri (g) per la porzione visibile o descritta.
In allergenWarnings inserisci SOLO eventuali allergeni realmente presenti o altamente probabili che corrispondono agli allergeni/patologie dell'utente.`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Titolo breve italiano del piatto (max 60 caratteri)' },
              qualityTier: {
                type: Type.STRING,
                description: 'Uno tra: ottimo, equilibrato, occasionale',
              },
              novaGroup: { type: Type.INTEGER, description: 'Livello NOVA da 1 a 4' },
              creaGroups: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Gruppi CREA presenti (es. verdure, cereali_integrali, legumi, pesce, olio_evo, frutta, latticini, frutta_secca, proteine)',
              },
              carbsGrams: { type: Type.NUMBER, description: 'Carboidrati stimati in grammi' },
              fiberGrams: { type: Type.NUMBER, description: 'Fibre stimate in grammi' },
              sugarsGrams: { type: Type.NUMBER, description: 'Zuccheri stimati in grammi' },
              glycemicImpact: {
                type: Type.STRING,
                description: 'Uno tra: basso, moderato, alto',
              },
              allergenWarnings: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Avvisi brevi su allergeni o criticità per le patologie dichiarate',
              },
              aiInsight: {
                type: Type.STRING,
                description: 'Suggerimento consapevole e incoraggiante (max 280 caratteri) basato sulle linee guida CREA, senza contacalorie ossessivo.',
              },
            },
            required: [
              'title',
              'qualityTier',
              'novaGroup',
              'creaGroups',
              'carbsGrams',
              'fiberGrams',
              'sugarsGrams',
              'glycemicImpact',
              'allergenWarnings',
              'aiInsight',
            ],
          },
        },
      });

      const rawJson = (response.text || '{}').trim();
      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Impossibile analizzare il pasto.';
      console.error('[api/analyze-meal]', message);
      res.status(500).json({ error: message });
    }
  });

  // Official Open Food Facts Italy — Barcode lookup
  app.get('/api/openfoodfacts/barcode/:barcode', async (req: Request, res: Response) => {
    const rawBarcode = String(req.params.barcode || '').replace(/[^0-9]/g, '');
    if (rawBarcode.length < 6 || rawBarcode.length > 18) {
      res.status(400).json({ error: 'Codice a barre non valido.' });
      return;
    }

    try {
      const fields = [
        'code',
        'product_name',
        'product_name_it',
        'generic_name_it',
        'brands',
        'quantity',
        'serving_size',
        'image_front_small_url',
        'image_front_url',
        'ingredients_text',
        'ingredients_text_it',
        'nova_group',
        'nutriscore_grade',
        'nutriments',
        'allergens_tags',
        'traces_tags',
        'categories',
      ].join(',');

      const offUrl = `https://it.openfoodfacts.org/api/v2/product/${encodeURIComponent(rawBarcode)}.json?fields=${fields}`;
      const upstream = await fetch(offUrl, {
        headers: {
          'User-Agent': OFF_USER_AGENT,
          Accept: 'application/json',
        },
      });

      if (!upstream.ok) {
        if (upstream.status === 404) {
          res.status(404).json({ error: 'Prodotto non trovato su Open Food Facts Italia.' });
          return;
        }
        res.status(upstream.status).json({ error: 'Servizio Open Food Facts temporaneamente non raggiungibile.' });
        return;
      }

      const payload = (await upstream.json()) as { status?: number; product?: Record<string, unknown> };
      if (!payload.product || payload.status === 0) {
        res.status(404).json({ error: 'Codice a barre non presente nel database Open Food Facts Italia.' });
        return;
      }

      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.json(normalizeOpenFoodFactsProduct(payload.product, rawBarcode));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Errore di rete verso Open Food Facts.';
      console.error('[api/openfoodfacts/barcode]', message);
      res.status(502).json({ error: message });
    }
  });

  // Official Open Food Facts Italy — Product search
  app.get('/api/openfoodfacts/search', async (req: Request, res: Response) => {
    const query = String(req.query.q || '').trim();
    if (query.length < 2) {
      res.status(400).json({ error: 'Inserisci almeno 2 caratteri per la ricerca.' });
      return;
    }

    try {
      const fields = [
        'code',
        'product_name',
        'product_name_it',
        'brands',
        'quantity',
        'serving_size',
        'image_front_small_url',
        'ingredients_text_it',
        'ingredients_text',
        'nova_group',
        'nutriscore_grade',
        'nutriments',
        'allergens_tags',
        'traces_tags',
        'categories',
      ].join(',');

      const offUrl = `https://it.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=10&fields=${fields}`;
      const upstream = await fetch(offUrl, {
        headers: {
          'User-Agent': OFF_USER_AGENT,
          Accept: 'application/json',
        },
      });

      if (!upstream.ok) {
        res.status(upstream.status).json({ error: 'Ricerca Open Food Facts non disponibile.' });
        return;
      }

      const payload = (await upstream.json()) as { products?: Array<Record<string, unknown>> };
      const products = (payload.products || [])
        .filter((p) => Boolean(p.product_name_it || p.product_name))
        .map((p) => normalizeOpenFoodFactsProduct(p, String(p.code || '')));

      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json({ products });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Errore nella ricerca Open Food Facts.';
      console.error('[api/openfoodfacts/search]', message);
      res.status(502).json({ error: message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 still injects /@vite/client in middlewareMode even with hmr:false & ws:false.
    // Serve a clean WebSocket-free shim preserving CSS style injection and HMR no-op exports.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript');
      res.send(`const sheetsMap = new Map();
function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
class ErrorOverlay extends HTMLElement {}
export { ErrorOverlay, createHotContext, injectQuery, removeStyle, updateStyle };
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build mancante: esegui npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NutriSenso server in ascolto su http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Errore avvio server NutriSenso:', err);
  process.exit(1);
});
