import { describe, expect, it } from 'vitest';
import {
  colorantOrAddition,
  materialLibrary,
  STANDARD_LIBRARY,
  type MaterialContent,
  type MaterialLibrary,
  type RecipeContent
} from './chemistry';
import {
  canReplaceLead,
  coneChange,
  colourClay,
  LEAD_CONES,
  leadHow,
  setUpLead,
  soldApart,
  startingCone,
  whereSold,
  type LeadSetup
} from './lead';
import { MOLAR_MASS } from '@glazecalc/catalog/host';
import { molesPerGram } from '@glazecalc/core/chemistry';
import { HOST } from './chemistryHost';
import { recipeWords } from './recipeWords';
import { offeredRecords, recordOf } from './swap';
import { runSwap, type SwapRecord } from './swapRun';

const recipe = (lines: [string, string, boolean?][], more: Partial<RecipeContent> = {}): RecipeContent => ({
  name: 'Old majolica',
  notes: '',
  type: 'glaze',
  lines: lines.map(([material, amount, addition]) => ({ material, amount, ...(addition ? { addition } : {}) })),
  ...more
});

const MAJOLICA = recipe([
  ['Lead Bisilicate Frit (Potclays 2261)', '80'],
  ['Grolleg China Clay', '20'],
  ['Tin Oxide', '8', true],
  ['Copper Carbonate', '3']
]);

const STANDARD = offeredRecords(STANDARD_LIBRARY);

const setUp = (content: RecipeContent, region = '', cone = '04'): LeadSetup => {
  const setup = setUpLead(content, STANDARD_LIBRARY, { region, cone, standard: STANDARD });
  if ('problem' in setup) throw new Error(setup.problem);
  return setup;
};

const record = (name: string): SwapRecord => {
  const found = recordOf(STANDARD_LIBRARY, name);
  if (!found || 'problem' in found) throw new Error(name);
  return found as SwapRecord;
};

describe('whether a recipe has lead to replace', () => {
  it('is a glaze with lead in its base', () => {
    expect(canReplaceLead(MAJOLICA, STANDARD_LIBRARY)).toBe(true);
    expect(canReplaceLead(recipe([['Ferro Frit 3134', '80'], ['EPK Kaolin', '20']]), STANDARD_LIBRARY)).toBe(false);
    // Lead only in an addition is said, but not replaced.
    const additionOnly = recipe([
      ['Ferro Frit 3134', '80'],
      ['EPK Kaolin', '20'],
      ['Litharge', '2', true]
    ]);
    expect(canReplaceLead(additionOnly, STANDARD_LIBRARY)).toBe(false);
    expect(canReplaceLead({ ...MAJOLICA, type: 'clay body' }, STANDARD_LIBRARY)).toBe(false);
    // With no amount, the lead is not there.
    expect(canReplaceLead(recipe([['Litharge', ''], ['EPK Kaolin', '20']]), STANDARD_LIBRARY)).toBe(false);
  });

  it('reads a colorant left in the base as an addition, by any name it is known by', () => {
    expect(colorantOrAddition(STANDARD_LIBRARY, 'Copper Carbonate')).toBe(true);
    expect(colorantOrAddition(STANDARD_LIBRARY, 'Tin Oxide')).toBe(true);
    expect(colorantOrAddition(STANDARD_LIBRARY, 'Flint')).toBe(false);
    expect(colorantOrAddition(STANDARD_LIBRARY, 'Ferro Frit 3134')).toBe(false);
    expect(colorantOrAddition(STANDARD_LIBRARY, 'Something else')).toBe(false);
    const own = materialLibrary([
      { name: 'Our Stain', category: 'colorant', oxides: [{ oxide: 'CoO', percent: '50' }], loi: '', notes: '' },
      { name: 'Our Frit', category: 'frit', oxides: [{ oxide: 'SiO2', percent: '60' }], loi: '', notes: '' }
    ]);
    expect(colorantOrAddition(own, 'our stain')).toBe(true);
    expect(colorantOrAddition(own, 'Our Frit')).toBe(false);
  });
});

