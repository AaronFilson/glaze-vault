// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Revision } from '../api';
import { STANDARD_LIBRARY, type RecipeContent } from '../chemistry';
import type { OnHandContent } from '../onHand';
import { SOLVE_AFTER } from '../solve';
import { FromFormula } from './FromFormula';

const onHand = (materials: string[]): Revision<OnHandContent> => ({
  recordId: 'on-hand-1',
  revisionId: 'on-hand-1-revision',
  number: 1,
  savedAt: Date.UTC(2026, 11, 19),
  content: { materials }
});

const SHELF = onHand(['EPK Kaolin', 'Flint', 'Minspar 200', 'Talc', 'Whiting', 'Litharge']);

/** A cone 6 glaze's unity formula, as a paper gives it. */
const PAPER = 'K2O 0.10  Na2O 0.15  CaO 0.60  MgO 0.15\nAl2O3 0.35  SiO2 3.00';

const fill = () => {
  fireEvent.change(screen.getByLabelText('Paste from another app'), { target: { value: PAPER } });
  fireEvent.click(screen.getByRole('button', { name: 'Fill in from the pasted text' }));
};

const watched = (result: HTMLElement) =>
  [...within(result).getByRole('list', { name: 'What to watch for' }).children].map((li) => li.textContent);

describe('a new recipe from a formula', () => {
  it('fills the formula from pasted text, makes it from what is on hand, and saves it with its notes', async () => {
    const onSaveNew = vi.fn<(content: RecipeContent) => Promise<void>>(() => Promise.resolve());
    render(
      <FromFormula
        library={STANDARD_LIBRARY}
        lists={[SHELF]}
        collection={null}
        access={null}
        names={{}}
        onSaveNew={onSaveNew}
        onClose={() => {}}
      />
    );
    expect(screen.getByRole('heading', { name: 'New recipe from a formula' })).toBeTruthy();
    fill();
    expect(screen.getByText('Filled in 6 oxides.')).toBeTruthy();
    expect((screen.getByLabelText('Calcium (CaO)') as HTMLInputElement).value).toBe('0.6');
    expect(screen.getByText('The fluxes add up to 1.00.')).toBeTruthy();

    // There is a list, so it starts from it; the lead material starts left out.
    const onHandRadio = screen.getByRole('radio', { name: /^The materials on hand \(6\)/ }) as HTMLInputElement;
    expect(onHandRadio.checked).toBe(true);
    expect((screen.getByLabelText('How the recipe uses Litharge') as HTMLSelectElement).value).toBe('out');
    fireEvent.change(screen.getByLabelText('Fired to cone'), { target: { value: '6' } });

    fireEvent.click(screen.getByRole('button', { name: 'Make the recipe' }));
    let result = await screen.findByRole('region', { name: 'The recipe' });
    expect(within(result).getByRole('status').textContent).toMatch(/^(Close|Fair): /);
    const near = within(result).getByRole('table', { name: 'How near it comes, in the unity formula' });
    expect(within(near).getByRole('rowheader', { name: 'CaO' })).toBeTruthy();
    expect(within(near).getByRole('rowheader', { name: 'KNaO (potash and soda together)' })).toBeTruthy();
    expect(watched(result).at(-1)).toBe(SOLVE_AFTER);
    const amounts = within(result).getByRole('table', { name: 'Amounts' });
    expect(within(amounts).queryByRole('rowheader', { name: 'Litharge' })).toBeNull();
    expect(within(amounts).getByRole('rowheader', { name: 'Flint' })).toBeTruthy();

    // Leaving a material out leaves it out on the list too, and works it out again.
    fireEvent.click(within(result).getByRole('button', { name: 'Leave Talc out' }));
    result = await screen.findByRole('region', { name: 'The recipe' });
    await waitFor(() => expect(within(result).queryByRole('rowheader', { name: 'Talc' })).toBeNull());
    expect((screen.getByLabelText('How the recipe uses Talc') as HTMLSelectElement).value).toBe('out');

    fireEvent.change(within(result).getByLabelText('Name'), { target: { value: 'Paper satin' } });
    fireEvent.click(within(result).getByRole('button', { name: 'Save as a new recipe' }));
    await waitFor(() => expect(onSaveNew).toHaveBeenCalled());
    const saved = onSaveNew.mock.calls[0][0];
    expect(saved.name).toBe('Paper satin');
    expect(saved.type).toBe('glaze');
    expect(saved.cone).toBe('6');
    expect(saved.notes).toMatch(
      /^Made from the unity formula Na₂O 0\.150 · K₂O 0\.100 · MgO 0\.150 · CaO 0\.600 · Al₂O₃ 0\.350 · SiO₂ 3\.000\. How near: (close|fair|poor)\. This matches the fired oxides only: test a small batch first\.$/
    );
    expect(saved.lines.some((line) => line.material === 'Talc')).toBe(false);
    expect(saved.lines.reduce((sum, line) => sum + Number(line.amount), 0)).toBeCloseTo(100, 5);
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeTruthy();
  });

  it('with no list, makes it from every material sold where the person buys, and opens it as a new recipe', async () => {
    const onOpen = vi.fn();
    render(
      <FromFormula
        library={STANDARD_LIBRARY}
        lists={[]}
        collection={null}
        access={null}
        names={{}}
        onOpen={onOpen}
        onClose={() => {}}
      />
    );
    fill();
    expect((screen.getByRole('radio', { name: /^Every material/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/^It chooses among \d+ materials from every market/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Materials sold in'), { target: { value: 'US' } });
    expect(screen.getByText(/^It chooses among \d+ materials sold there/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Make the recipe' }));
    const result = await screen.findByRole('region', { name: 'The recipe' });
    expect(watched(result).some((words) => /^Not all sold in one place/.test(words ?? ''))).toBe(false);
    fireEvent.click(within(result).getByRole('button', { name: 'Open as a new recipe' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    const opened: RecipeContent = onOpen.mock.calls[0][0];
    expect(opened.name).toBe('From a formula');
    expect(opened.cone).toBeUndefined();
    expect(opened.lines.length).toBeGreaterThan(1);
  });

  it('says why a formula cannot be made, and drops a result when the formula changes', async () => {
    render(
      <FromFormula
        library={STANDARD_LIBRARY}
        lists={[SHELF]}
        collection={null}
        access={null}
        names={{}}
        onClose={() => {}}
      />
    );
    fireEvent.change(screen.getByLabelText('Silica (SiO₂)'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Make the recipe' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'The formula needs at least one flux, such as CaO, K₂O or Na₂O.'
    );
    fill();
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Make the recipe' }));
    await screen.findByRole('region', { name: 'The recipe' });
    fireEvent.change(screen.getByLabelText('Calcium (CaO)'), { target: { value: '0.5' } });
    expect(screen.queryByRole('region', { name: 'The recipe' })).toBeNull();
    expect(screen.getByText('The fluxes add up to 0.90. They will be scaled to add up to 1.')).toBeTruthy();
  });

  it('adds a field for another oxide, and a material to use as a must', async () => {
    render(
      <FromFormula
        library={STANDARD_LIBRARY}
        lists={[SHELF]}
        collection={null}
        access={null}
        names={{}}
        onClose={() => {}}
      />
    );
    fill();
    // Zinc has a field already, so it is not offered again.
    expect(within(screen.getByLabelText('Another oxide')).queryByRole('option', { name: 'Zinc (ZnO)' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Another oxide'), { target: { value: 'MnO' } });
    expect(screen.getByLabelText('MnO')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Also use'), { target: { value: 'Ferro Frit 3134' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(screen.getByLabelText('How the recipe uses Ferro Frit 3134'), { target: { value: 'must' } });
    fireEvent.click(screen.getByRole('button', { name: 'Make the recipe' }));
    const result = await screen.findByRole('region', { name: 'The recipe' });
    expect(within(result).getByRole('rowheader', { name: 'Ferro Frit 3134' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Do not use Ferro Frit 3134' }));
    expect(screen.queryByLabelText('How the recipe uses Ferro Frit 3134')).toBeNull();
  });
});
