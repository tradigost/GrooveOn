import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Play, Plus, Timer, X } from 'lucide-react';
import {
  getBlankSongTemplate,
  getChordProFormatRules,
  getPublicDomainExampleSong,
} from '../data/songTemplates';
import { formatDuration, parseChordPro } from '../utils/musicTheory';
import { triggerHaptic } from '../services/nativeBridge';
import { FormattedLyricText } from './FormattedLyricText';
import { useI18n } from '../i18n';

interface SongFormatGuideModalProps {
  onClose: () => void;
  onStartNewWithTemplate?: () => void;
  onPreviewExampleOnStage?: () => void;
}

export function SongFormatGuideModal({
  onClose,
  onStartNewWithTemplate,
  onPreviewExampleOnStage,
}: SongFormatGuideModalProps) {
  const { locale, t } = useI18n();
  const [copiedMode, setCopiedMode] = useState<'none' | 'example' | 'blank'>('none');
  const [activeExampleTab, setActiveExampleTab] = useState<'example' | 'blank'>('example');

  const exampleSong = useMemo(() => getPublicDomainExampleSong(locale), [locale]);
  const blankTemplate = useMemo(() => getBlankSongTemplate(locale), [locale]);
  const formatRules = useMemo(() => getChordProFormatRules(locale), [locale]);

  const cleanExampleTitle = useMemo(
    () => exampleSong.title.replace(/\s*\((?:Örnek Şablon|Example Template)\)\s*$/i, ''),
    [exampleSong.title],
  );
  const cleanExampleArtist = useMemo(
    () => exampleSong.artist.split('—')[0].trim() || exampleSong.artist,
    [exampleSong.artist],
  );

  const activeText = activeExampleTab === 'example' ? exampleSong.content : blankTemplate;

  const previewLines = useMemo(() => parseChordPro(activeText, 0), [activeText]);

  async function handleCopy(text: string, mode: 'example' | 'blank') {
    void triggerHaptic('success');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard may be restricted in some preview frames; still show visual confirmation
    }
    setCopiedMode(mode);
    window.setTimeout(() => {
      setCopiedMode((curr) => (curr === mode ? 'none' : curr));
    }, 2000);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
      data-testid="song-format-guide-modal"
    >
      <div className="bg-[#181818] border border-white/10 rounded-t-2xl sm:rounded-2xl w-full max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden sm:my-auto shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/8 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-[#1ED760] shrink-0" />
            <div className="min-w-0">
              <h2 id="guide-modal-title" className="text-lg font-display font-bold text-white truncate">
                {t('guide.title')}
              </h2>
              <p className="text-xs text-[#B3B3B3] truncate">
                {t('guide.subtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('guide.closeAria')}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#B3B3B3] hover:text-white hover:bg-[#282828] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* 3-Step Workflow */}
          <section aria-label={t('guide.stepsSectionAria')}>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#B3B3B3] mb-3">
              {t('guide.stepsHeading')}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-[#121212] border border-white/8 rounded-xl p-4 space-y-1.5">
                <p className="text-xs font-mono font-bold text-[#1ED760]">{t('guide.step1Badge')}</p>
                <p className="text-sm font-semibold text-white">{t('guide.step1Title')}</p>
                <p className="text-xs text-[#B3B3B3] leading-relaxed">
                  {t('guide.step1Desc')}
                </p>
              </div>
              <div className="bg-[#121212] border border-white/8 rounded-xl p-4 space-y-1.5">
                <p className="text-xs font-mono font-bold text-[#1ED760]">{t('guide.step2Badge')}</p>
                <p className="text-sm font-semibold text-white">{t('guide.step2Title')}</p>
                <p className="text-xs text-[#B3B3B3] leading-relaxed">
                  {t('guide.step2Desc')}
                </p>
              </div>
              <div className="bg-[#121212] border border-white/8 rounded-xl p-4 space-y-1.5">
                <p className="text-xs font-mono font-bold text-[#1ED760]">{t('guide.step3Badge')}</p>
                <p className="text-sm font-semibold text-white">{t('guide.step3Title')}</p>
                <p className="text-xs text-[#B3B3B3] leading-relaxed">
                  {t('guide.step3Desc')}
                </p>
              </div>
            </div>
          </section>

          {/* Syntax Reference */}
          <section aria-label={t('guide.rulesSectionAria')}>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#B3B3B3] mb-3">
              {t('guide.rulesHeading')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {formatRules.map((rule) => (
                <div
                  key={rule.title}
                  className="bg-[#121212] border border-white/8 rounded-xl px-4 py-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-white">{rule.title}</span>
                    <code className="text-xs font-mono text-[#1ED760] bg-[#1DB954]/10 border border-[#1DB954]/25 px-2 py-0.5 rounded-md">
                      {rule.syntax}
                    </code>
                  </div>
                  <p className="text-xs text-[#B3B3B3] leading-relaxed">{rule.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Interactive Live Example: Public Domain Song vs Blank Template */}
          <section aria-label={t('guide.exampleSectionAria')} className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-display font-bold text-white">
                  {t('guide.liveExampleTitle', { title: cleanExampleTitle })}
                </h3>
                <p className="text-xs text-[#B3B3B3]">
                  {t('guide.liveExampleSubtitle')}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <div
                  className="flex items-center p-1 bg-[#121212] border border-white/10 rounded-full"
                  role="group"
                  aria-label={t('guide.templateSelectAria')}
                >
                  <button
                    type="button"
                    onClick={() => setActiveExampleTab('example')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                      activeExampleTab === 'example'
                        ? 'bg-white text-black'
                        : 'text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    {t('guide.tabExample')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveExampleTab('blank')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                      activeExampleTab === 'blank'
                        ? 'bg-white text-black'
                        : 'text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    {t('guide.tabBlank')}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleCopy(activeText, activeExampleTab === 'example' ? 'example' : 'blank')
                  }
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-medium bg-[#282828] hover:bg-[#333333] text-white rounded-full transition-colors whitespace-nowrap"
                >
                  {copiedMode !== 'none' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#1ED760]" />
                      {t('common.copied')}
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#1ED760]" />
                      {t('guide.copyTemplateBtn')}
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Metadata reference strip for Public Domain example */}
            {activeExampleTab === 'example' && (
              <div className="flex items-center flex-wrap gap-x-4 gap-y-1 px-4 py-2.5 bg-[#121212] border border-white/8 rounded-xl text-xs text-white font-mono">
                <span>
                  <span className="text-[#B3B3B3] font-sans">{t('guide.metaSongLabel')}</span>{' '}
                  {cleanExampleTitle}
                </span>
                <span>
                  <span className="text-[#B3B3B3] font-sans">{t('guide.metaArtistLabel')}</span>{' '}
                  {cleanExampleArtist}
                </span>
                <span className="text-[#1ED760]">
                  {t('guide.metaKeyLabel', { key: exampleSong.key })}
                </span>
                <span>{exampleSong.bpm} BPM</span>
                <span>
                  {t('guide.metaDurationLabel', {
                    duration: formatDuration(exampleSong.durationSec, locale),
                  })}
                </span>
              </div>
            )}

            {/* Split Raw vs Stage Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="flex flex-col">
                <span className="text-xs font-medium text-[#B3B3B3] mb-1.5">
                  {t('guide.splitEditorHeading')}
                </span>
                <pre className="flex-1 bg-[#0A0A0A] border border-white/10 rounded-xl p-4 text-xs font-mono text-white leading-relaxed overflow-auto max-h-[340px] whitespace-pre-wrap">
                  {activeText}
                </pre>
              </div>

              <div className="flex flex-col">
                <span className="text-xs font-medium text-[#B3B3B3] mb-1.5">
                  {t('guide.splitStageHeading')}
                </span>
                <div className="flex-1 bg-[#0A0A0A] border border-white/10 rounded-xl p-4 overflow-y-auto max-h-[340px] space-y-2.5">
                  {previewLines.map((line, i) => {
                    if (line.type === 'empty') return <div key={i} className="h-2.5" />;
                    if (line.type === 'section') {
                      return (
                        <p
                          key={i}
                          className="text-xs font-display font-bold uppercase tracking-wider text-[#FFA42B] pt-1.5"
                        >
                          {line.text}
                        </p>
                      );
                    }
                    if (line.type === 'comment') {
                      return (
                        <p
                          key={i}
                          className="text-xs text-[#539DF5] bg-[#539DF5]/10 border border-[#539DF5]/25 rounded-md px-2.5 py-1 inline-block"
                        >
                          {line.text}
                        </p>
                      );
                    }
                    if (line.type === 'pause') {
                      return (
                        <div
                          key={i}
                          className="inline-flex items-center gap-2 text-xs font-semibold text-[#1ED760] bg-[#1DB954]/10 border border-[#1DB954]/35 rounded-xl px-3 py-1.5"
                        >
                          <Timer className="w-3.5 h-3.5 shrink-0" />
                          <span>{line.pauseLabel}</span>
                          <span className="font-mono bg-black/40 px-2 py-0.5 rounded-full">
                            {line.pauseDurationSec} {t('stage.secondsShort')}
                          </span>
                        </div>
                      );
                    }

                    const isChordOnly =
                      line.tokens.length > 0 &&
                      line.tokens.every((tok) => tok.chord !== null && tok.lyric.trim() === '');

                    if (isChordOnly) {
                      return (
                        <div key={i} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 py-0.5">
                          {line.tokens.map((tok, ti) => (
                            <React.Fragment key={ti}>
                              <span className="text-xs font-mono font-bold text-[#1ED760]">
                                {tok.chord}
                              </span>
                              {ti < line.tokens.length - 1 && (
                                <span className="text-[#6A6A6A] font-mono text-xs" aria-hidden="true">
                                  |
                                </span>
                              )}
                            </React.Fragment>
                          ))}
                        </div>
                      );
                    }

                    const hasChords = line.tokens.some((tok) => Boolean(tok.chord));
                    return (
                      <div key={i} className="flex flex-wrap items-end leading-snug">
                        {line.tokens.map((tok, ti) => (
                          <span key={ti} className="inline-flex flex-col">
                            {hasChords && (
                              <span className="text-[11px] font-mono font-bold text-[#1ED760] leading-tight min-h-[1em] pr-1.5">
                                {tok.chord ?? '\u00A0'}
                              </span>
                            )}
                            <span className="text-sm text-white leading-snug whitespace-pre-wrap">
                              {tok.lyric || tok.segments?.length ? (
                                <FormattedLyricText segments={tok.segments} fallbackText={tok.lyric} />
                              ) : (
                                '  '
                              )}
                            </span>
                          </span>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-white/8 bg-[#121212] pb-safe shrink-0">
          <p className="text-xs text-[#B3B3B3]">
            {t('guide.footerTip')}
          </p>
          <div className="flex items-center gap-2.5 flex-wrap justify-end">
            {onPreviewExampleOnStage && (
              <button
                type="button"
                onClick={onPreviewExampleOnStage}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-semibold text-[#1ED760] bg-[#1DB954]/12 hover:bg-[#1DB954]/20 border border-[#1DB954]/30 rounded-full transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                {t('guide.previewOnStageBtn')}
              </button>
            )}
            {onStartNewWithTemplate && (
              <button
                type="button"
                onClick={onStartNewWithTemplate}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-bold text-black bg-[#1DB954] hover:bg-[#1ED760] rounded-full transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {t('guide.startWithTemplateBtn')}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-[#B3B3B3] hover:text-white bg-[#282828] rounded-full transition-colors"
            >
              {t('common.close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
