import React from 'react';
import { Download, Focus, LayoutGrid, MicOff, RotateCcw, Scissors, Send, Tv, VolumeX } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useVoice } from '../../context/VoiceContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { t } from '../../utils/i18n';
import { appToast } from '../../utils/appDialogs';
import { downloadClipBlob, type StreamClipRecorderHandle } from '../../utils/streamClipRecorder';
import type { User, ViewerStreamQuality } from '../../types';
import { AvatarView } from '../AvatarView';
import { AudioSpectrumBar } from './AudioSpectrumBar';
import { VoiceStreamPlayer } from './VoiceStreamPlayer';

export interface VoiceRoomScreenStageProps {
  usersInRoom: User[];
  activePresenter: User | null | undefined;
  activeRemoteStreamEntry: [string, MediaStream] | undefined;
  remoteEntries: Array<[string, MediaStream]>;
  localCamActive: boolean;
  totalActiveStreams: number;
  activeClipStream: MediaStream | null;
  isScreenFocused: boolean;
  setIsScreenFocused: React.Dispatch<React.SetStateAction<boolean>>;
  isMultiStreamGrid: boolean;
  setIsMultiStreamGrid: React.Dispatch<React.SetStateAction<boolean>>;
  selectedScreenPresenterId: string | null;
  setSelectedScreenPresenterId: (id: string | null) => void;
  clipBufferEnabled: boolean;
  setClipBufferEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  clipBufferSeconds: 30 | 60;
  setClipBufferSeconds: (sec: 30 | 60) => void;
  clipBufferedSeconds: number;
  isSharingClip: boolean;
  clipRecorderRef: React.RefObject<StreamClipRecorderHandle | null>;
  onShareClipToRoom: () => void;
  onOpenInstantReplay: (sec: 15 | 30) => void;
  liveFps: 5 | 30 | 60;
  setLiveFps: (fps: 5 | 30 | 60) => void;
  liveBitrateKbps: number;
  setLiveBitrateKbps: (kbps: number) => void;
  viewerQualityByPresenter: Record<string, ViewerStreamQuality>;
  setViewerQualityByPresenter: React.Dispatch<React.SetStateAction<Record<string, ViewerStreamQuality>>>;
  onOpenUserContextMenu: (e: React.MouseEvent, user: User) => void;
}

