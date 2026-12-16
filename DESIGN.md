---
name: GrooveOn (SahneAkışı) — Spotify Mobil Dark Stage Design System
version: "1.0.0"
references:
  - "https://github.com/Meliwat/awesome-ios-design-md/blob/main/design-md/music/spotify/DESIGN.md"
  - "https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/spotify/DESIGN.md"
  - "https://github.com/google-labs-code/design.md"
platform:
  - Capacitor Mobile (iOS & Android)
  - Progressive Web App (PWA)
  - Responsive Web
colors:
  canvas: "#121212"
  stageCanvas: "#0A0A0A"
  surface: "#181818"
  surfaceElevated: "#242424"
  surfaceSheet: "#282828"
  divider: "#2A2A2A"
  primary: "#1DB954"
  primaryHover: "#1ED760"
  primaryPressed: "#169C46"
  onPrimary: "#000000"
  textPrimary: "#FFFFFF"
  textSecondary: "#B3B3B3"
  textMuted: "#6A6A6A"
  chord: "#1ED760"
  warning: "#FFA42B"
  danger: "#F15E6C"
  info: "#539DF5"
typography:
  display:
    fontFamily: "Outfit, system-ui, sans-serif"
    weights: [600, 700, 800]
  sans:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    weights: [400, 500, 600, 700]
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
    weights: [400, 500, 600, 700]
    fontVariantNumeric: "tabular-nums"
spacing:
  unit: 4
  scale: [4, 8, 12, 16, 20, 24, 32, 40, 48, 56, 72]
rounded:
  sm: 6px
  md: 8px
  lg: 12px
  sheet: 16px
  pill: 9999px
  circle: 50%
touchTargets:
  minimum: 44px
  stageControl: 48px
  playAction: 56px
haptics:
  light: "Hız ±, ton transpoze, tap tempo, sekme geçişi"
  medium: "Oynat/Duraklat, şarkı değişimi, link kopyalama"
  warning: "Acil sahne komutu (YAVAŞLA / BİTİR vb.)"
---

# GrooveOn (SahneAkışı) Design System (`DESIGN.md`)

Bu doküman, **GrooveOn (SahneAkışı)** mobil ve masaüstü arayüzleri için tek yetkili görsel ve etkileşim standardıdır. Tasarım dili, GitHub üzerindeki **Spotify Mobil Dark** (`Meliwat/awesome-ios-design-md` & `VoltAgent/awesome-design-md`) sisteminden uyarlanmış, karanlık sahne ortamında sıfır göz yorgunluğu ve tek elle hızlı kontrol için optimize edilmiştir.

---

## 1. Visual Theme & Stage Ergonomics

GrooveOn, karanlık kulüp ve konser sahnelerinde müzisyenlerin telefon ve tablet ekranlarını bir enstrüman monitörü gibi kullanması için tasarlanmıştır:

