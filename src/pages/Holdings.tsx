import { useAppState, priceOf, selectCostBasis, selectHoldingsValue, selectTotalValue } from '../store';
import { fmtPct, fmtShares, fmtSignedUSD, fmtUSD, plClass } from '../lib/format';
import { navigate, stockHref } from '../router';
import { STOCK_MAP } from '../data/stocks';
import '../components/pages.css';

export default function Holdings() {
  const s = useAppState();
  const totalValue = selectTotalValue(s);
  const holdingsValue = selectHoldingsValue(s);
  const costBasis = selectCostBasis(s);
  const unrealized = holdingsValue - costBasis;
  const unrealizedPct = costBasis > 0 ? (unrealized / costBasis) * 100 : 0;

  const rows = Object.values(s.holdings)
    .map((h) => {
      const price = priceOf(s, h.ticker);
      const value = h.shares * price;
      const cost = h.shares * h.avgCost;
      const pl = value - cost;
      return {
        h,
        price,
        value,
        pl,
        plPct: cost > 0 ? (pl / cost) * 100 : 0,
        alloc: totalValue > 0 ? (value / totalValue) * 100 : 0,
        live: !!s.quotes[h.ticker],
      };
    })
    .sort((a, b) => b.value - a.value);

  const holdingsAlloc = totalValue > 0 ? (holdingsValue / totalValue) * 100 : 0;

  return (
    <div>
      <div className="pg-head">
        <h1 className="page-title">Holdings</h1>
        <span className="pg-sub">
          {rows.length} position{rows.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="pg-strip">
        <Stat label="Holdings value" value={fmtUSD(holdingsValue)} />
        <Stat label="Cost basis" value={fmtUSD(costBasis)} />
        <Stat
          label="Unrealized P/L"
          value={fmtSignedUSD(unrealized)}
          cls={plClass(unrealized)}
          sub={fmtPct(unrealizedPct)}
          testId="unrealized-pl"
        />
        <Stat label="Realized P/L" value={fmtSignedUSD(s.realizedPL)} cls={plClass(s.realizedPL)} testId="realized-pl" />
        <Stat label="Cash" value={fmtUSD(s.cash)} testId="holdings-cash" />
      </div>

      <div className="panel pg-panel-flush">
        {rows.length === 0 ? (
          <div className="empty pg-empty" data-testid="holdings-empty">
            <div>You don't own any stocks yet.</div>
            <a href="#/markets" className="btn">
              Browse markets
            </a>
          </div>
        ) : (
          <div className="pg-scroll">
            <table className="table" data-testid="holdings-table">
              <thead>
                <tr>
                  <th>Ticker</th>
                  <th className="r">Shares</th>
                  <th className="r">Avg cost</th>
                  <th className="r">Price</th>
                  <th className="r">Market value</th>
                  <th className="r">Unrealized P/L</th>
                  <th className="r">P/L %</th>
                  <th className="r">Allocation</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ h, price, value, pl, plPct, alloc, live }) => (
                  <tr
                    key={h.ticker}
                    className="clickable"
                    data-testid={`holding-row-${h.ticker}`}
                    onClick={() => navigate(stockHref(h.ticker))}
                  >
                    <td>
                      <div className="pg-tk">
                        <a href={stockHref(h.ticker)} onClick={(e) => e.stopPropagation()}>
                          {h.ticker}
                        </a>
                        <span className="name">{STOCK_MAP[h.ticker]?.name ?? ''}</span>
                      </div>
                    </td>
                    <td className="r num">{fmtShares(h.shares)}</td>
                    <td className="r num" data-testid={`avg-cost-${h.ticker}`}>
                      {fmtUSD(h.avgCost)}
                    </td>
                    <td className="r num" title={live ? undefined : 'Awaiting live quote'}>
                      <span className={live ? '' : 'faint'}>{fmtUSD(price)}</span>
                    </td>
                    <td className="r num">{fmtUSD(value)}</td>
                    <td className={`r num ${plClass(pl)}`}>{fmtSignedUSD(pl)}</td>
                    <td className={`r num ${plClass(plPct)}`}>{fmtPct(plPct)}</td>
                    <td className="r num">
                      <span className="pg-alloc">
                        <span className="pg-alloc-bar">
                          <span style={{ width: `${Math.min(100, alloc)}%` }} />
                        </span>
                        {alloc.toFixed(2)}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr data-testid="holdings-total">
                  <td>Total</td>
                  <td />
                  <td />
                  <td />
                  <td className="r num">{fmtUSD(holdingsValue)}</td>
                  <td className={`r num ${plClass(unrealized)}`}>{fmtSignedUSD(unrealized)}</td>
                  <td className={`r num ${plClass(unrealizedPct)}`}>{fmtPct(unrealizedPct)}</td>
                  <td className="r num">{holdingsAlloc.toFixed(2)}%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, cls, sub, testId }: { label: string; value: string; cls?: string; sub?: string; testId?: string }) {
  return (
    <div className="pg-stat">
      <span className="label">{label}</span>
      <span className={`value num ${cls ?? ''}`} data-testid={testId}>
        {value}
      </span>
      {sub !== undefined && <span className={`sub num ${cls ?? ''}`}>{sub}</span>}
    </div>
  );
}
