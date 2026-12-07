# Çakma Dedicated Server — Tek Komut Docker Kurulumu

Bu paket, **Çakma Dedicated Server** (SQLite WAL + LiveKit SFU token + HMAC TURN + OpenGraph `/invite/:code` + Voice MOS telemetrisi), **Coturn TURN/STUN** sunucusu ve **Caddy (otomatik Let's Encrypt HTTPS)** ters vekilini tek komutla başlatır.

## Kurulum

1. `.env.example` dosyasını `.env` olarak kopyalayıp alan adınızı (`CAKMA_DOMAIN`), lisans anahtarınızı (`LICENSE_KEY`) ve güçlü `TURN_SECRET` değerinizi girin:
   ```bash
   cp .env.example .env
   ```
2. Stack'i başlatın:
   ```bash
   docker compose up -d --build
   ```
3. Sağlığı doğrulayın:
   ```bash
   curl https://$CAKMA_DOMAIN/api/health
   ```
