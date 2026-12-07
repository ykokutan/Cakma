import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardPaste, Loader2, ShieldAlert, Ticket, UserPlus, Users } from 'lucide-react';
import { isImageAvatar } from '../AvatarView';
import { extractInviteCodeFromInput } from '../../utils/exploreHelpers';
import { appToast } from '../../utils/appDialogs';
import { WorkspaceCard, WorkspaceSectionHeader } from '../ui/WorkspaceShell';

export interface InvitePreviewSummary {
  id: string;
  name: string;
  icon: string;
  bannerGradient?: string;
  bannerImage?: string;
  description?: string;
  memberCount: number;
}

interface HubInviteTabProps {
  initialInviteCode?: string;
  onPreviewInvite: (code: string) => Promise<{
    success: boolean;
    server?: InvitePreviewSummary;
    error?: string;
  }>;
  onJoinByInvite: (code: string) => Promise<{ success: boolean; error?: string }>;
  onJoinedClose: () => void;
}

export const HubInviteTab: React.FC<HubInviteTabProps> = ({
  initialInviteCode,
  onPreviewInvite,
  onJoinByInvite,
  onJoinedClose,
}) => {
  const [inviteInput, setInviteInput] = useState(initialInviteCode || '');
  const [preview, setPreview] = useState<InvitePreviewSummary | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialInviteCode) {
      setInviteInput(initialInviteCode);
    }
  }, [initialInviteCode]);

  const normalizedCode = extractInviteCodeFromInput(inviteInput);

  useEffect(() => {
    if (normalizedCode.length < 4) {
      setPreview(null);
      setPreviewLoading(false);
      return;
    }
    const timer = window.setTimeout(async () => {
      setPreviewLoading(true);
      const res = await onPreviewInvite(normalizedCode);
      setPreviewLoading(false);
      if (res.success && res.server) {
        setPreview(res.server);
        setError(null);
      } else {
        setPreview(null);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [normalizedCode, onPreviewInvite]);

  const handlePasteFromClipboard = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        appToast('Tarayıcı pano okuma izni vermiyor; kodu kutuya yapıştırabilirsiniz.', 'error');
        return;
      }
      const clipText = (await navigator.clipboard.readText()).trim();
      if (!clipText) {
        appToast('Pano boş.', 'info');
        return;
      }
      setInviteInput(clipText);
    } catch {
      appToast('Pano okunamadı; Ctrl+V ile yapıştırabilirsiniz.', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalizedCode) return;
    setError(null);
    setJoining(true);
    const res = await onJoinByInvite(normalizedCode);
    setJoining(false);
    if (res.success) {
      onJoinedClose();
    } else {
      setError(res.error || 'Davet koduna katılınamadı.');
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <WorkspaceSectionHeader
        title="Davet Kodu veya Bağlantısı ile Katıl"
        description="Kısa davet kodu, web davet bağlantısı veya cakma://invite/... derin bağlantısını yapıştırarak anında önizle ve katıl."
      />

      <WorkspaceCard title="Davet Doğrulama" tone="accent">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="hub-invite-code-input"
              className="block text-[11px] font-semibold text-white/55 uppercase"
            >
              Davet Kodu veya URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Ticket className="w-4 h-4 text-indigo-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="hub-invite-code-input"
                  type="text"
                  required
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value)}
                  placeholder="Örn: A1B2C3D4, https://...?invite=A1B2C3D4, cakma://invite/A1B2C3D4"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-black/35 border border-white/15 text-xs text-white placeholder:text-white/35 font-mono outline-none focus:border-indigo-400"
                />
              </div>
              <button
                type="button"
                onClick={handlePasteFromClipboard}
                className="px-3.5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition shrink-0"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-indigo-300" />
                <span>Panodan Yapıştır</span>
              </button>
            </div>
            {normalizedCode && (
              <div className="text-[11px] text-white/50">
                Çözümlenen kod: <span className="font-mono text-indigo-300 font-bold">{normalizedCode}</span>
              </div>
            )}
          </div>

          {previewLoading && (
            <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white/60 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
              <span>Sunucu daveti doğrulanıyor...</span>
            </div>
          )}

          {preview && !previewLoading && (
            <div className="rounded-2xl overflow-hidden border border-indigo-400/35 bg-black/40 shadow-xl">
              <div className="relative h-24 w-full overflow-hidden">
                {preview.bannerImage ? (
                  <img
                    src={preview.bannerImage}
                    alt={preview.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className={`w-full h-full bg-gradient-to-br ${
                      preview.bannerGradient || 'from-blue-600/50 via-indigo-600/40 to-purple-600/50'
                    }`}
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-[10px] font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  Geçerli Davet
                </span>
              </div>
              <div className="p-4 -mt-7 relative flex items-end gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#161a2a] border-2 border-white/20 overflow-hidden flex items-center justify-center shrink-0 shadow-lg">
                  {isImageAvatar(preview.icon) ? (
                    <img src={preview.icon} alt={preview.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-2xl">{preview.icon || '💬'}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-white truncate">{preview.name}</div>
                  <div className="text-[11px] text-white/60 flex items-center gap-1">
                    <Users className="w-3 h-3 text-emerald-400" />
                    <span>{preview.memberCount} üye</span>
                  </div>
                </div>
              </div>
              {preview.description && (
                <p className="px-4 pb-3.5 text-xs text-white/65 line-clamp-2">{preview.description}</p>
              )}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!normalizedCode || joining}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-500 hover:brightness-110 disabled:opacity-40 text-white text-xs font-extrabold shadow-lg shadow-indigo-500/25 flex items-center gap-1.5 transition"
            >
              <UserPlus className="w-4 h-4" />
              <span>{joining ? 'Katılıyor...' : 'Sunucuya Katıl'}</span>
            </button>
          </div>
        </form>
      </WorkspaceCard>
    </div>
  );
};
