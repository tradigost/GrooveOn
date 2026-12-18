import { DEFAULT_PUBLIC_APP_URL } from '../theme/tokens';
import type { Song } from '../types';
import { extractChordLinePlacements, formatDuration } from './musicTheory';

export const MAX_SHARE_URL_ENCODED_LEN = 6000;

interface CompactSongPayload {
  t: string;
  a: string;
  k: string;
  b: number;
  d: number;
  p: number;
  c: string;
  n: string;
  x: string;
}

interface SongShareEnvelope {
  v: 1;
  kind: 'song';
  song: CompactSongPayload;
}

interface RepertoireShareEnvelope {
  v: 1;
  kind: 'repertoire';
  bandName: string;
  songs: CompactSongPayload[];
}

export interface ImportedSongBundle {
  kind: 'song' | 'repertoire' | 'chordpro';
  bandName?: string;
  songs: Song[];
}

function makeFreshSongId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `song-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function toCompactSong(song: Song): CompactSongPayload {
  return {
    t: song.title.slice(0, 120),
    a: song.artist.slice(0, 100),
    k: song.key.slice(0, 12),
    b: song.bpm,
    d: song.durationSec,
    p: song.capo,
    c: song.category.slice(0, 40),
    n: song.stageNotes.slice(0, 500),
    x: song.content.slice(0, 25000),
  };
}

export function sanitizeImportedSong(raw: unknown): Song | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const rawTitle = obj.title ?? obj.t;
  const title = typeof rawTitle === 'string' ? rawTitle.trim().slice(0, 120) : '';
  if (!title) return null;

  const rawArtist = obj.artist ?? obj.a;
  const artist =
    typeof rawArtist === 'string' && rawArtist.trim()
      ? rawArtist.trim().slice(0, 100)
      : 'Bilinmeyen Sanatçı';

  const rawKey = obj.key ?? obj.k;
  const key =
    typeof rawKey === 'string' && rawKey.trim()
      ? rawKey.trim().slice(0, 12)
      : 'Am';

  const rawBpm = Number(obj.bpm ?? obj.b ?? 110);
  const bpm = Number.isFinite(rawBpm) ? Math.min(260, Math.max(30, Math.round(rawBpm))) : 110;

  const rawDur = Number(obj.durationSec ?? obj.d ?? 210);
  const durationSec = Number.isFinite(rawDur)
    ? Math.min(3600, Math.max(10, Math.round(rawDur)))
    : 210;

  const rawCapo = Number(obj.capo ?? obj.p ?? 0);
  const capo = Number.isFinite(rawCapo) ? Math.min(12, Math.max(0, Math.round(rawCapo))) : 0;

  const rawCat = obj.category ?? obj.c;
  const category =
    typeof rawCat === 'string' && rawCat.trim()
      ? rawCat.trim().slice(0, 40)
      : 'Türkçe Rock';

  const rawNotes = obj.stageNotes ?? obj.n;
  const stageNotes = typeof rawNotes === 'string' ? rawNotes.trim().slice(0, 500) : '';

  const rawContent = obj.content ?? obj.x;
  const content = typeof rawContent === 'string' ? rawContent.slice(0, 25000) : '';

  return {
    id: makeFreshSongId(),
    title,
    artist,
    key,
    bpm,
    durationSec,
    capo,
    category,
    stageNotes,
    content,
    createdBy: 'imported',
  };
}

export function encodeSharePayload(payload: unknown): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeSharePayload<T = unknown>(encoded: string): T | null {
  try {
    const clean = encoded.trim();
    if (!clean) return null;
    const base64 = clean.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLen);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

export function buildSongShareLink(
  origin: string,
  song: Song,
): { url: string | null; tooLong: boolean } {
  const cleanOrigin = (origin || DEFAULT_PUBLIC_APP_URL).replace(/\/+$/, '');
  const envelope: SongShareEnvelope = {
    v: 1,
    kind: 'song',
    song: toCompactSong(song),
  };
  const encoded = encodeSharePayload(envelope);
  if (encoded.length > MAX_SHARE_URL_ENCODED_LEN) {
    return { url: null, tooLong: true };
  }
  return {
    url: `${cleanOrigin}/?importSong=${encodeURIComponent(encoded)}`,
    tooLong: false,
  };
}

export function buildRepertoireShareLink(
  origin: string,
  bandName: string,
  songs: Song[],
): { url: string | null; tooLong: boolean } {
  const cleanOrigin = (origin || DEFAULT_PUBLIC_APP_URL).replace(/\/+$/, '');
  const envelope: RepertoireShareEnvelope = {
    v: 1,
    kind: 'repertoire',
    bandName: bandName.trim().slice(0, 80) || 'GrooveOn Repertuarı',
    songs: songs.map(toCompactSong),
  };
  const encoded = encodeSharePayload(envelope);
  if (encoded.length > MAX_SHARE_URL_ENCODED_LEN) {
    return { url: null, tooLong: true };
  }
  return {
    url: `${cleanOrigin}/?importRepertoire=${encodeURIComponent(encoded)}`,
    tooLong: false,
  };
}

export function extractSharedImportFromUrl(rawUrl: string): ImportedSongBundle | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim(), DEFAULT_PUBLIC_APP_URL);
    const singleParam = parsed.searchParams.get('importSong');
    if (singleParam) {
      const decoded = decodeSharePayload<Record<string, unknown>>(singleParam);
      if (!decoded) return null;
      const candidate =
        decoded.kind === 'song' && decoded.song ? decoded.song : decoded;
      const sanitized = sanitizeImportedSong(candidate);
      return sanitized ? { kind: 'song', songs: [sanitized] } : null;
    }

    const repParam = parsed.searchParams.get('importRepertoire');
    if (repParam) {
      const decoded = decodeSharePayload<Record<string, unknown>>(repParam);
      if (!decoded || !Array.isArray(decoded.songs)) return null;
      const songs = decoded.songs
        .map(sanitizeImportedSong)
        .filter((s): s is Song => s !== null);
      if (songs.length === 0) return null;
      return {
        kind: 'repertoire',
        bandName: typeof decoded.bandName === 'string' ? decoded.bandName : undefined,
        songs,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function formatSongShareText(song: Song, shareUrl?: string | null): string {
  const header = `🎵 ${song.title} — ${song.artist}`;
  const meta = `Ton: ${song.key} · ${song.bpm} BPM · ${formatDuration(song.durationSec)}${
    song.capo > 0 ? ` · Kapo ${song.capo}` : ''
  }`;
  const notes = song.stageNotes ? `\nSahne Notu: ${song.stageNotes}` : '';
  const linkLine = shareUrl ? `\n\n📲 GrooveOn'a Tek Tıkla Ekle:\n${shareUrl}` : '';
  return `${header}\n${meta}${notes}\n\n${song.content}${linkLine}`;
}

