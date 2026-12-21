// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fakeCore, show } from './recipesTestKit';

// The whole screen renders in jsdom, with the materials list, so give it time on slow machines.
vi.setConfig({ testTimeout: 30_000 });

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

describe('a new recipe from a formula (ADR 41, stage 6)', () => {
  it('opens from the recipe list, starts from what is on hand, and opens the result as a new recipe', async () => {
    const core = fakeCore({
      onHand: [
        {
          recordId: 'on-hand-1',
          revisionId: 'on-hand-1-revision',
          number: 1,
          savedAt: Date.UTC(2026, 11, 19),
          content: { materials: ['EPK Kaolin', 'Minspar 200', 'Silica', 'Whiting'] }
        }
      ]
    });
    show();
    const list = await screen.findByRole('navigation', { name: 'Recipes' });
    fireEvent.click(within(list).getByRole('button', { name: 'From a formula…' }));
    expect(screen.getByRole('heading', { name: 'New recipe from a formula' })).toBeTruthy();
    const onHandRadio = () => screen.getByRole('radio', { name: /^The materials on hand \(4\)/ }) as HTMLInputElement;
    await waitFor(() => expect(onHandRadio().checked).toBe(true));
    fireEvent.change(screen.getByLabelText('Paste from another app'), {
      target: { value: 'K2O 0.2 Na2O 0.1 CaO 0.7 Al2O3 0.4 SiO2 3.2' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Fill in from the pasted text' }));
    fireEvent.change(screen.getByLabelText('Fired to cone'), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Make the recipe' }));
    const result = await screen.findByRole('region', { name: 'The recipe' });
    fireEvent.click(within(result).getByRole('button', { name: 'Open as a new recipe' }));

    expect(await screen.findByLabelText('Material 1')).toBeTruthy();
    expect(field('Recipe name').value).toBe('From a formula');
    expect(field('Cone').value).toBe('6');
    expect(field('Notes').value).toMatch(/^Made from the unity formula Na₂O 0\.100 · K₂O 0\.200 · CaO 0\.700/);
    const names = [1, 2, 3, 4]
      .map((n) => (screen.queryByLabelText(`Material ${n}`) as HTMLInputElement | null)?.value)
      .filter(Boolean);
    expect(names).toContain('Whiting');
    // Not saved until the person saves it.
    expect(core.called('save_record')).toHaveLength(0);
  });
});
