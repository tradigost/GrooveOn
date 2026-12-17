import type { Band, BandMember, Setlist, Song } from '../types';
import { PUBLIC_DOMAIN_EXAMPLE_SONG } from './songTemplates';

export const DEMO_LEADER_UID = 'demo-leader-kaan';

export const SEED_SONGS: Song[] = [
  PUBLIC_DOMAIN_EXAMPLE_SONG,
  {
    id: 'song-mvo-cambaz',
    title: 'Cambaz',
    artist: 'Mor ve Ötesi',
    key: 'Dm',
    bpm: 132,
    durationSec: 232,
    capo: 0,
    category: 'Türkçe Rock',
    stageNotes: 'Açılış parçası! Drive gitar ana riff ile 4 ölçü girer, 5. ölçüde davul ve bas tam güç patlar. Köprü öncesi 1 ölçü tam es (stop).',
    createdBy: DEMO_LEADER_UID,
    content: `[Giriş Riff]
# Overdrive elektro gitar ana riff (4 ölçü) -> Davul fill + bas girişi
[Dm]  [C]  [Bb]  [A7]
[Dm]  [C]  [Bb]  [A7]

[Bölüm 1]
# Palm-mute gitar + sıkı bas yürüyüşü (8 ölçü)
[Dm]1-2. Ölçü — Vokal girişi (dinamik orta) [C]
[Bb]3-4. Ölçü — Davul hi-hat kapalı ritim [A7]
[Dm]5-6. Ölçü — Gitar akor vurguları açılır [C]
[Bb]7-8. Ölçü — Nakarata yükseliş (crescendo) [A7]

[Nakarat]
# Tam ekip yüksek enerji — crash ride açık!
[Dm]  [F]  [C]  [G]
[Bb]  [C]  [Dm]  [A7]
[Dm]  [F]  [C]  [G]
[Bb]  [A7]  [Dm]

[Bölüm 2]
# Ritim sıkılaşır — bas & kick kilitlenir
[Dm]  [C]  [Bb]  [A7]
[Dm]  [C]  [Bb]  [A7]

[Köprü / Es]
# 1 ÖLÇÜ TAM ES -> Lider işaretiyle solo patlar!
{kırmızı:**1 ÖLÇÜ TAM ES — Davul & Bas kilitlenir**}
[Bb]  [C]  [Dm]  [C]
[Bb]  [G]  [A7]

[Solo]
# Elektro gitar 8 ölçü overdrive solo — ritim gitar power chord
{pause:12 | Elektro Gitar Solosu}
[Dm]  [F]  [C]  [A7]
[Dm]  [Bb]  [C]  [A7]

[Final Nakarat]
# Son 2 ölçüde tempo sabit, büyük crash ile keskin bitiş!
[Dm]  [F]  [C]  [G]
[Bb]  [A7]  [Dm]`,
  },
  {
    id: 'song-kurban-yine',
    title: 'Yine',
    artist: 'Kurban',
    key: 'Em',
    bpm: 124,
    durationSec: 228,
    capo: 0,
    category: 'Türkçe Rock',
    stageNotes: 'Sert grunge/rock groove. Bas ve gitar oktav riff senkron gider. Nakaratta çift crash açılır, bitişte feedback tutulur.',
    createdBy: DEMO_LEADER_UID,
    content: `[Giriş]
# Bas + gitar sert unison riff (4 ölçü) -> Davul tom yürüyüşü
[Em]  [G]  [D]  [C]
[Em]  [G]  [D]  [B7]

[Bölüm 1]
# Gitar temiz/hafif crunch — bas önde (8 ölçü)
[Em]1-4. Ölçü — Vokal düşük dinamik [G]  [D]  [C]
[Em]5-8. Ölçü — Overdrive kademeli açılır [G]  [D]  [B7]

[Nakarat]
# Maksimum drive! Tüm grup yüksek volüm
[C]  [D]  [Em]  [G]
[C]  [D]  [B7]  [Em]
[C]  [D]  [Em]  [G]
[C]  [B7]  [Em]

[Ara Riff]
# Ana riff 2 kez tekrar — davul senkoplu vuruşlar
[Em]  [G]  [D]  [C]
[Em]  [G]  [D]  [B7]

[Köprü / Breakdown]
# Yarı zamanlı (half-time) ağır groove (4 ölçü)
[C]  [Am]  [B7]  [Em]
[C]  [Am]  [B7]

[Final Nakarat & Kapanış]
# Son Em akorunda gitar feedback + davul bitiş vuruşu
[C]  [D]  [Em]  [G]
[C]  [B7]  [Em]`,
  },
  {
    id: 'song-hayko-firtinam',
    title: 'Fırtınam',
    artist: 'Hayko Cepkin',
    key: 'Bm',
    bpm: 136,
    durationSec: 245,
    capo: 0,
    category: 'Alternatif',
    stageNotes: 'Klavye/synth atmosferik intro (4 ölçü) ardından ağır distortion gitar ve çift kick davul girer. Köprüde dinamik tamamen düşer.',
    createdBy: DEMO_LEADER_UID,
    content: `[Giriş - Synth & Atmosfer]
# Klavye dark pad + arpej (4 ölçü) -> Gitar wall-of-sound girişi
[Bm]  [G]  [D]  [A]
[Bm]  [G]  [Em]  [F#7]

[Bölüm 1]
# Sert palm-mute gitar + klavye alt katman
[Bm]1-4. Ölçü — Gergin ritim, vokal önde [G]  [D]  [A]
[Bm]5-8. Ölçü — Davul snare vurguları yükselir [G]  [Em]  [F#7]

[Nakarat]
# Yüksek dinamik — synth lead + tam gitar akorları
[G]  [A]  [Bm]  [D]
[G]  [A]  [F#7]  [Bm]
[G]  [A]  [Bm]  [D]
[Em]  [F#7]  [Bm]

[Köprü - Sessiz Bölüm]
# Sadece klavye + vokal (4 ölçü), ardından davul crescendo ile patlama!
[Em]  [Bm]  [G]  [F#7]
[Em]  [G]  [A]  [F#7]

[Solo / Ağır Riff]
# Çift kick davul + ağır oktav gitar riffi (8 ölçü)
[Bm]  [G]  [Em]  [F#7]
[Bm]  [G]  [A]  [F#7]

[Final Nakarat]
# Keskin ritmik kapanış (Bm üzerinde 3 vuruş)
[G]  [A]  [Bm]  [D]
[Em]  [F#7]  [Bm]`,
  },
  {
    id: 'song-mvo-bir-derdim-var',
    title: 'Bir Derdim Var',
    artist: 'Mor ve Ötesi',
    key: 'F#m',
    bpm: 118,
    durationSec: 214,
    capo: 0,
    category: 'Türkçe Rock',
    stageNotes: 'Temiz arpej gitar ile başlar, 2. kıtada overdrive açılır. Nakaratta seyirci eşliği için yüksek enerji ve geniş davul duyumu.',
    createdBy: DEMO_LEADER_UID,
    content: `[Giriş]
# Clean/delay gitar arpej (4 ölçü) -> Bas & davul yumuşak giriş
[F#m]  [D]  [A]  [E]
[F#m]  [D]  [A]  [E]

[Bölüm 1]
# Temiz arpej devam — davul rimshot/sade kick
[F#m]1-4. Ölçü — Sakin açılış [D]  [A]  [E]
[F#m]5-8. Ölçü — Bas yürüyüşü belirginleşir [D]  [A]  [E]

[Nakarat]
# Overdrive gitarlar tam açılır — seyirci eşliği!
[D]  [E]  [F#m]  [A]
[D]  [E]  [F#m]
[D]  [E]  [F#m]  [A]
[D]  [E]  [F#m]

[Bölüm 2]
# Crunch gitar ritim + tam davul groove
[F#m]  [D]  [A]  [E]
[F#m]  [D]  [A]  [E]

[Köprü & Yükseliş]
# Gitar tremolo/oktav yükseliş (4 ölçü) -> Zirve nakarat
[Bm]  [D]  [A]  [E]
[Bm]  [D]  [E]

[Final Nakarat & Outro]
# Outro arpejle sadeleşerek veya tam grup finaliyle biter (lider işareti)
[D]  [E]  [F#m]  [A]
[D]  [E]  [F#m]`,
  },
  {
    id: 'song-hayko-yalniz-kalsin',
    title: 'Yalnız Kalsın',
    artist: 'Hayko Cepkin',
    key: 'Cm',
    bpm: 128,
    durationSec: 256,
    capo: 0,
    category: 'Alternatif',
    stageNotes: 'Konser kapanış parçası! Piyano/synth temalı güçlü açılış, nakaratta yüksek enerjili rock patlaması. Finalde 2 kez nakarat tekrar.',
    createdBy: DEMO_LEADER_UID,
    content: `[Giriş - Piyano / Synth]
# Piyano ana tema (4 ölçü) -> Davul & distortion gitar girişi
[Cm]  [Ab]  [Eb]  [Bb]
[Cm]  [Ab]  [Fm]  [G7]

[Bölüm 1]
# Piyano + temiz gitar destek, davul kontrollü
[Cm]1-4. Ölçü — Dramatik giriş [Ab]  [Eb]  [Bb]
[Cm]5-8. Ölçü — Bas ve tom yükselişi [Ab]  [Fm]  [G7]

[Nakarat]
# Tüm enstrümanlar tam güç! Back vokal desteği
[Ab]  [Bb]  [Cm]  [Eb]
[Ab]  [Bb]  [G7]  [Cm]
[Ab]  [Bb]  [Cm]  [Eb]
[Fm]  [G7]  [Cm]

[Solo / Enstrümantal Zirve]
# Klavye + elektro gitar armonik tema (8 ölçü)
[Cm]  [Ab]  [Eb]  [Bb]
[Cm]  [Ab]  [Fm]  [G7]

[Final Nakarat x2]
# Konser finali — son Cm akorunda geniş kapanış!
[Ab]  [Bb]  [Cm]  [Eb]
[Ab]  [Bb]  [G7]  [Cm]
[Cm]`,
  },
];

