import { useSyncExternalStore } from 'react';

export type Theme = 'dark' | 'light';
const KEY = 'tradesim:theme';
const listeners = new Set<() => void>();

function initial(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch { /* ignore */ }
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

let theme: Theme = typeof window !== 'undefined' ? initial() : 'dark';
if (typeof document !== 'undefined') document.documentElement.dataset.theme = theme;

export const getTheme = () => theme;

export function setTheme(next: Theme) {
  if (next === theme) return;
  const apply = () => {
    theme = next;
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(KEY, next); } catch { /* ignore */ }
    listeners.forEach((l) => l());
  };
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // Crossfade old and new themes instead of snapping (View Transitions API, progressive).
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (doc.startViewTransition && !reduce) doc.startViewTransition(apply);
  else apply();
}

export const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

export function useTheme(): Theme {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    getTheme,
    getTheme,
  );
}
