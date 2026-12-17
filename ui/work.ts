// The work choose.ts runs in a worker where there is one (chooseWorker.ts), or on the page: kept apart
// from choose.ts, which starts the worker, so the worker's own bundle does not start another.
import { selectMaterials, type Selection } from '@glazecalc/core/chemistry';
import { HOST, inWords } from './chemistryHost';
import type { ChooseJob } from './fit';
import { runSwap, type SwapOutcome, type SwapStep } from './swapRun';

/** What the worker is given: plain data. */
export type WorkerJob = { kind: 'choose'; job: Omit<ChooseJob, 'prepared'> } | { kind: 'swap'; step: SwapStep };

/** The work itself, here or in the worker: choosing materials for a fit (fit.ts, chooseLines), or a step
 * of a swap (swapRun.ts). */
export function work(job: WorkerJob): Selection | SwapOutcome {
  if (job.kind === 'swap') return runSwap(job.step);
  const { lines, target, options } = job.job;
  return inWords(selectMaterials)(HOST, lines, target, options);
}
