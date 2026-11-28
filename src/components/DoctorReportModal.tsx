import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Printer, X } from 'lucide-react';
import { calculateEnergyEstimate, resolveMealKcal } from '../services/energyCalculator';
import { getProfileBadgeLabels, toLocalDateKey } from '../services/nutriUtils';
import { getProfileCapabilities } from '../services/profileCapabilities';
import { classifyBloodPressure } from './BloodPressureTracker';
import type {
  BloodPressureContext,
  BloodPressureReading,
  EnergyProfile,
  GlucoseContext,
  GlucoseReading,
  MealEntry,
  MealNutritionExtra,
  UserProfile,
} from '../types/nutrition';

interface DoctorReportModalProps {
  profile: UserProfile;
  energyProfile: EnergyProfile;
  mealNutritionMap: Record<string, MealNutritionExtra>;
  meals: MealEntry[];
  glucoseReadings: GlucoseReading[];
  bloodPressureReadings: BloodPressureReading[];
  onClose: () => void;
}

const GLUCOSE_CTX_SHORT: Record<GlucoseContext, string> = {
  digiuno: 'A digiuno',
  pre_pasto: 'Pre-pasto',
  post_pasto_2h: '2h post-pasto',
  notturno: 'Sera / notte',
  cgm_continuo: 'Sensore CGM',
  attivita: 'Dopo attività',
};

const BP_CTX_SHORT: Record<BloodPressureContext, string> = {
  mattina_riposo: 'Mattina',
  sera_riposo: 'Sera',
  post_attivita: 'Dopo attività',
  sintomi: 'Con sintomi',
  controllo_medico: 'Ambulatorio',
};

