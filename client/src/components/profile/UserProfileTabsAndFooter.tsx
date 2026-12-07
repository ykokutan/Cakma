import React from 'react';
import {
  Ban,
  Calendar,
  CheckCircle2,
  Flag,
  Gamepad2,
  Globe,
  Link2,
  Send,
  StickyNote,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { t, type AppLanguage } from '../../utils/i18n';
import { formatConnectionSummary, getProviderDisplayMeta } from '../../utils/oauthClient';
import { AvatarView } from '../AvatarView';
import type { FriendUser, Server, User } from '../../types';

function renderRichBio(text: string): React.ReactNode {
  const urlRegex = /(https?:\/\/[^\s<]+)/g;
  const parts = text.split(urlRegex);
  return parts.map((part, idx) =>
    part.startsWith('http://') || part.startsWith('https://') ? (
      <a key={idx} href={part} target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:text-sky-300 underline underline-offset-2 break-all">
        {part}
      </a>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const UserProfileTabsView: React.FC<{
  user: User;
  isMe: boolean;
  profileTab: 'about' | 'servers' | 'friends';
  setProfileTab: (tab: 'about' | 'servers' | 'friends') => void;
  mutualServers: Server[];
  mutualFriends: FriendUser[];
}> = ({ user, isMe, profileTab, setProfileTab, mutualServers, mutualFriends }) => (
  <div className="space-y-2.5 pt-1">
    <div className="flex items-center gap-1 p-1 rounded-2xl bg-white/[0.04] border border-white/10">
      {(
        [
          { id: 'about', label: 'Hakkında' },
          { id: 'servers', label: `${isMe ? 'Sunucular' : 'Ortak Sunucular'} (${mutualServers.length})` },
          { id: 'friends', label: `${isMe ? 'Arkadaşlar' : 'Ortak Arkadaşlar'} (${mutualFriends.length})` },
        ] as const
      ).map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => setProfileTab(tab.id)}
          className={`flex-1 py-1.5 px-2.5 rounded-xl text-[11px] font-semibold transition ${
            profileTab === tab.id ? 'bg-indigo-500/25 border border-indigo-400/35 text-white shadow-sm' : 'text-white/55 hover:text-white/90 hover:bg-white/[0.04]'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>

    {profileTab === 'about' && (
      <div className="space-y-2">
        <div className="text-xs text-white/75 leading-relaxed bg-white/[0.03] p-3 rounded-xl border border-white/5 whitespace-pre-wrap select-text">
          {renderRichBio(user.bio || 'Bu kullanıcı henüz hakkında yazısı eklememiş.')}
        </div>
        {user.verifiedConnections && user.verifiedConnections.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300/80 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              <span>Doğrulanmış Hesaplar</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {user.verifiedConnections
                .filter((c) => isMe || c.showOnProfile !== false)
                .map((conn) => {
                  const meta = getProviderDisplayMeta(conn.provider);
                  const summary = formatConnectionSummary(conn);
                  const content = (
                    <>
                      <span>{meta.icon}</span>
                      <span className="font-semibold">{summary}</span>
                      <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                    </>
                  );
                  return conn.profileUrl ? (
                    <a key={conn.provider} href={conn.profileUrl} target="_blank" rel="noopener noreferrer" className={`px-2.5 py-1 rounded-xl border text-[11px] inline-flex items-center gap-1.5 transition hover:brightness-110 ${meta.badgeColor}`}>
                      {content}
                    </a>
                  ) : (
                    <span key={conn.provider} className={`px-2.5 py-1 rounded-xl border text-[11px] inline-flex items-center gap-1.5 ${meta.badgeColor}`}>
                      {content}
                    </span>
                  );
                })}
            </div>
          </div>
        )}
        {(user.socialLinks?.steam || user.socialLinks?.github || user.socialLinks?.website) && (
          <div className="flex flex-wrap gap-1.5">
            {user.socialLinks.steam && (
              <a href={user.socialLinks.steam.startsWith('http') ? user.socialLinks.steam : `https://steamcommunity.com/id/${user.socialLinks.steam}`} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 border border-white/10 text-[11px] text-sky-300 flex items-center gap-1.5 transition">
                <Gamepad2 className="w-3 h-3" /> Steam
              </a>
            )}
            {user.socialLinks.github && (
              <a href={user.socialLinks.github.startsWith('http') ? user.socialLinks.github : `https://github.com/${user.socialLinks.github}`} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 border border-white/10 text-[11px] text-white/85 flex items-center gap-1.5 transition">
                <Link2 className="w-3 h-3" /> GitHub
              </a>
            )}
            {user.socialLinks.website && (
              <a href={user.socialLinks.website.startsWith('http') ? user.socialLinks.website : `https://${user.socialLinks.website}`} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 border border-white/10 text-[11px] text-emerald-300 flex items-center gap-1.5 transition">
                <Globe className="w-3 h-3" /> Web
              </a>
            )}
          </div>
        )}
      </div>
    )}

    {profileTab === 'servers' && (
      <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
        {mutualServers.length === 0 ? (
          <div className="text-xs text-white/40 text-center py-3">Sunucu bulunamadı.</div>
        ) : (
          mutualServers.map((srv) => (
            <div key={srv.id} className="px-3 py-2 rounded-xl bg-white/[0.03] border border-white/5 flex items-center gap-2.5">
              <span className="text-base">{srv.icon || '🌐'}</span>
              <span className="text-xs font-medium text-white/85 truncate">{srv.name}</span>
            </div>
          ))
        )}
      </div>
    )}

    {profileTab === 'friends' && (
      <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
        {mutualFriends.length === 0 ? (
          <div className="text-xs text-white/40 text-center py-3">{isMe ? 'Henüz arkadaş eklenmemiş.' : 'Ortak arkadaş bulunamadı.'}</div>
        ) : (
          mutualFriends.map((fr) => (
            <div key={fr.id} className="px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/5 flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-lg overflow-hidden bg-white/10 flex items-center justify-center text-xs shrink-0">
                <AvatarView avatar={fr.avatar} alt={fr.username} imgClassName="w-full h-full object-cover" />
              </div>
              <span className="text-xs font-medium text-white/85 truncate flex-1">{fr.username}</span>
              <span className={`w-2 h-2 rounded-full ${fr.status === 'online' ? 'bg-emerald-400' : fr.status === 'idle' ? 'bg-amber-400' : fr.status === 'dnd' ? 'bg-red-400' : 'bg-white/25'}`} />
            </div>
          ))
        )}
      </div>
    )}
  </div>
);

