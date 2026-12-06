import React, { useEffect } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Hash,
  Headphones,
  Kanban,
  Megaphone,
  MessageSquare,
  Radio,
  ShieldCheck,
  Tag,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type { DiscoverableServerSummary, ServerCategory } from '../../types';
import { isImageAvatar } from '../AvatarView';
import { SERVER_CATEGORY_LABELS } from '../../utils/exploreHelpers';

const CATEGORY_GRADIENTS: Record<ServerCategory, string> = {
  gaming: 'from-violet-600/80 via-fuchsia-600/60 to-rose-600/70',
  community: 'from-emerald-600/80 via-teal-600/60 to-cyan-600/70',
  tech: 'from-blue-600/80 via-indigo-600/60 to-cyan-600/70',
  music: 'from-pink-600/80 via-rose-500/60 to-amber-500/70',
  education: 'from-amber-500/80 via-orange-600/60 to-yellow-600/70',
  other: 'from-slate-600/80 via-zinc-700/60 to-slate-800/80',
};

function renderChannelIcon(
  type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage' | 'wiki' | 'kanban'
) {
  switch (type) {
    case 'voice':
      return <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    case 'stage':
      return <Radio className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
    case 'announcement':
      return <Megaphone className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    case 'forum':
      return <MessageSquare className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
    case 'wiki':
      return <BookOpen className="w-3.5 h-3.5 text-teal-400 shrink-0" />;
    case 'kanban':
      return <Kanban className="w-3.5 h-3.5 text-pink-400 shrink-0" />;
    default:
      return <Hash className="w-3.5 h-3.5 text-white/55 shrink-0" />;
  }
}

interface HubServerPreviewDrawerProps {
  server: DiscoverableServerSummary | null;
  joining: boolean;
  onClose: () => void;
  onJoin: (srv: DiscoverableServerSummary) => void;
  onOpenServer: (serverId: string) => void;
  onSelectTag?: (tag: string) => void;
}

export const HubServerPreviewDrawer: React.FC<HubServerPreviewDrawerProps> = ({
  server,
  joining,
  onClose,
  onJoin,
  onOpenServer,
  onSelectTag,
}) => {
  useEffect(() => {
    if (!server) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [server, onClose]);

  if (!server) return null;

  const channels =
    server.publicChannels && server.publicChannels.length > 0
      ? server.publicChannels
      : server.channelPreview.map((c) => ({ ...c, topic: undefined, activeVoiceCount: undefined }));
  const rules = server.rules || [];
  const category = server.category || 'community';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/65 backdrop-blur-sm flex justify-end animate-fade-in"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`${server.name} detayları`}
        className="w-full max-w-md h-full bg-[#0a0d16]/95 border-l border-white/15 backdrop-blur-2xl flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Banner */}
        <div className="relative h-36 shrink-0 overflow-hidden">
          {server.bannerImage ? (
            <img
              src={server.bannerImage}
              alt={server.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className={`w-full h-full bg-gradient-to-br ${
                server.bannerGradient || CATEGORY_GRADIENTS[category]
              }`}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0a0d16] via-[#0a0d16]/35 to-transparent" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Detay çekmecesini kapat"
            className="absolute top-3 right-3 w-8 h-8 rounded-xl bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>

          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[10px] font-bold text-white">
            {SERVER_CATEGORY_LABELS[category]}
          </span>
        </div>

        {/* Scrollable Details */}
        <div className="flex-1 overflow-y-auto px-5 pb-6 -mt-8 relative space-y-5">
          <div className="flex items-end gap-3">
            <div className="w-16 h-16 rounded-2xl bg-[#141724] border-2 border-white/20 overflow-hidden flex items-center justify-center shadow-xl shrink-0">
              {isImageAvatar(server.icon) ? (
                <img src={server.icon} alt={server.name} className="w-full h-full object-cover" />
              ) : (
                <span className="text-3xl">{server.icon || '💬'}</span>
              )}
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <h3 className="text-lg font-extrabold text-white truncate">{server.name}</h3>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/65 mt-0.5">
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  {server.onlineCount} çevrimiçi
                </span>
                <span className="flex items-center gap-1">
                  <Users className="w-3 h-3 text-white/45" />
                  {server.memberCount} üye
                </span>
                {server.voiceActiveCount > 0 && (
                  <span className="text-cyan-300 font-semibold">
                    🎙️ {server.voiceActiveCount} seste
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-xl bg-white/[0.05] border border-white/10 text-[11px] font-semibold text-white/80 flex items-center gap-1.5">
              <Headphones className="w-3.5 h-3.5 text-emerald-400" />
              {server.bitrateKbps || 128} kbps Opus
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-white/[0.05] border border-white/10 text-[11px] font-semibold text-white/75 uppercase">
              SFU: {server.sfuMode || 'auto'}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-white/[0.05] border border-white/10 text-[11px] text-white/65">
              {server.textChannelCount} metin · {server.voiceChannelCount} ses
            </span>
          </div>

          <p className="text-xs leading-relaxed text-white/75">
            {server.description?.trim() ||
              'Bu açık topluluk kanalları ve ses odalarıyla katılıma hazır.'}
          </p>

          {server.tags && server.tags.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-white/40 flex items-center gap-1">
                <Tag className="w-3 h-3" />
                Etiketler
              </div>
              <div className="flex flex-wrap gap-1.5">
                {server.tags.map((tg) => (
                  <button
                    key={tg}
                    type="button"
                    onClick={() => {
                      onSelectTag?.(tg);
                      onClose();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/30 border border-indigo-400/25 text-[11px] font-semibold text-indigo-200 transition"
                  >
                    #{tg}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-white/40">
              Herkese Açık Kanallar ({channels.length})
            </div>
            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] divide-y divide-white/[0.05]">
              {channels.map((ch) => (
                <div
                  key={ch.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {renderChannelIcon(ch.type)}
                    <div className="min-w-0">
                      <div className="font-medium text-white/90 truncate">{ch.name}</div>
                      {ch.topic && (
                        <div className="text-[10px] text-white/45 truncate">{ch.topic}</div>
                      )}
                    </div>
                  </div>
                  {typeof ch.activeVoiceCount === 'number' && ch.activeVoiceCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-[10px] font-bold text-emerald-300 shrink-0">
                      {ch.activeVoiceCount} seste
                    </span>
                  )}
                </div>
              ))}
              {channels.length === 0 && (
                <div className="px-3 py-3 text-[11px] text-white/40">
                  Kanal önizlemesi bulunmuyor.
                </div>
              )}
            </div>
          </div>

          {rules.length > 0 && (
            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-white/40 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                Sunucu Kuralları
              </div>
              <ol className="rounded-2xl bg-amber-500/[0.06] border border-amber-400/20 p-3 space-y-1.5 text-xs text-white/80">
                {rules.map((rule, idx) => (
                  <li key={`${idx}-${rule}`} className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-md bg-amber-500/25 text-amber-200 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{rule}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        {/* Sticky Footer CTA */}
        <div className="p-4 border-t border-white/10 bg-black/50 backdrop-blur-xl flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white/75 transition"
          >
            Kapat
          </button>
          {server.isJoined ? (
            <button
              type="button"
              onClick={() => onOpenServer(server.id)}
              className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-500/25 transition"
            >
              <Check className="w-4 h-4" />
              <span>Sunucuyu Aç</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={joining}
              onClick={() => onJoin(server)}
              className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 disabled:opacity-45 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/25 transition"
            >
              <span>{joining ? 'Katılıyor...' : 'Topluluğa Katıl'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </aside>
    </div>
  );
};
