import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bluetooth,
  CheckCircle2,
  FileText,
  HeartHandshake,
  Minus,
  Plus,
  Trash2,
  Upload,
  Watch,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getLocalDateTimeValue } from '../services/nutriUtils';
import type {
  GlucoseContext,
  GlucoseReading,
  GlucoseTrend,
  MealEntry,
  UserProfile,
} from '../types/nutrition';

interface GlycemiaTrackerProps {
  profile: UserProfile;
  readings: GlucoseReading[];
  meals: MealEntry[];
  onAddReading: (reading: Omit<GlucoseReading, 'id' | 'userId'>) => Promise<GlucoseReading>;
  onDeleteReading: (readingId: string) => Promise<void>;
  onUpdateWearableSource: (source: string) => Promise<void>;
  onOpenDoctorReport: () => void;
}

const CONTEXT_LABELS: Record<GlucoseContext, string> = {
  digiuno: 'Al risveglio (a digiuno)',
  pre_pasto: 'Prima di mangiare',
  post_pasto_2h: '2 ore dopo il pasto',
  notturno: 'Prima di dormire / notte',
  cgm_continuo: 'Lettura dal sensore',
  attivita: 'Dopo una passeggiata',
};

const TREND_LABELS: Record<GlucoseTrend, string> = {
  stabile: '→ Stabile',
  salita_lenta: '↗ In leggera salita',
  salita_rapida: '↑ In salita rapida',
  discesa_lenta: '↘ In leggera discesa',
  discesa_rapida: '↓ In discesa rapida',
};

const WEARABLE_OPTIONS = [
  { id: 'freestyle_libre_3', label: 'FreeStyle Libre' },
  { id: 'dexcom_g7', label: 'Dexcom' },
  { id: 'glucometro_manuale', label: 'Glucometro (pungidito)' },
  { id: 'web_bluetooth_cgm', label: 'Sensore Bluetooth' },
];

type SafetyTone = 'low' | 'high' | 'elevated' | 'ok';

