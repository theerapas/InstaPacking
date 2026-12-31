// Exact arithmetic for the exported rational construction. No solver imports.
export const scale = 100000000000000n;
export const references: Record<number, string> = {
  1: "1",
  4: "2",
  9: "3",
  16: "4",
  17: "4.67553009360455",
  68: "8.7987961402601",
  69: "8.82719465572973",
  70: "8.88166675700900",
  71: "8.94407155757031",
  72: "9",
  73: "9",
  74: "9",
  81: "9",
};
const abs = (a: bigint) => (a < 0n ? -a : a);
export function verify(text: string) {
  const lines = text.trim().split(/\r?\n/);
  function triple(line: string) {
    if (!/^-?\d{1,22} -?\d{1,22} -?\d{1,22}$/.test(line))
      throw Error("Expected three integers per line");
    return line.split(" ").map(BigInt);
  }
  const [count, seed, L] = triple(lines.shift() || "");
  if (
    count < 1n ||
    count > 300n ||
    count !== BigInt(lines.length) ||
    L < scale ||
    L > 300n * scale ||
    seed < 0n ||
    seed > 4294967295n
  )
    throw Error("Invalid header");
  const squares = lines.map((line, i) => {
    const [x, y, t] = triple(line);
    const c = scale * scale - t * t,
      s = 2n * t * scale,
      d = scale * scale + t * t;
    for (const v of [x, y])
      if (2n * abs(v) * d + scale * (abs(c) + abs(s)) > L * d)
        throw Error("Boundary violation at " + (i + 1));
    return { x, y, c, s, d };
  });
  type Sq = (typeof squares)[number];
  function separates(a: Sq, b: Sq) {
    const dx = a.x - b.x,
      dy = a.y - b.y;
    const r =
      scale *
      (a.d * b.d + abs(a.c * b.c + a.s * b.s) + abs(a.c * b.s - a.s * b.c));
    return (
      2n * b.d * abs(dx * a.c + dy * a.s) >= r ||
      2n * b.d * abs(dx * a.s - dy * a.c) >= r
    );
  }
  for (const [i, a] of squares.entries())
    for (let j = 0; j < i; j++) {
      const b = squares[j];
      if (!separates(a, b) && !separates(b, a))
        throw Error("Overlap between " + (j + 1) + " and " + (i + 1));
    }
  return {
    n: Number(count),
    seed: Number(seed),
    L,
    side: Number(L) / Number(scale),
    squares,
  };
}
export function certificate(seed: number, x: number[]) {
  const q = (v: number) => BigInt(Math.round(v * Number(scale)));
  const rows = [[(x.length - 1) / 3, seed, q(x[x.length - 1])].join(" ")];
  for (let i = 0; i < x.length - 1; i += 3) {
    const a = x[i + 2] - (Math.round(x[i + 2] / (Math.PI / 2)) * Math.PI) / 2;
    rows.push([q(x[i]), q(x[i + 1]), q(Math.tan(a / 2))].join(" "));
  }
  return rows.join("\n") + "\n";
}
