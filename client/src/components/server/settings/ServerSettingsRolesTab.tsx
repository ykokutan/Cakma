import React from 'react';
import { Check, GripVertical, Plus, Trash2 } from 'lucide-react';
import type { Server, ServerPermission, ServerRole } from '../../../types';

const AVAILABLE_COLORS = ['#f59e0b', '#ef4444', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#94a3b8'];

const PERMISSION_DEFINITIONS: { key: ServerPermission; title: string; desc: string; category: string }[] = [
  { key: 'manage_server', title: 'Sunucuyu Yönet', desc: 'Sunucu adını, simgesini ve temel ayarlarını düzenleme yetkisi.', category: 'Yönetim' },
  { key: 'manage_roles', title: 'Rolleri Yönet', desc: 'Yeni roller oluşturma, yetkileri düzenleme ve üyelere rol verme yetkisi.', category: 'Yönetim' },
  { key: 'manage_channels', title: 'Kanalları Yönet', desc: 'Metin ve ses kanalları açma, düzenleme veya silme yetkisi.', category: 'Yönetim' },
  { key: 'kick_members', title: 'Üyeleri At (Kick)', desc: 'İhlal yapan kullanıcıları sunucudan uzaklaştırma yetkisi.', category: 'Moderasyon' },
  { key: 'mute_members', title: 'Kullanıcıları Sustur', desc: 'Ses odalarındaki diğer kullanıcıları susturma yetkisi (Server Mute).', category: 'Moderasyon' },
  { key: 'send_messages', title: 'Mesaj Gönder', desc: 'Metin kanallarında sohbet mesajı yazabilme izni.', category: 'Metin & Medya' },
  { key: 'attach_files', title: 'Dosya & Resim Yükle', desc: 'Sohbette fotoğraf, ses ve belge paylaşabilme izni.', category: 'Metin & Medya' },
  { key: 'connect_voice', title: 'Ses Odalarına Bağlan', desc: 'Sesli sohbet odalarına katılabilme izni.', category: 'Ses (WebRTC)' },
  { key: 'speak_voice', title: 'Sesli Konuşma', desc: 'Ses odalarında mikrofon açarak konuşabilme izni.', category: 'Ses (WebRTC)' },
  { key: 'priority_speaker', title: 'Öncelikli Konuşmacı', desc: 'Konuşurken kanaldaki diğer kişilerin sesini otomatik kısar (TeamSpeak Özelliği).', category: 'Ses (WebRTC)' },
];

export const ServerSettingsRolesTab: React.FC<{
  server: Server;
  canManageRoles: boolean;
  selectedRole: ServerRole | undefined;
  selectedRoleId: string;
  roleName: string;
  setRoleName: (v: string) => void;
  roleColor: string;
  setRoleColor: (v: string) => void;
  roleIcon: string;
  setRoleIcon: (v: string) => void;
  rolePerms: ServerPermission[];
  draggingRoleId: string | null;
  setDraggingRoleId: (id: string | null) => void;
  dragOverRoleId: string | null;
  setDragOverRoleId: (id: string | null) => void;
  onSelectRole: (r: ServerRole) => void;
  onCreateNewRole: () => void;
  onSaveRole: () => void;
  onDeleteRole: (id: string) => void;
  onTogglePermission: (perm: ServerPermission) => void;
  onRoleReorderDrop: (targetId: string) => void;
}> = ({
  server,
  canManageRoles,
  selectedRole,
  selectedRoleId,
  roleName,
  setRoleName,
  roleColor,
  setRoleColor,
  roleIcon,
  setRoleIcon,
  rolePerms,
  draggingRoleId,
  setDraggingRoleId,
  dragOverRoleId,
  setDragOverRoleId,
  onSelectRole,
  onCreateNewRole,
  onSaveRole,
  onDeleteRole,
  onTogglePermission,
  onRoleReorderDrop,
}) => (
  <div className="h-full flex gap-6">
    <div className="w-56 shrink-0 flex flex-col justify-between border-r border-white/10 pr-4">
      <div className="space-y-1 overflow-y-auto max-h-[460px]">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[11px] font-semibold text-white/40 uppercase">Roller</span>
          {canManageRoles && (
            <button type="button" onClick={onCreateNewRole} className="p-1 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 text-xs transition" title="Yeni Rol Ekle">
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {[...(server.roles || [])]
          .sort((a, b) => a.position - b.position)
          .map((r) => {
            const canDragRole = canManageRoles && !r.isDefault && r.id !== 'role-owner';
            const isDragOver = dragOverRoleId === r.id && draggingRoleId !== r.id;
            return (
              <button
                key={r.id}
                type="button"
                draggable={canDragRole}
                onDragStart={() => { if (canDragRole) setDraggingRoleId(r.id); }}
                onDragOver={(e) => { if (canDragRole && draggingRoleId && draggingRoleId !== r.id) { e.preventDefault(); setDragOverRoleId(r.id); } }}
                onDragLeave={() => { if (dragOverRoleId === r.id) setDragOverRoleId(null); }}
                onDrop={(e) => { if (canDragRole) { e.preventDefault(); onRoleReorderDrop(r.id); } }}
                onDragEnd={() => { setDraggingRoleId(null); setDragOverRoleId(null); }}
                onClick={() => onSelectRole(r)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition ${
                  isDragOver ? 'border-t-2 border-blue-400 bg-blue-500/15 text-white' : selectedRoleId === r.id ? 'bg-white/10 text-white font-bold border border-white/20' : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  {canDragRole && <GripVertical className="w-3 h-3 text-white/30 shrink-0 cursor-grab" />}
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
                  {r.icon && <span className="text-xs shrink-0">{r.icon}</span>}
                  <span className="truncate">{r.name}</span>
                </div>
                {r.isDefault && <span className="text-[9px] px-1 py-0.5 rounded bg-white/10 text-white/40 uppercase">Herkes</span>}
              </button>
            );
          })}
      </div>
    </div>

    {selectedRole ? (
      <div className="flex-1 space-y-5 overflow-y-auto pr-2">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="font-bold text-base flex items-center gap-2">
              <span className="w-3 h-3 rounded-full" style={{ backgroundColor: selectedRole.color }} />
              {selectedRole.name} Rolünü Düzenle
            </h3>
            <span className="text-[11px] text-white/40">Rol adı, rengi ve sunucu izinlerini yapılandırın.</span>
          </div>

          {canManageRoles && !selectedRole.isDefault && selectedRole.id !== 'role-owner' && (
            <button type="button" onClick={() => onDeleteRole(selectedRole.id)} className="px-3 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400 text-xs font-semibold transition flex items-center gap-1">
              <Trash2 className="w-3.5 h-3.5" />
              <span>Rolü Sil</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-semibold text-white/40 uppercase mb-1.5">Rol Adı</label>
            <input type="text" disabled={selectedRole.isDefault} value={roleName} onChange={(e) => setRoleName(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white outline-none focus:border-blue-500 disabled:opacity-50" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/40 uppercase mb-1.5">Rol Rengi</label>
            <div className="flex items-center gap-1.5">
              {AVAILABLE_COLORS.map((c) => (
                <button key={c} type="button" onClick={() => setRoleColor(c)} style={{ backgroundColor: c }} className={`w-6 h-6 rounded-full transition hover:scale-110 flex items-center justify-center ${roleColor === c ? 'ring-2 ring-white scale-110' : ''}`}>
                  {roleColor === c && <Check className="w-3 h-3 text-white" />}
                </button>
              ))}
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold text-white/40 uppercase mb-1.5">Rol İkonu (Emoji)</label>
            <div className="flex flex-wrap items-center gap-2">
              <input type="text" maxLength={8} value={roleIcon} onChange={(e) => setRoleIcon(e.target.value)} placeholder="Örn: 👑" className="w-24 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-white outline-none focus:border-blue-500" />
              {['👑', '🛡️', '⭐', '🔥', '🎮', '💎', '🤖', '🎵'].map((em) => (
                <button key={em} type="button" onClick={() => setRoleIcon(em)} className={`px-2 py-1 rounded-lg text-xs border transition ${roleIcon === em ? 'bg-blue-500/25 border-blue-400 text-white' : 'bg-white/5 border-white/10 hover:bg-white/15'}`}>
                  {em}
                </button>
              ))}
              {roleIcon && (
                <button type="button" onClick={() => setRoleIcon('')} className="px-2 py-1 rounded-lg bg-white/5 hover:bg-rose-500/20 text-[10px] text-white/60 hover:text-rose-300 border border-white/10 transition">
                  Temizle
                </button>
              )}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-white/40 uppercase mb-3">
            Rol İzinleri ({rolePerms.length} / {PERMISSION_DEFINITIONS.length})
          </label>
          <div className="space-y-2">
            {PERMISSION_DEFINITIONS.map((p) => {
              const isGranted = rolePerms.includes(p.key);
              return (
                <div
                  key={p.key}
                  onClick={() => canManageRoles && onTogglePermission(p.key)}
                  className={`p-3 rounded-2xl border transition flex items-center justify-between cursor-pointer ${isGranted ? 'bg-blue-500/10 border-blue-500/30' : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.04]'}`}
                >
                  <div>
                    <div className="text-xs font-semibold text-white flex items-center gap-2">
                      <span>{p.title}</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-white/10 text-white/50">{p.category}</span>
                    </div>
                    <p className="text-[11px] text-white/40 mt-0.5">{p.desc}</p>
                  </div>
                  <button type="button" className={`w-10 h-6 rounded-full transition-colors p-1 flex items-center ${isGranted ? 'bg-blue-500 justify-end' : 'bg-white/20 justify-start'}`}>
                    <div className="w-4 h-4 rounded-full bg-white shadow-md" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {canManageRoles && (
          <div className="pt-2">
            <button type="button" onClick={onSaveRole} className="px-6 py-2.5 rounded-2xl bg-blue-500 hover:bg-blue-600 text-white font-bold text-xs shadow-lg shadow-blue-500/30 transition">
              Rolü Kaydet
            </button>
          </div>
        )}
      </div>
    ) : (
      <div className="flex-1 flex items-center justify-center text-white/40 text-xs">Soldan düzenlemek istediğiniz bir rolü seçin.</div>
    )}
  </div>
);
