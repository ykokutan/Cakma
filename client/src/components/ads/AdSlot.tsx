import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Megaphone, X } from 'lucide-react';
import {
  type AdAccentColor,
  type AdBadgeLabel,
  type AdConsentPreference,
  type AdSlotId,
  type PublicAdCampaign,
  type PublicAdsPayload,
  detectAdPlatform,
  dismissAdInSession,
  ensureAdSenseScriptLoaded,
  fetchPublicAdsConfig,
  getDismissedAdIds,
  getThirdPartyAdConsent,
  reportAdEvent,
  resolveSlotRenderPlan,
  tryShowCapacitorAdMobBanner,
} from '../../utils/adEngine';

export interface AdSlotProps {
  slot: AdSlotId;
  variant?: 'spotlight' | 'sidebar' | 'compact';
  className?: string;
}

const ACCENT_STYLES: Record<
  AdAccentColor,
  { border: string; bg: string; badge: string; button: string; iconBg: string }
> = {
  indigo: {
    border: 'border-indigo-400/25 hover:border-indigo-400/45',
    bg: 'from-indigo-500/[0.11] via-slate-900/60 to-cyan-500/[0.06]',
    badge: 'bg-indigo-500/20 border-indigo-400/35 text-indigo-200',
    button: 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-500/25',
    iconBg: 'bg-indigo-500/15 border-indigo-400/30 text-indigo-300',
  },
  emerald: {
    border: 'border-emerald-400/25 hover:border-emerald-400/45',
    bg: 'from-emerald-500/[0.11] via-slate-900/60 to-teal-500/[0.06]',
    badge: 'bg-emerald-500/20 border-emerald-400/35 text-emerald-200',
    button: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/25',
    iconBg: 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300',
  },
  amber: {
    border: 'border-amber-400/25 hover:border-amber-400/45',
    bg: 'from-amber-500/[0.11] via-slate-900/60 to-orange-500/[0.06]',
    badge: 'bg-amber-500/20 border-amber-400/35 text-amber-200',
    button: 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/25',
    iconBg: 'bg-amber-500/15 border-amber-400/30 text-amber-300',
  },
  rose: {
    border: 'border-rose-400/25 hover:border-rose-400/45',
    bg: 'from-rose-500/[0.11] via-slate-900/60 to-pink-500/[0.06]',
    badge: 'bg-rose-500/20 border-rose-400/35 text-rose-200',
    button: 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-500/25',
    iconBg: 'bg-rose-500/15 border-rose-400/30 text-rose-300',
  },
  cyan: {
    border: 'border-cyan-400/25 hover:border-cyan-400/45',
    bg: 'from-cyan-500/[0.11] via-slate-900/60 to-sky-500/[0.06]',
    badge: 'bg-cyan-500/20 border-cyan-400/35 text-cyan-200',
    button: 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-cyan-500/25',
    iconBg: 'bg-cyan-500/15 border-cyan-400/30 text-cyan-300',
  },
};

export interface NativeSponsorCardProps {
  campaign: PublicAdCampaign;
  variant: 'spotlight' | 'sidebar' | 'compact';
  allowDismiss?: boolean;
  onDismiss?: () => void;
  onImpression?: () => void;
  onClickCta?: () => void;
  previewOnly?: boolean;
  className?: string;
}

