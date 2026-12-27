// On hand (docs/adr/0041-recipe-tools-from-the-core.md, stage 4): which materials a collection has, not
// how much, kept and shared as price lists are, so a recipe can be made again from only those (match.ts).
import { isProblem, materialInput, normalize, standardNamed, type MaterialLibrary } from './chemistry';
import { priceListFor } from './prices';

/** What the core keeps for an On hand list: the materials by name, as recipes name them. */
export interface OnHandContent {
  materials: string[];
}

export const EMPTY_ON_HAND: OnHandContent = { materials: [] };

/** Which material a name is, for a list: one of the person's own by its name, a standard one by the
 * catalog's record, whatever it is called ("Quartz" is Silica), else the name. */
export function materialOf(library: MaterialLibrary | undefined, name: string): string {
  const key = normalize(name);
  if (!library || library.own.some((material) => normalize(material.name) === key)) return key;
  const standard = standardNamed(name);
  return standard ? `standard:${normalize(standard)}` : key;
}

/** The list with `names` added, each material once by whatever name it was first given, blank names left
 * out, in alphabetical order. */
export function withMaterials(list: OnHandContent, names: string[], library?: MaterialLibrary): OnHandContent {
  const kept = new Map<string, string>();
  for (const name of [...list.materials, ...names]) {
    const trimmed = name.trim();
    const material = materialOf(library, trimmed);
    if (trimmed && !kept.has(material)) kept.set(material, trimmed);
  }
  const materials = [...kept.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  return { ...list, materials };
}

/** The list without a material: by that name, or with `library`, by any name it is on the list by, as
 * a match shows a material on it twice as one. */
export function withoutMaterial(list: OnHandContent, name: string, library?: MaterialLibrary): OnHandContent {
  const material = materialOf(library, name);
  return { ...list, materials: list.materials.filter((m) => materialOf(library, m) !== material) };
}

/** Whether a material is on the list, by any name it is known by. */
export function onHand(list: OnHandContent, name: string, library?: MaterialLibrary): boolean {
  const material = materialOf(library, name);
  return list.materials.some((m) => materialOf(library, m) === material);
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
