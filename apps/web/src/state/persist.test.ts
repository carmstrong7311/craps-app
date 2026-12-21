import { beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => vi.resetModules());

async function load(seed: Record<string, unknown> = {}) {
  const { memoryStorage, setStorage } = await import('../platform/storage');
  const st = memoryStorage();
  for (const [k, v] of Object.entries(seed)) await st.setItem(k, v);
  setStorage(st);
  const persist = await import('./persist');
  const { useLive } = await import('../live/liveStore');
  const { useSettings } = await import('./settings');
  await persist.boot();
  return { st, persist, useLive, useSettings };
}

describe('persistence', () => {
  it('starts new players with the starting wallet', async () => {
    const { useLive, persist } = await load();
    expect(useLive.getState().wallet).toBe(persist.STARTING_WALLET);
  });

  it('returns chips left at the table when the app closed mid-session', async () => {
    const { useLive, st } = await load({ wallet: 4000, inPlay: 2750 });
    expect(useLive.getState().wallet).toBe(6750);
    expect(await st.getItem('inPlay')).toBe(0);
  });

  it('restores settings and saves changes', async () => {
    const { useSettings, st } = await load({ settings: { sound: false, rules: { tableMin: 10 } } });
    expect(useSettings.getState().sound).toBe(false);
    expect(useSettings.getState().rules.tableMin).toBe(10);
    useSettings.getState().set({ haptics: false });
    await new Promise((r) => setTimeout(r, 0));
    expect((await st.getItem<{ haptics: boolean }>('settings'))!.haptics).toBe(false);
  });

  it('saves a session when it ends', async () => {
    const { useLive, persist, st } = await load();
    useLive.getState().start({ mode: 'seeded', seed: 5, buyIn: 1000 });
    await useLive.getState().roll();
    useLive.getState().endSession();
    await new Promise((r) => setTimeout(r, 0));
    expect(persist.useHistory.getState().sessions).toHaveLength(1);
    expect(await st.listSessions()).toHaveLength(1);
    expect(useLive.getState().wallet).toBe(persist.STARTING_WALLET);
  });

  it('free refill: once a day, only below the starting wallet', async () => {
    const { useLive, persist } = await load({ wallet: 120 });
    const day = new Date(2026, 11, 12, 10);
    expect(persist.canFreeRefill(day)).toBe(true);
    expect(await persist.refillWallet(true, day)).toBe(persist.STARTING_WALLET - 120);
    expect(useLive.getState().wallet).toBe(persist.STARTING_WALLET);
    useLive.getState().setWallet(50);
    expect(persist.canFreeRefill(day)).toBe(false);
    expect(persist.canFreeRefill(new Date(2026, 11, 13, 9))).toBe(true);
  });
});