export const DoctorReportModal: React.FC<DoctorReportModalProps> = ({
  profile,
  energyProfile,
  mealNutritionMap,
  meals,
  glucoseReadings,
  bloodPressureReadings,
  onClose,
}) => {
  const [daysRange, setDaysRange] = useState<7 | 30>(30);

  const capabilities = useMemo(
    () => getProfileCapabilities(profile, energyProfile.enabled),
    [profile, energyProfile.enabled],
  );
  const energyEstimate = useMemo(
    () => (energyProfile.enabled ? calculateEnergyEstimate(energyProfile) : null),
    [energyProfile],
  );

  const cutoffMs = useMemo(() => Date.now() - daysRange * 24 * 3600 * 1000, [daysRange]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const filteredBp = useMemo(
    () =>
      [...bloodPressureReadings]
        .filter((r) => {
          const t = new Date(r.recordedAt).getTime();
          return !Number.isNaN(t) && t >= cutoffMs;
        })
        .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()),
    [bloodPressureReadings, cutoffMs],
  );

  const filteredGlucose = useMemo(
    () =>
      [...glucoseReadings]
        .filter((r) => {
          const t = new Date(r.recordedAt).getTime();
          return !Number.isNaN(t) && t >= cutoffMs;
        })
        .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()),
    [glucoseReadings, cutoffMs],
  );

  const filteredMeals = useMemo(
    () =>
      [...meals]
        .filter((m) => {
          const t = new Date(m.eatenAt).getTime();
          return !Number.isNaN(t) && t >= cutoffMs;
        })
        .sort((a, b) => new Date(b.eatenAt).getTime() - new Date(a.eatenAt).getTime()),
    [meals, cutoffMs],
  );

  const bpSummary = useMemo(() => {
    if (filteredBp.length === 0) return null;
    const avgSys = Math.round(
      filteredBp.reduce((s, r) => s + r.systolic, 0) / filteredBp.length,
    );
    const avgDia = Math.round(
      filteredBp.reduce((s, r) => s + r.diastolic, 0) / filteredBp.length,
    );
    const withPulse = filteredBp.filter((r) => r.pulse > 0);
    const avgPulse =
      withPulse.length > 0
        ? Math.round(withPulse.reduce((s, r) => s + r.pulse, 0) / withPulse.length)
        : null;
    const inRange = filteredBp.filter(
      (r) => r.systolic >= 90 && r.systolic < 135 && r.diastolic >= 60 && r.diastolic < 85,
    ).length;
    const maxSys = Math.max(...filteredBp.map((r) => r.systolic));
    const minSys = Math.min(...filteredBp.map((r) => r.systolic));
    return {
      count: filteredBp.length,
      avgSys,
      avgDia,
      avgPulse,
      inRangePct: Math.round((inRange / filteredBp.length) * 100),
      minSys,
      maxSys,
    };
  }, [filteredBp]);

  const glucoseSummary = useMemo(() => {
    if (filteredGlucose.length === 0) return null;
    const avg = Math.round(
      filteredGlucose.reduce((s, r) => s + r.valueMgDl, 0) / filteredGlucose.length,
    );
    const inRange = filteredGlucose.filter(
      (r) =>
        r.valueMgDl >= profile.glycemicTargetMin && r.valueMgDl <= profile.glycemicTargetMax,
    ).length;
    const lowCount = filteredGlucose.filter((r) => r.valueMgDl < 70).length;
    const highCount = filteredGlucose.filter((r) => r.valueMgDl >= 250).length;
    const gmi =
      filteredGlucose.length >= 14 ? Number((3.31 + 0.02392 * avg).toFixed(1)) : null;
    return {
      count: filteredGlucose.length,
      avg,
      tir: Math.round((inRange / filteredGlucose.length) * 100),
      lowCount,
      highCount,
      gmi,
    };
  }, [filteredGlucose, profile.glycemicTargetMin, profile.glycemicTargetMax]);

  const mealSummary = useMemo(() => {
    if (filteredMeals.length === 0) return null;
    const distinctDays = new Set(
      filteredMeals.map((m) => toLocalDateKey(new Date(m.eatenAt))),
    ).size;
    const freshPct = Math.round(
      (filteredMeals.filter((m) => m.novaGroup <= 2).length / filteredMeals.length) * 100,
    );
    const totalFiber = filteredMeals.reduce((s, m) => s + m.fiberGrams, 0);
    const totalCarbs = filteredMeals.reduce((s, m) => s + m.carbsGrams, 0);
    const totalKcal = filteredMeals.reduce(
      (s, m) => s + resolveMealKcal(m, mealNutritionMap),
      0,
    );
    return {
      count: filteredMeals.length,
      days: distinctDays,
      freshPct,
      avgDailyFiber: Math.round((totalFiber / Math.max(1, distinctDays)) * 10) / 10,
      avgDailyCarbs: Math.round(totalCarbs / Math.max(1, distinctDays)),
      avgDailyKcal: Math.round(totalKcal / Math.max(1, distinctDays)),
    };
  }, [filteredMeals, mealNutritionMap]);

  const { conditionLabels, allergenLabels } = useMemo(() => {
    const badges = getProfileBadgeLabels(profile, { conditions: 20, allergens: 20 });
    const nextAllergens =
      profile.conditions.includes('celiachia') && !profile.allergens.includes('glutine')
        ? [...badges.allergenLabels, 'Glutine']
        : badges.allergenLabels;
    return { conditionLabels: badges.conditionLabels, allergenLabels: nextAllergens };
  }, [profile]);

  const showBpSection = capabilities.showBloodPressure || bloodPressureReadings.length > 0;
  const showGlucoseSection = capabilities.showGlycemia || glucoseReadings.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Riepilogo personale per il medico"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="doctor-report-overlay fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4"
    >
      <div className="doctor-report-printable w-full sm:max-w-3xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white border border-[#E8DFD1] p-5 sm:p-8 space-y-6">
        {/* Interactive Modal Controls (Hidden when printing) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFE8DC]">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#1E6B4B]" />
            <span className="text-base font-semibold text-[#1F2922]">
              Riepilogo per la visita medica
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 bg-[#EFE8DC] rounded-xl">
              {([7, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDaysRange(d)}
                  className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    daysRange === d
                      ? 'bg-white text-[#1F2922] shadow-xs'
                      : 'text-[#56645B] hover:text-[#1F2922]'
                  }`}
                >
                  Ultimi {d} giorni
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#1E6B4B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17553B] transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Stampa / Salva PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi riepilogo medico"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[#DDD3C3] text-[#4A5B50] hover:bg-[#FAF7F2]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Document Header */}
        <header className="space-y-2 border-b border-[#E8DFD1] pb-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-2xl font-semibold text-[#1F2922] tracking-tight">
              NutriSenso — Diario Personale ({daysRange} giorni)
            </h2>
            <span className="text-xs text-[#56645B] font-mono tabular-nums">
              Generato il{' '}
              {new Date().toLocaleDateString('it-IT', {
                day: '2-digit',
                month: 'long',
                year: 'numeric',
              })}
            </span>
          </div>
          <p className="text-sm text-[#1F2922]">
            <strong>Persona:</strong> {profile.displayName || 'Utente NutriSenso'}
            {' · '}
            <strong>Periodo analizzato:</strong> ultimi {daysRange} giorni
          </p>
          <p className="text-xs text-[#56645B] leading-relaxed">
            Appunto educativo personale raccolto autonomamente dall&apos;utente per facilitare il
            colloquio clinico. Non costituisce referto medico né dispositivo diagnostico.
          </p>
        </header>

        {/* Section 1: Clinical Profile & Allergens */}
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-[#1F2922]">
            1. Profilo e attenzioni dichiarate
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-[#E8DFD1] bg-[#FAF7F2] p-4 text-xs text-[#1F2922]">
            <div>
              <span className="text-[#56645B] block">Condizioni monitorate</span>
              <span className="font-medium">
                {conditionLabels.length > 0 ? conditionLabels.join(', ') : 'Benessere generale'}
              </span>
            </div>
            <div>
              <span className="text-[#56645B] block">Allergie e intolleranze</span>
              <span className="font-medium">
                {allergenLabels.length > 0 ? allergenLabels.join(', ') : 'Nessuna dichiarata'}
              </span>
            </div>
            {capabilities.showGlycemia && (
              <div>
                <span className="text-[#56645B] block">Fascia glicemica impostata</span>
                <span className="font-mono tabular-nums font-medium">
                  {profile.glycemicTargetMin}–{profile.glycemicTargetMax} mg/dL
                </span>
              </div>
            )}
            {energyEstimate && (
              <div>
                <span className="text-[#56645B] block">Antropometria e fascia kcal</span>
                <span className="font-mono tabular-nums font-medium">
                  {energyProfile.weightKg} kg · {energyProfile.heightCm} cm · IMC{' '}
                  {energyEstimate.bmi} ({energyEstimate.targetKcalMin}–{energyEstimate.targetKcalMax}{' '}
                  kcal)
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Section 2: Blood Pressure */}
        {showBpSection && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-[#1F2922]">
              2. Pressione arteriosa domiciliare (ultimi {daysRange} giorni)
            </h3>
            {bpSummary ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-xl border border-[#E8DFD1] p-3">
                    <span className="text-[#56645B] block">Media nel periodo</span>
                    <span className="text-base font-semibold font-mono tabular-nums text-[#1F2922]">
                      {bpSummary.avgSys}/{bpSummary.avgDia} mmHg
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E8DFD1] p-3">
                    <span className="text-[#56645B] block">In fascia &lt;135/85</span>
                    <span className="text-base font-semibold font-mono tabular-nums text-[#1E6B4B]">
                      {bpSummary.inRangePct}%
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E8DFD1] p-3">
                    <span className="text-[#56645B] block">Massima min–max</span>
                    <span className="text-base font-semibold font-mono tabular-nums text-[#1F2922]">
                      {bpSummary.minSys}–{bpSummary.maxSys}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E8DFD1] p-3">
                    <span className="text-[#56645B] block">Misure / Battiti medi</span>
                    <span className="text-base font-semibold font-mono tabular-nums text-[#1F2922]">
                      {bpSummary.count}
                      {bpSummary.avgPulse ? ` · ${bpSummary.avgPulse} bpm` : ''}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[#E8DFD1]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#FAF7F2] text-[#56645B] border-b border-[#E8DFD1]">
                        <th className="py-2 px-3 font-semibold">Data e ora</th>
                        <th className="py-2 px-3 font-semibold">Valore</th>
                        <th className="py-2 px-3 font-semibold">Battiti</th>
                        <th className="py-2 px-3 font-semibold">Fascia</th>
                        <th className="py-2 px-3 font-semibold">Momento / Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE8DC]">
                      {filteredBp.slice(0, 25).map((r) => {
                        const cls = classifyBloodPressure(r.systolic, r.diastolic);
                        return (
                          <tr key={r.id}>
                            <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                              {new Date(r.recordedAt).toLocaleString('it-IT', {
                                day: '2-digit',
                                month: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums font-semibold whitespace-nowrap">
                              {r.systolic}/{r.diastolic} mmHg
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                              {r.pulse > 0 ? `${r.pulse} bpm` : '–'}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">{cls.badgeLabel}</td>
                            <td className="py-2 px-3 text-[#4A5B50]">
                              {BP_CTX_SHORT[r.context]} ({r.arm === 'destro' ? 'dx' : 'sx'})
                              {r.note ? ` · ${r.note}` : ''}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="text-xs text-[#56645B] rounded-xl border border-[#E8DFD1] p-3">
                Nessuna misura di pressione registrata negli ultimi {daysRange} giorni.
              </p>
            )}
          </section>
        )}

        {/* Section 3: Glycemia */}
        {showGlucoseSection && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-[#1F2922]">
              {showBpSection ? '3' : '2'}. Andamento glicemico (ultimi {daysRange} giorni)
            </h3>
            {glucoseSummary ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-xl border border-[#E8DFD1] p-3">
                    <span className="text-[#56645B] block">Media glicemia</span>
                    <span className="text-base font-semibold font-mono tabular-nums text-[#1F2922]">
                      {glucoseSummary.avg} mg/dL
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E8DFD1] p-3">
                    <span className="text-[#56645B] block">
                      In fascia ({profile.glycemicTargetMin}–{profile.glycemicTargetMax})
                    </span>
                    <span className="text-base font-semibold font-mono tabular-nums text-[#1E6B4B]">
                      {glucoseSummary.tir}%
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E8DFD1] p-3">
                    <span className="text-[#56645B] block">Episodi &lt;70 / ≥250</span>
                    <span className="text-base font-semibold font-mono tabular-nums text-[#1F2922]">
                      {glucoseSummary.lowCount} / {glucoseSummary.highCount}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E8DFD1] p-3">
                    <span className="text-[#56645B] block">Misure / GMI stimata</span>
                    <span className="text-base font-semibold font-mono tabular-nums text-[#1F2922]">
                      {glucoseSummary.count}
                      {glucoseSummary.gmi !== null ? ` · ${glucoseSummary.gmi}%` : ''}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[#E8DFD1]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#FAF7F2] text-[#56645B] border-b border-[#E8DFD1]">
                        <th className="py-2 px-3 font-semibold">Data e ora</th>
                        <th className="py-2 px-3 font-semibold">Glicemia</th>
                        <th className="py-2 px-3 font-semibold">Momento</th>
                        <th className="py-2 px-3 font-semibold">CHO pasto</th>
                        <th className="py-2 px-3 font-semibold">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE8DC]">
                      {filteredGlucose.slice(0, 25).map((r) => (
                        <tr key={r.id}>
                          <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                            {new Date(r.recordedAt).toLocaleString('it-IT', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums font-semibold whitespace-nowrap">
                            {r.valueMgDl} mg/dL
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {GLUCOSE_CTX_SHORT[r.context]}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                            {r.carbsContextGrams > 0 ? `${r.carbsContextGrams} g` : '–'}
                          </td>
                          <td className="py-2 px-3 text-[#4A5B50]">{r.note || '–'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="text-xs text-[#56645B] rounded-xl border border-[#E8DFD1] p-3">
                Nessuna misura glicemica registrata negli ultimi {daysRange} giorni.
              </p>
            )}
          </section>
        )}

        {/* Section 4: Nutrition Habits */}
        <section className="space-y-2.5">
          <h3 className="text-sm font-semibold text-[#1F2922]">
            {(showBpSection ? 1 : 0) + (showGlucoseSection ? 1 : 0) + 2}. Sintesi alimentare
            (Diario CREA)
          </h3>
          {mealSummary ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-xl border border-[#E8DFD1] p-3">
                <span className="text-[#56645B] block">Pasti registrati</span>
                <span className="text-base font-semibold font-mono tabular-nums text-[#1F2922]">
                  {mealSummary.count} ({mealSummary.days} gg)
                </span>
              </div>
              <div className="rounded-xl border border-[#E8DFD1] p-3">
                <span className="text-[#56645B] block">Pasti freschi (NOVA 1–2)</span>
                <span className="text-base font-semibold font-mono tabular-nums text-[#1E6B4B]">
                  {mealSummary.freshPct}%
                </span>
              </div>
              <div className="rounded-xl border border-[#E8DFD1] p-3">
                <span className="text-[#56645B] block">Fibre medie / giorno</span>
                <span className="text-base font-semibold font-mono tabular-nums text-[#1E6B4B]">
                  {mealSummary.avgDailyFiber} g
                </span>
              </div>
              <div className="rounded-xl border border-[#E8DFD1] p-3">
                <span className="text-[#56645B] block">
                  {energyProfile.enabled ? 'Energia media / giorno' : 'Carboidrati medi / giorno'}
                </span>
                <span className="text-base font-semibold font-mono tabular-nums text-[#C4652D]">
                  {energyProfile.enabled
                    ? `~${mealSummary.avgDailyKcal} kcal`
                    : `${mealSummary.avgDailyCarbs} g`}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#56645B] rounded-xl border border-[#E8DFD1] p-3">
              Nessun pasto registrato negli ultimi {daysRange} giorni.
            </p>
          )}
        </section>
      </div>
    </div>
  );
};
