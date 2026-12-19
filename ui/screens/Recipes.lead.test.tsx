// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RecipeHead } from '../api';
import { fakeCore, show } from './recipesTestKit';

// The whole screen renders in jsdom, with the materials list, so give it time on slow machines.
vi.setConfig({ testTimeout: 30_000 });

const head = (recordId: string, name: string, lines: RecipeHead['content']['lines']): RecipeHead => ({
  recordId,
  revisionId: `${recordId}-revision`,
  number: 1,
  savedAt: Date.UTC(2026, 9, 2),
  content: { name, type: 'glaze', notes: '', lines }
});

const majolica = head('record-1', 'Old majolica', [
  { material: 'Lead Bisilicate Frit (Potclays 2261)', amount: '80' },
  { material: 'Grolleg China Clay', amount: '20' },
  { material: 'Tin Oxide', amount: '8', addition: true }
]);

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

describe('replacing lead (ADR 41, stage 5)', () => {
  it('opens from the lead note and beside Fit, and puts the result in the editor with its cone', async () => {
    fakeCore({ recipes: [majolica] });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Old majolica' }));
    const formula = screen.getByRole('complementary', { name: 'Unity formula' });
    expect(within(formula).getByText(/^Contains lead:/)).toBeTruthy();
    // One under the note, one beside Fit and Swap.
    expect(within(formula).getAllByRole('button', { name: 'Replace lead…' })).toHaveLength(2);
    fireEvent.click(within(formula).getAllByRole('button', { name: 'Replace lead…' })[0]);
    expect(screen.getByRole('heading', { name: 'Replace the lead in Old majolica' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Materials sold in'), { target: { value: 'UK' } });
    await waitFor(() => expect(screen.queryByText('Finding the frits…')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Replace lead' }));
    const result = await screen.findByRole('region', { name: 'Lead replaced' });
    fireEvent.click(within(result).getByRole('button', { name: 'Use the recipe without lead' }));

    expect(await screen.findByLabelText('Material 1')).toBeTruthy();
    const names = [1, 2, 3, 4, 5, 6, 7, 8]
      .map((n) => (screen.queryByLabelText(`Material ${n}`) as HTMLInputElement | null)?.value)
      .filter(Boolean);
    expect(names.some((name) => /Lead/.test(name!))).toBe(false);
    expect(names).toContain('Grolleg China Clay');
    expect(field('Addition 1').value).toBe('Tin Oxide');
    expect(field('Cone').value).toBe('04');
    expect(screen.queryByText(/^Contains lead:/)).toBeNull();
  });

  it('is offered in Swap materials beside a material with lead', async () => {
    fakeCore({ recipes: [majolica] });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Old majolica' }));
    fireEvent.click(screen.getByRole('button', { name: 'Swap materials…' }));
    expect(screen.getByRole('heading', { name: 'Swap materials in Old majolica' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Replace the lead instead…' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Replace the lead instead…' }));
    expect(screen.getByRole('heading', { name: 'Replace the lead in Old majolica' })).toBeTruthy();
  });

  it('is not offered for lead only in an addition, which the note still names', async () => {
    fakeCore({
      recipes: [
        head('record-2', 'Clear with a little lead', [
          { material: 'Ferro Frit 3134', amount: '80' },
          { material: 'EPK Kaolin', amount: '20' },
          { material: 'Litharge', amount: '2', addition: true }
        ])
      ]
    });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Clear with a little lead' }));
    expect(screen.getAllByText(/^Contains lead:/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Replace lead…' })).toBeNull();
  });
});
