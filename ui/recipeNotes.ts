// What needs a look in a recipe (docs/adr/0041-recipe-tools-from-the-core.md, stage 1): materials the
// catalog says are no longer made, hard to get or historical, with what is used in their place; lead and
// barium, as Glazecalc words them; and whether a glaze's chemistry looks like another firing than its cone.
// And what a batch sheet tells whoever weighs it out. The core decides; this puts it in words.
import { MOLAR_MASS } from '@glazecalc/catalog/host';
import { coneLabel, readFiring } from '@glazecalc/catalog/text';
import type { FiringBlock, FiringProcess } from '@glazecalc/core/cones';
import { molesPerGram } from '@glazecalc/core/chemistry';
import {
  bariumIn,
  coneFit,
  leadIn,
  likeForLike,
  type Figure,
  type LibraryStatus,
  type MaterialRecord,
  type RecipeMessage
} from '@glazecalc/core/recipe';
import { isBody } from './body';
import {
  amountOf,
  analyse,
  isProblem,
  sameName,
  standardRecord,
  type Analysis,
  type MaterialInput,
  type MaterialLibrary,
  type RecipeContent,
  type RecipeLine
} from './chemistry';
import { HOST } from './chemistryHost';
import type { AdditionsChoice } from './formulaView';
import type { Atmosphere } from './recipeFields';
import { UNFIRED } from './unfired';

/** A material the catalog no longer counts as current. */
export type OldStatus = Exclude<LibraryStatus, 'current'>;

/** What is used now in an old material's place, with where the catalog says it is sold. */
export interface Substitute {
  name: string;
  /** The markets it is sold in, as the catalog has them (US, UK, EU, AU…); empty for one sold widely. */
  regions: string[];
  /** Whether it can take the old one's place gram for gram (the core's likeForLike). */
  like: boolean;
  /** Whether it still has lead: a lead frit in place of raw lead, the only lead ever offered (ADR 41). */
  lead: boolean;
}

export interface OldMaterial {
  /** As the recipe names it. */
  material: string;
  status: OldStatus;
  /** The year since, where the catalog has one. */
  since?: string;
  substitutes: Substitute[];
}

export interface LeadNote {
  /** PbO in the unity formula. */
  unity: number;
  /** Lead oxide's share of the fired recipe, in percent. */
  percent: number;
}

export interface BariumNote {
  /** BaO in the unity formula. */
  unity: number;
  /** From 0.40, where Digitalfire says a glaze is "off-the-scale for potential to leach". */
  likely: boolean;
}

/** The cone check, worded: a note that the chemistry looks like another firing, or why it is not judged. */
export interface ConeNote {
  /** 'cooler' or 'hotter' than the cone; 'closer' to one end of the range stated; 'skipped', not judged. */
  verdict: 'cooler' | 'hotter' | 'closer' | 'skipped';
  /** What it says. A note's last sentence says it is a guide, not a test. */
  sentences: string[];
}

export interface RecipeNotes {
  old: OldMaterial[];
  lead: LeadNote | null;
  barium: BariumNote | null;
  cone: ConeNote | null;
}

/** What a batch sheet tells whoever weighs it out. */
export type Hazard = 'lead' | 'barium';

type Resolved = ReturnType<MaterialLibrary['resolve']>;

const isInput = (resolved: Resolved): resolved is MaterialInput =>
  typeof resolved === 'object' && !isProblem(resolved) && !('noOxides' in resolved);

/** The lines with a material and an amount, as the core's recipe tools read them: each its material's
 * record, the person's own first, with the amount as typed. Additions are in, as Glazecalc reads lead
 * in its additives. */
function records(lines: RecipeLine[], library: MaterialLibrary): MaterialRecord[] {
  return lines.flatMap((line) => {
    const amount = amountOf(line.amount);
    if (!line.material.trim() || !Number.isFinite(amount) || amount <= 0) return [];
    const resolved = library.resolve(line.material);
    return isInput(resolved) ? [{ ...resolved, amount: String(amount) } as MaterialRecord] : [];
  });
}

/** An oxide's share of a material's weight, fired or not; 0 when its chemistry cannot be read. */
function weightShare(material: MaterialInput, oxide: string): number {
  try {
    return (molesPerGram(HOST, material)[oxide] ?? 0) * MOLAR_MASS[oxide];
  } catch {
    return 0;
  }
}

const isOld = (status: LibraryStatus | undefined): status is OldStatus => !!status && status !== 'current';

function alike(a: MaterialInput, b: MaterialInput): boolean {
  try {
    return likeForLike(HOST, a, b);
  } catch {
    return false;
  }
}

/**
 * The recipe's materials that the catalog lists as discontinued, scarce or historical, each with the
 * current materials its record names to use instead. A person's own material of that name is theirs:
 * what the catalog says of the standard one is not said of it. A substitute with lead is named only in
 * place of a material with lead: raw lead's frits (ADR 41).
 */
