import { verify, certificate } from "../frontend/solver/certificate.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const {
  instance: { exports: api },
} = await WebAssembly.instantiate(
  readFileSync("target/wasm32-unknown-unknown/release/packing.wasm"),
);
for (const n of [1, 4, 5, 9, 16, 17, 74]) {
  let best = Infinity;
  for (const seed of [1, 13, 24]) {
    const side = api.research(n, seed);
    const poses = Array.from(
      new Float64Array(api.memory.buffer, api.buffer(), 3 * n),
    );
    const proof = certificate(seed, [...poses, side]);
    const v = verify(proof);
    assert.equal(v.n, n);
    best = Math.min(v.side, best);
    if (n > 1) {
      const rows = proof.trim().split("\n");
      rows[2] = rows[1];
      assert.throws(() => verify(rows.join("\n")), /Overlap/);
    }
  }
  console.log(n, best);
  assert.ok(best <= Math.ceil(Math.sqrt(n)));
  if (n === 17) assert.ok(best < 4.9);
}
assert.throws(() => verify("1 0 100000000000000\n1 0 0"), /Boundary/);
assert.throws(
  () => verify("2 0 200000000000000\n-50000000000000 0 0\n49999999999999 0 0"),
  /Overlap/,
);
