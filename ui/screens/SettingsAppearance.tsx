import { useEffect, useState } from 'react';
import {
  DENSITIES,
  loadAppearance,
  PALETTES,
  saveAppearance,
  THEMES,
  type Appearance as Look,
  type Density,
  type Palette,
  type Theme
} from '../appearance';
import { Icon, type IconName } from '../Icon';
import { Section, sectionIcon } from './SettingsBackups';

const THEME_ICONS: Record<Theme, IconName> = { system: 'monitor', light: 'sun', dark: 'moon' };

/** Light or dark, the glaze's colors and how close together things sit, on this computer. */
export function Appearance() {
  const [look, setLook] = useState<Look>(loadAppearance);
  const choose = (change: Partial<Look>) => {
    // The bar's pane buttons may have changed it since this was opened.
    const next = { ...loadAppearance(), ...change };
    setLook(next);
    saveAppearance(next);
  };
  return (
    <Section title="Appearance">
      <p className="hint">
        How Glaze Vault looks on this computer. It is kept on the computer, not in the vault, so the lock screen looks
        the same, and each computer can have its own.
      </p>
      <Choice<Theme>
        legend="Theme"
        name="appearance-theme"
        options={THEMES.map((t) => ({ ...t, icon: THEME_ICONS[t.value] }))}
        value={look.theme}
        onChange={(theme) => choose({ theme })}
      />
      <Choice<Palette>
        legend="Color"
        name="appearance-palette"
        options={PALETTES}
        value={look.palette}
        onChange={(palette) => choose({ palette })}
      />
      <Choice<Density>
        legend="Spacing"
        name="appearance-density"
        options={DENSITIES}
        value={look.density}
        onChange={(density) => choose({ density })}
      />
    </Section>
  );
}

/** Radio buttons drawn as a row of buttons, the chosen one raised. */
function Choice<Value extends string>({
  legend,
  name,
  options,
  value,
  onChange
}: {
  legend: string;
  name: string;
  options: { value: Value; label: string; icon?: IconName; swatch?: string }[];
  value: Value;
  onChange: (value: Value) => void;
}) {
  return (
    <fieldset className="appearance-group">
      <legend>{legend}</legend>
      <div className="segmented">
        {options.map((option) => (
          <label key={option.value} className={option.value === value ? 'chosen' : undefined}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.icon && <Icon name={option.icon} />}
            {option.swatch && <span className="swatch" style={{ background: option.swatch }} aria-hidden="true" />}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const WIDE = '(min-width: 1100px)';

/** A list of Settings' sections to jump to, beside them on a wide window. Read from the page, as
 * which sections show depends on the person and the computer. */
export function SettingsContents({ of }: { of: React.RefObject<HTMLElement | null> }) {
  const [sections, setSections] = useState<{ id: string; title: string }[]>([]);
  const [wide, setWide] = useState(() => typeof matchMedia === 'function' && matchMedia(WIDE).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const query = matchMedia(WIDE);
    const changed = () => setWide(query.matches);
    query.addEventListener?.('change', changed);
    return () => query.removeEventListener?.('change', changed);
  }, []);
  useEffect(() => {
    const root = of.current;
    if (!wide || !root) return;
    const read = () => {
      const found = [...root.querySelectorAll<HTMLElement>('section.setting > h2[id]')].map((h) => ({
        id: h.id,
        title: (h.textContent ?? '').trim()
      }));
      setSections((was) =>
        was.length === found.length && was.every((s, i) => s.id === found[i].id && s.title === found[i].title)
          ? was
          : found
      );
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [of, wide]);
  if (!wide || sections.length < 2) return null;
  return (
    <nav className="settings-toc" aria-label="Settings sections">
      {sections.map((section) => (
        <a
          key={section.id}
          href={`#${section.id}`}
          // Not the section's name alone, which its fields may share (a field called Password).
          aria-label={`Go to ${section.title}`}
          onClick={(e) => {
            e.preventDefault();
            document.getElementById(section.id)?.closest('section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        >
          <Icon name={sectionIcon(section.title)} />
          {section.title}
        </a>
      ))}
    </nav>
  );
}
