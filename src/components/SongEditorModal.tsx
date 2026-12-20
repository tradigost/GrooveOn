import React, { useMemo, useRef, useState } from 'react';
import { Bold, BookOpen, Clock, Minus, Palette, Plus, Sparkles, Timer, Wand2, X } from 'lucide-react';
import { MUSICAL_KEYS, SONG_CATEGORIES, type Song, type SongScrollMode, type StageTextColor } from '../types';
import {
  calculateTapBpm,
  computeScrollVelocityPxPerSec,
  computeTotalPauseSeconds,
  convertChordsAboveToChordPro,
  embedSongFlowMeta,
  extractSongFlowMeta,
  formatDuration,
  formatScrollSpeed,
  hasChordsAboveLyricLines,
  parseChordPro,
  parseDurationInput,
  STAGE_TEXT_COLORS,
  stepScrollSpeed,
  transposeChordProContent,
  transposeKey,
} from '../utils/musicTheory';
import {
  getBlankSongTemplate,
  getChordProFormatRules,
  getPublicDomainExampleSong,
} from '../data/songTemplates';
import { triggerHaptic } from '../services/nativeBridge';
import { FormattedLyricText } from './FormattedLyricText';
import { useI18n } from '../i18n';
import { getCategoryLabel, getColorTagToken, getStageColorLabel } from '../i18n/domain';

interface SongEditorModalProps {
  song: Song | null; // null = create new
  onSave: (song: Song, isNew: boolean) => void;
  onClose: () => void;
}

const QUICK_EDITOR_COLORS: StageTextColor[] = [
  'yellow',
  'red',
  'green',
  'blue',
  'amber',
  'purple',
  'cyan',
];