function getReadingFeedback(
  value: number,
  context: GlucoseContext,
  profile: UserProfile,
): { tone: SafetyTone; title: string; message: string } {
  const { glycemicTargetMin: targetMin, glycemicTargetMax: targetMax, conditions } = profile;
  const isT1 = conditions.includes('diabete_t1');
  const isGestational = conditions.includes('diabete_gestazionale');

  if (value < 54) {
    return {
      tone: 'low',
      title: `Ipoglicemia importante (${value} mg/dL) — Intervieni subito con calma`,
      message:
        'Siediti subito. Indicazione educativa standard (regola del 15): assumi immediatamente 15–20g di zuccheri rapidi (es. 3–4 bustine di zucchero in acqua o mezzo bicchiere di succo di frutta) e rimisura dopo 15 minuti. Se hai confusione, capogiri forti o non riesci a deglutire, avvisa subito un familiare o chiama il 112/118.',
    };
  }
  if (value < 70) {
    return {
      tone: 'low',
      title: `Glicemia bassa (${value} mg/dL) — Resta calmo e siediti`,
      message:
        'Indicazione educativa standard (regola del 15): assumi subito 15g di zuccheri rapidi (es. 3 bustine di zucchero in acqua o mezzo bicchiere di succo di frutta) e rimisura dopo 15 minuti. Se resta sotto 70 mg/dL, ripeti e informa poi il tuo medico o diabetologo.',
    };
  }
  if (value >= 250) {
    return {
      tone: 'high',
      title: `Glicemia elevata (${value} mg/dL) — Verifica con calma`,
      message: `Lava bene le mani con acqua tiepida e ricontrolla la misura col tuo glucometro. Bevi acqua naturale, evita sforzi intensi e non cambiare le dosi da solo${
        isT1 ? ' (se hai il test dei chetoni e un piano medico, seguilo con attenzione)' : ''
      }: se il valore resta alto o avverti nausea/malessere, contatta il tuo medico o diabetologo.`,
    };
  }

  // Gestational diabetes has tighter educational reference thresholds (SID/AMD)
  if (isGestational) {
    if (context === 'digiuno' && value >= 95) {
      return {
        tone: 'elevated',
        title: `Valore a digiuno sopra la soglia tipica in gravidanza (${value} mg/dL)`,
        message:
          'Nel diabete gestazionale il riferimento educativo a digiuno è spesso sotto 95 mg/dL: annota il valore nel diario e confrontati con il tuo centro diabetologico/ginecologo.',
      };
    }
    if (context === 'post_pasto_2h' && value >= 120) {
      return {
        tone: 'elevated',
        title: `Valore 2h dopo pasto sopra la soglia tipica in gravidanza (${value} mg/dL)`,
        message:
          'Nel diabete gestazionale il riferimento educativo a 2 ore dal pasto è spesso sotto 120 mg/dL: possono aiutare verdure prima dei carboidrati e 10–15 minuti di cammino dolce, seguendo sempre il tuo diabetologo.',
      };
    }
  }

  // Context-aware adult guidance: fasting/pre-meal vs bedtime vs post-meal
  if ((context === 'digiuno' || context === 'pre_pasto') && value > Math.min(targetMax, 130)) {
    return {
      tone: 'elevated',
      title: `Valore ${context === 'digiuno' ? 'a digiuno' : 'prima del pasto'} un po’ alto (${value} mg/dL)`,
      message:
        'A digiuno e prima dei pasti l’obiettivo educativo SID/AMD è spesso tra 80 e 130 mg/dL (salvo diversa indicazione del tuo medico). Bevi acqua e inizia il prossimo pasto con verdure e fibre.',
    };
  }

  if (context === 'notturno' && value < 100) {
    return {
      tone: 'elevated',
      title: `Valore serale/notturno prudente (${value} mg/dL)`,
      message:
        'Prima di dormire un valore sotto 100 mg/dL merita attenzione se assumi insulina o farmaci che possono abbassare la glicemia: segui l’indicazione del tuo diabetologo su eventuali piccoli spuntini serali.',
    };
  }

  if (value > targetMax) {
    return {
      tone: 'elevated',
      title: `Valore leggermente sopra la tua fascia (${value} mg/dL)`,
      message:
        'Niente preoccupazione: un bicchiere d’acqua e, se te la senti, 10–15 minuti di passeggiata tranquilla possono aiutare a riportarla gradualmente verso la norma.',
    };
  }
  if (value < targetMin) {
    return {
      tone: 'elevated',
      title: `Valore vicino al limite inferiore (${value} mg/dL)`,
      message:
        'Tieni d’occhio come ti senti nei prossimi minuti e, se manca molto al pasto, valuta un piccolo spuntino secondo le indicazioni del tuo medico.',
    };
  }
  return {
    tone: 'ok',
    title: `Ottimo valore: ${value} mg/dL nella tua fascia sicura`,
    message:
      'La glicemia è ben equilibrata. Continua così con pasti ricchi di verdure, fibre e un buon ritmo di idratazione.',
  };
}

function parseFlexibleTimestamp(raw: string): string | null {
  const cleaned = raw.trim().replace(/^"|"$/g, '');
  if (!cleaned) return null;

  // Italian format DD-MM-YYYY HH:mm or DD/MM/YYYY HH:mm (used by LibreView IT)
  const itMatch = cleaned.match(
    /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (itMatch) {
    const [, dd, mm, yyyy, hh = '12', min = '00', sec = '00'] = itMatch;
    const d = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh),
      Number(min),
      Number(sec),
    );
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 2000) {
    return parsed.toISOString();
  }
  return null;
}

