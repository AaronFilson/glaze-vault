// Matching a recipe with what is on hand (docs/adr/0041-recipe-tools-from-the-core.md, stage 4), as the
// page sees it: each material on the On hand list with how the match may use it, the job for the core's
// matchFromShelf (swapRun.ts, in the worker), and what comes back as recipe lines.
import type { AdditiveRecord } from '@glazecalc/core/recipe';
import { isBody } from './body';
import { amountOf, isProblem, sameName, type MaterialLibrary, type RecipeContent, type RecipeLine } from './chemistry';
import { HOST } from './chemistryHost';
import { materialOf, unusableWhy } from './onHand';
import { leadNote } from './recipeNotes';
import { recordOf } from './swap';
import type { MatchJob, SwapRecord } from './swapRun';

/** How the match may use a material on hand. */
export type Use = 'may' | 'must' | 'out';

/** A material on the list, with how the match may use it. */
export interface MatchRow {
  /** As the list names it. */
  name: string;
  use: Use;
  lead: boolean;
  /** Why the match cannot use it at all, or null. */
  unusable: string | null;
}

/**
 * Each material on the list with how the match uses it: as chosen before (`chosen`, by name), or to start
 * with, may use, except one with lead when the recipe has none, which starts left out. One Glaze Vault
 * does not know, or that adds nothing once fired, cannot be used.
 */
export function matchRows(
  materials: string[],
  content: RecipeContent,
  library: MaterialLibrary,
  chosen: ReadonlyMap<string, Use> = new Map()
): MatchRow[] {
  return rowsFor(materials, !!leadNote(content.lines, library), library, chosen);
}

/**
 * Each material with how a match or a recipe from a formula (solve.ts) uses it: as chosen before, or to
 * start with, may use, except one with lead when lead is not wanted, which starts left out. One Glaze Vault
 * does not know, or that adds nothing once fired, cannot be used.
 */
export function rowsFor(
  materials: string[],
  leadWanted: boolean,
  library: MaterialLibrary,
  chosen: ReadonlyMap<string, Use> = new Map()
): MatchRow[] {
  // A material on the list by two names (Quartz and Silica) is one row, by the first.
  const seen = new Set<string>();
  return materials.flatMap((name) => {
    const material = materialOf(library, name);
    if (seen.has(material)) return [];
    seen.add(material);
    const unusable = unusableWhy(library, name);
    const lead = !unusable && !!leadNote([{ material: name, amount: '1' }], library);
    const was = [...chosen].find(([n]) => sameName(n, name))?.[1];
    const use: Use = unusable ? 'out' : (was ?? (lead && !leadWanted ? 'out' : 'may'));
    return [{ name, use, lead, unusable }];
  });
}

/** A match set up for the core, with what it leaves to the page. */
export interface MatchSetup {
  job: MatchJob;
  /** The lines kept out of the match, as they are: additions, lines with no amount, and materials that
   * add nothing once fired. */
  kept: RecipeLine[];
  /** Mostly clay: a body, slip or engobe. */
  body: boolean;
  /** No swaps: what changed is the core's to say (SwapResult reads this as a swap's setup). */
  swaps: { from: string; to: string }[];
  /** The materials of the lines kept as they are that are not on hand, such as a colorant. */
  notOnHand: string[];
  /** The list's name for each material the match may use, by the words of its line in the result. */
  rowOf: Record<string, string>;
}

/** The host's id for a record, as the core compares them. */
const idOf = (record: SwapRecord): unknown => (HOST.idOf ? HOST.idOf(record) : record.name);

/**
 * The recipe and the materials on hand set up for the core. A material on hand that is also in the
 * recipe keeps the recipe's words for it ("Flint" on the list, "Silica" in the recipe). A material in
 * the recipe Glaze Vault does not know, or nothing on hand to use, is a problem to say.
 */
export function setUpMatch(
  content: RecipeContent,
  rows: MatchRow[],
  library: MaterialLibrary
): MatchSetup | { problem: string } {
  if (!rows.length) return { problem: 'There are no materials on hand to match with: add the materials you have.' };
  const lines: SwapRecord[] = [];
  const kept: RecipeLine[] = [];
  const additives: AdditiveRecord[] = [];
  for (const line of content.lines) {
    const words = line.material.trim();
    if (!words) continue;
    const amount = amountOf(line.amount);
    const record = !(amount > 0) ? null : recordOf(library, words, String(amount));
    if (line.addition) {
      // A stain Glaze Vault does not know stays as it is, as it does in the unity formula.
      kept.push(line);
      if (record && !isProblem(record)) additives.push({ ...record, amount: String(amount) });
      continue;
    }
    if (isProblem(record)) return record;
    if (!record) {
      kept.push(line);
      continue;
    }
    // A material on two lines (Silica 20 and Quartz 10) is matched as one, at both amounts.
    const same = lines.find((other) => idOf(other) === idOf(record));
    if (same) same.amount = String(amountOf(same.amount ?? '') + amount);
    else lines.push(record);
  }
  const shelf: MatchJob['shelf'] = [];
  const rowOf: Record<string, string> = {};
  const onHandIds = new Set<unknown>();
  for (const row of rows) {
    const record = recordOf(library, row.name);
    if (!record || isProblem(record)) continue;
    if (onHandIds.has(idOf(record))) continue;
    onHandIds.add(idOf(record));
    if (row.use === 'out') continue;
    const inRecipe = lines.find((line) => idOf(line) === idOf(record));
    const material = inRecipe ? { ...record, line: inRecipe.line } : record;
    rowOf[material.line] = row.name;
    shelf.push({ material, must: row.use === 'must' });
  }
  if (!shelf.length) return { problem: 'Every material on hand is left out: let the match use some.' };
  const isOnHand = (name: string) => {
    if (rows.some((row) => sameName(row.name, name))) return true;
    const record = recordOf(library, name);
    return !!record && !isProblem(record) && onHandIds.has(idOf(record));
  };
  const notOnHand = kept
    .map((line) => line.material.trim())
    .filter((name, i, all) => all.indexOf(name) === i && !isOnHand(name));
  return { job: { lines, shelf, additives }, kept, body: isBody(content.type), swaps: [], notOnHand, rowOf };
}
