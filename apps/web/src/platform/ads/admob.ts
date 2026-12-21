/**
 * AdMob for the iOS app (@capacitor-community/admob).
 *
 * Start-up order, as Google and Apple require:
 *  1. Google UMP: fetch consent info; show the consent form where it's required (EEA/UK/CH).
 *  2. Apple App Tracking Transparency: ask once, only if ads may be requested at all.
 *  3. Initialise the Mobile Ads SDK with a content-rating cap.
 * Ads are personalised only when tracking is authorised; otherwise every request
 * is sent as non-personalised (npa). If consent says ads can't be requested, no
 * ads load at all and the app works exactly the same (refills stay free).
 *
 * Gambling and real-money casino categories are blocked in the AdMob console
 * (Blocking controls → Sensitive categories); see docs/app-store.md.
 */
import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  MaxAdContentRating,
} from '@capacitor-community/admob';
import { AD_UNITS, ADS_TESTING } from './config';
import { notifyAdsChange, type AdsService, type BannerPlacement } from './AdsService';

/** Height of the bottom tab bar when it sits under the content (portrait phones). */
function bottomInset(): number {
  const bar = document.querySelector('.tabbar');
  if (!bar) return 0;
  const cs = getComputedStyle(bar);
  return cs.position === 'fixed' && cs.bottom === '0px' ? Math.round(bar.getBoundingClientRect().height) : 0;
}

export function createAdMobAds(): AdsService {
  let enabled = false;
  let npa = true;
  let privacyOptions = false;
  let bannerOn = false;

  const svc: AdsService = {
    get enabled() {
      return enabled;
    },
    get rewardedAvailable() {
      return enabled;
    },
    get privacyOptionsAvailable() {
      return privacyOptions;
    },

    async init() {
      try {
        let info = await AdMob.requestConsentInfo();
        if (info.status === AdmobConsentStatus.REQUIRED && info.isConsentFormAvailable)
          info = await AdMob.showConsentForm();
        privacyOptions = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
        if (!info.canRequestAds) return;

        let att = (await AdMob.trackingAuthorizationStatus()).status;
        if (att === 'notDetermined') {
          await AdMob.requestTrackingAuthorization();
          att = (await AdMob.trackingAuthorizationStatus()).status;
        }
        npa = att !== 'authorized';

        await AdMob.initialize({
          initializeForTesting: ADS_TESTING,
          // Keep ads suitable for a broad audience regardless of the app's rating.
          maxAdContentRating: MaxAdContentRating.ParentalGuidance,
          tagForUnderAgeOfConsent: false,
          tagForChildDirectedTreatment: false,
        });
        await AdMob.addListener(BannerAdPluginEvents.SizeChanged, (s) =>
          document.documentElement.style.setProperty('--ad-h', `${Math.round(s.height)}px`),
        );
        enabled = true;
      } catch (e) {
        console.warn('Ads unavailable', e);
        enabled = false;
      } finally {
        notifyAdsChange();
      }
    },

    async showBanner(_placement: BannerPlacement) {
      if (!enabled) return;
      bannerOn = true;
      await AdMob.showBanner({
        adId: AD_UNITS.banner,
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: bottomInset(),
        isTesting: ADS_TESTING,
        npa,
      }).catch((e) => console.warn('Banner failed', e));
    },

    async hideBanner() {
      if (!bannerOn) return;
      bannerOn = false;
      await AdMob.removeBanner().catch(() => undefined);
      document.documentElement.style.removeProperty('--ad-h');
    },

    async showInterstitial() {
      if (!enabled) return;
      try {
        await AdMob.prepareInterstitial({ adId: AD_UNITS.interstitial, isTesting: ADS_TESTING, npa });
        await AdMob.showInterstitial();
      } catch (e) {
        console.warn('Interstitial failed', e);
      }
    },

    async showRewarded() {
      if (!enabled) return { rewarded: false };
      try {
        await AdMob.prepareRewardVideoAd({ adId: AD_UNITS.rewarded, isTesting: ADS_TESTING, npa });
        const item = await AdMob.showRewardVideoAd();
        return { rewarded: !!item && item.amount > 0 };
      } catch (e) {
        console.warn('Rewarded ad failed', e);
        return { rewarded: false };
      }
    },

    async showPrivacyOptions() {
      await AdMob.showPrivacyOptionsForm().catch(() => undefined);
      // Choices may have changed: re-run the consent check.
      const info = await AdMob.requestConsentInfo().catch(() => null);
      if (info && !info.canRequestAds) {
        enabled = false;
        await svc.hideBanner();
        notifyAdsChange();
      }
    },
  };
  return svc;
}
