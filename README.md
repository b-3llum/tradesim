# TradeSim

A stock portfolio simulator: start with $100,000 in cash and buy or sell AAPL, NVDA, TSLA, MSFT, AMZN, GOOGL and META against simulated prices.

**All market data is simulated.** Prices come from a random walk seeded for each ticker, so charts look the same on every reload. Live prices move every 3 seconds. There is no backend and no API key.

## Features

- **Dashboard:** total value, cash, total profit/loss and today's change, plus an allocation chart and a portfolio performance chart. The performance chart is built from snapshots saved after every trade and every 30 seconds.
- **Markets:** search by ticker or company name. Each stock page has a chart with 1D, 1W, 1M, 3M and 1Y views and a trade panel that shows the estimated total before you confirm.
- **Holdings:** shares, average cost, market value, unrealized P/L, allocation and realized P/L.
- **History:** every trade, newest or oldest first.
- **Watchlist:** live prices for the stocks you star.
- **Reset:** confirm first, then undo within a few seconds if you change your mind.
- **Light and dark theme:** follows your system setting, and your choice is saved.

Everything is saved in the browser's `localStorage`.

## Trading rules

- You can buy fractional shares, up to 4 decimal places.
- Buys that cost more than your cash are rejected, and so are sells of more shares than you own. The sell check allows a 1e-6 margin so "sell all" works.
- Buying again updates average cost as a weighted average. Selling leaves average cost unchanged, and realized P/L is tracked separately.
- Numbers are stored unrounded and rounded to cents only when shown.

## Stack

Vite, React and TypeScript, with Recharts for charts and plain CSS design tokens (`src/tokens.css`). All state lives in one store module (`src/store.ts`).

## Scripts

```bash
npm install
npm run dev        # start the dev server
npm run build      # type-check and build for production
npm test           # unit tests for the trading engine (vitest)

# end-to-end check (Playwright); serve the build on port 5199 first
npx playwright install chromium
npx vite preview --port 5199 &
npm run e2e
```
