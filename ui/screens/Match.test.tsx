// @vitest-environment jsdom
import { mockIPC } from '@tauri-apps/api/mocks';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Access, Revision } from '../api';
import { STANDARD_LIBRARY, type RecipeContent, type RecipeLine } from '../chemistry';
import type { OnHandContent } from '../onHand';
import { Match } from './Match';
import { OnHandLists } from './OnHand';

const tenmoku: RecipeContent = {
  name: 'Tenmoku',
  type: 'glaze',
  notes: '',
  lines: [
    { material: 'Custer Spar', amount: '40' },
    { material: 'Silica', amount: '30' },
    { material: 'Whiting', amount: '18' },
    { material: 'Grolleg China Clay', amount: '12' },
    { material: 'Red Iron Oxide', amount: '10', addition: true },
    { material: 'Mason 6600 Black', amount: '1', addition: true }
  ]
};

const list = (materials: string[], collectionId = 'studio'): Revision<OnHandContent> => ({
  recordId: 'oh-1',
  revisionId: 'ohv-1',
  number: 1,
  savedAt: 1,
  collectionId,
  content: { materials }
});

const SHELF = list(['EPK Kaolin', 'Minspar 200', 'Red Iron Oxide', 'Silica', 'Talc', 'Whiting']);

const select = (label: string) => screen.getByLabelText(label) as HTMLSelectElement;

