import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Calendar,
  Coffee,
  MapPin,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import type { BandRole, Setlist, SetlistItem, Song } from '../types';
import {
  calculateSetlistStats,
  formatDuration,
  formatSetlistTotalDuration,
} from '../utils/musicTheory';
import { SongFormatGuideModal } from './SongFormatGuideModal';

interface SetlistBuilderViewProps {
  setlists: Setlist[];
  activeSetlistId: string;
  songs: Song[];
  effectiveRole: BandRole;
  onSaveSetlist: (setlist: Setlist, isNew: boolean) => void;
  onDeleteSetlist: (setlistId: string) => void;
  onActivateSetlistForStage: (setlist: Setlist) => void;
  onOpenRepertoire: () => void;
  onPreviewExampleSong: () => void;
}

export function SetlistBuilderView({
  setlists,
  activeSetlistId,
  songs,
  effectiveRole,
  onSaveSetlist,
  onDeleteSetlist,
  onActivateSetlistForStage,
  onOpenRepertoire,
  onPreviewExampleSong,
}: SetlistBuilderViewProps) {
  const isLeader = effectiveRole === 'leader';
  const [selectedId, setSelectedId] = useState<string>(activeSetlistId || setlists[0]?.id || '');
  const [creatingNew, setCreatingNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [newVenue, setNewVenue] = useState('');
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [songPickerOpen, setSongPickerOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const songsById = useMemo(() => {
    const map: Record<string, Song> = {};
    for (const s of songs) map[s.id] = s;
    return map;
  }, [songs]);

  const currentSetlist =
    setlists.find((s) => s.id === selectedId) || setlists[0];

  const stats = useMemo(
    () => calculateSetlistStats(currentSetlist?.items || [], songsById),
    [currentSetlist?.items, songsById],
  );

  function handleCreateSetlist(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) return;
    const id = `setlist-${Date.now().toString(36)}`;
    const created: Setlist = {
      id,
      name: cleanName.slice(0, 100),
      venue: newVenue.trim().slice(0, 100),
      date: newDate.trim().slice(0, 30),
      notes: '',
      items: [],
      createdBy: 'leader',
    };
    onSaveSetlist(created, true);
    setSelectedId(id);
    setCreatingNew(false);
    setNewName('');
    setNewVenue('');
  }

  function updateCurrentItems(nextItems: SetlistItem[]) {
    if (!currentSetlist || !isLeader) return;
    onSaveSetlist({ ...currentSetlist, items: nextItems.slice(0, 80) }, false);
  }

  function handleAddSong(song: Song) {
    if (!currentSetlist || !isLeader) return;
    const item: SetlistItem = {
      id: `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      type: 'song',
      songId: song.id,
      label: '',
      durationSec: song.durationSec,
      note: '',
    };
    updateCurrentItems([...currentSetlist.items, item]);
  }

  function handleAddBreak(minutes: number) {
    if (!currentSetlist || !isLeader) return;
    const item: SetlistItem = {
      id: `brk-${Date.now().toString(36)}`,
      type: 'break',
      songId: '',
      label: `${minutes} Dk Set Arası / Mola`,
      durationSec: minutes * 60,
      note: 'Enstrüman akort & dinlenme',
    };
    updateCurrentItems([...currentSetlist.items, item]);
  }

  function handleMoveItem(index: number, delta: -1 | 1) {
    if (!currentSetlist || !isLeader) return;
    const target = index + delta;
    if (target < 0 || target >= currentSetlist.items.length) return;
    const copy = [...currentSetlist.items];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    updateCurrentItems(copy);
  }

  function handleRemoveItem(itemId: string) {
    if (!currentSetlist || !isLeader) return;
    updateCurrentItems(currentSetlist.items.filter((i) => i.id !== itemId));
  }

  function handleUpdateItemNote(itemId: string, note: string) {
    if (!currentSetlist || !isLeader) return;
    updateCurrentItems(
      currentSetlist.items.map((item) =>
        item.id === itemId ? { ...item, note: note.slice(0, 120) } : item,
      ),
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-6 pb-24 lg:pb-10" data-testid="setlist-view">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: SETLIST DIRECTORY */}
        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-display font-bold text-white">Konser Setlistleri</h1>
            {isLeader && (
              <button
                type="button"
                onClick={() => setCreatingNew((v) => !v)}
                data-testid="new-setlist-btn"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Yeni Setlist
              </button>
            )}
          </div>

          {creatingNew && isLeader && (
            <form
              onSubmit={handleCreateSetlist}
              className="bg-[#12141A] border border-amber-500/35 rounded-xl p-4 space-y-3"
            >
              <h2 className="text-sm font-semibold text-white">Yeni Konser Programı</h2>
              <div>
                <label htmlFor="new-setlist-name" className="block text-xs text-slate-400 mb-1">
                  Setlist Adı *
                </label>
                <input
                  id="new-setlist-name"
                  type="text"
                  required
                  maxLength={100}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Örn: Cumartesi Festival Sahne"
                  className="w-full bg-[#0A0B0E] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="new-setlist-venue" className="block text-xs text-slate-400 mb-1">
                    Mekan
                  </label>
                  <input
                    id="new-setlist-venue"
                    type="text"
                    maxLength={100}
                    value={newVenue}
                    onChange={(e) => setNewVenue(e.target.value)}
                    placeholder="IF / Dorock"
                    className="w-full bg-[#0A0B0E] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label htmlFor="new-setlist-date" className="block text-xs text-slate-400 mb-1">
                    Tarih
                  </label>
                  <input
                    id="new-setlist-date"
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full bg-[#0A0B0E] border border-white/10 rounded-lg px-2.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreatingNew(false)}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-amber-500 text-slate-950 rounded-lg hover:bg-amber-400"
                >
                  Oluştur
                </button>
              </div>
            </form>
          )}

          <div className="bg-[#12141A] border border-white/8 rounded-xl divide-y divide-white/6 overflow-hidden">
            {setlists.map((sl) => {
              const slStats = calculateSetlistStats(sl.items, songsById);
              const isSelected = currentSetlist?.id === sl.id;
              const isActiveStage = activeSetlistId === sl.id;
              return (
                <button
                  key={sl.id}
                  type="button"
                  onClick={() => setSelectedId(sl.id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors ${
                    isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-semibold truncate ${isSelected ? 'text-amber-300' : 'text-white'}`}>
                      {sl.name}
                    </span>
                    {isActiveStage && (
                      <span className="text-[11px] font-medium text-emerald-400 whitespace-nowrap shrink-0">
                        Sahnede Aktif
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-xs text-slate-400 font-mono tabular-nums">
                    <span>{slStats.songCount} şarkı</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatSetlistTotalDuration(slStats.totalSeconds)}</span>
                    {sl.venue && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans truncate">{sl.venue}</span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: ACTIVE SETLIST EDITOR */}
        <div className="lg:col-span-8 space-y-5">
          {!currentSetlist ? (
            <div className="bg-[#12141A] border border-white/8 rounded-xl p-10 text-center text-sm text-slate-400">
              Düzenlemek için soldan bir setlist seçin veya yeni bir konser setlisti oluşturun.
            </div>
          ) : (
            <>
              {/* Setlist Header & Summary */}
              <div className="bg-[#12141A] border border-white/8 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <h2 className="text-2xl font-display font-bold text-white truncate">
                      {currentSetlist.name}
                    </h2>
                    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400">
                      {currentSetlist.venue && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-500" />
                          {currentSetlist.venue}
                        </span>
                      )}
                      {currentSetlist.date && (
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-slate-500" />
                          {currentSetlist.date}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {isLeader && (
                      <button
                        type="button"
                        onClick={() => onActivateSetlistForStage(currentSetlist)}
                        data-testid="activate-setlist-btn"
                        className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Play className="w-4 h-4" />
                        Bu Setlist ile Sahneye Çık
                      </button>
                    )}

                    {isLeader && setlists.length > 1 && (
                      confirmDeleteId === currentSetlist.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteSetlist(currentSetlist.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[42px] px-3 text-xs font-semibold bg-rose-600 text-white rounded-lg"
                          >
                            Onayla
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[42px] px-3 text-xs bg-[#191C24] text-slate-300 rounded-lg"
                          >
                            İptal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(currentSetlist.id)}
                          aria-label={`${currentSetlist.name} setlistini sil`}
                          className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg bg-[#191C24] hover:bg-rose-500/15 border border-white/10 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Numeric summary + BPM Energy Curve */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-white/8">
                  <div>
                    <p className="text-xs text-slate-400">Toplam Süre</p>
                    <p className="text-lg font-mono font-bold text-white tabular-nums mt-0.5" data-testid="setlist-total-duration">
                      {formatSetlistTotalDuration(stats.totalSeconds)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Şarkı Sayısı</p>
                    <p className="text-lg font-mono font-bold text-white tabular-nums mt-0.5" data-testid="setlist-song-count">
                      {stats.songCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Ortalama Tempo</p>
                    <p className="text-lg font-mono font-bold text-amber-400 tabular-nums mt-0.5">
                      {stats.averageBpm > 0 ? `${stats.averageBpm} BPM` : '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Tempo Enerji Akışı</p>
                    <div className="flex items-end gap-1 h-7 mt-1" aria-label="Setlist tempo enerji grafiği">
                      {stats.energyProfile.length === 0 ? (
                        <span className="text-xs text-slate-500">—</span>
                      ) : (
                        stats.energyProfile.map((bpmVal, idx) => {
                          const pct = bpmVal === 0 ? 12 : Math.max(20, Math.min(100, Math.round(((bpmVal - 60) / 100) * 100)));
                          return (
                            <span
                              key={idx}
                              title={bpmVal === 0 ? 'Ara / Mola' : `${bpmVal} BPM`}
                              className={`flex-1 max-w-[12px] rounded-xs ${
                                bpmVal === 0 ? 'bg-slate-600/50' : bpmVal >= 125 ? 'bg-amber-400' : 'bg-emerald-400/75'
                              }`}
                              style={{ height: `${pct}%` }}
                            />
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Bar for Leader: Add Song / Add Break / Guide */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  {isLeader && (
                    <>
                      <button
                        type="button"
                        onClick={() => setSongPickerOpen((v) => !v)}
                        data-testid="toggle-song-picker-btn"
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold bg-[#1B1F29] hover:bg-[#242936] text-white border border-white/10 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5 text-amber-400" />
                        Repertuardan Şarkı Ekle
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddBreak(15)}
                        data-testid="add-break-btn"
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium bg-[#12141A] hover:bg-[#1B1F29] text-slate-200 border border-white/10 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Coffee className="w-3.5 h-3.5 text-amber-400/80" />
                        15 Dk Ara Ekle
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setGuideOpen(true)}
                    data-testid="setlist-guide-btn"
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium bg-[#12141A] hover:bg-[#1B1F29] text-amber-300 border border-amber-500/25 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Şarkı Ekleme Şablonu & Rehber
                  </button>
                </div>
                {isLeader && (
                  <span className="text-xs text-slate-500">
                    Oklarla sırayı değiştir · Değişiklikler ekiple anlık eşitlenir
                  </span>
                )}
              </div>

              {/* Repertoire Picker Drawer */}
              {songPickerOpen && isLeader && (
                <div className="bg-[#12141A] border border-amber-500/30 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-amber-300">Repertuardan Seç</h3>
                    <button
                      type="button"
                      onClick={() => setSongPickerOpen(false)}
                      className="text-xs text-slate-400 hover:text-white"
                    >
                      Kapat
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pt-1">
                    {songs.map((song) => (
                      <button
                        key={song.id}
                        type="button"
                        onClick={() => handleAddSong(song)}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 bg-[#0A0B0E] hover:bg-white/[0.05] border border-white/8 rounded-lg text-left transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{song.title}</p>
                          <p className="text-xs font-mono text-slate-400 tabular-nums">
                            {song.key} · {song.bpm} BPM · {formatDuration(song.durationSec)}
                          </p>
                        </div>
                        <Plus className="w-4 h-4 text-amber-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Ordered Setlist Rows */}
              <div className="bg-[#12141A] border border-white/8 rounded-xl divide-y divide-white/6 overflow-hidden">
                {currentSetlist.items.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-400">
                    Bu setlist henüz boş. Yukarıdan repertuardaki şarkıları ekleyin.
                  </div>
                ) : (
                  currentSetlist.items.map((item, idx) => {
                    const song = item.type === 'song' ? songsById[item.songId] : undefined;
                    return (
                      <div
                        key={item.id}
                        data-testid="setlist-item-row"
                        className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <span className="text-xs font-mono text-slate-500 tabular-nums pt-1 w-6 shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0 flex-1">
                            {item.type === 'break' ? (
                              <div className="flex items-center gap-2 text-amber-300">
                                <Coffee className="w-4 h-4 shrink-0" />
                                <span className="text-sm font-semibold">{item.label}</span>
                                <span className="text-xs font-mono text-slate-400 tabular-nums">
                                  ({formatDuration(item.durationSec)})
                                </span>
                              </div>
                            ) : (
                              <>
                                <p className="text-sm font-semibold text-white truncate">
                                  {song ? song.title : 'Silinmiş Şarkı'}
                                </p>
                                {song && (
                                  <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                                    <span className="text-amber-400">{song.key}</span>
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
                                  </div>
                                )}
                              </>
                            )}
                            {isLeader ? (
                              <input
                                type="text"
                                value={item.note}
                                onChange={(e) => handleUpdateItemNote(item.id, e.target.value)}
                                placeholder="Geçiş notu ekle (örn: direkt bağla, akustik giriş)..."
                                aria-label={`${idx + 1}. sıra geçiş notu`}
                                className="mt-1.5 w-full max-w-md bg-transparent border-b border-white/8 focus:border-amber-500/60 text-xs text-slate-300 placeholder:text-slate-600 py-0.5 focus:outline-none"
                              />
                            ) : (
                              item.note && <p className="text-xs text-slate-400 mt-1">{item.note}</p>
                            )}
                          </div>
                        </div>

                        {isLeader && (
                          <div className="flex items-center gap-1 shrink-0 pl-9 sm:pl-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveItem(idx, -1)}
                              aria-label={`${idx + 1}. sırayı yukarı taşı`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#191C24] hover:bg-[#232836] disabled:opacity-30 text-slate-300"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === currentSetlist.items.length - 1}
                              onClick={() => handleMoveItem(idx, 1)}
                              aria-label={`${idx + 1}. sırayı aşağı taşı`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#191C24] hover:bg-[#232836] disabled:opacity-30 text-slate-300"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.id)}
                              aria-label={`${idx + 1}. sırayı setlistten çıkar`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#191C24] hover:bg-rose-500/15 text-slate-400 hover:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {guideOpen && (
        <SongFormatGuideModal
          onClose={() => setGuideOpen(false)}
          onStartNewWithTemplate={
            isLeader
              ? () => {
                  setGuideOpen(false);
                  onOpenRepertoire();
                }
              : undefined
          }
          onPreviewExampleOnStage={
            isLeader
              ? () => {
                  setGuideOpen(false);
                  onPreviewExampleSong();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
