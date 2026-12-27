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

/** Which material a name is, for telling whether a recipe's materials changed: by default its name. */
export type MaterialKey = (name: string) => string;

/** A line as it counts for a glaze: its material, its amount as a number, and whether it is an addition.
 * Lines with no material do not count. */
const lineKey = (line: RecipeLine, materialKey: MaterialKey) => {
  const amount = amountOf(line.amount);
  const weight = Number.isFinite(amount) ? amount : line.amount.trim();
  return `${materialKey(line.material)}|${weight}|${line.addition ? 1 : 0}`;
};

/** Whether two revisions have the same materials at the same amounts, in any order: the same material
 * by another name (an alias, or one of the person's own renamed) is the same, as `materialKey` tells. */
export function sameLines(a: RecipeLine[], b: RecipeLine[], materialKey: MaterialKey = normalize): boolean {
  const keys = (lines: RecipeLine[]) =>
    lines
      .filter((line) => line.material.trim())
      .map((line) => lineKey(line, materialKey))
      .sort()
      .join('\n');
  return keys(a) === keys(b);
}

/**
 * Which material a name is: one of the person's own by its record, now or by a name it once had (from
 * their history, `formerly`, normalized name to record), a standard one by the catalog's record, whatever
 * it is called, else the name.
 */
export function materialKeyOf(
  own: { recordId: string; content: { name: string } }[],
  formerly: ReadonlyMap<string, string>,
  standardNamed: (name: string) => string | null
): MaterialKey {
  return (name) => {
    const key = normalize(name);
    const mine = own.find((material) => normalize(material.content.name) === key);
    if (mine) return `own:${mine.recordId}`;
    const was = formerly.get(key);
    if (was) return `own:${was}`;
    const standard = standardNamed(name);
    return standard ? `standard:${normalize(standard)}` : key;
  };
}

export const UNFIRED = 'Not fired since its materials changed';