function parseCsvRow(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseGlucoseCsv(
  text: string,
): Array<{ valueMgDl: number; recordedAt: string; noteSuffix: string }> {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  // Detect delimiter (semicolon vs comma) and find the actual header row (LibreView often puts metadata on row 0)
  let headerIdx = -1;
  let delimiter = ',';
  let glucoseColIdx = -1;
  let scanGlucoseColIdx = -1;
  let timestampColIdx = -1;

  for (let i = 0; i < Math.min(lines.length, 6); i++) {
    const semiCount = (lines[i].match(/;/g) || []).length;
    const commaCount = (lines[i].match(/,/g) || []).length;
    const candDelim = semiCount > commaCount ? ';' : ',';
    const cols = parseCsvRow(lines[i], candDelim).map((c) => c.toLowerCase());

    const gIdx = cols.findIndex(
      (c) =>
        c.includes('storico glucosio') ||
        c.includes('historic glucose') ||
        c.includes('glucose value') ||
        c.includes('valore glucosio') ||
        c.includes('glicemia') ||
        c.includes('mg/dl') ||
        c === 'glucose' ||
        c === 'glucosio',
    );
    const sIdx = cols.findIndex(
      (c) => c.includes('scansione glucosio') || c.includes('scan glucose'),
    );
    const tIdx = cols.findIndex(
      (c) =>
        c.includes('timestamp') ||
        c.includes('data e ora') ||
        c.includes('date') ||
        c.includes('ora') ||
        c.includes('data'),
    );

    if (gIdx !== -1 || sIdx !== -1) {
      headerIdx = i;
      delimiter = candDelim;
      glucoseColIdx = gIdx;
      scanGlucoseColIdx = sIdx;
      timestampColIdx = tIdx;
      break;
    }
  }

  if (headerIdx === -1) return [];

  const results: Array<{ valueMgDl: number; recordedAt: string; noteSuffix: string }> = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = parseCsvRow(lines[i], delimiter);
    const rawVal =
      (glucoseColIdx >= 0 ? cols[glucoseColIdx] : '') ||
      (scanGlucoseColIdx >= 0 ? cols[scanGlucoseColIdx] : '');
    if (!rawVal) continue;
    const num = Number(rawVal.replace(',', '.'));
    if (!Number.isFinite(num) || num < 35 || num > 500) continue;

    const rawTime = timestampColIdx >= 0 ? cols[timestampColIdx] : '';
    const iso = parseFlexibleTimestamp(rawTime) || new Date(Date.now() - results.length * 15 * 60 * 1000).toISOString();
    results.push({
      valueMgDl: Math.round(num),
      recordedAt: iso,
      noteSuffix: rawTime ? '' : ' (orario stimato)',
    });
  }

  // Sort newest-first so both ascending and descending sensor CSV exports keep the 50 most recent readings
  results.sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
  return results.slice(0, 50);
}

