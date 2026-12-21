import { CODES, type Caution } from '@glazecalc/core/recipe';
import { describe, expect, it } from 'vitest';
import { materialLibrary, STANDARD_LIBRARY, type MaterialContent, type RecipeContent } from './chemistry';
import { hasWords, recipeWords, suppliesWords } from './recipeWords';
import {
  BODY_CAUTION,
  cautionsFor,
  firstSwaps,
  nearWords,
  problemWords,
  setUpSwap,
  swappedLines,
  swapRows,
  triesOf,
  type SwapSetup
} from './swap';
import { runSwap } from './swapRun';

const recipe = (lines: [string, string, boolean?][], more: Partial<RecipeContent> = {}): RecipeContent => ({
  name: 'Test',
  notes: '',
  type: 'glaze',
  lines: lines.map(([material, amount, addition]) => ({ material, amount, ...(addition ? { addition } : {}) })),
  ...more
});

const TENMOKU = recipe([
  ['Custer', '40'],
  ['Silica', '30'],
  ['Whiting', '18'],
  ['Grolleg China Clay', '12'],
  ['Red Iron Oxide', '10', true]
]);

const setUp = (content: RecipeContent, chosen: [number, string][], library = STANDARD_LIBRARY): SwapSetup => {
  const setup = setUpSwap(content, new Map(chosen), library);
  if ('problem' in setup) throw new Error(setup.problem);
  return setup;
};

describe('what each line can be swapped for', () => {
  it('offers an old material what its record names, the first chosen to start with, and nothing for the rest', () => {
    const rows = swapRows(TENMOKU, STANDARD_LIBRARY);
    expect(rows.map((row) => row.line.material)).toEqual(['Custer', 'Silica', 'Whiting', 'Grolleg China Clay', 'Red Iron Oxide']);
    expect(rows[0].old?.status).toBe('discontinued');
    expect(rows[0].old?.substitutes[0]).toMatchObject({ name: 'G-200 EU Feldspar', regions: ['US'], lead: false });
    expect(rows.slice(1).every((row) => row.old === null)).toBe(true);
    expect([...firstSwaps(rows)]).toEqual([[0, 'G-200 EU Feldspar']]);
  });

  it('offers what replaces an old material on each line that names it, by any name', () => {
    const rows = swapRows(
      recipe([
        ['Custer', '20'],
        ['Custer Spar', '20'],
        ['Silica', '30']
      ]),
      STANDARD_LIBRARY
    );
    expect(rows[0].old?.substitutes.length).toBeGreaterThan(0);
    expect(rows[1].old).toBe(rows[0].old);
    expect(rows[2].old).toBeNull();
  });

  it('offers a lead frit only in place of raw lead, and says it still has lead', () => {
    const [row] = swapRows(recipe([['Litharge', '60']]), STANDARD_LIBRARY);
    expect(row.old?.substitutes.map((s) => [s.name, s.lead])).toEqual([
      ['Lead Bisilicate Frit (Potclays 2261)', true],
      ['Lead Sesquisilicate Frit (Potclays 2262)', true]
    ]);
  });
});

