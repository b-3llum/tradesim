// Single app store. Subagents: import from here, do NOT redefine state.
// Pattern: module-level state + subscribe; React reads via useAppState().
// Selectors are plain functions of AppState — call them in render, not inside useSyncExternalStore.
import { useSyncExternalStore } from 'react';
import type {
  AppState,
  Holding,
  ParseResult,
  PersistedState,
  PortfolioSnapshot,
  Quote,
  TradeResult,
  Transaction,
} from './types';

export const STARTING_CASH = 100_000;
export const SHARE_TOLERANCE = 1e-6;
export const MAX_SHARE_DECIMALS = 4;
export const SNAPSHOT_INTERVAL_MS = 30_000;
export const STORAGE_KEY = 'tradesim:v1';

// ---------------------------------------------------------------------------
// State + persistence
// ---------------------------------------------------------------------------

export function initialPersisted(): PersistedState {
  return { version: 1, cash: STARTING_CASH, holdings: {}, transactions: [], watchlist: [], snapshots: [], realizedPL: 0 };
}

function load(): PersistedState {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (!raw) return initialPersisted();
    const p = JSON.parse(raw) as PersistedState;
    if (p.version !== 1 || typeof p.cash !== 'number') return initialPersisted();
    return { ...initialPersisted(), ...p };
  } catch {
    return initialPersisted();
  }
}

function persist(s: AppState) {
  if (typeof localStorage === 'undefined') return;
  const { quotes: _q, ...p } = s;
  void _q;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* quota — ignore */
  }
}

let state: AppState = { ...load(), quotes: {} };
const listeners = new Set<() => void>();
let lastSnapshotAt = 0;

export function getState(): AppState {
  return state;
}

