import type { Quote } from '../../types';
import { fmtUSD } from '../../lib/format';

/**
 * Live price that flashes green/red on each tick. Keyed on price + updatedAt so the
 * element remounts and the CSS animation replays even for consecutive moves in one direction.
 */
export default function LivePrice({ quote, className = '', testId }: { quote: Quote; className?: string; testId?: string }) {
  const flash = quote.direction === 'up' ? ' flash-up' : quote.direction === 'down' ? ' flash-down' : '';
  return (
    <span key={quote.price + ':' + quote.updatedAt} className={'num ' + className + flash} data-testid={testId}>
      {fmtUSD(quote.price)}
    </span>
  );
}
