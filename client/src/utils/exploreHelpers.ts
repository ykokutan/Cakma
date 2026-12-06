import type { DiscoverableServerSummary, ServerCategory } from '../types';

export type ExploreSortMode = 'popular' | 'online' | 'voice' | 'name';

export const SERVER_CATEGORY_LABELS: Record<ServerCategory, string> = {
  gaming: 'Oyun & e-Spor',
  community: 'Topluluk & Sohbet',
  tech: 'Teknoloji & Yazılım',
  music: 'Müzik & Eğlence',
  education: 'Eğitim & Çalışma',
  other: 'Diğer',
};

export function extractInviteCodeFromInput(rawInput: string): string {
  const raw = String(rawInput || '').trim();
  if (!raw) return '';

  // Support cakma://invite/CODE and cakma://invite?code=CODE
  const deepSlashMatch = raw.match(/^cakma:\/\/invite\/([A-Za-z0-9_-]+)/i);
  if (deepSlashMatch?.[1]) {
    return deepSlashMatch[1];
  }

  try {
    if (/^[a-z]+:\/\//i.test(raw) || raw.includes('invite=') || raw.includes('code=')) {
      const normalized = /^[a-z]+:\/\//i.test(raw) ? raw : `https://dummy.local/${raw.replace(/^\/+/, '')}`;
      const urlObj = new URL(normalized);
      const queryCode = urlObj.searchParams.get('invite') || urlObj.searchParams.get('code');
      if (queryCode) return queryCode.trim();
      const pathMatch = urlObj.pathname.match(/\/invite\/([A-Za-z0-9_-]+)/i);
      if (pathMatch?.[1]) return pathMatch[1].trim();
    }
  } catch {
    const fallbackMatch = raw.match(/(?:invite|code)=([A-Za-z0-9_-]+)/i);
    if (fallbackMatch?.[1]) return fallbackMatch[1].trim();
  }

  return raw;
}

export function filterAndSortDiscoverableServers(
  servers: DiscoverableServerSummary[],
  opts: {
    query?: string;
    category?: 'all' | ServerCategory;
    tag?: string;
    onlyUnjoined?: boolean;
    sort?: ExploreSortMode;
  } = {}
): DiscoverableServerSummary[] {
  const query = (opts.query || '').trim().toLowerCase();
  const category = opts.category || 'all';
  const activeTag = (opts.tag || '').trim().toLowerCase();
  const onlyUnjoined = Boolean(opts.onlyUnjoined);
  const sort = opts.sort || 'popular';

  const filtered = servers.filter((srv) => {
    if (category !== 'all' && (srv.category || 'community') !== category) {
      return false;
    }
    if (activeTag && !(srv.tags || []).some((t) => t.toLowerCase() === activeTag)) {
      return false;
    }
    if (onlyUnjoined && srv.isJoined) {
      return false;
    }
    if (query) {
      const inName = srv.name.toLowerCase().includes(query);
      const inDesc = (srv.description || '').toLowerCase().includes(query);
      const inTags = (srv.tags || []).some((t) => t.toLowerCase().includes(query));
      const inChannels = (srv.channelPreview || []).some((c) => c.name.toLowerCase().includes(query));
      if (!inName && !inDesc && !inTags && !inChannels) {
        return false;
      }
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sort === 'online') {
      return b.onlineCount - a.onlineCount || b.memberCount - a.memberCount || a.name.localeCompare(b.name, 'tr');
    }
    if (sort === 'voice') {
      return b.voiceActiveCount - a.voiceActiveCount || b.onlineCount - a.onlineCount || a.name.localeCompare(b.name, 'tr');
    }
    if (sort === 'name') {
      return a.name.localeCompare(b.name, 'tr');
    }
    // popular (default): active online/members weighted cleanly
    return b.memberCount - a.memberCount || b.onlineCount - a.onlineCount || a.name.localeCompare(b.name, 'tr');
  });
}

export function collectPopularTags(
  servers: DiscoverableServerSummary[],
  limit = 10
): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const srv of servers) {
    const seenInServer = new Set<string>();
    for (const raw of srv.tags || []) {
      const tag = String(raw || '').trim().toLowerCase();
      if (!tag || seenInServer.has(tag)) continue;
      seenInServer.add(tag);
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'tr'))
    .slice(0, Math.max(0, limit));
}

export function pickSpotlightServer(servers: DiscoverableServerSummary[]): DiscoverableServerSummary | null {
  if (!servers.length) return null;
  const score = (s: DiscoverableServerSummary) =>
    (s.voiceActiveCount || 0) * 4 + (s.onlineCount || 0) * 2 + (s.memberCount || 0) * 0.25;
  return [...servers].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name, 'tr'))[0] || null;
}

export const SERVER_BANNER_PRESETS: Array<{ id: string; name: string; gradient: string }> = [
  { id: 'indigo', name: 'Gece Mavisi', gradient: 'from-blue-600 via-indigo-600 to-purple-600' },
  { id: 'emerald', name: 'Zümrüt Yeşili', gradient: 'from-emerald-600 via-teal-600 to-cyan-600' },
  { id: 'sunset', name: 'Ateş Kırmızı', gradient: 'from-amber-500 via-orange-600 to-red-600' },
  { id: 'cyber', name: 'Siberpunk Mor', gradient: 'from-fuchsia-600 via-purple-600 to-pink-600' },
  { id: 'midnight', name: 'Titanyum Siyah', gradient: 'from-neutral-800 via-neutral-900 to-black' },
];

export type ServerTemplateId = 'empty' | 'gaming' | 'friends' | 'work' | 'community' | 'study';

