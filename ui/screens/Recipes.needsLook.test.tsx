// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RecipeHead } from '../api';
import { analyse, STANDARD_LIBRARY } from '../chemistry';
import { notesOf, sheetHazards } from '../recipeNotes';
import { PrintView } from './PrintView';
import { fakeCore, shino, show } from './recipesTestKit';

// The whole screen renders in jsdom, with the materials list, so give it time on slow machines.
vi.setConfig({ testTimeout: 30_000 });

const recipe = (n: number, name: string, cone: string, lines: [string, string][]): RecipeHead => ({
  recordId: `record-${n}`,
  revisionId: `revision-${n}`,
  number: 1,
  savedAt: Date.UTC(2026, 9, n),
  content: { name, type: 'glaze', cone, notes: '', lines: lines.map(([material, amount]) => ({ material, amount })) }
});

// Custer Spar, no longer made; a cone 06 frit glaze typed as cone 6; a lead glaze; and Shino, which is fine.
const tenmoku = recipe(2, 'Tenmoku', '10', [
  ['Custer Spar', '40'],
  ['Silica', '30'],
  ['Whiting', '18'],
  ['Grolleg China Clay', '12']
]);
const lowFire = recipe(3, 'Low Clear', '6', [
  ['Ferro Frit 3134', '80'],
  ['Grolleg China Clay', '20']
]);
const majolica = recipe(4, 'Old Majolica', '04', [
  ['Lead Bisilicate Frit (Potclays 2261)', '70'],
  ['China Clay', '20'],
  ['Silica', '10']
]);

describe('what needs a look (ADR 41)', () => {
  it('filters the list to the recipes that need a look', async () => {
    fakeCore({ recipes: [shino, tenmoku, lowFire, majolica] });
    show();
    await screen.findByRole('button', { name: 'Shino' });
    const filter = screen.getByLabelText('Needs a look (3)');
    fireEvent.click(filter);
    const list = screen.getByRole('navigation', { name: 'Recipes' });
    expect(within(list).queryByRole('button', { name: 'Shino' })).toBeNull();
    expect(within(list).getByRole('button', { name: 'Tenmoku' })).toBeTruthy();
    expect(within(list).getByRole('button', { name: 'Low Clear' })).toBeTruthy();
    expect(within(list).getByRole('button', { name: 'Old Majolica' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search recipes'), { target: { value: 'Shino' } });
    expect(within(list).getByText('No recipe that needs a look has Shino.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search recipes'), { target: { value: '' } });
    fireEvent.click(filter);
    expect(within(list).getByRole('button', { name: 'Shino' })).toBeTruthy();
  });

  it('says on each entry in the list why it needs a look, read out with its name', async () => {
    fakeCore({ recipes: [shino, tenmoku, lowFire, majolica] });
    show();
    await screen.findByRole('button', { name: 'Shino' });
    const list = screen.getByRole('navigation', { name: 'Recipes' });
    expect(within(list).getByRole('button', { name: 'Tenmoku', description: 'Custer Spar' })).toBeTruthy();
    expect(within(list).getByRole('button', { name: 'Low Clear', description: 'Looks cooler than its cone' })).toBeTruthy();
    expect(within(list).getByRole('button', { name: 'Old Majolica', description: 'Lead' })).toBeTruthy();
    expect(within(list).getByRole('button', { name: 'Shino', description: '' })).toBeTruthy();
  });

  it('names a material no longer made under the lines, with what is used in its place', async () => {
    fakeCore({ recipes: [shino, tenmoku] });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Tenmoku' }));
    const note = screen.getByRole('note', { name: 'Materials to look at' });
    expect(note.textContent).toContain('Custer Spar has not been made since 2023.');
    expect(note.textContent).toContain('G-200 EU Feldspar · sold in the US · gram for gram');
    expect(note.textContent).toContain('Potash Feldspar (Valentine Clays) · sold in the UK');
  });

  it('says under the formula when the chemistry looks like another firing, and when a glaze has lead', async () => {
    fakeCore({ recipes: [shino, lowFire, majolica] });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Low Clear' }));
    const formula = () => screen.getByRole('complementary', { name: 'Unity formula' });
    expect(within(formula()).getByText(/looks more like a low-fire glaze than one for cone 6/)).toBeTruthy();
    expect(within(formula()).getByText(/it is a guide, not a test/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Old Majolica' }));
    expect(within(formula()).getByText('Contains lead:')).toBeTruthy();
    expect(within(formula()).getByText(/much of its melt comes from lead/)).toBeTruthy();
  });

  it('shows nothing for a recipe with nothing to look at', async () => {
    fakeCore({ recipes: [shino] });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Shino' }));
    expect(screen.queryByRole('note', { name: 'Materials to look at' })).toBeNull();
    expect(screen.queryByLabelText(/Needs a look/)).toBeNull();
  });
});

describe('swapping from the note (ADR 41, stage 2)', () => {
  it('opens Swap materials from the materials to look at, and puts the swapped recipe in the editor', async () => {
    fakeCore({ recipes: [shino, tenmoku] });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Tenmoku' }));
    const note = screen.getByRole('note', { name: 'Materials to look at' });
    fireEvent.click(within(note).getByRole('button', { name: 'Swap materials…' }));
    expect(screen.getByRole('heading', { name: 'Swap materials in Tenmoku' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Swap gram for gram' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use the swapped recipe' }));
    expect((screen.getByLabelText('Material 1') as HTMLInputElement).value).toBe('G-200 EU Feldspar');
    expect((screen.getByLabelText('Amount 1') as HTMLInputElement).value).toBe('40');
    // Gone from the note once swapped, though not yet saved.
    expect(screen.queryByRole('note', { name: 'Materials to look at' })).toBeNull();
  });

  it('opens it beside Fit, for any material', async () => {
    fakeCore({ recipes: [shino] });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Shino' }));
    fireEvent.click(screen.getByRole('button', { name: 'Swap materials…' }));
    expect(screen.getByRole('heading', { name: 'Swap materials in Shino' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Suggest amounts' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('heading', { name: 'Swap materials in Shino' })).toBeNull();
  });
});

describe('on paper', () => {
  it('prints lead and the cone note under the formula, and on a batch what whoever weighs it out is told', () => {
    const content = { ...majolica.content, cone: '6' };
    const analysis = analyse(content.lines, STANDARD_LIBRARY);
    const { container, rerender } = render(
      <PrintView
        job={{ kind: 'recipe' }}
        content={content}
        saved={majolica}
        changed={false}
        analysis={analysis}
        notes={notesOf(content, STANDARD_LIBRARY)}
      />
    );
    expect(container.textContent).toContain('Contains lead:');
    expect(container.textContent).toContain('much of its melt comes from lead');
    rerender(
      <PrintView
        job={{ kind: 'batch', size: 1000, unit: 'g' }}
        content={content}
        saved={majolica}
        changed={false}
        analysis={analysis}
        hazards={sheetHazards(content.lines, STANDARD_LIBRARY)}
      />
    );
    expect(container.textContent).toContain('Contains lead: Lead is poisonous to breathe in or swallow');
  });
});
