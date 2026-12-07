import type { Express, NextFunction, Request, RequestHandler, Response } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import path from 'path';
import fs from 'fs';
import { getPersistentDir, type S3UploadRecord, type SystemConfig } from '../storage.js';
import { createAuthMiddlewares } from '../utils/adminAuth.js';
import type { Message, RegisteredAccount, Server } from '../types.js';
import {
  findDueEventAutoStarts,
  findDueEventReminders,
  registerCloudEventsAndAdminRoutes,
} from './cloudEventsAndAdminRoutes.js';
import { computeUploadsDirectoryStats, registerCloudUploadsRoutes } from './cloudUploadsRoutes.js';

export { findDueEventReminders, findDueEventAutoStarts, computeUploadsDirectoryStats };

export interface ServerEventItem {
  id: string;
  serverId: string;
  title: string;
  description: string;
  scheduledAt: string;
  createdBy: string;
  attendees: string[];
  createdAt: string;
  remindedAt?: string;
  channelId?: string;
  stageTopic?: string;
  autoStartStage?: boolean;
  startedAt?: string;
}

export interface OrphanCleanupContext {
  getMessagesMap: () => Record<string, Message[]>;
  getAccounts: () => Map<string, RegisteredAccount>;
  getServers: () => Server[];
}

export interface EffectiveLiveKitConfigSnapshot {
  enabled: boolean;
  threshold?: number;
  url: string;
  apiKey: string;
  apiSecret: string;
  turnUrl?: string;
  turnUsername?: string;
  turnCredential?: string;
}

export interface CloudSyncContext extends OrphanCleanupContext {
  verifySessionToken?: (token: string) => string | null;
  verifySessionTokenWithMeta?: (token: string) => { username: string; iat: number } | null;
  verifyMediaToken?: (token: string) => string | null;
  getAccount?: (usernameLower: string) => RegisteredAccount | undefined;
  getEffectiveLiveKitConfig?: () => EffectiveLiveKitConfigSnapshot;
  addAuditLog?: (action: string, details: string, type?: 'info' | 'warn' | 'voice' | 'auth') => void;
  getMaxUploadSizeMb?: () => number;
  getSystemConfig?: () => SystemConfig;
  getS3UploadsIndex?: () => Record<string, S3UploadRecord>;
  saveS3UploadsIndex?: () => void;
  uploadsDir?: string;
  maxUploadsDiskMb?: number;
  getExtraReferencedUrls?: () => Iterable<string>;
  getProtectedMediaUrls?: () => Iterable<string>;
  isUserMemberOfServer?: (
    user: { id?: string; accountId?: string; username: string; role?: string },
    server: Server
  ) => boolean;
  emitToServerMembers?: (server: Server, event: string, payload: unknown) => void;
  saveServers?: (servers: Server[]) => void;
  sendWebPushToUsername?: (
    username: string,
    payload: { title: string; body: string; url?: string; channelId?: string; dmUsername?: string }
  ) => Promise<void>;
}

export function registerCloudSyncAndEvents(
  app: Express,
  io: SocketIOServer,
  activeUsers: Map<string, { username: string }>,
  context?: CloudSyncContext
) {
  const dataDir = getPersistentDir();
  const soundsDir = path.join(dataDir, 'sounds');
  const defaultUploadsDir = path.join(dataDir, 'uploads');
  const prefsFile = path.join(dataDir, 'user-prefs.json');
  const eventsFile = path.join(dataDir, 'events.json');
  const uploadsDir = context?.uploadsDir ? path.resolve(context.uploadsDir) : defaultUploadsDir;

  const ensureDirs = () => {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(soundsDir)) fs.mkdirSync(soundsDir, { recursive: true });
    if (!fs.existsSync(defaultUploadsDir)) fs.mkdirSync(defaultUploadsDir, { recursive: true });
  };
  const ensureUploadsDir = () => {
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
  };
  ensureDirs();
  ensureUploadsDir();

  const failClosed: RequestHandler = (_req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ ok: false, error: 'Kimlik doğrulama bağlamı yapılandırılmadı.' });
  };

  const authMiddlewares =
    context?.verifySessionTokenWithMeta && context?.getAccount
      ? createAuthMiddlewares({
          verifySessionTokenWithMeta: context.verifySessionTokenWithMeta,
          getAccount: context.getAccount,
        })
      : {
          requireAuth: failClosed,
          requireAdmin: failClosed,
          requireSelfOrAdmin: () => failClosed,
        };

  registerCloudEventsAndAdminRoutes({
    app,
    io,
    activeUsers,
    context,
    dataDir,
    soundsDir,
    prefsFile,
    eventsFile,
    ensureDirs,
    requireAuth: authMiddlewares.requireAuth,
    requireAdmin: authMiddlewares.requireAdmin,
    requireSelfOrAdmin: authMiddlewares.requireSelfOrAdmin,
  });

  registerCloudUploadsRoutes({
    app,
    context,
    uploadsDir,
    ensureUploadsDir,
    requireAuth: authMiddlewares.requireAuth,
    requireAdmin: authMiddlewares.requireAdmin,
  });
}