describe('swapping', () => {
  it('swaps gram for gram, keeping the other lines as the recipe words them and the additions at their amounts', () => {
    const setup = setUp(TENMOKU, [
      [0, 'G-200 EU Feldspar'],
      [4, 'Yellow Iron Oxide']
    ]);
    expect(setup.swaps).toEqual([
      { from: 'Custer', to: 'G-200 EU Feldspar' },
      { from: 'Red Iron Oxide', to: 'Yellow Iron Oxide' }
    ]);
    const outcome = runSwap({ step: 'gram', job: setup.job });
    if (!('materials' in outcome)) throw new Error(JSON.stringify(outcome));
    expect(swappedLines(setup, outcome.materials)).toEqual([
      { material: 'G-200 EU Feldspar', amount: '40' },
      { material: 'Silica', amount: '30' },
      { material: 'Whiting', amount: '18' },
      { material: 'Grolleg China Clay', amount: '12' },
      { material: 'Yellow Iron Oxide', amount: '10', addition: true }
    ]);
  });

  it('keeps each line in its place and its amount as typed, with what was kept out where it was', () => {
    const setup = setUp(
      recipe([
        ['Custer', '40'],
        ['Bentonite', '2', true],
        ['Silica', '30.0'],
        ['Epsom Salts', ''],
        ['Whiting', '12,5'],
        ['Grolleg China Clay', '15.5']
      ]),
      [[0, 'G-200 EU Feldspar']]
    );
    const outcome = runSwap({ step: 'gram', job: setup.job });
    if (!('materials' in outcome)) throw new Error(JSON.stringify(outcome));
    expect(swappedLines(setup, outcome.materials)).toEqual([
      { material: 'G-200 EU Feldspar', amount: '40' },
      { material: 'Bentonite', amount: '2', addition: true },
      { material: 'Silica', amount: '30.0' },
      { material: 'Epsom Salts', amount: '' },
      { material: 'Whiting', amount: '12,5' },
      { material: 'Grolleg China Clay', amount: '15.5' }
    ]);
  });

  it('gives Suggest amounts the additions, for the cautions that read colors', () => {
    const content = recipe([
      ['Ferro Frit 3134', '25'],
      ['G-200 EU Feldspar', '25'],
      ['Silica', '25'],
      ['Whiting', '10'],
      ['Grolleg China Clay', '15'],
      ['Chromium Oxide', '2', true]
    ]);
    const setup = setUp(content, [[0, 'Zinc Frit 32.22 (Keramikos)']]);
    expect(setup.job.additives?.map((a) => a.line)).toEqual(['Chromium Oxide']);
    const answers = { bringIn: [], tries: [], avoid: [], uncapped: [] };
    const outcome = runSwap({ step: 'suggest', job: setup.job, answers });
    if (!('suggestion' in outcome)) throw new Error(JSON.stringify(outcome));
    expect(outcome.suggestion.cautions.map((c) => c.check)).toContain('zinc-chrome');
  });

  it('adds a material swapped in to the same one already in the recipe', () => {
    const setup = setUp(
      recipe([
        ['Custer Spar', '20'],
        ['G-200 EU Feldspar', '20'],
        ['Silica', '30']
      ]),
      [[0, 'G-200 EU Feldspar']]
    );
    const outcome = runSwap({ step: 'gram', job: setup.job });
    if (!('materials' in outcome)) throw new Error(JSON.stringify(outcome));
    expect(swappedLines(setup, outcome.materials)).toEqual([
      { material: 'G-200 EU Feldspar', amount: '40' },
      { material: 'Silica', amount: '30' }
    ]);
  });

  it('asks what should bring back an oxide that comes out short, then suggests amounts and says what changed', () => {
    const setup = setUp(TENMOKU, [[0, 'Potash Feldspar (Valentine Clays)']]);
    const planned = runSwap({ step: 'plan', job: setup.job });
    if (!('plan' in planned)) throw new Error(JSON.stringify(planned));
    const [short] = planned.plan.shortfalls;
    expect(short).toMatchObject({ oxide: 'Na2O', from: ['Custer Spar'], instead: ['Potash Feldspar (Valentine Clays)'] });
    expect(short.choices.length).toBeGreaterThan(0);
    // Nothing with lead is offered for it, nor a mineral as a formula, which nobody sells.
    expect(setup.job.standard.some((r) => /lead/i.test(r.name))).toBe(false);
    expect(setup.job.standard.some((r) => /theoretical/i.test(r.name))).toBe(false);

    const bringIn = setup.job.standard.filter((r) => r.name === short.choices[0].name);
    const outcome = runSwap({ step: 'suggest', job: setup.job, answers: { bringIn, tries: [], avoid: [], uncapped: [] } });
    if (!('suggestion' in outcome)) throw new Error(JSON.stringify(outcome));
    const lines = swappedLines(setup, outcome.suggestion.materials);
    expect(lines[0]).toEqual({ material: 'Potash Feldspar (Valentine Clays)', amount: '40' });
    expect(lines.some((l) => l.material === short.choices[0].name)).toBe(true);
    expect(lines[lines.length - 1]).toEqual({ material: 'Red Iron Oxide', amount: '10', addition: true });
    expect(outcome.suggestion.changes.map(recipeWords)).toContain(`${String(short.choices[0].name)} 1.2, new`);
    expect(nearWords(outcome.suggestion)).toBe('Its fired oxides come close to the old recipe’s.');
  });

  it('swaps a material for a new lot of the person’s own, bringing the unity formula back', () => {
    const lot: MaterialContent = {
      name: 'Silica, lot 7',
      category: 'material',
      oxides: [
        { oxide: 'SiO2', percent: '96' },
        { oxide: 'Al2O3', percent: '3' },
        { oxide: 'Fe2O3', percent: '1' }
      ],
      loi: '0',
      notes: ''
    };
    const library = materialLibrary([lot]);
    const content = recipe([
      ['Custer Spar', '40'],
      ['Silica', '30'],
      ['Whiting', '18'],
      ['Grolleg China Clay', '12']
    ]);
    const setup = setUp(content, [[1, 'Silica, lot 7']], library);
    const outcome = runSwap({
      step: 'suggest',
      job: setup.job,
      answers: { bringIn: [], tries: [], avoid: [], uncapped: [] }
    });
    if (!('suggestion' in outcome)) throw new Error(JSON.stringify(outcome));
    const lines = swappedLines(setup, outcome.suggestion.materials);
    expect(lines.map((l) => l.material)).toEqual(['Custer Spar', 'Silica, lot 7', 'Whiting', 'Grolleg China Clay']);
    // A little more of the lot, which has less silica.
    expect(Number(lines[1].amount)).toBeGreaterThan(30);
  });

  it('says what is wrong with a material it does not know, or one with nothing once fired', () => {
    expect(setUpSwap(TENMOKU, new Map([[0, 'Moon dust']]), STANDARD_LIBRARY)).toEqual({
      problem: 'Moon dust is not a material Glaze Vault knows.'
    });
    expect(setUpSwap(TENMOKU, new Map([[1, 'CMC Gum']]), STANDARD_LIBRARY)).toEqual({
      problem: 'CMC Gum adds nothing once fired, so it cannot take the place of Silica.'
    });
    expect(triesOf(STANDARD_LIBRARY, ['Moon dust'])).toEqual({ problem: 'Moon dust is not a material Glaze Vault knows.' });
  });

  it('says why the core could not go on', () => {
    const setup = setUp(recipe([['Silica', '100']]), [[0, 'Grolleg China Clay']]);
    const outcome = runSwap({ step: 'suggest', job: setup.job, answers: { bringIn: [], tries: [], avoid: [], uncapped: [] } });
    if (!('problem' in outcome)) throw new Error(JSON.stringify(outcome));
    expect(problemWords(outcome.problem)).toBe(
      'The recipe has no flux, such as CaO, K₂O or Na₂O, so it has no unity formula to match.'
    );
  });
});