export function SongEditorModal({ song, onSave, onClose }: SongEditorModalProps) {
  const { locale, t } = useI18n();
  const isNew = !song;
  const blankTemplate = useMemo(() => getBlankSongTemplate(locale), [locale]);
  const formatRules = useMemo(() => getChordProFormatRules(locale), [locale]);
  const initialFlowMeta = useMemo(
    () => extractSongFlowMeta(song?.content ?? blankTemplate),
    [song?.content, blankTemplate],
  );

  const [title, setTitle] = useState(song?.title ?? '');
  const [artist, setArtist] = useState(song?.artist ?? '');
  const [key, setKey] = useState(song?.key ?? 'Am');
  const [bpm, setBpm] = useState(String(song?.bpm ?? 116));
  const [durationText, setDurationText] = useState(
    song ? formatDuration(song.durationSec, locale) : '3:30',
  );
  const [capo, setCapo] = useState(String(song?.capo ?? 0));
  const [category, setCategory] = useState(song?.category ?? SONG_CATEGORIES[0]);
  const [stageNotes, setStageNotes] = useState(song?.stageNotes ?? '');
  const [content, setContent] = useState(initialFlowMeta.cleanContent);
  const [scrollMode, setScrollMode] = useState<SongScrollMode>(initialFlowMeta.scrollMode);
  const [scrollSpeed, setScrollSpeed] = useState<number>(initialFlowMeta.scrollSpeed ?? 1.0);
  const [showSyntaxHelp, setShowSyntaxHelp] = useState(false);
  const [error, setError] = useState('');
  const [tapTimestamps, setTapTimestamps] = useState<number[]>([]);

  const [pauseDrawerOpen, setPauseDrawerOpen] = useState(false);
  const [pauseSecondsInput, setPauseSecondsInput] = useState('16');
  const [pauseLabelInput, setPauseLabelInput] = useState(() => t('editor.pauseLabelDefault'));

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const previewLines = useMemo(() => parseChordPro(content, 0), [content]);
  const parsedDurationSec = useMemo(() => parseDurationInput(durationText), [durationText]);
  const totalPauseSec = useMemo(() => computeTotalPauseSeconds(previewLines), [previewLines]);
  const hasChordsAbove = useMemo(() => hasChordsAboveLyricLines(content), [content]);

  function handleLoadPublicDomainExample() {
    void triggerHaptic('light');
    const exampleSong = getPublicDomainExampleSong(locale);
    const exMeta = extractSongFlowMeta(exampleSong.content);
    setTitle(exampleSong.title.replace(/\s*\((?:Örnek Şablon|Example Template)\)\s*$/i, ''));
    setArtist(exampleSong.artist);
    setKey(exampleSong.key);
    setBpm(String(exampleSong.bpm));
    setDurationText(formatDuration(exampleSong.durationSec, locale));
    setCapo(String(exampleSong.capo));
    setCategory(exampleSong.category);
    setStageNotes(exampleSong.stageNotes);
    setContent(exMeta.cleanContent);
    setScrollMode(exMeta.scrollMode);
    setScrollSpeed(exMeta.scrollSpeed ?? 1.0);
    setError('');
  }

  function handleTapBpm() {
    void triggerHaptic('light');
    const now = Date.now();
    const recent = [...tapTimestamps.filter((ts) => now - ts < 2500), now];
    setTapTimestamps(recent);
    const computed = calculateTapBpm(recent);
    if (computed) setBpm(String(computed));
  }

  function handleStepBpm(delta: number) {
    void triggerHaptic('light');
    const curr = Number(bpm);
    const base = Number.isFinite(curr) && curr >= 30 ? Math.round(curr) : 116;
    setBpm(String(Math.min(260, Math.max(30, base + delta))));
  }

  function handleTransposeSong(semitones: number) {
    void triggerHaptic('light');
    setKey((prev) => transposeKey(prev, semitones));
    setContent((prev) => transposeChordProContent(prev, semitones));
  }

  function wrapOrInsertContent(before: string, after: string, placeholder: string) {
    void triggerHaptic('light');
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) =>
        `${prev}${prev.endsWith('\n') || !prev ? '' : ' '}${before}${placeholder}${after}`.slice(
          0,
          25000,
        ),
      );
      return;
    }

    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const selected = content.slice(start, end);
    const inner = selected || placeholder;
    const inserted = `${before}${inner}${after}`;
    const nextContent = `${content.slice(0, start)}${inserted}${content.slice(end)}`.slice(0, 25000);
    setContent(nextContent);

    window.requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      const selStart = start + before.length;
      const selEnd = selStart + inner.length;
      textareaRef.current.setSelectionRange(selStart, selEnd);
    });
  }

  function handleInsertPauseDirective() {
    void triggerHaptic('medium');
    const parsedSec = parseInt(pauseSecondsInput, 10);
    const safeSec = Number.isFinite(parsedSec) ? Math.min(300, Math.max(1, parsedSec)) : 16;
    const cleanLabel = pauseLabelInput.trim().slice(0, 60) || t('stage.soloPauseDefault');
    const directive = `{pause:${safeSec} | ${cleanLabel}}`;

    const el = textareaRef.current;
    const start = el?.selectionStart ?? content.length;
    const end = el?.selectionEnd ?? content.length;
    const prefix = start > 0 && content[start - 1] !== '\n' ? '\n' : '';
    const suffix = end < content.length && content[end] !== '\n' ? '\n' : '';
    const snippet = `${prefix}${directive}${suffix || '\n'}`;
    const nextContent = `${content.slice(0, start)}${snippet}${content.slice(end)}`.slice(0, 25000);
    setContent(nextContent);
    setPauseDrawerOpen(false);

    window.requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      const caret = start + snippet.length;
      textareaRef.current.setSelectionRange(caret, caret);
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanArtist = artist.trim();
    const numBpm = Number(bpm);
    const numCapo = Number(capo);

    if (!cleanTitle || cleanTitle.length > 120) {
      setError(t('editor.errorTitle'));
      return;
    }
    if (!cleanArtist || cleanArtist.length > 100) {
      setError(t('editor.errorArtist'));
      return;
    }
    if (Number.isNaN(numBpm) || numBpm < 30 || numBpm > 260) {
      setError(t('editor.errorBpm'));
      return;
    }
    if (Number.isNaN(numCapo) || numCapo < 0 || numCapo > 12) {
      setError(t('editor.errorCapo'));
      return;
    }

    void triggerHaptic('medium');
    const durationSec = parseDurationInput(durationText);
    const id = song?.id || `song-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const contentWithMeta = embedSongFlowMeta(content, {
      scrollMode,
      scrollSpeed,
    }).slice(0, 25000);

    onSave(
      {
        id,
        title: cleanTitle,
        artist: cleanArtist,
        key: key.trim().slice(0, 12) || 'Am',
        bpm: Math.round(numBpm),
        durationSec,
        capo: Math.round(numCapo),
        category: category.trim().slice(0, 40) || 'Türkçe Rock',
        stageNotes: stageNotes.trim().slice(0, 500),
        content: contentWithMeta,
        createdBy: song?.createdBy || 'leader',
      },
      isNew,
    );
  }

  const netDurationSec = Math.max(
    10,
    parsedDurationSec - Math.min(totalPauseSec, Math.max(0, parsedDurationSec - 10)),
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="song-editor-title"
    >
      <div className="bg-[#181818] border border-white/10 rounded-t-2xl sm:rounded-2xl w-full max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden sm:my-auto shadow-2xl">
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/8 shrink-0">
          <h2 id="song-editor-title" className="text-lg font-display font-bold text-white truncate pr-2">
            {isNew ? t('editor.newSongTitle') : t('editor.editSongTitle', { title: song.title })}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('editor.closeAria')}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#B3B3B3] hover:text-white hover:bg-[#282828] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form id="song-editor-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {error && (
            <div role="alert" className="px-4 py-3 bg-[#F15E6C]/15 border border-[#F15E6C]/35 rounded-xl text-sm text-[#F15E6C]">
              {error}
            </div>
          )}

          {/* Core metadata fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="song-title-input" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                {t('editor.songTitle')}
              </label>
              <input
                id="song-title-input"
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('editor.songTitlePlaceholder')}
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-[#6A6A6A] focus:outline-none focus:border-[#1DB954]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="song-artist-input" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                {t('editor.artist')}
              </label>
              <input
                id="song-artist-input"
                type="text"
                required
                maxLength={100}
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder={t('editor.artistPlaceholder')}
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-[#6A6A6A] focus:outline-none focus:border-[#1DB954]"
              />
            </div>

            <div>
              <label htmlFor="song-key-select" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                {t('editor.originalKeyLabel')}
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => handleTransposeSong(-1)}
                  data-testid="editor-transpose-down"
                  aria-label={t('editor.transposeDownAria')}
                  title={t('editor.transposeDownTitle')}
                  className="min-h-[44px] min-w-[40px] flex items-center justify-center bg-[#242424] hover:bg-[#282828] border border-white/10 rounded-lg text-white"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <select
                  id="song-key-select"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  className="flex-1 min-w-0 min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-[#1DB954]"
                >
                  {!MUSICAL_KEYS.includes(key as (typeof MUSICAL_KEYS)[number]) && (
                    <option value={key}>{key}</option>
                  )}
                  {MUSICAL_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleTransposeSong(1)}
                  data-testid="editor-transpose-up"
                  aria-label={t('editor.transposeUpAria')}
                  title={t('editor.transposeUpTitle')}
                  className="min-h-[44px] min-w-[40px] flex items-center justify-center bg-[#242424] hover:bg-[#282828] border border-white/10 rounded-lg text-white"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="song-bpm-input" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                {t('editor.bpmLabel')}
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStepBpm(-1)}
                  data-testid="editor-bpm-down"
                  aria-label={t('editor.bpmDownAria')}
                  className="min-h-[44px] min-w-[36px] flex items-center justify-center bg-[#242424] hover:bg-[#282828] border border-white/10 rounded-lg text-white shrink-0"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  id="song-bpm-input"
                  type="number"
                  inputMode="numeric"
                  min={30}
                  max={260}
                  value={bpm}
                  onChange={(e) => setBpm(e.target.value)}
                  className="flex-1 min-w-0 min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-2.5 py-2.5 text-sm font-mono tabular-nums text-white text-center focus:outline-none focus:border-[#1DB954]"
                />
                <button
                  type="button"
                  onClick={() => handleStepBpm(1)}
                  data-testid="editor-bpm-up"
                  aria-label={t('editor.bpmUpAria')}
                  className="min-h-[44px] min-w-[36px] flex items-center justify-center bg-[#242424] hover:bg-[#282828] border border-white/10 rounded-lg text-white shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleTapBpm}
                  className="min-h-[44px] px-3 py-2 bg-[#242424] hover:bg-[#1DB954] hover:text-black text-xs font-mono font-bold text-white rounded-full border border-white/10 transition-colors whitespace-nowrap shrink-0"
                >
                  Tap
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <label htmlFor="song-duration-input" className="block text-xs font-medium text-[#B3B3B3]">
                  {t('editor.durationLabel')}
                </label>
                <span className="text-[11px] font-mono text-[#1ED760] tabular-nums">
                  = {formatDuration(parsedDurationSec, locale)}
                </span>
              </div>
              <input
                id="song-duration-input"
                type="text"
                value={durationText}
                onChange={(e) => setDurationText(e.target.value)}
                placeholder="3:45"
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#1DB954]"
              />
            </div>

            <div>
              <label htmlFor="song-capo-input" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                {t('editor.capoLabel')}
              </label>
              <input
                id="song-capo-input"
                type="number"
                inputMode="numeric"
                min={0}
                max={12}
                value={capo}
                onChange={(e) => setCapo(e.target.value)}
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#1DB954]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="song-category-select" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                {t('editor.categoryLabel')}
              </label>
              <select
                id="song-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#1DB954]"
              >
                {SONG_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {getCategoryLabel(c, locale)}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="song-notes-input" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                {t('editor.stageNotes')}
              </label>
              <input
                id="song-notes-input"
                type="text"
                maxLength={500}
                value={stageNotes}
                onChange={(e) => setStageNotes(e.target.value)}
                placeholder={t('editor.stageNotesPlaceholder')}
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-[#6A6A6A] focus:outline-none focus:border-[#1DB954]"
              />
            </div>
          </div>

          {/* Scroll Mode & Default Stage Speed Control Panel */}
          <div className="bg-[#121212] border border-white/8 rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Clock className="w-3.5 h-3.5 text-[#1ED760]" />
                  {t('editor.scrollPanelTitle')}
                </span>
                <p className="text-[11px] text-[#B3B3B3]">
                  {scrollMode === 'duration'
                    ? totalPauseSec > 0
                      ? t('editor.scrollSummaryDurationWithPauses', {
                          duration: formatDuration(parsedDurationSec, locale),
                          pauseSec: totalPauseSec,
                          netDuration: formatDuration(netDurationSec, locale),
                        })
                      : t('editor.scrollSummaryDuration', {
                          duration: formatDuration(parsedDurationSec, locale),
                        })
                    : t('editor.scrollSummaryManual', {
                        speed: formatScrollSpeed(scrollSpeed),
                        velocity: computeScrollVelocityPxPerSec(Number(bpm) || 116, scrollSpeed),
                      })}
                </p>
              </div>

              <div className="flex items-center flex-wrap gap-2 shrink-0">
                <div
                  className="inline-flex items-center p-0.5 bg-[#181818] border border-white/10 rounded-full"
                  role="group"
                  aria-label={t('editor.flowMode')}
                >
                  <button
                    type="button"
                    onClick={() => {
                      void triggerHaptic('light');
                      setScrollMode('duration');
                    }}
                    data-testid="editor-scroll-mode-duration"
                    aria-pressed={scrollMode === 'duration'}
                    className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                      scrollMode === 'duration'
                        ? 'bg-[#1DB954] text-black font-bold'
                        : 'text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    {t('editor.flowDuration')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void triggerHaptic('light');
                      setScrollMode('manual');
                    }}
                    data-testid="editor-scroll-mode-manual"
                    aria-pressed={scrollMode === 'manual'}
                    className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                      scrollMode === 'manual'
                        ? 'bg-white text-black font-bold'
                        : 'text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    {t('editor.flowManual')}
                  </button>
                </div>

                {/* Per-Song Scroll Speed Stepper (0.1x to 3.0x) */}
                <div className="flex items-center bg-[#242424] border border-white/10 rounded-full overflow-hidden shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      void triggerHaptic('light');
                      setScrollSpeed((prev) => stepScrollSpeed(prev, -1));
                    }}
                    data-testid="editor-speed-down"
                    aria-label={t('editor.speedDownAria')}
                    className="min-h-[38px] px-2.5 text-[#B3B3B3] hover:bg-white/5 hover:text-white transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span
                    data-testid="editor-speed-value"
                    className="px-2 text-xs font-mono tabular-nums font-bold text-[#1ED760] whitespace-nowrap min-w-[42px] text-center"
                  >
                    {formatScrollSpeed(scrollSpeed)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void triggerHaptic('light');
                      setScrollSpeed((prev) => stepScrollSpeed(prev, 1));
                    }}
                    data-testid="editor-speed-up"
                    aria-label={t('editor.speedUpAria')}
                    className="min-h-[38px] px-2.5 text-[#B3B3B3] hover:bg-white/5 hover:text-white transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Template & Syntax Help Bar */}
          <div className="bg-[#121212] border border-white/8 rounded-xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#B3B3B3] font-medium">
                {t('editor.templateBarTitle')}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleLoadPublicDomainExample}
                  data-testid="fill-example-song-btn"
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-[#1ED760] bg-[#1DB954]/12 hover:bg-[#1DB954]/20 border border-[#1DB954]/30 rounded-full transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {t('editor.fillExampleBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => setContent(blankTemplate)}
                  className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-white bg-[#282828] hover:bg-[#333333] rounded-full transition-colors"
                >
                  {t('editor.blankTemplateBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSyntaxHelp((v) => !v)}
                  aria-expanded={showSyntaxHelp}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-white bg-[#282828] hover:bg-[#333333] rounded-full transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#539DF5]" />
                  {showSyntaxHelp ? t('editor.hideRulesBtn') : t('editor.showRulesBtn')}
                </button>
              </div>
            </div>

            {showSyntaxHelp && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/8">
                {formatRules.map((rule) => (
                  <div key={rule.title} className="text-xs space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{rule.title}:</span>
                      <code className="font-mono text-[#1ED760]">{rule.syntax}</code>
                    </div>
                    <p className="text-[#B3B3B3]">{rule.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Formatting & Solo Hold Toolbar */}
          <div className="bg-[#121212] border border-white/8 rounded-xl p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => wrapOrInsertContent('**', '**', t('editor.boldPlaceholder'))}
                  data-testid="editor-bold-btn"
                  title={t('editor.boldTitle')}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-bold bg-[#242424] hover:bg-[#282828] border border-white/10 text-white rounded-full"
                >
                  <Bold className="w-3.5 h-3.5 text-[#1ED760]" />
                  {t('editor.bold')}
                </button>

                <div className="flex items-center gap-1.5 bg-[#181818] border border-white/8 rounded-full px-2.5 py-1">
                  <Palette className="w-3.5 h-3.5 text-[#B3B3B3] mr-0.5" aria-hidden="true" />
                  {QUICK_EDITOR_COLORS.map((colorKey) => {
                    const meta = STAGE_TEXT_COLORS[colorKey];
                    const token = getColorTagToken(colorKey, locale);
                    const colorLabel = getStageColorLabel(colorKey, locale);
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() =>
                          wrapOrInsertContent(`{${token}:`, '}', t('editor.highlightPlaceholder'))
                        }
                        data-testid={`editor-color-${colorKey}`}
                        aria-label={t('editor.colorBtnAria', { color: colorLabel })}
                        title={`${colorLabel} ({${token}:...})`}
                        className="w-6 h-6 rounded-full border border-white/25 hover:scale-110 active:scale-95 transition-transform"
                        style={{ backgroundColor: meta.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPauseDrawerOpen((v) => !v)}
                data-testid="editor-pause-toggle"
                aria-expanded={pauseDrawerOpen}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-full border transition-colors ${
                  pauseDrawerOpen
                    ? 'bg-[#1DB954] text-black border-[#1DB954]'
                    : 'bg-[#242424] hover:bg-[#282828] text-white border-white/10'
                }`}
              >
                <Timer className="w-3.5 h-3.5" />
                {t('editor.insertPause')}
              </button>
            </div>

            {pauseDrawerOpen && (
              <div className="pt-2.5 border-t border-white/8 flex flex-wrap items-end gap-2.5">
                <div className="w-24">
                  <label htmlFor="editor-pause-sec" className="block text-[11px] text-[#B3B3B3] mb-1">
                    {t('editor.pauseSecLabel')}
                  </label>
                  <input
                    id="editor-pause-sec"
                    type="number"
                    min={1}
                    max={300}
                    value={pauseSecondsInput}
                    onChange={(e) => setPauseSecondsInput(e.target.value)}
                    className="w-full min-h-[38px] bg-[#181818] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                  />
                </div>
                <div className="flex items-center gap-1 pb-0.5">
                  {[4, 8, 12, 16, 24].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setPauseSecondsInput(String(sec))}
                      className={`min-h-[32px] px-2.5 rounded-full text-[11px] font-mono ${
                        pauseSecondsInput === String(sec)
                          ? 'bg-[#1DB954] text-black font-bold'
                          : 'bg-[#242424] text-[#B3B3B3] hover:text-white'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
                <div className="flex-1 min-w-[150px]">
                  <label htmlFor="editor-pause-label" className="block text-[11px] text-[#B3B3B3] mb-1">
                    {t('editor.pauseSectionLabel')}
                  </label>
                  <input
                    id="editor-pause-label"
                    type="text"
                    maxLength={60}
                    value={pauseLabelInput}
                    onChange={(e) => setPauseLabelInput(e.target.value)}
                    placeholder={t('editor.pauseLabelPlaceholder')}
                    className="w-full min-h-[38px] bg-[#181818] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleInsertPauseDirective}
                  data-testid="editor-insert-pause-btn"
                  className="min-h-[38px] px-4 py-1.5 bg-[#1DB954] hover:bg-[#1ED760] text-black font-bold text-xs rounded-full"
                >
                  {t('editor.insertPauseSubmit')}
                </button>
              </div>
            )}
          </div>

          {/* ChordPro Editor + Live Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                <label htmlFor="song-content-textarea" className="text-xs font-medium text-[#B3B3B3]">
                  {t('editor.lyricsAndChords')}
                </label>
                <span className="text-[11px] font-mono text-[#6A6A6A]">
                  {t('editor.syntaxHint')}
                </span>
              </div>
              {hasChordsAbove && (
                <div className="mb-2 px-3 py-2 rounded-xl bg-[#1DB954]/10 border border-[#1DB954]/30 flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] text-[#1ED760] font-medium">
                    {t('editor.chordsAboveDetected')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void triggerHaptic('light');
                      setContent((prev) => convertChordsAboveToChordPro(prev));
                    }}
                    data-testid="editor-merge-chords-btn"
                    className="inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 bg-[#1DB954] hover:bg-[#1ED760] text-black text-[11px] font-bold rounded-full transition-colors whitespace-nowrap"
                  >
                    <Wand2 className="w-3 h-3" />
                    {t('editor.convertChordsAbove')}
                  </button>
                </div>
              )}
              <textarea
                ref={textareaRef}
                id="song-content-textarea"
                rows={13}
                maxLength={25000}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="w-full flex-1 bg-[#0A0A0A] border border-white/10 rounded-xl p-3.5 text-sm font-mono text-white leading-relaxed focus:outline-none focus:border-[#1DB954] resize-y"
              />
            </div>

            <div className="flex flex-col">
              <span className="text-xs font-medium text-[#B3B3B3] mb-1.5">
                {t('editor.stagePreview')}
              </span>
              <div className="flex-1 bg-[#0A0A0A] border border-white/10 rounded-xl p-4 overflow-y-auto max-h-[320px] space-y-2.5">
                {previewLines.map((line, i) => {
                  if (line.type === 'empty') return <div key={i} className="h-3" />;
                  if (line.type === 'section') {
                    return (
                      <p key={i} className="text-xs font-display font-bold uppercase tracking-wider text-[#FFA42B] pt-2">
                        {line.text}
                      </p>
                    );
                  }
                  if (line.type === 'comment') {
                    return (
                      <p key={i} className="text-xs text-[#539DF5] bg-[#539DF5]/10 border border-[#539DF5]/25 rounded-md px-2.5 py-1 inline-block">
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
        </form>

        <div className="flex items-center justify-end gap-3 px-5 sm:px-6 py-4 border-t border-white/8 bg-[#121212] pb-safe shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2.5 text-sm font-medium text-[#B3B3B3] hover:text-white bg-[#282828] rounded-full transition-colors"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            form="song-editor-form"
            className="min-h-[44px] px-5 py-2.5 text-sm font-bold text-black bg-[#1DB954] hover:bg-[#1ED760] active:bg-[#169C46] rounded-full transition-colors"
          >
            {isNew ? t('app.addToRepertoire') : t('common.saveChanges')}
          </button>
        </div>
      </div>
    </div>
  );
}
