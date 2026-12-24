import { ManualDice } from '@craps/engine';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Sheet } from '../components/Sheet';
import { fmt$, fmtMoney, pnlClass, pnlIcon } from '../lib/format';
import { Refill } from '../settings/Refill';
import { useNav } from '../state/nav';
import { scaledBuyIn, useSettings } from '../state/settings';
import { oddsOnEverything, placeAcross, toggleWorking, type Outcome, type TapMode } from './actions';
import { Analytics } from './Analytics';
import { BetMenu } from './BetMenu';
import { ChipRack } from './ChipRack';
import { describeRoll } from './describe';
import { DicePair, Die } from './Dice';
import { HopPicker } from './HopPicker';
import { SPEEDS, useLive } from './liveStore';
import type { SpotId } from './spots';
import { TableLayout } from './TableLayout';

const signed = (n: number) => `${pnlIcon(n)} ${n > 0 ? '+' : ''}${fmt$(n, n % 1 ? 2 : 0)}`;

/** Matches the stylesheet's upright-phone layout, where the felt scrolls sideways. */
const NARROW = '(max-width: 700px), (orientation: portrait)';
function useNarrow() {
  const [narrow, setNarrow] = useState(() => matchMedia(NARROW).matches);
  useEffect(() => {
    const m = matchMedia(NARROW);
    const on = () => setNarrow(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return narrow;
}

/** Full-screen table, with the session analytics one tap away. */
export function ActiveTable() {
  const [analytics, setAnalytics] = useState(false);
  return analytics ? (
    <Analytics onBack={() => setAnalytics(false)} />
  ) : (
    <TableView onAnalytics={() => setAnalytics(true)} />
  );
}

function TableView({ onAnalytics }: { onAnalytics(): void }) {
  const s = useLive();
  const table = s.table!;
  const human = table.human!;
  const [spotMenu, setSpotMenu] = useState<SpotId | null>(null);
  const [hop, setHop] = useState(false);
  const [menu, setMenu] = useState(false);
  const [picking, setPicking] = useState(false);
  const [dice, setDice] = useState<[number, number]>([3, 4]);
  const manual = table.dice instanceof ManualDice;
  const last = s.last;
  const myRoll = last ? (last.seats[human.id]?.roll ?? 0) : 0;

  const narrow = useNarrow();
  const scroller = useRef<HTMLDivElement>(null);
  // Start on the numbers and line bets; the propositions are a swipe away.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && narrow) el.scrollLeft = el.scrollWidth * 0.335;
  }, [narrow]);

  const rollOrStop = () => {
    if (s.auto) s.setAuto(false);
    else if (manual) setPicking(true);
    else void s.roll();
  };

  // Keyboard: R to roll, U to undo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,select,textarea,[role=dialog]')) return;
      if (e.key === 'r' && !manual) void s.roll();
      if (e.key === 'u') s.undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [s, manual]);

  const mode = (m: TapMode, label: string, title: string) => (
    <button
      className="act"
      aria-pressed={s.mode === m}
      title={title}
      onClick={() => s.setMode(m)}
      data-testid={`mode-${m}`}
    >
      {label}
    </button>
  );
  const run = (label: string, title: string, id: string, fn: () => Outcome) => (
    <button
      className="act act-now"
      title={title}
      disabled={s.rolling}
      onClick={() => s.act(fn)}
      data-testid={id}
    >
      {label}
    </button>
  );

  const busted = human.bankroll < table.rules.tableMin && human.atRisk === 0;
  const message = (
    <div className="felt-msg">
      <div className="felt-msg-main" aria-live="polite" data-testid="roll-result">
        {s.rolling
          ? 'Rolling…'
          : last
            ? describeRoll(last)
            : table.point
              ? `Point is ${table.point}`
              : 'Place your bets'}
      </div>
      <div className="felt-msg-sub">
        <span data-testid="this-roll" className={pnlClass(myRoll)}>
          {last ? signed(myRoll) : 'Come-out roll'}
        </span>
        <span>
          Shooter {table.shooter} · {table.point ? `point ${table.point}` : 'come-out'}
        </span>
      </div>
    </div>
  );

  return (
    <div className={`live mode-${s.mode}`} data-testid="live-table">
      <div className="felt">
        <div className="table-scroll" ref={scroller}>
          <TableLayout
            table={table}
            highlight={s.highlight}
            disabled={s.rolling}
            onTap={(id) =>
              id === 'hop' && s.mode !== 'press' && s.mode !== 'down' ? setHop(true) : s.tap(id)
            }
            onMenu={setSpotMenu}
            message={narrow ? null : message}
          />
        </div>
        {narrow && message}
        <div className="side-rail">
          <RailButton label="Analytics" id="analytics-btn" onClick={onAnalytics}>
            <path d="M4 20V11M10 20V4M16 20v-6M22 20V8" />
          </RailButton>
          <RailButton label="Undo" id="undo" onClick={s.undo} disabled={!s.undoStack.length || s.rolling}>
            <path d="M8 5 3 10l5 5M3 10h12a6 6 0 0 1 0 12h-3" />
          </RailButton>
          <RailButton label="Rebet" id="rebet" onClick={s.doRebet} disabled={!s.rebet.length || s.rolling}>
            <path d="M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5" />
          </RailButton>
          <RailButton label="Menu" id="table-menu-btn" onClick={() => setMenu(true)}>
            <path d="M4 6h17M4 12.5h17M4 19h17" />
          </RailButton>
        </div>
        {busted && (
          <div className="busted" data-testid="busted-note">
            <strong>Out of chips at the table.</strong>{' '}
            {s.wallet >= table.rules.tableMin ? (
              <button
                className="btn btn-primary btn-sm"
                onClick={() => s.addChips(Math.min(s.wallet, s.meta?.humanBuyIn ?? s.wallet))}
              >
                Add chips from wallet ({fmt$(s.wallet)})
              </button>
            ) : (
              <Refill compact />
            )}
          </div>
        )}
      </div>

      <div className="dock">
        <div className="money">
          <div className="money-main" data-testid="bankroll" aria-label="Bankroll">
            {fmtMoney(human.bankroll)}
          </div>
          <div className="money-sub">
            Bets <b data-testid="at-risk">{fmtMoney(human.atRisk)}</b>
          </div>
          <div className={'money-sub ' + pnlClass(human.pnl)} data-testid="session-pnl">
            {signed(human.pnl)}
          </div>
        </div>
        <button
          className="dice-btn"
          onClick={rollOrStop}
          disabled={s.rolling && !s.auto}
          aria-label={s.auto ? 'Stop auto-roll' : manual ? 'Enter a dice roll' : 'Roll the dice'}
          data-testid={manual ? 'enter-roll' : 'roll'}
        >
          <DicePair d1={last?.d1 ?? 3} d2={last?.d2 ?? 4} rolling={s.rolling} />
          <span className="dice-hint">{s.auto ? 'Tap to stop' : manual ? 'Enter roll' : 'Tap to roll'}</span>
        </button>
        <ChipRack value={s.chip} onChange={s.setChip} />
        <div className="acts" role="group" aria-label="Bet buttons">
          {mode('buy', 'Buy', 'Buy: tap a number to buy it at true odds')}
          {mode('press', 'Press', 'Press: tap a bet to double it')}
          {mode('down', 'Down', 'Down: tap a bet to pick it up')}
          {run('Odds', 'Maximum odds behind your line and come bets', 'odds-all', () =>
            oddsOnEverything(human.hand),
          )}
          {run('Across', 'Place the selected chip on every open number', 'across', () =>
            placeAcross(human.hand, s.chip),
          )}
          {run('On/Off', 'Number bets on or off for come-out rolls', 'on-off', () =>
            toggleWorking(human.hand),
          )}
        </div>
      </div>

      {spotMenu && <BetMenu spot={spotMenu} onClose={() => setSpotMenu(null)} />}
      {hop && (
        <HopPicker
          chip={s.chip}
          onClose={() => setHop(false)}
          onPick={(h) => {
            s.tap('hop', h);
            setHop(false);
          }}
        />
      )}
      {picking && (
        <Sheet title="Enter the roll" onClose={() => setPicking(false)} testId="manual-dice">
          {[0, 1].map((k) => (
            <div key={k} className="die-picker" role="radiogroup" aria-label={`Die ${k + 1}`}>
              {[1, 2, 3, 4, 5, 6].map((v) => (
                <button
                  key={v}
                  role="radio"
                  aria-checked={dice[k] === v}
                  aria-label={`Die ${k + 1}: ${v}`}
                  className={'die-pick' + (dice[k] === v ? ' sel' : '')}
                  onClick={() => setDice((d) => (k === 0 ? [v, d[1]] : [d[0], v]))}
                  data-testid={`die${k + 1}-${v}`}
                >
                  <Die value={v} size={40} />
                </button>
              ))}
            </div>
          ))}
          <button
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 10 }}
            onClick={() => {
              setPicking(false);
              void s.roll({ d1: dice[0], d2: dice[1] });
            }}
            data-testid="roll"
          >
            Roll {dice[0]} + {dice[1]}
          </button>
        </Sheet>
      )}
      {menu && <TableMenu manual={manual} onClose={() => setMenu(false)} />}
    </div>
  );
}

