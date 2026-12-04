export type WatchdogStatus = 'healthy' | 'degraded';

export interface WatchdogAlert {
  ts: string;
  level: 'info' | 'warn';
  code: 'WAL_CHECKPOINT' | 'EVENT_LOOP_LAG' | 'HIGH_HEAP' | 'GHOST_VOICE_SWEEP';
  message: string;
}

export interface WatchdogSnapshot {
  status: WatchdogStatus;
  lastCheckAt: string | null;
  eventLoopLagMs: number;
  heapUsedMb: number;
  walBytes: number;
  walCheckpointsRun: number;
  ghostVoiceSweptTotal: number;
  alerts: WatchdogAlert[];
}

export interface ServerHealthWatchdogOptions {
  checkIntervalMs?: number;
  walThresholdBytes?: number;
  eventLoopLagWarnMs?: number;
  heapWarnMb?: number;
  getWalBytes?: () => number;
  runWalCheckpoint?: () => { busy: number; log: number; checkpointed: number; walBytesAfter?: number };
  sweepGhostVoiceMembers?: () => number;
  measureEventLoopLagMs?: () => number;
  getHeapUsedMb?: () => number;
  onAlert?: (alert: WatchdogAlert) => void;
}

export function reconcileGhostVoiceMembers(
  voiceRooms: Map<string, Map<string, unknown>> | Record<string, Record<string, unknown>>,
  activeSocketIds: Set<string>
): { removedCount: number; roomsCleaned: number } {
  let removedCount = 0;
  let roomsCleaned = 0;

  if (voiceRooms instanceof Map) {
    for (const [roomId, members] of voiceRooms.entries()) {
      if (!(members instanceof Map)) continue;
      let removedInRoom = 0;
      for (const socketId of Array.from(members.keys())) {
        if (!activeSocketIds.has(socketId)) {
          members.delete(socketId);
          removedCount++;
          removedInRoom++;
        }
      }
      if (members.size === 0 && removedInRoom > 0) {
        voiceRooms.delete(roomId);
      }
      if (removedInRoom > 0) roomsCleaned++;
    }
    return { removedCount, roomsCleaned };
  }

  if (voiceRooms && typeof voiceRooms === 'object') {
    for (const roomId of Object.keys(voiceRooms)) {
      const members = voiceRooms[roomId];
      if (!members || typeof members !== 'object') continue;
      let removedInRoom = 0;
      for (const socketId of Object.keys(members)) {
        if (!activeSocketIds.has(socketId)) {
          delete members[socketId];
          removedCount++;
          removedInRoom++;
        }
      }
      if (Object.keys(members).length === 0 && removedInRoom > 0) {
        delete voiceRooms[roomId];
      }
      if (removedInRoom > 0) roomsCleaned++;
    }
  }

  return { removedCount, roomsCleaned };
}

export class ServerHealthWatchdog {
  private readonly checkIntervalMs: number;
  private readonly walThresholdBytes: number;
  private readonly eventLoopLagWarnMs: number;
  private readonly heapWarnMb: number;
  private readonly options: ServerHealthWatchdogOptions;

  private timer: ReturnType<typeof setInterval> | null = null;
  private lastTickAt = 0;
  private lastCheckAt: string | null = null;
  private status: WatchdogStatus = 'healthy';
  private eventLoopLagMs = 0;
  private heapUsedMb = 0;
  private walBytes = 0;
  private walCheckpointsRun = 0;
  private ghostVoiceSweptTotal = 0;
  private alerts: WatchdogAlert[] = [];

  constructor(options: ServerHealthWatchdogOptions = {}) {
    this.checkIntervalMs = Math.max(500, options.checkIntervalMs ?? 30_000);
    this.walThresholdBytes = Math.max(1024, options.walThresholdBytes ?? 32 * 1024 * 1024);
    this.eventLoopLagWarnMs = Math.max(10, options.eventLoopLagWarnMs ?? 250);
    this.heapWarnMb = Math.max(32, options.heapWarnMb ?? 1024);
    this.options = options;
  }

