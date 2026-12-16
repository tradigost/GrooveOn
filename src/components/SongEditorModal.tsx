import React, { useMemo, useState } from 'react';
import { BookOpen, Sparkles, X } from 'lucide-react';
import { MUSICAL_KEYS, SONG_CATEGORIES, type Song } from '../types';
import { calculateTapBpm, formatDuration, parseChordPro, parseDurationInput } from '../utils/musicTheory';
import {
  BLANK_SONG_TEMPLATE,
  CHORDPRO_FORMAT_RULES,
  PUBLIC_DOMAIN_EXAMPLE_SONG,
} from '../data/songTemplates';
import { triggerHaptic } from '../services/nativeBridge';

interface SongEditorModalProps {
  song: Song | null; // null = create new
  onSave: (song: Song, isNew: boolean) => void;
  onClose: () => void;
}

export function SongEditorModal({ song, onSave, onClose }: SongEditorModalProps) {
  const isNew = !song;
  const [title, setTitle] = useState(song?.title ?? '');
  const [artist, setArtist] = useState(song?.artist ?? '');
  const [key, setKey] = useState(song?.key ?? 'Am');
  const [bpm, setBpm] = useState(String(song?.bpm ?? 116));
  const [durationText, setDurationText] = useState(song ? formatDuration(song.durationSec) : '3:30');
  const [capo, setCapo] = useState(String(song?.capo ?? 0));
  const [category, setCategory] = useState(song?.category ?? SONG_CATEGORIES[0]);
  const [stageNotes, setStageNotes] = useState(song?.stageNotes ?? '');
  const [content, setContent] = useState(song?.content ?? BLANK_SONG_TEMPLATE);
  const [showSyntaxHelp, setShowSyntaxHelp] = useState(false);
  const [error, setError] = useState('');
  const [tapTimestamps, setTapTimestamps] = useState<number[]>([]);

  const previewLines = useMemo(() => parseChordPro(content, 0), [content]);

  function handleLoadPublicDomainExample() {
    void triggerHaptic('light');
    setTitle("Üsküdar'a Gider İken (Kâtibim)");
    setArtist(PUBLIC_DOMAIN_EXAMPLE_SONG.artist);
    setKey(PUBLIC_DOMAIN_EXAMPLE_SONG.key);
    setBpm(String(PUBLIC_DOMAIN_EXAMPLE_SONG.bpm));
    setDurationText(formatDuration(PUBLIC_DOMAIN_EXAMPLE_SONG.durationSec));
    setCapo(String(PUBLIC_DOMAIN_EXAMPLE_SONG.capo));
    setCategory(PUBLIC_DOMAIN_EXAMPLE_SONG.category);
    setStageNotes(PUBLIC_DOMAIN_EXAMPLE_SONG.stageNotes);
    setContent(PUBLIC_DOMAIN_EXAMPLE_SONG.content);
    setError('');
  }

  function handleTapBpm() {
    void triggerHaptic('light');
    const now = Date.now();
    const recent = [...tapTimestamps.filter((t) => now - t < 2500), now];
    setTapTimestamps(recent);
    const computed = calculateTapBpm(recent);
    if (computed) setBpm(String(computed));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanArtist = artist.trim();
    const numBpm = Number(bpm);
    const numCapo = Number(capo);

    if (!cleanTitle || cleanTitle.length > 120) {
      setError('Lütfen 1-120 karakter arası geçerli bir şarkı adı girin.');
      return;
    }
    if (!cleanArtist || cleanArtist.length > 100) {
      setError('Lütfen sanatçı veya düzenleme adını girin.');
      return;
    }
    if (Number.isNaN(numBpm) || numBpm < 30 || numBpm > 260) {
      setError('BPM değeri 30 ile 260 arasında olmalıdır.');
      return;
    }
    if (Number.isNaN(numCapo) || numCapo < 0 || numCapo > 12) {
      setError('Kapo değeri 0 ile 12 arasında olmalıdır.');
      return;
    }

    void triggerHaptic('medium');
    const durationSec = parseDurationInput(durationText);
    const id = song?.id || `song-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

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
        content: content.slice(0, 25000),
        createdBy: song?.createdBy || 'leader',
      },
      isNew,
    );
  }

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
            {isNew ? 'Repertuara Yeni Şarkı Ekle' : `Şarkıyı Düzenle: ${song.title}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Düzenleyiciyi kapat"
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
                Şarkı Adı *
              </label>
              <input
                id="song-title-input"
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Örn: Senden Daha Güzel"
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-[#6A6A6A] focus:outline-none focus:border-[#1DB954]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="song-artist-input" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                Sanatçı / Düzenleme *
              </label>
              <input
                id="song-artist-input"
                type="text"
                required
                maxLength={100}
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="Örn: Duman"
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-[#6A6A6A] focus:outline-none focus:border-[#1DB954]"
              />
            </div>

            <div>
              <label htmlFor="song-key-select" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                Orijinal Ton
              </label>
              <select
                id="song-key-select"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-[#1DB954]"
              >
                {MUSICAL_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="song-bpm-input" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                Tempo (BPM)
              </label>
              <div className="flex gap-1.5">
                <input
                  id="song-bpm-input"
                  type="number"
                  min={30}
                  max={260}
                  value={bpm}
                  onChange={(e) => setBpm(e.target.value)}
                  className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#1DB954]"
                />
                <button
                  type="button"
                  onClick={handleTapBpm}
                  className="min-h-[44px] px-3.5 py-2 bg-[#242424] hover:bg-[#1DB954] hover:text-black text-xs font-mono font-bold text-white rounded-full border border-white/10 transition-colors whitespace-nowrap"
                >
                  Tap
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="song-duration-input" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                Süre (dk:sn)
              </label>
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
                Kapo (0-12)
              </label>
              <input
                id="song-capo-input"
                type="number"
                min={0}
                max={12}
                value={capo}
                onChange={(e) => setCapo(e.target.value)}
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#1DB954]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="song-category-select" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                Tarz / Kategori
              </label>
              <select
                id="song-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#1DB954]"
              >
                {SONG_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="song-notes-input" className="block text-xs font-medium text-[#B3B3B3] mb-1.5">
                Sahne Notu (Intro, geçiş, pedal, bitiş)
              </label>
              <input
                id="song-notes-input"
                type="text"
                maxLength={500}
                value={stageNotes}
                onChange={(e) => setStageNotes(e.target.value)}
                placeholder="Örn: Akustik 4 ölçü intro, finalde nakarat 2 kez"
                className="w-full min-h-[44px] bg-[#121212] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-[#6A6A6A] focus:outline-none focus:border-[#1DB954]"
              />
            </div>
          </div>

          {/* Quick Template & Syntax Help Bar */}
          <div className="bg-[#121212] border border-white/8 rounded-xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#B3B3B3] font-medium">
                Hızlı Şablon & Format Yardımı
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleLoadPublicDomainExample}
                  data-testid="fill-example-song-btn"
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-[#1ED760] bg-[#1DB954]/12 hover:bg-[#1DB954]/20 border border-[#1DB954]/30 rounded-full transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Örnek Doldur (Kâtibim)
                </button>
                <button
                  type="button"
                  onClick={() => setContent(BLANK_SONG_TEMPLATE)}
                  className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-white bg-[#282828] hover:bg-[#333333] rounded-full transition-colors"
                >
                  Boş Şablon
                </button>
                <button
                  type="button"
                  onClick={() => setShowSyntaxHelp((v) => !v)}
                  aria-expanded={showSyntaxHelp}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-white bg-[#282828] hover:bg-[#333333] rounded-full transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#539DF5]" />
                  {showSyntaxHelp ? 'Kuralları Gizle' : 'Yazım Kuralları'}
                </button>
              </div>
            </div>

            {showSyntaxHelp && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/8">
                {CHORDPRO_FORMAT_RULES.map((rule) => (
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

          {/* ChordPro Editor + Live Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="flex flex-col">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="song-content-textarea" className="text-xs font-medium text-[#B3B3B3]">
                  Sözler & Akorlar (ChordPro formatı)
                </label>
                <span className="text-[11px] font-mono text-[#6A6A6A]">
                  [Am]Akor · [Nakarat] · # Not
                </span>
              </div>
              <textarea
                id="song-content-textarea"
                rows={13}
                maxLength={25000}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="w-full flex-1 bg-[#0A0A0A] border border-white/10 rounded-xl p-3.5 text-sm font-mono text-white leading-relaxed focus:outline-none focus:border-[#1DB954] resize-y"
              />
            </div>

            <div className="flex flex-col">
              <span className="text-xs font-medium text-[#B3B3B3] mb-1.5">Sahne Önizlemesi</span>
              <div className="flex-1 bg-[#0A0A0A] border border-white/10 rounded-xl p-4 overflow-y-auto max-h-[320px] space-y-2">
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
                  const isChordOnly =
                    line.tokens.length > 0 &&
                    line.tokens.every((t) => t.chord !== null && t.lyric.trim() === '');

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

                  return (
                    <div key={i} className="flex flex-wrap items-end">
                      {line.tokens.map((tok, ti) => (
                        <span key={ti} className="inline-flex flex-col mr-0.5">
                          <span className="text-[11px] font-mono font-bold text-[#1ED760] min-h-[1em] pr-1.5">
                            {tok.chord ?? '\u00A0'}
                          </span>
                          <span className="text-sm text-white whitespace-pre-wrap">{tok.lyric || '  '}</span>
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
            Vazgeç
          </button>
          <button
            type="submit"
            form="song-editor-form"
            className="min-h-[44px] px-5 py-2.5 text-sm font-bold text-black bg-[#1DB954] hover:bg-[#1ED760] active:bg-[#169C46] rounded-full transition-colors"
          >
            {isNew ? 'Repertuara Ekle' : 'Değişiklikleri Kaydet'}
          </button>
        </div>
      </div>
    </div>
  );
}
