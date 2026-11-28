import React, { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, ShieldCheck, Sparkles, X } from 'lucide-react';
import { ALLERGEN_CATALOG } from '../data/italianFoods';
import {
  FOCUS_MODULES,
  getActiveFocusModules,
  getProfileCapabilities,
  type FocusModuleId,
} from '../services/profileCapabilities';
import type { EnergyProfile, UserProfile } from '../types/nutrition';

interface QuickOnboardingCardProps {
  profile: UserProfile;
  energyProfile: EnergyProfile;
  onToggleFocusModule: (moduleId: FocusModuleId) => Promise<void>;
  onResetWellness: () => Promise<void>;
  onSaveProfile: (next: UserProfile) => Promise<void>;
  onComplete: () => void;
}

export const QuickOnboardingCard: React.FC<QuickOnboardingCardProps> = ({
  profile,
  energyProfile,
  onToggleFocusModule,
  onResetWellness,
  onSaveProfile,
  onComplete,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [displayName, setDisplayName] = useState(
    profile.displayName && profile.displayName !== 'Ospite' ? profile.displayName : '',
  );
  const [selectedAllergens, setSelectedAllergens] = useState<string[]>(profile.allergens);
  const [hasCeliac, setHasCeliac] = useState<boolean>(profile.conditions.includes('celiachia'));
  const [consentChecked, setConsentChecked] = useState<boolean>(Boolean(profile.consentAcceptedAt));
  const [isSaving, setIsSaving] = useState(false);

  const activeModules = useMemo(
    () => getActiveFocusModules(profile, energyProfile),
    [profile, energyProfile],
  );
  const isGeneralWellness = activeModules.length === 0;
  const capabilities = useMemo(
    () => getProfileCapabilities(profile, energyProfile.enabled),
    [profile, energyProfile.enabled],
  );

  const visibleSectionsText = useMemo(() => {
    const sections = ['Guida', 'Diario', 'Scanner'];
    if (capabilities.showGlycemia) sections.push('Glicemia');
    if (capabilities.showBloodPressure) sections.push('Pressione');
    if (energyProfile.enabled) sections.push('Bilancio kcal');
    return sections.join(' · ');
  }, [capabilities.showGlycemia, capabilities.showBloodPressure, energyProfile.enabled]);

  const toggleAllergen = (id: string) => {
    setSelectedAllergens((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleFinish = async () => {
    setIsSaving(true);
    try {
      const nextConditions = hasCeliac
        ? Array.from(new Set([...profile.conditions, 'celiachia']))
        : profile.conditions.filter((c) => c !== 'celiachia');
      const nextAllergens = hasCeliac
        ? Array.from(new Set([...selectedAllergens, 'glutine']))
        : selectedAllergens;

      await onSaveProfile({
        ...profile,
        displayName: displayName.trim() || profile.displayName || 'Ospite',
        conditions: nextConditions,
        allergens: nextAllergens,
        consentVersion: '1.0',
        consentAcceptedAt: consentChecked
          ? profile.consentAcceptedAt || new Date().toISOString()
          : profile.consentAcceptedAt,
      });
      onComplete();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section
      aria-label="Configurazione iniziale guidata"
      className="rounded-3xl border border-[#DDD3C3] bg-white p-5 sm:p-6 space-y-5 shadow-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#C4652D]">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Configurazione rapida · Passo {step} di 2</span>
          </div>
          <h2 className="text-xl font-semibold text-[#1F2922] tracking-tight">
            {step === 1
              ? 'Cosa vuoi tenere d’occhio con NutriSenso?'
              : 'Allergie, nome e privacy'}
          </h2>
          <p className="text-sm text-[#56645B] leading-relaxed">
            {step === 1
              ? 'Puoi scegliere anche più obiettivi insieme (es. Diabete + Peso + Pressione). Le sezioni si adattano da sole e potrai cambiarle quando vuoi.'
              : 'Indica eventuali allergie così lo scanner e i consigli ti avvisano subito. Tutto resta sul tuo dispositivo.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onComplete}
          aria-label="Salta configurazione iniziale"
          className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-[#56645B] hover:text-[#1F2922] hover:bg-[#FAF7F2] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <span>Salta</span>
          <X className="w-4 h-4" />
        </button>
      </div>

      {step === 1 ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <button
              type="button"
              aria-pressed={isGeneralWellness}
              onClick={() => void onResetWellness()}
              className={`min-h-[60px] text-left rounded-2xl border p-3.5 transition-colors flex items-start justify-between gap-2 ${
                isGeneralWellness
                  ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white'
                  : 'border-[#E8DFD1] bg-[#FFFBF3] text-[#1F2922] hover:bg-[#F7EFE0]'
              }`}
            >
              <span className="min-w-0">
                <span className="text-sm font-semibold block leading-tight">
                  Solo benessere generale
                </span>
                <span
                  className={`text-xs block mt-1 leading-snug ${
                    isGeneralWellness ? 'text-white/90' : 'text-[#56645B]'
                  }`}
                >
                  Dieta mediterranea CREA senza grafici clinici
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                  isGeneralWellness
                    ? 'border-white bg-white/20 text-white'
                    : 'border-[#C8BEB0] bg-white'
                }`}
              >
                {isGeneralWellness && <Check className="w-3.5 h-3.5" />}
              </span>
            </button>

            {FOCUS_MODULES.map((mod) => {
              const selected = activeModules.includes(mod.id);
              return (
                <button
                  key={mod.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => void onToggleFocusModule(mod.id)}
                  className={`min-h-[60px] text-left rounded-2xl border p-3.5 transition-colors flex items-start justify-between gap-2 ${
                    selected
                      ? 'border-[#1E6B4B] bg-[#1E6B4B] text-white'
                      : 'border-[#E8DFD1] bg-[#FAF7F2] text-[#1F2922] hover:bg-[#F2EBE0]'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="text-sm font-semibold block leading-tight">{mod.label}</span>
                    <span
                      className={`text-xs block mt-1 leading-snug ${
                        selected ? 'text-white/90' : 'text-[#56645B]'
                      }`}
                    >
                      {mod.shortDesc}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      selected
                        ? 'border-white bg-white/20 text-white'
                        : 'border-[#C8BEB0] bg-white'
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" />}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl bg-[#FAF6EE] border border-[#EDE3D4] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#4A5B50]">
              <strong className="text-[#1F2922]">Sezioni attive per te:</strong>{' '}
              {visibleSectionsText}
            </p>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17553B] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Avanti: allergie e privacy</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="max-w-sm">
            <label
              htmlFor="onboarding-name"
              className="block text-xs font-medium text-[#4A5B50] mb-1.5"
            >
              Come preferisci essere chiamato? (facoltativo)
            </label>
            <input
              id="onboarding-name"
              type="text"
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Es. Maria, Giuseppe…"
              className="w-full min-h-[44px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] px-3.5 py-2 text-sm text-[#1F2922] focus:outline-none focus:border-[#1E6B4B]"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#4A5B50]">
              Hai allergie o intolleranze da segnalare? (tocca per selezionare)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                aria-pressed={hasCeliac}
                onClick={() => setHasCeliac((prev) => !prev)}
                className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold text-left transition-colors ${
                  hasCeliac
                    ? 'border-[#B91C1C] bg-red-50 text-[#991B1B]'
                    : 'border-[#E8DFD1] bg-[#FAF7F2] text-[#1F2922] hover:bg-[#F2EBE0]'
                }`}
              >
                Celiachia (senza glutine)
              </button>
              {ALLERGEN_CATALOG.slice(0, 7).map((item) => {
                const active = selectedAllergens.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleAllergen(item.id)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium text-left transition-colors ${
                      active
                        ? 'border-[#B91C1C] bg-red-50 text-[#991B1B]'
                        : 'border-[#E8DFD1] bg-[#FAF7F2] text-[#1F2922] hover:bg-[#F2EBE0]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E8DFD1] bg-[#FFFBF3] p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 h-5 w-5 rounded accent-[#1E6B4B] shrink-0"
              />
              <span className="text-xs text-[#384A3F] leading-relaxed">
                <strong className="text-[#1F2922] flex items-center gap-1.5 mb-0.5">
                  <ShieldCheck className="w-4 h-4 text-[#1E6B4B] shrink-0" />
                  <span>Consenso dati benessere e avviso non medico (GDPR Art. 9)</span>
                </strong>
                Acconsento a salvare le mie preferenze su questo dispositivo (e su Google solo se
                scelgo di accedere). NutriSenso è una guida educativa CREA e non sostituisce il
                medico.
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[46px] inline-flex items-center gap-1.5 rounded-xl border border-[#DDD3C3] bg-white px-4 py-2 text-sm font-medium text-[#1F2922] hover:bg-[#FAF7F2] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Indietro</span>
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleFinish()}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#17553B] disabled:opacity-50 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>{isSaving ? 'Salvataggio…' : 'Salva e inizia'}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
