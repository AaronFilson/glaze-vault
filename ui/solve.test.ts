import { describe, expect, it } from 'vitest';
import { analyse, materialLibrary, STANDARD_LIBRARY } from './chemistry';
import { rowsFor } from './match';
import { recipeWords } from './recipeWords';
import {
  everyMaterial,
  fieldLabel,
  FORMULA_FIELDS,
  formulaColumns,
  moreOxides,
  nearSummary,
  newRecipe,
  readPasted,
  scaledWords,
  setUpSolve,
  signed,
  SOLVE_CONES,
  SOLVE_MARKETS,
  solvedLines,
  sumWords,
  targetOf,
  typedAmounts,
  type SolveSetup
} from './solve';
import { offeredRecords, problemWords } from './swap';
import { runSwap, type SolveJob } from './swapRun';

const STANDARD = offeredRecords(STANDARD_LIBRARY);

/** A plain cone 6 glaze, and its own unity formula as typed fields. */
const LINES = [
  { material: 'Minspar 200', amount: '40' },
  { material: 'Whiting', amount: '20' },
  { material: 'EPK Kaolin', amount: '20' },
  { material: 'Silica', amount: '20' }
];
const OWN = analyse(LINES, STANDARD_LIBRARY)!.result!.umf;
const FIELDS = Object.fromEntries(Object.entries(OWN).map(([oxide, moles]) => [oxide, moles.toFixed(4)]));

const setUp = (more: Partial<Parameters<typeof setUpSolve>[0]> = {}): SolveSetup => {
  const setup = setUpSolve(
    {
      kind: 'unity',
      values: FIELDS,
      from: 'onHand',
      rows: rowsFor(
        LINES.map((l) => l.material),
        false,
        STANDARD_LIBRARY
      ),
      region: '',
      standard: STANDARD,
      cone: '6',
      ...more
    },
    STANDARD_LIBRARY
  );
  if ('problem' in setup) throw new Error(setup.problem);
  return setup;
};

const solve = (job: SolveJob, avoid: string[] = []) => {
  const outcome = runSwap({ step: 'solve', job, avoid, uncapped: [] });
  if (!('solved' in outcome)) throw new Error(JSON.stringify(outcome));
  return outcome.solved;
};

describe('the formula’s fields', () => {
  it('come in a unity formula’s three columns, with any others added where they belong', () => {
    const columns = formulaColumns([]);
    expect(columns.map((c) => c.label)).toEqual(['Fluxes', 'Alumina, boron and iron', 'Silica and others']);
    expect(columns.flatMap((c) => c.oxides)).toEqual([...FORMULA_FIELDS]);
    expect(columns[0].oxides).toContain('CaO');
    expect(columns[1].oxides).toEqual(['B2O3', 'Al2O3', 'Fe2O3']);
    const more = formulaColumns(['PbO', 'SnO2', 'CaO']);
    expect(more[0].oxides).toContain('PbO');
    expect(more[0].oxides.filter((o) => o === 'CaO')).toHaveLength(1);
    expect(more[2].oxides).toContain('SnO2');
    expect(moreOxides([])).toContain('PbO');
    expect(moreOxides([])).not.toContain('SiO2');
    expect(moreOxides(['PbO'])).not.toContain('PbO');
  });

  it('are labelled by name and formula, or the formula alone', () => {
    expect(fieldLabel('K2O')).toBe('Potash (K₂O)');
    expect(fieldLabel('SiO2')).toBe('Silica (SiO₂)');
    expect(fieldLabel('MnO')).toBe('MnO');
  });

  it('say what the fluxes or the whole analysis add up to as they are typed', () => {
    expect(sumWords('unity', typedAmounts({ CaO: '0.7', K2O: '0,3', SiO2: '3' }))).toBe('The fluxes add up to 1.00.');
    expect(sumWords('unity', typedAmounts({ CaO: '0.9', K2O: '0.3', SiO2: '3' }))).toBe(
      'The fluxes add up to 1.20. They will be scaled to add up to 1.'
    );
    expect(sumWords('unity', {})).toBe('The fluxes add up to 0.00.');
    expect(sumWords('analysis', typedAmounts({ SiO2: '60', Al2O3: '12', CaO: 'x' }))).toBe(
      'The oxides add up to 72.0%. Loss on ignition is left out.'
    );
  });

  it('give the core each oxide typed, a number as a number, anything else for it to refuse', () => {
    expect(targetOf('unity', { CaO: '0,7', K2O: '', SiO2: ' 3 ', Al2O3: 'lots' })).toEqual({
      kind: 'unity',
      oxides: { CaO: 0.7, Al2O3: 'lots', SiO2: 3 }
    });
  });
});

