// Glazecalc's chemistry core and standard catalog (docs/adr/0002-chemistry-copy.md).
import type { DataSheet as CoreDataSheet, MaterialClass, MaterialInput, OxideGroup } from '@glazecalc/core';
import { calculateBody, effectiveSheet, type BodyResult as CoreBodyResult } from '@glazecalc/core/body';
import {
  calculateUMF,
  materialWeights,
  molesPerGram,
  type UmfResult as CoreUmfResult
} from '@glazecalc/core/chemistry';
import { MOLAR_MASS, OXIDE_GROUPS } from '@glazecalc/catalog/host';
import { readRecords } from '@glazecalc/catalog/standard';
import { FORMULA_MATERIALS, nameKey } from '@glazecalc/catalog/text';
import { HOST, inWords, wordedWarnings, type WordedWarning } from './chemistryHost';
import type { AdditionsChoice } from './formulaView';
import type { DataSheet } from './materialData';
import type { RecipeDetails } from './recipeFields';
import additivesNdjson from '../lib/catalog/data/additives.ndjson?raw';
import materialsNdjson from '../lib/catalog/data/materials.ndjson?raw';

export type { MaterialInput, OxideGroup };

export interface UmfResult extends Omit<CoreUmfResult, 'warningCodes'> {
  warnings: string[];
  warningCodes: WordedWarning[];
}

export interface BodyAnalysisResult extends Omit<CoreBodyResult, 'warningCodes'> {
  warnings: string[];
  warningCodes: WordedWarning[];
}

export interface StandardMaterial extends MaterialInput {
  name: string;
  uuid?: string;
  ownedBy?: string;
  aliases?: string[];
  category?: string;
  status?: string;
  noChemistry?: boolean;
  traits?: Record<string, unknown>;
}

export interface RecipeLine {
  material: string;
  amount: string;
  /** On top of the base: the other lines add up to 100, and this is added to them, as grog or a
   * colorant often is. Missing means part of the base. */
  addition?: boolean;
}

/** What the core stores, encrypted, for each revision of a recipe, with its optional details. */
export interface RecipeContent extends RecipeDetails {
  name: string;
  lines: RecipeLine[];
  notes: string;
}

export type MaterialCategory = 'material' | 'frit' | 'colorant' | 'additive';

export const MATERIAL_CATEGORIES: { category: MaterialCategory; label: string }[] = [
  { category: 'material', label: 'Raw material' },
  { category: 'frit', label: 'Frit' },
  { category: 'colorant', label: 'Colorant or stain' },
  { category: 'additive', label: 'Opacifier, suspender or other additive' }
];

export interface OxideLine {
  oxide: string;
  /** Weight percent of the raw material, as on a supplier's data sheet. */
  percent: string;
}

export interface FormulaLine {
  /** An oxide, or a volatile: H2O, CO2 or SO3. */
  oxide: string;
  moles: string;
}

/** What the core stores, encrypted, for each revision of a person's own material. */
export interface MaterialContent {
  name: string;
  category: MaterialCategory;
  /** How the chemistry is given: an analysis, as on a data sheet (the default), or a molar
   * formula, such as kaolin's Al2O3·2SiO2·2H2O. Both are kept while switching between them. */
  basis?: 'analysis' | 'formula';
  oxides: OxideLine[];
  /** Loss on ignition, percent. */
  loi: string;
  formula?: FormulaLine[];
  notes: string;
  /** What it is, as a body formulator sorts materials: ball clay, kaolin, grog. */
  class?: MaterialClass;
  /** Its data sheet's physical values. */
  sheet?: DataSheet;
}

/** Every oxide the chemistry knows, in the order of its columns. */
export const OXIDES: string[] = Object.keys(OXIDE_GROUPS);
/** What a formula can hold: the oxides, and what burns off. */
export const FORMULA_PARTS: string[] = [
  ...OXIDES,
  ...Object.keys(MOLAR_MASS).filter((part) => !(part in OXIDE_GROUPS))
];