export function oldMaterials(lines: RecipeLine[], library: MaterialLibrary): OldMaterial[] {
  const found: OldMaterial[] = [];
  // By the catalog's record, so a material named two ways ("Custer", "Custer Spar") is one note.
  const seen = new Set<string>();
  for (const line of lines) {
    const name = line.material.trim();
    if (!name) continue;
    if (library.own.some((material) => sameName(material.name, name))) continue;
    const record = standardRecord(name) as MaterialRecord | null;
    if (!record || !isOld(record.status) || seen.has(String(record.name))) continue;
    seen.add(String(record.name));
    const substitutes: Substitute[] = [];
    const leaded = weightShare(record, 'PbO') > 0;
    for (const reference of record.substitutes ?? []) {
      const substitute = standardRecord(reference) as MaterialRecord | null;
      if (!substitute || isOld(substitute.status)) continue;
      const lead = weightShare(substitute, 'PbO') > 0;
      if (lead && !leaded) continue;
      const subName = String(substitute.name);
      if (substitutes.some((s) => s.name === subName)) continue;
      substitutes.push({ name: subName, regions: [...(substitute.region ?? [])], like: alike(record, substitute), lead });
    }
    found.push({
      material: name,
      status: record.status,
      ...(record.statusSince ? { since: record.statusSince } : {}),
      substitutes
    });
  }
  return found;
}

/** Lead, when a material with lead has an amount: PbO in the unity formula and its share of the fired
 * recipe (the core's leadIn). */
export function leadNote(lines: RecipeLine[], library: MaterialLibrary): LeadNote | null {
  const used = records(lines, library);
  if (!used.some((material) => weightShare(material, 'PbO') > 0)) return null;
  return leadIn(HOST, used);
}

/** Barium in a glaze, past 0.10 BaO in the unity formula (the core's bariumIn). Not for a body or a
 * slip, whose unity formula is not a glaze's. */
export function bariumNote(content: RecipeContent, library: MaterialLibrary): BariumNote | null {
  if (isBody(content.type)) return null;
  return bariumIn(HOST, records(content.lines, library));
}

/** Wood or plant ash, not bone ash or the carbonates once called pearl ash and soda ash (Glazecalc's). */
const ASH = /\bash\b/i;
const NOT_ASH = /\b(bone|pearl|soda)\s+ash\b/i;
const GERSTLEY = /gerstley/i;

/** The kiln's part in the glazing, which the cone check does not judge. */
const PROCESSES: Partial<Record<Atmosphere, FiringProcess>> = { 'salt or soda': 'salt', wood: 'wood', raku: 'raku' };

/**
 * Whether a glaze's chemistry looks like another firing than its cone (the core's coneFit), read from
 * the cone field as Glazecalc reads a typed firing. A note, a range that leans to one end, or why it
 * cannot be judged; nothing when it fits, for a body or slip, or without a cone or unity formula.
 */
export function coneNote(content: RecipeContent, umf: Record<string, number> | null | undefined): ConeNote | null {
  const cone = content.cone?.trim();
  if (isBody(content.type) || !cone || !umf) return null;
  const read = readFiring(HOST, 'cone ' + cone);
  // Only a field that is all firing: "6 or 10" or "cone 6 ox / cone 10 red" names more than one cone.
  if (!read?.scale || !read.low || !read.whole) return null;
  const process = content.atmosphere ? PROCESSES[content.atmosphere] : undefined;
  const firing: FiringBlock = {
    scale: read.scale,
    low: read.low,
    ...(read.high ? { high: read.high } : {}),
    processes: [...(read.processes ?? []), ...(process ? [process] : [])]
  };
  const names = content.lines.map((line) => line.material);
  let fit: ReturnType<typeof coneFit>;
  try {
    fit = coneFit(HOST, umf, firing, {
      ash: names.some((name) => ASH.test(name) && !NOT_ASH.test(name)),
      gerstley: names.some((name) => GERSTLEY.test(name))
    });
  } catch {
    // A cone the charts cannot place says nothing either way.
    return null;
  }
  if (!fit || fit.verdict === 'fits') return null;
  return { verdict: fit.verdict, sentences: fit.sentences.map(coneWords) };
}

/** What needs a look in a recipe whose chemistry is `analysis`. */
export function recipeNotes(content: RecipeContent, library: MaterialLibrary, analysis: Analysis): RecipeNotes {
  return {
    old: oldMaterials(content.lines, library),
    lead: leadNote(content.lines, library),
    barium: bariumNote(content, library),
    cone: coneNote(content, analysis?.result?.umf)
  };
}

