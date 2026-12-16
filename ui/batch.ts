// Scaling a recipe to a batch, for the batch sheet, and batch sheets kept for a batch operator.
import type { RecipeHead, Revision } from './api';
import { amountOf, sameName, type RecipeContent, type RecipeLine } from './chemistry';
import type { Hazard } from './recipeNotes';

export type BatchUnit = 'g' | 'kg' | 'lb' | 'oz';

export const BATCH_UNITS: { unit: BatchUnit; label: string; decimals: number }[] = [
  { unit: 'g', label: 'grams', decimals: 1 },
  { unit: 'kg', label: 'kilograms', decimals: 3 },
  { unit: 'lb', label: 'pounds', decimals: 3 },
  { unit: 'oz', label: 'ounces', decimals: 2 }
];

export interface BatchLine {
  material: string;
  /** Of the base: additions are on top of its 100. */
  percent: number;
  weight: number;
  addition: boolean;
}

export interface Batch {
  lines: BatchLine[];
  total: number;
}

/** The lines that have a material and a positive amount, with the amounts as numbers. */
export function usableLines(lines: RecipeLine[]): { material: string; amount: number; addition: boolean }[] {
  return lines
    .map((line) => ({ material: line.material.trim(), amount: amountOf(line.amount), addition: !!line.addition }))
    .filter((line) => line.material && Number.isFinite(line.amount) && line.amount > 0);
}

/** What the percentages are of: the base, without the lines added on top. When every line is
 * marked as an addition, there is no base, and they are all counted. */
export function baseOf(lines: { amount: number; addition: boolean }[]): number {
  const base = lines.filter((line) => !line.addition).reduce((total, line) => total + line.amount, 0);
  return base || lines.reduce((total, line) => total + line.amount, 0);
}

/** Every line's share of the base, and its weight in a batch whose base weighs `size`. Additions
 * go on top, so the batch weighs more than `size` when there are any. */
export function scaleBatch(lines: RecipeLine[], size: number): Batch | null {
  const usable = usableLines(lines);
  const base = baseOf(usable);
  if (!base || !(size > 0)) return null;
  const scaled = usable.map((line) => ({
    material: line.material,
    percent: (line.amount / base) * 100,
    weight: (line.amount / base) * size,
    addition: line.addition
  }));
  return { lines: scaled, total: scaled.reduce((total, line) => total + line.weight, 0) };
}

export function formatWeight(weight: number, unit: BatchUnit): string {
  const decimals = BATCH_UNITS.find((u) => u.unit === unit)?.decimals ?? 2;
  return weight.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** What the core keeps for a batch sheet (ADR 12): a recipe's lines with each material named by
 * its in-house code, and the recipe and revision it was made from. A batch operator can open
 * these and nothing else. */
export interface BatchSheetContent extends RecipeContent {
  recipe: string | null;
  recipeNumber: number | null;
  /** Lead or barium in the revision it was made from, for whoever weighs it out (ADR 41). Missing on a
   * sheet made before sheets said so. */
  contains?: Hazard[];
}

export type BatchSheet = Revision<BatchSheetContent>;

/** A code a material has been given on a batch sheet. */
export interface CodePair {
  material: string;
  code: string;
}

/** A recipe's batch sheet, with `codes` in the order of its lines that have an amount, and what whoever
 * weighs it out is told. */
export function sheetFrom(
  recipe: RecipeHead,
  codes: string[],
  name: string,
  notes: string,
  contains: Hazard[]
): BatchSheetContent {
  return {
    name,
    notes,
    lines: usableLines(recipe.content.lines).map((line, i) => ({
      material: codes[i].trim(),
      amount: String(line.amount),
      ...(line.addition ? { addition: true } : {})
    })),
    recipe: recipe.recordId,
    recipeNumber: recipe.number,
    contains
  };
}

/** The codes on sheets, matched to the materials of the revisions they were made from. */
export function knownCodes(pairs: { recipe: RecipeContent; sheet: BatchSheetContent }[]): CodePair[] {
  const found: CodePair[] = [];
  for (const { recipe, sheet } of pairs) {
    const lines = usableLines(recipe.lines);
    if (lines.length !== sheet.lines.length) continue;
    lines.forEach((line, i) => {
      const code = sheet.lines[i].material.trim();
      if (code && !found.some((k) => sameName(k.material, line.material))) found.push({ material: line.material, code });
    });
  }
  return found;
}

const sameCode = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What is wrong with the codes typed for `materials`, if anything: each needs one, and a code
 * stands for one material, here and on the sheets already made. */
export function codeProblem(materials: string[], codes: string[], known: CodePair[]): string | null {
  if (codes.some((code) => !code.trim())) return 'Give each material a code.';
  for (const [i, code] of codes.entries()) {
    const other =
      materials.find((material, j) => j < i && sameCode(codes[j], code) && !sameName(material, materials[i])) ??
      known.find((k) => sameCode(k.code, code) && !sameName(k.material, materials[i]))?.material;
    if (other) return `${code.trim()} is already the code for ${other}. Give each material its own.`;
  }
  return null;
}
