import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  HeartPulse,
  Info,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  BloodPressureArm,
  BloodPressureContext,
  BloodPressureReading,
} from '../types/nutrition';

interface BloodPressureTrackerProps {
  readings: BloodPressureReading[];
  onAddReading: (
    reading: Omit<BloodPressureReading, 'id' | 'userId'>,
  ) => Promise<BloodPressureReading>;
  onDeleteReading: (readingId: string) => Promise<void>;
  onOpenDoctorReport: () => void;
}

const CONTEXT_LABELS: Record<BloodPressureContext, string> = {
  mattina_riposo: 'Mattina a riposo',
  sera_riposo: 'Sera a riposo',
  post_attivita: 'Dopo attività',
  sintomi: 'Con sintomi (es. mal di testa / capogiro)',
  controllo_medico: 'Controllo in ambulatorio / farmacia',
};

const ARM_LABELS: Record<BloodPressureArm, string> = {
  sinistro: 'Braccio sinistro',
  destro: 'Braccio destro',
};

type BpSeverity = 'urgent' | 'high' | 'elevated' | 'normal' | 'low';

export interface BpClassification {
  severity: BpSeverity;
  badgeLabel: string;
  badgeClass: string;
  feedbackTitle: string;
  feedbackText: string;
}

/**
 * Classifies a home blood pressure reading according to ESH 2023 / SIIA Italian guidelines.
 * Home threshold for hypertension is >= 135/85 mmHg (corresponding to 140/90 in clinic).
 */
export function classifyBloodPressure(systolic: number, diastolic: number): BpClassification {
  if (systolic >= 180 || diastolic >= 120) {
    return {
      severity: 'urgent',
      badgeLabel: 'Molto alta (≥180/120)',
      badgeClass: 'border-red-300 bg-red-50 text-[#991B1B]',
      feedbackTitle: 'Valore molto elevato — resta calmo e ricontrolla',
      feedbackText:
        'Riposa seduto 5 minuti in silenzio e rimisura. Se il valore resta ≥ 180/120 mmHg oppure compaiono dolore al petto, affanno, forte mal di testa, disturbi visivi o debolezza a un lato del corpo, chiama subito il 112/118 o recati al Pronto Soccorso.',
    };
  }

  if (systolic < 90 || diastolic < 60) {
    return {
      severity: 'low',
      badgeLabel: 'Bassa (<90/60)',
      badgeClass: 'border-amber-300 bg-amber-50 text-[#92400E]',
      feedbackTitle: 'Pressione tendenzialmente bassa',
      feedbackText:
        'Se avverti capogiri, debolezza o vista offuscata, siediti o sdraiati con le gambe leggermente sollevate, bevi un bicchiere d’acqua e rialzati piano. Se assumi farmaci per la pressione, segnala questi episodi al tuo medico.',
    };
  }

  if (systolic >= 135 || diastolic >= 85) {
    return {
      severity: 'high',
      badgeLabel: 'Sopra soglia casa (≥135/85)',
      badgeClass: 'border-amber-300 bg-amber-50 text-[#92400E]',
      feedbackTitle: 'Sopra la fascia consigliata per casa (135/85 mmHg)',
      feedbackText:
        'Un singolo valore può salire per stress, fretta o pasto salato. Ripeti la misura a riposo nei prossimi giorni, cura poco sale (< 5g/giorno) e condividi lo storico con il tuo medico senza cambiare da solo la terapia.',
    };
  }

  if (systolic >= 130 || diastolic >= 80) {
    return {
      severity: 'elevated',
      badgeLabel: 'Normale-alta',
      badgeClass: 'border-[#E8DFD1] bg-[#FFFBF3] text-[#8A4216]',
      feedbackTitle: 'Valore normale-alto — buona attenzione quotidiana',
      feedbackText:
        'Sei vicino alla soglia di riferimento: una passeggiata regolare, verdure ricche di potassio e l’uso di erbe aromatiche al posto del sale aiutano a mantenerla serena.',
    };
  }

  return {
    severity: 'normal',
    badgeLabel: 'Nella norma',
    badgeClass: 'border-[#CDE2D5] bg-[#F2F8F4] text-[#1E6B4B]',
    feedbackTitle: 'Ottimo valore, nella norma domiciliare',
    feedbackText:
      'La tua pressione è ben equilibrata (< 130/80 mmHg). Continua con le tue buone abitudini e registra periodicamente le misure per il tuo medico.',
  };
}

