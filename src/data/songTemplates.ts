import type { Locale } from '../i18n/types';
import type { Song } from '../types';

export const PUBLIC_DOMAIN_EXAMPLE_ID = 'song-ornek-uskudar-katibim';
export const PUBLIC_DOMAIN_EXAMPLE_ID_EN = 'song-example-rising-sun';

export const BLANK_SONG_TEMPLATE = `[Giriş]
# Giriş notu: Hangi enstrüman, kaç ölçü başlıyor?
[Am]  [F]  [C]  [G]

[Kıta 1]
# Dinamik düşük — vokal girişi
[Am]İlk satır sözlerini [F]buraya yaz
[C]Akoru değişeceği [G]hecenin hemen önüne koy
[Am]İkinci cümle sözleri [F]devam eder
[C]Nakarata bağlanırken [G]yükseliş

[Nakarat]
# Tam ekip — yüksek enerji!
[F]Nakaratın ilk [G]satırı buraya
[Em]Canlı sahnede akorlar [Am]otomatik üstte görünür
[F]Ton butonundan [G]tüm akorları anında transpoze edebilirsin
[Em]Bütün ekip [Am]aynı anda görür

[Solo]
# Sadece akor satırı (sahnede ölçü çubuğu olarak görünür)
[Am]  [F]  [C]  [G]

[Final]
# Bitiş işareti: Son akorda keskin duruş!
[F]  [G]  [Am]`;

export const BLANK_SONG_TEMPLATE_EN = `[Intro]
# Intro cue: Which instrument starts, and how many bars?
[Am]  [F]  [C]  [G]

[Verse 1]
# Low dynamics — vocals lead
[Am]Write your first lyric [F]line right here
[C]Place each chord right before [G]the changing syllable
[Am]Second lyric line [F]keeps the groove going
[C]Build energy heading [G]into the chorus

[Chorus]
# Full band — high energy!
[F]First chorus line [G]goes right here
[Em]Chords align automatically [Am]above lyrics on stage
[F]Use the Key control [G]to transpose live in one tap
[Em]The whole band [Am]stays in sync

[Solo]
# Chord-only line (renders as a clean bar chart on stage)
[Am]  [F]  [C]  [G]

[Outro]
# Ending cue: Tight stop on the final chord!
[F]  [G]  [Am]`;

export const PUBLIC_DOMAIN_EXAMPLE_CONTENT = `[Giriş]
# Clean gitar arpej + davul hi-hat sayım (4 ölçü)
[Dm]  [Gm]  [A7]  [Dm]
[Dm]  [C]  [Bb]  [A7]

[Kıta 1]
# Sade bas + gitar eşliği, vokal önde
[Dm]Üsküdar'a gider [Gm]iken [A7]aldı da bir [Dm]yağmur
[Dm]Üsküdar'a gider [Gm]iken [A7]aldı da bir [Dm]yağmur
[Gm]Kâtibimin setresi [Dm]uzun, [A7]eteği [Dm]çamur
[Gm]Kâtibimin setresi [Dm]uzun, [A7]eteği [Dm]çamur

[Nakarat]
# Tüm ekip girer! Overdrive gitar ve yüksek enerji
[F]Kâtip uykudan [C]uyanmış, [Gm]gözleri [A7]mahmur
[Dm]Kâtip benim, [Gm]ben kâtibin, [A7]el ne [Dm]karışır
[Gm]Kâtibime kolalı da [Dm]gömlek [A7]ne güzel [Dm]yaraşır

[Kıta 2]
# Ritim sıkılaşır — bas & davul groove devam
[Dm]**Üsküdar'a gider** [Gm]iken [A7]bir mendil [Dm]{sarı:buldum}
[Dm]Üsküdar'a gider [Gm]iken [A7]bir mendil [Dm]buldum
[Gm]Mendilimin içine [Dm]de [A7]lokum [Dm]doldurdum
[Gm]Mendilimin içine [Dm]de [A7]lokum [Dm]doldurdum

[Solo]
# Elektro gitar veya klavye 8 ölçü Anadolu Rock solosu
{pause:14 | Anadolu Rock Solosu}
[Dm]  [Gm]  [A7]  [Dm]
[F]  [C]  [Bb]  [A7]

[Final Nakarat]
# Seyirci eşliği — son satırda ritardando ve keskin Dm bitişi!
[F]Kâtibimi arar [C]iken [Gm]yanımda [A7]buldum
[Dm]Kâtip benim, [Gm]ben kâtibin, [A7]el ne [Dm]karışır
[Gm]Kâtibime kolalı da [Dm]gömlek [A7]{kırmızı:**ne güzel**} [Dm]yaraşır`;

