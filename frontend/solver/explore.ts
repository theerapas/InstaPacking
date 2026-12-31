import { issue, rad, project, type P, type F } from "../model.ts";

// Use a fixed trial count so the seed is independent of worker scheduling.
export function researchStart(n: number, seed: number) {
  const p = project(n, 1080, 1080);
  p.g = p.m = 0;
  const cells = new Map<number, Candidate>();
  const options: Options = {
    style: "Surprise me",
    fill: 60,
    wild: 100,
    uniform: 100,
    rotation: "Free",
    limit: 45,
    unique: true,
    balance: true,
  };
  for (let i = 0; i < 5; i++) {
    const a = generate(p, options, (Math.imul(seed, 17) + i) >>> 0);
    if (a && a.coverage > (cells.get(a.cell)?.coverage ?? 0))
      cells.set(a.cell, a);
  }
  const choices = shortlist([...cells.values()], options);
  if (!choices.length) return [];
  return choices[seed % choices.length].fs.flatMap((f) => [
    (f.x - 540) / f.w,
    (f.y - 540) / f.w,
    rad(f.angle),
  ]);
}

export const patterns = [
  "Diagonal",
  "Islands",
  "Whirlpool",
  "Rays",
  "Zigzag",
  "Center twist",
  "Cracks",
  "Spiral",
  "Organic",
  "Chaos",
];
export type Options = {
  style: string;
  fill: number;
  wild: number;
  uniform: number;
  rotation: string;
  limit: number;
  balance: boolean;
  unique: boolean;
};
export type Candidate = {
  fs: F[];
  pattern: string;
  seed: number;
  coverage: number;
  angles: number;
  scatter: number;
  character: number;
  signature: number[];
  cell: number;
};
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const fold = (a: number) => a - 90 * Math.round(a / 90);
export function similarity(a: Candidate, b: Candidate) {
  return Math.exp(
    -a.signature.reduce((s, v, i) => s + Math.abs(v - b.signature[i]), 0) / 9,
  );
}
export function novelty(a: Candidate, pool: Candidate[]) {
  return 1 - Math.max(0, ...pool.map((b) => similarity(a, b)));
}
export function shortlist(pool: Candidate[], o: Options) {
  const result: Candidate[] = [];
  const w = o.wild / 100;
  while (result.length < 12) {
    let best = -Infinity,
      chosen: Candidate | undefined;
    for (const a of pool) {
      if (result.includes(a) || a.coverage * 100 + 1e-8 < o.fill) continue;
      const fresh = novelty(a, result);
      if (o.unique && fresh < 0.09) continue;
      const score =
        (1 - w) * a.coverage +
        w * a.character +
        (o.unique
          ? 0.32 * fresh +
            (result.some((b) => b.pattern === a.pattern) ? 0 : 0.065)
          : 0);
      if (score > best) {
        best = score;
        chosen = a;
      }
    }
    if (!chosen) break;
    result.push(chosen);
  }
  return result;
}

