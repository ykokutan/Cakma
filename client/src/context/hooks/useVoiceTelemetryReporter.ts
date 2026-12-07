import { useEffect } from 'react';
import { authFetch } from '../../utils/authFetch';
import { getNetworkMetricsSnapshot } from '../NetworkMetricsContext';

export function useVoiceTelemetryReporter(params: {
  isAuthenticated: boolean;
  connectedVoiceChannelId: string | null;
  currentServerHost: string;
  voiceTransportMode: 'p2p' | 'sfu';
  peerConnectionsRef: React.MutableRefObject<Map<string, RTCPeerConnection>>;
}) {
  const {
    isAuthenticated,
    connectedVoiceChannelId,
    currentServerHost,
    voiceTransportMode,
    peerConnectionsRef,
  } = params;

  useEffect(() => {
    if (!isAuthenticated || !connectedVoiceChannelId) return;

    const reportSample = async () => {
      try {
        const net = getNetworkMetricsSnapshot();
        let rttMs = Math.max(0, net.ping || 25);
        let jitterMs = 4;
        let packetLossPct = Math.max(0, Math.min(100, net.packetLoss || 0));

        const firstPc = Array.from(peerConnectionsRef.current.values())[0];
        if (firstPc && typeof firstPc.getStats === 'function') {
          try {
            const report = await firstPc.getStats();
            report.forEach((rawStat: unknown) => {
              const stat = rawStat as {
                type?: string;
                kind?: string;
                roundTripTime?: number;
                jitter?: number;
                packetsLost?: number;
                packetsReceived?: number;
              };
              if (stat.type === 'remote-inbound-rtp' && stat.kind === 'audio') {
                if (typeof stat.roundTripTime === 'number') {
                  rttMs = Math.round(stat.roundTripTime * 1000);
                }
                if (typeof stat.jitter === 'number') {
                  jitterMs = Math.round(stat.jitter * 1000 * 10) / 10;
                }
                if (typeof stat.packetsLost === 'number' && typeof stat.packetsReceived === 'number') {
                  const total = stat.packetsLost + stat.packetsReceived;
                  if (total > 0) {
                    packetLossPct = Math.round((stat.packetsLost / total) * 10000) / 100;
                  }
                }
              }
            });
          } catch {
            // keep network fallback stats
          }
        }

        await authFetch(currentServerHost, '/api/telemetry/voice-mos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rttMs,
            jitterMs,
            packetLossPct,
            transport: voiceTransportMode,
            channelId: connectedVoiceChannelId,
          }),
        });
      } catch {
        // telemetry errors are always non-fatal
      }
    };

    const initTimer = window.setTimeout(() => void reportSample(), 8000);
    const intervalId = window.setInterval(() => void reportSample(), 30_000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(intervalId);
    };
  }, [isAuthenticated, connectedVoiceChannelId, currentServerHost, voiceTransportMode, peerConnectionsRef]);
}
