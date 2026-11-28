import React from 'react';
import { Ban, CheckCircle2, Heart, X } from 'lucide-react';

export type UndoToastTone = 'success' | 'favorite' | 'warning';

interface UndoToastBannerProps {
  message: string;
  tone?: UndoToastTone;
  onUndo?: () => void;
  undoLabel?: string;
  onDismiss: () => void;
  dismissAriaLabel?: string;
}

export const UndoToastBanner: React.FC<UndoToastBannerProps> = ({
  message,
  tone = 'success',
  onUndo,
  undoLabel = 'Annulla',
  onDismiss,
  dismissAriaLabel = 'Chiudi avviso',
}) => {
  const isWarm = tone === 'warning';
  const containerClass = isWarm
    ? 'border-[#E8CFC0] bg-[#FFF8F2] text-[#9A4216]'
    : 'border-[#C8DFCE] bg-[#F2F8F3] text-[#1E6B4B]';

  return (
    <div
      role="status"
      className={`rounded-2xl border px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3 ${containerClass}`}
    >
      <span className="flex items-center gap-2 font-medium min-w-0">
        {tone === 'favorite' ? (
          <Heart className="w-4 h-4 fill-current shrink-0" />
        ) : isWarm ? (
          <Ban className="w-4 h-4 shrink-0" />
        ) : (
          <CheckCircle2 className="w-4 h-4 shrink-0" />
        )}
        <span className="truncate">{message}</span>
      </span>

      <div className="flex items-center gap-2 shrink-0">
        {onUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="min-h-[36px] px-3 rounded-lg border border-current/25 bg-white text-xs font-semibold text-[#1F2922] hover:bg-[#FAF7F2] transition-colors whitespace-nowrap"
          >
            {undoLabel}
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissAriaLabel}
          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg hover:bg-white/60 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
