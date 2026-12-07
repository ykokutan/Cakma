import React from 'react';
import { AlertTriangle, Copy, RefreshCw, RotateCcw } from 'lucide-react';
import { authFetch, getLastRequestId, getStoredServerHost, isCapacitorRuntime, isTauriRuntime } from '../utils/authFetch';

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorSummary: string;
  supportCode: string;
  copied: boolean;
}

function sanitizeTelemetryText(input: unknown, maxLen: number): string {
  return String(input || '')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/([?&](?:token|mt|key|code|secret)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL]')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  private lastReportedAt = 0;

  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      errorSummary: '',
      supportCode: '',
      copied: false,
    };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    const cleanMsg = sanitizeTelemetryText(error?.message || 'Beklenmeyen arayüz hatası', 180);
    const supportCode = getLastRequestId() || `REQ-${Date.now().toString(36).toUpperCase()}`;
    return {
      hasError: true,
      errorMessage: cleanMsg,
      errorSummary: cleanMsg,
      supportCode,
      copied: false,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const cleanMsg = sanitizeTelemetryText(error?.message || 'Bilinmeyen hata', 180);
    const cleanStack = sanitizeTelemetryText(info?.componentStack || '', 120);
    const supportCode = this.state.supportCode || getLastRequestId() || `REQ-${Date.now().toString(36).toUpperCase()}`;
    const summary = `[${supportCode}] ${cleanMsg}${cleanStack ? `\n${cleanStack}` : ''}`;
    this.setState({ errorMessage: cleanMsg, errorSummary: summary, supportCode });

    const now = Date.now();
    if (now - this.lastReportedAt < 10_000) return;
    this.lastReportedAt = now;

    try {
      const host = getStoredServerHost();
      const platform = isTauriRuntime() ? 'desktop' : isCapacitorRuntime() ? 'android' : 'web';
      void authFetch(host, '/api/client-errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: cleanMsg,
          componentStack: cleanStack,
          platform,
          version: '4.0.2',
        }),
      }).catch(() => {});
    } catch {
      // ignore telemetry transport errors
    }
  }

  private handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '', errorSummary: '', supportCode: '', copied: false });
  };

  private handleReload = () => {
    window.location.reload();
  };

  private handleCopy = () => {
    try {
      void navigator.clipboard?.writeText(this.state.errorSummary || this.state.errorMessage);
      this.setState({ copied: true });
      window.setTimeout(() => this.setState({ copied: false }), 2000);
    } catch {}
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full flex items-center justify-center p-6 bg-[#070911] text-white">
        <div className="w-full max-w-md rounded-3xl border border-rose-500/30 bg-white/[0.04] backdrop-blur-2xl p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-500/20 border border-rose-400/30 flex items-center justify-center text-rose-300 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Arayüzde Beklenmeyen Bir Hata Oluştu</h2>
              <p className="text-[11px] text-white/55">
                Ses bağlantınız ve verileriniz güvende. Sayfayı yenilemeden kurtarmayı deneyebilirsiniz.
              </p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-black/45 border border-white/10 font-mono text-[11px] text-rose-200 break-words max-h-28 overflow-y-auto space-y-1">
            <div>{this.state.errorMessage || 'Bilinmeyen bileşen hatası'}</div>
            {this.state.supportCode && (
              <div className="text-[10px] text-amber-300/90">Destek Kodu: {this.state.supportCode}</div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleRecover}
              className="flex-1 min-w-[140px] py-2 px-3 rounded-xl bg-blue-500 hover:bg-blue-400 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Yenilemeden Kurtar</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Yeniden Yükle</span>
            </button>
            <button
              type="button"
              onClick={this.handleCopy}
              className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-white/80 text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{this.state.copied ? 'Destek Kodu Kopyalandı' : 'Destek Kodu Kopyala'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
