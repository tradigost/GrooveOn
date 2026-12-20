import type { Locale } from '../i18n/types';
import type {
  ParsedLine,
  ParsedChordToken,
  SetlistItem,
  Song,
  SongScrollMode,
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
  locale: Locale = 'tr',
): { durationSec: number; label: string } | null {
  const defaultPauseLabel = locale === 'en' ? 'Solo / Pause' : 'Solo / Duruş';

  const braceMatch = trimmedLine.match(
    /^\{\s*(?:pause|dur|duru[sş]|solo)\s*:\s*(\d{1,3})\s*(?:s|sn|sec)?(?:\s*\|\s*(.+?))?\s*\}$/i,
  );
  if (braceMatch) {
    const sec = Math.min(300, Math.max(1, parseInt(braceMatch[1], 10)));
    const label = braceMatch[2]?.trim() || defaultPauseLabel;
    return { durationSec: sec, label };
  }

  const bracketMatch = trimmedLine.match(
    /^\[\s*(pause|dur|duru[sş]|solo)\s*:\s*(\d{1,3})\s*(?:s|sn|sec)?(?:\s*\|\s*(.+?))?\s*\]$/i,
  );
  if (bracketMatch) {
    const kind = bracketMatch[1].toLowerCase();
    const sec = Math.min(300, Math.max(1, parseInt(bracketMatch[2], 10)));
    const defaultLabel = kind === 'solo' ? 'Solo' : defaultPauseLabel;
    const label = bracketMatch[3]?.trim() || defaultLabel;
    return { durationSec: sec, label };
  }

  return null;
}

/**
 * Parses an embedded song flow/speed metadata directive such as:
 * - `{flow:duration}` / `{akis:sure}`
 * - `{speed:0.35}` / `{hiz:0.35}`
 */
export function parseFlowMetaDirective(
  trimmedLine: string,
): { scrollMode?: SongScrollMode; scrollSpeed?: number } | null {
  const flowMatch = trimmedLine.match(
    /^\{\s*(?:flow|akis|akış)\s*:\s*(duration|auto|sure|süre|otomatik|manual|manuel)\s*\}$/i,
  );
  if (flowMatch) {
    const raw = flowMatch[1].toLocaleLowerCase('tr');
    const mode: SongScrollMode =
      raw === 'manual' || raw === 'manuel' ? 'manual' : 'duration';
    return { scrollMode: mode };
  }

  const speedMatch = trimmedLine.match(
    /^\{\s*(?:speed|hiz|hız)\s*:\s*([0-9]+(?:[.,][0-9]+)?)\s*x?\s*\}$/i,
  );
  if (speedMatch) {
    const num = parseFloat(speedMatch[1].replace(',', '.'));
    if (Number.isFinite(num)) {
      const clamped = Math.min(3.0, Math.max(0.1, Math.round(num * 100) / 100));
      return { scrollSpeed: clamped };
    }
  }

  return null;
}

/**
 * Extracts `{flow:...}` and `{speed:...}` metadata lines from `song.content`,
 * returning clean editable text alongside the resolved settings.
 */
export function extractSongFlowMeta(content: string): {
  scrollMode: SongScrollMode;
  scrollSpeed: number | null;
  cleanContent: string;
} {
  let scrollMode: SongScrollMode = 'manual';
  let scrollSpeed: number | null = null;
  const keptLines: string[] = [];

  for (const line of content.replace(/\r\n/g, '\n').split('\n')) {
    const meta = parseFlowMetaDirective(line.trim());
    if (meta) {
      if (meta.scrollMode) scrollMode = meta.scrollMode;
      if (meta.scrollSpeed !== undefined) scrollSpeed = meta.scrollSpeed;
      continue;
    }
    keptLines.push(line);
  }

  // Trim leading blank lines left behind after stripping metadata header
  while (keptLines.length > 0 && keptLines[0].trim() === '' && content.trim() !== '') {
    keptLines.shift();
  }

  return {
    scrollMode,
    scrollSpeed,
    cleanContent: keptLines.join('\n'),
  };
}

