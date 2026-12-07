import { useEffect, useRef, useState } from 'react';
import type { FriendUser, GroupDmRoom, Message, MessageAttachment, Server, User } from '../types';
import { authFetch } from '../utils/authFetch';
import { appToast } from '../utils/appDialogs';
import { isE2eeCiphertext, decryptDmMessage } from '../utils/e2ee';
import {
  decryptGroupDmMessage,
  getCachedGroupSenderKey,
  isGroupE2eeCiphertext,
  parseGroupE2eeHeader,
} from '../utils/groupE2ee';
import { uploadAttachmentFile, uploadDataUrlAttachment, uploadEncryptedAttachmentFile, uploadGroupEncryptedAttachmentFile } from '../utils/uploadAttachment';
import { MAX_MULTI_MEDIA_QUEUE, compressImageFileToWebP, formatCompressionSummary } from '../utils/mediaCompressor';
import { formatTransferSpeed } from '../utils/mediaHealth';
import { syncAndroidStreamWatchState } from '../utils/mobileVoiceBridge';
import { captureDesktopSourceStillDataUrl, isWindowsTauriApp } from '../utils/nativeDesktopCapture';
import { pickDesktopCaptureSource } from '../components/DesktopSourcePickerModal';

export interface ActiveUploadItem {
  id: string;
  name: string;
  progress: number;
  speedText?: string;
  controller: AbortController;
}

export interface TranslationEntry {
  text: string;
  targetLang: string;
  detectedSourceLang?: string;
  loading?: boolean;
  error?: string;
}

interface UseChatAreaMediaAndTranslateParams {
  activeServer: Server | null;
  activeDMUser: User | null | undefined;
  activeGroupDm: GroupDmRoom | null | undefined;
  dmPeerPublicKey: string | undefined;
  dmE2eeEnabled: boolean;
  isDM: boolean;
  onlineUsers: User[];
  friends: FriendUser[];
  currentUser: User | null;
  currentServerHost: string;
  messages: Message[];
  groupE2eeVersion: number;
  requestGroupE2eeKeys: (groupId: string) => void;
  dmCallPartnerStream: MediaStream | undefined;
  dmPartnerCameraStream: MediaStream | undefined;
  localDirectCameraStream: MediaStream | null;
  directCallStatus: string | undefined;
  partnerDirectScreenSharing: boolean;
  partnerDirectCameraOn: boolean;
  isDirectCameraOn: boolean;
  isCallStageCollapsed: boolean;
  dmScreenVideoRef: React.RefObject<HTMLVideoElement | null>;
  localCamVideoRef: React.RefObject<HTMLVideoElement | null>;
  partnerCamVideoRef: React.RefObject<HTMLVideoElement | null>;
  sendMessage: (
    content: string,
    attachments?: MessageAttachment[],
    replyTo?: { id: string; username: string; content: string }
  ) => void;
  setPendingAttachments: React.Dispatch<React.SetStateAction<MessageAttachment[]>>;
  setPendingCropFile: React.Dispatch<React.SetStateAction<File | null>>;
}