- **İçerik-Öncelikli Karanlık (`#121212`):** Ana arayüz Spotify Near Black (`#121212`) zemin üzerinde yükselir. Saf siyah (`#000000`) ana arayüzde kullanılmaz; yalnızca teleprompter söz/akor okuma alanı (`#0A0A0A`) maksimum kontrast sağlamak için daha derin tutulur.
- **Disiplinli Tek Marka Vurgusu (`#1DB954`):** Spotify Yeşili yalnızca eylem ve canlı durum bildirmek içindir (Oynat/Akışı Başlat, Sahneye Aktar, WhatsApp Davet, Çevrimiçi/Canlı Senkron, Çalan Şarkı Equalizer'ı). Dekoratif arka planlarda kullanılmaz.
- **Yüksek Kontrastlı CTA Kuralı:** `#1DB954` / `#1ED760` yeşil butonların üzerindeki yazı ve ikonlar her zaman **siyah (`#000000`)** olur (`#FFFFFF` kullanılmaz).
- **Karanlık Sahnede Akor Ayrımı:** Teleprompter akor sembolleri (`[Am]`, `[Dm7]`) sahne ışığında sözlerden anında ayrılması için `#1ED760` (parlak Spotify yeşili) ve `JetBrains Mono` kalın yazı tipinde gösterilir; uyarı/kapo etiketleri `#FFA42B` taşır.

---

## 2. Color Palette & Semantic Tokens

### Surfaces
| Token | Hex | Kullanım |
|-------|-----|----------|
| `--bg-canvas` | `#121212` | Ana sayfa zemini, üst bar ve mobil tab bar tabanı |
| `--bg-stage` | `#0A0A0A` | Canlı Teleprompter söz ve akor okuma tuvali |
| `--bg-surface` | `#181818` | Kartlar, setlist satırları, kenar panelleri, giriş alanları |
| `--bg-elevated` | `#242424` | İkincil butonlar, segment kontroller, hover/basılı yüzeyler |
| `--bg-sheet` | `#282828` | Alt açılır menüler (bottom sheet), modallar, pasif filtre çipleri |
| `--border-divider` | `#2A2A2A` | İnce satır ayırıcılar ve kart sınırları (`rgba(255,255,255,0.08)`) |

### Brand & Action
| Token | Hex | Kullanım |
|-------|-----|----------|
| `--accent-primary` | `#1DB954` | Birincil aksiyon butonları (Oynat, Sahneye Çık, Davet Et) |
| `--accent-hover` | `#1ED760` | Hover durumu, teleprompter akor sembolleri, equalizer çubukları |
| `--accent-pressed` | `#169C46` | Dokunma/basma anı durumu |
| `--on-primary` | `#000000` | Yeşil CTA butonlarının içindeki metin ve ikonlar |

### Text & Semantic
| Token | Hex | Kullanım |
|-------|-----|----------|
| `--text-primary` | `#FFFFFF` | Başlıklar, aktif sekme etiketi, şarkı sözleri |
| `--text-secondary` | `#B3B3B3` | İkincil bilgiler, sanatçı adları, pasif sekmeler |
| `--text-muted` | `#6A6A6A` | Sıra numaraları, ipuçları, devre dışı metinler |
| `--semantic-warning` | `#FFA42B` | Sahne uyarıları (`NAKARAT TEKRAR`), transpoze & kapo rozetleri |
| `--semantic-danger` | `#F15E6C` | Acil sahne komutları (`YAVAŞLA / BİTİR`), silme, hata mesajları |
| `--semantic-info` | `#539DF5` | Bilgi komutları (`SOLO UZAT`), sahne içi yorum satırları (`# Not`) |

---

## 3. Typography & Stage Scale

- **Başlıklar (`Outfit`):** 600 / 700 / 800 ağırlık, sıkı satır yüksekliği (`tracking-tight`).
- **Arayüz & Şarkı Sözleri (`Plus Jakarta Sans`):** 400 / 500 / 600 / 700. Sahnede uzaktan okunabilirlik için şarkı sözü ölçekleri:
  - `sm`: `16px` / `leading-8`
  - `md`: `18px` / `leading-9` *(varsayılan)*
  - `lg`: `24px` / `leading-[2.6rem]`
  - `xl`: `30px` / `leading-[3.2rem]`
- **Teknik Veriler & Akorlar (`JetBrains Mono`):** Her zaman `font-variant-numeric: tabular-nums` ile BPM, süre (`3:45`), davet kodu (`SHN-7K4M`), sıra numarası (`01`) ve akor sembolleri.

---

## 4. Layout, Safe Area & Touch Targets

### Spacing & Grid
- **4pt / 8pt Grid:** `4, 8, 12, 16, 20, 24, 32, 40, 48, 56` px.
- **Mobil Yatay Kenar Boşluğu:** `16px` (`px-4`), tablet/masaüstü `24px–40px`.
- **Dokunma Hedefleri:**
  - Standart satır ve butonlar: en az `44×44px`
  - Canlı sahne butonları (Önceki/Sonraki, WhatsApp Davet, Hız): en az `48px`
  - Teleprompter Play/Pause CTA: pill (`9999px`) veya dairesel (`50%`)

### Safe Area & Navigation Contract
- **Üst Bar:** `pt-safe` (`env(safe-area-inset-top)`) destekli `#121212/95` + `backdrop-blur-xl`, maksimum 3 bölge (Logo · 4 Masaüstü Link · WhatsApp Davet CTA).
- **Mobil Alt Sekme Çubuğu (Bottom Tab Bar):**
  - Yükseklik: `56px + env(safe-area-inset-bottom)`
  - Zemin: `rgba(18, 18, 18, 0.92)` + `backdrop-blur-xl`
  - **Spotify Kuralı:** Aktif sekme ikonu ve metni **`#FFFFFF`** (beyaz) olur — yeşil yalnızca eylem ve çalan parça içindir. Pasif sekmeler `#B3B3B3`.
- **Bottom Sheets & Modallar:** Mobilde alttan açılan sheet düzeni (`rounded-t-2xl sm:rounded-2xl`, `pb-safe`) ve `rgba(0,0,0,0.6)` blur perde.

---

## 5. Components, Motion & Haptics

- **Pill CTA Butonlar:** `rounded-full` (`9999px`), `#1DB954` zemin, `#000000` kalın metin, basmada `active:scale-[0.97]`.
- **Kategori & Filtre Çipleri:** `rounded-full`, seçili durumda `#FFFFFF` zemin + `#000000` metin; pasif durumda `#282828` zemin + `#FFFFFF` metin.
- **Şarkı Satırları (Track Row):** En az `56px` yükseklik, `#181818` veya şeffaf zemin, basılı durumda `#282828`. Sahnede çalan parçanın yanında 3 çubuklu yeşil **Equalizer animasyonu (`.eq-bar`)** gösterilir (akış durduğunda sabitlenir).
- **Haptics (Capacitor + Web Fallback):**
  - `light`: Hız ±, ton transpoze, tap tempo, filtre/sekme seçimi
  - `medium`: Otomatik kaydırma Başlat/Duraklat, şarkı değiştirme, link kopyalama
  - `warning`: Acil veya uyarı sahne işareti gönderimi
- **Sahne Kilidi & Jestler:**
  - Teleprompter içinde belirgin yatay swipe (`|dx| > 72px`, `|dy| < 40px`) önceki/sonraki şarkıya geçer.
  - Tek dokunuşla `Sahne Kilidi` (Odak Modu) üst çubuk ve ayarları gizleyerek telefon ekranında yalnızca söz + akorları bırakır ve yanlış dokunmaları önler.

---

## 6. Do's and Don'ts (AI Agents & Qwen4 Guide)

### Do
- Her zaman `#121212` ana zemin, `#181818` kartlar ve `#282828` yükseltilmiş sheet/çip yüzeylerini kullan.
- Tüm yeni mobil görünümlerde `pt-safe`, `pb-safe` ve minimum `44px` dokunma hedefini uygula.
- Birincil CTA'larda `rounded-full` pill şeklini, `#1DB954` rengini ve `#000000` metni koru.
- Renk ve radius değerlerini doğrudan `src/theme/tokens.ts` ve `src/index.css` CSS değişkenlerinden oku.

### Don't
- `#1DB954` yeşil butonların üzerine asla beyaz metin yazma — kontrast ve marka kuralı gereği her zaman siyah (`#000000`) kullan.
- Alt sekme çubuğunda aktif sekmeyi yeşile boyama — aktif sekme `#FFFFFF`, pasif sekme `#B3B3B3` olmalı.
- Masaüstü genişliğine (`1440px`) göre sabitlenmiş taşan satırlar yazma; tüm kart ve kontrol gruplarında `min-w-0`, `truncate` ve `flex-wrap` ile `375px–430px` telefon genişliğine uy.
- Canlı sahne dışındaki dekoratif alanlara rastgele amber/mor/neon renkler ekleme.
