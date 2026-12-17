// Runs Glazecalc's selectMaterials, and a swap's suggested amounts, off the page's thread: choosing among
// the whole library takes a few seconds (choose.ts).
import { work, type WorkerJob } from './work';

self.onmessage = (event: MessageEvent<WorkerJob>) => {
  try {
    self.postMessage({ result: work(event.data) });
  } catch (e) {
    self.postMessage({ problem: (e as Error).message });
  }
};
