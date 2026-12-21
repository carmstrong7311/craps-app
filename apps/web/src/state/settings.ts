import { DEFAULT_RULES, withDefaults, type TableRules } from '@craps/engine';
import { create } from 'zustand';

export interface Settings {
  /** Table rules shared by the Strategy Lab and the Live Table. */
  rules: TableRules;
  sound: boolean;
  haptics: boolean;
  /** Auto-round illegal chip amounts to the nearest legal bet (with a toast). */
  autoRound: boolean;
  /** Show AI players' chips on the layout. */
  showAiChips: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  rules: { ...DEFAULT_RULES },
  sound: true,
  haptics: true,
  autoRound: true,
  showAiChips: true,
};

interface SettingsStore extends Settings {
  setRules(patch: Partial<TableRules>): void;
  set(patch: Partial<Omit<Settings, 'rules'>>): void;
  /** Replace everything (used when loading from storage). */
  hydrate(s: Partial<Settings>): void;
}

export const useSettings = create<SettingsStore>((set) => ({
  ...DEFAULT_SETTINGS,
  setRules: (patch) => set((s) => ({ rules: withDefaults({ ...s.rules, ...patch }) })),
  set: (patch) => set(patch),
  hydrate: (s) => set({ ...DEFAULT_SETTINGS, ...s, rules: withDefaults(s.rules) }),
}));

/** Buy-in scaled to the table minimum ($3,000 at a $25 table). */
export const scaledBuyIn = (rules: Pick<TableRules, 'tableMin'>, base = 3000): number =>
  (base * rules.tableMin) / 25;
