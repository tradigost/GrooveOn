import { getStageShortcutLegend as getDomainStageShortcutLegend } from '../i18n/domain';
import type { Locale } from '../i18n/types';

export type StageShortcutAction =
  | 'toggle_scroll'
  | 'next_song'
  | 'prev_song'
  | 'page_down'
  | 'page_up'
  | 'reset_scroll'
  | 'speed_up'
  | 'speed_down'
  | 'toggle_stage_lock'
  | 'escape';

export interface StageShortcutInput {
  code?: string;
  key?: string;
  repeat?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  targetTagName?: string;
  targetIsContentEditable?: boolean;
}

export const STAGE_SHORTCUT_LEGEND: Array<{ keys: string; label: string }> = [
  { keys: 'Space', label: 'Akışı Başlat / Duraklat' },
  { keys: 'PgDn / ↓', label: 'Sözleri Aşağı Kaydır' },
  { keys: 'PgUp / ↑', label: 'Sözleri Yukarı Kaydır' },
  { keys: '← / →', label: 'Önceki / Sonraki Şarkı' },
  { keys: '+ / -', label: 'Akış Hızını Artır / Azalt' },
  { keys: 'Home', label: 'Sözleri Başa Sar' },
  { keys: 'L / Esc', label: 'Sahne Kilidi Aç / Kapat' },
];

export function getStageShortcutLegend(
  locale: Locale = 'tr',
): Array<{ keys: string; label: string }> {
  return getDomainStageShortcutLegend(locale);
}

/**
 * Maps Bluetooth page-turner pedals (which commonly emit PageUp/PageDown or
 * Arrow keys) and standard keyboard events to live stage actions.
 */
export function resolveStageShortcut(
  input: StageShortcutInput,
): StageShortcutAction | null {
  if (input.ctrlKey || input.metaKey || input.altKey) {
    return null;
  }

  if (input.targetIsContentEditable) {
    return null;
  }

  const tag = (input.targetTagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return null;
  }

  const code = input.code || '';
  const key = input.key || '';
  const repeat = Boolean(input.repeat);

  if (code === 'Space' || key === ' ') {
    return repeat ? null : 'toggle_scroll';
  }
  if (code === 'ArrowRight' || key === 'ArrowRight') {
    return repeat ? null : 'next_song';
  }
  if (code === 'ArrowLeft' || key === 'ArrowLeft') {
    return repeat ? null : 'prev_song';
  }
  if (code === 'PageDown' || key === 'PageDown' || code === 'ArrowDown' || key === 'ArrowDown') {
    return 'page_down';
  }
  if (code === 'PageUp' || key === 'PageUp' || code === 'ArrowUp' || key === 'ArrowUp') {
    return 'page_up';
  }
  if (code === 'Home' || key === 'Home') {
    return repeat ? null : 'reset_scroll';
  }
  if (code === 'Equal' || code === 'NumpadAdd' || key === '+' || key === '=') {
    return 'speed_up';
  }
  if (code === 'Minus' || code === 'NumpadSubtract' || key === '-') {
    return 'speed_down';
  }
  if (code === 'KeyL' || key === 'l' || key === 'L') {
    return repeat ? null : 'toggle_stage_lock';
  }
  if (code === 'Escape' || key === 'Escape') {
    return repeat ? null : 'escape';
  }

  return null;
}
