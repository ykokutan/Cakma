import React from 'react';

const FN_KEYS = [
  { label: 'Esc', key: 'Escape', code: 'Escape' },
  { label: 'F1', key: 'F1', code: 'F1' },
  { label: 'F2', key: 'F2', code: 'F2' },
  { label: 'F3', key: 'F3', code: 'F3' },
  { label: 'F4', key: 'F4', code: 'F4' },
  { label: 'F5', key: 'F5', code: 'F5' },
  { label: 'F6', key: 'F6', code: 'F6' },
  { label: 'F7', key: 'F7', code: 'F7' },
  { label: 'F8', key: 'F8', code: 'F8' },
  { label: 'F9', key: 'F9', code: 'F9' },
  { label: 'F10', key: 'F10', code: 'F10' },
  { label: 'F11', key: 'F11', code: 'F11' },
  { label: 'F12', key: 'F12', code: 'F12' },
  { label: 'Del', key: 'Delete', code: 'Delete' },
  { label: '⌫ Sil', key: 'Backspace', code: 'Backspace' },
];

export interface RemoteAssistVirtualKeyboardProps {
  canSendPointerControl: boolean;
  stickyMods: { ctrl: boolean; alt: boolean; shift: boolean; meta: boolean };
  setStickyMods: React.Dispatch<React.SetStateAction<{ ctrl: boolean; alt: boolean; shift: boolean; meta: boolean }>>;
  onVirtualKey: (key: string, code: string) => Promise<void>;
}

export const RemoteAssistVirtualKeyboard: React.FC<RemoteAssistVirtualKeyboardProps> = ({
  canSendPointerControl,
  stickyMods,
  setStickyMods,
  onVirtualKey,
}) => {
  return (
    <div className="px-3 py-2.5 border-t border-white/10 bg-[#10131e] select-none shrink-0 space-y-1.5">
      <div className="flex flex-wrap items-center justify-center gap-1">
        {FN_KEYS.map((k) => (
          <button key={k.code} type="button" disabled={!canSendPointerControl} onClick={() => void onVirtualKey(k.key, k.code)} className="px-2 py-1 rounded-md bg-white/[0.07] hover:bg-white/20 disabled:opacity-40 border border-white/10 text-[11px] font-mono text-white/90 transition">
            {k.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '*', '-'].map((ch) => (
          <button key={ch} type="button" disabled={!canSendPointerControl} onClick={() => void onVirtualKey(ch, `Digit${ch}`)} className="min-w-[32px] px-2 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/20 disabled:opacity-40 border border-white/10 text-xs font-semibold text-white transition">
            {ch}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1">
        <button type="button" disabled={!canSendPointerControl} onClick={() => void onVirtualKey('Tab', 'Tab')} className="px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-40 border border-white/10 text-[11px] font-semibold text-white/90 transition">
          Tab
        </button>
        {['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', 'Ğ', 'Ü'].map((ch) => (
          <button key={ch} type="button" disabled={!canSendPointerControl} onClick={() => void onVirtualKey(stickyMods.shift ? ch : ch.toLowerCase(), `Key${ch}`)} className="min-w-[32px] px-2 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/20 disabled:opacity-40 border border-white/10 text-xs font-semibold text-white transition">
            {ch}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1">
        <button type="button" disabled={!canSendPointerControl} onClick={() => void onVirtualKey('CapsLock', 'CapsLock')} className="px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-40 border border-white/10 text-[11px] font-semibold text-white/90 transition">
          Caps
        </button>
        {['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ş', 'İ'].map((ch) => (
          <button key={ch} type="button" disabled={!canSendPointerControl} onClick={() => void onVirtualKey(stickyMods.shift ? ch : ch.toLowerCase(), `Key${ch}`)} className="min-w-[32px] px-2 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/20 disabled:opacity-40 border border-white/10 text-xs font-semibold text-white transition">
            {ch}
          </button>
        ))}
        <button type="button" disabled={!canSendPointerControl} onClick={() => void onVirtualKey('Enter', 'Enter')} className="px-3 py-1.5 rounded-md bg-emerald-500/25 hover:bg-emerald-500/40 disabled:opacity-40 border border-emerald-400/30 text-[11px] font-bold text-emerald-200 transition">
          Enter ↵
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1">
        <button type="button" disabled={!canSendPointerControl} onClick={() => setStickyMods((s) => ({ ...s, shift: !s.shift }))} className={`px-3 py-1.5 rounded-md border text-[11px] font-bold transition ${stickyMods.shift ? 'bg-sky-500 text-white border-sky-400' : 'bg-white/10 hover:bg-white/20 text-white/90 border-white/10'}`}>
          Shift
        </button>
        {['Z', 'X', 'C', 'V', 'B', 'N', 'M', 'Ö', 'Ç', '.'].map((ch) => (
          <button key={ch} type="button" disabled={!canSendPointerControl} onClick={() => void onVirtualKey(stickyMods.shift ? ch : ch.toLowerCase(), `Key${ch}`)} className="min-w-[32px] px-2 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/20 disabled:opacity-40 border border-white/10 text-xs font-semibold text-white transition">
            {ch}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1">
        {([
          { id: 'ctrl', label: 'Ctrl' },
          { id: 'meta', label: 'Win' },
          { id: 'alt', label: 'Alt' },
        ] as const).map((m) => (
          <button key={m.id} type="button" disabled={!canSendPointerControl} onClick={() => setStickyMods((s) => ({ ...s, [m.id]: !s[m.id] }))} className={`px-3 py-1.5 rounded-md border text-[11px] font-bold transition ${stickyMods[m.id] ? 'bg-sky-500 text-white border-sky-400' : 'bg-white/10 hover:bg-white/20 text-white/90 border-white/10'}`}>
            {m.label}
          </button>
        ))}
        <button type="button" disabled={!canSendPointerControl} onClick={() => void onVirtualKey(' ', 'Space')} className="w-40 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/20 disabled:opacity-40 border border-white/10 text-[11px] font-semibold text-white/80 transition">
          Boşluk
        </button>
        {[
          { label: '←', key: 'ArrowLeft', code: 'ArrowLeft' },
          { label: '↑', key: 'ArrowUp', code: 'ArrowUp' },
          { label: '↓', key: 'ArrowDown', code: 'ArrowDown' },
          { label: '→', key: 'ArrowRight', code: 'ArrowRight' },
        ].map((a) => (
          <button key={a.code} type="button" disabled={!canSendPointerControl} onClick={() => void onVirtualKey(a.key, a.code)} className="px-2.5 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/20 disabled:opacity-40 border border-white/10 text-xs font-bold text-white transition">
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
};
