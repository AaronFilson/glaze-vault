import { describe, expect, it } from 'vitest';
import { amountOf, materialLibrary, STANDARD_LIBRARY, type RecipeContent } from './chemistry';
import { matchRows, setUpMatch, type MatchRow, type MatchSetup } from './match';
import { EMPTY_ON_HAND, onHand, onHandListFor, unusableWhy, withMaterials, withoutMaterial } from './onHand';
import { recipeWords } from './recipeWords';
import { problemWords, swappedLines } from './swap';
import { runSwap } from './swapRun';

const TENMOKU: RecipeContent = {
  name: 'Tenmoku',
  notes: '',
  type: 'glaze',
  lines: [
    { material: 'Custer', amount: '40' },
    { material: 'Silica', amount: '30' },
    { material: 'Whiting', amount: '18' },
    { material: 'Grolleg China Clay', amount: '12' },
    { material: 'Red Iron Oxide', amount: '10', addition: true },
    { material: 'Mason 6600 Black', amount: '1', addition: true }
  ]
};

const SHELF = ['Silica', 'Whiting', 'EPK Kaolin', 'Minspar 200', 'Red Iron Oxide', 'Talc'];

const setUp = (rows: MatchRow[], content = TENMOKU): MatchSetup => {
  const setup = setUpMatch(content, rows, STANDARD_LIBRARY);
  if ('problem' in setup) throw new Error(setup.problem);
  return setup;
};

const matched = (setup: MatchSetup) => {
  const outcome = runSwap({ step: 'match', job: setup.job, uncapped: [] });
  if (!('match' in outcome)) throw new Error(JSON.stringify(outcome));
  return outcome.match;
};

describe('On hand lists', () => {
  it('keeps each material once, as first written, in alphabetical order', () => {
    const list = withMaterials(EMPTY_ON_HAND, ['Whiting', ' silica ', 'Silica', '', 'EPK Kaolin']);
    expect(list.materials).toEqual(['EPK Kaolin', 'silica', 'Whiting']);
    expect(onHand(list, 'SILICA')).toBe(true);
    expect(withoutMaterial(list, 'Silica').materials).toEqual(['EPK Kaolin', 'Whiting']);
  });

  it('knows a material by any name it has: on the list once, and one row in a match', () => {
    const list = withMaterials(EMPTY_ON_HAND, ['Quartz', 'Silica', 'Whiting'], STANDARD_LIBRARY);
    expect(list.materials).toEqual(['Quartz', 'Whiting']);
    expect(onHand(list, 'Silica', STANDARD_LIBRARY)).toBe(true);
    expect(onHand(list, 'Silica')).toBe(false);
    // A list that has it twice, from before: one row, by the first name, and taken off by either.
    const twice = { materials: ['Quartz', 'Silica', 'Whiting'] };
    expect(matchRows(twice.materials, TENMOKU, STANDARD_LIBRARY).map((row) => row.name)).toEqual(['Quartz', 'Whiting']);
    expect(withoutMaterial(twice, 'Quartz', STANDARD_LIBRARY).materials).toEqual(['Whiting']);
  });

  it('says why a material on a list cannot be matched with', () => {
    expect(unusableWhy(STANDARD_LIBRARY, 'Unobtainium')).toBe('not a material Glaze Vault knows');
    expect(unusableWhy(STANDARD_LIBRARY, 'CMC Gum')).toBe('adds nothing once fired');
    expect(unusableWhy(STANDARD_LIBRARY, 'Silica')).toBeNull();
    // A person's own material is one Glaze Vault knows.
    const own = materialLibrary([
      {
        name: 'Our Spar',
        category: 'material',
        oxides: [
          { oxide: 'SiO2', percent: '68' },
          { oxide: 'Al2O3', percent: '19' },
          { oxide: 'K2O', percent: '13' }
        ],
        loi: '0',
        notes: ''
      }
    ]);
    expect(unusableWhy(own, 'Our Spar')).toBeNull();
  });

  it('matches a recipe with its own collection’s list, or else the newest it can open', () => {
    const lists = [{ collectionId: 'b' }, { collectionId: 'a' }];
    expect(onHandListFor(lists, 'a')).toBe(lists[1]);
    expect(onHandListFor(lists, 'c')).toBe(lists[0]);
    expect(onHandListFor([], 'a')).toBeNull();
  });
});

