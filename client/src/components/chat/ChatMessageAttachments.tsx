import React from 'react';
import { Download, FileText } from 'lucide-react';
import type { Message, MessageAttachment } from '../../types';
import type { AppLanguage } from '../../utils/i18n';
import { resolveMediaUrl, authFetch } from '../../utils/authFetch';
import { isVoiceNoteFilename, parseDurationHintSeconds } from '../../utils/audioWaveform';
import { VoiceNotePlayer } from '../VoiceNotePlayer';
import { BentoMediaGrid } from './BentoMediaGrid';
import { EncryptedAttachmentView } from './EncryptedAttachmentView';
import { RichAttachmentPreview } from './RichAttachmentPreview';
import { EnhancedVideoPlayer } from './EnhancedVideoPlayer';

export interface ChatMessageAttachmentsProps {
  msg: Message;
  attachments: MessageAttachment[];
  activeChannelId: string | undefined;
  currentServerHost: string;
  currentUsername: string;
  dmPeerPublicKey: string | undefined;
  activeGroupDmId: string | undefined;
  groupE2eeVersion: number;
  language: AppLanguage;
  formatFileSize: (bytes: number) => string;
  onOpenLightbox: (url: string) => void;
}

export const ChatMessageAttachments: React.FC<ChatMessageAttachmentsProps> = ({
  msg,
  attachments,
  activeChannelId,
  currentServerHost,
  currentUsername,
  dmPeerPublicKey,
  activeGroupDmId,
  groupE2eeVersion,
  language,
  formatFileSize,
  onOpenLightbox,
}) => {
  if (!attachments || attachments.length === 0) return null;

  const plainImages = attachments
    .filter((att) => !att.e2ee && !att.groupE2ee && att.type.startsWith('image/'))
    .map((att) => ({
      id: att.id,
      url: resolveMediaUrl(att.url, currentServerHost),
      name: att.name,
      spoiler: att.spoiler,
    }));
  const nonAlbumAttachments = attachments.filter(
    (att) => att.e2ee || att.groupE2ee || !att.type.startsWith('image/')
  );

  return (
    <div className="space-y-1.5 pt-1">
      {plainImages.length > 0 && (
        <BentoMediaGrid items={plainImages} onOpenLightbox={onOpenLightbox} language={language} />
      )}
      {nonAlbumAttachments.map((att) => {
        if (att.e2ee || att.groupE2ee) {
          return (
            <EncryptedAttachmentView
              key={att.id}
              attachment={att}
              currentServerHost={currentServerHost}
              myUsername={currentUsername}
              peerPublicKeyJson={dmPeerPublicKey}
              groupId={activeGroupDmId}
              groupE2eeVersion={groupE2eeVersion}
              onOpenLightbox={onOpenLightbox}
              language={language}
            />
          );
        }
        const resolvedUrl = resolveMediaUrl(att.url, currentServerHost);
        const lowerAttName = att.name.toLowerCase();
        const isVoiceNoteAudio = isVoiceNoteFilename(att.name, msg.content);
        if (att.type.startsWith('audio/') && isVoiceNoteAudio) {
          return (
            <div key={att.id} className="pt-1">
              <VoiceNotePlayer
                url={resolvedUrl}
                durationSeconds={parseDurationHintSeconds(att.name)}
                authorName={msg.author.username}
                initialTranscript={msg.transcript}
                onTranscriptSaved={(savedText) => {
                  if (!activeChannelId || !msg.id) return;
                  authFetch(
                    currentServerHost,
                    `/api/messages/${encodeURIComponent(activeChannelId)}/${encodeURIComponent(msg.id)}/transcript`,
                    {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ transcript: savedText }),
                    }
                  ).catch(() => {});
                }}
              />
            </div>
          );
        }
        if (
          att.type.startsWith('audio/') ||
          att.type === 'application/pdf' ||
          att.type === 'application/zip' ||
          att.type === 'text/csv' ||
          att.type === 'application/json' ||
          /\.(mp3|wav|ogg|m4a|flac|pdf|zip|csv|json)$/i.test(lowerAttName)
        ) {
          return (
            <RichAttachmentPreview
              key={att.id}
              url={resolvedUrl}
              name={att.name}
              mimeType={att.type}
              sizeBytes={att.size}
            />
          );
        }

        if (att.type.startsWith('video/')) {
          const isVideoNote =
            lowerAttName.includes('video notu') || lowerAttName.includes('video-not');
          return (
            <EnhancedVideoPlayer
              key={att.id}
              url={resolvedUrl}
              name={att.name}
              isVideoNote={isVideoNote}
            />
          );
        }

        return (
          <div
            key={att.id}
            className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-black/20 border border-white/10 max-w-sm"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0 text-white/80">
                <FileText className="w-4 h-4" />
              </div>
              <div className="truncate">
                <div className="text-xs font-semibold truncate text-white">{att.name}</div>
                <div className="text-[10px] text-white/50">{formatFileSize(att.size)}</div>
              </div>
            </div>

            <a
              href={resolvedUrl}
              download={att.name}
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition shrink-0"
              title="Dosyayı İndir"
              aria-label={`${att.name} dosyasını indir`}
            >
              <Download className="w-3.5 h-3.5" />
            </a>
          </div>
        );
      })}
    </div>
  );
};
