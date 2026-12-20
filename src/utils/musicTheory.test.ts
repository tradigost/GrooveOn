import test from 'node:test';
import assert from 'node:assert/strict';
import {
  transposeChord,
  transposeKey,
  transposeChordProContent,
  parseChordPro,
  parsePauseDirective,
  isChordToken,
  extractChordLinePlacements,
  hasChordsAboveLyricLines,
  convertChordsAboveToChordPro,
  extractSongFlowMeta,
  embedSongFlowMeta,
  computeTotalPauseSeconds,
  computeDurationScrollVelocityPxPerSec,
  formatDuration,
  formatSetlistTotalDuration,
  calculateSetlistStats,
  computeScrollVelocityPxPerSec,
  stepScrollSpeed,
  formatScrollSpeed,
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

test('calculateTapBpm and sub-0.4x scroll speed math work smoothly down to 0.1x', () => {
  // 500ms apart = 120 BPM
  assert.equal(calculateTapBpm([1000, 1500, 2000, 2500]), 120);
  assert.equal(calculateTapBpm([1000]), null);
  assert.ok(computeScrollVelocityPxPerSec(120, 1.5) > computeScrollVelocityPxPerSec(120, 1.0));
  assert.ok(computeScrollVelocityPxPerSec(120, 0.1) < computeScrollVelocityPxPerSec(120, 0.4));

  assert.equal(stepScrollSpeed(1.0, 1), 1.2);
  assert.equal(stepScrollSpeed(0.4, -1), 0.35);
  assert.equal(stepScrollSpeed(0.35, -1), 0.3);
  assert.equal(stepScrollSpeed(0.2, -1), 0.15);
  assert.equal(stepScrollSpeed(0.15, -1), 0.1);
  assert.equal(stepScrollSpeed(0.1, -1), 0.1);

  assert.equal(formatScrollSpeed(1.0), '1.0x');
  assert.equal(formatScrollSpeed(0.35), '0.35x');
  assert.equal(formatScrollSpeed(0.15), '0.15x');
  assert.equal(formatScrollSpeed(0.1), '0.1x');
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

test('parseChordPro parses styled bold/color text, pause directives, and transposes full song content', () => {
  const sample = `[Nakarat]
# Dikkat: güçlü gir
{sarı:Sadece} [Am]**[G]Vurgu** {kırmızı:**Dur!**}
{pause:16 | Gitar Solosu}`;

  const parsed = parseChordPro(sample, 2);
  assert.equal(parsed[0].type, 'section');
  assert.equal(parsed[1].type, 'comment');

  const lyricLine = parsed[2];
  assert.equal(lyricLine.type, 'lyric');
  assert.equal(lyricLine.tokens[0].segments?.[0].color, 'yellow');
  assert.equal(lyricLine.tokens[0].segments?.[0].text, 'Sadece');
  assert.equal(lyricLine.tokens[1].chord, 'Bm');
  assert.equal(lyricLine.tokens[2].chord, 'A');
  assert.equal(lyricLine.tokens[2].segments?.[0].bold, true);
  assert.equal(lyricLine.tokens[2].segments?.[0].text, 'Vurgu');
  const redSeg = lyricLine.tokens[2].segments?.find((s) => s.color === 'red');
  assert.equal(redSeg?.bold, true);
  assert.equal(redSeg?.text, 'Dur!');

  const pauseLine = parsed[3];
  assert.equal(pauseLine.type, 'pause');
  assert.equal(pauseLine.pauseDurationSec, 16);
  assert.equal(pauseLine.pauseLabel, 'Gitar Solosu');

  assert.deepEqual(parsePauseDirective('[SOLO:24s | Saz Solosu]'), {
    durationSec: 24,
    label: 'Saz Solosu',
  });

  // Standalone color line is not misclassified as a section header
  const colorOnly = parseChordPro('{yellow:Büyük Final}', 0);
  assert.equal(colorOnly[0].type, 'lyric');
  assert.equal(colorOnly[0].tokens[0].segments?.[0].color, 'yellow');

  // Permanent content transpose preserves section headers, comments, pauses, and styling
  const transposed = transposeChordProContent(sample, 2);
  assert.ok(transposed.includes('[Nakarat]'));
  assert.ok(transposed.includes('{pause:16 | Gitar Solosu}'));
  assert.ok(transposed.includes('{sarı:Sadece} [Bm]**[A]Vurgu** {kırmızı:**Dur!**}'));
});

test('parseChordPro pairs chords-above-lyrics into unified lines and rejects Turkish lyric false positives', () => {
  assert.equal(isChordToken('Am'), true);
  assert.equal(isChordToken('F#m7b5'), true);
  assert.equal(isChordToken('Cadd9/E'), true);
  assert.equal(isChordToken('Emek'), false);
  assert.equal(isChordToken('Camdan'), false);
  assert.equal(isChordToken('am'), false);

  assert.equal(extractChordLinePlacements('Emek verdim bugüne kadar'), null);
  assert.equal(extractChordLinePlacements('Am    F   C/G   G')?.chords.length, 4);

  const stackedSong = `[Nakarat]
Am           F
Gece boyunca {sarı:**devam**} eden ritim
[C]           [G]
Her zaman yanımızda

[Solo]
Am  F  C  G`;

  assert.equal(hasChordsAboveLyricLines(stackedSong), true);
  const parsed = parseChordPro(stackedSong, 2);

  // [Nakarat] + 1 merged unbracketed line + 1 merged bracketed line + empty + [Solo] + 1 chord-only bar
  assert.equal(parsed[0].type, 'section');
  assert.equal(parsed[1].type, 'lyric');
  assert.equal(parsed[1].tokens[0].chord, 'Bm');
  assert.equal(parsed[1].tokens[0].lyric, 'Gece boyunca ');
  assert.equal(parsed[1].tokens[1].chord, 'G');
  assert.equal(parsed[1].tokens[1].segments?.[0].color, 'yellow');
  assert.equal(parsed[1].tokens[1].segments?.[0].bold, true);
  assert.equal(parsed[1].tokens[1].segments?.[0].text, 'devam');

  // Bracketed chord-only line over plain lyric line merges into ONE line
  assert.equal(parsed[2].type, 'lyric');
  assert.equal(parsed[2].tokens[0].chord, 'D');
  assert.equal(parsed[2].tokens[1].chord, 'A');
  assert.ok(parsed[2].text.includes('Her zaman yanımızda'));

  // Standalone chord progression line stays standalone bar
  const soloLine = parsed[5];
  assert.equal(soloLine.type, 'lyric');
  assert.deepEqual(
    soloLine.tokens.map((t) => t.chord),
    ['Bm', 'G', 'D', 'A'],
  );

  // Permanent transposition works on unbracketed chord lines too
  const transposedRaw = transposeChordProContent('Am            F\nGece boyunca devam eden', 2);
  assert.ok(transposedRaw.startsWith('Bm            G\nGece boyunca devam eden'));

  // Convert helper merges chord-above-lyric pairs to inline [Chord]Lyric
  const converted = convertChordsAboveToChordPro('Am       F\nMerhaba dünya');
  assert.equal(converted, '[Am]Merhaba d[F]ünya');
});

test('flow metadata embed/extract, duration scroll velocity, and Turkish duration formats work accurately', () => {
  const embedded = embedSongFlowMeta('[Kıta 1]\n[Am]Merhaba', {
    scrollMode: 'duration',
    scrollSpeed: 0.35,
  });
  assert.ok(embedded.startsWith('{flow:duration}\n{speed:0.35}\n'));

  const extracted = extractSongFlowMeta(embedded);
  assert.equal(extracted.scrollMode, 'duration');
  assert.equal(extracted.scrollSpeed, 0.35);
  assert.equal(extracted.cleanContent, '[Kıta 1]\n[Am]Merhaba');

  // Flow metadata directives do not show up as stage lines
  const parsedWithMeta = parseChordPro(embedded, 0);
  assert.equal(parsedWithMeta.length, 2);
  assert.equal(parsedWithMeta[0].type, 'section');
  assert.equal(parsedWithMeta[1].type, 'lyric');

  // Total pause sum and duration-based scroll velocity math
  const withPause = parseChordPro('[Solo]\n{pause:20 | Solo}\n[Am]Son', 0);
  assert.equal(computeTotalPauseSeconds(withPause), 20);
  assert.equal(computeTotalPauseSeconds(withPause, { 's1:1': 32 }, 's1'), 32);

  // 1200 px over 120s with 20s pause => 100s net scroll => 12 px/sec
  assert.equal(
    computeDurationScrollVelocityPxPerSec({
      scrollablePx: 1200,
      durationSec: 120,
      totalPauseSec: 20,
      speedMultiplier: 1.0,
    }),
    12,
  );
  assert.equal(
    computeDurationScrollVelocityPxPerSec({
      scrollablePx: 1200,
      durationSec: 120,
      totalPauseSec: 20,
      speedMultiplier: 0.5,
    }),
    6,
  );
  assert.equal(
    computeDurationScrollVelocityPxPerSec({
      scrollablePx: 0,
      durationSec: 120,
    }),
    0,
  );

  assert.equal(parseDurationInput('3.45'), 225);
  assert.equal(parseDurationInput('3 dk 45 sn'), 225);
  assert.equal(parseDurationInput('4 dk'), 240);
});

test('musicTheory supports English durations, WhatsApp invites, pause labels, and rejects English lyric false positives', () => {
  assert.equal(parseDurationInput('3 min 45 sec'), 225);
  assert.equal(parseDurationInput('4 min'), 240);
  assert.equal(parseDurationInput('225 sec'), 225);

  assert.equal(formatDuration(3900, 'en'), '1h 5m');
  assert.equal(formatSetlistTotalDuration(2700, 'en'), '45 min');
  assert.equal(formatSetlistTotalDuration(4500, 'en'), '1h 15m');
  assert.equal(formatSetlistTotalDuration(3600, 'en'), '1h');

  const enInvite = buildWhatsAppInvite(
    {
      origin: 'https://grooveon.app/',
      bandName: 'Night Shift',
      leaderName: 'Alex',
      inviteCode: 'shn-7k4m',
    },
    'en',
  );
  assert.ok(enInvite.messageText.includes('Live Stage Invite'));
  assert.ok(enInvite.messageText.includes('Join: https://grooveon.app/?join=SHN-7K4M'));
  assert.ok(enInvite.messageText.includes('Invite Code: SHN-7K4M'));

  assert.deepEqual(parsePauseDirective('{pause:12}', 'en'), {
    durationSec: 12,
    label: 'Solo / Pause',
  });
  assert.deepEqual(parsePauseDirective('{pause:12}', 'tr'), {
    durationSec: 12,
    label: 'Solo / Duruş',
  });

  const parsedEn = parseChordPro('[Chorus]\n{pause:10}\n[Am]Fade into the [G]night', 0, 'en');
  assert.equal(parsedEn[0].type, 'section');
  assert.equal(parsedEn[0].text, 'Chorus');
  assert.equal(parsedEn[1].type, 'pause');
  assert.equal(parsedEn[1].pauseLabel, 'Solo / Pause');

  // English lyric false-positive rejection
  assert.equal(isChordToken('Fade'), false);
  assert.equal(isChordToken('Cage'), false);
  assert.equal(isChordToken('Dead'), false);
  assert.equal(extractChordLinePlacements('Fade into the cage tonight'), null);
});


