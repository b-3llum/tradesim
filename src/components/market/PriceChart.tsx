import { useId, useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { PricePoint } from '../../types';
import type { Timeframe } from '../../market/sim';
import { fmtUSD } from '../../lib/format';

// Theme-aware: resolved by CSS custom properties (see tokens.css).
const POS = 'var(--pos)';
const NEG = 'var(--neg)';
const AXIS = 'var(--chart-axis)';
const GRID = 'var(--chart-grid)';

interface Row {
  i: number;
  t: number;
  price: number;
}

const fmt = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleString('en-US', o);

function tickLabel(t: number, tf: Timeframe): string {
  switch (tf) {
    case '1D':
      return fmt(t, { hour: 'numeric', minute: '2-digit' });
    case '1W':
      return fmt(t, { weekday: 'short', month: 'numeric', day: 'numeric' });
    case '1M':
    case '3M':
      return fmt(t, { month: 'short', day: 'numeric' });
    case '1Y':
      return fmt(t, { month: 'short', year: '2-digit' });
  }
}

function tipLabel(t: number, tf: Timeframe, isLast: boolean): string {
  if (tf === '1D' || tf === '1W' || isLast)
    return fmt(t, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', ...(isLast ? { second: '2-digit' } : {}) });
  return fmt(t, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) + ' · close';
}

/** Tick positions (indices). 1W: first point of each session; otherwise ~6 evenly spaced. */
function tickIndices(rows: Row[], tf: Timeframe): number[] {
  if (rows.length < 2) return rows.map((r) => r.i);
  if (tf === '1W') {
    const out: number[] = [];
    let prevDay = '';
    for (const r of rows) {
      const d = new Date(r.t).toDateString();
      if (d !== prevDay) {
        // skip the lone "previous close" anchor point at index 0 so labels don't collide
        if (r.i !== 0) out.push(r.i);
        prevDay = d;
      }
    }
    return out;
  }
  const n = 6;
  const last = rows.length - 1;
  const out = new Set<number>();
  for (let k = 0; k < n; k++) out.add(Math.round((k / (n - 1)) * last * 0.94));
  return [...out];
}

export default function PriceChart({ points, timeframe, baseline }: { points: PricePoint[]; timeframe: Timeframe; baseline?: number }) {
  const gid = 'pc-grad-' + useId().replace(/:/g, '');
  const rows: Row[] = useMemo(() => points.map((p, i) => ({ i, t: p.t, price: p.price })), [points]);
  const first = rows[0]?.price ?? 0;
  const last = rows[rows.length - 1]?.price ?? 0;
  const color = last - first >= 0 ? POS : NEG;

  let min = Infinity;
  let max = -Infinity;
  for (const r of rows) {
    if (r.price < min) min = r.price;
    if (r.price > max) max = r.price;
  }
  if (baseline !== undefined) {
    min = Math.min(min, baseline);
    max = Math.max(max, baseline);
  }
  const pad = Math.max((max - min) * 0.08, max * 0.002);
  const domain: [number, number] = rows.length ? [min - pad, max + pad] : [0, 1];
  const ticks = tickIndices(rows, timeframe);
  const decimals = max - min < 2 ? 2 : 0;

  return (
    <div className="chart-box" data-testid="price-chart" data-timeframe={timeframe} data-points={rows.length}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID} strokeDasharray="2 4" vertical={false} />
          <XAxis
            dataKey="i"
            type="number"
            domain={[0, Math.max(1, rows.length - 1)]}
            ticks={ticks}
            tickFormatter={(i: number) => (rows[i] ? tickLabel(rows[i].t, timeframe) : '')}
            stroke={AXIS}
            tick={{ fontSize: 11, fill: AXIS }}
            tickLine={false}
            axisLine={{ stroke: GRID }}
            minTickGap={24}
          />
          <YAxis
            orientation="right"
            domain={domain}
            tickFormatter={(v: number) => '$' + v.toFixed(decimals)}
            stroke={AXIS}
            tick={{ fontSize: 11, fill: AXIS, fontFamily: 'var(--font-sans)' }}
            tickLine={false}
            axisLine={false}
            width={64}
            tickCount={6}
            allowDecimals
          />
          {baseline !== undefined && (
            <ReferenceLine y={baseline} stroke={AXIS} strokeDasharray="3 3" ifOverflow="extendDomain" />
          )}
          <Tooltip
            cursor={{ stroke: AXIS, strokeDasharray: '3 3' }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const row = active && payload && payload.length ? (payload[0].payload as Row) : null;
              if (!row) return null;
              const ch = row.price - first;
              return (
                <div className="chart-tip">
                  <div className="p num">{fmtUSD(row.price)}</div>
                  <div className={'num chart-tip-ch ' + (ch >= 0 ? 'pos' : 'neg')}>
                    {(ch >= 0 ? '+' : '−') + fmtUSD(Math.abs(ch))} ({first ? Math.abs((ch / first) * 100).toFixed(2) : '0.00'}%)
                  </div>
                  <div className="t">{tipLabel(row.t, timeframe, row.i === rows.length - 1)}</div>
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="price"
            stroke={color}
            strokeWidth={1.75}
            fill={`url(#${gid})`}
            isAnimationActive={false}
            dot={false}
            activeDot={{ r: 3.5, stroke: color, fill: 'var(--bg-panel)', strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
