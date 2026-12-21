import { toast } from '../components/Toasts';
import { fmt$ } from '../lib/format';
import { useLive } from '../live/liveStore';
import { canFreeRefill, chipsOwned, refillWallet, STARTING_WALLET, useHistory } from '../state/persist';

/** Play-money refill: free once a day (an optional rewarded ad is added in milestone 8). */
export function Refill({ compact = false }: { compact?: boolean }) {
  useLive((s) => s.wallet);
  useHistory((s) => s.lastFreeRefill);
  const owned = chipsOwned();
  const free = canFreeRefill();
  const full = owned >= STARTING_WALLET;
  return (
    <div className="refill" data-testid="refill">
      {!compact && (
        <p className="muted" style={{ margin: '0 0 8px', fontSize: 14 }}>
          Chips are play money with no cash value. Once a day you can top your chips back up to{' '}
          {fmt$(STARTING_WALLET)} for free.
        </p>
      )}
      <button
        className="btn btn-primary btn-sm"
        disabled={!free}
        data-testid="free-refill"
        onClick={async () => {
          const n = await refillWallet(true);
          if (n) toast(`Added ${fmt$(n)} in play chips.`);
        }}
      >
        Free daily refill
      </button>{' '}
      <span className="faint" style={{ fontSize: 12 }}>
        {full
          ? `You have ${fmt$(owned)}, at or above ${fmt$(STARTING_WALLET)}.`
          : free
            ? `Tops you up to ${fmt$(STARTING_WALLET)}.`
            : 'Used today. Your next free refill is tomorrow.'}
      </span>
    </div>
  );
}