describe('a body', () => {
  it('keeps only the cautions that hold for a body', () => {
    const caution = (check: Caution['check']): Caution => ({ check, severity: 'caution', sentences: [] });
    const all = [caution('clay-high'), caution('expansion-rises'), caution('small-amount'), caution('many-materials')];
    expect(cautionsFor(all, false)).toEqual(all);
    expect(cautionsFor(all, true).map((c) => c.check)).toEqual(['expansion-rises', 'small-amount']);
    expect(BODY_CAUTION).toMatch(/throws, dries, shrinks or casts/);
    expect(setUp(recipe([['EPK Kaolin', '50'], ['Custer Spar', '50']], { type: 'clay body' }), []).body).toBe(true);
  });
});

describe('the core’s recipe messages in English', () => {
  it('has words for every caution, change and refusal the swaps, Replace lead and Solve can give', () => {
    const missing = CODES.filter((code) => /^(checks|pool|lead|shelf|solve)\./.test(code) && !hasWords(code));
    expect(missing).toEqual([]);
  });

  it('writes figures, names and counts', () => {
    expect(
      recipeWords({
        code: 'pool.changed',
        params: { name: 'Silica', from: { value: 30, places: 1, upTo: true }, to: { value: 29.2, places: 1 } }
      })
    ).toBe('Silica 30 → 29.2');
    expect(recipeWords({ code: 'checks.manyMaterials', params: { count: 9 } })).toMatch(/^This recipe has 9 base materials\./);
    expect(recipeWords({ code: 'checks.manyMaterials', params: { count: 1 } })).toMatch(/^This recipe has 1 base material\./);
    expect(recipeWords({ code: 'checks.alkali', params: { alkali: { value: 0.4, places: 2 } } })).toMatch(
      /soda and potash \(0\.40\)/
    );
  });

  it('says what a material does in a suggestion', () => {
    expect(
      suppliesWords([
        { oxide: 'K2O', share: 0.98 },
        { oxide: 'Na2O', share: 0.8 },
        { oxide: 'Al2O3', share: 0.594 },
        { oxide: 'SiO2', share: 0.4 }
      ])
    ).toBe('all the potash (K₂O), most of the soda (Na₂O) and 59% of the alumina (Al₂O₃)');
    expect(suppliesWords([])).toBe('a little of the whole');
  });
});
