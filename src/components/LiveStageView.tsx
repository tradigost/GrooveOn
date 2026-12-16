import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Coffee,
  Eye,
  FastForward,
  ListMusic,
  Lock,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Send,
  Shield,
  SlidersHorizontal,
  Timer,
  Unlock,
  X,
} from 'lucide-react';
import {
  STAGE_CUES,
  type Band,
  type BandMember,
  type BandRole,
  type CueType,
  type FontScale,
  type LiveStageState,
  type Setlist,
  type Song,
  type StageViewMode,
} from '../types';
import {
  calculateTapBpm,
  computeScrollVelocityPxPerSec,
  formatDuration,
  parseChordPro,
  transposeKey,
} from '../utils/musicTheory';
import { summarizeBandPresence } from '../utils/presence';

interface LiveStageViewProps {
  band: Band;
  activeSetlist: Setlist | undefined;
  songs: Song[];
  members: BandMember[];
  presenceNowMs: number;
  effectiveRole: BandRole;
  isCloudMode: boolean;
  demoRolePreview: BandRole;
  onToggleDemoRole: (role: BandRole) => void;
  onUpdateLiveState: (next: LiveStageState) => void;
  onOpenSetlists: () => void;
}

const FONT_SCALE_CLASSES: Record<FontScale, { lyric: string; chord: string; section: string }> = {
  sm: { lyric: 'text-base leading-8', chord: 'text-xs', section: 'text-xs' },
  md: { lyric: 'text-lg leading-9', chord: 'text-sm', section: 'text-xs' },
  lg: { lyric: 'text-2xl leading-[2.6rem]', chord: 'text-base', section: 'text-sm' },
  xl: { lyric: 'text-3xl leading-[3.2rem]', chord: 'text-lg', section: 'text-base' },
};

