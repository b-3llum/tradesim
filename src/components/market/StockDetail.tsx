import { useState } from 'react';
import { STOCK_MAP } from '../../data/stocks';
import { useAppState, selectDailyChange, toggleWatchlist } from '../../store';
import { fmtUSD, fmtSignedUSD, fmtPct, fmtShares, plClass } from '../../lib/format';
import { getSeries, TIMEFRAMES, type Timeframe } from '../../market/sim';
import type { PricePoint } from '../../types';
import LivePrice from './LivePrice';
import PriceChart from './PriceChart';
import TradePanel from './TradePanel';
import './market.css';

const TF_LABEL: Record<Timeframe, string> = { '1D': 'Today', '1W': 'Past week', '1M': 'Past month', '3M': 'Past 3 months', '1Y': 'Past year' };

function range(pts: PricePoint[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of pts) {
    if (p.price < lo) lo = p.price;
    if (p.price > hi) hi = p.price;
  }
  return pts.length ? [lo, hi] : [0, 0];
}

export default function StockDetail({ ticker }: { ticker: string }) {
  const s = useAppState();
  const [tf, setTf] = useState<Timeframe>('1D');
  const stock = STOCK_MAP[ticker];

  if (!stock) {
    return (
      <div className="panel nf" data-testid="not-found">
        <h1>Stock not found</h1>
        <p className="dim">
          We don't have a simulated listing for <span className="num">“{ticker}”</span>.
        </p>
        <a href="#/markets">← Back to Markets</a>
      </div>
    );
  }

  const quote = s.quotes[ticker];
  const daily = selectDailyChange(quote);
  const on = s.watchlist.includes(ticker);
  const holding = s.holdings[ticker];

  // Recomputed on every render — the store updates every tick, so the chart stays live.
  const series = getSeries(ticker, tf);
  const first = series[0]?.price ?? 0;
  const last = series[series.length - 1]?.price ?? 0;
  const periodAbs = last - first;
  const periodPct = first ? (periodAbs / first) * 100 : 0;
  const [dayLo, dayHi] = range(tf === '1D' ? series : getSeries(ticker, '1D'));
  const [yrLo, yrHi] = range(tf === '1Y' ? series : getSeries(ticker, '1Y'));

  return (
    <div data-testid="stock-detail">
      <a className="sd-back" href="#/markets" data-testid="back-to-markets">
        ← Markets
      </a>

      <div className="sd-head">
        <div className="sd-id">
          <div className="sd-ticker">
            <span data-testid="detail-ticker">{stock.ticker}</span>
            <button
              className={'star' + (on ? ' on' : '')}
              onClick={() => toggleWatchlist(ticker)}
              aria-pressed={on}
              aria-label={on ? 'Remove from watchlist' : 'Add to watchlist'}
              title={on ? 'Remove from watchlist' : 'Add to watchlist'}
              data-testid="detail-star"
            >
              {on ? '★' : '☆'}
            </button>
          </div>
          <div className="sd-name">
            {stock.name} · {stock.sector}
          </div>
        </div>
        <div className="sd-quote">
          {quote ? <LivePrice quote={quote} className="sd-price" testId="detail-price" /> : <span className="num sd-price">—</span>}
          <span className={'num sd-change ' + plClass(daily.abs)} data-testid="daily-change">
            {fmtSignedUSD(daily.abs)} ({fmtPct(daily.pct)}) <span className="faint">today</span>
          </span>
        </div>
      </div>

      <div className="sd-layout">
        <section className="panel">
          <div className="chart-head">
            <div className="chart-period">
              <span className="lbl">{TF_LABEL[tf]}</span>
              <span className={'num ' + plClass(periodAbs)} data-testid="period-change">
                {fmtSignedUSD(periodAbs)} ({fmtPct(periodPct)})
              </span>
            </div>
            <div className="seg" role="tablist" aria-label="Chart timeframe">
              {TIMEFRAMES.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tf === t}
                  className={tf === t ? 'active' : ''}
                  onClick={() => setTf(t)}
                  data-testid={'tf-' + t}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <PriceChart points={series} timeframe={tf} baseline={tf === '1D' ? quote?.prevClose : undefined} />
          <div className="sd-stats">
            <Stat k="Prev close" v={quote ? fmtUSD(quote.prevClose) : '—'} />
            <Stat k="Day range" v={`${fmtUSD(dayLo)} – ${fmtUSD(dayHi)}`} />
            <Stat k="52-wk range" v={`${fmtUSD(yrLo)} – ${fmtUSD(yrHi)}`} />
            <Stat k="Volatility (ann.)" v={(stock.volatility * 100).toFixed(0) + '%'} />
            {holding && (
              <>
                <Stat k="Your position" v={`${fmtShares(holding.shares)} sh · ${fmtUSD(holding.shares * last)}`} />
                <Stat
                  k="Unrealized P/L"
                  v={fmtSignedUSD(holding.shares * (last - holding.avgCost))}
                  cls={plClass(holding.shares * (last - holding.avgCost))}
                />
              </>
            )}
          </div>
        </section>
        <TradePanel ticker={ticker} />
      </div>
    </div>
  );
}

function Stat({ k, v, cls = '' }: { k: string; v: string; cls?: string }) {
  return (
    <div className="sd-stat">
      <div className="k">{k}</div>
      <div className={'v num ' + cls}>{v}</div>
    </div>
  );
}
