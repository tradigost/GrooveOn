# GrooveOn (SahneAkışı) — Vercel Dağıtım Rehberi

GrooveOn uygulamasını Vercel üzerinde **1–2 dakika** içinde yayınlayıp telefonunuza PWA (tam ekran uygulama) olarak kurabilirsiniz.

---

## 1. Vercel'den Yayınlama (GitHub ile Önerilen)

1. **[vercel.com/new](https://vercel.com/new)** adresine gidin ve GitHub hesabınızla giriş yapın.
2. **`tradigost/GrooveOn`** reposunu seçip **Import** butonuna tıklayın.
3. Proje ayarları `vercel.json` dosyasından otomatik algılanır:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. **Deploy** butonuna basın. Kısa sürede uygulamanız `https://grooveon-xxxx.vercel.app` benzeri canlı bir HTTPS adresinde açılır.

---

## 2. Firebase Authorized Domains Ayarı (Google Girişi İçin Zorunlu)

Canlı sahne senkronizasyonu için Google ile girişin Vercel alan adınızda çalışması gerekir:

1. [Firebase Console](https://console.firebase.google.com) üzerinden **`gen-lang-client-0336575591`** projesini açın.
2. Sol menüden **Authentication → Settings → Authorized domains** bölümüne gidin.
3. **Add domain** butonuna tıklayarak Vercel alan adınızı (ör. `grooveon-xxxx.vercel.app`) ekleyin.

> **Not:** Web/PWA üzerinden gönderilen WhatsApp davet linkleri otomatik olarak açık olan Vercel alan adınızı (`window.location.origin`) kullanır.

---

## 3. Telefona PWA Olarak Kurma

Vercel canlı linkini telefonunuzda açtıktan sonra:
- **Android (Chrome):** Sağ üst menüden **"Uygulamayı yükle"** veya **"Ana ekrana ekle"** seçeneğine dokunun.
- **iPhone (Safari):** Alt ortadaki **Paylaş** butonuna dokunup **"Ana Ekrana Ekle"** seçeneğini seçin.

Kurulumdan sonra GrooveOn telefonunuzun ana ekranında kendi ikonuyla tam ekran uygulama gibi açılır; sahnede internet kesilse bile aktif setlist ve şarkı sözleri yerel önbellekten çalışmaya devam eder.

---

## 4. Opsiyonel: Terminalden Vercel CLI ile Yayınlama

```bash
npm i -g vercel
vercel
# Canlı ortama doğrudan almak için:
vercel --prod
```