/**
 * Embeds flow mode and per-song default scroll speed into ChordPro content
 * without requiring extra top-level Firestore fields.
 */
export function embedSongFlowMeta(
  rawContent: string,
  meta: { scrollMode: SongScrollMode; scrollSpeed: number | null },
): string {
  const { cleanContent } = extractSongFlowMeta(rawContent);
  const headerLines: string[] = [];

  if (meta.scrollMode === 'duration') {
    headerLines.push('{flow:duration}');
  }

  if (meta.scrollSpeed !== null && Number.isFinite(meta.scrollSpeed)) {
    const rounded = Math.min(3.0, Math.max(0.1, Math.round(meta.scrollSpeed * 100) / 100));
    if (rounded !== 1.0 || meta.scrollMode === 'duration') {
      headerLines.push(`{speed:${rounded}}`);
    }
  }

  if (headerLines.length === 0) return cleanContent;
  return cleanContent ? `${headerLines.join('\n')}\n${cleanContent}` : headerLines.join('\n');
}

function isSectionHeaderLine(trimmed: string): string | null {
  if (parsePauseDirective(trimmed) || parseFlowMetaDirective(trimmed)) {
    return null;
  }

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

const CHORD_TOKEN_RE =
  /^[A-G](?:#|b|♯|♭)?(?:maj|min|m|M(?=[0-9])|dim|aug|sus(?:2|4)?|°|ø|\+)?(?:[0-9]{1,2})?(?:add(?:2|4|6|9|11|13)|sus(?:2|4)?|maj[0-9]*|min[0-9]*|dim[0-9]*|aug[0-9]*|alt|[b#♯♭+-][0-9]+|[+°ø])*(?:\([A-Za-z0-9#b♯♭+,/°ø-]+\))?(?:\/(?:9|[A-G](?:#|b|♯|♭)?))?$/;

export function isChordToken(token: string): boolean {
  let cleaned = token.trim().replace(/,$/, '');
  if (!cleaned || cleaned.length > 20) return false;
  if (/^N\.?C\.?$/i.test(cleaned)) return true;
  if (cleaned.startsWith('(') && cleaned.endsWith(')') && cleaned.length > 2) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return CHORD_TOKEN_RE.test(cleaned);
}

function expandTabs(line: string, tabWidth = 4): string {
  if (!line.includes('\t')) return line;
  let out = '';
  let col = 0;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '\t') {
      const spaces = tabWidth - (col % tabWidth);
      out += ' '.repeat(spaces);
      col += spaces;
    } else {
      out += ch;
      col += 1;
    }
  }
  return out;
}

const CHORD_LINE_SEPARATORS_RE = /^(?:\||\/|-|–|—|•|\(x\d+\)|x\d+)$/i;

export function extractChordLinePlacements(rawLine: string): {
  chords: Array<{ col: number; chord: string }>;
  isBracketed: boolean;
} | null {
  const expanded = expandTabs(rawLine);
  const trimmed = expanded.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('#') || trimmed.startsWith('>')) return null;
  if (parsePauseDirective(trimmed) || parseFlowMetaDirective(trimmed)) return null;
  if (isSectionHeaderLine(trimmed)) return null;

  // Case 1: Bracket-only chord line such as "[Am]   [F]   [C]   [G]"
  if (trimmed.includes('[')) {
    const bracketPlacements: Array<{ col: number; chord: string }> = [];
    const leftover = expanded.replace(/\[([^\]]+)\]/g, (full, inner: string, offset: number) => {
      const candidate = inner.trim();
      if (isChordToken(candidate)) {
        bracketPlacements.push({ col: offset, chord: candidate });
        return ' '.repeat(full.length);
      }
      return full;
    });
    if (
      bracketPlacements.length > 0 &&
      leftover.replace(/[\s|/\-–—•]/g, '').length === 0
    ) {
      return { chords: bracketPlacements, isBracketed: true };
    }
    return null;
  }

  // Never treat styled lines (**bold** / {color:...}) as bare chord-only rows
  if (trimmed.includes('{') || trimmed.includes('*')) {
    return null;
  }

  // Case 2: Unbracketed chord-over-lyric row such as "Am       F    C/G   G" or "| Am | Dm |"
  const unbracketed: Array<{ col: number; chord: string }> = [];
  const tokenRegex = /[^|\s]+/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(expanded)) !== null) {
    const rawTok = match[0];
    if (CHORD_LINE_SEPARATORS_RE.test(rawTok)) continue;
    const cleanTok = rawTok.replace(/,$/, '');
    if (!isChordToken(cleanTok)) {
      return null;
    }
    unbracketed.push({ col: match.index, chord: cleanTok });
  }

  return unbracketed.length > 0 ? { chords: unbracketed, isBracketed: false } : null;
}

