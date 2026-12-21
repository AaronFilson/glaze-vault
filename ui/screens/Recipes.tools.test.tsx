// @vitest-environment jsdom
// How the recipe tools (ADR 41) sit in the Recipes screen: a sync while one is open, the list's filter
// around them, the tab marked, where a new recipe from one is saved, and a material renamed since a firing.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Access, MaterialHead, RecipeHead, VaultChanged } from '../api';
import type { Firing } from '../firing';
import { fakeCore, show, spar } from './recipesTestKit';

// The whole screen renders in jsdom, with the materials list, so give it time on slow machines.
vi.setConfig({ testTimeout: 30_000 });

const recipe = (n: number, name: string, lines: [string, string][], more: Partial<RecipeHead> = {}): RecipeHead => ({
  recordId: `record-${n}`,
  revisionId: `revision-${n}`,
  number: 1,
  savedAt: Date.UTC(2026, 9, n),
  content: { name, type: 'glaze', notes: '', lines: lines.map(([material, amount]) => ({ material, amount })) },
  ...more
});

const tenmoku = recipe(2, 'Tenmoku', [
  ['Custer Spar', '40'],
  ['Silica', '30'],
  ['Whiting', '18'],
  ['Grolleg China Clay', '12']
]);
const clear = recipe(3, 'Clear', [
  ['Ferro Frit 3134', '80'],
  ['Grolleg China Clay', '20']
]);

/** What the host's sync does when it brings changes: the screen reads everything again. */
function pull(core: ReturnType<typeof fakeCore>) {
  const listening = core.called('plugin:event|listen').find((c) => c.args.event === 'vault-changed');
  const changed: VaultChanged = { pulled: 1, fetched: 0 };
  const tauri = (window as unknown as { __TAURI_INTERNALS__: { runCallback: (id: number, data: unknown) => void } })
    .__TAURI_INTERNALS__;
  act(() => tauri.runCallback(listening!.args.handler as number, { event: 'vault-changed', id: 1, payload: changed }));
}