export function formatRepertoireShareText(
  bandName: string,
  songs: Song[],
  shareUrl?: string | null,
): string {
  const cleanName = bandName.trim() || 'GrooveOn Grubu';
  const lines = songs.map(
    (s, idx) =>
      `${idx + 1}. ${s.title} — ${s.artist} (${s.key} · ${s.bpm} BPM · ${formatDuration(s.durationSec)})`,
  );
  const linkLine = shareUrl ? `\n\n📲 Repertuarı GrooveOn'a Ekle:\n${shareUrl}` : '';
  return `🎸 ${cleanName} — Repertuar (${songs.length} Şarkı)\n\n${lines.join('\n')}${linkLine}`;
}

export function serializeSongsExportJson(bandName: string, songs: Song[]): string {
  return JSON.stringify(
    {
      format: 'grooveon-repertoire-v1',
      bandName: bandName.trim() || 'GrooveOn',
      exportedAt: new Date().toISOString(),
      songs: songs.map((s) => ({
        title: s.title,
        artist: s.artist,
        key: s.key,
        bpm: s.bpm,
        durationSec: s.durationSec,
        capo: s.capo,
        category: s.category,
        stageNotes: s.stageNotes,
        content: s.content,
      })),
    },
    null,
    2,
  );
}

export function parseImportedTextOrJson(input: string): ImportedSongBundle | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1. GrooveOn share URL
  if (
    /^(https?:\/\/|grooveon:\/\/|\/\?|\?)/i.test(trimmed) ||
    trimmed.includes('importSong=') ||
    trimmed.includes('importRepertoire=')
  ) {
    const urlMatch = trimmed.match(/(https?:\/\/\S+|\/\?\S+|\?\S+)/);
    const extracted = extractSharedImportFromUrl(urlMatch ? urlMatch[1] : trimmed);
    if (extracted) return extracted;
  }

  // 2. JSON payload (array, envelope, or single song object)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        const songs = parsed.map(sanitizeImportedSong).filter((s): s is Song => s !== null);
        if (songs.length > 0) return { kind: 'repertoire', songs };
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj.songs)) {
          const songs = obj.songs
            .map(sanitizeImportedSong)
            .filter((s): s is Song => s !== null);
          if (songs.length > 0) {
            return {
              kind: 'repertoire',
              bandName: typeof obj.bandName === 'string' ? obj.bandName : undefined,
              songs,
            };
          }
        }
        const single = sanitizeImportedSong(obj.song ?? obj);
        if (single) return { kind: 'song', songs: [single] };
      }
    } catch {
      // Fall through to raw ChordPro text parsing
    }
  }

  // 3. Raw ChordPro text fallback
  const lines = trimmed.split(/\r?\n/);
  const firstPlain = lines.find((line) => {
    const t = line.trim();
    return (
      t &&
      !t.startsWith('#') &&
      !t.startsWith('>') &&
      !t.startsWith('[') &&
      !t.startsWith('{') &&
      !extractChordLinePlacements(line)
    );
  });
  const candidateTitle = firstPlain
    ? firstPlain.replace(/\*\*|\{[^:]+:|\}/g, '').trim().slice(0, 60)
    : '';
  const sanitized = sanitizeImportedSong({
    title: candidateTitle || 'Paylaşılan Şarkı',
    artist: 'Paylaşılan',
    key: 'Am',
    bpm: 110,
    durationSec: 210,
    capo: 0,
    category: 'Türkçe Rock',
    stageNotes: '',
    content: trimmed,
  });

  return sanitized ? { kind: 'chordpro', songs: [sanitized] } : null;
}
