# Çakma Süreli HMAC TURN (Coturn) Kurulum Rehberi

Sıkı CGNAT / mobil 4G-5G ağları arkasındaki kullanıcıların P2P sesli arama ve ekran paylaşımında sorunsuz bağlanması için süreli (`use-auth-secret`) Coturn sunucusu çalıştırabilirsiniz.

## Hızlı Kurulum (Docker)

1. `deploy/coturn` dizininde yapılandırmayı kopyalayın:
   ```bash
   cp turnserver.conf.example turnserver.conf
   ```
2. `turnserver.conf` içinde `realm` alanını alan adınızla, `static-auth-secret` değerini güçlü rastgele bir parolayla güncelleyin (`openssl rand -hex 32`).
3. Güvenlik duvarında TCP/UDP `3478`, TCP/UDP `5349` ve UDP `49152-65535` portlarını açın.
4. Başlatın:
   ```bash
   docker compose up -d
   ```
5. **Çakma Admin Paneli → Sistem Yapılandırma → LiveKit SFU & TURN** bölümünde:
   - **TURN URL:** `turn:turn.alanadiniz.com:3478`
   - **TURN Shared Secret (HMAC):** `static-auth-secret` ile aynı değer
   - **TTL:** `3600` (1 saat)

Bundan sonra `/api/rtc/ice-servers` her kullanıcıya otomatik olarak kısa ömürlü HMAC-SHA1 TURN kimliği üretir.
