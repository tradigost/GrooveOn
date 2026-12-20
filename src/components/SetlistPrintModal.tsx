import React, { useMemo, useRef, useState } from 'react';
import { Check, Copy, Printer, X } from 'lucide-react';
import type { Setlist, Song } from '../types';
import {
  buildPrintableSetlistHtml,
  formatPlainTextSetlist,
} from '../utils/setlistPrint';
import {
  calculateSetlistStats,
  formatDuration,
  formatSetlistTotalDuration,
} from '../utils/musicTheory';
import { triggerHaptic } from '../services/nativeBridge';
import { GrooveOnLogo } from './GrooveOnLogo';
import { useI18n } from '../i18n';

interface SetlistPrintModalProps {
  bandName?: string;
  setlist: Setlist;
  songsById: Record<string, Song>;
  onClose: () => void;
}

export function SetlistPrintModal({
  bandName,
  setlist,
  songsById,
  onClose,
}: SetlistPrintModalProps) {
  const { locale, t } = useI18n();
  const effectiveBandName = bandName ?? t('setlist.defaultBandName');
  const [copied, setCopied] = useState(false);
  const printFrameRef = useRef<HTMLIFrameElement | null>(null);

  const stats = useMemo(
    () => calculateSetlistStats(setlist.items, songsById),
    [setlist.items, songsById],
  );
  const plainText = useMemo(
    () => formatPlainTextSetlist({ bandName: effectiveBandName, setlist, songsById, locale }),
    [effectiveBandName, setlist, songsById, locale],
  );
  const printableHtml = useMemo(
    () => buildPrintableSetlistHtml({ bandName: effectiveBandName, setlist, songsById, locale }),
    [effectiveBandName, setlist, songsById, locale],
  );

  async function handleCopyText() {
    void triggerHaptic('success');
    try {
      await navigator.clipboard.writeText(plainText);
    } catch {
      // Ignore restricted clipboard environments
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  function handlePrint() {
    void triggerHaptic('medium');
    const iframe = printFrameRef.current;
    if (!iframe) return;
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(printableHtml);
      doc.close();
      window.setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      }, 100);
    }
  }

  let songCounter = 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setlist-print-title"
      data-testid="setlist-print-modal"
    >
      <div className="bg-[#181818] border border-white/10 rounded-t-2xl sm:rounded-2xl w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden sm:my-auto shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/8 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Printer className="w-5 h-5 text-[#1ED760] shrink-0" />
            <div className="min-w-0">
              <h2 id="setlist-print-title" className="text-lg font-display font-bold text-white truncate">
                {t('print.modalTitle')}
              </h2>
              <p className="text-xs text-[#B3B3B3] truncate">
                {t('print.modalSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('print.closeAria')}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#B3B3B3] hover:text-white hover:bg-[#282828] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* High-Contrast White Paper A4 Preview */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#121212]">
          <div className="bg-white text-neutral-900 rounded-xl p-5 sm:p-7 shadow-xl max-w-2xl mx-auto">
            <div className="border-b-2 border-neutral-900 pb-3 mb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-500">
                  {effectiveBandName} · {t('print.stageSheet')}
                </p>
                <h3 className="text-xl sm:text-2xl font-display font-extrabold text-neutral-950">
                  {setlist.name}
                </h3>
              </div>
              <div className="flex flex-col sm:items-end gap-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-display font-extrabold tracking-tight text-neutral-950">
                  <GrooveOnLogo variant="mono-dark" className="w-5 h-5 shrink-0" />
                  <span>GrooveOn</span>
                </div>
                <p className="text-xs font-mono font-semibold text-neutral-700 tabular-nums">
                  {[
                    setlist.venue,
                    setlist.date,
                    stats.songCount === 1
                      ? t('print.songCountSingle')
                      : t('print.songCountLower', { count: stats.songCount }),
                    formatSetlistTotalDuration(stats.totalSeconds, locale),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>

            {setlist.items.length === 0 ? (
              <p className="py-8 text-center text-sm text-neutral-500">
                {t('print.emptySetlist')}
              </p>
            ) : (
              <div className="divide-y divide-neutral-200">
                {setlist.items.map((item) => {
                  if (item.type === 'break') {
                    return (
                      <div
                        key={item.id}
                        className="my-2 px-3 py-2 bg-neutral-100 border border-dashed border-neutral-400 rounded text-xs font-bold text-neutral-800 flex items-center justify-between gap-2"
                      >
                        <span>☕ {item.label} ({formatDuration(item.durationSec, locale)})</span>
                        {item.note && <span className="font-normal text-neutral-600">{item.note}</span>}
                      </div>
                    );
                  }

                  songCounter += 1;
                  const song = songsById[item.songId];
                  return (
                    <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="text-xs font-mono font-bold text-neutral-500 pt-1 tabular-nums w-6 shrink-0">
                          {String(songCounter).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <p className="text-base font-bold text-neutral-950 leading-tight">
                            {song ? song.title : t('print.deletedSong')}
                          </p>
                          {song && (
                            <p className="text-xs text-neutral-600">{song.artist}</p>
                          )}
                          {item.note && (
                            <p className="text-xs italic text-neutral-700 mt-0.5">
                              {t('print.notePrefix', { note: item.note })}
                            </p>
                          )}
                        </div>
                      </div>
                      {song && (
                        <div className="text-right shrink-0 font-mono tabular-nums">
                          <span className="text-sm font-extrabold text-neutral-950 block">
                            {song.key}
                            {song.capo > 0 ? ` · ${t('print.capoBadge', { capo: song.capo })}` : ''}
                          </span>
                          <span className="text-xs text-neutral-600">
                            {song.bpm} BPM · {formatDuration(song.durationSec, locale)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Hidden iframe for popup-free printing */}
        <iframe
          ref={printFrameRef}
          title={t('print.iframeTitle')}
          className="hidden"
          aria-hidden="true"
        />

        {/* Modal Footer */}
        <div className="flex items-center justify-end gap-2.5 px-5 sm:px-6 py-4 border-t border-white/8 bg-[#121212] pb-safe flex-wrap shrink-0">
          <button
            type="button"
            onClick={handleCopyText}
            data-testid="copy-setlist-text-btn"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#282828] hover:bg-[#333333] text-white rounded-full transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 text-[#1ED760]" /> : <Copy className="w-4 h-4" />}
            {copied ? t('print.textCopied') : t('print.copyText')}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            data-testid="trigger-print-pdf-btn"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2 text-xs font-bold bg-[#1DB954] hover:bg-[#1ED760] active:scale-[0.97] text-black rounded-full transition-all whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            {t('print.printPdfBtn')}
          </button>
          <button
            type="button"
            onClick={onClose}
            data-testid="close-print-modal-btn"
            className="min-h-[44px] px-4 py-2 text-xs font-medium text-[#B3B3B3] hover:text-white bg-[#242424] rounded-full transition-colors"
          >
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  );
}