/** As recipeNotes, working its chemistry out: for a recipe in the list. */
export function notesOf(content: RecipeContent, library: MaterialLibrary, additions?: AdditionsChoice): RecipeNotes {
  const analysis = isBody(content.type) ? null : analyse(content.lines, library, { additions });
  return recipeNotes(content, library, analysis);
}

/** Why a recipe is one to look at, in a few words each for its entry in the list: lead and barium
 * first, so a cut-short line still shows them, then materials changed since it was last fired (from
 * the firing log, unfired.ts), chemistry that looks like another firing, and each old material by
 * name. A range leaning to one end, or a glaze not judged, is no reason. */
export function lookReasons(notes: RecipeNotes, { unfired = false }: { unfired?: boolean } = {}): string[] {
  return [
    ...(notes.lead ? ['Lead'] : []),
    ...(notes.barium ? ['Barium'] : []),
    ...(unfired ? [UNFIRED] : []),
    ...(notes.cone?.verdict === 'cooler' ? ['Looks cooler than its cone'] : []),
    ...(notes.cone?.verdict === 'hotter' ? ['Looks hotter than its cone'] : []),
    ...notes.old.map((old) => old.material)
  ];
}

/** Whether a recipe is one to look at: there is a reason (lookReasons). */
export function needsALook(notes: RecipeNotes): boolean {
  return lookReasons(notes).length > 0;
}

/** Barium counts on a batch sheet from a material that is at least this much barium oxide: a trace in a
 * feldspar's analysis is not a barium material. */
const BARIUM_MATERIAL = 0.01;

/**
 * What a batch sheet tells whoever weighs it out (ADR 41): lead, when a material with lead has an amount;
 * barium, when a material at least 1% barium oxide has one. Whatever the recipe is: it is about the
 * powders, not the fired ware.
 */
export function sheetHazards(lines: RecipeLine[], library: MaterialLibrary): Hazard[] {
  const used = records(lines, library);
  return [
    ...(used.some((m) => weightShare(m, 'PbO') > 0) ? (['lead'] as const) : []),
    ...(used.some((m) => weightShare(m, 'BaO') >= BARIUM_MATERIAL) ? (['barium'] as const) : [])
  ];
}

// The words.

/** What the catalog says of an old material, after its name: "has not been made since 2023". */
export function statusWords({ status, since }: Pick<OldMaterial, 'status' | 'since'>): string {
  if (status === 'discontinued') return since ? `has not been made since ${since}` : 'is no longer made';
  if (status === 'scarce') return since ? `has been hard to get since ${since}` : 'is hard to get';
  return 'is a historical material, no longer sold';
}

/** The markets the catalog says materials are sold in, by its keys. */
export const MARKETS: Record<string, string> = {
  US: 'the US',
  UK: 'the UK',
  EU: 'the EU',
  AU: 'Australia',
  CA: 'Canada',
  JP: 'Japan'
};

/** Where a material is sold: "the US", "the UK and the EU", "Australia". */
export function marketsWords(regions: string[]): string {
  return listOf(regions.map((region) => MARKETS[region] ?? region));
}

