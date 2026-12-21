import type { SimResult, Summary, TableRules, TraceResult } from '@craps/engine';
import type { FanQ } from '../charts/draw';

export interface LabCfg {
  bankroll: number;
  shooters: number;
  stopLoss: number;
  winGoal: number;
  rules: TableRules;
}

export type LabRequest =
  | { id: number; kind: 'hist'; ids: string[]; seed: number; nSessions: number; cfg: LabCfg }
  | { id: number; kind: 'trace'; ids: string[]; seed: number; cfg: LabCfg }
  | { id: number; kind: 'fan'; ids: string[]; seed: number; fanN: number; cfg: LabCfg };

export type LabResponse =
  | { id: number; kind: 'hist'; runs: { id: string; sim: SimResult; stats: Summary }[] }
  | { id: number; kind: 'trace'; runs: { id: string; tr: TraceResult }[] }
  | {
      id: number;
      kind: 'fan';
      runs: { id: string; traces: TraceResult[]; fan: { q: FanQ; maxRoll: number; medianFinal: number } }[];
    }
  | { id: number; kind: 'error'; message: string };
