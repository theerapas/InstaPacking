import { novelty, type Candidate } from "./explore.ts";
export type Idea = Candidate & {
  parent?: number;
  method: string;
  trial: number;
};
export function frontier(pool: Idea[]) {
  let high = -Infinity;
  return [...pool]
    .sort((a, b) => b.coverage - a.coverage || b.character - a.character)
    .filter((a) => {
      if (a.character <= high) return false;
      high = a.character;
      return true;
    });
}
export function rank(pool: Idea[], mode: string) {
  const best = frontier(pool);
  if (!best.length) return [];
  const dense = best[0].coverage,
    wild = best[best.length - 1].character;
  const score = (a: Idea) =>
    mode === "Densest"
      ? a.coverage
      : mode === "Wildest"
        ? a.character
        : -Math.hypot((dense - a.coverage) * 1.55, wild - a.character);
  const all = [...best, ...pool.filter((a) => !best.includes(a))];
  const picks: Idea[] = [];
  while (picks.length < 12) {
    let value = -Infinity,
      chosen: Idea | undefined;
    for (const a of all) {
      const fresh = picks.length ? novelty(a, picks) : 0;
      if (picks.length && fresh < 0.1) continue;
      if (!picks.length && !best.includes(a)) continue;
      const v = score(a) + 0.13 * fresh;
      if (v > value) {
        value = v;
        chosen = a;
      }
    }
    if (!chosen) break;
    picks.push(chosen);
  }
  return picks;
}
export type Batch = {
  pool: Idea[];
  history: Idea[];
  stats: Record<string, [number, number, number]>;
  progress: number[][];
  tries: number;
  elapsed: number;
  done: boolean;
};