describe('the recipe tools in the Recipes screen', () => {
  it('starts a tool again, saying so, when a sync brings a newer revision of its recipe', async () => {
    const recipes = [tenmoku, clear];
    const core = fakeCore({ recipes });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Tenmoku' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Swap materials…' })[0]);
    const heading = screen.getByRole('heading', { name: 'Swap materials in Tenmoku' });
    // The view's heading has the keyboard's place, the button that opened it being gone.
    expect(document.activeElement).toBe(heading);
    fireEvent.click(screen.getByRole('button', { name: 'Swap gram for gram' }));
    await screen.findByRole('region', { name: 'Swapped' });
    // Someone else's revision: more silica, and iron.
    recipes[0] = {
      ...tenmoku,
      revisionId: 'revision-2-theirs',
      number: 2,
      content: {
        ...tenmoku.content,
        lines: tenmoku.content.lines.map((line) => (line.material === 'Silica' ? { ...line, amount: '35' } : line))
      }
    };
    pull(core);
    expect(await screen.findByText(/^A newer revision of this recipe came from another computer/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Swapped' })).toBeNull();
  });

  it('keeps the list’s Needs a look filter while a tool is open, and marks the tab it opened from', async () => {
    fakeCore({ recipes: [tenmoku, clear] });
    show();
    fireEvent.click(await screen.findByLabelText('Needs a look (1)'));
    const list = screen.getByRole('navigation', { name: 'Recipes' });
    expect(within(list).queryByRole('button', { name: 'Clear' })).toBeNull();
    fireEvent.click(within(list).getByRole('button', { name: 'Tenmoku' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Swap materials…' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect((screen.getByLabelText('Needs a look (1)') as HTMLInputElement).checked).toBe(true);
    const after = screen.getByRole('navigation', { name: 'Recipes' });
    expect(within(after).queryByRole('button', { name: 'Clear' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Materials' }));
    fireEvent.click(await screen.findByRole('button', { name: 'In every recipe…' }));
    expect(screen.getByRole('heading', { name: 'Swap a material in every recipe' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Materials' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: 'Recipes' }).getAttribute('aria-current')).toBeNull();
  });

  it('keeps the filter to untick when the list it cut comes down to one recipe', async () => {
    const core = fakeCore({ recipes: [tenmoku, clear] });
    show();
    fireEvent.click(await screen.findByLabelText('Needs a look (1)'));
    const list = screen.getByRole('navigation', { name: 'Recipes' });
    fireEvent.click(within(list).getByRole('button', { name: 'Tenmoku' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete…' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(core.called('delete_record')).toHaveLength(1));
    expect(await within(list).findByText('No recipe needs a look.')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Needs a look (0)'));
    expect(within(list).getByRole('button', { name: 'Clear' })).toBeTruthy();
  });

  it('saves a new recipe from a tool where recipes may be made, and lets a reader swap from the note', async () => {
    const access: Access = {
      team: true,
      me: { id: 'me', name: 'Me', admin: false, mustSetPassword: false },
      collections: [
        {
          id: 'shared',
          name: 'Shared',
          owner: null,
          role: 'role:materials',
          changes: ['material'],
          export: true,
          print: true,
          chemistry: true,
          manage: false
        },
        {
          id: 'private',
          name: 'Mine',
          owner: 'me',
          role: 'admin',
          changes: ['recipe', 'material', 'batch', 'firing', 'mix', 'limits', 'prices', 'onhand'],
          export: true,
          print: true,
          chemistry: true,
          manage: true
        }
      ]
    };
    const core = fakeCore({ recipes: [{ ...tenmoku, collectionId: 'shared' }], access });
    show();
    // Materials are to be saved in Shared, where this person may not make recipes.
    fireEvent.click(await screen.findByRole('button', { name: 'Materials' }));
    fireEvent.change(await screen.findByLabelText('Save in'), { target: { value: 'shared' } });
    fireEvent.click(screen.getByRole('button', { name: 'Recipes' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tenmoku' }));
    // This person reads Tenmoku but may not change it: the note's swaps still open.
    const note = screen.getByRole('button', { name: 'Swap Custer Spar in every recipe…' }) as HTMLButtonElement;
    expect(note.disabled).toBe(false);
    const swap = screen.getAllByRole('button', { name: 'Swap materials…' }) as HTMLButtonElement[];
    expect(swap.every((button) => !button.disabled)).toBe(true);
    fireEvent.click(swap[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Swap gram for gram' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Save as a new recipe' }));
    await waitFor(() => expect(core.called('save_record')).toHaveLength(1));
    expect(core.called('save_record')[0].args.collection).toBe('private');
  });

  it('does not count a material renamed since the recipe was fired as a change', async () => {
    const renamed: MaterialHead = {
      ...spar,
      revisionId: 'material-revision-2',
      number: 2,
      content: { ...spar.content, name: 'Spar, lot 7 (potash)' }
    };
    const firedOn = (n: number, name: string): Firing => ({
      recordId: `firing-${n}`,
      revisionId: `firing-revision-${n}`,
      number: 1,
      savedAt: Date.UTC(2026, 9, 5),
      content: {
        recipe: `record-${n}`,
        recipeNumber: 1,
        recipeName: name,
        firedOn: '2026-10-05',
        notes: '',
        photos: []
      }
    });
    const before = recipe(5, 'Spar glaze', [
      ['Spar, lot 7', '60'],
      ['Silica', '40']
    ]);
    const after = { ...before, revisionId: 'revision-5-b', number: 2 };
    after.content = {
      ...before.content,
      lines: [{ material: 'Spar, lot 7 (potash)', amount: '60' }, before.content.lines[1]]
    };
    // And one whose materials did change, to show the check has run.
    const swapped = {
      ...clear,
      revisionId: 'revision-3-b',
      number: 2,
      content: { ...clear.content, lines: [{ material: 'Ferro Frit 3124', amount: '80' }, clear.content.lines[1]] }
    };
    const core = fakeCore({
      recipes: [after, swapped],
      materials: [renamed],
      history: [before, after, clear, swapped, spar, renamed],
      firings: [firedOn(5, 'Spar glaze'), firedOn(3, 'Clear')]
    });
    show();
    const list = screen.getByRole('navigation', { name: 'Recipes' });
    expect(
      await within(list).findByRole('button', { name: 'Clear', description: 'Not fired since its materials changed' })
    ).toBeTruthy();
    const historyRead = () => core.called('record_history').some((c) => c.args.recordId === renamed.recordId);
    await waitFor(() => expect(historyRead()).toBe(true));
    await waitFor(() =>
      expect(within(list).getByRole('button', { name: 'Spar glaze' }).getAttribute('aria-describedby')).toBeNull()
    );
  });
});
