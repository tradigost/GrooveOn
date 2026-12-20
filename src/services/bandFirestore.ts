import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { getStoredLocale, translate } from '../i18n';
import type { Band, BandMember, LiveStageState, Setlist, Song } from '../types';
import {
  BandServiceError,
  classifyFirestoreJoinErrorCode,
  formatFirestoreJoinError,
  type BandServiceErrorCode,
} from '../utils/authErrors';
import { generateInviteCode, normalizeInviteCode } from '../utils/musicTheory';

export { BandServiceError, type BandServiceErrorCode };

function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  instrument = 'Elektro Gitar',
): Promise<{ displayName: string; instrument: string; bandIds: string[] }> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        displayName: String(data.displayName || displayName || 'Müzisyen'),
        instrument: String(data.instrument || instrument),
        bandIds: Array.isArray(data.bandIds) ? data.bandIds.map(String) : [],
      };
    }
    const safeName = sanitizeString(displayName || 'Müzisyen', 80) || 'Müzisyen';
    const safeInstrument = sanitizeString(instrument, 40) || 'Vokal';
    await setDoc(ref, {
      uid,
      displayName: safeName,
      instrument: safeInstrument,
      bandIds: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { displayName: safeName, instrument: safeInstrument, bandIds: [] };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function addBandToUserProfile(uid: string, bandId: string, displayName: string, instrument: string) {
  const path = `users/${uid}`;
  try {
    const profile = await ensureUserProfile(uid, displayName, instrument);
    const nextIds = Array.from(new Set([bandId, ...profile.bandIds])).slice(0, 20);
    await updateDoc(doc(db, 'users', uid), {
      bandIds: nextIds,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadUserBands(uid: string): Promise<Band[]> {
  const path = `users/${uid}`;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    const bandIdsFromProfile: string[] = userSnap.exists() && Array.isArray(userSnap.data().bandIds)
      ? userSnap.data().bandIds.map(String).slice(0, 20)
      : [];

    // Also query bands led by this user
    const leaderQuery = query(
      collection(db, 'bands'),
      where('leaderId', '==', uid),
      limit(20),
    );
    const leaderSnap = await getDocs(leaderQuery);
    const bandsMap = new Map<string, Band>();

    leaderSnap.forEach((docSnap) => {
      const d = docSnap.data();
      bandsMap.set(docSnap.id, {
        id: docSnap.id,
        name: String(d.name || 'Grubum'),
        leaderId: String(d.leaderId || ''),
        leaderName: String(d.leaderName || ''),
        inviteCode: String(d.inviteCode || ''),
        activeSetlistId: String(d.activeSetlistId || ''),
        liveState: d.liveState as LiveStageState,
      });
    });

    for (const bid of bandIdsFromProfile) {
      if (bandsMap.has(bid)) continue;
      try {
        const bSnap = await getDoc(doc(db, 'bands', bid));
        if (bSnap.exists()) {
          const d = bSnap.data();
          bandsMap.set(bSnap.id, {
            id: bSnap.id,
            name: String(d.name || 'Grup'),
            leaderId: String(d.leaderId || ''),
            leaderName: String(d.leaderName || ''),
            inviteCode: String(d.inviteCode || ''),
            activeSetlistId: String(d.activeSetlistId || ''),
            liveState: d.liveState as LiveStageState,
          });
        }
      } catch {
        // User may have been removed from a previous band; skip safely
      }
    }

    return Array.from(bandsMap.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudBand(params: {
  bandName: string;
  leaderName: string;
  instrument: string;
  initialSongs: Song[];
  initialSetlists: Setlist[];
}): Promise<Band> {
  const user = auth.currentUser;
  if (!user) throw new BandServiceError('not_signed_in');

  const bandId = makeDocId('band');
  const inviteCode = generateInviteCode('SHN');
  const safeBandName = sanitizeString(params.bandName || 'Yeni Grup', 80) || 'Yeni Grup';
  const safeLeaderName = sanitizeString(params.leaderName || user.displayName || 'Grup Lideri', 80) || 'Grup Lideri';
  const safeInstrument = sanitizeString(params.instrument || 'Elektro Gitar', 40) || 'Elektro Gitar';

  const firstSetlist = params.initialSetlists[0];
  const firstSongItem = firstSetlist?.items.find((i) => i.type === 'song');
  const secondSongItem = firstSetlist?.items.filter((i) => i.type === 'song')[1];

  const liveState: LiveStageState = {
    currentSongId: firstSongItem?.songId || params.initialSongs[0]?.id || '',
    nextSongId: secondSongItem?.songId || params.initialSongs[1]?.id || '',
    currentIndex: 0,
    isScrolling: false,
    scrollSpeed: 1.0,
    activeCue: '',
    cueType: 'none',
    cueTimestamp: 0,
  };

  const path = `bands/${bandId}`;
  try {
    await setDoc(doc(db, 'bands', bandId), {
      name: safeBandName,
      leaderId: user.uid,
      leaderName: safeLeaderName,
      inviteCode,
      activeSetlistId: firstSetlist?.id || '',
      liveState,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(db);

    // Leader member doc
    batch.set(doc(db, 'bands', bandId, 'members', user.uid), {
      uid: user.uid,
      displayName: safeLeaderName,
      role: 'leader',
      instrument: safeInstrument,
      inviteCode,
      isOnline: true,
      lastSeenAt: serverTimestamp(),
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Invite lookup doc
    batch.set(doc(db, 'invites', inviteCode), {
      bandId,
      bandName: safeBandName,
      leaderId: user.uid,
      createdAt: serverTimestamp(),
    });

    // Seed initial repertoire (bounded <= 10 docs)
    for (const song of params.initialSongs.slice(0, 10)) {
      batch.set(doc(db, 'bands', bandId, 'songs', song.id), {
        title: sanitizeString(song.title, 120),
        artist: sanitizeString(song.artist, 100),
        key: sanitizeString(song.key, 12),
        bpm: Math.min(260, Math.max(30, Math.round(song.bpm))),
        durationSec: Math.min(3600, Math.max(10, Math.round(song.durationSec))),
        capo: Math.min(12, Math.max(0, Math.round(song.capo))),
        category: sanitizeString(song.category, 40),
        stageNotes: sanitizeString(song.stageNotes, 500),
        content: song.content.slice(0, 25000),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Seed initial setlists (bounded <= 5 docs)
    for (const sl of params.initialSetlists.slice(0, 5)) {
      batch.set(doc(db, 'bands', bandId, 'setlists', sl.id), {
        name: sanitizeString(sl.name, 100),
        venue: sanitizeString(sl.venue, 100),
        date: sanitizeString(sl.date, 30),
        notes: sanitizeString(sl.notes, 500),
        items: sl.items.slice(0, 80),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await addBandToUserProfile(user.uid, bandId, safeLeaderName, safeInstrument);

    return {
      id: bandId,
      name: safeBandName,
      leaderId: user.uid,
      leaderName: safeLeaderName,
      inviteCode,
      activeSetlistId: firstSetlist?.id || '',
      liveState,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinBandByInviteCode(params: {
  inviteCode: string;
  displayName: string;
  instrument: string;
}): Promise<Band> {
  const user = auth.currentUser;
  if (!user) throw new BandServiceError('sign_in_to_join');

  const code = normalizeInviteCode(params.inviteCode);
  let bandId = '';
  let leaderId = '';
  try {
    const inviteSnap = await getDoc(doc(db, 'invites', code));
    if (!inviteSnap.exists()) {
      throw new BandServiceError('invalid_invite');
    }
    const inviteData = inviteSnap.data();
    bandId = String(inviteData.bandId || '');
    leaderId = String(inviteData.leaderId || '');
    if (!bandId) {
      throw new BandServiceError('invalid_invite');
    }
  } catch (error) {
    console.error('Invite lookup failed:', error);
    const errCode = classifyFirestoreJoinErrorCode(error);
    throw new BandServiceError(errCode, formatFirestoreJoinError(error, getStoredLocale()));
  }

  const memberRef = doc(db, 'bands', bandId, 'members', user.uid);
  const safeName = sanitizeString(params.displayName || user.displayName || 'Grup Üyesi', 80) || 'Grup Üyesi';
  const safeInstrument = sanitizeString(params.instrument || 'Vokal', 40) || 'Vokal';

  try {
    // Non-members cannot read /bands/{bandId}/members/{uid} before creating their doc
    // due to firestore.rules (canAccessBand requires existing membership or leader status).
    let alreadyMember = false;
    try {
      const existingMember = await getDoc(memberRef);
      alreadyMember = existingMember.exists();
    } catch {
      alreadyMember = false;
    }

    if (!alreadyMember) {
      const role = leaderId === user.uid ? 'leader' : 'member';
      await setDoc(memberRef, {
        uid: user.uid,
        displayName: safeName,
        role,
        instrument: safeInstrument,
        inviteCode: code,
        isOnline: true,
        lastSeenAt: serverTimestamp(),
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(memberRef, {
        isOnline: true,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await addBandToUserProfile(user.uid, bandId, safeName, safeInstrument);

    const bandSnap = await getDoc(doc(db, 'bands', bandId));
    if (!bandSnap.exists()) {
      throw new BandServiceError('band_not_found');
    }
    const d = bandSnap.data();
    return {
      id: bandSnap.id,
      name: String(d.name || 'Grup'),
      leaderId: String(d.leaderId || ''),
      leaderName: String(d.leaderName || ''),
      inviteCode: String(d.inviteCode || code),
      activeSetlistId: String(d.activeSetlistId || ''),
      liveState: d.liveState as LiveStageState,
    };
  } catch (error) {
    console.error('Band join failed:', error);
    const errCode = classifyFirestoreJoinErrorCode(error);
    throw new BandServiceError(errCode, formatFirestoreJoinError(error, getStoredLocale()));
  }
}

export function subscribeToBandWorkspace(
  bandId: string,
  callbacks: {
    onBand: (band: Band) => void;
    onSongs: (songs: Song[]) => void;
    onSetlists: (setlists: Setlist[]) => void;
    onMembers: (members: BandMember[]) => void;
    onError: (message: string) => void;
  },
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onSnapshot(
      doc(db, 'bands', bandId),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        callbacks.onBand({
          id: snap.id,
          name: String(d.name || ''),
          leaderId: String(d.leaderId || ''),
          leaderName: String(d.leaderName || ''),
          inviteCode: String(d.inviteCode || ''),
          activeSetlistId: String(d.activeSetlistId || ''),
          liveState: d.liveState as LiveStageState,
        });
      },
      (err) => {
        callbacks.onError(translate(getStoredLocale(), 'errors.liveConnectionLost'));
        handleFirestoreError(err, OperationType.GET, `bands/${bandId}`);
      },
    ),
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'bands', bandId, 'songs'), limit(150)),
      (snap) => {
        const list: Song[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            title: String(d.title || ''),
            artist: String(d.artist || ''),
            key: String(d.key || 'Am'),
            bpm: Number(d.bpm || 110),
            durationSec: Number(d.durationSec || 210),
            capo: Number(d.capo || 0),
            category: String(d.category || 'Türkçe Rock'),
            stageNotes: String(d.stageNotes || ''),
            content: String(d.content || ''),
            createdBy: String(d.createdBy || ''),
          });
        });
        callbacks.onSongs(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `bands/${bandId}/songs`);
      },
    ),
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'bands', bandId, 'setlists'), limit(50)),
      (snap) => {
        const list: Setlist[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            name: String(d.name || ''),
            venue: String(d.venue || ''),
            date: String(d.date || ''),
            notes: String(d.notes || ''),
            items: Array.isArray(d.items) ? d.items : [],
            createdBy: String(d.createdBy || ''),
          });
        });
        callbacks.onSetlists(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `bands/${bandId}/setlists`);
      },
    ),
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'bands', bandId, 'members'), limit(50)),
      (snap) => {
        const list: BandMember[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const lastSeenTs = d.lastSeenAt as { toMillis?: () => number } | undefined;
          list.push({
            uid: String(d.uid || docSnap.id),
            displayName: String(d.displayName || 'Müzisyen'),
            role: d.role === 'leader' ? 'leader' : 'member',
            instrument: String(d.instrument || 'Vokal'),
            inviteCode: String(d.inviteCode || ''),
            isOnline: Boolean(d.isOnline),
            lastSeenAtMs: typeof lastSeenTs?.toMillis === 'function' ? lastSeenTs.toMillis() : undefined,
          });
        });
        callbacks.onMembers(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `bands/${bandId}/members`);
      },
    ),
  );

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

export async function updateCloudLiveState(
  bandId: string,
  liveState: LiveStageState,
  activeSetlistId?: string,
) {
  const path = `bands/${bandId}`;
  try {
    const payload: Record<string, unknown> = {
      liveState: {
        currentSongId: sanitizeString(liveState.currentSongId, 128),
        nextSongId: sanitizeString(liveState.nextSongId, 128),
        currentIndex: Math.max(-1, Math.min(500, Math.round(liveState.currentIndex))),
        isScrolling: Boolean(liveState.isScrolling),
        scrollSpeed: Math.max(0.2, Math.min(4.0, Number(liveState.scrollSpeed) || 1.0)),
        activeCue: sanitizeString(liveState.activeCue, 80),
        cueType: liveState.cueType,
        cueTimestamp: Number(liveState.cueTimestamp) || 0,
      },
      updatedAt: serverTimestamp(),
    };
    if (activeSetlistId !== undefined) {
      payload.activeSetlistId = sanitizeString(activeSetlistId, 128);
    }
    await updateDoc(doc(db, 'bands', bandId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudSong(bandId: string, song: Song, isNew: boolean) {
  const user = auth.currentUser;
  if (!user) return;
  const songId = song.id || makeDocId('song');
  const path = `bands/${bandId}/songs/${songId}`;
  try {
    const base = {
      title: sanitizeString(song.title, 120),
      artist: sanitizeString(song.artist, 100),
      key: sanitizeString(song.key, 12),
      bpm: Math.min(260, Math.max(30, Math.round(song.bpm))),
      durationSec: Math.min(3600, Math.max(10, Math.round(song.durationSec))),
      capo: Math.min(12, Math.max(0, Math.round(song.capo))),
      category: sanitizeString(song.category, 40),
      stageNotes: sanitizeString(song.stageNotes, 500),
      content: song.content.slice(0, 25000),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(doc(db, 'bands', bandId, 'songs', songId), {
        ...base,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'bands', bandId, 'songs', songId), base);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCloudSong(bandId: string, songId: string) {
  const path = `bands/${bandId}/songs/${songId}`;
  try {
    await deleteDoc(doc(db, 'bands', bandId, 'songs', songId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudSetlist(bandId: string, setlist: Setlist, isNew: boolean) {
  const user = auth.currentUser;
  if (!user) return;
  const setlistId = setlist.id || makeDocId('setlist');
  const path = `bands/${bandId}/setlists/${setlistId}`;
  try {
    const base = {
      name: sanitizeString(setlist.name, 100),
      venue: sanitizeString(setlist.venue, 100),
      date: sanitizeString(setlist.date, 30),
      notes: sanitizeString(setlist.notes, 500),
      items: setlist.items.slice(0, 80),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(doc(db, 'bands', bandId, 'setlists', setlistId), {
        ...base,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'bands', bandId, 'setlists', setlistId), base);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCloudSetlist(bandId: string, setlistId: string) {
  const path = `bands/${bandId}/setlists/${setlistId}`;
  try {
    await deleteDoc(doc(db, 'bands', bandId, 'setlists', setlistId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function regenerateCloudInviteCode(band: Band): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new BandServiceError('not_signed_in');
  const newCode = generateInviteCode('SHN');
  const path = `bands/${band.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'bands', band.id), {
      inviteCode: newCode,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'invites', newCode), {
      bandId: band.id,
      bandName: band.name,
      leaderId: user.uid,
      createdAt: serverTimestamp(),
    });
    if (band.inviteCode) {
      batch.delete(doc(db, 'invites', band.inviteCode));
    }
    await batch.commit();
    return newCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudMemberInstrument(bandId: string, memberUid: string, instrument: string) {
  const path = `bands/${bandId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'bands', bandId, 'members', memberUid), {
      instrument: sanitizeString(instrument, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudMemberPresence(bandId: string, memberUid: string, isOnline: boolean) {
  const path = `bands/${bandId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'bands', bandId, 'members', memberUid), {
      isOnline: Boolean(isOnline),
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking heartbeat error (e.g. tab closing or member just removed)
  }
}

export async function removeCloudMember(bandId: string, memberUid: string) {
  const path = `bands/${bandId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'bands', bandId, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
