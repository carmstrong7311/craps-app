import { create } from 'zustand';
import { buildRecord, type SavedSession } from '../history/record';
import { onSessionEnd, useLive, type AiConfig } from '../live/liveStore';
import { storage } from '../platform/storage';
import { useSettings, type Settings } from './settings';

/** The play-money wallet a new player starts with, and what a refill restores. */
export const STARTING_WALLET = 10_000;

const K = {
  settings: 'settings',
  wallet: 'wallet',
  lineup: 'lineup',
  inPlay: 'inPlay',
  refill: 'lastFreeRefill',
  welcomed: 'welcomed',
} as const;

/** Local calendar day, e.g. "2026-12-12". */
export const today = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

interface HistoryState {
  sessions: SavedSession[];
  loaded: boolean;
  /** Day of the last free refill. */
  lastFreeRefill: string | null;
  /** The first-run notice (play money only) has been acknowledged. */
  welcomed: boolean;
  acknowledgeWelcome(): void;
  load(): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

export const useHistory = create<HistoryState>((set) => ({
  sessions: [],
  loaded: false,
  lastFreeRefill: null,
  welcomed: true,
  acknowledgeWelcome() {
    set({ welcomed: true });
    void storage().setItem(K.welcomed, true);
  },
  async load() {
    set({ sessions: await storage().listSessions(), loaded: true });
  },
  async remove(id) {
    await storage().deleteSession(id);
    set((s) => ({ sessions: s.sessions.filter((x) => x.id !== id) }));
  },
  async clear() {
    await storage().clearSessions();
    set({ sessions: [] });
  },
}));

/** Chips you own in total: the wallet plus whatever is at the table. */
export function chipsOwned(): number {
  const { wallet, table } = useLive.getState();
  const h = table?.human;
  return wallet + (h ? h.bankroll + h.atRisk : 0);
}

/** A free refill is available once per day when you're below the starting wallet. */
export function canFreeRefill(now = new Date()): boolean {
  return useHistory.getState().lastFreeRefill !== today(now) && chipsOwned() < STARTING_WALLET;
}

/** Top the wallet back up to the starting amount. `free` uses today's free refill. */
export async function refillWallet(free: boolean, now = new Date()): Promise<number> {
  const add = Math.max(0, STARTING_WALLET - chipsOwned());
  if (add <= 0) return 0;
  useLive.getState().setWallet(Math.round((useLive.getState().wallet + add) * 100) / 100);
  if (free) {
    useHistory.setState({ lastFreeRefill: today(now) });
    await storage().setItem(K.refill, today(now));
  }
  return add;
}

let booted: Promise<void> | null = null;

/**
 * Load everything from the device and start saving changes. Chips that were
 * on the table when the app last closed mid-session go back to the wallet.
 */
export function boot(): Promise<void> {
  return (booted ??= (async () => {
    const st = storage();
    try {
      const [settings, wallet, lineup, inPlay, refill, welcomed] = await Promise.all([
        st.getItem<Partial<Settings>>(K.settings),
        st.getItem<number>(K.wallet),
        st.getItem<AiConfig[]>(K.lineup),
        st.getItem<number>(K.inPlay),
        st.getItem<string>(K.refill),
        st.getItem<boolean>(K.welcomed),
      ]);
      if (settings) useSettings.getState().hydrate(settings);
      const w = (wallet ?? STARTING_WALLET) + (inPlay ?? 0);
      useLive.setState({ wallet: Math.round(w * 100) / 100, aiLineup: lineup ?? [] });
      useHistory.setState({ lastFreeRefill: refill ?? null, welcomed: !!welcomed });
      if (inPlay) await st.setItem(K.inPlay, 0);
      await st.setItem(K.wallet, useLive.getState().wallet);
    } catch (e) {
      console.warn('Could not load saved data', e);
    }

    useSettings.subscribe((s) => {
      const { rules, sound, haptics, autoRound, showAiChips } = s;
      void st.setItem(K.settings, { rules, sound, haptics, autoRound, showAiChips });
    });
    let last = { wallet: NaN, inPlay: NaN, lineup: useLive.getState().aiLineup };
    useLive.subscribe((s) => {
      const h = s.table?.human;
      const inPlay = h ? Math.round((h.bankroll + h.atRisk) * 100) / 100 : 0;
      if (s.wallet !== last.wallet) void st.setItem(K.wallet, s.wallet);
      if (inPlay !== last.inPlay) void st.setItem(K.inPlay, inPlay);
      if (s.aiLineup !== last.lineup) void st.setItem(K.lineup, s.aiLineup);
      last = { wallet: s.wallet, inPlay, lineup: s.aiLineup };
    });
    onSessionEnd((meta, table) => {
      const rec = buildRecord(meta, table);
      useHistory.setState((h) => ({ sessions: [rec, ...h.sessions.filter((x) => x.id !== rec.id)] }));
      void st.putSession(rec).catch((e) => console.warn('Could not save session', e));
    });
    await useHistory
      .getState()
      .load()
      .catch(() => useHistory.setState({ loaded: true }));
  })());
}
