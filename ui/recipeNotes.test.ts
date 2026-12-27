import { describe, expect, it } from 'vitest';
import { analyse, materialLibrary, STANDARD_LIBRARY, type MaterialContent, type RecipeContent } from './chemistry';
import {
  coneNote,
  coneWords,
  hazardWords,
  leadNote,
  lookReasons,
  marketsWords,
  needsALook,
  notesOf,
  oldMaterials,
  sheetHazards,
  statusWords,
  type RecipeNotes
} from './recipeNotes';

const glaze = (cone: string, lines: [string, string][], more: Partial<RecipeContent> = {}): RecipeContent => ({
  name: 'Test',
  type: 'glaze',
  cone,
  notes: '',
  lines: lines.map(([material, amount]) => ({ material, amount })),
  ...more
});

const umfOf = (content: RecipeContent) => analyse(content.lines, STANDARD_LIBRARY)?.result?.umf;

// A cone 06 frit glaze, and a cone 10 feldspar glaze: each stated at another cone below.
const FRIT_GLAZE: [string, string][] = [
  ['Ferro Frit 3134', '80'],
  ['EPK Kaolin', '20']
];
const SPAR_GLAZE: [string, string][] = [
  ['Custer Spar', '40'],
  ['Silica', '30'],
  ['Whiting', '18'],
  ['EPK Kaolin', '12']
];

describe('materials the catalog no longer counts as current', () => {
  it('names each with what is used in its place, where that is sold, and whether gram for gram', () => {
    const old = oldMaterials(glaze('10', SPAR_GLAZE).lines, STANDARD_LIBRARY);
    expect(old.map((o) => o.material)).toEqual(['Custer Spar', 'EPK Kaolin']);
    const custer = old[0];
    expect(custer).toMatchObject({ status: 'discontinued', since: '2023' });
    expect(custer.substitutes[0]).toEqual({ name: 'G-200 EU Feldspar', regions: ['US'], like: true, lead: false });
    expect(custer.substitutes.map((s) => s.regions[0])).toContain('UK');
    expect(old[1]).toMatchObject({ status: 'scarce', since: '2025' });
  });

  it('says when a substitute is not like for like', () => {
    const [gerstley] = oldMaterials(glaze('6', [['Gerstley Borate', '20']]).lines, STANDARD_LIBRARY);
    expect(gerstley.substitutes).toContainEqual({
      name: 'Calcium Borate Frit (Potterycrafts P2954)',
      regions: ['UK'],
      like: false,
      lead: false
    });
  });

  it('leaves a person’s own material of that name alone, and names each material once', () => {
    const own: MaterialContent = {
      name: 'custer spar',
      category: 'material',
      oxides: [{ oxide: 'K2O', percent: '10' }],
      loi: '0',
      notes: 'From the last bags we have.'
    };
    const lines = glaze('10', [...SPAR_GLAZE, ['EPK Kaolin', '2']]).lines;
    expect(oldMaterials(lines, materialLibrary([own])).map((o) => o.material)).toEqual(['EPK Kaolin']);
  });

  it('names a material once by whatever names the recipe gives it', () => {
    const lines = glaze('10', [
      ['Custer', '20'],
      ['Custer Spar', '20'],
      ['Silica', '30']
    ]).lines;
    expect(oldMaterials(lines, STANDARD_LIBRARY).map((o) => o.material)).toEqual(['Custer']);
  });

  it('puts it in words', () => {
    expect(statusWords({ status: 'discontinued', since: '2023' })).toBe('has not been made since 2023');
    expect(statusWords({ status: 'scarce' })).toBe('is hard to get');
    expect(statusWords({ status: 'historical' })).toBe('is a historical material, no longer sold');
    expect(marketsWords(['US'])).toBe('the US');
    expect(marketsWords(['UK', 'EU', 'AU'])).toBe('the UK, the EU and Australia');
  });
});

