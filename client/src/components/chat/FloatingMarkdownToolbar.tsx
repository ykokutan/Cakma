import React from 'react';
import { Bold, Code, EyeOff, Italic, Link2, Quote } from 'lucide-react';
import type { MarkdownFormatAction } from '../../utils/chatUiHelpers';

interface FloatingMarkdownToolbarProps {
  onFormat: (action: MarkdownFormatAction) => void;
}

const ACTIONS: Array<{ id: MarkdownFormatAction; label: string; icon: React.ReactNode }> = [
  { id: 'bold', label: 'Kalın (**...**)', icon: <Bold className="w-3.5 h-3.5" /> },
  { id: 'italic', label: 'İtalik (*...*)', icon: <Italic className="w-3.5 h-3.5" /> },
  { id: 'code', label: 'Kod (`...`)', icon: <Code className="w-3.5 h-3.5" /> },
  { id: 'spoiler', label: 'Spoiler (||...||)', icon: <EyeOff className="w-3.5 h-3.5" /> },
  { id: 'quote', label: 'Alıntı (>)', icon: <Quote className="w-3.5 h-3.5" /> },
  { id: 'link', label: 'Bağlantı', icon: <Link2 className="w-3.5 h-3.5" /> },
];

export const FloatingMarkdownToolbar: React.FC<FloatingMarkdownToolbarProps> = ({ onFormat }) => {
  return (
    <div
      role="toolbar"
      aria-label="Metin biçimlendirme araçları"
      onMouseDown={(e) => e.preventDefault()}
      className="absolute -top-11 left-3 z-30 inline-flex items-center gap-0.5 px-1.5 py-1 rounded-full spatial-popover border border-white/15 shadow-2xl animate-capsule-pop select-none"
    >
      {ACTIONS.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onFormat(item.id)}
          title={item.label}
          aria-label={item.label}
          className="w-7 h-7 rounded-full hover:bg-white/15 text-white/75 hover:text-white flex items-center justify-center transition"
        >
          {item.icon}
        </button>
      ))}
    </div>
  );
};
