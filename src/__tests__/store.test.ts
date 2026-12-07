import { beforeEach, describe, expect, it } from 'vitest';
import {
  STARTING_CASH, applyBuy, applySell, buy, sell, reset, toggleWatchlist, setQuotes,
  getState, initialPersisted, parseShares, __setStateForTests, STORAGE_KEY,
} from '../store';
import type { Quote } from '../types';

const q = (ticker: string, price: number): Quote => ({ ticker, price, prevClose: price, updatedAt: 0, direction: 'flat' });

function fresh(prices: Record<string, number> = { AAA: 100 }) {
  __setStateForTests({ ...initialPersisted(), quotes: {} });
  setQuotes(Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, q(k, v)])));
}
const price = (t: string, p: number) => setQuotes({ ...getState().quotes, [t]: q(t, p) });

describe('parseShares', () => {
  it('accepts valid values', () => {
    expect(parseShares('5')).toEqual({ ok: true, value: 5 });
    expect(parseShares(' 0.1234 ')).toEqual({ ok: true, value: 0.1234 });
    expect(parseShares('.5')).toEqual({ ok: true, value: 0.5 });
    expect(parseShares('3.')).toEqual({ ok: true, value: 3 });
  });
  it.each(['', '   ', '0', '0.0', '-1', '-0.5', 'abc', '1e3', '1,5', '1.2.3', 'Infinity', 'NaN', '0x10', '1 2', '-', '.'])(
    'rejects %j', (v) => {
      const r = parseShares(v);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(0);
    });
  it('rejects more than 4 decimals', () => {
    const r = parseShares('1.00001');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/decimal/i);
    expect(parseShares('1.0000').ok).toBe(true);
  });
});

describe('applyBuy / applySell (pure)', () => {
  it('weighted average across two buys', () => {
    let s = initialPersisted();
    const a = applyBuy(s, 'AAA', 10, 100); if (!a.ok) throw 0; s = a.state;
    const b = applyBuy(s, 'AAA', 30, 200); if (!b.ok) throw 0; s = b.state;
    expect(s.holdings.AAA.shares).toBe(40);
    expect(s.holdings.AAA.avgCost).toBeCloseTo(175, 10);
    expect(s.cash).toBe(STARTING_CASH - 1000 - 6000);
  });
  it('sell keeps avgCost and tracks realized P/L', () => {
    let s = initialPersisted();
    const a = applyBuy(s, 'AAA', 10, 100); if (!a.ok) throw 0;
    const b = applyBuy(a.state, 'AAA', 10, 200); if (!b.ok) throw 0; // avg 150
    const c = applySell(b.state, 'AAA', 5, 180); if (!c.ok) throw 0;
    expect(c.state.holdings.AAA.avgCost).toBe(150);
    expect(c.state.holdings.AAA.shares).toBe(15);
    expect(c.tx.realizedPL).toBeCloseTo(150, 10);
    expect(c.state.realizedPL).toBeCloseTo(150, 10);
    expect(c.state.cash).toBeCloseTo(STARTING_CASH - 3000 + 900, 10);
    const d = applySell(c.state, 'AAA', 5, 120); if (!d.ok) throw 0;
    expect(d.tx.realizedPL).toBeCloseTo(-150, 10);
    expect(d.state.realizedPL).toBeCloseTo(0, 10);
    expect(d.state.holdings.AAA.avgCost).toBe(150);
  });
  it('sell-all with float dust removes holding', () => {
    let s = initialPersisted();
    const a = applyBuy(s, 'AAA', 0.1, 10); if (!a.ok) throw 0;
    const b = applyBuy(a.state, 'AAA', 0.2, 10); if (!b.ok) throw 0;
    const c = applySell(b.state, 'AAA', 0.3, 10); if (!c.ok) throw 0;
    expect(c.state.holdings.AAA).toBeUndefined();
    expect(c.tx.shares).toBe(b.state.holdings.AAA.shares);
  });
  it('selling within tolerance below owned sells exactly owned', () => {
    const a = applyBuy(initialPersisted(), 'AAA', 1, 10); if (!a.ok) throw 0;
    const c = applySell(a.state, 'AAA', 1 - 5e-7, 10); if (!c.ok) throw 0;
    expect(c.tx.shares).toBe(1);
    expect(c.state.holdings.AAA).toBeUndefined();
  });
  it('selling slightly above owned within tolerance sells owned', () => {
    const a = applyBuy(initialPersisted(), 'AAA', 1, 10); if (!a.ok) throw 0;
    const c = applySell(a.state, 'AAA', 1 + 5e-7, 10); if (!c.ok) throw 0;
    expect(c.tx.shares).toBe(1);
    expect(c.state.holdings.AAA).toBeUndefined();
  });
  it('rejects oversell, selling unowned, without mutation', () => {
    const a = applyBuy(initialPersisted(), 'AAA', 1, 10); if (!a.ok) throw 0;
    const snap = JSON.stringify(a.state);
    expect(applySell(a.state, 'AAA', 1.001, 10).ok).toBe(false);
    expect(applySell(a.state, 'BBB', 1, 10).ok).toBe(false);
    expect(applySell(a.state, 'BBB', 1e-7, 10).ok).toBe(false);
    expect(JSON.stringify(a.state)).toBe(snap);
  });
  it('rejects overspend, allows exactly all cash', () => {
    const s = initialPersisted();
    const snap = JSON.stringify(s);
    expect(applyBuy(s, 'AAA', 1001, 100).ok).toBe(false);
    expect(JSON.stringify(s)).toBe(snap);
    const r = applyBuy(s, 'AAA', 1000, 100); if (!r.ok) throw 0;
    expect(r.state.cash).toBe(0);
    const f = applyBuy(s, 'AAA', 100000 / 3, 3); // float edge
    expect(f.ok).toBe(true);
  });
  it('rejects invalid shares/price', () => {
    const s = initialPersisted();
    for (const n of [0, -1, NaN, Infinity]) expect(applyBuy(s, 'AAA', n, 10).ok).toBe(false);
    expect(applyBuy(s, 'AAA', 1, 0).ok).toBe(false);
    expect(applyBuy(s, 'AAA', 1, NaN).ok).toBe(false);
  });
  it('stores raw numbers', () => {
    const r = applyBuy(initialPersisted(), 'AAA', 0.3333, 33.333333); if (!r.ok) throw 0;
    expect(r.state.cash).toBe(STARTING_CASH - 0.3333 * 33.333333);
    expect(r.tx.total).toBe(0.3333 * 33.333333);
  });
});

