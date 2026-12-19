// Swapping materials in a recipe, as the page sees it (docs/adr/0041-recipe-tools-from-the-core.md,
// stage 2): each line with what may take its place, the job for the core (swapRun.ts), and what comes
// back as recipe lines and words.
import { likeForLike, type Caution, type Suggestion } from '@glazecalc/core/recipe';
import { isBody } from './body';
import {
  amountOf,
  fitPool,
  isProblem,
  materialInput,
  sameName,
  type MaterialLibrary,
  type RecipeContent,
  type RecipeLine
} from './chemistry';
import { HOST } from './chemistryHost';
import { oldMaterials, type OldMaterial } from './recipeNotes';
import { recipeWords } from './recipeWords';
import type { SwapJob, SwapProblem, SwapRecord } from './swapRun';

/** A line of the recipe that can be swapped, with what the catalog says of its material. */
export interface SwapRow {
  /** Its place among the recipe's lines. */
  index: number;
  line: RecipeLine;
  /** When the catalog lists its material as no longer made or hard to get: what is used in its place now. */
  old: OldMaterial | null;
}

/** The recipe's lines with a material, each with what the catalog says of it. */
export function swapRows(content: RecipeContent, library: MaterialLibrary): SwapRow[] {
  const old = oldMaterials(content.lines, library);
  return content.lines.flatMap((line, index) =>
    line.material.trim() ? [{ index, line, old: old.find((o) => sameName(o.material, line.material)) ?? null }] : []
  );
}

/** What the lines are swapped for to start with: each old material, the first current material its
 * record names, as the core would choose with no region. */
export function firstSwaps(rows: SwapRow[]): Map<number, string> {
  return new Map(
    rows.flatMap((row) => (row.old?.substitutes.length ? [[row.index, row.old.substitutes[0].name] as const] : []))
  );
}

/** A swap set up for the core, with what it leaves to the page. */
export interface SwapSetup {
  job: SwapJob;
  /** The lines kept out of the core's sums, each swapped as chosen at its own amount: additions, lines
   * with no amount, and materials that add nothing once fired. */
  kept: RecipeLine[];
  /** Mostly clay: a body, slip or engobe. */
  body: boolean;
  /** Each swap chosen, by the line's words and the words chosen, in the recipe's order. */
  swaps: { from: string; to: string }[];
}

/** A mineral as a formula, not something to buy: "Soda Feldspar (theoretical)". The core leaves the
 * catalog's own out by their source (isIdealMineral); the formula materials carry none, but say so. */
const THEORETICAL = /\(theoretical\)/i;

/** A material as the swaps read it, by the words it was given; null when it adds nothing once fired. */
export function recordOf(library: MaterialLibrary, words: string, amount = ''): SwapRecord | null | { problem: string } {
  const input = materialInput(library, words);
  if (!input || isProblem(input)) return input;
  return { ...input, name: String(input.name ?? words.trim()), line: words.trim(), amount };
}

/**
 * The recipe set up for the core with the swaps chosen (line index to the words of the material to use
 * instead), and any materials to try. A material Glaze Vault does not know, or one with nothing once
 * fired in place of a base material, is a problem to say.
 */
export function setUpSwap(
  content: RecipeContent,
  chosen: ReadonlyMap<number, string>,
  library: MaterialLibrary
): SwapSetup | { problem: string } {
  const lines: SwapRecord[] = [];
  const kept: RecipeLine[] = [];
  const targets: Record<string, SwapRecord> = {};
  const swaps: SwapSetup['swaps'] = [];
  for (const [index, line] of content.lines.entries()) {
    const from = line.material.trim();
    if (!from) continue;
    const wanted = chosen.get(index)?.trim();
    const to = wanted && !sameName(wanted, from) ? wanted : undefined;
    if (to) swaps.push({ from, to });
    const amount = amountOf(line.amount);
    const record = line.addition || !(amount > 0) ? null : recordOf(library, from, String(amount));
    if (isProblem(record)) return record;
    if (!record) {
      if (to && typeof library.resolve(to) === 'string') return { problem: `${to} is not a material Glaze Vault knows.` };
      kept.push({ ...line, material: to ?? line.material });
      continue;
    }
    if (to) {
      const target = targets[to] ?? recordOf(library, to);
      if (!target) return { problem: `${to} adds nothing once fired, so it cannot take the place of ${from}.` };
      if (isProblem(target)) return target;
      targets[to] = target;
      record.swapTo = to;
    }
    lines.push(record);
  }
  return { job: { lines, targets, standard: offeredRecords(library) }, kept, body: isBody(content.type), swaps };
}

