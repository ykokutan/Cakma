import React from 'react';
import { AlertTriangle, Crown, Download, Trash2, Upload } from 'lucide-react';
import type { Server, User } from '../../../types';
import { appConfirm } from '../../../utils/appDialogs';
import { isSameUser } from '../../../utils/serverIdentity';
import { AvatarView } from '../../AvatarView';

export const ServerSettingsMembersTab: React.FC<{
  server: Server;
  currentUser: User | null;
  memberSearch: string;
  setMemberSearch: (v: string) => void;
  canManageRoles: boolean;
  canKick: boolean;
  onToggleMemberRole: (serverId: string, userId: string, roleId: string) => void;
  onKickMember: (serverId: string, userId: string) => void;
}> = ({ server, currentUser, memberSearch, setMemberSearch, canManageRoles, canKick, onToggleMemberRole, onKickMember }) => {
  const filteredMembers = (server.members || []).filter((m) => m.username.toLowerCase().includes(memberSearch.toLowerCase()));
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight mb-1">Sunucu Üyeleri</h2>
          <p className="text-xs text-white/50">Sunucuya katılmış kullanıcıları görüntüleyin ve rolleri yönetin.</p>
        </div>
        <input type="text" placeholder="Üye ara..." value={memberSearch} onChange={(e) => setMemberSearch(e.target.value)} className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white outline-none focus:border-blue-500 w-48" />
      </div>

      <div className="space-y-2 max-h-[480px] overflow-y-auto pr-2">
        {filteredMembers.map((m) => {
          const memberRoleObjects = (server.roles || []).filter((r) => m.roleIds?.includes(r.id) && !r.isDefault);
          return (
            <div key={m.userId} className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between hover:bg-white/[0.05] transition">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center text-lg shadow overflow-hidden">
                  <AvatarView avatar={m.avatar} alt={m.username} fallback="👤" className="w-full h-full object-cover" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-white">{m.username}</span>
                    {m.isOwner && (
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold flex items-center gap-1 border border-amber-500/30">
                        <Crown className="w-3 h-3" /> Sahip
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {memberRoleObjects.length > 0 ? (
                      memberRoleObjects.map((r) => (
                        <span key={r.id} style={{ borderColor: `${r.color}55`, color: r.color, backgroundColor: `${r.color}15` }} className="text-[10px] px-2 py-0.5 rounded-full border font-semibold flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: r.color }} />
                          {r.name}
                        </span>
                      ))
                    ) : (
                      <span className="text-[10px] text-white/30">@everyone</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {canManageRoles && !m.isOwner && (
                  <div className="flex items-center gap-1">
                    {server.roles?.filter((r) => !r.isDefault && r.id !== 'role-owner').map((r) => {
                      const hasThisRole = m.roleIds?.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => onToggleMemberRole(server.id, m.userId, r.id)}
                          style={{
                            borderColor: hasThisRole ? r.color : 'rgba(255,255,255,0.1)',
                            backgroundColor: hasThisRole ? `${r.color}30` : 'rgba(255,255,255,0.05)',
                            color: hasThisRole ? r.color : 'rgba(255,255,255,0.6)',
                          }}
                          className="px-2 py-1 rounded-xl text-[10px] font-semibold border transition hover:scale-105"
                          title={`${r.name} rolünü ${hasThisRole ? 'kaldır' : 'ata'}`}
                        >
                          {hasThisRole ? '✓ ' : '+ '}
                          {r.name}
                        </button>
                      );
                    })}
                  </div>
                )}

                {canKick && !m.isOwner && !isSameUser({ id: m.userId, username: m.username }, currentUser) && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (await appConfirm({ title: 'Üyeyi Sunucudan At', message: `${m.username} adlı üyeyi sunucudan atmak istediğinize emin misiniz?`, danger: true, confirmLabel: 'At (Kick)' })) {
                        onKickMember(server.id, m.userId);
                      }
                    }}
                    className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 transition"
                    title="Sunucudan At (Kick)"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const ServerSettingsWelcomeTab: React.FC<{
  server: Server;
  canManageServer: boolean;
  welcomeEnabled: boolean;
  setWelcomeEnabled: (v: boolean) => void;
  welcomeChannelId: string;
  setWelcomeChannelId: (v: string) => void;
  welcomeMessage: string;
  setWelcomeMessage: (v: string) => void;
  autoRoleId: string;
  setAutoRoleId: (v: string) => void;
  onSaveSettings: (e?: React.FormEvent) => void;
}> = ({ server, canManageServer, welcomeEnabled, setWelcomeEnabled, welcomeChannelId, setWelcomeChannelId, welcomeMessage, setWelcomeMessage, autoRoleId, setAutoRoleId, onSaveSettings }) => (
  <form onSubmit={onSaveSettings} className="space-y-6 max-w-2xl">
    <div>
      <h2 className="text-xl font-bold tracking-tight mb-1">Karşılama Botu &amp; Otomatik Rol (Auto-Role)</h2>
      <p className="text-xs text-white/50">Sunucuya yeni katılan kullanıcıları otomatik karşılayın ve başlangıç rollerini tanımlayın.</p>
    </div>

    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
      <div>
        <h4 className="text-xs font-bold text-white">Karşılama Mesajları</h4>
        <p className="text-[11px] text-white/50">Yeni üyeler sunucuya katıldığında seçilen kanala otomatik karşılama kartı gönderir.</p>
      </div>
      <button type="button" onClick={() => setWelcomeEnabled(!welcomeEnabled)} className={`w-12 h-6 rounded-full transition-colors relative p-0.5 ${welcomeEnabled ? 'bg-amber-500' : 'bg-white/10'}`}>
        <div className={`w-5 h-5 rounded-full bg-white transition-transform ${welcomeEnabled ? 'translate-x-6' : 'translate-x-0'}`} />
      </button>
    </div>

    {welcomeEnabled && (
      <>
        <div>
          <label className="block text-[11px] font-semibold text-white/40 uppercase mb-2">Karşılama Kanalı</label>
          <select value={welcomeChannelId} onChange={(e) => setWelcomeChannelId(e.target.value)} className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 focus:border-amber-500 outline-none text-xs text-white">
            {server.channels.filter((c) => c.type === 'text').map((c) => <option key={c.id} value={c.id} className="bg-neutral-900">#{c.name}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-white/40 uppercase mb-2">Karşılama Mesajı Şablonu</label>
          <textarea rows={3} value={welcomeMessage} onChange={(e) => setWelcomeMessage(e.target.value)} placeholder="🎉 **{user}** sunucumuza katıldı! Hoş geldin! 🚀" className="w-full p-3 rounded-xl bg-white/5 border border-white/10 focus:border-amber-500 outline-none text-xs text-white resize-none" />
          <p className="text-[10px] text-white/40 mt-1">
            Kullanılabilir etiketler: <code className="text-amber-300 font-mono">{'{user}'}</code> (üye adı), <code className="text-amber-300 font-mono">{'{server}'}</code> (sunucu adı)
          </p>
        </div>
      </>
    )}

    <div className="pt-4 border-t border-white/10 space-y-3">
      <div>
        <h4 className="text-xs font-bold text-white">Otomatik Başlangıç Rolü (Auto-Role)</h4>
        <p className="text-[11px] text-white/50">Sunucuya katılan yeni kullanıcılara verilecek başlangıç rolü.</p>
      </div>
      <select value={autoRoleId} onChange={(e) => setAutoRoleId(e.target.value)} className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 focus:border-amber-500 outline-none text-xs text-white">
        <option value="" className="bg-neutral-900">Otomatik rol yok (Yalnızca @everyone)</option>
        {(server.roles || []).filter((r) => !r.isDefault && r.id !== 'role-owner').map((r) => <option key={r.id} value={r.id} className="bg-neutral-900">{r.name}</option>)}
      </select>
    </div>

    {canManageServer && (
      <button type="submit" className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-bold text-xs transition shadow-lg shadow-amber-500/20">
        Bot ve Karşılama Ayarlarını Kaydet
      </button>
    )}
  </form>
);

export const ServerSettingsBackupTab: React.FC<{
  server: Server;
  canManageServer: boolean;
  onExportBackup: () => void;
  onImportBackup: (e: React.ChangeEvent<HTMLInputElement>) => void;
}> = ({ server, canManageServer, onExportBackup, onImportBackup }) => (
  <div className="space-y-6 max-w-lg">
    <div>
      <h2 className="text-xl font-bold tracking-tight text-white mb-1">Sunucu Yedekleme &amp; Şablon</h2>
      <p className="text-xs text-white/50">Sunucunuzun tüm kanal yapısını, rollerini, yetkilerini ve ses kalitesi ayarlarını JSON formatında dışa aktarın veya hazır bir şablon yükleyin.</p>
    </div>

    <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center text-xl"><Download className="w-5 h-5" /></div>
        <div>
          <h4 className="font-bold text-sm text-white">Şablonu Dışa Aktar (JSON)</h4>
          <p className="text-[11px] text-white/50">Mevcut kanallar ({server.channels?.length || 0}), roller ({server.roles?.length || 0}) ve sunucu ayarlarını dosya olarak kaydeder.</p>
        </div>
      </div>
      <button type="button" onClick={onExportBackup} className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2">
        <Download className="w-4 h-4" />
        <span>Sunucu Yedeğini İndir (.json)</span>
      </button>
    </div>

    {canManageServer && (
      <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xl"><Upload className="w-5 h-5" /></div>
          <div>
            <h4 className="font-bold text-sm text-white">Yedekten / Şablondan Geri Yükle</h4>
            <p className="text-[11px] text-white/50">Önceden indirilmiş bir .json sunucu şablonunu yükleyerek kanal ve rol düzenini otomatik uygulayın.</p>
          </div>
        </div>
        <label className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2 cursor-pointer">
          <Upload className="w-4 h-4" />
          <span>Şablon / Yedek Dosyası Seç (.json)</span>
          <input type="file" accept=".json,application/json" className="hidden" onChange={onImportBackup} />
        </label>
      </div>
    )}
  </div>
);

export const ServerSettingsDangerTab: React.FC<{ onDeleteServer: () => void }> = ({ onDeleteServer }) => (
  <div className="space-y-6 max-w-lg">
    <div>
      <h2 className="text-xl font-bold tracking-tight text-red-400 mb-1">Tehlikeli Bölge</h2>
      <p className="text-xs text-white/50">Sunucuyu tamamen silme ve geri dönüşü olmayan işlemler.</p>
    </div>
    <div className="p-5 rounded-2xl bg-red-500/10 border border-red-500/30 space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-red-500/20 text-red-400 flex items-center justify-center text-xl"><AlertTriangle className="w-5 h-5" /></div>
        <div>
          <h4 className="font-bold text-sm text-red-300">Bu Sunucuyu Sil</h4>
          <p className="text-[11px] text-white/50">Sunucu silindiğinde tüm kanallar, sohbet geçmişi ve roller kalıcı olarak yok edilir.</p>
        </div>
      </div>
      <button type="button" onClick={onDeleteServer} className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition shadow-lg shadow-red-600/30 flex items-center justify-center gap-2">
        <Trash2 className="w-4 h-4" />
        <span>Sunucuyu Kalıcı Olarak Sil</span>
      </button>
    </div>
  </div>
);
