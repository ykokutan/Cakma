import type { UserBadge } from '../types';

export type AchievementRarity = 'common' | 'rare' | 'epic';

export interface AchievementDefinition {
  id: string;
  name: string;
  icon: string;
  description: string;
  rarity: AchievementRarity;
  color: string;
  requirementText: string;
}

export interface AchievementUserMetrics {
  messageCount?: number;
  voiceMinutes?: number;
  gameWins?: number;
  level?: number;
  ownedServerCount?: number;
  hasE2eeKey?: boolean;
  giveawayCount?: number;
  clipCount?: number;
  pollVoteCount?: number;
  existingBadges?: UserBadge[];
}

export const ACHIEVEMENTS_CATALOG: AchievementDefinition[] = [
  {
    id: 'badge-first-msg',
    name: 'İlk Ses',
    icon: '💬',
    description: 'Toplulukta ilk mesajını gönderdi.',
    rarity: 'common',
    color: 'from-sky-500 to-cyan-400',
    requirementText: '1+ mesaj gönder',
  },
  {
    id: 'badge-chatter-100',
    name: 'Sohbet Ustası',
    icon: '✍️',
    description: '100+ mesaj paylaşarak sohbete yön verdi.',
    rarity: 'rare',
    color: 'from-indigo-500 to-purple-500',
    requirementText: '100+ mesaj paylaş',
  },
  {
    id: 'badge-voice-60',
    name: 'Ses Müdavimi',
    icon: '🎙️',
    description: 'Ses odalarında 60+ dakika aktif kaldı.',
    rarity: 'rare',
    color: 'from-emerald-500 to-teal-400',
    requirementText: '60+ dk sesli aktiflik',
  },
  {
    id: 'badge-gamer-win',
    name: 'Oyun Şampiyonu',
    icon: '🏆',
    description: 'Mini oyunlarda galibiyet elde etti.',
    rarity: 'rare',
    color: 'from-amber-500 to-orange-500',
    requirementText: 'Mini oyun zaferi kazan',
  },
  {
    id: 'badge-clip-director',
    name: 'Klip Yönetmeni',
    icon: '🎬',
    description: 'Yayın anından en az bir klip yakalayıp paylaştı.',
    rarity: 'common',
    color: 'from-rose-500 to-pink-500',
    requirementText: 'Anlık klip yakala',
  },
  {
    id: 'badge-poll-voter',
    name: 'Demokrasi Elçisi',
    icon: '🗳️',
    description: 'Topluluk anketlerinde oy kullandı.',
    rarity: 'common',
    color: 'from-blue-500 to-indigo-500',
    requirementText: 'Anket oylamasına katıl',
  },
  {
    id: 'badge-server-founder',
    name: 'Topluluk Kurucusu',
    icon: '🏰',
    description: 'Kendi sunucusunu kurup yönetti.',
    rarity: 'rare',
    color: 'from-amber-400 to-yellow-500',
    requirementText: 'Bir sunucuya sahip ol',
  },
  {
    id: 'badge-e2ee-guardian',
    name: 'E2EE Muhafızı',
    icon: '🔐',
    description: 'Uçtan uca şifreleme anahtarını etkinleştirdi.',
    rarity: 'rare',
    color: 'from-teal-500 to-emerald-500',
    requirementText: 'E2EE anahtarını kur',
  },
  {
    id: 'badge-giveaway-host',
    name: 'Bonkör Organizatör',
    icon: '🎁',
    description: 'Toplulukta çekiliş düzenledi.',
    rarity: 'epic',
    color: 'from-fuchsia-500 to-rose-500',
    requirementText: '/cekilis ile çekiliş başlat',
  },
  {
    id: 'badge-veteran-lv5',
    name: 'Efsane Üye',
    icon: '👑',
    description: 'Seviye 5 ve üzeri deneyime ulaştı.',
    rarity: 'epic',
    color: 'from-yellow-400 to-amber-600',
    requirementText: 'Seviye 5+ ulaş',
  },
];

export interface EvaluatedAchievement extends AchievementDefinition {
  unlocked: boolean;
}

export function computeUserAchievements(metrics: AchievementUserMetrics): EvaluatedAchievement[] {
  const existingIds = new Set((metrics.existingBadges || []).map((b) => b.id));
  const checkMap: Record<string, boolean> = {
    'badge-first-msg': (metrics.messageCount || 0) >= 1,
    'badge-chatter-100': (metrics.messageCount || 0) >= 100,
    'badge-voice-60': (metrics.voiceMinutes || 0) >= 60,
    'badge-gamer-win': (metrics.gameWins || 0) >= 1,
    'badge-clip-director': (metrics.clipCount || 0) >= 1,
    'badge-poll-voter': (metrics.pollVoteCount || 0) >= 1,
    'badge-server-founder': (metrics.ownedServerCount || 0) >= 1,
    'badge-e2ee-guardian': Boolean(metrics.hasE2eeKey),
    'badge-giveaway-host': (metrics.giveawayCount || 0) >= 1,
    'badge-veteran-lv5': (metrics.level || 1) >= 5,
  };

  return ACHIEVEMENTS_CATALOG.map((def) => ({
    ...def,
    unlocked: existingIds.has(def.id) || Boolean(checkMap[def.id]),
  }));
}
