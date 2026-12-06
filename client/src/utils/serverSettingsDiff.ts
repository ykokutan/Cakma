import type { Server, ServerCategory } from '../types';
import type { FloatingSaveDiffItem } from '../components/ui/WorkspaceShell';

export interface ServerOverviewFormSnapshot {
  name: string;
  icon: string;
  bannerGradient: string;
  bannerImage: string;
  description: string;
  isPublic: boolean;
  category: ServerCategory;
  tags: string[];
  systemChannelId: string;
  defaultNotification: 'all' | 'mentions';
  vanityCode: string;
  welcomeEnabled: boolean;
  welcomeChannelId: string;
  welcomeMessage: string;
  autoRoleId: string;
  bitrateKbps: number;
  sfuMode: 'auto' | 'p2p' | 'sfu';
  afkChannelId: string;
  afkTimeoutMinutes: number;
  voiceRegion: string;
  verificationLevel: 'none' | 'low' | 'medium' | 'high';
  autoModEnabled: boolean;
}

const LABELS: Record<keyof ServerOverviewFormSnapshot, string> = {
  name: 'Sunucu Adı',
  icon: 'Sunucu Simgesi',
  bannerGradient: 'Kapak Gradyanı',
  bannerImage: 'Özel Kapak Görseli',
  description: 'Açıklama',
  isPublic: 'Keşfet Listelemesi',
  category: 'Kategori',
  tags: 'Keşfet Etiketleri',
  systemChannelId: 'Sistem Mesaj Kanalı',
  defaultNotification: 'Varsayılan Bildirim',
  vanityCode: 'Özel Davet Kodu',
  welcomeEnabled: 'Karşılama Mesajı',
  welcomeChannelId: 'Karşılama Kanalı',
  welcomeMessage: 'Karşılama Metni',
  autoRoleId: 'Otomatik Rol',
  bitrateKbps: 'Ses Bitrate (kbps)',
  sfuMode: 'SFU Medya Modu',
  afkChannelId: 'AFK Kanalı',
  afkTimeoutMinutes: 'AFK Zaman Aşımı (dk)',
  voiceRegion: 'Ses Bölgesi',
  verificationLevel: 'Doğrulama Seviyesi',
  autoModEnabled: 'Oto-Moderasyon',
};

function fmtVal(key: keyof ServerOverviewFormSnapshot, val: unknown): string {
  if (val === undefined || val === null || val === '') return '(boş)';
  if (typeof val === 'boolean') return val ? 'Açık' : 'Kapalı';
  if (key === 'icon' || key === 'bannerImage') {
    const s = String(val);
    return s.startsWith('data:') ? '(özel görsel)' : s.slice(0, 32);
  }
  if (Array.isArray(val)) return val.length > 0 ? val.join(', ') : '(boş)';
  return String(val);
}

export function extractServerBaselineSnapshot(
  server: Server,
  defaultBannerGradient: string
): ServerOverviewFormSnapshot {
  return {
    name: server.name || '',
    icon: server.icon || '💬',
    bannerGradient: server.bannerGradient || defaultBannerGradient,
    bannerImage: server.bannerImage || '',
    description: server.description || '',
    isPublic: server.isPublic !== false,
    category: server.category || 'community',
    tags: (server.tags || []).map((t) => t.trim()).filter(Boolean).slice(0, 6),
    systemChannelId: server.systemChannelId || '',
    defaultNotification: server.defaultNotification || 'all',
    vanityCode: server.vanityCode || '',
    welcomeEnabled: server.welcomeEnabled ?? true,
    welcomeChannelId:
      server.welcomeChannelId || server.channels.find((c) => c.type === 'text')?.id || '',
    welcomeMessage:
      server.welcomeMessage || '🎉 **{user}** sunucumuza katıldı! Hoş geldin! 🚀',
    autoRoleId: server.autoRoleId || '',
    bitrateKbps: server.bitrateKbps || 128,
    sfuMode: server.sfuMode || 'auto',
    afkChannelId: server.afkChannelId || '',
    afkTimeoutMinutes: server.afkTimeoutMinutes || 15,
    voiceRegion: server.voiceRegion || 'tr-istanbul',
    verificationLevel: server.verificationLevel || 'low',
    autoModEnabled: server.autoModEnabled ?? true,
  };
}

export function computeServerOverviewDiff(
  baseline: ServerOverviewFormSnapshot,
  current: ServerOverviewFormSnapshot
): FloatingSaveDiffItem[] {
  const diffs: FloatingSaveDiffItem[] = [];
  for (const key of Object.keys(LABELS) as Array<keyof ServerOverviewFormSnapshot>) {
    const bVal = baseline[key];
    const cVal = current[key];
    const equal = Array.isArray(bVal) || Array.isArray(cVal)
      ? JSON.stringify(bVal ?? []) === JSON.stringify(cVal ?? [])
      : bVal === cVal;
    if (!equal) {
      diffs.push({
        key: String(key),
        label: LABELS[key],
        before: fmtVal(key, bVal),
        after: fmtVal(key, cVal),
      });
    }
  }
  return diffs;
}
