import { diamond } from "./diamond";
import url from "./target/wasm32-unknown-unknown/release/packing.wasm?url";
import { issue, type F, type P, type NodeData } from "./model";
let paused = false;
self.onmessage = async ({ data: p }: { data: P }) => {
  if (typeof p === "boolean") {
    paused = p;
    return;
  }
  try {
    const { instance } = await WebAssembly.instantiate(
      await (await fetch(url)).arrayBuffer(),
    );
    const api = instance.exports as any,
      n = p.fs.length;
    let seed = p.seed >>> 0,
      rand = () =>
        (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    let winner: F[] = p.fs;
    let best = -1,
      current = -1,
      peak = -Infinity,
      last = -Infinity,
      state = p.fs;
    const angle = () =>
      p.rotation === "Free"
        ? rand() * 180 - 90
        : p.rotation === "Limited"
          ? (rand() * 2 - 1) * p.limit
          : p.rotation === "90°"
            ? 90
            : p.rotation === "45°"
              ? 45
              : 0;
    for (let i = 0; i <= p.steps; i++) {
      if (i % 4 === 0) await new Promise((r) => setTimeout(r, 12));
      while (paused) await new Promise((r) => setTimeout(r, 50));
      let fs = state.map((f) => ({ ...f })),
        op = "Starting layout",
        parent = current,
        ok = true;
      const patterned = p.method === "Diamond";
      const tilted =
        (patterned || (["45°", "Free"].includes(p.rotation) && i % 4 === 0)) &&
        i > 0
          ? diamond(
              p,
              1 +
                ((patterned ? i - 1 : i / 4 - 1) %
                  Math.max(1, Math.ceil(Math.sqrt(n) * 2))),
            )
          : null;
      const local =
        i > 3 &&
        (p.method === "Annealing" || (p.method === "Hybrid" && i % 4 !== 0)) &&
        best >= 0;
      if (tilted) {
        fs = tilted;
        op = "Diamond band";
        parent = 0;
      } else if (patterned && i) {
        parent = 0;
        op = "No matching band";
        ok = false;
      } else if (local) {
        let k = Math.floor(rand() * n),
          f = fs[k],
          t = 1 - i / p.steps;
        op = "Move #" + (k + 1);
        if (!f.locked) {
          let d = rand();
          if (d < 0.28 && p.rotation !== "Off") {
            f.angle = angle();
            op = "Rotate #" + (k + 1);
          } else if (d < 0.7 && !f.fixed) {
            const base = Math.min(
              ...fs
                .filter((a) => !a.fixed && !a.locked)
                .map((a) => Math.sqrt((a.w * a.h) / a.weight)),
            );
            f.w = Math.min(
              f.max,
              Math.max(
                f.min,
                Math.min(
                  f.w * (1 + rand() * 0.12),
                  base *
                    Math.sqrt(f.weight * f.ratio) *
                    (1 + p.tolerance / 100),
                ),
              ),
            );
            f.h = f.w / f.ratio;
            op = "Grow #" + (k + 1);
          }
          f.x += (rand() - 0.5) * f.w * (0.02 + 0.24 * t);
          f.y += (rand() - 0.5) * f.h * (0.02 + 0.24 * t);
        }
      } else if (i) {
        parent = 0;
        let mode = p.method === "Rows" ? 0 : (i - 1) % 3;
        op = ["Top first", "Left first", "Short edge"][mode];
        fs = p.fs.map((f) => ({ ...f }));
        let order = fs.map((_, j) => j);
        if (i > 3) {
          for (let j = n - 1; j > 0; j--) {
            let k = Math.floor(rand() * (j + 1));
            [order[j], order[k]] = [order[k], order[j]];
          }
          for (let f of fs)
            if (p.rotation !== "Off" && !f.locked && rand() < 0.12)
              f.angle = angle();
        }
        let a = new Float64Array(api.memory.buffer, api.buffer(), 11 * n);
        order.forEach((j, k) => {
          let f = fs[j];
          a.set(
            [
              f.x,
              f.y,
              f.w,
              f.h,
              f.angle,
              +f.locked,
              +f.fixed,
              f.ratio,
              f.weight,
              f.min,
              f.max,
            ],
            11 * k,
          );
        });
        ok = api.pack(n, p.w, p.h, p.m, p.g, mode);
        // Rust allocation can grow memory and detach the input view.
        a = new Float64Array(api.memory.buffer, api.buffer(), 11 * n);
        if (ok)
          order.forEach((j, k) => {
            let f = fs[j];
            [f.x, f.y, f.w, f.h] = a.slice(k * 11, k * 11 + 4);
          });
      }
      let problem = ok ? issue(p, fs) : "Placement failed";
      let coverage = fs.reduce((s, f) => s + f.w * f.h, 0) / (p.w * p.h);
      const free = fs.filter((f) => !f.fixed && !f.locked);
      const sizes = free.map((f) => (f.w * f.h) / f.weight);
      const weight = free.reduce((sum, f) => sum + f.weight, 0);
      let fair = sizes.length
        ? (Math.min(...sizes) * weight) / (p.w * p.h)
        : coverage;
      let score = 0.55 * fair + 0.45 * coverage;
      let improved =
        !problem &&
        (score > peak + 1e-9 ||
          (patterned &&
            Math.abs(score - peak) <= 1e-9 &&
            fs.filter((f) => f.angle === 45).length >
              winner.filter((f) => f.angle === 45).length)) &&
        (!patterned || !!tilted);
      let accepted =
        improved ||
        (!problem &&
          local &&
          rand() <
            Math.exp((score - last) / (0.003 * (1 - i / (p.steps + 1))))) ||
        (!!problem && local && p.relax && rand() < 0.06);
      if (improved) {
        best = i;
        peak = score;
      }
      if (accepted) {
        current = i;
        last = score;
        state = fs;
      }
      if (improved) winner = fs;
      if (i % 12 === 11 && best >= 0) {
        current = best;
        state = winner;
        last = peak;
      }
      function send(node: NodeData) {
        self.postMessage({ node, best, i });
      }
      send({ fs, parent, op, score, coverage, accepted, issue: problem });
    }
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
