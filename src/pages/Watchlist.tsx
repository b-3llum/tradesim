import { useAppState, selectDailyChange, toggleWatchlist } from '../store';
import { fmtPct, fmtSignedUSD, fmtUSD, plClass } from '../lib/format';
import { navigate, stockHref } from '../router';
import { STOCK_MAP } from '../data/stocks';
import '../components/pages.css';

export default function Watchlist() {
  const s = useAppState();
  const tickers = s.watchlist;

  return (
    <div>
      <div className="pg-head">
        <h1 className="page-title">Watchlist</h1>
        <span className="pg-sub">
          {tickers.length} stock{tickers.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="panel pg-panel-flush">
        {tickers.length === 0 ? (
          <div className="empty pg-empty" data-testid="watchlist-empty">
            <div>Your watchlist is empty. Star stocks in Markets to track them here.</div>
            <a href="#/markets" className="btn">
              Go to Markets
            </a>
          </div>
        ) : (
          <div className="pg-scroll">
            <table className="table" data-testid="watchlist-table">
              <thead>
                <tr>
                  <th className="pg-star-cell" aria-label="Watch" />
                  <th>Ticker</th>
                  <th className="r">Price</th>
                  <th className="r">Change</th>
                  <th className="r">Change %</th>
                  <th className="r">Prev close</th>
                </tr>
              </thead>
              <tbody>
                {tickers.map((t) => {
                  const q = s.quotes[t];
                  const ch = selectDailyChange(q);
                  const flash = q?.direction === 'up' ? 'flash-up' : q?.direction === 'down' ? 'flash-down' : '';
                  return (
                    <tr key={t} className="clickable" data-testid={`watch-row-${t}`} onClick={() => navigate(stockHref(t))}>
                      <td className="pg-star-cell">
                        <button
                          type="button"
                          className="star on"
                          data-testid={`watch-star-${t}`}
                          aria-label={`Remove ${t} from watchlist`}
                          aria-pressed="true"
                          title="Remove from watchlist"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleWatchlist(t);
                          }}
                        >
                          ★
                        </button>
                      </td>
                      <td>
                        <div className="pg-tk">
                          <a href={stockHref(t)} onClick={(e) => e.stopPropagation()}>
                            {t}
                          </a>
                          <span className="name">{STOCK_MAP[t]?.name ?? ''}</span>
                        </div>
                      </td>
                      <td className="r num">
                        {q ? (
                          <span key={q.price} className={`pg-price ${flash}`} data-testid={`watch-price-${t}`}>
                            {fmtUSD(q.price)}
                          </span>
                        ) : (
                          <span className="faint">—</span>
                        )}
                      </td>
                      <td className={`r num ${q ? plClass(ch.abs) : 'faint'}`}>{q ? fmtSignedUSD(ch.abs) : '—'}</td>
                      <td className={`r num ${q ? plClass(ch.pct) : 'faint'}`}>{q ? fmtPct(ch.pct) : '—'}</td>
                      <td className="r num dim">{q ? fmtUSD(q.prevClose) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
