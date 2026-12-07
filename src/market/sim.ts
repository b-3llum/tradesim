// Simulated market data. Deterministic (seeded) history + non-deterministic live ticks.
//
//   startMarket(): () => void            — seeds quotes immediately, ticks every 3s, returns cleanup.
//   getSeries(ticker, timeframe)         — chart points for 1D / 1W / 1M / 3M / 1Y (all end at the live price).
//   getDailyHistory(ticker)              — ~1Y of daily closes (seeded, deterministic), ending at prev close.
//   getIntradayHistory(ticker)           — current session's 5-minute bars (seeded) + live ticks appended.
//
// Time grid uses the browser's local clock as "market time" (9:30–16:00, Mon–Fri; holidays ignored).
import { STOCKS, STOCK_MAP } from '../data/stocks';
import { setQuotes } from '../store';
import type { PricePoint, Quote } from '../types';

export type Timeframe = '1D' | '1W' | '1M' | '3M' | '1Y';
export const TIMEFRAMES: Timeframe[] = ['1D', '1W', '1M', '3M', '1Y'];

export const TICK_MS = 3000;
const OPEN_MIN = 9 * 60 + 30;
const CLOSE_MIN = 16 * 60;
const BAR_MIN = 5;
const BARS_PER_SESSION = (CLOSE_MIN - OPEN_MIN) / BAR_MIN; // 78
const DAILY_BARS = 252;
const TRADING_DAYS = 252;
/** Fixed start of the deterministic daily walk. Values for a given date never change. */
const WALK_START = new Date(2019, 0, 2);
/** Mean reversion strength (per day) toward log(basePrice) — keeps prices near basePrice forever. */
const MEAN_REVERSION = 0.02;

// ---------------------------------------------------------------------------
// Seeded PRNG
// ---------------------------------------------------------------------------

function hashStr(s: string): number {
  let h = 2166136261 >>> 0; // FNV-1a
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand: () => number): number {
  const u = Math.max(rand(), 1e-12);
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// ---------------------------------------------------------------------------
// Calendar helpers (local time)
// ---------------------------------------------------------------------------

const isWeekday = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6;
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const atMinutes = (d: Date, min: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, min).getTime();
function prevWeekday(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  while (!isWeekday(x)) x.setDate(x.getDate() - 1);
  return x;
}

/**
 * The session the 1D chart shows: today if it's a weekday and the market has opened,
 * otherwise the most recent weekday (shown as a full session). Never empty.
 */
function currentSession(now = new Date()): { day: Date; bars: number } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (isWeekday(today) && minutes >= OPEN_MIN) {
    const bars = Math.min(BARS_PER_SESSION, Math.floor((minutes - OPEN_MIN) / BAR_MIN));
    return { day: today, bars };
  }
  return { day: prevWeekday(today), bars: BARS_PER_SESSION };
}

// ---------------------------------------------------------------------------
// Deterministic history
// ---------------------------------------------------------------------------

const dailyCache = new Map<string, PricePoint[]>(); // key: ticker|lastDayKey

/** Daily closes (16:00) for the last DAILY_BARS weekdays strictly before `sessionDay`. */
function dailyFor(ticker: string, sessionDay: Date): PricePoint[] {
  const lastDay = prevWeekday(sessionDay);
  const key = ticker + '|' + dayKey(lastDay);
  const hit = dailyCache.get(key);
  if (hit) return hit;
  const stock = STOCK_MAP[ticker];
  const rand = mulberry32(hashStr('daily:' + ticker));
  const sd = stock.volatility / Math.sqrt(TRADING_DAYS);
  const mu = Math.log(stock.basePrice);
  // Start a little off the base so tickers don't all begin flat at their base price.
  let x = mu + (rand() - 0.5) * 0.2;
  const out: PricePoint[] = [];
  const d = new Date(WALK_START);
  const endT = lastDay.getTime();
  while (d.getTime() <= endT) {
    if (isWeekday(d)) {
      x += MEAN_REVERSION * (mu - x) + sd * gaussian(rand);
      out.push({ t: atMinutes(d, CLOSE_MIN), price: Math.exp(x) });
    }
    d.setDate(d.getDate() + 1);
  }
  const series = out.slice(-DAILY_BARS);
  dailyCache.set(key, series);
  return series;
}

/** Seeded 5-minute walk for a session starting at `open`, `bars` steps after the 9:30 point. */
function intradayBars(ticker: string, day: Date, open: number, bars: number): PricePoint[] {
  const stock = STOCK_MAP[ticker];
  const rand = mulberry32(hashStr('intraday:' + ticker + ':' + dayKey(day)));
  const sd = stock.volatility / Math.sqrt(TRADING_DAYS * BARS_PER_SESSION);
  const out: PricePoint[] = [{ t: atMinutes(day, OPEN_MIN), price: open }];
  let x = Math.log(open);
  for (let i = 1; i <= bars; i++) {
    x += sd * gaussian(rand);
    out.push({ t: atMinutes(day, OPEN_MIN + i * BAR_MIN), price: Math.exp(x) });
  }
  return out;
}

/** Seeded 30-minute Brownian bridge between two known closes (used for past days in 1W). */
function bridgeDay(ticker: string, day: Date, from: number, to: number): PricePoint[] {
  const stock = STOCK_MAP[ticker];
  const rand = mulberry32(hashStr('bridge:' + ticker + ':' + dayKey(day)));
  const steps = (CLOSE_MIN - OPEN_MIN) / 30; // 13
  const sd = stock.volatility / Math.sqrt(TRADING_DAYS * steps);
  const walk = [0];
  for (let i = 1; i <= steps; i++) walk.push(walk[i - 1] + sd * gaussian(rand));
  const a = Math.log(from);
  const b = Math.log(to);
  const out: PricePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const x = a + (b - a) * f + (walk[i] - f * walk[steps]);
    out.push({ t: atMinutes(day, OPEN_MIN + i * 30), price: Math.exp(x) });
  }
  out[out.length - 1].price = to; // exact
  return out;
}

