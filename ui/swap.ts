// Swapping materials in a recipe, as the page sees it (docs/adr/0041-recipe-tools-from-the-core.md,
// stage 2): each line with what may take its place, the job for the core (swapRun.ts), and what comes
// back as recipe lines and words.
import { MOLAR_MASS } from '@glazecalc/catalog/host';
import { molesPerGram } from '@glazecalc/core/chemistry';
import {
  isRawClay,
  likeForLike,
  type AdditiveRecord,
  type Caution,
  type MaterialRecord,
  type Suggestion
} from '@glazecalc/core/recipe';
import type { MaterialClass } from '@glazecalc/core';
import { isBody } from './body';
import {
  amountOf,
  fitPool,
  isProblem,
  materialInput,
  sameName,
  standardNamed,
  type MaterialContent,
  type MaterialInput,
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
  // A material named two ways in one recipe has one note, found by the catalog's record; the person's own
  // of a standard name is theirs (oldMaterials).
  const own = (name: string) => library.own.some((material) => sameName(material.name, name));
  const same = (a: string, b: string) =>
    sameName(a, b) || (!own(b) && !!standardNamed(a) && standardNamed(a) === standardNamed(b));
  return content.lines.flatMap((line, index) =>
    line.material.trim() ? [{ index, line, old: old.find((o) => same(o.material, line.material)) ?? null }] : []
  );
}

/** What the lines are swapped for to start with: each old material, the first current material its
 * record names, as the core would choose with no region. */
export function firstSwaps(rows: SwapRow[]): Map<number, string> {
  return new Map(
    rows.flatMap((row) => (row.old?.substitutes.length ? [[row.index, row.old.substitutes[0].name] as const] : []))
  );
}

/** A line kept out of the core's sums, with its place in the recipe. */
export type KeptLine = RecipeLine & { index?: number };

/** A swap set up for the core, with what it leaves to the page. */
export interface SwapSetup {
  job: SwapJob;
  /** The recipe's lines as they were, for putting the swapped ones back in their places. */
  from: RecipeLine[];
  /** The lines kept out of the core's sums, each swapped as chosen at its own amount: additions, lines
   * with no amount, and materials that add nothing once fired. */
  kept: KeptLine[];
  /** Mostly clay: a body, slip or engobe. */
  body: boolean;
  /** Each swap chosen, by the line's words and the words chosen, in the recipe's order. */
  swaps: { from: string; to: string }[];
}

/** A mineral as a formula, not something to buy: "Soda Feldspar (theoretical)". The core leaves the
 * catalog's own out by their source (isIdealMineral); the formula materials carry none, but say so. */
const THEORETICAL = /\(theoretical\)/i;

/** The catalog's category for a class of the person's own material, as its own records carry one. */
const CLASS_CATEGORY: Partial<Record<MaterialClass, string>> = {
  kaolin: 'clay',
  'ball clay': 'clay',
  'fire clay': 'clay',
  'stoneware clay': 'clay',
  'earthenware clay': 'clay',
  grog: 'clay',
  plasticizer: 'suspender',
  feldspar: 'feldspar',
  'nepheline syenite': 'feldspar',
  silica: 'silica',
  talc: 'flux',
  wollastonite: 'flux',
  refractory: 'alumina'
};

/**
 * What the core's recipe tools read of a record beside its chemistry, for one of the person's own: the
 * catalog's records carry a category and their oxides as fields, and the lead rebuild finds the recipe's
 * clay and silica by the one and lead and colorants by the other. A category from the material's kind
 * or class, or, for a raw material of no class, raw clay as the core tells it by its analysis; and its
 * oxides as percent of its weight.
 */
