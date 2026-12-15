// How the app looks: light or dark, a glaze's colors for buttons, links and what is chosen, and how
// close together things sit. Kept on this computer outside the vault (like the recipe list's order),
// because the lock screen shows it before anything is unlocked; styles.css reads the attributes it
// sets on <html>.

export type Theme = 'system' | 'light' | 'dark';
export type Palette = 'celadon' | 'tenmoku' | 'cobalt' | 'oxblood' | 'shino' | 'ash';
export type Density = 'comfortable' | 'compact';

export interface Appearance {
  theme: Theme;
  palette: Palette;
  density: Density;
  /** On a computer, the list on the left and the chemistry on the right (the bar's buttons). */
  list: boolean;
  chemistry: boolean;
}

export const THEMES: { value: Theme; label: string }[] = [
  { value: 'system', label: 'Like this computer' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' }
];

/** Glazecalc's palettes, named for glazes; the swatch is the light theme's main color. */
export const PALETTES: { value: Palette; label: string; swatch: string }[] = [
  { value: 'celadon', label: 'Celadon', swatch: '#2e6650' },
  { value: 'tenmoku', label: 'Tenmoku', swatch: '#9c3d1f' },
  { value: 'cobalt', label: 'Cobalt', swatch: '#24509e' },
  { value: 'oxblood', label: 'Oxblood', swatch: '#962231' },
  { value: 'shino', label: 'Shino', swatch: '#94501a' },
  { value: 'ash', label: 'Ash', swatch: '#5a6136' }
];

export const DENSITIES: { value: Density; label: string }[] = [
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'compact', label: 'Compact' }
];

export const DEFAULT_APPEARANCE: Appearance = {
  theme: 'system',
  palette: 'celadon',
  density: 'comfortable',
  list: true,
  chemistry: true
};

const KEY = 'glaze-vault.appearance';

const one = <Value extends string>(options: { value: Value }[], value: unknown, fallback: Value): Value =>
  options.some((o) => o.value === value) ? (value as Value) : fallback;

export function loadAppearance(): Appearance {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Appearance> | null;
    if (saved && typeof saved === 'object') {
      return {
        theme: one(THEMES, saved.theme, DEFAULT_APPEARANCE.theme),
        palette: one(PALETTES, saved.palette, DEFAULT_APPEARANCE.palette),
        density: one(DENSITIES, saved.density, DEFAULT_APPEARANCE.density),
        list: saved.list !== false,
        chemistry: saved.chemistry !== false
      };
    }
  } catch {
    // Not available, or not ours: the default.
  }
  return DEFAULT_APPEARANCE;
}

/** Sets the attributes styles.css reads: data-theme only when not following the computer, and
 * data-palette and data-density only when not the default. (The panes are the shell's classes.) */
export function applyAppearance(appearance: Appearance, root: HTMLElement = document.documentElement) {
  const set = (name: string, value: string | null) =>
    value === null ? root.removeAttribute(name) : root.setAttribute(name, value);
  set('data-theme', appearance.theme === 'system' ? null : appearance.theme);
  set('data-palette', appearance.palette === DEFAULT_APPEARANCE.palette ? null : appearance.palette);
  set('data-density', appearance.density === DEFAULT_APPEARANCE.density ? null : appearance.density);
}

export function saveAppearance(appearance: Appearance) {
  applyAppearance(appearance);
  try {
    localStorage.setItem(KEY, JSON.stringify(appearance));
  } catch {
    // Remembering it is a convenience: it still applies until the app closes.
  }
}