/** A recipe's additions on top of the base, beside its unity formula (ADR 40). */
export interface AdditionsPart {
  /** Counted in the formula at their weight in the batch, or kept apart from it. */
  counted: boolean;
  lines: { material: string; amount: number }[];
  /** Kept apart: the oxides they bring, in moles on the base's unity formula's scale, by group
   * and largest first. Empty when counted, or when the base has no unity formula. */
  oxides: [string, number][];
  /** Kept apart: those that add nothing once fired, and what is wrong with others, such as a
   * material Glaze Vault does not know: the base's formula stands without them. */
  noOxides: string[];
  problems: string[];
}

export type GlazeAnalysis =
  | { result: UmfResult; problem?: undefined; noOxides: string[]; additions?: AdditionsPart }
  | { problem: string; result?: undefined; additions?: undefined }
  | null;

export type Analysis =
  | { result: UmfResult | BodyAnalysisResult; problem?: undefined; noOxides: string[]; additions?: AdditionsPart }
  | { problem: string; result?: undefined; additions?: undefined }
  | null;

/** Names compare ignoring case, spaces, punctuation and accents, keeping letters in any script. */
export const normalize = (name: string): string => nameKey(name);

export const sameName = (a: string, b: string): boolean => normalize(a) === normalize(b);

export const STANDARD_MATERIALS: StandardMaterial[] = readRecords<StandardMaterial>(materialsNdjson);
/** Colorants, opacifiers, suspenders and other additions. A few, such as CMC gum, add no oxides. */
export const STANDARD_ADDITIVES: StandardMaterial[] = readRecords<StandardMaterial>(additivesNdjson);

const materialsByName = new Map(STANDARD_MATERIALS.map((m) => [normalize(m.name), m]));
const formulaByName = new Map(
  FORMULA_MATERIALS.map((m) => [
    normalize(m.name),
    { name: m.name, ownedBy: 'Standard', formula: m.formula } as MaterialInput & { ownedBy: string }
  ])
);
const additivesByName = new Map<string, StandardMaterial>();
for (const additive of STANDARD_ADDITIVES) {
  const key = normalize(additive.name);
  if (!materialsByName.has(key) && !formulaByName.has(key)) additivesByName.set(key, additive);
}
/** Aliases from standard materials, standard additives and formula materials (such as Flint or Quartz). */
const byAlias = new Map<string, StandardMaterial | MaterialInput>();
for (const material of [...STANDARD_MATERIALS, ...STANDARD_ADDITIVES]) {
  for (const alias of material.aliases ?? []) {
    const key = normalize(alias);
    if (key && !byAlias.has(key)) byAlias.set(key, material);
  }
}
for (const material of FORMULA_MATERIALS) {
  for (const alias of material.aliases ?? []) {
    const key = normalize(alias);
    if (key && !byAlias.has(key)) {
      byAlias.set(
        key,
        materialsByName.get(normalize(material.name)) ??
          additivesByName.get(normalize(material.name)) ?? {
            name: material.name,
            ownedBy: 'Standard',
            formula: material.formula
          }
      );
    }
  }
}

const STANDARD_NAMES = [
  ...STANDARD_MATERIALS.map((m) => m.name),
  ...FORMULA_MATERIALS.map((m) => m.name).filter((name) => !materialsByName.has(normalize(name))),
  ...[...additivesByName.values()].map((m) => m.name)
];

/**
 * A line's material: one the chemistry can use, one that adds nothing once fired, an unknown
 * reference string, or one of the person's own whose analysis cannot be used.
 */
type Resolved = MaterialInput | string | { noOxides: string } | { problem: string };

/** The materials a recipe can use: the person's own, then the standard ones. */
export interface MaterialLibrary {
  /** For the material list: every name, and whether it is the person's own. */
  names: { name: string; yours: boolean }[];
  resolve: (name: string) => Resolved;
  /** The person's own materials it was made from. */
  own: MaterialContent[];
}

