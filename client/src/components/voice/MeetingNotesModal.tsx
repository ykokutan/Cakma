import React, { useEffect, useRef, useState } from 'react';
import { FileText, Mic, Square, Send, Sparkles, X, ShieldAlert, Loader2, Captions, Download } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useVoice } from '../../context/VoiceContext';
import { transcribeVoiceNoteUrl } from '../../utils/voiceNoteTranscriber';
import { getLiveCaptionCount, getLiveCaptionTranscript } from '../../utils/liveCaptionBus';
import { downloadTextFile } from '../../utils/chatExportAndFilters';
import { authFetch } from '../../utils/authFetch';
import { appToast } from '../../utils/appDialogs';
import type { User } from '../../types';

interface MeetingNotesModalProps {
  isOpen: boolean;
  onClose: () => void;
  channelId: string;
  channelName: string;
  participants: User[];
}

export const MeetingNotesModal: React.FC<MeetingNotesModalProps> = ({
  isOpen,
  onClose,
  channelId,
  channelName,
  participants,
}) => {
  const { currentServerHost } = useAuth();
  const { sendMessage } = useChat();
  const { setMeetingNotesState, remoteScreenStreams } = useVoice();
  const [status, setStatus] = useState<'idle' | 'recording' | 'transcribing' | 'summarizing' | 'ready'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [markdown, setMarkdown] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const ownStreamRef = useRef<MediaStream | null>(null);
  const mixCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  const cleanupRecordingResources = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    recorderRef.current = null;
    ownStreamRef.current?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {}
    });
    ownStreamRef.current = null;
    if (mixCtxRef.current) {
      mixCtxRef.current.close().catch(() => {});
      mixCtxRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cleanupRecordingResources();
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
      if (channelId) {
        setMeetingNotesState(channelId, false);
      }
    };
  }, [channelId, setMeetingNotesState]);

  if (!isOpen) return null;

  const generateNotesFromTranscript = async (rawTranscript: string) => {
    const clean = rawTranscript.trim();
    if (!clean) {
      setErrorMsg('Ses dökümü boş çıktı. Dilerseniz metni elle yazıp özetleyebilirsiniz.');
      setStatus('ready');
      return;
    }
    setStatus('summarizing');
    try {
      const resp = await authFetch(currentServerHost, '/api/chat/meeting-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: clean,
          channelName,
          participants: participants.map((p) => p.username),
        }),
      });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.ok && typeof data.markdown === 'string') {
        setMarkdown(data.markdown);
      } else {
        setMarkdown(`### 📋 ${channelName} — Toplantı Notu\n\n${clean}`);
      }
      setStatus('ready');
    } catch {
      setMarkdown(`### 📋 ${channelName} — Toplantı Notu\n\n${clean}`);
      setStatus('ready');
    }
  };

  const handleStart = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Bu cihaz sesli toplantı kaydını desteklemiyor.');
      return;
    }
    setErrorMsg(null);
    setMarkdown('');
    setElapsedSec(0);
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }

    try {
      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      ownStreamRef.current = micStream;

      const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext!;
      const mixCtx = new AudioCtx();
      mixCtxRef.current = mixCtx;
      const dest = mixCtx.createMediaStreamDestination();
      const micSource = mixCtx.createMediaStreamSource(micStream);
      micSource.connect(dest);

      remoteScreenStreams.forEach((ms) => {
        if (ms.getAudioTracks().length > 0) {
          try {
            mixCtx.createMediaStreamSource(ms).connect(dest);
          } catch {}
        }
      });

      const chunks: Blob[] = [];
      const rec = new MediaRecorder(dest.stream);
      recorderRef.current = rec;
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        setMeetingNotesState(channelId, false);
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        blobUrlRef.current = url;
        void (async () => {
          setStatus('transcribing');
          try {
            const sttText = await transcribeVoiceNoteUrl(url);
            setTranscript(sttText);
            await generateNotesFromTranscript(sttText);
          } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'Konuşma metne dökülemedi.');
            setStatus('ready');
          }
        })();
      };

      setMeetingNotesState(channelId, true);
      rec.start(500);
      setStatus('recording');
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => {
          const next = prev + 1;
          if (next >= 180) {
            handleStop();
          }
          return next;
        });
      }, 1000);
    } catch (err: unknown) {
      cleanupRecordingResources();
      setMeetingNotesState(channelId, false);
      setErrorMsg(err instanceof Error ? err.message : 'Mikrofon izni alınamadı.');
    }
  };

  const handleStop = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    ownStreamRef.current?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {}
    });
    ownStreamRef.current = null;
    if (mixCtxRef.current) {
      mixCtxRef.current.close().catch(() => {});
      mixCtxRef.current = null;
    }
  };

  const handleSendToChat = () => {
    const out = (markdown || transcript).trim();
    if (!out) return;
    sendMessage(out);
    appToast('Toplantı notu sohbet kanalına gönderildi!', 'success');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div
        className="w-full max-w-xl rounded-3xl border border-white/15 bg-[#121520] p-5 text-white shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-rose-500/20 border border-rose-400/30 text-rose-300 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Ortak Onaylı Toplantı Notu Çıkarıcı</h3>
              <p className="text-[11px] text-white/55">
                #{channelName} ({participants.length} katılımcı)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              cleanupRecordingResources();
              setMeetingNotesState(channelId, false);
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/70 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3.5 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-400/25 flex items-start gap-2.5 text-xs text-amber-100/90">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Kayıt başlatıldığında odadaki tüm katılımcılara canlı uyarı bandı gösterilir. Ses kaydı sunucuda saklanmaz; özet oluşturulduktan hemen sonra temizlenir.
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.04] border border-white/10">
          {status === 'recording' ? (
            <>
              <div className="flex items-center gap-2 text-xs font-bold text-rose-300">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                <span>Kaydediliyor... ({elapsedSec}s / 180s)</span>
              </div>
              <button
                type="button"
                onClick={handleStop}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold flex items-center gap-1.5 transition"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Kaydı Bitir ve Not Çıkar</span>
              </button>
            </>
          ) : status === 'transcribing' || status === 'summarizing' ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>
                {status === 'transcribing'
                  ? 'Konuşma metne dökülüyor...'
                  : 'Toplantı notu & aksiyon maddeleri oluşturuluyor...'}
              </span>
            </div>
          ) : (
            <>
              <span className="text-xs text-white/65">
                {status === 'ready' ? 'Not hazır! Aşağıdan düzenleyebilir veya paylaşabilirsiniz.' : 'Başlatmak için tıklayın.'}
              </span>
              <button
                type="button"
                onClick={() => void handleStart()}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold flex items-center gap-1.5 transition"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>{status === 'ready' ? 'Yeni Kayıt Başlat' : 'Ortak Kaydı Başlat'}</span>
              </button>
            </>
          )}
        </div>

        {errorMsg && (
          <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/55">
            <span>Döküm Metni</span>
            <div className="flex items-center gap-3">
              {getLiveCaptionCount(channelId) > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const imported = getLiveCaptionTranscript(channelId);
                    if (!imported) return;
                    setTranscript((prev) => (prev.trim() ? `${prev.trim()}\n${imported}` : imported));
                    appToast(`${getLiveCaptionCount(channelId)} canlı altyazı satırı döküme aktarıldı.`, 'info');
                  }}
                  className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-semibold"
                >
                  <Captions className="w-3 h-3" />
                  <span>Canlı Altyazıları Aktar ({getLiveCaptionCount(channelId)})</span>
                </button>
              )}
              <button
                type="button"
                disabled={!transcript.trim() || status === 'summarizing'}
                onClick={() => void generateNotesFromTranscript(transcript)}
                className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 disabled:opacity-40 font-semibold"
              >
                <Sparkles className="w-3 h-3" />
                <span>Metinden Not Üret</span>
              </button>
            </div>
          </div>
          <textarea
            rows={3}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Ses dökümü burada görünür; isterseniz el ile not da yazabilirsiniz..."
            className="w-full p-2.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white/90 outline-none focus:border-cyan-400 resize-none"
          />
        </div>

        {markdown && (
          <div className="space-y-2">
            <label className="block text-[11px] font-semibold text-emerald-300">
              Oluşturulan Markdown Toplantı Notu
            </label>
            <textarea
              rows={6}
              value={markdown}
              onChange={(e) => setMarkdown(e.target.value)}
              className="w-full p-3 rounded-xl bg-black/50 border border-emerald-400/25 text-xs font-mono text-white/90 outline-none focus:border-emerald-400 resize-y"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={!(markdown || transcript).trim()}
            onClick={() => {
              const out = (markdown || transcript).trim();
              if (!out) return;
              downloadTextFile(`toplanti-${channelName || 'oda'}.md`, out, 'text/markdown;charset=utf-8');
            }}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-emerald-300" />
            <span>Markdown İndir</span>
          </button>
          <button
            type="button"
            onClick={() => {
              cleanupRecordingResources();
              setMeetingNotesState(channelId, false);
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white/80"
          >
            Kapat
          </button>
          <button
            type="button"
            disabled={!(markdown || transcript).trim()}
            onClick={handleSendToChat}
            className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-xs font-bold text-white flex items-center gap-1.5 transition"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Sohbet Kanalına Gönder</span>
          </button>
        </div>
      </div>
    </div>
  );
};
