import { generate, shortlist, patterns, researchStart } from "../frontend/solver/explore.ts";
import { issue, project } from "../frontend/model.ts";
import assert from "node:assert/strict";
const o = {
  style: "Surprise me",
  wild: 95,
  fill: 75,
  uniform: 95,
  rotation: "Free",
  balance: true,
  unique: true,
  limit: 10,
};
for (const n of [53, 74]) {
  const p = project(n, 1080, n === 53 ? 1080 : 1920);
  const pool = Array.from({ length: 80 }, (_, i) =>
    generate(p, o, 2026 + i),
  ).filter(Boolean);
  const top = shortlist(pool, o);
  assert.equal(top.length, 12);
  for (const a of pool) {
    assert.equal(issue(p, a.fs), "");
    assert.ok(a.coverage >= 0.75 - 1e-9);
  }
  assert.deepEqual(generate(p, o, top[0].seed), top[0]);
  console.log(
    n,
    pool.length,
    "valid,",
    new Set(pool.map((a) => a.cell)).size,
    "cells",
  );
}
const p = project(14);
p.fs[0].locked = true;
p.fs[1].fixed = true;
for (const style of patterns) {
  let a;
  for (let i = 0; !a && i < 50; i++)
    a = generate(p, { ...o, fill: 45, style, rotation: "Limited" }, i);
  assert.ok(a, style);
  assert.deepEqual(a.fs[0], p.fs[0]);
  assert.equal(a.fs[1].w, p.fs[1].w);
  assert.ok(a.fs.every((f) => Math.abs(f.angle) <= 10));
  assert.equal(issue(p, a.fs), "");
}
assert.equal(generate(p, { ...o, fill: 100 }, 5), undefined);
const start = researchStart(17, 6630);
assert.equal(start.length, 51);
assert.deepEqual(start, researchStart(17, 6630));
assert.ok(start.some((v, i) => i % 3 === 2 && Math.abs(v) > 0.1));
