import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Upload, Rss, Clock, Trash2, RefreshCw, Plus } from 'lucide-react';
import type { Server } from '../../types';
import { useSocket } from '../../context/SocketContext';
import { authFetch } from '../../utils/authFetch';
import { appToast } from '../../utils/appDialogs';

interface FeedSubscription {
  id: string;
  serverId: string;
  channelId: string;
  url: string;
  label: string;
  createdBy: string;
  lastCheckedAt?: string;
}

interface ChannelScheduleRule {
  id: string;
  serverId: string;
  channelId: string;
  autoArchiveAfterHours?: number;
  slowmodeStartHour?: number;
  slowmodeEndHour?: number;
  slowmodeSeconds?: number;
}

interface ServerAutomationAndSnapshotTabProps {
  server: Server;
  canManage: boolean;
}

export const ServerAutomationAndSnapshotTab: React.FC<ServerAutomationAndSnapshotTabProps> = ({
  server,
  canManage,
}) => {
  const { currentServerHost } = useSocket();
  const textChannels = (server.channels || []).filter(
    (c) => c.type === 'text' || c.type === 'announcement' || c.type === 'forum'
  );
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const [feeds, setFeeds] = useState<FeedSubscription[]>([]);
  const [feedChannelId, setFeedChannelId] = useState(textChannels[0]?.id || '');
  const [feedUrl, setFeedUrl] = useState('');
  const [feedLabel, setFeedLabel] = useState('');
  const [feedBusy, setFeedBusy] = useState(false);

  const [schedules, setSchedules] = useState<ChannelScheduleRule[]>([]);
  const [schedChannelId, setSchedChannelId] = useState(textChannels[0]?.id || '');
  const [autoArchiveHours, setAutoArchiveHours] = useState('');
  const [slowStartHour, setSlowStartHour] = useState('22');
  const [slowEndHour, setSlowEndHour] = useState('8');
  const [slowSeconds, setSlowSeconds] = useState('15');

  const loadData = useCallback(async () => {
    if (!canManage) return;
    try {
      const [feedsRes, schedRes] = await Promise.all([
        authFetch(currentServerHost, `/api/servers/${encodeURIComponent(server.id)}/feeds`),
        authFetch(currentServerHost, `/api/servers/${encodeURIComponent(server.id)}/channel-schedules`),
      ]);
      if (feedsRes.ok) {
        const d = await feedsRes.json();
        if (Array.isArray(d.feeds)) setFeeds(d.feeds);
      }
      if (schedRes.ok) {
        const d = await schedRes.json();
        if (Array.isArray(d.schedules)) setSchedules(d.schedules);
      }
    } catch {
      // ignore initial load failure
    }
  }, [canManage, currentServerHost, server.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleExportSnapshot = async () => {
    try {
      const res = await authFetch(
        currentServerHost,
        `/api/servers/${encodeURIComponent(server.id)}/snapshot`
      );
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.snapshot) {
        appToast(data?.error || 'Sunucu yedeği indirilemedi.', 'error');
        return;
      }
      const blob = new Blob([JSON.stringify(data.snapshot, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${server.name.replace(/[^a-zA-Z0-9_-]/g, '_')}-snapshot.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      appToast('Sunucu JSON yedeği indirildi!', 'success');
    } catch {
      appToast('Yedek indirme sırasında hata oluştu.', 'error');
    }
  };

  const handleImportSnapshotFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await authFetch(currentServerHost, '/api/servers/import-snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshot: parsed }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        appToast(data?.error || 'Snapshot içe aktarılamadı.', 'error');
        return;
      }
      appToast(`Yeni sunucu oluşturuldu: ${data.server?.name}`, 'success');
    } catch {
      appToast('Geçersiz JSON yedek dosyası.', 'error');
    }
  };

  const handleAddFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedChannelId || !feedUrl.trim()) return;
    setFeedBusy(true);
    try {
      const res = await authFetch(
        currentServerHost,
        `/api/servers/${encodeURIComponent(server.id)}/feeds`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channelId: feedChannelId,
            url: feedUrl.trim(),
            label: feedLabel.trim() || 'RSS Akışı',
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        appToast(data?.error || 'Akış eklenemedi.', 'error');
        return;
      }
      setFeeds((prev) => [...prev, data.feed]);
      setFeedUrl('');
      setFeedLabel('');
      appToast('RSS / Atom akışı eklendi!', 'success');
    } finally {
      setFeedBusy(false);
    }
  };

  const handlePollFeed = async (feedId: string) => {
    try {
      const res = await authFetch(
        currentServerHost,
        `/api/servers/${encodeURIComponent(server.id)}/feeds/${encodeURIComponent(feedId)}/poll`,
        { method: 'POST' }
      );
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        appToast(data?.error || 'Akış kontrol edilemedi.', 'error');
        return;
      }
      appToast(
        data.posted ? 'Yeni akış öğesi kanala gönderildi!' : 'Akış güncel (yeni öğe yok).',
        'info'
      );
    } catch {
      appToast('Akış denetlenemedi.', 'error');
    }
  };

  const handleDeleteFeed = async (feedId: string) => {
    const res = await authFetch(
      currentServerHost,
      `/api/servers/${encodeURIComponent(server.id)}/feeds/${encodeURIComponent(feedId)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      setFeeds((prev) => prev.filter((f) => f.id !== feedId));
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedChannelId) return;
    const res = await authFetch(
      currentServerHost,
      `/api/servers/${encodeURIComponent(server.id)}/channel-schedules`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId: schedChannelId,
          autoArchiveAfterHours: autoArchiveHours ? Number(autoArchiveHours) : undefined,
          slowmodeStartHour: slowSeconds ? Number(slowStartHour) : undefined,
          slowmodeEndHour: slowSeconds ? Number(slowEndHour) : undefined,
          slowmodeSeconds: slowSeconds ? Number(slowSeconds) : undefined,
        }),
      }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      appToast(data?.error || 'Zamanlama kaydedilemedi.', 'error');
      return;
    }
    setSchedules((prev) => [...prev.filter((s) => s.channelId !== schedChannelId), data.schedule]);
    appToast('Kanal otomasyon kuralı kaydedildi!', 'success');
  };

  const handleDeleteSchedule = async (ruleId: string) => {
    const res = await authFetch(
      currentServerHost,
      `/api/servers/${encodeURIComponent(server.id)}/channel-schedules/${encodeURIComponent(ruleId)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      setSchedules((prev) => prev.filter((r) => r.id !== ruleId));
    }
  };

  if (!canManage) {
    return (
      <div className="p-5 rounded-2xl bg-black/30 border border-white/10 text-xs text-white/55">
        Bu ayarlar yalnızca sunucu sahibi ve yöneticiler içindir.
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-white mb-1">
          Tam Yedek, RSS Akışları &amp; Kanal Zamanlama
        </h2>
        <p className="text-xs text-white/50">
          Sunucuyu tek tıkla JSON yedeğine aktarın, GitHub/YouTube/RSS beslemelerini kanallara bağlayın veya otomatik yavaş mod/arşiv tanımlayın.
        </p>
      </div>

      {/* 1. Snapshot Export / Import */}
      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
        <div className="text-sm font-bold text-white">Sunucu Tam Yedek (.json Snapshot)</div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExportSnapshot()}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Sunucu Yedeğini İndir</span>
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleImportSnapshotFile(e)}
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Yedekten Yeni Sunucu Kur</span>
          </button>
        </div>
      </div>

      {/* 2. RSS / Atom / GitHub / YouTube Feeds */}
      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Rss className="w-4 h-4 text-amber-400" />
          <span>Canlı RSS / Atom / GitHub / YouTube Akışları ({feeds.length}/25)</span>
        </div>
        <form onSubmit={(e) => void handleAddFeed(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select
            value={feedChannelId}
            onChange={(e) => setFeedChannelId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white outline-none"
          >
            {textChannels.map((c) => (
              <option key={c.id} value={c.id} className="bg-slate-900">
                #{c.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={feedLabel}
            onChange={(e) => setFeedLabel(e.target.value)}
            placeholder="Kaynak Adı (örn: GitHub Releases)"
            className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder-white/35 outline-none"
          />
          <input
            type="url"
            value={feedUrl}
            onChange={(e) => setFeedUrl(e.target.value)}
            placeholder="https://github.com/org/repo/releases.atom"
            className="sm:col-span-2 px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder-white/35 outline-none"
          />
          <button
            type="submit"
            disabled={feedBusy || !feedUrl.trim()}
            className="sm:col-span-2 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Akış Aboneliği Ekle (SSRF Korumalı)</span>
          </button>
        </form>

        {feeds.length > 0 && (
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {feeds.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/35 border border-white/10 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">{f.label}</div>
                  <div className="text-[10px] text-white/45 truncate">{f.url}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handlePollFeed(f.id)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                    title="Şimdi Kontrol Et"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteFeed(f.id)}
                    className="p-1.5 rounded-lg hover:bg-rose-500/20 text-white/50 hover:text-rose-300"
                    title="Aboneliği Sil"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Channel Auto-Archive & Scheduled Slowmode */}
      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Clock className="w-4 h-4 text-sky-400" />
          <span>Kanal Otomatik Arşiv &amp; Zamanlanmış Yavaş Mod</span>
        </div>
        <form onSubmit={(e) => void handleSaveSchedule(e)} className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <select
            value={schedChannelId}
            onChange={(e) => setSchedChannelId(e.target.value)}
            className="col-span-2 px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white outline-none"
          >
            {textChannels.map((c) => (
              <option key={c.id} value={c.id} className="bg-slate-900">
                #{c.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            max={720}
            value={autoArchiveHours}
            onChange={(e) => setAutoArchiveHours(e.target.value)}
            placeholder="Oto Arşiv (Saat)"
            className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white placeholder-white/35 outline-none"
          />
          <input
            type="number"
            min={0}
            max={3600}
            value={slowSeconds}
            onChange={(e) => setSlowSeconds(e.target.value)}
            placeholder="Yavaş Mod (sn)"
            className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-white placeholder-white/35 outline-none"
          />
          <div className="col-span-2 flex items-center gap-2">
            <span className="text-[11px] text-white/60 shrink-0">Saat Penceresi:</span>
            <input
              type="number"
              min={0}
              max={23}
              value={slowStartHour}
              onChange={(e) => setSlowStartHour(e.target.value)}
              className="w-16 px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-white text-center"
            />
            <span className="text-white/40">-</span>
            <input
              type="number"
              min={0}
              max={23}
              value={slowEndHour}
              onChange={(e) => setSlowEndHour(e.target.value)}
              className="w-16 px-2 py-1.5 rounded-lg bg-black/40 border border-white/15 text-white text-center"
            />
          </div>
          <button
            type="submit"
            className="col-span-2 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold"
          >
            Zamanlama Kuralını Kaydet
          </button>
        </form>

        {schedules.length > 0 && (
          <div className="space-y-1.5">
            {schedules.map((r) => {
              const ch = server.channels.find((c) => c.id === r.channelId);
              return (
                <div
                  key={r.id}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/35 border border-white/10 text-xs"
                >
                  <span className="text-white/85">
                    #{ch?.name || r.channelId} ·{' '}
                    {r.slowmodeSeconds ? `${r.slowmodeStartHour}:00-${r.slowmodeEndHour}:00 (${r.slowmodeSeconds}s)` : ''}
                    {r.autoArchiveAfterHours ? ` · ${r.autoArchiveAfterHours} saat sonra arşiv` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSchedule(r.id)}
                    className="p-1 text-white/45 hover:text-rose-300"
                    title="Sil"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
