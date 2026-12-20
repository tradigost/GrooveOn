import React, { Suspense, lazy, useMemo, useState } from 'react';
import { BookOpen, ListPlus, Pencil, Play, Plus, Search, Share2, Trash2 } from 'lucide-react';
import { SONG_CATEGORIES, type BandRole, type Setlist, type Song } from '../types';
import { formatDuration } from '../utils/musicTheory';
import { getPublicDomainExampleSong } from '../data/songTemplates';
import { triggerHaptic } from '../services/nativeBridge';
import { GrooveOnLogo } from './GrooveOnLogo';
import { useI18n } from '../i18n';
import { getCategoryLabel } from '../i18n/domain';

const SongEditorModal = lazy(() =>
  import('./SongEditorModal').then((m) => ({ default: m.SongEditorModal })),
);
const SongFormatGuideModal = lazy(() =>
  import('./SongFormatGuideModal').then((m) => ({ default: m.SongFormatGuideModal })),
);
const ShareModal = lazy(() =>
  import('./ShareModal').then((m) => ({ default: m.ShareModal })),
);

const ALL_CATEGORIES = 'ALL';

interface RepertoireViewProps {
  bandName: string;
  songs: Song[];
  activeSetlist: Setlist | undefined;
  effectiveRole: BandRole;
  onSaveSong: (song: Song, isNew: boolean) => void;
  onImportSongs: (songs: Song[]) => void;
  onDeleteSong: (songId: string) => void;
  onAddSongToActiveSetlist: (song: Song) => void;
  onPlaySongNow: (song: Song) => void;
}