export const NativeSponsorCard: React.FC<NativeSponsorCardProps> = ({
  campaign,
  variant,
  allowDismiss = true,
  onDismiss,
  onImpression,
  onClickCta,
  previewOnly = false,
  className = '',
}) => {
  const tone = ACCENT_STYLES[campaign.accentColor] || ACCENT_STYLES.indigo;
  const badge: AdBadgeLabel = campaign.badgeLabel === 'Reklam' ? 'Reklam' : 'Sponsorlu';

  useEffect(() => {
    if (!previewOnly) {
      onImpression?.();
    }
  }, [campaign.id, previewOnly, onImpression]);

  if (variant === 'spotlight') {
    return (
      <div
        data-ad-campaign-id={campaign.id}
        className={`relative rounded-3xl border ${tone.border} bg-gradient-to-r ${tone.bg} backdrop-blur-xl p-4 sm:p-5 shadow-lg transition ${className}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            {campaign.imageUrl ? (
              <img
                src={campaign.imageUrl}
                alt={campaign.title}
                className="w-12 h-12 rounded-2xl object-cover border border-white/15 shrink-0"
                draggable={false}
              />
            ) : (
              <div
                className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${tone.iconBg}`}
              >
                <Megaphone className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold uppercase tracking-wider ${tone.badge}`}
                >
                  {badge}
                </span>
                <span className="text-sm font-extrabold text-white truncate">{campaign.title}</span>
              </div>
              <p className="text-xs text-white/70 leading-relaxed line-clamp-2">{campaign.description}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <a
              href={campaign.targetUrl}
              target="_blank"
              rel="noopener noreferrer sponsored"
              onClick={(e) => {
                if (previewOnly) e.preventDefault();
                else onClickCta?.();
              }}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-lg transition ${tone.button}`}
            >
              <span>{campaign.ctaLabel || 'İncele'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            {allowDismiss && !previewOnly && onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/15 border border-white/10 text-white/60 hover:text-white transition"
                title="Bu reklamı oturum boyunca gizle"
                aria-label="Reklamı gizle"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-ad-campaign-id={campaign.id}
      className={`relative rounded-2xl border ${tone.border} bg-gradient-to-br ${tone.bg} backdrop-blur-xl p-3.5 shadow-md space-y-2.5 transition ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-extrabold uppercase tracking-wider ${tone.badge}`}
        >
          <Megaphone className="w-2.5 h-2.5" />
          <span>{badge}</span>
        </span>
        {allowDismiss && !previewOnly && onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="w-5 h-5 rounded-full bg-white/[0.06] hover:bg-white/15 text-white/55 hover:text-white flex items-center justify-center transition"
            title="Bu reklamı gizle"
            aria-label="Reklamı gizle"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      <div className="flex items-start gap-2.5 min-w-0">
        {campaign.imageUrl && (
          <img
            src={campaign.imageUrl}
            alt={campaign.title}
            className="w-10 h-10 rounded-xl object-cover border border-white/15 shrink-0"
            draggable={false}
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-white leading-snug truncate">{campaign.title}</div>
          <p className="text-[11px] text-white/65 leading-relaxed line-clamp-2 mt-0.5">
            {campaign.description}
          </p>
        </div>
      </div>

      <a
        href={campaign.targetUrl}
        target="_blank"
        rel="noopener noreferrer sponsored"
        onClick={(e) => {
          if (previewOnly) e.preventDefault();
          else onClickCta?.();
        }}
        className={`w-full py-1.5 px-3 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 shadow transition ${tone.button}`}
      >
        <span>{campaign.ctaLabel || 'İncele'}</span>
        <ExternalLink className="w-3 h-3" />
      </a>
    </div>
  );
};

export const AdSlot: React.FC<AdSlotProps> = ({ slot, variant = 'sidebar', className = '' }) => {
  const [payload, setPayload] = useState<PublicAdsPayload | null>(null);
  const [dismissedIds, setDismissedIds] = useState<string[]>(() => getDismissedAdIds());
  const [consent, setConsent] = useState<AdConsentPreference>(() => getThirdPartyAdConsent());
  const [thirdPartyReady, setThirdPartyReady] = useState(false);
  const adsenseInsRef = useRef<HTMLModElement | null>(null);
  const platform = useMemo(() => detectAdPlatform(), []);

  useEffect(() => {
    let active = true;
    const load = (force = false) => {
      void fetchPublicAdsConfig(platform, force).then((res) => {
        if (active && res) setPayload(res);
      });
    };
    load(false);

    const onInvalidate = () => load(true);
    const onDismissChanged = () => setDismissedIds(getDismissedAdIds());
    const onConsentChanged = () => setConsent(getThirdPartyAdConsent());

    window.addEventListener('cakma-ads-cache-invalidated', onInvalidate);
    window.addEventListener('cakma-ads-dismissed-changed', onDismissChanged);
    window.addEventListener('cakma-ad-consent-changed', onConsentChanged);
    return () => {
      active = false;
      window.removeEventListener('cakma-ads-cache-invalidated', onInvalidate);
      window.removeEventListener('cakma-ads-dismissed-changed', onDismissChanged);
      window.removeEventListener('cakma-ad-consent-changed', onConsentChanged);
    };
  }, [platform]);

  const plan = useMemo(
    () =>
      resolveSlotRenderPlan({
        payload,
        slot,
        platform,
        thirdPartyConsent: consent,
        dismissedIds,
      }),
    [payload, slot, platform, consent, dismissedIds]
  );

  useEffect(() => {
    let mounted = true;
    if (plan.mode === 'adsense') {
      void ensureAdSenseScriptLoaded(plan.publisherId).then((loaded) => {
        if (!mounted) return;
        setThirdPartyReady(loaded);
        if (loaded) {
          try {
            const w = window as unknown as { adsbygoogle?: unknown[] };
            w.adsbygoogle = w.adsbygoogle || [];
            w.adsbygoogle.push({});
          } catch {
            if (mounted) setThirdPartyReady(false);
          }
        }
      });
    } else if (plan.mode === 'admob') {
      void tryShowCapacitorAdMobBanner({ unitId: plan.unitId, testMode: plan.testMode }).then((ok) => {
        if (mounted) setThirdPartyReady(ok);
      });
    } else {
      setThirdPartyReady(false);
    }
    return () => {
      mounted = false;
    };
  }, [plan]);

  if (plan.mode === 'hidden') {
    return null;
  }

  if (plan.mode === 'adsense') {
    if (!thirdPartyReady && plan.fallbackCampaign) {
      return (
        <NativeSponsorCard
          campaign={plan.fallbackCampaign}
          variant={variant}
          allowDismiss={plan.allowDismiss}
          onDismiss={() => setDismissedIds(dismissAdInSession(plan.fallbackCampaign!.id))}
          onImpression={() => void reportAdEvent(plan.fallbackCampaign!.id, 'impression')}
          onClickCta={() => void reportAdEvent(plan.fallbackCampaign!.id, 'click')}
          className={className}
        />
      );
    }
    if (!thirdPartyReady) return null;
    return (
      <div
        className={`rounded-2xl border border-white/10 bg-white/[0.03] p-2.5 space-y-1.5 ${className}`}
      >
        <div className="text-[10px] font-bold uppercase tracking-wider text-white/45 px-1">
          Reklam
        </div>
        <ins
          ref={adsenseInsRef}
          className="adsbygoogle block min-h-[90px]"
          data-ad-client={plan.publisherId}
          data-ad-slot={plan.slotUnitId}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    );
  }

  if (plan.mode === 'admob') {
    if (!thirdPartyReady && plan.fallbackCampaign) {
      return (
        <NativeSponsorCard
          campaign={plan.fallbackCampaign}
          variant={variant}
          allowDismiss={plan.allowDismiss}
          onDismiss={() => setDismissedIds(dismissAdInSession(plan.fallbackCampaign!.id))}
          onImpression={() => void reportAdEvent(plan.fallbackCampaign!.id, 'impression')}
          onClickCta={() => void reportAdEvent(plan.fallbackCampaign!.id, 'click')}
          className={className}
        />
      );
    }
    return null;
  }

  return (
    <NativeSponsorCard
      campaign={plan.campaign}
      variant={variant}
      allowDismiss={plan.allowDismiss}
      onDismiss={() => setDismissedIds(dismissAdInSession(plan.campaign.id))}
      onImpression={() => void reportAdEvent(plan.campaign.id, 'impression')}
      onClickCta={() => void reportAdEvent(plan.campaign.id, 'click')}
      className={className}
    />
  );
};