const hasOxides = (material: StandardMaterial | MaterialInput): boolean => {
  if ('formula' in material && material.formula) return true;
  if ('analysis' in material && material.analysis) return true;
  const standard = material as StandardMaterial;
  return !standard.noChemistry && (standard.fields ?? []).some((field) => Number(field.amount) > 0);
};

/** A person's material as the chemistry takes it, null when it has no oxides, or what is wrong. */
function customInput(material: MaterialContent): (MaterialInput & { materialClass?: MaterialClass }) | null | { problem: string } {
  const name = material.name.trim();
  const extra = material.class ? { materialClass: material.class } : {};
  if (material.basis === 'formula') {
    const parts = (material.formula ?? []).filter((line) => line.oxide && line.moles.trim());
    const bad = parts.find((line) => !Number.isFinite(amountOf(line.moles)));
    if (bad) return { problem: `The amount of ${bad.oxide} in ${name} is not a number.` };
    // Water, carbon dioxide or sulphur alone fire away to nothing.
    if (!parts.some((line) => line.oxide in OXIDE_GROUPS && amountOf(line.moles) > 0)) return null;
    return {
      name,
      formula: Object.fromEntries(parts.map((line) => [line.oxide, amountOf(line.moles)])),
      ...extra
    };
  }
  const used = material.oxides.filter((line) => line.oxide && line.percent.trim());
  if (!used.length) return null;
  const loi = material.loi.trim() ? amountOf(material.loi) : 0;
  if (!Number.isFinite(loi)) return { problem: `The loss on ignition of ${name} is not a number.` };
  return {
    name,
    analysis: Object.fromEntries(used.map((line) => [line.oxide, amountOf(line.percent)])),
    loi,
    ...extra
  };
}

/**
 * A name finds the person's own material first, so their supplier's analysis replaces the
 * standard one. Then a standard material's own name, then a formula material (Glazecalc's
 * theoretical ones, such as Potash Feldspar (theoretical)), then a standard additive, and only
 * then another material's alias, with strict matching against @glazecalc/catalog.
 */
export function materialLibrary(custom: MaterialContent[]): MaterialLibrary {
  const yours = new Map<string, MaterialContent>();
  for (const material of custom) {
    if (normalize(material.name) && !yours.has(normalize(material.name))) yours.set(normalize(material.name), material);
  }
  const resolve = (name: string): Resolved => {
    const key = normalize(name);
    if (!key) return name.trim();
    const own = yours.get(key);
    if (own) return customInput(own) ?? { noOxides: own.name.trim() };
    const direct = materialsByName.get(key) ?? formulaByName.get(key) ?? additivesByName.get(key) ?? byAlias.get(key);
    if (!direct) return name.trim();
    return hasOxides(direct) ? direct : { noOxides: String(direct.name) };
  };
  const names = [
    ...[...yours.values()].map((material) => ({ name: material.name.trim(), yours: true })),
    ...STANDARD_NAMES.filter((name) => !yours.has(normalize(name))).map((name) => ({ name, yours: false }))
  ].sort((a, b) => a.name.localeCompare(b.name));
  return { names, resolve, own: custom };
}

export const STANDARD_LIBRARY = materialLibrary([]);

/** Every standard name a recipe line can use. */
export const MATERIAL_NAMES: string[] = STANDARD_LIBRARY.names.map((entry) => entry.name);

const isProblem = (value: unknown): value is { problem: string } =>
  typeof value === 'object' && value !== null && typeof (value as { problem?: unknown }).problem === 'string';

const isNoOxides = (value: unknown): value is { noOxides: string } =>
  typeof value === 'object' && value !== null && typeof (value as { noOxides?: unknown }).noOxides === 'string';

/**
 * The standard record a name resolves to (including no-chemistry additives and formula materials),
 * or null when the name is not a standard material's.
 */
