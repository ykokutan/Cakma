import React from 'react';
import { ShieldCheck, CheckCircle2 } from 'lucide-react';

interface MemberScreeningGateBarProps {
  serverName: string;
  welcomePrompt?: string;
  onAcceptRules: () => void;
}

export const MemberScreeningGateBar: React.FC<MemberScreeningGateBarProps> = ({
  serverName,
  welcomePrompt,
  onAcceptRules,
}) => {
  return (
    <div className="rounded-3xl border border-emerald-400/35 bg-[#121926]/95 backdrop-blur-xl px-4 py-3.5 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-9 h-9 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="min-w-0 space-y-0.5">
          <div className="text-xs font-bold text-white flex items-center gap-1.5">
            <span>{serverName} — Üye Doğrulama ve Kurallar</span>
          </div>
          <p className="text-xs text-white/65 leading-snug line-clamp-2">
            {welcomePrompt?.trim() ||
              'Bu sunucuda mesaj gönderebilmek için topluluk kurallarını okuyup onaylamanız gerekiyor.'}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onAcceptRules}
        className="px-4 py-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/25 transition shrink-0"
      >
        <CheckCircle2 className="w-4 h-4" />
        <span>Kuralları Okudum ve Onaylıyorum</span>
      </button>
    </div>
  );
};
