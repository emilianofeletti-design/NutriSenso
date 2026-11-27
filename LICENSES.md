# Verifica Licenze Software e Banche Dati Alimentari — NutriSenso

Questo documento riassume le licenze verificate di tutte le librerie software incluse nel progetto e le condizioni legali di utilizzo delle banche dati nutrizionali per una distribuzione gratuita su GitHub.

---

## 1. Librerie Software (`package.json`) — 100% Free & Open Source

Tutte le dipendenze installate usano licenze permissive (nessuna licenza GPL virale, nessun SDK a pagamento obbligatorio):

| Pacchetto | Licenza | Distribuzione gratuita GitHub |
| :--- | :--- | :--- |
| `react`, `react-dom` | MIT | Consentita |
| `vite`, `@vitejs/plugin-react`, `vite-plugin-pwa` | MIT | Consentita |
| `tailwindcss`, `@tailwindcss/vite`, `autoprefixer` | MIT | Consentita |
| `express`, `esbuild`, `tsx`, `eslint` | MIT | Consentita |
| `recharts`, `motion` | MIT | Consentita |
| `lucide-react` | ISC | Consentita |
| `dotenv` | BSD-2-Clause | Consentita |
| `firebase` | Apache-2.0 | Consentita (piano Firebase Spark gratuito entro quote) |
| `html5-qrcode` | Apache-2.0 | Consentita |
| `@google/genai` | Apache-2.0 | Consentita (richiede API key server-side; verificare quote gratuite Gemini) |
| `typescript`, `@firebase/eslint-plugin-security-rules` | Apache-2.0 | Consentita |

---

## 2. Banche Dati Alimentari e Condizioni d'Uso

### A. Open Food Facts Italia (`it.openfoodfacts.org`) — **Free con Attribuzione Obbligatoria**
- **Licenza dati**: [Open Database License (ODbL 1.0)](https://opendatacommons.org/licenses/odbl/1-0/) e Database Contents License (DbCL).
- **Licenza immagini prodotto**: Creative Commons Attribution-ShareAlike (CC BY-SA 3.0).
- **Costo**: 100% gratuito, senza API key obbligatoria, consentito anche per progetti open-source e commerciali.
- **Obblighi tecnici e legali rispettati da NutriSenso**:
  1. **Attribuzione visibile nell'interfaccia**: *"Contiene informazioni da Open Food Facts, disponibili con licenza Open Database License (ODbL)."* con link alla scheda prodotto originale.
  2. **Header `User-Agent` identificativo**: impostato lato server (`NutriSensoPWA/1.0`) e personalizzabile con il tuo indirizzo email tramite variabile d'ambiente `OFF_USER_AGENT` prima del rilascio pubblico.
  3. **Cache locale e rispetto rate limit**: cache lato client + Workbox per evitare richieste ripetute.
  4. **Clausola Share-Alike**: finché l'app interroga le API in tempo reale e usa cache temporanee senza ridistribuire un database derivato pubblico modificato, il codice dell'app resta liberamente rilasciabile sotto licenza MIT.

### B. Tabelle Nutrizionali Offline (Alimenti di Base) — **Attenzione a CREA e BDA-IEO**
- **CREA (Tabelle di Composizione degli Alimenti — `alimentinutrizione.it`)**:
  - Le tabelle CREA **non** sono rilasciate con licenza Open Data libera (es. CC0 o CC-BY) per la ridistribuzione massiva del database in formato strutturato. È consentita la consultazione e la citazione scientifica delle **Linee Guida per una Sana Alimentazione** citando sempre la fonte (*CREA — Centro di ricerca Alimenti e Nutrizione*).
- **BDA-IEO (Istituto Europeo di Oncologia — `bda.ieo.it`)**:
  - La consultazione web è gratuita, ma l'ottenimento e il riutilizzo dei file strutturati del database richiede una richiesta formale / donazione alla Fondazione IEO-Monzino ETS e accordi dedicati. **Non deve essere copiato o ridistribuito in un repository GitHub pubblico senza autorizzazione.**
- **Scelta adottata in NutriSenso per distribuzione GitHub 100% sicura**:
  - La tabella offline inclusa in `src/data/italianFoods.ts` utilizza **valori nutrizionali medi di riferimento di pubblico dominio (USDA FoodData Central — licenza CC0 1.0 Public Domain)** e dati aperti **Open Food Facts (ODbL 1.0)**.
  - Le **Linee Guida per una Sana Alimentazione (CREA / Ministero della Salute)** sono citate esclusivamente come riferimento bibliografico ed educativo per le porzioni standard, la frequenza alimentare mediterranea e il grado di trasformazione NOVA.
