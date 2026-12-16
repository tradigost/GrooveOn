import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { ListMusic, MessageCircle, Music, Radio, Users } from 'lucide-react';
import { auth, googleProvider } from './firebase';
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
import { SEED_BAND, SEED_MEMBERS, SEED_SETLISTS, SEED_SONGS } from './data/seedBandData';
import { PUBLIC_DOMAIN_EXAMPLE_SONG } from './data/songTemplates';
import type { Band, BandMember, BandRole, LiveStageState, NavTab, Setlist, Song } from './types';
import { generateInviteCode, isValidInviteCode, normalizeInviteCode } from './utils/musicTheory';
import { LiveStageView } from './components/LiveStageView';
import { RepertoireView } from './components/RepertoireView';
import { SetlistBuilderView } from './components/SetlistBuilderView';
import { BandInviteView } from './components/BandInviteView';

const DEMO_STORAGE_KEY = 'sahneakisi_demo_state_v3';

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
  const initialDemo = useMemo(() => loadDemoState(), []);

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

  // Navigation & URL Invite Code
  const [activeTab, setActiveTab] = useState<NavTab>('stage');
  const [pendingJoinCode, setPendingJoinCode] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string>('');
  const [presenceNowMs, setPresenceNowMs] = useState<number>(() => Date.now());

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

  // Detect ?join=INVITE_CODE in URL (WhatsApp invite arrival)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const joinParam = params.get('join');
    if (joinParam) {
      const normalized = normalizeInviteCode(joinParam);
      if (isValidInviteCode(normalized)) {
        setPendingJoinCode(normalized);
        setActiveTab('band');
      }
    }
  }, []);

  // Firebase Auth Readiness Gate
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
        await ensureUserProfile(nextUser.uid, nextUser.displayName || 'Müzisyen');
        const userBands = await loadUserBands(nextUser.uid);
        if (userBands.length > 0) {
          setCloudBands(userBands);
          setActiveCloudBandId(userBands[0].id);
        } else if (!pendingJoinCode) {
          // Bootstrap a first cloud band from current demo repertoire so the leader is ready immediately
          const created = await createCloudBand({
            bandName: demoBand.name,
            leaderName: nextUser.displayName || 'Grup Lideri',
            instrument: 'Elektro Gitar',
            initialSongs: demoSongs,
            initialSetlists: demoSetlists,
          });
          setCloudBands([created]);
          setActiveCloudBandId(created.id);
        }
      } catch (err) {
        console.error('Cloud band init error:', err);
        setAuthError('Bulut grubu yüklenirken bir sorun oluştu.');
      }
    });
    return unsub;
  }, [pendingJoinCode]);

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
      await signInWithPopup(auth, googleProvider);
      showToast('Google hesabı bağlandı — canlı bulut senkronizasyonu aktif.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Giriş tamamlanamadı.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Google ile giriş yapılamadı. Tarayıcı açılır pencere iznini kontrol edin.');
      }
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    showToast('Oturum kapatıldı — yerel demo moduna geçildi.');
  }

  async function handleCreateNewCloudBand(bandName: string, instrument: string) {
    if (!user) return;
    const created = await createCloudBand({
      bandName,
      leaderName: user.displayName || 'Grup Lideri',
      instrument,
      initialSongs: SEED_SONGS,
      initialSetlists: SEED_SETLISTS,
    });
    setCloudBands((prev) => [created, ...prev]);
    setActiveCloudBandId(created.id);
    showToast(`"${created.name}" grubu oluşturuldu!`);
  }

  async function handleJoinByCode(code: string, displayName: string, instrument: string) {
    const joined = await joinBandByInviteCode({
      inviteCode: code,
      displayName,
      instrument,
    });
    setCloudBands((prev) => {
      const exists = prev.some((b) => b.id === joined.id);
      return exists ? prev : [joined, ...prev];
    });
    setActiveCloudBandId(joined.id);
    setPendingJoinCode('');
    setActiveTab('stage');
    showToast(`"${joined.name}" canlı sahnesine bağlandın!`);
  }

  function handleUpdateLiveState(nextLiveState: LiveStageState) {
    if (isCloudMode && cloudBand) {
      setCloudBand({ ...cloudBand, liveState: nextLiveState });
      void updateCloudLiveState(cloudBand.id, nextLiveState);
    } else {
      setDemoBand((prev) => ({ ...prev, liveState: nextLiveState }));
    }
  }

  function handleSaveSong(song: Song, isNew: boolean) {
    if (isCloudMode && cloudBand) {
      void saveCloudSong(cloudBand.id, song, isNew);
    } else {
      setDemoSongs((prev) =>
        isNew ? [song, ...prev] : prev.map((s) => (s.id === song.id ? song : s)),
      );
    }
    showToast(isNew ? `"${song.title}" repertuara eklendi.` : `"${song.title}" güncellendi.`);
  }

  function handleDeleteSong(songId: string) {
    if (isCloudMode && cloudBand) {
      void deleteCloudSong(cloudBand.id, songId);
    } else {
      setDemoSongs((prev) => prev.filter((s) => s.id !== songId));
    }
    showToast('Şarkı repertuardan silindi.');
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
    showToast(`"${song.title}" aktif setliste eklendi.`);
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
    showToast('Setlist silindi.');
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
    showToast(`"${setlist.name}" sahneye aktarıldı.`);
  }

  async function handleRegenerateInviteCode() {
    if (isCloudMode && cloudBand) {
      const code = await regenerateCloudInviteCode(cloudBand);
      showToast(`Yeni davet kodu oluşturuldu: ${code}`);
    } else {
      const code = generateInviteCode('SHN');
      setDemoBand((prev) => ({ ...prev, inviteCode: code }));
      showToast(`Yeni davet kodu: ${code}`);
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
    showToast('Üye gruptan çıkarıldı.');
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

  const navItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'stage', label: 'Canlı Sahne', icon: Radio },
    { id: 'setlists', label: 'Setlistler', icon: ListMusic },
    { id: 'repertoire', label: 'Repertuar', icon: Music },
    { id: 'band', label: 'Grup & Davet', icon: Users },
  ];

  return (
    <div className="h-dvh flex flex-col bg-[#0A0B0E] text-[#F4F5F7] overflow-hidden">
      {/* TOP BAR CONTRACT: Strictly 3 zones separated by gap-8 */}
      <header className="h-12 md:h-14 shrink-0 px-4 lg:px-8 bg-[#0E1015] border-b border-white/8 flex items-center justify-between gap-8 z-30">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('stage')}
          className="font-display text-lg font-bold tracking-tight text-white hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
        >
          SahneAkışı
        </button>

        {/* Zone 2: 4 clean single-line text nav links (Desktop) */}
        <nav className="hidden md:flex items-center gap-7 h-full" aria-label="Ana gezinme">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-amber-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('band')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-emerald-500 hover:bg-emerald-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp Davet
          </button>
        </div>
      </header>

      {/* Non-intrusive inline feedback banners */}
      {authError && (
        <div role="alert" className="px-4 lg:px-8 py-2 bg-rose-500/15 border-b border-rose-500/30 text-xs text-rose-200 flex items-center justify-between">
          <span>{authError}</span>
          <button type="button" onClick={() => setAuthError('')} className="underline ml-4">
            Kapat
          </button>
        </div>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 md:bottom-5 right-4 z-50 bg-[#1B1F29] border border-amber-500/40 text-amber-200 text-xs font-medium px-4 py-2.5 rounded-lg shadow-xl"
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
            onToggleDemoRole={setDemoRolePreview}
            onUpdateLiveState={handleUpdateLiveState}
            onOpenSetlists={() => setActiveTab('setlists')}
          />
        )}

        {activeTab === 'repertoire' && (
          <RepertoireView
            songs={songs}
            activeSetlist={activeSetlist}
            effectiveRole={effectiveRole}
            onSaveSong={handleSaveSong}
            onDeleteSong={handleDeleteSong}
            onAddSongToActiveSetlist={handleAddSongToActiveSetlist}
            onPlaySongNow={handlePlaySongNow}
          />
        )}

        {activeTab === 'setlists' && (
          <SetlistBuilderView
            setlists={setlists}
            activeSetlistId={band.activeSetlistId}
            songs={songs}
            effectiveRole={effectiveRole}
            onSaveSetlist={handleSaveSetlist}
            onDeleteSetlist={handleDeleteSetlist}
            onActivateSetlistForStage={handleActivateSetlistForStage}
            onOpenRepertoire={() => setActiveTab('repertoire')}
            onPreviewExampleSong={() => {
              const existing = songs.find((s) => s.id === PUBLIC_DOMAIN_EXAMPLE_SONG.id);
              if (!existing) {
                handleSaveSong(PUBLIC_DOMAIN_EXAMPLE_SONG, true);
              }
              handlePlaySongNow(existing ?? PUBLIC_DOMAIN_EXAMPLE_SONG);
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
              setActiveTab('stage');
            }}
            onRegenerateInviteCode={handleRegenerateInviteCode}
            onUpdateMemberInstrument={handleUpdateMemberInstrument}
            onRemoveMember={handleRemoveMember}
            onAddDemoMember={handleAddDemoMember}
          />
        )}
      </main>

      {/* MOBILE BOTTOM TAB BAR (h-14 = 56px; top 48px + bottom 56px = 104px = 12.3% of 844px <= 15% cap) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 h-14 z-40 bg-[#0E1015]/95 backdrop-blur-md border-t border-white/8 grid grid-cols-4"
        aria-label="Mobil alt gezinme"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                active ? 'text-amber-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
