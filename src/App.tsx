import { useCallback, useEffect, useState } from 'react';
import { useRoute } from './router';
import { useAppState, selectTotalValue, selectTotalPL, selectTotalPLPct, restore } from './store';
import { fmtUSD, fmtSignedUSD, fmtPct, plClass } from './lib/format';
import { startMarket } from './market/sim';
import { useTheme, toggleTheme } from './theme';
import Dashboard from './pages/Dashboard';
import Markets from './pages/Markets';
import Holdings from './pages/Holdings';
import History from './pages/History';
import Watchlist from './pages/Watchlist';
import ResetDialog from './components/ResetDialog';
import Toast, { type ToastData } from './components/Toast';
import Icon, { type IconName } from './components/Icon';
import type { PersistedState } from './types';

const NAV: { page: string; label: string; icon: IconName }[] = [
  { page: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { page: 'markets', label: 'Markets', icon: 'markets' },
  { page: 'holdings', label: 'Holdings', icon: 'holdings' },
  { page: 'history', label: 'History', icon: 'history' },
  { page: 'watchlist', label: 'Watchlist', icon: 'star' },
];

function ThemeSwitch() {
  const theme = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      className="theme-switch"
      onClick={toggleTheme}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      data-testid="theme-toggle"
      data-theme-current={theme}
    >
      <span className={'theme-icon' + (theme === 'dark' ? ' is-on' : '')}><Icon name="moon" /></span>
      <span className={'theme-icon' + (theme === 'light' ? ' is-on' : '')}><Icon name="sun" /></span>
    </button>
  );
}

export default function App() {
  const route = useRoute();
  const s = useAppState();
  const [resetOpen, setResetOpen] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);

  useEffect(() => startMarket(), []);

  const closeReset = useCallback(() => setResetOpen(false), []);
  const dismissToast = useCallback(() => setToast(null), []);
  const onReset = useCallback((previous: PersistedState) => {
    setToast({ id: Date.now(), message: 'Portfolio reset to $100,000.', actionLabel: 'Undo', onAction: () => restore(previous) });
  }, []);

  const total = selectTotalValue(s);
  const pl = selectTotalPL(s);

  return (
    <div className="app">
      <header className="header">
        <div className="brand">Trade<span>Sim</span></div>
        <span className="badge" data-testid="sim-badge" title="Prices are generated locally and do not reflect real markets.">
          Simulated market data
        </span>
        <div className="header-stats">
          <div className="header-stat">
            <span className="label">Portfolio</span>
            <span className="num" data-testid="header-total">{fmtUSD(total)}</span>
          </div>
          <div className="header-stat hide-tablet">
            <span className="label">Cash</span>
            <span className="num" data-testid="header-cash">{fmtUSD(s.cash)}</span>
          </div>
          <div className="header-stat hide-tablet">
            <span className="label">Total P/L</span>
            <span className={'num ' + plClass(pl)}>{fmtSignedUSD(pl)} ({fmtPct(selectTotalPLPct(s))})</span>
          </div>
        </div>
        <ThemeSwitch />
      </header>
      <nav className="sidebar" aria-label="Main">
        {NAV.map((n) => (
          <a
            key={n.page}
            href={'#/' + n.page}
            className={'nav-item' + (route.page === n.page ? ' active' : '')}
            aria-current={route.page === n.page ? 'page' : undefined}
            data-testid={'nav-' + n.page}
            title={n.label}
          >
            <Icon name={n.icon} />
            <span className="nav-label">{n.label}</span>
          </a>
        ))}
        <div className="nav-spacer" />
        <button className="nav-item nav-item-quiet" onClick={() => setResetOpen(true)} data-testid="open-reset" title="Reset portfolio">
          <Icon name="reset" />
          <span className="nav-label">Reset portfolio</span>
        </button>
      </nav>
      <main className="main">
        {route.page === 'dashboard' && <Dashboard />}
        {route.page === 'markets' && <Markets ticker={route.ticker} />}
        {route.page === 'holdings' && <Holdings />}
        {route.page === 'history' && <History />}
        {route.page === 'watchlist' && <Watchlist />}
      </main>
      <ResetDialog open={resetOpen} onClose={closeReset} onReset={onReset} />
      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
