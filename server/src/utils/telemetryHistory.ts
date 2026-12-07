import fs from 'fs';
import path from 'path';
import type { MetricsHistoryPoint } from '../types.js';

export type TelemetryRangeWindow = '1h' | '6h' | '24h';

export const TELEMETRY_RANGE_LIMITS: Record<TelemetryRangeWindow, number> = {
  '1h': 60,
  '6h': 360,
  '24h': 1440,
};

export interface RuntimePrometheusInput {
  uptimeSeconds: number;
  onlineUsers: number;
  serverCount: number;
  activeVoiceRooms: number;
  voiceParticipantsCount?: number;
  memoryRssMb: number;
  memoryHeapUsedMb: number;
  pendingStorageWrites: number;
  pushSubscriptionCount: number;
  messagesPerMin?: number;
  eventLoopLagMs?: number;
  voiceMosAverage?: number;
  voiceMosSamplesTotal?: number;
}

/**
 * Circular 24-hour (1,440 x 1-minute sample) telemetry ring buffer with optional JSON persistence.
 */
export class TelemetryHistoryStore {
  private readonly samples: MetricsHistoryPoint[] = [];
  private readonly maxSamples = 1440;
  private readonly persistPath?: string;

  constructor(persistPath?: string) {
    this.persistPath = persistPath;
    if (this.persistPath) {
      try {
        if (fs.existsSync(this.persistPath)) {
          const raw = fs.readFileSync(this.persistPath, 'utf-8');
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const valid = parsed
              .filter((p) => p && typeof p.ts === 'number')
              .slice(-this.maxSamples);
            this.samples.push(...valid);
          }
        }
      } catch {
        // Ignore corrupt or missing telemetry history file
      }
    }
  }

  append(point: MetricsHistoryPoint): void {
    this.samples.push(point);
    if (this.samples.length > this.maxSamples) {
      this.samples.splice(0, this.samples.length - this.maxSamples);
    }
    this.persistSafe();
  }

  private persistSafe(): void {
    if (!this.persistPath) return;
    try {
      const dir = path.dirname(this.persistPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.persistPath, JSON.stringify(this.samples), 'utf-8');
    } catch {
      // Non-fatal persistence failure
    }
  }

  queryRange(range: TelemetryRangeWindow | string = '1h', nowMs = Date.now()): MetricsHistoryPoint[] {
    const normalized: TelemetryRangeWindow =
      range === '24h' || range === '6h' || range === '1h' ? range : '1h';
    const windowMs =
      normalized === '24h'
        ? 24 * 3600_000
        : normalized === '6h'
        ? 6 * 3600_000
        : 3600_000;
    const cutoff = nowMs - windowMs;
    const maxCount = TELEMETRY_RANGE_LIMITS[normalized];
    const filtered = this.samples.filter((s) => s.ts >= cutoff);
    if (filtered.length <= maxCount) return filtered;
    return filtered.slice(-maxCount);
  }

  getLatest(limit = 60): MetricsHistoryPoint[] {
    const clamped = Math.min(this.maxSamples, Math.max(1, limit || 60));
    return this.samples.slice(-clamped);
  }

  size(): number {
    return this.samples.length;
  }
}

export function formatPrometheusMetrics(m: RuntimePrometheusInput): string {
  const lines = [
    '# HELP cakma_uptime_seconds Backend process uptime in seconds',
    '# TYPE cakma_uptime_seconds gauge',
    `cakma_uptime_seconds ${m.uptimeSeconds}`,
    '# HELP cakma_online_users Number of online users',
    '# TYPE cakma_online_users gauge',
    `cakma_online_users ${m.onlineUsers}`,
    '# HELP cakma_server_count Number of configured servers',
    '# TYPE cakma_server_count gauge',
    `cakma_server_count ${m.serverCount}`,
    '# HELP cakma_active_voice_rooms Active voice rooms count',
    '# TYPE cakma_active_voice_rooms gauge',
    `cakma_active_voice_rooms ${m.activeVoiceRooms}`,
    '# HELP cakma_voice_participants Active voice participants count',
    '# TYPE cakma_voice_participants gauge',
    `cakma_voice_participants ${m.voiceParticipantsCount ?? 0}`,
    '# HELP cakma_memory_rss_mb Resident set size in MiB',
    '# TYPE cakma_memory_rss_mb gauge',
    `cakma_memory_rss_mb ${m.memoryRssMb}`,
    '# HELP cakma_memory_heap_used_mb V8 heap used in MiB',
    '# TYPE cakma_memory_heap_used_mb gauge',
    `cakma_memory_heap_used_mb ${m.memoryHeapUsedMb}`,
    '# HELP cakma_pending_storage_writes Pending async storage writes',
    '# TYPE cakma_pending_storage_writes gauge',
    `cakma_pending_storage_writes ${m.pendingStorageWrites}`,
    '# HELP cakma_push_subscriptions Active WebPush subscriptions count',
    '# TYPE cakma_push_subscriptions gauge',
    `cakma_push_subscriptions ${m.pushSubscriptionCount}`,
    '# HELP cakma_messages_per_minute Recent message throughput per minute',
    '# TYPE cakma_messages_per_minute gauge',
    `cakma_messages_per_minute ${m.messagesPerMin ?? 0}`,
    '# HELP cakma_event_loop_lag_ms Event loop lag in milliseconds',
    '# TYPE cakma_event_loop_lag_ms gauge',
    `cakma_event_loop_lag_ms ${m.eventLoopLagMs ?? 0}`,
    '# HELP cakma_voice_mos_average Mean opinion score for voice quality (1.0-4.5)',
    '# TYPE cakma_voice_mos_average gauge',
    `cakma_voice_mos_average ${m.voiceMosAverage ?? 4.4}`,
    '# HELP cakma_voice_mos_samples_total Number of collected voice MOS telemetry samples',
    '# TYPE cakma_voice_mos_samples_total counter',
    `cakma_voice_mos_samples_total ${m.voiceMosSamplesTotal ?? 0}`,
  ];
  return `${lines.join('\n')}\n`;
}
