import { BET_INFO, type ActionResult, type Bet, type Hand } from '@craps/engine';
import { Sheet } from '../components/Sheet';
import { fmtMoney } from '../lib/format';
import { useSettings } from '../state/settings';
import { fullPress, maxOdds, pressOne, pressUnit, type Outcome } from './actions';
import { useLive } from './liveStore';
import { spotDef, spotOfBet, spotPays, type SpotId } from './spots';

function betName(b: Bet): string {
  const base = BET_INFO[b.type].label;
  if (b.type === 'hop') return `Hop ${b.hop![0]}·${b.hop![1]}`;
  if (b.type === 'come' || b.type === 'dontcome') return b.num != null ? `${base} on ${b.num}` : base;
  if (b.num != null && !base.includes(String(b.num))) return `${base} ${b.num}`;
  return base;
}

/** Long-press / right-click menu for a betting area. */
export function BetMenu({ spot, onClose }: { spot: SpotId; onClose(): void }) {
  const table = useLive((s) => s.table);
  useLive((s) => s.v);
  const act = useLive((s) => s.act);
  const chip = useLive((s) => s.chip);
  const autoRound = useSettings((s) => s.autoRound);
  const def = spotDef(spot);
  const hand = table?.human?.hand;
  if (!table || !hand) return null;
  const bets = hand.live((b) => spotOfBet(b) === spot);
  const oddsSpot: 'passodds' | 'dpodds' | `odds-${number}` | null =
    spot === 'pass' || spot === 'passodds'
      ? 'passodds'
      : spot === 'dontpass' || spot === 'dpodds'
        ? 'dpodds'
        : spot.startsWith('odds-')
          ? (spot as `odds-${number}`)
          : spot.startsWith('place-') &&
              hand.live((b) => b.type === 'come' && `place-${b.num}` === spot).length
            ? (`odds-${spot.slice(6)}` as `odds-${number}`)
            : spot.startsWith('lay-') &&
                hand.live((b) => b.type === 'dontcome' && `lay-${b.num}` === spot).length
              ? (`odds-${spot.slice(4)}` as `odds-${number}`)
              : null;

  const run = (fn: (h: Hand) => Outcome | ActionResult, closeOnOk = false) =>
    act(() => {
      const r = fn(hand);
      if (r.ok && closeOnOk) onClose();
      return r.ok
        ? (r as Outcome)
        : { ok: false, error: typeof r.error === 'string' ? r.error : r.error?.message };
    });

  return (
    <Sheet title={def.label.replace('SIX', '6').replace('NINE', '9')} onClose={onClose} testId="bet-menu">
      <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
        {spotPays(def, table.rules)}
      </p>
      {!bets.length && <p className="faint">You have no bet here. Tap the area to bet your ${chip} chip.</p>}
      {bets.map((b, i) => {
        const removable = hand.checkRemove(b);
        const canWork = ['place', 'buy', 'lay', 'hard', 'comeodds'].includes(b.type);
        const isOn =
          b.type === 'lay'
            ? b.working !== false
            : b.type === 'hard'
              ? (b.working ?? table.rules.hardwayWorkingOnComeout)
              : !!b.working;
        return (
          <div key={i} className="menu-bet">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <strong>{betName(b)}</strong>
              <span className="mono">{fmtMoney(b.amount)}</span>
            </div>
            {removable && (
              <div className="note-gold" style={{ marginTop: 0, marginBottom: 8 }}>
                🔒 {removable.message}
              </div>
            )}
            <div className="menu-actions">
              <button
                className="btn btn-ghost btn-sm"
                disabled={!!removable}
                onClick={() => run((h) => h.reduce(b, Math.min(chip, b.amount)))}
              >
                Remove {fmtMoney(Math.min(chip, b.amount))} chip
              </button>
              <button
                className="btn btn-ghost btn-sm"
                disabled={!!removable}
                onClick={() => run((h) => h.remove(b))}
                data-testid="menu-takedown"
              >
                Take down
              </button>
              {!removable &&
              !(b.type === 'dontpass' && b.point != null) &&
              !(b.type === 'dontcome' && b.num != null) ? (
                <>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => run((h) => pressOne(h, b, autoRound))}
                  >
                    Press 1 unit (+{fmtMoney(pressUnit(hand, b))})
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => run((h) => fullPress(h, b, autoRound))}
                  >
                    Full press (×2)
                  </button>
                </>
              ) : null}
              {canWork && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => run((h) => h.setWorking(b, !isOn))}
                  data-testid="menu-working"
                >
                  Turn {isOn ? 'OFF' : 'ON'} for come-out
                </button>
              )}
              {(b.type === 'place' || b.type === 'buy') && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => run((h) => h.convert(b, b.type === 'place' ? 'buy' : 'place'))}
                >
                  Switch to {b.type === 'place' ? 'Buy' : 'Place'}
                </button>
              )}
            </div>
          </div>
        );
      })}
      {oddsSpot && (
        <button
          className="btn btn-primary"
          style={{ marginTop: 12 }}
          onClick={() => run((h) => maxOdds(h, oddsSpot), true)}
          data-testid="menu-max-odds"
        >
          Max odds
        </button>
      )}
    </Sheet>
  );
}
