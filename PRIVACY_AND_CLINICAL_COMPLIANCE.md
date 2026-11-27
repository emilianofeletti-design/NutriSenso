# Regole di Privacy (GDPR) e Conformità Clinica (MDR) — NutriSenso

> **Nota importante:** Questo documento fornisce linee guida tecniche e progettuali integrate nell'app, ma **non sostituisce la consulenza legale di un DPO/avvocato specializzato in sanità digitale** prima di una distribuzione pubblica su larga scala.

---

## 1. Perimetro Clinico e Normativo (Reg. UE 2017/745 — MDR)

Per rimanere un'app di **benessere e educazione alimentare consapevole** (e **non** ricadere nella qualifica di Dispositivo Medico / SaMD di Classe IIa o superiore ai sensi del Regolamento UE 2017/745):

1. **Cosa NutriSenso PUÒ fare**:
   - Educazione alimentare generale basata sulle Linee Guida CREA / Ministero della Salute.
   - Diario visivo, tracciamento qualitativo (classificazione NOVA, equilibrio mediterraneo, sazietà).
   - Consultazione di tabelle nutrizionali e lettura informativa delle etichette Open Food Facts.
   - Diario personale delle rilevazioni glicemiche importate o inserite dall'utente per consapevolezza e condivisione con il proprio medico.
2. **Cosa NutriSenso NON DEVE MAI fare**:
   - **Nessuna diagnosi medica** di diabete, celiachia, allergie o altre patologie.
   - **Nessun calcolo o suggerimento di dosi di insulina (boli)**, farmaci o modifiche terapeutiche.
   - **Nessun allarme critico di emergenza clinica** (es. gestione ipoglicemia severa): per allarmi salvavita l'utente deve affidarsi esclusivamente all'app ufficiale certificata del proprio sensore CGM (es. FreeStyle LibreLink / Dexcom).
3. **Sicurezza Allergeni (Reg. UE 1169/2011)**:
   - I database collaborativi come Open Food Facts e l'analisi fotografica AI possono contenere imprecisioni o variazioni di ricetta del produttore.
   - L'interfaccia ricorda sempre che, in presenza di allergie gravi o celiachia, **fa fede esclusivamente l'etichetta fisica riportata sulla confezione**.

---

## 2. Privacy e Protezione Dati Sanitari (GDPR — Reg. UE 2016/679)

I dati relativi a patologie (diabete, celiachia, ipertensione), allergeni e glicemia sono **Dati Particolari / Sanitari (Art. 9 GDPR)**.

### Misure Tecniche già implementate in NutriSenso
1. **Consenso Esplicito Tracciato (Art. 6, Art. 7, Art. 9.2.a)**:
   - L'utente deve accettare esplicitamente l'informativa su dati sanitari e il disclaimer non-medico prima di salvare il profilo clinico o sincronizzare in cloud.
   - Versione e data del consenso (`consentVersion`, `consentAcceptedAt`) sono salvate e verificabili.
2. **Minimizzazione dei Dati (Art. 5.1.c)**:
   - Nessuna PII (email, telefono, indirizzo) viene duplicata in Cloud Firestore.
   - Le chiamate server-side al modello AI (`/api/chat`, `/api/analyze-meal`) inviano **solo** il contesto nutrizionale anonimizzato (patologie, allergeni, pasto), **mai** nome, email o ID account Google.
3. **Isolamento Zero-Trust su Firestore (`firestore.rules`)**:
   - Ogni collezione (`/users/{userId}` e sottocollezioni) è accessibile esclusivamente al legittimo proprietario autenticato con email verificata (`request.auth.uid == userId && request.auth.token.email_verified == true`).
4. **Diritti dell'Interessato integrati nell'App**:
   - **Diritto alla Portabilità (Art. 20)**: pulsante *Esporta tutti i miei dati (JSON)* nella sezione Profilo.
   - **Diritto alla Cancellazione / Oblio (Art. 17)**: pulsante *Elimina tutti i miei dati* che rimuove tutti i documenti Firestore, svuota la cache locale e disconnette l'account.

### Checklist prima del rilascio pubblico su GitHub / Store
- [ ] **Regione Database UE**: se crei un tuo progetto Firebase di produzione, scegli una regione Europea (es. `europe-west8` Milano o `europe-west1` Belgio) e accetta il **Data Processing Addendum (DPA)** di Google Cloud/Firebase.
- [ ] **Titolare del Trattamento**: inserisci i tuoi dati reali (nome/ente, email di contatto privacy) nell'informativa completa prima di raccogliere utenti reali.
- [ ] **Conservazione / Retention**: definisci una politica di conservazione (es. cancellazione automatica account inattivi dopo 24 mesi) e informativa sui sub-responsabili (Google Firebase per database/auth, Google Gemini API per chat nutrizionale).
- [ ] **User-Agent Open Food Facts**: imposta la variabile `OFF_USER_AGENT` con il nome app e una tua email reale.
