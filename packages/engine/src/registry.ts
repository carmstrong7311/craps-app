import { STRATEGIES } from './strategies';
import type { Strategy } from './strategy';

/**
 * Typed strategy registry. v1 holds only the built-in library; v2 custom
 * strategies ("save how I played", rule builder) register here with
 * `source: 'custom'`. See docs/custom-strategies.md.
 */
export class StrategyRegistry {
  private readonly byId = new Map<string, Strategy>();

  constructor(initial: readonly Strategy[] = []) {
    for (const s of initial) this.register(s);
  }

  register(s: Strategy): void {
    if (this.byId.has(s.id)) throw new Error(`Duplicate strategy id: ${s.id}`);
    this.byId.set(s.id, s);
  }

  /** Remove a custom strategy. Built-ins cannot be removed. */
  unregister(id: string): boolean {
    const s = this.byId.get(id);
    if (!s || s.source === 'builtin') return false;
    return this.byId.delete(id);
  }

  get(id: string): Strategy | undefined {
    return this.byId.get(id);
  }

  require(id: string): Strategy {
    const s = this.byId.get(id);
    if (!s) throw new Error(`Unknown strategy: ${id}`);
    return s;
  }

  list(): Strategy[] {
    return [...this.byId.values()];
  }

  /** Case-insensitive search over name, id and notes. */
  search(q: string): Strategy[] {
    const t = q.trim().toLowerCase();
    if (!t) return this.list();
    return this.list().filter((s) => (s.name + ' ' + s.id + ' ' + s.notes).toLowerCase().includes(t));
  }
}

/** The app-wide registry, preloaded with the built-in strategies. */
export const strategyRegistry = new StrategyRegistry(STRATEGIES);
