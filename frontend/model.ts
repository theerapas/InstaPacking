export const frame = (i: number) => ({
  x: 0,
  y: 0,
  w: 100,
  h: 100,
  angle: 0,
  locked: false,
  fixed: false,
  ratio: 1,
  weight: 1,
  min: 1,
  max: 8192,
  pic: -1,
  zoom: 1,
  u: 0.5,
  v: 0.5,
  upright: false,
});
export type F = ReturnType<typeof frame>;
export function project(n = 74, w = 1080, h = 1920) {
  let g = Math.min(4, Math.min(w, h) / (Math.ceil(Math.sqrt(n)) * 3)),
    m = Math.min(8, Math.min(w, h) / 10);
  let cols = 1,
    size = 0;
  for (let c = 1; c <= n; c++) {
    let s = Math.min(
      (w - 2 * m + g) / c - g,
      (h - 2 * m + g) / Math.ceil(n / c) - g,
    );
    if (s > size) {
      size = s;
      cols = c;
    }
  }
  return {
    name: "Year in Review",
    w,
    h,
    g,
    m,
    bg: "#ffffff",
    seed: 2026,
    steps: 120,
    method: "Hybrid",
    rotation: "Off",
    limit: 15,
    tolerance: 10,
    relax: false,
    shape: "Square",
    crop: 15,
    fs: Array.from({ length: n }, (_, i) => ({
      ...frame(i),
      x: w / 2 + ((i % cols) - (cols - 1) / 2) * (size + g),
      y:
        h / 2 +
        (Math.floor(i / cols) - (Math.ceil(n / cols) - 1) / 2) * (size + g),
      w: size,
      h: size,
    })),
    pics: [] as { src: Blob; thumb: string; r: number; name: string }[],
  };
}
export type P = ReturnType<typeof project>;
export function snapshot(
  initial: F[],
  node: Omit<NodeData, "fs">,
  poses: Float64Array,
): NodeData {
  return {
    ...node,
    get fs() {
      const frames = initial.slice();
      for (let i = 0; i < poses.length; i += 6) {
        const j = poses[i];
        frames[j] = {
          ...initial[j],
          x: poses[i + 1],
          y: poses[i + 2],
          w: poses[i + 3],
          h: poses[i + 4],
          angle: poses[i + 5],
        };
      }
      return frames;
    },
  };
}
export type NodeData = {
  fs: F[];
  parent: number;
  score: number;
  coverage: number;
  op: string;
  accepted: boolean;
  issue: string;
};
export const rad = (a: number) => (a * Math.PI) / 180;
export function corners(f: F) {
  let c = Math.cos(rad(f.angle)),
    s = Math.sin(rad(f.angle));
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => [
    f.x + (i * f.w * c - j * f.h * s) / 2,
    f.y + (i * f.w * s + j * f.h * c) / 2,
  ]);
}
export function distance(a: number[][], b: number[][]) {
  let gap = -Infinity;
  for (const p of [a, b])
    for (let i = 0; i < 2; i++) {
      let x = p[i + 1][0] - p[i][0],
        y = p[i + 1][1] - p[i][1],
        len = Math.hypot(x, y);
      let proj = ([u, v]: number[]) => (u * x + v * y) / len,
        l = a.map(proj),
        r = b.map(proj);
      gap = Math.max(
        gap,
        Math.min(...l) - Math.max(...r),
        Math.min(...r) - Math.max(...l),
      );
    }
  return gap;
}
export function issue(p: P, fs = p.fs) {
  const cs = fs.map(corners),
    e = 0.00001;
  for (let i = 0; i < fs.length; i++) {
    let f = fs[i];
    if (
      !(f.w > 0 && f.h > 0) ||
      (!f.fixed &&
        !f.locked &&
        (f.min > f.max ||
          f.w < f.min - e ||
          f.w > f.max + e ||
          Math.abs(f.w - f.h * f.ratio) > e))
    )
      return "Check size constraints on frame " + (i + 1);
    if (
      cs[i].some(
        ([x, y]) =>
          !(
            x >= p.m - e &&
            y >= p.m - e &&
            x <= p.w - p.m + e &&
            y <= p.h - p.m + e
          ),
      )
    )
      return "Frame " + (i + 1) + " exceeds margin";
    for (let j = 0; j < i; j++)
      if (
        Math.abs(f.x - fs[j].x) + Math.abs(f.y - fs[j].y) <
          f.w + f.h + fs[j].w + fs[j].h + 2 * p.g &&
        distance(cs[i], cs[j]) < p.g - e
      )
        return "Check spacing between " + (j + 1) + " and " + (i + 1);
  }
  return "";
}
export function box(f: F, r: number) {
  let c = f.upright ? Math.abs(Math.cos(rad(f.angle))) : 1,
    s = f.upright ? Math.abs(Math.sin(rad(f.angle))) : 0;
  let w = f.w * c + f.h * s,
    h = f.h * c + f.w * s,
    H = Math.max(w / r, h) * f.zoom,
    W = H * r;
  return {
    x: -w / 2 - (W - w) * f.u,
    y: -h / 2 - (H - h) * f.v,
    width: W,
    height: H,
  };
}
export function shape(p: P, f: F) {
  if (f.fixed || f.locked) return f;
  let r = p.pics[f.pic]?.r ?? 1,
    t = 1 - p.crop / 100;
  return {
    ...f,
    ratio:
      p.shape === "Original"
        ? r
        : p.shape === "Controlled"
          ? Math.max(r * t, Math.min(1, r / t))
          : 1,
  };
}
