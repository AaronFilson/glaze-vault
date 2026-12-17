// Swapping materials in a recipe with the core's tools (docs/adr/0041-recipe-tools-from-the-core.md,
// stage 2): one for one, or with suggested amounts that bring the old recipe's unity formula back. The
// core swaps what its lookup (`find`) reports as replaced: here, each line the person chose to swap,
// by the material they chose, so the catalog's substitutes, a person's own materials and a new lot all
// work through the core unchanged. And a recipe made again from the materials on hand (stage 4,
// match.ts). Plain data in and out, as it runs in the worker Choose uses (chooseWorker.ts), which does
// not load the catalog: the page puts problems in words (swap.ts).
import {
  matchFromShelf,
  modernMaterials,
  planSuggestion,
  suggestAmounts,
  type AdditiveRecord,
  type MaterialRecord,
  type MessageParams,
  type Plan,
  type ShelfMatch,
  type Suggestion
} from '@glazecalc/core/recipe';
import { HOST, worded } from './chemistryHost';

/** A material as the swaps read it: its record and amount, with the words for its line. */
export interface SwapRecord extends MaterialRecord {
  name: string;
  /** The material as the recipe names it ("Custer"), or as the person chose it: its line's words. */
  line: string;
  /** The material chosen to take its place, by the name it was chosen by (SwapJob's targets). */
  swapTo?: string;
}

/** What a swap is worked out from. */
export interface SwapJob {
  /** The recipe's base lines with chemistry, each its material's record; those to swap say for what. */
  lines: SwapRecord[];
  /** The materials chosen to take a line's place, by the name chosen. */
  targets: Record<string, SwapRecord>;
  /** What may be offered to bring a short oxide back: what Fit may choose from, none with lead. */
  standard: SwapRecord[];
}

/** The person's answers: materials to bring short oxides back, others to try, and, by name, those to
 * leave out and the raw clays not to hold back. */
export interface SwapAnswers {
  bringIn: SwapRecord[];
  tries: SwapRecord[];
  avoid: string[];
  uncapped: string[];
}

/** A recipe to make again from the materials on hand (stage 4, match.ts). */
export interface MatchJob {
  /** The recipe's base lines with chemistry, each its material's record. */
  lines: SwapRecord[];
  /** The materials on hand the match may use, and whether it must. */
  shelf: { material: SwapRecord; must: boolean }[];
  /** The recipe's additions, for the cautions that read them (zinc with chrome, and the like). */
  additives: AdditiveRecord[];
}

export type SwapStep =
  | { step: 'gram'; job: SwapJob }
  | { step: 'plan'; job: SwapJob }
  | { step: 'suggest'; job: SwapJob; answers: SwapAnswers }
  | { step: 'match'; job: MatchJob; uncapped: string[] };

/** Why it could not go on: a code of the core's recipe tools and its values, or the chemistry's words. */
export type SwapProblem = { code: string; params?: MessageParams } | { words: string };

export type SwapOutcome =
  | { materials: SwapRecord[] }
  | { plan: Plan }
  | { suggestion: Suggestion<SwapRecord> }
  | { match: ShelfMatch<SwapRecord> }
  | { problem: SwapProblem };

/** The vault's lookup for the core: a line chosen to swap is reported as replaced by the material
 * chosen, and nothing else as replaced; the material chosen, as current. */
function finder(job: SwapJob) {
  return (wanted: SwapRecord | string): SwapRecord | undefined => {
    if (typeof wanted === 'string') {
      const target = job.targets[wanted];
      return target && { ...target, status: undefined };
    }
    return wanted.swapTo
      ? { ...wanted, status: 'discontinued', substitutes: [wanted.swapTo] }
      : { ...wanted, status: undefined, substitutes: undefined };
  };
}

/** The records' ids (the host's idOf) for names, from every record the job knows. */
function idsOf(job: SwapJob, answers: SwapAnswers, names: string[]): unknown[] {
  const known = [...job.lines, ...Object.values(job.targets), ...job.standard, ...answers.bringIn, ...answers.tries];
  return idsIn(known, names);
}

/** The ids of the records with these names, or these words for their line. */
function idsIn(known: SwapRecord[], names: string[]): unknown[] {
  return names.flatMap((name) => {
    const record = known.find((r) => r.name === name || r.line === name);
    return record ? [HOST.idOf ? HOST.idOf(record) : name] : [];
  });
}

/**
 * A step of a swap: the lines one for one at the same amounts ('gram'); what Suggest amounts needs to
 * ask first ('plan'); or the suggested amounts, with what was answered ('suggest'). Lead comes in only
 * as the person chose it: the materials offered for a short oxide have none (fitPool). Or the recipe
 * made again from the materials on hand ('match'), the raw clays named in `uncapped` not held back.
 */
export function runSwap(work: SwapStep): SwapOutcome {
  try {
    if (work.step === 'match') {
      const { job } = work;
      const known = [...job.lines, ...job.shelf.map((tried) => tried.material)];
      return {
        match: matchFromShelf(HOST, job.lines, job.shelf, {
          additives: job.additives,
          uncapped: idsIn(known, work.uncapped)
        })
      };
    }
    const { job } = work;
    const find = finder(job);
    if (work.step === 'gram') return { materials: modernMaterials(HOST, job.lines, find, '', { allowLead: true }).materials };
    if (work.step === 'plan') return { plan: planSuggestion(HOST, job.lines, find, job.standard, '', { allowLead: true }) };
    const { answers } = work;
    return {
      suggestion: suggestAmounts(HOST, job.lines, find, answers.bringIn, '', {
        allowLead: true,
        tries: answers.tries.map((material) => ({ material, must: false })),
        avoid: idsOf(job, answers, answers.avoid),
        uncapped: idsOf(job, answers, answers.uncapped)
      })
    };
  } catch (e) {
    const error = e as { name?: string; code?: unknown; params?: MessageParams; message?: string };
    if (error?.name === 'RecipeError' && typeof error.code === 'string') {
      return { problem: { code: error.code, ...(error.params ? { params: error.params } : {}) } };
    }
    return { problem: { words: (worded(e) as Error)?.message ?? String(e) } };
  }
}
