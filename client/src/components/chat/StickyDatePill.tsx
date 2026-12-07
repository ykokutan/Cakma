import React, { useEffect, useRef, useState } from 'react';

interface StickyDatePillProps {
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  refreshKey: string | number;
}

export const StickyDatePill: React.FC<StickyDatePillProps> = ({
  scrollContainerRef,
  refreshKey,
}) => {
  const [label, setLabel] = useState<string>('');
  const [visible, setVisible] = useState(false);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const onScroll = () => {
      const dividers = el.querySelectorAll<HTMLElement>('[data-date-label]');
      let currentLabel = '';
      const topThreshold = el.scrollTop + 28;
      dividers.forEach((node) => {
        if (node.offsetTop <= topThreshold) {
          currentLabel = node.getAttribute('data-date-label') || currentLabel;
        }
      });
      if (currentLabel && el.scrollTop > 40) {
        setLabel(currentLabel);
        setVisible(true);
        if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = window.setTimeout(() => setVisible(false), 1400);
      } else {
        setVisible(false);
      }
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [scrollContainerRef, refreshKey]);

  if (!visible || !label) return null;

  return (
    <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 animate-capsule-pop">
      <div className="px-3 py-1 rounded-full spatial-capsule border border-white/15 text-[11px] font-bold text-white/85 shadow-xl">
        {label}
      </div>
    </div>
  );
};
