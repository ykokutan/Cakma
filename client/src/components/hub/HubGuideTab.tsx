import React, { useMemo, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Headphones,
  Keyboard,
  Layers,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Terminal,
  Video,
} from 'lucide-react';
import { WorkspaceCard, WorkspaceSectionHeader, WorkspaceSegmentedTabs } from '../ui/WorkspaceShell';

type GuideSectionId = 'all' | 'voice' | 'chat' | 'security' | 'commands' | 'shortcuts';

const GUIDE_CARDS: Array<{
  id: string;
  topic: 'voice' | 'chat' | 'security';
  title: string;
  accentClass: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords: string;
  items: Array<{ title: string; detail: string }>;
}> = [
  {
    id: 'voice-sfu',
    topic: 'voice',
    title: 'Ses Odaları, LiveKit SFU & 3D Spatial Audio',
    accentClass: 'text-emerald-400',
    icon: Headphones,
    keywords: 'ses p2p livekit sfu eq audioworklet gürültü ptt spatial 3d kulaklık opus',
    items: [
      {
        title: 'Hibrit P2P Mesh & LiveKit SFU',
        detail: 'Küçük odalarda sıfıra yakın gecikmeli P2P, kalabalık kanallarda otomatik LiveKit SFU aktarımı devrededir.',
      },
      {
        title: '48 kHz AudioWorklet DSP & Spatial Sahne',
        detail: 'Konuşma odaklı gürültü azaltma, kişi başı %0–%200 kazanç, Bas/Tiz EQ ve 3D sahne konumlandırma kullanın.',
      },
      {
        title: 'Global Oyun İçi Bas-Konuş (PTT)',
        detail: 'Ayarlar → Ses Stüdyosu altından oyun pencereleri tam ekranken bile çalışan PTT kısayolu tanımlayın.',
      },
    ],
  },
  {
    id: 'stream-remote',
    topic: 'voice',
    title: 'HD Ekran Yayını, WASAPI & Uzaktan Yardım',
    accentClass: 'text-cyan-400',
    icon: Video,
    keywords: 'ekran paylaşımı yayın wasapi pencere sesi pip kamera bulanıklaştırma uzaktan yardım',
    items: [
      {
        title: 'WASAPI Pencere Sesi & Mini PiP',
        detail: 'Yalnızca seçili oyun/uygulama sesini yayınlayın; izleyicide Oto/Kaynak/1080p/720p kalite ve yüzen PiP kullanın.',
      },
      {
        title: 'İzinli Uzaktan Masaüstü Yardımı',
        detail: 'Ses odasındaki ekip arkadaşınıza yalnızca sizin onayınız ve canlı izin anahtarlarıyla ekran kontrolü verin.',
      },
    ],
  },
  {
    id: 'chat-collab',
    topic: 'chat',
    title: 'Ortak Kod Defteri, DJ Sırası, Çekiliş & Mini Oyunlar',
    accentClass: 'text-indigo-400',
    icon: Terminal,
    keywords: 'kod defteri collaborative pad dj radyo youtube çekiliş oylama xox typeracer forum wiki kanban',
    items: [
      {
        title: 'Canlı Ortak Kod & Markdown Defteri',
        detail: 'Kanal araçlarından gerçek zamanlı senkronize kod/not defteri açın ve sürüm geçmişini takip edin.',
      },
      {
        title: 'Ortak DJ Kuyruğu & Çekilişler',
        detail: 'Ses odasında YouTube/radyo parçalarını oylamalı DJ kuyruğuna ekleyin; sohbetten süreli çekiliş başlatın.',
      },
      {
        title: 'Forum, Wiki, Kanban & Şablon Snapshot',
        detail: 'Çözüldü etiketli forum konuları, ekip Wiki sayfaları, Kanban panoları ve tek tık JSON sunucu yedekleri oluşturun.',
      },
    ],
  },
  {
    id: 'security-workspace',
    topic: 'security',
    title: '2FA, Passkey, E2EE, QR Giriş & Spatial Glass',
    accentClass: 'text-amber-400',
    icon: ShieldCheck,
    keywords: '2fa passkey webauthn e2ee qr cihaz girişi spatial glass tema json yedek overlay',
    items: [
      {
        title: '2FA, Passkey & QR ile Hızlı Giriş',
        detail: 'Ayarlar → Güvenlik’ten TOTP 2FA, WebAuthn Passkey ekleyin veya mevcut oturumunuzdan başka bir cihaza QR onay verin.',
      },
      {
        title: 'Uçtan Uca Şifreli (E2EE) DM & Cihaz Doğrulama',
        detail: 'Doğrudan mesajlarda TOFU güvenlik anahtarı parmak izini karşılaştırıp şifreli iletişimi doğrulayın.',
      },
      {
        title: 'Spatial Glass 2.0 & Taşınabilir JSON Ayar Yedeği',
        detail: 'Kullanıcı Ayarları yedeğinizi tek dosyada dışa/içe aktarın; özel tema oluşturucu ve cam oyun overlay kullanın.',
      },
    ],
  },
];

