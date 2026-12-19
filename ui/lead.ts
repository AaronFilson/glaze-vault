// Replacing the lead in a recipe (docs/adr/0041-recipe-tools-from-the-core.md, stage 5), as the page
// sees it: whether a recipe has lead to replace, the firings and markets to choose from, the job for the
// core's leadFreeBases and replaceLead (swapRun.ts, in the worker), and Glazecalc's words for the result
// (its client/public/i18n/recipe/en.json).
import { ORTON_CHART_CONES } from '@glazecalc/catalog/host';
import { readFiring } from '@glazecalc/catalog/text';
import { clayFor, inRegion, roleOf, type AdditiveRecord, type LeadMode } from '@glazecalc/core/recipe';
import { isBody } from './body';
import {
  amountOf,
  colorantOrAddition,
  isProblem,
  type MaterialLibrary,
  type RecipeContent,
  type RecipeLine
} from './chemistry';
import { HOST } from './chemistryHost';
import { leadNote, listOf, MARKETS, marketsWords } from './recipeNotes';
import { offeredRecords, recordOf } from './swap';
import type { LeadJob, SwapRecord } from './swapRun';

/** The firings a lead glaze is replaced for, cone 06 to 6, and the temperature each bends at: Orton's older
 * chart for large cones heated at 150 °C an hour, as Glazecalc offers them. */
export const LEAD_CONES: readonly { cone: string; celsius: number }[] = ORTON_CHART_CONES.slice(
  ORTON_CHART_CONES.findIndex((c) => c.cone === '06'),
  ORTON_CHART_CONES.findIndex((c) => c.cone === '6') + 1
);

/** Most old lead glazes are earthenware: Glazecalc starts at cone 04. */
const FIRST_CONE = '04';

/**
 * Where the person may buy, for the frits offered and the materials a rebuild brings in (Aaron,
 * 2026-12-18): anywhere, or one of the catalog's markets with a lead-free frit to build on sold there (the
 * catalog lists a market's own and those it also sells, as Japan does the US's). Chosen for each rebuild,
 * never kept.
 */
export function whereSold(standard: SwapRecord[]): { region: string; label: string }[] {
  const bases = standard.filter((m) => m.category === 'frit' && roleOf(HOST, m) === 'base');
  return [
    { region: '', label: 'Anywhere' },
    ...Object.entries(MARKETS)
      .filter(([region]) => bases.some((m) => m.region?.length && inRegion(HOST, m, region)))
      .map(([region, words]) => ({ region, label: words.replace(/^the /, 'The ') }))
  ];
}

/** The firing to start with: the recipe's cone when it is one of LEAD_CONES (the low end of a range),
 * or cone 04. */
export function startingCone(content: RecipeContent): string {
  const cone = content.cone?.trim();
  const read = cone ? readFiring(HOST, 'cone ' + cone) : null;
  return read?.scale === 'orton' && read.low && LEAD_CONES.some((c) => c.cone === read.low) ? read.low : FIRST_CONE;
}

/** The cone a result worked out for `cone` gives the recipe: `cone`, unless its own cone already reads as
 * that one (the low end of a range); undefined when it does. */
export function coneChange(content: RecipeContent, cone: string): string | undefined {
  const own = content.cone?.trim();
  const read = own ? readFiring(HOST, 'cone ' + own) : null;
  return read?.scale === 'orton' && read.low === cone ? undefined : cone;
}

/** A line the core reads as an addition: one marked so, or a colorant or other addition left in the base. */
const asAddition = (library: MaterialLibrary, line: RecipeLine) =>
  !!line.addition || colorantOrAddition(library, line.material);

/**
 * Whether a recipe has lead to replace: a glaze whose base has a material with lead, with an amount. Lead
 * only in an addition is said, as everywhere, but not replaced, as in Glazecalc: the core rebuilds the
 * base. A body's chemistry is not a glaze's, so a body, slip or engobe is not offered it.
 */
export function canReplaceLead(content: RecipeContent, library: MaterialLibrary): boolean {
  if (isBody(content.type)) return false;
  return !!leadNote(
    content.lines.filter((line) => !asAddition(library, line)),
    library
  );
}

