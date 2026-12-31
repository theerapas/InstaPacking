import { Report } from "./Report";
import { useState } from "react";
import { issue, type P } from "../model";
import { Picture } from "./Gallery";
import { useEffect, useRef } from "react";
import { rank, type Batch, type Idea } from "../solver/front";
export function Setup({
  p,
  next,
}: {
  p: P;
  next: (n: number, w: number, h: number) => void;
}) {
  const [n, count] = useState(p.fs.length),
    [w, width] = useState(p.w),
    [h, height] = useState(p.h);
  return (
    <div className="welcome">
      <section>
        <h1>Plan your collage</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            next(n, w, h);
          }}
        >
          <label>
            How many pictures?
            <input
              required
              type="number"
              min={1}
              max={300}
              value={n || ""}
              onChange={(e) => count(+e.target.value)}
            />
          </label>
          <div className="sizes">
            {["Story", "Post", "Square"].map((s, i) => {
              const y = [1920, 1440, 1080][i];
              return (
                <button
                  key={s}
                  type="button"
                  className={w === 1080 && h === y ? "on" : "raised"}
                  onClick={() => {
                    width(1080);
                    height(y);
                  }}
                >
                  <span
                    style={{
                      width: 40,
                      height: (40 * y) / 1080,
                      border: "1px solid",
                    }}
                  />
                  {s} · {["9:16", "3:4", "1:1"][i]}
                </button>
              );
            })}
          </div>
          <label>
            Width in pixels
            <input
              required
              type="number"
              min={64}
              max={8192}
              value={w || ""}
              onChange={(e) => width(+e.target.value)}
            />
          </label>
          <label>
            Height in pixels
            <input
              required
              type="number"
              min={64}
              max={8192}
              value={h || ""}
              onChange={(e) => height(+e.target.value)}
            />
          </label>
          <p>
            Changing the count or size resets frame positions and rules.
            Imported photos stay available.
          </p>
          <button className="green">Continue →</button>
        </form>
      </section>
    </div>
  );
}
export function Generate({ p, apply }: { p: P; apply: (p: P) => void }) {
  const [batch, set] = useState<Batch>(),
    [selected, pick] = useState<Idea>(),
    [mode, sort] = useState("Recommended"),
    [seconds, time] = useState(30),
    [paused, pause] = useState(false),
    [error, report] = useState("");
  const ref = useRef<Worker | null>(null),
    seed = useRef(p.seed);
  function start(source?: Idea) {
    ref.current?.terminate();
    const w = new Worker(new URL("../workers/search-worker.ts", import.meta.url), {
      type: "module",
    });
    ref.current = w;
    pause(false);
    report("");
    set(undefined);
    pick(source);
    w.onmessage = (e) => {
      if (ref.current === w) set(e.data);
    };
    w.onerror = () => report("Search interrupted. Try again.");
    w.postMessage({
      p: { ...p, pics: [], seed: seed.current },
      seconds,
      source,
    });
    seed.current = (seed.current + 104729) >>> 0;
  }
  useEffect(() => {
    start();
    return () => ref.current?.terminate();
  }, []);
  const list = rank(batch?.pool || [], mode);
  const a = selected || list[0];
  const draw = (x: Idea) => (
    <Picture p={p} fs={x.fs} photos={!!p.pics.length} upright />
  );
  return (
    <div className="studio guidedSearch">
      <aside>
        <h2>Choose a layout</h2>
        {["Recommended", "Densest", "Wildest"].map((m) => (
          <button
            key={m}
            className={mode === m ? "on" : "raised"}
            onClick={() => {
              sort(m);
              pick(undefined);
            }}
          >
            {m}
          </button>
        ))}
        <p>
          {mode === "Recommended"
            ? "A mix of big photos and bold angles."
            : mode === "Densest"
              ? "Fill the most space."
              : "Favor surprising shapes and tilts."}
        </p>
        <label>
          Search time
          <select
            value={seconds}
            onChange={(e) => {
              const seconds = +e.target.value;
              time(seconds);
              ref.current?.postMessage({ seconds, paused });
            }}
          >
            {[5, 30, 300, 0].map((v, j) => (
              <option key={v} value={v}>
                {
                  ["Quick · 5s", "Normal · 30s", "Deep · 5 min", "Continuous"][
                    j
                  ]
                }
              </option>
            ))}
          </select>
        </label>
        <button
          className="raised"
          onClick={() => {
            if (batch?.done || error) return start();
            pause(!paused);
            ref.current?.postMessage({ seconds, paused: !paused });
          }}
        >
          {batch?.done || error ? "Search again" : paused ? "Resume" : "Pause"}
        </button>
        <p role="status">
          {error ||
            (batch
              ? (batch.done ? "Finished" : paused ? "Paused" : "Searching") +
                " · " +
                Math.floor(batch.elapsed) +
                "s · " +
                batch.tries +
                " tries"
              : "Starting…")}
        </p>
        {a ? (
          <>
            <h3>
              {(a.coverage * 100).toFixed(1)}% filled ·{" "}
              {Math.round(a.character * 100)} / 100 wild
            </h3>
            <button
              className="green"
              onClick={() =>
                apply({
                  ...p,
                  rotation: "Free",
                  seed: a.seed % 2147483648,
                  fs: a.fs.map((f) => ({ ...f, upright: true })),
                })
              }
            >
              Use layout → Photos
            </button>
            <button onClick={() => start(a)}>More like this</button>
            {!!p.pics.length && !issue(p) && (
              <button onClick={() => apply(p)}>Keep previous layout</button>
            )}
          </>
        ) : (
          <p>
            Looking for a fit. If none appear, try reducing gaps or unpinning
            frames in Constraints.
          </p>
        )}
      </aside>
      <section className="bigpic">
        <div>{a && draw(a)}</div>
        <b>
          {a?.pattern} {selected ? "· Selected" : "· Live preview"}
        </b>
        <small>
          {p.pics.length
            ? "Click an idea to hold it while the search continues."
            : "Colors show tilts. Your photos replace them in the next step."}
        </small>
      </section>
      <aside>
        <h2>Layout ideas</h2>
        {a && batch && <Report p={p} b={batch} a={a} pick={pick} />}
        <div className="ideas">
          {list.map((x) => (
            <button
              key={x.seed}
              className={a?.seed === x.seed ? "picked" : ""}
              onClick={() => pick(x)}
            >
              {draw(x)}
              <small>
                {(x.coverage * 100).toFixed(1)}% ·{" "}
                {Math.round(x.character * 100)} wild
              </small>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}
