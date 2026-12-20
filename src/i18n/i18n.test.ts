import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCALE_STORAGE_KEY,
  detectInitialLocale,
  en,
  getCategoryLabel,
  getColorTagToken,
  getInstrumentLabel,
  getStageColorLabel,
  getStageCues,
  getStageShortcutLegend,
  tr,
  translate,
} from './index';
import { INSTRUMENTS, SONG_CATEGORIES, STAGE_CUES, type StageTextColor } from '../types';
import {
  getBlankSongTemplate,
  getChordProFormatRules,
  getPublicDomainExampleSong,
} from '../data/songTemplates';

test('tr and en dictionaries have 100% key parity, placeholder parity, and non-empty strings', () => {
  const trKeys = Object.keys(tr).sort();
  const enKeys = Object.keys(en).sort();
  assert.deepEqual(enKeys, trKeys);

  const extractPlaceholders = (text: string): string[] => {
    const tokens = new Set<string>();
    for (const match of text.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)) {
      tokens.add(match[1]);
    }
    return [...tokens].sort();
  };

  for (const key of trKeys as Array<keyof typeof tr>) {
    assert.ok(tr[key].trim().length > 0, `Turkish key ${key} should be non-empty`);
    assert.ok(en[key].trim().length > 0, `English key ${key} should be non-empty`);
    assert.deepEqual(
      extractPlaceholders(en[key]),
      extractPlaceholders(tr[key]),
      `Placeholder mismatch for key ${key}`,
    );
  }
});

test('translate interpolates {{param}} placeholders safely in both TR and EN', () => {
  assert.equal(
    translate('tr', 'app.sharedRepertoireBanner', { count: 4 }),
    'Paylaşılan Repertuar (4 şarkı):',
  );
  assert.equal(
    translate('en', 'app.sharedRepertoireBanner', { count: 4 }),
    'Shared Repertoire (4 songs):',
  );
  assert.equal(
    translate('en', 'auth.genericWithCode', { code: 'auth/internal-error' }),
    'Could not sign in with Google (auth/internal-error). Please try again.',
  );
  // Missing parameter preserves placeholder token cleanly
  assert.equal(
    translate('en', 'band.minutesAgo', {}),
    '{{count}}m ago',
  );
});

test('detectInitialLocale honors ?lang=, then localStorage, then navigator.language, and defaults to tr in SSR', () => {
  const origWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const origLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const origNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  const restore = () => {
    if (origWindow) Object.defineProperty(globalThis, 'window', origWindow);
    else delete (globalThis as Record<string, unknown>).window;
    if (origLocalStorage) Object.defineProperty(globalThis, 'localStorage', origLocalStorage);
    else delete (globalThis as Record<string, unknown>).localStorage;
    if (origNavigator) Object.defineProperty(globalThis, 'navigator', origNavigator);
    else delete (globalThis as Record<string, unknown>).navigator;
  };

  try {
    // 1. Node/SSR with no window and no navigator -> defaults to 'tr'
    Object.defineProperty(globalThis, 'window', { value: undefined, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'navigator', { value: undefined, configurable: true, writable: true });
    assert.equal(detectInitialLocale(), 'tr');

    // 2. navigator.language === 'en-US' -> 'en'
    Object.defineProperty(globalThis, 'navigator', {
      value: { language: 'en-US', languages: ['en-US', 'en'] },
      configurable: true,
      writable: true,
    });
    assert.equal(detectInitialLocale(), 'en');

    // 3. navigator.language === 'tr-TR' -> 'tr'
    Object.defineProperty(globalThis, 'navigator', {
      value: { language: 'tr-TR', languages: ['tr-TR', 'tr'] },
      configurable: true,
      writable: true,
    });
    assert.equal(detectInitialLocale(), 'tr');

    // 3b. Underscore-separated Turkish locale 'tr_TR' -> 'tr'
    Object.defineProperty(globalThis, 'navigator', {
      value: { language: 'tr_TR', languages: ['tr_TR'] },
      configurable: true,
      writable: true,
    });
    assert.equal(detectInitialLocale(), 'tr');

    // 4. localStorage overrides navigator.language
    const store = new Map<string, string>([[LOCALE_STORAGE_KEY, 'en']]);
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
      configurable: true,
      writable: true,
    });
    assert.equal(detectInitialLocale(), 'en');

    // 5. ?lang=tr overrides localStorage ('en')
    Object.defineProperty(globalThis, 'window', {
      value: { location: { search: '?lang=tr' } },
      configurable: true,
      writable: true,
    });
    assert.equal(detectInitialLocale(), 'tr');

    // 6. ?lang=en overrides everything
    Object.defineProperty(globalThis, 'window', {
      value: { location: { search: '?foo=1&lang=en' } },
      configurable: true,
      writable: true,
    });
    assert.equal(detectInitialLocale(), 'en');
  } finally {
    restore();
  }
});