export function RepertoireView({
  bandName,
  songs,
  activeSetlist,
  effectiveRole,
  onSaveSong,
  onImportSongs,
  onDeleteSong,
  onAddSongToActiveSetlist,
  onPlaySongNow,
}: RepertoireViewProps) {
  const { locale, t } = useI18n();
  const isLeader = effectiveRole === 'leader';
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(ALL_CATEGORIES);
  const [sortBy, setSortBy] = useState<'title' | 'bpm' | 'key'>('title');
  const [editingSong, setEditingSong] = useState<Song | null | undefined>(undefined); // undefined = closed, null = new
  const [guideOpen, setGuideOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<{ mode: 'song' | 'repertoire'; song?: Song } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [addedFeedbackId, setAddedFeedbackId] = useState<string | null>(null);

  const filteredSongs = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase(locale);
    return songs
      .filter((song) => {
        if (selectedCategory !== ALL_CATEGORIES && song.category !== selectedCategory) return false;
        if (!q) return true;
        return (
          song.title.toLocaleLowerCase(locale).includes(q) ||
          song.artist.toLocaleLowerCase(locale).includes(q) ||
          song.key.toLocaleLowerCase(locale).includes(q) ||
          song.stageNotes.toLocaleLowerCase(locale).includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'bpm') return b.bpm - a.bpm;
        if (sortBy === 'key') return a.key.localeCompare(b.key);
        return a.title.localeCompare(b.title, locale);
      });
  }, [songs, searchQuery, selectedCategory, sortBy, locale]);

  function handleQuickAddToSetlist(song: Song) {
    void triggerHaptic('light');
    onAddSongToActiveSetlist(song);
    setAddedFeedbackId(song.id);
    window.setTimeout(() => {
      setAddedFeedbackId((curr) => (curr === song.id ? null : curr));
    }, 1800);
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-5 pb-tab-safe md:pb-10" data-testid="repertoire-view">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-white/8">
          <div>
            <h1 className="text-2xl lg:text-3xl font-display font-bold text-white tracking-tight">
              {t('repertoire.title')}
            </h1>
            <p className="text-sm text-[#B3B3B3] mt-1">
              {songs.length === 1
                ? t('repertoire.subtitleSingle')
                : t('repertoire.subtitle', { count: songs.length })}
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => {
                void triggerHaptic('light');
                setShareTarget({ mode: 'repertoire' });
              }}
              data-testid="share-repertoire-btn"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-[#242424] hover:bg-[#282828] text-white border border-white/10 font-semibold text-sm rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              <Share2 className="w-4 h-4 text-[#1ED760]" />
              {t('repertoire.shareRepertoire')}
            </button>
            <button
              type="button"
              onClick={() => {
                void triggerHaptic('light');
                setGuideOpen(true);
              }}
              data-testid="open-song-guide-btn"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-[#242424] hover:bg-[#282828] text-white border border-white/10 font-semibold text-sm rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-4 h-4 text-[#1ED760]" />
              {t('repertoire.formatGuide')}
            </button>
            {isLeader ? (
              <button
                type="button"
                onClick={() => {
                  void triggerHaptic('light');
                  setEditingSong(null);
                }}
                data-testid="add-song-btn"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 bg-[#1DB954] hover:bg-[#1ED760] active:bg-[#169C46] active:scale-[0.97] text-black font-bold text-sm rounded-full transition-all whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                {t('repertoire.addSong')}
              </button>
            ) : (
              <p className="text-xs text-[#B3B3B3]">
                {t('repertoire.leaderOnlyHint')}
              </p>
            )}
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#B3B3B3] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('repertoire.searchPlaceholder')}
                aria-label={t('repertoire.searchAria')}
                className="w-full min-h-[44px] bg-[#242424] border border-transparent focus:border-[#1DB954] rounded-full pl-11 pr-4 py-2.5 text-sm text-white placeholder:text-[#B3B3B3] focus:outline-none transition-colors"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'title' | 'bpm' | 'key')}
              aria-label={t('repertoire.sortAria')}
              className="min-h-[44px] bg-[#181818] border border-white/10 rounded-full px-4 py-2 text-xs font-semibold text-white focus:outline-none focus:border-[#1DB954]"
            >
              <option value="title">{t('repertoire.sortTitle')}</option>
              <option value="bpm">{t('repertoire.sortBpm')}</option>
              <option value="key">{t('repertoire.sortKey')}</option>
            </select>
          </div>

          {/* Spotify Pill Category Filter Shelf */}
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
            role="group"
            aria-label={t('repertoire.categoryFilterAria')}
          >
            {[ALL_CATEGORIES, ...SONG_CATEGORIES].map((cat) => {
              const active = selectedCategory === cat;
              const label =
                cat === ALL_CATEGORIES ? t('repertoire.categoryAll') : getCategoryLabel(cat, locale);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    void triggerHaptic('light');
                    setSelectedCategory(cat);
                  }}
                  className={`min-h-[36px] px-4 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-black'
                      : 'bg-[#282828] text-white hover:bg-[#333333]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Song List */}
        {filteredSongs.length === 0 ? (
          <div className="bg-[#181818] border border-white/8 rounded-2xl p-10 sm:p-12 text-center space-y-3">
            <GrooveOnLogo variant="mono-muted" className="w-11 h-11 mx-auto" />
            <h2 className="text-base font-display font-semibold text-white">
              {t('repertoire.emptyTitle')}
            </h2>
            <p className="text-sm text-[#B3B3B3]">
              {t('repertoire.empty')}
            </p>
            {isLeader && (
              <button
                type="button"
                onClick={() => setEditingSong(null)}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 bg-[#1DB954] hover:bg-[#1ED760] text-black font-bold text-sm rounded-full"
              >
                <Plus className="w-4 h-4" />
                {t('repertoire.addFirstSong')}
              </button>
            )}
          </div>
        ) : (
          <div className="bg-[#181818] border border-white/8 rounded-2xl divide-y divide-white/6 overflow-hidden">
            {filteredSongs.map((song) => (
              <div
                key={song.id}
                data-testid="repertoire-song-row"
                className="px-4 sm:px-5 py-3.5 min-h-[56px] flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[#242424]/70 active:bg-[#282828] transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <h3 className="text-base font-display font-semibold text-white truncate">
                      {song.title}
                    </h3>
                    <span className="text-sm text-[#B3B3B3] truncate">{song.artist}</span>
                  </div>

                  {/* Clean unboxed typographic metadata */}
                  <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-[#B3B3B3] font-mono tabular-nums">
                    <span className="text-[#1ED760] font-bold">{song.key}</span>
                    <span aria-hidden="true">·</span>
                    <span>{song.bpm} BPM</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDuration(song.durationSec, locale)}</span>
                    {song.capo > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#FFA42B]">
                          {t('common.capo')} {song.capo}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-sans text-[#6A6A6A]">
                      {getCategoryLabel(song.category, locale)}
                    </span>
                  </div>

                  {song.stageNotes && (
                    <p className="text-xs text-[#B3B3B3] line-clamp-1 pt-0.5">{song.stageNotes}</p>
                  )}
                </div>

                {/* Row Actions */}
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {isLeader && (
                    <button
                      type="button"
                      onClick={() => {
                        void triggerHaptic('medium');
                        onPlaySongNow(song);
                      }}
                      aria-label={t('repertoire.playNowAria', { title: song.title })}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-bold text-black bg-[#1DB954] hover:bg-[#1ED760] active:scale-[0.97] rounded-full transition-all whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      {t('repertoire.openOnStage')}
                    </button>
                  )}

                  {isLeader && activeSetlist && (
                    <button
                      type="button"
                      onClick={() => handleQuickAddToSetlist(song)}
                      aria-label={t('repertoire.addToSetlistAria', { title: song.title })}
                      className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-full border transition-colors whitespace-nowrap ${
                        addedFeedbackId === song.id
                          ? 'bg-[#1DB954]/15 border-[#1DB954]/40 text-[#1ED760]'
                          : 'bg-[#242424] hover:bg-[#282828] border-white/10 text-white'
                      }`}
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                      {addedFeedbackId === song.id
                        ? t('repertoire.addedToSetlist')
                        : t('repertoire.addToSetlist')}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      void triggerHaptic('light');
                      setShareTarget({ mode: 'song', song });
                    }}
                    data-testid="share-song-btn"
                    aria-label={t('repertoire.shareSongAria', { title: song.title })}
                    title={t('repertoire.shareSongTitle')}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#242424] hover:bg-[#282828] border border-white/10 text-[#B3B3B3] hover:text-[#1ED760] transition-colors"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>

                  {isLeader && (
                    <button
                      type="button"
                      onClick={() => {
                        void triggerHaptic('light');
                        setEditingSong(song);
                      }}
                      aria-label={t('repertoire.editSongAria', { title: song.title })}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#242424] hover:bg-[#282828] border border-white/10 text-[#B3B3B3] hover:text-white transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}

                  {isLeader && (
                    confirmDeleteId === song.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            void triggerHaptic('warning');
                            onDeleteSong(song.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[44px] px-3.5 text-xs font-bold bg-[#F15E6C] hover:opacity-90 text-black rounded-full"
                        >
                          {t('common.delete')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[44px] px-3 text-xs font-medium text-[#B3B3B3] bg-[#242424] rounded-full"
                        >
                          {t('repertoire.cancelDelete')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(song.id)}
                        aria-label={t('repertoire.deleteSongAria', { title: song.title })}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#242424] hover:bg-[#F15E6C]/15 border border-white/10 text-[#B3B3B3] hover:text-[#F15E6C] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Suspense fallback={null}>
        {editingSong !== undefined && (
          <SongEditorModal
            key={editingSong ? editingSong.id : 'new-song'}
            song={editingSong}
            onSave={(saved, isNew) => {
              onSaveSong(saved, isNew);
              setEditingSong(undefined);
            }}
            onClose={() => setEditingSong(undefined)}
          />
        )}

        {guideOpen && (
          <SongFormatGuideModal
            onClose={() => setGuideOpen(false)}
            onStartNewWithTemplate={
              isLeader
                ? () => {
                    setGuideOpen(false);
                    setEditingSong(null);
                  }
                : undefined
            }
            onPreviewExampleOnStage={
              isLeader
                ? () => {
                    const exampleSong = getPublicDomainExampleSong(locale);
                    const existing = songs.find((s) => s.id === exampleSong.id);
                    if (!existing) {
                      onSaveSong(exampleSong, true);
                    }
                    onPlaySongNow(existing ?? exampleSong);
                    setGuideOpen(false);
                  }
                : undefined
            }
          />
        )}

        {shareTarget && (
          <ShareModal
            mode={shareTarget.mode}
            bandName={bandName}
            song={shareTarget.song}
            songs={songs}
            canImport={isLeader}
            onImportSongs={onImportSongs}
            onClose={() => setShareTarget(null)}
          />
        )}
      </Suspense>
    </div>
  );
}
