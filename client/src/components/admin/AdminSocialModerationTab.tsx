import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { authFetch, getStoredServerHost, resolveBackendBaseUrl } from '../../utils/authFetch';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../utils/i18n';

interface AdminSocialOverview {
  stats: {
    postsCount: number;
    commentsCount: number;
    activeStoriesCount: number;
    tipsCount: number;
    restrictedUsersCount: number;
  };
  recentPosts: Array<{
    id: string;
    authorUsername: string;
    content: string;
    visibility: string;
    likesCount: number;
    commentsCount: number;
    tipsTotalTry: number;
    shadowRestricted: boolean;
    createdAt: string;
  }>;
  activeStories: Array<{
    id: string;
    authorUsername: string;
    caption: string;
    visibility: string;
    viewersCount: number;
    expiresAt: string;
  }>;
}

interface AdminSocialModerationTabProps {
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export const AdminSocialModerationTab: React.FC<AdminSocialModerationTabProps> = ({ onNotify }) => {
  const { language } = useAuth();
  const [data, setData] = useState<AdminSocialOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const apiBase = resolveBackendBaseUrl(getStoredServerHost()) || '';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`${apiBase}/api/admin/social/overview`);
      const json = (await res.json()) as AdminSocialOverview & { ok: boolean };
      if (res.ok && json.ok) setData(json);
    } catch {
      onNotify('error', 'Sosyal moderasyon verileri yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [apiBase, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDeletePost = async (postId: string) => {
    const res = await authFetch(`${apiBase}/api/admin/social/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      onNotify('success', 'Gönderi kaldırıldı.');
      void load();
    } else {
      onNotify('error', 'Gönderi kaldırılamadı.');
    }
  };

  const handleDeleteStory = async (storyId: string) => {
    const res = await authFetch(`${apiBase}/api/admin/social/stories/${encodeURIComponent(storyId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      onNotify('success', 'Hikaye kaldırıldı.');
      void load();
    } else {
      onNotify('error', 'Hikaye kaldırılamadı.');
    }
  };

  const handleToggleShadowRestrict = async (username: string, currentRestricted: boolean) => {
    const res = await authFetch(
      `${apiBase}/api/admin/social/users/${encodeURIComponent(username)}/restrict`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ restricted: !currentRestricted }),
      }
    );
    if (res.ok) {
      onNotify(
        'success',
        !currentRestricted
          ? `@${username} sosyal akışta gölge kısıtlandı.`
          : `@${username} sosyal gölge kısıtı kaldırıldı.`
      );
      void load();
    }
  };

  return (
    <div data-testid="admin-social-moderation-tab" className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-extrabold text-white">{t(language, 'socialModerationTab')}</h3>
          <p className="text-xs text-white/55">Sosyal akış gönderileri, 24s hikayeler ve gölge kısıt yönetimi.</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label="Sosyal moderasyon verilerini yenile"
          className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-300' : ''}`} />
        </button>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10">
              <div className="text-white/50">Gönderi</div>
              <div className="text-base font-extrabold text-white">{data.stats.postsCount}</div>
            </div>
            <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10">
              <div className="text-white/50">Yorum</div>
              <div className="text-base font-extrabold text-white">{data.stats.commentsCount}</div>
            </div>
            <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10">
              <div className="text-white/50">Aktif Hikaye</div>
              <div className="text-base font-extrabold text-cyan-300">{data.stats.activeStoriesCount}</div>
            </div>
            <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10">
              <div className="text-white/50">Bahşiş</div>
              <div className="text-base font-extrabold text-amber-300">{data.stats.tipsCount}</div>
            </div>
            <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10">
              <div className="text-white/50">Kısıtlı Hesap</div>
              <div className="text-base font-extrabold text-rose-300">{data.stats.restrictedUsersCount}</div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-white/75">Son Gönderiler</div>
            {data.recentPosts.length === 0 ? (
              <div className="p-6 rounded-2xl bg-black/25 border border-white/10 text-xs text-white/45 text-center">
                Henüz sosyal gönderi bulunmuyor.
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {data.recentPosts.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white">@{p.authorUsername}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] text-white/60">{p.visibility}</span>
                        {p.shadowRestricted && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-[10px] font-bold text-rose-300">
                            {t(language, 'socialShadowRestricted')}
                          </span>
                        )}
                      </div>
                      <p className="text-white/75 truncate">{p.content || '(Medya / Anket)'}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleShadowRestrict(p.authorUsername, p.shadowRestricted)}
                        title={p.shadowRestricted ? 'Gölge kısıtını kaldır' : 'Kullanıcıyı gölge kısıtla'}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition ${
                          p.shadowRestricted
                            ? 'bg-emerald-500/20 border-emerald-400/35 text-emerald-200'
                            : 'bg-amber-500/15 border-amber-400/30 text-amber-200'
                        }`}
                      >
                        {p.shadowRestricted ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                        <span>{p.shadowRestricted ? 'Kısıtı Kaldır' : 'Gölge Kısıt'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeletePost(p.id)}
                        aria-label={`Gönderiyi kaldır (${p.id})`}
                        className="p-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/40 text-rose-200 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {data.activeStories.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-white/75">Aktif 24s Hikayeler</div>
              <div className="space-y-1.5">
                {data.activeStories.map((st) => (
                  <div
                    key={st.id}
                    className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="truncate">
                      <strong className="text-white">@{st.authorUsername}</strong>: {st.caption} ({st.viewersCount} görüntüleme)
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteStory(st.id)}
                      aria-label={`Hikayeyi kaldır (${st.id})`}
                      className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/40 text-rose-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