function ownTraits(material: MaterialContent, input: MaterialInput): Pick<MaterialRecord, 'category' | 'fields'> {
  let fields: MaterialRecord['fields'] = [];
  try {
    fields = Object.entries(molesPerGram(HOST, input)).flatMap(([name, moles]) =>
      moles > 0 && MOLAR_MASS[name] ? [{ name, amount: moles * MOLAR_MASS[name] * 100 }] : []
    );
  } catch {
    // Its chemistry cannot be read: the core says so where it reads it.
  }
  const category =
    material.category === 'frit'
      ? 'frit'
      : material.category === 'colorant'
        ? 'colorant'
        : material.category === 'additive'
          ? 'other'
          : material.class
            ? CLASS_CATEGORY[material.class]
            : isRawClay(HOST, input as MaterialRecord)
              ? 'clay'
              : undefined;
  return { ...(category ? { category } : {}), fields };
}

/** A material as the swaps read it, by the words it was given; null when it adds nothing once fired. */
export function recordOf(library: MaterialLibrary, words: string, amount = ''): SwapRecord | null | { problem: string } {
  const input = materialInput(library, words);
  if (!input || isProblem(input)) return input;
  const own = library.own.find((material) => sameName(material.name, words));
  return {
    ...input,
    ...(own ? ownTraits(own, input) : {}),
    name: String(input.name ?? words.trim()),
    line: words.trim(),
    amount
  };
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
  const kept: KeptLine[] = [];
  const additives: AdditiveRecord[] = [];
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
      const keptLine = { ...line, material: to ?? line.material };
      kept.push({ ...keptLine, index });
      // An addition counts for the cautions that read colors (zinc with chrome), as it is to be.
      const added = line.addition && amount > 0 ? recordOf(library, keptLine.material, String(amount)) : null;
      if (added && !isProblem(added)) additives.push({ ...added, amount: String(amount) });
      continue;
    }
    if (to) {
      const target = targets[to] ?? recordOf(library, to);
      if (!target) return { problem: `${to} adds nothing once fired, so it cannot take the place of ${from}.` };
      if (isProblem(target)) return target;
      targets[to] = target;
      record.swapTo = to;
    }
    lines.push({ ...record, index });
  }
  return {
    job: { lines, targets, standard: offeredRecords(library), additives },
    from: content.lines,
    kept,
    body: isBody(content.type),
    swaps
  };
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

/**
 * The recipe's lines as the core gives them back. After a swap, each line stays in its place, the material
 * chosen in the old one's, its amount as it was typed where it has not changed, and a material the core
 * brought in after the base; else (a match, a rebuild) the base as the core gives it, then the lines kept
 * out of it.
 */
export function swappedLines(
  setup: { kept: KeptLine[]; from?: RecipeLine[]; job: { lines: SwapRecord[]; targets?: SwapJob['targets'] } },
  materials: SwapRecord[]
): RecipeLine[] {
  const lineOf = (m: SwapRecord): RecipeLine => ({ material: m.line, amount: m.amount ?? '' });
  const plain = ({ index: _, ...line }: KeptLine): RecipeLine => line;
  const { from, job } = setup;
  if (!from) return [...materials.map(lineOf), ...setup.kept.map(plain)];
  const left = [...materials];
  const placed = setup.kept.map((line) => ({ index: line.index ?? from.length, line: plain(line) }));
  for (const record of job.lines) {
    const name = record.swapTo ? (job.targets?.[record.swapTo]?.name ?? record.name) : record.name;
    const found = left.findIndex((m) => m.name === name);
    // Left out by the core, or one with the same material before it took its amount too.
    if (found < 0 || record.index === undefined) continue;
    const [now] = left.splice(found, 1);
    const was = from[record.index];
    placed.push({
      index: record.index,
      line: {
        ...was,
        material: now.line,
        amount: amountOf(was.amount) === amountOf(now.amount ?? '') ? was.amount : (now.amount ?? '')
      }
    });
  }
  const lines = placed.sort((a, b) => a.index - b.index).map((p) => p.line);
  const afterBase = lines.reduce((last, line, i) => (line.addition ? last : i + 1), 0);
  lines.splice(afterBase, 0, ...left.map(lineOf));
  return lines;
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
