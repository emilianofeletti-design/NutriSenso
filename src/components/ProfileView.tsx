import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Cloud,
  Contrast,
  Download,
  FileText,
  Flame,
  LogIn,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Type as TypeIcon,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ALLERGEN_CATALOG, HEALTH_CONDITIONS, MINDFUL_GOALS } from '../data/italianFoods';
import {
  ACTIVITY_OPTIONS,
  calculateEnergyEstimate,
  SPORT_DURATION_OPTIONS,
  SPORT_FREQUENCY_OPTIONS,
  SPORT_TYPE_OPTIONS,
  WEIGHT_GOAL_OPTIONS,
} from '../services/energyCalculator';
import {
  FOCUS_MODULES,
  getActiveFocusModules,
  getProfileCapabilities,
  type FocusModuleId,
} from '../services/profileCapabilities';
import { PWAInstallButton } from './PWAControls';
import type {
  ActivityLevel,
  BiologicalSex,
  EnergyProfile,
  SportDurationMinutes,
  SportSessionsPerWeek,
  SportType,
  UserProfile,
  WeightGoal,
} from '../types/nutrition';

interface ProfileViewProps {
  user: User | null;
  cloudSynced: boolean;
  authError: string | null;
  profile: UserProfile;
  energyProfile: EnergyProfile;
  largeText: boolean;
  onToggleLargeText: () => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
  onLoginGoogle: () => Promise<void>;
  onLogout: () => Promise<void>;
  onSaveProfile: (next: UserProfile) => Promise<void>;
  onToggleFocusModule: (moduleId: FocusModuleId) => Promise<void>;
  onResetWellness: () => Promise<void>;
  onUpdateEnergyProfile: (next: EnergyProfile) => void;
  onOpenDoctorReport: () => void;
  onExportData: () => void;
  onEraseAllData: () => Promise<void>;
  returnLabel?: string;
  onReturn?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  cloudSynced,
  authError,
  profile,
  energyProfile,
  largeText,
  onToggleLargeText,
  highContrast,
  onToggleHighContrast,
  onLoginGoogle,
  onLogout,
  onSaveProfile,
  onToggleFocusModule,
  onResetWellness,
  onUpdateEnergyProfile,
  onOpenDoctorReport,
  onExportData,
  onEraseAllData,
  returnLabel,
  onReturn,
}) => {
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmErase, setConfirmErase] = useState(false);
  const [isErasing, setIsErasing] = useState(false);
  const [eraseDone, setEraseDone] = useState(false);

  // Keep form synchronized after Google cloud sync or GDPR reset
  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const draftCapabilities = useMemo(
    () => getProfileCapabilities(draft, energyProfile.enabled),
    [draft, energyProfile.enabled],
  );
  const energyEstimate = useMemo(
    () =>
      calculateEnergyEstimate(energyProfile, {
        hasDiabetesOrGlycemia: draftCapabilities.showGlycemia,
        hasHypertension: draftCapabilities.showBloodPressure,
        hasCholesterol: draftCapabilities.hasCholesterol,
      }),
    [
      energyProfile,
      draftCapabilities.showGlycemia,
      draftCapabilities.showBloodPressure,
      draftCapabilities.hasCholesterol,
    ],
  );
  const activeModules = useMemo(
    () => getActiveFocusModules(draft, energyProfile),
    [draft, energyProfile],
  );
  const hasConsent = Boolean(draft.consentAcceptedAt);

  const toggleListItem = (field: 'conditions' | 'allergens' | 'goals', id: string) => {
    setSavedNotice(false);
    const willActivateWeightGoal =
      field === 'goals' && id === 'gestione_peso' && !draft.goals.includes('gestione_peso');
    if (willActivateWeightGoal && !energyProfile.enabled) {
      onUpdateEnergyProfile({ ...energyProfile, enabled: true });
    }
    setDraft((prev) => {
      const exists = prev[field].includes(id);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== id) : [...prev[field], id],
      };
    });
  };

  const handleConsentToggle = () => {
    setSavedNotice(false);
    setDraft((prev) => ({
      ...prev,
      consentVersion: '1.0',
      consentAcceptedAt: prev.consentAcceptedAt ? '' : new Date().toISOString(),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveProfile(draft);
    setSavedNotice(true);
  };

  const handleConfirmErase = async () => {
    setIsErasing(true);
    try {
      await onEraseAllData();
      setConfirmErase(false);
      setEraseDone(true);
    } finally {
      setIsErasing(false);
    }
  };

  return (
    <div className="space-y-6">
      {returnLabel && onReturn && (
        <div className="rounded-2xl border border-[#C8DFCE] bg-[#F2F8F3] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-[#1F2922]">
            Le modifiche agli obiettivi qui sotto aggiornano subito il tuo piano settimanale, il
            diario e la guida.
          </span>
          <button
            type="button"
            onClick={onReturn}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1E6B4B] hover:bg-[#17553B] text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{returnLabel}</span>
          </button>
        </div>
      )}

      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#14241B] tracking-tight">
          Profilo Clinico, Privacy & Cloud
        </h1>
        <p className="text-sm text-[#596B60] mt-1">
          {draftCapabilities.showGlycemia
            ? 'Unico punto per gestire obiettivi, allergeni, patologie e target glicemici collegati a tutta l’app, oltre al consenso GDPR e cloud Google.'
            : 'Unico punto per gestire obiettivi, allergeni e fascia kcal collegati a tutta l’app (Oggi, Diario, Piano settimanale LARN e Guida).'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Rail: Google Cloud Sync + PWA Install + GDPR Rights */}
        <div className="lg:col-span-4 space-y-5">
          {/* Google Auth & Cloud Sync Card */}
          <section className="bg-white rounded-3xl border border-[#E4E9E3] p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <Cloud className="w-5 h-5 text-[#1E6B4B]" />
              <h2 className="text-base font-semibold text-[#14241B]">Sincronizzazione Cloud</h2>
            </div>

            {user ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Profilo Google'}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-full object-cover border border-[#E4E9E3]"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-[#F2F5F1] flex items-center justify-center">
                      <UserIcon className="w-5 h-5 text-[#1E6B4B]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#14241B] truncate">
                      {user.displayName || 'Account Google'}
                    </p>
                    <p className="text-xs text-[#596B60] truncate">{user.email}</p>
                  </div>
                </div>

                <p className="text-xs text-[#1E6B4B] font-medium">
                  {cloudSynced
                    ? 'Sincronizzazione Firebase Firestore attiva (accesso esclusivo al proprietario).'
                    : 'Connessione al database in corso…'}
                </p>

                <button
                  type="button"
                  onClick={() => void onLogout()}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4DDD3] bg-white px-4 py-2 text-sm font-medium text-[#14241B] hover:bg-[#F2F5F1] transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Disconnetti account</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                <p className="text-xs text-[#4A5B50] leading-relaxed">
                  Accedi con Google per salvare diario visivo, chat, scansioni Open Food Facts e
                  diario glicemico su cloud e ritrovarli su ogni dispositivo.
                </p>

                {authError && <p className="text-xs text-[#B91C1C]">{authError}</p>}

                <button
                  type="button"
                  onClick={() => void onLoginGoogle()}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] text-white text-sm font-semibold px-4 py-2.5 hover:bg-[#17553B] transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Accedi con Google</span>
                </button>
              </div>
            )}
          </section>

          {/* PWA Install, Large Text & Offline Card */}
          <section className="bg-white rounded-3xl border border-[#E8DFD1] p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-[#C4652D]" />
              <h2 className="text-base font-semibold text-[#1F2922]">Leggibilità & App sul Telefono</h2>
            </div>
            <p className="text-xs text-[#4A5B50] leading-relaxed">
              Ingrandisci i caratteri o aumenta il contrasto per leggere più comodamente, oppure
              aggiungi NutriSenso alla schermata Home del telefono per usarla anche senza internet.
            </p>
            <button
              type="button"
              onClick={onToggleLargeText}
              aria-pressed={largeText}
              className={`w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
                largeText
                  ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white'
                  : 'border-[#DDD3C3] bg-[#FFFBF3] text-[#1F2922] hover:bg-[#F7EFE0]'
              }`}
            >
              <TypeIcon className="w-4 h-4 shrink-0" />
              <span>{largeText ? 'Testo grande: attivo (torna normale)' : 'Attiva testo più grande'}</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={highContrast}
              onClick={onToggleHighContrast}
              className={`w-full min-h-[56px] flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left transition-colors ${
                highContrast
                  ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white'
                  : 'border-[#DDD3C3] bg-[#FFFBF3] text-[#1F2922] hover:bg-[#F7EFE0]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Contrast className="w-4 h-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold leading-tight">
                    Modalità Alto Contrasto
                  </span>
                  <span
                    className={`block text-[11px] leading-snug mt-0.5 ${
                      highContrast ? 'text-white/95' : 'text-[#56645B]'
                    }`}
                  >
                    Testi più scuri e bordi più marcati in tutta l&apos;app
                  </span>
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                  highContrast
                    ? 'border-white bg-white/25'
                    : 'border-[#9BA89F] bg-[#E8DFD1]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full transition-transform ${
                    highContrast
                      ? 'translate-x-5 bg-white'
                      : 'translate-x-1 bg-[#1F2922]'
                  }`}
                />
              </span>
            </button>

            <PWAInstallButton variant="full" />
            <p className="text-[11px] text-[#66736A]">
              I tuoi dati personali restano salvati localmente sul telefono (il cloud Google è facoltativo).
            </p>
          </section>

          {/* GDPR Privacy Rights & Clinical Transparency */}
          <section className="bg-white rounded-3xl border border-[#E4E9E3] p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#1E6B4B]" />
              <h2 className="text-base font-semibold text-[#14241B]">
                Diritti GDPR & Trasparenza
              </h2>
            </div>

            <div className="text-xs text-[#4A5B50] space-y-2 leading-relaxed">
              <p>
                <strong className="text-[#14241B]">Elaborazione 100% locale:</strong> nessun
                modello AI esterno riceve i tuoi pasti, allergeni o glicemie; tutte le regole CREA
                girano in modo deterministico sul tuo dispositivo.
              </p>
              <p>
                <strong className="text-[#14241B]">Perimetro clinico (MDR):</strong> app educativa
                di benessere, non dispositivo medico. Non sostituisce il medico o il diabetologo.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={onOpenDoctorReport}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17553B] transition-colors"
              >
                <FileText className="w-4 h-4" />
                <span>Riepilogo per il medico (Stampa / PDF)</span>
              </button>

              <button
                type="button"
                onClick={onExportData}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4DDD3] bg-white px-4 py-2 text-xs font-semibold text-[#14241B] hover:bg-[#F2F5F1] transition-colors"
              >
                <Download className="w-4 h-4 text-[#1E6B4B]" />
                <span>Esporta tutti i dati (JSON · Art. 20 GDPR)</span>
              </button>

              {!confirmErase ? (
                <button
                  type="button"
                  onClick={() => {
                    setEraseDone(false);
                    setConfirmErase(true);
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/50 px-4 py-2 text-xs font-semibold text-[#991B1B] hover:bg-red-50 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Elimina tutti i miei dati (Art. 17 GDPR)</span>
                </button>
              ) : (
                <div className="rounded-2xl border border-red-200 bg-red-50/80 p-3.5 space-y-3">
                  <div className="flex items-start gap-2 text-xs text-[#991B1B]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Confermi l&apos;eliminazione definitiva di profilo, pasti, glicemie, chat e
                      scansioni sia dal cloud che dal dispositivo?
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmErase(false)}
                      className="flex-1 min-h-[40px] rounded-xl border border-[#D4DDD3] bg-white text-xs font-medium text-[#14241B]"
                    >
                      Annulla
                    </button>
                    <button
                      type="button"
                      disabled={isErasing}
                      onClick={() => void handleConfirmErase()}
                      className="flex-1 min-h-[40px] rounded-xl bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B] disabled:opacity-50"
                    >
                      {isErasing ? 'Eliminazione…' : 'Conferma elimina'}
                    </button>
                  </div>
                </div>
              )}

              {eraseDone && (
                <p className="text-xs font-medium text-[#1E6B4B]">
                  Tutti i tuoi dati personali e sanitari sono stati eliminati.
                </p>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Health Profile Form & Explicit Art. 9 Consent */}
        <form
          onSubmit={(e) => void handleSave(e)}
          className="lg:col-span-8 bg-white rounded-3xl border border-[#E4E9E3] p-5 sm:p-6 space-y-6"
        >
          {/* Multi-Select Adaptive Modules Selector */}
          <div className="pb-5 border-b border-[#EDF1EC] space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <SlidersHorizontal className="w-4 h-4 text-[#C4652D] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-[#1F2922]">
                    Combina i tuoi obiettivi (puoi attivarne più di uno)
                  </h2>
                  <p className="text-xs text-[#56645B] mt-0.5 leading-relaxed">
                    Puoi combinare ad esempio <strong>Diabete + Controllo peso + Pressione</strong>:
                    le sezioni <strong>Glicemia</strong>, <strong>Pressione</strong> e il bilancio{' '}
                    <strong>kcal</strong> si attivano o si nascondono in automatico.
                  </p>
                </div>
              </div>
              {activeModules.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSavedNotice(true);
                    void onResetWellness();
                  }}
                  className="min-h-[36px] rounded-lg border border-[#DDD3C3] bg-white px-3 py-1 text-xs font-medium text-[#56645B] hover:text-[#1F2922] hover:bg-[#F5EFE5] transition-colors shrink-0"
                >
                  Torna a solo benessere
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {FOCUS_MODULES.map((mod) => {
                const isActive = activeModules.includes(mod.id);
                return (
                  <button
                    key={mod.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setSavedNotice(true);
                      void onToggleFocusModule(mod.id);
                    }}
                    className={`min-h-[54px] text-left rounded-xl border p-3 transition-colors flex items-start justify-between gap-2 ${
                      isActive
                        ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white'
                        : 'border-[#E4D9C7] bg-white text-[#1F2922] hover:bg-[#F7EFE0]'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="text-sm font-semibold block leading-tight">{mod.label}</span>
                      <span
                        className={`text-[11px] block mt-0.5 leading-snug ${
                          isActive ? 'text-white/90' : 'text-[#56645B]'
                        }`}
                      >
                        {mod.shortDesc}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'border-white bg-white/20 text-white'
                          : 'border-[#C8BEB0] bg-[#FAF7F2]'
                      }`}
                    >
                      {isActive && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Explicit GDPR Art. 9 & Clinical Consent Box */}
          <div className="rounded-2xl bg-[#F4F8F4] p-4 space-y-3">
            <div className="flex items-start gap-3">
              <input
                id="gdpr-health-consent"
                type="checkbox"
                checked={hasConsent}
                onChange={handleConsentToggle}
                className="mt-1 h-4 w-4 rounded accent-[#1E6B4B] shrink-0"
              />
              <label htmlFor="gdpr-health-consent" className="text-xs text-[#26382E] leading-relaxed">
                <strong className="text-[#14241B] block mb-0.5">
                  Consenso esplicito dati sanitari (Art. 9 GDPR) e presa visione perimetro non medico
                </strong>
                Acconsento al trattamento dei miei dati nutrizionali, allergeni, patologie e
                rilevazioni glicemiche esclusivamente per personalizzare l&apos;esperienza in
                NutriSenso. Comprendo che l&apos;app non è un dispositivo medico, non calcola dosi
                di insulina e non sostituisce il parere del medico né la lettura dell&apos;etichetta
                fisica per gli allergeni.
              </label>
            </div>
            {hasConsent && (
              <p className="text-[11px] text-[#1E6B4B] pl-7 tabular-nums">
                Consenso v{draft.consentVersion || '1.0'} registrato il{' '}
                {new Date(draft.consentAcceptedAt).toLocaleString('it-IT')}
              </p>
            )}
          </div>

          {/* Patologie */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#1E6B4B]" />
              <h2 className="text-base font-semibold text-[#14241B]">
                Patologie e condizioni metaboliche
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {HEALTH_CONDITIONS.map((cond) => {
                const active = draft.conditions.includes(cond.id);
                return (
                  <button
                    key={cond.id}
                    type="button"
                    onClick={() => toggleListItem('conditions', cond.id)}
                    className={`min-h-[56px] text-left rounded-2xl border p-3.5 transition-colors ${
                      active
                        ? 'border-[#1E6B4B] bg-[#F2F8F4]'
                        : 'border-[#E4E9E3] hover:bg-[#F8FAF7]'
                    }`}
                  >
                    <span className="text-sm font-semibold text-[#14241B] block">{cond.label}</span>
                    <span className="text-xs text-[#596B60] block mt-0.5">{cond.description}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Allergeni & Intolleranze */}
          <div className="space-y-3 pt-4 border-t border-[#EDF1EC]">
            <h2 className="text-base font-semibold text-[#14241B]">
              Sistema Alert Allergeni & Intolleranze (Reg. UE 1169/2011)
            </h2>
            <p className="text-xs text-[#596B60]">
              Ogni codice a barre scansionato e ogni consiglio in chat segnalerà subito la presenza
              di questi allergeni.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ALLERGEN_CATALOG.map((allergen) => {
                const active = draft.allergens.includes(allergen.id);
                return (
                  <button
                    key={allergen.id}
                    type="button"
                    onClick={() => toggleListItem('allergens', allergen.id)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium text-left transition-colors ${
                      active
                        ? 'border-[#B91C1C] bg-red-50/75 text-[#991B1B]'
                        : 'border-[#E4E9E3] text-[#384A3F] hover:bg-[#F8FAF7]'
                    }`}
                  >
                    {allergen.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Obiettivi Consapevoli */}
          <div className="space-y-3 pt-4 border-t border-[#EDF1EC]">
            <h2 className="text-base font-semibold text-[#14241B]">Obiettivi di stile alimentare</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {MINDFUL_GOALS.map((goal) => {
                const active = draft.goals.includes(goal.id);
                return (
                  <button
                    key={goal.id}
                    type="button"
                    onClick={() => toggleListItem('goals', goal.id)}
                    className={`min-h-[54px] text-left rounded-2xl border p-3.5 transition-colors ${
                      active
                        ? 'border-[#1E6B4B] bg-[#F2F8F4]'
                        : 'border-[#E4E9E3] hover:bg-[#F8FAF7]'
                    }`}
                  >
                    <span className="text-sm font-semibold text-[#14241B] block">{goal.label}</span>
                    <span className="text-xs text-[#596B60] block mt-0.5">{goal.description}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Glycemic Target Range — shown only when diabetes or glycemic stability is active */}
          {draftCapabilities.showGlycemia && (
            <div className="space-y-3 pt-4 border-t border-[#EDF1EC]">
              <h2 className="text-base font-semibold text-[#14241B]">
                Intervallo Glicemico Target (mg/dL)
              </h2>
              <p className="text-xs text-[#596B60]">
                Scegli una fascia di riferimento rapida oppure inserisci i valori indicati dal tuo
                diabetologo.
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'Standard (70–180)', min: 70, max: 180 },
                  { label: 'Anziano prudente (90–180)', min: 90, max: 180 },
                  { label: 'Gravidanza (70–140)', min: 70, max: 140 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setSavedNotice(false);
                      setDraft((p) => ({
                        ...p,
                        glycemicTargetMin: preset.min,
                        glycemicTargetMax: preset.max,
                      }));
                    }}
                    className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                      draft.glycemicTargetMin === preset.min &&
                      draft.glycemicTargetMax === preset.max
                        ? 'border-[#1E6B4B] bg-[#F2F8F4] text-[#14241B]'
                        : 'border-[#E4E9E3] bg-[#FAFBF9] text-[#4A5B50] hover:bg-[#F2F5F1]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-4 max-w-md">
                <div>
                  <label className="block text-xs text-[#596B60] mb-1">Minimo (60–110)</label>
                  <input
                    type="number"
                    min={60}
                    max={110}
                    value={draft.glycemicTargetMin}
                    onChange={(e) => {
                      setSavedNotice(false);
                      setDraft((p) => ({ ...p, glycemicTargetMin: Number(e.target.value) || 70 }));
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3.5 py-2 text-sm font-mono tabular-nums text-[#14241B]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#596B60] mb-1">Massimo (120–240)</label>
                  <input
                    type="number"
                    min={120}
                    max={240}
                    value={draft.glycemicTargetMax}
                    onChange={(e) => {
                      setSavedNotice(false);
                      setDraft((p) => ({ ...p, glycemicTargetMax: Number(e.target.value) || 180 }));
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3.5 py-2 text-sm font-mono tabular-nums text-[#14241B]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Optional Mindful Energy & Overweight Calculator (Saved locally on device) */}
          <div className="space-y-4 pt-4 border-t border-[#EDF1EC]">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[#C4652D]" />
                  <h2 className="text-base font-semibold text-[#14241B]">
                    Fabbisogno Energetico & Gestione del Peso (Facoltativo)
                  </h2>
                </div>
                <p className="text-xs text-[#596B60]">
                  Calcola localmente (formula Mifflin-St Jeor) una fascia calorica serena e sicura
                  per accompagnare un calo graduale in caso di sovrappeso.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={energyProfile.enabled}
              onClick={() =>
                onUpdateEnergyProfile({ ...energyProfile, enabled: !energyProfile.enabled })
              }
              className={`w-full min-h-[54px] flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${
                energyProfile.enabled
                  ? 'border-[#1E6B4B] bg-[#F2F8F4] text-[#14241B]'
                  : 'border-[#E4E9E3] bg-[#FAFBF9] text-[#14241B] hover:bg-[#F5EFE5]'
              }`}
            >
              <div className="min-w-0">
                <span className="block text-sm font-semibold">
                  Mostra stima kcal nel Diario e nella Guida
                </span>
                <span className="block text-xs text-[#596B60] mt-0.5">
                  {energyProfile.enabled
                    ? 'Attivo: vedrai il bilancio kcal giornaliero senza giudizio'
                    : 'Disattivo: nessuna cifra sulle calorie mostrata nel Diario'}
                </span>
              </div>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                  energyProfile.enabled
                    ? 'border-[#1E6B4B] bg-[#1E6B4B]'
                    : 'border-[#9BA89F] bg-[#E8DFD1]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full transition-transform ${
                    energyProfile.enabled
                      ? 'translate-x-5 bg-white'
                      : 'translate-x-1 bg-[#1F2922]'
                  }`}
                />
              </span>
            </button>

            {energyProfile.enabled && (
              <div className="rounded-2xl border border-[#E8DFD1] bg-[#FFFBF3] p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs text-[#596B60] mb-1">Sesso biologico</label>
                    <select
                      value={energyProfile.sex}
                      onChange={(e) =>
                        onUpdateEnergyProfile({
                          ...energyProfile,
                          sex: e.target.value as BiologicalSex,
                        })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-white px-3 py-2 text-sm text-[#14241B]"
                    >
                      <option value="donna">Donna</option>
                      <option value="uomo">Uomo</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#596B60] mb-1">Età (anni)</label>
                    <input
                      type="number"
                      min={18}
                      max={100}
                      value={energyProfile.age}
                      onChange={(e) =>
                        onUpdateEnergyProfile({
                          ...energyProfile,
                          age: Number(e.target.value) || 60,
                        })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-white px-3 py-2 text-sm font-mono tabular-nums text-[#14241B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#596B60] mb-1">Altezza (cm)</label>
                    <input
                      type="number"
                      min={120}
                      max={220}
                      value={energyProfile.heightCm}
                      onChange={(e) =>
                        onUpdateEnergyProfile({
                          ...energyProfile,
                          heightCm: Number(e.target.value) || 165,
                        })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-white px-3 py-2 text-sm font-mono tabular-nums text-[#14241B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#596B60] mb-1">Peso (kg)</label>
                    <input
                      type="number"
                      min={35}
                      max={220}
                      step="0.5"
                      value={energyProfile.weightKg}
                      onChange={(e) =>
                        onUpdateEnergyProfile({
                          ...energyProfile,
                          weightKg: Number(e.target.value) || 70,
                        })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-white px-3 py-2 text-sm font-mono tabular-nums text-[#14241B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#596B60] mb-1">
                      Stile di vita e movimento quotidiano (NEAT)
                    </label>
                    <select
                      value={energyProfile.activityLevel}
                      onChange={(e) =>
                        onUpdateEnergyProfile({
                          ...energyProfile,
                          activityLevel: e.target.value as ActivityLevel,
                        })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-white px-3 py-2 text-sm text-[#14241B]"
                    >
                      {ACTIVITY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label} — {opt.description}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#596B60] mb-1">Obiettivo peso</label>
                    <select
                      value={energyProfile.weightGoal}
                      onChange={(e) =>
                        onUpdateEnergyProfile({
                          ...energyProfile,
                          weightGoal: e.target.value as WeightGoal,
                        })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-white px-3 py-2 text-sm text-[#14241B]"
                    >
                      {WEIGHT_GOAL_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Structured Sport & Exercise Section (ACSM / ISSN / SINU) */}
                <div className="rounded-xl border border-[#E2D9C8] bg-white p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="block text-xs font-semibold text-[#14241B]">
                        Attività sportiva o esercizio strutturato (ACSM / ISSN / SINU)
                      </span>
                      <span className="block text-[11px] text-[#596B60]">
                        Adegua automaticamente dispendio calorico (MET), quota proteica (g/kg) e
                        carboidrati per il recupero muscolare
                      </span>
                    </div>
                    {energyEstimate.dailySportKcal > 0 && (
                      <span className="text-xs font-mono font-semibold text-[#1E6B4B] bg-[#F2F8F4] border border-[#C8DFCE] rounded-lg px-2.5 py-1">
                        +{energyEstimate.dailySportKcal} kcal/giorno medie
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-1">
                      <label className="block text-[11px] text-[#596B60] mb-1">
                        Tipo di sport / esercizio
                      </label>
                      <select
                        value={energyProfile.sportType ?? 'nessuno'}
                        onChange={(e) => {
                          const nextSport = e.target.value as SportType;
                          onUpdateEnergyProfile({
                            ...energyProfile,
                            sportType: nextSport,
                            sportSessionsPerWeek:
                              nextSport === 'nessuno'
                                ? 0
                                : (energyProfile.sportSessionsPerWeek || 3) as SportSessionsPerWeek,
                            sportDurationMinutes:
                              (energyProfile.sportDurationMinutes || 45) as SportDurationMinutes,
                          });
                        }}
                        className="w-full min-h-[42px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3 py-2 text-xs text-[#14241B]"
                      >
                        {SPORT_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#596B60] mb-1">
                        Frequenza settimanale
                      </label>
                      <select
                        disabled={(energyProfile.sportType ?? 'nessuno') === 'nessuno'}
                        value={
                          (energyProfile.sportType ?? 'nessuno') === 'nessuno'
                            ? 0
                            : (energyProfile.sportSessionsPerWeek ?? 3)
                        }
                        onChange={(e) =>
                          onUpdateEnergyProfile({
                            ...energyProfile,
                            sportSessionsPerWeek: Number(e.target.value) as SportSessionsPerWeek,
                          })
                        }
                        className="w-full min-h-[42px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3 py-2 text-xs text-[#14241B] disabled:opacity-50"
                      >
                        {SPORT_FREQUENCY_OPTIONS.filter(
                          (f) =>
                            (energyProfile.sportType ?? 'nessuno') === 'nessuno' || f.sessions > 0,
                        ).map((opt) => (
                          <option key={opt.sessions} value={opt.sessions}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#596B60] mb-1">
                        Durata media seduta
                      </label>
                      <select
                        disabled={(energyProfile.sportType ?? 'nessuno') === 'nessuno'}
                        value={energyProfile.sportDurationMinutes ?? 45}
                        onChange={(e) =>
                          onUpdateEnergyProfile({
                            ...energyProfile,
                            sportDurationMinutes: Number(e.target.value) as SportDurationMinutes,
                          })
                        }
                        className="w-full min-h-[42px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3 py-2 text-xs text-[#14241B] disabled:opacity-50"
                      >
                        {SPORT_DURATION_OPTIONS.map((opt) => (
                          <option key={opt.minutes} value={opt.minutes}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Live Calculated Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  <div className="rounded-xl bg-white border border-[#E8DFD1] p-3">
                    <span className="text-[11px] text-[#596B60] block">IMC (BMI)</span>
                    <span className="text-base font-semibold font-mono tabular-nums text-[#14241B]">
                      {energyEstimate.bmi}
                    </span>
                    <span className="text-[11px] text-[#596B60] block mt-0.5">
                      {energyEstimate.bmiLabel}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E8DFD1] p-3">
                    <span className="text-[11px] text-[#596B60] block">Fabbisogno (TDEE)</span>
                    <span className="text-base font-semibold font-mono tabular-nums text-[#14241B]">
                      ~{energyEstimate.tdeeKcal} kcal
                    </span>
                    <span className="text-[11px] text-[#596B60] block mt-0.5">
                      {energyEstimate.dailySportKcal > 0
                        ? `Incl. +${energyEstimate.dailySportKcal} kcal sport`
                        : 'Mantenimento'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#F2F8F4] border border-[#C8DFCE] p-3">
                    <span className="text-[11px] text-[#4F6256] block">Fascia consigliata</span>
                    <span className="text-base font-semibold font-mono tabular-nums text-[#1E6B4B]">
                      {energyEstimate.targetKcalMin}–{energyEstimate.targetKcalMax}
                    </span>
                    <span className="text-[11px] text-[#4F6256] block mt-0.5">kcal / giorno</span>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E8DFD1] p-3">
                    <span className="text-[11px] text-[#596B60] block">
                      Proteine ({energyEstimate.proteinPerKgRef.toFixed(2)} g/kg)
                    </span>
                    <span className="text-base font-semibold font-mono tabular-nums text-[#C4652D]">
                      ~{energyEstimate.proteinTargetGrams} g
                    </span>
                    <span className="text-[11px] text-[#596B60] block mt-0.5">
                      {energyProfile.age >= 65 ? 'Tutela over 65 (ESPEN)' : 'Tutela massa magra'}
                    </span>
                  </div>
                </div>

                {/* Scientific Macronutrient Distribution Bar */}
                <div className="rounded-xl bg-white border border-[#E8DFD1] p-3 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#14241B]">
                      Ripartizione Macronutrienti Calibrata (LARN 2024 / ESPEN / ISSN)
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#1E6B4B]">
                      CHO {energyEstimate.macroShares.carbsPct}% (~{energyEstimate.carbsTargetGrams}g) ·
                      Prot {energyEstimate.macroShares.proteinPct}% (~{energyEstimate.proteinTargetGrams}g) ·
                      Grassi {energyEstimate.macroShares.fatPct}% (~{energyEstimate.fatTargetGrams}g)
                    </span>
                  </div>
                  <p className="text-[11px] text-[#596B60]">{energyEstimate.scientificRationale}</p>
                </div>

                <p className="text-xs text-[#4A5B50] leading-relaxed">
                  {energyEstimate.safetyNote} I dati peso/altezza restano salvati solo sul tuo
                  dispositivo.
                </p>
              </div>
            )}
          </div>

          {/* Save Button */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {savedNotice ? (
              <p className="text-xs font-medium text-[#1E6B4B] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Preferenze e consenso salvati.</span>
              </p>
            ) : (
              <span className="text-xs text-[#6B7C71]">
                {hasConsent
                  ? 'Le modifiche aggiornano subito alert e consigli.'
                  : 'Seleziona il consenso dati sanitari qui sopra prima di salvare il profilo clinico.'}
              </span>
            )}

            <button
              type="submit"
              disabled={!hasConsent}
              className="min-h-[48px] px-6 rounded-xl bg-[#1E6B4B] text-white text-sm font-semibold hover:bg-[#17553B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              Salva profilo
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
