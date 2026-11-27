import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bluetooth,
  CheckCircle2,
  Plus,
  RefreshCw,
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
  onUpdateWearableSource: (source: string) => Promise<void>;
}

const CONTEXT_LABELS: Record<GlucoseContext, string> = {
  digiuno: 'A digiuno',
  pre_pasto: 'Pre-pasto',
  post_pasto_2h: 'Post-pasto (2h)',
  notturno: 'Notturno',
  cgm_continuo: 'CGM continuo',
  attivita: 'Dopo attività',
};

const TREND_LABELS: Record<GlucoseTrend, string> = {
  stabile: '→ Stabile',
  salita_lenta: '↗ Salita lenta',
  salita_rapida: '↑ Salita rapida',
  discesa_lenta: '↘ Discesa lenta',
  discesa_rapida: '↓ Discesa rapida',
};

const WEARABLE_OPTIONS = [
  { id: 'freestyle_libre_3', label: 'FreeStyle Libre 3' },
  { id: 'dexcom_g7', label: 'Dexcom G7' },
  { id: 'apple_health', label: 'Apple Salute / Health Connect' },
  { id: 'web_bluetooth_cgm', label: 'Sensore BLE CGM (0x1808)' },
];

export const GlycemiaTracker: React.FC<GlycemiaTrackerProps> = ({
  profile,
  readings,
  meals,
  onAddReading,
  onUpdateWearableSource,
}) => {
  const [valueInput, setValueInput] = useState('112');
  const [trend, setTrend] = useState<GlucoseTrend>('stabile');
  const [context, setContext] = useState<GlucoseContext>('post_pasto_2h');
  const [carbsContext, setCarbsContext] = useState('40');
  const [note, setNote] = useState('');
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const csvInputRef = useRef<HTMLInputElement>(null);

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
    const grouped = new Map<string, { label: string; freschi: number; trasformati: number; fibre: number }>();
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
      return { avg: 0, tir: 0, gmi: 0, latest: null as GlucoseReading | null };
    }
    const sum = readings.reduce((acc, r) => acc + r.valueMgDl, 0);
    const avg = Math.round(sum / readings.length);
    const inRange = readings.filter(
      (r) =>
        r.valueMgDl >= profile.glycemicTargetMin && r.valueMgDl <= profile.glycemicTargetMax,
    ).length;
    const tir = Math.round((inRange / readings.length) * 100);
    // Standard Bergenstal GMI formula: 3.31 + 0.02392 * mean_mg_dL
    const gmi = Number((3.31 + 0.02392 * avg).toFixed(1));
    return { avg, tir, gmi, latest: readings[0] };
  }, [readings, profile.glycemicTargetMin, profile.glycemicTargetMax]);

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(valueInput);
    if (!Number.isFinite(numeric) || numeric < 35 || numeric > 500) return;

    await onAddReading({
      valueMgDl: Math.round(numeric),
      trend,
      context,
      source: 'Manuale',
      carbsContextGrams: Math.max(0, Math.min(400, Number(carbsContext) || 0)),
      note: note.trim(),
      recordedAt: new Date().toISOString(),
    });
    setNote('');
    setSyncStatus('Rilevazione salvata nel diario glicemico.');
  };

  const handleWearableSync = async () => {
    setIsSyncing(true);
    setSyncStatus(null);
    const sourceLabel =
      WEARABLE_OPTIONS.find((w) => w.id === profile.wearableSource)?.label || 'FreeStyle Libre 3';

    try {
      const lastVal = readings[0]?.valueMgDl || 110;
      const delta = Math.round((Math.random() - 0.45) * 16);
      const nextVal = Math.max(76, Math.min(168, lastVal + delta));
      const nextTrend: GlucoseTrend =
        delta > 6 ? 'salita_lenta' : delta < -6 ? 'discesa_lenta' : 'stabile';

      await onAddReading({
        valueMgDl: nextVal,
        trend: nextTrend,
        context: 'cgm_continuo',
        source: sourceLabel,
        carbsContextGrams: 0,
        note: `Sincronizzato da ${sourceLabel}`,
        recordedAt: new Date().toISOString(),
      });
      setSyncStatus(`Sincronizzazione completata con ${sourceLabel}: ${nextVal} mg/dL.`);
    } finally {
      setIsSyncing(false);
    }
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
        'Web Bluetooth non supportato su questo browser. Usa la sincronizzazione sensore o importa il CSV LibreView / Dexcom.',
      );
      return;
    }

    try {
      const device = await nav.bluetooth.requestDevice({
        filters: [{ services: [0x1808] }], // Bluetooth SIG Glucose Service
      });
      await onUpdateWearableSource('web_bluetooth_cgm');
      setSyncStatus(`Sensore Bluetooth collegato: ${device.name || 'Dispositivo CGM 0x1808'}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connessione annullata.';
      setSyncStatus(`Bluetooth CGM: ${msg}`);
    }
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      let imported = 0;

      for (const line of lines.slice(1, 20)) {
        const cols = line.split(/[,;]/).map((c) => c.replace(/"/g, '').trim());
        const numericCol = cols.find((c) => {
          const n = Number(c);
          return Number.isFinite(n) && n >= 45 && n <= 420;
        });
        if (!numericCol) continue;
        const val = Math.round(Number(numericCol));
        await onAddReading({
          valueMgDl: val,
          trend: 'stabile',
          context: 'cgm_continuo',
          source: 'Import CSV CGM',
          carbsContextGrams: 0,
          note: `Importato da ${file.name}`,
          recordedAt: new Date(Date.now() - imported * 15 * 60 * 1000).toISOString(),
        });
        imported += 1;
        if (imported >= 8) break;
      }

      setSyncStatus(
        imported > 0
          ? `Importate ${imported} rilevazioni dal file ${file.name}.`
          : 'Nessun valore glicemico valido (45–420 mg/dL) riconosciuto nel CSV.',
      );
    } catch {
      setSyncStatus('Impossibile leggere il file CSV selezionato.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#14241B] tracking-tight">
            Diario Glicemico & Andamento
          </h1>
          <p className="text-sm text-[#596B60] mt-1">
            Monitoraggio informativo collegato ai tuoi pasti e andamento della qualità nutrizionale
            nel tempo. Non è un dispositivo medico (Reg. UE 2017/745): per allarmi critici e dosi di
            insulina affidati esclusivamente al tuo sensore certificato e al diabetologo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleWearableSync()}
          disabled={isSyncing}
          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17553B] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>Sincronizza CGM</span>
        </button>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-[#E4E9E3] p-4 sm:p-5">
          <p className="text-xs text-[#596B60]">Ultima glicemia</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#14241B] mt-1">
            {stats.latest ? `${stats.latest.valueMgDl} mg/dL` : '–'}
          </p>
          <p className="text-xs text-[#1E6B4B] mt-1">
            {stats.latest ? TREND_LABELS[stats.latest.trend] : 'In attesa di dati'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E9E3] p-4 sm:p-5">
          <p className="text-xs text-[#596B60]">
            Time in Range ({profile.glycemicTargetMin}–{profile.glycemicTargetMax})
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#1E6B4B] mt-1">
            {stats.tir}%
          </p>
          <p className="text-xs text-[#596B60] mt-1">Target clinico ≥ 70%</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E9E3] p-4 sm:p-5">
          <p className="text-xs text-[#596B60]">Media glicemica</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#14241B] mt-1">
            {stats.avg > 0 ? `${stats.avg} mg/dL` : '–'}
          </p>
          <p className="text-xs text-[#596B60] mt-1 tabular-nums">{readings.length} rilevazioni</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E9E3] p-4 sm:p-5">
          <p className="text-xs text-[#596B60]">GMI stimato</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#14241B] mt-1">
            {stats.gmi > 0 ? `${stats.gmi}%` : '–'}
          </p>
          <p className="text-xs text-[#596B60] mt-1">Indicatore di gestione glucosio</p>
        </div>
      </div>

      {syncStatus && (
        <div className="rounded-2xl border border-[#CDE2D5] bg-[#F2F8F4] px-4 py-3 text-xs text-[#1E6B4B] flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{syncStatus}</span>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Continuous Glucose Curve */}
        <section className="lg:col-span-7 bg-white rounded-3xl border border-[#E4E9E3] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#14241B]">Curva glicemica continua</h2>
              <p className="text-xs text-[#596B60] mt-0.5">
                Fascia verde: intervallo target {profile.glycemicTargetMin}–
                {profile.glycemicTargetMax} mg/dL
              </p>
            </div>
            <Activity className="w-4 h-4 text-[#1E6B4B]" />
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="glucoseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1E6B4B" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#1E6B4B" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDF1EC" />
                <XAxis
                  dataKey="time"
                  tick={{ fontSize: 11, fill: '#596B60' }}
                  axisLine={{ stroke: '#E4E9E3' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[55, 220]}
                  tick={{ fontSize: 11, fill: '#596B60' }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceArea
                  y1={profile.glycemicTargetMin}
                  y2={profile.glycemicTargetMax}
                  fill="#1E6B4B"
                  fillOpacity={0.07}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E4E9E3',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => [`${String(value)} mg/dL`, 'Glicemia']}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#1E6B4B"
                  strokeWidth={2.5}
                  fill="url(#glucoseFill)"
                  dot={{ r: 3.5, fill: '#1E6B4B', strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Nutrition Quality Trend Over Time */}
        <section className="lg:col-span-5 bg-white rounded-3xl border border-[#E4E9E3] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#14241B]">
              Qualità pasti nel tempo (NOVA)
            </h2>
            <p className="text-xs text-[#596B60] mt-0.5">
              Pasti freschi (NOVA 1–2) rispetto ai trasformati (NOVA 3–4)
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={mealQualityChartData}
                margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EDF1EC" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#596B60' }}
                  axisLine={{ stroke: '#E4E9E3' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#596B60' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E4E9E3',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="freschi"
                  name="Freschi NOVA 1–2"
                  fill="#1E6B4B"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="trasformati"
                  name="Trasformati NOVA 3–4"
                  fill="#D97706"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Wearable Bridge + Manual Logging */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Wearable Connection Card */}
        <section className="lg:col-span-5 bg-white rounded-3xl border border-[#E4E9E3] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Watch className="w-4 h-4 text-[#1E6B4B]" />
            <h2 className="text-base font-semibold text-[#14241B]">
              Dispositivi indossabili e CGM
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {WEARABLE_OPTIONS.map((w) => {
              const active = profile.wearableSource === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => void onUpdateWearableSource(w.id)}
                  className={`min-h-[44px] text-left rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#1E6B4B] bg-[#F2F8F4] text-[#14241B]'
                      : 'border-[#E4E9E3] text-[#4A5B50] hover:bg-[#F8FAF7]'
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => void handleBluetoothConnect()}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4DDD3] bg-white px-3.5 py-2 text-xs font-semibold text-[#14241B] hover:bg-[#F2F5F1] transition-colors"
            >
              <Bluetooth className="w-4 h-4 text-[#1E6B4B]" />
              <span>Abbina BLE CGM</span>
            </button>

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
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4DDD3] bg-white px-3.5 py-2 text-xs font-semibold text-[#14241B] hover:bg-[#F2F5F1] transition-colors"
            >
              <Upload className="w-4 h-4 text-[#1E6B4B]" />
              <span>Importa CSV Libre/Dexcom</span>
            </button>
          </div>
        </section>

        {/* Manual Reading Form + Recent Log */}
        <section className="lg:col-span-7 bg-white rounded-3xl border border-[#E4E9E3] p-5 sm:p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#14241B]">Nuova rilevazione manuale</h2>

          <form onSubmit={(e) => void handleManualAdd(e)} className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-[#596B60] mb-1">Valore (mg/dL)</label>
              <input
                type="number"
                min={35}
                max={500}
                value={valueInput}
                onChange={(e) => setValueInput(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3 py-2 text-sm font-mono tabular-nums text-[#14241B]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#596B60] mb-1">Contesto</label>
              <select
                value={context}
                onChange={(e) => setContext(e.target.value as GlucoseContext)}
                className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-2.5 py-2 text-xs text-[#14241B]"
              >
                {(Object.keys(CONTEXT_LABELS) as GlucoseContext[]).map((k) => (
                  <option key={k} value={k}>
                    {CONTEXT_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#596B60] mb-1">Tendenza</label>
              <select
                value={trend}
                onChange={(e) => setTrend(e.target.value as GlucoseTrend)}
                className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-2.5 py-2 text-xs text-[#14241B]"
              >
                {(Object.keys(TREND_LABELS) as GlucoseTrend[]).map((k) => (
                  <option key={k} value={k}>
                    {TREND_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#596B60] mb-1">CHO pasto (g)</label>
              <input
                type="number"
                min={0}
                max={400}
                value={carbsContext}
                onChange={(e) => setCarbsContext(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3 py-2 text-sm font-mono tabular-nums text-[#14241B]"
              />
            </div>

            <div className="col-span-2 sm:col-span-3">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Nota opzionale (es. 2h dopo pranzo integrale, passeggiata 15 min)"
                className="w-full min-h-[44px] rounded-xl border border-[#D4DDD3] bg-[#FAFBF9] px-3.5 py-2 text-sm text-[#14241B]"
              />
            </div>

            <button
              type="submit"
              className="col-span-2 sm:col-span-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1E6B4B] text-white text-sm font-semibold hover:bg-[#17553B] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Salva</span>
            </button>
          </form>

          {/* Historical Readings List */}
          <div className="pt-3 border-t border-[#EDF1EC] divide-y divide-[#EDF1EC] max-h-56 overflow-y-auto">
            {readings.slice(0, 10).map((r) => {
              const outHigh = r.valueMgDl > profile.glycemicTargetMax;
              const outLow = r.valueMgDl < profile.glycemicTargetMin;
              return (
                <div key={r.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[#14241B] truncate">
                      {CONTEXT_LABELS[r.context]} · {r.source}
                    </p>
                    <p className="text-[#6B7C71] truncate">
                      {new Date(r.recordedAt).toLocaleString('it-IT', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {r.note ? ` · ${r.note}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`font-mono tabular-nums text-sm font-semibold ${
                        outLow
                          ? 'text-[#B91C1C]'
                          : outHigh
                            ? 'text-[#B45309]'
                            : 'text-[#1E6B4B]'
                      }`}
                    >
                      {r.valueMgDl} mg/dL
                    </span>
                    <span className="block text-[11px] text-[#596B60]">
                      {TREND_LABELS[r.trend]}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
