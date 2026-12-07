# Çakma İzleme & Yapılandırılmış Loglama (Prometheus + Grafana + JSON Logs)

## 1. Yapılandırılmış JSON Logları (`LOG_FORMAT=json`)
Hem ana sunucu (`server`) hem de dedicated sunucu (`dedicated-server`) aşağıdaki ortam değişkenlerini destekler:
- `LOG_FORMAT=json` (varsayılan: `pretty`)
- `LOG_LEVEL=info` (`debug` | `info` | `warn` | `error`)
- Tüm `password`, `token`, `secret`, `authorization`, `cookie`, `privateKey`, `totp` alanları otomatik olarak `[REDACTED]` ile maskelenir.

## 2. Prometheus (`/metrics`)
- Güvenlik için `METRICS_BEARER_TOKEN` tanımlayın; ardından [prometheus.yml](prometheus.yml) içinde `bearer_token` alanını açın.
- Uyarı kuralları [alerts.yml](alerts.yml) içinde tanımlıdır (`CakmaTargetDown`, `CakmaHighMemoryRss`, `CakmaDegradedVoiceMos`, `CakmaPendingStorageWritesBacklog`).

## 3. Grafana
- [grafana-dashboard.json](grafana-dashboard.json) panosunu Grafana üzerinden **Dashboards → Import** ile içe aktarın ve Prometheus veri kaynağını seçin.
