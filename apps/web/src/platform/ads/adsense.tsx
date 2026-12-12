/**
 * Optional web banners (Google AdSense). Off unless the build sets
 * VITE_WEB_ADS=adsense with VITE_ADSENSE_CLIENT and VITE_ADSENSE_SLOT. The
 * AdSense script is only loaded when this is on. Configure the AdSense
 * account to block gambling and other sensitive categories.
 */
import { useEffect, useRef } from 'react';
import { WEB_ADS } from './config';
import { noopAds, type AdsService } from './AdsService';

function AdSenseSlot() {
  const ref = useRef<HTMLModElement>(null);
  useEffect(() => {
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] };
      (w.adsbygoogle ??= []).push({});
    } catch {
      /* blocked */
    }
  }, []);
  return (
    <ins
      ref={ref}
      className="adsbygoogle"
      style={{ display: 'block', minHeight: 60 }}
      data-ad-client={WEB_ADS.client}
      data-ad-slot={WEB_ADS.slot}
      data-ad-format="horizontal"
      data-full-width-responsive="true"
    />
  );
}

export function createAdSenseAds(): AdsService {
  let enabled = false;
  return {
    ...noopAds,
    get enabled() {
      return enabled;
    },
    async init() {
      if (!WEB_ADS.client || !WEB_ADS.slot) return;
      const s = document.createElement('script');
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(WEB_ADS.client)}`;
      document.head.appendChild(s);
      enabled = true;
    },
    bannerElement: () => <AdSenseSlot />,
  };
}
