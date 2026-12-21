import { useHistory } from '../state/persist';
import { Sheet } from './Sheet';

/** First-run notice: what the app is, and that it's play money only. */
export function Welcome() {
  const welcomed = useHistory((s) => s.welcomed);
  const ack = useHistory((s) => s.acknowledgeWelcome);
  if (welcomed) return null;
  return (
    <Sheet title="Welcome to Craps Lab" onClose={ack} testId="welcome">
      <p style={{ marginTop: 0 }}>
        Play craps with play-money chips, and compare your play with classic strategies on exactly the same
        dice. The Strategy Lab simulates thousands of sessions to show how each strategy tends to do.
      </p>
      <div className="note-gold" style={{ marginBottom: 12 }}>
        <strong>For entertainment and education only. No real money.</strong> Chips have no cash value and
        can&apos;t be bought, sold or cashed out. Results in the app don&apos;t predict real-world outcomes;
        every bet has a house edge.
      </div>
      <p className="faint" style={{ fontSize: 13 }}>
        Your sessions and settings stay on this device. See the privacy policy in Settings.
      </p>
      <button className="btn btn-primary" onClick={ack} data-testid="welcome-ok">
        Got it
      </button>
    </Sheet>
  );
}