  private pushAlert(alert: WatchdogAlert): void {
    this.alerts.push(alert);
    if (this.alerts.length > 25) {
      this.alerts = this.alerts.slice(-25);
    }
    this.options.onAlert?.(alert);
  }

  runCheckNow(explicitLagMs?: number): WatchdogSnapshot {
    const now = Date.now();
    this.lastCheckAt = new Date(now).toISOString();

    let lagMs = 0;
    if (typeof explicitLagMs === 'number' && Number.isFinite(explicitLagMs)) {
      lagMs = Math.max(0, Math.round(explicitLagMs));
    } else if (this.options.measureEventLoopLagMs) {
      lagMs = Math.max(0, Math.round(this.options.measureEventLoopLagMs()));
    } else if (this.lastTickAt > 0) {
      lagMs = Math.max(0, now - this.lastTickAt - this.checkIntervalMs);
    }
    this.lastTickAt = now;
    this.eventLoopLagMs = lagMs;

    const heapMb = this.options.getHeapUsedMb
      ? Math.max(0, Math.round(this.options.getHeapUsedMb()))
      : Math.round(process.memoryUsage().heapUsed / 1048576);
    this.heapUsedMb = heapMb;

    let degraded = false;
    if (lagMs >= this.eventLoopLagWarnMs) {
      degraded = true;
      this.pushAlert({
        ts: this.lastCheckAt,
        level: 'warn',
        code: 'EVENT_LOOP_LAG',
        message: `Event loop lag elevated: ${lagMs} ms`,
      });
    }
    if (heapMb >= this.heapWarnMb) {
      degraded = true;
      this.pushAlert({
        ts: this.lastCheckAt,
        level: 'warn',
        code: 'HIGH_HEAP',
        message: `V8 heap usage high: ${heapMb} MB`,
      });
    }

    const currentWal = this.options.getWalBytes ? Math.max(0, this.options.getWalBytes()) : 0;
    this.walBytes = currentWal;
    if (currentWal > this.walThresholdBytes && this.options.runWalCheckpoint) {
      const ck = this.options.runWalCheckpoint();
      this.walCheckpointsRun++;
      if (typeof ck.walBytesAfter === 'number') {
        this.walBytes = ck.walBytesAfter;
      }
      this.pushAlert({
        ts: this.lastCheckAt,
        level: 'info',
        code: 'WAL_CHECKPOINT',
        message: `Passive WAL checkpoint ran (prev=${Math.round(currentWal / 1048576)}MB, pages=${ck.checkpointed})`,
      });
    }

    if (this.options.sweepGhostVoiceMembers) {
      const swept = Math.max(0, this.options.sweepGhostVoiceMembers());
      if (swept > 0) {
        this.ghostVoiceSweptTotal += swept;
        this.pushAlert({
          ts: this.lastCheckAt,
          level: 'info',
          code: 'GHOST_VOICE_SWEEP',
          message: `Cleaned ${swept} ghost voice session(s)`,
        });
      }
    }

    this.status = degraded ? 'degraded' : 'healthy';
    return this.getSnapshot();
  }

  start(): void {
    if (this.timer) return;
    this.lastTickAt = Date.now();
    this.timer = setInterval(() => {
      this.runCheckNow();
    }, this.checkIntervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  getSnapshot(): WatchdogSnapshot {
    return {
      status: this.status,
      lastCheckAt: this.lastCheckAt,
      eventLoopLagMs: this.eventLoopLagMs,
      heapUsedMb: this.heapUsedMb,
      walBytes: this.walBytes,
      walCheckpointsRun: this.walCheckpointsRun,
      ghostVoiceSweptTotal: this.ghostVoiceSweptTotal,
      alerts: [...this.alerts],
    };
  }
}
