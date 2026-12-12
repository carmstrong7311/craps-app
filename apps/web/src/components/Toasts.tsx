import { create } from 'zustand';

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error';
}

interface ToastStore {
  toasts: Toast[];
  push(text: string, kind?: Toast['kind']): void;
}

let n = 0;
export const useToasts = create<ToastStore>((set) => ({
  toasts: [],
  push(text, kind = 'info') {
    const id = ++n;
    // The same message again replaces the old one (restarting its timer) instead of stacking.
    set((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text).slice(-2), { id, text, kind }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 2600);
  },
}));

export const toast = (text: string, kind: Toast['kind'] = 'info') => useToasts.getState().push(text, kind);

export function Toasts() {
  const toasts = useToasts((s) => s.toasts);
  return (
    <div className="toast-wrap" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={'toast ' + (t.kind === 'error' ? 'error' : '')} data-testid="toast">
          {t.kind === 'error' ? '⚠︎ ' : ''}
          {t.text}
        </div>
      ))}
    </div>
  );
}