describe('the firing', () => {
  it('offers cone 06 to 6, starting at the recipe’s cone or 04', () => {
    expect(LEAD_CONES[0].cone).toBe('06');
    expect(LEAD_CONES[LEAD_CONES.length - 1].cone).toBe('6');
    expect(LEAD_CONES.find((c) => c.cone === '04')?.celsius).toBeGreaterThan(1000);
    expect(startingCone(MAJOLICA)).toBe('04');
    expect(startingCone({ ...MAJOLICA, cone: '05' })).toBe('05');
    expect(startingCone({ ...MAJOLICA, cone: '05-03' })).toBe('05');
    expect(startingCone({ ...MAJOLICA, cone: '10' })).toBe('04');
  });

  it('gives the recipe the cone it was worked out for, unless its own already says it', () => {
    expect(coneChange(MAJOLICA, '04')).toBe('04');
    expect(coneChange({ ...MAJOLICA, cone: '04' }, '04')).toBeUndefined();
    expect(coneChange({ ...MAJOLICA, cone: '04-02' }, '04')).toBeUndefined();
    expect(coneChange({ ...MAJOLICA, cone: '10' }, '04')).toBe('04');
  });

  it('sets how hot the core works it out for', () => {
    const hotter = setUp(MAJOLICA, '', '6').job.celsius;
    expect(hotter).toBeGreaterThan(setUp(MAJOLICA).job.celsius);
  });
});

describe('where the materials are sold', () => {
  it('offers anywhere, and only the markets with a lead-free frit to build on', () => {
    const markets = whereSold(STANDARD);
    expect(markets[0]).toEqual({ region: '', label: 'Anywhere' });
    expect(markets.map((m) => m.label)).toEqual(expect.arrayContaining(['The US', 'The UK', 'The EU', 'Australia']));
    // The catalog lists no frit to build on as sold in Canada.
    expect(markets.some((m) => m.region === 'CA')).toBe(false);
  });

  it('says when the materials a rebuild brought in are not sold in one place, by market', () => {
    expect(soldApart([record('Ferro Frit 3124'), record('Wollastonite (NYAD 400)')])).toBeNull();
    expect(
      soldApart([
        record('Ferro Frit 3124'),
        record('Calcium Borate Frit (Potterycrafts P2954)'),
        record('Vibrantz Frit 90167'),
        record('Wollastonite (NYAD 400)')
      ])
    ).toBe(
      'Not all sold in one place: Calcium Borate Frit (Potterycrafts P2954) in the UK; Vibrantz Frit 90167 in the EU; ' +
        'Wollastonite (NYAD 400) in the US. Choose where you buy, under Materials sold in, to use only what is sold there.'
    );
  });
});

describe('setting up a replacement', () => {
  it('keeps additions and colorants as they are, and gives them to the core', () => {
    const setup = setUp(MAJOLICA, 'UK');
    expect(setup.job.lines.map((l) => l.line)).toEqual(['Lead Bisilicate Frit (Potclays 2261)', 'Grolleg China Clay']);
    expect(setup.kept.map((l) => l.material)).toEqual(['Tin Oxide', 'Copper Carbonate']);
    expect(setup.job.additives.map((a) => [a.line, a.amount])).toEqual([
      ['Tin Oxide', '8'],
      ['Copper Carbonate', '3']
    ]);
    expect(setup.job.region).toBe('UK');
    expect(setup.swaps).toEqual([]);
    expect(colourClay(setup.job)).toBe('Grolleg China Clay');
  });

  it('says what is wrong with a material Glaze Vault does not know', () => {
    const unknown = recipe([
      ['Litharge', '50'],
      ['Mystery clay', '50']
    ]);
    expect(setUpLead(unknown, STANDARD_LIBRARY, { region: '', cone: '04' })).toEqual({
      problem: 'Mystery clay is not a material Glaze Vault knows.'
    });
  });
});

