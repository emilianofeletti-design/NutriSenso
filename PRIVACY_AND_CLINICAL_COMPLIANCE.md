# Regole di Privacy (GDPR) e Conformità Clinica (MDR) — NutriSenso

> **Nota importante:** Questo documento descrive le misure tecniche e progettuali integrate nell'app, ma **non sostituisce la consulenza legale di un DPO o di un avvocato specializzato in sanità digitale** prima di una distribuzione pubblica su larga scala.

---

## 1. Perimetro Clinico e Normativo (Reg. UE 2017/745 — MDR)

Per rimanere un'app di **benessere, educazione alimentare consapevole e auto-monitoraggio personale** (e **non** ricadere nella qualifica di Dispositivo Medico / SaMD di Classe IIa o superiore ai sensi del Regolamento UE 2017/745):

1. **Cosa NutriSenso PUÒ fare**:
   - Educazione alimentare generale basata su fonti ufficiali (**CREA 2018**, **SINU / LARN**, **SID / AMD**, **ESH / SIIA**, **ESC / EAS**).
   - Diario alimentare consapevole con tracciamento qualitativo (classificazione **NOVA**, gruppi **CREA**, sazietà) e stime orientative di carboidrati, fibre, proteine, grassi e kcal.
   - Calcolo orientativo del fabbisogno energetico (**Mifflin-St Jeor / LARN**) con fasce prudenti e salvaguardie per fascia over 65 e sottopeso.
   - Consultazione di tabelle nutrizionali offline e lettura informativa delle etichette **Open Food Facts Italia** con semaforo orientativo su allergeni e profilo nutrizionale.
   - Diario personale delle rilevazioni glicemiche (manuali, CSV o Web Bluetooth CGM) e della pressione arteriosa, con **riepilogo stampabile (PDF)** da condividere con il proprio medico.
2. **Cosa NutriSenso NON DEVE MAI fare**:
   - **Nessuna diagnosi medica** di diabete, ipertensione, dislipidemia, celiachia, allergie o altre patologie.
   - **Nessun calcolo o suggerimento di dosi di insulina (boli)**, farmaci o modifiche terapeutiche.
   - **Nessun allarme critico di emergenza clinica** (es. gestione ipoglicemia severa o crisi ipertensiva): per allarmi salvavita l'utente deve affidarsi esclusivamente ai dispositivi medici certificati e all'app ufficiale del proprio sensore CGM (es. FreeStyle LibreLink / Dexcom) o al medico/112.
3. **Sicurezza Allergeni (Reg. UE 1169/2011)**:
   - I database collaborativi come Open Food Facts possono contenere imprecisioni o variazioni di ricetta del produttore.
   - L'interfaccia ricorda sempre che, in presenza di allergie gravi o celiachia, **fa fede esclusivamente l'etichetta fisica riportata sulla confezione**.

---

## 2. Privacy e Protezione Dati Sanitari (GDPR — Reg. UE 2016/679)

I dati relativi a patologie (diabete, ipertensione, celiachia, dislipidemia), allergeni, parametri antropometrici, glicemia e pressione arteriosa sono **Dati Particolari / Sanitari (Art. 9 GDPR)**.

### Misure Tecniche già implementate in NutriSenso
1. **Elaborazione 100% Locale e Zero-AI (Privacy by Design — Art. 25)**:
   - NutriSenso opera con un motore nutrizionale **100% deterministico lato client** (`src/services/deterministicEngine.ts`, `src/services/energyCalculator.ts`).
   - **Nessun dato sanitario o diario personale viene mai inviato a servizi AI esterni o modelli LLM.**
   - L'app è pienamente utilizzabile anche **senza account** (salvataggio esclusivamente in `localStorage` sul dispositivo dell'utente).
   - Le uniche richieste esterne sono:
     - interrogazioni anonime per codice a barre o ricerca prodotto verso `it.openfoodfacts.org` (senza inviare profilo, patologie o identità dell'utente);
     - sincronizzazione opzionale su **Firebase (Auth Google + Firestore)** solo se l'utente sceglie esplicitamente di accedere.
2. **Consenso Esplicito Tracciato (Art. 6, Art. 7, Art. 9.2.a)**:
   - L'utente accetta esplicitamente l'informativa sui dati sanitari e il disclaimer non-medico prima di salvare il profilo o sincronizzare in cloud.
   - Versione e data del consenso (`consentVersion`, `consentAcceptedAt`) sono salvate e verificabili.
3. **Minimizzazione dei Dati (Art. 5.1.c)**:
   - Nessuna PII superflua (email, telefono, indirizzo) viene duplicata nei documenti Cloud Firestore.
   - I parametri opzionali di fabbisogno calorico, l'idratazione giornaliera e le preferenze di accessibilità restano salvati localmente nel browser.
4. **Isolamento Zero-Trust su Firestore (`firestore.rules`)**:
   - Ogni collezione (`/users/{userId}` e sottocollezioni `meals`, `glucoseReadings`, `bloodPressureReadings`, `chatMessages`, `scannedProducts`) è accessibile esclusivamente al legittimo proprietario autenticato con email verificata (`request.auth.uid == userId && request.auth.token.email_verified == true`), con validazione rigorosa di tipi, intervalli e campi consentiti.
5. **Diritti dell'Interessato integrati nell'App**:
   - **Diritto alla Portabilità (Art. 20)**: pulsante *Esporta tutti i miei dati (JSON)* nella sezione Profilo.
   - **Diritto alla Cancellazione / Oblio (Art. 17)**: pulsante *Elimina tutti i miei dati* che elimina tutti i documenti Firestore dell'utente, svuota le chiavi locali `localStorage` e disconnette l'account.

### Checklist prima del rilascio pubblico su GitHub / Store
- [ ] **Regione Database UE**: se crei un tuo progetto Firebase di produzione, scegli una regione Europea (es. `europe-west8` Milano o `europe-west1` Belgio) e accetta il **Data Processing Addendum (DPA)** di Google Cloud/Firebase.
- [ ] **Titolare del Trattamento**: inserisci i tuoi dati reali (nome/ente, email di contatto privacy) nell'informativa completa prima di raccogliere utenti reali.
- [ ] **Conservazione / Retention**: definisci una politica di conservazione (es. cancellazione automatica account inattivi dopo 24 mesi) e l'elenco aggiornato dei sub-responsabili (es. Google Firebase se abiliti il cloud sync).
- [ ] **Report Stampabili**: ricorda agli utenti che i PDF salvati o stampati dal riepilogo medico restano sotto la loro custodia diretta sul dispositivo.
