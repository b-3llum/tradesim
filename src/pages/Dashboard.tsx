import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  useAppState,
  selectTotalValue,
  selectTotalPL,
  selectTotalPLPct,
  selectTodayChange,
  selectTodayChangePct,
  selectAllocation,
  selectHoldingsValue,
  STARTING_CASH,
} from '../store';
import { fmtUSD, fmtSignedUSD, fmtPct, plClass } from '../lib/format';
import { STOCK_MAP } from '../data/stocks';
import { stockHref } from '../router';
import './dashboard.css';

const COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)'];

const tooltipStyle = {
  background: 'var(--bg-elev)',
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  fontFamily: 'var(--font-sans)',
  color: 'var(--text)',
  boxShadow: 'var(--shadow)',
  fontSize: 12,
};

export default function Dashboard() {
  const s = useAppState();
  const total = selectTotalValue(s);
  const pl = selectTotalPL(s);
  const today = selectTodayChange(s);
  const alloc = selectAllocation(s);
  const snaps = s.snapshots;

  // Performance series: snapshots plus a live "now" point so the line tracks ticks.
  const perf = [...snaps.map((p) => ({ t: p.t, v: p.totalValue })), { t: Date.now(), v: total }];
  const perfFirst = perf[0]?.v ?? STARTING_CASH;
  const perfUp = total >= perfFirst;
  const vals = perf.map((p) => p.v);
  const lo = Math.min(...vals, STARTING_CASH);
  const hi = Math.max(...vals, STARTING_CASH);
  const pad = Math.max((hi - lo) * 0.15, 5);
  const spanMs = perf.length > 1 ? perf[perf.length - 1].t - perf[0].t : 0;
  const fmtTick = (t: number) =>
    spanMs > 36 * 3600_000
      ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      : new Date(t).toLocaleTimeString('en-US', spanMs < 15 * 60_000 ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : { hour: '2-digit', minute: '2-digit' });
  // Round axis to a "nice" step so labels land on clean values.
  const rawStep = (hi - lo + 2 * pad) / 4;
  const mag = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((v) => v >= rawStep) ?? 10 * mag;
  const yMin = Math.floor((lo - pad) / step) * step;
  const yMax = Math.ceil((hi + pad) / step) * step;
  const yTicks: number[] = [];
  for (let v = yMin; v <= yMax + step / 2; v += step) yTicks.push(Number(v.toFixed(6)));
  const span = yMax - yMin;
  const fmtY = (v: number) =>
    span >= 5000 ? '$' + (v / 1000).toFixed(1) + 'k' : '$' + v.toLocaleString('en-US', { maximumFractionDigits: step < 1 ? 2 : 0, minimumFractionDigits: step < 1 ? 2 : 0 });

  return (
    <div className="dashboard">
      <h1 className="page-title sr-only">Dashboard</h1>
      <section className="hero" aria-label="Portfolio summary">
        <div className="hero-main">
          <div className="hero-label">Total value</div>
          <div className="hero-value num" data-testid="dash-total">{fmtUSD(total)}</div>
          <div className={'hero-delta num ' + plClass(today)} data-testid="dash-today">
            {fmtSignedUSD(today)} ({fmtPct(selectTodayChangePct(s))}) <span className="dim">today</span>
          </div>
        </div>
        <dl className="hero-stats">
          <div>
            <dt>Cash</dt>
            <dd className="num" data-testid="dash-cash">{fmtUSD(s.cash)}</dd>
            <dd className="sub num dim">{((s.cash / (total || 1)) * 100).toFixed(1)}% of portfolio</dd>
          </div>
          <div>
            <dt>Invested</dt>
            <dd className="num">{fmtUSD(selectHoldingsValue(s))}</dd>
            <dd className="sub dim">{Object.keys(s.holdings).length} position{Object.keys(s.holdings).length === 1 ? '' : 's'}</dd>
          </div>
          <div>
            <dt>Total P/L</dt>
            <dd className={'num ' + plClass(pl)} data-testid="dash-pl">{fmtSignedUSD(pl)}</dd>
            <dd className={'sub num ' + plClass(pl)}>{fmtPct(selectTotalPLPct(s))} all time</dd>
          </div>
        </dl>
      </section>

      <div className="dash-grid">
        <section className="panel">
          <h2 className="panel-title">Portfolio performance</h2>
          <div className="chart-box" data-testid="perf-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={perf} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="perfFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={perfUp ? 'var(--pos)' : 'var(--neg)'} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={perfUp ? 'var(--pos)' : 'var(--neg)'} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={fmtTick} stroke="var(--text-faint)" fontSize={11} minTickGap={40} />
                <YAxis domain={[yMin, yMax]} ticks={yTicks} tickFormatter={fmtY} stroke="var(--text-faint)" fontSize={11} width={84} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelFormatter={(t) => new Date(Number(t)).toLocaleString()}
                  formatter={(v) => [fmtUSD(Number(v)), 'Value']}
                />
                <Area type="monotone" dataKey="v" stroke={perfUp ? 'var(--pos)' : 'var(--neg)'} strokeWidth={2} fill="url(#perfFill)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="faint chart-note">
            {snaps.length} snapshot{snaps.length === 1 ? '' : 's'} · recorded after every trade and every 30s of market ticks
          </p>
        </section>

        <section className="panel">
          <h2 className="panel-title">Allocation</h2>
          <div className="alloc">
            <div className="pie-box" data-testid="alloc-chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={alloc.filter((a) => a.value > 0)} dataKey="value" nameKey="key" innerRadius="58%" outerRadius="92%" stroke="var(--bg-panel)" strokeWidth={2} isAnimationActive={false}>
                    {alloc.filter((a) => a.value > 0).map((a) => (
                      <Cell key={a.key} fill={a.key === 'CASH' ? 'var(--c-cash)' : COLORS[alloc.indexOf(a) % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: 'var(--text)' }} formatter={(v, n) => [fmtUSD(Number(v)), String(n)]} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <table className="table alloc-table">
              <tbody>
                {alloc.map((a, i) => (
                  <tr key={a.key}>
                    <td>
                      <span className="swatch" style={{ background: a.key === 'CASH' ? 'var(--c-cash)' : COLORS[i % COLORS.length] }} />
                      {a.key === 'CASH' ? 'Cash' : <a href={stockHref(a.key)} title={STOCK_MAP[a.key]?.name}>{a.key}</a>}
                    </td>
                    <td className="r num">{fmtUSD(a.value)}</td>
                    <td className="r num dim">{a.pct.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
