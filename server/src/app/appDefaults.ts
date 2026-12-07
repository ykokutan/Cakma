import type { AuditLog, StoreSettings, UserBadge } from '../types.js';
import type { SystemConfig } from '../storage.js';

export const ALLOWED_ORIGINS: string[] = [
  'https://ses.yahyakemalokutan.com',
  'http://ses.yahyakemalokutan.com',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'tauri://localhost',
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'http://localhost:17420',
  'http://127.0.0.1:17420',
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:4000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3000',
];

export const DISPOSABLE_EMAIL_DOMAINS = new Set<string>([
  'mailinator.com',
  'tempmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
  'trashmail.com',
  'sharklasers.com',
  'getnada.com',
  'dispostable.com',
]);

export function createDefaultSystemConfig(sfuThreshold: number): SystemConfig {
  return {
    registrationEnabled: true,
    inviteOnlyRegistration: false,
    registrationInvites: [],
    defaultWalletBalance: 100,
    maxAccountsPerIpPerDay: 3,
    requireUniqueEmail: true,
    requireEmailVerification: false,
    smtpHost: '',
    smtpPort: 587,
    smtpSecure: false,
    smtpUser: '',
    smtpPass: '',
    smtpFrom: '',
    mailRelayUrl: '',
    mailRelaySecret: '',
    maintenanceMode: false,
    maintenanceMessage: 'Sistem şu anda planlı bakım modundadır. Lütfen daha sonra tekrar deneyin.',
    maxMessageLength: 2000,
    defaultSlowmodeSeconds: 0,
    maxUploadSizeMb: 5,
    requireStrongPasswords: false,
    requireAdmin2FA: false,
    maxLoginAttempts: 5,
    loginLockoutMinutes: 15,
    globalBlockLinks: false,
    globalBannedWords: [],
    pinnedBanner: null,
    autoBackupEnabled: false,
    autoBackupIntervalHours: 24,
    maxBackupsToKeep: 7,
    backupS3Enabled: false,
    backupS3Endpoint: '',
    backupS3Bucket: '',
    backupS3Region: 'auto',
    backupS3AccessKey: '',
    backupS3SecretKey: '',
    backupS3Prefix: 'cakma-backups/',
    backupS3AutoPush: false,
    mediaS3Enabled: false,
    mediaS3UseBackupCredentials: true,
    mediaS3Endpoint: '',
    mediaS3Bucket: '',
    mediaS3Region: 'auto',
    mediaS3AccessKey: '',
    mediaS3SecretKey: '',
    mediaS3Prefix: 'uploads/',
    mediaS3PublicBaseUrl: '',
    mediaS3MinSizeKb: 0,
    steamAuthEnabled: true,
    steamWebApiKey: '',
    githubClientId: '',
    githubClientSecret: '',
    googleClientId: '',
    googleClientSecret: '',
    oauthPublicBaseUrl: '',
    webhookUrl: '',
    giphyApiKey: '',
    aiSummaryProvider: 'builtin',
    aiSummaryApiKey: '',
    aiSummaryModel: '',
    sfuEnabled: true,
    sfuThreshold,
    livekitUrl: '',
    livekitApiKey: '',
    livekitApiSecret: '',
    turnUrl: '',
    turnUsername: '',
    turnCredential: '',
    turnSecret: '',
    turnCredentialTtlSeconds: 3600,
    fcmEnabled: false,
    fcmProjectId: '',
    fcmClientEmail: '',
    fcmPrivateKey: '',
    webhookEvents: {
      security: true,
      bans: true,
      dedicated: true,
      backups: false,
    },
  };
}

export const defaultStoreSettings: StoreSettings = {
  isOpen: true,
  closedReason: 'Mağazamız planlı bakım çalışması nedeniyle geçici olarak hizmete kapalıdır. Lütfen daha sonra tekrar deneyiniz.',
  currencySymbol: '₺',
  customSlotUnitPrice: 4,
  discountPercentage: 0,
  campaignBanner: '🔥 Lansmana Özel İndirimli Dedicated Sunucu Lisansları!',
  packages: {
    starter: {
      tier: 'Starter',
      name: 'Başlangıç Topluluğu',
      slots: 16,
      price: 99,
      enabled: true,
      description: 'Küçük arkadaş grupları ve mini ekipler için ideal.',
    },
    pro: {
      tier: 'Pro',
      name: 'Klan Pro Sunucu',
      slots: 64,
      price: 249,
      enabled: true,
      description: 'WebRTC Opus HD Ses & e-Spor klanları için optimize.',
    },
    enterprise: {
      tier: 'Enterprise',
      name: 'Kurumsal & Mega',
      slots: 256,
      price: 799,
      enabled: true,
      description: 'Öncelikli bant genişliği, sınırsız yetki ve özel SLA.',
    },
  },
  paymentMethods: [
    { id: 'wallet', name: 'Cüzdan Bakiyesi', enabled: true, icon: 'Wallet', description: 'Hesabınızdaki bakiye ile anında onay.' },
    { id: 'credit_card', name: 'Kredi / Banka Kartı', enabled: true, icon: 'CreditCard', description: '3D Secure korumalı güvenli kart ödemesi.' },
    { id: 'bank_transfer', name: 'Havale / FAST / EFT', enabled: true, icon: 'Building2', description: '7/24 Anında banka transferi ile manuel onay.' },
    { id: 'crypto', name: 'Kripto Para (USDT/BTC)', enabled: false, icon: 'Coins', description: 'TRC20 / ERC20 ağı ile anonim hızlı ödeme.' },
  ],
};