export const GlycemiaTracker: React.FC<GlycemiaTrackerProps> = ({
  profile,
  readings,
  meals,
  onAddReading,
  onDeleteReading,
  onUpdateWearableSource,
  onOpenDoctorReport,
}) => {
  const [valueInput, setValueInput] = useState('112');
  const [trend, setTrend] = useState<GlucoseTrend>('stabile');
  const [context, setContext] = useState<GlucoseContext>('post_pasto_2h');
  const [recordedAtLocal, setRecordedAtLocal] = useState(() => getLocalDateTimeValue());
  const [carbsContext, setCarbsContext] = useState('40');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [lastFeedback, setLastFeedback] = useState<{
    tone: SafetyTone;
    title: string;
    message: string;
  } | null>(null);

  const csvInputRef = useRef<HTMLInputElement>(null);
  const manualFormRef = useRef<HTMLElement>(null);

  const chronological = useMemo(
    () =>
      [...readings]
        .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime())
        .slice(-24),
    [readings],
  );

  const chartData = useMemo(
    () =>
      chronological.map((r) => ({
        time: new Date(r.recordedAt).toLocaleTimeString('it-IT', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        value: r.valueMgDl,
        context: CONTEXT_LABELS[r.context],
        carbs: r.carbsContextGrams,
      })),
    [chronological],
  );

  const mealQualityChartData = useMemo(() => {
    const grouped = new Map<
      string,
      { label: string; freschi: number; trasformati: number; fibre: number }
    >();
    const recent = [...meals].reverse().slice(-14);
    for (const m of recent) {
      const dayKey = new Date(m.eatenAt).toLocaleDateString('it-IT', {
        day: '2-digit',
        month: 'short',
      });
      const prev = grouped.get(dayKey) || { label: dayKey, freschi: 0, trasformati: 0, fibre: 0 };
      if (m.novaGroup <= 2) {
        prev.freschi += 1;
      } else {
        prev.trasformati += 1;
      }
      prev.fibre = Math.round((prev.fibre + m.fiberGrams) * 10) / 10;
      grouped.set(dayKey, prev);
    }
    return Array.from(grouped.values());
  }, [meals]);

  const stats = useMemo(() => {
    if (readings.length === 0) {
      return { avg: 0, tir: 0, gmi: null as number | null, latest: null as GlucoseReading | null };
    }
    const sum = readings.reduce((acc, r) => acc + r.valueMgDl, 0);
    const avg = Math.round(sum / readings.length);
    const inRange = readings.filter(
      (r) =>
        r.valueMgDl >= profile.glycemicTargetMin && r.valueMgDl <= profile.glycemicTargetMax,
    ).length;
    const tir = Math.round((inRange / readings.length) * 100);
    // Bergenstal GMI formula is only meaningful with an adequate number of readings (>= 14)
    const gmi = readings.length >= 14 ? Number((3.31 + 0.02392 * avg).toFixed(1)) : null;
    return { avg, tir, gmi, latest: readings[0] };
  }, [readings, profile.glycemicTargetMin, profile.glycemicTargetMax]);

  const yAxisDomain = useMemo<[number, number]>(() => {
    const values = chartData.map((d) => d.value);
    const minObserved = values.length > 0 ? Math.min(...values) : profile.glycemicTargetMin;
    const maxObserved = values.length > 0 ? Math.max(...values) : profile.glycemicTargetMax;
    const minY = Math.max(30, Math.min(55, Math.floor((minObserved - 15) / 10) * 10));
    const maxY = Math.min(500, Math.max(220, Math.ceil((maxObserved + 20) / 10) * 10));
    return [minY, maxY];
  }, [chartData, profile.glycemicTargetMin, profile.glycemicTargetMax]);

  const latestSafetyBanner = useMemo(() => {
    if (lastFeedback) return lastFeedback;
    if (!stats.latest) return null;
    if (stats.latest.valueMgDl < 70 || stats.latest.valueMgDl >= 250) {
      return getReadingFeedback(stats.latest.valueMgDl, stats.latest.context, profile);
    }
    return null;
  }, [lastFeedback, stats.latest, profile]);

  const adjustGlucoseValue = (delta: number) => {
    const current = Number(valueInput) || 110;
    const next = Math.max(35, Math.min(500, Math.round(current + delta)));
    setValueInput(String(next));
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const numeric = Number(valueInput);
    if (!Number.isFinite(numeric) || numeric < 35 || numeric > 500) {
      setFormError('Inserisci un valore di glicemia valido tra 35 e 500 mg/dL.');
      return;
    }

    const rounded = Math.round(numeric);
    const sourceLabel =
      WEARABLE_OPTIONS.find((w) => w.id === profile.wearableSource)?.label || 'Misurazione manuale';

    const parsedDate = recordedAtLocal ? new Date(recordedAtLocal) : new Date();
    const recordedAtIso = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    await onAddReading({
      valueMgDl: rounded,
      trend,
      context,
      source: sourceLabel,
      carbsContextGrams: Math.max(0, Math.min(400, Number(carbsContext) || 0)),
      note: note.trim(),
      recordedAt: recordedAtIso,
    });
    setNote('');
    setRecordedAtLocal(getLocalDateTimeValue());
    setSyncStatus(null);
    setLastFeedback(getReadingFeedback(rounded, context, profile));
  };

  const handleBluetoothConnect = async () => {
    const nav = navigator as Navigator & {
      bluetooth?: {
        requestDevice: (opts: {
          filters?: Array<{ services: number[] }>;
          acceptAllDevices?: boolean;
        }) => Promise<{ name?: string }>;
      };
    };

    if (!nav.bluetooth) {
      setSyncStatus(
        'Questo browser non supporta il Bluetooth diretto: puoi scrivere il valore qui a destra oppure importare il file CSV dal tuo sensore.',
      );
      return;
    }

    try {
      const device = await nav.bluetooth.requestDevice({
        filters: [{ services: [0x1808] }],
      });
      await onUpdateWearableSource('web_bluetooth_cgm');
      setSyncStatus(`Sensore Bluetooth collegato: ${device.name || 'Dispositivo glicemia'}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Collegamento annullato.';
      setSyncStatus(`Collegamento Bluetooth: ${msg}`);
    }
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseGlucoseCsv(text);

      const seenKeys = new Set(
        readings.map((r) => `${r.recordedAt.slice(0, 16)}|${r.valueMgDl}`),
      );
      let importedCount = 0;
      let skippedDuplicates = 0;

      for (const row of parsed) {
        const dedupKey = `${row.recordedAt.slice(0, 16)}|${row.valueMgDl}`;
        if (seenKeys.has(dedupKey)) {
          skippedDuplicates++;
          continue;
        }
        seenKeys.add(dedupKey);
        await onAddReading({
          valueMgDl: row.valueMgDl,
          trend: 'stabile',
          context: 'cgm_continuo',
          source: 'File CSV sensore',
          carbsContextGrams: 0,
          note: `Importato da ${file.name}${row.noteSuffix}`,
          recordedAt: row.recordedAt,
        });
        importedCount++;
      }

      if (parsed.length === 0) {
        setSyncStatus(
          'Colonna glicemia non riconosciuta nel CSV. Esporta il file standard da LibreView o Dexcom Clarity (con intestazioni mg/dL).',
        );
      } else if (importedCount === 0) {
        setSyncStatus(
          `Tutte le ${skippedDuplicates} misure presenti in ${file.name} erano già state registrate.`,
        );
      } else {
        setSyncStatus(
          `Importate ${importedCount} misure reali da ${file.name}${
            skippedDuplicates > 0 ? ` (${skippedDuplicates} duplicati saltati)` : ''
          }.`,
        );
      }
    } catch {
      setSyncStatus('Non riesco a leggere il file scelto.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#1F2922] tracking-tight">
            Diario della Glicemia
          </h1>
          <p className="text-sm text-[#56645B] mt-1 leading-relaxed max-w-2xl">
            Annota i tuoi valori reali con calma e guarda come rispondono ai pasti. Per terapie e
            dosi di insulina fai sempre riferimento al tuo glucometro certificato e al diabetologo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenDoctorReport}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDD3C3] bg-white px-4 py-2.5 text-xs font-semibold text-[#1F2922] hover:bg-[#F5EFE5] transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4 text-[#1E6B4B]" />
            <span>Riepilogo medico</span>
          </button>
          <button
            type="button"
            onClick={() => manualFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17553B] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Segna glicemia ora</span>
          </button>
        </div>
      </div>

      {/* Immediate Calm Safety / Reassurance Feedback Banner */}
      {latestSafetyBanner && (
        <div
          role="status"
          className={`rounded-3xl border p-5 flex items-start gap-3.5 ${
            latestSafetyBanner.tone === 'low' || latestSafetyBanner.tone === 'high'
              ? 'border-[#F2C6C2] bg-[#FFF5F4] text-[#7F1D1D]'
              : latestSafetyBanner.tone === 'elevated'
                ? 'border-[#F3D7A6] bg-[#FFFBF2] text-[#7C4A10]'
                : 'border-[#C8DFCE] bg-[#F2F8F3] text-[#175138]'
          }`}
        >
          {latestSafetyBanner.tone === 'ok' ? (
            <HeartHandshake className="w-5 h-5 shrink-0 mt-0.5 text-[#1E6B4B]" />
          ) : (
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <p className="text-sm font-semibold">{latestSafetyBanner.title}</p>
            <p className="text-sm leading-relaxed opacity-95">{latestSafetyBanner.message}</p>
          </div>
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-[#E8DFD1] p-4 sm:p-5">
          <p className="text-xs text-[#56645B]">Ultima glicemia</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#1F2922] mt-1">
            {stats.latest ? `${stats.latest.valueMgDl} mg/dL` : '–'}
          </p>
          <p className="text-xs text-[#1E6B4B] mt-1">
            {stats.latest ? TREND_LABELS[stats.latest.trend] : 'Nessuna misura ancora'}
          </p>
        </div>

        <div className="bg-[#FFFBF3] rounded-2xl border border-[#EDE0CA] p-4 sm:p-5">
          <p className="text-xs text-[#6B5A45]">
            Valori nella norma ({profile.glycemicTargetMin}–{profile.glycemicTargetMax})
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#1E6B4B] mt-1">
            {stats.tir}%
          </p>
          <p className="text-xs text-[#7A6852] mt-1">Obiettivo ideale: almeno 70%</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E8DFD1] p-4 sm:p-5">
          <p className="text-xs text-[#56645B]">Media delle misure</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#1F2922] mt-1">
            {stats.avg > 0 ? `${stats.avg} mg/dL` : '–'}
          </p>
          <p className="text-xs text-[#56645B] mt-1 tabular-nums">{readings.length} misure salvate</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E8DFD1] p-4 sm:p-5">
          <p className="text-xs text-[#56645B]">Stima emoglobina (GMI)</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#1F2922] mt-1">
            {stats.gmi !== null ? `${stats.gmi}%` : 'In attesa'}
          </p>
          <p className="text-xs text-[#56645B] mt-1 tabular-nums">
            {stats.gmi !== null
              ? 'Indicativa (non sostituisce HbA1c)'
              : `Servono 14+ misure (${readings.length}/14)`}
          </p>
        </div>
      </div>

      {syncStatus && (
        <div className="rounded-2xl border border-[#C8DFCE] bg-[#F2F8F3] px-4 py-3 text-sm text-[#1E6B4B] flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{syncStatus}</span>
        </div>
      )}

      {/* Primary Action First for Seniors: Easy Manual Entry + Recent Readings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section
          ref={manualFormRef}
          className="lg:col-span-7 bg-white rounded-3xl border border-[#E8DFD1] p-5 sm:p-6 space-y-5"
        >
          <div>
            <h2 className="text-lg font-semibold text-[#1F2922]">Segna una nuova misura</h2>
            <p className="text-xs text-[#56645B] mt-0.5">
              Inserisci il numero letto sul tuo glucometro o sensore: riceverai subito un riscontro
              chiaro.
            </p>
          </div>

          <form onSubmit={(e) => void handleManualAdd(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#4A5B50] mb-1.5">
                  Valore glicemia (mg/dL)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => adjustGlucoseValue(-10)}
                    aria-label="Diminuisci di 10"
                    className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] text-[#1F2922] hover:bg-[#F2EBE0]"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    min={35}
                    max={500}
                    value={valueInput}
                    onChange={(e) => setValueInput(e.target.value)}
                    required
                    className="w-full min-h-[48px] rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] px-3 py-2 text-lg font-semibold text-center font-mono tabular-nums text-[#1F2922] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => adjustGlucoseValue(10)}
                    aria-label="Aumenta di 10"
                    className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] text-[#1F2922] hover:bg-[#F2EBE0]"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A5B50] mb-1.5">
                  Quando l&apos;hai misurata?
                </label>
                <select
                  value={context}
                  onChange={(e) => setContext(e.target.value as GlucoseContext)}
                  className="w-full min-h-[48px] rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] px-3 py-2 text-sm text-[#1F2922] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                >
                  {(Object.keys(CONTEXT_LABELS) as GlucoseContext[]).map((k) => (
                    <option key={k} value={k}>
                      {CONTEXT_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#4A5B50] mb-1.5">
                  Freccia di tendenza (se usi il sensore)
                </label>
                <select
                  value={trend}
                  onChange={(e) => setTrend(e.target.value as GlucoseTrend)}
                  className="w-full min-h-[48px] rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] px-3 py-2 text-sm text-[#1F2922] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                >
                  {(Object.keys(TREND_LABELS) as GlucoseTrend[]).map((k) => (
                    <option key={k} value={k}>
                      {TREND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A5B50] mb-1.5">
                  Carboidrati del pasto (g, opzionale)
                </label>
                <input
                  type="number"
                  min={0}
                  max={400}
                  value={carbsContext}
                  onChange={(e) => setCarbsContext(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] px-3.5 py-2 text-sm font-mono tabular-nums text-[#1F2922] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="glucose-datetime"
                className="block text-xs font-medium text-[#4A5B50] mb-1.5"
              >
                Data e ora della misura
              </label>
              <input
                id="glucose-datetime"
                type="datetime-local"
                value={recordedAtLocal}
                onChange={(e) => setRecordedAtLocal(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] px-3 py-2 text-sm font-mono tabular-nums text-[#1F2922] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
              />
            </div>

            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50/85 p-3 text-xs text-[#991B1B] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Nota opzionale (es. dopo pranzo, passeggiata di 15 min)"
                className="flex-1 min-h-[48px] rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] px-3.5 py-2 text-sm text-[#1F2922] focus:outline-none focus:border-[#1E6B4B] focus:bg-white"
              />
              <button
                type="submit"
                className="min-h-[48px] px-6 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] text-white text-sm font-semibold hover:bg-[#17553B] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Salva misura</span>
              </button>
            </div>
          </form>

          {/* Historical Readings List */}
          <div className="pt-3 border-t border-[#EFE8DC]">
            {readings.length === 0 ? (
              <p className="text-sm text-[#56645B] py-2">
                Nessuna glicemia registrata ancora. Inserisci la tua prima misura qui sopra oppure
                carica un file CSV dal tuo sensore.
              </p>
            ) : (
              <div className="divide-y divide-[#EFE8DC] max-h-64 overflow-y-auto">
                {readings.slice(0, 15).map((r) => {
                  const outHigh = r.valueMgDl > profile.glycemicTargetMax;
                  const outLow = r.valueMgDl < profile.glycemicTargetMin;
                  return (
                    <div key={r.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-[#1F2922] truncate">
                          {CONTEXT_LABELS[r.context]}
                        </p>
                        <p className="text-xs text-[#66736A] truncate tabular-nums">
                          {new Date(r.recordedAt).toLocaleString('it-IT', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {r.note ? ` · ${r.note}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <span
                            className={`font-mono tabular-nums text-base font-semibold ${
                              outLow
                                ? 'text-[#B91C1C]'
                                : outHigh
                                  ? 'text-[#B45309]'
                                  : 'text-[#1E6B4B]'
                            }`}
                          >
                            {r.valueMgDl} mg/dL
                          </span>
                          <span className="block text-xs text-[#56645B]">
                            {TREND_LABELS[r.trend]}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onDeleteReading(r.id)}
                          aria-label={`Elimina misura ${r.valueMgDl} mg/dL`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#7B847D] hover:text-[#991B1B] hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Strumento preferito + importazione reale da file CSV / Bluetooth */}
        <section className="lg:col-span-5 bg-white rounded-3xl border border-[#E8DFD1] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Watch className="w-4 h-4 text-[#C4652D]" />
            <h2 className="text-lg font-semibold text-[#1F2922]">
              Il tuo strumento di misura
            </h2>
          </div>
          <p className="text-xs text-[#56645B] leading-relaxed">
            Seleziona lo strumento che usi di solito. Puoi anche importare un file CSV esportato da
            LibreView o Dexcom per caricare i tuoi dati reali.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {WEARABLE_OPTIONS.map((w) => {
              const active = profile.wearableSource === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => void onUpdateWearableSource(w.id)}
                  className={`min-h-[48px] text-left rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#1E6B4B] bg-[#F2F8F3] text-[#1F2922]'
                      : 'border-[#E8DFD1] text-[#4A5B50] hover:bg-[#FAF7F2]'
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-2.5 pt-2">
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void handleCsvImport(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDD3C3] bg-[#FAF7F2] px-4 py-2.5 text-sm font-semibold text-[#1F2922] hover:bg-[#F2EBE0] transition-colors"
            >
              <Upload className="w-4 h-4 text-[#1E6B4B]" />
              <span>Carica file CSV (Libre / Dexcom)</span>
            </button>

            <button
              type="button"
              onClick={() => void handleBluetoothConnect()}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#DDD3C3] bg-white px-4 py-2.5 text-sm font-medium text-[#4A5B50] hover:bg-[#FAF7F2] transition-colors"
            >
              <Bluetooth className="w-4 h-4 text-[#1E6B4B]" />
              <span>Collega sensore Bluetooth</span>
            </button>
          </div>
        </section>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white rounded-3xl border border-[#E8DFD1] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#1F2922]">Andamento della glicemia</h2>
              <p className="text-xs text-[#56645B] mt-0.5">
                La fascia verde mostra la tua zona sicura ({profile.glycemicTargetMin}–
                {profile.glycemicTargetMax} mg/dL)
              </p>
            </div>
            <Activity className="w-4 h-4 text-[#1E6B4B]" />
          </div>

          {chartData.length >= 2 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="glucoseFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1E6B4B" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#1E6B4B" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DC" />
                  <XAxis
                    dataKey="time"
                    tick={{ fontSize: 12, fill: '#56645B' }}
                    axisLine={{ stroke: '#E8DFD1' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={yAxisDomain}
                    tick={{ fontSize: 12, fill: '#56645B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <ReferenceArea
                    y1={profile.glycemicTargetMin}
                    y2={profile.glycemicTargetMax}
                    fill="#1E6B4B"
                    fillOpacity={0.09}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '14px',
                      border: '1px solid #E8DFD1',
                      backgroundColor: '#FFFDF9',
                      fontSize: '13px',
                    }}
                    formatter={(value: unknown) => [`${String(value)} mg/dL`, 'Glicemia']}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#1E6B4B"
                    strokeWidth={2.5}
                    fill="url(#glucoseFill)"
                    dot={{ r: 4, fill: '#1E6B4B', strokeWidth: 0 }}
                    activeDot={{ r: 6, fill: '#C4652D' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#DDD3C3] bg-[#FAF7F2] p-6 text-center space-y-1.5">
              <Activity className="w-7 h-7 mx-auto text-[#1E6B4B]/70" />
              <p className="text-sm font-semibold text-[#1F2922]">
                {chartData.length === 0
                  ? 'Nessuna misura glicemica ancora registrata'
                  : 'Aggiungi almeno un’altra misura per vedere il grafico'}
              </p>
              <p className="text-xs text-[#56645B] max-w-md mx-auto">
                Annota la glicemia a digiuno o 2 ore dopo i pasti per visualizzare subito la curva
                nella tua fascia sicura.
              </p>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white rounded-3xl border border-[#E8DFD1] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#1F2922]">
              Qualità dei tuoi pasti nel tempo
            </h2>
            <p className="text-xs text-[#56645B] mt-0.5">
              Pasti freschi e genuini (verde) rispetto ai confezionati (ambra)
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={mealQualityChartData}
                margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DC" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#56645B' }}
                  axisLine={{ stroke: '#E8DFD1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: '#56645B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid #E8DFD1',
                    backgroundColor: '#FFFDF9',
                    fontSize: '13px',
                  }}
                />
                <Bar
                  dataKey="freschi"
                  name="Cibi freschi e naturali"
                  fill="#1E6B4B"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="trasformati"
                  name="Cibi confezionati"
                  fill="#D4823A"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
};