describe('lead and barium', () => {
  const LEAD: [string, string][] = [
    ['Lead Bisilicate Frit (Potclays 2261)', '70'],
    ['China Clay', '20'],
    ['Silica', '10']
  ];

  it('finds lead in a material with an amount, the additions too, with Glazecalc’s figures', () => {
    const lead = leadNote(glaze('04', LEAD).lines, STANDARD_LIBRARY);
    expect(lead?.unity).toBeCloseTo(1, 3);
    expect(lead?.percent).toBeGreaterThan(40);
    expect(leadNote(glaze('04', [['Silica', '100']]).lines, STANDARD_LIBRARY)).toBeNull();
    const added = glaze('6', FRIT_GLAZE).lines.concat({ material: 'Lead Bisilicate Frit (Potclays 2261)', amount: '5', addition: true });
    expect(leadNote(added, STANDARD_LIBRARY)).not.toBeNull();
    const none = glaze('6', FRIT_GLAZE).lines.concat({ material: 'Lead Bisilicate Frit (Potclays 2261)', amount: '' });
    expect(leadNote(none, STANDARD_LIBRARY)).toBeNull();
  });

  it('finds barium past 0.10 in a glaze’s unity formula, not in a body’s', () => {
    const lines: [string, string][] = [['Barium Carbonate', '20'], ...SPAR_GLAZE];
    // BaO 0.29: past 0.10, not yet the 0.40 Digitalfire calls off the scale.
    expect(notesOf(glaze('10', lines), STANDARD_LIBRARY).barium).toMatchObject({ likely: false });
    expect(notesOf(glaze('10', [['Barium Carbonate', '40'], ...SPAR_GLAZE]), STANDARD_LIBRARY).barium).toMatchObject({
      likely: true
    });
    expect(notesOf(glaze('10', lines, { type: 'clay body' }), STANDARD_LIBRARY).barium).toBeNull();
    expect(notesOf(glaze('10', SPAR_GLAZE), STANDARD_LIBRARY).barium).toBeNull();
  });

  it('tells whoever weighs out a batch of lead, and of a barium material, not of a trace in a feldspar', () => {
    expect(sheetHazards(glaze('04', LEAD).lines, STANDARD_LIBRARY)).toEqual(['lead']);
    const body = glaze('6', [['Barium Carbonate', '1'], ['Grolleg China Clay', '99']], { type: 'clay body' });
    expect(sheetHazards(body.lines, STANDARD_LIBRARY)).toEqual(['barium']);
    const trace: MaterialContent = {
      name: 'Our Feldspar',
      category: 'material',
      oxides: [
        { oxide: 'SiO2', percent: '68' },
        { oxide: 'Al2O3', percent: '18' },
        { oxide: 'K2O', percent: '12' },
        { oxide: 'BaO', percent: '0.3' }
      ],
      loi: '0.5',
      notes: ''
    };
    expect(sheetHazards(glaze('10', [['Our Feldspar', '50'], ['Silica', '50']]).lines, materialLibrary([trace]))).toEqual([]);
    expect(hazardWords(['lead', 'barium'])).toMatch(/^Lead and barium compounds are poisonous/);
    expect(hazardWords(['barium'])).toMatch(/^Barium compounds can be poisonous/);
  });
});

