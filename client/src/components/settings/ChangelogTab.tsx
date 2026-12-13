import React from 'react';

interface ChangelogTabProps {
  appVersion: string;
}

export const ChangelogTab: React.FC<ChangelogTabProps> = ({ appVersion }) => {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/25 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm font-bold text-white">Sürüm Geçmişi &amp; Yenilikler</div>
        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
          Güncel: v{appVersion}
        </span>
      </div>

      <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
        {/* v5.0.0 - Latest */}
        <div className="p-3.5 rounded-xl bg-gradient-to-br from-rose-500/[0.16] via-indigo-500/[0.14] to-cyan-500/[0.10] border border-rose-400/40 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-200">v5.0.0 — Hibrit Sosyal Medya Platformu (Akış, 24s Hikayeler, Profil Duvarı &amp; Bahşiş)</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/30 text-rose-100 font-semibold">Yeni</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li><span className="text-rose-300 font-medium">Hibrit Sosyal Akış &amp; 24s Hikayeler:</span> Sol ray (`Akış`) ve 5 sütunlu mobil dock üzerinden erişilen Akış çalışma alanı, degrade/medyalı 24 saatlik hikayeler, görüntüleyenler listesi ve doğrudan DM yanıtı.</li>
            <li><span className="text-cyan-300 font-medium">Çoklu Medya, Anket, Etiket &amp; Ses Davetleri:</span> En fazla 4 görsel/GIF/video, tıkla-oynat YouTube/Spotify gömme kartları, satır içi anketler, `#etiket`/`@kişi` FTS5 araması, alıntı/repost, yer imleri ve canlı ses odası davet kartları.</li>
            <li><span className="text-indigo-300 font-medium">Takip Ağı, Gizli Hesap &amp; Profil Duvarı:</span> Tek yönlü Takipçi/Takipçiler, karşılıklı arkadaşlarda otomatik takip, gizli hesap takip istekleri, `@kullanıcı` duvarı (Gönderi/Medya/Beğeni/Yer İmleri) ve gönderi sabitleme.</li>
            <li><span className="text-amber-300 font-medium">Cüzdan Bahşişi, Sohbet Köprüleri, 5651 Moderasyon &amp; Reklam Slotu:</span> Atomik `₺1–₺5000` cüzdan bahşişi, sohbetten akışa / akıştan sohbete paylaşım, Admin `Sosyal Moderasyon` sekmesi (`gölge kısıt`) ve lisanssız kullanıcılar için `social_feed` AdSlot desteği.</li>
          </ul>
        </div>

        {/* v4.0.7 */}
        <div className="p-3.5 rounded-xl bg-gradient-to-br from-indigo-500/[0.16] via-cyan-500/[0.12] to-emerald-500/[0.08] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-cyan-200">v4.0.7 — Favori GIF, YouTube/Spotify Gömme, #Kanal Tamamlama, Ses Teşhisi &amp; Rust Clippy</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-semibold">Önceki</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li><span className="text-cyan-300 font-medium">Favori &amp; Son GIF + Bulut Eşitleme:</span> GIF Seçiciye `Tümü / Favoriler / Son Kullanılan` sekmeleri ve tekli GIF kartlarına yıldız ekleme düğmesi geldi; tercihler hesap `/api/user-prefs` ile eşitlenir.</li>
            <li><span className="text-rose-300 font-medium">Tıkla-Oynat YouTube &amp; Spotify Kartları + Dikey Video:</span> Güvenlik-first click-to-play gömme kartları (`open.spotify.com` CSP izni) ve dikey videolarda sağ boşluğu kaldıran `w-fit` sıkı oynatıcı eklendi.</li>
            <li><span className="text-indigo-300 font-medium">Canlı `#kanal` Otomatik Tamamlama &amp; Okunmamış Ayıracı:</span> Sohbette `#kanal` yazarken otomatik tamamlama açılır penceresi ve mesaj içinde tıklanabilir kanal bağlantıları geldi.</li>
            <li><span className="text-emerald-300 font-medium">Ses Teşhis Popover, Tek Tık DSP &amp; Yayın Yakınlaştırma:</span> `MOS/RTT` rozetine tıklayınca canlı `RTT / Jitter / Paket Kaybı / Transport` teşhis grafiği, ses dokunda tek tık Gürültü Engelleme anahtarı ve yayınlarda `1x / 1.5x / 2x` zoom eklendi.</li>
            <li><span className="text-amber-300 font-medium">Rust Modülerleştirme, Sıfır `.unwrap()` &amp; CI Clippy:</span> Tauri `platform`, `remote_assist` ve `screen_capture` dosyaları temiz alt modüllere bölündü; `cargo clippy --all-targets -- -D warnings` CI kapısına eklendi.</li>
          </ul>
        </div>

        {/* v4.0.6 */}
        <div className="p-3.5 rounded-xl bg-gradient-to-br from-cyan-500/[0.14] via-emerald-500/[0.10] to-indigo-500/[0.06] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-cyan-200">v4.0.6 — Sıkı Medya Kartları, Ses Kalitesi Rozeti, 5-Dil i18n, Zod/Logger &amp; Android R8</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-semibold">Önceki</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li><span className="text-cyan-300 font-medium">Görsel/GIF Kart &amp; Lightbox Cilası:</span> Tekli resim ve GIF&apos;lerde sağdaki boş kutu kaldırıldı (`w-fit`, `object-contain`), köşeye `GIF` rozeti ve tek tıkla bağlantı kopyalama düğmesi, görsellere yükleme shimmer&apos;ı ve Lightbox&apos;a `0` sıfırlama kısayolu ile `aria-label` eklendi.</li>
            <li><span className="text-emerald-300 font-medium">Ses Kalitesi &amp; Chunk Optimizasyonu:</span> Ses odası başlığında canlı `MOS` + `RTT ms` rozeti, konuşan üye kartlarında vurgulu halka ve ağır `ChatArea`/`VoiceRoomArea` alt modüllerinde tembel (`lazy`) parçalama uygulandı.</li>
            <li><span className="text-sky-300 font-medium">5-Dil i18n, Zod &amp; Yapısal Logger:</span> Ses/medya/kanal/ayarlar arayüzüne +35 i18n anahtarı eklendi, yüksek trafikli API/Soket uç noktalarına Zod şemaları yayıldı ve sunucu/dedicated tarafındaki tüm doğrudan `console.*` çağrıları yapısal `logger`&apos;a taşındı.</li>
            <li><span className="text-amber-300 font-medium">Android R8/ProGuard &amp; Bileşen Testleri:</span> Release APK derlemesinde R8 kod/kaynak küçültme (`minifyEnabled true`) aktif edildi; `BentoMediaGrid`, `ChatLightbox` ve dedicated HTTP/logger testleri eklendi.</li>
          </ul>
        </div>

        {/* v4.0.5 */}
        <div className="p-3.5 rounded-xl bg-gradient-to-br from-emerald-500/[0.12] via-sky-500/[0.08] to-indigo-500/[0.04] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-200">v4.0.5 — Uçtan Uca Mimari Sertleştirme, Güvenlik &amp; Erişilebilirlik</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-semibold">Önceki</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li><span className="text-emerald-300 font-medium">Modüler Mimari &amp; Sıfır `any`:</span> İstemci, sunucu ve dedicated kaynaklarının tamamı &lt;800 satır modüllere bölündü; Zod v4 istek/soket doğrulama şemaları (`VALIDATION_ERROR`) ve katı ESLint `no-explicit-any: error` devreye alındı.</li>
            <li><span className="text-sky-300 font-medium">Lazy 5-Dil i18n &amp; WCAG 2.1 AA:</span> TR/EN/DE/RU/FR sözlükleri dinamik `import()` parçalarına bölündü (`347 kB` ana paket); Axe WCAG 2.1 AA denetiminden 0 kritik/ciddi ihlal ile geçildi.</li>
            <li><span className="text-violet-300 font-medium">Üye Listesi Sanallaştırma &amp; Ölçek:</span> 500+ üyeli sunucular için kaydırmalı DOM sanallaştırma, 110 eşzamanlı istemci yük testi ve AES-256-GCM/SSRF/CSP güvenlik tatbikatı eklendi.</li>
            <li><span className="text-amber-300 font-medium">CI Bütçesi, İzleme &amp; AAB:</span> Otomatik `check:budget` (`&lt;=380 kB`), yapılandırılmış `LOG_FORMAT=json` loglama, Prometheus/Grafana panosu, Android `-BundleAab` ve sıfır yüksek/kritik üretim bağımlılığı açığı sağlandı.</li>
          </ul>
        </div>

        {/* v4.0.4 */}
        <div className="p-3.5 rounded-xl bg-gradient-to-br from-sky-500/[0.10] via-emerald-500/[0.06] to-indigo-500/[0.04] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-sky-200">v4.0.4 — Pro UX, Medya &amp; Etkileşim Cilası</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-semibold">Önceki</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li><span className="text-emerald-300 font-medium">Gelişmiş Komut Paleti &amp; Geçmiş Çubuğu:</span> `Ctrl+K` akıllı `#/@/&gt;/*` ön ek çipleri, son ziyaret edilenler, vurgulanan eşleşmeler, Alt+Sol/Sağ kanal geçmişi düğmeleri ve tıklanabilir breadcrumb eklendi.</li>
            <li><span className="text-sky-300 font-medium">Bildirim Merkezi &amp; Akıllı Toast&apos;lar:</span> Üzerine gelindiğinde duraklayan sayaçlı bildirimler, geri al (Undo) eylem düğmesi, sağa kaydırarak kapatma ve Çan simgesinden açılan Bildirim Geçmişi çekmecesi eklendi.</li>
            <li><span className="text-violet-300 font-medium">Pro Lightbox &amp; Canlı Mesaj Önizleme:</span> 4x yakınlaştırma, `R` ile 90° döndürme, yakınlaştırılmış sürükleme, alt küçük resim şeridi, 5 dakikalık mesaj gruplama, canlı Markdown önizleme ve çok satırlı kod sarma önerisi geldi.</li>
            <li><span className="text-amber-300 font-medium">Kanban, Wiki, Forum &amp; Mobil Profil Cila:</span> Kanban görev arama/ilerleme çubuğu/gecikmiş tarih vurgusu, Wiki okuma süresi &amp; İçindekiler (TOC), Forum Kart/Liste görünüm seçicisi ve mobilde Bottom Sheet profil kartı eklendi.</li>
          </ul>
        </div>

        {/* v4.0.3 */}
        <div className="p-3.5 rounded-xl bg-gradient-to-br from-sky-500/[0.10] via-emerald-500/[0.06] to-indigo-500/[0.04] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-sky-200">v4.0.3 — Kapsamlı Arayüz &amp; Tasarım Yenilemesi (Spatial Glass UX)</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-semibold">Önceki</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li><span className="text-emerald-300 font-medium">Esnek Çalışma Alanı:</span> Sürüklenebilir kanal/üye sütunları, 1280px+ yan yana Split-View alt konu/ses sohbeti ve `Ctrl+\` Zen (Odak) Modu eklendi.</li>
            <li><span className="text-sky-300 font-medium">Sadeleştirilmiş Üst Çubuk &amp; Kanal Gezintisi:</span> 4 ana düğme + kategorize Kanal Araçları menüsü, anlık kanal filtresi, Favori Kanallar ve okunmamış `↑/↓` hapları eklendi.</li>
            <li><span className="text-violet-300 font-medium">Sohbet &amp; Medya Akışı:</span> Metin seçimiyle açılan Yüzen Markdown Araç Çubuğu, 2-4+ görselli Bento kolaj + Spoiler bulanıklaştırma, Yüzen Tarih Hapı ve en sık 3 emoji tepki barı eklendi.</li>
            <li><span className="text-amber-300 font-medium">Ses Sahnesi, Otomatik Tema &amp; Mobil Sheet:</span> Spotlight/Filmstrip/Gallery modları, canlı ses spektrumu, Cinema Auto-Hide, Mini Ses Kapsülü, `Otomatik (Sistem)` gün/gece teması ve mobilde sürükle-kapat Bottom Sheet&apos;ler eklendi.</li>
          </ul>
        </div>

        {/* v4.0.2 */}
        <div className="p-3.5 rounded-xl bg-gradient-to-br from-sky-500/[0.10] via-emerald-500/[0.06] to-indigo-500/[0.04] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-sky-200">v4.0.2 — Tam SQLite WAL, SFU E2EE, Üretici Ekonomisi &amp; 5-Bağlam Mimarisi</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-semibold">Önceki</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li><span className="text-emerald-300 font-medium">SQLite WAL &amp; Dayanıklılık:</span> Tüm JSON depoları SQLite WAL&apos;a birleştirildi; dağıtık hız sınırlayıcı, Webhook DLQ ve AES-256-GCM yedek doğrulama eklendi.</li>
            <li><span className="text-sky-300 font-medium">Dedicated &amp; Medya Yükseltmeleri:</span> Dedicated sunucu SQLite WAL/LiveKit/MOS paritesi, LiveKit SFU E2EE, WASAPI ses modu ve özel sanal kamera arka planları eklendi.</li>
            <li><span className="text-violet-300 font-medium">Topluluk Ekonomisi &amp; DevEx:</span> Sunucu VIP rol mağazası, OpenAPI 3.1 + CSP uyumlu `/api/docs`, etkileşimli bot butonları ve SIEM JSONL dışa aktarımı eklendi.</li>
            <li><span className="text-amber-300 font-medium">5-Bağlam Mimarisi &amp; Çevrimdışı Kuyruk:</span> Tekil soket bağlamı tamamen kaldırılarak 5 ayrık bağlama bölündü; IndexedDB Outbox v2 ve 5 dilde tam i18n paritesi sağlandı.</li>
          </ul>
        </div>

        {/* v4.0.1 */}
        <div className="p-3.5 rounded-xl bg-gradient-to-br from-sky-500/[0.10] via-emerald-500/[0.06] to-indigo-500/[0.04] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-sky-200">v4.0.1 — SQLite Migrasyon, Canlı POS, MOS Telemetri &amp; Kurumsal Güvenlik</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-semibold">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-200 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Birleşik SQLite WAL &amp; Sürümlü Migrasyonlar:</span> Tüm ödeme, reklam, yer imi, cevapsız arama, FCM ve çekiliş depoları sıfır veri kaybıyla <code className="text-sky-200">kv_store</code> tablosuna taşındı; Redis küme olayları genişletildi.</li>
            <li><span className="text-white font-semibold">Canlı POS API&apos;leri, Kuponlar, İade &amp; Otomatik Yenileme:</span> Stripe / PayTR / iyzico canlı checkout adaptörleri, yüzde/tutar kupon kodları, Admin iade işlemi ve cüzdandan otomatik lisans yenileme (+3 gün kala hatırlatma) eklendi.</li>
            <li><span className="text-white font-semibold">LiveKit Simulcast ABR &amp; ITU-T MOS Ses Kalitesi:</span> İzleyici çözünürlük katman geçişi, gerçek zamanlı MOS kalitesi raporu, Prometheus ölçütleri ve Admin Paneli MOS grafiği geldi.</li>
            <li><span className="text-white font-semibold">Android CallStyle / PiP &amp; Ses Odası Tepkileri:</span> Android 12+ yerel <code className="text-sky-200">CallStyle</code> gelen arama bildirimi, PiP durum dinleyicisi, ses odasında canlı emoji patlaması ve iOS TestFlight/PushKit hazırlığı eklendi.</li>
            <li><span className="text-white font-semibold">Step-Up Admin Auth, Proaktif Alarm &amp; Gelişmiş Arama:</span> Kritik işlemler için 10 dk Step-Up token, sıkı CSP başlıkları, Watchdog Telegram/Webhook alarmları, <code className="text-sky-200">in:</code> / <code className="text-sky-200">before:</code> / <code className="text-sky-200">after:</code> arama filtreleri ve ana paket küçültme tamamlandı.</li>
          </ul>
        </div>

        {/* v4.0.0 */}
        <div className="p-3.5 rounded-xl bg-gradient-to-br from-emerald-500/[0.08] via-indigo-500/[0.05] to-transparent border border-emerald-400/25 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-200">v4.0.0 — Tam Platform, Sanal POS, HMAC TURN &amp; Büyüme Paketi</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-zinc-300 font-semibold">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-200 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Çok Sağlayıcılı Ödeme Hub &amp; Cüzdan Yükleme:</span> <code className="text-emerald-200">iyzico</code>, <code className="text-emerald-200">PayTR</code>, <code className="text-emerald-200">Shopier</code> ve <code className="text-emerald-200">Stripe</code> adaptörleri, Lisans Mağazası içi Bakiye Yükleme, Sandbox 3DS simülasyonu, HMAC webhook bakiye işleme ve yazdırılabilir makbuz HTML eklendi.</li>
            <li><span className="text-white font-semibold">HMAC-SHA1 Dinamik TURN &amp; Coturn Dağıtımı:</span> RFC 5389 / coturn <code className="text-emerald-200">use-auth-secret</code> zamanlı TURN kimlikleri (<code className="text-emerald-200">/api/rtc/ice-servers</code>), istemci <code className="text-emerald-200">useDynamicIceServers</code> yenileme ve tek komutluk <code className="text-emerald-200">deploy/coturn/</code> Docker kurulumu geldi.</li>
            <li><span className="text-white font-semibold">Android FCM HTTP v1 &amp; Deep Links / App Links:</span> RS256 OAuth bildirim köprüsü, <code className="text-emerald-200">/.well-known/assetlinks.json</code> ve <code className="text-emerald-200">cakma://</code> / <code className="text-emerald-200">/invite/:code</code> derin bağlantı otomatik davet açılışı eklendi.</li>
            <li><span className="text-white font-semibold">Büyüme, Yer İmleri, Cevapsız Arama &amp; WebP Kuyruğu:</span> OpenGraph <code className="text-emerald-200">/invite/:code</code> önizleme sayfası, çapraz cihaz senkron <code className="text-emerald-200">/api/bookmarks</code>, 1-tıkla Geri Ara özellikli <code className="text-emerald-200">Cevapsız Aramalar</code> ve otomatik istemci WebP görsel sıkıştırma kuyruğu eklendi.</li>
          </ul>
        </div>

        {/* v3.1.0 */}
        <div className="p-3.5 rounded-xl bg-gradient-to-br from-amber-500/[0.08] via-indigo-500/[0.05] to-transparent border border-amber-400/25 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-200">v3.1.0 — Yerli Sponsorluk &amp; AdSense / AdMob Altyapısı</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-zinc-300 font-semibold">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-200 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Yerli Sponsorluk Motoru (3 Slot):</span> Keşfet &amp; Sunucu Merkezi (<code className="text-amber-200">discover_spotlight</code>), Arkadaşlar sağ sütunu (<code className="text-amber-200">friends_sidebar</code>) ve Giriş Vitrini (<code className="text-amber-200">auth_showcase</code>) alanlarına <code className="text-amber-200">Sponsorlu / Reklam</code> etiketli, oturum içi kapatılabilir cam kartlar eklendi.</li>
            <li><span className="text-white font-semibold">Admin Reklam &amp; Sponsorluk Stüdyosu:</span> Kampanya CRUD, canlı önizleme, gösterim/tıklama/CTR analitiği, Google AdSense (Web) + Google AdMob (Android) yapılandırması ve otomatik <code className="text-amber-200">/ads.txt</code> / <code className="text-amber-200">/app-ads.txt</code> servisi eklendi.</li>
            <li><span className="text-white font-semibold">Otomatik Reklamsız Deneyim &amp; KVKK Uyumu:</span> Adminler ve aktif VIP/Dedicated lisans sahipleri otomatik reklamsız olur; 3. parti AdSense/AdMob betikleri yalnızca kullanıcının Ayarlar → Güvenlik içindeki açık KVKK rızasıyla yüklenir ve Tauri masaüstünde asla çalışmaz.</li>
          </ul>
        </div>

        {/* v3.0.0 */}
        <div className="p-3.5 rounded-xl bg-gradient-to-br from-indigo-500/[0.08] via-cyan-500/[0.05] to-transparent border border-indigo-400/25 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-indigo-200">v3.0.0 — Spatial Glass 2.0 Complete Edition</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-zinc-300 font-semibold">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-200 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Sunucu Ayarları Workspace 2.0:</span> Sunucu ayarları <code className="text-indigo-200">WorkspaceShell</code> altında 4 temiz gruba ayrıldı; canlı sekme arama, Boost seviye rozetleri ve canlı Diff Kaydet çubuğu eklendi.</li>
            <li><span className="text-white font-semibold">Lisans Mağazası Workspace 2.0:</span> Karşılaştırma matrisi, alt cüzdan bakiyesi kartı, güvenli pano kopyalama ve Tauri masaüstü <code className="text-indigo-200">top-9</code> başlık uyumlu süre uzatma deneyimi geldi.</li>
            <li><span className="text-white font-semibold">Sinematik Giriş &amp; Sosyal Paket:</span> 2 sütunlu <code className="text-indigo-200">AuthModal</code> vitrini, cam kartlı <code className="text-indigo-200">Arkadaşlar</code> panosu ve <code className="text-indigo-200">UserProfileModal</code> yenilendi.</li>
            <li><span className="text-white font-semibold">2 Sütunlu Canlı Yayın Stüdyosu &amp; Ses Sahnesi:</span> <code className="text-indigo-200">GoLiveModal</code> canlı önizleme + ayar stüdyosu olarak ayrıldı, <code className="text-indigo-200">Ses Odası</code> başlığı, konuşmacı halkaları ve alt kontrol barı Spatial Glass 2.0 tasarımına yükseltildi.</li>
          </ul>
        </div>

        {/* v2.5.0 */}
        <div className="p-3.5 rounded-xl bg-indigo-500/[0.07] border border-indigo-400/25 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-indigo-300">v2.5.0 — Spatial Glass 2.0 Keşfet &amp; Sunucu Merkezi</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-zinc-300 font-semibold">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Birleşik Keşfet &amp; Sunucu Merkezi:</span> Sunucu Ekle/Bağlan ve Keşfet&amp;Rehber tek <code className="text-indigo-200">WorkspaceShell</code> altında birleşti; masaüstünde pencere sürükleme/küçültme/kapatma başlık çubuğu açık kalır.</li>
            <li><span className="text-white font-semibold">Canlı Önizlemeli Sunucu Oluşturma Stüdyosu:</span> Özel görsel yükleme, açıklama, kapak gradyanı, keşfet etiketleri, canlı kart + sol çubuk önizlemesi ve şablon kanal ağacı eklendi.</li>
            <li><span className="text-white font-semibold">Topluluk Spotlight &amp; Detay Çekmecesi:</span> Öne çıkan topluluk vitrini, popüler etiket filtreleri ve katılmadan önce kanallarla kuralları gösteren yan önizleme çekmecesi geldi.</li>
            <li><span className="text-white font-semibold">Bağlantı &amp; Ping Merkezi + Etkileşimli Rehber:</span> Pano yapıştırmalı davet doğrulama, <code className="text-indigo-200">/api/health</code> canlı Ping &amp; Favori Dedicated sunucu kayıtları ve tek tıkla kopyalanabilir Slash Komut kataloğu eklendi.</li>
          </ul>
        </div>

        {/* v2.4.0 */}
        <div className="p-3.5 rounded-xl bg-emerald-500/[0.06] border border-emerald-500/25 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-300">v2.4.0 — Spatial Glass 2.0 Yönetim Konsolu &amp; Ayarlar Yenilemesi</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Ortak Spatial Glass 2.0 Çalışma Alanı:</span> Kullanıcı Ayarları ve Sistem Yönetim Konsolu; sol kategorize ray, breadcrumb üst çubuk, canlı arama ve <code className="text-emerald-200">ESC</code> kapatma deneyimiyle tam ekran çalışma alanına taşındı.</li>
            <li><span className="text-white font-semibold">Kullanıcı Ayarları 2.0 (8 Kategori):</span> 8 temiz kategori + üst alt-sekmeler, hedef kartı vurgulayan canlı arama, <code className="text-emerald-200">JSON Profil Yedeği</code> dışa/içe aktarma, bulut eşitleme ve kategori bazlı varsayılana sıfırlama eklendi.</li>
            <li><span className="text-white font-semibold">Sistem Yönetim Kokpiti &amp; Komut Paleti:</span> 7 lazy modül, modül içi <code className="text-emerald-200">Ctrl+K</code> Komut Paleti, <code className="text-emerald-200">Hazır Bulunuşluk (Readiness)</code> taraması, Canlı Log Akışı duraklatma ve 3 katmanlı Alt-Admin yetkileri (<code className="text-emerald-200">Süper Admin / Operatör / Moderatör</code>) geldi.</li>
            <li><span className="text-white font-semibold">Yapılandırma Farkı &amp; Geri Alma (Rollback):</span> Gizli alanları maskeleyen canlı Diff Kaydet çubuğu ve son 15 yapılandırma değişikliğini tek tıkla geri yükleyebilen Revizyon Geçmişi eklendi.</li>
          </ul>
        </div>

        {/* v2.3.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v2.3.0 — Medya Stüdyosu, Çekiliş &amp; Takım Bölücü, Ortak Defter &amp; Sunucu Otomasyonu</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white/60 font-semibold">Arşiv</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Ses, Yayın &amp; Medya Stüdyosu:</span> Çoklu Yayın 2×2 Izgarasında her yayına tek tıkla <code className="text-emerald-200">Odakla</code>, <code className="text-emerald-200">15s / 30s</code> Anlık Yayın Geri Sarma (<code className="text-emerald-200">0.5x / 1x / 1.5x</code>) ve oy sıralamalı <code className="text-emerald-200">Ortak DJ Kuyruğu &amp; Vote-Skip</code> eklendi.</li>
            <li><span className="text-white font-semibold">Sosyal, Başarım &amp; Oyun Etkileşimi:</span> Kişisel gizli arkadaş notu editörü, 10 rozetli Başarım Vitrini, geri sayımlı <code className="text-emerald-200">/cekilis &lt;süre&gt; &lt;ödül&gt;</code> kartları ve ses odası katılımcılarını dengeli bölen <code className="text-emerald-200">/takim</code> / Takım Bölücü eklendi.</li>
            <li><span className="text-white font-semibold">Verimlilik &amp; Güçlü Kullanıcı:</span> Etiket/not destekli Yer İmleri 2.0 + <code className="text-emerald-200">Kendime Notlar</code> sekmesi, Türkçe duyarlı Anahtar Kelime Bildirim Alarmları, Canlı Ortak Kod/Markdown Defteri ve token tabanlı Çoklu Hesap Hızlı Geçişi sunuldu.</li>
            <li><span className="text-white font-semibold">Sunucu Yönetimi &amp; Otomasyon:</span> Temizlenmiş <code className="text-emerald-200">.json Snapshot</code> tam yedek dışa/içe aktarımı, SSRF korumalı RSS/Atom/GitHub/YouTube akış abonelikleri ve kanal otomatik arşiv / zamanlanmış yavaş mod eklendi.</li>
          </ul>
        </div>

        {/* v2.2.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v2.2.0 — Oyun İçi Klip Kısayolu, Kalıcı Ses Transkripti, QR Giriş &amp; Akıllı Performans</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 font-medium">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Global Klip Kısayolu &amp; Overlay v2:</span> <code className="text-emerald-200">Alt+F10</code> ile oyun içinden anında klip yakalama, ses odasında <code className="text-emerald-200">30s / 60s</code> tampon süresi seçimi, Overlay v2 FPS rozeti, canlı sohbet bildirim banner&apos;ı ve alt araç çubuğu klip düğmesi eklendi.</li>
            <li><span className="text-white font-semibold">Kalıcı Aranabilir Sesli Mesaj Transkripti:</span> Sesli mesaj yazıya döküldüğünde metin sunucuya (<code className="text-emerald-200">/api/messages/.../transcript</code>) ve SQLite FTS5 arama indeksine kaydedilir; oda içi aramalarda bulunabilir.</li>
            <li><span className="text-white font-semibold">Yerleşik Slash Komutları, Emoji &amp; Sunucu Tabanlı Hatırlatıcılar:</span> <code className="text-emerald-200">/zar [NdM]</code>, <code className="text-emerald-200">/yazi-tura</code>, <code className="text-emerald-200">/hatirlat &lt;süre&gt;</code>, <code className="text-emerald-200">:emoji:</code> kısa kod otomatik tamamlaması ve mesajlarda tek tıkla <code className="text-emerald-200">15 dk Sonra Hatırlat</code> eklendi.</li>
            <li><span className="text-white font-semibold">QR Kod ile Hızlı Cihaz Girişi &amp; Taslak Eşitleme:</span> Giriş ekranında 2 dakikalık tek kullanımlık QR / 6 haneli eşleştirme kodu (<code className="text-emerald-200">/api/auth/qr/*</code>), açık cihazdan onaylama ve cihazlar arası mesaj taslağı senkronizasyonu (<code className="text-emerald-200">sync_message_draft</code>) eklendi.</li>
            <li><span className="text-white font-semibold">Üye Listesi Optimizasyonu &amp; Modern Masaüstü Menüleri:</span> Büyük sunucular için <code className="text-emerald-200">MemberList</code> memoizasyonu ve 80&apos;erli aşamalı sayfalama, tekilleştirilmiş ağ teşhisi hizalaması ve Spatial Glass v2 sağ tık tepsi menüsü sunuldu.</li>
          </ul>
        </div>

        {/* v2.1.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v2.1.0 — WebCodecs RAW Yayın, Watchdog Bakım, Çevrimdışı Önbellek &amp; Topluluk Otomasyonu</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 font-medium">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">WebCodecs RAW1 Kare Hattı:</span> Destekleyen sistemlerde <code className="text-emerald-200">RAW1</code> piksel paketleri doğrudan <code className="text-emerald-200">MediaStreamTrackGenerator</code> <code className="text-emerald-200">VideoFrame</code> hattına aktarılarak JPEG sıkıştırma gecikmesi azaltıldı (<code className="text-emerald-200">WebCodecs RAW</code> rozeti).</li>
            <li><span className="text-white font-semibold">Parçalı Sürdürülebilir Yükleme &amp; S3/R2 Env Desteği:</span> 4 MB üstü dosyalar 1 MB parçalar halinde 3 yeniden deneme ile <code className="text-emerald-200">/api/upload/chunked/*</code> üzerinden yüklenir; sunucu <code className="text-emerald-200">S3_*</code> ortam değişkenleriyle harici nesne depolamaya otomatik aktarabilir.</li>
            <li><span className="text-white font-semibold">Yönetici Watchdog Paneli &amp; SQLite VACUUM INTO Yedeği:</span> Yönetici konsoluna canlı WAL boyutu, ilişkisel indeks sayıları, event-loop gecikmesi, tek tıkla WAL Checkpoint, hayalet ses kanalı temizliği ve tutarlı <code className="text-emerald-200">.sqlite</code> anlık yedek indirme eklendi.</li>
            <li><span className="text-white font-semibold">Dinamik Geçici Ses Odaları &amp; Davet Atıflı Hoş Geldin:</span> Geçici oda sahipleri için <code className="text-emerald-200">Odamı Düzenle</code> (ad, kullanıcı sınırı, şifre), hoş geldin mesajlarında <code className="text-emerald-200">{'{inviter}'}</code> yer tutucusu ve canlı ses altyazılarından tek tıkla Toplantı Notlarına (<code className="text-emerald-200">.md</code>) aktarım eklendi.</li>
            <li><span className="text-white font-semibold">Çevrimdışı IndexedDB Önbellek &amp; Android CallStyle Bildirimler:</span> Son ziyaret edilen kanallar çevrimdışı açılışta anında yüklenir; Android&apos;de doğrudan arama Kabul Et/Reddet aksiyonlu tam ekran <code className="text-emerald-200">CallStyle</code> çağrı bildirimi eklendi.</li>
          </ul>
        </div>

        {/* v2.0.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v2.0.0 — Büyük Mimari, GPU Yayın &amp; Yapay Zekâ Ses Güncellemesi</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 font-medium">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Hibrit GPU Ekran Yakalama (WGC + D3D11):</span> Windows masaüstü yayınlarında <code className="text-emerald-200">Windows.Graphics.Capture</code> + Direct3D11 donanım hızlandırmalı yakalama, kare bütçesine göre adaptif JPEG kalite ve otomatik GDI yedeği (<code className="text-emerald-200">GPU WGC / GDI</code>) eklendi.</li>
            <li><span className="text-white font-semibold">Gerçek Nöral RNNoise WASM Gürültü Engelleme:</span> <code className="text-emerald-200">@jitsi/rnnoise-wasm</code> tabanlı 48 kHz AudioWorklet (<code className="text-emerald-200">rnnoise_ai</code>) profiliyle gerçek zamanlı derin öğrenme tabanlı mikrofon gürültü temizleme eklendi.</li>
            <li><span className="text-white font-semibold">Zengin Sohbet &amp; Medya Editörü:</span> Gönderim öncesi görsel çizim/ok/kutu/mozaik sansür ve 90° döndürme editörü, çoklu görsel <code className="text-emerald-200">MediaAlbumGrid</code> kolajı, <code className="text-emerald-200">1x / 1.5x / 2x</code> + PiP destekli video oynatıcı ve dokunmatik sağa kaydırarak yanıtlama (<code className="text-emerald-200">haptic</code>) eklendi.</li>
            <li><span className="text-white font-semibold">İstemci Modülerizasyon &amp; İlişkisel SQLite Watchdog:</span> Ana paket boyutu code-splitting ile <code className="text-emerald-200">500 kB</code> altına düşürüldü, sunucu tarafında ilişkisel <code className="text-emerald-200">servers_index / channels_index / server_members_index</code> tabloları ve otomatik WAL checkpoint &amp; hayalet ses oturumu temizleyen <code className="text-emerald-200">ServerHealthWatchdog</code> devreye alındı.</li>
          </ul>
        </div>

        {/* v1.9.2 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v1.9.2 — Ekran Paylaşımı Kararlılık &amp; WASAPI Bellek Düzeltmesi</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 font-medium">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">WASAPI Ses Yakalama Çökme Düzeltmesi:</span> Windows masaüstü uygulamasında ekran veya pencere paylaşımı başlatılırken <code className="text-emerald-200">PROPVARIANT / VT_BLOB</code> bellek yönetiminin yol açtığı ani kapanma (<code className="text-emerald-200">0xC0000374</code>) <code className="text-emerald-200">CoTaskMemAlloc</code> ve <code className="text-emerald-200">ManuallyDrop</code> ile kalıcı olarak giderildi.</li>
            <li><span className="text-white font-semibold">Donmuş Pencere &amp; GDI Koruması:</span> Yanıt vermeyen pencereler <code className="text-emerald-200">IsHungAppWindow</code> ile atlanır, monitör ölçekleme bellek içi <code className="text-emerald-200">StretchBlt</code> ile daha kararlı çalışır.</li>
          </ul>
        </div>

        {/* v1.9.1 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v1.9.1 — Uygulama İçi Ekran/Pencere Seçici &amp; Türkçe Ses Çözümleme</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 font-medium">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Uygulama İçi Canlı Ekran &amp; Pencere Seçici:</span> Windows masaüstü uygulamasında dışarıya açılan WebView2 sistem penceresi (<code className="text-emerald-200">tauri.localhost</code> seçicisi) kaldırıldı; ekran ve pencereler canlı önizleme görselleriyle doğrudan <code className="text-emerald-200">GoLiveModal</code>, 1-e-1 arama ve hızlı ekran görüntüsü içinden seçilir ve WASAPI uygulama/sistem sesi aktarılır.</li>
            <li><span className="text-white font-semibold">Doğru Türkçe Sesli Mesaj Çözümleme:</span> Yerel Whisper motoru <code className="text-emerald-200">whisper-base (q8)</code> modeline yükseltildi, stereo-mono karıştırma, sessizlik kırpma ve düşük ses normalleştirme eklendi; konuşma dili varsayılan olarak Türkçe (<code className="text-emerald-200">TR</code>) kilitlenir ve oynatıcıda hızlı dil değiştirme (<code className="text-emerald-200">TR / EN / DE / RU / FR / OTO</code>) düğmesi sunar.</li>
          </ul>
        </div>

        {/* v1.9.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v1.9.0 — Spatial Glass v2 Arayüz Yenilemesi</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 font-medium">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Spatial Glass v2 Masaüstü &amp; Mobil İskeleti:</span> Yüzen sunucu/kanal adaları, entegre şeffaf başlık çubuğu, sol alta sabitlenen ortak <code className="text-emerald-200">FloatingUserPod</code> kullanıcı kapsülü, mobil cihazlarda 4 sekmeli <code className="text-emerald-200">MobileBottomDock</code> ve dinamik ortam renk sızıntılı arka plan eklendi.</li>
            <li><span className="text-white font-semibold">Kapsül Mesaj Kutusu &amp; Hibrit Sohbet Akışı:</span> Kalabalık yazma çubuğu sadeleştirilip tüm medya/anket/LFG araçları <code className="text-emerald-200">+</code> eylem tepsisinde toplandı; DM ve grup sohbetlerinde cam balonlar, kanallarda ise temiz akış + kapsül tepki barı uygulandı.</li>
            <li><span className="text-white font-semibold">Sinematik Ses Sahnesi &amp; Akıllı GPU Koruma:</span> Konuşan katılımcılar için halka aura, aktif yayında hareketsiz kalan alt kontrol barında otomatik karartma, tekdüze etkinlik menüsü ve oyun/arka planda otomatik bulanıklık tasarruf modu eklendi.</li>
          </ul>
        </div>

        {/* v1.8.2 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v1.8.2 — SQLite Veri Güvenliği &amp; Masaüstü/Mobil Düzeltmeleri</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 font-medium">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">SQLite Geçmiş &amp; Medya Koruması:</span> Otomatik artık dosya temizleyici artık SQLite&apos;daki tüm eski mesaj eklerini, Wiki/Kanban görsellerini ve etkinlik medyalarını korur; <code className="text-emerald-200">/temizle</code> komutu ve toplu mesaj silme 300 mesaj öncesi geçmişi silmez; <code className="text-emerald-200">/api/storage/prune</code> kullanıcı avatarlarını, sunucu ikonlarını, emojileri ve sabitlenmiş ekleri korur.</li>
            <li><span className="text-white font-semibold">Tam SQLite İşlem Desteği:</span> 300 mesaj öncesindeki eski mesajlarda tepki, düzenleme, sabitleme, iletme ve süreli mesaj imhası eksiksiz çalışır; kanal/sunucu silindiğinde SQLite kalıntıları temizlenir ve sunucu yedek geri yükleme <code className="text-emerald-200">stage/wiki/kanban</code> kanallarını korur.</li>
            <li><span className="text-white font-semibold">Tauri &amp; Android Uyumluluk Düzeltmeleri:</span> Davet linkleri ve <code className="text-emerald-200">Uygulamayı İndir</code> modalı masaüstü/mobilde gerçek sunucu adresini üretir; dedicated sunucu <code className="text-emerald-200">localStorage</code> anahtarı senkronize edildi ve Android bildirim hızlı yanıtı ham <code className="text-emerald-200">IP:Port</code> sunucuları da destekler.</li>
          </ul>
        </div>

        {/* v1.8.1 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v1.8.1 — Yönetim Konsolu Telemetri &amp; Grafik İyileştirmeleri</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 font-medium">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Gerçek Zamanlı Sparkline &amp; CPU/Gecikme Düzeltmesi:</span> Grafiklerde birincil ve kesikli ikincil eksenler ayrıştırıldı (tek ölçümde düz yeşil blok / yanlış <code className="text-emerald-200">% CPU</code> tavanı giderildi), sunucu CPU ve Event Loop gecikmesi arka planda kesintisiz örneklenerek <code className="text-emerald-200">%0 CPU</code> takılması düzeltildi.</li>
            <li><span className="text-white font-semibold">Canlı WebSocket Telemetri &amp; VDS RAM Görünümü:</span> Telemetri verileri admin soket kanalıyla anlık güncellenir; ana sunucu RAM kapasitesi + vCPU sayısı, canlı saniyelik çalışma süresi (<code className="text-emerald-200">g / sa / dk / sn</code>) ve <code className="text-emerald-200">uploads/</code> + SQLite WAL dahil toplam disk kullanımı gösterilir.</li>
            <li><span className="text-white font-semibold">Ana Sunucu &amp; Oturum Token İyileştirmesi:</span> Üretim/Tauri oturumlarında yanlış görünen <code className="text-emerald-200">Ana Sunucu (4000)</code> düğmesi yalnızca Dedicated bağlantılarda gösterilir hale getirildi.</li>
          </ul>
        </div>

        {/* v1.8.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v1.8.0 — Ses Stüdyosu, Etkileşim, Mobil &amp; Otomasyon Paketi</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 font-medium">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Canlı Yayın Önizleme Küçük Resmi &amp; Onaylı Toplantı Notu:</span> Ses kanalı üzerine gelince ekran yayınından canlı kare önizlemesi, kırmızı onay şeritli <code className="text-emerald-200">Toplantı Notu</code> ses kaydı ve otomatik özet/yapılacaklar çıkarıcı eklendi.</li>
            <li><span className="text-white font-semibold">Gerçek Zamanlı Mikrofon Voice FX:</span> <code className="text-emerald-200">Doğal / Radyo / Stüdyo / Derin / Oda</code> WebAudio ön ayarları DSP zincirine eklendi.</li>
            <li><span className="text-white font-semibold">Satır İçi Çeviri, Split Diff &amp; Güvenli SVG Mermaid:</span> E2EE dışı mesajlar için <code className="text-emerald-200">Çevir (TR/EN/DE/RU)</code> kartı, <code className="text-emerald-200">Yan Yana</code> diff görünümü, <code className="text-emerald-200">ts&#123;2,4-6&#125;</code> + tıklanabilir satır vurgulama ve sıfır bağımlılıklı SVG Mermaid diyagramları eklendi.</li>
            <li><span className="text-white font-semibold">Etkinlikler v2 &amp; Tauri Sistem Tepsisi v2:</span> Ses/Sahne kanalı bağlama, 10 dk öncesi WebPush hatırlatıcı ve saatinde otomatik sahne başlatma; masaüstü sistem tepsisinde canlı ses/durum/overlay/ayarlar menüleri eklendi.</li>
            <li><span className="text-white font-semibold">Android Bildirimden Yanıt &amp; Paylaşım Hedefi:</span> Kilit ekranından doğrudan sohbet yanıtı, harici uygulamalardan Çakma&apos;ya metin/dosya paylaşımı, Zero-Knowledge E2EE Bulut Kasası, Trigger → Koşul → Çoklu Eylem otomasyonları, 24s telemetri + <code className="text-emerald-200">/metrics</code> Prometheus ve Dedicated v1.8.0 eşitliği eklendi.</li>
          </ul>
        </div>

        {/* v1.7.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v1.7.0 — Altyapı, 3B Ses, Güvenlik &amp; Gizlilik Paketi</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 font-medium">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Hibrit Sesli Mesaj Dökümü &amp; Hata Kurtarma:</span> AI anahtarı tanımlı sunucularda hızlı <code className="text-emerald-200">/api/chat/transcribe-audio</code> (anahtarsız/hata durumunda cihaz içi WASM Whisper yedeği; E2EE sesler yalnızca yerel kalır), React <code className="text-emerald-200">AppErrorBoundary</code> kurtarma ekranı ve Socket.IO aynı-host CORS düzeltmesi eklendi.</li>
            <li><span className="text-white font-semibold">3B Konumsal Stereo Ses Radarı &amp; 5sn A/B Mikrofon Testi:</span> WebAudio <code className="text-emerald-200">StereoPannerNode</code> + mesafe kazancı ile sürüklenebilir 2B dinleyici radarı (<code className="text-emerald-200">3B Sahne</code>) ve Ses Ayarları içine yan yana 5 sn Gürültü Engelleme Açık / Ham Mikrofon karşılaştırma testi eklendi.</li>
            <li><span className="text-white font-semibold">Android Yerel PiP &amp; Bire Bir Arama PiP:</span> Yayın izlerken uygulamadan çıkınca otomatik veya tek dokunuşla açılan Android Resim İçinde Resim (PiP) ve bire bir aramalarda PiP desteği eklendi.</li>
            <li><span className="text-white font-semibold">Karşılıklı Okundu Bilgisi, Üye Doğrulama Kapısı, Süreli Mesaj &amp; Düzenleme Geçmişi:</span> DM/Grup DM için karşılıklı gizlilik kuralına bağlı <code className="text-emerald-200">✓✓</code> göstergesi, sunucu kuralları + hesap yaşı + yeni üye link koruma kapısı, kanal bazlı oto-silinen mesajlar ve E2EE uyumlu tıklanabilir son 5 düzenleme geçmişi eklendi.</li>
            <li><span className="text-white font-semibold">Dedicated Sunucu v1.7.0 Eşitliği:</span> LFG, Anti-Raid Kalkanı, Süreli Mesajlar, Düzenleme Geçmişi, Arama v2 filtreleri ve CSP/CORS kuralları lisanslı sunucu paketine eklendi.</li>
          </ul>
        </div>

        {/* v1.6.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v1.6.0 — Mobil, Ses, Topluluk &amp; Ölçeklenebilirlik Paketi</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 font-medium">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">Mobil Android OTA &amp; Etkileşimli Ses Bildirimi:</span> Android APK için dahili sürüm/SHA-256 güncelleme denetimi (<code className="text-emerald-200">/api/releases/latest</code>), ayarlar içinden tek dokunuşla APK indirme ve kilit ekranından çalışan <code className="text-emerald-200">Sustur / Sağırlaştır / Ayrıl</code> aksiyon butonları + dokunsal geri bildirim eklendi.</li>
            <li><span className="text-white font-semibold">Oyun İçi Overlay v2 &amp; Profiller:</span> <code className="text-emerald-200">Ses / Odalar / Sohbet</code> sekmeli etkileşimli overlay, konuşmacı başına %0–200 ses ayarı, 5 sn yüzen sohbet bildirimi ve oyun .exe kurallarına bağlı otomatik mikrofon / gürültü profili eklendi.</li>
            <li><span className="text-white font-semibold">Çoklu Yayın Grid, %200 Yayın Sesi &amp; Sanal Arka Plan:</span> Aynı odada yerel kamera + ekran paylaşımı + uzak yayınlar yan yana; yayın başına WebAudio kazanç artırımı ve 4 modlu (<code className="text-emerald-200">Yumuşak / Güçlü Bulanıklık &amp; Stüdyo Karartma</code>) sanal kamera arka planı eklendi.</li>
            <li><span className="text-white font-semibold">LFG Takım Bulucu &amp; Sunucu Boost (Vanity URL):</span> <code className="text-emerald-200">/lfg</code> ile etkileşimli takım kartları ve tek tıkla ses odasına katılım; cüzdan coini ile Kademe 1–3 sunucu takviyesi, 384 kbps ses, artırılmış emoji/sticker kotası ve özel <code className="text-emerald-200">/c/slug</code> davet bağlantısı eklendi.</li>
            <li><span className="text-white font-semibold">Medya Kalitesi, Destek Talepleri &amp; Anti-Raid Kalkanı:</span> Gönderim öncesi WebP sıkıştırma kontrolü, canlı yükleme hızı (KB/s), kırık/süresi dolmuş CDN medya koruyucusu (<code className="text-emerald-200">SafeChatImage</code>), özel destek kanallı Ticket + Markdown transkript + başvuru formları ve otomatik Anti-Raid kilit modu eklendi.</li>
            <li><span className="text-white font-semibold">Köprü Medyası, S3 Çöp Toplayıcı, Redis Küme &amp; Arama v2:</span> Telegram/Discord köprülerinde güvenli ek/görüntü aktarımı, sahipsiz S3/R2 nesnelerini temizleyen çöp toplayıcı, sıfır-bağımlılıklı Redis Pub/Sub küme veri yolu (<code className="text-emerald-200">REDIS_URL</code>) ve <code className="text-emerald-200">has:code / has:video / has:ses / ext: / lang:</code> destekli FTS5 Arama v2 eklendi.</li>
          </ul>
        </div>

        {/* v1.5.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v1.5.0 — Entegrasyon &amp; Altyapı Ölçekleme Paketi</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 font-medium">Önceki</span>
          </div>
          <ul className="text-[11px] text-zinc-300 space-y-1 list-disc list-inside leading-relaxed">
            <li><span className="text-white font-semibold">S3 / Cloudflare R2 Medya &amp; CDN Aktarımı:</span> Yüklenen dosya ve eklerin otomatik S3/R2 nesne depolamaya aktarımı, 1 saatlik AWS SigV4 imzalı yönlendirme (CORS gerektiren istekler için proxy akışı), isteğe bağlı özel CDN alan adı, boyut eşiği ve yedekleme S3 kimlik bilgilerini tek tıkla paylaşma.</li>
            <li><span className="text-white font-semibold">Steam, GitHub &amp; Google OAuth2 + Doğrulanmış Bağlantılar:</span> Giriş/kayıt ekranında tek tıkla OAuth2 / Steam OpenID oturumu açma (davet kodu ve 2FA desteğiyle) ve profil kartlarında doğrulanmış hesap rozetleri, Steam profil yenileme ve görünürlük ayarları.</li>
            <li><span className="text-white font-semibold">Çift Yönlü Telegram &amp; Discord Kanal Köprüleri:</span> Sunucu ayarlarından Telegram Bot + Sohbet ID veya Discord Webhook/Bot ile şifrelenmemiş metin/duyuru kanallarında döngü korumalı çift yönlü mesaj köprüleme.</li>
          </ul>
        </div>

        {/* v1.4.1 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-200">v1.4.1 — Mobil Android APK, Wiki/Kanban &amp; Bulut Operasyonları</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 font-medium">Önceki</span>
          </div>
          <ul className="text-[11px] text-white/75 space-y-1 list-disc list-inside leading-relaxed">
            <li><strong className="text-white">Android Uygulaması (.APK) &amp; Arka Plan Sesi:</strong> Capacitor tabanlı imzalı <code className="text-emerald-200">Cakma.apk</code>, ekran kilitliyken sesi kesmeyen <code className="text-emerald-200">VoiceForegroundService</code> ve Bluetooth kulaklık <code className="text-emerald-200">MediaSession</code> kontrolleri eklendi.</li>
            <li><strong className="text-white">Masaüstü Etkileşimli Overlay &amp; Klip Kırpıcı:</strong> Oyun içi <code className="text-emerald-200">Alt+Shift+O</code> 3 sekmeli etkileşimli overlay, özel <code className="text-emerald-200">.exe</code> oyun algılama kuralları + süre sayacı ve paylaşım öncesi <code className="text-emerald-200">ClipTrimModal</code> kırpma stüdyosu geldi.</li>
            <li><strong className="text-white">Wiki, Kanban, Klasörler &amp; Yapay Zekâ Özeti:</strong> Sürüm geçmişli Wiki &amp; sürükle-bırak Kanban kanalları (<code className="text-emerald-200">collabMode</code>), hesaba senkronize sunucu klasörleri, hibrit AI kanal/toplantı özeti (E2EE odalarda tamamen yerel) ve PDF/ZIP/CSV/JSON/ses dalga formu önizlemeleri eklendi.</li>
            <li><strong className="text-white">Kozmetik, Oyunlar &amp; Admin Bulut Yedekleme:</strong> Animasyonlu avatar çerçeveleri, isim gradyanları, otomatik başarı rozetleri, <code className="text-emerald-200">CAKMA_THEME</code> tema kartları, Canlı Trivia / Türkçe Kelime Zinciri / Oda Turnuvası, CPU % &amp; ses sparkline crosshair ipuçları ve AWS SigV4 S3/R2/MinIO bulut yedekleme eklendi.</li>
          </ul>
        </div>

        {/* v1.4.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white/90">v1.4.0 — Önceki Sürüm (TeamSpeak + Discord + AI Paketi)</span>
          </div>
          <ul className="text-[11px] text-white/75 space-y-1 list-disc list-inside leading-relaxed">
            <li><strong className="text-white">UI/UX &amp; Yönetici Konsolu:</strong> Sabit başlıklı, kapsamlı aramalı ve mobil yatay şeritli yeni <code className="text-emerald-200">SettingsModal</code>; rol sürükle-bırak sıralama + çıkış korumalı <code className="text-emerald-200">ServerSettingsModal</code>; üye listesi için hızlı <code className="text-emerald-200">UserPopoverCard</code>; Sistem Yönetim Konsolunda <code className="text-emerald-200">Ctrl+K</code> arama, otomatik yenileme ve çıkış koruması.</li>
            <li><strong className="text-white">Whisper AI Ses Çözümleme &amp; Instant Replay:</strong> Çok dilli istemci içi Whisper AI canlı altyazı + sesli notları (<code className="text-emerald-200">VoiceNotePlayer</code>) tek tıkla yazıya dökme ve çevirme, <code className="text-emerald-200">Öncelikli Konuşmacı (Priority Speaker)</code> kontrolleri ve son 30 sn yayın/ses klibini <code className="text-emerald-200">Alt+C</code> ile indirme veya odaya gönderme.</li>
            <li><strong className="text-white">Topluluk, Performans &amp; Oyunlar:</strong> İzole telemetri store&apos;u (<code className="text-emerald-200">NetworkMetricsContext</code>), <code className="text-emerald-200">:emoji:</code> otomatik tamamlama &amp; satır içi render, <code className="text-emerald-200">GlobalInboxModal</code> içinde Kaydedilenler sekmesi, çok oyunculu <code className="text-emerald-200">Çiz &amp; Tahmin Et</code> oyunu ve Dedicated Server oda eşitliği eklendi.</li>
          </ul>
        </div>

        {/* v1.3.1 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white/90">v1.3.1 — Önceki Sürüm (UI/UX Parlatma)</span>
          </div>
          <ul className="text-[11px] text-white/75 space-y-1 list-disc list-inside leading-relaxed">
            <li><strong className="text-white">Erişilebilir Durum İkonları &amp; Tipografi:</strong> <code className="text-emerald-200">StatusIndicator</code> bileşeni üye listesi, DM sohbetleri ve kullanıcı çubuğuna yayıldı; durum menüsü mikro metinleri okunabilir <code className="text-emerald-200">11px</code> düzeyine yükseltildi.</li>
            <li><strong className="text-white">Sadeleştirilmiş Ses Odası Kontrol Barı:</strong> Alt araç çubuğundaki ikincil araçlar (Birlikte İzle, Mini Oyunlar, Beyaz Tahta, 3D Ses, Ses Tahtası, Fısıltı Listeleri, Kamera Blur, Overlay) tek bir <strong>Aktiviteler</strong> menüsünde toplandı.</li>
            <li><strong className="text-white">Shimmer İskeletler, Açık Tema &amp; 5 Dil Çevirisi:</strong> <code className="text-emerald-200">Skeleton</code> yükleyicileri, açık temaya uyumlu <code className="text-emerald-200">ui-modal-surface</code> pencere zemini ve sunucu klasörleri/izleme sırası için tam 5 dilli (<code className="text-emerald-200">tr/en/de/ru/fr</code>) etiket desteği eklendi.</li>
          </ul>
        </div>

        {/* v1.3.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white/90">v1.3.0 — Önceki Sürüm</span>
          </div>
          <ul className="text-[11px] text-white/75 space-y-1 list-disc list-inside leading-relaxed">
            <li><strong className="text-white">Topluluk, AFK &amp; Etkinlikler:</strong> Daraltılabilir renkli <strong>Sunucu Klasörleri</strong>, konuşurken atmayı önleyen akıllı <strong>AFK Ses Taşıma Koruması</strong>, etkinliklerden 15 dakika önce otomatik <code className="text-emerald-200">event_reminder</code> bildirimi, 2x2 <strong>Hızlı Durum Şablonları</strong> ve davet kaynak takibi (<strong>Invite Analytics</strong>) eklendi.</li>
            <li><strong className="text-white">Yayın Klibi, Birlikte İzle &amp; Ses DSP:</strong> Ekran yayınlarında <strong>Anlık 30sn Klip Tamponu &amp; İndirme</strong>, <strong>Birlikte İzle (Watch Together) Ortak Sıra &amp; Çoğunluk Geç Oyu</strong>, <code className="text-emerald-200">500ms/1.5sn</code> gecikmeli gerçek <strong>Mikrofon Yankı Testi</strong> ve 5. gelişmiş DSP profili (<code className="text-emerald-200">voice_isolation</code>) eklendi.</li>
            <li><strong className="text-white">Erişilebilirlik, 5 Dil &amp; Altyapı Modülerliği:</strong> <strong>Yüksek Kontrast</strong>, <strong>Renk Körlüğü Durum Şekilleri</strong> ve <strong>Dar Yan Monitör Kompakt Modu</strong>; tam <strong>Fransızca (FR)</strong> dâhil 5 dilli (%100 anahtar eşleşmeli) <code className="text-emerald-200">i18n</code>; kalıcı SQLite ödeme webhook tekilleştirme (<code className="text-emerald-200">/api/admin/payment-webhooks</code>), Admin Disk Kotası &amp; Webhook kartı, Dedicated Server v1.3.0 eşitlemesi ve 2FA <code className="text-emerald-200">.txt</code> yedek dışa aktarımı tamamlandı.</li>
          </ul>
        </div>

        {/* v1.2.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white/90">v1.2.0 — Önceki Sürüm</span>
          </div>
          <ul className="text-[11px] text-white/75 space-y-1 list-disc list-inside leading-relaxed">
            <li><strong className="text-white">Sohbet, Forum &amp; Anketler:</strong> Çok dilli sözdizimi renklendirme ve diff vurgulu <code className="text-emerald-200">CodeBlock</code> (satır kaydırma dahil), gerçek ses dalga formu dekoderi, Forum konularında <strong>Çözüldü</strong> durumu/filtresi, etkinliklere <code className="text-emerald-200">.ics</code> takvim aktarımı ve <strong>Çoklu Seçim / Anonim / Otomatik Kapanışlı Anketler</strong> eklendi.</li>
            <li><strong className="text-white">Ses Odası, E2EE Medya &amp; Etkileşimli HUD:</strong> Okunmamış rozetli, dosya yüklemeli ve tepkili ses odası sohbeti; WebRTC <strong>Ses/Medya E2EE</strong> + SAS doğrulama kodu, <code className="text-emerald-200">Alt+O</code> etkileşimli HUD &amp; tek tıkla ses çıkış düğmesi, 4 profilli <strong>Spektral DSP Gürültü Engelleme</strong> (Stüdyo / Dengeli / Agresif / Klavye Koruması) ve Windows süreç/WASAPI loopback tespiti tamamlandı.</li>
            <li><strong className="text-white">Mobil, PWA v4 &amp; Mağaza/Altyapı:</strong> Kenardan kaydırarak menü ve sağa kaydırarak yanıtla hareketleri, medya önbellek sınırlı <code className="text-emerald-200">sw.js</code> v4, HMAC imzalı ödeme webhook&apos;u (<code className="text-emerald-200">/api/store/payment-webhook</code>) + yazdırılabilir <strong>Lisans Makbuzu</strong>, sunucu disk kotası (<code className="text-emerald-200">/api/storage/usage</code>) ve ilişkisel SQLite hesap/rapor tabloları eklendi.</li>
          </ul>
        </div>

        {/* v1.1.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white/90">v1.1.0 — Önceki Sürüm</span>
          </div>
          <ul className="text-[11px] text-white/75 space-y-1 list-disc list-inside leading-relaxed">
            <li><strong className="text-white">İkili Medya Akışı &amp; Atomik SQLite:</strong> JSON/Base64 yükünü kaldıran XHR ilerlemeli ve iptal edilebilir <code className="text-emerald-200">/api/upload/stream</code> ikili dosya yükleme, yükleme öncesi <strong>Görsel Kırpma (Orijinal / 16:9 / 1:1) &amp; Açıklama</strong> penceresi ve işlemsel <code className="text-emerald-200">SqliteStore</code> toplu silme/anlık görüntü yazımı eklendi.</li>
            <li><strong className="text-white">Ses, WebRTC &amp; Masaüstü (Tauri):</strong> Üstel geri çekilme ve kibar-eş öncelikli <code className="text-emerald-200">IceRecoveryController</code> (<code className="text-emerald-200">restartIce</code>), kişi başına <strong>RMS Ses Düzeyi Dengeleyici</strong>, <strong>3 Bantlı Spektral Gürültü Bastırma</strong> Worklet telemetrisi, Windows görev çubuğu ses rozeti ve <code className="text-emerald-200">GoLiveModal</code> açık pencere/monitör seçicisi eklendi.</li>
            <li><strong className="text-white">Sohbet 2.0 &amp; Topluluk:</strong> <code className="text-emerald-200">ResizeObserver</code> ile değişken yüksekliğe uyumlu sanal mesaj listesi, <strong>Markdown 2.0</strong> (GFM tablolar, satır içi kod, başlıklar, listeler, <code className="text-emerald-200">||spoiler||</code>), sunucuya özel <strong>Takma Adlar</strong>, <strong>Rol İkonları</strong>, kenar çubuğunda <strong>Aktif Alt Konular</strong> ve moderatör <strong>Toplu Mesaj Silme</strong> eklendi.</li>
            <li><strong className="text-white">Güvenlik &amp; E2EE:</strong> Tek kullanımlık ve sunucuda sıfır kalıcı iz bırakan <strong>Cihazlar Arası QR Kod ile E2EE Anahtar Eşleştirme</strong> (<code className="text-emerald-200">/api/e2ee/pairing/*</code>), 1-e-1 DM <strong>E2EE Anahtar Değişimi (TOFU) Uyarısı</strong> ve <strong>Grup DM E2EE Şifreli Dosya/Medya Ekleri</strong> tamamlandı.</li>
            <li><strong className="text-white">Yasal Uyumluluk, KVKK &amp; 5651 Moderasyon:</strong> 37 maddelik kapsamlı 5 yasal metin, zorunlu kayıt sözleşme onayı, <strong>KVKK Madde 11 Kişisel Veri Dışa Aktarma (.json)</strong> (<code className="text-emerald-200">/api/account/export</code>), mesaj/kullanıcı <strong>Şikayet Etme ve Moderatör İnceleme Paneli</strong> (<code className="text-emerald-200">/api/reports</code>) ile <strong>Dedicated Server v1.1.0</strong> özellik eşitlemesi eklendi.</li>
          </ul>
        </div>

        {/* v1.0.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white/90">v1.0.0 — Önceki Sürüm</span>
          </div>
          <ul className="text-[11px] text-white/75 space-y-1 list-disc list-inside leading-relaxed">
            <li><strong className="text-white">Topluluk Yönetimi &amp; İzinler:</strong> Kanal bazlı <strong>İzin Geçersiz Kılmaları &amp; Gizli Kanallar</strong>, <strong>Sunucu Denetim Günlüğü (Audit Log)</strong>, <strong>Moderasyon Sicili (Warn/Timeout/Kick/Ban)</strong>, <strong>Karşılama (Onboarding) &amp; Seçilebilir Roller</strong>, <strong>Zamanlanmış Mesajlar</strong>, akıllı arama filtreleri (<code className="text-emerald-200">has:image</code>, <code className="text-emerald-200">is:pinned</code>, <code className="text-emerald-200">from:@</code>) ve <code className="text-emerald-200">.md/.json</code> sohbet dışa aktarımı eklendi.</li>
            <li><strong className="text-white">Sahne, Çoklu Yayın &amp; Medya:</strong> Konuşmacı/dinleyici/söz isteme destekli <strong>Sahne Kanalları (Stage)</strong>, <strong>Çoklu Ekran Yayını Izgarası</strong>, canlı <strong>Ekran Üzeri Çizim</strong>, 60 sn <strong>Video Notları</strong>, ortak <strong>Sunucu Ses Tahtası &amp; Sticker Paketleri</strong> ve <strong>Canlı Ses Altyazıları</strong> eklendi.</li>
            <li><strong className="text-white">Botlar, Otomasyon, Grup E2EE &amp; Passkey:</strong> <code className="text-emerald-200">/api/bot/v1/...</code> REST API &amp; özel <code className="text-emerald-200">/komutlar</code>, görsel <strong>AutoMod Otomasyon Kuralları</strong>, <strong>Grup DM AES-256-GCM E2EE (Sender Keys + Epoch Rotasyonu)</strong> ve sıfır bağımlılıklı <strong>WebAuthn Passkey (ES256 P-256)</strong> girişi eklendi.</li>
            <li><strong className="text-white">Masaüstü (Tauri) &amp; Performans:</strong> <strong>Mouse4 / Mouse5 / Orta Tuş</strong> donanım PTT, ayarlanabilir PTT bırakma gecikmesi (<code className="text-emerald-200">0..1500 ms</code>), Linux XDG autostart, <strong>Oyun Algılandığında Otomatik DND</strong>, Dedicated Server <code className="text-emerald-200">v1.0.0</code> eşliği, güçlendirilmiş <code className="text-emerald-200">Ctrl+K</code> komut paleti ve %28 küçültülmüş ana JS paketi tamamlandı.</li>
          </ul>
        </div>

        {/* v0.9.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white/90">v0.9.0 — Önceki Sürüm</span>
          </div>
          <ul className="text-[11px] text-white/75 space-y-1 list-disc list-inside leading-relaxed">
            <li><strong className="text-white">Topluluk &amp; İletişim:</strong> Sürükle-bırak <strong>Kanal Kategorileri</strong>, yönetici korumalı <strong>Duyuru</strong> ve etiketli <strong>Forum</strong> kanalları, <strong>Grup DM + Grup Sesli Arama</strong> eklendi.</li>
            <li><strong className="text-white">Webhook, Şablon &amp; E2EE Ekler:</strong> Forgejo/GitHub/Discord uyumlu <strong>Gelen Webhook&apos;lar</strong>, 6 sunucu şablonu &amp; JSON şablondan sunucu kurma, <strong>Mesaj İletme</strong> ve istemci tarafı <strong>AES-256-GCM E2EE şifreli dosya/resim</strong> paylaşımı eklendi.</li>
            <li><strong className="text-white">Ses DSP &amp; Masaüstü (Tauri):</strong> 80 Hz HPF ve klavye filtreli <code className="text-emerald-200">AudioWorklet</code> canlı dB/geçit telemetrisi, dinamik sistem tepsisi rozeti/tooltip&apos;i, özelleştirilebilir <strong>Global Kısayollar</strong> ve Linux/Android CI iş akışları eklendi.</li>
            <li><strong className="text-white">Operasyon &amp; Kalite:</strong> Canlı <strong>SQLite Sıcak Yedekleme (<code className="text-emerald-200">VACUUM INTO</code>)</strong>, sahipsiz <code className="text-emerald-200">/uploads</code> medya temizleyici, 120 noktalı metrik geçmişi grafiği ve Playwright tarayıcı E2E test paketi tamamlandı.</li>
          </ul>
        </div>

        {/* v0.8.2 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white/90">v0.8.2 — Önceki Sürüm</span>
          </div>
          <ul className="text-[11px] text-white/75 space-y-1 list-disc list-inside leading-relaxed">
            <li><strong className="text-white">Üst Menü &amp; Katman Düzeltmesi:</strong> Sohbet başlığındaki <strong>Bildirim Tercihi</strong> ve <strong>Kanal Araçları</strong> açılır menülerinin sabit duyuru çubuğunun altında kalmasına yol açan CSS stacking-context çakışması giderildi (<code className="text-cyan-300">&lt;header&gt;</code> <code className="text-cyan-300">z-30</code>, DM görüşme alanı &amp; mesaj giriş alanı <code className="text-cyan-300">z-20</code>, duyuru çubuğu <code className="text-cyan-300">z-10</code>, mesaj listesi <code className="text-cyan-300">z-0</code>); mesaj satırı taşma menüleri ve gizli hover araç çubuğu etkileşimleri izole edildi.</li>
          </ul>
        </div>

        {/* v0.8.1 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white/90">v0.8.1 — Önceki Sürüm</span>
          </div>
          <ul className="text-[11px] text-white/75 space-y-1 list-disc list-inside leading-relaxed">
            <li><strong className="text-white">Tema Tokenları &amp; Performans:</strong> Tüm temalara uyumlu aksan değişkenleri (<code className="text-cyan-300">--ui-accent</code>, <code className="text-cyan-300">.ui-accent-bg</code>, <code className="text-cyan-300">.ui-accent-bar</code>), dengelenmiş cam/bulanıklık (<code className="text-cyan-300">backdrop-filter</code>) performansı ve gerçek <code className="text-cyan-300">compact</code> mesaj yoğunluğu desteği eklendi.</li>
            <li><strong className="text-white">Sohbet Düzeni (chatLayout) &amp; Tarih Ayırıcıları:</strong> Ayarlar&apos;dan seçilebilen <strong>Otomatik / Klasik Akış / Balon</strong> görünüm modu, yerelleştirilmiş tarih ayırıcıları (<code className="text-cyan-300">Bugün</code> / <code className="text-cyan-300">Dün</code> / tarih), iskelet yükleyici (<code className="text-cyan-300">MessageSkeletonList</code>) ve 4 dilli arayüz anahtarları eklendi.</li>
            <li><strong className="text-white">Sohbet Ergonomisi &amp; Çok Satırlı Giriş:</strong> Çalışır bildirim zili menüsü, sadeleştirilmiş başlık + <strong>Kanal Araçları</strong> menüsü, alıntıya tıklayarak mesaja atlama, akıllı kaydırma/yeni mesaj rozeti, sadeleştirilmiş mesaj eylem çubuğu ve büyüyen çok satırlı mesaj kutusu (<code className="text-cyan-300">Shift+Enter</code>) eklendi.</li>
            <li><strong className="text-white">Birleşik Banner Yığını &amp; Masaüstü/Web Yerleşimi:</strong> Çakışmayan <code className="text-cyan-300">AppBannerStack</code>, masaüstü web&apos;de üst araç çubuğu (<code className="text-cyan-300">WindowTitleBar</code>), daraltılabilir kanal kenar çubuğu, <code className="text-cyan-300">xl:</code> üye listesi düzeni ve seçilebilir profil metinleri tamamlandı.</li>
          </ul>
        </div>

        {/* v0.8.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white/90">v0.8.0 — Önceki Sürüm</span>
          </div>
          <ul className="text-[11px] text-white/75 space-y-1 list-disc list-inside leading-relaxed">
            <li><strong className="text-white">CORS &amp; Hata İzleme Sertleştirme:</strong> Hata fırlatmayan CORS yönetimi (<code className="text-cyan-300">corsConfig</code>, <code className="text-cyan-300">CORS_ALLOWED_ORIGINS</code>, same-host desteği), merkezi Express hata yakalayıcı, hassas alan maskelemeli yapısal JSON loglayıcı ve <code className="text-cyan-300">X-Request-Id</code> izleme eklendi.</li>
            <li><strong className="text-white">Oturum, Socket &amp; Dedicated Güvenlik:</strong> Oturum/medya token iptal (<code className="text-cyan-300">minTokenIssuedAt</code>) ve ban kontrolü birleştirildi; Socket.IO çalışma zamanı şema doğrulayıcı + olay bazlı hız sınırlayıcı (<code className="text-cyan-300">socketGuard</code>) ile dedicated sunucuda asenkron <code className="text-cyan-300">scrypt</code> doğrulama eklendi.</li>
            <li><strong className="text-white">SQLite Kalıcılık, Oda Yayını &amp; Modüler Mimari:</strong> Kalıcı <code className="text-cyan-300">read_cursors</code> / <code className="text-cyan-300">audit_logs</code> tabloları, hedef mesaj çevresi bağlam yükleme (<code className="text-cyan-300">getMessagesAround</code> / <code className="text-cyan-300">request_message_context</code>), oda kapsamlı yayın (<code className="text-cyan-300">emitToRelevantUsers</code>), ortak protokol kontratları (<code className="text-cyan-300">shared/contracts.ts</code>) ve ayrıştırılmış soket modülleri devreye alındı.</li>
            <li><strong className="text-white">DM E2EE v2:</strong> IndexedDB tabanlı <code className="text-cyan-300">CryptoKey</code> depolama (eski <code className="text-cyan-300">localStorage</code> anahtar göçü), simetrik 60 haneli Güvenlik Numarası doğrulama penceresi ve PBKDF2 + AES-GCM şifreli anahtar yedekleme/geri yükleme eklendi.</li>
            <li><strong className="text-white">Çevrimdışı Kuyruk, Çoklu Kanal FTS5 Arama &amp; Arayüz:</strong> Kalıcı çevrimdışı mesaj kuyruğu ve banner, tüm kanallarda sunucu FTS5 arama + <strong>Mesaja Atla (Jump-to-Message)</strong>, granüler React bağlamları (<code className="text-cyan-300">Auth/Chat/Voice/Social</code>), tembel yüklenen <code className="text-cyan-300">AuthModal</code> ve modal erişilebilirlik (<code className="text-cyan-300">useFocusTrap</code>, <code className="text-cyan-300">role=&quot;dialog&quot;</code>, <code className="text-cyan-300">aria-modal</code>) tamamlandı.</li>
            <li><strong className="text-white">Modüler Rust &amp; Kalite Güvencesi:</strong> Tauri arka ucu <code className="text-cyan-300">window_state</code>, <code className="text-cyan-300">overlay</code>, <code className="text-cyan-300">remote_assist</code> ve <code className="text-cyan-300">platform</code> (<code className="text-cyan-300">get_platform_capabilities</code>) modüllerine ayrıldı; ESLint/Prettier, uçtan uca Socket.IO/HTTP testleri ve <code className="text-cyan-300">clippy</code>/<code className="text-cyan-300">audit</code> destekli CI hattı kuruldu.</li>
          </ul>
        </div>

        {/* v0.7.1 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white/90">v0.7.1 — Önceki Sürüm</span>
          </div>
          <ul className="text-[11px] text-white/75 space-y-1 list-disc list-inside leading-relaxed">
            <li>Sunucu PII filtrelemesi (<code className="text-cyan-300">toPublicUser</code>) ile diğer kullanıcılara yayınlanan gereksiz alanlar temizlendi.</li>
            <li>Yüklenen medya dosyalarına (<code className="text-cyan-300">/uploads</code>) oturum/mediaToken doğrulaması ve <code className="text-cyan-300">no-referrer</code> koruması eklendi.</li>
            <li>Şifremi Unuttum (e-posta OTP ile şifre sıfırlama), OTP doğrulamalı e-posta değişikliği, tekil oturum sonlandırma ve kalıcı hesap silme akışları eklendi.</li>
            <li>Tüm şifre belirleme/değiştirme adımları ortak şifre politikası ve canlı güç göstergesi ile birleştirildi.</li>
            <li>Kalıcı kanal okunma işaretçileri (<code className="text-cyan-300">readCursors</code>) ve SSRF korumalı OpenGraph bağlantı önizleme kartları eklendi.</li>
            <li>Dedicated sunucuya atomik kalıcılık (<code className="text-cyan-300">state.json</code>) eklendi ve sabit test hesapları kaldırıldı.</li>
            <li>PWA önbellekleme (<code className="text-cyan-300">cakma-pwa-v3</code>), bildirim tıklama derin bağlantıları ve 4 dilli (TR/EN/DE/RU) giriş &amp; ayar çevirileri tamamlandı.</li>
          </ul>
        </div>

        {/* v0.7.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white/90">v0.7.0 — Önceki Sürüm</span>
          </div>
          <ul className="space-y-1 text-xs text-white/75 list-disc pl-4">
            <li><strong className="text-white">Kalıcı Hesap Kimliği &amp; Odaya Çekme Düzeltmesi:</strong> Sunucu sahipliği, rol yetkileri, XP/seviye kayıtları ve etkinlik silme hakları geçici <code className="text-cyan-300">socket.id</code> yerine kalıcı <code className="text-cyan-300">accountId</code> üzerine taşındı; ses odasına çekme daveti kapsam hatası giderildi ve <code className="text-cyan-300">.secrets.json</code> veri dizini hizalandı.</li>
            <li><strong className="text-white">Güvenlik &amp; İzolasyon Sertleştirme:</strong> Asimetrik <strong>Ed25519</strong> (<code className="text-cyan-300">LIC2-</code>) lisans imzalama, dedicated sunucuda kimlik doğrulamalı iptal webhook&apos;u + CORS/rate-limit/scrypt, <code className="text-cyan-300">/api/events</code> ve <code className="text-cyan-300">voice_state_update</code> üye izolasyonu, yükleme kotası ve Uzaktan Yardım <strong>Güvenli Kısayol Koruması</strong> (<code className="text-cyan-300">Alt+F4 / Win+R / Ctrl+Shift+Esc</code> filtresi + girdi hız sınırı) eklendi.</li>
            <li><strong className="text-white">SQLite Ana Mesaj Motoru &amp; Yüksek Performans:</strong> Mesajlar doğrudan <code className="text-cyan-300">node:sqlite</code> WAL + FTS5 tablosunda sayfalı/indeksli tutulur; yazıyor/bağlantı kalitesi <code className="text-cyan-300">PresenceStore</code> ile React yeniden çizimleri azaltıldı; bellek önbellekleri periyodik temizlenir.</li>
            <li><strong className="text-white">Gerçek Web Push (VAPID) &amp; CI Hattı:</strong> Çevrimdışı DM, @bahsetme ve gelen aramalar için RFC 8291 (<code className="text-cyan-300">aes128gcm</code>) Web Push desteği, Ayarlar&apos;dan tek tık test/abonelik yönetimi ve GitHub CI test hattı eklendi.</li>
          </ul>
        </div>

        {/* v0.6.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="text-xs font-bold text-cyan-300">v0.6.0 — Önceki Sürüm</div>
          <ul className="space-y-1 text-xs text-white/75 list-disc pl-4">
            <li><strong className="text-white">Sunucuları Keşfet &amp; İsteğe Bağlı Üyelik:</strong> Yeni kayıt olan kullanıcılar artık sunuculara otomatik eklenmez; kategoriler, canlı çevrimiçi/ses sayıları, davet önizlemesi ve aranabilir platform rehberi sunan yenilenmiş Keşfet merkezinden gönüllü katılır.</li>
            <li><strong className="text-white">1-e-1 Görüşme &amp; Pro Uzaktan Yardım:</strong> <code className="text-cyan-300">RTCDataChannel</code> üzerinden düşük gecikmeli kontrol, Windows <code className="text-cyan-300">SendInput</code> Unicode (Türkçe tam destek) ve çoklu monitör seçimi, <code className="text-cyan-300">Ctrl+Alt+Esc / Pause</code> acil durdurma, host ekranı üst kontrol HUD&apos;ı, canlı çizim/lazer, Zoom &amp; Pan, dosya/pano transferi ve kalıcı DM arama kayıtları eklendi.</li>
            <li><strong className="text-white">Gizlilik İzolasyonu, Kalıcı DM &amp; Disk Yükleme:</strong> DM ve kanal olayları yalnızca yetkili üyelere kapsamlandı; oturumdan bağımsız kalıcı DM kanal kimlikleri, <code className="text-cyan-300">/api/upload</code> disk tabanlı dosya/görsel barındırma ve yerel tarayıcı kutularının yerini alan uygulama içi toast/onay modalları eklendi.</li>
          </ul>
        </div>

        {/* v0.5.1 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="text-xs font-bold text-cyan-300">v0.5.1 — Önceki Sürüm</div>
          <ul className="space-y-1 text-xs text-white/75 list-disc pl-4">
            <li><strong className="text-white">Yönetim Paneli &amp; REST API Güvenliği:</strong> Tüm <code className="text-cyan-300">/api/admin/*</code>, <code className="text-cyan-300">/api/sessions/*</code>, <code className="text-cyan-300">/api/user-prefs/*</code>, etkinlik ve ses yükleme uç noktalarına oturum/admin yetki doğrulaması ve Webhook SSRF koruması eklendi.</li>
            <li><strong className="text-white">Modern Uygulama İçi Modallar &amp; Çekmece:</strong> Tarayıcı <code className="text-cyan-300">prompt/confirm/alert</code> kutuları kaldırılarak süre seçenekli yasaklama, şifre üreteci, cüzdan düzenleme, kanal temizleme ve birleşik Kullanıcı Detay Çekmecesi eklendi.</li>
            <li><strong className="text-white">Canlı Metrik Grafiği &amp; LiveKit/TURN Testi:</strong> Genel Bakış sekmesine <code className="text-cyan-300">/api/metrics</code> canlı RAM/kullanıcı SVG sparkline grafikleri ve Sistem Ayarlarına canlı LiveKit/TURN bağlantı testi eklendi.</li>
          </ul>
        </div>

        {/* v0.5.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="text-xs font-bold text-cyan-300">v0.5.0 — Önceki Sürüm</div>
          <ul className="space-y-1 text-xs text-white/75 list-disc pl-4">
            <li><strong className="text-white">Doğal Masaüstü Yetenekleri (Tauri / Rust):</strong> Tek pencere kilidi, oyun içi global <strong>Bas-Konuş (PTT)</strong>, pencere boyut/konum hatırlama, <code className="text-cyan-300">cakma://invite</code> derin bağlantı ve zengin sistem tepsisi menüsü eklendi.</li>
            <li><strong className="text-white">Sohbet UX &amp; Performans:</strong> Kanal/DM taslak kaydı, <code className="text-cyan-300">↑</code> ile son mesajı düzenleme, <code className="text-cyan-300">Alt + ↑/↓</code> kanal gezintisi, Lightbox, sanallaştırılmış liste ve modal lazy-loading eklendi.</li>
            <li><strong className="text-white">Ses, Video &amp; Bulut Ayarları:</strong> Kanal susturma tercihleri, kişi bazlı ses/EQ bulut senkronizasyonu, Spotlight + arka plan bulanıklaştırma ve ICE Restart eklendi.</li>
          </ul>
        </div>

        {/* v0.4.1 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="text-xs font-bold text-cyan-300">v0.4.1 — Önceki Sürüm</div>
          <ul className="space-y-1 text-xs text-white/75 list-disc pl-4">
            <li><strong className="text-white">Yeni Kırmızı-Beyaz Marka Logosu &amp; Başlık Çubuğu:</strong> İkon seti yenilendi, aktif ses odası &amp; SFU/P2P rozeti, ping rozeti, üye arama ve DM okunmamış sayacı eklendi.</li>
          </ul>
        </div>

        {/* v0.4.0 */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="text-xs font-bold text-cyan-300">v0.4.0 — Önceki Sürüm</div>
          <ul className="space-y-1 text-xs text-white/75 list-disc pl-4">
            <li><strong className="text-white">LiveKit SFU &amp; TURN, Spektral Gürültü Engelleme &amp; Parçalı Depolama:</strong> SFU yayın/EQ, AudioWorklet DSP, <code className="text-cyan-300">VoiceMetricsContext</code>, kanal sayfalama ve WebP sıkıştırma eklendi.</li>
          </ul>
        </div>

        {/* v0.3.x & earlier */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
          <div className="text-xs font-bold text-white/80">v0.3.14 &amp; Önceki Sürümler</div>
          <ul className="space-y-1 text-xs text-white/65 list-disc pl-4">
            <li>Açık temalar, özel cam başlık çubuğu, HDR/AV1 ekran paylaşımı, Oyun Overlay, GIPHY GIF galerisi, çoklu dil desteği (TR/EN/DE/RU), bulut tercihleri ve AES-256-GCM şifreli yedekleme.</li>
          </ul>
        </div>
      </div>
    </div>
  );
};