const SLASH_COMMANDS: Array<{ cmd: string; desc: string }> = [
  { cmd: '/zar 2d20', desc: 'Çok yüzlü zar at (ör. 1d6, 2d20)' },
  { cmd: '/yazitura', desc: 'Rastgele yazı veya tura sonucu üret' },
  { cmd: '/anket', desc: 'Çok seçenekli canlı oylama kartı oluştur' },
  { cmd: '/cekilis', desc: 'Katılımcılar arasında süreli çekiliş başlat' },
  { cmd: '/hatirlat', desc: 'Kendine veya kanala zamanlı hatırlatıcı kur' },
  { cmd: '/ozet', desc: 'Kanala dönünce son mesajları yapay zeka ile özetle' },
  { cmd: '/davet', desc: 'Aktif sunucu için hızlı davet kodu üret' },
  { cmd: '/temizle', desc: 'Yetkili kanallarda son mesajları toplu temizle' },
];

const SHORTCUT_ITEMS: Array<{ keys: string; desc: string }> = [
  { keys: 'Ctrl + K', desc: 'Hızlı Geçiş (Sunucu, Kanal, DM veya Admin Konsolu)' },
  { keys: 'Ctrl + /', desc: 'Tüm Klavye Kısayollarını Göster' },
  { keys: 'Ctrl + M', desc: 'Mikrofonu Aç / Kapat' },
  { keys: 'Ctrl + D', desc: 'Kulaklığı Sağırlaştır / Aç' },
  { keys: 'Ctrl + Shift + M', desc: 'Global Mikrofon Susturma (Oyun İçi)' },
  { keys: 'Ctrl + Shift + D', desc: 'Global Sağırlaştırma (Oyun İçi)' },
  { keys: 'Ctrl + Shift + O', desc: 'Oyun İçi Overlay Kilit / Tıklama Geçişi' },
  { keys: 'Alt + ↑ / ↓', desc: 'Sonraki / Önceki Metin Kanalına Geç' },
  { keys: 'Alt + Shift + ↑ / ↓', desc: 'Okunmamış Kanallar Arasında Gez' },
  { keys: '↑ (Boş Kutu)', desc: 'Son Gönderdiğin Mesajı Hızlı Düzenle' },
];

interface HubGuideTabProps {
  onOpenSettings?: () => void;
  onSwitchToCreate: () => void;
  onSwitchToDiscover: () => void;
}

