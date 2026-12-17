import type {
  ParsedLine,
  ParsedChordToken,
  SetlistItem,
  Song,
  StageTextColor,
  StyledTextSegment,
} from '../types';

export const STAGE_TEXT_COLORS: Record<
  StageTextColor,
  { label: string; hex: string; aliases: string[] }
> = {
  green: { label: 'Yeşil', hex: '#1ED760', aliases: ['green', 'yeşil', 'yesil'] },
  yellow: { label: 'Sarı', hex: '#FFD43B', aliases: ['yellow', 'sarı', 'sari'] },
  amber: { label: 'Turuncu', hex: '#FFA42B', aliases: ['amber', 'turuncu', 'orange'] },
  red: { label: 'Kırmızı', hex: '#F15E6C', aliases: ['red', 'kırmızı', 'kirmizi'] },
  blue: { label: 'Mavi', hex: '#539DF5', aliases: ['blue', 'mavi'] },
  purple: { label: 'Mor', hex: '#C084FC', aliases: ['purple', 'mor'] },
  pink: { label: 'Pembe', hex: '#F472B6', aliases: ['pink', 'pembe'] },
  cyan: { label: 'Turkuaz', hex: '#22D3EE', aliases: ['cyan', 'turkuaz'] },
};

const COLOR_ALIAS_MAP: Record<string, StageTextColor> = Object.entries(STAGE_TEXT_COLORS).reduce(
  (acc, [key, meta]) => {
    acc[key] = key as StageTextColor;
    for (const alias of meta.aliases) {
      acc[alias.toLocaleLowerCase('tr')] = key as StageTextColor;
      acc[alias.toLowerCase()] = key as StageTextColor;
    }
    return acc;
  },
  {} as Record<string, StageTextColor>,
);

export function resolveStageColor(name: string): StageTextColor | null {
  const cleaned = name.trim();
  if (!cleaned) return null;
  return (
    COLOR_ALIAS_MAP[cleaned.toLocaleLowerCase('tr')] ||
    COLOR_ALIAS_MAP[cleaned.toLowerCase()] ||
    null
  );
}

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
 * Parses an in-song pause / solo hold directive such as:
 * - `{pause:16 | Gitar Solosu}`
 * - `{dur:12 | Davul Solosu}`
 * - `[DUR:16s | Solo]`
 * - `[SOLO:16s | Elektro Gitar]`
 */
export function parsePauseDirective(
  trimmedLine: string,
): { durationSec: number; label: string } | null {
  const braceMatch = trimmedLine.match(
    /^\{\s*(?:pause|dur|duru[sş]|solo)\s*:\s*(\d{1,3})\s*(?:s|sn|sec)?(?:\s*\|\s*(.+?))?\s*\}$/i,
  );
  if (braceMatch) {
    const sec = Math.min(300, Math.max(1, parseInt(braceMatch[1], 10)));
    const label = braceMatch[2]?.trim() || 'Solo / Duruş';
    return { durationSec: sec, label };
  }

  const bracketMatch = trimmedLine.match(
    /^\[\s*(pause|dur|duru[sş]|solo)\s*:\s*(\d{1,3})\s*(?:s|sn|sec)?(?:\s*\|\s*(.+?))?\s*\]$/i,
  );
  if (bracketMatch) {
    const kind = bracketMatch[1].toLowerCase();
    const sec = Math.min(300, Math.max(1, parseInt(bracketMatch[2], 10)));
    const defaultLabel = kind === 'solo' ? 'Solo' : 'Solo / Duruş';
    const label = bracketMatch[3]?.trim() || defaultLabel;
    return { durationSec: sec, label };
  }

  return null;
}

function isSectionHeaderLine(trimmed: string): string | null {
  // Never treat styled color lines like {sarı:Vurgu} as section headers
  const colorPrefixMatch = trimmed.match(/^\{([a-zA-ZçğıöşüÇĞİÖŞÜ]+):/);
  if (colorPrefixMatch && resolveStageColor(colorPrefixMatch[1])) {
    return null;
  }

  const sectionMatch =
    trimmed.match(/^\{(.+)\}$/) ||
    trimmed.match(/^\[([^\]]+)\]$/) ||
    trimmed.match(/^([A-ZÇĞİÖŞÜa-zçğıöşü0-9\s]{2,28}):$/);

  if (!sectionMatch) return null;
  const inner = sectionMatch[1].trim();
  const looksLikeChord = /^[A-G](#|b)?(m|maj|min|dim|aug|sus|add)?[0-9]*(\/[A-G](#|b)?)?$/.test(
    inner,
  );
  return looksLikeChord ? null : inner;
}

function appendCharToToken(
  token: ParsedChordToken,
  ch: string,
  bold: boolean,
  color: StageTextColor | undefined,
) {
  token.lyric += ch;
  if (!token.segments) {
    token.segments = [];
  }
  const last = token.segments[token.segments.length - 1];
  if (last && Boolean(last.bold) === bold && last.color === color) {
    last.text += ch;
  } else {
    const seg: StyledTextSegment = { text: ch };
    if (bold) seg.bold = true;
    if (color) seg.color = color;
    token.segments.push(seg);
  }
}

