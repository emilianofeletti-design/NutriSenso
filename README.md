# NutriSenso — PWA di Alimentazione Consapevole (Italia)

Progressive Web App mobile-first **100% deterministica, zero-AI e utilizzabile offline**, dedicata all'**alimentazione consapevole**, alla **qualità nutrizionale** e al **monitoraggio quotidiano** secondo le principali linee guida scientifiche ufficiali italiane ed europee (**CREA 2018**, **SINU / LARN**, **SID / AMD**, **ESH / SIIA**, **ESC / EAS**).

> **Nessuna API key AI richiesta · Nessun costo ricorrente · Privacy-first**: tutta l'elaborazione nutrizionale avviene localmente sul dispositivo.

---

## Funzionalità Principali

- **Guida Nutrizionale Deterministica Offline**: assistente informativo locale basato su regole verificabili (indice glicemico, fibre, classificazione NOVA, porzioni CREA, combinazione pasti, lettura etichette) calibrato su patologie e allergeni, con **contatore giornaliero dell'acqua** e **onboarding rapido in 2 passaggi**.
- **Interfaccia Adattiva Multi-Obiettivo**: le sezioni e gli indicatori si attivano o si nascondono in base agli obiettivi scelti dall'utente (combinabili liberamente): *Benessere generale*, *Controllo peso e kcal*, *Diabete / Glicemia*, *Pressione arteriosa*, *Colesterolo / Dislipidemia* e *Celiachia*.
- **Diario Alimentare Rapido**: registrazione dei pasti in pochi secondi tramite il catalogo alimentare italiano offline, **preferiti persistenti** e **ripetizione 1-tap**, con stima di carboidrati, fibre, zuccheri, kcal, proteine, grassi, grado di trasformazione **NOVA**, gruppi **CREA**, data/ora modificabile, annullamento rapido e ascolto di fame/sazietà.
- **Stima Fabbisogno Energetico & Controllo Peso**: calcolo orientativo del fabbisogno calorico e proteico giornaliero (equazione **Mifflin-St Jeor** + livelli di attività **LARN**) con salvaguardie automatiche per fascia over 65, sottopeso (IMC basso) e limiti calorici minimi di sicurezza.
- **Scanner Codici a Barre + Semaforo Personalizzato**: scansione fotocamera EAN-13/EAN-8 (`html5-qrcode`) collegata alle API gratuite `it.openfoodfacts.org` (con cache locale `localStorage` + Workbox), **verdetto a semaforo personalizzato** (*Verde / Ambra / Rosso*) tarato su allergeni e patologie dell'utente, più **tabelle nutrizionali offline** sempre consultabili senza rete.
- **Diario Glicemico & Sensori CGM** *(sezione attiva per profili con diabete/prediabete)*: grafico continuo Recharts con fascia *Time-in-Range* personalizzabile, inserimento con data/ora modificabile ed eliminazione, import CSV LibreView/Dexcom e supporto Web Bluetooth CGM (`0x1808`).
- **Diario Pressione Arteriosa** *(sezione attiva per profili con ipertensione/monitoraggio pressorio)*: registrazione periodica di sistolica, diastolica, battiti, braccio e contesto con storico grafico e classificazione informativa **ESH / SIIA**.
- **Riepilogo Stampabile per il Medico (PDF)**: generazione immediata di un report ordinato sugli ultimi **7 o 30 giorni** (profilo, andamento pressorio, glicemia, diario pasti) ottimizzato per la stampa o il salvataggio in PDF (`@media print`).
- **Accessibilità & Leggibilità Inclusiva**: **Modalità Alto Contrasto (WCAG AAA)**, **Modalità Testo Grande**, target touch ≥ 44 px e gerarchia tipografica pensata anche per utenti senior o con ipovisione.
- **Cloud Sync Opzionale & Privacy GDPR**: utilizzabile subito in locale senza registrazione; accesso **Google opzionale** con **Firebase (Auth + Firestore)**, persistenza offline, regole Zero-Trust (`firestore.rules`), esportazione dati JSON (Art. 20 GDPR) e cancellazione integrale (Art. 17 GDPR).

---

## Architettura del Repository