export const HubGuideTab: React.FC<HubGuideTabProps> = ({
  onOpenSettings,
  onSwitchToCreate,
  onSwitchToDiscover,
}) => {
  const [search, setSearch] = useState('');
  const [section, setSection] = useState<GuideSectionId>('all');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const q = search.trim().toLowerCase();

  const filteredCards = useMemo(
    () =>
      GUIDE_CARDS.filter((card) => {
        if (section !== 'all' && card.topic !== section) return false;
        if (!q) return true;
        return (
          card.title.toLowerCase().includes(q) ||
          card.keywords.toLowerCase().includes(q) ||
          card.items.some((it) => it.title.toLowerCase().includes(q) || it.detail.toLowerCase().includes(q))
        );
      }),
    [section, q]
  );

  const filteredCommands = useMemo(() => {
    if (section !== 'all' && section !== 'commands') return [];
    if (!q) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter((c) => c.cmd.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q));
  }, [section, q]);

  const filteredShortcuts = useMemo(() => {
    if (section !== 'all' && section !== 'shortcuts') return [];
    if (!q) return SHORTCUT_ITEMS;
    return SHORTCUT_ITEMS.filter(
      (s) => s.keys.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q)
    );
  }, [section, q]);

  const handleCopyCommand = (cmd: string) => {
    try {
      void navigator.clipboard?.writeText(cmd)?.catch(() => {});
    } catch {}
    setCopiedCmd(cmd);
    window.setTimeout(() => {
      setCopiedCmd((curr) => (curr === cmd ? null : curr));
    }, 1800);
  };

  return (
    <div className="space-y-5">
      <WorkspaceSectionHeader
        title="v2.5 Platform Rehberi, Slash Komutları & Kısayollar"
        description="Ses/SFU stüdyosu, iş birliği araçları, güvenlik ayarları, kopyalanabilir sohbet komutları ve klavye kısayolları."
        rightSlot={
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rehberde ara (sfu, /zar, passkey...)"
              className="pl-8 pr-3 py-2 rounded-xl bg-black/35 border border-white/10 text-xs text-white placeholder:text-white/35 outline-none focus:border-amber-400 w-60"
            />
          </div>
        }
      />

      <WorkspaceSegmentedTabs
        accent="indigo"
        activeTab={section}
        onChange={(id) => setSection(id as GuideSectionId)}
        tabs={[
          { id: 'all', label: 'Tümü', icon: Layers },
          { id: 'voice', label: 'Ses & Yayın', icon: Headphones },
          { id: 'chat', label: 'Sohbet & Aktivite', icon: Terminal },
          { id: 'security', label: 'Güvenlik & Masaüstü', icon: ShieldCheck },
          { id: 'commands', label: 'Slash Komutları', icon: Sparkles },
          { id: 'shortcuts', label: 'Kısayollar', icon: Keyboard },
        ]}
      />

      {/* Quick Navigation Actions */}
      <WorkspaceCard title="Hızlı Başlangıç Aksiyonları" tone="accent">
        <div className="flex flex-wrap gap-2.5">
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 transition"
            >
              <Settings className="w-3.5 h-3.5 text-indigo-300" />
              <span>Ayarlara Git</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSwitchToCreate}
            className="px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/35 text-xs font-semibold text-indigo-200 flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Sunucu Oluştur</span>
          </button>
          <button
            type="button"
            onClick={onSwitchToDiscover}
            className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-xs font-semibold text-emerald-200 flex items-center gap-1.5 transition"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Toplulukları Keşfet</span>
          </button>
        </div>
      </WorkspaceCard>

      {/* Feature Guide Cards */}
      {filteredCards.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredCards.map((card) => {
            const Icon = card.icon;
            return (
              <WorkspaceCard key={card.id} title={card.title}>
                <div className="space-y-3">
                  <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${card.accentClass}`}>
                    <Icon className="w-4 h-4" />
                    <span>Öne Çıkan Özellikler</span>
                  </div>
                  <div className="space-y-2.5">
                    {card.items.map((item) => (
                      <div key={item.title} className="p-2.5 rounded-xl bg-black/30 border border-white/[0.06]">
                        <div className="text-xs font-bold text-white">{item.title}</div>
                        <div className="text-[11px] text-white/60 mt-0.5 leading-relaxed">{item.detail}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </WorkspaceCard>
            );
          })}
        </div>
      )}

      {/* Copyable Slash Commands */}
      {filteredCommands.length > 0 && (
        <WorkspaceCard
          title="Slash Komut Kataloğu"
          subtitle="Sohbet kutusuna yapıştırmak için herhangi bir komuta tıklayın"
          tone="emerald"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filteredCommands.map((item) => {
              const isCopied = copiedCmd === item.cmd;
              return (
                <button
                  key={item.cmd}
                  type="button"
                  onClick={() => handleCopyCommand(item.cmd)}
                  className="p-3 rounded-xl bg-black/35 hover:bg-white/[0.06] border border-white/10 text-left flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-emerald-300">{item.cmd}</div>
                    <div className="text-[11px] text-white/60 truncate mt-0.5">{item.desc}</div>
                  </div>
                  <span
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0 ${
                      isCopied
                        ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/35'
                        : 'bg-white/[0.06] text-white/70 border border-white/10'
                    }`}
                  >
                    {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{isCopied ? 'Kopyalandı' : 'Kopyala'}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </WorkspaceCard>
      )}

      {/* Keyboard Shortcuts Table */}
      {filteredShortcuts.length > 0 && (
        <WorkspaceCard title="Klavye Kısayolları" subtitle="Masaüstü ve web için hızlı kontrol tuşları">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {filteredShortcuts.map((sc) => (
              <div
                key={sc.keys}
                className="px-3 py-2 rounded-xl bg-black/35 border border-white/[0.07] flex items-center justify-between gap-2 text-xs"
              >
                <span className="text-white/75">{sc.desc}</span>
                <kbd className="px-2 py-1 rounded-lg bg-white/10 border border-white/15 font-mono text-[11px] font-bold text-white shrink-0">
                  {sc.keys}
                </kbd>
              </div>
            ))}
          </div>
        </WorkspaceCard>
      )}

      {filteredCards.length === 0 && filteredCommands.length === 0 && filteredShortcuts.length === 0 && (
        <WorkspaceCard className="text-center py-8">
          <div className="text-xs text-white/55">Aramanızla eşleşen rehber maddesi bulunamadı.</div>
        </WorkspaceCard>
      )}
    </div>
  );
};
