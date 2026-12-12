import { useEffect, useReducer } from 'react';
import { ads, onAdsChange, type BannerPlacement } from './AdsService';

/**
 * Banner slot for non-play screens (Strategy Lab, History, Settings). Native
 * AdMob banners overlay the bottom of the web view, so this reserves matching
 * space; web ads render in place. Renders nothing when ads are off.
 */
export function Banner({ placement }: { placement: BannerPlacement }) {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    const off = onAdsChange(rerender);
    return () => void off();
  }, []);
  const svc = ads();
  const enabled = svc.enabled;
  useEffect(() => {
    if (!enabled || svc.bannerElement) return;
    void svc.showBanner(placement);
    return () => void svc.hideBanner();
  }, [enabled, placement, svc]);
  if (!enabled) return null;
  if (svc.bannerElement)
    return (
      <aside className="ad-slot" aria-label="Advertisement" data-testid={`banner-${placement}`}>
        {svc.bannerElement(placement)}
      </aside>
    );
  return <div aria-hidden className="ad-spacer" data-testid={`banner-${placement}`} />;
}
