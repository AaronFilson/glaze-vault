// Not fired since its materials changed (docs/adr/0041-recipe-tools-from-the-core.md, stage 3): a recipe
// whose firing log has a firing of an earlier revision, and whose materials or amounts have changed since,
// as after a swap, is a glaze nobody has fired yet. It says so until a firing of the new revision is
// logged. A recipe never logged says nothing.
import { amountOf, normalize, type RecipeLine } from './chemistry';
import type { Firing } from './firing';

/** A recipe's newest firing in the log: the revision fired, and the day. */
export interface LastFiring {
  number: number;
  firedOn: string;
}

/** Each recipe's latest revision in the firing log, by record. A glaze fired on a body says which body,
 * not which revision of it, so it counts only for the glaze. */
export function lastFirings(firings: Firing[]): Map<string, LastFiring> {
  const last = new Map<string, LastFiring>();
  for (const { content } of firings) {
    if (!content.recipe || content.recipeNumber === null || content.recipeNumber === undefined) continue;
    const before = last.get(content.recipe);
    if (
      !before ||
      content.recipeNumber > before.number ||
      (content.recipeNumber === before.number && content.firedOn > before.firedOn)
    ) {
      last.set(content.recipe, { number: content.recipeNumber, firedOn: content.firedOn });
    }
  }
  return last;
}

/** A line as it counts for a glaze: its material by name, its amount as a number, and whether it is an
 * addition. Lines with no material do not count. */
const lineKey = (line: RecipeLine) => {
  const amount = amountOf(line.amount);
  return `${normalize(line.material)}|${Number.isFinite(amount) ? amount : line.amount.trim()}|${line.addition ? 1 : 0}`;
};

/** Whether two revisions have the same materials at the same amounts, in any order. */
export function sameLines(a: RecipeLine[], b: RecipeLine[]): boolean {
  const keys = (lines: RecipeLine[]) =>
    lines
      .filter((line) => line.material.trim())
      .map(lineKey)
      .sort()
      .join('\n');
  return keys(a) === keys(b);
}

export const UNFIRED = 'Not fired since its materials changed';