describe('matching a recipe with what is on hand', () => {
  it('makes it again from the list, says what is not on hand, and works it out again without a material', async () => {
    const onSaveNew = vi.fn<(content: RecipeContent) => Promise<void>>(() => Promise.resolve());
    render(
      <Match
        recipe={tenmoku}
        library={STANDARD_LIBRARY}
        lists={[SHELF]}
        collection={null}
        access={null}
        names={{}}
        onListSaved={() => {}}
        onSaveNew={onSaveNew}
        onClose={() => {}}
      />
    );
    expect(select('How the match uses Silica').value).toBe('may');
    fireEvent.click(screen.getByRole('button', { name: 'Match' }));
    let result = await screen.findByRole('region', { name: 'Matched' });
    expect(within(result).getByRole('list', { name: 'What changed' }).textContent).toContain('Custer Spar 40 → 0');
    const watch = within(result).getByRole('list', { name: 'What to watch for' });
    expect(watch.firstElementChild!.textContent).toBe('Not on hand, and kept as it is: Mason 6600 Black.');
    expect(watch.lastElementChild!.textContent).toBe('This matches the fired oxides only: test a small batch first.');

    // Any material the match uses can be left out, and it is worked out again without it.
    fireEvent.click(within(result).getByRole('button', { name: 'Leave Minspar 200 out' }));
    await waitFor(() => expect(select('How the match uses Minspar 200').value).toBe('out'));
    result = await screen.findByRole('region', { name: 'Matched' });
    expect(within(result).queryByRole('rowheader', { name: 'Minspar 200' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Save as a new recipe' }));
    const saved = onSaveNew.mock.calls[0][0];
    expect(saved.name).toBe('Tenmoku, matched');
    expect(saved.lines.slice(-2)).toEqual(tenmoku.lines.slice(-2));
    expect(saved.lines.some((line: RecipeLine) => line.material === 'Custer Spar')).toBe(false);
  });

  it('adds the recipe’s materials to the list, and saves the list for whoever may change it', async () => {
    const saves: Record<string, unknown>[] = [];
    mockIPC((cmd, args) => {
      if (cmd === 'save_record') {
        saves.push(args as Record<string, unknown>);
        return { ...SHELF, revisionId: 'ohv-2', number: 2, content: (args as { content: unknown }).content };
      }
      return null;
    });
    const onListSaved = vi.fn();
    render(
      <Match
        recipe={tenmoku}
        library={STANDARD_LIBRARY}
        lists={[list(['Silica', 'Whiting'])]}
        collection={null}
        access={null}
        names={{}}
        onListSaved={onListSaved}
        onClose={() => {}}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add the materials in this recipe' }));
    expect(screen.getByText(/^The match uses the list as it is here/)).toBeTruthy();
    expect(select('How the match uses Custer Spar').value).toBe('may');
    // A stain Glaze Vault does not know is on the list, but the match cannot use it.
    expect(select('How the match uses Mason 6600 Black').disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Take Whiting off the list' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save the list' }));
    await waitFor(() => expect(onListSaved).toHaveBeenCalled());
    expect(saves[0]).toMatchObject({
      kind: 'onhand',
      parent: 'ohv-1',
      content: { materials: ['Custer Spar', 'Grolleg China Clay', 'Mason 6600 Black', 'Red Iron Oxide', 'Silica'] }
    });
    expect(screen.getByRole('status').textContent).toBe('On hand saved.');
  });

  it('in a team, keeps what someone who may not change the list adds to this match', () => {
    const access: Access = {
      team: true,
      me: { id: 'ben', name: 'Ben', admin: false, mustSetPassword: false },
      collections: [
        {
          id: 'studio',
          name: 'Studio',
          owner: null,
          role: 'chemist',
          changes: [],
          export: true,
          print: true,
          chemistry: true,
          manage: false
        }
      ]
    };
    render(
      <Match
        recipe={tenmoku}
        library={STANDARD_LIBRARY}
        lists={[SHELF]}
        collection="studio"
        access={access}
        names={{}}
        onListSaved={() => {}}
        onClose={() => {}}
      />
    );
    expect(select('On hand in').value).toBe('studio');
    expect(screen.queryByRole('button', { name: 'Take Silica off the list' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Add a material'), { target: { value: 'Custer Spar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to the list' }));
    expect(select('How the match uses Custer Spar').value).toBe('may');
    expect(screen.getByText('You may not change this list: what you add here is for this match only.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save the list' })).toBeNull();
  });
});

describe('the On hand list in Settings', () => {
  it('adds the materials the recipes use at once, and says which cannot be matched with', async () => {
    const saves: Record<string, unknown>[] = [];
    mockIPC((cmd, args) => {
      if (cmd === 'save_record') {
        saves.push(args as Record<string, unknown>);
        return { ...SHELF, recordId: 'oh-2', content: (args as { content: unknown }).content };
      }
      return null;
    });
    render(
      <OnHandLists
        lists={[]}
        access={null}
        names={{}}
        library={STANDARD_LIBRARY}
        used={['Silica', 'Whiting', 'CMC Gum']}
        onSaved={() => {}}
      />
    );
    expect(screen.getByText('Nothing on the list yet.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Add a material'), { target: { value: 'Talc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to the list' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add the materials your recipes use (3 not on it)' }));
    const listed = screen.getByRole('list', { name: 'On hand' });
    expect([...listed.children].map((li) => li.textContent)).toEqual([
      'CMC Gum · adds nothing once fired',
      'Silica',
      'Talc',
      'Whiting'
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Save On hand' }));
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]).toMatchObject({
      kind: 'onhand',
      parent: null,
      content: { materials: ['CMC Gum', 'Silica', 'Talc', 'Whiting'] }
    });
    expect(await screen.findByText('On hand saved.')).toBeTruthy();
  });

  const editor: Access = {
    team: true,
    me: { id: 'ana', name: 'Ana', admin: false, mustSetPassword: false },
    collections: [
      {
        id: 'studio',
        name: 'Studio',
        owner: null,
        role: 'formulator',
        changes: ['recipe', 'onhand'],
        export: true,
        print: true,
        chemistry: true,
        manage: false
      },
      {
        id: 'weighing',
        name: 'Weighing',
        owner: null,
        role: 'role:weigher',
        changes: [],
        export: false,
        print: true,
        chemistry: false,
        manage: false
      }
    ]
  };
  const settings = (lists: Revision<OnHandContent>[], onSaved = () => {}) => (
    <OnHandLists lists={lists} access={editor} names={{}} library={STANDARD_LIBRARY} used={[]} onSaved={onSaved} />
  );
  const listed = () => [...screen.getByRole('list', { name: 'On hand' }).children].map((li) => li.textContent);

  it('shows a newer revision a sync brings, and saves changes after the revision they started from', async () => {
    const saves: Record<string, unknown>[] = [];
    mockIPC((cmd, args) => {
      if (cmd === 'save_record') {
        saves.push(args as Record<string, unknown>);
        return { ...SHELF, revisionId: 'ohv-3', content: (args as { content: unknown }).content };
      }
      return null;
    });
    const first = list(['Silica']);
    const { rerender } = render(settings([first]));
    // Nothing changed here: the pulled revision shows at once.
    const pulled = { ...first, revisionId: 'ohv-2', number: 2, content: { materials: ['Silica', 'Talc'] } };
    rerender(settings([pulled]));
    expect(listed()).toEqual(['Silica', 'Talc']);
    // Changed here, then another pulled: what is here stays, and saving after its own makes a fork, not a loss.
    fireEvent.change(screen.getByLabelText('Add a material'), { target: { value: 'Whiting' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to the list' }));
    rerender(settings([{ ...pulled, revisionId: 'ohv-9', number: 3, content: { materials: ['Frit'] } }]));
    expect(listed()).toEqual(['Silica', 'Talc', 'Whiting']);
    fireEvent.click(screen.getByRole('button', { name: 'Save On hand' }));
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]).toMatchObject({ parent: 'ohv-2', content: { materials: ['Silica', 'Talc', 'Whiting'] } });
  });

  it('takes a second list of the collection into the first, and keeps them as one when saved', async () => {
    const calls: [string, Record<string, unknown>][] = [];
    mockIPC((cmd, args) => {
      calls.push([cmd, args as Record<string, unknown>]);
      const content = (args as { content?: unknown }).content;
      if (cmd === 'save_record') return { ...SHELF, revisionId: 'ohv-3', content };
      if (cmd === 'delete_record') return { ...SHELF, recordId: 'oh-2', deleted: true };
      return null;
    });
    const onSaved = vi.fn();
    const theirs = { ...list(['Talc', 'Quartz']), recordId: 'oh-2', revisionId: 'oh2v-1' };
    render(settings([list(['Silica', 'Whiting']), theirs], onSaved));
    expect(screen.getByText(/This collection has 2 On hand lists, made on different computers/)).toBeTruthy();
    // Quartz is Silica: once.
    expect(listed()).toEqual(['Silica', 'Talc', 'Whiting']);
    fireEvent.click(screen.getByRole('button', { name: 'Save On hand' }));
    expect(await screen.findByText('On hand saved, as one list.')).toBeTruthy();
    const writes = calls.filter(([cmd]) => cmd === 'save_record' || cmd === 'delete_record');
    expect(writes.map(([cmd]) => cmd)).toEqual(['save_record', 'delete_record']);
    expect(writes[0][1]).toMatchObject({ parent: 'ohv-1', content: { materials: ['Silica', 'Talc', 'Whiting'] } });
    expect(writes[1][1]).toMatchObject({ kind: 'onhand', newest: 'oh2v-1' });
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ revisionId: 'ohv-3' }), ['oh-2']);
  });

  it('adds nothing while the list is being saved, and lists only collections whose chemistry is read', async () => {
    let finish: (value: unknown) => void = () => {};
    mockIPC((cmd, args) =>
      cmd === 'save_record'
        ? new Promise((done) => (finish = () => done({ ...SHELF, content: (args as { content: unknown }).content })))
        : null
    );
    render(settings([list(['Silica'])]));
    expect([...select('On hand in').options].map((o) => o.value)).toEqual(['studio']);
    fireEvent.change(screen.getByLabelText('Add a material'), { target: { value: 'Talc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to the list' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save On hand' }));
    await waitFor(() => expect((screen.getByLabelText('Add a material') as HTMLInputElement).disabled).toBe(true));
    expect(screen.queryByRole('button', { name: 'Take Silica off the list' })).toBeNull();
    finish(null);
    expect(await screen.findByText('On hand saved.')).toBeTruthy();
    expect((screen.getByLabelText('Add a material') as HTMLInputElement).disabled).toBe(false);
  });
});