export const PUBLIC_DOMAIN_EXAMPLE_CONTENT_EN = `[Intro]
# Clean electric guitar arpeggio + 6/8 drum feel (4 bars)
[Am]  [C]  [D]  [F]
[Am]  [E7]  [Am]  [E7]

[Verse 1]
# Guitar arpeggio + soft vocals up front
There [Am]is a [C]house in [D]New Or[F]leans
They [Am]call the [C]Rising [E7]Sun
And it's [Am]been the [C]ruin of [D]many a poor [F]boy
And [Am]God, I [E7]know I'm [Am]one

[Verse 2]
# Bass & drums enter — build steady 6/8 groove
My [Am]**mother** was a [C]tailor, she [D]sewed my new blue [F]{yellow:jeans}
My [Am]father was a [C]gamblin' [E7]man
Down [Am]in New [C]Or[D]leans [F]
Down [Am]in New [E7]Or[Am]leans

[Solo]
# Organ or electric guitar 8-bar solo — watch leader cue
{pause:14 | Guitar / Organ Solo}
[Am]  [C]  [D]  [F]
[Am]  [E7]  [Am]  [E7]

[Outro]
# Big dynamics — slow down on the final line and ring out Am!
There [Am]is a [C]house in [D]New Or[F]leans
They [Am]call the [C]Rising [E7]Sun
And it's [Am]been the [C]ruin of [D]many a poor [F]boy
And [Am]God, I [E7]{red:**know I'm**} [Am]one`;

export const PUBLIC_DOMAIN_EXAMPLE_SONG: Song = {
  id: PUBLIC_DOMAIN_EXAMPLE_ID,
  title: "Üsküdar'a Gider İken (Örnek Şablon)",
  artist: 'Anonim — İstanbul Türküsü (Telifsiz Örnek)',
  key: 'Dm',
  bpm: 112,
  durationSec: 200,
  capo: 0,
  category: 'Anadolu Rock',
  stageNotes:
    'Tam söz + akor formatı rehber örneği. 4 ölçü gitar arpej ile başlar, nakaratta tüm grup tam güç girer.',
  createdBy: 'demo-leader-kaan',
  content: PUBLIC_DOMAIN_EXAMPLE_CONTENT,
};

export const PUBLIC_DOMAIN_EXAMPLE_SONG_EN: Song = {
  id: PUBLIC_DOMAIN_EXAMPLE_ID_EN,
  title: 'House of the Rising Sun (Example Template)',
  artist: 'Traditional — Folk Ballad (Public Domain)',
  key: 'Am',
  bpm: 118,
  durationSec: 210,
  capo: 0,
  category: 'Slow / Akustik',
  stageNotes:
    'Full lyrics + ChordPro format guide example. Starts with 4-bar guitar arpeggio, full band enters on Verse 2.',
  createdBy: 'demo-leader-kaan',
  content: PUBLIC_DOMAIN_EXAMPLE_CONTENT_EN,
};

export interface FormatRuleItem {
  syntax: string;
  title: string;
  description: string;
}

