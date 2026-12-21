// A new recipe from a formula (docs/adr/0041-recipe-tools-from-the-core.md, stage 6), as the page sees it: a
// unity formula or an oxide analysis typed or pasted in, the materials to make it from (those on hand, or
// every material sold where the person buys), the job for the core's solveTarget (swapRun.ts, in the
// worker), and Glazecalc's words for what comes back (its client/public/i18n/recipe/en.json, recipe.solve).
import { ORTON_CHART_CONES, OXIDE_GROUPS } from '@glazecalc/catalog/host';
import { parseTarget } from '@glazecalc/catalog/text';
import { coneBand } from '@glazecalc/core/cones';
import { suggestable, type Report, type Solved, type SolveTarget } from '@glazecalc/core/recipe';
import {
  isProblem,
  numberOf,
  oxideLabel,
  type MaterialLibrary,
  type RecipeContent,
  type RecipeLine
} from './chemistry';
import { HOST } from './chemistryHost';
import type { MatchRow } from './match';
import { listOf, MARKETS } from './recipeNotes';
import { oxideWords, recipeWords } from './recipeWords';
import { COULD_BE_NEARER, recordOf } from './swap';
import type { SolveJob, SwapRecord } from './swapRun';

export type FormulaKind = 'unity' | 'analysis';

/** What the recipe is made from: the materials on hand, or every material sold where the person buys. */
export type MadeFrom = 'onHand' | 'every';

/** The oxides offered as fields, as Glazecalc offers them: fluxes, then alumina, boron and iron, then silica
 * and the others. */
export const FORMULA_FIELDS: readonly string[] = [
  'Li2O',
  'Na2O',
  'K2O',
  'MgO',
  'CaO',
  'SrO',
  'BaO',
  'ZnO',
  'B2O3',
  'Al2O3',
  'Fe2O3',
  'SiO2',
  'TiO2',
  'ZrO2',
  'P2O5'
];

/** A unity formula's three columns, by the groups of the oxides in each. */
const COLUMNS: readonly { id: string; label: string; groups: readonly string[] }[] = [
  { id: 'fluxes', label: 'Fluxes', groups: ['R2O', 'RO'] },
  { id: 'middle', label: 'Alumina, boron and iron', groups: ['R2O3'] },
  { id: 'glass', label: 'Silica and others', groups: ['RO2'] }
];

/** Every oxide in a unity formula's order: the chemistry's, fluxes first. */
const ORDER = Object.keys(OXIDE_GROUPS);

/** The fields to show, in their columns: the usual oxides, then any others pasted in or added. */
export function formulaColumns(extra: readonly string[]): { id: string; label: string; oxides: string[] }[] {
  const fields = [...FORMULA_FIELDS, ...extra.filter((oxide) => !FORMULA_FIELDS.includes(oxide))];
  return COLUMNS.map(({ id, label, groups }) => ({
    id,
    label,
    oxides: fields.filter((oxide) => groups.includes(OXIDE_GROUPS[oxide]))
  }));
}

/** The oxides that can be given a field of their own: the chemistry's, but those shown. */
export function moreOxides(extra: readonly string[]): string[] {
  return ORDER.filter((oxide) => !FORMULA_FIELDS.includes(oxide) && !extra.includes(oxide));
}

