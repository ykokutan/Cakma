export type AuditDateRange = 'all' | 'today' | '24h' | '7d';

export function generateStrongPassword(length = 14): string {
  const targetLen = Math.max(8, length);
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*_-+=?';
  const all = `${upper}${lower}${digits}${symbols}`;

  const randomValues = new Uint32Array(targetLen + 4);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(randomValues);
  } else {
    for (let i = 0; i < randomValues.length; i++) {
      randomValues[i] = Math.floor(Math.random() * 0xffffffff);
    }
  }

  const pick = (pool: string, seed: number) => pool[seed % pool.length];
  const chars = [
    pick(upper, randomValues[0]),
    pick(lower, randomValues[1]),
    pick(digits, randomValues[2]),
    pick(symbols, randomValues[3]),
  ];

  for (let i = 4; i < targetLen; i++) {
    chars.push(pick(all, randomValues[i]));
  }

  // Fisher-Yates shuffle using remaining randomness
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomValues[i % randomValues.length] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export function resolveVoiceChannelLabel(
  channelId: string | undefined,
  servers: Array<{ name: string; channels?: Array<{ id: string; name: string }> }>
): { serverName: string; channelName: string; label: string } {
  if (!channelId) {
    return { serverName: '', channelName: '', label: 'Bilinmeyen Kanal' };
  }
  for (const srv of servers) {
    const ch = (srv.channels || []).find((c) => c.id === channelId);
    if (ch) {
      return {
        serverName: srv.name,
        channelName: ch.name,
        label: `${srv.name} / #${ch.name}`,
      };
    }
  }
  return { serverName: '', channelName: channelId, label: channelId };
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportRowsToCsv(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function parseLogEpochMs(log: { id?: string; timestamp?: string }): number | null {
  const ts = String(log.timestamp || '').trim();
  if (ts) {
    // Support ISO or RFC timestamps directly
    if (/\d{4}-\d{2}-\d{2}/.test(ts) || /[TtZz]/.test(ts)) {
      const parsed = Date.parse(ts);
      if (!Number.isNaN(parsed)) return parsed;
    }
    // Support Turkish DD.MM.YYYY HH:mm(:ss)
    const trMatch = ts.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (trMatch) {
      const day = Number(trMatch[1]);
      const month = Number(trMatch[2]) - 1;
      const year = Number(trMatch[3]);
      const hr = Number(trMatch[4] || 0);
      const min = Number(trMatch[5] || 0);
      const sec = Number(trMatch[6] || 0);
      return new Date(year, month, day, hr, min, sec).getTime();
    }
  }
  // Fallback to server-generated id (`log-<epochMs>-...`) when timestamp is time-only (HH:MM:SS)
  if (typeof log.id === 'string') {
    const idMatch = log.id.match(/^log-(\d{10,15})\b/);
    if (idMatch) {
      const n = Number(idMatch[1]);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

export function filterAuditLogsByDateRange<T extends { id?: string; timestamp?: string }>(
  logs: T[],
  range: AuditDateRange,
  nowMs: number = Date.now()
): T[] {
  if (range === 'all') return logs;
  let cutoffMs = 0;
  if (range === 'today') {
    const startOfDay = new Date(nowMs);
    startOfDay.setHours(0, 0, 0, 0);
    cutoffMs = startOfDay.getTime();
  } else if (range === '24h') {
    cutoffMs = nowMs - 24 * 60 * 60 * 1000;
  } else if (range === '7d') {
    cutoffMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  }

  return logs.filter((log) => {
    const epoch = parseLogEpochMs(log);
    if (epoch === null) {
      const ts = String(log.timestamp || '').trim();
      // Keep time-only boot entries (HH:MM:SS) visible across recent windows, reject invalid/unknown strings
      return /^\d{1,2}:\d{2}(:\d{2})?/.test(ts);
    }
    return epoch >= cutoffMs;
  });
}

/**
 * Formats seconds unambiguously in Turkish using `g / sa / dk / sn` units
 * (avoiding confusing `d` for dakika vs English days).
 */
export function formatAdminUptime(seconds?: number): string {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  if (total === 0) return '0sn';
  const days = Math.floor(total / 86400);
  const hrs = Math.floor((total % 86400) / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (days > 0) return `${days}g ${hrs}sa ${mins}dk`;
  if (hrs > 0) return `${hrs}sa ${mins}dk ${secs}sn`;
  if (mins > 0) return `${mins}dk ${secs}sn`;
  return `${secs}sn`;
}

/** Formats raw byte counts cleanly into B / KB / MB / GB. */
export function formatAdminBytes(bytes?: number): string {
  const b = Math.max(0, Number(bytes) || 0);
  if (b < 1024) return `${b} B`;
  const kb = b / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export interface SparklinePoint {
  x: number;
  y: number;
  val: number;
}

export interface SparklineGeometry {
  linePath: string;
  areaPath: string;
  secondaryPath: string;
  minVal: number;
  maxVal: number;
  secondaryMinVal?: number;
  secondaryMaxVal?: number;
  primaryPts: SparklinePoint[];
  secondaryPts: SparklinePoint[];
}

/**
 * Computes SVG geometry for primary and optional secondary metric series using
 * independent Y normalization so primary Min/Max never get polluted by secondary units,
 * and flat non-zero lines render mid-chart instead of pinned to ceiling or floor.
 */
export function computeSparklineGeometry(
  values: number[],
  secondaryValues: number[] | undefined,
  width = 260,
  height = 64,
  pad = 4
): SparklineGeometry {
  const src = values.length > 0 ? values : [0];
  const minVal = Math.min(...src);
  const maxVal = Math.max(...src);

  const normalizeSeries = (series: number[]): SparklinePoint[] => {
    const sMin = Math.min(...series);
    const sMax = Math.max(...series);
    const span = sMax - sMin;
    const flatY = sMax === 0 ? height - pad - 2 : Math.round(height / 2);

    const calcY = (val: number) =>
      span === 0
        ? flatY
        : height - pad - ((val - sMin) / span) * (height - pad * 2);

    if (series.length === 1) {
      const y = calcY(series[0]);
      return [
        { x: pad, y, val: series[0] },
        { x: width - pad, y, val: series[0] },
      ];
    }

    return series.map((val, idx) => ({
      x: pad + (idx / (series.length - 1)) * (width - pad * 2),
      y: calcY(val),
      val,
    }));
  };

  const primaryPts = normalizeSeries(src);
  const linePath = primaryPts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${primaryPts[primaryPts.length - 1].x.toFixed(1)} ${height} L ${primaryPts[0].x.toFixed(1)} ${height} Z`;

  let secondaryPath = '';
  let secondaryPts: SparklinePoint[] = [];
  let secondaryMinVal: number | undefined;
  let secondaryMaxVal: number | undefined;

  if (secondaryValues && secondaryValues.length > 0) {
    secondaryMinVal = Math.min(...secondaryValues);
    secondaryMaxVal = Math.max(...secondaryValues);
    secondaryPts = normalizeSeries(secondaryValues);
    secondaryPath = secondaryPts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
  }

  return {
    linePath,
    areaPath,
    secondaryPath,
    minVal,
    maxVal,
    secondaryMinVal,
    secondaryMaxVal,
    primaryPts,
    secondaryPts,
  };
}
