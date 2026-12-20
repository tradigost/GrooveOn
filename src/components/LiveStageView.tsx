import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Eye,
  FastForward,
  Keyboard,
  ListMusic,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Pencil,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Send,
  Share2,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { GrooveOnLogo } from './GrooveOnLogo';
import {
  type Band,
  type BandMember,
  type BandRole,
  type CueType,
  type FontScale,
  type LiveStageState,
  type Setlist,
  type Song,
  type SongScrollMode,
  type StageViewMode,
} from '../types';
import {
  getInstrumentLabel,
  getStageCues,
  getStageShortcutLegend,
  useI18n,
} from '../i18n';
import {
  calculateTapBpm,
  computeDurationScrollVelocityPxPerSec,
  computeScrollVelocityPxPerSec,
  computeTotalPauseSeconds,
  extractSongFlowMeta,
  formatDuration,
  formatScrollSpeed,
  parseChordPro,
  stepScrollSpeed,
  transposeChordProContent,
  transposeKey,
} from '../utils/musicTheory';
import { computeBeatIntervalMs, MetronomeAudioEngine } from '../utils/metronomeAudio';
import { resolveStageShortcut } from '../utils/stageShortcuts';
import { summarizeBandPresence } from '../utils/presence';
import { createWakeLockManager, triggerHaptic } from '../services/nativeBridge';
import { FormattedLyricText } from './FormattedLyricText';
import { StagePauseOverlay } from './StagePauseOverlay';

const ShareModal = lazy(() =>
  import('./ShareModal').then((m) => ({ default: m.ShareModal })),
);
const SongEditorModal = lazy(() =>
  import('./SongEditorModal').then((m) => ({ default: m.SongEditorModal })),
);

const SONG_TRANSPOSE_STORAGE_KEY = 'grooveon_song_transposes_v1';

