# Çakma Çoklu Platform Sürüm ve Operasyon Rehberi (Release Runbook)

Bu belge **Çakma** web/sunucu, Windows (Tauri NSIS), Android (APK & Play Store AAB) ve macOS (DMG/App) sürümlerinin hazırlanması, imzalanması, doğrulanması ve acil durum geri alma prosedürlerini tanımlar.

---

## 1. Sürüm Öncesi Kalite & Güvenlik Kontrol Listesi

Sürüm etiketi/artifaktı üretmeden önce kök dizinden aşağıdaki kontrollerin tamamı **hatasız (exit 0)** geçmelidir:

```powershell
# 1. Tüm çalışma alanlarını derle (server, client, dedicated-server)
npm.cmd run build:all

# 2. Bundle boyutu (<= 380 kB) ve dosya satır limiti (< 800 satır) + sıfır useSocket() kontrolü
npm.cmd run check:budget

# 3. Birim & entegrasyon testleri + Rust/Tauri testleri
npm.cmd --prefix server test
npm.cmd --prefix dedicated-server test
npm.cmd --prefix client test
Push-Location client\src-tauri; cargo test; Pop-Location

# 4. Sıkı ESLint (no-explicit-any: error dahil)
npm.cmd run lint -- --quiet

# 5. Playwright Uçtan Uca & WCAG 2.1 AA Erişilebilirlik testleri
npm.cmd run test:e2e

# 6. Üretim bağımlılığı güvenlik taramaları
npm.cmd audit --omit=dev --audit-level=high
npm.cmd --prefix server audit --omit=dev --audit-level=high
npm.cmd --prefix client audit --omit=dev --audit-level=high
npm.cmd --prefix dedicated-server audit --omit=dev --audit-level=high
```

---

## 2. Sürüm Numarası Senkronizasyonu

Sürüm yükseltilirken tüm platform manifestleri aynı anda güncellenmelidir (`X.Y.Z` ve Android `versionCode = X*100 + Y*10 + Z` veya monotonik tamsayı):

- `package.json`, `client/package.json`, `server/package.json`, `dedicated-server/package.json`
- `client/src-tauri/tauri.conf.json` (`version`)
- `client/src-tauri/Cargo.toml` (`version`)
- `client/android/app/build.gradle` (`versionCode`, `versionName`)
- `client/src/components/settings/ChangelogTab.tsx` + `README.md`

---

## 3. Platform Derleme ve İmzalama Adımları

### A. Windows Masaüstü (Tauri + NSIS + Updater İmzası)
- Önkoşul: İmzalı Tauri özel anahtarı `~/.tauri/cakma.key` konumunda bulunmalıdır (`scripts/release-desktop.ps1` doğrudan buradan okur).
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\release-desktop.ps1
```
- Çıktılar:
  - `downloads/Cakma-Setup.exe`
  - `downloads/Cakma-Setup.exe.sha256`
  - `downloads/latest.json` (`version`, `platforms.windows-x86_64.signature`, `url`)

### B. Android APK & Play Store App Bundle (AAB)
- Önkoşul: JDK 21, Android SDK (`$env:LOCALAPPDATA\Android\Sdk`) ve `~/.tauri/cakma-android.jks` keystore dosyası.
- Yalnızca doğrudan dağıtım APK üretimi için:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\release-android.ps1
```
- APK + Google Play Store için imzalı **AAB** üretimi için:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\release-android.ps1 -BundleAab
```
- Çıktılar:
  - `downloads/Cakma.apk` ve `downloads/Cakma.apk.sha256`
  - (`-BundleAab` ile) `downloads/Cakma.aab` ve `downloads/Cakma.aab.sha256`
  - `downloads/latest.json` içindeki `android` nesnesi (`version`, `sha256`, `aabUrl`, `aabSha256`)

### C. macOS Universal / Apple Silicon & Intel
macOS ana bilgisayarında Xcode Command Line Tools + Rust targetları kurulu iken:
```bash
./scripts/release-macos.sh
```

### D. İsteğe Bağlı Forgejo Release Yüklemesi (Opt-in)
`scripts/publish-forgejo-release.ps1` varsayılan olarak `-DryRun` modunda çalışır ve uzaktaki sunucuya dokunmaz. Gerçek yükleme yalnızca operatör açıkça `-Token` ve `-ConfirmPush` verdiğinde yapılır:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\publish-forgejo-release.ps1 -Tag v4.0.5 -DryRun
```

---

## 4. Çıktı & SHA-256 Doğrulama

```powershell
Get-FileHash downloads\Cakma-Setup.exe, downloads\Cakma.apk -Algorithm SHA256
Get-Content downloads\Cakma-Setup.exe.sha256, downloads\Cakma.apk.sha256, downloads\latest.json
```

Her iki SHA-256 özetinin `.sha256` dosyaları ve `downloads/latest.json` ile birebir eşleştiğini doğrulayın.

---

## 5. Acil Geri Alma (Rollback) ve Şifreli Yedek Kurtarma Tatbikatı

1. **İstemci Sürümünü Geri Alma:** `downloads/` altındaki önceki sürüm ikililerini geri yükleyin ve `downloads/latest.json` içindeki `version` / `signature` / `sha256` alanlarını önceki doğrulanan manifest ile değiştirin.
2. **Sunucu / SQLite WAL Geri Yükleme:**
   - Servisi durdurun (`systemctl stop cakma` veya container stop).
   - Son doğrulanan sıcak SQLite anlık yedeğini (`VACUUM INTO`) veya AES-256-GCM şifreli yedeği (`cakma-backup-enc-v1`) doğrulayıp `data/` dizinine geri açın.
   - Uygulamayı yapılandırılmış JSON günlüğü ile başlatın (`LOG_FORMAT=json`) ve `/api/health` + `/metrics` uç noktalarını kontrol edin.