export interface ServerTemplatePreview {
  id: ServerTemplateId;
  label: string;
  icon: string;
  category: ServerCategory;
  shortDesc: string;
  defaultDescription: string;
  categories: Array<{
    name: string;
    channels: Array<{ name: string; type: 'text' | 'voice' | 'announcement' | 'forum'; isTempCreatorChannel?: boolean }>;
  }>;
  rules: string[];
}

export const SERVER_TEMPLATE_PREVIEWS: ServerTemplatePreview[] = [
  {
    id: 'gaming',
    label: 'Oyun Topluluğu',
    icon: '🎮',
    category: 'gaming',
    shortDesc: 'lobi, oyun-içi-ses, duyurular, LFG forum',
    defaultDescription: 'Turnuva ve klan duyuruları, takım arama forumu ve düşük gecikmeli ses odaları.',
    categories: [
      { name: 'Bilgi & Duyuru', channels: [{ name: 'duyurular', type: 'announcement' }] },
      {
        name: 'Metin & Forum',
        channels: [
          { name: 'genel', type: 'text' },
          { name: 'takim-arama', type: 'forum' },
        ],
      },
      {
        name: 'Ses & Oda Kur',
        channels: [
          { name: 'Lobi', type: 'voice' },
          { name: 'Rekabetçi 1', type: 'voice' },
          { name: '➕ Oda Kur (+)', type: 'voice', isTempCreatorChannel: true },
        ],
      },
    ],
    rules: ['Saygılı ve toksik olmayan iletişim esastır.', 'Hile veya kural dışı yazılım paylaşımı yasaktır.'],
  },
  {
    id: 'community',
    label: 'Yazılım & Topluluk Hub',
    icon: '⚡',
    category: 'tech',
    shortDesc: 'duyurular, forum, proje-vitrin, ses',
    defaultDescription: 'Sürüm duyuruları, soru-cevap forumu, kod paylaşımı ve ortak çalışma odaları.',
    categories: [
      {
        name: 'Merkez',
        channels: [
          { name: 'guncellemeler', type: 'announcement' },
          { name: 'genel-sohbet', type: 'text' },
        ],
      },
      {
        name: 'Geliştirme & Yardım',
        channels: [
          { name: 'yardim-forumu', type: 'forum' },
          { name: 'proje-vitrin', type: 'text' },
        ],
      },
      {
        name: 'Sesli Sohbet',
        channels: [
          { name: 'Ortak Çalışma', type: 'voice' },
          { name: 'Kahve Molası', type: 'voice' },
        ],
      },
    ],
    rules: ['Sorularınızı #yardim-forumu altında yeni başlık açarak paylaşın.', 'Spam ve izinsiz reklam yapmayın.'],
  },
  {
    id: 'friends',
    label: 'Arkadaş Grubu',
    icon: '☕',
    category: 'community',
    shortDesc: 'sohbet, müzik-linkler, kahve odası',
    defaultDescription: 'Sade sohbet, müzik paylaşımı ve rahat ses odaları.',
    categories: [
      {
        name: 'Sohbet',
        channels: [
          { name: 'sohbet', type: 'text' },
          { name: 'muzik-linkler', type: 'text' },
        ],
      },
      {
        name: 'Odalar',
        channels: [
          { name: 'Kahve Odası', type: 'voice' },
          { name: 'Oyun & Film', type: 'voice' },
        ],
      },
    ],
    rules: [],
  },
  {
    id: 'work',
    label: 'Ekip & Proje Ofisi',
    icon: '🚀',
    category: 'tech',
    shortDesc: 'duyurular, karar forumu, toplantı',
    defaultDescription: 'Yönetici duyuruları, karar forumu, proje notları ve toplantı odaları.',
    categories: [
      {
        name: 'Koordinasyon',
        channels: [
          { name: 'duyurular', type: 'announcement' },
          { name: 'karar-forumu', type: 'forum' },
          { name: 'proje-notlari', type: 'text' },
        ],
      },
      {
        name: 'Toplantı Odaları',
        channels: [
          { name: 'Toplantı Odası', type: 'voice' },
          { name: 'Odaklanma', type: 'voice' },
        ],
      },
    ],
    rules: ['Önemli kararları #karar-forumu altında kayıt altına alın.'],
  },
  {
    id: 'study',
    label: 'Ders & Çalışma Kulübü',
    icon: '📚',
    category: 'education',
    shortDesc: 'kaynak forumu, mola, sessiz oda',
    defaultDescription: 'Kaynak forumu, pomodorolar ve sessiz çalışma odaları.',
    categories: [
      {
        name: 'Kaynaklar',
        channels: [
          { name: 'program-duyuru', type: 'announcement' },
          { name: 'kaynak-forumu', type: 'forum' },
          { name: 'mola-sohbet', type: 'text' },
        ],
      },
      {
        name: 'Çalışma Odaları',
        channels: [
          { name: 'Sessiz Çalışma', type: 'voice' },
          { name: 'Soru Çözüm', type: 'voice' },
        ],
      },
    ],
    rules: [],
  },
  {
    id: 'empty',
    label: 'Boş Sunucu',
    icon: '📄',
    category: 'community',
    shortDesc: 'Sadece #genel ve Genel Ses',
    defaultDescription: 'Kendi kanal düzenini sıfırdan kurmak isteyenler için sade başlangıç.',
    categories: [
      {
        name: 'Genel',
        channels: [
          { name: 'genel', type: 'text' },
          { name: 'Genel Ses', type: 'voice' },
        ],
      },
    ],
    rules: [],
  },
];
