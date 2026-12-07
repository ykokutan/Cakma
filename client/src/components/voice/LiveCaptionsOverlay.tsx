import React, { useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { downloadTextFile } from '../../utils/chatExportAndFilters';
import { formatDigestAsMarkdown, summarizeConversationLocally } from '../../utils/clientSummarizer';
import { appToast } from '../../utils/appDialogs';
import { t } from '../../utils/i18n';
import { type CaptionLangCode, formatCaptionBadge, formatCaptionTranscriptMarkdown } from '../../utils/liveCaptionHelpers';
import { isSupportedCaptionLang, useLiveCaptionsEngine } from '../../hooks/useLiveCaptionsEngine';

interface LiveCaptionsOverlayProps {
  enabled: boolean;
  channelId?: string | null;
  channelName?: string;
  activeStream?: MediaStream | null;
  streamLabel?: string;
  hasActiveStream?: boolean;
  onPostMeetingSummary?: (markdown: string) => void;
  onClose?: () => void;
}

const BROWSER_LANG_CHOICES: Array<{ code: CaptionLangCode; label: string }> = [
  { code: 'tr', label: 'TR' },
  { code: 'en', label: 'EN' },
  { code: 'de', label: 'DE' },
  { code: 'ru', label: 'RU' },
  { code: 'fr', label: 'FR' },
];

const TARGET_CHOICES: Array<{ code: 'off' | CaptionLangCode; label: string }> = [
  { code: 'off', label: 'Çeviri Yok' },
  { code: 'tr', label: '→ TR' },
  { code: 'en', label: '→ EN' },
  { code: 'de', label: '→ DE' },
  { code: 'ru', label: '→ RU' },
  { code: 'fr', label: '→ FR' },
];

export const LiveCaptionsOverlay: React.FC<LiveCaptionsOverlayProps> = ({
  enabled,
  channelId,
  channelName,
  activeStream,
  streamLabel,
  hasActiveStream = false,
  onPostMeetingSummary,
  onClose,
}) => {
  const { currentUser, language } = useAuth();
  const { socket } = useWorkspace();
  const currentUserName = (typeof currentUser === 'string' ? currentUser : currentUser?.username)?.trim() || 'Kullanıcı';
  const defaultUiLang: CaptionLangCode = isSupportedCaptionLang(language) ? language : 'tr';
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const engine = useLiveCaptionsEngine({
    enabled,
    socket,
    channelId,
    activeStream,
    streamLabel,
    hasActiveStream,
    currentUserName,
    defaultUiLang,
  });

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [engine.captions.length, engine.interimText, engine.vadActive]);

  if (!enabled) return null;

  const handleSelectEngine = (mode: 'whisper' | 'browser') => {
    engine.setEngineMode(mode);
    engine.setInterimText('');
    engine.setVadActive(false);
    engine.setErrorMsg('');
    engine.setIsListening(false);
    engine.setDetectedLangBadge(mode === 'whisper' ? 'auto' : engine.browserLang);
  };

  const handleSelectSource = (mode: 'mic' | 'stream') => {
    if (mode === 'stream' && !hasActiveStream) return;
    engine.setSourceMode(mode);
    engine.setInterimText('');
    engine.setVadActive(false);
  };

  const handleExportTranscript = () => {
    if (engine.captions.length === 0) return;
    const md = formatCaptionTranscriptMarkdown(channelName || 'ses-odasi', engine.captions);
    const safeName = (channelName || 'ses-odasi').replace(/[^a-zA-Z0-9_-]+/g, '-');
    downloadTextFile(`canli-altyazi-${safeName}-${Date.now()}.md`, md, 'text/markdown');
  };

  const handleGenerateMeetingNotes = () => {
    if (engine.captions.length === 0) return;
    const digest = summarizeConversationLocally(
      engine.captions.map((c) => ({
        author: c.author || (c.source === 'stream' ? 'Yayın' : 'Konuşmacı'),
        content: c.translatedText || c.text,
        timestamp: c.time,
      })),
      { channelName: channelName || 'Ses Odası' }
    );
    const md = formatDigestAsMarkdown(digest, `${channelName || 'Ses Odası'} — Toplantı Notları`);
    if (onPostMeetingSummary) {
      onPostMeetingSummary(md);
      appToast('Sesli toplantı özeti oda sohbetine gönderildi!', 'success');
    } else {
      downloadTextFile(`toplanti-ozeti-${Date.now()}.md`, md, 'text/markdown');
    }
  };

  const indicatorActive = engine.engineMode === 'whisper' ? engine.modelStatus === 'ready' : engine.isListening;

  return (
    <div className="pointer-events-auto mx-auto mb-3 w-full max-w-3xl rounded-2xl border border-white/10 bg-zinc-950/90 p-3 shadow-2xl backdrop-blur-xl">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <span className={`h-2 w-2 rounded-full ${indicatorActive ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'}`} />
            {t(language, 'liveCaptions')}
          </span>

          <div className="flex items-center rounded-lg border border-white/10 bg-black/40 p-0.5 text-[11px]">
            <button type="button" onClick={() => handleSelectEngine('whisper')} title="İstemci içinde çok dilli Whisper AI ile konuşulan dili otomatik algılar" className={`rounded-md px-2 py-0.5 transition ${engine.engineMode === 'whisper' ? 'bg-emerald-600 text-white shadow' : 'text-zinc-300 hover:text-white'}`}>
              🤖 AI Oto
            </button>
            <button type="button" onClick={() => handleSelectEngine('browser')} title="Hızlı tarayıcı konuşma tanıma motorunu kullan" className={`rounded-md px-2 py-0.5 transition ${engine.engineMode === 'browser' ? 'bg-emerald-600 text-white shadow' : 'text-zinc-300 hover:text-white'}`}>
              ⚡ Tarayıcı
            </button>
          </div>

          <div className="flex items-center rounded-lg border border-white/10 bg-black/40 p-0.5 text-[11px]">
            <button type="button" onClick={() => handleSelectSource('mic')} className={`rounded-md px-2 py-0.5 transition ${engine.effectiveSourceMode === 'mic' ? 'bg-indigo-600 text-white shadow' : 'text-zinc-300 hover:text-white'}`}>
              🎤 Mikrofon
            </button>
            <button
              type="button"
              disabled={!hasActiveStream}
              onClick={() => handleSelectSource('stream')}
              title={hasActiveStream ? `Aktif yayın (${streamLabel || 'Ekran/Oyun'}) sesini altyazıya çevir` : 'Aktif ekran/oyun yayını yok'}
              className={`rounded-md px-2 py-0.5 transition ${engine.effectiveSourceMode === 'stream' ? 'bg-indigo-600 text-white shadow' : 'text-zinc-300 hover:text-white disabled:cursor-not-allowed disabled:opacity-40'}`}
            >
              🎮 Yayın Sesi
            </button>
          </div>

          {engine.engineMode === 'whisper' ? (
            <span className="rounded border border-indigo-400/30 bg-indigo-500/20 px-2 py-0.5 text-[11px] font-medium text-indigo-200" title="Konuşulan dil doğrudan sesten otomatik algılanır">
              Oto ({engine.detectedLangBadge.toUpperCase()})
            </span>
          ) : (
            <select aria-label="Konuşulan dil (Tarayıcı)" value={engine.browserLang} onChange={(e) => engine.setBrowserLang(e.target.value as CaptionLangCode)} className="rounded-lg border border-white/15 bg-zinc-900 px-1.5 py-0.5 text-[11px] font-medium text-zinc-100 outline-none focus:border-indigo-400" title="Tarayıcı tanıma dilini seçin">
              {BROWSER_LANG_CHOICES.map((choice) => <option key={choice.code} value={choice.code}>{choice.label}</option>)}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <label className="sr-only" htmlFor="live-captions-target-lang">Hedef Çeviri Dili</label>
          <select id="live-captions-target-lang" value={engine.translateTarget} onChange={(e) => engine.setTranslateTarget(e.target.value as 'off' | CaptionLangCode)} className="rounded-lg border border-white/15 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-100 outline-none focus:border-indigo-400" title="Çevrilecek hedef dili seçin">
            {TARGET_CHOICES.map((choice) => <option key={choice.code} value={choice.code}>{choice.label}</option>)}
          </select>
          <button type="button" onClick={handleGenerateMeetingNotes} disabled={engine.captions.length === 0} className="rounded-lg border border-indigo-400/35 bg-indigo-500/20 px-2 py-1 text-[11px] font-semibold text-indigo-200 transition hover:bg-indigo-500/30 disabled:opacity-40" title="Konuşmalardan özet çıkar ve oda sohbetine toplantı tutanağı gönder">
            📝 Özet
          </button>
          <button type="button" onClick={handleExportTranscript} disabled={engine.captions.length === 0} className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-40" title="Altyazı geçmişini Markdown (.md) olarak indir">
            ⬇ .md
          </button>
          <button type="button" onClick={() => engine.setCaptions([])} disabled={engine.captions.length === 0} className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-40" title="Altyazı geçmişini temizle">
            Temizle
          </button>
          {onClose && (
            <button type="button" onClick={onClose} className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-zinc-300 transition hover:bg-rose-500/20 hover:text-rose-200" title="Canlı altyazıyı kapat">
              ✕
            </button>
          )}
        </div>
      </div>

      {engine.engineMode === 'whisper' && engine.modelStatus === 'loading' && (
        <div className="mb-2 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5">
          <div className="mb-1 flex items-center justify-between text-[11px] text-indigo-200">
            <span>AI Dil Modeli hazırlanıyor... %{engine.modelProgress} — ilk seferde indirilir, sonra önbellekten açılır</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/40">
            <div className="h-full rounded-full bg-indigo-400 transition-all duration-300" style={{ width: `${Math.min(100, Math.max(5, engine.modelProgress))}%` }} />
          </div>
        </div>
      )}

      {engine.errorMsg && (
        <div className="mb-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
          {engine.errorMsg}
        </div>
      )}

      <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1 text-sm">
        {engine.captions.length === 0 && !engine.interimText && !engine.vadActive && (
          <p className="py-2 text-center text-xs text-zinc-400">
            {engine.engineMode === 'whisper'
              ? 'Konuşma veya yayın sesi bekleniyor... Çok dilli AI sesi doğrudan çözümler ve dili otomatik algılar.'
              : 'Tarayıcı konuşma tanıma aktif... Seçili dilde konuşma bekleniyor.'}
          </p>
        )}

        {engine.captions.map((entry) => (
          <div key={entry.id} className="rounded-lg border border-white/5 bg-white/[0.03] px-2.5 py-1.5">
            <div className="mb-0.5 flex items-center justify-between gap-2 text-[11px] text-zinc-400">
              <div className="flex items-center gap-1.5">
                <span className={`font-semibold ${entry.source === 'stream' ? 'text-emerald-300' : 'text-indigo-300'}`}>
                  {formatCaptionBadge(entry)}
                </span>
                <span className="rounded bg-white/5 px-1.5 py-0.2 text-[10px] uppercase text-zinc-300">
                  {entry.sourceLang}
                  {entry.translatedText && entry.targetLang ? ` → ${entry.targetLang}` : ''}
                </span>
              </div>
              <span className="tabular-nums text-[10px] text-zinc-500">{entry.time}</span>
            </div>
            {entry.translatedText ? (
              <div>
                <p className="text-[13px] font-medium leading-snug text-white">{entry.translatedText}</p>
                <p className="mt-0.5 text-[11px] italic text-zinc-400">{entry.text}</p>
              </div>
            ) : (
              <p className="text-[13px] leading-snug text-zinc-100">{entry.text}</p>
            )}
          </div>
        ))}

        {engine.engineMode === 'whisper' && engine.vadActive && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-200">
            <span className="h-2 w-2 animate-ping rounded-full bg-emerald-400" />
            <span>Dinleniyor / Konuşma algılandı...</span>
          </div>
        )}

        {engine.engineMode === 'browser' && engine.interimText && (
          <div className="rounded-lg border border-indigo-400/20 bg-indigo-500/10 px-2.5 py-1.5">
            <div className="mb-0.5 flex items-center gap-1.5 text-[10px] text-indigo-300">
              <span>{formatCaptionBadge({ source: engine.effectiveSourceMode === 'stream' ? 'stream' : 'user', author: currentUserName, sourceLabel: engine.effectiveSourceMode === 'stream' ? streamLabel : undefined })}</span>
              <span className="rounded bg-indigo-500/20 px-1 uppercase">{engine.browserLang}</span>
            </div>
            <p className="text-xs italic text-zinc-200">{engine.interimText}...</p>
          </div>
        )}

        <div ref={listEndRef} />
      </div>
    </div>
  );
};

export default LiveCaptionsOverlay;