describe('a formula pasted from another app', () => {
  it('fills the fields it finds, and says what it could not use', () => {
    const read = readPasted('SiO₂ 3,2  Al2O3: 0.35\nKNaO 0.3 Foo2O 1 LOI 12 CaO=0.7');
    expect(read.values).toEqual({ SiO2: '3.2', Al2O3: '0.35', CaO: '0.7' });
    expect(read.extra).toEqual([]);
    expect(read.said).toBe(
      'Filled in 3 oxides. Give potash (K₂O) and soda (Na₂O) apart, not together as KNaO. Not known, so left out: Foo2O.'
    );
  });

  it('reads a row of oxides over a row of numbers, and gives others a field', () => {
    const read = readPasted('CaO\tPbO\tSiO2\n0.5\t0.5\t2');
    expect(read.values).toEqual({ CaO: '0.5', PbO: '0.5', SiO2: '2' });
    expect(read.extra).toEqual(['PbO']);
  });

  it('says when there is nothing to read', () => {
    expect(readPasted('a glaze I liked')).toEqual({
      values: null,
      extra: [],
      said: 'No oxides with amounts were found in the pasted text.'
    });
  });
});

describe('what it is made from', () => {
  it('offers every cone and every market', () => {
    expect(SOLVE_CONES.map((c) => c.cone)).toContain('6');
    expect(SOLVE_CONES.map((c) => c.cone)).toContain('04');
    expect(SOLVE_MARKETS[0]).toEqual({ region: '', label: 'Anywhere' });
    expect(SOLVE_MARKETS.map((m) => m.label)).toEqual([
      'Anywhere',
      'The US',
      'The UK',
      'The EU',
      'Australia',
      'Canada',
      'Japan'
    ]);
  });

  it('from every material, takes what the core would suggest: still made, sold there, no lead', () => {
    const anywhere = everyMaterial(STANDARD, '');
    const names = anywhere.map((m) => m.name);
    expect(names).toContain('Whiting');
    expect(names).not.toContain('Custer Spar');
    expect(anywhere.some((m) => /Lead|Litharge/.test(m.name))).toBe(false);
    expect(anywhere.some((m) => m.soluble || m.fluorine)).toBe(false);
    const us = everyMaterial(STANDARD, 'US');
    expect(us.length).toBeLessThan(anywhere.length);
    expect(us.every((m) => !m.region?.length || m.region.includes('US'))).toBe(true);
    // A person's own material has no market, so it is offered anywhere.
    const library = materialLibrary([
      {
        name: 'Our Spar',
        category: 'material',
        oxides: [
          { oxide: 'K2O', percent: '10' },
          { oxide: 'Al2O3', percent: '18' },
          { oxide: 'SiO2', percent: '68' }
        ],
        loi: '0.5',
        notes: ''
      }
    ]);
    expect(everyMaterial(offeredRecords(library), 'JP').some((m) => m.name === 'Our Spar')).toBe(true);
  });

  it('from the materials on hand, takes those not left out, each a must as chosen', () => {
    const names = ['Minspar 200', 'Whiting', 'EPK Kaolin', 'Silica', 'Litharge'];
    const rows = rowsFor(names, false, STANDARD_LIBRARY, new Map([['Whiting', 'must' as const]]));
    // Litharge has lead, and the formula has none: it starts left out.
    expect(rows.find((r) => r.name === 'Litharge')!.use).toBe('out');
    const { job, lineOf } = setUp({ rows });
    expect(job.offered.map((o) => [o.material.line, o.must])).toEqual([
      ['Minspar 200', false],
      ['Whiting', true],
      ['EPK Kaolin', false],
      ['Silica', false]
    ]);
    expect(job.celsius).toBe(1222);
    expect(lineOf['Whiting']).toBe('Whiting');
    expect(setUp({ cone: '' }).job.celsius).toBeUndefined();
    // With lead in the formula, it may use it.
    expect(rowsFor(['Litharge'], true, STANDARD_LIBRARY)[0].use).toBe('may');
  });

  it('says when there is nothing on hand to make it from', () => {
    const none = setUpSolve(
      { kind: 'unity', values: FIELDS, from: 'onHand', rows: [], region: '', standard: STANDARD, cone: '' },
      STANDARD_LIBRARY
    );
    expect(none).toEqual({
      problem: 'There are no materials on hand to make it from: add the materials you have, or make it from every material.'
    });
    const out = setUpSolve(
      {
        kind: 'unity',
        values: FIELDS,
        from: 'onHand',
        rows: rowsFor(['Whiting'], false, STANDARD_LIBRARY, new Map([['Whiting', 'out' as const]])),
        region: '',
        standard: STANDARD,
        cone: ''
      },
      STANDARD_LIBRARY
    );
    expect(out).toEqual({ problem: 'Every material on hand is left out: let it use some.' });
    const unknown = setUpSolve(
      {
        kind: 'unity',
        values: FIELDS,
        from: 'onHand',
        rows: rowsFor(['Unobtainium', 'CMC Gum'], false, STANDARD_LIBRARY),
        region: '',
        standard: STANDARD,
        cone: ''
      },
      STANDARD_LIBRARY
    );
    expect(unknown).toEqual({
      problem:
        'None of the materials on hand can be used: Glaze Vault does not know them, or they add nothing once fired. Add others, or make it from every material.'
    });
  });

  it('gives the core the firing’s band with its temperature, for the cautions of a low firing', () => {
    const at = (cone: string) => {
      const setup = setUpSolve(
        { kind: 'unity', values: FIELDS, from: 'every', rows: [], region: 'US', standard: STANDARD, cone },
        STANDARD_LIBRARY
      );
      if ('problem' in setup) throw new Error(setup.problem);
      return setup.job;
    };
    expect(at('04')).toMatchObject({ band: 'low' });
    expect(at('6')).toMatchObject({ band: 'mid' });
    expect(at('')).not.toHaveProperty('band');
  });

  it('from every material, adds those added and leaves out what is left out, in its words', () => {
    const rows = rowsFor(['whiting', 'Talc'], false, STANDARD_LIBRARY, new Map([['Talc', 'out' as const]]));
    const { job } = setUp({ from: 'every', rows, region: 'UK' });
    // The standard Whiting comes once, by the words it was added by.
    expect(job.offered.filter((o) => o.material.name === 'Whiting').map((o) => o.material.line)).toEqual(['whiting']);
    expect(job.offered.some((o) => o.material.name === 'Talc')).toBe(false);
    expect(job.offered.length).toBeGreaterThan(20);
  });
});

