export type BandRole = 'leader' | 'member';

export type CueType = 'none' | 'info' | 'warning' | 'urgent';

export type StageViewMode = 'chords_lyrics' | 'lyrics_only' | 'structure';

export type SongScrollMode = 'manual' | 'duration';

export type FontScale = 'sm' | 'md' | 'lg' | 'xl';

export type NavTab = 'stage' | 'setlists' | 'repertoire' | 'band';

export interface LiveStageState {
  currentSongId: string;
  nextSongId: string;
  currentIndex: number;
  isScrolling: boolean;
  scrollSpeed: number; // 0.1 to 3.0 (synced >= 0.2)
  activeCue: string;
  cueType: CueType;
  cueTimestamp: number;
}

export interface Band {
  id: string;
  name: string;
  leaderId: string;
  leaderName: string;
  inviteCode: string;
  activeSetlistId: string;
  liveState: LiveStageState;
}

export interface BandMember {
  uid: string;
  displayName: string;
  role: BandRole;
  instrument: string;
  inviteCode: string;
  isOnline?: boolean;
  lastSeenAtMs?: number;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  key: string;
  bpm: number;
  durationSec: number;
  capo: number;
  category: string;
  stageNotes: string;
  content: string; // ChordPro format: [Am]Lyrics here
  createdBy: string;
}

export interface SetlistItem {
  id: string;
  type: 'song' | 'break';
  songId: string; // empty for break
  label: string; // break title or custom label
  durationSec: number; // used for break duration or override
  note: string;
}

export interface Setlist {
  id: string;
  name: string;
  venue: string;
  date: string;
  notes: string;
  items: SetlistItem[];
  createdBy: string;
}

export type StageTextColor =
  | 'green'
  | 'yellow'
  | 'amber'
  | 'red'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'cyan';

export interface StyledTextSegment {
  text: string;
  bold?: boolean;
  color?: StageTextColor;
}

export interface ParsedChordToken {
  chord: string | null;
  lyric: string;
  segments?: StyledTextSegment[];
}

export interface ParsedLine {
  type: 'section' | 'lyric' | 'empty' | 'comment' | 'pause';
  text: string;
  tokens: ParsedChordToken[];
  pauseDurationSec?: number;
  pauseLabel?: string;
}

export const INSTRUMENTS = [
  'Vokal',
  'Elektro Gitar',
  'Akustik Gitar',
  'Bas Gitar',
  'Davul',
  'Klavye / Synth',
  'Üflemeli / Yaylı',
  'Ses Mühendisi / Sahne',
] as const;

export const SONG_CATEGORIES = [
  'Türkçe Rock',
  'Pop / Dans',
  'Slow / Akustik',
  'Anadolu Rock',
  'Alternatif',
  'Yabancı Hit',
] as const;

export const MUSICAL_KEYS = [
  'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
  'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm',
] as const;

export const STAGE_CUES: Array<{ label: string; type: CueType; shortHint: string }> = [
  { label: 'NAKARAT TEKRAR', type: 'warning', shortHint: 'Bir tur daha nakarat' },
  { label: 'SOLO UZAT', type: 'info', shortHint: '4-8 ölçü daha solo' },
  { label: 'YAVAŞLA / BİTİR', type: 'urgent', shortHint: 'Final ritardando' },
  { label: 'TEMPOYU ARTIR', type: 'warning', shortHint: 'Enerjiyi yükselt' },
  { label: 'SESSİZ / DİNAMİK DÜŞ', type: 'info', shortHint: 'Sadece vokal + gitar' },
  { label: 'KISA ARA VER', type: 'urgent', shortHint: 'Şarkı bitince mola' },
];
