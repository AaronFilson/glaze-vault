// How the unity formula is read on this computer: as a list of its oxides by group (UMF), or in
// Seger's three columns; and whether a recipe's additions on top of the base are counted in it or
// kept apart (ADR 40). Kept outside the vault, like the appearance (appearance.ts): a way of
// reading recipes, not part of them, so nothing saved changes and every recipe reads the same way.
import { useSyncExternalStore } from 'react';

export type FormulaLayout = 'umf' | 'seger';
export type AdditionsChoice = 'counted' | 'apart';

export interface FormulaView {
  layout: FormulaLayout;
  additions: AdditionsChoice;
}

export const FORMULA_LAYOUTS: { value: FormulaLayout; label: string; tip: string }[] = [
  { value: 'umf', label: 'UMF', tip: 'Each group in a list' },
  { value: 'seger', label: 'Seger', tip: 'The groups side by side' }
];

/** As ADR 13 had it: what is in the bucket is what melts. */
export const DEFAULT_FORMULA_VIEW: FormulaView = { layout: 'umf', additions: 'counted' };

const KEY = 'glaze-vault.formula-view';
const listeners = new Set<() => void>();
let cache: { raw: string | null; view: FormulaView } | null = null;

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): FormulaView {
  try {
    const saved = JSON.parse(raw ?? 'null') as Partial<FormulaView> | null;
    if (saved && typeof saved === 'object') {
      return {
        layout: saved.layout === 'seger' ? 'seger' : 'umf',
        additions: saved.additions === 'apart' ? 'apart' : 'counted'
      };
    }
  } catch {
    // Not ours: the default.
  }
  return DEFAULT_FORMULA_VIEW;
}

/** The view, the same object until it changes (for useSyncExternalStore). */
export function loadFormulaView(): FormulaView {
  const raw = read();
  if (!cache || cache.raw !== raw) cache = { raw, view: parse(raw) };
  return cache.view;
}

export function saveFormulaView(change: Partial<FormulaView>) {
  const next = { ...loadFormulaView(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Remembering it is a convenience: it still holds until the app closes.
  }
  cache = { raw: read(), view: next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The view, with every screen that shows a unity formula changing together. */
export function useFormulaView(): FormulaView {
  return useSyncExternalStore(subscribe, loadFormulaView);
}
