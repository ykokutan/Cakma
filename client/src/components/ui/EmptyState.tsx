import React from 'react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  compact = false,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        compact ? 'py-6 px-3 gap-2' : 'py-10 px-6 gap-3'
      } ${className}`}
    >
      {icon && (
        <div
          className={`${
            compact ? 'w-10 h-10 rounded-xl' : 'w-14 h-14 rounded-2xl'
          } ui-surface-card border flex items-center justify-center text-white/70 shadow-lg`}
        >
          {icon}
        </div>
      )}
      <div className="space-y-1 max-w-xs">
        <div className={`${compact ? 'text-xs' : 'text-sm'} font-bold text-white/90`}>{title}</div>
        {description && <p className="text-[11px] text-white/50 leading-relaxed">{description}</p>}
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 px-3.5 py-1.5 rounded-xl ui-accent-bg text-xs font-semibold transition"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};
