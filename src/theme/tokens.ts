/**
 * GrooveOn (SahneAkışı) — Centralized Design Tokens
 * Single source of truth synced with DESIGN.md (Spotify Mobile Dark Stage System).
 */

export const COLORS = {
  // Surfaces
  canvas: '#121212',
  stageCanvas: '#0A0A0A',
  surface: '#181818',
  surfaceElevated: '#242424',
  surfaceSheet: '#282828',
  divider: '#2A2A2A',

  // Brand & Primary Actions
  primary: '#1DB954',
  primaryHover: '#1ED760',
  primaryPressed: '#169C46',
  onPrimary: '#000000',

  // Typography
  textPrimary: '#FFFFFF',
  textSecondary: '#B3B3B3',
  textMuted: '#6A6A6A',

  // Stage & Semantic
  chord: '#1ED760',
  warning: '#FFA42B',
  danger: '#F15E6C',
  info: '#539DF5',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  '2xl': 32,
  '3xl': 40,
  touchMin: 44,
  stageButtonMin: 48,
  tabBarHeight: 56,
} as const;

export const RADII = {
  sm: '6px',
  md: '8px',
  lg: '12px',
  sheet: '16px',
  pill: '9999px',
  circle: '50%',
} as const;

export const HAPTIC_PRESETS = {
  navigation: 'light',
  controlStep: 'light',
  tapTempo: 'light',
  playToggle: 'medium',
  songChange: 'medium',
  copyLink: 'success',
  stageCueWarning: 'warning',
} as const;

export const STAGE_STATUS_BAR_COLOR = COLORS.canvas;
export const DEFAULT_PUBLIC_APP_URL = 'https://grooveon.app';
