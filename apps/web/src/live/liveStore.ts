import {
  BET_INFO,
  DiceError,
  isBonus,
  ManualDice,
  SeededDice,
  strategyRegistry,
  Table,
  type DiceSource,
  type RollRecord,
  type Seat,
  type TableRules,
} from '@craps/engine';
import { create } from 'zustand';
import { toast } from '../components/Toasts';
import { randomSeed } from '../lib/format';
import { feedback } from '../platform/feedback';
import { scaledBuyIn, useSettings } from '../state/settings';
import {
  applyRebet,
  buyNumber,
  clearAll,
  pressSpot,
  rebetSnapshot,
  takeDownSpot,
  tapSpot,
  undo as undoEntry,
  type Outcome,
  type RebetItem,
  type TapMode,
  type UndoEntry,
} from './actions';
import { hitSpots, type SpotId } from './spots';

export const CHIPS = [1, 5, 25, 100, 500, 1000] as const;
export const AI_COLORS = ['#E8B34B', '#E4594F', '#64A7E0', '#C08BE8', '#5EC88C', '#F28C38', '#4FD1C5'];
export const HUMAN_COLOR = '#F5F1E6';
export const SPEEDS = [0.5, 1, 2, 4, 8] as const;

export type DiceMode = 'seeded' | 'manual';

export interface AiConfig {
  name: string;
  color: string;
  strategyId: string;
  buyIn: number;
  stopLoss?: number;
  winGoal?: number;
}

export interface SessionMeta {
  id: string;
  startedAt: number;
  mode: DiceMode;
  seed: number | null;
  rules: TableRules;
  humanBuyIn: number;
}

interface LiveState {
  table: Table | null;
  meta: SessionMeta | null;
  /** Bumped after every engine mutation so React re-renders. */
  v: number;
  chip: number;
  /** What a tap on the layout does (bet, buy, press or take down). */
  mode: TapMode;
  undoStack: UndoEntry[];
  rebet: RebetItem[];
  last: RollRecord | null;
  highlight: Set<SpotId>;
  rolling: boolean;
  auto: boolean;
  speed: number;
  /** Play-money chips off the table (persisted). */
  wallet: number;
  /** Set when a session ends, so the summary can show. */
  ended: { meta: SessionMeta; table: Table } | null;
  /** Remembered player-chosen AI line-up for the next session. */
  aiLineup: AiConfig[];

  start(opts: { mode: DiceMode; seed?: number | null; buyIn?: number; ai?: AiConfig[] }): void;
  endSession(): void;
  dismissSummary(): void;
  setChip(c: number): void;
  setMode(m: TapMode): void;
  tap(spot: SpotId, hop?: readonly [number, number]): Outcome;
  /** Run an engine action on the human hand and refresh. */
  act(fn: (t: Table) => Outcome | boolean | void): void;
  undo(): void;
  clear(): void;
  doRebet(): void;
  roll(manual?: { d1: number; d2: number }): Promise<RollRecord | null>;
  setAuto(on: boolean): void;
  setSpeed(s: number): void;
  skipShooter(): void;
  addAI(cfg: AiConfig): Seat | null;
  removeSeat(id: string): void;
  rebuy(id: string, amount: number): void;
  addChips(amount: number): void;
  setWallet(n: number): void;
  setLineup(l: AiConfig[]): void;
  bump(): void;
}

const reducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

let autoTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<(rec: RollRecord, t: Table) => void>();
/** Subscribe to rolls (sounds, history, etc.). */
export const onRoll = (fn: (rec: RollRecord, t: Table) => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const sessionListeners = new Set<(meta: SessionMeta, t: Table) => void>();
/** Subscribe to finished sessions (history saving, interstitial policy). */
export const onSessionEnd = (fn: (meta: SessionMeta, t: Table) => void) => {
  sessionListeners.add(fn);
  return () => sessionListeners.delete(fn);
};

const undosOf = (o: Outcome): UndoEntry[] => o.undos ?? (o.undo ? [o.undo] : []);

function makeDice(mode: DiceMode, seed: number | null): DiceSource {
  return mode === 'manual' ? new ManualDice() : new SeededDice(seed ?? randomSeed());
}

/** Auto-roll should pause: the player has nothing working and must decide. */
export function humanMustDecide(t: Table): string | null {
  const h = t.human;
  if (!h) return null;
  if (!h.hand.live().length) return 'Place a bet to keep rolling.';
  return null;
}

export const useLive = create<LiveState>((set, get) => ({
  table: null,
  meta: null,
  v: 0,
  chip: 25,
  mode: 'bet',
  undoStack: [],
  rebet: [],
  last: null,
  highlight: new Set(),
  rolling: false,
  auto: false,
  speed: 1,
  wallet: 10_000,
  ended: null,
  aiLineup: [],

  bump: () => set((s) => ({ v: s.v + 1 })),

  start({ mode, seed, buyIn, ai }) {
    const s = get();
    if (s.table) s.endSession();
    const rules = { ...useSettings.getState().rules };
    const theSeed = mode === 'seeded' ? (seed ?? randomSeed()) >>> 0 : null;
    const table = new Table({ rules, dice: makeDice(mode, theSeed) });
    const wallet = get().wallet;
    const want = buyIn ?? scaledBuyIn(rules);
    const amount = Math.max(0, Math.min(wallet, want));
    table.addHuman({ id: 'you', name: 'You', color: HUMAN_COLOR, buyIn: amount });
    const lineup = ai ?? get().aiLineup;
    for (const a of lineup.slice(0, Table.MAX_AI_SEATS)) {
      const strategy = strategyRegistry.get(a.strategyId);
      if (strategy)
        table.addAI({
          name: a.name,
          color: a.color,
          strategy,
          buyIn: a.buyIn,
          stopLoss: a.stopLoss,
          winGoal: a.winGoal,
        });
    }
    set({
      table,
      meta: { id: uid(), startedAt: Date.now(), mode, seed: theSeed, rules, humanBuyIn: amount },
      wallet: Math.round((wallet - amount) * 100) / 100,
      undoStack: [],
      rebet: [],
      last: null,
      highlight: new Set(),
      auto: false,
      mode: 'bet',
      ended: null,
      chip: Math.min(...CHIPS.filter((c) => c >= rules.tableMin)),
      v: get().v + 1,
    });
  },

  endSession() {
    const { table, meta } = get();
    if (autoTimer) clearTimeout(autoTimer);
    if (!table || !meta) return;
    const h = table.human;
    let back = 0;
    if (h) {
      for (const b of h.hand.live()) h.hand.takeDown(b); // chips on the felt come back
      back = h.hand.bankroll;
    }
    const played = table.rolls > 0;
    set((s) => ({
      wallet: Math.round((s.wallet + back) * 100) / 100,
      table: null,
      meta: null,
      auto: false,
      ended: played ? { meta, table } : null,
      aiLineup: table.aiSeats.map((a) => ({
        name: a.name,
        color: a.color,
        strategyId: a.strategy!.id,
        buyIn: a.buyIn,
        stopLoss: a.stopLoss || undefined,
        winGoal: a.winGoal || undefined,
      })),
      v: s.v + 1,
    }));
    if (played) for (const fn of sessionListeners) fn(meta, table);
  },

  dismissSummary: () => set({ ended: null }),

  setChip: (c) => set({ chip: c }),
  setMode: (m) => set((s) => ({ mode: s.mode === m ? 'bet' : m })),

  tap(spot, hop) {
    const { table, chip, rolling, mode } = get();
    if (!table?.human || rolling) return { ok: false };
    const hand = table.human.hand;
    const { autoRound } = useSettings.getState();
    const o =
      mode === 'press'
        ? pressSpot(hand, spot, autoRound)
        : mode === 'down'
          ? takeDownSpot(hand, spot)
          : mode === 'buy' && spot.startsWith('place-')
            ? buyNumber(hand, Number(spot.slice(6)), chip, autoRound)
            : tapSpot(hand, spot, chip, autoRound, hop);
    if (o.ok) {
      feedback.haptic('light');
      feedback.sound('chip');
      set((s) => ({ undoStack: [...s.undoStack, ...undosOf(o)], v: s.v + 1 }));
      if (o.note) toast(o.note);
    } else if (o.error) {
      feedback.haptic('warning');
      toast(o.error, 'error');
    }
    return o;
  },

  act(fn) {
    const { table } = get();
    if (!table) return;
    const r = fn(table);
    if (r && typeof r === 'object') {
      if (!r.ok && r.error) toast(r.error, 'error');
      if (r.ok && r.note) toast(r.note);
      if (r.ok) set((s) => ({ undoStack: [...s.undoStack, ...undosOf(r)] }));
      if (r.ok) feedback.haptic('light');
    }
    get().bump();
  },

  undo() {
    const { table, undoStack } = get();
    const h = table?.human;
    if (!h || !undoStack.length) return;
    const stack = [...undoStack];
    while (stack.length) {
      const u = stack.pop()!;
      if (undoEntry(h.hand, u)) break;
    }
    set((s) => ({ undoStack: stack, v: s.v + 1 }));
  },

  clear() {
    const h = get().table?.human;
    if (!h) return;
    const n = clearAll(h.hand);
    const contract = h.hand.live().length;
    if (contract) toast(`${contract} contract bet${contract > 1 ? 's' : ''} must stay up.`);
    else if (!n) toast('No bets to clear.');
    set((s) => ({ undoStack: [], v: s.v + 1 }));
  },

  doRebet() {
    const { table, rebet } = get();
    const h = table?.human;
    if (!h) return;
    if (!rebet.length) return void toast('Nothing to rebet yet.');
    const { placed, failed } = applyRebet(h.hand, rebet);
    if (failed.length) toast(failed[0], 'error');
    else if (!placed.length) toast('Those bets are already down.');
    set((s) => ({ undoStack: [...s.undoStack, ...placed], v: s.v + 1 }));
  },

  async roll(manual) {
    const s = get();
    const t = s.table;
    if (!t || s.rolling) return null;
    if (t.dice instanceof ManualDice) {
      if (!manual) {
        toast('Enter both dice first.', 'error');
        return null;
      }
      t.dice.set(manual.d1, manual.d2);
    }
    const h = t.human;
    if (h && t.phase === 'comeout' && h.hand.live().length) set({ rebet: rebetSnapshot(h.hand) });
    const anim = reducedMotion() ? 0 : Math.round(650 / s.speed);
    set({ rolling: true, highlight: new Set() });
    feedback.sound('dice');
    if (anim) await new Promise((r) => setTimeout(r, anim));
    let rec: RollRecord;
    try {
      rec = t.roll();
    } catch (e) {
      set({ rolling: false });
      toast(e instanceof DiceError ? e.message : String(e), 'error');
      return null;
    }
    const mine = h ? (rec.seats[h.id]?.roll ?? 0) : 0;
    feedback.haptic(mine > 0 ? 'success' : 'medium');
    if (mine > 0) feedback.sound('win');
    for (const e of h?.lastEvents ?? [])
      if (e.result === 'win' && isBonus(e.bet.type))
        toast(`${BET_INFO[e.bet.type].label} pays $${e.profit.toLocaleString('en-US')}!`);
    set((st) => ({
      rolling: false,
      last: rec,
      undoStack: [],
      highlight: hitSpots(rec.d1, rec.d2, rec.phaseBefore, rec.pointBefore),
      v: st.v + 1,
    }));
    for (const fn of listeners) fn(rec, t);
    return rec;
  },

  setAuto(on) {
    if (autoTimer) clearTimeout(autoTimer);
    autoTimer = null;
    const t = get().table;
    if (!t) return;
    if (on && t.dice instanceof ManualDice) return void toast('Auto-roll needs seeded dice.', 'error');
    if (on) {
      const why = humanMustDecide(t);
      if (why) return void toast(why);
    }
    set({ auto: on });
    if (!on) return;
    const tick = async () => {
      if (!get().auto || get().table !== t) return;
      const rec = await get().roll();
      if (!rec || !get().auto) return;
      const why = humanMustDecide(t);
      if (why) {
        set({ auto: false });
        toast('Auto-roll paused: ' + why);
        return;
      }
      autoTimer = setTimeout(tick, Math.round(900 / get().speed));
    };
    void tick();
  },

  setSpeed: (speed) => set({ speed }),

  skipShooter() {
    const t = get().table;
    if (!t || get().rolling) return;
    if (t.dice instanceof ManualDice) return void toast('Skipping needs seeded dice.', 'error');
    get().setAuto(false);
    const start = t.shooter;
    const h = t.human;
    let rec: RollRecord | null = null;
    for (let i = 0; i < 2000 && t.shooter === start; i++) {
      if (h && t.phase === 'comeout' && h.hand.live().length) set({ rebet: rebetSnapshot(h.hand) });
      rec = t.roll();
      for (const fn of listeners) fn(rec, t);
      if (humanMustDecide(t) && t.shooter === start) break;
    }
    if (rec) {
      const r = rec;
      set((s) => ({
        last: r,
        undoStack: [],
        highlight: hitSpots(r.d1, r.d2, r.phaseBefore, r.pointBefore),
        v: s.v + 1,
      }));
      if (t.shooter === start) toast('Stopped early: ' + humanMustDecide(t));
    }
  },

  addAI(cfg) {
    const t = get().table;
    const strategy = strategyRegistry.get(cfg.strategyId);
    if (!t || !strategy) return null;
    if (t.aiSeats.length >= Table.MAX_AI_SEATS) {
      toast(`At most ${Table.MAX_AI_SEATS} AI players.`, 'error');
      return null;
    }
    const seat = t.addAI({
      name: cfg.name,
      color: cfg.color,
      strategy,
      buyIn: cfg.buyIn,
      stopLoss: cfg.stopLoss,
      winGoal: cfg.winGoal,
    });
    get().bump();
    return seat;
  },

  removeSeat(id) {
    get().table?.removeSeat(id);
    get().bump();
  },

  rebuy(id, amount) {
    get().table?.seat(id)?.rebuy(amount);
    get().bump();
  },

  addChips(amount) {
    const { table, wallet } = get();
    const h = table?.human;
    if (!h) return;
    const a = Math.min(amount, wallet);
    if (a <= 0) return void toast('Your wallet is empty.', 'error');
    h.rebuy(a);
    if (get().meta) get().meta!.humanBuyIn += a;
    set((s) => ({ wallet: Math.round((wallet - a) * 100) / 100, v: s.v + 1 }));
  },

  setWallet: (n) => set({ wallet: n }),
  setLineup: (aiLineup) => set({ aiLineup: aiLineup.slice(0, Table.MAX_AI_SEATS) }),
}));
