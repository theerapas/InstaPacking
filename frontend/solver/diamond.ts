import type { P, F } from "../model";

// Interleaved rows share the empty corners of adjacent diamonds.
// Their center spacing along either local frame axis is side + gap.
export function diamond(p: P, rows: number): F[] | null {
  const n = p.fs.length,
    g = p.g,
    root = Math.SQRT2;
  if (
    p.fs.some(
      (f) =>
        f.locked ||
        f.fixed ||
        f.ratio !== 1 ||
        f.weight !== 1 ||
        f.min !== 1 ||
        f.max !== 8192,
    )
  )
    return null;
  let best = 0,
    layout: F[] | null = null;
  for (
    let cols = 2;
    cols <= Math.ceil(Math.sqrt((n * p.w) / p.h)) + 2;
    cols++
  ) {
    let count = rows * cols - Math.floor(rows / 2);
    if (count > n) break;
    let rest = n - count;
    for (let across = 1; across <= Math.max(1, rest); across++) {
      let straight = Math.ceil(rest / across);
      let pitch = Math.min(
        (p.w - 2 * p.m + g) / across,
        (p.w - 2 * p.m + root * g) / (root * cols),
        (p.h - 2 * p.m + root * g) / (straight + (rows + 1) / root),
      );
      if (pitch - g < best || pitch - g < 1) continue;
      best = pitch - g;
      let out: F[] = [],
        y =
          (p.h - (straight * pitch + ((rows + 1) * pitch) / root - root * g)) /
          2;
      function row(k: number, angle: number, step: number, center: number) {
        for (let i = 0; i < k; i++)
          out.push({
            ...p.fs[out.length],
            w: best,
            h: best,
            x: p.w / 2 + (i - (k - 1) / 2) * step,
            y: center,
            angle,
          });
      }
      let top = Math.floor(straight / 2);
      for (let j = 0; j < top; j++) {
        row(across, 0, pitch, y + best / 2);
        y += pitch;
      }
      for (let j = 0; j < rows; j++) {
        row(cols - (j % 2), 45, root * pitch, y + best / root);
        y += pitch / root;
      }
      y += pitch / root - (root - 1) * g;
      while (out.length < n) {
        row(Math.min(n - out.length, across), 0, pitch, y + best / 2);
        y += pitch;
      }
      layout = out;
    }
  }
  return layout;
}