export const VoiceRoomScreenStage: React.FC<VoiceRoomScreenStageProps> = ({
  usersInRoom,
  activePresenter,
  activeRemoteStreamEntry,
  remoteEntries,
  localCamActive,
  totalActiveStreams,
  activeClipStream,
  isScreenFocused,
  setIsScreenFocused,
  isMultiStreamGrid,
  setIsMultiStreamGrid,
  setSelectedScreenPresenterId,
  clipBufferEnabled,
  setClipBufferEnabled,
  clipBufferSeconds,
  setClipBufferSeconds,
  clipBufferedSeconds,
  isSharingClip,
  clipRecorderRef,
  onShareClipToRoom,
  onOpenInstantReplay,
  liveFps,
  setLiveFps,
  liveBitrateKbps,
  setLiveBitrateKbps,
  viewerQualityByPresenter,
  setViewerQualityByPresenter,
  onOpenUserContextMenu,
}) => {
  const { currentUser, language } = useAuth();
  const { activeChannel, onlineUsers } = useChat();
  const { isMuted, isDeafened, isSpeaking, isScreenSharing, screenStream, webcamStream } = useVoice();
  const { requestScreenShareQuality, updateLiveScreenShareSettings, getScreenShareStats, laserPoints, sendScreenShareLaser } = useWorkspace();

  if (!activeChannel) return null;
  const maxRemoteSlots = 4 - (isScreenSharing && screenStream ? 1 : 0) - (localCamActive && webcamStream ? 1 : 0);

  return (
    <div className={`w-full h-full min-h-0 flex flex-col gap-3 ${isScreenFocused ? 'max-w-none' : 'max-w-6xl'}`}>
      {totalActiveStreams > 1 && (
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-white/50 shrink-0">Aktif Yayınlar ({totalActiveStreams}):</span>
            {!isMultiStreamGrid &&
              remoteEntries.map(([uid]) => {
                const presenter = onlineUsers.find((u) => u.id === uid);
                const isActive = activeRemoteStreamEntry?.[0] === uid && !(isScreenSharing && screenStream);
                return (
                  <button
                    key={uid}
                    type="button"
                    onClick={() => setSelectedScreenPresenterId(uid)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition shrink-0 flex items-center gap-1.5 ${isActive ? 'bg-red-500/20 border-red-400/50 text-red-200' : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'}`}
                  >
                    <Tv className="w-3 h-3 text-red-400" />
                    <span>{presenter?.username || 'Yayıncı'}</span>
                  </button>
                );
              })}
          </div>
          <button
            type="button"
            onClick={() => setIsMultiStreamGrid((p) => !p)}
            className={`px-3 py-1 rounded-full text-xs font-semibold border transition shrink-0 flex items-center gap-1.5 ${isMultiStreamGrid ? 'bg-indigo-500/25 border-indigo-400/50 text-indigo-200' : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'}`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{isMultiStreamGrid ? 'Tek Yayın Odak' : 'Çoklu Yayın Izgarası'}</span>
          </button>
        </div>
      )}

      {typeof MediaRecorder !== 'undefined' && activeClipStream && (
        <div className="flex items-center justify-between gap-2 flex-wrap px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-[11px] shrink-0">
          <div className="flex items-center gap-2 text-white/75 font-semibold">
            <Scissors className="w-3.5 h-3.5 text-amber-400" />
            <span>{t(language, 'streamClipBuffer')}:</span>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-black/30 border border-white/10 text-amber-300">
              {clipBufferEnabled ? `${clipBufferedSeconds}s / ${clipBufferSeconds}s` : 'Kapalı'}
            </span>
            <button
              type="button"
              onClick={() => {
                const next: 30 | 60 = clipBufferSeconds === 30 ? 60 : 30;
                setClipBufferSeconds(next);
                try { localStorage.setItem('dc_clip_buffer_seconds', String(next)); } catch {}
              }}
              className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-cyan-200 transition"
              title="Klip tampon süresini 30 sn / 60 sn arasında değiştir (Global kısayol: Alt+F10)"
            >
              {clipBufferSeconds}s Modu
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setClipBufferEnabled((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg font-semibold border transition flex items-center gap-1.5 ${clipBufferEnabled ? 'bg-rose-500/20 border-rose-400/40 text-rose-200 hover:bg-rose-500/30' : 'bg-white/10 border-white/15 text-white/85 hover:bg-white/20'}`}
            >
              <Scissors className="w-3 h-3" />
              <span>{clipBufferEnabled ? 'Tamponu Durdur' : t(language, 'streamClipBuffer')}</span>
            </button>
            <button
              type="button"
              disabled={!clipBufferEnabled || clipBufferedSeconds <= 0}
              onClick={() => {
                const blob = clipRecorderRef.current?.captureBlob();
                if (!blob) { appToast('Henüz kaydedilecek klip tamponu oluşmadı.', 'info'); return; }
                downloadClipBlob(blob, 'cakma-stream-clip');
                appToast(`${clipBufferSeconds} saniyelik klip indirildi!`, 'success');
              }}
              title={`Son ${clipBufferSeconds} saniyeyi indir (Kısayol: Alt+C · Global: Alt+F10)`}
              className="px-2.5 py-1 rounded-lg font-semibold border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1.5"
            >
              <Download className="w-3 h-3" />
              <span>{t(language, 'streamClipSave')} (Alt+C)</span>
            </button>
            <button type="button" disabled={!clipBufferEnabled || clipBufferedSeconds <= 0 || isSharingClip} onClick={onShareClipToRoom} className="px-2.5 py-1 rounded-lg font-semibold border border-cyan-400/40 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1.5" title="Klibi kırp, başlık ekle ve doğrudan ses odası sohbetinde paylaş">
              <Send className="w-3 h-3" />
              <span>{isSharingClip ? 'Gönderiliyor...' : 'Kırp & Paylaş'}</span>
            </button>
            <button type="button" disabled={!clipBufferEnabled || clipBufferedSeconds <= 0} onClick={() => onOpenInstantReplay(15)} className="px-2.5 py-1 rounded-lg font-semibold border border-indigo-400/40 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1.5" title="Canlı yayını durdurmadan son 15 / 30 saniyeyi 0.5x/1x hızda anlık geri sar">
              <RotateCcw className="w-3 h-3" />
              <span>Anlık Tekrar</span>
            </button>
          </div>
        </div>
      )}

      {isScreenSharing && screenStream && (
        <div className="flex items-center justify-between gap-2 flex-wrap px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-[11px] shrink-0">
          <span className="text-white/60 font-semibold">Canlı Yayın Ayarları (Kesintisiz):</span>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-black/30 rounded-lg p-0.5 border border-white/10">
              {([5, 30, 60] as const).map((fps) => (
                <button key={fps} type="button" onClick={() => { setLiveFps(fps); updateLiveScreenShareSettings({ fps }); }} className={`px-2 py-0.5 rounded-md font-semibold transition ${liveFps === fps ? 'bg-blue-500 text-white' : 'text-white/65 hover:text-white'}`}>
                  {fps} FPS
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 bg-black/30 rounded-lg p-0.5 border border-white/10">
              {[{ kbps: 4000, label: '4 Mbps' }, { kbps: 8000, label: '8 Mbps' }, { kbps: 15000, label: '15 Mbps' }, { kbps: 25000, label: '25 Mbps' }].map((b) => (
                <button key={b.kbps} type="button" onClick={() => { setLiveBitrateKbps(b.kbps); updateLiveScreenShareSettings({ bitrateKbps: b.kbps }); }} className={`px-2 py-0.5 rounded-md font-semibold transition ${liveBitrateKbps === b.kbps ? 'bg-emerald-500 text-white' : 'text-white/65 hover:text-white'}`}>
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {isMultiStreamGrid && totalActiveStreams > 1 ? (
        <div className="flex-1 w-full min-h-[260px] flex flex-col gap-2 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
            {isScreenSharing && screenStream && (
              <div className="relative min-h-[220px] rounded-2xl overflow-hidden border border-white/10 bg-black/50 group">
                <VoiceStreamPlayer
                  stream={screenStream}
                  title={`${currentUser?.username || 'Sen'} (Ekran Yayını)`}
                  channelId={activeChannel.id}
                  presenterId={currentUser?.id}
                  isLocalStream
                  viewerNames={usersInRoom.filter((u) => u.id !== currentUser?.id).map((u) => u.username)}
                  getStreamStats={getScreenShareStats}
                  laserPoints={laserPoints.filter((pt) => pt.presenterId === currentUser?.id)}
                  onSendLaser={currentUser?.id ? (x, y) => sendScreenShareLaser(currentUser.id, x, y) : undefined}
                  annotateLabel={t(language, 'annotateScreen')}
                  clearAnnotateLabel={t(language, 'clearAnnotations')}
                />
                <button type="button" onClick={() => setIsMultiStreamGrid(false)} className="absolute bottom-2.5 left-2.5 z-20 px-2.5 py-1 rounded-lg bg-black/70 hover:bg-indigo-600/80 border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1 opacity-85 group-hover:opacity-100 transition">
                  <Focus className="w-3 h-3" />
                  <span>Odakla</span>
                </button>
              </div>
            )}
            {localCamActive && webcamStream && (
              <div className="relative min-h-[220px] rounded-2xl overflow-hidden border border-white/10 bg-black/50 group">
                <VoiceStreamPlayer stream={webcamStream} title={`${currentUser?.username || 'Sen'} (Kamera)`} isLocalStream viewerNames={usersInRoom.filter((u) => u.id !== currentUser?.id).map((u) => u.username)} />
              </div>
            )}
            {remoteEntries.slice(0, Math.max(0, maxRemoteSlots)).map(([uid, stream]) => {
              const presenter = onlineUsers.find((u) => u.id === uid);
              return (
                <div key={uid} className="relative min-h-[220px] rounded-2xl overflow-hidden border border-white/10 bg-black/50 group">
                  <VoiceStreamPlayer
                    stream={stream}
                    title={`${presenter?.username || 'Kullanıcı'} (Ekran Yayını)`}
                    channelId={activeChannel.id}
                    presenterId={uid}
                    viewerNames={usersInRoom.filter((u) => u.id !== uid).map((u) => u.username)}
                    canSelectQuality
                    selectedQuality={viewerQualityByPresenter[uid] || ((typeof window !== 'undefined' && (localStorage.getItem('cakma_default_viewer_quality') as ViewerStreamQuality)) || 'auto')}
                    onSelectQuality={(q) => { setViewerQualityByPresenter((prev) => ({ ...prev, [uid]: q })); requestScreenShareQuality(uid, q); }}
                    getStreamStats={getScreenShareStats}
                    laserPoints={laserPoints.filter((pt) => pt.presenterId === uid)}
                    onSendLaser={(x, y) => sendScreenShareLaser(uid, x, y)}
                    annotateLabel={t(language, 'annotateScreen')}
                    clearAnnotateLabel={t(language, 'clearAnnotations')}
                  />
                  <button type="button" onClick={() => { setSelectedScreenPresenterId(uid); setIsMultiStreamGrid(false); }} className="absolute bottom-2.5 left-2.5 z-20 px-2.5 py-1 rounded-lg bg-black/70 hover:bg-indigo-600/80 border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1 opacity-85 group-hover:opacity-100 transition">
                    <Focus className="w-3 h-3" />
                    <span>Odakla</span>
                  </button>
                </div>
              );
            })}
          </div>
          {totalActiveStreams > 4 && (
            <div className="text-[11px] text-white/55 text-center shrink-0">
              2×2 ızgara ilk 4 yayını gösterir ({totalActiveStreams - 4} diğer yayın için tek odak seçebilirsiniz).
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 w-full min-h-[260px] rounded-2xl overflow-hidden border border-white/10 bg-black/50 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.8)]">
          {isScreenSharing && screenStream ? (
            <VoiceStreamPlayer
              stream={screenStream}
              title={`${currentUser?.username || 'Sen'} (Ekran Yayını)`}
              channelId={activeChannel.id}
              presenterId={currentUser?.id}
              isLocalStream
              viewerNames={usersInRoom.filter((u) => u.id !== currentUser?.id).map((u) => u.username)}
              isFocused={isScreenFocused}
              onToggleFocus={() => setIsScreenFocused((p) => !p)}
              getStreamStats={getScreenShareStats}
              laserPoints={laserPoints.filter((pt) => pt.presenterId === currentUser?.id)}
              onSendLaser={currentUser?.id ? (x, y) => sendScreenShareLaser(currentUser.id, x, y) : undefined}
              annotateLabel={t(language, 'annotateScreen')}
              clearAnnotateLabel={t(language, 'clearAnnotations')}
            />
          ) : activeRemoteStreamEntry ? (
            <VoiceStreamPlayer
              stream={activeRemoteStreamEntry[1]}
              title={`${activePresenter?.username || 'Kullanıcı'} (Ekran Yayını)`}
              channelId={activeChannel.id}
              presenterId={activeRemoteStreamEntry[0]}
              viewerNames={usersInRoom.filter((u) => u.id !== activeRemoteStreamEntry[0]).map((u) => u.username)}
              isFocused={isScreenFocused}
              onToggleFocus={() => setIsScreenFocused((p) => !p)}
              canSelectQuality
              selectedQuality={viewerQualityByPresenter[activeRemoteStreamEntry[0]] || ((typeof window !== 'undefined' && (localStorage.getItem('cakma_default_viewer_quality') as ViewerStreamQuality)) || 'auto')}
              onSelectQuality={(q) => { const pid = activeRemoteStreamEntry[0]; setViewerQualityByPresenter((prev) => ({ ...prev, [pid]: q })); requestScreenShareQuality(pid, q); }}
              getStreamStats={getScreenShareStats}
              laserPoints={laserPoints.filter((pt) => pt.presenterId === activeRemoteStreamEntry[0])}
              onSendLaser={(x, y) => sendScreenShareLaser(activeRemoteStreamEntry[0], x, y)}
              annotateLabel={t(language, 'annotateScreen')}
              clearAnnotateLabel={t(language, 'clearAnnotations')}
            />
          ) : null}
        </div>
      )}

      {!isScreenFocused && (
        <div className="shrink-0 flex items-center justify-center gap-2.5 overflow-x-auto py-1 px-2 no-scrollbar">
          {usersInRoom.map((user) => {
            const isThisMe = user.id === currentUser?.id;
            const speaking = isThisMe ? isSpeaking : user.isSpeaking;
            const muted = isThisMe ? isMuted : user.isMuted;
            const deafened = isThisMe ? isDeafened : user.isDeafened;
            const isPresenter = (isThisMe && isScreenSharing) || (!isThisMe && activePresenter?.id === user.id);
            return (
              <div
                key={user.id}
                onContextMenu={(e) => onOpenUserContextMenu(e, user)}
                className={`flex items-center gap-2.5 shrink-0 px-3 py-2 rounded-2xl border backdrop-blur-xl transition-all duration-200 cursor-context-menu ${speaking ? 'bg-emerald-500/15 border-emerald-400/50 shadow-[0_0_20px_rgba(52,211,153,0.2)]' : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.07]'}`}
              >
                <div className="relative shrink-0">
                  <div className={`w-10 h-10 rounded-full bg-white/10 flex items-center justify-center overflow-hidden transition-all duration-200 ${speaking ? 'ring-2 ring-emerald-400' : 'ring-1 ring-white/15'}`}>
                    <AvatarView avatar={user.avatar} alt={user.username} fallback="👤" className="w-full h-full object-cover" />
                  </div>
                  {muted && <div className="absolute -bottom-1 -right-1 bg-rose-500 text-white p-0.5 rounded-full border border-black/60 shadow"><MicOff className="w-2.5 h-2.5" /></div>}
                  {!muted && deafened && <div className="absolute -bottom-1 -right-1 bg-rose-500 text-white p-0.5 rounded-full border border-black/60 shadow"><VolumeX className="w-2.5 h-2.5" /></div>}
                </div>
                <div className="min-w-0 pr-1">
                  <div className="text-xs font-semibold text-white/95 max-w-[130px] truncate flex items-center gap-1.5">
                    <span className="truncate">{user.username}</span>
                    {isThisMe && <span className="text-[10px] text-white/45 font-normal">(Sen)</span>}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {isPresenter ? (
                      <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
                        Yayında
                      </span>
                    ) : speaking ? (
                      <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-medium">
                        <AudioSpectrumBar isSpeaking={true} isMuted={muted} />
                        <span>Konuşuyor</span>
                      </span>
                    ) : muted ? (
                      <span className="text-[10px] text-rose-400/80">Mikrofon Kapalı</span>
                    ) : (
                      <span className="text-[10px] text-white/40">Dinliyor</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
