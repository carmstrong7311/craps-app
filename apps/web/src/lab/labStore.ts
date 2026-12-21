import type { SimResult, Summary, TraceResult } from '@craps/engine';
import { create } from 'zustand';
import type { FanQ } from '../charts/draw';

export const SLOT_COLORS = ['#E8B34B', '#E4594F', '#64A7E0', '#C08BE8'] as const;
export const HIST_DEFAULTS = ['pass_only', 'dp_odds', 'gcgm', 'big_swing'];
export const LINE_DEFAULTS = ['molly', 'iron_cross', 'dallas', 'dealers_fav'];
export const NA = 'na';

export interface Slot {
  id: string;
  color: string;
  slot: number;
}

export interface HistRunResult extends Slot {
  sim: SimResult;
  stats: Summary;
}
export interface TraceRunResult extends Slot {
  tr: TraceResult;
}
export interface FanRunResult extends Slot {
  traces: TraceResult[];
  fan: { q: FanQ; maxRoll: number; medianFinal: number };
}

interface LabState {
  slots: string[];
  lineSlots: string[];
  nSessions: number;
  seedInput: string;
  stopLoss: string;
  winGoal: string;
  seedUsed: number | null;
  lineMode: 'single' | 'fan';
  fanN: number;
  lineSeed: number | null;
  busy: boolean;
  lineBusy: boolean;
  /** Settings the last histogram run used (for exports and labels). */
  ran: { nSessions: number; seed: number; buyIn: number; rulesText: string; tableMin: number } | null;
  hist: HistRunResult[];
  line: TraceRunResult[];
  fan: FanRunResult[];
  set(p: Partial<LabState>): void;
}

export const useLab = create<LabState>((set) => ({
  slots: [...HIST_DEFAULTS],
  lineSlots: [...LINE_DEFAULTS],
  nSessions: 100,
  seedInput: '',
  stopLoss: '',
  winGoal: '',
  seedUsed: null,
  lineMode: 'single',
  fanN: 100,
  lineSeed: null,
  busy: false,
  lineBusy: false,
  ran: null,
  hist: [],
  line: [],
  fan: [],
  set: (p) => set(p),
}));

/** De-duplicated slot selection, as in the prototype. */
export function selectedSlots(ids: readonly string[]): { slots: Slot[]; dups: number[] } {
  const seen = new Set<string>(),
    slots: Slot[] = [],
    dups: number[] = [];
  ids.forEach((v, i) => {
    if (v === NA) return;
    if (seen.has(v)) {
      dups.push(i);
      return;
    }
    seen.add(v);
    slots.push({ id: v, color: SLOT_COLORS[i], slot: i });
  });
  return { slots, dups };
}

export const slotLetter = (i: number) => String.fromCharCode(65 + i);

export function exitRules(stopLoss: string, winGoal: string) {
  const sl = parseInt(stopLoss, 10),
    wg = parseInt(winGoal, 10);
  return {
    stopLoss: Number.isFinite(sl) && sl > 0 ? sl : 0,
    winGoal: Number.isFinite(wg) && wg > 0 ? wg : 0,
  };
}

/** "Run this in the Lab" hand-off from the Live Table. */
export interface LabHandoff {
  seed: number;
  strategyIds: string[];
}

/**
 * Load a Live Table session into the Lab: its AI strategies fill the slots
 * (first four), and its seed drives both the distribution (as the base seed)
 * and the single-session trace (the exact dice the table used).
 */
export function applyLabHandoff(h: LabHandoff): void {
  const ids = [...new Set(h.strategyIds)].slice(0, 4);
  if (!ids.length) ids.push(...HIST_DEFAULTS.slice(0, 1));
  const padded = [...ids, ...Array(4 - ids.length).fill(NA)];
  useLab.getState().set({
    slots: padded,
    lineSlots: padded,
    seedInput: String(h.seed),
    seedUsed: h.seed,
    lineSeed: h.seed,
    lineMode: 'single',
    stopLoss: '',
    winGoal: '',
  });
}
