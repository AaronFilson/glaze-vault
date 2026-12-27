// Swapping a material in every recipe that uses it (docs/adr/0041-recipe-tools-from-the-core.md, stage 3):
// which recipes those are, which of them may be changed, and what is said of those left out. Each recipe
// is then swapped as one is (swap.ts), and all are saved in one step.
import type { Access, RecipeHead } from './api';
import type { BatchSheet } from './batch';
import { sameName, type MaterialLibrary, type RecipeContent } from './chemistry';
import { canEdit, may } from './team';

/** Whether two names are one material: the same name, or two names of one standard material ("Custer"
 * and "Custer Spar"). A person's own material is only ever its own name. */
export function sameMaterial(library: MaterialLibrary, a: string, b: string): boolean {
  if (sameName(a, b)) return true;
  const [x, y] = [library.resolve(a), library.resolve(b)];
  return typeof x === 'object' && x === y;
}

/** The recipes that use a material, among those whose chemistry this person reads, in the list's order. */
export function recipesUsing(
  recipes: RecipeHead[],
  library: MaterialLibrary,
  access: Access | null,
  material: string
): RecipeHead[] {
  if (!material.trim()) return [];
  return recipes.filter(
    (r) =>
      may(access, r.collectionId, 'chemistry') &&
      r.content.lines.some((line) => line.material.trim() && sameMaterial(library, line.material, material))
  );
}

/** For a recipe, its lines of the material, by index, each to be swapped for `to`. */
export function swapsOf(content: RecipeContent, library: MaterialLibrary, from: string, to: string): Map<number, string> {
  return new Map(
    content.lines.flatMap((line, index) =>
      line.material.trim() && sameMaterial(library, line.material, from) ? [[index, to] as const] : []
    )
  );
}

/** Why a recipe that uses the material cannot be swapped now, or null. `unsaved` is the recipe open
 * with changes not saved, whose save would otherwise fork it; `held`, the recipes someone is changing
 * on another computer, by who (checkouts, on a computer that syncs), whose save the vault refuses. */
export function leftOutWhy(
  head: RecipeHead,
  access: Access | null,
  unsaved: string | null,
  held: ReadonlyMap<string, string> = new Map()
): string | null {
  if (!canEdit(access, head.collectionId)) return 'You may not change it.';
  if (head.forks?.length) return 'Two versions of it wait to be settled: keep one first.';
  if (head.recordId === unsaved) return 'It has changes not saved: save or discard them first.';
  const by = held.get(head.recordId);
  if (by !== undefined) return `${by || 'Someone'} is changing it on another computer: swap it once they are done.`;
  return null;
}

/** The materials the recipes use, as they name them, once each, for the list to choose from. */
export function materialsUsed(recipes: RecipeHead[], access: Access | null): string[] {
  const names: string[] = [];
  for (const r of recipes) {
    if (!may(access, r.collectionId, 'chemistry')) continue;
    for (const line of r.content.lines) {
      const name = line.material.trim();
      if (name && !names.some((n) => sameName(n, name))) names.push(name);
    }
  }
  return names.sort((a, b) => a.localeCompare(b));
}

/** The batch sheets of the recipes saved, all made from an earlier revision and so now behind. */
export function sheetsBehind(sheets: BatchSheet[], saved: RecipeHead[]): BatchSheet[] {
  return sheets.filter((sheet) =>
    saved.some((r) => r.recordId === sheet.content.recipe && (sheet.content.recipeNumber ?? 0) < r.number)
  );
}
