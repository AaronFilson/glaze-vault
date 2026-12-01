// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Access, RecipeHead } from '../api';
import { shino, spar, fakeCore, show } from './recipesTestKit';

// The whole screen renders in jsdom, with the materials list, so give it time on slow machines.
vi.setConfig({ testTimeout: 30_000 });

describe('backup reminder', () => {
  it('shows when there has been no backup', async () => {
    fakeCore({ lastBackup: null });
    show();
    expect(await screen.findByText(/have not been backed up yet/)).toBeTruthy();
  });

  it('shows after the chosen number of days, and not before', async () => {
    const day = 24 * 60 * 60 * 1000;
    fakeCore({ lastBackup: { at: Date.now() - 31 * day, fileName: 'old.gvbackup' } });
    show();
    expect(await screen.findByText(/last backup was 31 days ago/)).toBeTruthy();
    cleanup();
    fakeCore({ lastBackup: { at: Date.now() - 29 * day, fileName: 'recent.gvbackup' } });
    show();
    await screen.findByRole('button', { name: 'Shino' });
    expect(screen.queryByText(/last backup was/)).toBeNull();
  });

  it('says why a backup failed, in the reminder', async () => {
    fakeCore({ lastBackup: null });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Back up now…' }));
    const notice = screen.getByText(/have not been backed up yet/).closest('.notice') as HTMLElement;
    expect((await within(notice).findByRole('alert')).textContent).toContain('the disk is full');
  });

  it('stays quiet when switched off', async () => {
    fakeCore({ lastBackup: null, settings: { autoLock: true, autoLockMinutes: 15, backupReminderDays: 0, phoneBackups: true } });
    show();
    await screen.findByRole('button', { name: 'Shino' });
    expect(screen.queryByText(/backed up/)).toBeNull();
  });
});

it('switches auto-lock off from Settings', async () => {
  const core = fakeCore();
  show();
  await screen.findByRole('button', { name: 'Shino' });
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  fireEvent.click(screen.getByLabelText(/Lock the vault when Glaze Vault has not been used/));
  await waitFor(() => expect(core.called('set_settings')).toHaveLength(1));
  expect(core.called('set_settings')[0].args.settings).toEqual({
    autoLock: false,
    autoLockMinutes: 15,
    backupReminderDays: 30,
    phoneBackups: true
  });
  expect((screen.getByLabelText('Lock after') as HTMLSelectElement).disabled).toBe(true);
});

it('prints a batch sheet scaled to the batch size', async () => {
  fakeCore();
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Shino' }));
  fireEvent.click(screen.getByRole('button', { name: 'Print…' }));
  fireEvent.click(screen.getByLabelText('A batch sheet for weighing out'));
  fireEvent.change(screen.getByLabelText('Batch size'), { target: { value: '2.5' } });
  fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'kg' } });
  fireEvent.click(screen.getByRole('button', { name: 'Print' }));
  expect(print).toHaveBeenCalledTimes(1);
  const paper = document.querySelector('.paper')!;
  expect(paper.textContent).toContain('Batch sheet: Shino');
  expect(paper.querySelector('.weight')!.textContent).toBe((2.5).toLocaleString(undefined, { minimumFractionDigits: 3 }));
});

it('gives a body its class, forming, targets and water, and a batch of it a dust note', async () => {
  const porcelain = {
    ...shino,
    content: {
      name: 'Porcelain',
      type: 'clay body' as const,
      lines: [
        { material: 'Grolleg China Clay', amount: '50' },
        { material: 'Custer Spar', amount: '35' },
        { material: 'Silica', amount: '15' }
      ],
      notes: ''
    }
  };
  fakeCore({ recipes: [porcelain] });
  vi.spyOn(window, 'print').mockImplementation(() => {});
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Porcelain' }));
  fireEvent.change(screen.getByLabelText('Body'), { target: { value: 'porcelain' } });
  fireEvent.change(screen.getByLabelText('Forming'), { target: { value: 'throwing' } });
  fireEvent.change(screen.getByLabelText('Absorption aimed for, %, to'), { target: { value: '0.5' } });
  fireEvent.change(screen.getByLabelText('Water to make it workable'), { target: { value: '21' } });
  fireEvent.change(screen.getByLabelText('What the water is a share of'), { target: { value: 'wet' } });
  expect(screen.getByText('That is 26.6 g per 100 g dry')).toBeTruthy();
  // What it is made of, and that a porcelain with 15% silica may craze glazes.
  const chemistry = within(screen.getByRole('complementary', { name: 'Chemistry' }));
  expect(chemistry.getByText('Plastic : non-plastic').nextElementSibling?.textContent).toBe('50 : 50');
  expect(chemistry.getByText(/tend to craze glazes/)).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Print…' }));
  fireEvent.click(screen.getByLabelText('A batch sheet for weighing out'));
  fireEvent.change(screen.getByLabelText('Batch size'), { target: { value: '10' } });
  fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'kg' } });
  fireEvent.click(screen.getByRole('button', { name: 'Print' }));
  const dust = document.querySelector('.paper .dust')!;
  expect(dust.textContent).toContain(`this batch has ${(1.5).toLocaleString(undefined, { minimumFractionDigits: 3 })} kg of added silica`);
});

it('offers each export only when there is something to export', async () => {
  fakeCore({ recipes: [], materials: [spar] });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
  const enabled = (name: string) => !(screen.getByRole('button', { name }) as HTMLButtonElement).disabled;
  expect(enabled('Export as CSV…')).toBe(false);
  expect(enabled('Export as JSON…')).toBe(true);
  expect(enabled('Export materials as CSV…')).toBe(true);
  cleanup();
  fakeCore({ materials: [] });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
  expect(enabled('Export as CSV…')).toBe(true);
  expect(enabled('Export materials as CSV…')).toBe(false);
});

it('switches to a vault a restore set aside, after asking', async () => {
  const core = fakeCore({ setAside: [{ name: 'replaced-1', setAsideAt: Date.UTC(2026, 9, 1) }] });
  const onLocked = show();
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Switch to it…' }));
  fireEvent.click(screen.getByRole('button', { name: 'Switch vaults' }));
  await waitFor(() => expect(onLocked).toHaveBeenCalledWith('switched'));
  expect(core.called('bring_back_vault')[0].args).toEqual({ name: 'replaced-1' });
});

it('says why a file cannot be imported', async () => {
  fakeCore({ importFile: { fileName: 'prices.csv', contents: 'Name,Price\nSilica,1\n' } });
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
  fireEvent.click(screen.getByRole('button', { name: 'Import from a file…' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/a column for each oxide/);
});

describe('a role without chemistry', () => {
  it('sees a recipe’s name and details, and no lines, unity formula, comparing or printing', async () => {
    const sales: Access = {
      team: true,
      me: { id: 'ben', name: 'Ben', admin: false, mustSetPassword: false },
      collections: [
        { id: 'shared', name: 'Shared', owner: null, role: 'role:sales', changes: ['firing'], export: false, print: false, chemistry: false, manage: false }
      ]
    };
    // The core sends the summary alone.
    const summary = { ...shino, collectionId: 'shared', content: { name: 'Shino', cone: '10' } } as unknown as RecipeHead;
    fakeCore({ access: sales, recipes: [summary] });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Shino' }));
    expect(screen.getByText(/not its materials, amounts or notes/)).toBeTruthy();
    expect((screen.getByLabelText('Cone') as HTMLInputElement).value).toBe('10');
    expect(screen.queryByLabelText('Material 1')).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Unity formula' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Print…' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Compare…' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Log a firing…' })).toBeTruthy();
  });
});