describe('making the recipe (the core’s solveTarget, in the worker)', () => {
  it('makes a glaze back from its own unity formula and materials, in percent', () => {
    const solved = solve(setUp().job);
    expect(solved.report.closeness?.verdict).toBe('close');
    const lines = solvedLines(solved);
    expect(lines.map((l) => l.material).sort()).toEqual(LINES.map((l) => l.material).sort());
    for (const line of LINES) {
      const amount = Number(lines.find((l) => l.material === line.material)!.amount);
      expect(Math.abs(amount - Number(line.amount))).toBeLessThan(1.5);
    }
    expect(lines.reduce((sum, l) => sum + Number(l.amount), 0)).toBeCloseTo(100, 5);
    expect(nearSummary(solved.report)).toBe(
      'Close: every oxide is within what it aims for, 0.02 in the unity formula or 5% of a large amount such as silica. These materials cannot come much nearer.'
    );
  });

  it('leaves out what it is told to, by name, and says how far it then comes', () => {
    const solved = solve(setUp().job, ['Whiting']);
    expect(solvedLines(solved).some((l) => l.material === 'Whiting')).toBe(false);
    expect(solved.report.closeness?.verdict).toBe('poor');
    expect(nearSummary(solved.report)).toMatch(/^Poor: some oxides are far from the formula, so expect a different glaze: .*CaO/);
  });

  it('from every material sold in the US, uses only those', () => {
    const { job } = setUp({ from: 'every', rows: [], region: 'US' });
    const solved = solve(job);
    expect(['close', 'fair']).toContain(solved.report.closeness?.verdict);
    expect(solved.materials.every((m) => !m.region?.length || m.region.includes('US'))).toBe(true);
  });

  it('scales a unity formula whose fluxes do not add up to 1, and says so', () => {
    const doubled = Object.fromEntries(Object.entries(OWN).map(([oxide, moles]) => [oxide, String(moles * 2)]));
    const solved = solve(setUp({ values: doubled }).job);
    expect(solved.fluxes).toBeCloseTo(2, 5);
    expect(scaledWords(solved.fluxes)).toBe('The formula’s fluxes added up to 2.000; it was scaled to 1.');
    expect(scaledWords(1.002)).toBeNull();
  });

  it('refuses a formula it cannot read, in words', () => {
    const words = (values: Record<string, string>) => {
      const outcome = runSwap({ step: 'solve', job: setUp({ values }).job, avoid: [], uncapped: [] });
      if (!('problem' in outcome)) throw new Error('solved');
      return problemWords(outcome.problem);
    };
    expect(words({ SiO2: '3', Al2O3: '0.3' })).toBe('The formula needs at least one flux, such as CaO, K₂O or Na₂O.');
    expect(words({ CaO: '1', SiO2: 'lots' })).toBe('The amount of SiO₂ is not a number of 0 or more.');
    expect(recipeWords({ code: 'solve.unknownOxide', params: { oxide: 'Xy2O' } })).toBe(
      'Xy2O is not an oxide Glaze Vault knows.'
    );
    expect(recipeWords({ code: 'solve.noMaterials' })).toBe('Add at least one material to make the recipe from.');
  });
});

