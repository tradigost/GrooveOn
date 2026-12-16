import type { ParsedLine, ParsedChordToken, SetlistItem, Song } from '../types';

const SHARP_SCALE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_SCALE = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

/**
 * Transposes a single chord symbol (including minor, 7th, sus, and slash chords like C/G or F#m7/C#)
 * by `semitones` (-12 to +12).
 */
export function transposeChord(chord: string, semitones: number): string {
  const trimmed = chord.trim();
  if (!trimmed || semitones === 0) return trimmed;

  const shiftNote = (root: string, preferFlat: boolean): string => {
    const idx = NOTE_TO_SEMITONE[root];
    if (idx === undefined) return root;
    const nextIdx = ((idx + semitones) % 12 + 12) % 12;
    return preferFlat ? FLAT_SCALE[nextIdx] : SHARP_SCALE[nextIdx];
  };

  // Split slash chords (e.g., Am7/G -> Am7 + / + G)
  const parts = trimmed.split('/');
  const preferFlat = trimmed.includes('b');

  const transposedParts = parts.map((part) => {
    const match = part.match(/^([A-G](?:#|b)?)(.*)$/);
    if (!match) return part;
    const [, root, suffix] = match;
    return `${shiftNote(root, preferFlat)}${suffix}`;
  });

  return transposedParts.join('/');
}

/**
 * Transposes a musical key label (e.g. "Am", "F#m", "Bb") by `semitones`.
 */
export function transposeKey(key: string, semitones: number): string {
  return transposeChord(key, semitones);
}

/**
 * Parses ChordPro-style content into structured lines with transposed chords.
 * Supports:
 * - Section headers: [Giriş], [Nakarat], [Verse 1], [Solo], or lines ending with ':' like "Nakarat:"
 * - Comments / Stage cues inside lyrics: # Davul burada girer
 * - Inline chords: [Am]Her şeyi yak [F]beni de yak
 */
export function parseChordPro(content: string, transposeSemitones = 0): ParsedLine[] {
  if (!content.trim()) return [];

  const rawLines = content.replace(/\r\n/g, '\n').split('\n');

  return rawLines.map((rawLine): ParsedLine => {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      return { type: 'empty', text: '', tokens: [] };
    }

    const trimmed = line.trim();

    // Stage comment line starting with # or >
    if (trimmed.startsWith('#') || trimmed.startsWith('>')) {
      return {
        type: 'comment',
        text: trimmed.replace(/^[#>]\s*/, ''),
        tokens: [],
      };
    }

    // Section header like {Nakarat} or [NAKARAT] (when the entire line is one non-chord bracketed label) or "Nakarat:"
    const sectionMatch = trimmed.match(/^\{(.+)\}$/) || trimmed.match(/^\[([^\]]+)\]$/) || trimmed.match(/^([A-ZÇĞİÖŞÜa-zçğıöşü0-9\s]{2,28}):$/);
    if (sectionMatch) {
      const inner = sectionMatch[1].trim();
      const looksLikeChord = /^[A-G](#|b)?(m|maj|min|dim|aug|sus|add)?[0-9]*(\/[A-G](#|b)?)?$/.test(inner);
      if (!looksLikeChord) {
        return {
          type: 'section',
          text: inner,
          tokens: [],
        };
      }
    }

    // Parse inline [Chord]Lyric tokens
    const tokens: ParsedChordToken[] = [];
    const regex = /\[([^\]]+)\]/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        const leadingText = line.slice(lastIndex, match.index);
        if (tokens.length === 0) {
          tokens.push({ chord: null, lyric: leadingText });
        } else {
          tokens[tokens.length - 1].lyric += leadingText;
        }
      }
      const rawChord = match[1].trim();
      const chord = transposeChord(rawChord, transposeSemitones);
      tokens.push({ chord, lyric: '' });
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < line.length) {
      const trailing = line.slice(lastIndex);
      if (tokens.length === 0) {
        tokens.push({ chord: null, lyric: trailing });
      } else {
        tokens[tokens.length - 1].lyric += trailing;
      }
    }

    const plainText = tokens.map((t) => t.lyric).join('');
    return {
      type: 'lyric',
      text: plainText,
      tokens,
    };
  });
}

/**
 * Formats seconds into mm:ss (e.g., 215 -> "3:35") or hh:mm:ss when >= 1 hour.
 */
export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return `${hours} sa ${minutes} dk`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Formats total gig duration for setlist headers (e.g., "42 dk" or "1 sa 15 dk").
 */
export function formatSetlistTotalDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const totalMinutes = Math.round(safe / 60);
  if (totalMinutes < 60) {
    return `${totalMinutes} dk`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} sa ${mins} dk` : `${hours} sa`;
}

/**
 * Calculates aggregate setlist statistics: total duration, song count, break count, average BPM.
 */
export function calculateSetlistStats(
  items: SetlistItem[],
  songsById: Record<string, Song>,
): {
  totalSeconds: number;
  songCount: number;
  breakCount: number;
  averageBpm: number;
  energyProfile: number[];
} {
  let totalSeconds = 0;
  let songCount = 0;
  let breakCount = 0;
  let bpmSum = 0;
  const energyProfile: number[] = [];

  for (const item of items) {
    if (item.type === 'break') {
      breakCount += 1;
      totalSeconds += Math.max(0, item.durationSec || 0);
      energyProfile.push(0);
    } else {
      const song = songsById[item.songId];
      songCount += 1;
      const dur = song ? song.durationSec : item.durationSec || 210;
      totalSeconds += dur;
      if (song && song.bpm > 0) {
        bpmSum += song.bpm;
        energyProfile.push(song.bpm);
      } else {
        energyProfile.push(100);
      }
    }
  }

  const averageBpm = songCount > 0 ? Math.round(bpmSum / songCount) : 0;
  return {
    totalSeconds,
    songCount,
    breakCount,
    averageBpm,
    energyProfile,
  };
}

/**
 * Computes auto-scroll pixels per second based on song duration, BPM, and user speed multiplier.
 */
export function computeScrollVelocityPxPerSec(bpm: number, speedMultiplier: number): number {
  const clampedBpm = Math.min(220, Math.max(50, bpm || 110));
  const clampedSpeed = Math.min(3.5, Math.max(0.2, speedMultiplier || 1));
  // Baseline ~28 px/sec at 110 BPM, scaling gently with tempo and speed multiplier
  const basePx = 14 + (clampedBpm / 110) * 16;
  return Math.round(basePx * clampedSpeed * 10) / 10;
}

/**
 * Generates a clean, readable uppercase band invite code like "SHN-7K4M".
 */
export function generateInviteCode(prefix = 'SHN'): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 5; i += 1) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `${prefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)}-${suffix}`;
}

/**
 * Normalizes and validates an invite code matching the Firestore blueprint regex ^[A-Z0-9-]+$.
 */
export function normalizeInviteCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
}

export function isValidInviteCode(code: string): boolean {
  return /^[A-Z0-9-]{6,16}$/.test(code);
}

/**
 * Builds the direct join URL and WhatsApp deep link (`https://wa.me/?text=...`) for band invitations.
 */