// Resolve the shallowest penetration on the four face normals. Project
// unlocked centers back onto the canvas after each sweep.
function settle(p: P, fs: F[], rounds: number) {
  const axes = fs.map((f) => {
    const c = Math.cos(rad(f.angle)),
      s = Math.sin(rad(f.angle));
    return {
      c,
      s,
      x: (Math.abs(c) * f.w + Math.abs(s) * f.h) / 2,
      y: (Math.abs(s) * f.w + Math.abs(c) * f.h) / 2,
    };
  });
  if (
    axes.some(
      (a) => 2 * (a.x + p.m) > p.w + 1e-7 || 2 * (a.y + p.m) > p.h + 1e-7,
    )
  )
    return false;
  for (let round = 0; round < rounds; round++) {
    const turn = round < rounds * 0.65;
    const torque = new Float64Array(fs.length);
    let error = 0;
    for (let i = 0; i < fs.length; i++) {
      const a = fs[i],
        u = axes[i];
      for (let j = 0; j < i; j++) {
        const b = fs[j],
          v = axes[j],
          dx = a.x - b.x,
          dy = a.y - b.y;
        if (Math.abs(dx) >= u.x + v.x + p.g || Math.abs(dy) >= u.y + v.y + p.g)
          continue;
        const c = Math.abs(u.c * v.c + u.s * v.s),
          s = Math.abs(u.c * v.s - u.s * v.c);
        const l = dx * u.c + dy * u.s,
          m = dy * u.c - dx * u.s,
          r = dx * v.c + dy * v.s,
          t = dy * v.c - dx * v.s;
        const h1 = (a.w + b.w * c + b.h * s) / 2 + p.g - Math.abs(l),
          h2 = (a.h + b.h * c + b.w * s) / 2 + p.g - Math.abs(m);
        const h3 = (b.w + a.w * c + a.h * s) / 2 + p.g - Math.abs(r),
          h4 = (b.h + a.h * c + a.w * s) / 2 + p.g - Math.abs(t);
        const d = Math.min(h1, h2, h3, h4);
        if (d <= 1e-7) continue;
        if (a.locked && b.locked) return false;
        const axis = d === h1 || d === h2 ? u : v,
          flip = d === h2 || d === h4;
        const direction =
          (d === h1 ? l : d === h2 ? m : d === h3 ? r : t) < 0 ? -1 : 1;
        const step =
          direction *
          d *
          (a.locked || b.locked ? 1 : 0.5) *
          (round < rounds * 0.85 ? 1.48 : 1);
        const X = step * (flip ? -axis.s : axis.c),
          Y = step * (flip ? axis.c : axis.s);
        if (!a.locked) {
          a.x += X;
          a.y += Y;
        }
        if (!b.locked) {
          b.x -= X;
          b.y -= Y;
        }
        if (turn) {
          const sin = u.s * v.c - u.c * v.s,
            cos = u.c * v.c + u.s * v.s;
          const ca = d === h1 ? b.w : d === h2 ? b.h : d === h3 ? a.w : a.h;
          const sa = d === h1 ? b.h : d === h2 ? b.w : d === h3 ? a.h : a.w;
          const slope =
            (Math.sign(sin) * cos * sa - Math.sign(cos) * sin * ca) / 2;
          const pivot = dx * Y - dy * X;
          torque[i] -= slope * d + (d === h1 || d === h2 ? pivot : 0);
          torque[j] -= -slope * d + (d === h3 || d === h4 ? pivot : 0);
        }
        error = Math.max(error, d);
      }
    }
    for (let i = 0; i < fs.length; i++) {
      const f = fs[i],
        a = axes[i];
      if (f.locked) continue;
      const x = clamp(f.x, p.m + a.x, p.w - p.m - a.x),
        y = clamp(f.y, p.m + a.y, p.h - p.m - a.y);
      error = Math.max(error, Math.abs(x - f.x), Math.abs(y - f.y));
      if (turn) {
        const { s, c } = a;
        torque[i] -=
          (Math.abs(x - f.x) *
            (Math.sign(s) * c * f.h - Math.sign(c) * s * f.w) +
            Math.abs(y - f.y) *
              (Math.sign(s) * c * f.w - Math.sign(c) * s * f.h)) *
          0.8;
      }
      f.x = x;
      f.y = y;
      if (turn && (p.rotation === "Free" || p.rotation === "Limited")) {
        const limit = p.rotation === "Free" ? 45 : p.limit;
        const a = clamp(
          f.angle + clamp((40 * torque[i]) / (f.w * f.h), -4, 4),
          -limit,
          limit,
        );
        if (a !== f.angle) {
          error = Math.max(error, Math.abs(a - f.angle));
          f.angle = a;
          aUpdate(a, f, axes[i]);
        }
      }
    }
    if (error < 1e-6) return true;
  }
  return false;
}
function aUpdate(
  angle: number,
  f: F,
  v: { x: number; y: number; c: number; s: number },
) {
  v.c = Math.cos(rad(angle));
  v.s = Math.sin(rad(angle));
  v.x = (Math.abs(v.c) * f.w + Math.abs(v.s) * f.h) / 2;
  v.y = (Math.abs(v.s) * f.w + Math.abs(v.c) * f.h) / 2;
}