export function createInitialAuditLogs(): AuditLog[] {
  return [
    {
      id: 'log-init-1',
      action: 'SUNUCU_BASLATILDI',
      details: 'Discord/TeamSpeak Hibrit Backend ve WebRTC Sunucusu baslatildi.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      type: 'info',
    },
  ];
}

export function getUserBadges(role: string, _username: string, hasDedicatedServer = false): UserBadge[] {
  const badges: UserBadge[] = [];
  if (role === 'admin') {
    badges.push({
      id: 'badge-admin',
      name: 'Sistem Yöneticisi',
      icon: '🛡️',
      description: 'Platform ve merkezi sunucu yöneticisi',
      color: 'from-amber-500 to-yellow-400',
    });
  }
  if (role === 'admin' || hasDedicatedServer) {
    badges.push({
      id: 'badge-owner',
      name: 'Dedicated Sunucu Sahibi',
      icon: '👑',
      description: 'Lisanslı bağımsız Dedicated ses sunucusu sahibi',
      color: 'from-orange-500 to-amber-400',
    });
  }
  if (role === 'admin') {
    badges.push({
      id: 'badge-vip',
      name: 'VIP Destekçi',
      icon: '💎',
      description: 'Özel yetkili topluluk destekçisi',
      color: 'from-purple-500 to-pink-500',
    });
  }
  badges.push({
    id: 'badge-beta',
    name: 'Beta Tester',
    icon: '🚀',
    description: 'Erken erişim test kullanıcısı',
    color: 'from-blue-500 to-cyan-400',
  });
  badges.push({
    id: 'badge-lowlatency',
    name: 'TS Ultra HD Ses',
    icon: '⚡',
    description: 'Ultra düşük gecikmeli TeamSpeak tarzı Opus HD ses motoru',
    color: 'from-emerald-500 to-teal-400',
  });
  return badges;
}

export function buildDmChannelKey(userA: string, userB: string): string {
  const pair = [userA.trim().toLowerCase(), userB.trim().toLowerCase()].sort();
  return `dm-${pair[0]}-${pair[1]}`;
}

export function generateAIResponse(prompt: string, senderName: string): string {
  const p = prompt.toLowerCase();
  if (p.includes('cs2') || p.includes('counter-strike') || p.includes('aim') || p.includes('crosshair')) {
    return `Selam @${senderName}! 🎯 CS2 için önerim: Mirage A bomba alanı için rampa smoke'unu mutlaka öğren, crosshair'ını her zaman kafa hizasında tut ve spray yaparken ilk 5 mermiden sonra hafif aşağı-sağa çek. Bol HS'ler!`;
  }
  if (p.includes('valorant') || p.includes('rank') || p.includes('lineup')) {
    return `Hey @${senderName}! 🏹 Valorant'ta derecelide yükselmek için: İletişimi asla kesme, eco rauntlarda Sheriff veya Marshal ile cross tut, ultileri saklama ve takımınla info eşliğinde trade yap!`;
  }
  if (p.includes('ping') || p.includes('gecikme') || p.includes('lag') || p.includes('bitrate')) {
    return `Selam @${senderName}! ⚡ Platformumuz WebRTC Full-Mesh mimarisiyle çalışır. Sol alttaki yeşil kapsüle tıklayarak gerçek zamanlı Ping/Jitter dalga grafiğini inceleyebilir, sunucu ayarlarından ses kalitesini 384 kbps Ultra Studio seviyesine çıkarabilirsin!`;
  }
  if (p.includes('pelican') || p.includes('wings') || p.includes('sunucu')) {
    return `Selam @${senderName}! 🐧 Pelican Panel ve Wings hizmetimiz %100 güncel ve sağlıklı durumda. Dedicated sunucunu Mağaza'dan lisans anahtarıyla anında bağlayıp yönetebilirsin!`;
  }
  if (p.includes('kod') || p.includes('react') || p.includes('javascript') || p.includes('typescript')) {
    return `Harika bir soru @${senderName}! 💻 Platformumuz React 18, Vite ve TailwindCSS ile derlenmiştir. Ses hattında WebRTC RTCPeerConnection ve 48kHz Opus kodek kullanılır. Kod bloklarını \`\`\` kullanarak paylaşabilirsin!`;
  }
  if (p.includes('merhaba') || p.includes('selam') || p.includes('naber') || p.includes('hey')) {
    return `Merhaba @${senderName}! ✨ Ben sunucu içi yapay zeka asistanınım. Ses odaları, oyun taktikleri, sunucu ayarları veya genel sorularında bana @ai yazarak dilediğin zaman danışabilirsin! 🚀`;
  }
  return `@${senderName}, sorun için buradayım! ✨ Bu platformda 384 kbps stüdyo ses kalitesi, ekran paylaşımı, YouTube müzik botu ve WebRTC teşhisi bulunur. Başka bir konuda yardıma ihtiyacın olursa bana yazmaktan çekinme! 🎮`;
}
