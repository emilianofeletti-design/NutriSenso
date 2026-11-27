import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({
  variant = 'full',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'compact'
            ? 'min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#1E6B4B] px-4 py-2 text-sm font-medium text-white hover:bg-[#17553B] transition-colors whitespace-nowrap shrink-0'
            : 'w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E6B4B] px-5 py-3 text-sm font-semibold text-white hover:bg-[#17553B] transition-colors'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Installa app PWA</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'compact'
              ? 'min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#D4DDD3] bg-white px-4 py-2 text-sm font-medium text-[#14241B] hover:bg-[#F2F5F1] transition-colors whitespace-nowrap shrink-0'
              : 'w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4DDD3] bg-white px-5 py-3 text-sm font-semibold text-[#14241B] hover:bg-[#F2F5F1] transition-colors'
          }
        >
          <Share className="w-4 h-4 shrink-0" />
          <span>Installa su iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white p-6 border border-[#E4E9E3] space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[#14241B]">Installa su iOS Safari</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Chiudi guida"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4A5B50] hover:bg-[#F2F5F1]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-3 text-sm text-[#4A5B50] leading-relaxed list-decimal pl-5">
                <li>
                  Tocca l&apos;icona <strong className="text-[#14241B]">Condividi</strong> nella
                  barra inferiore di Safari.
                </li>
                <li>
                  Scorri verso il basso e seleziona{' '}
                  <strong className="text-[#14241B]">Aggiungi alla schermata Home</strong>.
                </li>
                <li>
                  Conferma con <strong className="text-[#14241B]">Aggiungi</strong> per usare
                  NutriSenso a schermo intero anche offline.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#1E6B4B] text-white text-sm font-medium py-2.5 hover:bg-[#17553B] transition-colors"
              >
                Ho capito
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 right-4 md:left-auto md:right-5 z-50 max-w-md flex items-center gap-2.5 rounded-xl bg-[#14241B] text-[#F8F9F7] px-4 py-2.5 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0 text-[#F59E0B]" />
      <span>Modalità offline attiva — Tabelle CREA e dati salvati disponibili localmente.</span>
    </div>
  );
};
