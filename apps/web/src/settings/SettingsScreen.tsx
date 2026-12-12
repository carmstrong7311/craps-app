import { describeRules } from '@craps/engine';
import { useEffect, useReducer, useState, type ReactNode } from 'react';
import { PrivacySheet } from '../components/PrivacySheet';
import { ads, onAdsChange } from '../platform/ads/AdsService';
import { RulesEditor } from '../components/RulesEditor';
import { toast } from '../components/Toasts';
import { fmt$ } from '../lib/format';
import { useLive } from '../live/liveStore';
import { Banner } from '../platform/ads/Banner';
import { useHistory } from '../state/persist';
import { useSettings, type Settings } from '../state/settings';
import { Refill } from './Refill';

function Toggle({ k, label, hint }: { k: keyof Omit<Settings, 'rules'>; label: string; hint?: ReactNode }) {
  const value = useSettings((s) => s[k]);
  const set = useSettings((s) => s.set);
  return (
    <label className="setting-row">
      <span>
        <span className="setting-label">{label}</span>
        {hint && <span className="setting-hint">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={value}
        onChange={(e) => set({ [k]: e.target.checked })}
        data-testid={`setting-${k}`}
      />
    </label>
  );
}

export function SettingsScreen() {
  const rules = useSettings((s) => s.rules);
  const wallet = useLive((s) => s.wallet);
  const table = useLive((s) => s.table);
  const sessions = useHistory((s) => s.sessions);
  const clear = useHistory((s) => s.clear);
  const [privacy, setPrivacy] = useState(false);
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    const off = onAdsChange(rerender);
    return () => void off();
  }, []);

  return (
    <div className="page settings" data-testid="settings-screen">
      <header style={{ marginBottom: 16 }}>
        <h1 className="display" style={{ fontSize: 34, fontWeight: 800, margin: 0 }}>
          Settings
        </h1>
      </header>

      <section className="card">
        <h2 className="display section-title">Table rules</h2>
        <p className="faint" style={{ fontSize: 13, marginTop: 0 }}>
          Shared by the Live Table and the Strategy Lab.
          {table ? ' Changes apply from your next Live Table session.' : ''}
        </p>
        <RulesEditor />
        <p className="faint" style={{ fontSize: 12 }}>
          {describeRules(rules)}
        </p>
      </section>

      <section className="card">
        <h2 className="display section-title">Play</h2>
        <Toggle
          k="autoRound"
          label="Auto-round bets"
          hint="Round an illegal chip amount to the nearest legal bet, with a note, instead of refusing it."
        />
        <Toggle k="showAiChips" label="Show AI players' chips" hint="Small chips in each player's colour." />
        <Toggle k="sound" label="Dice and chip sounds" hint="On iPhone, sounds follow the silent switch." />
        <Toggle k="haptics" label="Haptics" hint="Taps on chip placement, rolls and wins." />
      </section>

      <section className="card">
        <h2 className="display section-title">Chips</h2>
        <p className="mono" style={{ marginTop: 0 }} data-testid="settings-wallet">
          Wallet: {fmt$(wallet)}
          {table?.human ? ` · at the table: ${fmt$(table.human.bankroll + table.human.atRisk)}` : ''}
        </p>
        <Refill />
      </section>

      <section className="card">
        <h2 className="display section-title">History</h2>
        <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>
          {sessions.length} saved session{sessions.length === 1 ? '' : 's'}. Sessions, settings and chips are
          stored only on this device. There are no accounts and nothing is uploaded.
        </p>
        <button
          className="btn btn-ghost"
          disabled={!sessions.length}
          onClick={async () => {
            if (
              !confirm(`Delete all ${sessions.length} saved sessions from this device? This can't be undone.`)
            )
              return;
            await clear();
            toast('History cleared.');
          }}
          data-testid="clear-history"
        >
          Clear history
        </button>
      </section>

      <section className="card">
        <h2 className="display section-title">About</h2>
        <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>
          For entertainment and education only. No real money. Chips have no cash value and can&apos;t be
          bought, sold or cashed out.
        </p>
        <div className="row" style={{ gap: 8 }}>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setPrivacy(true)}
            data-testid="privacy-policy"
          >
            Privacy policy
          </button>
          {ads().privacyOptionsAvailable && (
            <button className="btn btn-ghost btn-sm" onClick={() => void ads().showPrivacyOptions()}>
              Privacy choices (ads)
            </button>
          )}
        </div>
        {privacy && <PrivacySheet onClose={() => setPrivacy(false)} />}
        <p className="faint" style={{ fontSize: 12, marginBottom: 0 }}>
          Version {import.meta.env.VITE_APP_VERSION ?? '0.1.0'}
        </p>
      </section>
      <Banner placement="settings" />
    </div>
  );
}