/** What the core may offer or bring in, as records: what Fit may choose from (none with lead), without
 * the minerals written as formulas. */
export function offeredRecords(library: MaterialLibrary): SwapRecord[] {
  return fitPool(library)
    .filter((name) => !THEORETICAL.test(name))
    .flatMap((name) => {
      const record = recordOf(library, name);
      return record && !isProblem(record) ? [record] : [];
    });
}

/** Materials the person added to try, as the swaps read them, or what is wrong with one. */
export function triesOf(library: MaterialLibrary, names: string[]): SwapRecord[] | { problem: string } {
  const tries: SwapRecord[] = [];
  for (const name of names) {
    const record = recordOf(library, name);
    if (isProblem(record)) return record;
    if (record) tries.push(record);
  }
  return tries;
}

/** The swapped recipe's lines: the base as the core gives it back, then the lines kept out of it. */
export function swappedLines(setup: { kept: RecipeLine[] }, materials: SwapRecord[]): RecipeLine[] {
  return [...materials.map((m) => ({ material: m.line, amount: m.amount ?? '' })), ...setup.kept];
}

/** Whether one material can take another's place gram for gram (the core's likeForLike); null when
 * either has no chemistry Glaze Vault can read. */
export function alikeNames(library: MaterialLibrary, from: string, to: string): boolean | null {
  const a = materialInput(library, from);
  const b = materialInput(library, to);
  if (!a || !b || isProblem(a) || isProblem(b)) return null;
  try {
    return likeForLike(HOST, a, b);
  } catch {
    return null;
  }
}

/** Why a swap could not be worked out, in words. */
export function problemWords(problem: SwapProblem): string {
  return 'words' in problem ? problem.words : recipeWords(problem);
}

/** Below this the suggestion's oxides come close to the old recipe's (Glazecalc's CLOSE). */
const CLOSE = 1;
/** More than this above the best the materials could do, and it could come nearer (COULD_BE_NEARER). */
export const COULD_BE_NEARER = 0.5;

/** How near a suggestion or a match comes to the old recipe, as Glazecalc says it; or a recipe rebuilt
 * without lead (`aim` 'lead') to the lead-free formula for its firing, which the page does not show. */
export function nearWords(suggestion: Pick<Suggestion<SwapRecord>, 'report'>, aim: 'old' | 'lead' = 'old'): string {
  const { miss, best } = suggestion.report;
  if (aim === 'lead') {
    if (miss < CLOSE) return 'Its fired oxides come close to the lead-free formula for the firing.';
    if (miss - best < COULD_BE_NEARER) return 'This is as near to the lead-free formula for the firing as these materials come.';
    return 'These materials could come nearer to the lead-free formula for the firing: see what would help, below.';
  }
  if (miss < CLOSE) return 'Its fired oxides come close to the old recipe’s.';
  if (miss - best < COULD_BE_NEARER) {
    return 'This is as near to the old recipe’s fired oxides as these materials come: the unity formula below shows which oxides are off.';
  }
  return 'These materials could come nearer to the old recipe’s fired oxides: see what would help, below.';
}

/** How near a suggestion comes, in a few words for a list of recipes. */
export function nearShort(suggestion: Pick<Suggestion<SwapRecord>, 'report'>): string {
  const { miss, best } = suggestion.report;
  if (miss < CLOSE) return 'Comes close to the old recipe';
  if (miss - best < COULD_BE_NEARER) return 'As near as these materials come';
  return 'Could come nearer';
}

/** What holds for a body as for a glaze: its expansion, and an amount too small to weigh well. The glaze
 * limits (boron, alumina, raw clay…) do not. */
const BODY_CHECKS: ReadonlySet<Caution['check']> = new Set(['expansion-rises', 'expansion-falls', 'small-amount']);

/** The cautions to show: for a body, only those that hold for one. */
export function cautionsFor(cautions: Caution[], body: boolean): Caution[] {
  return body ? cautions.filter((caution) => BODY_CHECKS.has(caution.check)) : cautions;
}

/** Said of every swap in a body (Aaron, 2026-12-16). */
export const BODY_CAUTION =
  'The chemistry says nothing of how a body throws, dries, shrinks or casts: test this one before making it in quantity.';
