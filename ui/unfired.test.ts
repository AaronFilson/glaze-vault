import { describe, expect, it } from 'vitest';
import type { Firing } from './firing';
import { normalize, standardNamed } from './chemistry';
import { lastFirings, materialKeyOf, sameLines } from './unfired';

const firing = (recipe: string | null, recipeNumber: number | null, firedOn: string, body?: string): Firing => ({
  recordId: `firing-${recipe}-${recipeNumber}-${firedOn}`,
  revisionId: 'f',
  number: 1,
  savedAt: 0,
  content: {
    recipe,
    recipeNumber,
    recipeName: '',
    firedOn,
    notes: '',
    photos: [],
    ...(body ? { body: { recipe: body, name: 'Body' } } : {})
  }
});

describe('the last firing of each recipe', () => {
  it('is the latest revision fired, and the latest day it was', () => {
    const last = lastFirings([
      firing('a', 2, '2026-10-01'),
      firing('a', 3, '2026-09-01'),
      firing('a', 3, '2026-11-01'),
      firing('b', 1, '2026-08-01'),
      firing(null, null, '2026-08-01')
    ]);
    expect(last.get('a')).toEqual({ number: 3, firedOn: '2026-11-01' });
    expect(last.get('b')).toEqual({ number: 1, firedOn: '2026-08-01' });
    expect(last.size).toBe(2);
  });

  it('counts a glaze fired on a body for the glaze only: the body’s revision is not known', () => {
    expect([...lastFirings([firing('glaze', 1, '2026-08-01', 'body')]).keys()]).toEqual(['glaze']);
  });
});

describe('whether the materials changed', () => {
  it('compares materials and amounts in any order, by name and number', () => {
    const fired = [
      { material: 'Custer Spar', amount: '40' },
      { material: 'Silica', amount: '30' }
    ];
    expect(
      sameLines(fired, [
        { material: 'silica', amount: '30.0' },
        { material: 'Custer Spar', amount: '40' },
        { material: '', amount: '' }
      ])
    ).toBe(true);
    expect(sameLines(fired, [{ material: 'G-200 EU Feldspar', amount: '40' }, fired[1]])).toBe(false);
    expect(sameLines(fired, [{ material: 'Custer Spar', amount: '38' }, fired[1]])).toBe(false);
    expect(sameLines(fired, [fired[0], { ...fired[1], addition: true }])).toBe(false);
  });

  it('counts a material by another name as the same: an alias, or one of the person’s own renamed', () => {
    const own = [{ recordId: 'spar-record', content: { name: 'Spar, lot 7 (potash)' } }];
    const key = materialKeyOf(own, new Map([[normalize('Spar, lot 7'), 'spar-record']]), standardNamed);
    const fired = [
      { material: 'Spar, lot 7', amount: '40' },
      { material: 'EPK', amount: '20' }
    ];
    const renamed = [
      { material: 'Spar, lot 7 (potash)', amount: '40' },
      { material: 'EPK Kaolin', amount: '20' }
    ];
    expect(sameLines(fired, renamed)).toBe(false);
    expect(sameLines(fired, renamed, key)).toBe(true);
    expect(sameLines(fired, [renamed[0], { material: 'Grolleg China Clay', amount: '20' }], key)).toBe(false);
  });
});