export function standardRecord(name: string): StandardMaterial | MaterialInput | null {
  const key = normalize(name);
  if (!key) return null;
  return materialsByName.get(key) ?? formulaByName.get(key) ?? additivesByName.get(key) ?? byAlias.get(key) ?? null;
}

/**
 * The standard material a name finds, by its own name or another it is known by, such as Flint
 * for Silica. Null when the name is not a standard material's.
 */
export function standardNamed(name: string): string | null {
  const found = standardRecord(name);
  return found ? String(found.name) : null;
}

/** Whether a recipe line's material is one the library has: the person's, or a standard one. */
export function knownMaterial(library: MaterialLibrary, name: string): boolean {
  return typeof library.resolve(name) !== 'string';
}

/** Accepts 12.5 or 12,5. */
export function amountOf(text: string): number {
  return Number(text.trim().replace(',', '.'));
}

/** As amountOf, but null when nothing is typed or it is not a number. */
export function numberOf(text: string): number | null {
  const value = amountOf(text);
  return text.trim() && Number.isFinite(value) ? value : null;
}

/**
 * A line's material as the chemistry's fitting takes it: an object, not a name, so a formula
 * material is given its formula. Null when it adds nothing once fired.
 */
export function materialInput(library: MaterialLibrary, name: string): MaterialInput | null | { problem: string } {
  const material = library.resolve(name);
  if (typeof material === 'string') {
    return { problem: `${name.trim()} is not a material Glaze Vault knows.` };
  }
  if (isNoOxides(material)) return null;
  return material;
}

export { isProblem };

/** Oxides fitting never brings in: lead, which no glaze needs. */
const NEVER_CHOSEN = ['PbO'];

let nonBaseNames: ReadonlySet<string> | null = null;
/** The standard names that are colorants, opacifiers or other additions, not part of a glaze's base. */
function nonBase(): ReadonlySet<string> {
  nonBaseNames ??= new Set([
    ...STANDARD_ADDITIVES.map((m) => normalize(m.name)),
    ...STANDARD_MATERIALS.filter((m) => categoryOf(m) !== 'material' && categoryOf(m) !== 'frit').map((m) =>
      normalize(m.name)
    ),
    ...FORMULA_MATERIALS.filter((m) => formulaCategoryOf(m.name) !== 'material').map((m) => normalize(m.name))
  ]);
  return nonBaseNames;
}

/**
 * Whether a line's material is a colorant, opacifier or other addition rather than part of the base,
 * though the line is not marked as an addition: the person's own by its category, a standard one by
 * the catalog's, by any name it is known by ("RIO" for Red Iron Oxide).
 */
export function colorantOrAddition(library: MaterialLibrary, name: string): boolean {
  const own = library.own.find((m) => sameName(m.name, name));
  if (own) return own.category !== 'material' && own.category !== 'frit';
  const found = library.resolve(name);
  if (typeof found === 'string' || isProblem(found)) return false;
  return nonBase().has(normalize(isNoOxides(found) ? found.noOxides : String(found.name ?? '')));
}

/**
 * What fitting may choose from: the raw materials and frits the library has, the person's own
 * first, and none with lead. Colorants and other additions are left out, as nobody wants a fit to
 * reach for iron oxide to make up its iron.
 */
export function fitPool(library: MaterialLibrary): string[] {
  return library.names
    .filter(({ name, yours }) => {
      if (yours) {
        const category = library.own.find((m) => sameName(m.name, name))?.category;
        if (category !== 'material' && category !== 'frit') return false;
      } else if (nonBase().has(normalize(name))) {
        return false;
      }
      const input = materialInput(library, name);
      if (!input || isProblem(input)) return false;
      try {
        const moles = molesPerGram(HOST, input);
        return !NEVER_CHOSEN.some((oxide) => (moles[oxide] ?? 0) > 0);
      } catch {
        return false;
      }
    })
    .map(({ name }) => name);
}