```text
nutrisenso-pwa/
├── public/                              # Icone PWA Android/iOS (180, 192, 512, maskable, SVG)
├── src/
│   ├── components/
│   │   ├── HomeDashboard.tsx            # Schermata "Oggi": riepilogo giornata, obiettivi, idratazione e scorciatoie
│   │   ├── ChatWorkspace.tsx            # Sezione dedicata "Guida": chat offline a scorrimento interno senza salti pagina
│   │   ├── QuickOnboardingCard.tsx      # Configurazione guidata iniziale in 2 passaggi
│   │   ├── VisualDiary.tsx              # Diario alimentare rapido (preferiti, 1-tap repeat, NOVA/CREA)
│   │   ├── ScannerAndFoods.tsx          # Scanner EAN Open Food Facts, semaforo personalizzato e tabelle offline
│   │   ├── GlycemiaTracker.tsx          # Diario glicemico, grafico TIR, import CSV e Web Bluetooth CGM
│   │   ├── BloodPressureTracker.tsx     # Diario pressione arteriosa e classificazione informativa ESH/SIIA
│   │   ├── DoctorReportModal.tsx        # Riepilogo clinico-alimentare stampabile / PDF (7 o 30 giorni)
│   │   ├── ProfileView.tsx              # Profilo, obiettivi multipli, fabbisogno kcal, accessibilità e GDPR
│   │   ├── PWAControls.tsx              # Banner installazione PWA e indicatore stato offline
│   │   └── ErrorBoundary.tsx            # Gestione sicura errori di rendering
│   ├── data/
│   │   └── italianFoods.ts              # Catalogo offline alimenti base, porzioni CREA, IG e allergeni
│   ├── hooks/
│   │   ├── useNutriData.ts              # Stato locale + sync opzionale Firestore, export/cancellazione GDPR
│   │   ├── useOnlineStatus.ts           # Rilevamento connettività online/offline
│   │   └── usePWAInstall.ts             # Gestione prompt di installazione PWA
│   ├── services/
│   │   ├── deterministicEngine.ts       # Motore nutrizionale locale 100% deterministico (zero-AI)
│   │   ├── energyCalculator.ts          # Calcolo fabbisogno calorico/proteico (Mifflin-St Jeor / LARN)
│   │   ├── profileCapabilities.ts       # Adattamento dinamico sezioni e metriche in base agli obiettivi
│   │   ├── api.ts                       # Client Open Food Facts Italia con cache offline e fallback
│   │   ├── firestoreSync.ts             # Persistenza tipizzata e validata su Cloud Firestore
│   │   └── weeklyPlanEngine.ts          # Motore predisposto per la generazione di piani settimanali CREA
│   ├── types/
│   │   └── nutrition.ts                 # Modelli TypeScript allineati a firebase-blueprint.json
│   ├── firebase.ts                      # Inizializzazione Firebase Auth/Firestore + cache offline
│   ├── App.tsx                          # Shell responsive (Bottom Bar ≤ 5 tab su mobile + header desktop)
│   └── index.css                        # Tailwind CSS v4, token cromatici, alto contrasto e @media print
├── server.ts                            # Server Express leggero (Vite middleware in dev + static dist + /api/health)
├── firebase-blueprint.json              # Schema canonico delle collezioni Firestore
├── firestore.rules                      # Regole di sicurezza Zero-Trust verificate con ESLint
├── firestore.rules.test.ts              # Test di sicurezza sulle regole Firestore
├── security_spec.md                     # Specifica di sicurezza e casi di test "Dirty Dozen"
├── PRIVACY_AND_CLINICAL_COMPLIANCE.md   # Conformità GDPR e perimetro non-medico MDR
├── LICENSES.md                          # Licenze software Open Source e fonti nutrizionali
├── render.yaml                          # Blueprint deploy gratuito su Render.com
├── vite.config.ts                       # Configurazione Vite + vite-plugin-pwa (Workbox)
└── .env.example                         # Variabili d'ambiente opzionali
```

---

## Avvio Locale e Distribuzione Gratuita

### 1. Requisiti
- **Node.js `>= 22`**
- **Nessuna chiave API AI necessaria**
- *(Opzionale)* Progetto **Firebase gratuito (piano Spark)** con **Authentication (Google)** e **Cloud Firestore** se si desidera la sincronizzazione cloud multi-dispositivo

### 2. Installazione e Avvio in Locale
```bash
npm install
cp .env.example .env
npm run dev
```
L'app sarà disponibile su `http://localhost:3000`.

### 3. Verifiche e Build di Produzione
```bash
npm run lint        # Verifica TypeScript (tsc --noEmit)
npm run lint:rules  # Verifica regole di sicurezza Firestore (ESLint)
npm run build       # Compila il bundle PWA in dist/
npm run start       # Avvia il server Node di produzione
```

### 4. Deploy Gratuito da GitHub
- **GitHub Pages (Consigliato — 100% Statico e Gratuito)**: il workflow `.github/workflows/deploy-pages.yml` compila e pubblica automaticamente l'intera PWA su GitHub Pages (*Settings → Pages → Source: GitHub Actions*). Poiché NutriSenso è 100% deterministica lato client, **tutte le funzionalità** (guida offline, diario, calcolatore kcal, scanner Open Food Facts, glicemia, pressione, report PDF e sync Firebase opzionale) funzionano integralmente senza alcun server backend.
- **Continuous Integration**: `.github/workflows/ci.yml` esegue automaticamente `npm run lint`, `npm run lint:rules` e `npm run build` a ogni push o pull request.
- **Render.com (`render.yaml`)**: deploy alternativo con server Node gratuito (`New → Blueprint` selezionando il repository).
- **Regole Firestore**: se utilizzi il tuo progetto Firebase, applica `firestore.rules` con `firebase deploy --only firestore:rules`.

---

## Fonti Scientifiche Ufficiali e Avviso Non-Medico

I contenuti educativi, le soglie informative e le porzioni di riferimento di NutriSenso si ispirano a fonti scientifiche istituzionali:
- **CREA** — *Linee Guida per una Sana Alimentazione* (Revisione 2018)
- **SINU** — *LARN (Livelli di Assunzione di Riferimento di Nutrienti ed Energia)*
- **SID / AMD** — *Standard Italiani per la Cura del Diabete Mellito*
- **ESH / SIIA** — *Linee Guida per la Gestione dell'Ipertensione Arteriosa*
- **ESC / EAS** — *Linee Guida per la Gestione delle Dislipidemie*
- **Open Food Facts Italia** (licenza ODbL 1.0) e valori medi di pubblico dominio **USDA FoodData Central** (CC0 1.0)

> **Avviso importante (Reg. UE 2017/745 — MDR)**: NutriSenso è uno strumento di educazione alimentare e auto-monitoraggio personale; **non è un dispositivo medico**, non formula diagnosi e non calcola dosi di insulina o terapie farmacologiche. Per decisioni cliniche o in presenza di allergie gravi fare sempre riferimento al proprio medico e all'etichetta fisica del prodotto. Consulta [`PRIVACY_AND_CLINICAL_COMPLIANCE.md`](./PRIVACY_AND_CLINICAL_COMPLIANCE.md) e [`LICENSES.md`](./LICENSES.md).