/** A replacement set up for the core, with what it leaves to the page (SwapResult reads it as a swap's). */
export interface LeadSetup {
  job: LeadJob;
  /** The lines kept as they are: additions and colorants, lines with no amount, and materials that add
   * nothing once fired. */
  kept: RecipeLine[];
  body: boolean;
  /** No swaps: what changed is the core's to say. */
  swaps: { from: string; to: string }[];
}

/**
 * The recipe set up to replace its lead, fired to `cone`, with the frits and other materials sold in
 * `region` ('' for anywhere). Additions are kept as they are and given to the core, as colorants are,
 * whether or not their line says addition, so Keep the colour keeps them and a rebuild never changes
 * them. A material in the base Glaze Vault does not know is a problem to say.
 */
export function setUpLead(
  content: RecipeContent,
  library: MaterialLibrary,
  { region, cone, standard = offeredRecords(library) }: { region: string; cone: string; standard?: SwapRecord[] }
): LeadSetup | { problem: string } {
  const lines: SwapRecord[] = [];
  const kept: RecipeLine[] = [];
  const additives: AdditiveRecord[] = [];
  for (const line of content.lines) {
    const words = line.material.trim();
    if (!words) continue;
    const amount = amountOf(line.amount);
    const record = !(amount > 0) ? null : recordOf(library, words, String(amount));
    if (asAddition(library, line)) {
      kept.push(line);
      if (record && !isProblem(record)) additives.push({ ...record, amount: String(amount) });
      continue;
    }
    if (isProblem(record)) return record;
    if (!record) {
      kept.push(line);
      continue;
    }
    lines.push(record);
  }
  const celsius = (LEAD_CONES.find((c) => c.cone === cone) ?? LEAD_CONES.find((c) => c.cone === FIRST_CONE))!.celsius;
  return { job: { lines, additives, standard, region, celsius }, kept, body: isBody(content.type), swaps: [] };
}

/** The clay Keep the colour puts with the frit (the core's clayFor): the recipe's own raw clay that is
 * still sold, a kaolin first, or the standard kaolin. */
export function colourClay(job: LeadJob): string | null {
  return clayFor(HOST, job.lines, job.standard)?.line ?? null;
}

/** What was done, as Glazecalc says it. */
export function leadHow(mode: LeadMode, cone: string, base: string, clay: string | null): string {
  return mode === 'rebuild'
    ? `Lead replaced for cone ${cone} on ${base}: the old recipe’s silica and alumina kept, with boron and other fluxes doing lead’s work.`
    : `Lead replaced: the colorants carried onto a lead-free base of ${base}${clay ? ` and ${clay}, 85 to 15` : ''}.`;
}

/** Said of every replacement, last, as Glazecalc says it. */
export const LEAD_AFTER = [
  'It will not match lead’s gloss, clarity or colour exactly: expect less brilliance, and possible clouding over red clay or crazing. Test a small batch on your own clay.',
  'Having no lead does not by itself make a glaze safe with food; that depends on the whole formula and the firing.'
];

/**
 * When the materials new to the recipe are not all sold in one market: where those not sold everywhere the
 * others are can be bought, by market, and how to keep to one. Null when one market has them all, or the
 * catalog does not say where they are sold.
 */
export function soldApart(brought: SwapRecord[]): string | null {
  const placed = brought.filter((m) => m.region?.length);
  if (placed.length < 2) return null;
  if (placed[0].region!.some((region) => placed.every((m) => m.region!.includes(region)))) return null;
  const markets = [...new Set(placed.flatMap((m) => m.region!))];
  const byWhere = new Map<string, string[]>();
  for (const m of placed.filter((p) => !markets.every((region) => p.region!.includes(region)))) {
    const where = marketsWords(m.region!);
    byWhere.set(where, [...(byWhere.get(where) ?? []), m.line]);
  }
  const where = [...byWhere].map(([market, names]) => `${listOf(names)} in ${market}`).join('; ');
  return `Not all sold in one place: ${where}. Choose where you buy, under Materials sold in, to use only what is sold there.`;
}