describe('replacing the lead in the worker', () => {
  it('ranks the frits sold in a market, and rebuilds the glaze on one with materials sold there', () => {
    const setup = setUp(MAJOLICA, 'US');
    const found = runSwap({ step: 'bases', job: setup.job, mode: 'rebuild' });
    if (!('bases' in found)) throw new Error(JSON.stringify(found));
    expect(found.bases.length).toBeGreaterThan(0);
    expect(found.bases.length).toBeLessThanOrEqual(3);
    const sold = (name: unknown) => STANDARD.find((r) => r.name === name)?.region ?? [];
    for (const choice of found.bases) expect(sold(choice.name)).toContain('US');

    const outcome = runSwap({
      step: 'lead',
      job: setup.job,
      answers: { mode: 'rebuild', base: String(found.bases[0].id), tries: [], avoid: [], uncapped: [] }
    });
    if (!('replacement' in outcome)) throw new Error(JSON.stringify(outcome));
    const { materials, changes, cautions, report } = outcome.replacement;
    expect(materials.some((m) => m.name === found.bases[0].name)).toBe(true);
    expect(materials.some((m) => /Lead/.test(m.name))).toBe(false);
    // What it brings in is sold there; the recipe's own clay stays, wherever it is sold.
    const brought = materials.filter((m) => !setup.job.lines.some((l) => l.name === m.name));
    expect(brought.length).toBeGreaterThan(1);
    for (const m of brought) if (m.region?.length) expect(m.region).toContain('US');
    expect(materials.some((m) => m.line === 'Grolleg China Clay')).toBe(true);
    expect(changes.map(recipeWords)).toContain('Lead Bisilicate Frit (Potclays 2261) 80 → 0');
    // Copper in the additions turns bluer without lead.
    expect(cautions.some((c) => c.check === 'lead-copper')).toBe(true);
    expect(report).not.toBeNull();
  });

  it('keeps the colour on the frit and the recipe’s clay, 85 to 15', () => {
    const setup = setUp(MAJOLICA);
    const found = runSwap({ step: 'bases', job: setup.job, mode: 'colour' });
    if (!('bases' in found)) throw new Error(JSON.stringify(found));
    const base = found.bases[0];
    const outcome = runSwap({
      step: 'lead',
      job: setup.job,
      answers: { mode: 'colour', base: String(base.id), tries: [], avoid: [], uncapped: [] }
    });
    if (!('replacement' in outcome)) throw new Error(JSON.stringify(outcome));
    expect(outcome.replacement.materials.map((m) => [m.line, m.amount])).toEqual([
      [String(base.name), '85'],
      ['Grolleg China Clay', '15']
    ]);
    expect(outcome.replacement.report).toBeNull();
  });

  it('says so when the frit chosen is not among those offered', () => {
    const setup = setUp(MAJOLICA);
    const outcome = runSwap({
      step: 'lead',
      job: setup.job,
      answers: { mode: 'rebuild', base: 'uuid:not-a-frit', tries: [], avoid: [], uncapped: [] }
    });
    expect(outcome).toEqual({ problem: { code: 'no-frit', params: { base: 'uuid:not-a-frit' } } });
    expect(recipeWords({ code: 'no-frit' })).toMatch(/^That lead-free frit is not among the materials offered/);
  });
});

describe('the words', () => {
  it('says what was done as Glazecalc does', () => {
    expect(leadHow('rebuild', '04', 'Ferro Frit 3124', null)).toBe(
      'Lead replaced for cone 04 on Ferro Frit 3124: the old recipe’s silica and alumina kept, with boron and other fluxes doing lead’s work.'
    );
    expect(leadHow('colour', '04', 'Ferro Frit 3195', 'Grolleg China Clay')).toBe(
      'Lead replaced: the colorants carried onto a lead-free base of Ferro Frit 3195 and Grolleg China Clay, 85 to 15.'
    );
    const params = { percent: { value: 4, places: 0 }, base: 'Ferro Frit 3134' };
    expect(recipeWords({ code: 'lead.baseDoingLittle', params })).toBe(
      'The match uses only 4% of Ferro Frit 3134: at this firing the other materials do most of the melting, so the choice of base frit matters little here.'
    );
  });
});