export const UserProfileSocialAndWalletFooter: React.FC<{
  user: User;
  currentUserWallet: number | undefined;
  isMe: boolean;
  language: AppLanguage;
  userNote: string;
  setUserNote: (v: string) => void;
  noteSavedFeedback: boolean;
  onSaveNote: () => void;
  isBlocked: boolean;
  onToggleBlock: () => void;
  canTimeout: boolean;
  activeServer: Server | null;
  onTimeout: (mins: number) => void;
  transferOpen: boolean;
  onToggleTransfer: () => void;
  transferAmount: string;
  setTransferAmount: (v: string) => void;
  transferBusy: boolean;
  transferFeedback: { ok: boolean; text: string } | null;
  onSubmitTransfer: () => void;
  onOpenReport: () => void;
}> = ({
  user,
  currentUserWallet,
  isMe,
  language,
  userNote,
  setUserNote,
  noteSavedFeedback,
  onSaveNote,
  isBlocked,
  onToggleBlock,
  canTimeout,
  activeServer,
  onTimeout,
  transferOpen,
  onToggleTransfer,
  transferAmount,
  setTransferAmount,
  transferBusy,
  transferFeedback,
  onSubmitTransfer,
  onOpenReport,
}) => (
  <>
    {!isMe && (
      <div className="space-y-1.5 pt-1">
        <div className="flex items-center justify-between">
          <div className="text-[11px] font-semibold text-white/40 uppercase tracking-wider flex items-center gap-1">
            <StickyNote className="w-3 h-3 text-amber-400" />
            <span>Özel Kullanıcı Notu</span>
          </div>
          <span className="text-[10px] text-white/30">Yalnızca siz görürsünüz</span>
        </div>
        <div className="relative">
          <input
            type="text"
            value={userNote}
            onChange={(e) => setUserNote(e.target.value)}
            onBlur={onSaveNote}
            onKeyDown={(e) => { if (e.key === 'Enter') onSaveNote(); }}
            placeholder="Bu kullanıcıya özel not ekle (örn: CS2 Kaptanı)..."
            className="w-full px-3 py-2 pr-16 rounded-xl bg-white/[0.03] hover:bg-white/[0.05] focus:bg-black/50 border border-white/10 focus:border-amber-500/50 text-xs text-white placeholder:text-white/30 outline-none transition"
          />
          <button type="button" onClick={onSaveNote} className="absolute right-1.5 top-1.5 px-2 py-0.5 rounded-lg bg-white/10 hover:bg-amber-500/20 text-white/70 hover:text-amber-300 text-[10px] font-medium transition">
            {noteSavedFeedback ? '✓ Kaydedildi' : 'Kaydet'}
          </button>
        </div>
      </div>
    )}

    {!isMe && (
      <div className="space-y-2.5 pt-2 border-t border-white/10">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleBlock}
            className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition ${
              isBlocked ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30' : 'bg-red-500/15 hover:bg-red-500/25 text-red-300 border-red-500/30'
            }`}
          >
            <Ban className="w-3.5 h-3.5" />
            <span>{isBlocked ? 'Engeli Kaldır' : 'Kullanıcıyı Engelle'}</span>
          </button>
        </div>

        {canTimeout && activeServer && (
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
              <VolumeX className="w-3.5 h-3.5" />
              <span>Moderatör: Zaman Aşımı (Sustur)</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[{ label: '5 dk', mins: 5 }, { label: '15 dk', mins: 15 }, { label: '1 saat', mins: 60 }, { label: 'Kaldır', mins: 0 }].map((opt) => (
                <button
                  key={opt.mins}
                  type="button"
                  onClick={() => onTimeout(opt.mins)}
                  className={`py-1 px-2 rounded-lg text-[10px] font-bold border transition ${
                    opt.mins === 0 ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/30' : 'bg-black/30 hover:bg-amber-500/25 text-amber-200 border-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    )}

    <div className="pt-2 border-t border-white/10 space-y-2">
      <div className="flex items-center justify-between text-[11px] text-white/40">
        <div className="flex items-center gap-1">
          <Calendar className="w-3.5 h-3.5" />
          <span>Kayıt: {user.createdAt || '2026'}</span>
        </div>
        {isMe && user.walletBalance !== undefined ? (
          <div className="flex items-center gap-1 text-emerald-400 font-medium">
            <Wallet className="w-3.5 h-3.5" />
            <span>Bakiye: {user.walletBalance} ₺</span>
          </div>
        ) : !isMe ? (
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={onToggleTransfer} className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-semibold flex items-center gap-1 transition">
              <Send className="w-3 h-3" />
              <span>₺ Bakiye Gönder</span>
            </button>
            <button type="button" onClick={onOpenReport} className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-semibold flex items-center gap-1 transition">
              <Flag className="w-3 h-3" />
              <span>{t(language, 'reportUserBtn')}</span>
            </button>
          </div>
        ) : null}
      </div>

      {!isMe && transferOpen && (
        <div className="p-2.5 rounded-xl bg-emerald-500/[0.08] border border-emerald-500/25 space-y-2 animate-fade-in">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-emerald-300 font-semibold">{user.username} kullanıcısına bakiye gönder</span>
            <span className="text-white/50">Bakiyeniz: {currentUserWallet ?? 0} ₺</span>
          </div>
          <div className="flex items-center gap-1.5">
            <input type="number" min={1} max={100000} value={transferAmount} onChange={(e) => setTransferAmount(e.target.value)} className="w-24 px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-white outline-none focus:border-emerald-400" />
            {[25, 50, 100].map((preset) => (
              <button key={preset} type="button" onClick={() => setTransferAmount(String(preset))} className="px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] text-white/75 font-semibold">
                {preset} ₺
              </button>
            ))}
            <button type="button" disabled={transferBusy} onClick={onSubmitTransfer} className="ml-auto px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white text-[11px] font-bold transition">
              {transferBusy ? '...' : 'Gönder'}
            </button>
          </div>
          {transferFeedback && (
            <div className={`text-[11px] font-medium ${transferFeedback.ok ? 'text-emerald-300' : 'text-rose-300'}`}>{transferFeedback.text}</div>
          )}
        </div>
      )}
    </div>
  </>
);