export function LiveStageView({
  band,
  activeSetlist,
  songs,
  members,
  presenceNowMs,
  effectiveRole,
  isCloudMode,
  demoRolePreview,
  onToggleDemoRole,
  onUpdateLiveState,
  onOpenSetlists,
}: LiveStageViewProps) {
  const isLeader = effectiveRole === 'leader';
  const songsById = useMemo(() => {
    const map: Record<string, Song> = {};
    for (const s of songs) map[s.id] = s;
    return map;
  }, [songs]);

  const setlistItems = activeSetlist?.items ?? [];
  const songOnlyItems = useMemo(
    () => setlistItems.filter((item) => item.type === 'song' && Boolean(songsById[item.songId])),
    [setlistItems, songsById],
  );

  const currentSong: Song | undefined =
    songsById[band.liveState.currentSongId] ||
    (songOnlyItems[0] ? songsById[songOnlyItems[0].songId] : songs[0]);

  const currentSetlistIdx = useMemo(() => {
    if (!currentSong) return -1;
    return setlistItems.findIndex((item) => item.type === 'song' && item.songId === currentSong.id);
  }, [setlistItems, currentSong]);

  const nextSong: Song | undefined = useMemo(() => {
    if (band.liveState.nextSongId && songsById[band.liveState.nextSongId]) {
      return songsById[band.liveState.nextSongId];
    }
    if (currentSetlistIdx >= 0) {
      for (let i = currentSetlistIdx + 1; i < setlistItems.length; i += 1) {
        const it = setlistItems[i];
        if (it.type === 'song' && songsById[it.songId]) {
          return songsById[it.songId];
        }
      }
    }
    return undefined;
  }, [band.liveState.nextSongId, songsById, currentSetlistIdx, setlistItems]);

  // Personal (local per musician) readability settings
  const [transpose, setTranspose] = useState(0);
  const [fontScale, setFontScale] = useState<FontScale>('md');
  const [viewMode, setViewMode] = useState<StageViewMode>('chords_lyrics');
  const [localScrolling, setLocalScrolling] = useState(false);
  const [localSpeed, setLocalSpeed] = useState(band.liveState.scrollSpeed || 1.0);
  const [followLeaderScroll, setFollowLeaderScroll] = useState(true);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [beatIndex, setBeatIndex] = useState(0);
  const [tapTimestamps, setTapTimestamps] = useState<number[]>([]);
  const [overrideBpm, setOverrideBpm] = useState<number | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [wakeLockError, setWakeLockError] = useState('');
  const [customCueText, setCustomCueText] = useState('');
  const [mobileQueueOpen, setMobileQueueOpen] = useState(false);
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const [presenceExpanded, setPresenceExpanded] = useState(false);
  const [dismissedCueTs, setDismissedCueTs] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);

  const presence = useMemo(
    () => summarizeBandPresence(members, presenceNowMs),
    [members, presenceNowMs],
  );

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const lastSongIdRef = useRef<string>('');

  const effectiveBpm = overrideBpm ?? currentSong?.bpm ?? 110;
  const isScrollingActive = followLeaderScroll && !isLeader
    ? band.liveState.isScrolling || localScrolling
    : isLeader
      ? band.liveState.isScrolling
      : localScrolling;

  const effectiveSpeed = followLeaderScroll ? band.liveState.scrollSpeed || localSpeed : localSpeed;

  // Reset scroll position & personal BPM override when active song changes
  useEffect(() => {
    if (currentSong && currentSong.id !== lastSongIdRef.current) {
      lastSongIdRef.current = currentSong.id;
      setOverrideBpm(null);
      setScrollProgress(0);
      if (scrollerRef.current) {
        scrollerRef.current.scrollTop = 0;
      }
    }
  }, [currentSong?.id]);

  // Sync local speed slider when leader adjusts speed
  useEffect(() => {
    if (followLeaderScroll && band.liveState.scrollSpeed) {
      setLocalSpeed(band.liveState.scrollSpeed);
    }
  }, [band.liveState.scrollSpeed, followLeaderScroll]);

  // Auto-scroll loop via requestAnimationFrame
  useEffect(() => {
    if (!isScrollingActive) return;
    let rafId = 0;
    let lastTime = performance.now();
    let carry = 0;

    const pxPerSec = computeScrollVelocityPxPerSec(effectiveBpm, effectiveSpeed);

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const el = scrollerRef.current;
      if (el) {
        carry += pxPerSec * dt;
        const wholePx = Math.floor(carry);
        if (wholePx >= 1) {
          carry -= wholePx;
          el.scrollTop += wholePx;
          const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
          setScrollProgress(Math.min(100, Math.round((el.scrollTop / maxScroll) * 100)));
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isScrollingActive, effectiveBpm, effectiveSpeed]);

  // Visual silent metronome synced to BPM
  useEffect(() => {
    if (!metronomeOn) {
      setBeatIndex(0);
      return;
    }
    const intervalMs = Math.max(220, Math.round(60000 / Math.max(40, effectiveBpm)));
    const timer = window.setInterval(() => {
      setBeatIndex((prev) => (prev + 1) % 4);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [metronomeOn, effectiveBpm]);

  // Spacebar shortcut for auto-scroll Play/Pause (ignored when typing in an input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleToggleScroll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Clean up Wake Lock on unmount
  useEffect(() => {
    return () => {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release();
      }
    };
  }, []);

  const parsedLines = useMemo(
    () => parseChordPro(currentSong?.content || '', transpose),
    [currentSong?.content, transpose],
  );

  const displayedKey = currentSong ? transposeKey(currentSong.key, transpose) : '-';

  const showActiveCue =
    Boolean(band.liveState.activeCue) &&
    band.liveState.cueType !== 'none' &&
    band.liveState.cueTimestamp !== dismissedCueTs;

  function findNextSongIdAfter(songId: string): string {
    const idx = setlistItems.findIndex((i) => i.type === 'song' && i.songId === songId);
    if (idx >= 0) {
      for (let i = idx + 1; i < setlistItems.length; i += 1) {
        if (setlistItems[i].type === 'song' && songsById[setlistItems[i].songId]) {
          return setlistItems[i].songId;
        }
      }
    }
    return '';
  }

  function handleSelectSongLive(songId: string) {
    if (!isLeader) return;
    const idx = setlistItems.findIndex((i) => i.type === 'song' && i.songId === songId);
    const nextId = findNextSongIdAfter(songId);
    onUpdateLiveState({
      ...band.liveState,
      currentSongId: songId,
      nextSongId: nextId,
      currentIndex: idx >= 0 ? idx : 0,
      isScrolling: false,
    });
    setMobileQueueOpen(false);
  }

  function handleCueNextSong(songId: string) {
    if (!isLeader) return;
    onUpdateLiveState({
      ...band.liveState,
      nextSongId: songId,
    });
  }

  function handleStepSong(direction: -1 | 1) {
    if (!isLeader || songOnlyItems.length === 0) return;
    const currentPos = songOnlyItems.findIndex((i) => i.songId === currentSong?.id);
    if (direction === 1 && band.liveState.nextSongId && songsById[band.liveState.nextSongId]) {
      handleSelectSongLive(band.liveState.nextSongId);
      return;
    }
    const nextPos = currentPos < 0 ? 0 : Math.min(songOnlyItems.length - 1, Math.max(0, currentPos + direction));
    const target = songOnlyItems[nextPos];
    if (target) {
      handleSelectSongLive(target.songId);
    }
  }

  function handleToggleScroll() {
    if (isLeader) {
      onUpdateLiveState({
        ...band.liveState,
        isScrolling: !band.liveState.isScrolling,
        scrollSpeed: localSpeed,
      });
    } else {
      setLocalScrolling((prev) => !prev);
    }
  }

  function handleAdjustSpeed(delta: number) {
    const nextSpeed = Math.round(Math.min(3.0, Math.max(0.4, effectiveSpeed + delta)) * 10) / 10;
    setLocalSpeed(nextSpeed);
    if (isLeader) {
      onUpdateLiveState({
        ...band.liveState,
        scrollSpeed: nextSpeed,
      });
    }
  }

  function handleResetScroll() {
    if (scrollerRef.current) {
      scrollerRef.current.scrollTop = 0;
      setScrollProgress(0);
    }
  }

  function handleSendCue(label: string, type: CueType) {
    if (!isLeader) return;
    const trimmed = label.trim().slice(0, 80);
    if (!trimmed) return;
    setDismissedCueTs(0);
    onUpdateLiveState({
      ...band.liveState,
      activeCue: trimmed,
      cueType: type,
      cueTimestamp: Date.now(),
    });
    setCustomCueText('');
  }

  function handleClearCue() {
    if (isLeader) {
      onUpdateLiveState({
        ...band.liveState,
        activeCue: '',
        cueType: 'none',
        cueTimestamp: Date.now(),
      });
    } else {
      setDismissedCueTs(band.liveState.cueTimestamp);
    }
  }

  function handleTapTempo() {
    const now = Date.now();
    const nextTaps = [...tapTimestamps.filter((t) => now - t < 2500), now];
    setTapTimestamps(nextTaps);
    const computed = calculateTapBpm(nextTaps);
    if (computed) {
      setOverrideBpm(computed);
    }
  }

  async function handleToggleWakeLock() {
    setWakeLockError('');
    if (wakeLockActive) {
      if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
      }
      setWakeLockActive(false);
      return;
    }
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
        setWakeLockActive(true);
      } else {
        setWakeLockActive(true);
        setWakeLockError('Tarayıcı Wake Lock desteklemiyor — ekran koruyucuyu cihaz ayarından kapatın.');
      }
    } catch {
      setWakeLockError('Ekran kilidi açılamadı.');
    }
  }

  const fontClasses = FONT_SCALE_CLASSES[fontScale];

  const queueSidebarContent = (
    <div className="flex flex-col h-full">
      {/* Role & Band Context */}
      <div className="p-4 border-b border-white/8 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs text-slate-400 truncate">{band.name}</p>
            <h2 className="text-sm font-semibold text-white truncate">
              {activeSetlist ? activeSetlist.name : 'Aktif Setlist Seçilmedi'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setPresenceExpanded((v) => !v)}
            aria-expanded={presenceExpanded}
            data-testid="stage-presence-toggle"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400 hover:text-emerald-300 tabular-nums shrink-0 transition-colors"
            title="Sahnede çevrimiçi üyeleri gör"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
            <span>
              {presence.onlineCount}/{presence.totalCount} çevrimiçi
            </span>
          </button>
        </div>

        {/* Live Online Band Presence Strip */}
        <div data-testid="stage-presence-strip" className="bg-[#0A0B0E] border border-white/8 rounded-lg px-2.5 py-2 space-y-1.5">
          {!presenceExpanded ? (
            <div className="flex items-center flex-wrap gap-x-3 gap-y-1">
              {presence.members.map((m) => (
                <span
                  key={m.uid}
                  title={`${m.displayName} (${m.instrument}) — ${m.statusLabel}`}
                  className={`inline-flex items-center gap-1.5 text-xs ${
                    m.online ? 'text-slate-200' : 'text-slate-500'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      m.online ? 'bg-emerald-400' : 'bg-slate-600'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{m.displayName.split(' ')[0]}</span>
                  <span className="sr-only">{m.statusLabel}</span>
                </span>
              ))}
            </div>
          ) : (
            <div className="space-y-1.5">
              {presence.members.map((m) => (
                <div key={m.uid} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        m.online ? 'bg-emerald-400' : 'bg-slate-600'
                      }`}
                      aria-hidden="true"
                    />
                    <span className={`truncate ${m.online ? 'text-white font-medium' : 'text-slate-400'}`}>
                      {m.displayName}
                    </span>
                    <span className="text-slate-500 truncate">· {m.instrument}</span>
                  </div>
                  <span className={`font-mono text-[11px] shrink-0 ${m.online ? 'text-emerald-400' : 'text-slate-500'}`}>
                    {m.statusLabel}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Role indicator or Demo Role Switcher */}
        {!isCloudMode ? (
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0A0B0E] rounded-lg border border-white/8" role="group" aria-label="Rol önizleme">
            <button
              type="button"
              onClick={() => onToggleDemoRole('leader')}
              className={`px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                demoRolePreview === 'leader'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Kurucu / Lider
            </button>
            <button
              type="button"
              onClick={() => onToggleDemoRole('member')}
              className={`px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                demoRolePreview === 'member'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Ekip Üyesi
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between text-xs text-slate-300 bg-[#0A0B0E] px-3 py-2 rounded-lg border border-white/8">
            <span className="flex items-center gap-1.5">
              {isLeader ? <Shield className="w-3.5 h-3.5 text-amber-400" /> : <Eye className="w-3.5 h-3.5 text-emerald-400" />}
              {isLeader ? 'Kurucu Kontrolü Aktif' : 'Canlı Ekip Takibi'}
            </span>
            <span className="font-mono text-emerald-400">Canlı</span>
          </div>
        )}

        {/* Leader Prev / Next Giant Stage Buttons */}
        {isLeader ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleStepSong(-1)}
              className="flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2.5 bg-[#1B1F29] hover:bg-[#242936] text-slate-100 text-sm font-medium rounded-lg border border-white/10 transition-colors whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4" />
              Önceki
            </button>
            <button
              type="button"
              onClick={() => handleStepSong(1)}
              className="flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
            >
              Sonraki Şarkı
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <p className="text-xs text-slate-400 leading-relaxed">
            Şarkı geçişleri <strong className="text-slate-200">{band.leaderName}</strong> tarafından anlık güncellenir. Transpoze ve yazı boyutunu kendin ayarlayabilirsin.
          </p>
        )}
      </div>

      {/* Leader Live Stage Cues */}
      {isLeader && (
        <div className="p-4 border-b border-white/8 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-300 tracking-wide">
              Canlı Sahne İşareti Gönder
            </h3>
            {showActiveCue && (
              <button
                type="button"
                onClick={handleClearCue}
                className="text-xs text-slate-400 hover:text-white underline"
              >
                Temizle
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {STAGE_CUES.map((cue) => (
              <button
                key={cue.label}
                type="button"
                onClick={() => handleSendCue(cue.label, cue.type)}
                className={`px-2.5 py-2 text-left text-xs font-medium rounded-lg border transition-colors ${
                  cue.type === 'urgent'
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-200 hover:bg-rose-500/20'
                    : cue.type === 'warning'
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-200 hover:bg-amber-500/20'
                      : 'bg-sky-500/10 border-sky-500/30 text-sky-200 hover:bg-sky-500/20'
                }`}
              >
                {cue.label}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendCue(customCueText, 'warning');
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={customCueText}
              onChange={(e) => setCustomCueText(e.target.value)}
              maxLength={80}
              placeholder="Özel işaret yaz (örn: Gitar solo 4 ölçü)..."
              aria-label="Özel sahne işareti"
              className="flex-1 min-w-0 bg-[#0A0B0E] border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60"
            />
            <button
              type="submit"
              aria-label="Özel işareti gönder"
              className="px-3 py-2 bg-[#1B1F29] hover:bg-amber-500 hover:text-slate-950 text-slate-200 rounded-lg border border-white/10 transition-colors shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Setlist Queue */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        <div className="flex items-center justify-between px-1 pb-2">
          <h3 className="text-xs font-semibold text-slate-400">Konser Sırası</h3>
          <button
            type="button"
            onClick={onOpenSetlists}
            className="text-xs text-amber-400 hover:text-amber-300 transition-colors"
          >
            Setlist Düzenle
          </button>
        </div>

        {setlistItems.length === 0 ? (
          <div className="p-4 text-center text-xs text-slate-500 space-y-2">
            <p>Bu setlistte henüz şarkı yok.</p>
            <button
              type="button"
              onClick={onOpenSetlists}
              className="text-amber-400 hover:underline"
            >
              Setlist oluştur
            </button>
          </div>
        ) : (
          setlistItems.map((item, idx) => {
            if (item.type === 'break') {
              return (
                <div
                  key={item.id}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-[#0A0B0E] border border-dashed border-white/10 text-slate-400"
                >
                  <Coffee className="w-3.5 h-3.5 text-amber-400/70 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-300 truncate">{item.label}</p>
                    <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {formatDuration(item.durationSec)}
                    </p>
                  </div>
                </div>
              );
            }

            const song = songsById[item.songId];
            if (!song) return null;
            const isCurrent = currentSong?.id === song.id;
            const isNext = nextSong?.id === song.id && !isCurrent;

            return (
              <div
                key={item.id}
                className={`group flex items-center gap-2 px-3 py-2.5 rounded-lg border transition-colors ${
                  isCurrent
                    ? 'bg-amber-500/15 border-amber-500/40 text-white'
                    : isNext
                      ? 'bg-[#171A22] border-emerald-500/30 text-slate-100'
                      : 'bg-transparent border-transparent hover:bg-white/[0.04] text-slate-300'
                }`}
              >
                <button
                  type="button"
                  disabled={!isLeader}
                  onClick={() => handleSelectSongLive(song.id)}
                  className="flex-1 min-w-0 text-left disabled:cursor-default"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-slate-500 tabular-nums w-5 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className={`text-sm truncate ${isCurrent ? 'font-semibold text-amber-300' : 'font-medium'}`}>
                      {song.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 pl-7 mt-0.5 text-xs text-slate-400 font-mono tabular-nums">
                    <span>{song.key}</span>
                    <span aria-hidden="true">·</span>
                    <span>{song.bpm} BPM</span>
                    {isCurrent && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-400 font-sans font-semibold">Çalıyor</span>
                      </>
                    )}
                    {isNext && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400 font-sans font-medium">Sıradaki</span>
                      </>
                    )}
                  </div>
                </button>

                {isLeader && !isCurrent && (
                  <button
                    type="button"
                    onClick={() => handleCueNextSong(song.id)}
                    title="Sıradaki şarkı olarak işaretle"
                    aria-label={`${song.title} parçasını sıradaki yap`}
                    className={`p-2 rounded-md text-xs transition-colors shrink-0 ${
                      isNext
                        ? 'text-emerald-400 bg-emerald-500/15'
                        : 'text-slate-500 hover:text-emerald-300 hover:bg-white/5'
                    }`}
                  >
                    <FastForward className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden" data-testid="live-stage-view">
      {/* MAIN TELEPROMPTER & STAGE CANVAS */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Live Stage Cue Alert Banner */}
        {showActiveCue && (
          <div
            role="status"
            aria-live="assertive"
            data-testid="active-stage-cue"
            className={`px-4 lg:px-6 py-3 flex items-center justify-between gap-4 border-b ${
              band.liveState.cueType === 'urgent'
                ? 'bg-rose-600 text-white border-rose-400/40'
                : band.liveState.cueType === 'warning'
                  ? 'bg-amber-500 text-slate-950 border-amber-300/50'
                  : 'bg-sky-500 text-slate-950 border-sky-300/50'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Radio className="w-5 h-5 shrink-0" />
              <div className="min-w-0">
                <span className="text-xs font-semibold opacity-80 block">
                  Canlı Sahne İşareti ({band.leaderName})
                </span>
                <span className="text-base lg:text-lg font-display font-bold tracking-wide truncate block">
                  {band.liveState.activeCue}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearCue}
              aria-label="Sahne işaretini kapat"
              className="p-2 rounded-lg bg-black/15 hover:bg-black/25 transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* NOW PLAYING + UP NEXT HEADER */}
        <div className="px-4 lg:px-8 py-4 bg-[#12141A] border-b border-white/8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1
                  data-testid="current-song-title"
                  className="text-2xl lg:text-3xl font-display font-bold text-white tracking-tight truncate"
                >
                  {currentSong ? currentSong.title : 'Şarkı Seçilmedi'}
                </h1>
              </div>

              {currentSong && (
                <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 mt-1.5 text-sm text-slate-400">
                  <span className="text-slate-200 font-medium">{currentSong.artist}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-amber-400 font-semibold" data-testid="current-song-key">
                    Ton: {displayedKey}
                    {transpose !== 0 && ` (${transpose > 0 ? `+${transpose}` : transpose})`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-200">{effectiveBpm} BPM</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatDuration(currentSong.durationSec)}</span>
                  {currentSong.capo > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-300">Kapo {currentSong.capo}</span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* UP NEXT COMPACT STRIP */}
            <div className="flex items-center gap-3 shrink-0">
              {nextSong ? (
                <div
                  data-testid="up-next-box"
                  className="bg-[#0A0B0E] border border-white/10 rounded-lg px-3.5 py-2 min-w-[200px] max-w-[280px]"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-400 font-medium">
                    <span>Sıradaki Şarkı</span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {nextSong.key} · {nextSong.bpm} BPM
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-white truncate mt-0.5">{nextSong.title}</p>
                </div>
              ) : (
                <div className="bg-[#0A0B0E] border border-white/8 rounded-lg px-3.5 py-2 text-xs text-slate-400">
                  Setlist son parçası
                </div>
              )}

              {/* Mobile Queue Drawer Trigger */}
              <button
                type="button"
                onClick={() => setMobileQueueOpen(true)}
                aria-label="Konser sırasını ve lider kontrollerini aç"
                className="lg:hidden min-h-[44px] min-w-[44px] px-3 flex items-center justify-center gap-1.5 bg-[#1B1F29] border border-white/10 rounded-lg text-xs font-medium text-white whitespace-nowrap"
              >
                <ListMusic className="w-4 h-4 text-amber-400" />
                <span>Sıra</span>
              </button>
            </div>
          </div>

          {/* Stage Note Line */}
          {currentSong?.stageNotes && (
            <p className="mt-3 pt-2.5 border-t border-white/6 text-xs lg:text-sm text-amber-200/90 leading-relaxed">
              <span className="font-semibold text-amber-400 mr-1.5">Sahne Notu:</span>
              {currentSong.stageNotes}
            </p>
          )}
        </div>

        {/* TELEPROMPTER & MUSICIAN CONTROLS TOOLBAR */}
        <div className="px-4 lg:px-6 py-2 bg-[#0E1015] border-b border-white/8 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap xl:flex-nowrap">
            {/* Left: Primary Auto-scroll & Speed Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={handleToggleScroll}
                data-testid="toggle-scroll-btn"
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 sm:px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  isScrollingActive
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-white text-slate-950 hover:bg-slate-200'
                }`}
              >
                {isScrollingActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isScrollingActive ? 'Duraklat' : 'Akışı Başlat'}
              </button>

              <button
                type="button"
                onClick={handleResetScroll}
                aria-label="Sözleri başa sar"
                title="Başa Sar"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#161922] hover:bg-[#1E222E] border border-white/10 text-slate-300 hover:text-white transition-colors shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              {/* Speed Stepper */}
              <div className="flex items-center bg-[#161922] border border-white/10 rounded-lg overflow-hidden shrink-0">
                <button
                  type="button"
                  onClick={() => handleAdjustSpeed(-0.2)}
                  aria-label="Akış hızını azalt"
                  className="min-h-[38px] px-2 text-slate-300 hover:bg-white/5 hover:text-white transition-colors"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-xs font-mono tabular-nums text-slate-200 whitespace-nowrap" data-testid="scroll-speed-value">
                  {effectiveSpeed.toFixed(1)}x
                </span>
                <button
                  type="button"
                  onClick={() => handleAdjustSpeed(0.2)}
                  aria-label="Akış hızını artır"
                  className="min-h-[38px] px-2 text-slate-300 hover:bg-white/5 hover:text-white transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Visual Metronome & Tap Tempo (desktop/tablet inline) */}
              <div className="hidden md:flex items-center gap-1.5 bg-[#161922] border border-white/10 rounded-lg px-2.5 min-h-[38px] shrink-0">
                <button
                  type="button"
                  onClick={() => setMetronomeOn((v) => !v)}
                  aria-pressed={metronomeOn}
                  className={`text-xs font-medium whitespace-nowrap transition-colors ${
                    metronomeOn ? 'text-amber-400' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Metronom
                </button>
                <div className="flex items-center gap-1 ml-0.5" aria-hidden="true">
                  {[0, 1, 2, 3].map((b) => (
                    <span
                      key={b}
                      className={`w-1.5 h-1.5 rounded-xs transition-transform duration-75 ${
                        metronomeOn && beatIndex === b
                          ? b === 0
                            ? 'bg-amber-400 scale-125'
                            : 'bg-emerald-400 scale-110'
                          : 'bg-white/15'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleTapTempo}
                  className="ml-1 pl-1.5 border-l border-white/10 text-[11px] font-mono text-slate-300 hover:text-amber-300 whitespace-nowrap"
                  title="Ritime dokunarak BPM ölç"
                >
                  Tap
                </button>
              </div>
            </div>

            {/* Mobile secondary settings toggle (keeps mobile toolbar strictly 1 compact row) */}
            <button
              type="button"
              onClick={() => setMobileControlsOpen((v) => !v)}
              aria-expanded={mobileControlsOpen}
              className={`md:hidden inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                mobileControlsOpen || transpose !== 0 || metronomeOn
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-[#161922] border-white/10 text-slate-300'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Ayarlar{transpose !== 0 ? ` (${transpose > 0 ? `+${transpose}` : transpose})` : ''}</span>
            </button>

            {/* Right: Personal Musician Controls (Desktop inline, Mobile expandable) */}
            <div className={`${mobileControlsOpen ? 'flex w-full pt-1.5 border-t border-white/6' : 'hidden'} md:flex items-center gap-1.5 sm:gap-2 flex-wrap md:flex-nowrap shrink-0`}>
              {/* Mobile-only Metronome */}
              <div className="flex md:hidden items-center gap-1.5 bg-[#161922] border border-white/10 rounded-lg px-2.5 min-h-[36px]">
                <button
                  type="button"
                  onClick={() => setMetronomeOn((v) => !v)}
                  aria-pressed={metronomeOn}
                  className={`text-xs font-medium whitespace-nowrap ${
                    metronomeOn ? 'text-amber-400' : 'text-slate-400'
                  }`}
                >
                  Metronom
                </button>
                <div className="flex items-center gap-1" aria-hidden="true">
                  {[0, 1, 2, 3].map((b) => (
                    <span
                      key={b}
                      className={`w-1.5 h-1.5 rounded-xs ${
                        metronomeOn && beatIndex === b ? (b === 0 ? 'bg-amber-400' : 'bg-emerald-400') : 'bg-white/15'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleTapTempo}
                  className="ml-1 pl-1.5 border-l border-white/10 text-[11px] font-mono text-slate-300"
                >
                  Tap
                </button>
              </div>

              {/* Personal Transpose */}
              <div className="flex items-center bg-[#161922] border border-white/10 rounded-lg overflow-hidden shrink-0">
                <span className="pl-2 pr-1 text-[11px] text-slate-400 whitespace-nowrap">Ton</span>
                <button
                  type="button"
                  onClick={() => setTranspose((t) => Math.max(-6, t - 1))}
                  aria-label="Yarım ton düşür"
                  className="min-h-[36px] px-1.5 text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTranspose(0)}
                  title="Orijinal tona sıfırla"
                  className="px-1 text-xs font-mono tabular-nums text-amber-400 font-semibold min-w-[24px] text-center"
                >
                  {transpose > 0 ? `+${transpose}` : transpose}
                </button>
                <button
                  type="button"
                  onClick={() => setTranspose((t) => Math.min(6, t + 1))}
                  aria-label="Yarım ton yükselt"
                  className="min-h-[36px] px-1.5 text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* View Mode Segmented Control */}
              <div className="flex items-center p-0.5 bg-[#161922] border border-white/10 rounded-lg shrink-0" role="group" aria-label="Görünüm modu">
                {(
                  [
                    { id: 'chords_lyrics', label: 'Akor+Söz' },
                    { id: 'lyrics_only', label: 'Vokal' },
                    { id: 'structure', label: 'Yapı' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setViewMode(m.id)}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      viewMode === m.id ? 'bg-white/12 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Font Size Segmented Control */}
              <div className="flex items-center p-0.5 bg-[#161922] border border-white/10 rounded-lg shrink-0" role="group" aria-label="Yazı boyutu">
                {(['sm', 'md', 'lg', 'xl'] as FontScale[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setFontScale(sz)}
                    className={`px-1.5 py-1.5 text-xs font-mono uppercase rounded-md transition-colors ${
                      fontScale === sz ? 'bg-white/12 text-amber-300 font-semibold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>

              {/* Wake Lock Toggle */}
              <button
                type="button"
                onClick={handleToggleWakeLock}
                title="Sahnedeyken telefon/tablet ekranının kapanmasını engelle"
                aria-label="Ekranı açık tut"
                aria-pressed={wakeLockActive}
                className={`inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  wakeLockActive
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-[#161922] border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {wakeLockActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                <span className="hidden 2xl:inline">Ekran Açık</span>
              </button>
            </div>
          </div>
        </div>

        {/* Thin Scroll Progress Indicator */}
        <div className="h-0.5 bg-white/5 w-full">
          <div
            className="h-full bg-amber-500 transition-[width] duration-150"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>

        {wakeLockError && (
          <div className="px-4 lg:px-8 py-1.5 bg-amber-500/10 text-amber-200 text-xs border-b border-amber-500/20">
            {wakeLockError}
          </div>
        )}

        {/* SCROLLABLE CHORD + LYRIC TELEPROMPTER */}
        <div
          ref={scrollerRef}
          data-testid="teleprompter-canvas"
          onScroll={(e) => {
            const el = e.currentTarget;
            const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
            setScrollProgress(Math.min(100, Math.round((el.scrollTop / maxScroll) * 100)));
          }}
          className="flex-1 overflow-y-auto px-5 sm:px-8 lg:px-14 py-6 pb-32 bg-[#0A0B0E]"
        >
          {!currentSong ? (
            <div className="max-w-xl mx-auto py-16 text-center space-y-3">
              <Music2 className="w-10 h-10 text-slate-600 mx-auto" />
              <h2 className="text-lg font-display font-semibold text-white">Henüz Çalan Şarkı Yok</h2>
              <p className="text-sm text-slate-400">
                Repertuardan şarkı ekleyip bir setlist oluşturun, ardından sahneye çıkın.
              </p>
            </div>
          ) : viewMode === 'structure' ? (
            <div className="max-w-2xl space-y-4">
              <h2 className="text-xs font-semibold text-slate-400 tracking-wide">
                Şarkı Yapısı & Sahne Akışı (Davul / Bas Özeti)
              </h2>
              {parsedLines
                .filter((l) => l.type === 'section' || l.type === 'comment')
                .map((line, i) =>
                  line.type === 'section' ? (
                    <div key={i} className="pt-3 border-t border-white/8">
                      <p className="text-lg font-display font-bold text-amber-400">{line.text}</p>
                    </div>
                  ) : (
                    <p key={i} className="text-sm text-slate-300 pl-3">
                      {line.text}
                    </p>
                  ),
                )}
            </div>
          ) : (
            <div className="max-w-3xl space-y-2.5">
              {parsedLines.map((line, lineIdx) => {
                if (line.type === 'empty') {
                  return <div key={lineIdx} className="h-4" aria-hidden="true" />;
                }

                if (line.type === 'section') {
                  return (
                    <div key={lineIdx} className="pt-4 pb-1">
                      <h3 className={`font-display font-bold tracking-wider uppercase text-amber-400 ${fontClasses.section}`}>
                        {line.text}
                      </h3>
                    </div>
                  );
                }

                if (line.type === 'comment') {
                  return (
                    <p
                      key={lineIdx}
                      className="text-xs sm:text-sm font-medium text-sky-300/90 bg-sky-500/8 border border-sky-500/20 rounded-md px-3 py-1.5 inline-block"
                    >
                      {line.text}
                    </p>
                  );
                }

                // Lyrics only mode
                if (viewMode === 'lyrics_only') {
                  if (!line.text.trim()) return null;
                  return (
                    <p key={lineIdx} className={`text-slate-100 font-medium tracking-[0.01em] ${fontClasses.lyric}`}>
                      {line.text}
                    </p>
                  );
                }

                // Chord-only progression line (Intro / Solo / Outro bars)
                const isChordOnlyLine =
                  line.tokens.length > 0 &&
                  line.tokens.every((t) => Boolean(t.chord) && !t.lyric.trim());

                if (isChordOnlyLine) {
                  return (
                    <div key={lineIdx} className="flex flex-wrap items-center gap-x-5 gap-y-1.5 py-1">
                      {line.tokens.map((tok, tokIdx) => (
                        <span
                          key={tokIdx}
                          data-testid="chord-symbol"
                          className={`font-mono font-bold text-amber-400 tracking-wide ${fontClasses.chord} ${
                            tokIdx > 0 ? 'pl-5 border-l border-white/10' : ''
                          }`}
                        >
                          {tok.chord}
                        </span>
                      ))}
                    </div>
                  );
                }

                // Chords + Lyrics aligned
                const hasChords = line.tokens.some((t) => Boolean(t.chord));
                return (
                  <div key={lineIdx} className="flex flex-wrap items-end gap-y-2">
                    {line.tokens.map((tok, tokIdx) => (
                      <span key={tokIdx} className="inline-flex flex-col justify-end mr-0.5">
                        {hasChords && (
                          <span
                            data-testid="chord-symbol"
                            className={`font-mono font-bold text-amber-400 leading-tight min-h-[1.25em] pr-2 select-none ${fontClasses.chord}`}
                          >
                            {tok.chord ?? '\u00A0'}
                          </span>
                        )}
                        <span className={`text-slate-100 font-medium tracking-[0.01em] whitespace-pre-wrap ${fontClasses.lyric}`}>
                          {tok.lyric || (tok.chord ? '   ' : '')}
                        </span>
                      </span>
                    ))}
                  </div>
                );
              })}

              {/* End of song quick advance for Leader */}
              {isLeader && nextSong && (
                <div className="pt-12 mt-10 border-t border-white/10 flex items-center justify-between gap-4 flex-wrap">
                  <div>
                    <p className="text-xs text-slate-400">Sıradaki Şarkıya Geç</p>
                    <p className="text-lg font-display font-bold text-white">
                      {nextSong.title}{' '}
                      <span className="text-sm font-mono font-normal text-amber-400">
                        ({nextSong.key} · {nextSong.bpm} BPM)
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectSongLive(nextSong.id)}
                    className="inline-flex items-center gap-2 min-h-[48px] px-5 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded-lg transition-colors whitespace-nowrap"
                  >
                    Sıradakini Başlat
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Follower Sync Footer Strip (only for members, compact) */}
        {!isLeader && (
          <div className="hidden sm:flex items-center justify-between px-6 py-2 bg-[#12141A] border-t border-white/8 text-xs text-slate-400">
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
              Lider akışına bağlı: {followLeaderScroll ? 'Açık' : 'Serbest Kaydırma'}
            </span>
            <button
              type="button"
              onClick={() => setFollowLeaderScroll((v) => !v)}
              className="text-amber-400 hover:text-amber-300 font-medium"
            >
              {followLeaderScroll ? 'Serbest Moda Geç' : 'Lideri Takip Et'}
            </button>
          </div>
        )}
      </div>

      {/* DESKTOP RIGHT SIDEBAR: LEADER CONSOLE & SETLIST QUEUE */}
      <aside className="hidden lg:flex lg:w-[340px] xl:w-[370px] shrink-0 flex-col bg-[#12141A] border-l border-white/8 min-h-0">
        {queueSidebarContent}
      </aside>

      {/* MOBILE QUEUE & LEADER DRAWER */}
      {mobileQueueOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end bg-black/70 backdrop-blur-xs">
          <div className="bg-[#12141A] border-t border-white/10 rounded-t-2xl max-h-[82vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/8">
              <span className="text-sm font-display font-semibold text-white">Sahne Kontrol & Konser Sırası</span>
              <button
                type="button"
                onClick={() => setMobileQueueOpen(false)}
                aria-label="Paneli kapat"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{queueSidebarContent}</div>
          </div>
        </div>
      )}
    </div>
  );
}
