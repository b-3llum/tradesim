import { useState } from 'react';
import { STOCKS } from '../../data/stocks';
import { useAppState, selectDailyChange, toggleWatchlist } from '../../store';
import { fmtSignedUSD, fmtPct, plClass } from '../../lib/format';
import { navigate, stockHref } from '../../router';
import { getSeries } from '../../market/sim';
import LivePrice from './LivePrice';
import Sparkline from './Sparkline';
import './market.css';

export default function MarketList() {
  const s = useAppState();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const rows = STOCKS.filter((st) => !q || st.ticker.toLowerCase().includes(q) || st.name.toLowerCase().includes(q));

  return (
    <div>
      <h1 className="page-title">Markets</h1>
      <div className="mk-toolbar">
        <input
          className="input mk-search"
          type="search"
          placeholder="Search ticker or company…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search stocks"
          data-testid="market-search"
        />
        <span className="mk-count num">
          {rows.length} / {STOCKS.length}
        </span>
      </div>
      <div className="panel mk-panel">
        <table className="table mk-table" data-testid="market-table">
          <thead>
            <tr>
              <th className="mk-star-col" aria-label="Watchlist" />
              <th>Ticker</th>
              <th>Company</th>
              <th className="mk-hide-narrow">Sector</th>
              <th className="mk-hide-narrow">Today</th>
              <th className="r">Price</th>
              <th className="r">Change</th>
              <th className="r">% Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((st) => {
              const quote = s.quotes[st.ticker];
              const ch = selectDailyChange(quote);
              const on = s.watchlist.includes(st.ticker);
              const go = () => navigate(stockHref(st.ticker));
              return (
                <tr
                  key={st.ticker}
                  className="clickable"
                  tabIndex={0}
                  onClick={go}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') go();
                  }}
                  data-testid={'row-' + st.ticker}
                >
                  <td>
                    <button
                      className={'star' + (on ? ' on' : '')}
                      aria-label={(on ? 'Remove ' : 'Add ') + st.ticker + (on ? ' from' : ' to') + ' watchlist'}
                      aria-pressed={on}
                      title={on ? 'Remove from watchlist' : 'Add to watchlist'}
                      data-testid={'star-' + st.ticker}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleWatchlist(st.ticker);
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      {on ? '★' : '☆'}
                    </button>
                  </td>
                  <td className="tk">{st.ticker}</td>
                  <td className="co">{st.name}</td>
                  <td className="sector mk-hide-narrow">{st.sector}</td>
                  <td className="mk-hide-narrow">
                    {quote && <Sparkline points={getSeries(st.ticker, '1D')} up={ch.abs >= 0} />}
                  </td>
                  <td className="r num" data-testid={'price-' + st.ticker}>
                    {quote ? <LivePrice quote={quote} className="mk-price" /> : '—'}
                  </td>
                  <td className={'r num ' + plClass(ch.abs)}>{quote ? fmtSignedUSD(ch.abs) : '—'}</td>
                  <td className={'r num ' + plClass(ch.pct)}>{quote ? fmtPct(ch.pct) : '—'}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="empty" data-testid="market-empty">
                  No matches for “{query.trim()}”
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