function setState(next: AppState, save = true) {
  state = next;
  if (save) persist(state);
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** React hook: returns the whole (immutable) state. Derive values with selectors below. */
export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

/** Test helper: replace state wholesale (no persistence side-effects beyond normal). */
export function __setStateForTests(s: AppState) {
  state = s;
  lastSnapshotAt = 0;
}

// ---------------------------------------------------------------------------
// Pure trading engine (unit-tested). Price is passed in explicitly.
// ---------------------------------------------------------------------------

let idCounter = 0;
const newId = () => `${Date.now().toString(36)}-${(idCounter++).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** Validate a user-typed share quantity. */
export function parseShares(input: string): ParseResult {
  const s = input.trim();
  if (s === '') return { ok: false, error: 'Enter a number of shares.' };
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return { ok: false, error: 'Shares must be a number.' };
  const v = Number(s);
  if (!Number.isFinite(v)) return { ok: false, error: 'Shares must be a number.' };
  if (v < 0) return { ok: false, error: 'Shares cannot be negative.' };
  if (v === 0) return { ok: false, error: 'Shares must be greater than zero.' };
  const dec = s.includes('.') ? s.split('.')[1].length : 0;
  if (dec > MAX_SHARE_DECIMALS) return { ok: false, error: `Up to ${MAX_SHARE_DECIMALS} decimal places allowed.` };
  return { ok: true, value: v };
}

export function applyBuy(
  s: PersistedState,
  ticker: string,
  shares: number,
  price: number,
  now = Date.now(),
): { ok: true; state: PersistedState; tx: Transaction } | { ok: false; error: string } {
  if (!Number.isFinite(shares) || shares <= 0) return { ok: false, error: 'Shares must be greater than zero.' };
  if (!Number.isFinite(price) || price <= 0) return { ok: false, error: 'No price available for ' + ticker + '.' };
  const cost = shares * price;
  if (cost > s.cash + 1e-9) return { ok: false, error: `Insufficient cash: need ${cost.toFixed(2)}, have ${s.cash.toFixed(2)}.` };
  const prev = s.holdings[ticker];
  const newShares = (prev?.shares ?? 0) + shares;
  const avgCost = prev ? (prev.shares * prev.avgCost + shares * price) / newShares : price;
  const holding: Holding = { ticker, shares: newShares, avgCost };
  const tx: Transaction = { id: newId(), ticker, type: 'BUY', shares, price, total: cost, timestamp: now };
  return {
    ok: true,
    tx,
    state: {
      ...s,
      cash: Math.max(0, s.cash - cost),
      holdings: { ...s.holdings, [ticker]: holding },
      transactions: [...s.transactions, tx],
    },
  };
}

export function applySell(
  s: PersistedState,
  ticker: string,
  shares: number,
  price: number,
  now = Date.now(),
): { ok: true; state: PersistedState; tx: Transaction } | { ok: false; error: string } {
  if (!Number.isFinite(shares) || shares <= 0) return { ok: false, error: 'Shares must be greater than zero.' };
  if (!Number.isFinite(price) || price <= 0) return { ok: false, error: 'No price available for ' + ticker + '.' };
  const prev = s.holdings[ticker];
  const owned = prev?.shares ?? 0;
  if (!prev || owned <= 0 || shares > owned + SHARE_TOLERANCE) return { ok: false, error: `You only own ${owned} ${ticker} shares.` };
  // "sell all" within tolerance (either side) sells exactly what is owned
  const qty = Math.abs(owned - shares) <= SHARE_TOLERANCE ? owned : shares;
  const remaining = owned - qty;
  const realized = (price - prev.avgCost) * qty;
  const total = qty * price;
  const holdings = { ...s.holdings };
  if (remaining <= SHARE_TOLERANCE) delete holdings[ticker];
  else holdings[ticker] = { ...prev, shares: remaining }; // avgCost unchanged on sell
  const tx: Transaction = { id: newId(), ticker, type: 'SELL', shares: qty, price, total, timestamp: now, realizedPL: realized };
  return {
    ok: true,
    tx,
    state: { ...s, cash: s.cash + total, holdings, transactions: [...s.transactions, tx], realizedPL: s.realizedPL + realized },
  };
}

// ---------------------------------------------------------------------------
// Selectors
// ---------------------------------------------------------------------------

export const selectCash = (s: AppState) => s.cash;
export const priceOf = (s: AppState, ticker: string) => s.quotes[ticker]?.price ?? s.holdings[ticker]?.avgCost ?? 0;
export const selectHoldingsValue = (s: AppState) =>
  Object.values(s.holdings).reduce((sum, h) => sum + h.shares * priceOf(s, h.ticker), 0);
export const selectTotalValue = (s: AppState) => s.cash + selectHoldingsValue(s);
export const selectCostBasis = (s: AppState) => Object.values(s.holdings).reduce((sum, h) => sum + h.shares * h.avgCost, 0);
export const selectUnrealizedPL = (s: AppState) => selectHoldingsValue(s) - selectCostBasis(s);
/** Total P/L vs starting cash (realized + unrealized). */
export const selectTotalPL = (s: AppState) => selectTotalValue(s) - STARTING_CASH;
export const selectTotalPLPct = (s: AppState) => (selectTotalPL(s) / STARTING_CASH) * 100;
/** Today's change on current holdings vs previous close. */
export const selectTodayChange = (s: AppState) =>
  Object.values(s.holdings).reduce((sum, h) => {
    const q = s.quotes[h.ticker];
    return q ? sum + h.shares * (q.price - q.prevClose) : sum;
  }, 0);
export const selectTodayChangePct = (s: AppState) => {
  const prevVal = selectTotalValue(s) - selectTodayChange(s);
  return prevVal > 0 ? (selectTodayChange(s) / prevVal) * 100 : 0;
};

export interface AllocationSlice {
  key: string; // ticker or 'CASH'
  value: number;
  pct: number; // of total portfolio value, 0..100
}
export const selectAllocation = (s: AppState): AllocationSlice[] => {
  const total = selectTotalValue(s);
  const slices: AllocationSlice[] = Object.values(s.holdings).map((h) => {
    const value = h.shares * priceOf(s, h.ticker);
    return { key: h.ticker, value, pct: total > 0 ? (value / total) * 100 : 0 };
  });
  slices.sort((a, b) => b.value - a.value);
  slices.push({ key: 'CASH', value: s.cash, pct: total > 0 ? (s.cash / total) * 100 : 0 });
  return slices;
};

export const selectDailyChange = (q: Quote | undefined) =>
  q ? { abs: q.price - q.prevClose, pct: q.prevClose ? ((q.price - q.prevClose) / q.prevClose) * 100 : 0 } : { abs: 0, pct: 0 };

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function persistedOf(s: AppState): PersistedState {
  const { quotes: _q, ...p } = s;
  void _q;
  return p;
}

function makeSnapshot(s: AppState, t = Date.now()): PortfolioSnapshot {
  const holdingsValue = selectHoldingsValue(s);
  return { t, totalValue: s.cash + holdingsValue, cash: s.cash, holdingsValue };
}

const MAX_SNAPSHOTS = 5000;
function withSnapshot(s: AppState): AppState {
  const snaps = [...s.snapshots, makeSnapshot(s)];
  lastSnapshotAt = Date.now();
  return { ...s, snapshots: snaps.length > MAX_SNAPSHOTS ? snaps.slice(-MAX_SNAPSHOTS) : snaps };
}

export function buy(ticker: string, shares: number): TradeResult {
  const r = applyBuy(persistedOf(state), ticker, shares, priceOf(state, ticker));
  if (!r.ok) return r;
  setState(withSnapshot({ ...r.state, quotes: state.quotes }));
  return { ok: true, tx: r.tx };
}

export function sell(ticker: string, shares: number): TradeResult {
  const r = applySell(persistedOf(state), ticker, shares, priceOf(state, ticker));
  if (!r.ok) return r;
  setState(withSnapshot({ ...r.state, quotes: state.quotes }));
  return { ok: true, tx: r.tx };
}

export function reset() {
  lastSnapshotAt = 0;
  setState({ ...initialPersisted(), quotes: state.quotes });
}

export function toggleWatchlist(ticker: string) {
  const has = state.watchlist.includes(ticker);
  setState({ ...state, watchlist: has ? state.watchlist.filter((t) => t !== ticker) : [...state.watchlist, ticker] });
}

/**
 * Called by the price simulator on every tick (and once at startup).
 * Takes a snapshot every SNAPSHOT_INTERVAL_MS of ticks.
 */
export function setQuotes(quotes: Record<string, Quote>) {
  let next: AppState = { ...state, quotes };
  const now = Date.now();
  if (lastSnapshotAt === 0) {
    lastSnapshotAt = now; // first tick after load: start the 30s clock, seed one point if empty
    if (next.snapshots.length === 0) next = withSnapshot(next);
    setState(next, next.snapshots !== state.snapshots);
    return;
  }
  if (now - lastSnapshotAt >= SNAPSHOT_INTERVAL_MS) {
    next = withSnapshot(next);
    setState(next, true);
  } else {
    setState(next, false);
  }
}

/** Restore a previously captured persisted state (used by "Undo reset"). */
export function restore(p: PersistedState) {
  lastSnapshotAt = 0;
  setState({ ...p, quotes: state.quotes });
}

/** Capture the persisted part of the current state (for undo). */
export function capturePersisted(): PersistedState {
  return persistedOf(state);
}
