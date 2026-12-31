import { availableParallelism } from "node:os";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { verify, certificate, references } from "../frontend/solver/certificate.ts";
import { researchStart } from "../frontend/solver/explore.ts";
const creative = process.argv[6] === "explore";
const [list = "17", workers = "2", rounds = "0", seed = "1"] =
  process.argv.slice(2);
const counts = [...new Set(list.split(",").map(Number))];
const integer = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
if (
  !counts.every((n) => integer(n, 1, 300)) ||
  !integer(+workers, 1, availableParallelism()) ||
  !integer(+rounds, 0, 2 ** 32) ||
  !integer(+seed, 0, 2 ** 32 - 1)
)
  throw Error(
    "Expected counts 1–300, workers 1–" +
      availableParallelism() +
      ", rounds (0 continuous), uint32 seed",
  );
const dir = "experiments";
mkdirSync(dir, { recursive: true });
const path =
  dir +
  (creative ? "/explore-" : "/run-") +
  counts.join("-") +
  "-" +
  seed +
  ".json";
const next = existsSync(path)
  ? JSON.parse(readFileSync(path, "utf8"))
  : Object.fromEntries(counts.map((n) => [n, +seed]));
function atomic(path, text) {
  writeFileSync(path + ".tmp", text);
  renameSync(path + ".tmp", path);
}
let stopping = false,
  paused = false;
process.on("SIGINT", () => {
  stopping = true;
});
const input = createInterface({ input: process.stdin });
input.on("line", (line) => {
  if (line === "stop") stopping = true;
  if (line === "pause") paused = true;
  if (line === "resume") paused = false;
});
const pool = Array.from({ length: +workers }, () => {
  const child = spawn(
    "./target/release/hunt" + (process.platform === "win32" ? ".exe" : ""),
    [],
    { stdio: ["pipe", "pipe", "inherit"] },
  );
  const lines = createInterface({ input: child.stdout })[
    Symbol.asyncIterator
  ]();
  return {
    child,
    async job(n, seed) {
      const start = creative ? researchStart(n, seed) : [];
      child.stdin.write([n, seed, ...start].join(" ") + "\n");
      const { value, done } = await lines.next();
      if (done) throw Error("Worker stopped");
      return certificate(seed, JSON.parse(value));
    },
  };
});
console.log("Commands: pause, resume, stop (press Enter). Checkpoints:", path);
try {
  for (let round = 0; !stopping && (!+rounds || round < +rounds); round++) {
    for (const n of counts) {
      while (paused && !stopping) await new Promise((r) => setTimeout(r, 250));
      if (stopping) break;
      const begin = next[n],
        file = dir + (creative ? "/explore-best-" : "/best-") + n + ".pack";
      if (!integer(begin, 0, 2 ** 32 - pool.length))
        throw Error("Checkpoint invalid or seed range exhausted");
      let best = existsSync(file) ? verify(readFileSync(file, "utf8")) : null;
      if (best && best.n !== n) throw Error("Mismatched best file");
      const results = await Promise.all(
        pool.map((w, i) => w.job(n, begin + i)),
      );
      for (const result of results) {
        const v = verify(result);
        if (v.n !== n) throw Error("Wrong count");
        if (!best || v.L < best.L) {
          atomic(file, result);
          best = v;
        }
      }
      next[n] += pool.length;
      atomic(path, JSON.stringify(next));
      if (round % 20 === 0 || (best.seed >= begin && best.seed < next[n]))
        console.log({
          n,
          next: next[n],
          side: best.side,
          winningSeed: best.seed,
          reference: references[n],
        });
    }
  }
} finally {
  input.close();
  for (const w of pool) w.child.kill();
}