export const SEED_SETLISTS: Setlist[] = [
  {
    id: 'setlist-turkce-rock-5li',
    name: 'Türkçe Rock Canlı Set (5 Parça)',
    venue: 'Kadıköy Sahne',
    date: '2026-12-18',
    notes: 'Mor ve Ötesi, Kurban ve Hayko Cepkin klasiklerinden oluşan yüksek enerjili 5 şarkılık konser setlisti. Soundcheck 19:30.',
    createdBy: DEMO_LEADER_UID,
    items: [
      { id: 'item-1', type: 'song', songId: 'song-mvo-cambaz', label: '', durationSec: 232, note: 'Yüksek enerji açılış — tam ışık' },
      { id: 'item-2', type: 'song', songId: 'song-kurban-yine', label: '', durationSec: 228, note: 'Ara vermeden direkt geçiş' },
      { id: 'item-3', type: 'song', songId: 'song-hayko-firtinam', label: '', durationSec: 245, note: 'Klavye intro ile atmosfer değiştir' },
      { id: 'item-4', type: 'song', songId: 'song-mvo-bir-derdim-var', label: '', durationSec: 214, note: 'Seyirci eşlikli nakarat' },
      { id: 'item-5', type: 'song', songId: 'song-hayko-yalniz-kalsin', label: '', durationSec: 256, note: 'Final / Bis parçası' },
    ],
  },
];

