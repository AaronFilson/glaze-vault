// On hand (docs/adr/0041-recipe-tools-from-the-core.md, stage 4): which materials a collection has, not
// how much, kept and shared as price lists are, so a recipe can be made again from only those (match.ts).
import { isProblem, materialInput, normalize, type MaterialLibrary } from './chemistry';
import { priceListFor } from './prices';

/** What the core keeps for an On hand list: the materials by name, as recipes name them. */
export interface OnHandContent {
  materials: string[];
}

export const EMPTY_ON_HAND: OnHandContent = { materials: [] };

/** The list with `names` added, each material once, blank names left out, in alphabetical order. */
export function withMaterials(list: OnHandContent, names: string[]): OnHandContent {
  const kept = new Map<string, string>();
  for (const name of [...list.materials, ...names]) {
    const trimmed = name.trim();
    if (trimmed && !kept.has(normalize(trimmed))) kept.set(normalize(trimmed), trimmed);
  }
  const materials = [...kept.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  return { ...list, materials };
}

/** The list without a material. */
export function withoutMaterial(list: OnHandContent, name: string): OnHandContent {
  return { ...list, materials: list.materials.filter((m) => normalize(m) !== normalize(name)) };
}

/** Whether a material is on the list, by its name as recipes are matched to materials. */
export function onHand(list: OnHandContent, name: string): boolean {
  return list.materials.some((m) => normalize(m) === normalize(name));
}

/** Why a material on a list cannot be matched with, or null: one Glaze Vault does not know, or one that
 * adds nothing once fired. */
export function unusableWhy(library: MaterialLibrary, name: string): string | null {
  const input = materialInput(library, name);
  return isProblem(input) ? 'not a material Glaze Vault knows' : input ? null : 'adds nothing once fired';
}

/** The On hand list a recipe in `collection` is matched with: that collection's own, or else the newest
 * this person can open, as with prices. `lists` are newest first, as the core lists them. */
export function onHandListFor<List extends { collectionId?: string }>(
  lists: List[],
  collection: string | null | undefined
): List | null {
  return priceListFor(lists, collection);
}
