// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RecipeHead } from '../api';
import { fakeCore, show } from './recipesTestKit';

// The whole screen renders in jsdom, with the materials list, so give it time on slow machines.
vi.setConfig({ testTimeout: 30_000 });

const tenmoku: RecipeHead = {
  recordId: 'record-2',
  revisionId: 'revision-2',
  number: 1,
  savedAt: Date.UTC(2026, 9, 2),
  content: {
    name: 'Tenmoku',
    type: 'glaze',
    cone: '10',
    notes: '',
    lines: [
      { material: 'Custer Spar', amount: '40' },
      { material: 'Silica', amount: '30' },
      { material: 'Whiting', amount: '18' },
      { material: 'Grolleg China Clay', amount: '12' }
    ]
  }
};

describe('matching with what is on hand (ADR 41, stage 4)', () => {
  it('opens beside Fit, matches with the list, and puts the matched recipe in the editor', async () => {
    fakeCore({
      recipes: [tenmoku],
      onHand: [
        {
          recordId: 'on-hand-1',
          revisionId: 'on-hand-revision-1',
          number: 1,
          savedAt: 1,
          collectionId: 'collection-1',
          content: { materials: ['EPK Kaolin', 'Minspar 200', 'Silica', 'Whiting'] }
        }
      ]
    });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Tenmoku' }));
    fireEvent.click(screen.getByRole('button', { name: 'Match with what I have…' }));
    expect(screen.getByRole('heading', { name: 'Match Tenmoku with what is on hand' })).toBeTruthy();
    expect((screen.getByLabelText('How the match uses Minspar 200') as HTMLSelectElement).value).toBe('may');
    fireEvent.click(screen.getByRole('button', { name: 'Match' }));
    const result = await screen.findByRole('region', { name: 'Matched' });
    fireEvent.click(within(result).getByRole('button', { name: 'Use the matched recipe' }));
    const field = (n: number) => screen.queryByLabelText(`Material ${n}`) as HTMLInputElement | null;
    const materials = [1, 2, 3, 4].map((n) => field(n)?.value);
    expect(materials.filter(Boolean).sort()).toEqual(['EPK Kaolin', 'Minspar 200', 'Silica', 'Whiting']);
  });

  it('keeps the list in Settings, under On hand', async () => {
    fakeCore({ recipes: [tenmoku] });
    show();
    await screen.findByRole('button', { name: 'Tenmoku' });
    fireEvent.click(screen.getByRole('button', { name: /Settings/ }));
    const section = await screen.findByRole('region', { name: 'On hand' });
    expect(within(section).getByText('Nothing on the list yet.')).toBeTruthy();
    expect(
      within(section).getByRole('button', { name: 'Add the materials your recipes use (4 not on it)' })
    ).toBeTruthy();
  });
});
