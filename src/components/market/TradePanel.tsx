import { useEffect, useState, type FormEvent } from 'react';
import { useAppState, buy, sell, parseShares, priceOf, SHARE_TOLERANCE } from '../../store';
import { fmtUSD, fmtShares } from '../../lib/format';

type Side = 'buy' | 'sell';

interface Success {
  side: Side;
  shares: number;
  price: number;
  total: number;
}

/** Trim a share count to at most 4 decimals without float noise, as a string for the input. */
const sharesStr = (n: number) => String(Number(n.toFixed(4)));

export default function TradePanel({ ticker }: { ticker: string }) {
  const s = useAppState();
  const [side, setSide] = useState<Side>('buy');
  const [input, setInput] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [success, setSuccess] = useState<Success | null>(null);

  const price = priceOf(s, ticker);
  const owned = s.holdings[ticker]?.shares ?? 0;
  const cash = s.cash;

  useEffect(() => {
    if (!success) return;
    const id = setTimeout(() => setSuccess(null), 6000);
    return () => clearTimeout(id);
  }, [success]);

  // Live pre-validation (only once the user has typed something).
  const parsed = input.trim() === '' ? null : parseShares(input);
  const qty = parsed && parsed.ok ? parsed.value : 0;
  const estimate = qty * price;
  let liveError: string | null = null;
  if (parsed && !parsed.ok) liveError = parsed.error;
  else if (parsed && side === 'buy' && estimate > cash + 1e-9)
    liveError = `Insufficient cash — this order needs ${fmtUSD(estimate)}, you have ${fmtUSD(cash)}.`;
  else if (parsed && side === 'sell' && qty > owned + SHARE_TOLERANCE)
    liveError = owned > 0 ? `You only own ${fmtShares(owned)} ${ticker} shares.` : `You don't own any ${ticker} shares.`;

  const resetMessages = () => {
    setSubmitError(null);
    setSuccess(null);
  };

  const changeSide = (next: Side) => {
    setSide(next);
    resetMessages();
  };

  const setMax = () => {
    resetMessages();
    if (side === 'sell') setInput(owned > 0 ? sharesStr(owned) : '0');
    else setInput(price > 0 ? sharesStr(Math.floor((cash / price) * 1e4) / 1e4) : '0');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSuccess(null);
    const p = parseShares(input);
    if (!p.ok) return setSubmitError(p.error);
    if (liveError) return setSubmitError(liveError);
    const r = side === 'buy' ? buy(ticker, p.value) : sell(ticker, p.value);
    if (!r.ok) return setSubmitError(r.error);
    setSubmitError(null);
    setInput('');
    setSuccess({ side, shares: r.tx.shares, price: r.tx.price, total: r.tx.total });
  };

  const invalid = Boolean(liveError || submitError);

  return (
    <form className="panel tp" onSubmit={submit} noValidate data-testid="trade-panel">
      <h2 className="panel-title tp-title">Trade {ticker}</h2>
      <div className="seg" role="tablist" aria-label="Order side">
        <button
          type="button"
          role="tab"
          aria-selected={side === 'buy'}
          className={'buy' + (side === 'buy' ? ' active' : '')}
          onClick={() => changeSide('buy')}
          data-testid="side-buy"
        >
          Buy
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={side === 'sell'}
          className={'sell' + (side === 'sell' ? ' active' : '')}
          onClick={() => changeSide('sell')}
          data-testid="side-sell"
        >
          Sell
        </button>
      </div>

      <div className="tp-row">
        <span className="k">Market price</span>
        <span className="num">{fmtUSD(price)}</span>
      </div>
      <div className="tp-row">
        <span className="k">You own</span>
        <span className="num" data-testid="owned-shares">
          {fmtShares(owned)} {owned === 1 ? 'share' : 'shares'}
        </span>
      </div>
      <div className="tp-row">
        <span className="k">Cash available</span>
        <span className="num" data-testid="cash-available">{fmtUSD(cash)}</span>
      </div>

      <div>
        <label className="tp-label" htmlFor="shares-input">Shares</label>
        <div className="tp-input">
          <input
            id="shares-input"
            className={'input' + (invalid ? ' invalid' : '')}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              resetMessages();
            }}
            aria-invalid={invalid}
            aria-describedby="shares-help"
            data-testid="shares-input"
          />
          <button
            type="button"
            className="btn"
            onClick={setMax}
            disabled={side === 'sell' ? owned <= 0 : cash <= 0 || price <= 0}
            title={side === 'sell' ? 'Sell all shares you own' : 'Largest order your cash covers'}
            data-testid="max-shares"
          >
            Max
          </button>
        </div>
        <div id="shares-help" aria-live="polite">
          {liveError && !submitError && (
            <div className="field-error" data-testid="shares-error">
              {liveError}
            </div>
          )}
        </div>
      </div>

      <div className="tp-total">
        <span className="dim tp-total-k">Estimated total</span>
        <span className="num v" data-testid="est-total">{fmtUSD(estimate)}</span>
      </div>

      <button
        type="submit"
        className={'btn tp-confirm ' + (side === 'buy' ? 'btn-buy' : 'btn-sell')}
        data-testid="confirm-trade"
      >
        Confirm {side === 'buy' ? 'Buy' : 'Sell'}
        {qty > 0 ? ` · ${fmtShares(qty)} ${ticker}` : ''}
      </button>

      <div aria-live="polite">
        {submitError && (
          <div className="tp-msg err" role="alert" data-testid="trade-error">
            {submitError}
          </div>
        )}
        {success && (
          <div className="tp-msg ok" data-testid="trade-success" role="status">
            {success.side === 'buy' ? 'Bought' : 'Sold'} {fmtShares(success.shares)} {ticker} @ {fmtUSD(success.price)} · Total{' '}
            {fmtUSD(success.total)}
          </div>
        )}
      </div>
    </form>
  );
}
