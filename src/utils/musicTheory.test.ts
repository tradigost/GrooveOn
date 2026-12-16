import test from 'node:test';
import assert from 'node:assert/strict';
import {
  transposeChord,
  transposeKey,
  parseChordPro,
  formatDuration,
  formatSetlistTotalDuration,
  calculateSetlistStats,
  computeScrollVelocityPxPerSec,
  normalizeInviteCode,
  isValidInviteCode,
  buildWhatsAppInvite,
  calculateTapBpm,
  parseDurationInput,
} from './musicTheory';
import type { SetlistItem, Song } from '../types';

test('transposeChord shifts major, minor, 7th, and slash chords accurately', () => {
  assert.equal(transposeChord('Am', 2), 'Bm');
  assert.equal(transposeChord('Em', -2), 'Dm');
  assert.equal(transposeChord('F#m7', 1), 'Gm7');
  assert.equal(transposeChord('C/G', 2), 'D/A');
  assert.equal(transposeChord('Bb', 2), 'C');
  assert.equal(transposeChord('Am', 0), 'Am');
  assert.equal(transposeKey('Em', 3), 'Gm');
});

test('parseChordPro separates sections, stage comments, and transposed inline chords', () => {
  const sample = `[Giriş]
# Akustik gitar 4 ölçü tek başlar
[Em]Senden daha [G]güzel
[D]Kimseyi [Am]görmedim`;

  const parsed = parseChordPro(sample, 2);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].type, 'section');
  assert.equal(parsed[0].text, 'Giriş');
  assert.equal(parsed[1].type, 'comment');
  assert.equal(parsed[1].text, 'Akustik gitar 4 ölçü tek başlar');
  assert.equal(parsed[2].type, 'lyric');
  assert.equal(parsed[2].tokens[0].chord, 'F#m');
  assert.equal(parsed[2].tokens[0].lyric, 'Senden daha ');
  assert.equal(parsed[2].tokens[1].chord, 'A');
  assert.equal(parsed[2].tokens[1].lyric, 'güzel');
  assert.equal(parsed[3].tokens[0].chord, 'E');
  assert.equal(parsed[3].tokens[1].chord, 'Bm');
});

test('formatDuration and parseDurationInput handle stage timings', () => {
  assert.equal(formatDuration(215), '3:35');
  assert.equal(formatDuration(60), '1:00');
  assert.equal(formatDuration(3900), '1 sa 5 dk');
  assert.equal(formatSetlistTotalDuration(2700), '45 dk');
  assert.equal(formatSetlistTotalDuration(4500), '1 sa 15 dk');
  assert.equal(parseDurationInput('4:15'), 255);
  assert.equal(parseDurationInput('180'), 180);
});

test('calculateSetlistStats sums song durations, breaks, and average BPM', () => {
  const songs: Record<string, Song> = {
    s1: {
      id: 's1',
      title: 'Parça 1',
      artist: 'Grup A',
      key: 'Em',
      bpm: 120,
      durationSec: 200,
      capo: 0,
      category: 'Türkçe Rock',
      stageNotes: '',
      content: '',
      createdBy: 'u1',
    },
    s2: {
      id: 's2',
      title: 'Parça 2',
      artist: 'Grup B',
      key: 'Am',
      bpm: 140,
      durationSec: 240,
      capo: 2,
      category: 'Pop / Dans',
      stageNotes: '',
      content: '',
      createdBy: 'u1',
    },
  };

  const items: SetlistItem[] = [
    { id: 'i1', type: 'song', songId: 's1', label: '', durationSec: 200, note: '' },
    { id: 'i2', type: 'break', songId: '', label: '15 dk Ara', durationSec: 900, note: '' },
    { id: 'i3', type: 'song', songId: 's2', label: '', durationSec: 240, note: '' },
  ];

  const stats = calculateSetlistStats(items, songs);
  assert.equal(stats.songCount, 2);
  assert.equal(stats.breakCount, 1);
  assert.equal(stats.totalSeconds, 1340);
  assert.equal(stats.averageBpm, 130);
  assert.deepEqual(stats.energyProfile, [120, 0, 140]);
});

test('buildWhatsAppInvite constructs valid wa.me URL and normalized invite code', () => {
  assert.equal(normalizeInviteCode(' shn-7k4m '), 'SHN-7K4M');
  assert.equal(isValidInviteCode('SHN-7K4M'), true);
  assert.equal(isValidInviteCode('abc'), false);

  const invite = buildWhatsAppInvite({
    origin: 'https://sahneakisi.app/',
    bandName: 'Gece Vardiyası',
    leaderName: 'Kaan',
    inviteCode: 'shn-9x2p',
  });

  assert.equal(invite.joinUrl, 'https://sahneakisi.app/?join=SHN-9X2P');
  assert.ok(invite.whatsappUrl.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(invite.whatsappUrl).includes('Gece Vardiyası'));
  assert.ok(decodeURIComponent(invite.whatsappUrl).includes('SHN-9X2P'));
});

test('calculateTapBpm and computeScrollVelocityPxPerSec compute stable tempo math', () => {
  // 500ms apart = 120 BPM
  assert.equal(calculateTapBpm([1000, 1500, 2000, 2500]), 120);
  assert.equal(calculateTapBpm([1000]), null);
  assert.ok(computeScrollVelocityPxPerSec(120, 1.5) > computeScrollVelocityPxPerSec(120, 1.0));
});

test('musicTheory handles octave roundtrip, empty/comment ChordPro, and duration clamping', () => {
  assert.equal(transposeChord('F#m7/C#', 12), 'F#m7/C#');
  assert.equal(transposeChord('Bb', -12), 'Bb');
  assert.deepEqual(parseChordPro('   \n  '), []);

  const commentOnly = parseChordPro('> Sadece davul sayar\n[Giriş]\n', 2);
  assert.equal(commentOnly[0].type, 'comment');
  assert.equal(commentOnly[0].text, 'Sadece davul sayar');
  assert.equal(commentOnly[1].type, 'section');

  assert.equal(parseDurationInput(''), 210);
  assert.equal(parseDurationInput('2'), 10);
  assert.equal(parseDurationInput('99999'), 3600);
});
