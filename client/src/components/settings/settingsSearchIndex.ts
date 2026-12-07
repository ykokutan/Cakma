export type SettingsCategoryId =
  | 'audio_studio'
  | 'video'
  | 'gaming'
  | 'profile'
  | 'security'
  | 'appearance'
  | 'comms'
  | 'about';

export interface SearchIndexEntry {
  id: string;
  label: string;
  categoryLabel: string;
  category: SettingsCategoryId;
  subTab?: string;
  cardId?: string;
  kw: string;
}

export const SETTINGS_SEARCH_INDEX: SearchIndexEntry[] = [
  { id: 's-prof-id', label: 'Profil & Durum', categoryLabel: 'Hesabım', category: 'profile', cardId: 'profile-identity', kw: 'profil avatar durum bio rozet afiş banner' },
  { id: 's-prof-av', label: 'Avatar & GIF Yükleme', categoryLabel: 'Hesabım', category: 'profile', cardId: 'profile-avatar', kw: 'avatar emoji resim gif url' },
  { id: 's-sec-2fa', label: 'İki Faktörlü Doğrulama (2FA)', categoryLabel: 'Güvenlik', category: 'security', subTab: 'auth', cardId: 'security-2fa', kw: '2fa iki faktörlü doğrulama qr kurtarma' },
  { id: 's-sec-passkey', label: 'Passkey & WebAuthn / E2EE', categoryLabel: 'Güvenlik', category: 'security', subTab: 'auth', cardId: 'security-passkey', kw: 'passkey webauthn parmak izi doğrulama biometric e2ee kasa kvkk' },
  { id: 's-sec-qr', label: 'QR / Eşleştirme ile Cihaz Onayla', categoryLabel: 'Güvenlik', category: 'security', subTab: 'auth', cardId: 'security-qr', kw: 'qr kod cihaz eşleştirme' },
  { id: 's-sec-sess', label: 'Aktif Oturumlar & Şifre Değiştirme', categoryLabel: 'Güvenlik', category: 'security', subTab: 'sessions', cardId: 'security-sessions', kw: 'şifre oturum gizlilik engellenen' },
  { id: 's-sec-ads', label: 'Üçüncü Parti Reklam & SDK Onayı (KVKK)', categoryLabel: 'Güvenlik', category: 'security', subTab: 'sessions', cardId: 'privacy-ads-consent', kw: 'reklam sponsorluk kvkk adsense admob çerez gizlilik onay' },
  { id: 's-app-lang', label: 'Uygulama Dili', categoryLabel: 'Görünüm', category: 'appearance', cardId: 'appearance-language', kw: 'dil language türkçe english français deutsch' },
  { id: 's-app-theme', label: 'Tema, Özel Tema & Cam Efekti', categoryLabel: 'Görünüm', category: 'appearance', cardId: 'appearance-themes', kw: 'tema görünüm cam font blur oled neon' },
  { id: 's-app-a11y', label: 'Erişilebilirlik & Yüksek Kontrast', categoryLabel: 'Görünüm', category: 'appearance', cardId: 'appearance-accessibility', kw: 'erişilebilirlik yüksek kontrast renk körlüğü dar monitör motion' },
  { id: 's-app-desk', label: 'Windows Başlangıç & Tepsi', categoryLabel: 'Görünüm', category: 'appearance', cardId: 'appearance-desktop', kw: 'başlangıç autostart tepsi tray bildirim izin' },
  { id: 's-aud-dev', label: 'Mikrofon, Hoparlör & Soundboard', categoryLabel: 'Ses & DSP', category: 'audio_studio', subTab: 'audio', kw: 'ses mikrofon hoparlör cihaz test yankı soundboard' },
  { id: 's-aud-dsp', label: 'Stüdyo DSP, Ducking & Voice Gate', categoryLabel: 'Ses & DSP', category: 'audio_studio', subTab: 'voice_processing', kw: 'dsp gürültü yankı agc ducking tampon noise gate klavye izolasyon stüdyo' },
  { id: 's-vid-codec', label: 'Video Codec & GPU Hızlandırma', categoryLabel: 'Video', category: 'video', cardId: 'video-codecs', kw: 'video av1 vp9 h264 openh264 codec gpu' },
  { id: 's-vid-cam', label: 'Kamera Testi & HDR Yayın', categoryLabel: 'Video', category: 'video', cardId: 'video-hdr', kw: 'kamera hdr çözünürlük fps klip yayın kalite' },
  { id: 's-game-ov', label: 'Oyun İçi Overlay & Oto DND', categoryLabel: 'Oyun', category: 'gaming', subTab: 'overlay', cardId: 'gaming-overlay', kw: 'overlay oyun saydamlık ping kilit köşe dnd' },
  { id: 's-game-exe', label: 'Özel Oyun .exe Algılama Kuralları', categoryLabel: 'Oyun', category: 'gaming', subTab: 'overlay', cardId: 'gaming-exe-rules', kw: 'oyun exe işlem algılama kural' },
  { id: 's-game-ptt', label: 'Bas-Konuş (Mouse4/5) & Global Hotkey', categoryLabel: 'Oyun', category: 'gaming', subTab: 'keybindings', cardId: 'gaming-global-hotkeys', kw: 'kısayol ptt tuş bas konuş mouse4 mouse5 alt+shift+o ctrl+shift+m' },
  { id: 's-com-chat', label: 'Sohbet, Okundu Bilgisi & Fısıltı', categoryLabel: 'İletişim', category: 'comms', subTab: 'chats', cardId: 'comms-chat', kw: 'sohbet fısıltı whisper link gif okundu' },
  { id: 's-com-push', label: 'Web Push & Ses Paketi', categoryLabel: 'İletişim', category: 'comms', subTab: 'notifications', cardId: 'comms-sounds', kw: 'web push bildirim zil ses paketi teamspeak' },
  { id: 's-com-kw', label: 'Anahtar Kelime Alarmları & Hatırlatıcılar', categoryLabel: 'İletişim', category: 'comms', subTab: 'alerts', cardId: 'comms-keywords', kw: 'anahtar kelime alarm hatırlatıcı kullanıcı not' },
  { id: 's-abt-bak', label: 'JSON Ayar Yedeği & Bulut Eşitleme', categoryLabel: 'Hakkında', category: 'about', cardId: 'settings-backup', kw: 'yedek backup json bulut sıfırla' },
  { id: 's-abt-upd', label: 'Hakkında, Sürüm Notları & Yasal Belgeler', categoryLabel: 'Hakkında', category: 'about', kw: 'hakkında sürüm güncelleme yasal sözleşme kvkk gizlilik' },
];
