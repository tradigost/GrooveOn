import test from 'node:test';
import assert from 'node:assert/strict';
import type { Song } from '../types';
import {
  buildRepertoireShareLink,
  buildSongShareLink,
  extractSharedImportFromUrl,
  formatRepertoireShareText,
  formatSongShareText,
  parseImportedTextOrJson,
  sanitizeImportedSong,
  serializeSongsExportJson,
} from './songShare';

const SAMPLE_SONG: Song = {
  id: 'song-1',
  title: 'Bir Derdim Var (Türkçe)',
  artist: 'Mor ve Ötesi',
  key: 'Dm',
  bpm: 120,
  durationSec: 215,
  capo: 0,
  category: 'Türkçe Rock',
  stageNotes: 'Giriş gitar clean',
  content: '[Giriş]\n[Dm]Bir derdim [C]var artık\n{pause:12 | Solo}',
  createdBy: 'leader',
};

test('buildSongShareLink and extractSharedImportFromUrl preserve UTF-8 Turkish lyrics and chords', () => {
  const { url, tooLong } = buildSongShareLink('https://grooveon.vercel.app/', SAMPLE_SONG);
  assert.equal(tooLong, false);
  assert.ok(url && url.startsWith('https://grooveon.vercel.app/?importSong='));

  const decoded = extractSharedImportFromUrl(url!);
  assert.ok(decoded);
  assert.equal(decoded!.kind, 'song');
  assert.equal(decoded!.songs.length, 1);
  assert.equal(decoded!.songs[0].title, SAMPLE_SONG.title);
  assert.equal(decoded!.songs[0].content, SAMPLE_SONG.content);
  assert.notEqual(decoded!.songs[0].id, SAMPLE_SONG.id);
});

test('buildRepertoireShareLink enforces URL size guard when repertoire is oversized', () => {
  const smallRep = buildRepertoireShareLink('https://grooveon.app', 'Gece Grubu', [SAMPLE_SONG]);
  assert.equal(smallRep.tooLong, false);
  assert.ok(smallRep.url);

  const decoded = extractSharedImportFromUrl(smallRep.url!);
  assert.equal(decoded?.kind, 'repertoire');
  assert.equal(decoded?.bandName, 'Gece Grubu');
  assert.equal(decoded?.songs.length, 1);

  const hugeSong: Song = {
    ...SAMPLE_SONG,
    content: '[Dm]uzun satır '.repeat(900),
  };
  const oversized = buildRepertoireShareLink('https://grooveon.app', 'Dev Repertuar', [hugeSong]);
  assert.equal(oversized.tooLong, true);
  assert.equal(oversized.url, null);
});

test('serializeSongsExportJson and parseImportedTextOrJson support JSON, URLs, and raw ChordPro', () => {
  const jsonText = serializeSongsExportJson('Sahne Ekibi', [SAMPLE_SONG]);
  const fromJson = parseImportedTextOrJson(jsonText);
  assert.equal(fromJson?.kind, 'repertoire');
  assert.equal(fromJson?.bandName, 'Sahne Ekibi');
  assert.equal(fromJson?.songs[0].title, SAMPLE_SONG.title);

  const { url } = buildSongShareLink('https://grooveon.app', SAMPLE_SONG);
  const fromUrl = parseImportedTextOrJson(`Arkadaşının paylaştığı şarkı:\n${url}`);
  assert.equal(fromUrl?.kind, 'song');
  assert.equal(fromUrl?.songs[0].title, SAMPLE_SONG.title);

  const fromChordPro = parseImportedTextOrJson('[Giriş]\n[Am]Merhaba sahne [G]dostlarım');
  assert.equal(fromChordPro?.kind, 'chordpro');
  assert.equal(fromChordPro?.songs.length, 1);
  assert.ok(fromChordPro?.songs[0].content.includes('[Am]Merhaba sahne'));
});

test('sanitizeImportedSong clamps fields to Firestore rules and share formatters produce clean text', () => {
  const sanitized = sanitizeImportedSong({
    title: 'A'.repeat(200),
    artist: 'B'.repeat(150),
    bpm: 999,
    durationSec: 2,
    capo: 99,
    stageNotes: 'N'.repeat(700),
    content: 'X'.repeat(30000),
  });
  assert.ok(sanitized);
  assert.equal(sanitized!.title.length, 120);
  assert.equal(sanitized!.artist.length, 100);
  assert.equal(sanitized!.bpm, 260);
  assert.equal(sanitized!.durationSec, 10);
  assert.equal(sanitized!.capo, 12);
  assert.equal(sanitized!.stageNotes.length, 500);
  assert.equal(sanitized!.content.length, 25000);
  assert.equal(sanitizeImportedSong({ title: '   ' }), null);

  const songTxt = formatSongShareText(SAMPLE_SONG, 'https://grooveon.app/?importSong=abc');
  assert.ok(songTxt.includes('Bir Derdim Var'));
  assert.ok(songTxt.includes('https://grooveon.app/?importSong=abc'));

  const repTxt = formatRepertoireShareText('Sahne', [SAMPLE_SONG]);
  assert.ok(repTxt.includes('Sahne — Repertuar (1 Şarkı)'));
  assert.ok(repTxt.includes('1. Bir Derdim Var'));
});

test('songShare supports English locale labels while preserving canonical category fallback', () => {
  const sanitizedEn = sanitizeImportedSong({ title: 'Midnight Drive' }, 'en');
  assert.ok(sanitizedEn);
  assert.equal(sanitizedEn!.artist, 'Unknown Artist');
  assert.equal(sanitizedEn!.category, 'Türkçe Rock');

  const songWithCapo: Song = { ...SAMPLE_SONG, capo: 2 };
  const enSongTxt = formatSongShareText(
    songWithCapo,
    'https://grooveon.app/?importSong=xyz',
    'en',
  );
  assert.ok(enSongTxt.includes('Key: Dm · 120 BPM · 3:35 · Capo 2'));
  assert.ok(enSongTxt.includes('Stage Note: Giriş gitar clean'));
  assert.ok(enSongTxt.includes('One-tap add to GrooveOn:'));

  const enRepTxt = formatRepertoireShareText(
    'Night Shift',
    [SAMPLE_SONG, songWithCapo],
    'https://grooveon.app/?importRepertoire=xyz',
    'en',
  );
  assert.ok(enRepTxt.includes('Night Shift — Repertoire (2 Songs)'));
  assert.ok(enRepTxt.includes('Add Repertoire to GrooveOn:'));

  const fromRaw = parseImportedTextOrJson('[Intro]\n[Am] [G] [F]', 'en');
  assert.equal(fromRaw?.kind, 'chordpro');
  assert.equal(fromRaw?.songs[0].title, 'Shared Song');
  assert.equal(fromRaw?.songs[0].artist, 'Shared');
});