export function measure(
  p: P,
  fs: F[],
  pattern: string,
  seed: number,
  o: Options,
): Candidate {
  const n = fs.length,
    unit = Math.sqrt((p.w * p.h) / n),
    hist = Array(8).fill(0),
    signature = Array(75).fill(0);
  let tilt = 0,
    aligned = 0,
    cluster = 0,
    links = 0,
    weave = 0,
    area = 0,
    x = 0,
    y = 0;
  const bounds = fs.map((f) => {
    const s = Math.abs(Math.sin(rad(f.angle))),
      c = Math.abs(Math.cos(rad(f.angle)));
    return [(f.w * c + f.h * s) / 2, (f.w * s + f.h * c) / 2];
  });
  fs.forEach((f, i) => {
    const a = fold(f.angle),
      w = f.w * f.h;
    area += w;
    x += f.x * w;
    y += f.y * w;
    const k =
      3 *
      (5 * clamp(Math.floor((5 * f.y) / p.h), 0, 4) +
        clamp(Math.floor((5 * f.x) / p.w), 0, 4));
    signature[k] += 25 / n;
    signature[k + 1] += (25 / n) * Math.sin(rad(4 * a));
    signature[k + 2] += (25 / n) * Math.cos(rad(4 * a));
    tilt += Math.abs(a) / 45;
    hist[(Math.round(a / 11.25) + 8) % 8]++;
    for (let j = 0; j < i; j++) {
      const b = fs[j],
        dx = Math.abs(f.x - b.x),
        dy = Math.abs(f.y - b.y);
      if (dx < unit * 0.035 || dy < unit * 0.035) aligned++;
      if (dx * dx + dy * dy > unit * unit * 2.3) continue;
      links++;
      if (Math.abs(fold(a - b.angle)) < 7 && Math.abs(a) > 7) cluster++;
      if (
        bounds[i][0] + bounds[j][0] - dx > unit * 0.04 &&
        bounds[i][1] + bounds[j][1] - dy > unit * 0.04
      )
        weave++;
    }
  });
  const entropy =
    hist.reduce((s, h) => (h ? s - (h / n) * Math.log2(h / n) : s), 0) / 3;
  const angles = clamp(0.6 * entropy + (0.4 * tilt) / n),
    scatter = clamp(1 - aligned / (n * Math.max(1, Math.sqrt(n) - 1)));
  const balance = clamp(
    1 - 4 * Math.hypot(x / area / p.w - 0.5, y / area / p.h - 0.5),
  );
  const character =
    0.32 * angles +
    0.22 * scatter +
    (0.16 * cluster) / (links || 1) +
    (0.2 * weave) / (links || 1) +
    0.1 * (o.balance ? balance : tilt / n);
  const cell =
    Math.min(5, Math.floor(angles * 6)) +
    6 * Math.min(5, Math.floor(scatter * 6));
  return {
    fs,
    pattern,
    seed,
    coverage: area / (p.w * p.h),
    angles,
    scatter,
    character,
    signature,
    cell,
  };
}

