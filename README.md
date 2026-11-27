# NutriSenso — PWA di Alimentazione Consapevole (Italia)

Progressive Web App mobile-first orientata al **comportamento alimentare consapevole** e alla **qualità nutrizionale** secondo le **Linee Guida per una Sana Alimentazione (CREA / Ministero della Salute)** e le metanalisi scientifiche più recenti.

## Funzionalità Principali

- **Chat Nutrizionale Consapevole**: assistente conversazionale basato su Gemini (proxy server-side `/api/chat`) calibrato sulle linee guida CREA, classificazione NOVA, patologie (diabete T1/T2/gestazionale, ipertensione, celiachia, dislipidemia) e allergeni.
- **Diario Visivo dei Pasti**: acquisizione o caricamento foto del piatto con valutazione qualitativa automatica, stima precisa dei carboidrati e fibre, livello NOVA, gruppi CREA e ascolto di fame/sazietà.
- **Scanner Codici a Barre + API Open Food Facts Italia**: scansione fotocamera EAN-13/EAN-8 (`html5-qrcode`) collegata alle API ufficiali `it.openfoodfacts.org` con **alert automatici per allergeni e patologie**.
- **Tabelle Nutrizionali CREA/BDA Offline**: database nutrizionale italiano completo (carboidrati, indice glicemico, fibre, porzioni CREA, allergeni) consultabile anche senza connessione grazie a Service Worker Workbox e cache locale.
- **Diario Glicemico & Dispositivi Indossabili (CGM)**: grafico continuo (Recharts) con fascia Time-in-Range personalizzabile, supporto Web Bluetooth CGM (`0x1808`), import CSV LibreView/Dexcom e simulatore live di sensori indossabili.
- **Cloud Sync & Autenticazione Google**: backend serverless gratuito su **Firebase (Auth Google + Firestore)** con persistenza offline e regole di sicurezza Zero-Trust (`firestore.rules`).

## Architettura del Repository (Pronto per GitHub & Deploy Free)

```text
nutrisenso-pwa/
├── public/                      # Icone PWA conformi Android/iOS (180, 192, 512, maskable, SVG)
├── src/
│   ├── assets/images/           # Asset fotografici ottimizzati
│   ├── components/              # Componenti UI modulari (Chat, Diario, Scanner, Glicemia, Profilo, PWA)
│   ├── data/                    # Tabelle nutrizionali italiane CREA/BDA offline + catalogo allergeni
│   ├── hooks/                   # Hook React (useAuth, usePWAInstall, useOnlineStatus, useUserData)
│   ├── services/                # Client API server-side (/api/chat, /api/openfoodfacts) + cache offline
│   ├── types/                   # Modelli TypeScript rigorosi sincronizzati con firebase-blueprint.json
│   ├── firebase.ts              # Inizializzazione Firebase Auth/Firestore + persistenza offline
│   ├── App.tsx                  # Shell responsive mobile-first (Bottom Tab Bar + Workspace Desktop)
│   └── index.css                # Tailwind CSS v4 + design token tipografici
├── server.ts                    # Server Express (Vite middleware in dev + proxy Gemini & Open Food Facts)
├── firebase-blueprint.json      # Schema canonico delle collezioni Firestore
├── firestore.rules              # Regole di sicurezza Firestore verificate con ESLint
├── security_spec.md             # Specifica di sicurezza e casi di test "Dirty Dozen"
├── vite.config.ts               # Configurazione Vite + vite-plugin-pwa (Workbox)
└── .env.example                 # Variabili d'ambiente richieste
```

## Avvio Locale e Distribuzione Gratuita

### 1. Requisiti
- Node.js `>= 22`
- Progetto Firebase gratuito (piano Spark) con **Authentication (Google)** e **Cloud Firestore** attivi
- Chiave `GEMINI_API_KEY` configurata lato server

### 2. Installazione e Avvio
```bash
npm install
cp .env.example .env
# Inserisci GEMINI_API_KEY in .env e configura firebase-applet-config.json
npm run dev
```

### 3. Build di Produzione
```bash
npm run build
npm run start
```

### 4. Deploy Free Consigliato
- **Frontend + API Node**: Render (Free Web Service), Koyeb o Google Cloud Run (Free Tier).
- **Database & Auth**: Firebase Spark Plan (gratuito) — applicare `firestore.rules` tramite Firebase CLI (`firebase deploy --only firestore:rules`).
- **Dati Prodotti**: API ufficiali gratuite di [Open Food Facts Italia](https://it.openfoodfacts.org/).
