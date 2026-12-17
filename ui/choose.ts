// Work that can take seconds, in a worker where there is one, so the page stays responsive, and on the
// page's thread where there is not, as in tests: choosing materials for a fit (fit.ts, chooseLines), and
// swapping materials with suggested amounts (swapRun.ts).
import type { Selection } from '@glazecalc/core/chemistry';
import type { ChooseJob } from './fit';
import type { SwapOutcome, SwapStep } from './swapRun';
import { work, type WorkerJob } from './work';

function inWorker<T>(job: WorkerJob): Promise<T> {
  const here = () => work(job) as T;
  if (typeof Worker === 'undefined') return new Promise((resolve) => resolve(here()));
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./chooseWorker.ts', import.meta.url), { type: 'module' });
    } catch {
      resolve(here());
      return;
    }
    worker.onmessage = (event: MessageEvent<{ result: T } | { problem: string }>) => {
      worker.terminate();
      if ('problem' in event.data) reject(new Error(event.data.problem));
      else resolve(event.data.result);
    };
    // A worker that cannot start, as under a policy that refuses it, leaves it to the page.
    worker.onerror = (event) => {
      event.preventDefault();
      worker.terminate();
      try {
        resolve(here());
      } catch (e) {
        reject(e);
      }
    };
    worker.postMessage(job);
  });
}

export function select(job: ChooseJob): Promise<Selection> {
  const { lines, target, options } = job;
  return inWorker<Selection>({ kind: 'choose', job: { lines, target, options } });
}

/** A step of a swap (swapRun.ts runSwap). */
export function swap(step: SwapStep): Promise<SwapOutcome> {
  return inWorker<SwapOutcome>({ kind: 'swap', step });
}
