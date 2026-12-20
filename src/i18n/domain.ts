import type { CueType, StageTextColor } from '../types';
import type { Locale } from './types';

export type StageTextColorKey = StageTextColor;

const INSTRUMENT_LABELS: Record<string, Record<Locale, string>> = {
  Vokal: { tr: 'Vokal', en: 'Vocals' },
  'Elektro Gitar': { tr: 'Elektro Gitar', en: 'Electric Guitar' },
  'Akustik Gitar': { tr: 'Akustik Gitar', en: 'Acoustic Guitar' },
  'Bas Gitar': { tr: 'Bas Gitar', en: 'Bass Guitar' },
  Davul: { tr: 'Davul', en: 'Drums' },
  'Klavye / Synth': { tr: 'Klavye / Synth', en: 'Keys / Synth' },
  'Üflemeli / Yaylı': { tr: 'Üflemeli / Yaylı', en: 'Winds / Strings' },
  'Ses Mühendisi / Sahne': { tr: 'Ses Mühendisi / Sahne', en: 'Sound Engineer / Stage' },
};

const CATEGORY_LABELS: Record<string, Record<Locale, string>> = {
  'Türkçe Rock': { tr: 'Türkçe Rock', en: 'Turkish Rock' },
  'Pop / Dans': { tr: 'Pop / Dans', en: 'Pop / Dance' },
  'Slow / Akustik': { tr: 'Slow / Akustik', en: 'Slow / Acoustic' },
  'Anadolu Rock': { tr: 'Anadolu Rock', en: 'Anatolian Rock' },
  Alternatif: { tr: 'Alternatif', en: 'Alternative' },
  'Yabancı Hit': { tr: 'Yabancı Hit', en: 'International Hits' },
};

const STAGE_CUES_BY_LOCALE: Record<
  Locale,
  Array<{ label: string; type: CueType; shortHint: string }>
> = {
  tr: [
    { label: 'NAKARAT TEKRAR', type: 'warning', shortHint: 'Bir tur daha nakarat' },
    { label: 'SOLO UZAT', type: 'info', shortHint: '4-8 ölçü daha solo' },
    { label: 'YAVAŞLA / BİTİR', type: 'urgent', shortHint: 'Final ritardando' },
    { label: 'TEMPOYU ARTIR', type: 'warning', shortHint: 'Enerjiyi yükselt' },
    { label: 'SESSİZ / DİNAMİK DÜŞ', type: 'info', shortHint: 'Sadece vokal + gitar' },
    { label: 'KISA ARA VER', type: 'urgent', shortHint: 'Şarkı bitince mola' },
  ],
  en: [
    { label: 'REPEAT CHORUS', type: 'warning', shortHint: 'One more chorus round' },
    { label: 'EXTEND SOLO', type: 'info', shortHint: '4-8 more bars of solo' },
    { label: 'SLOW DOWN / END', type: 'urgent', shortHint: 'Final ritardando' },
    { label: 'PICK UP TEMPO', type: 'warning', shortHint: 'Raise the energy' },
    { label: 'BRING IT DOWN', type: 'info', shortHint: 'Vocals + guitar only' },
    { label: 'SHORT BREAK', type: 'urgent', shortHint: 'Break after this song' },
  ],
};

const STAGE_SHORTCUT_LEGEND_BY_LOCALE: Record<Locale, Array<{ keys: string; label: string }>> = {
  tr: [
    { keys: 'Space', label: 'Akışı Başlat / Duraklat' },
    { keys: 'PgDn / ↓', label: 'Sözleri Aşağı Kaydır' },
    { keys: 'PgUp / ↑', label: 'Sözleri Yukarı Kaydır' },
    { keys: '← / →', label: 'Önceki / Sonraki Şarkı' },
    { keys: '+ / -', label: 'Akış Hızını Artır / Azalt' },
    { keys: 'Home', label: 'Sözleri Başa Sar' },
    { keys: 'L / Esc', label: 'Sahne Kilidi Aç / Kapat' },
  ],
  en: [
    { keys: 'Space', label: 'Start / Pause Flow' },
    { keys: 'PgDn / ↓', label: 'Scroll Lyrics Down' },
    { keys: 'PgUp / ↑', label: 'Scroll Lyrics Up' },
    { keys: '← / →', label: 'Previous / Next Song' },
    { keys: '+ / -', label: 'Increase / Decrease Speed' },
    { keys: 'Home', label: 'Scroll to Top' },
    { keys: 'L / Esc', label: 'Toggle Stage Lock' },
  ],
};

const STAGE_COLOR_LABELS: Record<StageTextColorKey, Record<Locale, string>> = {
  green: { tr: 'Yeşil', en: 'Green' },
  yellow: { tr: 'Sarı', en: 'Yellow' },
  amber: { tr: 'Turuncu', en: 'Orange' },
  red: { tr: 'Kırmızı', en: 'Red' },
  blue: { tr: 'Mavi', en: 'Blue' },
  purple: { tr: 'Mor', en: 'Purple' },
  pink: { tr: 'Pembe', en: 'Pink' },
  cyan: { tr: 'Turkuaz', en: 'Cyan' },
};

const COLOR_TAG_TOKENS: Record<StageTextColorKey, Record<Locale, string>> = {
  green: { tr: 'yeşil', en: 'green' },
  yellow: { tr: 'sarı', en: 'yellow' },
  amber: { tr: 'turuncu', en: 'amber' },
  red: { tr: 'kırmızı', en: 'red' },
  blue: { tr: 'mavi', en: 'blue' },
  purple: { tr: 'mor', en: 'purple' },
  pink: { tr: 'pembe', en: 'pink' },
  cyan: { tr: 'turkuaz', en: 'cyan' },
};

export function getInstrumentLabel(instrument: string, locale: Locale = 'tr'): string {
  if (!Object.prototype.hasOwnProperty.call(INSTRUMENT_LABELS, instrument)) {
    return instrument;
  }
  return INSTRUMENT_LABELS[instrument][locale];
}

export function getCategoryLabel(category: string, locale: Locale = 'tr'): string {
  if (!Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, category)) {
    return category;
  }
  return CATEGORY_LABELS[category][locale];
}

export function getStageCues(
  locale: Locale = 'tr',
): Array<{ label: string; type: CueType; shortHint: string }> {
  return STAGE_CUES_BY_LOCALE[locale];
}

export function getStageShortcutLegend(
  locale: Locale = 'tr',
): Array<{ keys: string; label: string }> {
  return STAGE_SHORTCUT_LEGEND_BY_LOCALE[locale];
}

export function getStageColorLabel(color: StageTextColorKey, locale: Locale = 'tr'): string {
  return STAGE_COLOR_LABELS[color]?.[locale] ?? color;
}

export function getColorTagToken(color: StageTextColorKey, locale: Locale = 'tr'): string {
  return COLOR_TAG_TOKENS[color]?.[locale] ?? color;
}
