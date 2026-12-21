import { create } from 'zustand';

export type Screen = 'table' | 'lab' | 'history' | 'settings';

interface Nav {
  screen: Screen;
  go(s: Screen): void;
}

const fromHash = (): Screen => {
  const h = (typeof location !== 'undefined' ? location.hash : '').replace('#/', '');
  return (['table', 'lab', 'history', 'settings'] as const).includes(h as Screen) ? (h as Screen) : 'table';
};

export const useNav = create<Nav>((set) => ({
  screen: fromHash(),
  go(screen) {
    if (typeof history !== 'undefined') history.replaceState(null, '', '#/' + screen);
    set({ screen });
  },
}));