export const SEED_BAND: Band = {
  id: 'demo-band-gece-vardiyasi',
  name: 'Gece Vardiyası',
  leaderId: DEMO_LEADER_UID,
  leaderName: 'Kaan Yılmaz',
  inviteCode: 'SHN-7K4M',
  activeSetlistId: 'setlist-turkce-rock-5li',
  liveState: {
    currentSongId: 'song-mvo-cambaz',
    nextSongId: 'song-kurban-yine',
    currentIndex: 0,
    isScrolling: false,
    scrollSpeed: 1.0,
    activeCue: '',
    cueType: 'none',
    cueTimestamp: 0,
  },
};

const SEED_NOW = Date.now();

export const SEED_MEMBERS: BandMember[] = [
  {
    uid: DEMO_LEADER_UID,
    displayName: 'Kaan Yılmaz',
    role: 'leader',
    instrument: 'Elektro Gitar',
    inviteCode: 'SHN-7K4M',
    isOnline: true,
    lastSeenAtMs: SEED_NOW,
  },
  {
    uid: 'demo-member-selin',
    displayName: 'Selin Kaya',
    role: 'member',
    instrument: 'Vokal',
    inviteCode: 'SHN-7K4M',
    isOnline: true,
    lastSeenAtMs: SEED_NOW - 12_000,
  },
  {
    uid: 'demo-member-mert',
    displayName: 'Mert Demir',
    role: 'member',
    instrument: 'Bas Gitar',
    inviteCode: 'SHN-7K4M',
    isOnline: true,
    lastSeenAtMs: SEED_NOW - 28_000,
  },
  {
    uid: 'demo-member-emre',
    displayName: 'Emre Arslan',
    role: 'member',
    instrument: 'Davul',
    inviteCode: 'SHN-7K4M',
    isOnline: true,
    lastSeenAtMs: SEED_NOW - 45_000,
  },
  {
    uid: 'demo-member-defne',
    displayName: 'Defne Aksoy',
    role: 'member',
    instrument: 'Klavye / Synth',
    inviteCode: 'SHN-7K4M',
    isOnline: false,
    lastSeenAtMs: SEED_NOW - 4 * 60_000,
  },
];
