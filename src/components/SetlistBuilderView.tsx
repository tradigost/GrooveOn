import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Calendar,
  Coffee,
  MapPin,
  Play,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import type { BandRole, Setlist, SetlistItem, Song } from '../types';
import {
  calculateSetlistStats,
  formatDuration,
  formatSetlistTotalDuration,
} from '../utils/musicTheory';
import { triggerHaptic } from '../services/nativeBridge';
import { GrooveOnLogo } from './GrooveOnLogo';
import { useI18n } from '../i18n';

const SongFormatGuideModal = lazy(() =>
  import('./SongFormatGuideModal').then((m) => ({ default: m.SongFormatGuideModal })),
);
const SetlistPrintModal = lazy(() =>
  import('./SetlistPrintModal').then((m) => ({ default: m.SetlistPrintModal })),
);

interface SetlistBuilderViewProps {
  bandName?: string;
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
  bandName,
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
  const { locale, t } = useI18n();
  const effectiveBandName = bandName ?? t('setlist.defaultBandName');
  const isLeader = effectiveRole === 'leader';
  const [selectedId, setSelectedId] = useState<string>(activeSetlistId || setlists[0]?.id || '');
  const [creatingNew, setCreatingNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [newVenue, setNewVenue] = useState('');
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [songPickerOpen, setSongPickerOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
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
    void triggerHaptic('medium');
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
    void triggerHaptic('light');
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
    void triggerHaptic('light');
    const item: SetlistItem = {
      id: `brk-${Date.now().toString(36)}`,
      type: 'break',
      songId: '',
      label: t('setlist.breakLabel', { minutes }),
      durationSec: minutes * 60,
      note: t('setlist.breakDefaultNote'),
    };
    updateCurrentItems([...currentSetlist.items, item]);
  }

  function handleMoveItem(index: number, delta: -1 | 1) {
    if (!currentSetlist || !isLeader) return;
    const target = index + delta;
    if (target < 0 || target >= currentSetlist.items.length) return;
    void triggerHaptic('light');
    const copy = [...currentSetlist.items];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    updateCurrentItems(copy);
  }

  function handleRemoveItem(itemId: string) {
    if (!currentSetlist || !isLeader) return;
    void triggerHaptic('light');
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
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-5 pb-tab-safe md:pb-10" data-testid="setlist-view">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: SETLIST DIRECTORY */}
        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-xl font-display font-bold text-white">{t('setlist.title')}</h1>
            {isLeader && (
              <button
                type="button"
                onClick={() => {
                  void triggerHaptic('light');
                  setCreatingNew((v) => !v);
                }}
                data-testid="new-setlist-btn"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-bold bg-[#1DB954] hover:bg-[#1ED760] active:scale-[0.97] text-black rounded-full transition-all whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {t('setlist.create')}
              </button>
            )}
          </div>

          {creatingNew && isLeader && (
            <form
              onSubmit={handleCreateSetlist}
              className="bg-[#181818] border border-[#1DB954]/40 rounded-2xl p-4 space-y-3"
            >
              <h2 className="text-sm font-semibold text-white">{t('setlist.newProgramTitle')}</h2>
              <div>
                <label htmlFor="new-setlist-name" className="block text-xs text-[#B3B3B3] mb-1">
                  {t('setlist.nameLabel')}
                </label>
                <input
                  id="new-setlist-name"
                  type="text"
                  required
                  maxLength={100}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={t('setlist.namePlaceholder')}
                  className="w-full min-h-[42px] bg-[#121212] border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-[#6A6A6A] focus:outline-none focus:border-[#1DB954]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="new-setlist-venue" className="block text-xs text-[#B3B3B3] mb-1">
                    {t('setlist.venue')}
                  </label>
                  <input
                    id="new-setlist-venue"
                    type="text"
                    maxLength={100}
                    value={newVenue}
                    onChange={(e) => setNewVenue(e.target.value)}
                    placeholder={t('setlist.venuePlaceholder')}
                    className="w-full min-h-[42px] bg-[#121212] border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder:text-[#6A6A6A] focus:outline-none focus:border-[#1DB954]"
                  />
                </div>
                <div>
                  <label htmlFor="new-setlist-date" className="block text-xs text-[#B3B3B3] mb-1">
                    {t('setlist.date')}
                  </label>
                  <input
                    id="new-setlist-date"
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full min-h-[42px] bg-[#121212] border border-white/10 rounded-lg px-2.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#1DB954]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreatingNew(false)}
                  className="min-h-[38px] px-3.5 py-1.5 text-xs text-[#B3B3B3] hover:text-white rounded-full"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  className="min-h-[38px] px-4 py-1.5 text-xs font-bold bg-[#1DB954] hover:bg-[#1ED760] text-black rounded-full"
                >
                  {t('setlist.createSubmit')}
                </button>
              </div>
            </form>
          )}

          <div className="bg-[#181818] border border-white/8 rounded-2xl divide-y divide-white/6 overflow-hidden">
            {setlists.map((sl) => {
              const slStats = calculateSetlistStats(sl.items, songsById);
              const isSelected = currentSetlist?.id === sl.id;
              const isActiveStage = activeSetlistId === sl.id;
              return (
                <button
                  key={sl.id}
                  type="button"
                  onClick={() => {
                    void triggerHaptic('light');
                    setSelectedId(sl.id);
                  }}
                  className={`w-full min-h-[56px] text-left px-4 py-3.5 transition-colors ${
                    isSelected ? 'bg-[#282828]' : 'hover:bg-[#242424]/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-semibold truncate ${isSelected ? 'text-white' : 'text-white/90'}`}>
                      {sl.name}
                    </span>
                    {isActiveStage && (
                      <span className="px-2 py-0.5 rounded-full bg-[#1DB954]/15 text-[11px] font-semibold text-[#1ED760] whitespace-nowrap shrink-0">
                        {t('setlist.active')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-xs text-[#B3B3B3] font-mono tabular-nums">
                    <span>
                      {slStats.songCount === 1
                        ? t('setlist.songCountSingle')
                        : t('setlist.songCountPlural', { count: slStats.songCount })}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatSetlistTotalDuration(slStats.totalSeconds, locale)}</span>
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
            <div className="bg-[#181818] border border-white/8 rounded-2xl p-10 text-center text-sm text-[#B3B3B3]">
              {t('setlist.selectPrompt')}
            </div>
          ) : (
            <>
              {/* Setlist Header & Summary */}
              <div className="bg-[#181818] border border-white/8 rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <h2 className="text-2xl font-display font-bold text-white truncate">
                      {currentSetlist.name}
                    </h2>
                    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-[#B3B3B3]">
                      {currentSetlist.venue && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#6A6A6A]" />
                          {currentSetlist.venue}
                        </span>
                      )}
                      {currentSetlist.date && (
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-[#6A6A6A]" />
                          {currentSetlist.date}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {isLeader && (
                      <button
                        type="button"
                        onClick={() => {
                          void triggerHaptic('medium');
                          onActivateSetlistForStage(currentSetlist);
                        }}
                        data-testid="activate-setlist-btn"
                        className="inline-flex items-center gap-2 min-h-[48px] px-5 py-2.5 bg-[#1DB954] hover:bg-[#1ED760] active:bg-[#169C46] active:scale-[0.97] text-black font-bold text-sm rounded-full transition-all whitespace-nowrap"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        {t('setlist.setActive')}
                      </button>
                    )}

                    {isLeader && setlists.length > 1 && (
                      confirmDeleteId === currentSetlist.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              void triggerHaptic('warning');
                              onDeleteSetlist(currentSetlist.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[44px] px-4 text-xs font-bold bg-[#F15E6C] text-black rounded-full"
                          >
                            {t('setlist.confirmDelete')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[44px] px-3.5 text-xs bg-[#282828] text-white rounded-full"
                          >
                            {t('setlist.cancelDelete')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(currentSetlist.id)}
                          aria-label={t('setlist.deleteAria', { name: currentSetlist.name })}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#242424] hover:bg-[#F15E6C]/15 border border-white/10 text-[#B3B3B3] hover:text-[#F15E6C] transition-colors"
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
                    <p className="text-xs text-[#B3B3B3]">{t('setlist.totalDuration')}</p>
                    <p className="text-lg font-mono font-bold text-white tabular-nums mt-0.5" data-testid="setlist-total-duration">
                      {formatSetlistTotalDuration(stats.totalSeconds, locale)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#B3B3B3]">{t('setlist.songCountLabel')}</p>
                    <p className="text-lg font-mono font-bold text-white tabular-nums mt-0.5" data-testid="setlist-song-count">
                      {stats.songCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#B3B3B3]">{t('setlist.averageTempo')}</p>
                    <p className="text-lg font-mono font-bold text-[#1ED760] tabular-nums mt-0.5">
                      {stats.averageBpm > 0 ? `${stats.averageBpm} BPM` : '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#B3B3B3]">{t('setlist.energyFlow')}</p>
                    <div className="flex items-end gap-1 h-7 mt-1" aria-label={t('setlist.energyChartAria')}>
                      {stats.energyProfile.length === 0 ? (
                        <span className="text-xs text-[#6A6A6A]">—</span>
                      ) : (
                        stats.energyProfile.map((bpmVal, idx) => {
                          const pct = bpmVal === 0 ? 12 : Math.max(20, Math.min(100, Math.round(((bpmVal - 60) / 100) * 100)));
                          return (
                            <span
                              key={idx}
                              title={bpmVal === 0 ? t('setlist.breakChartTitle') : `${bpmVal} BPM`}
                              className={`flex-1 max-w-[12px] rounded-xs ${
                                bpmVal === 0 ? 'bg-[#6A6A6A]/50' : bpmVal >= 125 ? 'bg-[#FFA42B]' : 'bg-[#1DB954]'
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
                        onClick={() => {
                          void triggerHaptic('light');
                          setSongPickerOpen((v) => !v);
                        }}
                        data-testid="toggle-song-picker-btn"
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#242424] hover:bg-[#282828] text-white border border-white/10 rounded-full transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#1ED760]" />
                        {t('setlist.addSong')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddBreak(15)}
                        data-testid="add-break-btn"
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium bg-[#181818] hover:bg-[#242424] text-white border border-white/10 rounded-full transition-colors whitespace-nowrap"
                      >
                        <Coffee className="w-3.5 h-3.5 text-[#FFA42B]" />
                        {t('setlist.addBreak15')}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setGuideOpen(true)}
                    data-testid="setlist-guide-btn"
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium bg-[#181818] hover:bg-[#242424] text-[#1ED760] border border-[#1DB954]/30 rounded-full transition-colors whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    {t('setlist.guideBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void triggerHaptic('light');
                      setPrintModalOpen(true);
                    }}
                    data-testid="print-setlist-btn"
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#242424] hover:bg-[#282828] text-white border border-white/10 rounded-full transition-colors whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#1ED760]" />
                    {t('setlist.printSheet')}
                  </button>
                </div>
                {isLeader && (
                  <span className="text-xs text-[#6A6A6A]">
                    {t('setlist.reorderHint')}
                  </span>
                )}
              </div>

              {/* Repertoire Picker Drawer */}
              {songPickerOpen && isLeader && (
                <div className="bg-[#181818] border border-[#1DB954]/35 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[#1ED760]">{t('setlist.pickerTitle')}</h3>
                    <button
                      type="button"
                      onClick={() => setSongPickerOpen(false)}
                      className="min-h-[36px] px-3 text-xs text-[#B3B3B3] hover:text-white rounded-full"
                    >
                      {t('common.close')}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pt-1">
                    {songs.map((song) => (
                      <button
                        key={song.id}
                        type="button"
                        onClick={() => handleAddSong(song)}
                        className="flex items-center justify-between gap-2 min-h-[52px] px-3.5 py-2.5 bg-[#121212] hover:bg-[#242424] border border-white/8 rounded-xl text-left transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{song.title}</p>
                          <p className="text-xs font-mono text-[#B3B3B3] tabular-nums">
                            {song.key} · {song.bpm} BPM · {formatDuration(song.durationSec, locale)}
                          </p>
                        </div>
                        <Plus className="w-4 h-4 text-[#1ED760] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Ordered Setlist Rows */}
              <div className="bg-[#181818] border border-white/8 rounded-2xl divide-y divide-white/6 overflow-hidden">
                {currentSetlist.items.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#B3B3B3]">
                    <GrooveOnLogo variant="mono-muted" className="w-10 h-10 mx-auto mb-2.5" />
                    {t('setlist.empty')}
                  </div>
                ) : (
                  currentSetlist.items.map((item, idx) => {
                    const song = item.type === 'song' ? songsById[item.songId] : undefined;
                    return (
                      <div
                        key={item.id}
                        data-testid="setlist-item-row"
                        className="px-4 py-3.5 min-h-[56px] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <span className="text-xs font-mono text-[#6A6A6A] tabular-nums pt-1 w-6 shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0 flex-1">
                            {item.type === 'break' ? (
                              <div className="flex items-center gap-2 text-[#FFA42B]">
                                <Coffee className="w-4 h-4 shrink-0" />
                                <span className="text-sm font-semibold">{item.label}</span>
                                <span className="text-xs font-mono text-[#B3B3B3] tabular-nums">
                                  ({formatDuration(item.durationSec, locale)})
                                </span>
                              </div>
                            ) : (
                              <>
                                <p className="text-sm font-semibold text-white truncate">
                                  {song ? song.title : t('print.deletedSong')}
                                </p>
                                {song && (
                                  <div className="flex items-center gap-2 text-xs text-[#B3B3B3] font-mono tabular-nums mt-0.5">
                                    <span className="text-[#1ED760] font-semibold">{song.key}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{song.bpm} BPM</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{formatDuration(song.durationSec, locale)}</span>
                                    {song.capo > 0 && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="text-[#FFA42B]">
                                          {t('print.capoBadge', { capo: song.capo })}
                                        </span>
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
                                placeholder={t('setlist.transitionNotePlaceholder')}
                                aria-label={t('setlist.transitionNoteAria', { index: idx + 1 })}
                                className="mt-1.5 w-full max-w-md bg-transparent border-b border-white/10 focus:border-[#1DB954] text-xs text-[#B3B3B3] focus:text-white placeholder:text-[#6A6A6A] py-1 focus:outline-none"
                              />
                            ) : (
                              item.note && <p className="text-xs text-[#B3B3B3] mt-1">{item.note}</p>
                            )}
                          </div>
                        </div>

                        {isLeader && (
                          <div className="flex items-center gap-1.5 shrink-0 pl-9 sm:pl-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveItem(idx, -1)}
                              aria-label={t('setlist.moveUpAria', { index: idx + 1 })}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#242424] hover:bg-[#282828] disabled:opacity-30 text-white transition-colors"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === currentSetlist.items.length - 1}
                              onClick={() => handleMoveItem(idx, 1)}
                              aria-label={t('setlist.moveDownAria', { index: idx + 1 })}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#242424] hover:bg-[#282828] disabled:opacity-30 text-white transition-colors"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.id)}
                              aria-label={t('setlist.removeItemAria', { index: idx + 1 })}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#242424] hover:bg-[#F15E6C]/15 text-[#B3B3B3] hover:text-[#F15E6C] transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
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

      <Suspense fallback={null}>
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
        {printModalOpen && currentSetlist && (
          <SetlistPrintModal
            bandName={effectiveBandName}
            setlist={currentSetlist}
            songsById={songsById}
            onClose={() => setPrintModalOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
}
