import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { ListMusic, MessageCircle, Music, Radio, Share2, Users, WifiOff } from 'lucide-react';
import {
  auth,
  completeGoogleRedirectSignIn,
  signInWithGoogleSmart,
} from './firebase';
import {
  createCloudBand,
  deleteCloudSetlist,
  deleteCloudSong,
  ensureUserProfile,
  joinBandByInviteCode,
  loadUserBands,
  regenerateCloudInviteCode,
  removeCloudMember,
  saveCloudSetlist,
  saveCloudSong,
  subscribeToBandWorkspace,
  updateCloudLiveState,
  updateCloudMemberInstrument,
  updateCloudMemberPresence,
} from './services/bandFirestore';
import { initNativeShell, triggerHaptic } from './services/nativeBridge';
import { SEED_BAND, SEED_MEMBERS, SEED_SETLISTS, SEED_SONGS } from './data/seedBandData';
import { getPublicDomainExampleSong } from './data/songTemplates';
import { translate, useI18n } from './i18n';
import type { Band, BandMember, BandRole, LiveStageState, NavTab, Setlist, Song } from './types';
import {
  formatFirebaseAuthError,
  formatFirestoreJoinError,
  isGenericJoinError,
} from './utils/authErrors';
import { extractInviteCodeFromUrl } from './utils/mobileLinks';
import { generateInviteCode, isValidInviteCode, normalizeInviteCode } from './utils/musicTheory';
import { extractSharedImportFromUrl, type ImportedSongBundle } from './utils/songShare';
import { LiveStageView } from './components/LiveStageView';
import { GrooveOnLogo } from './components/GrooveOnLogo';

const RepertoireView = lazy(() =>
  import('./components/RepertoireView').then((m) => ({ default: m.RepertoireView })),
);
const SetlistBuilderView = lazy(() =>
  import('./components/SetlistBuilderView').then((m) => ({ default: m.SetlistBuilderView })),
);
const BandInviteView = lazy(() =>
  import('./components/BandInviteView').then((m) => ({ default: m.BandInviteView })),
);

const DEMO_STORAGE_KEY = 'sahneakisi_demo_state_v3';
const PENDING_JOIN_STORAGE_KEY = 'grooveon_pending_join_code';

function readInitialInviteCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    const fromUrl = extractInviteCodeFromUrl(window.location.href);
    if (fromUrl) {
      window.sessionStorage.setItem(PENDING_JOIN_STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    const stored = window.sessionStorage.getItem(PENDING_JOIN_STORAGE_KEY);
    if (stored) {
      const normalized = normalizeInviteCode(stored);
      if (isValidInviteCode(normalized)) {
        return normalized;
      }
    }
  } catch {
    // Ignore URL/storage access issues
  }
  return '';
}

interface DemoSnapshot {
  band: Band;
  songs: Song[];
  setlists: Setlist[];
  members: BandMember[];
}

function loadDemoState(): DemoSnapshot {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoSnapshot;
      if (parsed && parsed.band && Array.isArray(parsed.songs) && Array.isArray(parsed.setlists)) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read issues
  }
  return {
    band: SEED_BAND,
    songs: SEED_SONGS,
    setlists: SEED_SETLISTS,
    members: SEED_MEMBERS,
  };
}

