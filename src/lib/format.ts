// Display helpers. Store raw numbers; round ONLY here.
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtUSD = (n: number) => usd.format(Math.abs(n) < 0.005 ? 0 : n);
export const fmtSignedUSD = (n: number) => (Math.abs(n) < 0.005 ? usd.format(0) : (n > 0 ? '+' : '−') + usd.format(Math.abs(n)));
export const fmtPct = (n: number) => (Math.abs(n) < 0.005 ? '0.00%' : (n > 0 ? '+' : '−') + Math.abs(n).toFixed(2) + '%');
export const fmtShares = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 4 });
export const fmtTime = (t: number) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** CSS class for gain/loss coloring: 'pos' | 'neg' | 'zero'. Threshold = half a cent / 0.005%. */
export const plClass = (n: number) => (n > 0.004999 ? 'pos' : n < -0.004999 ? 'neg' : 'zero');
