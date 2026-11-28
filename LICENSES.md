# Verifica Licenze Software, Banche Dati e Fonti — NutriSenso

Questo documento riassume le licenze delle librerie software incluse nel progetto, le condizioni d'uso delle banche dati alimentari e le fonti scientifiche ufficiali citate, garantendo una distribuzione trasparente e gratuita su GitHub.

---

## 1. Librerie Software (`package.json`) — 100% Free & Open Source

Tutte le dipendenze installate usano licenze permissive (nessuna licenza GPL virale, nessun SDK a pagamento obbligatorio):

| Pacchetto | Licenza | Note d'utilizzo |
| :--- | :--- | :--- |
| `react`, `react-dom`, `react-is` | MIT | UI e rendering |
| `vite`, `@vitejs/plugin-react`, `vite-plugin-pwa` | MIT | Build PWA e Service Worker Workbox |
| `tailwindcss`, `@tailwindcss/vite`, `autoprefixer` | MIT | Stili e modalità Alto Contrasto / Stampa |
| `express`, `esbuild`, `tsx`, `eslint` | MIT | Server statico leggero e strumenti di build/lint |
| `recharts`, `motion` | MIT | Grafici glicemia/pressione e micro-animazioni |
| `lucide-react` | ISC | Set icone vettoriali |
| `dotenv` | BSD-2-Clause | Caricamento opzionale variabili d'ambiente |
| `firebase` | Apache-2.0 | Sync cloud opzionale (piano Spark gratuito entro quote) |
| `html5-qrcode` | Apache-2.0 | Scansione codici a barre da fotocamera |
| `typescript`, `@firebase/eslint-plugin-security-rules` | Apache-2.0 | Tipizzazione statica e audit regole Firestore |
| `@google/genai` | Apache-2.0 | Presente nel template iniziale, **non invocato a runtime** (app 100% deterministica e zero-AI) |

---

## 2. Banche Dati Alimentari e Condizioni d'Uso

### A. Open Food Facts Italia (`it.openfoodfacts.org`) — **Gratuito con Attribuzione Obbligatoria**
- **Licenza dati**: [Open Database License (ODbL 1.0)](https://opendatacommons.org/licenses/odbl/1-0/) e Database Contents License (DbCL).
- **Licenza immagini prodotto**: Creative Commons Attribution-ShareAlike (CC BY-SA 3.0).
- **Costo e limiti**: 100% gratuito, senza API key obbligatoria; soggetto a normale utilizzo responsabile (rate limit).
- **Obblighi rispettati da NutriSenso**:
  1. **Attribuzione visibile nell'interfaccia**: *"Contiene informazioni da Open Food Facts, disponibili con licenza Open Database License (ODbL)."* con link alla scheda prodotto originale.
  2. **Cache locale e risparmio chiamate**: cache in `localStorage` + Service Worker Workbox (`StaleWhileRevalidate`) per evitare richieste ripetute e consentire la consultazione offline.
  3. **Clausola Share-Alike**: l'app interroga le API in tempo reale con cache temporanee senza ridistribuire un database derivato modificato; il codice sorgente di NutriSenso resta rilasciabile sotto licenza MIT (`LICENSE`).

### B. Tabelle Nutrizionali Offline (`src/data/italianFoods.ts`) — **100% Locali, Nessun Limite di Chiamate**
- **Nessuna chiamata API verso CREA**: i dati nutrizionali di base usati nel diario e nelle tabelle offline sono integrati localmente nell'app, quindi sono gratuiti, istantanei e senza limiti di utilizzo.
- **Attenzione a CREA e BDA-IEO**:
  - **CREA (Tabelle di Composizione degli Alimenti — `alimentinutrizione.it`)**: non è rilasciato con licenza Open Data libera per la ridistribuzione massiva del database strutturato. È invece consentita la citazione scientifica delle **Linee Guida per una Sana Alimentazione** indicando la fonte (*CREA — Centro di ricerca Alimenti e Nutrizione*).
  - **BDA-IEO (Istituto Europeo di Oncologia — `bda.ieo.it`)**: la consultazione web è gratuita, ma la ridistribuzione del database strutturato richiede accordi dedicati e **non** deve essere copiato in repository GitHub pubblici.
- **Scelta adottata in NutriSenso**:
  - `src/data/italianFoods.ts` utilizza **valori nutrizionali medi di riferimento di pubblico dominio (USDA FoodData Central — licenza CC0 1.0 Public Domain)** e dati aperti **Open Food Facts (ODbL 1.0)**.

---

## 3. Fonti Scientifiche Istituzionali Citate (Solo Riferimento Educativo)

Le soglie orientative, le porzioni di riferimento e i testi educativi si basano esclusivamente sulla consultazione pubblica delle seguenti linee guida:
- **CREA** — *Linee Guida per una Sana Alimentazione* (Revisione 2018)
- **SINU** — *LARN (Livelli di Assunzione di Riferimento di Nutrienti ed Energia)*
- **SID / AMD** — *Standard Italiani per la Cura del Diabete Mellito*
- **ESH / SIIA** — *Linee Guida per la Gestione dell'Ipertensione Arteriosa*
- **ESC / EAS** — *Linee Guida per la Gestione delle Dislipidemie*