describe('store actions', () => {
  beforeEach(() => fresh());

  it('buy appends transaction and snapshot', () => {
    const r = buy('AAA', 10);
    expect(r.ok).toBe(true);
    const s = getState();
    expect(s.cash).toBe(STARTING_CASH - 1000);
    expect(s.transactions).toHaveLength(1);
    const last = s.snapshots[s.snapshots.length - 1];
    expect(last.cash).toBe(s.cash);
    expect(last.holdingsValue).toBe(1000);
    expect(last.totalValue).toBe(STARTING_CASH);
  });
  it('snapshot appended after every successful trade, not failed ones', () => {
    buy('AAA', 1);
    const n = getState().snapshots.length;
    sell('AAA', 1);
    expect(getState().snapshots.length).toBe(n + 1);
    expect(sell('AAA', 1).ok).toBe(false);
    expect(buy('AAA', 1e9).ok).toBe(false);
    expect(getState().snapshots.length).toBe(n + 1);
  });
  it('rejected trades do not mutate state', () => {
    buy('AAA', 5);
    const before = getState();
    expect(sell('AAA', 6).ok).toBe(false);
    expect(buy('AAA', 1e6).ok).toBe(false);
    expect(buy('ZZZ', 1).ok).toBe(false); // no quote
    expect(getState()).toBe(before);
  });
  it('buy/sell via store with price moves and realized P/L', () => {
    buy('AAA', 10);
    price('AAA', 150);
    const r = sell('AAA', 4);
    if (!r.ok) throw 0;
    expect(r.tx.realizedPL).toBe(200);
    expect(getState().realizedPL).toBe(200);
    expect(getState().holdings.AAA.avgCost).toBe(100);
    expect(getState().holdings.AAA.shares).toBe(6);
  });
  it('sell all removes holding', () => {
    buy('AAA', 0.1); buy('AAA', 0.2);
    expect(sell('AAA', 0.3).ok).toBe(true);
    expect(getState().holdings.AAA).toBeUndefined();
  });
  it('buy exactly all cash', () => {
    expect(buy('AAA', 1000).ok).toBe(true);
    expect(getState().cash).toBe(0);
    expect(buy('AAA', 0.0001).ok).toBe(false);
  });
  it('toggleWatchlist adds and removes', () => {
    toggleWatchlist('AAA');
    expect(getState().watchlist).toEqual(['AAA']);
    toggleWatchlist('AAA');
    expect(getState().watchlist).toEqual([]);
  });
  it('reset restores initial state including watchlist', () => {
    buy('AAA', 10); price('AAA', 120); sell('AAA', 5); toggleWatchlist('AAA');
    reset();
    const s = getState();
    expect(s.cash).toBe(STARTING_CASH);
    expect(s.holdings).toEqual({});
    expect(s.transactions).toEqual([]);
    expect(s.snapshots).toEqual([]);
    expect(s.realizedPL).toBe(0);
    expect(s.watchlist).toEqual([]);
  });
  it('persists to localStorage when available', () => {
    const store: Record<string, string> = {};
    (globalThis as any).localStorage = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => { store[k] = v; },
    };
    try {
      buy('AAA', 2);
      const saved = JSON.parse(store[STORAGE_KEY]);
      expect(saved.cash).toBe(STARTING_CASH - 200);
      expect(saved.quotes).toBeUndefined();
    } finally {
      delete (globalThis as any).localStorage;
    }
  });
});
