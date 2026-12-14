// @vitest-environment jsdom
// The workbench's own parts: the bar's views, Settings > Appearance, and saving with the keyboard.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyAppearance, DEFAULT_APPEARANCE, loadAppearance } from '../appearance';
import { fakeCore, show, spar } from './recipesTestKit';

// The whole screen renders in jsdom, with the materials list, so give it time on slow machines.
vi.setConfig({ testTimeout: 30_000 });

const root = document.documentElement;
afterEach(() => {
  for (const name of ['data-theme', 'data-palette', 'data-density']) root.removeAttribute(name);
});

describe('the bar', () => {
  it('marks the view shown, and goes back to recipes from any other', async () => {
    fakeCore({ materials: [spar] });
    show();
    const bar = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(bar).getByRole('button', { name: 'Recipes' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(within(bar).getByRole('button', { name: 'Materials' }));
    expect(within(bar).getByRole('button', { name: 'Materials' }).getAttribute('aria-current')).toBe('page');
    expect(within(bar).getByRole('button', { name: 'Recipes' }).getAttribute('aria-current')).toBeNull();
    // Choosing the view shown again keeps it.
    fireEvent.click(within(bar).getByRole('button', { name: 'Materials' }));
    expect(screen.getByLabelText('Material name')).toBeTruthy();
    fireEvent.click(within(bar).getByRole('button', { name: 'Recipes' }));
    expect(await screen.findByLabelText('Recipe name')).toBeTruthy();
  });

  it('shows Settings as chosen while it is open', async () => {
    fakeCore();
    show();
    const settings = await screen.findByRole('button', { name: 'Settings' });
    fireEvent.click(settings);
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy();
    expect(settings.getAttribute('aria-current')).toBe('page');
  });
});

describe('appearance', () => {
  it('follows the computer, in celadon, comfortably spaced, until chosen', () => {
    expect(loadAppearance()).toEqual(DEFAULT_APPEARANCE);
    applyAppearance(loadAppearance());
    expect([root.dataset.theme, root.dataset.palette, root.dataset.density]).toEqual([undefined, undefined, undefined]);
  });

  it('ignores what it does not know', () => {
    localStorage.setItem('glaze-vault.appearance', JSON.stringify({ theme: 'neon', palette: 'cobalt', density: 7 }));
    expect(loadAppearance()).toEqual({ ...DEFAULT_APPEARANCE, palette: 'cobalt' });
    localStorage.setItem('glaze-vault.appearance', '{not json');
    expect(loadAppearance()).toEqual(DEFAULT_APPEARANCE);
  });

  it('is chosen in Settings, applies at once, and is kept on the computer', async () => {
    fakeCore();
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
    const section = (await screen.findByRole('heading', { name: 'Appearance' })).closest('section')!;
    fireEvent.click(within(section).getByLabelText('Dark'));
    fireEvent.click(within(section).getByLabelText('Tenmoku'));
    fireEvent.click(within(section).getByLabelText('Compact'));
    expect([root.dataset.theme, root.dataset.palette, root.dataset.density]).toEqual(['dark', 'tenmoku', 'compact']);
    expect(loadAppearance()).toEqual({ ...DEFAULT_APPEARANCE, theme: 'dark', palette: 'tenmoku', density: 'compact' });
    expect((within(section).getByLabelText('Tenmoku') as HTMLInputElement).checked).toBe(true);

    fireEvent.click(within(section).getByLabelText('Like this computer'));
    fireEvent.click(within(section).getByLabelText('Celadon'));
    expect([root.dataset.theme, root.dataset.palette]).toEqual([undefined, undefined]);
  });
});

describe('the side panes', () => {
  it('hide and come back from the bar, and are remembered with the appearance', async () => {
    fakeCore();
    show();
    const list = await screen.findByRole('button', { name: 'Side list' });
    const chemistry = screen.getByRole('button', { name: 'Chemistry pane' });
    const shell = list.closest('.shell')!;
    expect([list.getAttribute('aria-pressed'), chemistry.getAttribute('aria-pressed')]).toEqual(['true', 'true']);
    fireEvent.click(list);
    fireEvent.click(chemistry);
    expect(shell.className).toBe('shell no-list no-chemistry');
    expect(list.getAttribute('aria-pressed')).toBe('false');
    expect(loadAppearance()).toMatchObject({ list: false, chemistry: false });

    // Choosing a theme in Settings keeps them hidden.
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const section = (await screen.findByRole('heading', { name: 'Appearance' })).closest('section')!;
    fireEvent.click(within(section).getByLabelText('Light'));
    expect(loadAppearance()).toMatchObject({ theme: 'light', list: false, chemistry: false });
    fireEvent.click(list);
    expect(shell.className).toBe('shell no-chemistry');
  });
});

describe('saving with the keyboard', () => {
  it('saves the open recipe with Ctrl+S or ⌘S, and does nothing with nothing to save', async () => {
    const core = fakeCore();
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Shino' }));
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    expect(core.called('save_record')).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Thinner' } });
    fireEvent.keyDown(window, { key: 's', metaKey: true });
    await waitFor(() => expect(core.called('save_record')).toHaveLength(1));
    expect(core.called('save_record')[0].args.content).toMatchObject({ notes: 'Thinner' });
  });

  it('leaves a question on screen to be answered, and does not save again as the keys repeat', async () => {
    const core = fakeCore({ materials: [spar] });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Shino' }));
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Thinner' } });
    // Opening another recipe asks about the unsaved changes first.
    fireEvent.click(screen.getByRole('button', { name: 'New recipe' }));
    expect(await screen.findByRole('alertdialog')).toBeTruthy();
    fireEvent.keyDown(window, { key: 's', metaKey: true });
    expect(core.called('save_record')).toHaveLength(0);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Keep editing' }));

    fireEvent.keyDown(window, { key: 's', metaKey: true, repeat: true });
    expect(core.called('save_record')).toHaveLength(0);
    fireEvent.keyDown(window, { key: 's', metaKey: true });
    await waitFor(() => expect(core.called('save_record')).toHaveLength(1));
  });

  it('saves the open material', async () => {
    const core = fakeCore({ materials: [spar] });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Materials' }));
    fireEvent.click(screen.getByRole('button', { name: 'Spar, lot 7' }));
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Lot 7, 2026' } });
    fireEvent.keyDown(window, { key: 'S', ctrlKey: true });
    await waitFor(() => expect(core.called('save_record')).toHaveLength(1));
    expect(core.called('save_record')[0].args).toMatchObject({ kind: 'material', content: { notes: 'Lot 7, 2026' } });
  });
});