describe('the new recipe', () => {
  it('is a glaze with the cone chosen, its notes naming the formula and how near it came', () => {
    const solved = solve(setUp().job);
    const content = newRecipe({
      name: '  ',
      kind: 'unity',
      amounts: typedAmounts({ SiO2: '3', CaO: '0.7', K2O: '0.3', Al2O3: '0.35' }),
      solved,
      cone: '6'
    });
    expect(content.name).toBe('From a formula');
    expect(content.type).toBe('glaze');
    expect(content.cone).toBe('6');
    expect(content.lines).toEqual(solvedLines(solved));
    expect(content.notes).toBe(
      'Made from the unity formula K₂O 0.300 · CaO 0.700 · Al₂O₃ 0.350 · SiO₂ 3.000. How near: close. This matches the fired oxides only: test a small batch first.'
    );
    const analysis = newRecipe({ name: 'Satin', kind: 'analysis', amounts: { SiO2: 60, CaO: 8 }, solved, cone: '' });
    expect(analysis.name).toBe('Satin');
    expect(analysis.cone).toBeUndefined();
    expect(analysis.notes).toMatch(/^Made from the oxide analysis CaO 8\.00 · SiO₂ 60\.00\. /);
  });

  it('writes differences with their sign', () => {
    expect(signed(0.0123)).toBe('+0.012');
    expect(signed(-0.03)).toBe('−0.030');
    expect(signed(-0.0001)).toBe('0.000');
  });
});