function parseStyledChordLine(line: string, transposeSemitones: number): ParsedChordToken[] {
  const tokens: ParsedChordToken[] = [];
  const colorStack: StageTextColor[] = [];
  let bold = false;
  let i = 0;

  const ensureToken = () => {
    if (tokens.length === 0) {
      tokens.push({ chord: null, lyric: '', segments: [] });
    }
    return tokens[tokens.length - 1];
  };

  while (i < line.length) {
    // Bold marker: **...**
    if (line[i] === '*' && line[i + 1] === '*') {
      if (bold) {
        bold = false;
        i += 2;
        continue;
      }
      if (line.indexOf('**', i + 2) !== -1) {
        bold = true;
        i += 2;
        continue;
      }
    }

    // Color span opener: {color:...}
    if (line[i] === '{') {
      const rest = line.slice(i);
      const openMatch = rest.match(/^\{([a-zA-ZçğıöşüÇĞİÖŞÜ]+):/);
      if (openMatch) {
        const resolved = resolveStageColor(openMatch[1]);
        const afterColonIdx = i + openMatch[0].length;
        if (resolved && line.indexOf('}', afterColonIdx) !== -1) {
          colorStack.push(resolved);
          i = afterColonIdx;
          continue;
        }
      }
    }

    // Color span closer: }
    if (line[i] === '}' && colorStack.length > 0) {
      colorStack.pop();
      i += 1;
      continue;
    }

    // Inline chord bracket: [Am], [F#m7/C#]
    if (line[i] === '[') {
      const closeBracket = line.indexOf(']', i + 1);
      if (closeBracket !== -1) {
        const rawChord = line.slice(i + 1, closeBracket).trim();
        const chord = transposeChord(rawChord, transposeSemitones);
        tokens.push({ chord, lyric: '', segments: [] });
        i = closeBracket + 1;
        continue;
      }
    }

    const tok = ensureToken();
    appendCharToToken(tok, line[i], bold, colorStack[colorStack.length - 1]);
    i += 1;
  }

  return tokens;
}

/**
 * Permanently transposes all inline chords in a ChordPro song body while keeping
 * comments, pause/solo directives, section headers, and text styling untouched.
 */
export function transposeChordProContent(content: string, semitones: number): string {
  if (!content || semitones === 0) return content;

  return content
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#') || trimmed.startsWith('>')) return line;
      if (parsePauseDirective(trimmed)) return line;
      if (isSectionHeaderLine(trimmed)) return line;

      return line.replace(/\[([^\]]+)\]/g, (_, rawChord: string) => {
        return `[${transposeChord(rawChord, semitones)}]`;
      });
    })
    .join('\n');
}

/**
 * Parses ChordPro-style content into structured lines with transposed chords,
 * styled text (`**bold**`, `{color:text}`), and solo/pause countdown directives.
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

    // Adjustable solo / pause hold directive
    const pause = parsePauseDirective(trimmed);
    if (pause) {
      return {
        type: 'pause',
        text: pause.label,
        tokens: [],
        pauseDurationSec: pause.durationSec,
        pauseLabel: pause.label,
      };
    }

    // Section header like {Nakarat}, [NAKARAT], or "Nakarat:"
    const sectionLabel = isSectionHeaderLine(trimmed);
    if (sectionLabel) {
      return {
        type: 'section',
        text: sectionLabel,
        tokens: [],
      };
    }

    const tokens = parseStyledChordLine(line, transposeSemitones);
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

export const SCROLL_SPEED_STEPS = [
  0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6, 1.8, 2.0, 2.2, 2.4, 2.6, 2.8,
  3.0,
] as const;

export function stepScrollSpeed(current: number, direction: -1 | 1): number {
  const safe = Number.isFinite(current) ? current : 1.0;
  let closestIdx = 0;
  let minDiff = Infinity;
  for (let i = 0; i < SCROLL_SPEED_STEPS.length; i += 1) {
    const diff = Math.abs(SCROLL_SPEED_STEPS[i] - safe);
    if (diff < minDiff) {
      minDiff = diff;
      closestIdx = i;
    }
  }
  const nextIdx = Math.min(SCROLL_SPEED_STEPS.length - 1, Math.max(0, closestIdx + direction));
  return SCROLL_SPEED_STEPS[nextIdx];
}

export function formatScrollSpeed(speed: number): string {
  const safe = Math.min(3.0, Math.max(0.1, Number.isFinite(speed) ? speed : 1.0));
  const rounded = Math.round(safe * 100) / 100;
  return Math.round(rounded * 100) % 10 === 0 ? `${rounded.toFixed(1)}x` : `${rounded.toFixed(2)}x`;
}

/**
 * Computes auto-scroll pixels per second based on song duration, BPM, and user speed multiplier.
 */
export function computeScrollVelocityPxPerSec(bpm: number, speedMultiplier: number): number {
  const clampedBpm = Math.min(220, Math.max(50, bpm || 110));
  const clampedSpeed = Math.min(3.5, Math.max(0.1, speedMultiplier || 1));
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