function loadSavedTranspose(songId: string): number {
  if (!songId || typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(SONG_TRANSPOSE_STORAGE_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, number>;
    const val = Number(map?.[songId]);
    return Number.isFinite(val) ? Math.min(11, Math.max(-11, Math.round(val))) : 0;
  } catch {
    return 0;
  }
}

function saveSongTranspose(songId: string, semitones: number) {
  if (!songId || typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(SONG_TRANSPOSE_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    if (semitones === 0) {
      delete map[songId];
    } else {
      map[songId] = semitones;
    }
    window.localStorage.setItem(SONG_TRANSPOSE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage issues
  }
}

interface LiveStageViewProps {
  band: Band;
  activeSetlist: Setlist | undefined;
  songs: Song[];
  members: BandMember[];
  presenceNowMs: number;
  effectiveRole: BandRole;
  isCloudMode: boolean;
  demoRolePreview: BandRole;
  stageLocked?: boolean;
  onToggleStageLock?: (locked: boolean) => void;
  onToggleDemoRole: (role: BandRole) => void;
  onUpdateLiveState: (next: LiveStageState) => void;
  onSaveSong?: (song: Song, isNew: boolean) => void;
  onImportSongs?: (songs: Song[]) => void;
  onOpenSetlists: () => void;
}

const FONT_SCALE_CLASSES: Record<
  FontScale,
  { lyric: string; chordLyric: string; chord: string; section: string }
> = {
  sm: { lyric: 'text-base leading-8', chordLyric: 'text-base leading-snug', chord: 'text-xs', section: 'text-xs' },
  md: { lyric: 'text-lg leading-9', chordLyric: 'text-lg leading-snug', chord: 'text-sm', section: 'text-xs' },
  lg: { lyric: 'text-2xl leading-[2.6rem]', chordLyric: 'text-2xl leading-snug', chord: 'text-base', section: 'text-sm' },
  xl: { lyric: 'text-3xl leading-[3.2rem]', chordLyric: 'text-3xl leading-snug', chord: 'text-lg', section: 'text-base' },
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
  stageLocked = false,
  onToggleStageLock,
  onToggleDemoRole,
  onUpdateLiveState,
  onSaveSong,
  onImportSongs,
  onOpenSetlists,
}: LiveStageViewProps) {
  const { locale, t } = useI18n();
  const stageCues = useMemo(() => getStageCues(locale), [locale]);
  const shortcutLegend = useMemo(() => getStageShortcutLegend(locale), [locale]);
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

  const songFlowMeta = useMemo(
    () => extractSongFlowMeta(currentSong?.content || ''),
    [currentSong?.content],
  );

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
  const [transpose, setTranspose] = useState(() =>
    currentSong ? loadSavedTranspose(currentSong.id) : 0,
  );
  const [fontScale, setFontScale] = useState<FontScale>('md');
  const [viewMode, setViewMode] = useState<StageViewMode>('chords_lyrics');
  const [localScrolling, setLocalScrolling] = useState(false);
  const [scrollMode, setScrollMode] = useState<SongScrollMode>(() => songFlowMeta.scrollMode);
  const [localSpeed, setLocalSpeed] = useState(
    () =>
      songFlowMeta.scrollSpeed ??
      (songFlowMeta.scrollMode === 'duration' ? 1.0 : band.liveState.scrollSpeed || 1.0),
  );
  const [followLeaderScroll, setFollowLeaderScroll] = useState(true);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [metronomeSoundOn, setMetronomeSoundOn] = useState(false);
  const [countInBeat, setCountInBeat] = useState<number | null>(null);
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

  // Moving BPM-coordinated flow highlight & solo pause countdown
  const [flowHighlightOn, setFlowHighlightOn] = useState(true);
  const [activeLineIndex, setActiveLineIndex] = useState(0);
  const [activeLineProgress, setActiveLineProgress] = useState(0);
  const [pauseDurationOverrides, setPauseDurationOverrides] = useState<Record<string, number>>({});
  const [activePause, setActivePause] = useState<{
    lineIdx: number;
    label: string;
    totalSec: number;
    remainingMs: number;
  } | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [editingCurrentSong, setEditingCurrentSong] = useState(false);

  const presence = useMemo(
    () => summarizeBandPresence(members, presenceNowMs, locale),
    [members, presenceNowMs, locale],
  );

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Map<number, HTMLElement>>(new Map());
  const wakeLockManagerRef = useRef<ReturnType<typeof createWakeLockManager> | null>(null);
  if (!wakeLockManagerRef.current) {
    wakeLockManagerRef.current = createWakeLockManager();
  }
  const audioEngineRef = useRef<MetronomeAudioEngine | null>(null);
  if (!audioEngineRef.current) {
    audioEngineRef.current = new MetronomeAudioEngine();
  }
  const lastSongIdRef = useRef<string>(currentSong?.id || '');
  const lastFlowMetaRef = useRef<{ mode: SongScrollMode; speed: number | null }>({
    mode: songFlowMeta.scrollMode,
    speed: songFlowMeta.scrollSpeed,
  });
  const currentSongRef = useRef<Song | undefined>(currentSong);
  currentSongRef.current = currentSong;
  const pauseDurationOverridesRef = useRef(pauseDurationOverrides);
  pauseDurationOverridesRef.current = pauseDurationOverrides;
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const triggeredPauseLinesRef = useRef<Set<number>>(new Set());
  const lastFlashDigitRef = useRef<number | null>(null);
  const activeLineIndexRef = useRef<number>(activeLineIndex);
  activeLineIndexRef.current = activeLineIndex;
  const activeLineProgressRef = useRef<number>(activeLineProgress);
  activeLineProgressRef.current = activeLineProgress;
  const activePauseRef = useRef(activePause);
  activePauseRef.current = activePause;
  const metronomeSoundRef = useRef(metronomeSoundOn);
  metronomeSoundRef.current = metronomeSoundOn;

  const effectiveBpm = overrideBpm ?? currentSong?.bpm ?? 110;
  const isScrollingActive = followLeaderScroll && !isLeader
    ? band.liveState.isScrolling || localScrolling
    : isLeader
      ? band.liveState.isScrolling
      : localScrolling;

  const effectiveSpeed = isLeader
    ? localSpeed
    : followLeaderScroll
      ? band.liveState.scrollSpeed || localSpeed
      : localSpeed;

  const parsedLines = useMemo(
    () => parseChordPro(currentSong?.content || '', transpose, locale),
    [currentSong?.content, transpose, locale],
  );
  const parsedLinesRef = useRef(parsedLines);
  parsedLinesRef.current = parsedLines;

  const firstHighlightableLineIdx = useMemo(() => {
    const idx = parsedLines.findIndex(
      (l) => l.type === 'lyric' || l.type === 'pause' || l.type === 'section',
    );
    return idx >= 0 ? idx : 0;
  }, [parsedLines]);

  function getPauseDurationSec(songId: string, lineIdx: number, baseSec: number): number {
    return pauseDurationOverrides[`${songId}:${lineIdx}`] ?? baseSec;
  }

  function startPauseHold(lineIdx: number, label: string, durationSec: number) {
    triggeredPauseLinesRef.current.add(lineIdx);
    lastFlashDigitRef.current = null;
    audioEngineRef.current?.unlock();
    void triggerHaptic('medium');
    setActivePause({
      lineIdx,
      label,
      totalSec: durationSec,
      remainingMs: durationSec * 1000,
    });
  }

  const syncFlowAndTriggerPauseRef = useRef<(el: HTMLDivElement, allowTrigger: boolean) => void>(
    () => {},
  );
  syncFlowAndTriggerPauseRef.current = (el, allowTrigger) => {
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    setScrollProgress(Math.min(100, Math.round((el.scrollTop / maxScroll) * 100)));

    const lines = parsedLinesRef.current;
    if (lines.length === 0) return;

    let bestIdx = firstHighlightableLineIdx;
    let bestProg = 0;

    if (el.scrollTop >= 4) {
      const containerTop = el.getBoundingClientRect().top;
      const focusY = el.scrollTop + el.clientHeight * 0.28;
      for (const [idx, node] of lineRefs.current.entries()) {
        const line = lines[idx];
        if (!line || line.type === 'empty') continue;
        const nodeTop = node.getBoundingClientRect().top - containerTop + el.scrollTop;
        if (nodeTop <= focusY + 12) {
          if (idx >= bestIdx) {
            bestIdx = idx;
            const rawProg = (focusY - nodeTop) / Math.max(28, node.offsetHeight);
            bestProg = Math.min(1, Math.max(0, rawProg));
          }
        }
      }
    }

    if (bestIdx !== activeLineIndexRef.current) {
      setActiveLineIndex(bestIdx);
    }
    if (Math.abs(bestProg - activeLineProgressRef.current) >= 0.04 || bestProg === 0) {
      setActiveLineProgress(bestProg);
    }

    if (allowTrigger && !activePauseRef.current && currentSong) {
      const activeLine = lines[bestIdx];
      if (activeLine?.type === 'pause' && !triggeredPauseLinesRef.current.has(bestIdx)) {
        const dur = getPauseDurationSec(
          currentSong.id,
          bestIdx,
          activeLine.pauseDurationSec ?? 12,
        );
        startPauseHold(bestIdx, activeLine.pauseLabel || t('stage.soloPauseDefault'), dur);
      }
    }
  };

  // Reset scroll position, count-in, pause holds & load saved transpose/flow meta on active song change
  useEffect(() => {
    if (!currentSong) return;
    if (currentSong.id !== lastSongIdRef.current) {
      lastSongIdRef.current = currentSong.id;
      lastFlowMetaRef.current = {
        mode: songFlowMeta.scrollMode,
        speed: songFlowMeta.scrollSpeed,
      };
      setOverrideBpm(null);
      setCountInBeat(null);
      setActivePause(null);
      lastFlashDigitRef.current = null;
      triggeredPauseLinesRef.current.clear();
      setTranspose(loadSavedTranspose(currentSong.id));
      setScrollMode(songFlowMeta.scrollMode);
      setLocalSpeed(
        songFlowMeta.scrollSpeed ??
          (songFlowMeta.scrollMode === 'duration' ? 1.0 : band.liveState.scrollSpeed || 1.0),
      );
      setScrollProgress(0);
      setActiveLineIndex(firstHighlightableLineIdx);
      setActiveLineProgress(0);
      if (scrollerRef.current) {
        scrollerRef.current.scrollTop = 0;
      }
      return;
    }

    if (
      lastFlowMetaRef.current.mode !== songFlowMeta.scrollMode ||
      lastFlowMetaRef.current.speed !== songFlowMeta.scrollSpeed
    ) {
      lastFlowMetaRef.current = {
        mode: songFlowMeta.scrollMode,
        speed: songFlowMeta.scrollSpeed,
      };
      setScrollMode(songFlowMeta.scrollMode);
      if (songFlowMeta.scrollSpeed !== null) {
        setLocalSpeed(songFlowMeta.scrollSpeed);
      } else if (songFlowMeta.scrollMode === 'duration') {
        setLocalSpeed(1.0);
      }
    }
  }, [
    currentSong?.id,
    firstHighlightableLineIdx,
    songFlowMeta.scrollMode,
    songFlowMeta.scrollSpeed,
    band.liveState.scrollSpeed,
  ]);

  // Ensure initial active highlight line stays valid on line mode switches
  useEffect(() => {
    if (activeLineIndex < firstHighlightableLineIdx) {
      setActiveLineIndex(firstHighlightableLineIdx);
    }
  }, [firstHighlightableLineIdx, activeLineIndex]);

  // Sync local speed slider when follower tracks leader speed
  useEffect(() => {
    if (!isLeader && followLeaderScroll && band.liveState.scrollSpeed) {
      setLocalSpeed(band.liveState.scrollSpeed);
    }
  }, [band.liveState.scrollSpeed, followLeaderScroll, isLeader]);

  // Auto-scroll loop via requestAnimationFrame (supports BPM fixed rate or song total duration auto-fit)
  useEffect(() => {
    if (!isScrollingActive || activePause !== null) return;
    let rafId = 0;
    let lastTime = performance.now();
    let carry = 0;

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const el = scrollerRef.current;
      if (el) {
        const song = currentSongRef.current;
        const pxPerSec =
          scrollMode === 'duration' && song
            ? computeDurationScrollVelocityPxPerSec({
                scrollablePx: Math.max(0, el.scrollHeight - el.clientHeight),
                durationSec: song.durationSec,
                totalPauseSec: computeTotalPauseSeconds(
                  parsedLinesRef.current,
                  pauseDurationOverridesRef.current,
                  song.id,
                ),
                speedMultiplier: effectiveSpeed,
              })
            : computeScrollVelocityPxPerSec(effectiveBpm, effectiveSpeed);

        carry += pxPerSec * dt;
        const wholePx = Math.floor(carry);
        if (wholePx >= 1) {
          carry -= wholePx;
          el.scrollTop += wholePx;
          syncFlowAndTriggerPauseRef.current(el, true);
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isScrollingActive, activePause !== null, effectiveBpm, effectiveSpeed, scrollMode, currentSong?.durationSec, currentSong?.id]);

  // Live 60fps solo/pause countdown loop + 3-2-1 flash haptic & audio cues
  useEffect(() => {
    if (!activePauseRef.current) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(120, now - lastTime);
      lastTime = now;
      let finished = false;
      let nextFlashDigit: number | null = null;

      setActivePause((curr) => {
        if (!curr) return null;
        const nextMs = Math.max(0, curr.remainingMs - dtMs);
        if (nextMs <= 0) {
          finished = true;
          return null;
        }
        const secLeft = nextMs / 1000;
        if (secLeft <= 3) {
          nextFlashDigit = Math.ceil(secLeft);
        }
        return { ...curr, remainingMs: nextMs };
      });

      if (nextFlashDigit !== null && nextFlashDigit !== lastFlashDigitRef.current) {
        lastFlashDigitRef.current = nextFlashDigit;
        void triggerHaptic('medium');
        if (metronomeSoundRef.current) {
          audioEngineRef.current?.playClick(3 - nextFlashDigit, true);
        }
      }

      if (finished) {
        lastFlashDigitRef.current = null;
        void triggerHaptic('success');
        if (scrollerRef.current) {
          scrollerRef.current.scrollTop += 6;
        }
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [Boolean(activePause)]);

  // Visual + optional Web Audio metronome synced to BPM
  useEffect(() => {
    if (!metronomeOn) {
      setBeatIndex(0);
      return;
    }
    const intervalMs = computeBeatIntervalMs(effectiveBpm);
    if (metronomeSoundOn) {
      audioEngineRef.current?.playClick(0, false);
    }
    let step = 0;
    const timer = window.setInterval(() => {
      step = (step + 1) % 4;
      setBeatIndex(step);
      if (metronomeSoundOn) {
        audioEngineRef.current?.playClick(step, false);
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [metronomeOn, metronomeSoundOn, effectiveBpm]);

  // 4-Beat Count-In before starting auto-scroll
  const countInFinishRef = useRef<() => void>(() => {});
  countInFinishRef.current = () => {
    if (isLeader) {
      if (!band.liveState.isScrolling) {
        ensureWakeLockWhenScrolling(true);
        onUpdateLiveState({
          ...band.liveState,
          isScrolling: true,
          scrollSpeed: localSpeed,
        });
      }
    } else {
      ensureWakeLockWhenScrolling(true);
      setLocalScrolling(true);
    }
  };

  useEffect(() => {
    if (countInBeat === null) return;
    const intervalMs = computeBeatIntervalMs(effectiveBpm);
    audioEngineRef.current?.playClick(countInBeat - 1, true);
    void triggerHaptic(countInBeat === 1 ? 'medium' : 'light');

    const timer = window.setTimeout(() => {
      if (countInBeat < 4) {
        setCountInBeat(countInBeat + 1);
      } else {
        setCountInBeat(null);
        countInFinishRef.current();
      }
    }, intervalMs);
    return () => window.clearTimeout(timer);
  }, [countInBeat, effectiveBpm]);

  // Bluetooth Pedal & Keyboard Shortcuts (uses ref so listener never churns)
  const shortcutHandlersRef = useRef<(action: NonNullable<ReturnType<typeof resolveStageShortcut>>) => void>(() => {});
  shortcutHandlersRef.current = (action) => {
    switch (action) {
      case 'toggle_scroll':
        if (activePauseRef.current) {
          setActivePause(null);
          lastFlashDigitRef.current = null;
          void triggerHaptic('light');
        } else {
          handleToggleScroll();
        }
        break;
      case 'next_song':
        handleStepSong(1);
        break;
      case 'prev_song':
        handleStepSong(-1);
        break;
      case 'page_down':
        if (scrollerRef.current) {
          scrollerRef.current.scrollBy({
            top: Math.max(120, Math.round(scrollerRef.current.clientHeight * 0.65)),
            behavior: 'smooth',
          });
        }
        break;
      case 'page_up':
        if (scrollerRef.current) {
          scrollerRef.current.scrollBy({
            top: -Math.max(120, Math.round(scrollerRef.current.clientHeight * 0.65)),
            behavior: 'smooth',
          });
        }
        break;
      case 'reset_scroll':
        handleResetScroll();
        break;
      case 'speed_up':
        handleAdjustSpeed(1);
        break;
      case 'speed_down':
        handleAdjustSpeed(-1);
        break;
      case 'toggle_stage_lock':
        if (onToggleStageLock) {
          void triggerHaptic('medium');
          onToggleStageLock(!stageLocked);
        }
        break;
      case 'escape':
        if (activePauseRef.current) {
          setActivePause(null);
          lastFlashDigitRef.current = null;
        } else if (countInBeat !== null) {
          setCountInBeat(null);
        } else if (mobileQueueOpen) {
          setMobileQueueOpen(false);
        } else if (stageLocked && onToggleStageLock) {
          onToggleStageLock(false);
        }
        break;
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const action = resolveStageShortcut({
        code: e.code,
        key: e.key,
        repeat: e.repeat,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        targetTagName: target?.tagName,
        targetIsContentEditable: target?.isContentEditable,
      });
      if (!action) return;
      e.preventDefault();
      shortcutHandlersRef.current(action);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Clean up Wake Lock and Web Audio context on unmount
  useEffect(() => {
    return () => {
      if (wakeLockManagerRef.current) {
        void wakeLockManagerRef.current.release();
      }
      if (audioEngineRef.current) {
        audioEngineRef.current.dispose();
      }
    };
  }, []);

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
    void triggerHaptic('medium');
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
    void triggerHaptic('light');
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

  function ensureWakeLockWhenScrolling(starting: boolean) {
    if (!starting || !wakeLockManagerRef.current || wakeLockManagerRef.current.isActive()) {
      return;
    }
    void wakeLockManagerRef.current.acquire().then((res) => {
      setWakeLockActive(res.active);
      if (res.warning) setWakeLockError(res.warning);
    });
  }

  function handleToggleScroll() {
    void triggerHaptic('medium');
    if (isLeader) {
      const nextScrolling = !band.liveState.isScrolling;
      ensureWakeLockWhenScrolling(nextScrolling);
      onUpdateLiveState({
        ...band.liveState,
        isScrolling: nextScrolling,
        scrollSpeed: localSpeed,
      });
    } else {
      setLocalScrolling((prev) => {
        const nextScrolling = !prev;
        ensureWakeLockWhenScrolling(nextScrolling);
        return nextScrolling;
      });
    }
  }

  function handleAdjustSpeed(direction: -1 | 1) {
    void triggerHaptic('light');
    const nextSpeed = stepScrollSpeed(effectiveSpeed, direction);
    setLocalSpeed(nextSpeed);
    if (!isLeader && followLeaderScroll) {
      setFollowLeaderScroll(false);
    }
    if (isLeader) {
      onUpdateLiveState({
        ...band.liveState,
        scrollSpeed: nextSpeed,
      });
    }
  }

  function handleToggleDurationSync() {
    void triggerHaptic('light');
    const nextMode: SongScrollMode = scrollMode === 'duration' ? 'manual' : 'duration';
    setScrollMode(nextMode);
    if (nextMode === 'duration' && effectiveSpeed !== 1.0) {
      setLocalSpeed(1.0);
      if (!isLeader && followLeaderScroll) {
        setFollowLeaderScroll(false);
      }
      if (isLeader) {
        onUpdateLiveState({
          ...band.liveState,
          scrollSpeed: 1.0,
        });
      }
    }
  }

  function handleResetScroll() {
    void triggerHaptic('light');
    triggeredPauseLinesRef.current.clear();
    lastFlashDigitRef.current = null;
    setActivePause(null);
    setActiveLineIndex(firstHighlightableLineIdx);
    setActiveLineProgress(0);
    if (scrollerRef.current) {
      scrollerRef.current.scrollTop = 0;
      setScrollProgress(0);
    }
  }

  function handleSetTranspose(nextValue: number) {
    void triggerHaptic('light');
    const clamped = Math.min(11, Math.max(-11, Math.round(nextValue)));
    setTranspose(clamped);
    if (currentSong) {
      saveSongTranspose(currentSong.id, clamped);
    }
  }

  function handleSaveTransposedKey() {
    if (!isLeader || !onSaveSong || !currentSong || transpose === 0) return;
    void triggerHaptic('medium');
    onSaveSong(
      {
        ...currentSong,
        key: transposeKey(currentSong.key, transpose),
        content: transposeChordProContent(currentSong.content, transpose),
      },
      false,
    );
    setTranspose(0);
    saveSongTranspose(currentSong.id, 0);
  }

  function handleAdjustPauseDuration(lineIdx: number, baseSec: number, delta: number) {
    if (!currentSong) return;
    void triggerHaptic('light');
    const currentDur = getPauseDurationSec(currentSong.id, lineIdx, baseSec);
    const nextDur = Math.min(300, Math.max(1, currentDur + delta));
    setPauseDurationOverrides((prev) => ({
      ...prev,
      [`${currentSong.id}:${lineIdx}`]: nextDur,
    }));
  }

  function handleSendCue(label: string, type: CueType) {
    if (!isLeader) return;
    const trimmed = label.trim().slice(0, 80);
    if (!trimmed) return;
    void triggerHaptic('warning');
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
    void triggerHaptic('light');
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
    void triggerHaptic('light');
    const now = Date.now();
    const nextTaps = [...tapTimestamps.filter((t) => now - t < 2500), now];
    setTapTimestamps(nextTaps);
    const computed = calculateTapBpm(nextTaps);
    if (computed) {
      setOverrideBpm(computed);
    }
  }

  function handleToggleMetronomeSound() {
    void triggerHaptic('light');
    audioEngineRef.current?.unlock();
    setMetronomeSoundOn((prev) => {
      const next = !prev;
      if (next && !metronomeOn) {
        setMetronomeOn(true);
      }
      return next;
    });
  }

  function handleStartCountIn() {
    void triggerHaptic('medium');
    audioEngineRef.current?.unlock();
    if (countInBeat !== null) {
      setCountInBeat(null);
      return;
    }
    setCountInBeat(1);
  }

  async function handleToggleWakeLock() {
    void triggerHaptic('light');
    setWakeLockError('');
    const manager = wakeLockManagerRef.current;
    if (!manager) return;

    if (wakeLockActive) {
      await manager.release();
      setWakeLockActive(false);
      return;
    }

    const res = await manager.acquire();
    setWakeLockActive(res.active);
    setWakeLockError(res.warning);
  }

  function handleTeleprompterTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  }

  function handleTeleprompterTouchEnd(e: React.TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || !isLeader || e.changedTouches.length === 0) return;

    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;

    if (Math.abs(dx) > 72 && Math.abs(dy) < 40) {
      handleStepSong(dx < 0 ? 1 : -1);
    }
  }

  const fontClasses = FONT_SCALE_CLASSES[fontScale];

  const queueSidebarContent = (
    <div className="flex flex-col h-full">
      {/* Role & Band Context */}
      <div className="p-4 border-b border-white/8 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs text-[#B3B3B3] truncate">{band.name}</p>
            <h2 className="text-sm font-semibold text-white truncate">
              {activeSetlist ? activeSetlist.name : t('stage.noActiveSetlist')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              void triggerHaptic('light');
              setPresenceExpanded((v) => !v);
            }}
            aria-expanded={presenceExpanded}
            data-testid="stage-presence-toggle"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-[#1ED760] hover:text-white tabular-nums shrink-0 transition-colors"
            title={t('stage.viewOnlineMembersTitle')}
          >
            <span className="w-2 h-2 rounded-full bg-[#1ED760]" aria-hidden="true" />
            <span>
              {t('stage.onlineCount', {
                online: presence.onlineCount,
                total: presence.totalCount,
              })}
            </span>
          </button>
        </div>

        {/* Live Online Band Presence Strip */}
        <div data-testid="stage-presence-strip" className="bg-[#121212] border border-white/8 rounded-xl px-3 py-2 space-y-1.5">
          {!presenceExpanded ? (
            <div className="flex items-center flex-wrap gap-x-3 gap-y-1">
              {presence.members.map((m) => (
                <span
                  key={m.uid}
                  title={`${m.displayName} (${getInstrumentLabel(m.instrument, locale)}) — ${m.statusLabel}`}
                  className={`inline-flex items-center gap-1.5 text-xs ${
                    m.online ? 'text-white' : 'text-[#6A6A6A]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      m.online ? 'bg-[#1ED760]' : 'bg-[#6A6A6A]'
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
                        m.online ? 'bg-[#1ED760]' : 'bg-[#6A6A6A]'
                      }`}
                      aria-hidden="true"
                    />
                    <span className={`truncate ${m.online ? 'text-white font-medium' : 'text-[#B3B3B3]'}`}>
                      {m.displayName}
                    </span>
                    <span className="text-[#6A6A6A] truncate">
                      · {getInstrumentLabel(m.instrument, locale)}
                    </span>
                  </div>
                  <span className={`font-mono text-[11px] shrink-0 ${m.online ? 'text-[#1ED760]' : 'text-[#6A6A6A]'}`}>
                    {m.statusLabel}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Role indicator or Demo Role Switcher */}
        {!isCloudMode ? (
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#121212] rounded-full border border-white/8" role="group" aria-label={t('stage.rolePreviewAria')}>
            <button
              type="button"
              onClick={() => {
                void triggerHaptic('light');
                onToggleDemoRole('leader');
              }}
              className={`min-h-[36px] px-2.5 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                demoRolePreview === 'leader'
                  ? 'bg-white text-black'
                  : 'text-[#B3B3B3] hover:text-white'
              }`}
            >
              {t('stage.roleLeader')}
            </button>
            <button
              type="button"
              onClick={() => {
                void triggerHaptic('light');
                onToggleDemoRole('member');
              }}
              className={`min-h-[36px] px-2.5 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                demoRolePreview === 'member'
                  ? 'bg-[#1DB954] text-black'
                  : 'text-[#B3B3B3] hover:text-white'
              }`}
            >
              {t('stage.roleMember')}
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between text-xs text-white bg-[#121212] px-3 py-2 rounded-xl border border-white/8">
            <span className="flex items-center gap-1.5">
              {isLeader ? <Shield className="w-3.5 h-3.5 text-[#FFA42B]" /> : <Eye className="w-3.5 h-3.5 text-[#1ED760]" />}
              {isLeader ? t('stage.leaderControlActive') : t('stage.liveBandFollow')}
            </span>
            <span className="font-mono text-[#1ED760]">{t('stage.liveBadge')}</span>
          </div>
        )}

        {/* Leader Prev / Next Giant Stage Buttons */}
        {isLeader ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleStepSong(-1)}
              className="flex items-center justify-center gap-1.5 min-h-[48px] px-3 py-2.5 bg-[#242424] hover:bg-[#282828] text-white text-sm font-semibold rounded-full border border-white/10 transition-colors whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4" />
              {t('stage.prevShort')}
            </button>
            <button
              type="button"
              onClick={() => handleStepSong(1)}
              className="flex items-center justify-center gap-1.5 min-h-[48px] px-3 py-2.5 bg-[#1DB954] hover:bg-[#1ED760] active:bg-[#169C46] active:scale-[0.97] text-black text-sm font-bold rounded-full transition-all whitespace-nowrap"
            >
              {t('stage.nextSong')}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <p className="text-xs text-[#B3B3B3] leading-relaxed">
            {t('stage.memberSyncHintPrefix')}{' '}
            <strong className="text-white">{band.leaderName}</strong>{' '}
            {t('stage.memberSyncHintSuffix')}
          </p>
        )}
      </div>

      {/* Leader Live Stage Cues */}
      {isLeader && (
        <div className="p-4 border-b border-white/8 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#B3B3B3] tracking-wide">
              {t('stage.sendCueTitle')}
            </h3>
            {showActiveCue && (
              <button
                type="button"
                onClick={handleClearCue}
                className="text-xs text-[#B3B3B3] hover:text-white underline"
              >
                {t('stage.clearCue')}
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {stageCues.map((cue) => (
              <button
                key={cue.label}
                type="button"
                onClick={() => handleSendCue(cue.label, cue.type)}
                className={`min-h-[38px] px-2.5 py-2 text-left text-xs font-semibold rounded-xl border transition-colors ${
                  cue.type === 'urgent'
                    ? 'bg-[#F15E6C]/12 border-[#F15E6C]/35 text-[#F15E6C] hover:bg-[#F15E6C]/20'
                    : cue.type === 'warning'
                      ? 'bg-[#FFA42B]/12 border-[#FFA42B]/35 text-[#FFA42B] hover:bg-[#FFA42B]/20'
                      : 'bg-[#539DF5]/12 border-[#539DF5]/35 text-[#539DF5] hover:bg-[#539DF5]/20'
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
              placeholder={t('stage.customCuePlaceholder')}
              aria-label={t('stage.customCueAria')}
              className="flex-1 min-w-0 min-h-[40px] bg-[#121212] border border-white/10 rounded-full px-3.5 py-2 text-xs text-white placeholder:text-[#6A6A6A] focus:outline-none focus:border-[#1DB954]"
            />
            <button
              type="submit"
              aria-label={t('stage.sendCustomCueAria')}
              className="min-h-[40px] min-w-[40px] px-3 py-2 bg-[#242424] hover:bg-[#1DB954] hover:text-black text-white rounded-full border border-white/10 transition-colors shrink-0 flex items-center justify-center"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Setlist Queue */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        <div className="flex items-center justify-between px-1 pb-2">
          <h3 className="text-xs font-semibold text-[#B3B3B3]">{t('stage.concertQueue')}</h3>
          <button
            type="button"
            onClick={onOpenSetlists}
            className="text-xs font-semibold text-[#1ED760] hover:underline transition-colors"
          >
            {t('stage.editSetlist')}
          </button>
        </div>

        {setlistItems.length === 0 ? (
          <div className="p-4 text-center text-xs text-[#6A6A6A] space-y-2">
            <p>{t('stage.emptySetlist')}</p>
            <button
              type="button"
              onClick={onOpenSetlists}
              className="text-[#1ED760] font-semibold hover:underline"
            >
              {t('stage.createSetlist')}
            </button>
          </div>
        ) : (
          setlistItems.map((item, idx) => {
            if (item.type === 'break') {
              return (
                <div
                  key={item.id}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#121212] border border-dashed border-white/10 text-[#B3B3B3]"
                >
                  <Coffee className="w-3.5 h-3.5 text-[#FFA42B] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-white truncate">{item.label}</p>
                    <p className="text-[11px] font-mono text-[#6A6A6A] tabular-nums">
                      {formatDuration(item.durationSec, locale)}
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
                className={`group flex items-center gap-2 px-3 py-2.5 min-h-[56px] rounded-xl transition-colors ${
                  isCurrent
                    ? 'bg-[#282828] text-white'
                    : isNext
                      ? 'bg-[#1F1F1F] border border-[#1DB954]/25 text-white'
                      : 'bg-transparent hover:bg-[#242424]/70 text-[#B3B3B3]'
                }`}
              >
                <button
                  type="button"
                  disabled={!isLeader}
                  onClick={() => handleSelectSongLive(song.id)}
                  className="flex-1 min-w-0 text-left disabled:cursor-default"
                >
                  <div className="flex items-center gap-2">
                    {isCurrent ? (
                      <span className="inline-flex items-end gap-[2px] h-3.5 w-5 justify-center shrink-0" aria-hidden="true">
                        <span className={`w-[3px] h-full rounded-full bg-[#1ED760] eq-bar ${isScrollingActive ? '' : 'eq-bar-paused'}`} />
                        <span className={`w-[3px] h-full rounded-full bg-[#1ED760] eq-bar eq-bar-2 ${isScrollingActive ? '' : 'eq-bar-paused'}`} />
                        <span className={`w-[3px] h-full rounded-full bg-[#1ED760] eq-bar eq-bar-3 ${isScrollingActive ? '' : 'eq-bar-paused'}`} />
                      </span>
                    ) : (
                      <span className="text-xs font-mono text-[#6A6A6A] tabular-nums w-5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    )}
                    <span className={`text-sm truncate ${isCurrent ? 'font-bold text-[#1ED760]' : 'font-medium text-white'}`}>
                      {song.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 pl-7 mt-0.5 text-xs text-[#B3B3B3] font-mono tabular-nums">
                    <span>{song.key}</span>
                    <span aria-hidden="true">·</span>
                    <span>{song.bpm} BPM</span>
                    {isCurrent && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#1ED760] font-sans font-semibold">{t('stage.nowPlayingBadge')}</span>
                      </>
                    )}
                    {isNext && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#FFA42B] font-sans font-medium">{t('stage.upNextBadge')}</span>
                      </>
                    )}
                  </div>
                </button>

                {isLeader && !isCurrent && (
                  <button
                    type="button"
                    onClick={() => handleCueNextSong(song.id)}
                    title={t('stage.markUpNextTitle')}
                    aria-label={t('stage.markUpNextAria', { title: song.title })}
                    className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-xs transition-colors shrink-0 ${
                      isNext
                        ? 'text-black bg-[#1DB954]'
                        : 'text-[#6A6A6A] hover:text-white hover:bg-[#282828]'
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
              stageLocked ? 'pt-safe' : ''
            } ${
              band.liveState.cueType === 'urgent'
                ? 'bg-[#F15E6C] text-black border-black/15'
                : band.liveState.cueType === 'warning'
                  ? 'bg-[#FFA42B] text-black border-black/15'
                  : 'bg-[#539DF5] text-black border-black/15'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Radio className="w-5 h-5 shrink-0" />
              <div className="min-w-0">
                <span className="text-xs font-bold opacity-80 block">
                  {t('stage.liveCueFrom', { leader: band.leaderName })}
                </span>
                <span className="text-base lg:text-lg font-display font-bold tracking-wide truncate block">
                  {band.liveState.activeCue}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearCue}
              aria-label={t('stage.clearCueAria')}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-black/15 hover:bg-black/25 transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* NOW PLAYING + UP NEXT HEADER (Hidden in Stage Focus Lock) */}
        {!stageLocked && (
          <div className="px-4 lg:px-8 py-3.5 sm:py-4 landscape-stage-header bg-[#181818] border-b border-white/8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1
                    data-testid="current-song-title"
                    className="text-xl sm:text-2xl lg:text-3xl landscape-stage-title font-display font-bold text-white tracking-tight truncate"
                  >
                    {currentSong ? currentSong.title : t('stage.songNotSelected')}
                  </h1>
                </div>

                {currentSong && (
                  <div className="flex items-center flex-wrap gap-x-2 gap-y-1 mt-1 text-xs sm:text-sm text-[#B3B3B3]">
                    <span className="text-white font-medium">{currentSong.artist}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-[#1ED760] font-bold" data-testid="current-song-key">
                      {t('stage.keyWithColon', { key: displayedKey })}
                      {transpose !== 0 && ` (${transpose > 0 ? `+${transpose}` : transpose})`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-white">{effectiveBpm} BPM</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDuration(currentSong.durationSec, locale)}</span>
                    {scrollMode === 'duration' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          data-testid="duration-sync-badge"
                          className="inline-flex items-center gap-1 font-mono text-[#1ED760] font-semibold"
                        >
                          <Clock className="w-3 h-3" />
                          {t('stage.durationSyncBadge')}
                        </span>
                      </>
                    )}
                    {currentSong.capo > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#FFA42B]">
                          {t('common.capo')} {currentSong.capo}
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* UP NEXT COMPACT STRIP */}
              <div className="flex items-center gap-2.5 shrink-0 min-w-0">
                {nextSong ? (
                  <div
                    data-testid="up-next-box"
                    className="flex-1 sm:flex-none bg-[#121212] border border-white/10 rounded-xl px-3.5 py-2 min-w-0 sm:min-w-[200px] sm:max-w-[280px]"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#1ED760] font-semibold">
                      <span>{t('stage.upNextLabel')}</span>
                      <span className="font-mono text-[#B3B3B3] tabular-nums shrink-0">
                        {nextSong.key} · {nextSong.bpm} BPM
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-white truncate mt-0.5">{nextSong.title}</p>
                  </div>
                ) : (
                  <div className="flex-1 sm:flex-none bg-[#121212] border border-white/8 rounded-xl px-3.5 py-2 text-xs text-[#B3B3B3]">
                    {t('stage.lastSongInSetlist')}
                  </div>
                )}

                {/* Quick Edit Current Song */}
                {isLeader && onSaveSong && currentSong && (
                  <button
                    type="button"
                    onClick={() => {
                      void triggerHaptic('light');
                      setEditingCurrentSong(true);
                    }}
                    data-testid="stage-edit-song-btn"
                    aria-label={t('stage.editActiveSongAria')}
                    title={t('stage.editActiveSongTitle')}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#242424] hover:bg-[#282828] border border-white/10 rounded-full text-[#B3B3B3] hover:text-white transition-colors shrink-0"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}

                {/* Quick Share Current Song */}
                {currentSong && (
                  <button
                    type="button"
                    onClick={() => {
                      void triggerHaptic('light');
                      setShareModalOpen(true);
                    }}
                    data-testid="stage-share-song-btn"
                    aria-label={t('stage.shareActiveSongAria')}
                    title={t('stage.shareActiveSongTitle')}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#242424] hover:bg-[#282828] border border-white/10 rounded-full text-[#B3B3B3] hover:text-[#1ED760] transition-colors shrink-0"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                )}

                {/* Mobile Queue Drawer Trigger */}
                <button
                  type="button"
                  onClick={() => {
                    void triggerHaptic('light');
                    setMobileQueueOpen(true);
                  }}
                  aria-label={t('stage.openDrawerAria')}
                  className="lg:hidden min-h-[44px] min-w-[44px] px-3.5 flex items-center justify-center gap-1.5 bg-[#242424] hover:bg-[#282828] border border-white/10 rounded-full text-xs font-semibold text-white whitespace-nowrap shrink-0"
                >
                  <ListMusic className="w-4 h-4 text-[#1ED760]" />
                  <span>{t('stage.queueBtn')}</span>
                </button>
              </div>
            </div>

            {/* Stage Note Line (Hidden in short landscape mode for maximum lyric space) */}
            {currentSong?.stageNotes && (
              <p className="mt-2.5 pt-2.5 border-t border-white/6 text-xs lg:text-sm text-[#B3B3B3] leading-relaxed landscape-hide-note">
                <span className="font-semibold text-[#FFA42B] mr-1.5">{t('stage.stageNoteLabel')}</span>
                {currentSong.stageNotes}
              </p>
            )}
          </div>
        )}

        {/* TELEPROMPTER & MUSICIAN CONTROLS TOOLBAR (Hidden in Stage Focus Lock) */}
        {!stageLocked && (
          <div className="px-4 lg:px-6 py-2 landscape-toolbar bg-[#121212] border-b border-white/8 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap xl:flex-nowrap">
              {/* Left: Primary Auto-scroll, Speed (<0.4x supported) & Always-Visible Transpose */}
              <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={handleToggleScroll}
                  data-testid="toggle-scroll-btn"
                  className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 sm:px-4 py-1.5 text-xs font-bold rounded-full transition-all whitespace-nowrap shrink-0 active:scale-[0.97] ${
                    isScrollingActive
                      ? 'bg-[#1ED760] text-black ring-2 ring-[#1DB954]/35'
                      : 'bg-[#1DB954] hover:bg-[#1ED760] text-black'
                  }`}
                >
                  {isScrollingActive ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                  {isScrollingActive ? t('stage.pauseFlow') : t('stage.startFlow')}
                </button>

                <button
                  type="button"
                  onClick={handleResetScroll}
                  aria-label={t('stage.resetScrollAria')}
                  title={t('stage.resetScrollTitle')}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#242424] hover:bg-[#282828] border border-white/10 text-[#B3B3B3] hover:text-white transition-colors shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                {/* Speed Stepper (0.1x to 3.0x) */}
                <div className="flex items-center bg-[#242424] border border-white/10 rounded-full overflow-hidden shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAdjustSpeed(-1)}
                    aria-label={t('stage.speedDownAria')}
                    className="min-h-[40px] px-2.5 text-[#B3B3B3] hover:bg-white/5 hover:text-white transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1.5 text-xs font-mono tabular-nums text-white whitespace-nowrap min-w-[38px] text-center" data-testid="scroll-speed-value">
                    {formatScrollSpeed(effectiveSpeed)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleAdjustSpeed(1)}
                    aria-label={t('stage.speedUpAria')}
                    className="min-h-[40px] px-2.5 text-[#B3B3B3] hover:bg-white/5 hover:text-white transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Duration-Sync Toggle Pill */}
                {currentSong && (
                  <button
                    type="button"
                    onClick={handleToggleDurationSync}
                    aria-pressed={scrollMode === 'duration'}
                    data-testid="duration-sync-toggle"
                    title={t('stage.durationSyncTitle')}
                    className={`inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 text-xs font-semibold rounded-full border transition-colors whitespace-nowrap shrink-0 ${
                      scrollMode === 'duration'
                        ? 'bg-[#1DB954]/15 border-[#1DB954]/45 text-[#1ED760]'
                        : 'bg-[#242424] border-white/10 text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{t('stage.durationSyncBtn')}</span>
                  </button>
                )}

                {/* Always-Visible Transpose Control (-11..+11) */}
                <div className="flex items-center bg-[#242424] border border-white/10 rounded-full overflow-hidden shrink-0">
                  <span className="hidden sm:inline pl-2.5 pr-1 text-[11px] text-[#B3B3B3] whitespace-nowrap">
                    {t('common.key')}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSetTranspose(transpose - 1)}
                    aria-label={t('stage.transposeDownAria')}
                    className="min-h-[40px] px-2 text-[#B3B3B3] hover:bg-white/5 hover:text-white"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetTranspose(0)}
                    title={t('stage.resetTransposeTitle')}
                    className="px-1.5 text-xs font-mono tabular-nums text-[#1ED760] font-bold min-w-[30px] text-center whitespace-nowrap"
                  >
                    {displayedKey}
                    {transpose !== 0 ? ` ${transpose > 0 ? '+' : ''}${transpose}` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetTranspose(transpose + 1)}
                    aria-label={t('stage.transposeUpAria')}
                    className="min-h-[40px] px-2 text-[#B3B3B3] hover:bg-white/5 hover:text-white"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {isLeader && transpose !== 0 && onSaveSong && currentSong && (
                  <button
                    type="button"
                    onClick={handleSaveTransposedKey}
                    data-testid="save-transposed-key-btn"
                    title={t('stage.saveTransposedTitle')}
                    className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1 text-[11px] font-bold bg-[#1DB954]/15 hover:bg-[#1DB954] text-[#1ED760] hover:text-black border border-[#1DB954]/40 rounded-full transition-colors whitespace-nowrap"
                  >
                    <Save className="w-3 h-3" />
                    {t('stage.saveTransposedBtn')}
                  </button>
                )}
              </div>

              {/* Mobile secondary settings toggle (keeps mobile toolbar compact) */}
              <div className="flex items-center gap-1.5 md:hidden shrink-0">
                {onToggleStageLock && (
                  <button
                    type="button"
                    onClick={() => {
                      void triggerHaptic('medium');
                      onToggleStageLock(true);
                    }}
                    aria-label={t('stage.stageLockMobileAria')}
                    title={t('stage.stageLock')}
                    data-testid="stage-lock-btn"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#242424] border border-white/10 text-[#B3B3B3] hover:text-white"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    void triggerHaptic('light');
                    setMobileControlsOpen((v) => !v);
                  }}
                  aria-expanded={mobileControlsOpen}
                  data-testid="mobile-stage-settings-btn"
                  className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 text-xs font-semibold rounded-full border transition-colors whitespace-nowrap shrink-0 ${
                    mobileControlsOpen || metronomeOn || metronomeSoundOn
                      ? 'bg-white text-black border-white'
                      : 'bg-[#242424] border-white/10 text-white'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{t('stage.controlsBtn')}</span>
                </button>
              </div>

              {/* Right: Personal Musician Controls (Desktop inline, Mobile expandable) */}
              <div className={`${mobileControlsOpen ? 'flex w-full pt-2 border-t border-white/6' : 'hidden'} md:flex items-center gap-1.5 sm:gap-2 flex-wrap shrink-0`}>
                {/* Unified Metronome, Web Audio Click, 4-Beat Count-In & Tap Tempo */}
                <div className="flex items-center gap-1.5 bg-[#242424] border border-white/10 rounded-full px-3 min-h-[40px] shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      void triggerHaptic('light');
                      setMetronomeOn((v) => !v);
                    }}
                    aria-pressed={metronomeOn}
                    className={`text-xs font-semibold whitespace-nowrap transition-colors ${
                      metronomeOn ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    {t('stage.metronome')}
                  </button>
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {[0, 1, 2, 3].map((b) => (
                      <span
                        key={b}
                        className={`w-1.5 h-1.5 rounded-full transition-transform duration-75 ${
                          metronomeOn && beatIndex === b
                            ? b === 0
                              ? 'bg-[#FFA42B] scale-125'
                              : 'bg-[#1ED760] scale-110'
                            : 'bg-white/15'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleMetronomeSound}
                    aria-pressed={metronomeSoundOn}
                    aria-label={t('stage.metronomeSoundAria')}
                    title={t('stage.metronomeSoundTitle')}
                    data-testid="metronome-sound-toggle"
                    className={`p-1.5 rounded-full transition-colors ${
                      metronomeSoundOn ? 'text-[#1ED760] bg-[#1DB954]/15' : 'text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    {metronomeSoundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleStartCountIn}
                    data-testid="count-in-btn"
                    title={t('stage.countInTitle')}
                    className={`px-2 py-1 rounded-full text-[11px] font-mono font-bold transition-colors whitespace-nowrap ${
                      countInBeat !== null
                        ? 'bg-[#FFA42B] text-black'
                        : 'bg-[#181818] text-white hover:bg-[#1DB954] hover:text-black'
                    }`}
                  >
                    1-2-3-4
                  </button>
                  <button
                    type="button"
                    onClick={handleTapTempo}
                    className="pl-2 border-l border-white/10 text-[11px] font-mono text-white hover:text-[#1ED760] whitespace-nowrap"
                    title={t('stage.tapTempoTitle')}
                  >
                    Tap
                  </button>
                </div>

                {/* Moving BPM Flow Highlight Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    void triggerHaptic('light');
                    setFlowHighlightOn((v) => !v);
                  }}
                  aria-pressed={flowHighlightOn}
                  data-testid="flow-highlight-toggle"
                  title={t('stage.flowHighlightTitle')}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-full border transition-colors whitespace-nowrap shrink-0 ${
                    flowHighlightOn
                      ? 'bg-[#1DB954]/15 border-[#1DB954]/45 text-[#1ED760]'
                      : 'bg-[#242424] border-white/10 text-[#B3B3B3] hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t('stage.flowHighlightBtn')}</span>
                </button>

                {/* View Mode Segmented Control */}
                <div className="flex items-center p-0.5 bg-[#242424] border border-white/10 rounded-full shrink-0" role="group" aria-label={t('stage.viewModeAria')}>
                  {(
                    [
                      { id: 'chords_lyrics', label: t('stage.modeChordsLyrics') },
                      { id: 'lyrics_only', label: t('stage.modeLyricsOnly') },
                      { id: 'structure', label: t('stage.modeStructure') },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        void triggerHaptic('light');
                        setViewMode(m.id);
                      }}
                      className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                        viewMode === m.id ? 'bg-white text-black' : 'text-[#B3B3B3] hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Font Size Segmented Control */}
                <div className="flex items-center p-0.5 bg-[#242424] border border-white/10 rounded-full shrink-0" role="group" aria-label={t('stage.fontSizeAria')}>
                  {(['sm', 'md', 'lg', 'xl'] as FontScale[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => {
                        void triggerHaptic('light');
                        setFontScale(sz);
                      }}
                      className={`min-h-[34px] px-2 py-1 text-xs font-mono uppercase rounded-full transition-colors ${
                        fontScale === sz ? 'bg-white text-black font-bold' : 'text-[#B3B3B3] hover:text-white'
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
                  title={t('stage.wakeLockTitle')}
                  aria-label={t('stage.wakeLockAria')}
                  aria-pressed={wakeLockActive}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-full border transition-colors whitespace-nowrap shrink-0 ${
                    wakeLockActive
                      ? 'bg-[#1DB954]/15 border-[#1DB954]/40 text-[#1ED760]'
                      : 'bg-[#242424] border-white/10 text-[#B3B3B3] hover:text-white'
                  }`}
                >
                  {wakeLockActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  <span className="hidden 2xl:inline">{t('stage.wakeLockBtn')}</span>
                </button>

                {/* Desktop Stage Lock Toggle */}
                {onToggleStageLock && (
                  <button
                    type="button"
                    onClick={() => {
                      void triggerHaptic('medium');
                      onToggleStageLock(true);
                    }}
                    title={t('stage.stageLockDesktopTitle')}
                    aria-label={t('stage.stageLockDesktopAria')}
                    className="hidden md:inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-full bg-[#242424] border border-white/10 text-[#B3B3B3] hover:text-white transition-colors shrink-0"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* Mobile Follower Sync Toggle + Bluetooth Pedal & Keyboard Shortcut Legend */}
                {!isLeader && mobileControlsOpen && (
                  <div className="w-full md:hidden mt-1 pt-2 border-t border-white/6 flex items-center justify-between gap-2 text-[11px] text-[#B3B3B3]">
                    <span>
                      {t('stage.followerModeLabel')}{' '}
                      {followLeaderScroll ? t('stage.followLeader') : t('stage.freeSpeed')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void triggerHaptic('light');
                        setFollowLeaderScroll((v) => !v);
                      }}
                      className="min-h-[32px] px-3 py-1 rounded-full bg-[#242424] border border-white/10 text-[#1ED760] font-semibold"
                    >
                      {followLeaderScroll ? t('stage.switchToFree') : t('stage.followLeader')}
                    </button>
                  </div>
                )}

                {mobileControlsOpen && (
                  <div className="w-full md:hidden mt-1 pt-2 border-t border-white/6 flex items-center flex-wrap gap-1.5 text-[11px] text-[#B3B3B3]">
                    <span className="inline-flex items-center gap-1 text-white font-semibold mr-1">
                      <Keyboard className="w-3 h-3 text-[#1ED760]" />
                      {t('stage.pedalKeyboardLabel')}
                    </span>
                    {shortcutLegend.slice(0, 4).map((sc) => (
                      <span key={sc.keys} className="px-2 py-0.5 rounded-full bg-[#181818] border border-white/8">
                        <strong className="font-mono text-[#1ED760]">{sc.keys}</strong> {sc.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Thin Scroll Progress Indicator */}
        <div className="h-0.5 bg-white/5 w-full shrink-0">
          <div
            className="h-full bg-[#1DB954] transition-[width] duration-150"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>

        {wakeLockError && !stageLocked && (
          <div className="px-4 lg:px-8 py-1.5 bg-[#FFA42B]/10 text-[#FFA42B] text-xs border-b border-[#FFA42B]/25">
            {wakeLockError}
          </div>
        )}

        {/* SCROLLABLE CHORD + LYRIC TELEPROMPTER */}
        <div
          ref={scrollerRef}
          data-testid="teleprompter-canvas"
          onTouchStart={handleTeleprompterTouchStart}
          onTouchEnd={handleTeleprompterTouchEnd}
          onScroll={(e) => {
            syncFlowAndTriggerPauseRef.current(e.currentTarget, false);
          }}
          className={`flex-1 overflow-y-auto px-5 sm:px-8 lg:px-14 py-6 bg-[#0A0A0A] ${
            stageLocked ? 'pt-safe pb-28' : 'pb-32'
          }`}
        >
          {!currentSong ? (
            <div className="max-w-xl mx-auto py-16 text-center space-y-3">
              <GrooveOnLogo variant="mono-muted" className="w-12 h-12 mx-auto" />
              <h2 className="text-lg font-display font-semibold text-white">{t('stage.emptyTitle')}</h2>
              <p className="text-sm text-[#B3B3B3]">
                {t('stage.emptySubtitle')}
              </p>
            </div>
          ) : viewMode === 'structure' ? (
            <div className="max-w-2xl space-y-4">
              <h2 className="text-xs font-semibold text-[#B3B3B3] tracking-wide">
                {t('stage.structureHeading')}
              </h2>
              {parsedLines
                .filter((l) => l.type === 'section' || l.type === 'comment' || l.type === 'pause')
                .map((line, i) =>
                  line.type === 'section' ? (
                    <div key={i} className="pt-3 border-t border-white/8">
                      <p className="text-lg font-display font-bold text-[#FFA42B]">{line.text}</p>
                    </div>
                  ) : line.type === 'pause' ? (
                    <div key={i} className="inline-flex items-center gap-2 text-xs font-semibold text-[#1ED760] bg-[#1DB954]/10 border border-[#1DB954]/35 rounded-xl px-3 py-1.5">
                      <Timer className="w-3.5 h-3.5" />
                      <span>
                        {line.pauseLabel} · {line.pauseDurationSec} {t('stage.secondsShort')}
                      </span>
                    </div>
                  ) : (
                    <p key={i} className="text-sm text-[#B3B3B3] pl-3">
                      {line.text}
                    </p>
                  ),
                )}
            </div>
          ) : (
            <div className="max-w-3xl space-y-3">
              {parsedLines.map((line, lineIdx) => {
                if (line.type === 'empty') {
                  return <div key={lineIdx} className="h-4" aria-hidden="true" />;
                }

                const setLineRef = (el: HTMLElement | null) => {
                  if (el) {
                    lineRefs.current.set(lineIdx, el);
                  } else {
                    lineRefs.current.delete(lineIdx);
                  }
                };

                const isActiveLine = flowHighlightOn && activeLineIndex === lineIdx;
                const isPastLine = isScrollingActive && flowHighlightOn && lineIdx < activeLineIndex;
                const activeWrapClass = isActiveLine
                  ? 'relative pl-3.5 pr-3 py-1.5 -mx-3.5 rounded-xl bg-[#1DB954]/10 flow-highlight-active'
                  : isPastLine
                    ? 'opacity-55 flow-highlight-active'
                    : 'flow-highlight-active';

                const activeOverlayChrome = isActiveLine ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-full bg-[#1ED760] shadow-[0_0_12px_rgba(30,215,96,0.75)]"
                      style={{
                        animation:
                          isScrollingActive && !activePause
                            ? `bpm-beat-pulse ${(60 / effectiveBpm).toFixed(3)}s ease-in-out infinite`
                            : undefined,
                      }}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute left-3.5 right-3 bottom-0 h-[2px] rounded-full bg-white/10 overflow-hidden"
                    >
                      <span
                        className="block h-full bg-[#1ED760] transition-[width] duration-75"
                        style={{ width: `${Math.round(activeLineProgress * 100)}%` }}
                      />
                    </span>
                  </>
                ) : null;

                if (line.type === 'section') {
                  return (
                    <div
                      key={lineIdx}
                      ref={setLineRef}
                      data-active-line={isActiveLine ? 'true' : undefined}
                      data-testid={isActiveLine ? 'active-flow-line' : undefined}
                      onClick={() => {
                        setActiveLineIndex(lineIdx);
                        setActiveLineProgress(0.2);
                      }}
                      className={`pt-4 pb-1 cursor-pointer ${activeWrapClass}`}
                    >
                      {activeOverlayChrome}
                      <h3 className={`font-display font-bold tracking-wider uppercase text-[#FFA42B] ${fontClasses.section}`}>
                        {line.text}
                      </h3>
                    </div>
                  );
                }

                if (line.type === 'comment') {
                  return (
                    <p
                      key={lineIdx}
                      ref={setLineRef}
                      className={`text-xs sm:text-sm font-medium text-[#539DF5] bg-[#539DF5]/10 border border-[#539DF5]/25 rounded-lg px-3 py-1.5 inline-block ${
                        isPastLine ? 'opacity-65' : ''
                      }`}
                    >
                      {line.text}
                    </p>
                  );
                }

                if (line.type === 'pause') {
                  const dur = currentSong
                    ? getPauseDurationSec(currentSong.id, lineIdx, line.pauseDurationSec ?? 12)
                    : line.pauseDurationSec ?? 12;
                  const isRunningThisPause = activePause?.lineIdx === lineIdx;
                  return (
                    <div
                      key={lineIdx}
                      ref={setLineRef}
                      data-testid="stage-pause-marker"
                      data-active-line={isActiveLine ? 'true' : undefined}
                      className={`my-2 rounded-2xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 transition-colors ${
                        isRunningThisPause
                          ? 'bg-[#1DB954]/18 border-[#1ED760] shadow-[0_0_20px_rgba(29,185,84,0.2)]'
                          : isActiveLine
                            ? 'bg-[#181818] border-[#1DB954]/60'
                            : 'bg-[#181818] border-white/12'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Timer className="w-4 h-4 text-[#1ED760] shrink-0" />
                        <div className="min-w-0">
                          <span className="text-xs sm:text-sm font-semibold text-white truncate block">
                            {line.pauseLabel || t('stage.soloPauseDefault')}
                          </span>
                          <span className="text-[11px] text-[#B3B3B3]">
                            {t('stage.pauseMarkerHint')}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="flex items-center bg-[#121212] border border-white/10 rounded-full overflow-hidden">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAdjustPauseDuration(lineIdx, line.pauseDurationSec ?? 12, -2);
                            }}
                            aria-label={t('stage.pauseDecreaseAria')}
                            className="min-h-[34px] px-2 text-[#B3B3B3] hover:text-white"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-1.5 text-xs font-mono tabular-nums font-bold text-[#1ED760] whitespace-nowrap">
                            {dur} {t('stage.secondsShort')}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAdjustPauseDuration(lineIdx, line.pauseDurationSec ?? 12, 2);
                            }}
                            aria-label={t('stage.pauseIncreaseAria')}
                            className="min-h-[34px] px-2 text-[#B3B3B3] hover:text-white"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startPauseHold(lineIdx, line.pauseLabel || t('stage.soloPauseDefault'), dur);
                          }}
                          data-testid="trigger-pause-btn"
                          className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 bg-[#1DB954] hover:bg-[#1ED760] text-black text-xs font-bold rounded-full whitespace-nowrap"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          {t('stage.startShort')}
                        </button>
                      </div>
                    </div>
                  );
                }

                // Lyrics only mode
                if (viewMode === 'lyrics_only') {
                  if (!line.text.trim()) return null;
                  return (
                    <p
                      key={lineIdx}
                      ref={setLineRef}
                      data-active-line={isActiveLine ? 'true' : undefined}
                      data-testid={isActiveLine ? 'active-flow-line' : undefined}
                      onClick={() => {
                        setActiveLineIndex(lineIdx);
                        setActiveLineProgress(0.2);
                      }}
                      className={`text-white font-medium tracking-[0.01em] cursor-pointer ${fontClasses.lyric} ${activeWrapClass}`}
                    >
                      {activeOverlayChrome}
                      {line.tokens.map((tok, tokIdx) => (
                        <FormattedLyricText
                          key={tokIdx}
                          segments={tok.segments}
                          fallbackText={tok.lyric}
                        />
                      ))}
                    </p>
                  );
                }

                // Chord-only progression line (Intro / Solo / Outro bars)
                const isChordOnlyLine =
                  line.tokens.length > 0 &&
                  line.tokens.every((t) => Boolean(t.chord) && !t.lyric.trim());

                if (isChordOnlyLine) {
                  return (
                    <div
                      key={lineIdx}
                      ref={setLineRef}
                      data-active-line={isActiveLine ? 'true' : undefined}
                      data-testid={isActiveLine ? 'active-flow-line' : undefined}
                      onClick={() => {
                        setActiveLineIndex(lineIdx);
                        setActiveLineProgress(0.2);
                      }}
                      className={`flex flex-wrap items-center gap-x-5 gap-y-1.5 py-1 cursor-pointer ${activeWrapClass}`}
                    >
                      {activeOverlayChrome}
                      {line.tokens.map((tok, tokIdx) => (
                        <span
                          key={tokIdx}
                          data-testid="chord-symbol"
                          className={`font-mono font-bold text-[#1ED760] tracking-wide ${fontClasses.chord} ${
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
                  <div
                    key={lineIdx}
                    ref={setLineRef}
                    data-stage-line="lyric"
                    data-active-line={isActiveLine ? 'true' : undefined}
                    data-testid={isActiveLine ? 'active-flow-line' : undefined}
                    onClick={() => {
                      setActiveLineIndex(lineIdx);
                      setActiveLineProgress(0.2);
                    }}
                    className={`flex flex-wrap items-end gap-y-1.5 leading-snug cursor-pointer ${activeWrapClass}`}
                  >
                    {activeOverlayChrome}
                    {line.tokens.map((tok, tokIdx) => (
                      <span key={tokIdx} className="inline-flex flex-col justify-end">
                        {hasChords && (
                          <span
                            data-testid={tok.chord ? 'chord-symbol' : undefined}
                            className={`font-mono font-bold text-[#1ED760] leading-tight min-h-[1.2em] pr-2 select-none ${fontClasses.chord}`}
                          >
                            {tok.chord ?? '\u00A0'}
                          </span>
                        )}
                        <span className={`text-white font-medium tracking-[0.01em] whitespace-pre-wrap ${hasChords ? fontClasses.chordLyric : fontClasses.lyric}`}>
                          {tok.lyric || tok.segments?.length ? (
                            <FormattedLyricText
                              segments={tok.segments}
                              fallbackText={tok.lyric}
                            />
                          ) : tok.chord ? (
                            '   '
                          ) : (
                            ''
                          )}
                        </span>
                      </span>
                    ))}
                  </div>
                );
              })}

              {/* End of song quick advance for Leader */}
              {isLeader && nextSong && (
                <div className="pt-10 mt-10 border-t border-white/10 flex items-center justify-between gap-4 flex-wrap">
                  <div>
                    <p className="text-xs text-[#B3B3B3]">{t('stage.advanceToNext')}</p>
                    <p className="text-lg font-display font-bold text-white">
                      {nextSong.title}{' '}
                      <span className="text-sm font-mono font-normal text-[#1ED760]">
                        ({nextSong.key} · {nextSong.bpm} BPM)
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectSongLive(nextSong.id)}
                    className="inline-flex items-center gap-2 min-h-[48px] px-5 py-3 bg-[#1DB954] hover:bg-[#1ED760] active:scale-[0.97] text-black font-bold text-sm rounded-full transition-all whitespace-nowrap"
                  >
                    {t('stage.startNextSong')}
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Floating Stage Lock Controls */}
        {stageLocked && onToggleStageLock && (
          <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-4 right-4 z-40 flex items-center justify-between gap-3 pointer-events-none">
            <button
              type="button"
              onClick={handleToggleScroll}
              className="pointer-events-auto inline-flex items-center gap-2 min-h-[48px] px-4 py-2.5 bg-[#1DB954] hover:bg-[#1ED760] text-black font-bold text-xs sm:text-sm rounded-full shadow-2xl active:scale-[0.97]"
            >
              {isScrollingActive ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              <span className="truncate max-w-[140px]">
                {currentSong?.title || (isScrollingActive ? t('stage.pauseFlow') : t('stage.startShort'))}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                void triggerHaptic('medium');
                onToggleStageLock(false);
              }}
              data-testid="stage-unlock-btn"
              className="pointer-events-auto inline-flex items-center gap-1.5 min-h-[48px] px-4 py-2.5 bg-[#282828]/95 border border-white/15 text-white font-semibold text-xs sm:text-sm rounded-full shadow-2xl backdrop-blur-md"
            >
              <Minimize2 className="w-4 h-4 text-[#1ED760]" />
              {t('stage.stageUnlock')}
            </button>
          </div>
        )}

        {/* Follower Sync Footer Strip (only for members, compact) */}
        {!isLeader && !stageLocked && (
          <div className="hidden sm:flex items-center justify-between px-6 py-2 bg-[#181818] border-t border-white/8 text-xs text-[#B3B3B3]">
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#6A6A6A]" />
              {t('stage.followerSyncedLabel')}{' '}
              {followLeaderScroll ? t('stage.followerOn') : t('stage.followerFreeScroll')}
            </span>
            <button
              type="button"
              onClick={() => setFollowLeaderScroll((v) => !v)}
              className="text-[#1ED760] hover:underline font-semibold"
            >
              {followLeaderScroll ? t('stage.switchToFreeMode') : t('stage.followLeader')}
            </button>
          </div>
        )}
      </div>

      {/* DESKTOP RIGHT SIDEBAR: LEADER CONSOLE & SETLIST QUEUE */}
      {!stageLocked && (
        <aside className="hidden lg:flex lg:w-[340px] xl:w-[370px] shrink-0 flex-col bg-[#181818] border-l border-white/8 min-h-0">
          {queueSidebarContent}
        </aside>
      )}

      {/* MOBILE QUEUE & LEADER DRAWER */}
      {mobileQueueOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end bg-black/70 backdrop-blur-sm">
          <div className="bg-[#181818] border-t border-white/10 rounded-t-2xl max-h-[85dvh] flex flex-col overflow-hidden pb-safe shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/8">
              <span className="text-sm font-display font-bold text-white">{t('stage.mobileDrawerTitle')}</span>
              <button
                type="button"
                onClick={() => setMobileQueueOpen(false)}
                aria-label={t('stage.closeDrawerAria')}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#B3B3B3] hover:text-white hover:bg-[#282828]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{queueSidebarContent}</div>
          </div>
        </div>
      )}
      {/* 4-Beat Count-In Visual Stage Overlay */}
      {countInBeat !== null && (
        <div
          role="status"
          aria-live="assertive"
          data-testid="count-in-overlay"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-6"
        >
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#1ED760] mb-3">
            {t('stage.countInBanner', { bpm: effectiveBpm })}
          </p>
          <div
            className={`w-36 h-36 rounded-full flex items-center justify-center font-display text-7xl font-extrabold shadow-2xl border-4 transition-transform ${
              countInBeat === 1
                ? 'bg-[#FFA42B] text-black border-white/30 scale-105'
                : 'bg-[#1DB954] text-black border-white/20'
            }`}
          >
            {countInBeat}
          </div>
          <button
            type="button"
            onClick={() => setCountInBeat(null)}
            className="mt-6 min-h-[44px] px-5 py-2 text-xs font-semibold bg-[#282828] hover:bg-[#333333] text-white rounded-full border border-white/15"
          >
            {t('stage.cancelCountIn')}
          </button>
        </div>
      )}

      {/* Clockwise Snake Border & 3-2-1 Flash Solo/Pause Countdown Overlay */}
      {activePause !== null && (
        <StagePauseOverlay
          label={activePause.label}
          totalSec={activePause.totalSec}
          remainingMs={activePause.remainingMs}
          onSkip={() => {
            lastFlashDigitRef.current = null;
            setActivePause(null);
            void triggerHaptic('light');
            if (scrollerRef.current) {
              scrollerRef.current.scrollTop += 6;
            }
          }}
          onExtend={(extraSec) => {
            void triggerHaptic('light');
            setActivePause((curr) =>
              curr
                ? {
                    ...curr,
                    totalSec: curr.totalSec + extraSec,
                    remainingMs: curr.remainingMs + extraSec * 1000,
                  }
                : null,
            );
          }}
        />
      )}

      {/* Lazy Quick Song Share & Song Edit Modals */}
      <Suspense fallback={null}>
        {shareModalOpen && currentSong && (
          <ShareModal
            mode="song"
            bandName={band.name}
            song={currentSong}
            songs={songs}
            canImport={isLeader && Boolean(onImportSongs)}
            onImportSongs={onImportSongs || (() => {})}
            onClose={() => setShareModalOpen(false)}
          />
        )}
        {editingCurrentSong && currentSong && onSaveSong && (
          <SongEditorModal
            key={currentSong.id}
            song={currentSong}
            onSave={(saved, isNew) => {
              onSaveSong(saved, isNew);
              setEditingCurrentSong(false);
            }}
            onClose={() => setEditingCurrentSong(false)}
          />
        )}
      </Suspense>
    </div>
  );
}