export function analyse(
  lines: RecipeLine[],
  library?: MaterialLibrary,
  options?: { additions?: AdditionsChoice }
): GlazeAnalysis;
export function analyse(
  lines: RecipeLine[],
  library: MaterialLibrary | undefined,
  options: { body?: boolean; additions?: AdditionsChoice }
): Analysis;
/**
 * The unity formula of a recipe's lines, or a clay body's chemistry. Additions on top of the base
 * are counted at their weight in the batch, as ADR 13 has it, unless they are kept apart: then the
 * formula is the base's alone, and what the additions bring is worked out on its scale. With no
 * base, every line is counted.
 */
export function analyse(
  lines: RecipeLine[],
  library: MaterialLibrary = STANDARD_LIBRARY,
  options?: { body?: boolean; additions?: AdditionsChoice }
): Analysis {
  const used = lines.filter((line) => line.material.trim() && line.amount.trim());
  if (!used.length) return null;
  const added = used.filter((line) => line.addition);
  const hasBase = added.length < used.length;
  const apart = options?.additions === 'apart' && added.length > 0 && hasBase;
  const noOxides: string[] = [];
  const counted: { material: MaterialInput | string; amount: number }[] = [];
  for (const line of apart ? used.filter((l) => !l.addition) : used) {
    const material = library.resolve(line.material);
    if (isProblem(material)) return { problem: material.problem };
    if (isNoOxides(material)) {
      if (!noOxides.includes(material.noOxides)) noOxides.push(material.noOxides);
    } else {
      counted.push({ material, amount: amountOf(line.amount) });
    }
  }
  if (!counted.length) return null;
  let result: UmfResult | BodyAnalysisResult;
  try {
    if (options?.body) {
      const { warningCodes, ...figures } = inWords(calculateBody)(HOST, counted);
      result = { ...figures, ...wordedWarnings(warningCodes, { once: true }) };
    } else {
      const { warningCodes, ...figures } = inWords(calculateUMF)(HOST, counted);
      result = { ...figures, ...wordedWarnings(warningCodes, { once: true }) };
    }
  } catch (e) {
    return { problem: (e as Error).message };
  }
  if (!added.length || !hasBase) return { result, noOxides };
  const additions: AdditionsPart = {
    counted: !apart,
    lines: added.map((line) => ({ material: line.material.trim(), amount: amountOf(line.amount) })),
    oxides: [],
    noOxides: [],
    problems: []
  };
  if (apart) Object.assign(additions, additionOxides(result.umf, counted, added, library));
  return { result, noOxides, additions };
}

/**
 * What additions kept apart bring, on the scale of the base's unity formula: the moles each line
 * gives, times the ratio of the formula to the base's own moles. The core's formula is its moles
 * scaled, whether by the fluxes or by colorants (umf.ts), so one oxide gives the ratio for all.
 */