function RailButton(props: {
  label: string;
  id: string;
  onClick(): void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button className="rail-btn" onClick={props.onClick} disabled={props.disabled} data-testid={props.id}>
      <svg viewBox="0 0 25 25" aria-hidden>
        {props.children}
      </svg>
      <span>{props.label}</span>
    </button>
  );
}

/** Everything that isn't needed on every roll. */
function TableMenu({ manual, onClose }: { manual: boolean; onClose(): void }) {
  const s = useLive();
  const go = useNav((n) => n.go);
  const showAiChips = useSettings((x) => x.showAiChips);
  const setSettings = useSettings((x) => x.set);
  const { rules } = s.table!;
  const then = (fn: () => void) => () => {
    fn();
    onClose();
  };
  return (
    <Sheet title="Table menu" onClose={onClose} testId="table-menu">
      {!manual && (
        <div className="menu-actions">
          <button
            className="btn btn-primary btn-sm"
            aria-pressed={s.auto}
            onClick={then(() => s.setAuto(!s.auto))}
            data-testid="auto-roll"
          >
            {s.auto ? 'Stop auto-roll' : 'Auto-roll'}
          </button>
          <select
            className="field"
            style={{ width: 90 }}
            value={s.speed}
            onChange={(e) => s.setSpeed(Number(e.target.value))}
            aria-label="Auto-roll speed"
          >
            {SPEEDS.map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
          <button className="btn btn-ghost btn-sm" onClick={then(s.skipShooter)} data-testid="skip-shooter">
            Skip to end of shooter
          </button>
        </div>
      )}
      <div className="menu-actions" style={{ marginTop: 10 }}>
        <button className="btn btn-ghost btn-sm" onClick={then(s.clear)} data-testid="clear">
          Clear my bets
        </button>
        <button
          className="btn btn-ghost btn-sm"
          onClick={then(() => s.addChips(scaledBuyIn(rules, 1000)))}
          title="Move chips from your wallet to the table"
        >
          Add chips
        </button>
        <button
          className="btn btn-ghost btn-sm"
          aria-pressed={showAiChips}
          onClick={() => setSettings({ showAiChips: !showAiChips })}
        >
          {showAiChips ? 'Hide' : 'Show'} AI players&apos; chips
        </button>
      </div>
      <div className="menu-actions" style={{ marginTop: 10 }}>
        {(['lab', 'history', 'settings'] as const).map((id) => (
          <button key={id} className="btn btn-ghost btn-sm" onClick={() => go(id)} data-testid={`menu-${id}`}>
            {{ lab: 'Strategy Lab', history: 'History', settings: 'Settings' }[id]}
          </button>
        ))}
        <button className="btn btn-ghost btn-sm" onClick={() => s.endSession()} data-testid="end-session">
          End session
        </button>
      </div>
      <dl className="how">
        <dt>Bet</dt>
        <dd>Pick a chip and tap the felt. Hold a bet for more options.</dd>
        <dt>Buy · Press · Down</dt>
        <dd>
          Stay on until you tap them again. Buy pays true odds on a number, Press doubles a bet, Down picks a
          bet up.
        </dd>
        <dt>Odds · Across · On/Off</dt>
        <dd>
          Act at once: maximum odds behind your bets, your chip on every open number, or number bets on or off
          for come-out rolls.
        </dd>
        <dt>Small · All · Tall</dt>
        <dd>
          Win when every circled number in the set rolls before a 7. Bet before the first roll after a 7.
        </dd>
      </dl>
      <p className="faint" style={{ fontSize: 12 }}>
        ${rules.tableMin} table · {manual ? 'dice' : 'seed'}{' '}
        <span className="mono" data-testid="session-seed">
          {manual ? 'manual' : s.meta?.seed}
        </span>
        <br />
        For entertainment and education only. No real money. Chips have no cash value.
      </p>
    </Sheet>
  );
}