/** "A", "A and B", "A, B and C" */
export function listOf(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** What a batch sheet says to whoever weighs it out. */
export function hazardWords(hazards: Hazard[]): string {
  const lead = hazards.includes('lead');
  const barium = hazards.includes('barium');
  const what = lead && barium ? 'Lead and barium compounds are' : lead ? 'Lead is' : 'Barium compounds can be';
  return (
    `${what} poisonous to breathe in or swallow: wear a fitted N95 or P100 respirator and gloves, clean up wet, ` +
    'and never eat, drink or smoke where you weigh it.'
  );
}

type Params = Record<string, unknown>;

const figureText = (value: unknown): string => {
  if (typeof value !== 'object' || value === null) return String(value ?? '');
  const { value: n, places, upTo } = value as Figure;
  return upTo ? String(Number(n.toFixed(places))) : n.toFixed(places);
};

const BANDS: Record<string, string> = { low: 'low fire', mid: 'mid fire', high: 'high fire', top: 'very high fire' };

/** The firing a sentence is about: "cone 6", "cone 9–10", "SK 8", "1240 °C", "mid fire". */
function firingText(params: Params): string {
  if (params.scale === 'band') return BANDS[String(params.band)] ?? String(params.band);
  const cone = coneLabel(String(params.cone)) + (params.coneTo !== undefined ? '–' + coneLabel(String(params.coneTo)) : '');
  if (params.scale === 'sk') return `SK ${cone}`;
  if (params.scale === 'temperature') return `${cone} °C`;
  return `cone ${cone}`;
}

const PROCESS_WORDS: Record<string, string> = {
  raku: 'raku',
  salt: 'salt or soda',
  soda: 'soda',
  wood: 'wood',
  pit: 'pit'
};

const CANT = 'Glaze Vault can’t compare this glaze’s chemistry with';
const FIGURES = 'which the published figures this check uses don’t cover';

/** The cone check's sentences in English, as Glazecalc words them. */
export function coneWords({ code, params = {} }: RecipeMessage): string {
  const p = params as Params;
  const firing = () => firingText(p);
  const boron = figureText(p.boron);
  const silica = figureText(p.silica);
  const alumina = figureText(p.alumina);
  const usually = `than glazes at ${firing()} usually need`;
  switch (code) {
    case 'coneFit.cooler':
      return `This glaze’s chemistry looks more like a ${p.looksLike === 'low' ? 'low-fire' : 'mid-fire'} glaze than one for ${firing()}.`;
    case 'coneFit.coolerSoft':
      return `This glaze’s chemistry leans toward a cooler firing than ${firing()}, nearer cone 6, though chemistry alone tells cone 6 and cone 10 glazes apart only roughly.`;
    case 'coneFit.hotter':
      return `This glaze’s chemistry looks more like a ${p.looksLike === 'high' ? 'high-fire' : 'mid-fire'} glaze than one for ${firing()}.`;
    case 'coneFit.hotterSoft':
      return `This glaze’s chemistry leans toward a hotter firing than ${firing()}, nearer cone 10, though chemistry alone tells cone 6 and cone 10 glazes apart only roughly.`;
    case 'coneFit.closer':
      return `Of the range it is stated for, this glaze’s chemistry looks closer to the ${firing()} end.`;
    case 'coneFit.coolerSilica':
      return `It has more boron (${boron}) ${usually}, and less silica (${silica}) than they usually have.`;
    case 'coneFit.coolerAlumina':
      return `It has more boron (${boron}) ${usually}, and little alumina (${alumina}).`;
    case 'coneFit.coolerBoth':
      return `It has more boron (${boron}) ${usually}, and less silica (${silica}) and alumina (${alumina}) than they usually have.`;
    case 'coneFit.hotterSilica':
      return `It has little boron (${boron}) for ${firing()}, and more silica (${silica}) than glazes at that firing usually have.`;
    case 'coneFit.coolerEffect':
      return 'At that firing it may run or over-melt: fire a test tile on a catch plate first.';
    case 'coneFit.hotterEffect':
      return 'At that firing it may come out underfired: dry, rough or not fully sealed. Test-fire it before using it on pots, and especially before using it where food or drink will touch.';
    case 'coneFit.hotterEffectSoft':
      return 'Some glazes melt at that firing without boron, so this is only a hint: check on a test tile that it melts fully.';
    case 'coneFit.gerstley':
      return 'Some of its boron comes from Gerstley borate, which varies from lot to lot, so that figure is less sure.';
    case 'coneFit.guide':
      return 'This compares the chemistry with published figures: it is a guide, not a test. If the glaze has fired well for you at this cone, trust your tiles.';
    case 'coneFit.fits':
      return `Its boron, silica and alumina do not point away from ${firing()}. This is a guide, not a test: it says nothing about whether the glaze is stable or food safe.`;
    case 'coneFit.skip.lead':
      return `${CANT} its firing: much of its melt comes from lead, ${FIGURES}.`;
    case 'coneFit.skip.lithium':
      return `${CANT} its firing: much of its melt comes from lithium, ${FIGURES}.`;
    case 'coneFit.skip.alkali':
      return `${CANT} its firing: much of its melt comes from soda and potash, ${FIGURES}.`;
    case 'coneFit.skip.zinc':
      return `${CANT} its firing: it has a lot of zinc, as crystalline glazes do, ${FIGURES}.`;
    case 'coneFit.skip.notGlaze':
      return `${CANT} its firing: its formula is not a usual glaze’s (very little or very much silica, or a lot of coloring oxides), so the published figures this check uses don’t fit it.`;
    case 'coneFit.skip.process':
      return `${CANT} its firing: it is for a ${PROCESS_WORDS[String(p.process)] ?? 'pit'} firing, where the kiln does part of the glazing, ${FIGURES}.`;
    case 'coneFit.skip.ash':
      return `${CANT} its firing: it has ash in it, whose make-up varies too much for the published figures this check uses.`;
    case 'coneFit.skip.noTemperature':
      return `${CANT} ${firing()}: there is no measured temperature for that cone.`;
    case 'coneFit.skip.between':
      return `${CANT} ${firing()}: the published figures this check uses are for low fire and for mid and high fire, not the cones between them (01 to 3).`;
    case 'coneFit.skip.belowChart':
      return `${CANT} ${firing()}: Katz’s boron rule is for cone 06 to cone 10, and that firing is cooler.`;
    case 'coneFit.skip.aboveChart':
      return `${CANT} ${firing()}: Katz’s boron rule is for cone 06 to cone 10, Hesselberth & Roy’s silica and alumina figures stop at cone 10, and that firing is hotter.`;
    default:
      return '';
  }
}
