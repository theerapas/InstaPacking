import { generate, measure, type Options } from "../solver/explore";
import { issue, rad, type P } from "../model";
import { frontier, type Batch, type Idea } from "../solver/front";
import url from "../../target/wasm32-unknown-unknown/release/packing.wasm?url";
const engine = fetch(url)
  .then((r) => r.arrayBuffer())
  .then((b) => WebAssembly.instantiate(b));
function squeeze(p: P, parent: Idea, seed: number, api: any) {
  const n = p.fs.length;
  const input = parent.fs.flatMap((f) => [
    (f.x - p.w / 2) / f.w,
    (f.y - p.h / 2) / f.w,
    rad(f.angle),
  ]);
  new Float64Array(api.memory.buffer, api.buffer(), 3 * n).set(input);
  const side = api.patterned(n, seed);
  const x = new Float64Array(api.memory.buffer, api.buffer(), 3 * n);
  const step = (p.w - 2 * p.m + p.g) / side,
    w = step - p.g;
  const fs = p.fs.map((f, i) => ({
    ...f,
    x: p.w / 2 + x[3 * i] * step,
    y: p.h / 2 + x[3 * i + 1] * step,
    w,
    h: w,
    angle: (x[3 * i + 2] * 180) / Math.PI,
  }));
  if (!issue(p, fs)) return measure(p, fs, "Compressed", seed, o);
}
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
  let api: any, walker: Idea | undefined;
  const equal = p.fs.every(
    (f) => !f.fixed && !f.locked && f.ratio === 1 && f.weight === 1,
  );
  if (equal && p.w === p.h) engine.then((r) => (api = r.instance.exports));
  function grid(seed: number) {
    let size = 0,
      cols = 1;
    for (let c = 1; c <= p.fs.length; c++) {
      const s =
        Math.min(
          (p.w - 2 * p.m + p.g) / c,
          (p.h - 2 * p.m + p.g) / Math.ceil(p.fs.length / c),
        ) - p.g;
      if (s > size) {
        size = s;
        cols = c;
      }
    }
    const fs = p.fs.map((f, j) => ({
      ...f,
      w: size,
      h: size,
      angle: 0,
      x: p.w / 2 + ((j % cols) - (cols - 1) / 2) * (size + p.g),
      y:
        p.h / 2 +
        (Math.floor(j / cols) - (Math.ceil(p.fs.length / cols) - 1) / 2) *
          (size + p.g),
    }));
    if (!issue(p, fs)) return measure(p, fs, "Grid", seed, o);
  }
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
      const compress = api && pool.length && tries % 13 === 12 && !source;
      const anneal = walker && tries % 5 === 4 && !source;
      const useGrid = equal && tries === 0 && !source;
      const parent = compress
        ? pool[tries % pool.length]
        : anneal
          ? walker
          : source ||
            (tries % 3 === 2 && pool.length
              ? pool[Math.floor(tries / 3) % pool.length]
              : undefined);
      const baseline =
        tries === (equal ? 1 : 0) &&
        !source &&
        p.fs.every((f) => f.weight === 1) &&
        !issue(p);
      const method = useGrid
        ? "Grid"
        : compress
          ? "Basin hopping + L-BFGS"
          : anneal
            ? "Annealing"
            : baseline
              ? "Current layout"
              : parent
                ? "Cluster mutation"
                : "Pattern search";
      const row = (stats[method] ??= [0, 0, 0]);
      row[0]++;
      tries++;
      const candidate = useGrid
        ? grid(seed)
        : compress
          ? squeeze(p, parent!, seed, api)
          : baseline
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
        // Cool gradually, then restart from another elite.
        const score = (x: Idea) => x.coverage + x.character * 0.6;
        const heat = 0.09 * (1 - (tries % 200) / 200);
        const draw = (Math.imul(seed ^ 0x93a1, 2654435761) >>> 0) / 4294967296;
        if (
          !walker ||
          tries % 200 === 0 ||
          (anneal && draw < Math.exp((score(a) - score(walker)) / heat))
        )
          walker = a;
        row[1]++;
        row[2] = Math.max(row[2], a.coverage);
        if (parent && !history.includes(parent)) history.push(parent);
        history.push(a);
        while (history.length > 48) history.shift();
        if ((cells.get(a.cell)?.coverage ?? 0) < a.coverage)
          cells.set(a.cell, a);
        const front = frontier([...pool, a]);
        pool = Array.from(
          new Set([
            front[0],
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
