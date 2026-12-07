import React from 'react';
import {
  Camera,
  Check,
  Clock,
  Edit3,
  Image as ImageIcon,
  LogOut,
  MessageCircle,
  Phone,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { t, type AppLanguage } from '../../utils/i18n';
import { appConfirm, appToast } from '../../utils/appDialogs';
import { AvatarView } from '../AvatarView';
import type { User } from '../../types';

export const BANNER_PRESETS = [
  { id: 'indigo', name: 'Gece Mavisi', class: 'from-indigo-600 via-purple-600 to-pink-600' },
  { id: 'emerald', name: 'Zümrüt Yeşili', class: 'from-emerald-600 via-teal-600 to-cyan-600' },
  { id: 'sunset', name: 'Gün Batımı', class: 'from-amber-500 via-orange-600 to-red-600' },
  { id: 'ocean', name: 'Okyanus Dalgası', class: 'from-blue-600 via-cyan-500 to-teal-400' },
  { id: 'cyber', name: 'Siberpunk Neon', class: 'from-fuchsia-600 via-purple-600 to-pink-500' },
  { id: 'gold', name: 'Altın VIP', class: 'from-yellow-500 via-amber-600 to-yellow-700' },
  { id: 'midnight', name: 'Siyah Titanyum', class: 'from-neutral-800 via-neutral-900 to-black' },
];

function getStatusColor(status: string) {
  switch (status) {
    case 'online':
      return 'bg-emerald-400';
    case 'idle':
      return 'bg-amber-400';
    case 'dnd':
      return 'bg-red-400';
    default:
      return 'bg-white/30';
  }
}

export const UserProfileBannerBar: React.FC<{
  isMe: boolean;
  isEditing: boolean;
  language: AppLanguage;
  activeBanner: string;
  activeBannerImage: string;
  bannerPosClass: string;
  editBannerImage: string;
  profileSavedFeedback: boolean;
  bannerFileRef: React.RefObject<HTMLInputElement | null>;
  onClose: () => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveProfile: () => void;
  onRemoveBannerImage: () => void;
}> = ({
  isMe,
  isEditing,
  language,
  activeBanner,
  activeBannerImage,
  bannerPosClass,
  editBannerImage,
  profileSavedFeedback,
  bannerFileRef,
  onClose,
  onStartEdit,
  onCancelEdit,
  onSaveProfile,
  onRemoveBannerImage,
}) => (
  <div className={`h-36 w-full bg-gradient-to-r ${activeBanner} relative transition-all duration-300 overflow-hidden`}>
    {activeBannerImage && (
      <img
        src={activeBannerImage}
        alt="Profil Banner"
        className={`absolute inset-0 w-full h-full object-cover ${bannerPosClass} transition-all duration-300`}
        draggable={false}
      />
    )}
    <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/20 pointer-events-none" />

    <button
      onClick={onClose}
      className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white/80 hover:text-white flex items-center justify-center backdrop-blur-md transition"
      title="Kapat"
    >
      <X className="w-4 h-4" />
    </button>

    {profileSavedFeedback && !isEditing && (
      <div className="absolute top-3 left-3 z-10 px-3 py-1 rounded-full bg-emerald-500/80 text-white text-xs font-bold flex items-center gap-1 backdrop-blur-md shadow-lg">
        <Check className="w-3.5 h-3.5" />
        <span>Profil Güncellendi</span>
      </div>
    )}

    {isMe && !isEditing && (
      <button
        onClick={onStartEdit}
        className="absolute top-3 left-3 z-10 px-3 py-1 rounded-full bg-black/40 hover:bg-black/60 text-white/90 hover:text-white text-xs font-semibold flex items-center gap-1.5 backdrop-blur-md transition border border-white/15"
      >
        <Edit3 className="w-3.5 h-3.5" />
        <span>{t(language, 'editProfile')}</span>
      </button>
    )}

    {isEditing && (
      <>
        <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => bannerFileRef.current?.click()}
            className="px-2.5 py-1 rounded-full bg-black/55 hover:bg-black/75 text-white text-[11px] font-semibold flex items-center gap-1.5 backdrop-blur-md border border-white/15 transition"
          >
            <ImageIcon className="w-3.5 h-3.5 text-blue-400" />
            <span>Banner Yükle (GIF/Resim)</span>
          </button>
          {editBannerImage && (
            <button
              type="button"
              onClick={onRemoveBannerImage}
              className="p-1.5 rounded-full bg-rose-500/70 hover:bg-rose-500 text-white backdrop-blur-md transition"
              title="Banner Resmini Kaldır"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="absolute bottom-2 right-3 z-10 flex items-center gap-2">
          <button onClick={onCancelEdit} className="px-2.5 py-1 rounded-full bg-black/45 hover:bg-black/65 text-white text-xs font-medium backdrop-blur-md transition border border-white/10">
            İptal
          </button>
          <button onClick={onSaveProfile} className="px-3 py-1 rounded-full bg-blue-500 hover:bg-blue-600 text-white text-xs font-bold flex items-center gap-1 shadow-lg transition">
            <Check className="w-3.5 h-3.5" />
            <span>Kaydet</span>
          </button>
        </div>
      </>
    )}
  </div>
);

export const UserProfileAvatarActionBar: React.FC<{
  user: User;
  isMe: boolean;
  isEditing: boolean;
  activeAvatar: string;
  activeFrameRingClass: string;
  activeStatus: string;
  showStatusMenu: boolean;
  setShowStatusMenu: React.Dispatch<React.SetStateAction<boolean>>;
  avatarFileRef: React.RefObject<HTMLInputElement | null>;
  isFriend: boolean;
  hasIncomingReq: boolean;
  hasOutgoingRequest: boolean;
  onQuickStatusChange: (s: 'online' | 'idle' | 'dnd' | 'offline') => void;
  onLogout: () => void;
  onRemoveFriend: () => void;
  onAcceptFriend: () => void;
  onSendFriendRequest: () => Promise<{ message?: string; error?: string }>;
  onOpenDM: () => void;
  onStartCall: () => void;
}> = ({
  user,
  isMe,
  isEditing,
  activeAvatar,
  activeFrameRingClass,
  activeStatus,
  showStatusMenu,
  setShowStatusMenu,
  avatarFileRef,
  isFriend,
  hasIncomingReq,
  hasOutgoingRequest,
  onQuickStatusChange,
  onLogout,
  onRemoveFriend,
  onAcceptFriend,
  onSendFriendRequest,
  onOpenDM,
  onStartCall,
}) => (
  <div className="flex justify-between items-end -mt-12 mb-4">
    <div className="relative group/avatar">
      <div
        onClick={() => isEditing && avatarFileRef.current?.click()}
        className={`w-24 h-24 rounded-3xl bg-neutral-800 border-4 flex items-center justify-center text-4xl shadow-xl transition-all overflow-hidden relative ${activeFrameRingClass} ${
          user.isSpeaking ? 'ios-halo' : ''
        } ${isEditing ? 'cursor-pointer ring-2 ring-blue-400/50 hover:ring-blue-400' : ''}`}
      >
        <AvatarView avatar={activeAvatar} alt={user.username} imgClassName="w-full h-full object-cover" />
        {isEditing && (
          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/avatar:opacity-100 flex flex-col items-center justify-center gap-1 transition">
            <Camera className="w-5 h-5 text-white" />
            <span className="text-[9px] font-bold text-white uppercase">Değiştir</span>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => isMe && !isEditing && setShowStatusMenu((v) => !v)}
        className={`absolute bottom-1 right-1 w-5 h-5 rounded-full border-2 border-neutral-900 shadow-md transition-transform ${getStatusColor(activeStatus)} ${
          isMe && !isEditing ? 'cursor-pointer hover:scale-110' : 'cursor-default'
        }`}
        title={isMe && !isEditing ? 'Çevrimiçi durumunu hızlı değiştir' : undefined}
      />
      {isMe && !isEditing && showStatusMenu && (
        <div className="absolute left-0 top-full mt-2 z-30 w-44 rounded-2xl bg-slate-900/95 border border-white/15 shadow-2xl p-1.5 backdrop-blur-xl animate-fade-in">
          {[
            { id: 'online' as const, label: 'Çevrimiçi', dot: 'bg-emerald-400' },
            { id: 'idle' as const, label: 'Boşta', dot: 'bg-amber-400' },
            { id: 'dnd' as const, label: 'Rahatsız Etmeyin', dot: 'bg-red-400' },
            { id: 'offline' as const, label: 'Görünmez', dot: 'bg-slate-500' },
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onQuickStatusChange(st.id)}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs transition ${
                activeStatus === st.id ? 'bg-white/15 text-white font-semibold' : 'text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full ${st.dot}`} />
              <span>{st.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>

    {isMe ? (
      <div className="flex items-center gap-2 pb-1">
        <button
          type="button"
          onClick={onLogout}
          className="px-3.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-500 border border-red-500/30 text-red-400 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition shadow"
          title="Hesaptan Çıkış Yap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Çıkış Yap</span>
        </button>
      </div>
    ) : (
      <div className="flex items-center gap-2 pb-1">
        {isFriend ? (
          <button
            onClick={async () => {
              if (await appConfirm({ title: 'Arkadaşlıktan Çıkar', message: `${user.username} adlı kullanıcıyı arkadaş listenizden çıkarmak istediğinize emin misiniz?`, danger: true, confirmLabel: 'Çıkar' })) {
                onRemoveFriend();
              }
            }}
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-red-500/20 border border-white/15 hover:border-red-500/30 text-white/80 hover:text-red-300 text-xs font-semibold flex items-center gap-1.5 transition shadow"
            title="Arkadaşlıktan Çıkar"
          >
            <UserCheck className="w-4 h-4 text-emerald-400" />
            <span>Arkadaş</span>
          </button>
        ) : hasIncomingReq ? (
          <button
            onClick={onAcceptFriend}
            className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 transition shadow shadow-emerald-500/30"
            title="Arkadaşlık İsteğini Kabul Et"
          >
            <UserPlus className="w-4 h-4" />
            <span>Kabul Et</span>
          </button>
        ) : hasOutgoingRequest ? (
          <button disabled className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white/40 text-xs font-semibold flex items-center gap-1.5 cursor-not-allowed">
            <Clock className="w-4 h-4" />
            <span>İstek Bekliyor</span>
          </button>
        ) : (
          <button
            onClick={async () => {
              const res = await onSendFriendRequest();
              appToast(res.message || res.error || 'İşlem tamamlandı.', res.error ? 'error' : 'success');
            }}
            className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500 border border-emerald-400/30 hover:border-emerald-400 text-emerald-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition shadow"
            title="Arkadaş Ekle"
          >
            <UserPlus className="w-4 h-4" />
            <span>Arkadaş Ekle</span>
          </button>
        )}

        <button onClick={onOpenDM} className="px-3 py-2 rounded-xl bg-blue-500/20 hover:bg-blue-500 border border-blue-400/30 hover:border-blue-400 text-blue-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition shadow" title="Özel Mesaj Başlat">
          <MessageCircle className="w-4 h-4" />
          <span>Mesaj</span>
        </button>

        <button onClick={onStartCall} className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500 border border-emerald-400/30 hover:border-emerald-400 text-emerald-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition shadow" title="Sesli Arama Başlat">
          <Phone className="w-4 h-4" />
          <span>Ara</span>
        </button>
      </div>
    )}
  </div>
);
