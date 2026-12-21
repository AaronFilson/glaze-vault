// @vitest-environment jsdom
import { mockIPC } from '@tauri-apps/api/mocks';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RecipeHead } from '../api';
import type { BatchSheet } from '../batch';
import { STANDARD_LIBRARY, type RecipeContent } from '../chemistry';
import { SwapAcross } from './SwapAcross';

vi.setConfig({ testTimeout: 30_000 });

const head = (n: number, name: string, lines: [string, string][], more: Partial<RecipeHead> = {}): RecipeHead => ({
  recordId: `record-${n}`,
  revisionId: `revision-${n}`,
  number: 2,
  savedAt: 0,
  content: { name, type: 'glaze', notes: '', lines: lines.map(([material, amount]) => ({ material, amount })) },
  ...more
});

const tenmoku = head(1, 'Tenmoku', [
  ['Custer Spar', '40'],
  ['Silica', '30'],
  ['Whiting', '18'],
  ['Grolleg China Clay', '12']
]);
const leach = head(2, 'Leach 4321', [
  ['Custer', '40'],
  ['Silica', '30'],
  ['Whiting', '25'],
  ['Grolleg China Clay', '10']
]);
const celadon = head(3, 'Celadon', [
  ['Custer Spar', '25'],
  ['Silica', '35'],
  ['Whiting', '20'],
  ['Grolleg China Clay', '20']
]);
const clear = head(4, 'Clear', [
  ['Ferro Frit 3134', '80'],
  ['Grolleg China Clay', '20']
]);
const sheet: BatchSheet = {
  recordId: 'sheet-1',
  revisionId: 'sheet-revision-1',
  number: 1,
  savedAt: 0,
  content: { ...tenmoku.content, name: 'Tenmoku sheet', recipe: 'record-1', recipeNumber: 2 }
};

/** The fake core: save_records saves each as its record's next revision. */
function fakeSaves() {
  const saved: [string | null, RecipeContent][][] = [];
  mockIPC((cmd, args) => {
    if (cmd !== 'save_records') return null;
    const revisions = (args as { revisions: [string, RecipeContent][] }).revisions;
    saved.push(revisions);
    return revisions.map(([parent, content]) => {
      const n = Number(parent.replace('revision-', ''));
      return { recordId: `record-${n}`, revisionId: `revision-${n}-3`, number: 3, savedAt: 1, content };
    });
  });
  return saved;
}

const show = (props: Partial<Parameters<typeof SwapAcross>[0]> = {}) => {
  const onSaved = vi.fn<(saved: RecipeHead[]) => void>();
  render(
    <SwapAcross
      recipes={[tenmoku, leach, celadon, clear]}
      library={STANDARD_LIBRARY}
      access={null}
      sheets={[sheet]}
      from="Custer Spar"
      unsaved={null}
      onSaved={onSaved}
      onOpen={() => {}}
      onClose={() => {}}
      {...props}
    />
  );
  return onSaved;
};

const table = () => screen.getByRole('table');
const row = (name: string) => within(table()).getByText(name).closest('tr')!;