export function useChatAreaMediaAndTranslate({
  activeServer,
  activeDMUser,
  activeGroupDm,
  dmPeerPublicKey,
  dmE2eeEnabled,
  isDM,
  onlineUsers,
  friends,
  currentUser,
  currentServerHost,
  messages,
  groupE2eeVersion,
  requestGroupE2eeKeys,
  dmCallPartnerStream,
  dmPartnerCameraStream,
  localDirectCameraStream,
  directCallStatus,
  partnerDirectScreenSharing,
  partnerDirectCameraOn,
  isDirectCameraOn,
  isCallStageCollapsed,
  dmScreenVideoRef,
  localCamVideoRef,
  partnerCamVideoRef,
  sendMessage,
  setPendingAttachments,
  setPendingCropFile,
}: UseChatAreaMediaAndTranslateParams) {
  const [decryptedDmMap, setDecryptedDmMap] = useState<Record<string, string>>({});
  const [translateTargetLang, setTranslateTargetLang] = useState<'tr' | 'en' | 'de' | 'ru'>('tr');
  const [translationsByMsgId, setTranslationsByMsgId] = useState<Record<string, TranslationEntry>>({});
  const [isCapturingScreenshot, setIsCapturingScreenshot] = useState(false);
  const [activeUploads, setActiveUploads] = useState<ActiveUploadItem[]>([]);
  const [isVoiceRecording, setIsVoiceRecording] = useState(false);
  const [voiceRecordSeconds, setVoiceRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const voiceRecordIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (activeServer?.id !== 'direct-messages' || !currentUser?.username) return;
    const unameLower = activeDMUser?.username?.toLowerCase();
    const peerPub =
      activeDMUser?.e2eePublicKey ||
      onlineUsers.find((u) => u.id === activeDMUser?.id || (unameLower && u.username.toLowerCase() === unameLower))?.e2eePublicKey ||
      friends.find((f) => unameLower && f.username.toLowerCase() === unameLower)?.e2eePublicKey;
    if (!peerPub) return;
    const encryptedMsgs = messages.filter((m) => isE2eeCiphertext(m.content) && !decryptedDmMap[m.id]);
    if (encryptedMsgs.length === 0) return;
    let cancelled = false;
    Promise.all(
      encryptedMsgs.map(async (m) => {
        const plain = await decryptDmMessage(m.content, currentUser.username, peerPub);
        return plain !== null ? ([m.id, plain] as const) : null;
      })
    ).then((results) => {
      if (cancelled) return;
      const updates: Record<string, string> = {};
      for (const item of results) {
        if (item) updates[item[0]] = item[1];
      }
      if (Object.keys(updates).length > 0) {
        setDecryptedDmMap((prev) => ({ ...prev, ...updates }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeServer?.id, activeDMUser, onlineUsers, friends, currentUser?.username, messages, decryptedDmMap]);

  useEffect(() => {
    if (activeServer?.id !== 'direct-messages' || !activeGroupDm?.e2eeEnabled) return;
    const epoch = activeGroupDm.e2eeEpoch || 1;
    if (!getCachedGroupSenderKey(activeGroupDm.id, epoch)) {
      requestGroupE2eeKeys(activeGroupDm.id);
    }
  }, [
    activeServer?.id,
    activeGroupDm?.id,
    activeGroupDm?.e2eeEnabled,
    activeGroupDm?.e2eeEpoch,
    groupE2eeVersion,
    requestGroupE2eeKeys,
  ]);

  useEffect(() => {
    if (activeServer?.id !== 'direct-messages' || !activeGroupDm) return;
    const encrypted = messages.filter((m) => isGroupE2eeCiphertext(m.content) && !decryptedDmMap[m.id]);
    if (encrypted.length === 0) return;
    let cancelled = false;
    Promise.all(
      encrypted.map(async (m) => {
        const parsed = parseGroupE2eeHeader(m.content);
        if (!parsed) return null;
        const key = getCachedGroupSenderKey(activeGroupDm.id, parsed.epoch);
        if (!key) return null;
        const plain = await decryptGroupDmMessage(m.content, key);
        return plain !== null ? ([m.id, plain] as const) : null;
      })
    ).then((results) => {
      if (cancelled) return;
      const updates: Record<string, string> = {};
      for (const item of results) {
        if (item) updates[item[0]] = item[1];
      }
      if (Object.keys(updates).length > 0) {
        setDecryptedDmMap((prev) => ({ ...prev, ...updates }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeServer?.id, activeGroupDm, messages, groupE2eeVersion, decryptedDmMap]);

  useEffect(() => {
    if (dmScreenVideoRef.current && dmCallPartnerStream) {
      dmScreenVideoRef.current.srcObject = dmCallPartnerStream;
    }
  }, [dmCallPartnerStream, isCallStageCollapsed, dmScreenVideoRef]);

  useEffect(() => {
    syncAndroidStreamWatchState(
      Boolean(
        directCallStatus === 'connected' &&
          (partnerDirectScreenSharing || Boolean(dmCallPartnerStream))
      ),
      'dm-call-inline'
    );
    return () => {
      syncAndroidStreamWatchState(false, 'dm-call-inline');
    };
  }, [directCallStatus, partnerDirectScreenSharing, dmCallPartnerStream]);

  useEffect(() => {
    if (localCamVideoRef.current && localDirectCameraStream) {
      localCamVideoRef.current.srcObject = localDirectCameraStream;
    }
  }, [localDirectCameraStream, isDirectCameraOn, isCallStageCollapsed, localCamVideoRef]);

  useEffect(() => {
    if (partnerCamVideoRef.current && dmPartnerCameraStream) {
      partnerCamVideoRef.current.srcObject = dmPartnerCameraStream;
    }
  }, [dmPartnerCameraStream, partnerDirectCameraOn, isCallStageCollapsed, partnerCamVideoRef]);

  const handleTranslateMessage = async (
    msgId: string,
    rawText: string,
    overrideLang?: 'tr' | 'en' | 'de' | 'ru'
  ) => {
    const clean = (rawText || '').trim();
    if (!clean || isE2eeCiphertext(clean) || isGroupE2eeCiphertext(clean)) return;
    const targetLang = overrideLang || translateTargetLang;
    setTranslationsByMsgId((prev) => ({
      ...prev,
      [msgId]: {
        text: prev[msgId]?.text || '',
        targetLang,
        detectedSourceLang: prev[msgId]?.detectedSourceLang,
        loading: true,
      },
    }));
    try {
      const res = await authFetch(currentServerHost, '/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean.slice(0, 2500), targetLang }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Çeviri yapılamadı.');
      }
      setTranslationsByMsgId((prev) => ({
        ...prev,
        [msgId]: {
          text: String(data.translatedText || ''),
          targetLang: String(data.targetLang || targetLang),
          detectedSourceLang: data.detectedSourceLang ? String(data.detectedSourceLang) : undefined,
          loading: false,
        },
      }));
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Çeviri alınamadı.';
      setTranslationsByMsgId((prev) => ({
        ...prev,
        [msgId]: {
          text: '',
          targetLang,
          loading: false,
          error: errorMsg || 'Çeviri alınamadı.',
        },
      }));
    }
  };

  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mr.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
      };

      mr.start(100);
      setIsVoiceRecording(true);
      setVoiceRecordSeconds(0);
      voiceRecordIntervalRef.current = setInterval(() => {
        setVoiceRecordSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      appToast('Mikrofon erişimi sağlanamadı.', 'error');
    }
  };

  const cancelVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (voiceRecordIntervalRef.current) clearInterval(voiceRecordIntervalRef.current);
    setIsVoiceRecording(false);
    setVoiceRecordSeconds(0);
    audioChunksRef.current = [];
  };

  const finishVoiceRecording = () => {
    if (!mediaRecorderRef.current) return;
    if (voiceRecordIntervalRef.current) clearInterval(voiceRecordIntervalRef.current);
    const duration = voiceRecordSeconds;

    mediaRecorderRef.current.onstop = () => {
      const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = reader.result as string;
        try {
          const uploaded = await uploadDataUrlAttachment(currentServerHost, {
            name: `sesli-mesaj-${duration}s.webm`,
            type: 'audio/webm',
            dataUrl: base64,
          });
          const newAtt: MessageAttachment = {
            ...uploaded,
            name: `Sesli Mesaj (${duration}s).webm`,
            size: blob.size,
          };
          sendMessage('🎙️ Sesli Mesaj', [newAtt]);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : '';
          appToast(msg || 'Sesli mesaj gönderilemedi.', 'error');
        }
      };
      reader.readAsDataURL(blob);
      setIsVoiceRecording(false);
      setVoiceRecordSeconds(0);
      audioChunksRef.current = [];
    };

    mediaRecorderRef.current.stop();
  };

  const handleQuickScreenshot = async () => {
    if (isCapturingScreenshot) return;
    setIsCapturingScreenshot(true);
    try {
      let dataUrl = '';
      let ext = 'jpg';
      let mime = 'image/jpeg';

      if (isWindowsTauriApp()) {
        const picked = await pickDesktopCaptureSource({
          title: 'Ekran Görüntüsü Alınacak Pencere / Ekran',
          subtitle: 'Görüntüsünü alıp sohbete eklemek istediğiniz kaynağı seçin.',
          confirmLabel: 'Görüntü Al',
          allowAudio: false,
        });
        if (!picked) return;
        dataUrl = await captureDesktopSourceStillDataUrl(picked.source);
      } else {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        const video = document.createElement('video');
        video.srcObject = stream;
        video.muted = true;
        await video.play();
        await new Promise((r) => setTimeout(r, 150));
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth || 1280;
        canvas.height = video.videoHeight || 720;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const webpUrl = canvas.toDataURL('image/webp', 0.86);
          const useWebp = webpUrl.startsWith('data:image/webp');
          dataUrl = useWebp ? webpUrl : canvas.toDataURL('image/png');
          ext = useWebp ? 'webp' : 'png';
          mime = useWebp ? 'image/webp' : 'image/png';
        }
        stream.getTracks().forEach((tr) => tr.stop());
      }

      if (dataUrl) {
        const shotName = `ekran-goruntusu-${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.${ext}`;
        let uploaded: MessageAttachment;
        if (isDM && dmE2eeEnabled && dmPeerPublicKey && currentUser?.username) {
          const blob = await (await fetch(dataUrl)).blob();
          const shotFile = new File([blob], shotName, { type: mime });
          uploaded = await uploadEncryptedAttachmentFile(
            currentServerHost,
            shotFile,
            currentUser.username,
            dmPeerPublicKey
          );
        } else {
          uploaded = await uploadDataUrlAttachment(currentServerHost, {
            name: shotName,
            type: mime,
            dataUrl,
          });
        }
        setPendingAttachments((prev) => [...prev, uploaded]);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      const name = err instanceof Error ? err.name : '';
      if (msg && !name.includes('NotAllowed')) {
        appToast(msg, 'error');
      }
    } finally {
      setIsCapturingScreenshot(false);
    }
  };

  const uploadSingleFile = async (file: File) => {
    const useE2ee = Boolean(isDM && dmE2eeEnabled && dmPeerPublicKey && currentUser?.username);
    const useGroupE2ee = Boolean(activeGroupDm?.e2eeEnabled && activeGroupDm.e2eeEpoch);
    const uploadId = `up-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const controller = new AbortController();
    setActiveUploads((prev) => [...prev, { id: uploadId, name: file.name, progress: 0, controller }]);
    const opts = {
      onProgress: (progress: number, bytesPerSec?: number) => {
        const speedText = bytesPerSec ? formatTransferSpeed(bytesPerSec) : undefined;
        setActiveUploads((prev) =>
          prev.map((item) => (item.id === uploadId ? { ...item, progress, speedText } : item))
        );
      },
      signal: controller.signal,
    };
    try {
      let newAtt: MessageAttachment;
      if (useGroupE2ee && activeGroupDm?.e2eeEpoch) {
        const groupKey = getCachedGroupSenderKey(activeGroupDm.id, activeGroupDm.e2eeEpoch);
        if (!groupKey) {
          throw new Error('Grup E2EE gönderim anahtarı henüz yüklenmedi.');
        }
        newAtt = await uploadGroupEncryptedAttachmentFile(
          currentServerHost,
          file,
          activeGroupDm.id,
          activeGroupDm.e2eeEpoch,
          groupKey,
          opts
        );
      } else if (useE2ee && currentUser?.username && dmPeerPublicKey) {
        newAtt = await uploadEncryptedAttachmentFile(
          currentServerHost,
          file,
          currentUser.username,
          dmPeerPublicKey,
          opts
        );
      } else {
        newAtt = await uploadAttachmentFile(currentServerHost, file, opts);
      }
      setPendingAttachments((prev) => [...prev, newAtt]);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : '';
      appToast(msg || `"${file.name}" okunamadı.`, 'error');
    } finally {
      setActiveUploads((prev) => prev.filter((item) => item.id !== uploadId));
    }
  };

  const processFiles = (files: FileList | File[]) => {
    const list = Array.from(files);
    if (
      list.length === 1 &&
      ['image/png', 'image/jpeg', 'image/webp'].includes(list[0].type)
    ) {
      setPendingCropFile(list[0]);
      return;
    }
    const capped = list.slice(0, MAX_MULTI_MEDIA_QUEUE);
    if (list.length > MAX_MULTI_MEDIA_QUEUE) {
      appToast(`Tek seferde en fazla ${MAX_MULTI_MEDIA_QUEUE} dosya eklenebilir.`, 'info');
    }
    void (async () => {
      const processed = await Promise.all(capped.map((f) => compressImageFileToWebP(f)));
      const summary = formatCompressionSummary(processed);
      if (summary) {
        appToast(summary, 'info');
      }
      for (const item of processed) {
        void uploadSingleFile(item.file);
      }
    })();
  };

  return {
    decryptedDmMap,
    translateTargetLang,
    setTranslateTargetLang,
    translationsByMsgId,
    setTranslationsByMsgId,
    handleTranslateMessage,
    isCapturingScreenshot,
    activeUploads,
    isVoiceRecording,
    voiceRecordSeconds,
    startVoiceRecording,
    cancelVoiceRecording,
    finishVoiceRecording,
    handleQuickScreenshot,
    uploadSingleFile,
    processFiles,
  };
}
