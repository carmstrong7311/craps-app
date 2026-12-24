import { ActiveTable } from './ActiveTable';
import { useLive } from './liveStore';
import { SessionSummary } from './SessionSummary';
import { StartPanel } from './StartPanel';

export function LiveTableScreen() {
  const table = useLive((s) => s.table);
  const ended = useLive((s) => s.ended);
  if (ended) return <SessionSummary />;
  if (!table) return <StartPanel />;
  return <ActiveTable />;
}