describe('swapping a material in every recipe', () => {
  it('finds every recipe that uses it, by any of its names, and swaps them all gram for gram in one save', async () => {
    const saved = fakeSaves();
    const onSaved = show();
    expect(screen.getByRole('heading', { name: 'Recipes that use Custer Spar (3)' })).toBeTruthy();
    expect(screen.queryByText('Clear')).toBeNull();
    expect((screen.getByLabelText('In place of Custer Spar') as HTMLSelectElement).value).toBe('G-200 EU Feldspar');
    fireEvent.click(screen.getByLabelText('Gram for gram'));
    fireEvent.click(screen.getByRole('button', { name: 'Work them out' }));
    await screen.findByRole('button', { name: 'Save 3 recipes' });
    await vi.waitFor(() => expect(within(row('Celadon')).getByText('Swapped gram for gram')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Save 3 recipes' }));
    const summary = await screen.findByRole('region', { name: 'Saved' });
    expect(saved).toHaveLength(1);
    expect(saved[0].map(([parent]) => parent)).toEqual(['revision-1', 'revision-2', 'revision-3']);
    expect(saved[0][1][1].lines[0]).toEqual({ material: 'G-200 EU Feldspar', amount: '40' });
    expect(onSaved.mock.calls[0][0]).toHaveLength(3);
    expect(within(summary).getByRole('status').textContent).toBe(
      'Saved 3 recipes with G-200 EU Feldspar in place of Custer Spar, each as a new revision.'
    );
    expect(within(summary).getByRole('list', { name: 'To test fire' }).textContent).toContain('Leach 4321');
    expect(within(summary).getByRole('list', { name: 'Batch sheets now behind' }).textContent).toBe('Tenmoku sheet (Tenmoku)');
  });

  it('leaves out a recipe changed on another computer after it was worked out, rather than save over it', async () => {
    const saved = fakeSaves();
    const props = {
      library: STANDARD_LIBRARY,
      access: null,
      sheets: [],
      from: 'Custer Spar',
      unsaved: null,
      onSaved: () => {},
      onOpen: () => {},
      onClose: () => {}
    };
    const { rerender } = render(<SwapAcross {...props} recipes={[tenmoku, leach, celadon, clear]} />);
    fireEvent.click(screen.getByLabelText('Gram for gram'));
    fireEvent.click(screen.getByRole('button', { name: 'Work them out' }));
    await vi.waitFor(() => expect(within(row('Celadon')).getByText('Swapped gram for gram')).toBeTruthy());
    // A sync brings someone else's revision of Tenmoku.
    const theirs = { ...tenmoku, revisionId: 'revision-1-theirs', number: 3 };
    rerender(<SwapAcross {...props} recipes={[theirs, leach, celadon, clear]} />);
    const changed = 'It changed on another computer after it was worked out: work them out again.';
    expect(within(row('Tenmoku')).getByText(changed)).toBeTruthy();
    expect(within(row('Tenmoku')).queryByRole('button', { name: 'Look at Tenmoku' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save 2 recipes' }));
    const summary = await screen.findByRole('region', { name: 'Saved' });
    expect(saved[0].map(([parent]) => parent)).toEqual(['revision-2', 'revision-3']);
    expect(within(summary).getByRole('list', { name: 'Left out' }).textContent).toBe(`Tenmoku: ${changed}`);
  });

  it('leaves out a recipe someone is changing on another computer, saying who', async () => {
    const saved: [string, RecipeContent][][] = [];
    mockIPC((cmd, args) => {
      if (cmd === 'sync_status') return { replica: true };
      if (cmd === 'checkouts') {
        return [
          { record: 'record-2', person: 'sam', name: 'Sam', mine: false, since: 0, expires: 0 },
          { record: 'record-3', person: 'me', name: 'Me', mine: true, since: 0, expires: 0 }
        ];
      }
      if (cmd !== 'save_records') return null;
      const revisions = (args as { revisions: [string, RecipeContent][] }).revisions;
      saved.push(revisions);
      return revisions.map(([parent, content]) => ({
        recordId: parent.replace('revision', 'record'),
        revisionId: `${parent}-3`,
        number: 3,
        savedAt: 1,
        content
      }));
    });
    show();
    const held = 'Sam is changing it on another computer: swap it once they are done.';
    expect(await within(row('Leach 4321')).findByText(held)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Gram for gram'));
    fireEvent.click(screen.getByRole('button', { name: 'Work them out' }));
    await vi.waitFor(() => expect(within(row('Celadon')).getByText('Swapped gram for gram')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Save 2 recipes' }));
    const summary = await screen.findByRole('region', { name: 'Saved' });
    expect(saved[0].map(([parent]) => parent)).toEqual(['revision-1', 'revision-3']);
    expect(within(summary).getByRole('list', { name: 'Left out' }).textContent).toBe(`Leach 4321: ${held}`);
  });

  it('asks about an oxide left short in each recipe, and leaves out one whose question is not answered', async () => {
    const saved = fakeSaves();
    show();
    fireEvent.change(screen.getByLabelText('In place of Custer Spar'), {
      target: { value: 'Potash Feldspar (Valentine Clays)' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Work them out' }));
    const questions = await screen.findByRole('region', { name: 'Bring back what Custer Spar gave' });
    await vi.waitFor(() => expect(within(questions).getAllByRole('heading', { level: 3 })).toHaveLength(3));
    expect(within(row('Tenmoku')).getByText('Asks about soda (Na₂O)')).toBeTruthy();
    // Nothing is answered to start with, so nothing is ready to save.
    expect((screen.getByRole('button', { name: 'Save 0 recipes' }) as HTMLButtonElement).disabled).toBe(true);
    const asked = (name: string) => within(questions).getByRole('heading', { name }).parentElement!;
    fireEvent.click(within(asked('Tenmoku')).getAllByRole('radio')[0]);
    fireEvent.click(within(asked('Leach 4321')).getAllByRole('radio')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Work out the 2 answered' }));
    await screen.findByRole('button', { name: 'Save 2 recipes' });
    await vi.waitFor(() => expect(within(row('Tenmoku')).getByText(/^Comes close to the old recipe|^As near|^Could come/)).toBeTruthy());
    // A result can be looked at before saving.
    fireEvent.click(screen.getByRole('button', { name: 'Look at Leach 4321' }));
    const look = screen.getByRole('region', { name: 'Leach 4321' });
    expect(within(look).getByRole('list', { name: 'What changed' }).textContent).toContain(
      'Potash Feldspar (Valentine Clays) in place of Custer'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save 2 recipes' }));
    const summary = await screen.findByRole('region', { name: 'Saved' });
    expect(saved[0]).toHaveLength(2);
    expect(within(summary).getByRole('list', { name: 'Left out' }).textContent).toBe(
      'Celadon: Its question was not answered.'
    );
  });

  it('answers every recipe short of an oxide alike', async () => {
    fakeSaves();
    show();
    fireEvent.change(screen.getByLabelText('In place of Custer Spar'), {
      target: { value: 'Potash Feldspar (Valentine Clays)' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Work them out' }));
    const questions = await screen.findByRole('region', { name: 'Bring back what Custer Spar gave' });
    await vi.waitFor(() => expect(within(questions).getAllByRole('heading', { level: 3 })).toHaveLength(3));
    const all = screen.getByLabelText('Every recipe short of soda (Na₂O)') as HTMLSelectElement;
    // Choosing is not answering: arrow keys go through the choices without answering them all.
    fireEvent.change(all, { target: { value: all.options[all.options.length - 1].value } });
    expect(screen.queryByRole('button', { name: 'Work out the 3 answered' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Answer them all' }));
    expect(screen.getByRole('button', { name: 'Work out the 3 answered' })).toBeTruthy();
    const left = within(questions).getAllByRole('radio', { checked: true }) as HTMLInputElement[];
    expect(left.map((radio) => radio.parentElement!.textContent)).toEqual(Array(3).fill(expect.stringMatching(/^Leave it out \(0\.0\d\d\)$/)));
  });

  it('leaves out the recipe open with changes not saved, and one this person may not change, saying why', () => {
    fakeSaves();
    show({ unsaved: 'record-2' });
    expect(within(row('Leach 4321')).getByText('It has changes not saved: save or discard them first.')).toBeTruthy();
    expect((screen.getByLabelText('Swap in Leach 4321') as HTMLInputElement).disabled).toBe(true);
  });

  it('chooses the material too, and says when no recipe uses it', () => {
    fakeSaves();
    show({ from: '' });
    expect((screen.getByRole('button', { name: 'Work them out' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Material to swap out'), { target: { value: 'Cornwall Stone' } });
    expect(screen.getByText('No recipe whose chemistry you read uses Cornwall Stone.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Material to swap out'), { target: { value: 'Ferro Frit 3134' } });
    expect(screen.getByRole('heading', { name: 'Recipes that use Ferro Frit 3134 (1)' })).toBeTruthy();
    // Not one the catalog has replaced, so nothing is chosen until one is.
    expect((screen.getByRole('button', { name: 'Work them out' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
