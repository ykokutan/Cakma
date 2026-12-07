import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/AuthContext';
import { t } from '../utils/i18n';
import { useChat } from '../context/ChatContext';
import { useVoice } from '../context/VoiceContext';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  Search,
  Hash,
  Volume2,
  Mic,
  MicOff,
  Headphones,
  PhoneOff,
  Settings,
  Activity,
  Keyboard,
  MessageCircle,
  Server as ServerIcon,
  CornerDownLeft,
  X,
  Megaphone,
  MessagesSquare,
  Users,
  Radio,
  Download,
  Sparkles,
  Captions,
  Bell,
  Maximize2,
  Palette,
  CircleDot,
  Star,
  Clock,
} from 'lucide-react';
import { AvatarView } from './AvatarView';
import {
  highlightMatchSegments,
  loadRecentChannels,
  parseQuickSwitcherQuery,
  type QuickSwitcherScope,
} from '../utils/proUxHelpers';
import { loadFavoriteChannels } from '../utils/uiLayoutPrefs';

interface QuickSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
}

interface SwitcherItem {
  id: string;
  category: 'channel' | 'server' | 'user' | 'action';
  isFavorite?: boolean;
  isRecent?: boolean;
  title: string;
  subtitle: string;
  keywords: string;
  shortcut?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

export const QuickSwitcherModal: React.FC<QuickSwitcherModalProps> = ({
  isOpen,
  onClose,
  onOpenSettings,
  onOpenShortcuts,
}) => {
  const { currentUser, setUiTheme, language } = useAuth();
  const { servers, activeServer, activeChannel, onlineUsers, selectServer, selectChannel, openDirectMessage, groupDms, openGroupDm } = useChat();
  const { connectedVoiceChannelId, isMuted, isDeafened, joinVoiceChannel, leaveVoiceChannel, toggleMute, toggleDeafen } = useVoice();
  const { setIsDiagnosticsOpen, updateProfileDetails } = useWorkspace();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const recentChannels = useMemo(() => (isOpen ? loadRecentChannels() : []), [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const allItems = useMemo<SwitcherItem[]>(() => {
    const items: SwitcherItem[] = [];

    const recentSet = new Set(recentChannels.map((r) => `${r.serverId}:${r.channelId}`));
    // 1. Channels across all servers
    servers.forEach((srv) => {
      const favIds = new Set(loadFavoriteChannels(srv.id));
      srv.channels.forEach((ch) => {
        if (ch.isTempCreatorChannel) return;
        const isVoice = ch.type === 'voice' || ch.type === 'stage';
        const isFav = favIds.has(ch.id);
        const isRecent = recentSet.has(`${srv.id}:${ch.id}`);
        const typeLabel =
          ch.type === 'voice'
            ? 'Ses Odası'
            : ch.type === 'stage'
            ? 'Sahne / Tribün'
            : ch.type === 'announcement'
            ? 'Duyuru Kanalı'
            : ch.type === 'forum'
            ? 'Forum Kanalı'
            : 'Metin Kanalı';
        const icon =
          ch.type === 'voice' ? (
            <Volume2 className="w-4 h-4 text-emerald-400" />
          ) : ch.type === 'stage' ? (
            <Radio className="w-4 h-4 text-purple-400" />
          ) : ch.type === 'announcement' ? (
            <Megaphone className="w-4 h-4 text-amber-400" />
          ) : ch.type === 'forum' ? (
            <MessagesSquare className="w-4 h-4 text-cyan-400" />
          ) : (
            <Hash className="w-4 h-4 text-white/60" />
          );
        items.push({
          id: `ch-${ch.id}`,
          category: 'channel',
          isFavorite: isFav,
          isRecent,
          title: isVoice ? ch.name : `#${ch.name}`,
          subtitle: `${srv.name} · ${typeLabel}${isFav ? ' · Favori' : ''}`,
          keywords: `${ch.name} ${srv.name} ${typeLabel} ${ch.type}${isFav ? ' favori star' : ''}`,
          icon,
          onSelect: () => {
            selectServer(srv.id);
            if (isVoice) {
              joinVoiceChannel(ch.id);
            } else {
              selectChannel(ch.id);
            }
            onClose();
          },
        });
      });
    });

    // 1b. Group DMs
    groupDms.forEach((g) => {
      items.push({
        id: `gdm-${g.id}`,
        category: 'user',
        title: `${g.icon || '👥'} ${g.name}`,
        subtitle: `Grup Sohbeti · ${g.members.length} üye`,
        keywords: `${g.name} ${g.members.join(' ')} grup dm group`,
        icon: <Users className="w-4 h-4 text-indigo-400" />,
        onSelect: () => {
          openGroupDm(g.id);
          onClose();
        },
      });
    });

    // 2. Servers
    servers.forEach((srv) => {
      items.push({
        id: `srv-${srv.id}`,
        category: 'server',
        title: srv.name,
        subtitle: `Sunucu · ${srv.channels.length} kanal`,
        keywords: `${srv.name} sunucu server`,
        icon: <ServerIcon className="w-4 h-4 text-amber-400" />,
        onSelect: () => {
          selectServer(srv.id);
          onClose();
        },
      });
    });

    // 3. Online users (for quick DM)
    const seenUsers = new Set<string>();
    onlineUsers.forEach((u) => {
      if (u.id === currentUser?.id) return;
      const key = u.username.toLowerCase();
      if (seenUsers.has(key)) return;
      seenUsers.add(key);
      items.push({
        id: `usr-${u.id}`,
        category: 'user',
        title: `@${u.username}`,
        subtitle: u.statusMessage || 'Direkt Mesaj Gönder',
        keywords: `${u.username} dm mesaj`,
        icon: (
          <div className="w-5 h-5 rounded-full overflow-hidden bg-white/10">
            <AvatarView avatar={u.avatar} alt={u.username} fallback="👤" className="w-full h-full object-cover" />
          </div>
        ),
        onSelect: () => {
          openDirectMessage(u);
          onClose();
        },
      });
    });

    // 4. Quick actions
    items.push(
      {
        id: 'act-dm',
        category: 'action',
        title: 'Direkt Mesajlar',
        subtitle: 'Özel sohbetlere ve arkadaşlara git',
        keywords: 'dm direkt mesaj arkadas',
        icon: <MessageCircle className="w-4 h-4 text-teal-400" />,
        onSelect: () => {
          selectServer('direct-messages');
          onClose();
        },
      },
      {
        id: 'act-mute',
        category: 'action',
        title: isMuted ? 'Mikrofonu Aç' : 'Mikrofonu Kapat (Sustur)',
        subtitle: 'Ses girişini hızlıca değiştir',
        keywords: 'mikrofon mute sustur ses',
        shortcut: 'Ctrl + M',
        icon: isMuted ? <Mic className="w-4 h-4 text-emerald-400" /> : <MicOff className="w-4 h-4 text-rose-400" />,
        onSelect: () => {
          toggleMute();
          onClose();
        },
      },
      {
        id: 'act-deafen',
        category: 'action',
        title: isDeafened ? 'Sağırlaştırmayı Kapat' : 'Sağırlaştır (Sesi Kapat)',
        subtitle: 'Gelen sesleri hızlıca aç/kapat',
        keywords: 'sagir deafen kulaklik',
        shortcut: 'Ctrl + D',
        icon: <Headphones className="w-4 h-4 text-sky-400" />,
        onSelect: () => {
          toggleDeafen();
          onClose();
        },
      },
      ...(connectedVoiceChannelId
        ? [
            {
              id: 'act-soundboard',
              category: 'action' as const,
              title: 'Ses Tahtası (Soundboard)',
              subtitle: 'Bağlı olduğunuz ses/sahne odasında ses çalın',
              keywords: 'soundboard ses tahtasi efekt',
              icon: <Sparkles className="w-4 h-4 text-pink-400" />,
              onSelect: () => {
                window.dispatchEvent(new CustomEvent('cakma-open-soundboard'));
                onClose();
              },
            },
            {
              id: 'act-live-captions',
              category: 'action' as const,
              title: 'Canlı Altyazıları Aç / Kapat',
              subtitle: 'Web Speech canlı ses transkripti',
              keywords: 'altyazi live captions speech transcript',
              icon: <Captions className="w-4 h-4 text-sky-400" />,
              onSelect: () => {
                window.dispatchEvent(new CustomEvent('cakma-toggle-live-captions'));
                onClose();
              },
            },
            {
              id: 'act-leave-voice',
              category: 'action' as const,
              title: 'Ses Odasından Ayrıl',
              subtitle: 'Aktif ses bağlantısını sonlandır',
              keywords: 'ayril cik ses disconnect',
              icon: <PhoneOff className="w-4 h-4 text-rose-400" />,
              onSelect: () => {
                leaveVoiceChannel();
                onClose();
              },
            },
          ]
        : []),
      ...(activeChannel && activeChannel.type !== 'voice' && activeChannel.type !== 'stage'
        ? [
            {
              id: 'act-export-md',
              category: 'action' as const,
              title: 'Sohbeti Dışa Aktar (.md)',
              subtitle: `#${activeChannel.name} mesajlarını Markdown olarak indir`,
              keywords: 'export disari aktar transcript markdown md',
              icon: <Download className="w-4 h-4 text-cyan-400" />,
              onSelect: () => {
                window.dispatchEvent(new CustomEvent('cakma-export-transcript-md'));
                onClose();
              },
            },
          ]
        : []),
      ...(activeServer &&
      activeServer.id !== 'direct-messages' &&
      (activeServer.onboarding?.enabled || (activeServer.onboarding?.selfAssignableRoleIds?.length || 0) > 0)
        ? [
            {
              id: 'act-open-onboarding',
              category: 'action' as const,
              title: 'Onboarding & Seçilebilir Roller',
              subtitle: `${activeServer.name} sunucu kuralları ve ilgi alanı rolleri`,
              keywords: 'onboarding self role kurallar roller',
              icon: <Sparkles className="w-4 h-4 text-indigo-400" />,
              onSelect: () => {
                window.dispatchEvent(new CustomEvent('cakma-open-onboarding'));
                onClose();
              },
            },
          ]
        : []),
      {
        id: 'act-diagnostics',
        category: 'action',
        title: 'Bağlantı Teşhisi & Ping',
        subtitle: 'Gecikme, jitter ve paket kaybı durumu',
        keywords: 'ping teshis baglanti network',
        icon: <Activity className="w-4 h-4 text-emerald-400" />,
        onSelect: () => {
          setIsDiagnosticsOpen(true);
          onClose();
        },
      },
      {
        id: 'act-settings',
        category: 'action',
        title: 'Kullanıcı & Ses Ayarları',
        subtitle: 'Mikrofon, kamera, tema ve güvenlik ayarları',
        keywords: 'ayarlar settings profil ses',
        icon: <Settings className="w-4 h-4 text-white/75" />,
        onSelect: () => {
          onOpenSettings();
          onClose();
        },
      },
      {
        id: 'act-zen-mode',
        category: 'action',
        title: 'Zen / Odak Modu Aç / Kapat',
        subtitle: 'Yan panelleri gizleyip sohbete odaklan',
        keywords: 'zen odak focus mod gizle panel',
        shortcut: 'Ctrl + \\',
        icon: <Maximize2 className="w-4 h-4 text-cyan-300" />,
        onSelect: () => {
          window.dispatchEvent(new CustomEvent('cakma-toggle-zen-mode'));
          onClose();
        },
      },
      {
        id: 'act-notifications',
        category: 'action',
        title: 'Bildirim Geçmişini Aç',
        subtitle: 'Bu oturumda gösterilen tüm uyarı ve bildirimler',
        keywords: 'bildirim gecmis toast notification drawer',
        icon: <Bell className="w-4 h-4 text-amber-300" />,
        onSelect: () => {
          window.dispatchEvent(new CustomEvent('cakma-open-notifications'));
          onClose();
        },
      },
      {
        id: 'act-theme-system',
        category: 'action',
        title: 'Tema: Otomatik (Sistem Gün/Gece)',
        subtitle: 'İşletim sistemi açık/koyu temasıyla otomatik eşitle',
        keywords: 'tema theme otomatik sistem day night acik koyu',
        icon: <Palette className="w-4 h-4 text-cyan-400" />,
        onSelect: () => {
          setUiTheme('system');
          onClose();
        },
      },
      {
        id: 'act-theme-dark',
        category: 'action',
        title: 'Tema: Vision Dark',
        subtitle: 'Obsidian koyu cam arayüz temasını uygula',
        keywords: 'tema theme vision dark koyu',
        icon: <Palette className="w-4 h-4 text-indigo-400" />,
        onSelect: () => {
          setUiTheme('vision-dark');
          onClose();
        },
      },
      {
        id: 'act-theme-light',
        category: 'action',
        title: 'Tema: İnci Beyazı (Açık)',
        subtitle: 'Gündüz çalışma modu için yüksek kontrastlı açık tema',
        keywords: 'tema theme inci beyazi pearl white light acik',
        icon: <Palette className="w-4 h-4 text-sky-400" />,
        onSelect: () => {
          setUiTheme('pearl-white');
          onClose();
        },
      },
      {
        id: 'act-status-online',
        category: 'action',
        title: 'Durum: Çevrimiçi',
        subtitle: 'Durumunu çevrimiçi olarak güncelle',
        keywords: 'durum status cevrimici online',
        icon: <CircleDot className="w-4 h-4 text-emerald-400" />,
        onSelect: () => {
          updateProfileDetails({ status: 'online' });
          onClose();
        },
      },
      {
        id: 'act-status-idle',
        category: 'action',
        title: 'Durum: Boşta',
        subtitle: 'Durumunu boşta olarak güncelle',
        keywords: 'durum status bosta idle',
        icon: <CircleDot className="w-4 h-4 text-amber-400" />,
        onSelect: () => {
          updateProfileDetails({ status: 'idle' });
          onClose();
        },
      },
      {
        id: 'act-status-dnd',
        category: 'action',
        title: 'Durum: Rahatsız Etme',
        subtitle: 'Bildirimleri sustur (DND)',
        keywords: 'durum status dnd rahatsiz etme',
        icon: <CircleDot className="w-4 h-4 text-rose-400" />,
        onSelect: () => {
          updateProfileDetails({ status: 'dnd' });
          onClose();
        },
      },
      {
        id: 'act-shortcuts',
        category: 'action',
        title: 'Klavye Kısayolları',
        subtitle: 'Tüm hızlı tuşları ve ipuçlarını gör',
        keywords: 'kisayol klavye shortcut yardim',
        shortcut: 'Ctrl + /',
        icon: <Keyboard className="w-4 h-4 text-indigo-400" />,
        onSelect: () => {
          onOpenShortcuts();
          onClose();
        },
      }
    );

    return items;
  }, [
    servers,
    activeServer,
    activeChannel,
    onlineUsers,
    currentUser?.id,
    connectedVoiceChannelId,
    isMuted,
    isDeafened,
    recentChannels,
    selectServer,
    selectChannel,
    joinVoiceChannel,
    leaveVoiceChannel,
    openDirectMessage,
    groupDms,
    openGroupDm,
    toggleMute,
    toggleDeafen,
    setUiTheme,
    updateProfileDetails,
    setIsDiagnosticsOpen,
    onOpenSettings,
    onOpenShortcuts,
    onClose,
  ]);

  const parsedQuery = useMemo(() => parseQuickSwitcherQuery(query), [query]);

  const filtered = useMemo(() => {
    const { scope, term } = parsedQuery;
    const q = term.toLowerCase();
    const scoped = allItems.filter((item) => {
      if (scope === 'channel') return item.category === 'channel' || item.category === 'server';
      if (scope === 'user') return item.category === 'user';
      if (scope === 'action') return item.category === 'action';
      if (scope === 'favorites') return Boolean(item.isFavorite);
      return true;
    });
    if (!q) {
      if (scope === 'all') {
        const recents = scoped.filter((i) => i.isRecent);
        const others = scoped.filter((i) => !i.isRecent);
        return [...recents, ...others].slice(0, 14);
      }
      return scoped.slice(0, 16);
    }
    return scoped
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.keywords.toLowerCase().includes(q)
      )
      .slice(0, 16);
  }, [allItems, parsedQuery]);

  const applyScopeChip = (prefix: string) => {
    setQuery(`${prefix}${parsedQuery.term}`);
    inputRef.current?.focus();
  };

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      filtered[selectedIndex].onSelect();
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[9998] bg-black/65 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl rounded-2xl bg-[#12141c]/95 border border-white/15 shadow-[0_30px_80px_rgba(0,0,0,0.8)] backdrop-blur-2xl overflow-hidden"
      >
        {/* Search Header */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/10">
          <Search className="w-5 h-5 text-amber-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(language, 'quickSwitcherPlaceholder')}
            className="flex-1 bg-transparent text-sm text-white placeholder-white/40 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t(language, 'close')}
            className="p-1 rounded-lg hover:bg-white/10 text-white/40 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Prefix Scope Chips */}
        <div className="px-4 py-2 border-b border-white/[0.07] bg-white/[0.02] flex flex-wrap items-center gap-1.5 text-[10px]">
          {(
            [
              { scope: 'channel' as QuickSwitcherScope, prefix: '#', label: '# Kanal' },
              { scope: 'user' as QuickSwitcherScope, prefix: '@', label: '@ Kişi' },
              { scope: 'action' as QuickSwitcherScope, prefix: '>', label: '> Komut' },
              { scope: 'favorites' as QuickSwitcherScope, prefix: '*', label: '* Favori' },
            ] as const
          ).map((chip) => {
            const active = parsedQuery.scope === chip.scope;
            return (
              <button
                key={chip.scope}
                type="button"
                onClick={() => (active ? setQuery(parsedQuery.term) : applyScopeChip(chip.prefix))}
                className={`px-2 py-0.5 rounded-full font-semibold border transition ${
                  active
                    ? 'ui-accent-soft text-white'
                    : 'bg-white/[0.05] border-white/10 text-white/60 hover:text-white hover:bg-white/10'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
          {parsedQuery.scope === 'all' && !parsedQuery.term && recentChannels.length > 0 && (
            <span className="ml-auto inline-flex items-center gap-1 text-white/45">
              <Clock className="w-3 h-3" />
              <span>Son Ziyaret Edilenler önde</span>
            </span>
          )}
        </div>

        {/* Results */}
        <div className="max-h-[380px] overflow-y-auto p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-white/40">
              Eşleşen kanal, kullanıcı veya komut bulunamadı.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const segs = highlightMatchSegments(item.title, parsedQuery.term);
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={item.onSelect}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition ${
                    isSelected
                      ? 'bg-gradient-to-r from-amber-500/20 to-teal-500/15 border border-amber-400/30 text-white'
                      : 'border border-transparent text-white/75 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-white/[0.06] flex items-center justify-center shrink-0">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate flex items-center gap-1.5">
                        <span className="truncate">
                          {segs.map((s, si) =>
                            s.matched ? (
                              <mark key={si} className="bg-amber-400/35 text-amber-100 rounded px-0.5">
                                {s.text}
                              </mark>
                            ) : (
                              <span key={si}>{s.text}</span>
                            )
                          )}
                        </span>
                        {item.isRecent && !parsedQuery.term && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-white/10 text-white/60 font-normal shrink-0">
                            Son
                          </span>
                        )}
                        {item.isFavorite && (
                          <Star className="w-3 h-3 text-amber-300 fill-amber-300 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-white/45 truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.shortcut && (
                      <kbd className="px-2 py-0.5 rounded-md bg-white/10 border border-white/15 text-[10px] font-mono text-white/75">
                        {item.shortcut}
                      </kbd>
                    )}
                    {isSelected && <CornerDownLeft className="w-3.5 h-3.5 text-amber-400" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2 border-t border-white/[0.07] bg-black/25 flex items-center justify-between text-[10px] text-white/45">
          <div className="flex items-center gap-3">
            <span>↑↓ Gezin</span>
            <span>↵ Seç</span>
            <span>Esc Kapat</span>
          </div>
          <span>Hızlı Geçiş: Ctrl + K</span>
        </div>
      </div>
    </div>,
    document.body
  );
};
