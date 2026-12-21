import { runSessionTrace, sessionSeed, simulate, strategyRegistry, summarize } from '@craps/engine';
import { computeFan } from './fan';
import type { LabRequest, LabResponse } from './protocol';

/** Pure request handler shared by the Web Worker and the in-thread fallback. */
export function handleLabRequest(req: LabRequest): LabResponse {
  try {
    const base = { ...req.cfg };
    switch (req.kind) {
      case 'hist':
        return {
          id: req.id,
          kind: 'hist',
          runs: req.ids.map((id) => {
            const sim = simulate(strategyRegistry.require(id), {
              ...base,
              seed: req.seed,
              nSessions: req.nSessions,
            });
            return { id, sim, stats: summarize(sim) };
          }),
        };
      case 'trace':
        return {
          id: req.id,
          kind: 'trace',
          runs: req.ids.map((id) => ({
            id,
            tr: runSessionTrace(strategyRegistry.require(id), { ...base, seed: req.seed }),
          })),
        };
      case 'fan':
        return {
          id: req.id,
          kind: 'fan',
          runs: req.ids.map((id) => {
            const s = strategyRegistry.require(id);
            const traces = [];
            for (let i = 0; i < req.fanN; i++)
              traces.push(runSessionTrace(s, { ...base, seed: sessionSeed(req.seed, i) }));
            return { id, traces, fan: computeFan(traces) };
          }),
        };
    }
  } catch (e) {
    return { id: req.id, kind: 'error', message: e instanceof Error ? e.message : String(e) };
  }
}