describe('the person’s own materials in a rebuild', () => {
  const own = (
    name: string,
    more: Partial<MaterialContent>,
    oxides: [string, string][],
    loi = '0'
  ): MaterialContent => ({
    name,
    category: 'material',
    oxides: oxides.map(([oxide, percent]) => ({ oxide, percent })),
    loi,
    notes: '',
    ...more
  });
  const OUR_KAOLIN = own('Our Kaolin', { class: 'kaolin' }, [
    ['SiO2', '46.6'],
    ['Al2O3', '37.4'],
    ['Fe2O3', '0.7'],
    ['K2O', '1.6']
  ], '12.9');
  const rebuild = (content: RecipeContent, library: MaterialLibrary, region = 'UK') => {
    const standard = offeredRecords(library);
    const setup = setUpLead(content, library, { region, cone: '04', standard });
    if ('problem' in setup) throw new Error(setup.problem);
    const found = runSwap({ step: 'bases', job: setup.job, mode: 'rebuild' });
    if (!('bases' in found)) throw new Error(JSON.stringify(found));
    const outcome = runSwap({
      step: 'lead',
      job: setup.job,
      answers: { mode: 'rebuild', base: String(found.bases[0].id), tries: [], avoid: [], uncapped: [] }
    });
    if (!('replacement' in outcome)) throw new Error(JSON.stringify(outcome));
    return { base: String(found.bases[0].name), materials: outcome.replacement.materials };
  };

  it('are read as the core reads the catalog’s: their kind and their oxides', () => {
    const library = materialLibrary([
      OUR_KAOLIN,
      own('Our Lead Frit', { category: 'frit' }, [['PbO', '65'], ['SiO2', '33'], ['Al2O3', '2']]),
      own('Pond clay', {}, [['SiO2', '47'], ['Al2O3', '37']], '13')
    ]);
    const kaolin = recordOf(library, 'Our Kaolin') as SwapRecord;
    expect(kaolin.category).toBe('clay');
    expect(kaolin.fields?.find((f) => f.name === 'Al2O3')?.amount).toBeCloseTo(37.4, 1);
    const frit = recordOf(library, 'our lead frit') as SwapRecord;
    expect(frit.category).toBe('frit');
    expect(frit.fields?.find((f) => f.name === 'PbO')?.amount).toBeCloseTo(65, 1);
    // No class given: raw clay by its analysis, as the core tells one.
    expect((recordOf(library, 'Pond clay') as SwapRecord).category).toBe('clay');
    // The catalog's own are as they were.
    expect(recordOf(library, 'Grolleg China Clay')).toEqual(recordOf(STANDARD_LIBRARY, 'Grolleg China Clay'));
  });

  it('keep the recipe’s own clay rather than bring in a standard kaolin', () => {
    const library = materialLibrary([OUR_KAOLIN]);
    const { materials } = rebuild(
      recipe([
        ['Lead Bisilicate Frit (Potclays 2261)', '75'],
        ['Our Kaolin', '15'],
        ['Silica', '10']
      ]),
      library
    );
    const lines = materials.map((m) => m.line);
    expect(lines).toContain('Our Kaolin');
    expect(Number(materials.find((m) => m.line === 'Our Kaolin')?.amount)).toBeGreaterThan(5);
    expect(lines.some((line) => /kaolin|china clay/i.test(line) && line !== 'Our Kaolin')).toBe(false);
  });

  it('find the lead in a frit of the person’s own, and rebuild it as the catalog’s of the same chemistry', () => {
    // Lead bisilicate as the catalog has it, entered as an analysis of the person's own.
    const catalog = record('Lead Bisilicate Frit (Potclays 2261)');
    const oxides = Object.entries(molesPerGram(HOST, catalog)).map(
      ([oxide, moles]) => [oxide, String(moles * MOLAR_MASS[oxide] * 100)] as [string, string]
    );
    const library = materialLibrary([own('Our Lead Frit', { category: 'frit' }, oxides)]);
    const ours = recipe([
      ['Our Lead Frit', '80'],
      ['Grolleg China Clay', '20']
    ]);
    expect(canReplaceLead(ours, library)).toBe(true);
    const theirs = recipe([
      ['Lead Bisilicate Frit (Potclays 2261)', '80'],
      ['Grolleg China Clay', '20']
    ]);
    const lines = (content: RecipeContent) => rebuild(content, library, '').materials.map((m) => [m.line, m.amount]);
    expect(lines(ours)).toEqual(lines(theirs));
  });
});
