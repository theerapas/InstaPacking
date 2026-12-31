import { generate, novelty, type Options, type Candidate } from "../solver/explore";
import type { P } from "../model";

// A density champion per descriptor cell plus a small bank of unusual
// examples. Keep the latter so a denser replacement cannot erase a favorite.
self.onmessage = ({
  data,
}: {
  data: { p: P; o: Options; seed: number; seconds: number; source?: Candidate };
}) => {
  const { p, o, seed, seconds, source } = data;
  const cells = new Map<number, Candidate>(),
    bank: Candidate[] = [];
  const start = performance.now();
  let previous = start,
    trials = 0,
    valid = 0;
  while (true) {
    const pool = Array.from(cells.values());
    const parent =
      source ||
      (pool.length && trials % 3 === 2
        ? pool[Math.floor(trials / 3) % pool.length]
        : undefined);
    const a = generate(p, o, (seed + trials++) >>> 0, parent);
    if (a) {
      valid++;
      const old = cells.get(a.cell);
      if (!old || a.coverage > old.coverage) cells.set(a.cell, a);
      if (!o.unique || novelty(a, bank) > 0.12) {
        bank.push(a);
        if (bank.length > 48) {
          bank.sort((a, b) => b.character - a.character);
          bank.pop();
        }
      }
    }
    const now = performance.now();
    if (now - previous > 300 || now - start >= seconds * 1000) {
      previous = now;
      self.postMessage({
        cells: [...cells.values()],
        bank,
        trials,
        valid,
        done: now - start >= seconds * 1000,
      });
      if (now - start >= seconds * 1000) break;
    }
  }
};