export const CHORDPRO_FORMAT_RULES: FormatRuleItem[] = [
  {
    syntax: '[Nakarat]',
    title: 'Bölüm Başlığı',
    description: 'Tek başına köşeli parantez içindeki satırlar ([Giriş], [Kıta 1], [Solo]) sahnede altın başlık olur.',
  },
  {
    syntax: '[Dm]Üsküdar\'a gider [Gm]iken',
    title: 'Söz Üstü Akor',
    description: 'Akoru kelimenin önüne [Dm]şeklinde yazabilir ya da üst satıra (Am   F) yapıştırabilirsin; sahnede tek satırda hizalanır ve canlı transpoze edilir.',
  },
  {
    syntax: '[Dm]  [Gm]  [A7]  [Dm]',
    title: 'Ölçü / Solo Satırı',
    description: 'Sözsüz satıra sadece akor yazarsan sahnede "Dm | Gm | A7 | Dm" şeklinde temiz ölçü çubuğu olur.',
  },
  {
    syntax: '# Davul 4 ölçü sayar',
    title: 'Sahne / Geçiş Notu',
    description: '# ile başlayan satırlar mavi kutu içinde ekip uyarısı olarak görünür (Vokal modunda gizlenir).',
  },
  {
    syntax: '**kalın** · {sarı:vurgu}',
    title: 'Metin Kalınlaştırma & Renk',
    description: 'Söz veya uyarıları **kalın** yapabilir; {sarı:...}, {kırmızı:...}, {yeşil:...}, {mavi:...} ile renklendirebilirsin.',
  },
  {
    syntax: '{pause:16 | Gitar Solosu}',
    title: 'Solo / Duruş Geri Sayımı',
    description: 'Akış bu satıra gelince belirttiğin saniye kadar durur, yeşil köşe çizgisiyle ve son 3-2-1 flaşla devam eder.',
  },
];

const CHORDPRO_FORMAT_RULES_EN: FormatRuleItem[] = [
  {
    syntax: '[Chorus]',
    title: 'Section Header',
    description: 'Standalone bracketed lines ([Intro], [Verse 1], [Solo]) render as gold section headers on stage.',
  },
  {
    syntax: 'There [Am]is a [C]house',
    title: 'Inline & Stacked Chords',
    description: 'Write inline [Am]chords before a syllable or paste chords on the line above; they align automatically and transpose live.',
  },
  {
    syntax: '[Am]  [C]  [D]  [F]',
    title: 'Bar / Solo Progression',
    description: 'Chord-only lines render as clean stage measure bars ("Am | C | D | F") for intros, riffs, and solos.',
  },
  {
    syntax: '# Drums count 4 bars',
    title: 'Stage / Transition Cue',
    description: 'Lines starting with # appear in a blue band cue banner (hidden in Lyrics Only vocal mode).',
  },
  {
    syntax: '**bold** · {yellow:cue}',
    title: 'Bold & Color Highlights',
    description: 'Emphasize lyrics or cues with **bold** and color tags like {yellow:...}, {red:...}, {green:...}, or {blue:...}.',
  },
  {
    syntax: '{pause:16 | Guitar Solo}',
    title: 'Solo / Pause Countdown',
    description: 'Auto-scroll holds at this line for the set seconds with a green border countdown and 3-2-1 flash before resuming.',
  },
];

export function getBlankSongTemplate(locale: Locale = 'tr'): string {
  return locale === 'en' ? BLANK_SONG_TEMPLATE_EN : BLANK_SONG_TEMPLATE;
}

export function getChordProFormatRules(locale: Locale = 'tr'): FormatRuleItem[] {
  return locale === 'en' ? CHORDPRO_FORMAT_RULES_EN : CHORDPRO_FORMAT_RULES;
}

export function getPublicDomainExampleSong(locale: Locale = 'tr'): Song {
  return locale === 'en' ? PUBLIC_DOMAIN_EXAMPLE_SONG_EN : PUBLIC_DOMAIN_EXAMPLE_SONG;
}
