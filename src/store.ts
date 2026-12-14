import { createContext, useContext } from 'react';
import { seededState, type State } from './core/ledger';
import type { Lang } from './i18n';

const KEY = 'receipts-demo-state-v1';

export function loadState(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as State;
  } catch {
    /* storage unavailable or corrupt: fall back to a fresh seed */
  }
  return seededState();
}

export function saveState(s: State): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode or quota: keep working in memory */
  }
}

export function clearState(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export type Route = 'home' | 'issue' | 'verify' | 'log' | 'lab';
export const ROUTES: Route[] = ['home', 'issue', 'verify', 'log', 'lab'];

export interface Ctx {
  lang: Lang;
  locale: string;
  t: (key: string, vars?: Record<string, string | number>) => string;
  state: State;
  /** Apply a mutation to a copy of the state, persist it and re-render. */
  update: <T = void>(fn: (draft: State) => T) => T;
  reset: () => void;
  go: (r: Route, receiptText?: string) => void;
  handoff: string | null; // receipt text passed from Issue to Verify
  clearHandoff: () => void;
}

export const AppContext = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(AppContext);
  if (!c) throw new Error('AppContext missing');
  return c;
}

export function fmtDate(ts: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(ts);
}
