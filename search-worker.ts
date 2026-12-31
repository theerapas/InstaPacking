import { generate, measure, type Options } from "./explore";
import { issue, rad, type P } from "./model";
import { frontier, type Batch, type Idea } from "./front";
const o: Options = {
  style: "Surprise me",
  wild: 100,
  fill: 64,
  uniform: 100,
  rotation: "Free",
  limit: 45,
  unique: true,
  balance: true,
};
self.onmessage = ({
  data,
}: {
  data: { p: P; seconds: number; source?: Idea };
}) => {
  const { p, source } = data;
  const cells = new Map<number, Idea>();
  let pool: Idea[] = [],
    history: Idea[] = [],
    tries = 0,
    elapsed = 0,
    last = -500,
    paused = false;
  const stats: Batch["stats"] = {},
    progress: number[][] = [];
  let seconds = data.seconds;
  self.onmessage = ({ data }) => {
    seconds = data.seconds;
    const resume = paused && !data.paused;
    paused = data.paused;
    if (resume) tick();
  };
  function tick() {
    if (paused) return;
    const start = performance.now();
    do {
      const seed = (p.seed + tries) >>> 0;
      const parent =
        source ||
        (tries % 3 === 2 && pool.length
          ? pool[Math.floor(tries / 3) % pool.length]
          : undefined);
      const baseline =
        tries === 0 &&
        !source &&
        p.fs.every((f) => f.weight === 1) &&
        !issue(p);
      const method = baseline
        ? "Current layout"
        : parent
          ? "Cluster mutation"
          : "Pattern search";
      const row = (stats[method] ??= [0, 0, 0]);
      row[0]++;
      tries++;
      const candidate = baseline
        ? measure(p, p.fs, "Current", seed, o)
        : generate(
            p,
            { ...o, fill: [66, 73, 57, 78, 45, 68, 62, 30][tries % 8] },
            seed,
            parent,
          );
      if (candidate) {
        const a: Idea = {
          ...candidate,
          trial: tries,
          method,
          parent: parent?.seed,
        };
        row[1]++;
        row[2] = Math.max(row[2], a.coverage);
        history.push(a);
        if (history.length > 48) history.shift();
        if ((cells.get(a.cell)?.coverage ?? 0) < a.coverage)
          cells.set(a.cell, a);
        const front = frontier([...pool, a]);
        pool = Array.from(
          new Set([
            ...front.filter(
              (_, i) =>
                i === front.length - 1 ||
                i % Math.ceil(front.length / 40) === 0,
            ),
            ...cells.values(),
          ]),
        );
      }
    } while (performance.now() - start < 70);
    elapsed += (performance.now() - start) / 1000;
    const done = seconds > 0 && elapsed >= seconds;
    if (done || elapsed - last > 0.35) {
      last = elapsed;
      progress.push([
        tries,
        Math.max(0, ...pool.map((a) => a.coverage)),
        Math.max(0, ...pool.map((a) => a.character)),
      ]);
      if (progress.length > 160)
        progress.splice(
          0,
          80,
          ...progress.slice(0, 80).filter((_, i) => i % 2 === 0),
        );
      self.postMessage({
        pool,
        history,
        tries,
        elapsed,
        progress,
        stats,
        done,
      });
    }
    if (!done) setTimeout(tick, 0);
  }
  tick();
};
