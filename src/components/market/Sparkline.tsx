import type { PricePoint } from '../../types';

/** Tiny dependency-free SVG sparkline for table rows. */
export default function Sparkline({ points, up, width = 84, height = 24 }: { points: PricePoint[]; up: boolean; width?: number; height?: number }) {
  if (points.length < 2) return null;
  let min = Infinity;
  let max = -Infinity;
  for (const p of points) {
    if (p.price < min) min = p.price;
    if (p.price > max) max = p.price;
  }
  const range = max - min || 1;
  const n = points.length - 1;
  const d = points
    .map((p, i) => `${i ? 'L' : 'M'}${((i / n) * width).toFixed(1)},${(height - 2 - ((p.price - min) / range) * (height - 4)).toFixed(1)}`)
    .join('');
  return (
    <svg className="mk-spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <path d={d} fill="none" stroke={up ? 'var(--pos)' : 'var(--neg)'} strokeWidth={1.25} strokeLinejoin="round" />
    </svg>
  );
}
