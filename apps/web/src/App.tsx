import { LabScreen } from './lab/LabScreen';
import { LiveTableScreen } from './live/LiveTableScreen';
import { Toasts } from './components/Toasts';
import { Welcome } from './components/Welcome';
import { HistoryScreen } from './history/HistoryScreen';
import { SettingsScreen } from './settings/SettingsScreen';
import { useNav, type Screen } from './state/nav';

const TABS: { id: Screen; label: string; icon: string }[] = [
  { id: 'table', label: 'Live Table', icon: '🎲' },
  { id: 'lab', label: 'Strategy Lab', icon: '📈' },
  { id: 'history', label: 'History', icon: '🕘' },
  { id: 'settings', label: 'Settings', icon: '⚙︎' },
];

export function App() {
  const { screen, go } = useNav();
  return (
    <div className="app">
      <nav className="tabbar" aria-label="Main">
        <div className="brand display">Craps Lab</div>
        {TABS.map((t) => (
          <button
            key={t.id}
            className="tab"
            aria-current={screen === t.id ? 'page' : undefined}
            onClick={() => go(t.id)}
            data-testid={`tab-${t.id}`}
          >
            <span aria-hidden className="tab-icon">
              {t.icon}
            </span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      <main className="main">
        {screen === 'lab' && <LabScreen />}
        {screen === 'table' && <LiveTableScreen />}
        {screen === 'history' && <HistoryScreen />}
        {screen === 'settings' && <SettingsScreen />}
      </main>
      <Toasts />
      <Welcome />
    </div>
  );
}