function additionOxides(
  umf: Record<string, number> | null,
  base: { material: MaterialInput | string; amount: number }[],
  added: RecipeLine[],
  library: MaterialLibrary
): Pick<AdditionsPart, 'oxides' | 'noOxides' | 'problems'> {
  const noOxides: string[] = [];
  const problems: string[] = [];
  const perGram = (material: MaterialInput): Record<string, number> => inWords(molesPerGram)(HOST, material);
  const given: { moles: Record<string, number>; amount: number }[] = [];
  for (const line of added) {
    const name = line.material.trim();
    const amount = amountOf(line.amount);
    const material = library.resolve(line.material);
    if (typeof material === 'string') problems.push(`Unknown material ${name}`);
    else if (isProblem(material)) problems.push(material.problem);
    else if (isNoOxides(material)) noOxides.push(material.noOxides);
    else if (!Number.isFinite(amount) || amount < 0) problems.push(`Invalid amount for material ${name}`);
    else {
      try {
        given.push({ moles: perGram(material), amount });
      } catch (e) {
        problems.push((e as Error).message);
      }
    }
  }
  if (!umf) return { oxides: [], noOxides, problems };
  const sum = (items: { moles: Record<string, number>; amount: number }[]) => {
    const total: Record<string, number> = {};
    for (const { moles, amount } of items) {
      for (const [oxide, m] of Object.entries(moles)) {
        if (oxide in OXIDE_GROUPS) total[oxide] = (total[oxide] ?? 0) + amount * m;
      }
    }
    return total;
  };
  // The base was worked out already, so its materials read.
  const baseMoles = sum(
    base.flatMap(({ material, amount }) => (typeof material === 'string' ? [] : [{ moles: perGram(material), amount }]))
  );
  const most = Object.keys(umf)
    .filter((oxide) => umf[oxide] > 0 && (baseMoles[oxide] ?? 0) > 0)
    .sort((a, b) => baseMoles[b] - baseMoles[a])[0];
  if (!most) return { oxides: [], noOxides, problems };
  const scale = umf[most] / baseMoles[most];
  const groups = oxidesByGroup({
    umf: Object.fromEntries(Object.entries(sum(given)).map(([oxide, m]) => [oxide, m * scale]))
  });
  // Under half a thousandth of a mole shows as 0.000: a trace in the addition's analysis.
  const oxides = Object.values(groups)
    .flat()
    .filter(([, m]) => m >= 0.0005);
  return { oxides, noOxides, problems };
}

/**
 * A person's material checked: what its analysis adds up to, and its own unity formula. A
 * formula's total is its formula weight, and its loss on ignition what burns off.
 */
export type MaterialCheck =
  | { noOxides: true; total: number }
  | { noOxides: false; total: number; unity: Record<string, number>; warnings: string[]; loi: number }
  | { noOxides: false; total: number; problem: string };

export function checkMaterial(material: MaterialContent): MaterialCheck {
  const input = customInput({ ...material, name: material.name.trim() || 'This material' });
  const total =
    material.basis === 'formula'
      ? (material.formula ?? [])
          .filter((line) => line.moles.trim())
          .reduce((sum, line) => sum + amountOf(line.moles) * (MOLAR_MASS[line.oxide] ?? NaN), 0)
      : [...material.oxides.map((line) => line.percent), material.loi]
          .filter((text) => text.trim())
          .reduce((sum, text) => sum + amountOf(text), 0);
  if (!input) return { noOxides: true, total };
  if (isProblem(input)) return { noOxides: false, total, problem: input.problem };
  try {
    const { unity, warningCodes, loi } = inWords(materialWeights)(HOST, input);
    const { warnings } = wordedWarnings(warningCodes, { once: false });
    return { noOxides: false, total, unity, warnings, loi };
  } catch (e) {
    return { noOxides: false, total, problem: (e as Error).message };
  }
}

/** The kind of a standard material, from Glazecalc's finer categories. */
function categoryOf(material: StandardMaterial | undefined): MaterialCategory {
  switch (material?.category) {
    case 'frit':
      return 'frit';
    case 'colorant':
      return 'colorant';
    case 'opacifier':
    case 'suspender':
    case 'other':
      return 'additive';
    default:
      return 'material';
  }
}

/** Category for a FORMULA_MATERIALS entry, matching any commercial counterpart in data/. */
function formulaCategoryOf(name: string): MaterialCategory {
  const baseKey = normalize(name.replace(/\s*\(theoretical\)$/i, ''));
  const match = materialsByName.get(normalize(name)) ?? additivesByName.get(normalize(name)) ?? additivesByName.get(baseKey);
  return categoryOf(match);
}

function typedSheetOf(raw: CoreDataSheet | undefined): DataSheet | undefined {
  const resolved = effectiveSheet(raw);
  if (!resolved) return undefined;
  const keys = [
    'cone',
    'dryingShrinkage',
    'firingShrinkage',
    'totalShrinkage',
    'absorption',
    'waterOfPlasticity',
    'finer1um',
    'finer2um',
    'mesh',
    'dryStrength',
    'density'
  ] as const;
  const entries = keys.flatMap((key) => {
    const val = resolved[key];
    return val !== undefined && val !== null && String(val).trim() ? [[key, String(val).trim()] as const] : [];
  });
  return entries.length ? (Object.fromEntries(entries) as DataSheet) : undefined;
}

