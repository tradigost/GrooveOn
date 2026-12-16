import React, { useMemo, useState } from 'react';
import { BookOpen, ListPlus, Music2, Pencil, Play, Plus, Search, Trash2 } from 'lucide-react';
import { SONG_CATEGORIES, type BandRole, type Setlist, type Song } from '../types';
import { formatDuration } from '../utils/musicTheory';
import { PUBLIC_DOMAIN_EXAMPLE_SONG } from '../data/songTemplates';
import { SongEditorModal } from './SongEditorModal';
import { SongFormatGuideModal } from './SongFormatGuideModal';

interface RepertoireViewProps {
  songs: Song[];
  activeSetlist: Setlist | undefined;
  effectiveRole: BandRole;
  onSaveSong: (song: Song, isNew: boolean) => void;
  onDeleteSong: (songId: string) => void;
  onAddSongToActiveSetlist: (song: Song) => void;
  onPlaySongNow: (song: Song) => void;
}

export function RepertoireView({
  songs,
  activeSetlist,
  effectiveRole,
  onSaveSong,
  onDeleteSong,
  onAddSongToActiveSetlist,
  onPlaySongNow,
}: RepertoireViewProps) {
  const isLeader = effectiveRole === 'leader';
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Tümü');
  const [sortBy, setSortBy] = useState<'title' | 'bpm' | 'key'>('title');
  const [editingSong, setEditingSong] = useState<Song | null | undefined>(undefined); // undefined = closed, null = new
  const [guideOpen, setGuideOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [addedFeedbackId, setAddedFeedbackId] = useState<string | null>(null);

  const filteredSongs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return songs
      .filter((song) => {
        if (selectedCategory !== 'Tümü' && song.category !== selectedCategory) return false;
        if (!q) return true;
        return (
          song.title.toLowerCase().includes(q) ||
          song.artist.toLowerCase().includes(q) ||
          song.key.toLowerCase().includes(q) ||
          song.stageNotes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'bpm') return b.bpm - a.bpm;
        if (sortBy === 'key') return a.key.localeCompare(b.key);
        return a.title.localeCompare(b.title, 'tr');
      });
  }, [songs, searchQuery, selectedCategory, sortBy]);

  function handleQuickAddToSetlist(song: Song) {
    onAddSongToActiveSetlist(song);
    setAddedFeedbackId(song.id);
    window.setTimeout(() => {
      setAddedFeedbackId((curr) => (curr === song.id ? null : curr));
    }, 1800);
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-6 pb-24 lg:pb-10" data-testid="repertoire-view">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/8">
          <div>
            <h1 className="text-2xl lg:text-3xl font-display font-bold text-white tracking-tight">
              Grup Repertuarı
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              {songs.length} şarkı kayıtlı · Söz, akor, ton ve BPM bilgilerini tek merkezden yönet.
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              data-testid="open-song-guide-btn"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 bg-[#1B1F29] hover:bg-[#242936] text-slate-100 border border-white/10 font-medium text-sm rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-4 h-4 text-amber-400" />
              Şablon & Rehber
            </button>
            {isLeader ? (
              <button
                type="button"
                onClick={() => setEditingSong(null)}
                data-testid="add-song-btn"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Yeni Şarkı Ekle
              </button>
            ) : (
              <p className="text-xs text-slate-400">
                Repertuar düzenleme yetkisi grup kurucusundadır.
              </p>
            )}
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Şarkı, sanatçı, ton veya sahne notu ara..."
              aria-label="Repertuarda ara"
              className="w-full bg-[#12141A] border border-white/10 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* Category Filter Tabs */}
            <div className="flex items-center gap-1 p-1 bg-[#12141A] border border-white/8 rounded-lg overflow-x-auto max-w-full" role="group" aria-label="Tarz filtresi">
              {['Tümü', ...SONG_CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selectedCategory === cat
                      ? 'bg-white/12 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'title' | 'bpm' | 'key')}
              aria-label="Sıralama ölçütü"
              className="bg-[#12141A] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
            >
              <option value="title">Sırala: Alfabetik</option>
              <option value="bpm">Sırala: Tempo (BPM)</option>
              <option value="key">Sırala: Ton</option>
            </select>
          </div>
        </div>

        {/* Song List */}
        {filteredSongs.length === 0 ? (
          <div className="bg-[#12141A] border border-white/8 rounded-xl p-12 text-center space-y-3">
            <Music2 className="w-9 h-9 text-slate-600 mx-auto" />
            <h2 className="text-base font-display font-semibold text-white">Eşleşen şarkı bulunamadı</h2>
            <p className="text-sm text-slate-400">
              Arama filtresini temizleyin veya repertuara yeni bir şarkı ekleyin.
            </p>
            {isLeader && (
              <button
                type="button"
                onClick={() => setEditingSong(null)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-amber-500 text-slate-950 font-semibold text-sm rounded-lg hover:bg-amber-400"
              >
                <Plus className="w-4 h-4" />
                İlk Şarkıyı Ekle
              </button>
            )}
          </div>
        ) : (
          <div className="bg-[#12141A] border border-white/8 rounded-xl divide-y divide-white/6 overflow-hidden">
            {filteredSongs.map((song) => (
              <div
                key={song.id}
                data-testid="repertoire-song-row"
                className="px-4 sm:px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <h3 className="text-base font-display font-semibold text-white truncate">
                      {song.title}
                    </h3>
                    <span className="text-sm text-slate-400 truncate">{song.artist}</span>
                  </div>

                  {/* Clean unboxed typographic metadata */}
                  <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-400 font-mono tabular-nums">
                    <span className="text-amber-400 font-semibold">{song.key}</span>
                    <span aria-hidden="true">·</span>
                    <span>{song.bpm} BPM</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDuration(song.durationSec)}</span>
                    {song.capo > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Kapo {song.capo}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-sans text-slate-500">{song.category}</span>
                  </div>

                  {song.stageNotes && (
                    <p className="text-xs text-slate-400 line-clamp-1 pt-0.5">{song.stageNotes}</p>
                  )}
                </div>

                {/* Row Actions */}
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {isLeader && (
                    <button
                      type="button"
                      onClick={() => onPlaySongNow(song)}
                      aria-label={`${song.title} parçasını sahnede şimdi çal`}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Sahnede Aç
                    </button>
                  )}

                  {isLeader && activeSetlist && (
                    <button
                      type="button"
                      onClick={() => handleQuickAddToSetlist(song)}
                      aria-label={`${song.title} parçasını aktif setliste ekle`}
                      className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        addedFeedbackId === song.id
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                          : 'bg-[#191C24] hover:bg-[#222633] border-white/10 text-slate-200'
                      }`}
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                      {addedFeedbackId === song.id ? 'Eklendi' : 'Setliste Ekle'}
                    </button>
                  )}

                  {isLeader && (
                    <button
                      type="button"
                      onClick={() => setEditingSong(song)}
                      aria-label={`${song.title} parçasını düzenle`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#191C24] hover:bg-[#222633] border border-white/10 text-slate-300 hover:text-white transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {isLeader && (
                    confirmDeleteId === song.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSong(song.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[38px] px-2.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg"
                        >
                          Sil
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[38px] px-2.5 text-xs text-slate-300 bg-[#191C24] rounded-lg"
                        >
                          İptal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(song.id)}
                        aria-label={`${song.title} parçasını sil`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#191C24] hover:bg-rose-500/15 border border-white/10 text-slate-400 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {editingSong !== undefined && (
        <SongEditorModal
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
                  const existing = songs.find((s) => s.id === PUBLIC_DOMAIN_EXAMPLE_SONG.id);
                  if (!existing) {
                    onSaveSong(PUBLIC_DOMAIN_EXAMPLE_SONG, true);
                  }
                  onPlaySongNow(existing ?? PUBLIC_DOMAIN_EXAMPLE_SONG);
                  setGuideOpen(false);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