function getLocalDateTimeValue(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export const BloodPressureTracker: React.FC<BloodPressureTrackerProps> = ({
  readings,
  onAddReading,
  onDeleteReading,
  onOpenDoctorReport,
}) => {
  const [systolicInput, setSystolicInput] = useState('126');
  const [diastolicInput, setDiastolicInput] = useState('78');
  const [pulseInput, setPulseInput] = useState('70');
  const [context, setContext] = useState<BloodPressureContext>('mattina_riposo');
  const [arm, setArm] = useState<BloodPressureArm>('sinistro');
  const [recordedAtLocal, setRecordedAtLocal] = useState(() => getLocalDateTimeValue());
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<BpClassification | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  const sortedDesc = useMemo(
    () =>
      [...readings].sort(
        (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime(),
      ),
    [readings],
  );

  const latest = sortedDesc[0] || null;

  const stats = useMemo(() => {
    if (sortedDesc.length === 0) {
      return {
        avg7Sys: null as number | null,
        avg7Dia: null as number | null,
        avg7Pulse: null as number | null,
        avg7Count: 0,
        inRangePct: null as number | null,
      };
    }

    const sevenDaysAgo = Date.now() - 7 * 24 * 3600 * 1000;
    const last7 = sortedDesc.filter((r) => new Date(r.recordedAt).getTime() >= sevenDaysAgo);
    const pool = last7.length > 0 ? last7 : sortedDesc.slice(0, 14);

    const avg7Sys = Math.round(pool.reduce((s, r) => s + r.systolic, 0) / pool.length);
    const avg7Dia = Math.round(pool.reduce((s, r) => s + r.diastolic, 0) / pool.length);
    const withPulse = pool.filter((r) => r.pulse > 0);
    const avg7Pulse =
      withPulse.length > 0
        ? Math.round(withPulse.reduce((s, r) => s + r.pulse, 0) / withPulse.length)
        : null;

    const inRangeCount = sortedDesc.filter(
      (r) => r.systolic >= 90 && r.systolic < 135 && r.diastolic >= 60 && r.diastolic < 85,
    ).length;
    const inRangePct = Math.round((inRangeCount / sortedDesc.length) * 100);

    return {
      avg7Sys,
      avg7Dia,
      avg7Pulse,
      avg7Count: pool.length,
      inRangePct,
    };
  }, [sortedDesc]);

  const chartData = useMemo(() => {
    return [...sortedDesc]
      .slice(0, 30)
      .reverse()
      .map((r) => {
        const dt = new Date(r.recordedAt);
        return {
          label: dt.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }),
          fullDate: dt.toLocaleString('it-IT', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }),
          systolic: r.systolic,
          diastolic: r.diastolic,
          pulse: r.pulse,
          contextLabel: CONTEXT_LABELS[r.context],
        };
      });
  }, [sortedDesc]);

  const yDomain = useMemo<[number, number]>(() => {
    if (chartData.length === 0) return [50, 180];
    const minDia = Math.min(...chartData.map((d) => d.diastolic));
    const maxSys = Math.max(...chartData.map((d) => d.systolic));
    const low = Math.max(30, Math.floor((Math.min(minDia, 60) - 10) / 10) * 10);
    const high = Math.min(260, Math.ceil((Math.max(maxSys, 150) + 15) / 10) * 10);
    return [low, high];
  }, [chartData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const sys = Math.round(Number(systolicInput));
    const dia = Math.round(Number(diastolicInput));
    const trimmedPulse = pulseInput.trim();
    const pulse = trimmedPulse ? Math.round(Number(trimmedPulse)) : 0;

    if (!Number.isFinite(sys) || sys < 60 || sys > 260) {
      setFormError('Inserisci una pressione Massima (sistolica) valida tra 60 e 260 mmHg.');
      return;
    }
    if (!Number.isFinite(dia) || dia < 35 || dia > 160) {
      setFormError('Inserisci una pressione Minima (diastolica) valida tra 35 e 160 mmHg.');
      return;
    }
    if (dia >= sys) {
      setFormError('La pressione Massima (sistolica) deve essere più alta della Minima (diastolica).');
      return;
    }
    if (pulse !== 0 && (!Number.isFinite(pulse) || pulse < 30 || pulse > 220)) {
      setFormError('I battiti devono essere compresi tra 30 e 220 bpm (oppure lascia vuoto).');
      return;
    }

    const parsedDate = recordedAtLocal ? new Date(recordedAtLocal) : new Date();
    const isoDate = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    setIsSaving(true);
    try {
      await onAddReading({
        systolic: sys,
        diastolic: dia,
        pulse,
        context,
        arm,
        note: note.trim(),
        recordedAt: isoDate,
      });
      setLastFeedback(classifyBloodPressure(sys, dia));
      setNote('');
      setRecordedAtLocal(getLocalDateTimeValue());
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Impossibile salvare la misura.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportCsv = () => {
    if (sortedDesc.length === 0) return;
    const header = [
      'Data',
      'Ora',
      'Massima (mmHg)',
      'Minima (mmHg)',
      'Battiti (bpm)',
      'Fascia domiciliare',
      'Momento',
      'Braccio',
      'Note',
    ];
    const rows = sortedDesc.map((r) => {
      const dt = new Date(r.recordedAt);
      const cls = classifyBloodPressure(r.systolic, r.diastolic);
      const safeNote = r.note.replace(/[\r\n;]+/g, ' ').trim();
      return [
        dt.toLocaleDateString('it-IT'),
        dt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
        String(r.systolic),
        String(r.diastolic),
        r.pulse > 0 ? String(r.pulse) : '',
        cls.badgeLabel,
        CONTEXT_LABELS[r.context],
        ARM_LABELS[r.arm],
        safeNote,
      ].join(';');
    });

    // UTF-8 BOM for clean accented character rendering in Excel (Italy)
    const csvContent = `\uFEFF${header.join(';')}\n${rows.join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nutrisenso-pressione-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header & Doctor CSV Export */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#1F2922] tracking-tight">
            Diario della Pressione
          </h1>
          <p className="text-sm text-[#56645B] mt-1">
            Registra periodicamente la pressione a casa, osserva l&apos;andamento medio degli ultimi
            7 giorni e porta lo storico ordinato al tuo medico.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenDoctorReport}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17553B] transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4" />
            <span>Riepilogo medico (PDF)</span>
          </button>
          <button
            type="button"
            disabled={sortedDesc.length === 0}
            onClick={handleExportCsv}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDD3C3] bg-white px-4 py-2 text-xs font-semibold text-[#1F2922] hover:bg-[#F5EFE5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 text-[#1E6B4B]" />
            <span>Esporta CSV</span>
          </button>
        </div>
      </div>

      {/* 4 Reassuring KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-[#E8DFD1] p-4 space-y-1">
          <p className="text-xs text-[#56645B]">Ultima misura</p>
          {latest ? (
            <>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#1F2922]">
                {latest.systolic}/{latest.diastolic}
                <span className="text-xs font-normal text-[#66736A] ml-1">mmHg</span>
              </p>
              <p className="text-xs text-[#56645B] tabular-nums">
                {latest.pulse > 0 ? `${latest.pulse} bpm · ` : ''}
                {classifyBloodPressure(latest.systolic, latest.diastolic).badgeLabel}
              </p>
            </>
          ) : (
            <p className="text-sm text-[#66736A] pt-1">Nessuna misura</p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-[#E8DFD1] p-4 space-y-1">
          <p className="text-xs text-[#56645B]">Media recente (7 giorni)</p>
          {stats.avg7Sys !== null && stats.avg7Dia !== null ? (
            <>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#C4652D]">
                {stats.avg7Sys}/{stats.avg7Dia}
                <span className="text-xs font-normal text-[#66736A] ml-1">mmHg</span>
              </p>
              <p className="text-xs text-[#56645B] tabular-nums">
                Su {stats.avg7Count} {stats.avg7Count === 1 ? 'misura' : 'misure'}
                {stats.avg7Pulse ? ` · ~${stats.avg7Pulse} bpm` : ''}
              </p>
            </>
          ) : (
            <p className="text-sm text-[#66736A] pt-1">In attesa di dati</p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-[#E8DFD1] p-4 space-y-1">
          <p className="text-xs text-[#56645B]">In fascia casa (&lt;135/85)</p>
          {stats.inRangePct !== null ? (
            <>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#1E6B4B]">
                {stats.inRangePct}%
              </p>
              <p className="text-xs text-[#56645B]">Soglia domiciliare ESH/SIIA</p>
            </>
          ) : (
            <p className="text-sm text-[#66736A] pt-1">—</p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-[#E8DFD1] p-4 space-y-1">
          <p className="text-xs text-[#56645B]">Misure nello storico</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#1F2922]">
            {sortedDesc.length}
          </p>
          <p className="text-xs text-[#56645B]">Salvate sul dispositivo</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: New Measurement Form + SIIA How-To */}
        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="bg-white rounded-3xl border border-[#E8DFD1] p-5 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <HeartPulse className="w-5 h-5 text-[#C4652D]" />
              <h2 className="text-base font-semibold text-[#1F2922]">Nuova misura</h2>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="bp-systolic"
                  className="block text-xs font-medium text-[#56645B] mb-1"
                >
                  Massima (SYS)
                </label>
                <input
                  id="bp-systolic"
                  type="number"
                  inputMode="numeric"
                  min={60}
                  max={260}
                  required
                  value={systolicInput}
                  onChange={(e) => setSystolicInput(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] px-3 py-2 text-lg font-semibold font-mono tabular-nums text-[#1F2922] focus:outline-none focus:border-[#1E6B4B]"
                />
              </div>

              <div>
                <label
                  htmlFor="bp-diastolic"
                  className="block text-xs font-medium text-[#56645B] mb-1"
                >
                  Minima (DIA)
                </label>
                <input
                  id="bp-diastolic"
                  type="number"
                  inputMode="numeric"
                  min={35}
                  max={160}
                  required
                  value={diastolicInput}
                  onChange={(e) => setDiastolicInput(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] px-3 py-2 text-lg font-semibold font-mono tabular-nums text-[#1F2922] focus:outline-none focus:border-[#1E6B4B]"
                />
              </div>

              <div>
                <label
                  htmlFor="bp-pulse"
                  className="block text-xs font-medium text-[#56645B] mb-1"
                >
                  Battiti (fac.)
                </label>
                <input
                  id="bp-pulse"
                  type="number"
                  inputMode="numeric"
                  min={30}
                  max={220}
                  placeholder="bpm"
                  value={pulseInput}
                  onChange={(e) => setPulseInput(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] px-3 py-2 text-lg font-semibold font-mono tabular-nums text-[#1F2922] placeholder:text-xs placeholder:font-sans placeholder:font-normal focus:outline-none focus:border-[#1E6B4B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="bp-context"
                  className="block text-xs font-medium text-[#56645B] mb-1"
                >
                  Momento
                </label>
                <select
                  id="bp-context"
                  value={context}
                  onChange={(e) => setContext(e.target.value as BloodPressureContext)}
                  className="w-full min-h-[44px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] px-3 py-2 text-sm text-[#1F2922] focus:outline-none focus:border-[#1E6B4B]"
                >
                  {(Object.keys(CONTEXT_LABELS) as BloodPressureContext[]).map((key) => (
                    <option key={key} value={key}>
                      {CONTEXT_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="bp-arm" className="block text-xs font-medium text-[#56645B] mb-1">
                  Braccio
                </label>
                <select
                  id="bp-arm"
                  value={arm}
                  onChange={(e) => setArm(e.target.value as BloodPressureArm)}
                  className="w-full min-h-[44px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] px-3 py-2 text-sm text-[#1F2922] focus:outline-none focus:border-[#1E6B4B]"
                >
                  <option value="sinistro">Braccio sinistro</option>
                  <option value="destro">Braccio destro</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="bp-datetime" className="block text-xs font-medium text-[#56645B] mb-1">
                Data e ora della misura
              </label>
              <input
                id="bp-datetime"
                type="datetime-local"
                value={recordedAtLocal}
                onChange={(e) => setRecordedAtLocal(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] px-3 py-2 text-sm font-mono tabular-nums text-[#1F2922] focus:outline-none focus:border-[#1E6B4B]"
              />
            </div>

            <div>
              <label htmlFor="bp-note" className="block text-xs font-medium text-[#56645B] mb-1">
                Nota (facoltativa)
              </label>
              <input
                id="bp-note"
                type="text"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Es. dopo 5 min seduto, prima della compressa…"
                className="w-full min-h-[44px] rounded-xl border border-[#DDD3C3] bg-[#FFFDF9] px-3.5 py-2 text-sm text-[#1F2922] placeholder:text-[#7B847D] focus:outline-none focus:border-[#1E6B4B]"
              />
            </div>

            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50/85 p-3 text-xs text-[#991B1B] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSaving}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] text-white text-sm font-semibold px-4 py-2.5 hover:bg-[#17553B] disabled:opacity-50 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{isSaving ? 'Salvataggio…' : 'Salva misura pressione'}</span>
            </button>

            {lastFeedback && (
              <div
                className={`rounded-2xl border p-3.5 space-y-1 text-xs leading-relaxed ${lastFeedback.badgeClass}`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {lastFeedback.severity === 'normal' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{lastFeedback.feedbackTitle}</span>
                </div>
                <p>{lastFeedback.feedbackText}</p>
              </div>
            )}
          </form>

          {/* Practical SIIA Home Measurement Guide */}
          <section className="bg-white rounded-3xl border border-[#E8DFD1] p-5 space-y-3">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              aria-expanded={showGuide}
              className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left"
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-[#1F2922]">
                <Info className="w-4 h-4 text-[#1E6B4B] shrink-0" />
                <span>Come misurare bene la pressione a casa (SIIA)</span>
              </span>
              {showGuide ? (
                <ChevronUp className="w-4 h-4 text-[#56645B] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#56645B] shrink-0" />
              )}
            </button>

            {showGuide && (
              <ul className="text-xs text-[#4A5B50] space-y-2 leading-relaxed pt-1 border-t border-[#EFE8DC]">
                <li>
                  • <strong>5 minuti di riposo:</strong> siediti tranquillo con la schiena appoggiata
                  e i piedi ben poggiati a terra (senza accavallare le gambe).
                </li>
                <li>
                  • <strong>Braccio all&apos;altezza del cuore:</strong> appoggia il braccio sul tavolo
                  e usa un bracciale della misura corretta (meglio da braccio che da polso).
                </li>
                <li>
                  • <strong>Prima della misura:</strong> evita caffè, fumo e sforzi nei 30 minuti
                  precedenti; non parlare durante il gonfiaggio.
                </li>
                <li>
                  • <strong>Soglia di riferimento a casa:</strong> le linee guida europee/italiane
                  (ESH/SIIA) considerano desiderabili valori medi domiciliari sotto{' '}
                  <strong>135/85 mmHg</strong>. Non modificare mai da solo la terapia prescritta dal
                  medico.
                </li>
              </ul>
            )}
          </section>
        </div>

        {/* Right Column: Trend Chart + Historical Log */}
        <div className="lg:col-span-7 space-y-5">
          {/* Trend Chart */}
          <section className="bg-white rounded-3xl border border-[#E8DFD1] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#1F2922]">
                  Andamento Massima & Minima
                </h2>
                <p className="text-xs text-[#56645B]">
                  Linee tratteggiate di riferimento casa: 135 mmHg (Massima) e 85 mmHg (Minima)
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#1F2922]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#C4652D]" aria-hidden="true" />
                  Massima
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#1F2922]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1E6B4B]" aria-hidden="true" />
                  Minima
                </span>
              </div>
            </div>

            {chartData.length >= 2 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DC" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#56645B' }}
                      tickLine={false}
                      axisLine={{ stroke: '#E8DFD1' }}
                    />
                    <YAxis
                      domain={yDomain}
                      tick={{ fontSize: 11, fill: '#56645B' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const point = payload[0].payload as (typeof chartData)[number];
                        return (
                          <div className="rounded-xl border border-[#DDD3C3] bg-white px-3 py-2 shadow-sm text-xs space-y-1">
                            <p className="font-semibold text-[#1F2922] tabular-nums">
                              {point.fullDate}
                            </p>
                            <p className="font-mono tabular-nums text-[#C4652D] font-semibold">
                              Massima: {point.systolic} mmHg
                            </p>
                            <p className="font-mono tabular-nums text-[#1E6B4B] font-semibold">
                              Minima: {point.diastolic} mmHg
                            </p>
                            {point.pulse > 0 && (
                              <p className="font-mono tabular-nums text-[#56645B]">
                                Battiti: {point.pulse} bpm
                              </p>
                            )}
                            <p className="text-[#56645B]">{point.contextLabel}</p>
                          </div>
                        );
                      }}
                    />
                    <ReferenceLine
                      y={135}
                      stroke="#C4652D"
                      strokeDasharray="4 4"
                      strokeOpacity={0.65}
                    />
                    <ReferenceLine
                      y={85}
                      stroke="#1E6B4B"
                      strokeDasharray="4 4"
                      strokeOpacity={0.65}
                    />
                    <Line
                      type="monotone"
                      dataKey="systolic"
                      stroke="#C4652D"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#C4652D' }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="diastolic"
                      stroke="#1E6B4B"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#1E6B4B' }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#DDD3C3] bg-[#FAF7F2] p-6 text-center space-y-1.5">
                <HeartPulse className="w-7 h-7 mx-auto text-[#C4652D]/70" />
                <p className="text-sm font-semibold text-[#1F2922]">
                  {chartData.length === 0
                    ? 'Nessuna misura ancora registrata'
                    : 'Aggiungi almeno un’altra misura per vedere il grafico'}
                </p>
                <p className="text-xs text-[#56645B] max-w-md mx-auto">
                  Salva la tua prima misura dal modulo a sinistra (ad esempio mattina e sera a
                  riposo) per costruire uno storico chiaro da condividere col medico.
                </p>
              </div>
            )}
          </section>

          {/* Historical Log List */}
          <section className="bg-white rounded-3xl border border-[#E8DFD1] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-[#1F2922]">Storico delle misure</h2>
              <span className="text-xs text-[#56645B] tabular-nums">
                {sortedDesc.length} {sortedDesc.length === 1 ? 'voce' : 'voci'}
              </span>
            </div>

            {sortedDesc.length === 0 ? (
              <p className="text-sm text-[#56645B]">
                Qui compariranno tutte le tue rilevazioni ordinate dalla più recente, pronte da
                consultare o esportare in CSV.
              </p>
            ) : (
              <div className="divide-y divide-[#EFE8DC]">
                {sortedDesc.map((item) => {
                  const cls = classifyBloodPressure(item.systolic, item.diastolic);
                  const dt = new Date(item.recordedAt);
                  return (
                    <div
                      key={item.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold font-mono tabular-nums text-[#1F2922]">
                            {item.systolic}/{item.diastolic} mmHg
                          </span>
                          {item.pulse > 0 && (
                            <span className="text-xs font-mono tabular-nums text-[#56645B]">
                              · {item.pulse} bpm
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${cls.badgeClass}`}
                          >
                            {cls.badgeLabel}
                          </span>
                        </div>
                        <p className="text-xs text-[#56645B] tabular-nums">
                          {dt.toLocaleDateString('it-IT', {
                            weekday: 'short',
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}{' '}
                          ore{' '}
                          {dt.toLocaleTimeString('it-IT', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          · {CONTEXT_LABELS[item.context]} · {ARM_LABELS[item.arm]}
                        </p>
                        {item.note && (
                          <p className="text-xs text-[#384A3F] leading-relaxed">{item.note}</p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => void onDeleteReading(item.id)}
                        aria-label="Elimina misura pressione"
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[#7B847D] hover:text-[#991B1B] hover:bg-red-50 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
