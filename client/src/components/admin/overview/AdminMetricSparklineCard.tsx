import React, { useId, useMemo, useState } from 'react';
import { computeSparklineGeometry } from '../../../utils/adminHelpers';

export interface MetricSnapshot {
  ts: number;
  memoryHeapUsedMb: number;
  memoryRssMb: number;
  cpuPercent?: number;
  cpuCores?: number;
  systemTotalMemMb?: number;
  systemUsedMemMb?: number;
  uptimeSeconds?: number;
  onlineUsers: number;
  activeVoiceRooms: number;
  voiceParticipantsCount?: number;
  messagesPerMin?: number;
  eventLoopLagMs?: number;
  storageEngine?: string;
  pendingStorageWrites?: number;
}

export function normalizeMetricSnapshot(
  raw: Record<string, unknown>,
  fallbackTs = Date.now()
): MetricSnapshot {
  return {
    ts: Number(raw.ts) || fallbackTs,
    memoryHeapUsedMb: Number(raw.memoryHeapUsedMb ?? raw.memoryMB) || 0,
    memoryRssMb: Number(raw.memoryRssMb ?? raw.memoryRssMB) || 0,
    cpuPercent: typeof raw.cpuPercent === 'number' ? Number(raw.cpuPercent) : 0,
    cpuCores: typeof raw.cpuCores === 'number' ? Number(raw.cpuCores) : undefined,
    systemTotalMemMb:
      typeof raw.systemTotalMemMb === 'number'
        ? Number(raw.systemTotalMemMb)
        : typeof raw.systemTotalMemMB === 'number'
        ? Number(raw.systemTotalMemMB)
        : undefined,
    systemUsedMemMb:
      typeof raw.systemUsedMemMb === 'number'
        ? Number(raw.systemUsedMemMb)
        : typeof raw.systemUsedMemMB === 'number'
        ? Number(raw.systemUsedMemMB)
        : undefined,
    uptimeSeconds:
      typeof raw.uptimeSeconds === 'number'
        ? Number(raw.uptimeSeconds)
        : typeof raw.uptime === 'number'
        ? Number(raw.uptime)
        : undefined,
    onlineUsers: Number(raw.onlineUsers ?? raw.onlineUsersCount ?? raw.activeSocketsCount) || 0,
    activeVoiceRooms: Number(raw.activeVoiceRooms ?? raw.activeVoiceRoomsCount) || 0,
    voiceParticipantsCount:
      typeof raw.voiceParticipantsCount === 'number' ? Number(raw.voiceParticipantsCount) : 0,
    messagesPerMin: typeof raw.messagesPerMin === 'number' ? Number(raw.messagesPerMin) : 0,
    eventLoopLagMs: typeof raw.eventLoopLagMs === 'number' ? Number(raw.eventLoopLagMs) : 0,
    storageEngine: typeof raw.storageEngine === 'string' ? raw.storageEngine : undefined,
    pendingStorageWrites:
      typeof raw.pendingStorageWrites === 'number' ? Number(raw.pendingStorageWrites) : 0,
  };
}

export const SparklineCard: React.FC<{
  title: string;
  valueLabel: string;
  subLabel: string;
  values: number[];
  secondaryValues?: number[];
  timestamps?: number[];
  strokeColor: string;
  secondaryStrokeColor?: string;
  unit: string;
  secondaryUnit?: string;
  intervalLabel?: string;
}> = ({
  title,
  valueLabel,
  subLabel,
  values,
  secondaryValues,
  timestamps,
  strokeColor,
  secondaryStrokeColor,
  unit,
  secondaryUnit,
  intervalLabel = '5sn',
}) => {
  const gradId = useId();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 260;
  const height = 64;
  const pad = 4;

  const { linePath, areaPath, secondaryPath, minVal, maxVal, primaryPts, secondaryPts } = useMemo(
    () => computeSparklineGeometry(values, secondaryValues, width, height, pad),
    [values, secondaryValues]
  );

  const activePoint =
    hoverIdx !== null && primaryPts.length > 0
      ? primaryPts[Math.min(Math.max(0, hoverIdx), primaryPts.length - 1)]
      : null;
  const activeSecPoint =
    hoverIdx !== null && secondaryPts.length > 0
      ? secondaryPts[Math.min(Math.max(0, hoverIdx), secondaryPts.length - 1)]
      : null;
  const activeTs =
    hoverIdx !== null && timestamps && timestamps.length > 0
      ? timestamps[Math.min(Math.max(0, hoverIdx), timestamps.length - 1)]
      : null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || primaryPts.length === 0) return;
    const relX = Math.min(Math.max(0, e.clientX - rect.left), rect.width) / rect.width;
    const idx = Math.round(relX * (primaryPts.length - 1));
    setHoverIdx(idx);
  };

  return (
    <div className="p-4 rounded-2xl ios-glass-card border border-white/10 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-white/55">{title}</div>
          <div className="text-lg font-extrabold text-white mt-0.5">{valueLabel}</div>
        </div>
        <div className="text-right text-[10px] font-mono text-white/45">
          <div>Max: {maxVal} {unit}</div>
          <div>Min: {minVal} {unit}</div>
        </div>
      </div>

      <div className="rounded-xl bg-black/30 border border-white/5 p-2 relative">
        {activePoint && (
          <div className="absolute right-2 top-1.5 z-10 px-2 py-0.5 rounded-md bg-slate-950/90 border border-white/15 text-[10px] font-mono text-white pointer-events-none shadow-lg">
            {activeTs ? `${new Date(activeTs).toLocaleTimeString('tr-TR')} · ` : ''}
            <span style={{ color: strokeColor }} className="font-bold">
              {activePoint.val}{unit ? ` ${unit}` : ''}
            </span>
            {activeSecPoint !== null && (
              <span style={{ color: secondaryStrokeColor || '#cbd5e1' }} className="ml-1.5">
                / {activeSecPoint.val}{secondaryUnit !== undefined ? (secondaryUnit ? ` ${secondaryUnit}` : '') : (unit ? ` ${unit}` : '')}
              </span>
            )}
          </div>
        )}
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-16 overflow-visible cursor-crosshair"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.32" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${gradId})`} />
          {secondaryPath && secondaryStrokeColor && (
            <path d={secondaryPath} fill="none" stroke={secondaryStrokeColor} strokeWidth="1.5" strokeDasharray="3 3" opacity="0.7" />
          )}
          <path d={linePath} fill="none" stroke={strokeColor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          {activePoint && (
            <>
              <line x1={activePoint.x} y1={0} x2={activePoint.x} y2={height} stroke="rgba(255,255,255,0.35)" strokeWidth="1" strokeDasharray="2 2" />
              {activeSecPoint && (
                <circle cx={activeSecPoint.x} cy={activeSecPoint.y} r={3} fill={secondaryStrokeColor || '#fff'} stroke="#020617" strokeWidth={1.2} />
              )}
              <circle cx={activePoint.x} cy={activePoint.y} r={3.5} fill={strokeColor} stroke="#020617" strokeWidth={1.5} />
            </>
          )}
        </svg>
      </div>

      <div className="flex items-center justify-between text-[10px] text-white/45">
        <span>{subLabel}</span>
        <span>Son {values.length || 1} ölçüm ({intervalLabel})</span>
      </div>
    </div>
  );
};
