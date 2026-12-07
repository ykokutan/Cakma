import type { User } from './auth';

export interface DirectCallState {
  partner: User;
  status: 'calling' | 'incoming' | 'connected' | 'ended';
  isMuted: boolean;
  isDeafened: boolean;
  isServerMuted?: boolean;
  isServerDeafened?: boolean;
  durationSeconds: number;
}

export interface GroupE2eeKeyEnvelope {
  targetUsername: string;
  senderUsername: string;
  wrappedKeyBase64: string;
  ivBase64: string;
  epoch: number;
  updatedAt: string;
}

export interface VoiceScreenAnnotationStroke {
  kind: 'draw' | 'clear';
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

export interface IncomingVoiceScreenAnnotation {
  channelId: string;
  targetSharerId: string;
  authorUsername: string;
  stroke: VoiceScreenAnnotationStroke;
}

export type ScreenSharePreset = '360' | '480' | '720' | '1080' | '1440' | 'source' | 'presentation';
export type ScreenSharePrivacy = 'public' | 'contacts' | 'private';
export type ScreenShareConnectionMode = 'p2p' | 'server';
export type ViewerStreamQuality = 'auto' | '360' | '480' | '720' | '1080' | 'source';

export interface ScreenShareStats {
  codec: string;
  width: number;
  height: number;
  fps: number;
  bitrateKbps: number;
  packetsLost: number;
}

export interface ScreenShareLaserPoint {
  id: string;
  fromUsername: string;
  presenterId: string;
  x: number;
  y: number;
  color: string;
}

export interface ScreenShareSettings {
  preset: ScreenSharePreset;
  audioEnabled: boolean;
  masterVolume: number;
  privacy: ScreenSharePrivacy;
  resolution: '360' | '480' | '720' | '1080' | '1440' | 'source';
  fps: 5 | 30 | 60;
  bitrateKbps: number;
  audioBitrateKbps: 64 | 96 | 128 | 192 | 256 | 320;
  viewerLimit: number;
  connectionMode: ScreenShareConnectionMode;
  hdrEnabled?: boolean;
  appAudioOnly?: boolean;
}

export interface RemoteAssistPermissions {
  control: boolean;
  clipboard: boolean;
  annotate: boolean;
}

export interface RemoteMonitorInfo {
  index: number;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  is_primary: boolean;
}

export interface RemoteAssistAnnotationStroke {
  id: string;
  tool: 'pen' | 'arrow' | 'rect';
  color: string;
  points: Array<{ x: number; y: number }>;
  createdAt: number;
}

export interface DirectScreenShareOptions {
  preset: 'sharp-text' | 'balanced' | 'smooth-60' | 'source';
  shareAudio: boolean;
}

export interface DirectCallQualityStats {
  rttMs: number;
  fps: number;
  width: number;
  height: number;
  bitrateKbps: number;
  packetLossPct: number;
  pathType: 'p2p' | 'relay' | 'unknown';
  inputTransport?: 'datachannel' | 'socket';
}

export interface DirectCallToast {
  id: string;
  message: string;
  variant: 'info' | 'warning' | 'error' | 'success';
}

export interface RemoteAssistState {
  status: 'idle' | 'requesting' | 'incoming_request' | 'controlling' | 'being_controlled';
  hostDesktopCapable: boolean;
  requesterName?: string;
  remoteCursor?: { x: number; y: number } | null;
  permissions: RemoteAssistPermissions;
  requestedPermissions?: RemoteAssistPermissions;
  paused: boolean;
  hostMonitors: RemoteMonitorInfo[];
  selectedMonitorIndex: number | null;
  inputTransport: 'datachannel' | 'socket';
}
