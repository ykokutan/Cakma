# Çakma — Discord, TeamSpeak & Sosyal Medya Hibrit Platformu (`v5.0.0`)

![Version](https://img.shields.io/badge/version-5.0.0-rose?style=flat-square)
![Platforms](https://img.shields.io/badge/platforms-Web%20%7C%20Windows%20%7C%20macOS%20%7C%20Android-0ea5e9?style=flat-square)
![Stack](https://img.shields.io/badge/stack-React%2019%20%7C%20TypeScript%20%7C%20Tauri%20v2%20%7C%20Capacitor%208%20%7C%20Node.js%20%7C%20SQLite%20WAL%20%7C%20LiveKit%20SFU-indigo?style=flat-square)
![Languages](https://img.shields.io/badge/i18n-TR%20%7C%20EN%20%7C%20DE%20%7C%20RU%20%7C%20FR-emerald?style=flat-square)

**Çakma**; Discord'un sunucu, kanal, forum, wiki ve topluluk deneyimini; **Spatial Glass 2.0** (iOS/visionOS esintili cam arayüz) tasarımını ve TeamSpeak'in düşük gecikmeli ses, **Whisper Lists**, **WASAPI** pencere sesi yakalama, donanım kontrolü ve bağımsız (**Dedicated**) sunucu mimarisini tek çatıda birleştiren çapraz platform (**Web, Windows, macOS, Android**) iletişim platformudur.

---

## 📑 İçindekiler
- [🏗️ Mimari Genel Bakış](#️-mimari-genel-bakış)
- [✨ Güncel Özellikler (`v5.0.0`)](#-güncel-özellikler-v500)
  - [🪟 Spatial Glass 2.0 Arayüz & Pro UX](#-spatial-glass-20-arayüz--pro-ux)
  - [💬 Sohbet, Pro Lightbox & Verimlilik Kanalları](#-sohbet-pro-lightbox--verimlilik-kanalları)
  - [🎙️ Hibrit Ses, LiveKit SFU, Yayın Stüdyosu & DJ Botu](#️-hibrit-ses-livekit-sfu-yayın-stüdyosu--dj-botu)
  - [🖥️ Masaüstü (`Tauri v2`) & 📱 Mobil (`Android Capacitor 8` / `iOS`)](#️-masaüstü-tauri-v2---mobil-android-capacitor-8--ios)
  - [💰 Üretici Ekonomisi, Sanal POS & Sponsorluk](#-üretici-ekonomisi-sanal-pos--sponsorluk)
  - [🔒 Kurumsal Güvenlik, Depolama & DevEx](#-kurumsal-güvenlik-depolama--devex)
- [⌨️ Klavye Kısayolları](#️-klavye-kısayolları)
- [🛠️ Kurulum, Geliştirme & Dağıtım](#️-kurulum-geliştirme--dağıtım)
- [🧪 Test & Kalite Doğrulama](#-test--kalite-doğrulama)
- [📦 İmzalı Sürüm Derleme (Release)](#-imzalı-sürüm-derleme-release)
- [📂 Proje Dizin Yapısı](#-proje-dizin-yapısı)
- [📜 Sürüm Kronolojisi (Özet)](#-sürüm-kronolojisi-özet)

---

## 🏗️ Mimari Genel Bakış

| Katman | Teknoloji & Önemli Bileşenler |
| :--- | :--- |
| **İstemci (Frontend)** | React 19, TypeScript, Tailwind CSS, Vite — **5-Bağlam Mimarisi** (`AuthContext`, `ChatContext`, `VoiceContext`, `SocialContext`, `WorkspaceContext`) + yüksek frekanslı `PresenceStore` & `VoiceMetricsContext`, çevrimdışı **IndexedDB Outbox v2** |
| **Ana Sunucu (Backend)** | Node.js 20/22+, Express 4, Socket.io 4, birleşik **SQLite WAL + FTS5** (`kv_store`), opsiyonel **Redis** küme olayları & dağıtık hız sınırlayıcı, **LiveKit** token/proxy, HMAC-SHA1 dinamik **TURN** |
| **Dedicated Sunucu** | `voice-dedicated-server` — lisanslı bağımsız ses & sohbet düğümü; ana sunucu ile **SQLite WAL**, **LiveKit**, **MOS** ve parity rota uyumluluğu |
| **Masaüstü (Desktop)** | **Rust / Tauri v2** (`client/src-tauri/`) — sistem tepsisi, Windows görev çubuğu okunmamış rozeti, Global PTT, cam Konuşanlar Overlay'i, 40+ oyun algılama, **WASAPI** yakalama, imzalı OTA güncelleme |
| **Mobil (Android & iOS)** | **Capacitor 8 Android** (`versionCode 500`) — yerel **CallStyle** bildirimleri, **PiP**, **FCM HTTP v1**, App Links (`assetlinks.json`), R8/ProGuard küçültmeli imzalı APK/AAB; **iOS** TestFlight & PushKit hazırlığı ([deploy/ios](deploy/ios)) |

---

## ✨ Güncel Özellikler (`v5.0.0`)

### 🌐 Hibrit Sosyal Medya Platformu: Akış, 24s Hikayeler, Profil Duvarı & Bahşiş (`v5.0.0`)
- **Akış & 24s Hikayeler:** Sol sunucu rayından (`Akış`) ve 5 sütunlu mobil alt dock'tan ses odası bağlantısı kopmadan erişilebilen Sosyal Akış çalışma alanı, arka plan/medyalı 24 saatlik hikayeler, görüntüleyenler listesi ve hikayeye DM hızlı yanıtı.
- **Zengin Gönderiler, Anketler & Ses Köprüleri:** En fazla 4 görsel/GIF/video ekleri, tıkla-oynat YouTube/Spotify kartları, 2–4 seçenekli anketler, `#etiket`/`@bahsetme` FTS5 araması, iç içe yorumlar, alıntı/repost, yer imleri, canlı ses odası davet kartları ve Sohbet ↔ Akış çift yönlü paylaşım köprüsü.
- **Çift Katmanlı Sosyal Ağ & Gizli Hesap:** Mevcut Arkadaşlar sistemi korunurken tek yönlü Takip/Takipçi, karşılıklı arkadaşlarda otomatik takip, isteğe bağlı Gizli Hesap (onay/reddetme), çift yönlü engelleme izolasyonu ve sabitlenebilir `@kullanıcı` Profil Duvarı.
- **Cüzdan Bahşişi, 5651 Moderasyon & Sponsorluk:** Gönderilere atomik `₺1–₺5000` cüzdan bahşişi, 5651 içerik şikayetleri, Admin **Sosyal Moderasyon** sekmesi (`gölge kısıt` / gönderi ve hikaye kaldırma) ve lisanslılar ile yöneticilere reklamsız `social_feed` AdSlot desteği.

### 🚀 Favori GIF, Tıkla-Oynat Medya, `#kanal`, Ses Teşhisi & Rust Clippy (`v4.0.7`)
- **Favori/Son GIF & Bulut Eşitleme:** GIF Seçiciye `Tümü / Favoriler / Son Kullanılan` sekmeleri ve tekli GIF mesajlarına yıldız düğmesi eklendi; listeler `/api/user-prefs` üzerinden eşitlenir.
- **Click-to-Play YouTube & Spotify + Dikey Video:** İzinsiz ağ yükü olmadan tıklayınca açılan YouTube (`youtube-nocookie.com`) / Spotify (`open.spotify.com` CSP izni) gömme kartları ve dikey videolarda sıfır sağ boşluklu `w-fit` oynatıcı.
- **`#kanal` Tamamlama, Ses Teşhisi & Stream Zoom:** `#kanal` otomatik tamamlama ve mesaj içi tıklanabilir kanal bağlantıları, `MOS/RTT` ses teşhis grafiği popover'ı, tek tık DSP gürültü engelleme anahtarı ve yayınlarda `1x / 1.5x / 2x` yakınlaştırma.
- **Rust Modülerliği & CI Gate:** `platform/`, `remote_assist/` ve `screen_capture/` alt modüllere bölündü; sıfır `.unwrap()`, sıfır Clippy uyarısı (`cargo clippy --all-targets -- -D warnings` CI'da zorunlu), Admin i18n, genişletilmiş Zod uç noktaları ve tavan üstü modül rahatlatması sağlandı.

### ✨ Sıkı Medya Kartları, Ses Kalitesi Rozeti, 5-Dil i18n, Zod/Logger & R8 (`v4.0.6`)
- **Sıfır Sağ Boşluklu Medya & Lightbox Cilası:** Tekli resim/GIF ve E2EE görsel kartları `w-fit` + `object-contain` sıkı çerçeveye geçirildi; köşe `GIF` rozeti, tek tıkla bağlantı kopyalama, yükleme shimmer'ı, Lightbox `0` sıfırlama kısayolu ve tam `aria-label` desteği eklendi.
- **Ses Kalitesi Rozeti & Chunk Bölümü:** Ses odası başlığında canlı `MOS` + `RTT ms` kalite rozeti, konuşan üye kartlarında belirgin halka ve `VoiceRoomArea` / `ChatArea` alt modüllerinde tembel (`lazy`) yükleme optimizasyonu yapıldı.
- **i18n, Zod, Yapısal Logger & Android R8:** 5 dile +35 yeni arayüz anahtarı eklendi, yüksek trafikli API/Soket uç noktalarına Zod doğrulaması yayıldı, tüm sunucu/dedicated `console.*` çağrıları `logger` ile değiştirildi ve Android release APK için R8/ProGuard küçültme aktif edildi.

### 🛡️ Mimari Sertleştirme, Güvenlik & Erişilebilirlik (`v4.0.5`)
- **%100 Modüler Kaynak & Katı Tip Güvenliği:** İstemci, sunucu ve dedicated tarafındaki tüm non-test `.ts`/`.tsx` dosyaları `< 800` satır modüllere bölündü; `@typescript-eslint/no-explicit-any: error` ile tüm kaynak & testlerde **sıfır `any`** ve **Zod v4** doğrulama şemaları (`VALIDATION_ERROR`) devrede.
- **Lazy 5-Dil i18n & WCAG 2.1 AA:** TR/EN/DE/RU/FR sözlükleri dinamik `import()` chunk'larına ayrıldı; `@axe-core/playwright` ile Auth, Workspace, Ayarlar ve Sunucu Merkezi WCAG 2.1 AA denetimlerinden **0 kritik/ciddi ihlal** ile geçildi.
- **Ölçeklenebilirlik, İzleme & Release Otomasyonu:** 500+ üyeli `MemberList` sanallaştırması, `scripts/load-test.mjs` yük testi (`110` eşzamanlı istemci), `npm run check:budget` (`<= 380 kB` ana paket), `LOG_FORMAT=json` yapılandırılmış loglama, [Prometheus/Grafana izleme yığını](deploy/monitoring/README.md), [Sürüm Operasyon Rehberi](deploy/RELEASE_RUNBOOK.md) ve Android `-BundleAab` desteği eklendi.

### 🪟 Spatial Glass 2.0 Arayüz & Pro UX
- **Esnek Çalışma Alanı (`v4.0.3`):** Sürüklenebilir kanal ve üye kenar çubukları (`dblclick` ve klavye oklarıyla sıfırlama/ayarlama), `1280px+` masaüstünde yan yana **Split-View** alt konu/ses sohbeti ve `Ctrl + \` (veya komut paletinden `>zen`) **Zen / Odak Modu**.
- **Gelişmiş Komut Paleti (`Ctrl + K` — `v4.0.4`):** `#` (kanal), `@` (kişi), `>` (eylem/komut), `*` (favori) hızlı ön ek çipleri, **Son Ziyaret Edilenler** önceliği, vurgulanan eşleşme parçaları ve anlık eylemler (`>zen`, bildirim geçmişi, tema/durum değiştirme).
- **Kanal Geçmişi & Akıllı Başlık Çubuğu:** Masaüstü üst çubuğunda `Alt + ←` / `Alt + →` **Önceki / Sonraki Kanal** gezinme düğmeleri, tıklanabilir `Sunucu / #Kanal` breadcrumb, aktif ses odasına dönüş hapı, **4 ana düğme + kategorize Kanal Araçları** menüsü, anlık kanal filtresi, **Favori Kanallar** ve okunmamış `↑/↓` hapları.
- **Akıllı Bildirimler & Bildirim Merkezi (`v4.0.4`):** Fare üzerine gelindiğinde duraklayan geri sayım çubuklu, isteğe bağlı **Undo/eylem düğmeli** ve sağa kaydırarak kapatılabilen toast bildirimleri + üst çubuktaki Çan simgesinden açılan **Bildirim Geçmişi** çekmecesi (`NotificationCenterDrawer`).
- **12 Tema + Otomatik Sistem Teması + 5 Dil:** 8 koyu + 4 açık hazır tema, **Otomatik (Sistem)** OS gün/gece uyumu, canlı **Özel Tema Oluşturucu**, **TR / EN / DE / RU / FR** tam i18n paritesi, 2×2 daraltılmış sunucu klasörü mini ızgarası, mobil sürükle-kapat **Bottom Sheet**'ler ve birleşik mobil **Alt Ses Kapsülü** (`MobileBottomDock`).

### 💬 Sohbet, Pro Lightbox & Verimlilik Kanalları
- **Pro Sohbet Akışı:** 5 dakikalık ardışık mesaj gruplama, **Yüzen Tarih Hapı**, metin seçimiyle açılan **Yüzen Markdown Araç Çubuğu**, **Canlı Markdown Önizleme** düğmesi, çok satırlı **kod yapıştırma algılama & tek tıkla kod bloğuna sarma** önerisi, **en sık 3 hızlı emoji tepkisi**, `↑` ile son mesajı hızlı düzenleme, kanal bazlı taslaklar ve 80+ mesajda değişken yükseklikli sanallaştırma.
- **Pro Lightbox & Bento Medya (`v4.0.4`):** `0.5x–4x` tekerlek zoom, çift tıklama `1x ↔ 2x`, `R` / düğme ile `90°` döndürme, yakınlaştırılmış görselde sürükleyerek kaydırma (pan), mobilde yatay swipe ve tıklanabilir **alt küçük resim film şeridi**; ayrıca 2–4+ görselli **Bento medya kolajı**, **Spoiler** bulanıklaştırma ve istemci tarafı **WebP** sıkıştırma kuyruğu.
- **Forum, Wiki & Kanban Kanalları:**
  - **Forum (`ForumChannelView`):** Etiket filtreleri, `Tümü / Açık / Çözüldü` durum filtreleri ve `v4.0.4` ile gelen **Kart / Liste** görünüm seçicisi (`SegmentedControl`).
  - **Wiki (`WikiChannelView`):** Sürüm geçmişi & tek tıkla geri yükleme, tahmini okuma süresi rozeti (`~X dk okuma`) ve masaüstü sağ panelde tıklanabilir **İçindekiler (TOC)**.
  - **Kanban (`KanbanChannelView`):** Sürükle-bırak görev kartları, üst arama (`Görevlerde ara`), sorumlu filtresi, tamamlanma ilerleme çubuğu, gecikmiş tarih (`dueDate`) vurgusu ve kompakt boş durumlar.
- **Topluluk & Verimlilik Araçları:** **Sahne / Tribün** kanalları, **Threads**, sesli & görüntülü notlar, **Ortak Defter (Collaborative Pad)**, çoklu/anonim anketler, `/cekilis`, **LFG (Takım Ara)**, `/takim` dengeleyici, sunucular arası senkron **Yer İmleri**, **Kendime Notlar**, **Cevapsız Aramalar** (tek tıkla geri ara), zamanlanmış mesajlar, gelişmiş arama (`in:`, `before:`, `after:`, `has:image`, `is:pinned`) ve **Markdown / JSON** sohbet dışa aktarma.
- **Hızlı Profil Kartı:** Masaüstünde koordinatlı popover + `Ortak Sunucu` sayısı ve ambient parlama; `< 768px` mobil ekranlarda yerel **Bottom Sheet** görünümü.

### 🎙️ Hibrit Ses, LiveKit SFU, Yayın Stüdyosu & DJ Botu
- **Otomatik Hibrit Ses (`P2P Mesh ↔ LiveKit SFU`):** Küçük odalar düşük gecikmeli **P2P Mesh** üzerinden, kalabalık odalar otomatik **LiveKit SFU** üzerinden çalışır; sunucu bazlı zorlama (**Otomatik / P2P / SFU**) ve **LiveKit SFU E2EE** + **Simulcast ABR** çözünürlük katman geçişi desteklenir.
- **ITU-T MOS Telemetri & Dinamik TURN:** Gerçek zamanlı RTT/Jitter/Paket Kaybı ve **ITU-T MOS** ses kalitesi hesabı, Admin Paneli MOS grafiği, `/api/rtc/ice-servers` üzerinden **RFC 5389 HMAC-SHA1** süreli TURN kimlikleri ve tek komutluk Coturn dağıtımı ([deploy/coturn](deploy/coturn)).
- **48 kHz AudioWorklet Gürültü Engelleme & Kişisel EQ:** `noise-suppressor-worklet.js` spektral filtre, `80 Hz` uğultu filtresi, Compressor DSP, `64–384 kbps` Opus, kişi bazlı `%0–%200` ses, Bas/Tiz EQ ve otomatik normalizasyon.
- **2 Sütunlu Canlı Yayın Stüdyosu & Ses Sahnesi:** **10-bit AV1/VP9 HDR** yayın, **WASAPI** yalnızca seçili pencere/oyun sesi yakalama, **sanal kamera arka planları** & bulanıklaştırma, **Spotlight / Filmstrip / Gallery** sahne modları, canlı ses spektrumu (`AudioSpectrumBar`), **Cinema Auto-Hide**, ses odası emoji patlamaları, **Whisper Lists**, el kaldırma, otomatik AFK taşıma ve **Mini Ses Kapsülü / Mini PiP**.
- **Müzik Botu, 1-e-1 Arama & Uzaktan Yardım:** YouTube / SomaFM Radyo DJ kuyruğu, **Audio Ducking**, çoklu oturum zil sesli 1-e-1 sesli/görüntülü aramalar ve izinli fare/klavye/Türkçe Q ekran klavyeli **Uzaktan Masaüstü Yardımı**.

### 🖥️ Masaüstü (`Tauri v2`) & 📱 Mobil (`Android Capacitor 8` / `iOS`)
- **Windows & macOS Masaüstü:** Özel cam pencere başlık çubuğu, okunmamış görev çubuğu/tepsi rozeti, `single-instance` kilidi, `cakma://` özel protokol bağlantıları, oyun içi **Global Bas-Konuş (PTT)** & kısayollar, Tauri imza doğrulamalı canlı `%`/`MB` **OTA güncelleme** (`downloads/latest.json`).
- **Oyun İçi Konuşanlar Overlay'i:** DLL enjeksiyonu olmadan anti-cheat dostu ayrı şeffaf cam pencere (`%20–%100`), köşe/boyut seçimi, canlı ping, hızlı kontrol barı, `Ctrl + Shift + O` tıklama geçirgenliği kilidi ve **40+ popüler oyun** otomatik algılama.
- **Android APK / AAB (`versionCode 405`):** Android 12+ yerel **CallStyle** gelen arama bildirimi, **PiP** desteği, **FCM HTTP v1** push köprüsü, `/.well-known/assetlinks.json` App Links (`/invite/:code`), uygulama içi imzalı APK güncelleyici, Play Store `-BundleAab` imzalama ve dokunsal geri bildirim (haptics).

### 💰 Üretici Ekonomisi, Sanal POS & Sponsorluk
- **Çok Sağlayıcılı Sanal POS & Cüzdan:** `iyzico`, `PayTR`, `Shopier` ve `Stripe` canlı/sandbox adaptörleri, uygulama içi cüzdan yükleme, kupon kodları, Admin iade işlemi, cüzdandan otomatik yenilenen **Dedicated Sunucu Lisansları** (+3 gün kala hatırlatma) ve yazdırılabilir makbuz.
- **Topluluk Ekonomisi & Reklam Motoru:** Sunucu içi **VIP Rol Mağazası**, 3 yerleşimli yerli sponsorluk kartları (`discover_spotlight`, `friends_sidebar`, `auth_showcase`), **Admin Reklam & Sponsorluk Stüdyosu** (gösterim/tıklama/CTR analitiği), otomatik `/ads.txt` + `/app-ads.txt`, KVKK rıza kapılı **AdSense / AdMob** entegrasyonu ve Admin/VIP/Dedicated için otomatik reklamsız deneyim.

### 🔒 Kurumsal Güvenlik, Depolama & DevEx
- **Birleşik SQLite WAL + FTS5 & Redis:** Sıfır veri kayıplı `kv_store` mimarisi, tam metin arama (FTS5), Redis küme senkronizasyonu, dağıtık hız sınırlayıcı, **Webhook DLQ** ve **AES-256-GCM** şifreli doğrulamalı otomatik yedekler.
- **Uçtan Uca Şifreleme (E2EE) & Modern Kimlik:** 1-e-1 ve Grup DM için **E2EE + TOFU anahtar değişimi uyarısı + Güvenlik Numaraları + E2EE Kasa (Vault)**; **Passkeys (WebAuthn)**, **QR Cihaz Girişi**, **2FA (TOTP)**, **E-posta OTP**, `HttpOnly` oturumlar ve kritik işlemler için 10 dk **Step-Up Admin Auth**.
- **Yönetişim & Gözlemlenebilirlik:** Sıkı CSP, 3 katmanlı Alt-Admin yetkileri (`Süper Admin / Operatör / Moderatör`), Canlı Log Akışı, **Hazır Bulunuşluk (Readiness)** denetimi, config diff + geri alma (Rollback), **Watchdog Telegram/Webhook alarmları**, **AutoMod**, **SIEM JSONL** dışa aktarım, etkileşimli bot butonları, CSP uyumlu **OpenAPI 3.1** (`/api/docs`), `X-Request-Id`, `/api/health` ve **Prometheus** uyumlu `/api/metrics`.

---

## ⌨️ Klavye Kısayolları

| Kısayol | İşlev |
| :--- | :--- |
| `Ctrl + K` | Hızlı Geçiş & Komut Paleti (`#kanal`, `@kişi`, `>komut`, `*favori`) |
| `Ctrl + \` | Zen / Odak Modu Aç / Kapat |
| `Alt + ←` / `Alt + →` | Önceki / Sonraki Kanal Geçmişi |
| `Alt + ↑` / `Alt + ↓` | Kanallar Arası Gezinti (`+ Shift`: Okunmamış kanala atla) |
| `Ctrl + /` | Klavye Kısayolları Penceresi |
| `↑` *(boş mesaj kutusu)* | Gönderilen son mesajı hızlı düzenle |
| `R` *(Lightbox açıkken)* | Görseli 90° saat yönünde döndür (`+` / `-` zoom, `←` / `→` gezin) |
| `Ctrl + Shift + M` / `D` | Global Mikrofon Sustur / Sağırlaştır (Masaüstü) |
| `Ctrl + Shift + O` | Oyun İçi Overlay Tıklama Geçirgenliği Kilidi (Masaüstü) |

---

## 🛠️ Kurulum, Geliştirme & Dağıtım

### Gereksinimler
- **Node.js 20+** (yerleşik `node:sqlite` desteği için **Node.js 22+** önerilir)
- **Masaüstü derlemesi için:** Rust (`rustup` + `cargo`) ve Windows WebView2 (veya macOS Xcode Command Line Tools)
- **Android APK derlemesi için:** Java JDK, Android SDK & Gradle (`client/android/`)

### Kurulum & Geliştirme Komutları
```bash
# Tüm çalışma alanları için bağımlılıkları yükle (kök, server, client, dedicated-server)
npm run install:all

# Eşzamanlı geliştirme sunucusu + istemci (server + vite dev)
npm run dev

# Platform kısayolları (Windows)
start-web.bat                              # Web geliştirme modu (http://localhost:5173 & :4000)
start-desktop.bat                          # Masaüstü (Tauri dev)
dedicated-server\start-dedicated-server.bat # Bağımsız Dedicated Sunucu
```

### Üretim Dağıtımı (Linux / Pelican / Docker)
- **Tek Port Üretim Başlatıcı (LiveKit + Server + Client):**
  ```bash
  bash start.sh
  ```
  - Başlangıçta `livekit-server` ikilisini otomatik indirir, `data/.livekit-secrets` ve `data/livekit.yaml` dosyalarını üretir, `/livekit` proxy'si üzerinden sunar.
  - Güncelleme & yeniden derleme için [update.sh](update.sh), Pelican/Pterodactyl kurulumu için [egg-discord-teamspeak.json](egg-discord-teamspeak.json) kullanılabilir.
- **TURN & Bağımsız Düğüm Dağıtımı:**
  - Coturn TURN sunucusu: [deploy/coturn](deploy/coturn)
  - Dedicated sunucu dağıtımı: [deploy/dedicated](deploy/dedicated)
  - iOS TestFlight / PushKit rehberi: [deploy/ios](deploy/ios)

---

## 🧪 Test & Kalite Doğrulama

```bash
# Birim & Entegrasyon Testleri
npm --prefix server test
npm --prefix dedicated-server test
npm --prefix client test
cargo test --manifest-path client/src-tauri/Cargo.toml

# Derleme, Bütçe & Lint
npm run build:all
npm run check:budget
npm run lint -- --quiet

# Uçtan Uca (Playwright Chromium) & Yük Testi
npm run test:e2e
node scripts/load-test.mjs
```

**`v4.0.5` doğrulanmış test ve bütçe kapsamı:**
- `server`: `node --test` (birim, SQLite WAL, POS, Zod, güvenlik & yapılandırılmış log tatbikatları)
- `dedicated-server`: `node --test` (parity, SQLite WAL, Zod)
- `client`: `Vitest` (yardımcı modüller, i18n paritesi, sanallaştırılmış `MemberList` vb.)
- `client/src-tauri`: `cargo test` (`app_lib`)
- `tests/e2e`: Playwright + `@axe-core/playwright` WCAG 2.1 AA uçtan uca senaryoları (`app.spec.ts` → `v405-hardening-suite.spec.ts`)
- `eslint server/src dedicated-server/src client/src shared --quiet`: **0** hata (`no-explicit-any: error`)
- `npm audit --omit=dev --audit-level=high`: Tüm çalışma alanlarında **0** yüksek/kritik üretim açığı

---

## 📦 İmzalı Sürüm Derleme (Release)

- **Windows İmzalı Kurulum + Tauri Updater Manifesti ([downloads/latest.json](downloads/latest.json)):**
  ```powershell
  powershell -ExecutionPolicy Bypass -File "scripts/release-desktop.ps1"
  ```
  *(OTA güncelleme imzası için `TAURI_SIGNING_PRIVATE_KEY` ortam değişkeni gerekir.)*
- **Android İmzalı APK & AAB (`downloads/Cakma.apk` / `downloads/Cakma.aab`):**
  ```powershell
  powershell -ExecutionPolicy Bypass -File "scripts/release-android.ps1"
  # Play Store AAB dahil derlemek için:
  powershell -ExecutionPolicy Bypass -File "scripts/release-android.ps1" -BundleAab
  ```
- **macOS Universal `.dmg`:**
  ```bash
  bash scripts/release-macos.sh
  ```

---

## 📂 Proje Dizin Yapısı

```text
discord-cakma/
├── client/                                # React 19 + TypeScript + Tailwind + Vite + Tauri + Capacitor
│   ├── src/
│   │   ├── components/
│   │   │   ├── chat/                      # Forum, Wiki, Kanban, BentoMediaGrid, RichPreview, E2eeSafety vb.
│   │   │   ├── settings/                  # 8 kategorili Ayarlar 2.0 + ChangelogTab (v4.0.7 -> v1.0.0)
│   │   │   ├── ui/                        # BottomSheet, EmptyState, SegmentedControl, ToggleSwitch vb.
│   │   │   ├── voice/                     # AudioSpectrumBar, DockableMiniVoicePill, sahne bileşenleri
│   │   │   ├── ChatArea.tsx               # 5-dk gruplama, Canlı Önizleme, Kod Algılama, Sanallaştırma
│   │   │   ├── ChatLightbox.tsx           # 4x zoom, pan, R döndürme, film şeridi, mobil swipe
│   │   │   ├── NotificationCenterDrawer.tsx # Bildirim Geçmişi çekmecesi
│   │   │   ├── QuickSwitcherModal.tsx     # Ctrl+K Komut Paleti (#/@/>/*, >zen, son ziyaretler)
│   │   │   ├── WindowTitleBar.tsx         # Cam üst çubuk, Alt+←/→ geçmişi, breadcrumb, çan
│   │   │   ├── MobileBottomDock.tsx       # Mobilde birleşik ses kapsülü + navigasyon barı
│   │   │   ├── VoiceRoomArea.tsx          # Hibrit P2P/LiveKit SFU, HDR yayın, Spotlight/Gallery
│   │   │   ├── SpeakersOverlay.tsx        # Oyun içi cam saydam konuşanlar overlay'i
│   │   │   ├── AdminDashboardModal.tsx    # Yönetim Kokpiti, MOS grafiği, Reklam Stüdyosu, Audit
│   │   │   └── ...                        # AuthModal, SettingsModal, ServerSettingsModal, Store vb.
│   │   ├── context/                       # 5 Ayrık Bağlam + PresenceStore + VoiceMetricsContext
│   │   ├── utils/                         # proUxHelpers, i18n (5 dil), sqlite/outbox, androidUpdater, testler
│   │   └── index.css                      # Spatial Glass 2.0 koyu/açık semantik tokenlar
│   ├── android/                           # Capacitor 8 Android projesi (versionCode 500, R8 minify)
│   └── src-tauri/                         # Rust Tauri v2 (Tray, Global Shortcut, Overlay, Game Detect)
├── server/                                # Node.js + Express + Socket.io + SQLite WAL + LiveKit Proxy
│   └── src/
│       ├── features/                      # 50+ modüler özellik/rota servisi (POS, Ads, E2EE, SIEM, MOS vb.)
│       ├── sqliteStore.ts                 # Birleşik SQLite WAL + FTS5 deposu
│       ├── messageStore.ts                # Parçalı asenkron mesaj & sayfalama deposu
│       ├── storage.ts                     # Kalıcı yapılandırma & AES-256-GCM yedekleme
│       ├── licenseGenerator.ts            # HMAC-SHA256 lisans üretici
│       └── index.ts                       # Ana sunucu giriş noktası
├── dedicated-server/                      # Lisanslı bağımsız ses & sohbet sunucusu (SQLite WAL/MOS parity)
├── shared/                                # İstemci & sunucu ortak sözleşmeleri (contracts.ts)
├── deploy/                                # Coturn, Dedicated, iOS, Release Runbook & Prometheus/Grafana
├── downloads/                             # İmzalı Cakma-Setup.exe, Cakma.apk, .sha256 ve latest.json
├── scripts/                               # Release, check-bundle-budget, load-test & publish-forgejo-release
├── tests/e2e/                             # Playwright E2E + Axe WCAG 2.1 AA test senaryoları (v405)
├── start.sh                               # Linux / Pelican üretim başlatıcısı (LiveKit + server)
└── update.sh                              # Sunucu güncelleme & yeniden başlatma betiği
```

---

## 📜 Sürüm Kronolojisi (Özet)

| Sürüm | Odak Alanı |
| :--- | :--- |
| **`v5.0.0`** | **Hibrit Sosyal Medya Platformu:** Akış çalışma alanı (`Keşfet / Takip / Sunucular / Kaydedilenler`), 24s Hikayeler + DM yanıt, Profil Duvarı + sabitleme, tek yönlü takip + gizli hesap onayı, satır içi anketler, FTS5 `#etiket` arama, iç içe yorum/repost/alıntı, atomik `₺1–₺5000` cüzdan bahşişi, Sohbet/Ses köprüleri, Admin `Sosyal Moderasyon` ve `social_feed` AdSlot |
| **`v4.0.7`** | **Favori GIF, YouTube/Spotify Gömme, `#kanal`, Ses Teşhisi & Rust Clippy:** Favori/Son GIF sekmeleri + bulut eşitleme, tıkla-oynat YouTube/Spotify kartları + `open.spotify.com` CSP, `w-fit` dikey video, `#kanal` tamamlama/bağlantıları, `MOS/RTT` teşhis popover'ı, tek tık DSP anahtarı, `1x–2x` yayın zoom, Rust alt modülleri + sıfır `.unwrap()` + CI `clippy --all-targets -- -D warnings` |
| **`v4.0.6`** | **Medya/GIF Cilası, Ses Kalitesi Rozeti, i18n, Zod/Logger & Android R8:** `w-fit` sıkı resim/GIF kartları + `GIF` rozeti + tek tık kopyalama + Lightbox `0` sıfırlama, canlı `MOS` + `RTT ms` ses rozeti, tembel `ChatArea`/`VoiceRoomArea` chunk'ları, +35 5-dil i18n anahtarı, genişletilmiş Zod doğrulama + `%100` yapısal `logger`, R8/ProGuard Android APK ve yeni bileşen/dedicated testleri |
| **`v4.0.5`** | **Uçtan Uca Mimari Sertleştirme, Güvenlik & Erişilebilirlik:** Tüm non-test `.ts`/`.tsx` dosyalarının `<800` satır modülerleştirilmesi, sıfır `any` + `no-explicit-any: error`, Zod v4 `VALIDATION_ERROR`, lazy 5-dil i18n, Axe WCAG 2.1 AA, sanallaştırılmış `MemberList`, 110-istemcili `load-test.mjs`, AES-256-GCM/SSRF tatbikatı, `check:budget`, `LOG_FORMAT=json`, Prometheus/Grafana izleme ve Android `-BundleAab` |
| **`v4.0.4`** | **Pro UX, Medya & Etkileşim Cilası:** Next-gen Pause/Undo/Swipe toast'lar, `NotificationCenterDrawer`, `#/@/>/*` + son ziyaretlerli `Ctrl+K`, `Alt+←/→` kanal geçmişi + breadcrumb, birleşik mobil ses kapsülü, 4x zoom/pan/rotate/filmstrip Lightbox, 5-dk gruplama, canlı Markdown önizleme & kod yapıştırma algılama, Kanban/Wiki/Forum yükseltmeleri ve mobil BottomSheet profil kartı |
| **`v4.0.3`** | **Spatial Glass UX Yenilemesi:** Sürüklenebilir kenar çubukları, `Ctrl+\` Zen Modu, Split-View, sadeleştirilmiş header araç menüsü, Yüzen Markdown Toolbar, Bento medya + Spoiler, Spotlight/Filmstrip/Gallery ses sahnesi, canlı ses spektrumu ve `Otomatik (Sistem)` teması |
| **`v4.0.2`** | **Tam SQLite WAL, SFU E2EE & 5-Bağlam:** Tüm depoların SQLite WAL birleşimi, Dedicated sunucu parity, LiveKit SFU E2EE, WASAPI, VIP Rol Mağazası, OpenAPI 3.1 `/api/docs`, SIEM JSONL, IndexedDB Outbox v2 ve 5-bağlam mimarisi |
| **`v4.0.1`** | **Canlı POS, MOS Telemetri & Güvenlik:** Stripe/PayTR/iyzico canlı ödeme, kupon/iade, LiveKit Simulcast ABR & ITU-T MOS grafikleri, Android CallStyle/PiP, Step-Up Admin Auth, Watchdog alarmları |
| **`v4.0.0`** | **Platform & Büyüme Paketi:** Ödeme Hub + cüzdan, dinamik HMAC TURN + Coturn, FCM HTTP v1, App Links (`cakma://` / `/invite/:code`), Yer İmleri, Cevapsız Aramalar, WebP kuyruğu |
| **`v3.0–v3.1`** | **Spatial Glass 2.0 & Yerli Sponsorluk:** WorkspaceShell yeniden tasarımı, 3 slotlu yerli sponsorluk motoru, Admin Reklam Stüdyosu ve KVKK rızalı AdSense/AdMob |
| **`v1.0–v2.5`** | **Çekirdek & Topluluk Altyapısı:** Hibrit P2P/LiveKit SFU, Oyun İçi Overlay, 2FA/Passkeys/QR Giriş, Forum/Wiki/Kanban, Uzaktan Yardım, 12 Tema, `v2.4` Yönetim Kokpiti & `v2.5` Keşfet Merkezi |
