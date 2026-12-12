import { Sheet } from './Sheet';

/** The bundled privacy policy (public/privacy.html), readable offline in-app. */
export function PrivacySheet({ onClose }: { onClose(): void }) {
  return (
    <Sheet title="Privacy policy" onClose={onClose} testId="privacy-sheet">
      <iframe
        src="./privacy.html"
        title="Privacy policy"
        style={{ width: '100%', height: '70vh', border: 0, borderRadius: 10, background: '#0A120E' }}
      />
    </Sheet>
  );
}
