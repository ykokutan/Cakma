import { useCallback, useEffect, useRef, useState } from 'react';
import { pushLiveCaptionEntry } from '../utils/liveCaptionBus';
import {
  type CaptionLangCode,
  type CaptionSourceType,
  type LiveCaptionEntry,
  cleanWhisperTranscript,
  computeAudioRms,
  detectSpokenLangHint,
  downsampleTo16kHz,
  shouldTranslateCaption,
  translateCaptionClientSide,
} from '../utils/liveCaptionHelpers';
import type { Socket } from 'socket.io-client';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionInstanceLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: (track?: MediaStreamTrack) => void;
  stop: () => void;
}

type SpeechRecognitionCtorLike = new () => SpeechRecognitionInstanceLike;

interface ReceivedVoiceCaptionPayload {
  id?: string;
  channelId?: string;
  author?: string;
  source?: CaptionSourceType;
  sourceLabel?: string;
  text: string;
  translatedText?: string;
  sourceLang?: string;
  targetLang?: string | null;
  time?: string;
}

type WhisperWorkerResponse =
  | { type: 'progress'; progress: number; status: string; file?: string }
  | { type: 'ready' }
  | { type: 'result'; id: string; text: string }
  | { type: 'error'; id?: string; message: string };

const LANG_MAP: Record<CaptionLangCode, string> = {
  tr: 'tr-TR',
  en: 'en-US',
  de: 'de-DE',
  ru: 'ru-RU',
  fr: 'fr-FR',
};

const SUPPORTED_LANG_CODES = new Set<CaptionLangCode>(['tr', 'en', 'de', 'ru', 'fr']);
const MAX_CAPTIONS = 60;
const VAD_RMS_THRESHOLD = 0.012;
const VAD_SILENCE_FLUSH_MS = 650;
const VAD_MIN_SPEECH_MS = 350;
const VAD_MAX_SPEECH_MS = 4500;

export function isSupportedCaptionLang(lang: string | null | undefined): lang is CaptionLangCode {
  if (!lang) return false;
  return SUPPORTED_LANG_CODES.has(lang.toLowerCase() as CaptionLangCode);
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtorLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtorLike;
    webkitSpeechRecognition?: SpeechRecognitionCtorLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function getAudioContextCtor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return win.AudioContext || win.webkitAudioContext || null;
}

interface UseLiveCaptionsEngineParams {
  enabled: boolean;
  socket: Socket | null;
  channelId?: string | null;
  activeStream?: MediaStream | null;
  streamLabel?: string;
  hasActiveStream: boolean;
  currentUserName: string;
  defaultUiLang: CaptionLangCode;
}