function isPlainLyricPairCandidate(rawLine: string): boolean {
  const trimmed = rawLine.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#') || trimmed.startsWith('>')) return false;
  if (parsePauseDirective(trimmed) || parseFlowMetaDirective(trimmed)) return false;
  if (isSectionHeaderLine(trimmed)) return false;
  if (extractChordLinePlacements(rawLine)) return false;

  // Do not merge with a line that already contains inline bracketed chords
  const bracketMatches = rawLine.matchAll(/\[([^\]]+)\]/g);
  for (const m of bracketMatches) {
    if (isChordToken(m[1])) {
      return false;
    }
  }
  return true;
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

function mergeChordLineWithLyricLine(
  placements: Array<{ col: number; chord: string }>,
  lyricLine: string,
  transposeSemitones: number,
): ParsedChordToken[] {
  const expanded = expandTabs(lyricLine);
  const tokens: ParsedChordToken[] = [];
  const colorStack: StageTextColor[] = [];
  let bold = false;
  let i = 0;
  let visibleCol = 0;
  let placementIdx = 0;

  const ensureToken = () => {
    if (tokens.length === 0) {
      tokens.push({ chord: null, lyric: '', segments: [] });
    }
    return tokens[tokens.length - 1];
  };

  while (i < expanded.length) {
    while (placementIdx < placements.length && placements[placementIdx].col <= visibleCol) {
      const chord = transposeChord(placements[placementIdx].chord, transposeSemitones);
      tokens.push({ chord, lyric: '', segments: [] });
      placementIdx += 1;
    }

    // Bold marker: **...**
    if (expanded[i] === '*' && expanded[i + 1] === '*') {
      if (bold) {
        bold = false;
        i += 2;
        continue;
      }
      if (expanded.indexOf('**', i + 2) !== -1) {
        bold = true;
        i += 2;
        continue;
      }
    }

    // Color span opener: {color:...}
    if (expanded[i] === '{') {
      const rest = expanded.slice(i);
      const openMatch = rest.match(/^\{([a-zA-ZçğıöşüÇĞİÖŞÜ]+):/);
      if (openMatch) {
        const resolved = resolveStageColor(openMatch[1]);
        const afterColonIdx = i + openMatch[0].length;
        if (resolved && expanded.indexOf('}', afterColonIdx) !== -1) {
          colorStack.push(resolved);
          i = afterColonIdx;
          continue;
        }
      }
    }

    // Color span closer: }
    if (expanded[i] === '}' && colorStack.length > 0) {
      colorStack.pop();
      i += 1;
      continue;
    }

    const tok = ensureToken();
    appendCharToToken(tok, expanded[i], bold, colorStack[colorStack.length - 1]);
    visibleCol += 1;
    i += 1;
  }

  // Append chords positioned past the end of the lyric line on the same row
  let cursorCol = visibleCol;
  while (placementIdx < placements.length) {
    const p = placements[placementIdx];
    const gap = Math.min(10, Math.max(2, p.col - cursorCol));
    if (tokens.length > 0 && gap > 0) {
      const last = tokens[tokens.length - 1];
      if (!last.lyric.trimEnd() || cursorCol === visibleCol) {
        const pad = ' '.repeat(gap);
        for (const ch of pad) {
          appendCharToToken(last, ch, false, undefined);
        }
        cursorCol += gap;
      }
    }
    const chord = transposeChord(p.chord, transposeSemitones);
    tokens.push({ chord, lyric: '  ', segments: [{ text: '  ' }] });
    cursorCol = Math.max(cursorCol + 2, p.col + 2);
    placementIdx += 1;
  }

  return tokens;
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
 * Checks whether content has unbracketed or stacked chord-over-lyric pairs
 * that can be normalized into inline `[Chord]Lyric` syntax.
 */
export function hasChordsAboveLyricLines(content: string): boolean {
  if (!content.trim()) return false;
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  for (let i = 0; i < lines.length - 1; i += 1) {
    const chordRow = extractChordLinePlacements(lines[i]);
    if (chordRow && isPlainLyricPairCandidate(lines[i + 1])) {
      return true;
    }
  }
  return false;
}

/**
 * Converts chord-above-lyric pairs (`Am   F` / `Sözler`) into inline `[Am]Sözler` ChordPro lines,
 * preserving text styling, section headers, comments, pause directives, and standalone chord bars.
 */
export function convertChordsAboveToChordPro(content: string): string {
  if (!content.trim()) return content;
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const current = lines[i];
    const chordRow = extractChordLinePlacements(current);
    if (chordRow && i + 1 < lines.length && isPlainLyricPairCandidate(lines[i + 1])) {
      const expandedLyric = expandTabs(lines[i + 1]);
      const placements = chordRow.chords;
      let built = '';
      let pIdx = 0;
      let visibleCol = 0;
      let bold = false;
      const colorStack: StageTextColor[] = [];
      let li = 0;

      while (li < expandedLyric.length) {
        while (pIdx < placements.length && placements[pIdx].col <= visibleCol) {
          built += `[${placements[pIdx].chord}]`;
          pIdx += 1;
        }
        if (expandedLyric[li] === '*' && expandedLyric[li + 1] === '*') {
          if (bold) {
            bold = false;
            built += '**';
            li += 2;
            continue;
          }
          if (expandedLyric.indexOf('**', li + 2) !== -1) {
            bold = true;
            built += '**';
            li += 2;
            continue;
          }
        }
        if (expandedLyric[li] === '{') {
          const rest = expandedLyric.slice(li);
          const openMatch = rest.match(/^\{([a-zA-ZçğıöşüÇĞİÖŞÜ]+):/);
          if (openMatch) {
            const resolved = resolveStageColor(openMatch[1]);
            const afterColonIdx = li + openMatch[0].length;
            if (resolved && expandedLyric.indexOf('}', afterColonIdx) !== -1) {
              colorStack.push(resolved);
              built += openMatch[0];
              li = afterColonIdx;
              continue;
            }
          }
        }
        if (expandedLyric[li] === '}' && colorStack.length > 0) {
          colorStack.pop();
          built += '}';
          li += 1;
          continue;
        }
        built += expandedLyric[li];
        visibleCol += 1;
        li += 1;
      }

      while (pIdx < placements.length) {
        built += ` [${placements[pIdx].chord}]`;
        pIdx += 1;
      }

      out.push(built);
      i += 2;
      continue;
    }

    out.push(current);
    i += 1;
  }

  return out.join('\n');
}

/**
 * Permanently transposes all inline and unbracketed chords in a ChordPro song body
 * while keeping comments, pause/flow directives, section headers, and text styling untouched.
 */
export function transposeChordProContent(content: string, semitones: number): string {
  if (!content || semitones === 0) return content;

  return content
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#') || trimmed.startsWith('>')) return line;
      if (parsePauseDirective(trimmed) || parseFlowMetaDirective(trimmed)) return line;
      if (isSectionHeaderLine(trimmed)) return line;

      const chordRow = extractChordLinePlacements(line);
      if (chordRow && !chordRow.isBracketed) {
        const expanded = expandTabs(line);
        let result = '';
        let lastEnd = 0;
        for (const p of chordRow.chords) {
          result += expanded.slice(lastEnd, p.col);
          result += transposeChord(p.chord, semitones);
          lastEnd = p.col + p.chord.length;
        }
        result += expanded.slice(lastEnd);
        return result;
      }

      return line.replace(/\[([^\]]+)\]/g, (_, rawChord: string) => {
        return `[${transposeChord(rawChord, semitones)}]`;
      });
    })
    .join('\n');
}