export default function App() {
  const { locale, setLocale, t } = useI18n();
  const localeRef = useRef(locale);
  localeRef.current = locale;

  const initialDemo = useMemo(() => loadDemoState(), []);
  const initialJoinCode = useMemo(() => readInitialInviteCode(), []);
  const initialSharedImport = useMemo(
    () =>
      extractSharedImportFromUrl(
        typeof window !== 'undefined' ? window.location.href : '',
        localeRef.current,
      ),
    [],
  );

  // Auth & Cloud State
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [cloudBands, setCloudBands] = useState<Band[]>([]);
  const [activeCloudBandId, setActiveCloudBandId] = useState<string>('');
  const [cloudBand, setCloudBand] = useState<Band | null>(null);
  const [cloudSongs, setCloudSongs] = useState<Song[]>([]);
  const [cloudSetlists, setCloudSetlists] = useState<Setlist[]>([]);
  const [cloudMembers, setCloudMembers] = useState<BandMember[]>([]);

  // Local Demo State (active immediately before Google login)
  const [demoBand, setDemoBand] = useState<Band>(initialDemo.band);
  const [demoSongs, setDemoSongs] = useState<Song[]>(initialDemo.songs);
  const [demoSetlists, setDemoSetlists] = useState<Setlist[]>(initialDemo.setlists);
  const [demoMembers, setDemoMembers] = useState<BandMember[]>(initialDemo.members);
  const [demoRolePreview, setDemoRolePreview] = useState<BandRole>('leader');

  // Navigation, Connectivity, Stage Lock & Deep Links
  const [activeTab, setActiveTab] = useState<NavTab>(() => (initialJoinCode ? 'band' : 'stage'));
  const [pendingJoinCode, setPendingJoinCode] = useState<string>(() => initialJoinCode);
  const [pendingSharedImport, setPendingSharedImport] = useState<ImportedSongBundle | null>(
    () => initialSharedImport,
  );
  const [toastMessage, setToastMessage] = useState<string>('');
  const [presenceNowMs, setPresenceNowMs] = useState<number>(() => Date.now());
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [stageLocked, setStageLocked] = useState(false);

  const activeTabRef = useRef<NavTab>(activeTab);
  activeTabRef.current = activeTab;
  const stageLockedRef = useRef<boolean>(stageLocked);
  stageLockedRef.current = stageLocked;
  const pendingJoinCodeRef = useRef<string>(pendingJoinCode);
  pendingJoinCodeRef.current = pendingJoinCode;
  const demoSnapshotRef = useRef({ band: demoBand, songs: demoSongs, setlists: demoSetlists });
  demoSnapshotRef.current = { band: demoBand, songs: demoSongs, setlists: demoSetlists };

  const isAuthenticated = Boolean(user);
  const isCloudMode = Boolean(user && cloudBand);

  const band = isCloudMode && cloudBand ? cloudBand : demoBand;
  const songs = isCloudMode ? cloudSongs : demoSongs;
  const setlists = isCloudMode ? cloudSetlists : demoSetlists;
  const members = isCloudMode ? cloudMembers : demoMembers;

  const effectiveRole: BandRole = isCloudMode
    ? band.leaderId === user?.uid
      ? 'leader'
      : 'member'
    : demoRolePreview;

  const activeSetlist = useMemo(
    () => setlists.find((s) => s.id === band.activeSetlistId) || setlists[0],
    [setlists, band.activeSetlistId],
  );

  function showToast(msg: string) {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? '' : curr));
    }, 2800);
  }

  // Persist local demo state safely
  useEffect(() => {
    if (isCloudMode) return;
    try {
      const payload: DemoSnapshot = {
        band: demoBand,
        songs: demoSongs,
        setlists: demoSetlists,
        members: demoMembers,
      };
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [isCloudMode, demoBand, demoSongs, demoSetlists, demoMembers]);

  // Persist pending WhatsApp/deep-link invite code across OAuth redirects
  useEffect(() => {
    try {
      if (pendingJoinCode) {
        window.sessionStorage.setItem(PENDING_JOIN_STORAGE_KEY, pendingJoinCode);
      } else {
        window.sessionStorage.removeItem(PENDING_JOIN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [pendingJoinCode]);

  // Network connectivity listener (shows unobtrusive offline stage banner)
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Capacitor Native Shell: StatusBar, SplashScreen, Deep Links (grooveon://join/...) & Android Back Button
  useEffect(() => {
    const cleanup = initNativeShell({
      onDeepLinkInvite: (code) => {
        setStageLocked(false);
        setPendingJoinCode(code);
        setActiveTab('band');
        showToast(translate(localeRef.current, 'app.toastInviteDetected', { code }));
      },
      onHardwareBack: () => {
        if (stageLockedRef.current) {
          setStageLocked(false);
          return true;
        }
        if (activeTabRef.current !== 'stage') {
          setActiveTab('stage');
          return true;
        }
        return false;
      },
    });
    return cleanup;
  }, []);

  // Complete mobile Google redirect sign-in if returning from OAuth redirect
  useEffect(() => {
    let active = true;
    void completeGoogleRedirectSignIn().then(({ user: redirectUser, error }) => {
      if (!active) return;
      if (error) {
        const msg = formatFirebaseAuthError(
          error,
          typeof window !== 'undefined' ? window.location.hostname : '',
          localeRef.current,
        );
        if (msg) setAuthError(msg);
      } else if (redirectUser) {
        showToast(translate(localeRef.current, 'app.toastGoogleConnected'));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Firebase Auth Readiness Gate (single subscription; reads refs to avoid re-subscribing on join)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setCloudBands([]);
        setCloudBand(null);
        setActiveCloudBandId('');
        return;
      }

      try {
        await ensureUserProfile(
          nextUser.uid,
          nextUser.displayName || translate(localeRef.current, 'band.defaultMusician'),
        );
        const userBands = await loadUserBands(nextUser.uid);
        if (userBands.length > 0) {
          setCloudBands(userBands);
          setActiveCloudBandId(userBands[0].id);
        } else if (!pendingJoinCodeRef.current) {
          const snapshot = demoSnapshotRef.current;
          // Bootstrap a first cloud band from current demo repertoire so the leader is ready immediately
          const created = await createCloudBand({
            bandName: snapshot.band.name,
            leaderName:
              nextUser.displayName || translate(localeRef.current, 'band.defaultLeader'),
            instrument: 'Elektro Gitar',
            initialSongs: snapshot.songs,
            initialSetlists: snapshot.setlists,
          });
          setCloudBands([created]);
          setActiveCloudBandId(created.id);
        }
      } catch (err) {
        console.error('Cloud band init error:', err);
        const loc = localeRef.current;
        setAuthError(
          isGenericJoinError(err)
            ? translate(loc, 'app.errorCloudBandInit')
            : formatFirestoreJoinError(err, loc),
        );
      }
    });
    return unsub;
  }, []);

  // Real-time Firestore subscriptions for active cloud band
  useEffect(() => {
    if (!authReady || !user || !activeCloudBandId) return;
    const unsub = subscribeToBandWorkspace(activeCloudBandId, {
      onBand: (b) => setCloudBand(b),
      onSongs: (s) => setCloudSongs(s),
      onSetlists: (sl) => setCloudSetlists(sl),
      onMembers: (m) => setCloudMembers(m),
      onError: (msg) => setAuthError(msg),
    });
    return unsub;
  }, [authReady, user?.uid, activeCloudBandId]);

  // Periodic local clock refresh so stale heartbeats transition cleanly to offline
  useEffect(() => {
    const id = window.setInterval(() => {
      setPresenceNowMs(Date.now());
    }, 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Quota-efficient real-time Firestore presence heartbeat (every 45s while visible + pagehide)
  useEffect(() => {
    if (!authReady || !user || !activeCloudBandId) return;
    const bandId = activeCloudBandId;
    const uid = user.uid;

    void updateCloudMemberPresence(bandId, uid, true);

    const heartbeatId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void updateCloudMemberPresence(bandId, uid, true);
      }
    }, 45_000);

    const handleVisibility = () => {
      void updateCloudMemberPresence(bandId, uid, document.visibilityState === 'visible');
    };

    const handlePageHide = () => {
      void updateCloudMemberPresence(bandId, uid, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(heartbeatId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      void updateCloudMemberPresence(bandId, uid, false);
    };
  }, [authReady, user?.uid, activeCloudBandId]);

  // ==================== HANDLERS ====================

  async function handleGoogleSignIn() {
    setAuthError('');
    setAuthBusy(true);
    try {
      const mode = await signInWithGoogleSmart();
      if (mode === 'popup') {
        showToast(t('app.toastGoogleConnected'));
      }
    } catch (err) {
      const msg = formatFirebaseAuthError(
        err,
        typeof window !== 'undefined' ? window.location.hostname : '',
        locale,
      );
      if (msg) {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    showToast(t('app.toastSignedOut'));
  }

  async function handleCreateNewCloudBand(bandName: string, instrument: string) {
    if (!user) return;
    const created = await createCloudBand({
      bandName,
      leaderName: user.displayName || t('band.defaultLeader'),
      instrument,
      initialSongs: SEED_SONGS,
      initialSetlists: SEED_SETLISTS,
    });
    setCloudBands((prev) => [created, ...prev]);
    setActiveCloudBandId(created.id);
    showToast(t('app.toastBandCreated', { name: created.name }));
  }

  async function handleJoinByCode(code: string, displayName: string, instrument: string) {
    const joined = await joinBandByInviteCode({
      inviteCode: code,
      displayName,
      instrument,
    });
    setCloudBand(joined);
    setCloudBands((prev) => {
      const exists = prev.some((b) => b.id === joined.id);
      return exists ? prev : [joined, ...prev];
    });
    setActiveCloudBandId(joined.id);
    setPendingJoinCode('');
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('join') || url.searchParams.has('code')) {
          url.searchParams.delete('join');
          url.searchParams.delete('code');
          window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
        }
      } catch {
        // Ignore URL cleanup issues
      }
    }
    setActiveTab('stage');
    showToast(t('app.toastBandJoined', { name: joined.name }));
  }

  function handleUpdateLiveState(nextLiveState: LiveStageState) {
    if (isCloudMode && cloudBand) {
      setCloudBand({ ...cloudBand, liveState: nextLiveState });
      void updateCloudLiveState(cloudBand.id, nextLiveState);
    } else {
      setDemoBand((prev) => ({ ...prev, liveState: nextLiveState }));
    }
  }

  async function handleSaveSong(song: Song, isNew: boolean) {
    if (isCloudMode && cloudBand) {
      try {
        await saveCloudSong(cloudBand.id, song, isNew);
        showToast(
          isNew
            ? t('app.toastSongAdded', { title: song.title })
            : t('app.toastSongUpdated', { title: song.title }),
        );
      } catch (err) {
        showToast(
          isGenericJoinError(err)
            ? t('app.toastSongCloudSaveFailed')
            : formatFirestoreJoinError(err, locale),
        );
      }
      return;
    }

    setDemoSongs((prev) =>
      isNew ? [song, ...prev] : prev.map((s) => (s.id === song.id ? song : s)),
    );
    showToast(
      isNew
        ? t('app.toastSongAdded', { title: song.title })
        : t('app.toastSongUpdated', { title: song.title }),
    );
  }

  function clearImportUrlParams() {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('importSong') || url.searchParams.has('importRepertoire')) {
        url.searchParams.delete('importSong');
        url.searchParams.delete('importRepertoire');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // Ignore history issues
    }
  }

  function handleImportSharedSongs(importedSongs: Song[]) {
    if (importedSongs.length === 0) return;
    if (isCloudMode && effectiveRole !== 'leader') {
      showToast(t('app.toastImportLeaderOnly'));
      return;
    }

    if (isCloudMode && cloudBand) {
      for (const item of importedSongs) {
        void saveCloudSong(cloudBand.id, item, true);
      }
    } else {
      setDemoSongs((prev) => [...importedSongs, ...prev]);
    }
    setPendingSharedImport(null);
    clearImportUrlParams();
    setActiveTab('repertoire');
    showToast(
      importedSongs.length === 1
        ? t('app.toastSongsImportedSingle')
        : t('app.toastSongsImported', { count: importedSongs.length }),
    );
  }

  function handleDismissSharedImport() {
    setPendingSharedImport(null);
    clearImportUrlParams();
  }

  function handleDeleteSong(songId: string) {
    if (isCloudMode && cloudBand) {
      void deleteCloudSong(cloudBand.id, songId);
    } else {
      setDemoSongs((prev) => prev.filter((s) => s.id !== songId));
    }
    showToast(t('app.toastSongDeleted'));
  }

  function handleAddSongToActiveSetlist(song: Song) {
    if (!activeSetlist) return;
    const nextItem = {
      id: `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      type: 'song' as const,
      songId: song.id,
      label: '',
      durationSec: song.durationSec,
      note: '',
    };
    const updated: Setlist = {
      ...activeSetlist,
      items: [...activeSetlist.items, nextItem].slice(0, 80),
    };
    handleSaveSetlist(updated, false);
    showToast(t('app.toastAddedToSetlist', { title: song.title }));
  }

  function handlePlaySongNow(song: Song) {
    handleUpdateLiveState({
      ...band.liveState,
      currentSongId: song.id,
      isScrolling: false,
    });
    setActiveTab('stage');
  }

  function handleSaveSetlist(setlist: Setlist, isNew: boolean) {
    if (isCloudMode && cloudBand) {
      void saveCloudSetlist(cloudBand.id, setlist, isNew);
    } else {
      setDemoSetlists((prev) =>
        isNew ? [setlist, ...prev] : prev.map((s) => (s.id === setlist.id ? setlist : s)),
      );
    }
  }

  function handleDeleteSetlist(setlistId: string) {
    if (isCloudMode && cloudBand) {
      void deleteCloudSetlist(cloudBand.id, setlistId);
    } else {
      setDemoSetlists((prev) => prev.filter((s) => s.id !== setlistId));
    }
    showToast(t('app.toastSetlistDeleted'));
  }

  function handleActivateSetlistForStage(setlist: Setlist) {
    const songItems = setlist.items.filter((i) => i.type === 'song');
    const firstId = songItems[0]?.songId || band.liveState.currentSongId;
    const secondId = songItems[1]?.songId || '';
    const nextLiveState: LiveStageState = {
      ...band.liveState,
      currentSongId: firstId,
      nextSongId: secondId,
      currentIndex: 0,
      isScrolling: false,
    };

    if (isCloudMode && cloudBand) {
      setCloudBand({ ...cloudBand, activeSetlistId: setlist.id, liveState: nextLiveState });
      void updateCloudLiveState(cloudBand.id, nextLiveState, setlist.id);
    } else {
      setDemoBand((prev) => ({
        ...prev,
        activeSetlistId: setlist.id,
        liveState: nextLiveState,
      }));
    }
    setActiveTab('stage');
    showToast(t('app.toastSetlistActivated', { name: setlist.name }));
  }

  async function handleRegenerateInviteCode() {
    if (isCloudMode && cloudBand) {
      const code = await regenerateCloudInviteCode(cloudBand);
      showToast(t('app.toastInviteRegenerated', { code }));
    } else {
      const code = generateInviteCode('SHN');
      setDemoBand((prev) => ({ ...prev, inviteCode: code }));
      showToast(t('app.toastInviteRegeneratedDemo', { code }));
    }
  }

  function handleUpdateMemberInstrument(memberUid: string, instrument: string) {
    if (isCloudMode && cloudBand) {
      void updateCloudMemberInstrument(cloudBand.id, memberUid, instrument);
    } else {
      setDemoMembers((prev) =>
        prev.map((m) => (m.uid === memberUid ? { ...m, instrument } : m)),
      );
    }
  }

  function handleRemoveMember(memberUid: string) {
    if (isCloudMode && cloudBand) {
      void removeCloudMember(cloudBand.id, memberUid);
    } else {
      setDemoMembers((prev) => prev.filter((m) => m.uid !== memberUid));
    }
    showToast(t('app.toastMemberRemoved'));
  }

  function handleAddDemoMember(name: string, instrument: string) {
    setDemoMembers((prev) => [
      ...prev,
      {
        uid: `demo-member-${Date.now().toString(36)}`,
        displayName: name,
        role: 'member',
        instrument,
        inviteCode: demoBand.inviteCode,
        isOnline: true,
        lastSeenAtMs: Date.now(),
      },
    ]);
  }

  function handleSwitchTab(nextTab: NavTab) {
    if (nextTab === activeTab) return;
    void triggerHaptic('light');
    setStageLocked(false);
    setActiveTab(nextTab);
  }

  const navItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'stage', label: t('nav.stage'), icon: Radio },
    { id: 'setlists', label: t('nav.setlists'), icon: ListMusic },
    { id: 'repertoire', label: t('nav.repertoire'), icon: Music },
    { id: 'band', label: t('nav.band'), icon: Users },
  ];

  const hideShellChrome = activeTab === 'stage' && stageLocked;

  return (
    <div className="h-dvh flex flex-col bg-[#121212] text-white overflow-hidden">
      {/* TOP BAR CONTRACT: Strictly 3 zones with safe-area padding */}
      {!hideShellChrome && (
        <header className="pt-safe shrink-0 bg-[#121212]/95 backdrop-blur-xl border-b border-white/8 z-30">
          <div className="h-12 md:h-14 landscape-compact-header px-3 lg:px-8 flex items-center justify-between gap-2 md:gap-3 lg:gap-8">
            {/* Zone 1: Brand wordmark + Sahne Penası vector logo */}
            <button
              type="button"
              onClick={() => handleSwitchTab('stage')}
              className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-white hover:text-[#1ED760] transition-colors whitespace-nowrap shrink-0"
            >
              <GrooveOnLogo className="w-7 h-7 shrink-0" />
              <span>GrooveOn</span>
            </button>

            {/* Zone 2: 4 clean single-line text nav links (Desktop) */}
            <nav className="hidden md:flex items-center gap-3 lg:gap-7 h-full" aria-label={t('nav.mainAria')}>
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSwitchTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`h-full inline-flex items-center text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#1DB954] text-white'
                        : 'border-transparent text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Compact TR|EN Language Switcher + Primary Spotify Pill CTA */}
            <div className="flex items-center gap-2 shrink-0">
              <div
                role="group"
                aria-label={t('app.languageSwitcherAria')}
                data-testid="language-switcher"
                className="flex items-center bg-[#242424] border border-white/10 rounded-full p-0.5 min-h-[36px] shrink-0"
              >
                <button
                  type="button"
                  onClick={() => {
                    void triggerHaptic('light');
                    setLocale('tr');
                  }}
                  aria-pressed={locale === 'tr'}
                  data-testid="lang-btn-tr"
                  className={`min-h-[30px] px-2 py-0.5 text-[11px] font-mono font-bold rounded-full transition-colors ${
                    locale === 'tr'
                      ? 'bg-white text-black'
                      : 'text-[#B3B3B3] hover:text-white'
                  }`}
                >
                  TR
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void triggerHaptic('light');
                    setLocale('en');
                  }}
                  aria-pressed={locale === 'en'}
                  data-testid="lang-btn-en"
                  className={`min-h-[30px] px-2 py-0.5 text-[11px] font-mono font-bold rounded-full transition-colors ${
                    locale === 'en'
                      ? 'bg-white text-black'
                      : 'text-[#B3B3B3] hover:text-white'
                  }`}
                >
                  EN
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleSwitchTab('band')}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 lg:px-4 py-1.5 text-xs font-bold text-black bg-[#1DB954] hover:bg-[#1ED760] active:bg-[#169C46] active:scale-[0.97] rounded-full transition-all whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                {t('app.whatsappInvite')}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Non-intrusive inline feedback banners */}
      {isOffline && (
        <div
          role="status"
          className="px-4 lg:px-8 py-1.5 bg-[#242424] border-b border-white/10 text-xs text-[#FFA42B] flex items-center gap-2 shrink-0"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t('app.offlineBanner')}</span>
        </div>
      )}

      {authError && (
        <div role="alert" className="px-4 lg:px-8 py-2 bg-[#F15E6C]/15 border-b border-[#F15E6C]/30 text-xs text-[#F15E6C] flex items-center justify-between shrink-0">
          <span>{authError}</span>
          <button type="button" onClick={() => setAuthError('')} className="underline ml-4 font-semibold">
            {t('app.close')}
          </button>
        </div>
      )}

      {pendingSharedImport && (
        <div
          role="region"
          aria-label={t('nav.sharedImportAria')}
          data-testid="shared-import-banner"
          className="px-4 lg:px-8 py-3 bg-[#181818] border-b border-[#1DB954]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0"
        >
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <Share2 className="w-4 h-4 text-[#1ED760] shrink-0 mt-0.5 sm:mt-0" />
            <div className="text-xs text-white min-w-0">
              <strong className="text-[#1ED760] mr-1.5">
                {pendingSharedImport.songs.length === 1
                  ? t('app.sharedSongBanner')
                  : t('app.sharedRepertoireBanner', { count: pendingSharedImport.songs.length })}
              </strong>
              <span className="text-[#B3B3B3]">
                {pendingSharedImport.songs
                  .map((s) => s.title)
                  .slice(0, 3)
                  .join(', ')}
                {pendingSharedImport.songs.length > 3 ? '...' : ''}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDismissSharedImport}
              className="min-h-[36px] px-3.5 py-1.5 text-xs font-medium bg-[#242424] hover:bg-[#282828] text-[#B3B3B3] hover:text-white rounded-full"
            >
              {t('app.dismiss')}
            </button>
            <button
              type="button"
              onClick={() => handleImportSharedSongs(pendingSharedImport.songs)}
              data-testid="confirm-shared-import-btn"
              className="min-h-[36px] px-4 py-1.5 text-xs font-bold bg-[#1DB954] hover:bg-[#1ED760] text-black rounded-full"
            >
              {t('app.addToRepertoire')}
            </button>
          </div>
        </div>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:bottom-5 right-4 left-4 sm:left-auto z-50 bg-[#282828] border border-[#1DB954]/45 text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-2xl"
        >
          {toastMessage}
        </div>
      )}

      {/* MAIN VIEWPORT */}
      <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {activeTab === 'stage' && (
          <LiveStageView
            band={band}
            activeSetlist={activeSetlist}
            songs={songs}
            members={members}
            presenceNowMs={presenceNowMs}
            effectiveRole={effectiveRole}
            isCloudMode={isCloudMode}
            demoRolePreview={demoRolePreview}
            stageLocked={stageLocked}
            onToggleStageLock={setStageLocked}
            onToggleDemoRole={setDemoRolePreview}
            onUpdateLiveState={handleUpdateLiveState}
            onSaveSong={handleSaveSong}
            onImportSongs={handleImportSharedSongs}
            onOpenSetlists={() => handleSwitchTab('setlists')}
          />
        )}

        <Suspense
          fallback={
            <div className="flex-1 flex flex-col items-center justify-center gap-3 bg-[#121212] text-sm text-[#B3B3B3]">
              <GrooveOnLogo className="w-10 h-10 animate-pulse" />
              <span>{t('app.loading')}</span>
            </div>
          }
        >
          {activeTab === 'repertoire' && (
            <RepertoireView
              bandName={band.name}
              songs={songs}
              activeSetlist={activeSetlist}
              effectiveRole={effectiveRole}
              onSaveSong={handleSaveSong}
              onImportSongs={handleImportSharedSongs}
              onDeleteSong={handleDeleteSong}
              onAddSongToActiveSetlist={handleAddSongToActiveSetlist}
              onPlaySongNow={handlePlaySongNow}
            />
          )}

          {activeTab === 'setlists' && (
            <SetlistBuilderView
              bandName={band.name}
              setlists={setlists}
              activeSetlistId={band.activeSetlistId}
              songs={songs}
              effectiveRole={effectiveRole}
              onSaveSetlist={handleSaveSetlist}
              onDeleteSetlist={handleDeleteSetlist}
              onActivateSetlistForStage={handleActivateSetlistForStage}
              onOpenRepertoire={() => handleSwitchTab('repertoire')}
              onPreviewExampleSong={() => {
                const exampleSong = getPublicDomainExampleSong(locale);
                const existing = songs.find((s) => s.id === exampleSong.id);
                if (!existing) {
                  handleSaveSong(exampleSong, true);
                }
                handlePlaySongNow(existing ?? exampleSong);
              }}
            />
          )}

          {activeTab === 'band' && (
            <BandInviteView
              band={band}
              allUserBands={cloudBands}
              members={members}
              presenceNowMs={presenceNowMs}
              effectiveRole={effectiveRole}
              isAuthenticated={isAuthenticated}
              isCloudMode={isCloudMode}
              userEmail={user?.email ?? null}
              userName={user?.displayName ?? null}
              userUid={user?.uid ?? null}
              authBusy={authBusy}
              pendingJoinCode={pendingJoinCode}
              onGoogleSignIn={handleGoogleSignIn}
              onSignOut={handleSignOut}
              onCreateNewBand={handleCreateNewCloudBand}
              onJoinByCode={handleJoinByCode}
              onSelectBand={(id) => {
                setActiveCloudBandId(id);
                handleSwitchTab('stage');
              }}
              onRegenerateInviteCode={handleRegenerateInviteCode}
              onUpdateMemberInstrument={handleUpdateMemberInstrument}
              onRemoveMember={handleRemoveMember}
              onAddDemoMember={handleAddDemoMember}
            />
          )}
        </Suspense>
      </main>

      {/* MOBILE BOTTOM TAB BAR (Spotify rule: active is crisp #FFFFFF, inactive is #B3B3B3, safe-area padded) */}
      {!hideShellChrome && (
        <nav
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#121212]/92 backdrop-blur-xl border-t border-white/10 pb-safe grid grid-cols-4"
          aria-label={t('nav.mobileAria')}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSwitchTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[56px] landscape-compact-nav transition-colors ${
                  active ? 'text-white font-bold' : 'text-[#B3B3B3] hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