export function buildWhatsAppInvite(params: {
  origin: string;
  bandName: string;
  leaderName: string;
  inviteCode: string;
}): { joinUrl: string; whatsappUrl: string; messageText: string } {
  const cleanOrigin = params.origin.replace(/\/+$/, '');
  const code = normalizeInviteCode(params.inviteCode);
  const joinUrl = `${cleanOrigin}/?join=${encodeURIComponent(code)}`;
  const messageText =
    `🎸 ${params.bandName} — Canlı Sahne Daveti\n\n` +
    `${params.leaderName} seni SahneAkışı canlı repertuar odasına davet etti.\n` +
    `Sahnede çalan şarkıyı, akorları ve kayan sözleri anlık takip etmek için tıkla:\n\n` +
    `🔗 Katıl: ${joinUrl}\n` +
    `🔑 Davet Kodu: ${code}`;

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(messageText)}`;
  return { joinUrl, whatsappUrl, messageText };
}

/**
 * Computes BPM from an array of tap timestamps (in milliseconds).
 */
export function calculateTapBpm(tapTimestamps: number[]): number | null {
  if (tapTimestamps.length < 2) return null;
  const recent = tapTimestamps.slice(-6);
  let intervalSum = 0;
  let validCount = 0;
  for (let i = 1; i < recent.length; i += 1) {
    const diff = recent[i] - recent[i - 1];
    if (diff >= 200 && diff <= 2000) {
      intervalSum += diff;
      validCount += 1;
    }
  }
  if (validCount === 0) return null;
  const avgMs = intervalSum / validCount;
  return Math.min(240, Math.max(40, Math.round(60000 / avgMs)));
}

/**
 * Parses mm:ss duration input into seconds.
 */
export function parseDurationInput(input: string): number {
  const clean = input.trim();
  if (!clean) return 210;
  if (clean.includes(':')) {
    const [mStr, sStr] = clean.split(':');
    const mins = parseInt(mStr, 10);
    const secs = parseInt(sStr, 10);
    if (!Number.isNaN(mins) && !Number.isNaN(secs)) {
      return Math.max(10, Math.min(3600, mins * 60 + Math.min(59, Math.max(0, secs))));
    }
  }
  const numeric = parseInt(clean, 10);
  if (!Number.isNaN(numeric)) {
    return Math.max(10, Math.min(3600, numeric));
  }
  return 210;
}
