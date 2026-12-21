import { describe, expect, it } from 'vitest';
import type { Access, RecipeHead } from './api';
import type { BatchSheet } from './batch';
import { materialLibrary, STANDARD_LIBRARY, type MaterialContent } from './chemistry';
import { leftOutWhy, materialsUsed, recipesUsing, sameMaterial, sheetsBehind, swapsOf } from './swapAcross';

const head = (recordId: string, lines: [string, string][], more: Partial<RecipeHead> = {}): RecipeHead => ({
  recordId,
  revisionId: `${recordId}-r`,
  number: 2,
  savedAt: 0,
  content: { name: recordId, notes: '', lines: lines.map(([material, amount]) => ({ material, amount })) },
  ...more
});

const A = head('A', [
  ['Custer Spar', '40'],
  ['Silica', '30']
]);
const B = head('B', [
  ['Custer', '20'],
  ['Whiting', '20']
]);
const C = head('C', [['Silica', '100']], { collectionId: 'other' });

const team = (changes: boolean, chemistry = true): Access =>
  ({
    team: true,
    collections: [
      { id: 'mine', name: 'Mine', changes: changes ? ['recipe'] : [], chemistry, print: true, export: true },
      { id: 'other', name: 'Other', changes: [], chemistry: false, print: true, export: true }
    ]
  }) as unknown as Access;

describe('the recipes that use a material', () => {
  it('finds a standard material by any of its names, but a person’s own only by its own', () => {
    expect(sameMaterial(STANDARD_LIBRARY, 'Custer', 'Custer Spar')).toBe(true);
    expect(sameMaterial(STANDARD_LIBRARY, 'Silica', 'Custer Spar')).toBe(false);
    const own: MaterialContent = { name: 'Custer Spar', category: 'material', oxides: [{ oxide: 'SiO2', percent: '70' }], loi: '0', notes: '' };
    expect(sameMaterial(materialLibrary([own]), 'Custer', 'Custer Spar')).toBe(false);
    expect(recipesUsing([A, B, C], STANDARD_LIBRARY, null, 'Custer Spar')).toEqual([A, B]);
    expect([...swapsOf(B.content, STANDARD_LIBRARY, 'Custer Spar', 'G-200 EU Feldspar')]).toEqual([[0, 'G-200 EU Feldspar']]);
  });

  it('only among those whose chemistry this person reads', () => {
    const inMine = { ...A, collectionId: 'mine' };
    expect(recipesUsing([inMine, C], STANDARD_LIBRARY, team(true), 'Silica')).toEqual([inMine]);
    expect(materialsUsed([inMine, C], team(true))).toEqual(['Custer Spar', 'Silica']);
  });

  it('says why one cannot be swapped now', () => {
    const inMine = { ...A, collectionId: 'mine' };
    expect(leftOutWhy(inMine, team(true), null)).toBeNull();
    expect(leftOutWhy(inMine, team(false), null)).toBe('You may not change it.');
    expect(leftOutWhy(inMine, team(true), 'A')).toBe('It has changes not saved: save or discard them first.');
    expect(leftOutWhy({ ...inMine, forks: [{} as never] }, team(true), null)).toBe(
      'Two versions of it wait to be settled: keep one first.'
    );
    // Being changed on another computer: the vault refuses to save it there.
    expect(leftOutWhy(inMine, team(true), null, new Map([['A', 'Sam']]))).toBe(
      'Sam is changing it on another computer: swap it once they are done.'
    );
  });

  it('names the batch sheets made from an earlier revision of those saved', () => {
    const sheet = (name: string, recipe: string, recipeNumber: number): BatchSheet =>
      ({ recordId: name, revisionId: name, number: 1, savedAt: 0, content: { name, recipe, recipeNumber, notes: '', lines: [] } }) as BatchSheet;
    const saved = [{ ...A, number: 3 }];
    expect(sheetsBehind([sheet('Sheet A', 'A', 2), sheet('Sheet B', 'B', 1), sheet('Sheet A3', 'A', 3)], saved).map((s) => s.content.name)).toEqual([
      'Sheet A'
    ]);
  });
});