/**
 * Parses ChordPro-style content (plus chord-over-lyric lines) into structured lines with
 * transposed chords, styled text (`**bold**`, `{color:text}`), and solo/pause directives.
 */
export function parseChordPro(
  content: string,
  transposeSemitones = 0,
  locale: Locale = 'tr',
): ParsedLine[] {
  if (!content.trim()) return [];

  const rawLines = content.replace(/\r\n/g, '\n').split('\n');
  const parsed: ParsedLine[] = [];

  let i = 0;
  while (i < rawLines.length) {
    const line = rawLines[i].trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      parsed.push({ type: 'empty', text: '', tokens: [] });
      i += 1;
      continue;
    }

    // Embedded flow/speed metadata directives are silent on stage
    if (parseFlowMetaDirective(trimmed)) {
      i += 1;
      continue;
    }

    // Stage comment line starting with # or >
    if (trimmed.startsWith('#') || trimmed.startsWith('>')) {
      parsed.push({
        type: 'comment',
        text: trimmed.replace(/^[#>]\s*/, ''),
        tokens: [],
      });
      i += 1;
      continue;
    }

    // Adjustable solo / pause hold directive
    const pause = parsePauseDirective(trimmed, locale);
    if (pause) {
      parsed.push({
        type: 'pause',
        text: pause.label,
        tokens: [],
        pauseDurationSec: pause.durationSec,
        pauseLabel: pause.label,
      });
      i += 1;
      continue;
    }

    // Section header like {Nakarat}, [NAKARAT], or "Nakarat:"
    const sectionLabel = isSectionHeaderLine(trimmed);
    if (sectionLabel) {
      parsed.push({
        type: 'section',
        text: sectionLabel,
        tokens: [],
      });
      i += 1;
      continue;
    }

    // Chord-only line: pair with immediately following lyric line if plain text, else render chord bar
    const chordRow = extractChordLinePlacements(line);
    if (chordRow) {
      if (i + 1 < rawLines.length && isPlainLyricPairCandidate(rawLines[i + 1])) {
        const mergedTokens = mergeChordLineWithLyricLine(
          chordRow.chords,
          rawLines[i + 1].trimEnd(),
          transposeSemitones,
        );
        const plainText = mergedTokens.map((t) => t.lyric).join('');
        parsed.push({
          type: 'lyric',
          text: plainText,
          tokens: mergedTokens,
        });
        i += 2;
        continue;
      }

      const chordOnlyTokens: ParsedChordToken[] = chordRow.chords.map((c) => ({
        chord: transposeChord(c.chord, transposeSemitones),
        lyric: '',
        segments: [],
      }));
      parsed.push({
        type: 'lyric',
        text: '',
        tokens: chordOnlyTokens,
      });
      i += 1;
      continue;
    }

    const tokens = parseStyledChordLine(line, transposeSemitones);
    const plainText = tokens.map((t) => t.lyric).join('');
    parsed.push({
      type: 'lyric',
      text: plainText,
      tokens,
    });
    i += 1;
  }

  return parsed;
}

/**
 * Formats seconds into mm:ss (e.g., 215 -> "3:35") or localized hours/minutes when >= 1 hour.
 */
export function formatDuration(totalSeconds: number, locale: Locale = 'tr'): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return locale === 'en' ? `${hours}h ${minutes}m` : `${hours} sa ${minutes} dk`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Formats total gig duration for setlist headers (e.g., "42 dk" / "42m" or "1 sa 15 dk" / "1h 15m").
 */
export function formatSetlistTotalDuration(totalSeconds: number, locale: Locale = 'tr'): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const totalMinutes = Math.round(safe / 60);
  const isEn = locale === 'en';
  if (totalMinutes < 60) {
    return isEn ? `${totalMinutes} min` : `${totalMinutes} dk`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (isEn) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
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
 * Sums total hold duration of `{pause:...}` directives in a parsed song, respecting live overrides.
 */
export function computeTotalPauseSeconds(
  lines: ParsedLine[],
  overrides?: Record<string, number>,
  songId?: string,
): number {
  let sum = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.type !== 'pause') continue;
    const baseSec = line.pauseDurationSec ?? 12;
    const overridden =
      songId && overrides ? overrides[`${songId}:${i}`] ?? baseSec : baseSec;
    sum += Math.min(300, Math.max(1, overridden));
  }
  return sum;
}