export function generate(
  p: P,
  o: Options,
  seed: number,
  parent?: Candidate,
): Candidate | undefined {
  p = { ...p, rotation: o.rotation, limit: o.limit };
  let state = seed >>> 0;
  const rand = () =>
    (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 4; i++) rand();
  const n = p.fs.length,
    style =
      o.style === "Surprise me" ? patterns[seed % patterns.length] : o.style;
  const pattern = parent?.pattern || style,
    wild = o.wild / 100,
    phase = rand() * 6.28,
    sign = rand() < 0.5 ? -1 : 1;
  const strength = wild * (0.35 + 0.65 * rand()),
    band = 0.12 + rand() * 0.26;
  const ux = rand(),
    uy = rand(),
    mutation = rand() * 0.34 + 0.16;
  const unit = Math.sqrt((p.w * p.h) / n);
  let input = parent?.fs || p.fs;
  if (!parent && wild > 0 && seed % 5 !== 0) {
    // Empty cells near a fault give the crossing rows room to turn.
    const cols = Math.max(1, Math.round(p.w / unit) + (seed % 2)),
      rows = Math.ceil(n / cols) + (seed % 3 === 0 ? 1 : 0);
    const cells = Array.from({ length: cols * rows }, (_, i) => {
      const x = ((i % cols) + 0.5) / cols,
        y = (Math.floor(i / cols) + 0.5) / rows;
      return {
        x: x * p.w,
        y: y * p.h,
        score:
          style === "Diagonal"
            ? Math.abs(y - 0.5 + sign * (x - 0.5)) + 0.16 * rand()
            : rand(),
      };
    })
      .sort((a, b) => b.score - a.score)
      .slice(0, n)
      .sort((a, b) => a.y - b.y || a.x - b.x);
    const free = cells.slice();
    for (const f of p.fs)
      if (f.locked) {
        const dist = (a: (typeof cells)[number]) =>
          Math.hypot(a.x - f.x, a.y - f.y);
        free.splice(
          free.indexOf(free.reduce((a, b) => (dist(a) < dist(b) ? a : b))),
          1,
        );
      }
    let j = 0;
    input = p.fs.map((f) =>
      f.locked ? f : { ...f, x: free[j].x, y: free[j++].y },
    );
  }
  const fs = input.map((f, i) => {
    if (f.locked) return { ...f };
    const x = f.x / p.w - 0.5,
      y = f.y / p.h - 0.5,
      r = Math.hypot(x, y),
      a = Math.atan2(y, x);
    let angle = 0;
    switch (pattern) {
      case "Diagonal":
        angle = Math.abs(y + sign * x) < band ? sign * 39 : 0;
        break;
      case "Islands":
        angle = 37 * Math.sign(Math.sin(6 * x + phase) + Math.cos(7 * y));
        break;
      case "Whirlpool":
        angle = fold((a * 180) / Math.PI + 210 * r + phase * 57);
        break;
      case "Rays":
        angle = fold((a * 180) / Math.PI + phase * 57);
        break;
      case "Zigzag":
        angle = (y > Math.abs(x) - 0.2 ? 1 : -1) * (x > 0 ? 32 : -32);
        break;
      case "Center twist":
        angle = r < band + 0.09 ? sign * 44 : 0;
        break;
      case "Cracks":
        angle = Math.abs(Math.sin(8 * x + 4 * y + phase)) < 0.52 ? 41 : -5;
        break;
      case "Spiral":
        angle = 40 * Math.sin(2 * a + 15 * r + phase);
        break;
      case "Organic":
        angle = 41 * Math.sin(6 * y + phase) * Math.cos(5 * x);
        break;
      default:
        angle = 90 * rand() - 45;
    }
    angle *= strength;
    const change = Math.hypot(x + 0.5 - ux, y + 0.5 - uy) < mutation;
    if (parent)
      angle = f.angle + (change ? (sign * 10 + (rand() - 0.5) * 20) * wild : 0);
    if (o.rotation === "Free") angle = fold(angle);
    if (o.rotation === "Off") angle = p.fs[i].angle;
    if (o.rotation === "Limited") angle = clamp(angle, -o.limit, o.limit);
    if (o.rotation === "45°" || o.rotation === "90°") {
      const step = parseInt(o.rotation);
      angle = Math.sign(angle) * step * (Math.abs(angle) > 14 ? 1 : 0);
    }
    const jitter = parent
      ? change
        ? 0.36
        : 0
      : wild * (pattern === "Chaos" ? 0.85 : 0.23);
    return {
      ...f,
      angle,
      x: f.x + (rand() - 0.5) * unit * jitter,
      y: f.y + (rand() - 0.5) * unit * jitter,
    };
  });
  const factors = fs.map(
    (f) =>
      Math.sqrt(f.weight * f.ratio) *
      (1 + ((rand() - 0.5) * (100 - o.uniform)) / 100),
  );
  const resize = (size: number) =>
    fs.forEach((f, i) => {
      if (!f.fixed && !f.locked) {
        f.w = clamp(size * factors[i], f.min, f.max);
        f.h = f.w / f.ratio;
      }
    });
  const area = () => fs.reduce((s, f) => s + f.w * f.h, 0);
  const target = (o.fill / 100) * p.w * p.h;
  let lo = 0,
    hi = unit * 10;
  for (let i = 0; i < 32; i++) {
    let m = (lo + hi) / 2;
    resize(m);
    if (area() < target) lo = m;
    else hi = m;
  }
  resize(hi);
  const rounds = n > 140 ? 200 : 420;
  if (area() + 1e-6 < target || !settle(p, fs, rounds) || issue(p, fs)) return;
  let winner = fs.map((f) => ({ ...f }));
  lo = hi;
  hi = Math.max(unit * 1.3, lo * 1.17);
  for (let i = 0; i < 6; i++) {
    const mid = (lo + hi) / 2;
    resize(mid);
    if (settle(p, fs, rounds / 2) && !issue(p, fs)) {
      lo = mid;
      winner = fs.map((f) => ({ ...f }));
    } else {
      hi = mid;
      fs.forEach((f, j) => Object.assign(f, winner[j]));
    }
  }
  return measure(p, winner, pattern, seed, o);
}