describe('the chemistry against the recipe’s cone', () => {
  it('says a low-fire glaze stated at cone 6 looks like one, with that it is a guide', () => {
    const content = glaze('6', FRIT_GLAZE);
    const note = coneNote(content, umfOf(content));
    expect(note?.verdict).toBe('cooler');
    expect(note?.sentences[0]).toBe('This glaze’s chemistry looks more like a low-fire glaze than one for cone 6.');
    expect(note?.sentences.at(-1)).toMatch(/it is a guide, not a test/);
  });

  it('says a cone 10 glaze stated at cone 04 looks hotter', () => {
    const content = glaze('04', SPAR_GLAZE);
    const note = coneNote(content, umfOf(content));
    expect(note?.verdict).toBe('hotter');
    expect(note?.sentences[0]).toBe('This glaze’s chemistry looks more like a high-fire glaze than one for cone 04.');
  });

  it('says nothing when it fits, for a body, or without a cone it can read', () => {
    const content = glaze('10', SPAR_GLAZE);
    expect(coneNote(content, umfOf(content))).toBeNull();
    expect(coneNote({ ...content, cone: '04', type: 'clay body' }, umfOf(content))).toBeNull();
    expect(coneNote({ ...content, cone: '' }, umfOf(content))).toBeNull();
    expect(coneNote({ ...content, cone: 'bisque' }, umfOf(content))).toBeNull();
    // Two firings in the field: not read as the first of them.
    expect(coneNote({ ...content, cone: '04 or 10' }, umfOf(content))).toBeNull();
    expect(coneNote({ ...content, cone: '04' }, umfOf(content))?.verdict).toBe('hotter');
    expect(coneNote(content, null)).toBeNull();
  });

  it('says why it cannot judge a glaze for raku, or one with ash', () => {
    const content = glaze('6', FRIT_GLAZE, { atmosphere: 'raku' });
    const raku = coneNote(content, umfOf(content));
    expect(raku?.verdict).toBe('skipped');
    expect(raku?.sentences[0]).toMatch(/it is for a raku firing/);
    const ash = glaze('10', [['Wood Ash (average of six)', '40'], ...SPAR_GLAZE]);
    expect(coneNote(ash, umfOf(ash))?.sentences[0]).toMatch(/it has ash in it/);
    // Bone ash is not wood ash.
    const bone = glaze('04', [['Bone Ash', '5'], ...SPAR_GLAZE]);
    expect(coneNote(bone, umfOf(bone))?.verdict).toBe('hotter');
  });

  it('words each firing as Glazecalc does', () => {
    const at = (params: Record<string, string>) =>
      coneWords({ code: 'coneFit.skip.noTemperature', params }).replace(/^.* with (.*): there is.*$/, '$1');
    expect(at({ scale: 'orton', cone: '5.5' })).toBe('cone 5½');
    expect(at({ scale: 'orton', cone: '9', coneTo: '10' })).toBe('cone 9–10');
    expect(at({ scale: 'sk', cone: '8' })).toBe('SK 8');
    expect(at({ scale: 'temperature', cone: '1240' })).toBe('1240 °C');
    expect(at({ scale: 'band', band: 'mid' })).toBe('mid fire');
    expect(coneWords({ code: 'coneFit.coolerSilica', params: { scale: 'orton', cone: '6', boron: { value: 0.6, places: 2 }, silica: { value: 1.8, places: 2 } } })).toBe(
      'It has more boron (0.60) than glazes at cone 6 usually need, and less silica (1.80) than they usually have.'
    );
  });
});

describe('needs a look', () => {
  const none: RecipeNotes = { old: [], lead: null, barium: null, cone: null };

  it('counts old materials, lead, barium and a note that it looks like another firing', () => {
    expect(needsALook(none)).toBe(false);
    expect(needsALook(notesOf(glaze('10', SPAR_GLAZE), STANDARD_LIBRARY))).toBe(true);
    expect(needsALook({ ...none, lead: { unity: 0.2, percent: 10 } })).toBe(true);
    expect(needsALook({ ...none, barium: { unity: 0.2, likely: false } })).toBe(true);
    expect(needsALook({ ...none, cone: { verdict: 'hotter', sentences: [] } })).toBe(true);
  });

  it('does not count a range leaning to one end, or a glaze it cannot judge', () => {
    expect(needsALook({ ...none, cone: { verdict: 'closer', sentences: [] } })).toBe(false);
    expect(needsALook({ ...none, cone: { verdict: 'skipped', sentences: [] } })).toBe(false);
  });

  it('gives the reasons for the list, lead and barium first and old materials by name last', () => {
    expect(lookReasons(none)).toEqual([]);
    const old = (material: string) => ({ material, status: 'discontinued' as const, substitutes: [] });
    expect(
      lookReasons({
        old: [old('Custer Spar'), old('EPK Kaolin')],
        lead: { unity: 0.2, percent: 10 },
        barium: { unity: 0.2, likely: false },
        cone: { verdict: 'cooler', sentences: [] }
      })
    ).toEqual(['Lead', 'Barium', 'Looks cooler than its cone', 'Custer Spar', 'EPK Kaolin']);
    expect(lookReasons({ ...none, cone: { verdict: 'hotter', sentences: [] } })).toEqual(['Looks hotter than its cone']);
    expect(lookReasons({ ...none, cone: { verdict: 'closer', sentences: [] } })).toEqual([]);
  });
});
