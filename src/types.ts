// Shared domain types. Subagents: import from here, do NOT redefine.

export interface Stock {
  ticker: string;
  name: string;
  sector: string;
  basePrice: number; // approximate real-world price used as the seed level
  volatility: number; // annualized volatility, e.g. 0.35
}

/** A single bar/point on a price chart. t = epoch ms. */
export interface PricePoint {
  t: number;
  price: number;
}

/** Live quote for one ticker (NOT persisted; regenerated from the seeded sim). */
export interface Quote {
  ticker: string;
  price: number;
  prevClose: number; // previous daily close; daily % change is measured against this
  updatedAt: number;
  direction: 'up' | 'down' | 'flat'; // direction of the last tick, for flash transitions
}

export interface Holding {
  ticker: string;
  shares: number; // raw, up to 4 decimals entered per trade
  avgCost: number; // weighted average cost per share (raw)
}

export type TradeType = 'BUY' | 'SELL';

export interface Transaction {
  id: string;
  ticker: string;
  type: TradeType;
  shares: number;
  price: number;
  total: number; // shares * price, raw
  timestamp: number;
  realizedPL?: number; // only on SELL: (price - avgCost) * shares
}

export interface PortfolioSnapshot {
  t: number;
  totalValue: number;
  cash: number;
  holdingsValue: number;
}

/** Persisted part of the state. */
export interface PersistedState {
  version: 1;
  cash: number;
  holdings: Record<string, Holding>;
  transactions: Transaction[]; // stored oldest -> newest
  watchlist: string[];
  snapshots: PortfolioSnapshot[];
  realizedPL: number;
}

export interface AppState extends PersistedState {
  quotes: Record<string, Quote>; // live, not persisted
}

export type TradeResult =
  | { ok: true; tx: Transaction }
  | { ok: false; error: string };

export type ParseResult = { ok: true; value: number } | { ok: false; error: string };