test('domain mappers localize all canonical INSTRUMENTS, SONG_CATEGORIES, STAGE_CUES, shortcuts, and colors', () => {
  for (const inst of INSTRUMENTS) {
    assert.equal(getInstrumentLabel(inst, 'tr'), inst);
    assert.ok(getInstrumentLabel(inst, 'en').length > 0);
  }
  assert.equal(getInstrumentLabel('Elektro Gitar', 'en'), 'Electric Guitar');
  assert.equal(getInstrumentLabel('Davul', 'en'), 'Drums');
  assert.equal(getInstrumentLabel('Custom Synth', 'en'), 'Custom Synth');
  // Prototype-key safety
  assert.equal(getInstrumentLabel('toString', 'en'), 'toString');

  for (const cat of SONG_CATEGORIES) {
    assert.equal(getCategoryLabel(cat, 'tr'), cat);
    assert.ok(getCategoryLabel(cat, 'en').length > 0);
  }
  assert.equal(getCategoryLabel('Türkçe Rock', 'en'), 'Turkish Rock');
  assert.equal(getCategoryLabel('Yabancı Hit', 'en'), 'International Hits');
  assert.equal(getCategoryLabel('Jazz Fusion', 'en'), 'Jazz Fusion');
  // Prototype-key safety
  assert.equal(getCategoryLabel('constructor', 'en'), 'constructor');

  const trCues = getStageCues('tr');
  const enCues = getStageCues('en');
  assert.equal(trCues.length, STAGE_CUES.length);
  assert.equal(enCues.length, STAGE_CUES.length);
  assert.equal(enCues[0].label, 'REPEAT CHORUS');
  assert.equal(trCues[0].label, 'NAKARAT TEKRAR');

  assert.equal(getStageShortcutLegend('tr').length, 7);
  assert.equal(getStageShortcutLegend('en').length, 7);
  assert.equal(getStageShortcutLegend('en')[0].label, 'Start / Pause Flow');

  const colors: StageTextColor[] = [
    'green',
    'yellow',
    'amber',
    'red',
    'blue',
    'purple',
    'pink',
    'cyan',
  ];
  for (const color of colors) {
    assert.ok(getStageColorLabel(color, 'tr').length > 0);
    assert.ok(getStageColorLabel(color, 'en').length > 0);
    assert.ok(getColorTagToken(color, 'tr').length > 0);
    assert.ok(getColorTagToken(color, 'en').length > 0);
  }
  assert.equal(getStageColorLabel('yellow', 'tr'), 'Sarı');
  assert.equal(getStageColorLabel('yellow', 'en'), 'Yellow');
  assert.equal(getColorTagToken('yellow', 'tr'), 'sarı');
  assert.equal(getColorTagToken('yellow', 'en'), 'yellow');
  assert.equal(getColorTagToken('red', 'tr'), 'kırmızı');
  assert.equal(getColorTagToken('red', 'en'), 'red');
});

test('songTemplates helpers return localized blank templates, format rules, and public-domain examples', () => {
  assert.ok(getBlankSongTemplate('tr').includes('[Nakarat]'));
  assert.ok(getBlankSongTemplate('en').includes('[Chorus]'));

  assert.equal(getChordProFormatRules('tr').length, 6);
  assert.equal(getChordProFormatRules('en').length, 6);
  assert.equal(getChordProFormatRules('en')[0].syntax, '[Chorus]');

  const trEx = getPublicDomainExampleSong('tr');
  const enEx = getPublicDomainExampleSong('en');
  assert.ok(trEx.title.includes("Üsküdar'a"));
  assert.ok(enEx.title.includes('House of the Rising Sun'));
  assert.ok(enEx.content.includes('{pause:14 | Guitar / Organ Solo}'));
});
