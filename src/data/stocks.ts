import type { Stock } from '../types';

export const STOCKS: Stock[] = [
  { ticker: 'AAPL', name: 'Apple Inc.', sector: 'Technology', basePrice: 228.5, volatility: 0.26 },
  { ticker: 'NVDA', name: 'NVIDIA Corporation', sector: 'Semiconductors', basePrice: 138.2, volatility: 0.5 },
  { ticker: 'TSLA', name: 'Tesla, Inc.', sector: 'Automotive', basePrice: 342.1, volatility: 0.6 },
  { ticker: 'MSFT', name: 'Microsoft Corporation', sector: 'Technology', basePrice: 431.8, volatility: 0.24 },
  { ticker: 'AMZN', name: 'Amazon.com, Inc.', sector: 'Consumer', basePrice: 207.4, volatility: 0.32 },
  { ticker: 'GOOGL', name: 'Alphabet Inc. Class A', sector: 'Communication', basePrice: 172.9, volatility: 0.3 },
  { ticker: 'META', name: 'Meta Platforms, Inc.', sector: 'Communication', basePrice: 589.3, volatility: 0.38 },
];

export const STOCK_MAP: Record<string, Stock> = Object.fromEntries(STOCKS.map((s) => [s.ticker, s]));