export function useLiveCaptionsEngine({
  enabled,
  socket,
  channelId,
  activeStream,
  streamLabel,
  hasActiveStream,
  currentUserName,
  defaultUiLang,
}: UseLiveCaptionsEngineParams) {
  const [engineMode, setEngineMode] = useState<'whisper' | 'browser'>('whisper');
  const [sourceMode, setSourceMode] = useState<'mic' | 'stream'>('mic');
  const [browserLang, setBrowserLang] = useState<CaptionLangCode>(defaultUiLang);
  const [detectedLangBadge, setDetectedLangBadge] = useState<string>('auto');
  const [translateTarget, setTranslateTarget] = useState<'off' | CaptionLangCode>(defaultUiLang);
  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [modelProgress, setModelProgress] = useState(0);
  const [vadActive, setVadActive] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [captions, setCaptions] = useState<LiveCaptionEntry[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [isListening, setIsListening] = useState(false);

  const effectiveSourceMode: 'mic' | 'stream' = hasActiveStream && sourceMode === 'stream' ? 'stream' : 'mic';

  const targetRef = useRef(translateTarget);
  const browserLangRef = useRef(browserLang);
  const sourceModeRef = useRef(effectiveSourceMode);
  const streamLabelRef = useRef(streamLabel);
  const channelIdRef = useRef(channelId);
  const currentUserRef = useRef(currentUserName);
  const modelStatusRef = useRef(modelStatus);
  const isProcessingRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());

  targetRef.current = translateTarget;
  browserLangRef.current = browserLang;
  sourceModeRef.current = effectiveSourceMode;
  streamLabelRef.current = streamLabel;
  channelIdRef.current = channelId;
  currentUserRef.current = currentUserName;
  modelStatusRef.current = modelStatus;

  const appendCaptionEntry = useCallback((entry: LiveCaptionEntry) => {
    seenIdsRef.current.add(entry.id);
    if (seenIdsRef.current.size > 200) {
      const oldest = seenIdsRef.current.values().next().value;
      if (oldest !== undefined) seenIdsRef.current.delete(oldest);
    }
    pushLiveCaptionEntry(channelIdRef.current || 'global', entry);
    setCaptions((prev) => [...prev.slice(-(MAX_CAPTIONS - 1)), entry]);
  }, []);

  useEffect(() => {
    if (!enabled || !socket) return;
    let mounted = true;
    const handleRemoteCaption = async (payload: ReceivedVoiceCaptionPayload) => {
      if (!mounted || !payload || !payload.text) return;
      if (payload.channelId && channelIdRef.current && payload.channelId !== channelIdRef.current) return;
      const incomingId = payload.id || `remote-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      if (seenIdsRef.current.has(incomingId)) return;

      const time = payload.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const localTarget = targetRef.current;
      const hint = detectSpokenLangHint(payload.text);
      const initialLang = (payload.sourceLang || hint || 'auto').toLowerCase();
      const hasMatchingTranslation = localTarget !== 'off' && Boolean(payload.translatedText) && payload.targetLang === localTarget;

      appendCaptionEntry({
        id: incomingId,
        time,
        author: payload.author || 'Kullanıcı',
        source: payload.source === 'stream' ? 'stream' : 'user',
        sourceLabel: payload.sourceLabel,
        text: payload.text,
        translatedText: hasMatchingTranslation ? payload.translatedText : undefined,
        sourceLang: initialLang,
        targetLang: localTarget === 'off' ? null : localTarget,
      });

      if (!hasMatchingTranslation && shouldTranslateCaption(payload.text, 'auto', localTarget)) {
        const res = await translateCaptionClientSide(payload.text, localTarget as CaptionLangCode);
        if (!mounted || !res) return;
        const resolvedLang = res.detectedLang || (initialLang !== 'auto' ? initialLang : 'auto');
        setCaptions((prev) => prev.map((item) => (item.id === incomingId ? { ...item, sourceLang: resolvedLang, translatedText: res.translatedText || undefined } : item)));
      }
    };
    socket.on('voice_caption_received', handleRemoteCaption);
    return () => {
      mounted = false;
      socket.off('voice_caption_received', handleRemoteCaption);
    };
  }, [enabled, socket, appendCaptionEntry]);

  useEffect(() => {
    if (!enabled || engineMode !== 'whisper') return;
    let cancelled = false;
    let worker: Worker | null = null;
    let audioContext: AudioContext | null = null;
    let sourceNode: MediaStreamAudioSourceNode | null = null;
    let processor: ScriptProcessorNode | null = null;
    let muteGain: GainNode | null = null;
    let ownedStream: MediaStream | null = null;

    const finalizeTranscription = (entryId: string, cleanedText: string) => {
      const hint = detectSpokenLangHint(cleanedText);
      const initialLang = hint || 'auto';
      const target = targetRef.current;
      const sourceType: CaptionSourceType = sourceModeRef.current === 'stream' ? 'stream' : 'user';
      const cleanStreamLabel = sourceType === 'stream' ? String(streamLabelRef.current || '').trim() || undefined : undefined;
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      appendCaptionEntry({
        id: entryId,
        time,
        author: currentUserRef.current,
        source: sourceType,
        sourceLabel: cleanStreamLabel,
        text: cleanedText,
        sourceLang: initialLang,
        targetLang: target === 'off' ? null : target,
      });

      void (async () => {
        let resolvedLang = initialLang;
        let translatedText: string | undefined;
        if (shouldTranslateCaption(cleanedText, 'auto', target)) {
          const res = await translateCaptionClientSide(cleanedText, target as CaptionLangCode);
          if (cancelled) return;
          if (res) {
            resolvedLang = res.detectedLang || initialLang;
            translatedText = res.translatedText || undefined;
          }
        }
        if (cancelled) return;
        setDetectedLangBadge(resolvedLang);
        setCaptions((prev) => prev.map((item) => (item.id === entryId ? { ...item, sourceLang: resolvedLang, translatedText } : item)));
        if (socket && channelIdRef.current) {
          socket.emit('voice_caption_emit', {
            id: entryId,
            channelId: channelIdRef.current,
            source: sourceType,
            sourceLabel: cleanStreamLabel,
            text: cleanedText,
            translatedText,
            sourceLang: resolvedLang,
            targetLang: target === 'off' ? null : target,
            time,
          });
        }
      })();
    };

    try {
      worker = new Worker(new URL('../workers/whisperCaptionWorker.ts', import.meta.url), { type: 'module' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Worker başlatılamadı';
      Promise.resolve().then(() => { if (!cancelled) { setModelStatus('error'); setErrorMsg(`AI Altyazı Worker hatası: ${msg}`); } });
      return;
    }

    worker.onmessage = (event: MessageEvent<WhisperWorkerResponse>) => {
      if (cancelled || !event.data) return;
      const msg = event.data;
      if (msg.type === 'progress') {
        setModelStatus('loading');
        setModelProgress((prev) => (msg.progress > prev ? msg.progress : prev));
      } else if (msg.type === 'ready') {
        setModelStatus('ready');
        setModelProgress(100);
        setErrorMsg('');
        setIsListening(true);
      } else if (msg.type === 'error') {
        isProcessingRef.current = false;
        setVadActive(false);
        if (modelStatusRef.current !== 'ready') { setModelStatus('error'); setIsListening(false); }
        setErrorMsg(`AI Altyazı hatası: ${msg.message}`);
      } else if (msg.type === 'result') {
        isProcessingRef.current = false;
        setVadActive(false);
        const cleaned = cleanWhisperTranscript(msg.text || '');
        if (cleaned) finalizeTranscription(msg.id, cleaned);
      }
    };

    Promise.resolve().then(() => { if (!cancelled) { setModelStatus('loading'); setModelProgress(0); setErrorMsg(''); } });
    worker.postMessage({ type: 'init' });

    const setupAudio = async () => {
      const AudioCtx = getAudioContextCtor();
      if (!AudioCtx) { setErrorMsg('Tarayıcı Web Audio API desteklemiyor.'); return; }
      let captureStream: MediaStream;
      try {
        if (effectiveSourceMode === 'stream' && activeStream?.getAudioTracks?.().length) {
          captureStream = new MediaStream([activeStream.getAudioTracks()[0]]);
        } else {
          if (!navigator.mediaDevices?.getUserMedia) { setErrorMsg('Mikrofon erişimi için güvenli bağlantı (HTTPS veya localhost) gerekiyor.'); return; }
          ownedStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
          captureStream = ownedStream;
        }
      } catch {
        if (!cancelled) setErrorMsg('Mikrofon veya yayın sesine erişilemedi.');
        return;
      }
      if (cancelled) { ownedStream?.getTracks().forEach((tr) => tr.stop()); return; }
      if (captureStream.getAudioTracks().length === 0) { setErrorMsg('Seçilen kaynakta ses izi (audio track) bulunamadı.'); return; }

      audioContext = new AudioCtx();
      if (audioContext.state === 'suspended') await audioContext.resume().catch(() => {});

      const sampleRate = audioContext.sampleRate || 48000;
      sourceNode = audioContext.createMediaStreamSource(captureStream);
      processor = audioContext.createScriptProcessor(4096, 1, 1);
      muteGain = audioContext.createGain();
      muteGain.gain.value = 0;
      sourceNode.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(audioContext.destination);

      let chunks: Float32Array[] = [];
      let speechMs = 0;
      let silenceMs = 0;
      let speechStarted = false;
      const frameMs = (4096 / sampleRate) * 1000;

      const flushBuffer = () => {
        const totalLength = chunks.reduce((acc, item) => acc + item.length, 0);
        const merged = new Float32Array(totalLength);
        let offset = 0;
        for (const piece of chunks) { merged.set(piece, offset); offset += piece.length; }
        chunks = []; speechMs = 0; silenceMs = 0; speechStarted = false;
        if (isProcessingRef.current || !worker) { setVadActive(false); return; }
        const pcm16k = downsampleTo16kHz(merged, sampleRate);
        if (pcm16k.length < 1600) { setVadActive(false); return; }
        isProcessingRef.current = true;
        const id = `w-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        worker.postMessage({ type: 'transcribe', id, audio: pcm16k, language: browserLangRef.current }, [pcm16k.buffer]);
      };

      processor.onaudioprocess = (audioEvent) => {
        if (cancelled || modelStatusRef.current !== 'ready') return;
        const copy = new Float32Array(audioEvent.inputBuffer.getChannelData(0));
        const rms = computeAudioRms(copy);
        if (rms >= VAD_RMS_THRESHOLD) {
          if (!speechStarted) { speechStarted = true; setVadActive(true); }
          chunks.push(copy); speechMs += frameMs; silenceMs = 0;
        } else if (speechStarted) {
          chunks.push(copy); silenceMs += frameMs;
        }
        if (speechStarted && ((silenceMs >= VAD_SILENCE_FLUSH_MS && speechMs >= VAD_MIN_SPEECH_MS) || speechMs >= VAD_MAX_SPEECH_MS)) {
          flushBuffer();
        }
      };
    };

    void setupAudio();
    return () => {
      cancelled = true;
      isProcessingRef.current = false;
      try { if (processor) { processor.onaudioprocess = null; processor.disconnect(); } } catch {}
      try { sourceNode?.disconnect(); } catch {}
      try { muteGain?.disconnect(); } catch {}
      if (audioContext) void audioContext.close().catch(() => {});
      ownedStream?.getTracks().forEach((track) => track.stop());
      worker?.terminate();
    };
  }, [enabled, engineMode, effectiveSourceMode, activeStream, socket, appendCaptionEntry]);

  useEffect(() => {
    if (!enabled || engineMode !== 'browser') return;
    const RecognitionCtor = getSpeechRecognitionCtor();
    if (!RecognitionCtor) {
      Promise.resolve().then(() => { setErrorMsg('Bu tarayıcı Web Speech API canlı altyazıyı desteklemiyor.'); setIsListening(false); });
      return;
    }

    let cancelled = false;
    let restartTimer: ReturnType<typeof setTimeout> | null = null;
    const recognition = new RecognitionCtor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = LANG_MAP[browserLang] || 'tr-TR';

    const startRecognition = () => {
      if (cancelled) return;
      try {
        const audioTrack = effectiveSourceMode === 'stream' ? activeStream?.getAudioTracks?.()[0] : undefined;
        if (audioTrack) {
          try { recognition.start(audioTrack); return; } catch {}
        }
        recognition.start();
      } catch {}
    };

    recognition.onstart = () => { if (!cancelled) { setErrorMsg(''); setIsListening(true); } };
    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      if (cancelled) return;
      let finalChunk = '';
      let interimChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript || '';
        if (result?.isFinal) finalChunk += transcript;
        else interimChunk += transcript;
      }
      if (interimChunk.trim()) setInterimText(interimChunk.trim());
      const finalText = finalChunk.trim();
      if (!finalText) return;
      setInterimText('');

      const selectedLang = browserLangRef.current;
      const target = targetRef.current;
      const sourceType: CaptionSourceType = sourceModeRef.current === 'stream' ? 'stream' : 'user';
      const cleanStreamLabel = sourceType === 'stream' ? String(streamLabelRef.current || '').trim() || undefined : undefined;
      const entryId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      appendCaptionEntry({ id: entryId, time, author: currentUserRef.current, source: sourceType, sourceLabel: cleanStreamLabel, text: finalText, sourceLang: selectedLang, targetLang: target === 'off' ? null : target });

      void (async () => {
        let resolvedLang: string = selectedLang;
        let translatedText: string | undefined;
        if (shouldTranslateCaption(finalText, selectedLang, target)) {
          const translated = await translateCaptionClientSide(finalText, target as CaptionLangCode);
          if (cancelled) return;
          if (translated) { resolvedLang = translated.detectedLang || selectedLang; translatedText = translated.translatedText || undefined; }
        }
        if (cancelled) return;
        setDetectedLangBadge(resolvedLang);
        setCaptions((prev) => prev.map((item) => (item.id === entryId ? { ...item, sourceLang: resolvedLang, translatedText } : item)));
        if (socket && channelIdRef.current) {
          socket.emit('voice_caption_emit', { id: entryId, channelId: channelIdRef.current, source: sourceType, sourceLabel: cleanStreamLabel, text: finalText, translatedText, sourceLang: resolvedLang, targetLang: target === 'off' ? null : target, time });
        }
      })();
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (cancelled) return;
      const err = event?.error || 'unknown';
      if (err === 'no-speech' || err === 'aborted') return;
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        setErrorMsg('Mikrofon/ses tanıma izni verilmedi.');
        setIsListening(false);
        return;
      }
      setErrorMsg(`Ses tanıma uyarısı: ${err}`);
    };

    recognition.onend = () => {
      if (cancelled) return;
      setIsListening(false);
      restartTimer = setTimeout(() => { if (!cancelled) startRecognition(); }, 350);
    };

    startRecognition();
    return () => {
      cancelled = true;
      if (restartTimer) clearTimeout(restartTimer);
      try {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.onstart = null;
        recognition.stop();
      } catch {}
    };
  }, [enabled, engineMode, effectiveSourceMode, browserLang, activeStream, socket, appendCaptionEntry]);

  return {
    engineMode, setEngineMode,
    sourceMode, setSourceMode,
    effectiveSourceMode,
    browserLang, setBrowserLang,
    detectedLangBadge, setDetectedLangBadge,
    translateTarget, setTranslateTarget,
    modelStatus, modelProgress,
    vadActive, setVadActive,
    interimText, setInterimText,
    captions, setCaptions,
    errorMsg, setErrorMsg,
    isListening, setIsListening,
  };
}