/** A standard material's analysis as a data sheet gives it, and its kind, to start a person's own from. */
export function standardAnalysis(name: string): {
  oxides: OxideLine[];
  loi: string;
  category: MaterialCategory;
  class?: MaterialClass;
  sheet?: DataSheet;
} | null {
  const found = STANDARD_LIBRARY.resolve(name);
  if (typeof found === 'string' || isNoOxides(found) || isProblem(found)) return null;
  const percents = Object.entries(inWords(molesPerGram)(HOST, found)).map(
    ([oxide, moles]) => [oxide, moles * MOLAR_MASS[oxide] * 100] as const
  );
  const fired = percents.reduce((sum, [, percent]) => sum + percent, 0);
  const round = (n: number) => String(Number(n.toFixed(2)));
  const category = 'category' in found ? categoryOf(found as StandardMaterial) : formulaCategoryOf(String(found.name));
  const std = found as StandardMaterial;
  const materialClass = (std.traits as { materialClass?: MaterialClass } | undefined)?.materialClass;
  const sheet = typedSheetOf(std.sheet);
  return {
    oxides: percents
      .filter(([, percent]) => percent >= 0.005)
      .sort((a, b) => OXIDES.indexOf(a[0]) - OXIDES.indexOf(b[0]))
      .map(([oxide, percent]) => ({ oxide, percent: round(percent) })),
    loi: round(Math.max(0, 100 - fired)),
    category,
    ...(materialClass ? { class: materialClass } : {}),
    ...(sheet ? { sheet } : {})
  };
}

export const GROUP_TITLES: Record<OxideGroup, string> = {
  R2O: 'Fluxes (R₂O)',
  RO: 'Fluxes (RO)',
  R2O3: 'Stabilizers (R₂O₃)',
  RO2: 'Glass formers (RO₂)'
};

/** The unity formula's oxides, in their columns, largest first. */
export function oxidesByGroup(result: Pick<CoreUmfResult, 'umf'>): Record<OxideGroup, [string, number][]> {
  const groups: Record<OxideGroup, [string, number][]> = { R2O: [], RO: [], R2O3: [], RO2: [] };
  for (const [oxide, moles] of Object.entries(result.umf)) {
    const group = OXIDE_GROUPS[oxide];
    if (group && moles > 0) groups[group].push([oxide, moles]);
  }
  for (const list of Object.values(groups)) list.sort((a, b) => b[1] - a[1]);
  return groups;
}

/** Seger's three columns: the fluxes (R₂O then RO), which add up to 1, the stabilizers and the
 * glass formers, each with its total. */
export const SEGER_COLUMNS: { key: 'RO' | 'R2O3' | 'RO2'; title: string; label: string; groups: OxideGroup[] }[] = [
  { key: 'RO', title: 'RO', label: 'Fluxes', groups: ['R2O', 'RO'] },
  { key: 'R2O3', title: 'R₂O₃', label: 'Stabilizers', groups: ['R2O3'] },
  { key: 'RO2', title: 'RO₂', label: 'Glass formers', groups: ['RO2'] }
];

export function segerColumns(
  result: Pick<CoreUmfResult, 'umf'>
): { key: string; title: string; label: string; oxides: [string, number][]; total: number }[] {
  const groups = oxidesByGroup(result);
  return SEGER_COLUMNS.map(({ groups: within, ...column }) => {
    const oxides = within.flatMap((group) => groups[group]);
    return { ...column, oxides, total: oxides.reduce((sum, [, moles]) => sum + moles, 0) };
  });
}

/** K2O → K₂O */
export function oxideLabel(oxide: string): string {
  return oxide.replace(/\d/g, (d) => String.fromCharCode(0x2080 + Number(d)));
}
