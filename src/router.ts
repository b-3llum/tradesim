// Tiny hash router. Routes: #/dashboard, #/markets, #/markets/:ticker, #/holdings, #/history, #/watchlist
import { useSyncExternalStore } from 'react';

export type Route =
  | { page: 'dashboard' }
  | { page: 'markets'; ticker?: string }
  | { page: 'holdings' }
  | { page: 'history' }
  | { page: 'watchlist' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  switch (parts[0]) {
    case 'markets':
      return { page: 'markets', ticker: parts[1]?.toUpperCase() };
    case 'holdings':
    case 'history':
    case 'watchlist':
      return { page: parts[0] };
    default:
      return { page: 'dashboard' };
  }
}

const sub = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};
export function useRoute(): Route {
  const hash = useSyncExternalStore(sub, () => window.location.hash);
  return parseHash(hash);
}
export function navigate(path: string) {
  window.location.hash = path.startsWith('#') ? path : '#' + path;
}
/** Link to a stock detail page. */
export const stockHref = (ticker: string) => `#/markets/${ticker}`;