/** A field's label: "Potash (K₂O)", or the formula for an oxide with no common name. */
export function fieldLabel(oxide: string): string {
  const words = oxideWords(oxide);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const isFlux = (oxide: string) => OXIDE_GROUPS[oxide] === 'R2O' || OXIDE_GROUPS[oxide] === 'RO';

/** The amounts typed that are numbers above nothing, in a unity formula's order. */
export function typedAmounts(values: Readonly<Record<string, string>>): Record<string, number> {
  return Object.fromEntries(
    ORDER.flatMap((oxide) => {
      const amount = numberOf(values[oxide] ?? '');
      return amount !== null && amount > 0 ? [[oxide, amount]] : [];
    })
  );
}

const sum = (amounts: Record<string, number>, which: (oxide: string) => boolean = () => true) =>
  Object.entries(amounts).reduce((total, [oxide, amount]) => (which(oxide) ? total + amount : total), 0);

/** What the line under the fields says as they are typed: what the fluxes add up to, or the whole analysis. */
export function sumWords(kind: FormulaKind, amounts: Record<string, number>): string {
  if (kind === 'analysis') return `The oxides add up to ${sum(amounts).toFixed(1)}%. Loss on ignition is left out.`;
  const fluxes = sum(amounts, isFlux);
  const scaled = fluxes > 0 && offUnity(fluxes) ? ' They will be scaled to add up to 1.' : '';
  return `The fluxes add up to ${fluxes.toFixed(2)}.${scaled}`;
}

/** Whether a unity formula's fluxes are far enough from 1 to say so. */
const offUnity = (fluxes: number) => Math.abs(fluxes - 1) > 0.005;

/** The formula for the core: each field with something typed, a number as a number, anything else as typed
 * for the core to refuse in words. */
export function targetOf(kind: FormulaKind, values: Readonly<Record<string, string>>): SolveTarget {
  const oxides: Record<string, number | string> = {};
  for (const oxide of [...ORDER, ...Object.keys(values).filter((o) => !ORDER.includes(o))]) {
    const text = values[oxide]?.trim();
    if (text) oxides[oxide] = numberOf(text) ?? text;
  }
  return { kind, oxides };
}

/** Text pasted from another app, read as Glazecalc reads it (the catalog's parseTarget): the fields to fill,
 * in place of what was there (null when it found none), those that need a field of their own, and what to
 * say. */
export function readPasted(text: string): { values: Record<string, string> | null; extra: string[]; said: string } {
  const read = parseTarget(HOST, text);
  const found = Object.keys(read.oxides);
  const said: string[] = [];
  if (found.length) said.push(found.length === 1 ? 'Filled in 1 oxide.' : `Filled in ${found.length} oxides.`);
  if (read.together) said.push(recipeWords({ code: 'solve.together' }));
  if (!found.length && !read.together) said.push('No oxides with amounts were found in the pasted text.');
  if (read.unknown.length) said.push(`Not known, so left out: ${listOf(read.unknown)}.`);
  return {
    values: found.length ? Object.fromEntries(found.map((oxide) => [oxide, String(read.oxides[oxide])])) : null,
    extra: found.filter((oxide) => !FORMULA_FIELDS.includes(oxide)),
    said: said.join(' ')
  };
}

/** The firings to choose from, for the cautions and the new recipe's cone: Orton's older chart for large
 * cones heated at 150 °C an hour, as Replace lead's. */
export const SOLVE_CONES: readonly { cone: string; celsius: number }[] = ORTON_CHART_CONES;

/** Where the person may buy, for a recipe from every material: anywhere, or one of the catalog's markets.
 * Chosen for each recipe, never kept, as Replace lead's (Aaron, 2026-12-19). */
export const SOLVE_MARKETS: readonly { region: string; label: string }[] = [
  { region: '', label: 'Anywhere' },
  ...Object.entries(MARKETS).map(([region, words]) => ({ region, label: words.replace(/^the /, 'The ') }))
];

/**
 * Every material a recipe from a formula may be made from, sold in `region` ('' for anywhere): of what Fit
 * may choose from (`standard`, the person's own first), those the core would suggest. That leaves out lead,
 * materials no longer made, those that dissolve in water, fluorine sources and minerals that are only a
 * formula; any of them can still be added to use.
 */
export function everyMaterial(standard: SwapRecord[], region: string): SwapRecord[] {
  return standard.filter((material) => suggestable(HOST, material, { region }));
}

/** A recipe from a formula set up for the core, with the words each material is listed by. */
export interface SolveSetup {
  job: SolveJob;
  /** The words each material is listed by ("Flint" on the list), by its record's name ("Silica"), which the
   * core's report uses. */
  lineOf: Record<string, string>;
}

const idOf = (record: SwapRecord): unknown => (HOST.idOf ? HOST.idOf(record) : record.name);

/**
 * The formula and the materials set up for the core: the rows (the list's, or those added) as each is to be
 * used, then, from every material, the rest of `standard` sold in `region`. A row left out is left out of
 * every material too. With nothing to make it from on hand, that is a problem to say.
 */
export function setUpSolve(
  {
    kind,
    values,
    from,
    rows,
    region,
    standard,
    cone
  }: {
    kind: FormulaKind;
    values: Readonly<Record<string, string>>;
    from: MadeFrom;
    rows: MatchRow[];
    region: string;
    standard: SwapRecord[];
    cone: string;
  },
  library: MaterialLibrary
): SolveSetup | { problem: string } {
  const offered: SolveJob['offered'] = [];
  const ids = new Set<unknown>();
  for (const row of rows) {
    const record = row.unusable ? null : recordOf(library, row.name);
    if (!record || isProblem(record)) continue;
    const id = idOf(record);
    if (ids.has(id)) continue;
    ids.add(id);
    if (row.use !== 'out') offered.push({ material: record, must: row.use === 'must' });
  }
  if (from === 'every') {
    for (const material of everyMaterial(standard, region)) {
      if (!ids.has(idOf(material))) offered.push({ material, must: false });
    }
  } else if (!offered.length) {
    return {
      problem: !rows.length
        ? 'There are no materials on hand to make it from: add the materials you have, or make it from every material.'
        : rows.every((row) => row.unusable)
          ? 'None of the materials on hand can be used: Glaze Vault does not know them, or they add nothing once fired. Add others, or make it from every material.'
          : 'Every material on hand is left out: let it use some.'
    };
  }
  const celsius = cone ? SOLVE_CONES.find((c) => c.cone === cone)?.celsius : undefined;
  const band = cone ? coneBand(HOST, 'orton', cone) : undefined;
  return {
    job: {
      target: targetOf(kind, values),
      offered,
      ...(celsius === undefined ? {} : { celsius }),
      ...(band === undefined ? {} : { band })
    },
    lineOf: Object.fromEntries(offered.map(({ material }) => [material.name, material.line]))
  };
}

/** The solved recipe's lines, in percent, by the words each material was listed by. */
export function solvedLines(solved: Pick<Solved<SwapRecord>, 'materials'>): RecipeLine[] {
  return solved.materials.map((m) => ({ material: m.line, amount: m.amount ?? '' }));
}

/** An oxide in the table of how near it comes: its formula, or KNaO said in words. */
export const rowLabel = (oxide: string): string =>
  oxide === 'KNaO' ? 'KNaO (potash and soda together)' : oxideLabel(oxide);

/** Each oxide's verdict, as Glazecalc says it. */
export const VERDICTS: Readonly<Record<'close' | 'off' | 'far', string>> = { close: 'Close', off: 'Off', far: 'Far' };

/** A difference with its sign: +0.012, −0.030 or 0.000. */
export function signed(value: number): string {
  const text = Math.abs(value).toFixed(3);
  if (Number(text) === 0) return (0).toFixed(3);
  return `${value > 0 ? '+' : '−'}${text}`;
}

/** How near it comes, as Glazecalc says it: the verdict and the oxides off or far, and whether these
 * materials could come nearer. */
export function nearSummary(report: Report): string {
  const closeness = report.closeness;
  if (!closeness) return '';
  const named = (verdict: string) =>
    listOf(closeness.oxides.filter((row) => row.verdict === verdict).map((row) => rowLabel(row.oxide)));
  const first =
    closeness.verdict === 'close'
      ? 'Close: every oxide is within what it aims for, 0.02 in the unity formula or 5% of a large amount such as silica.'
      : closeness.verdict === 'fair'
        ? `Fair: near the formula, but some oxides are off: ${named('off')}.`
        : `Poor: some oxides are far from the formula, so expect a different glaze: ${named('far')}.`;
  const nearer =
    report.miss - report.best < COULD_BE_NEARER
      ? 'These materials cannot come much nearer.'
      : 'These materials could come nearer: see what would help, below.';
  return `${first} ${nearer}`;
}

/** What a unity formula's fluxes added up to, when it was scaled to 1, as Glazecalc says it. */
export function scaledWords(fluxes: number): string | null {
  return offUnity(fluxes) ? `The formula’s fluxes added up to ${fluxes.toFixed(3)}; it was scaled to 1.` : null;
}

/** Said of every recipe from a formula, last under What to watch for. */
export const SOLVE_AFTER = 'This matches the fired oxides only: test a small batch first.';

/**
 * The new recipe: a glaze of the solved lines, named as the person named it, with the cone chosen, and notes
 * that say which formula it was made from and how near it came, as Glazecalc's do (Aaron, 2026-12-19).
 */
export function newRecipe({
  name,
  kind,
  amounts,
  solved,
  cone
}: {
  name: string;
  kind: FormulaKind;
  amounts: Record<string, number>;
  solved: Pick<Solved<SwapRecord>, 'materials' | 'report'>;
  cone: string;
}): RecipeContent {
  const places = kind === 'analysis' ? 2 : 3;
  const formula = ORDER.filter((oxide) => amounts[oxide] > 0)
    .map((oxide) => `${oxideLabel(oxide)} ${amounts[oxide].toFixed(places)}`)
    .join(' · ');
  const verdict = solved.report.closeness?.verdict;
  const notes = [
    `Made from ${kind === 'analysis' ? 'the oxide analysis' : 'the unity formula'} ${formula}.`,
    ...(verdict ? [`How near: ${verdict}.`] : []),
    SOLVE_AFTER
  ].join(' ');
  return {
    name: name.trim() || FORMULA_NAME,
    notes,
    type: 'glaze',
    lines: solvedLines(solved),
    ...(cone ? { cone } : {})
  };
}

/** The name a recipe from a formula starts with. */
export const FORMULA_NAME = 'From a formula';
