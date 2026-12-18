import type { Song } from '../types';

export const PUBLIC_DOMAIN_EXAMPLE_ID = 'song-ornek-uskudar-katibim';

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
