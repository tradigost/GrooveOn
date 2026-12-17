# GrooveOn (SahneAkışı) — Mobil Derleme & Yayınlama Rehberi

Bu rehber, **GrooveOn** uygulamasını hem **Android (APK / Play Store AAB)** hem **iOS (Xcode / TestFlight / App Store)** hem de **PWA (Ana Ekrana Ekle)** olarak çalıştırıp yayınlamanız için gereken tüm adımları içerir.

---

## 1. Ön Gereksinimler

- **Node.js 22+** (`v22.23.5` ile doğrulandı) ve **Bun** veya `npm --legacy-peer-deps`
- **Android için:** Android Studio (JDK 21 + Android SDK)
- **iOS için:** macOS üzerinde Xcode 16+
- **Ortam Değişkenleri (`.env`):**
  ```bash
  cp .env.example .env
  ```
  `.env` içine uygulamanızın yayınlanacağı gerçek web adresini yazın (native uygulamadan gönderilen WhatsApp davet linklerinin `localhost` yerine bu adresi kullanması için gereklidir):
  ```env
  VITE_PUBLIC_APP_URL="https://grooveon.app"
  ```

---

## 2. Web Varlıklarını Native Projelere Eşitleme

React/Vite tarafında veya `DESIGN.md` kurallarına göre yaptığınız her değişiklikten sonra native projeleri güncelleyin:

```bash
npm run cap:sync        # Hem Android hem iOS için vite build + npx cap sync
npm run cap:android     # Sadece Android
npm run cap:ios         # Sadece iOS
```

---

## 3. Android Studio & APK / Play Store (AAB) Alma

1. Web derlemesini eşitleyin:
   ```bash
   npm run cap:android
   ```
2. Android projesini Android Studio'da açın:
   ```bash
   npx cap open android
   ```
3. **Debug APK (telefona direkt kurulum için):**
   - Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**
   - Veya terminalden:
     ```bash
     cd android && ./gradlew assembleDebug
     ```
     Çıktı: `android/app/build/outputs/apk/debug/app-debug.apk`
4. **Google Play Store (Release AAB):**
   - Android Studio: **Build → Generate Signed Bundle / APK → Android App Bundle** (`.keystore` dosyanızı güvenli yedekleyin).

### Android Studio Kurmadan Otomatik `.apk` İndirme (GitHub Actions)

Repodaki [`.github/workflows/android-apk.yml`](.github/workflows/android-apk.yml) iş akışı, `main` branch'ine veya PR'lara her push yapıldığında Android `.apk` dosyasını otomatik üretir:

1. GitHub deponuzda **Actions → Android Debug APK** sekmesine gidin (veya manuel tetiklemek için **Run workflow** butonuna basın).
2. Tamamlanan çalışmanın en altındaki **Artifacts** bölümünden **`grooveon-android-debug-apk`** dosyasını indirin ve ZIP'i açarak `app-debug.apk` dosyasını Android telefonunuza kurun.
3. WhatsApp davet linklerinin canlı Vercel/web adresinizi kullanması için GitHub **Settings → Secrets and variables → Actions → Variables** altına `VITE_PUBLIC_APP_URL` değişkenini (ör. `https://grooveon-xxxx.vercel.app`) ekleyin.

---

## 4. iOS (Xcode / TestFlight / App Store)

> iOS derlemesi macOS ve Xcode gerektirir. Capacitor 8 Swift Package Manager (`Package.swift`) kullandığı için CocoaPods gerektirmez.

1. Mac'te projeyi çekip bağımlılıkları kurun (`bun install` veya `npm install --legacy-peer-deps`).
2. Web derlemesini iOS'a kopyalayın ve Xcode'u açın:
   ```bash
   npm run cap:ios
   npx cap open ios
   ```
3. Xcode içinde **App → Signing & Capabilities** bölümünden Apple Developer hesabınızı ve Bundle Identifier (`com.tradigost.grooveon`) bilgisini seçin.
4. Gerçek iPhone'a kurmak için cihazı seçip **Run (⌘R)**, TestFlight için **Product → Archive** adımlarını izleyin.

---

## 5. Firebase & Mobil Google Giriş Kurulumu

GrooveOn, mobil/standalone ortamlarda pop-up engellerine takılmamak için `signInWithRedirect` akışını ve çevrimdışı sahneler için `persistentLocalCache` önbelleğini kullanır (`src/firebase.ts`).

Canlı telefonlarda Google ile girişin sorunsuz çalışması için Firebase Console'da şu adımları tamamlayın:

1. **Authentication → Settings → Authorized domains:**
   - Yayınladığınız web domainini (ör. `grooveon.app` veya `sahneakisi.web.app`) ekleyin.
   - `localhost` (Capacitor Android/iOS WebView origin'i) yetkili domain listesinde bulunmalıdır.
2. **Android için SHA-1 / SHA-256 & `google-services.json`:**
   - Firebase Console → Project Settings → Add Android App (`com.tradigost.grooveon`).
   - Debug ve release keystore SHA-1/SHA-256 parmak izlerini ekleyin.
   - İndirdiğiniz `google-services.json` dosyasını `android/app/google-services.json` konumuna koyun.
3. **iOS için `GoogleService-Info.plist`:**
   - Firebase Console → Project Settings → Add iOS App (`com.tradigost.grooveon`).
   - İndirdiğiniz `GoogleService-Info.plist` dosyasını Xcode'da `ios/App/App/` altına ekleyin.

---

## 6. Deep Link (`grooveon://join/KOD`) & WhatsApp Davetleri

- **Custom URL Scheme:** `android/app/src/main/AndroidManifest.xml` ve `ios/App/App/Info.plist` dosyalarında `grooveon://join` tanımlıdır. Uygulama açıldığında `src/services/nativeBridge.ts` kodu okuyup doğrudan **Grup & Davet** sekmesindeki katılım formuna doldurur.
- **Universal Links / App Links (Opsiyonel HTTPS Link Açma):** WhatsApp üzerinden paylaşılan `https://<domain>/?join=KOD` linkinin doğrudan yüklü uygulamayı açması için web sunucunuzda `/.well-known/assetlinks.json` (Android) ve `/.well-known/apple-app-site-association` (iOS) dosyalarını yayınlamanız gerekir.

---

## 7. PWA (Mağazasız Telefon Kurulumu)

Uygulama `public/manifest.webmanifest`, `public/sw.js` ve PNG/SVG ikonlarıyla tam PWA uyumludur:
- **Android Chrome:** Adres çubuğundaki *"Uygulamayı yükle"* / *"Ana ekrana ekle"* seçeneğiyle tam ekran kurulur.
- **iPhone Safari:** **Paylaş → Ana Ekrana Ekle** ile çentik/Dynamic Island uyumlu (`viewport-fit=cover`) tam ekran uygulama olarak çalışır.

---

## 8. Yerel Geliştirme & `DESIGN.md` ile Çalışma (RTX 3090 / Qwen4 vb.)

Yerel makinenizde veya kendi GPU sunucunuzdaki **Qwen4** gibi kodlama ajanlarıyla çalışırken:
1. Kök dizindeki **`DESIGN.md`** dosyasını ve **`src/theme/tokens.ts`** sabitlerini referans gösterin.
2. Her değişiklikten sonra doğrulamaları çalıştırın:
   ```bash
   npm run lint
   npm test
   npm run build
   ```
