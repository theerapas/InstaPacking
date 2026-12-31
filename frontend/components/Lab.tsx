import { useState, useEffect, useRef } from "react";
import { certificate, scale, verify, references } from "../solver/certificate";
import { download } from "../io";
import { Copy, Download, Play, Pause } from "lucide-react";
function grid(n: number) {
  const m = Math.ceil(Math.sqrt(n)),
    d = (m - 1) / 2;
  return certificate(0, [
    ...Array.from({ length: n }, (_, i) => [
      (i % m) - d,
      Math.floor(i / m) - d,
      0,
    ]).flat(),
    m,
  ]);
}
function load(n: number) {
  try {
    const item = JSON.parse(localStorage.getItem("lab1-" + n) || "null");
    if (item && verify(item.proof).n === n)
      return item as { proof: string; next: number; trials: number };
  } catch {
    /* Ignore invalid local checkpoints. */
  }
  return { proof: grid(n), next: 1, trials: 0 };
}
export default function Lab({ close }: { close: () => void }) {
  const [creative, mix] = useState(false);
  const [n, count] = useState(17),
    [cores, setCores] = useState(1),
    [state, set] = useState(() => load(17)),
    [running, run] = useState(false),
    [message, msg] = useState("Ready · continuous search");
  const pool = useRef<Worker[]>([]);
  const v = verify(state.proof);
  function stop() {
    for (const w of pool.current) w.terminate();
    pool.current = [];
  }
  useEffect(() => stop, []);
  function pause() {
    stop();
    run(false);
    msg("Paused · restart from next seed");
  }
  function persist(s: typeof state) {
    set(s);
    try {
      localStorage.setItem("lab1-" + n, JSON.stringify(s));
    } catch {
      msg("Storage full · export your certificate");
    }
  }
  function start() {
    let current = state;
    run(true);
    msg("Searching · automatic checkpoints");
    const fail = (error: string) => {
      pause();
      msg(error);
    };
    pool.current = Array.from(
      { length: cores },
      () =>
        new Worker(new URL("../workers/lab-worker.ts", import.meta.url), {
          type: "module",
        }),
    );
    const active = pool.current;
    function batch() {
      if (active !== pool.current) return;
      if (current.next + cores > 2 ** 32) return fail("Seed range exhausted");
      const results: string[] = [];
      for (const [i, w] of pool.current.entries()) {
        w.onerror = (e) => fail(e.message);
        w.onmessage = ({ data }) => {
          if (!pool.current.includes(w)) return;
          if (data.error) return fail(data.error);
          try {
            results.push(data.proof);
            if (results.length === cores) {
              let proof = current.proof,
                best = verify(proof);
              for (const candidate of results) {
                const q = verify(candidate);
                if (q.n !== n) throw Error("Wrong count");
                if (q.L < best.L) {
                  best = q;
                  proof = candidate;
                }
              }
              current = {
                proof,
                next: current.next + cores,
                trials: current.trials + cores,
              };
              persist(current);
              setTimeout(batch, 35);
            }
          } catch (e) {
            fail(String(e));
          }
        };
        w.postMessage({ n, seed: current.next + i, creative });
      }
    }
    batch();
  }
  return (
    <div className="lab">
      <header>
        <Copy className="logo" />
        <strong>InstaPacking</strong> Packing Lab <b />
        <button
          onClick={() => {
            pause();
            close();
          }}
        >
          Back to projects
        </button>
      </header>
      <div className="bench">
        <section>
          <h2>Equal squares</h2>
          <p>
            Minimize the enclosing side for independently rotated unit squares.
          </p>
          <fieldset disabled={running}>
            <label>
              Squares
              <select
                value={n}
                onChange={(e) => {
                  count(+e.target.value);
                  set(load(+e.target.value));
                  msg("Ready");
                }}
              >
                {Array.from({ length: 300 }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
            </label>
            <label>
              Workers
              <select value={cores} onChange={(e) => setCores(+e.target.value)}>
                {Array.from(
                  { length: Math.min(16, navigator.hardwareConcurrency || 1) },
                  (_, i) => (
                    <option key={i}>{i + 1}</option>
                  ),
                )}
              </select>
            </label>
            <label>
              Next seed
              <input
                type="number"
                value={state.next}
                onChange={(e) =>
                  set({
                    ...state,
                    next: Math.max(
                      0,
                      Math.min(4294967295, Math.floor(+e.target.value)),
                    ),
                  })
                }
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={creative}
                onChange={() => mix(!creative)}
              />
              Start with unusual layouts
            </label>
            <small>
              Slower per try. Start with a pattern, then squeeze the squares
              closer together.
            </small>
          </fieldset>
          <button className="green" onClick={running ? pause : start}>
            {running ? (
              <>
                <Pause />
                Pause search
              </>
            ) : (
              <>
                <Play />
                Start search
              </>
            )}
          </button>
          <p>{message}</p>
          <hr />
          <p>
            Each worker runs independent restarts with compression, cluster
            moves and L-BFGS. Pause discards only the unfinished batch.
          </p>
          <small>For overnight native runs see README → M4.</small>
        </section>
        <svg viewBox={[-v.side / 2, -v.side / 2, v.side, v.side].join(" ")}>
          {v.squares.map(({ x, y, s, c }, i) => (
            <rect
              key={i}
              transform={
                "translate(" +
                Number(x) / Number(scale) +
                " " +
                Number(y) / Number(scale) +
                ") rotate(" +
                (Math.atan2(Number(s), Number(c)) * 180) / Math.PI +
                ")"
              }
              x="-.5"
              y="-.5"
              width="1"
              height="1"
              stroke="#ddd"
              vectorEffect="non-scaling-stroke"
              fill={s === 0n ? "#373737" : "#396046"}
            />
          ))}
        </svg>
        <section>
          <h2>Personal best</h2>
          <small>Container side · lower is better</small>
          <h1>{v.side.toFixed(12)}</h1>
          <p>Published reference　{references[n] ?? "Unlisted"}</p>
          <p>Coverage　{((100 * n) / v.side ** 2).toFixed(5)}%</p>
          <p>Completed trials　{state.trials}</p>
          <p>Best seed　{state.proof === grid(n) ? "Grid baseline" : v.seed}</p>
          <hr />
          <p className="verified">✓ Exact rational geometry verified</p>
          <small>
            Verification checks feasibility. Published values are rounded
            offline references. Check novelty separately.
          </small>
          <button
            className="raised"
            onClick={() =>
              download(new Blob([state.proof]), "squares-" + n + ".pack")
            }
          >
            <Download />
            Export certificate
          </button>
          <label>
            Inspect .pack
            <input
              type="file"
              accept=".pack"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const proof = await file.text(),
                    q = verify(proof);
                  if (q.n !== n)
                    throw Error("Select " + q.n + " squares first");
                  if (q.L < v.L) persist({ ...state, proof });
                  msg("Verified file · side " + q.side);
                } catch (e) {
                  msg(String(e));
                }
              }}
              disabled={running}
            />
          </label>
        </section>
      </div>
    </div>
  );
}
