import React from 'react';
import { FastForward, Plus, Timer } from 'lucide-react';
import { useI18n } from '../i18n';

interface StagePauseOverlayProps {
  label: string;
  totalSec: number;
  remainingMs: number;
  onSkip: () => void;
  onExtend: (extraSec: number) => void;
}

/**
 * Displays a clockwise green snake border trace around the viewport during an in-song
 * solo/pause hold, plus a final 3-2-1 green screen flash before auto-scroll resumes.
 */
export function StagePauseOverlay({
  label,
  totalSec,
  remainingMs,
  onSkip,
  onExtend,
}: StagePauseOverlayProps) {
  const { t } = useI18n();
  const safeTotalMs = Math.max(1000, totalSec * 1000);
  const clampedRemaining = Math.max(0, remainingMs);
  const progress = Math.min(1, Math.max(0, 1 - clampedRemaining / safeTotalMs));
  const remainingSec = clampedRemaining / 1000;
  const flashDigit =
    remainingSec > 0 && remainingSec <= 3 ? Math.ceil(remainingSec) : null;

  return (
    <>
      {/* Full-viewport clockwise green snake countdown border */}
      <div
        className="fixed inset-0 z-50 pointer-events-none"
        data-testid="pause-snake-border"
        aria-hidden="true"
      >
        <svg
          className="w-full h-full"
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
        >
          {/* Faint corner guide track */}
          <path
            d="M 4 4 L 996 4 L 996 996 L 4 996 Z"
            fill="none"
            stroke="rgba(29, 185, 84, 0.16)"
            strokeWidth={10}
            pathLength={1000}
            vectorEffect="non-scaling-stroke"
          />
          {/* Main clockwise growing green trace */}
          <path
            d="M 4 4 L 996 4 L 996 996 L 4 996 Z"
            fill="none"
            stroke="#1DB954"
            strokeWidth={12}
            strokeDasharray="1000 1000"
            strokeDashoffset={1000 - progress * 1000}
            pathLength={1000}
            vectorEffect="non-scaling-stroke"
          />
          {/* Glowing leading snake-head segment */}
          {progress > 0 && (
            <path
              d="M 4 4 L 996 4 L 996 996 L 4 996 Z"
              fill="none"
              stroke="#1ED760"
              strokeWidth={16}
              strokeLinecap="round"
              strokeDasharray="95 905"
              strokeDashoffset={95 - progress * 1000}
              pathLength={1000}
              vectorEffect="non-scaling-stroke"
              style={{ filter: 'drop-shadow(0 0 12px rgba(30, 215, 96, 0.95))' }}
            />
          )}
        </svg>
      </div>

      {/* Final 3-2-1 Green Screen Flash + Numeral */}
      {flashDigit !== null && (
        <div
          key={`flash-${flashDigit}`}
          data-testid="pause-flash-countdown"
          className="fixed inset-0 z-40 pointer-events-none flex items-center justify-center"
          aria-live="assertive"
        >
          <div
            className="absolute inset-0 bg-[#1ED760]"
            style={{ animation: 'stage-green-flash 0.58s ease-out forwards' }}
          />
          <div
            className="relative px-10 py-6 rounded-full bg-black/65 border-2 border-[#1ED760]/70 shadow-[0_0_50px_rgba(30,215,96,0.55)] backdrop-blur-sm"
            style={{ animation: 'flash-digit-pop 0.95s ease-out forwards' }}
          >
            <span className="font-display text-8xl sm:text-9xl font-extrabold text-[#1ED760] tabular-nums leading-none">
              {flashDigit}
            </span>
          </div>
        </div>
      )}

      {/* Compact Stage HUD */}
      <div
        role="status"
        data-testid="pause-countdown-hud"
        className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-auto bg-[#181818]/95 border border-[#1DB954]/55 rounded-full px-4 py-2 shadow-2xl backdrop-blur-md flex items-center gap-3 max-w-[94vw]"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Timer className="w-4 h-4 text-[#1ED760] shrink-0" />
          <span className="text-xs sm:text-sm font-semibold text-white truncate max-w-[140px] sm:max-w-[200px]">
            {label}
          </span>
          <span
            data-testid="pause-remaining-seconds"
            className={`font-mono text-sm font-bold tabular-nums px-2 py-0.5 rounded-full ${
              flashDigit !== null
                ? 'bg-[#1ED760] text-black'
                : 'bg-[#121212] text-[#1ED760]'
            }`}
          >
            {flashDigit !== null
              ? flashDigit
              : `${remainingSec.toFixed(1)} ${t('stage.secondsShort')}`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onExtend(4)}
            data-testid="pause-extend-btn"
            className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 text-xs font-semibold bg-[#242424] hover:bg-[#282828] text-white border border-white/10 rounded-full whitespace-nowrap"
          >
            <Plus className="w-3 h-3 text-[#1ED760]" />
            {t('stage.extendPause4s')}
          </button>
          <button
            type="button"
            onClick={onSkip}
            data-testid="pause-skip-btn"
            className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1 text-xs font-bold bg-[#1DB954] hover:bg-[#1ED760] active:scale-[0.97] text-black rounded-full whitespace-nowrap"
          >
            <FastForward className="w-3 h-3 fill-current" />
            {t('stage.resumeFlow')}
          </button>
        </div>
      </div>
    </>
  );
}
