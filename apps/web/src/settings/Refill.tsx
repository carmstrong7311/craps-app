import { useEffect, useReducer, useState } from 'react';
import { toast } from '../components/Toasts';
import { fmt$ } from '../lib/format';
import { useLive } from '../live/liveStore';
import { ads, onAdsChange } from '../platform/ads/AdsService';
import { canFreeRefill, chipsOwned, refillWallet, STARTING_WALLET, useHistory } from '../state/persist';

/**
 * Play-money refill. Free once a day for everyone; where ads are on, an
 * optional rewarded ad gives another refill. Nobody has to watch an ad to keep
 * playing.
 */
export function Refill({ compact = false }: { compact?: boolean }) {
  useLive((s) => s.wallet);
  useHistory((s) => s.lastFreeRefill);
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    const off = onAdsChange(rerender);
    return () => void off();
  }, []);
  const [busy, setBusy] = useState(false);
  const owned = chipsOwned();
  const free = canFreeRefill();
  const full = owned >= STARTING_WALLET;
  const rewarded = ads().rewardedAvailable && !full;

  return (
    <div className="refill" data-testid="refill">
      {!compact && (
        <p className="muted" style={{ margin: '0 0 8px', fontSize: 14 }}>
          Chips are play money with no cash value. Once a day you can top your chips back up to{' '}
          {fmt$(STARTING_WALLET)} for free.
          {ads().rewardedAvailable ? ' You can also watch an optional ad for an extra refill.' : ''}
        </p>
      )}
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <button
          className="btn btn-primary btn-sm"
          disabled={!free || busy}
          data-testid="free-refill"
          onClick={async () => {
            const n = await refillWallet(true);
            if (n) toast(`Added ${fmt$(n)} in play chips.`);
          }}
        >
          Free daily refill
        </button>
        {rewarded && (
          <button
            className="btn btn-sm"
            disabled={busy}
            data-testid="rewarded-refill"
            onClick={async () => {
              setBusy(true);
              try {
                const r = await ads().showRewarded();
                if (!r.rewarded)
                  return void toast('No refill this time: the ad was closed early or unavailable.');
                const n = await refillWallet(false);
                if (n) toast(`Thanks! Added ${fmt$(n)} in play chips.`);
              } finally {
                setBusy(false);
              }
            }}
          >
            ▶ Watch an ad to refill
          </button>
        )}
        <span className="faint" style={{ fontSize: 12 }}>
          {full
            ? `You have ${fmt$(owned)}, at or above ${fmt$(STARTING_WALLET)}.`
            : free
              ? `Tops you up to ${fmt$(STARTING_WALLET)}.`
              : 'Free refill used today; the next one is tomorrow.'}
        </span>
      </div>
    </div>
  );
}
