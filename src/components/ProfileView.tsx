import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  LogIn,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ALLERGEN_CATALOG, HEALTH_CONDITIONS, MINDFUL_GOALS } from '../data/italianFoods';
import { PWAInstallButton } from './PWAControls';
import type { UserProfile } from '../types/nutrition';

interface ProfileViewProps {
  user: User | null;
  cloudSynced: boolean;
  authError: string | null;
  profile: UserProfile;
  onLoginGoogle: () => Promise<void>;
  onLogout: () => Promise<void>;
  onSaveProfile: (next: UserProfile) => Promise<void>;
  onExportData: () => void;
  onEraseAllData: () => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  cloudSynced,
  authError,
  profile,
  onLoginGoogle,
  onLogout,
  onSaveProfile,
  onExportData,
  onEraseAllData,
}) => {
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmErase, setConfirmErase] = useState(false);
  const [isErasing, setIsErasing] = useState(false);
  const [eraseDone, setEraseDone] = useState(false);

  const hasConsent = Boolean(draft.consentAcceptedAt);

  const toggleListItem = (field: 'conditions' | 'allergens' | 'goals', id: string) => {
    setSavedNotice(false);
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
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#14241B] tracking-tight">
          Profilo Clinico, Privacy & Cloud
        </h1>
        <p className="text-sm text-[#596B60] mt-1">
          Personalizza alert allergeni, patologie e target glicemici, gestisci il consenso GDPR e
          sincronizza i dati storici con Google.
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

          {/* PWA Install & Offline Card */}
          <section className="bg-white rounded-3xl border border-[#E4E9E3] p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-[#1E6B4B]" />
              <h2 className="text-base font-semibold text-[#14241B]">App Mobile PWA & Offline</h2>
            </div>
            <p className="text-xs text-[#4A5B50] leading-relaxed">
              Installa NutriSenso sulla schermata Home del telefono: si aggiorna da sola, funziona
              offline e salva i tuoi dati localmente sul dispositivo (il cloud Google è facoltativo).
            </p>
            <PWAInstallButton variant="full" />
            <p className="text-[11px] text-[#6B7C71]">
              Service Worker Workbox e cache locale abilitati.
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
          {/* Explicit GDPR Art. 9 & Clinical Consent Box */}
          <div className="rounded-2xl border border-[#D4DDD3] bg-[#F7FAF6] p-4 space-y-3">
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

          {/* Glycemic Target Range */}
          <div className="space-y-3 pt-4 border-t border-[#EDF1EC]">
            <h2 className="text-base font-semibold text-[#14241B]">
              Intervallo Glicemico Target (mg/dL)
            </h2>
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