/**
 * Computes scroll speed (px/sec) so the entire scrollable song finishes smoothly within
 * the song's configured total `durationSec` minus embedded solo/pause hold durations.
 */
export function computeDurationScrollVelocityPxPerSec(params: {
  scrollablePx: number;
  durationSec: number;
  totalPauseSec?: number;
  speedMultiplier?: number;
}): number {
  const { scrollablePx, durationSec, totalPauseSec = 0, speedMultiplier = 1.0 } = params;
  if (!Number.isFinite(scrollablePx) || scrollablePx <= 0) return 0;

  const safeDuration = Math.min(3600, Math.max(10, Number(durationSec) || 210));
  const safePause = Math.min(Math.max(0, totalPauseSec), Math.max(0, safeDuration - 10));
  const netScrollSec = Math.max(10, safeDuration - safePause);
  const clampedMult = Math.min(3.5, Math.max(0.1, Number(speedMultiplier) || 1.0));
  const pxPerSec = (scrollablePx / netScrollSec) * clampedMult;

  return Math.max(0.2, Math.round(pxPerSec * 100) / 100);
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
export function buildWhatsAppInvite(
  params: {
    origin: string;
    bandName: string;
    leaderName: string;
    inviteCode: string;
    locale?: Locale;
  },
  locale?: Locale,
): { joinUrl: string; whatsappUrl: string; messageText: string } {
  const cleanOrigin = params.origin.replace(/\/+$/, '');
  const code = normalizeInviteCode(params.inviteCode);
  const joinUrl = `${cleanOrigin}/?join=${encodeURIComponent(code)}`;
  const loc: Locale = params.locale ?? locale ?? 'tr';

  const messageText =
    loc === 'en'
      ? `🎸 ${params.bandName} — Live Stage Invite\n\n` +
        `${params.leaderName} invited you to the GrooveOn live repertoire room.\n` +
        `Tap to follow the active song, chords, and auto-scrolling lyrics in real time:\n\n` +
        `🔗 Join: ${joinUrl}\n` +
        `🔑 Invite Code: ${code}`
      : `🎸 ${params.bandName} — Canlı Sahne Daveti\n\n` +
        `${params.leaderName} seni GrooveOn canlı repertuar odasına davet etti.\n` +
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
 * Parses duration input (`3:45`, `3.45`, `3 dk 45 sn`, `3 min 45 sec`, `4 dk`, `4 min`, `225 sec`, or `225`) into seconds.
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

  const dotMatch = clean.match(/^(\d{1,2})\.(\d{2})$/);
  if (dotMatch) {
    const mins = parseInt(dotMatch[1], 10);
    const secs = parseInt(dotMatch[2], 10);
    return Math.max(10, Math.min(3600, mins * 60 + Math.min(59, Math.max(0, secs))));
  }

  const unitMatch = clean.match(
    /^(\d{1,2})\s*(?:dk|min|m)\s*(?:(\d{1,2})\s*(?:sn|sec|s)?)?$/i,
  );
  if (unitMatch) {
    const mins = parseInt(unitMatch[1], 10);
    const secs = unitMatch[2] ? parseInt(unitMatch[2], 10) : 0;
    return Math.max(10, Math.min(3600, mins * 60 + Math.min(59, Math.max(0, secs))));
  }

  const secOnlyMatch = clean.match(/^(\d{1,4})\s*(?:sn|sec|s)$/i);
  if (secOnlyMatch) {
    const secs = parseInt(secOnlyMatch[1], 10);
    return Math.max(10, Math.min(3600, secs));
  }

  const numeric = parseInt(clean, 10);
  if (!Number.isNaN(numeric)) {
    return Math.max(10, Math.min(3600, numeric));
  }
  return 210;
}
