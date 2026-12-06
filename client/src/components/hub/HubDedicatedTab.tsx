import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookmarkPlus,
  Globe,
  RefreshCw,
  RotateCcw,
  Search,
  Server as ServerIcon,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import {
  DedicatedHealthProbeResult,
  DedicatedServerBookmark,
  loadDedicatedBookmarks,
  normalizeDedicatedHost,
  probeDedicatedServerHealth,
  removeDedicatedBookmark,
  toggleDedicatedBookmarkFavorite,
  upsertDedicatedBookmark,
} from '../../utils/dedicatedBookmarks';
import { WorkspaceCard, WorkspaceSectionHeader } from '../ui/WorkspaceShell';

export interface PublicDedicatedServer {
  id: string;
  serverName: string;
  host: string;
  port: number;
  onlineCount: number;
  maxSlots: number;
  tier: string;
  status: string;
}

interface HubDedicatedTabProps {
  dedicatedServers: PublicDedicatedServer[];
  loadingDedicated: boolean;
  isDedicatedServer: boolean;
  currentServerHost: string;
  onRefreshDedicated: () => void;
  onConnectToDedicated: (host: string) => void;
  onResetToMain: () => void;
  onAfterConnectClose: () => void;
}

export const HubDedicatedTab: React.FC<HubDedicatedTabProps> = ({
  dedicatedServers,
  loadingDedicated,
  isDedicatedServer,
  currentServerHost,
  onRefreshDedicated,
  onConnectToDedicated,
  onResetToMain,
  onAfterConnectClose,
}) => {
  const [hostInput, setHostInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [search, setSearch] = useState('');
  const [bookmarks, setBookmarks] = useState<DedicatedServerBookmark[]>(() => loadDedicatedBookmarks());
  const [probingHost, setProbingHost] = useState<string | null>(null);
  const [probeResults, setProbeResults] = useState<Record<string, DedicatedHealthProbeResult>>({});

  const filteredDedicated = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return dedicatedServers;
    return dedicatedServers.filter(
      (s) =>
        s.serverName.toLowerCase().includes(q) ||
        s.host.toLowerCase().includes(q) ||
        s.tier.toLowerCase().includes(q)
    );
  }, [dedicatedServers, search]);

  const handleProbe = async (rawHost: string) => {
    const normalized = normalizeDedicatedHost(rawHost);
    if (!normalized) return;
    setProbingHost(normalized);
    const result = await probeDedicatedServerHealth(rawHost);
    setProbingHost((prev) => (prev === normalized ? null : prev));
    setProbeResults((prev) => ({ ...prev, [normalized]: result }));
    if (result.ok) {
      setBookmarks((prev) => {
        if (!prev.some((b) => b.host === normalized)) return prev;
        return upsertDedicatedBookmark(prev, {
          host: normalized,
          lastLatencyMs: result.latencyMs,
          lastVersion: result.version,
        });
      });
    }
  };

  const handleConnect = (rawHost: string, customLabel?: string) => {
    const normalized = normalizeDedicatedHost(rawHost);
    if (!normalized) return;
    const probe = probeResults[normalized];
    setBookmarks((prev) =>
      upsertDedicatedBookmark(prev, {
        host: normalized,
        label: customLabel || probe?.serverName || normalized,
        lastLatencyMs: probe?.ok ? probe.latencyMs : undefined,
        lastVersion: probe?.ok ? probe.version : undefined,
      })
    );
    onConnectToDedicated(rawHost.trim());
    onAfterConnectClose();
  };

  const handleSaveFavorite = () => {
    const normalized = normalizeDedicatedHost(hostInput);
    if (!normalized) return;
    const probe = probeResults[normalized];
    setBookmarks((prev) =>
      upsertDedicatedBookmark(prev, {
        host: normalized,
        label: labelInput.trim() || probe?.serverName || normalized,
        favorite: true,
        lastLatencyMs: probe?.ok ? probe.latencyMs : undefined,
        lastVersion: probe?.ok ? probe.version : undefined,
      })
    );
    setLabelInput('');
  };

  const getTierBadge = (tier: string) => {
    switch (tier) {
      case 'Enterprise':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
      case 'Pro':
        return 'bg-purple-500/20 text-purple-300 border-purple-500/40';
      default:
        return 'bg-blue-500/20 text-blue-300 border-blue-500/40';
    }
  };

  const normalizedInput = normalizeDedicatedHost(hostInput);
  const inputProbe = normalizedInput ? probeResults[normalizedInput] : undefined;

  return (
    <div className="space-y-5">
      <WorkspaceSectionHeader
        title="Dedicated Sunucular & Özel IP Bağlantısı"
        description="Arkadaşlarının özel VPS sunucularına bağlan, gecikmeyi (/api/health) önceden ölç ve favori adreslerini kaydet."
        rightSlot={
          isDedicatedServer && (
            <button
              type="button"
              onClick={() => {
                onResetToMain();
                onAfterConnectClose();
              }}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Ana Sunucuya Dön</span>
            </button>
          )
        }
      />

      {isDedicatedServer && (
        <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
          <span>
            Şu anda harici Dedicated sunucudasınız: <strong className="font-mono">{currentServerHost}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              onResetToMain();
              onAfterConnectClose();
            }}
            className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px]"
          >
            Ana Sunucuya Geç
          </button>
        </div>
      )}

      {/* Direct IP / Hostname Connection & Ping Studio */}
      <WorkspaceCard title="Doğrudan IP / Hostname Bağlantısı" tone="emerald">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleConnect(hostInput, labelInput);
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-6">
              <label
                htmlFor="hub-dedicated-host"
                className="block text-[10px] font-semibold text-white/50 uppercase mb-1"
              >
                Sunucu IP Adresi veya Hostname
              </label>
              <input
                id="hub-dedicated-host"
                type="text"
                value={hostInput}
                onChange={(e) => setHostInput(e.target.value)}
                placeholder="Örn: localhost:4001 veya 185.12.34.56:4001"
                className="w-full px-3 py-2.5 rounded-xl bg-black/35 border border-white/15 text-xs text-white placeholder:text-white/35 font-mono outline-none focus:border-emerald-400"
              />
            </div>
            <div className="md:col-span-3">
              <label
                htmlFor="hub-dedicated-label"
                className="block text-[10px] font-semibold text-white/50 uppercase mb-1"
              >
                Etiket (İsteğe bağlı)
              </label>
              <input
                id="hub-dedicated-label"
                type="text"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                placeholder="Örn: Klan VPS"
                className="w-full px-3 py-2.5 rounded-xl bg-black/35 border border-white/15 text-xs text-white placeholder:text-white/35 outline-none focus:border-emerald-400"
              />
            </div>
            <div className="md:col-span-3 flex items-end gap-2">
              <button
                type="button"
                disabled={!normalizedInput || probingHost === normalizedInput}
                onClick={() => handleProbe(hostInput)}
                className="flex-1 py-2.5 px-3 rounded-xl bg-white/[0.06] hover:bg-white/15 disabled:opacity-40 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition"
                title="Bağlanmadan önce /api/health gecikmesini ölç"
              >
                <Activity className="w-3.5 h-3.5 text-cyan-300" />
                <span>{probingHost === normalizedInput ? 'Ölçülüyor...' : 'Ping'}</span>
              </button>
              <button
                type="button"
                disabled={!normalizedInput}
                onClick={handleSaveFavorite}
                className="py-2.5 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/30 disabled:opacity-40 border border-amber-400/30 text-amber-200 text-xs font-semibold flex items-center justify-center transition"
                title="Favorilere Kaydet"
                aria-label="Favorilere Kaydet"
              >
                <BookmarkPlus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {inputProbe && (
            <div
              className={`px-3 py-2 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                inputProbe.ok
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
              }`}
            >
              <span>
                {inputProbe.ok
                  ? `✅ Erişilebilir (${inputProbe.latencyMs} ms)${inputProbe.version ? ` · v${inputProbe.version}` : ''}`
                  : `❌ ${inputProbe.error || 'Erişilemedi'} (${inputProbe.latencyMs} ms)`}
              </span>
              <span className="font-mono text-[11px] opacity-80">{normalizedInput}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!normalizedInput}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 disabled:opacity-40 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-lg shadow-emerald-500/20 transition"
            >
              <Globe className="w-4 h-4" />
              <span>Doğrudan Bağlan</span>
            </button>
          </div>
        </form>
      </WorkspaceCard>

      {/* Bookmarks & Recent Connections */}
      <WorkspaceCard
        title={`Favoriler & Son Bağlanılan Sunucular (${bookmarks.length})`}
        subtitle="Yıldızlı sunucular her zaman en üstte sabitlenir"
      >
        {bookmarks.length === 0 ? (
          <div className="text-xs text-white/45 py-3">
            Henüz kayıtlı veya son bağlanılan özel sunucu yok. Yukarıdan bir adres test edip favorilere ekleyebilirsin.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {bookmarks.map((bm) => {
              const probe = probeResults[bm.host];
              const latency = probe?.ok ? probe.latencyMs : bm.lastLatencyMs;
              const isProbing = probingHost === bm.host;
              return (
                <div
                  key={bm.host}
                  className="p-3 rounded-xl bg-black/35 border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBookmarks((prev) => toggleDedicatedBookmarkFavorite(prev, bm.host))}
                        className="text-amber-400 hover:scale-110 transition shrink-0"
                        title={bm.favorite ? 'Favoriden Kaldır' : 'Favoriye Ekle'}
                        aria-label={bm.favorite ? 'Favoriden Kaldır' : 'Favoriye Ekle'}
                      >
                        <Star className={`w-3.5 h-3.5 ${bm.favorite ? 'fill-amber-400' : 'opacity-40'}`} />
                      </button>
                      <span className="text-xs font-bold text-white truncate">{bm.label}</span>
                      {typeof latency === 'number' && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono">
                          {latency} ms
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-white/45 truncate mt-0.5">{bm.host}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isProbing}
                      onClick={() => handleProbe(bm.host)}
                      className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-cyan-300 transition"
                      title="Ping Testi"
                    >
                      <Activity className={`w-3.5 h-3.5 ${isProbing ? 'animate-pulse' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConnect(bm.host, bm.label)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold transition"
                    >
                      Bağlan
                    </button>
                    <button
                      type="button"
                      onClick={() => setBookmarks((prev) => removeDedicatedBookmark(prev, bm.host))}
                      className="p-1.5 rounded-lg hover:bg-rose-500/20 text-white/40 hover:text-rose-300 transition"
                      title="Kaldır"
                      aria-label={`${bm.host} kaydını kaldır`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </WorkspaceCard>

      {/* Public Dedicated Directory */}
      <WorkspaceCard
        title={`Herkese Açık Dedicated Sunucu Rehberi (${dedicatedServers.length})`}
        headerRight={
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3 h-3 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Sunucu veya IP ara..."
                className="pl-7 pr-2.5 py-1.5 rounded-xl bg-black/35 border border-white/10 text-xs text-white placeholder:text-white/35 outline-none w-44"
              />
            </div>
            <button
              type="button"
              onClick={onRefreshDedicated}
              className="p-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-white/75 hover:text-white transition"
              title="Dedicated Sunucu Listesini Yenile"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDedicated ? 'animate-spin' : ''}`} />
            </button>
          </div>
        }
      >
        {filteredDedicated.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <ServerIcon className="w-8 h-8 text-white/25 mx-auto" />
            <div className="text-xs font-semibold text-white/70">
              Listelenmiş açık Dedicated sunucu bulunamadı
            </div>
            <div className="text-[11px] text-white/45 max-w-md mx-auto">
              Dedicated sunucular yalnızca lisans sahibi listelenmeyi açtığında görünür; yukarıdaki kutudan doğrudan IP ile bağlanabilirsiniz.
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredDedicated.map((srv) => {
              const targetHost = `${srv.host}:${srv.port}`;
              const ratio = srv.maxSlots > 0 ? Math.min(100, Math.round((srv.onlineCount / srv.maxSlots) * 100)) : 0;
              const probe = probeResults[normalizeDedicatedHost(targetHost)];
              return (
                <div
                  key={srv.id}
                  className="p-3.5 rounded-2xl bg-black/35 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white truncate">{srv.serverName}</span>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${getTierBadge(srv.tier)}`}>
                        {srv.tier}
                      </span>
                      {probe?.ok && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-mono">
                          {probe.latencyMs} ms
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-white/45">{targetHost}</div>
                    <div className="flex items-center gap-2 text-[11px] text-white/60">
                      <Users className="w-3.5 h-3.5 text-emerald-400" />
                      <span>
                        {srv.onlineCount} / {srv.maxSlots} slot
                      </span>
                      <div className="flex-1 max-w-[140px] h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${ratio}%` }} />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleProbe(targetHost)}
                      className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white/85 flex items-center gap-1 transition"
                    >
                      <Activity className="w-3.5 h-3.5 text-cyan-300" />
                      <span>Ping</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConnect(targetHost, srv.serverName)}
                      className="px-4 py-2 rounded-xl bg-blue-500 hover:bg-blue-400 text-white text-xs font-bold flex items-center gap-1 transition"
                    >
                      <span>Bağlan</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </WorkspaceCard>
    </div>
  );
};
