import React from 'react';
import { ChevronRight, RotateCcw, Save, ShieldAlert, X } from 'lucide-react';
import { isTauriRuntime } from '../../utils/authFetch';

export interface WorkspaceNavBadge {
  text: string;
  tone?: 'neutral' | 'emerald' | 'amber' | 'rose' | 'sky' | 'indigo';
}

export interface WorkspaceNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: WorkspaceNavBadge;
  dirty?: boolean;
  disabled?: boolean;
  children?: Array<{
    id: string;
    label: string;
    active?: boolean;
    onClick: () => void;
  }>;
}

export interface WorkspaceNavGroup {
  title: string;
  items: WorkspaceNavItem[];
}

export interface WorkspaceShellProps {
  modalRef?: React.RefObject<HTMLDivElement | null>;
  ariaLabel: string;
  accent?: 'indigo' | 'amber';
  brandTitle: React.ReactNode;
  brandSubtitle?: React.ReactNode;
  brandIcon?: React.ReactNode;
  navGroups: WorkspaceNavGroup[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  sidebarTopSlot?: React.ReactNode;
  sidebarFooterSlot?: React.ReactNode;
  breadcrumbs: string[];
  headerActionsSlot?: React.ReactNode;
  onClose: () => void;
  topBannerSlot?: React.ReactNode;
  floatingBarSlot?: React.ReactNode;
  children: React.ReactNode;
  contentScrollRef?: React.RefObject<HTMLDivElement | null>;
}

const BADGE_TONE_CLASSES: Record<NonNullable<WorkspaceNavBadge['tone']>, string> = {
  neutral: 'bg-white/10 text-white/75 border-white/15',
  emerald: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35',
  amber: 'bg-amber-500/20 text-amber-200 border-amber-400/35',
  rose: 'bg-rose-500/20 text-rose-200 border-rose-400/35',
  sky: 'bg-sky-500/20 text-sky-200 border-sky-400/35',
  indigo: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/35',
};

export const WorkspaceStatusBadge: React.FC<{
  text: string;
  tone?: WorkspaceNavBadge['tone'];
  className?: string;
}> = ({ text, tone = 'neutral', className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-bold tracking-wide uppercase tabular-nums ${BADGE_TONE_CLASSES[tone]} ${className}`}
  >
    {text}
  </span>
);

export const WorkspaceSectionHeader: React.FC<{
  title: string;
  description?: string;
  rightSlot?: React.ReactNode;
}> = ({ title, description, rightSlot }) => (
  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-white/[0.08]">
    <div className="min-w-0">
      <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">{title}</h2>
      {description && <p className="text-xs text-white/55 mt-0.5 leading-relaxed">{description}</p>}
    </div>
    {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
  </div>
);

export const WorkspaceCard: React.FC<{
  cardId?: string;
  highlighted?: boolean;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  headerRight?: React.ReactNode;
  tone?: 'default' | 'accent' | 'amber' | 'rose' | 'emerald';
  className?: string;
  children: React.ReactNode;
}> = ({
  cardId,
  highlighted = false,
  title,
  subtitle,
  icon,
  headerRight,
  tone = 'default',
  className = '',
  children,
}) => {
  const toneBorder =
    tone === 'amber'
      ? 'border-amber-400/25 bg-gradient-to-br from-amber-500/[0.08] via-white/[0.03] to-black/30'
      : tone === 'rose'
      ? 'border-rose-400/25 bg-gradient-to-br from-rose-500/[0.08] via-white/[0.03] to-black/30'
      : tone === 'emerald'
      ? 'border-emerald-400/25 bg-gradient-to-br from-emerald-500/[0.08] via-white/[0.03] to-black/30'
      : tone === 'accent'
      ? 'border-indigo-400/25 bg-gradient-to-br from-indigo-500/[0.10] via-white/[0.03] to-black/30'
      : 'border-white/[0.09] bg-gradient-to-br from-white/[0.055] via-white/[0.025] to-black/30';

  return (
    <section
      data-setting-card-id={cardId}
      className={`rounded-2xl border backdrop-blur-xl p-4 sm:p-5 shadow-[0_12px_36px_-18px_rgba(0,0,0,0.75)] transition-all duration-300 ${toneBorder} ${
        highlighted
          ? 'ring-2 ring-amber-400/80 border-amber-400/60 shadow-[0_0_28px_-4px_rgba(251,191,36,0.45)]'
          : ''
      } ${className}`}
    >
      {(title || headerRight || icon) && (
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3.5">
          <div className="flex items-start gap-2.5 min-w-0">
            {icon && (
              <div className="w-8 h-8 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              {title && <div className="text-sm font-bold text-white leading-snug">{title}</div>}
              {subtitle && <div className="text-[11px] text-white/50 mt-0.5 leading-relaxed">{subtitle}</div>}
            </div>
          </div>
          {headerRight && <div className="flex items-center gap-2 shrink-0">{headerRight}</div>}
        </div>
      )}
      {children}
    </section>
  );
};

export interface SegmentedTabItem {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: string;
}

export const WorkspaceSegmentedTabs: React.FC<{
  tabs: SegmentedTabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  accent?: 'indigo' | 'amber';
  rightSlot?: React.ReactNode;
}> = ({ tabs, activeTab, onChange, accent = 'indigo', rightSlot }) => {
  const activeStyle =
    accent === 'amber'
      ? 'bg-gradient-to-r from-amber-500/30 to-teal-500/20 text-amber-100 border-amber-400/45 shadow-sm'
      : 'bg-gradient-to-r from-indigo-500/30 to-sky-500/20 text-white border-indigo-400/45 shadow-sm';

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 p-1.5 rounded-2xl bg-black/35 border border-white/[0.08] backdrop-blur-md">
      <div className="flex flex-wrap items-center gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 whitespace-nowrap ${
                isActive
                  ? activeStyle
                  : 'border-transparent text-white/60 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="px-1.5 py-0.2 rounded-md bg-white/10 text-[10px] font-bold tabular-nums">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {rightSlot && <div className="flex items-center gap-2 shrink-0 pr-1">{rightSlot}</div>}
    </div>
  );
};

export interface FloatingSaveDiffItem {
  key: string;
  label: string;
  before: string;
  after: string;
}

export const WorkspaceFloatingSaveBar: React.FC<{
  visible: boolean;
  changeCount?: number;
  title?: string;
  diffs?: FloatingSaveDiffItem[];
  onReset: () => void;
  onSave: () => void;
  saving?: boolean;
  saveLabel?: string;
  resetLabel?: string;
  readOnlyWarning?: string;
}> = ({
  visible,
  changeCount,
  title = 'Kaydedilmemiş değişiklikler var',
  diffs,
  onReset,
  onSave,
  saving = false,
  saveLabel = 'Değişiklikleri Kaydet',
  resetLabel = 'Geri Al',
  readOnlyWarning,
}) => {
  const [showDiff, setShowDiff] = React.useState(false);
  if (!visible) return null;

  return (
    <div className="fixed bottom-4 inset-x-4 z-[60] flex justify-center pointer-events-none">
      <div className="w-full max-w-[740px] pointer-events-auto animate-spring-in">
        {showDiff && diffs && diffs.length > 0 && (
        <div className="mb-2 rounded-2xl bg-[#0c101b]/95 border border-amber-400/35 backdrop-blur-2xl p-3.5 shadow-2xl max-h-56 overflow-y-auto space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-1">
            Değişiklik Farkı ({diffs.length})
          </div>
          {diffs.map((item) => (
            <div
              key={item.key}
              className="text-xs rounded-xl bg-white/[0.04] border border-white/[0.06] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2"
            >
              <span className="font-semibold text-white/90">{item.label}</span>
              <span className="font-mono text-[11px] flex items-center gap-1.5">
                <span className="text-rose-300/80 line-through max-w-[140px] truncate">{item.before}</span>
                <span className="text-white/40">→</span>
                <span className="text-emerald-300 max-w-[140px] truncate">{item.after}</span>
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl bg-[#0f1524]/95 border border-white/15 backdrop-blur-2xl px-4 py-2.5 shadow-[0_18px_48px_-8px_rgba(0,0,0,0.85)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">
              {title}
              {typeof changeCount === 'number' && changeCount > 0 ? ` (${changeCount} alan)` : ''}
            </div>
            {readOnlyWarning && (
              <div className="text-[10px] text-amber-300 flex items-center gap-1 mt-0.5">
                <ShieldAlert className="w-3 h-3 shrink-0" />
                <span>{readOnlyWarning}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {diffs && diffs.length > 0 && (
            <button
              type="button"
              onClick={() => setShowDiff((p) => !p)}
              className="px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-[11px] font-semibold text-white/80 transition"
            >
              {showDiff ? 'Farkı Gizle' : `Farkı Gör (${diffs.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={onReset}
            className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 text-xs font-semibold text-white/80 transition flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{resetLabel}</span>
          </button>
          {!readOnlyWarning && (
            <button
              type="button"
              disabled={saving}
              onClick={onSave}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 disabled:opacity-50 text-xs font-bold text-slate-950 transition flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Kaydediliyor...' : saveLabel}</span>
            </button>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  modalRef,
  ariaLabel,
  accent = 'indigo',
  brandTitle,
  brandSubtitle,
  brandIcon,
  navGroups,
  activeNavId,
  onSelectNav,
  sidebarTopSlot,
  sidebarFooterSlot,
  breadcrumbs,
  headerActionsSlot,
  onClose,
  topBannerSlot,
  floatingBarSlot,
  children,
  contentScrollRef,
}) => {
  const isTauri = isTauriRuntime();

  const activeClass =
    accent === 'amber'
      ? 'bg-gradient-to-r from-amber-500/25 via-teal-500/15 to-transparent text-white border-amber-400/40 shadow-[0_6px_20px_-8px_rgba(245,158,11,0.55)]'
      : 'bg-gradient-to-r from-indigo-500/28 via-sky-500/15 to-transparent text-white border-indigo-400/40 shadow-[0_6px_20px_-8px_rgba(99,102,241,0.55)]';

  const ambientGlow =
    accent === 'amber'
      ? 'bg-[radial-gradient(circle_at_15%_0%,rgba(245,158,11,0.12),transparent_42%),radial-gradient(circle_at_88%_100%,rgba(20,184,166,0.10),transparent_42%)]'
      : 'bg-[radial-gradient(circle_at_15%_0%,rgba(99,102,241,0.14),transparent_42%),radial-gradient(circle_at_88%_100%,rgba(56,189,248,0.10),transparent_42%)]';

  return (
    <div
      className={`fixed inset-x-0 bottom-0 ${
        isTauri ? 'top-9 border-t border-white/[0.08]' : 'top-0'
      } z-50 bg-[#05070e]/92 backdrop-blur-2xl flex items-stretch justify-stretch`}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className={`relative w-full h-full flex flex-col md:flex-row overflow-hidden text-white ${ambientGlow}`}
      >
        {/* Mobile Header & Horizontal Nav */}
        <div className="md:hidden shrink-0 border-b border-white/[0.08] bg-black/45 backdrop-blur-xl px-3.5 py-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {brandIcon}
              <div className="min-w-0">
                <div className="text-xs font-extrabold uppercase tracking-wider text-white truncate">
                  {brandTitle}
                </div>
                {brandSubtitle && (
                  <div className="text-[10px] text-white/50 truncate">{brandSubtitle}</div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {headerActionsSlot}
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80"
                title="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {sidebarTopSlot && <div>{sidebarTopSlot}</div>}

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {navGroups.flatMap((g) => g.items).map((item) => {
              const Icon = item.icon;
              const isAct = activeNavId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={item.disabled}
                  onClick={() => onSelectNav(item.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border whitespace-nowrap transition flex items-center gap-1.5 shrink-0 ${
                    isAct
                      ? activeClass
                      : 'border-white/[0.06] bg-white/[0.04] text-white/65 hover:text-white'
                  } ${item.disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Desktop Left Navigation Rail */}
        <aside className="hidden md:flex md:w-72 lg:w-[290px] shrink-0 border-r border-white/[0.08] bg-black/35 backdrop-blur-2xl flex-col justify-between p-4 gap-3 overflow-hidden">
          <div className="flex flex-col gap-3.5 min-h-0 flex-1">
            <div className="flex items-center gap-2.5 px-1.5 pt-0.5 shrink-0">
              {brandIcon}
              <div className="min-w-0">
                <div className="text-xs font-extrabold uppercase tracking-wider text-white truncate">
                  {brandTitle}
                </div>
                {brandSubtitle && (
                  <div className="text-[11px] text-white/50 truncate">{brandSubtitle}</div>
                )}
              </div>
            </div>

            {sidebarTopSlot && <div className="shrink-0">{sidebarTopSlot}</div>}

            <nav className="flex-1 overflow-y-auto space-y-4 pr-1 no-scrollbar">
              {navGroups.map((group) => (
                <div key={group.title} className="space-y-1">
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white/35">
                    {group.title}
                  </div>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isAct = activeNavId === item.id;
                      return (
                        <div key={item.id} className="space-y-0.5">
                          <button
                            type="button"
                            disabled={item.disabled}
                            onClick={() => onSelectNav(item.id)}
                            className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold border transition flex items-center justify-between gap-2 ${
                              isAct
                                ? activeClass
                                : 'border-transparent text-white/65 hover:bg-white/[0.06] hover:text-white'
                            } ${item.disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                className={`w-4 h-4 shrink-0 ${
                                  isAct
                                    ? accent === 'amber'
                                      ? 'text-amber-300'
                                      : 'text-indigo-300'
                                    : 'opacity-75'
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </span>
                            <span className="flex items-center gap-1.5 shrink-0">
                              {item.badge && (
                                <span
                                  className={`px-1.5 py-0.5 rounded-md border text-[9px] font-bold tabular-nums ${
                                    BADGE_TONE_CLASSES[item.badge.tone || 'neutral']
                                  }`}
                                >
                                  {item.badge.text}
                                </span>
                              )}
                              {item.dirty && (
                                <span
                                  className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                                  title="Kaydedilmemiş değişiklikler var"
                                />
                              )}
                            </span>
                          </button>

                          {item.children && item.children.length > 0 && (
                            <div className="pl-7 pr-1 space-y-0.5">
                              {item.children.map((sub) => (
                                <button
                                  key={sub.id}
                                  type="button"
                                  onClick={sub.onClick}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition truncate ${
                                    sub.active
                                      ? 'text-white bg-white/[0.08]'
                                      : 'text-white/50 hover:text-white hover:bg-white/[0.04]'
                                  }`}
                                >
                                  {sub.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </div>

          {sidebarFooterSlot && (
            <div className="pt-3 border-t border-white/[0.08] shrink-0">{sidebarFooterSlot}</div>
          )}
        </aside>

        {/* Main Workspace Column */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* Top Breadcrumb + Action Bar */}
          <header
            data-tauri-drag-region={isTauri ? true : undefined}
            className="hidden md:flex items-center justify-between gap-4 px-6 lg:px-8 py-3.5 border-b border-white/[0.08] bg-black/25 backdrop-blur-xl shrink-0"
          >
            <div
              data-tauri-drag-region={isTauri ? true : undefined}
              className="flex-1 flex items-center gap-1.5 text-xs min-w-0 select-none"
            >
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={`${crumb}-${idx}`}>
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-white/30 shrink-0 pointer-events-none" />}
                  <span
                    data-tauri-drag-region={isTauri ? true : undefined}
                    className={`truncate pointer-events-none ${
                      idx === breadcrumbs.length - 1
                        ? 'font-bold text-white'
                        : 'font-medium text-white/50'
                    }`}
                  >
                    {crumb}
                  </span>
                </React.Fragment>
              ))}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {headerActionsSlot}
              <button
                type="button"
                onClick={onClose}
                className="group flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-xs font-semibold text-white/75 hover:text-white transition"
                title="Kapat (Esc)"
              >
                <span className="hidden sm:inline font-mono text-[10px] text-white/50 group-hover:text-white/80">
                  ESC
                </span>
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {topBannerSlot && <div className="shrink-0">{topBannerSlot}</div>}

          <div
            ref={contentScrollRef}
            className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-7"
          >
            <div className="max-w-5xl mx-auto pb-20 space-y-5">{children}</div>
          </div>
        </div>

        {floatingBarSlot}
      </div>
    </div>
  );
};
