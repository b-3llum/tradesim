import { useState } from 'react';
import { useAppState } from '../store';
import { fmtShares, fmtSignedUSD, fmtTime, fmtUSD, plClass } from '../lib/format';
import { navigate, stockHref } from '../router';
import { STOCK_MAP } from '../data/stocks';
import '../components/pages.css';

export default function History() {
  const { transactions } = useAppState();
  const [newestFirst, setNewestFirst] = useState(true);
  const rows = newestFirst ? [...transactions].reverse() : transactions;

  return (
    <div>
      <div className="pg-head">
        <h1 className="page-title">History</h1>
        <div className="pg-head-actions">
          <span className="pg-sub">
            {transactions.length} transaction{transactions.length === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            className="btn"
            data-testid="sort-toggle"
            onClick={() => setNewestFirst((v) => !v)}
            title="Toggle sort order"
          >
            {newestFirst ? 'Newest first' : 'Oldest first'}
          </button>
        </div>
      </div>

      <div className="panel pg-panel-flush">
        {rows.length === 0 ? (
          <div className="empty pg-empty" data-testid="history-empty">
            <div>No transactions yet.</div>
            <a href="#/markets" className="btn">
              Make your first trade
            </a>
          </div>
        ) : (
          <div className="pg-scroll">
            <table className="table" data-testid="history-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Ticker</th>
                  <th>Type</th>
                  <th className="r">Quantity</th>
                  <th className="r">Price</th>
                  <th className="r">Total</th>
                  <th className="r">Realized P/L</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((tx) => (
                  <tr
                    key={tx.id}
                    className="clickable"
                    data-testid="tx-row"
                    data-type={tx.type}
                    onClick={() => navigate(stockHref(tx.ticker))}
                  >
                    <td className="num dim">{fmtTime(tx.timestamp)}</td>
                    <td>
                      <div className="pg-tk">
                        <a href={stockHref(tx.ticker)} onClick={(e) => e.stopPropagation()}>
                          {tx.ticker}
                        </a>
                        <span className="name">{STOCK_MAP[tx.ticker]?.name ?? ''}</span>
                      </div>
                    </td>
                    <td>
                      <span className={`pg-pill ${tx.type === 'BUY' ? 'buy' : 'sell'}`}>{tx.type}</span>
                    </td>
                    <td className="r num">{fmtShares(tx.shares)}</td>
                    <td className="r num">{fmtUSD(tx.price)}</td>
                    <td className="r num">{fmtUSD(tx.total)}</td>
                    <td className={`r num ${tx.type === 'SELL' && tx.realizedPL !== undefined ? plClass(tx.realizedPL) : 'faint'}`}>
                      {tx.type === 'SELL' && tx.realizedPL !== undefined ? fmtSignedUSD(tx.realizedPL) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
