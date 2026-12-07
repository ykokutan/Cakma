# Çakma iOS PushKit / CallKit & TestFlight Kurulum Notu

1. Apple Developer hesabınızdan **VoIP Services Certificate** (PushKit) ve **App Store Connect API Key** oluşturun.
2. GitHub Repository Secrets bölümüne ekleyin:
   - `APPLE_DEVELOPMENT_TEAM`
   - `APP_STORE_CONNECT_API_KEY_ID`
   - `APP_STORE_CONNECT_ISSUER_ID`
   - `APP_STORE_CONNECT_PRIVATE_KEY`
3. macOS runner veya Xcode ortamında `npx tauri ios init --ci` çalıştıktan sonra `Info.plist.voip-fragment.xml` içindeki `UIBackgroundModes` (`audio`, `voip`, `remote-notification`) anahtarlarını `Info.plist` dosyasına ekleyin.
4. GitHub Actions → `Build iOS App / IPA (Tauri 2)` iş akışını `build_mode: testflight` parametresiyle tetikleyin.
