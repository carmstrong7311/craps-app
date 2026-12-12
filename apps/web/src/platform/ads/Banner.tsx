import { useEffect } from 'react';
import { ads, type BannerPlacement } from './AdsService';

/**
 * Reserves space for (and shows) a banner on non-play screens. Native AdMob
 * banners overlay the bottom of the web view, so this spacer keeps content
 * clear of them. Renders nothing when ads are disabled.
 */
export function Banner({ placement }: { placement: BannerPlacement }) {
  const enabled = ads().enabled;
  useEffect(() => {
    if (!enabled) return;
    void ads().showBanner(placement);
    return () => void ads().hideBanner();
  }, [enabled, placement]);
  if (!enabled) return null;
  return <div aria-hidden style={{ height: 60 }} data-testid={`banner-${placement}`} />;
}
