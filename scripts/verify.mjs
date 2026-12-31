import { verify, references } from "../frontend/solver/certificate.ts";
import { readFileSync } from "node:fs";
for (const file of process.argv.slice(2)) {
  const { n, seed, side, L } = verify(readFileSync(file, "utf8"));
  console.log(file, {
    n,
    seed,
    side,
    exact: L + "/100000000000000",
    reference: references[n] ?? "unlisted",
  });
}
if (process.argv.length < 3) throw Error("Pass one or more .pack files");
