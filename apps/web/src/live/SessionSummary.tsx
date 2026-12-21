import { useLive } from './liveStore';

/** End-of-session summary (milestone 5). */
export function SessionSummary() {
  const dismiss = useLive((s) => s.dismissSummary);
  return (
    <div className="page">
      <button className="btn btn-primary" onClick={dismiss}>
        Back to the table
      </button>
    </div>
  );
}