// ---------------------------------------------------------------------------
// Live in-memory state
// ---------------------------------------------------------------------------

interface Live {
  sessionKey: string;
  daily: PricePoint[];
  intraday: PricePoint[]; // 5-min bars + live ticks
}
const live = new Map<string, Live>();

function ensureLive(ticker: string): Live | undefined {
  if (!STOCK_MAP[ticker]) return undefined;
  const { day, bars } = currentSession();
  const sessionKey = dayKey(day);
  const cur = live.get(ticker);
  if (cur && cur.sessionKey === sessionKey) return cur;
  const daily = dailyFor(ticker, day);
  const prevClose = daily[daily.length - 1].price;
  const entry: Live = { sessionKey, daily, intraday: intradayBars(ticker, day, prevClose, bars) };
  live.set(ticker, entry);
  return entry;
}

const lastOf = (pts: PricePoint[]) => pts[pts.length - 1];

export function getDailyHistory(ticker: string): PricePoint[] {
  return ensureLive(ticker)?.daily.slice() ?? [];
}
export function getIntradayHistory(ticker: string): PricePoint[] {
  return ensureLive(ticker)?.intraday.slice() ?? [];
}
/** Current simulated price (last intraday point), or 0 for unknown tickers. */
export function getLivePrice(ticker: string): number {
  const l = ensureLive(ticker);
  return l ? lastOf(l.intraday).price : 0;
}

function sampleEvery(pts: PricePoint[], minutes: number): PricePoint[] {
  const ms = minutes * 60_000;
  const out: PricePoint[] = [];
  let lastBucket = -1;
  for (const p of pts) {
    const b = Math.floor(p.t / ms);
    if (b !== lastBucket) {
      out.push(p);
      lastBucket = b;
    }
  }
  return out;
}

/**
 * Chart data for a timeframe. Every series ends at the live price.
 *  1D  — today's 5-minute bars + live ticks
 *  1W  — close 5 sessions ago, the 4 previous sessions at 30-min resolution, today at 30-min + live
 *  1M/3M/1Y — the last 21/63/252 daily closes + the live price
 */
export function getSeries(ticker: string, timeframe: Timeframe): PricePoint[] {
  const l = ensureLive(ticker);
  if (!l) return [];
  const now = lastOf(l.intraday);
  switch (timeframe) {
    case '1D':
      return l.intraday.slice();
    case '1W': {
      const d = l.daily;
      const out: PricePoint[] = [d[d.length - 5]];
      for (let i = d.length - 4; i < d.length; i++) {
        const day = new Date(d[i].t);
        out.push(...bridgeDay(ticker, day, d[i - 1].price, d[i].price).slice(1));
      }
      const today = sampleEvery(l.intraday, 30).slice(1);
      out.push(...today);
      if (lastOf(out) !== now) out.push(now);
      return out;
    }
    default: {
      const n = timeframe === '1M' ? 21 : timeframe === '3M' ? 63 : DAILY_BARS;
      return [...l.daily.slice(-n), now];
    }
  }
}

// ---------------------------------------------------------------------------
// Ticking
// ---------------------------------------------------------------------------

function quoteFor(ticker: string, direction: Quote['direction'], now: number): Quote {
  const l = ensureLive(ticker)!;
  return { ticker, price: lastOf(l.intraday).price, prevClose: lastOf(l.daily).price, updatedAt: now, direction };
}

function publishAll(directions: Record<string, Quote['direction']> = {}) {
  const now = Date.now();
  const quotes: Record<string, Quote> = {};
  for (const s of STOCKS) quotes[s.ticker] = quoteFor(s.ticker, directions[s.ticker] ?? 'flat', now);
  setQuotes(quotes);
}

function tick() {
  const now = Date.now();
  const directions: Record<string, Quote['direction']> = {};
  for (const s of STOCKS) {
    const l = ensureLive(s.ticker)!;
    const prev = lastOf(l.intraday).price;
    // ~0.05–0.25% sd per tick depending on the stock's volatility.
    const sd = Math.min(0.0025, Math.max(0.0005, s.volatility * 0.003));
    // Tiny pull back toward the previous close so a long-open tab doesn't drift away.
    const pull = 0.002 * Math.log(lastOf(l.daily).price / prev);
    const next = prev * Math.exp(pull + sd * gaussian(Math.random));
    const price = Math.round(next * 10000) / 10000;
    directions[s.ticker] = price > prev ? 'up' : price < prev ? 'down' : 'flat';
    l.intraday.push({ t: Math.max(now, lastOf(l.intraday).t + 1), price });
    if (l.intraday.length > 5000) l.intraday.splice(1, l.intraday.length - 5000);
  }
  publishAll(directions);
}

let intervalId: ReturnType<typeof setInterval> | null = null;

export function startMarket(): () => void {
  if (intervalId !== null) clearInterval(intervalId);
  // Live ticks already accumulated in memory (e.g. StrictMode remount) are kept.
  publishAll();
  const id = setInterval(tick, TICK_MS);
  intervalId = id;
  return () => {
    clearInterval(id);
    if (intervalId === id) intervalId = null;
  };
}
