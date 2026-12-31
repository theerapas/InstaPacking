import { diamond } from "../solver/diamond";
import url from "../../target/wasm32-unknown-unknown/release/packing.wasm?url";
import {
  corners,
  distance,
  issue,
  rad,
  type F,
  type P,
  type NodeData,
} from "../model";

// Try rotations about the center and the four corners. A corner pivot
// can keep contact with a neighbor while freeing the opposite edge.
function refine(p: P, fs: F[], k: number, step: number) {
  const f = fs[k],
    limit = p.rotation === "Free" ? 90 : Math.min(90, p.limit);
  if (f.locked || f.fixed || !limit) return false;
  const cap = Math.min(
    f.max,
    Math.min(
      ...fs
        .filter((a) => !a.fixed && !a.locked)
        .map((a) => Math.sqrt((a.w * a.h) / a.weight)),
    ) *
      Math.sqrt(f.weight * f.ratio) *
      (1 + p.tolerance / 100),
  );
  if (cap <= f.w + 1e-6) return false;
  const neighbors = fs
    .filter(
      (a, j) =>
        j !== k &&
        Math.hypot(a.x - f.x, a.y - f.y) <
          2 * Math.hypot(cap, cap / f.ratio) + Math.hypot(a.w, a.h) + 2 * p.g,
    )
    .map(corners);
  const pivot = (w: number, angle: number, x: number, y: number) => {
    const c = Math.cos(rad(angle)),
      s = Math.sin(rad(angle));
    return [
      (x * w * c - ((y * w) / f.ratio) * s) / 2,
      (x * w * s + ((y * w) / f.ratio) * c) / 2,
    ];
  };
  let winner = f;
  for (const a of [f.angle - step, f.angle + step, 0, f.angle]) {
    if (Math.abs(a) > limit) continue;
    for (const [x, y] of [
      [0, 0],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const [ox, oy] = pivot(f.w, f.angle, x, y);
      let lo = winner.w,
        hi = cap;
      for (let it = 0; it < 10 && hi - lo > 1e-5; it++) {
        const w = it === 0 ? hi : (lo + hi) / 2;
        const [dx, dy] = pivot(w, a, x, y);
        const trial = {
          ...f,
          w,
          h: w / f.ratio,
          angle: a,
          x: f.x + ox - dx,
          y: f.y + oy - dy,
        };
        const c = corners(trial);
        if (
          c.every(
            ([u, v]) =>
              u >= p.m - 1e-7 &&
              v >= p.m - 1e-7 &&
              u <= p.w - p.m + 1e-7 &&
              v <= p.h - p.m + 1e-7,
          ) &&
          neighbors.every((b) => distance(c, b) >= p.g - 1e-7)
        ) {
          winner = trial;
          lo = w;
        } else hi = w;
      }
    }
  }
  fs[k] = winner;
  return winner !== f;
}
let paused = false;
// Changing solver settings must not let a previous winning layout bypass
// the new angle budget. Locked frames and manual-only mode retain their pose.
function allowed(p: P, f: F) {
  if (
    f.locked ||
    p.method === "Diamond" ||
    p.rotation === "Off" ||
    p.rotation === "Free"
  )
    return true;
  if (p.rotation === "Limited") return Math.abs(f.angle) <= p.limit + 1e-7;
  const unit = p.rotation === "45°" ? 45 : 90;
  return Math.abs(f.angle - Math.round(f.angle / unit) * unit) < 1e-7;
}
self.onmessage = async ({
  data: p,
}: {
  data: P & { seconds: number; stall: number };
}) => {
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
    let since = 0,
      started = performance.now();
    for (let i = 0; i <= p.steps; i++) {
      if (i % 4 === 0) await new Promise((r) => setTimeout(r, 12));
      if (paused) {
        const before = performance.now();
        while (paused) await new Promise((r) => setTimeout(r, 50));
        started += performance.now() - before;
      }
      let fs = state.slice(),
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
      if (
        i > 0 &&
        i % 8 === 1 &&
        p.method === "Hybrid" &&
        p.rotation === "Free" &&
        p.w === p.h &&
        p.fs.every(
          (f) => !f.locked && !f.fixed && f.weight === 1 && f.ratio === 1,
        )
      ) {
        const seed = (p.seed + Math.floor(i / 8)) >>> 0;
        const side = api.research(n, seed);
        const pose = new Float64Array(api.memory.buffer, api.buffer(), 3 * n);
        const pitch = (p.w - 2 * p.m) / side;
        fs = p.fs.map((f, j) => ({
          ...f,
          x: p.w / 2 + pitch * pose[j * 3],
          y: p.h / 2 + pitch * pose[j * 3 + 1],
          angle:
            (pose[j * 3 + 2] / Math.PI) * 180 -
            90 * Math.round((pose[j * 3 + 2] * 2) / Math.PI),
          w: pitch - p.g,
          h: pitch - p.g,
        }));
        parent = 0;
        op = "Compression seed " + seed;
      } else if (tilted) {
        fs = tilted;
        op = "Diamond band";
        parent = 0;
      } else if (patterned && i) {
        parent = 0;
        op = "No matching band";
        ok = false;
      } else if (local) {
        let k = Math.floor(rand() * n),
          f = (fs[k] = { ...fs[k] }),
          t = 1 - i / p.steps;
        op = "Move #" + (k + 1);
        if (
          ["Free", "Limited"].includes(p.rotation) &&
          i % 3 !== 0 &&
          refine(p, fs, k, 0.1 + 30 * t * t)
        ) {
          op = "Pivot and grow #" + (k + 1);
        } else if (!f.locked) {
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
        fs = p.fs.map((f) => ({ ...f, angle: allowed(p, f) ? f.angle : 0 }));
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
        const adaptive = i === 2 || i === 3 || i % 12 === 0;
        const limit = !adaptive
          ? 0
          : p.rotation === "Free"
            ? 90
            : p.rotation === "Limited"
              ? Math.min(90, p.limit)
              : p.rotation === "45°"
                ? -45
                : p.rotation === "90°"
                  ? -90
                  : 0;
        if (limit) op += " · angle fit";
        ok = api.pack(n, p.w, p.h, p.m, p.g, mode, limit);
        // Rust allocation can grow memory and detach the input view.
        a = new Float64Array(api.memory.buffer, api.buffer(), 11 * n);
        if (ok)
          order.forEach((j, k) => {
            let f = fs[j];
            [f.x, f.y, f.w, f.h, f.angle] = a.subarray(k * 11, k * 11 + 5);
          });
      }
      let problem = !ok
        ? "Placement failed"
        : fs.some((f) => !allowed(p, f))
          ? "Outside auto rotation range"
          : issue(p, fs);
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
      since = improved ? 0 : since + 1;
      const done =
        i === p.steps
          ? "Iteration limit"
          : performance.now() - started >= p.seconds * 1000
            ? "Time limit"
            : p.stall && since >= p.stall
              ? "Stalled"
              : "";
      function send(node: Omit<NodeData, "fs">) {
        // Keep snapshots independent of search depth. Transfer only changed
        // poses, never duplicate immutable constraints and photo settings.
        const changes: number[] = [];
        fs.forEach(({ x, y, w, h, angle }, j) => {
          const a = p.fs[j];
          if (
            x !== a.x ||
            y !== a.y ||
            w !== a.w ||
            h !== a.h ||
            angle !== a.angle
          )
            changes.push(j, x, y, w, h, angle);
        });
        const poses = new Float64Array(changes);
        self.postMessage(
          { node, poses, best, i, done },
          { transfer: [poses.buffer] },
        );
      }
      send({ parent, op, score, coverage, accepted, issue: problem });
      if (done) break;
    }
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
