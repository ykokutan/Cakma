import type { Express, RequestHandler, Response } from 'express';
import type { AuthenticatedRequest } from '../utils/adminAuth.js';
import type { AdminPermission } from '../utils/adminPermissions.js';

export type VoiceMosGrade = 'excellent' | 'good' | 'fair' | 'poor';

export interface VoiceMosSample {
  id: string;
  username: string;
  rttMs: number;
  jitterMs: number;
  packetLossPct: number;
  mos: number;
  grade: VoiceMosGrade;
  transport: 'sfu' | 'p2p';
  channelId?: string;
  ts: number;
}

export interface VoiceMosSummary {
  sampleCount: number;
  avgMos: number;
  avgRttMs: number;
  avgJitterMs: number;
  avgLossPct: number;
  grade: VoiceMosGrade;
}

export function classifyMosGrade(mos: number): VoiceMosGrade {
  if (mos >= 4.1) return 'excellent';
  if (mos >= 3.6) return 'good';
  if (mos >= 2.8) return 'fair';
  return 'poor';
}

/**
 * ITU-T G.107 E-model approximation mapped into 1.00 - 4.50 MOS scale.
 */
export function computeVoiceMos(input: {
  rttMs: number;
  jitterMs: number;
  packetLossPct: number;
}): { mos: number; grade: VoiceMosGrade } {
  const rtt = Math.max(0, Math.min(2000, Number(input.rttMs) || 0));
  const jitter = Math.max(0, Math.min(500, Number(input.jitterMs) || 0));
  const loss = Math.max(0, Math.min(100, Number(input.packetLossPct) || 0));

  const effectiveLatency = rtt * 0.5 + jitter * 2 + 10;
  const delayImpairment =
    effectiveLatency < 160
      ? effectiveLatency / 40
      : (effectiveLatency - 120) / 10;
  const lossImpairment = loss * 2.5;
  const rFactor = Math.max(0, Math.min(100, 93.2 - delayImpairment - lossImpairment));

  let mos = 1 + 0.035 * rFactor + 7e-6 * rFactor * (rFactor - 60) * (100 - rFactor);
  mos = Math.max(1, Math.min(4.5, Math.round(mos * 100) / 100));
  return { mos, grade: classifyMosGrade(mos) };
}

export class VoiceTelemetryStore {
  private readonly samples: VoiceMosSample[] = [];
  private readonly maxSamples: number;

  constructor(maxSamples = 120) {
    this.maxSamples = Math.max(10, maxSamples);
  }

  record(input: {
    username: string;
    rttMs: number;
    jitterMs: number;
    packetLossPct: number;
    transport?: 'sfu' | 'p2p';
    channelId?: string;
    ts?: number;
  }): VoiceMosSample {
    const { mos, grade } = computeVoiceMos(input);
    const sample: VoiceMosSample = {
      id: `mos-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      username: input.username,
      rttMs: Math.round(Math.max(0, Number(input.rttMs) || 0) * 10) / 10,
      jitterMs: Math.round(Math.max(0, Number(input.jitterMs) || 0) * 10) / 10,
      packetLossPct: Math.round(Math.max(0, Math.min(100, Number(input.packetLossPct) || 0)) * 100) / 100,
      mos,
      grade,
      transport: input.transport === 'sfu' ? 'sfu' : 'p2p',
      channelId: input.channelId?.slice(0, 80),
      ts: input.ts ?? Date.now(),
    };
    this.samples.push(sample);
    if (this.samples.length > this.maxSamples) {
      this.samples.splice(0, this.samples.length - this.maxSamples);
    }
    return sample;
  }

  listRecent(limit = 40): VoiceMosSample[] {
    return this.samples.slice(-Math.max(1, Math.min(this.maxSamples, limit)));
  }

  getSummary(): VoiceMosSummary {
    const count = this.samples.length;
    if (count === 0) {
      return {
        sampleCount: 0,
        avgMos: 4.4,
        avgRttMs: 0,
        avgJitterMs: 0,
        avgLossPct: 0,
        grade: 'excellent',
      };
    }
    const totals = this.samples.reduce(
      (acc, s) => {
        acc.mos += s.mos;
        acc.rtt += s.rttMs;
        acc.jitter += s.jitterMs;
        acc.loss += s.packetLossPct;
        return acc;
      },
      { mos: 0, rtt: 0, jitter: 0, loss: 0 }
    );
    const avgMos = Math.round((totals.mos / count) * 100) / 100;
    return {
      sampleCount: count,
      avgMos,
      avgRttMs: Math.round((totals.rtt / count) * 10) / 10,
      avgJitterMs: Math.round((totals.jitter / count) * 10) / 10,
      avgLossPct: Math.round((totals.loss / count) * 100) / 100,
      grade: classifyMosGrade(avgMos),
    };
  }
}

export function registerVoiceTelemetryRoutes(
  app: Express,
  deps: {
    store: VoiceTelemetryStore;
    requireAuth: RequestHandler;
    requireAdminPermission: (permission: AdminPermission) => RequestHandler;
  }
): void {
  app.post('/api/telemetry/voice-mos', deps.requireAuth, (req, res: Response) => {
    const authUser = (req as AuthenticatedRequest).authUser;
    if (!authUser) {
      return res.status(401).json({ ok: false, error: 'Oturum gerekli.' });
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const sample = deps.store.record({
      username: authUser.username,
      rttMs: Number(body.rttMs ?? 0),
      jitterMs: Number(body.jitterMs ?? 0),
      packetLossPct: Number(body.packetLossPct ?? 0),
      transport: body.transport === 'sfu' ? 'sfu' : 'p2p',
      channelId: typeof body.channelId === 'string' ? body.channelId : undefined,
    });
    return res.status(201).json({
      ok: true,
      mos: sample.mos,
      grade: sample.grade,
      sample,
    });
  });

  app.get('/api/admin/telemetry/voice-mos', deps.requireAdminPermission('view_overview'), (_req, res: Response) => {
    return res.json({
      ok: true,
      summary: deps.store.getSummary(),
      recentSamples: deps.store.listRecent(40),
    });
  });
}