describe('matching with what is on hand', () => {
  it('starts a material with lead left out when the recipe has none, and keeps what was chosen', () => {
    const rows = matchRows(['Lead, White', 'Silica', 'Unobtainium'], TENMOKU, STANDARD_LIBRARY);
    expect(rows).toEqual([
      { name: 'Lead, White', use: 'out', lead: true, unusable: null },
      { name: 'Silica', use: 'may', lead: false, unusable: null },
      { name: 'Unobtainium', use: 'out', lead: false, unusable: 'not a material Glaze Vault knows' }
    ]);
    const leaded = { ...TENMOKU, lines: [...TENMOKU.lines, { material: 'Lead, White', amount: '5' }] };
    expect(matchRows(['Lead, White'], leaded, STANDARD_LIBRARY)[0].use).toBe('may');
    expect(matchRows(['Silica'], TENMOKU, STANDARD_LIBRARY, new Map([['silica', 'must']]))[0].use).toBe('must');
  });

  it('makes the recipe again from only the materials on hand, on its own total, additions as they were', () => {
    const setup = setUp(matchRows(SHELF, TENMOKU, STANDARD_LIBRARY));
    // The stain is not on hand, and the match does not touch it: the page says so.
    expect(setup.notOnHand).toEqual(['Mason 6600 Black']);
    const match = matched(setup);
    const lines = swappedLines(setup, match.materials);
    const base = lines.filter((line) => !line.addition);
    expect(base.every((line) => SHELF.includes(line.material))).toBe(true);
    expect(base.reduce((sum, line) => sum + amountOf(line.amount), 0)).toBeCloseTo(100, 5);
    expect(lines.slice(-2)).toEqual(TENMOKU.lines.slice(-2));
    const changes = match.changes.map(recipeWords);
    expect(changes).toContain('Custer Spar 40 → 0');
    expect(changes).toContain('Grolleg China Clay 12 → 0');
    expect(changes.some((change) => /^Minspar 200 [\d.]+, new$/.test(change))).toBe(true);
  });

  it('matches a material on two lines of the recipe as one, at both amounts', () => {
    const twice = {
      ...TENMOKU,
      lines: [{ material: 'Silica', amount: '20' }, { material: 'Quartz', amount: '10' }, ...TENMOKU.lines.slice(0, 1)]
    };
    const setup = setUp(matchRows(['Silica', 'Custer Spar'], twice, STANDARD_LIBRARY), twice);
    expect(setup.job.lines.map((line) => [line.line, line.amount])).toEqual([
      ['Silica', '30'],
      ['Custer', '40']
    ]);
  });

  it('keeps the recipe’s words for a material it has under another name, and keeps one it must use', () => {
    const shelf = ['Custer Spar', 'Silica', 'Whiting', 'EPK Kaolin', 'Talc'];
    const rows = matchRows(shelf, TENMOKU, STANDARD_LIBRARY, new Map([['Talc', 'must']]));
    const setup = setUp(rows);
    expect(setup.rowOf.Custer).toBe('Custer Spar');
    const lines = swappedLines(setup, matched(setup).materials);
    expect(lines.find((line) => line.material === 'Custer')?.amount).toBeTruthy();
    expect(amountOf(lines.find((line) => line.material === 'Talc')?.amount ?? '0')).toBeGreaterThan(0);
  });

  it('says when there is nothing to match with, or the recipe has a material it does not know', () => {
    expect(setUpMatch(TENMOKU, [], STANDARD_LIBRARY)).toEqual({
      problem: 'There are no materials on hand to match with: add the materials you have.'
    });
    const out = matchRows(['Silica'], TENMOKU, STANDARD_LIBRARY, new Map([['Silica', 'out']]));
    expect(setUpMatch(TENMOKU, out, STANDARD_LIBRARY)).toEqual({
      problem: 'Every material on hand is left out: let the match use some.'
    });
    const unknown = { ...TENMOKU, lines: [{ material: 'Mystery Spar', amount: '40' }, ...TENMOKU.lines] };
    expect(setUpMatch(unknown, matchRows(SHELF, unknown, STANDARD_LIBRARY), STANDARD_LIBRARY)).toEqual({
      problem: 'Mystery Spar is not a material Glaze Vault knows.'
    });
    const setup = setUp(matchRows(SHELF, TENMOKU, STANDARD_LIBRARY));
    const empty = runSwap({ step: 'match', job: { ...setup.job, shelf: [] }, uncapped: [] });
    expect('problem' in empty && problemWords(empty.problem)).toBe('There are no materials on hand to match with.');
  });
});
