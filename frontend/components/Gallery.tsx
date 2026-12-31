import { useEffect, useRef, useState, useId } from "react";
import { Shuffle, X, WandSparkles, Grid2X2, ChartScatter } from "lucide-react";
import { box, issue, type P, type F } from "../model";
import { patterns, shortlist, type Candidate, type Options } from "../solver/explore";

const color = ["#62ab97", "#78a8dd", "#db94ac", "#dfb477", "#91b683"];
export function Picture({
  p,
  fs,
  photos,
  upright,
}: {
  p: P;
  fs: F[];
  photos: boolean;
  upright: boolean;
}) {
  const id = useId();
  return (
    <svg className="composition" viewBox={"0 0 " + p.w + " " + p.h}>
      <rect width={p.w} height={p.h} fill={photos ? p.bg : "#1e2020"} />
      {fs.map((f, i) => {
        const pic = photos && p.pics[f.pic],
          a = f.angle - 90 * Math.round(f.angle / 90);
        const tone =
          Math.abs(a) < 5 ? 0 : a > 22 ? 1 : a < -22 ? 2 : a > 0 ? 3 : 4;
        const rect = { x: -f.w / 2, y: -f.h / 2, width: f.w, height: f.h };
        return (
          <g key={i} transform={`translate(${f.x} ${f.y}) rotate(${f.angle})`}>
            {pic ? (
              <>
                <clipPath id={id + i}>
                  <rect {...rect} />
                </clipPath>
                <g clipPath={"url(#" + id + i + ")"}>
                  <image
                    href={pic.thumb}
                    {...box({ ...f, upright }, pic.r)}
                    preserveAspectRatio="none"
                    transform={upright ? "rotate(" + -f.angle + ")" : undefined}
                  />
                </g>
              </>
            ) : (
              <rect
                {...rect}
                fill={color[tone]}
                fillOpacity=".76"
                stroke={color[tone]}
                strokeWidth={p.w / 700}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
type Results = {
  cells: Candidate[];
  bank: Candidate[];
  valid: number;
  trials: number;
  done: boolean;
};
const empty: Results = {
  cells: [],
  bank: [],
  valid: 0,
  trials: 0,
  done: false,
};
export default function Explore({
  p,
  photos,
  apply,
  close,
}: {
  p: P;
  photos: boolean;
  apply: (q: P) => void;
  close: () => void;
}) {
  const [o, set] = useState<Options>({
    style: "Surprise me",
    wild: 90,
    fill: 75,
    uniform: 100,
    rotation: p.rotation,
    limit: p.limit,
    balance: true,
    unique: true,
  });
  const [upright, keep] = useState(true),
    [map, graph] = useState(false),
    [duration, time] = useState(5),
    [results, put] = useState(empty),
    [selected, choose] = useState<Candidate>(),
    [busy, run] = useState(false),
    [error, report] = useState(""),
    [source, base] = useState<Candidate>();
  const ref = useRef<Worker | null>(null),
    seed = useRef(p.seed >>> 0);
  function stop() {
    ref.current?.terminate();
    ref.current = null;
    run(false);
  }
  useEffect(() => () => ref.current?.terminate(), []);
  function change(a: Partial<Options>) {
    stop();
    set({ ...o, ...a });
    choose(undefined);
    base(undefined);
    put(empty);
    report("");
  }
  function start(parent?: Candidate) {
    stop();
    run(true);
    report("");
    base(parent);
    choose(undefined);
    put(empty);
    const worker = new Worker(
      new URL("../workers/explorer-worker.ts", import.meta.url),
      { type: "module" },
    );
    ref.current = worker;
    worker.onerror = () => {
      if (ref.current !== worker) return;
      report("Search stopped unexpectedly. Try fewer frames.");
      stop();
    };
    worker.onmessage = ({ data }: { data: Results }) => {
      if (ref.current !== worker) return;
      put(data);
      if (data.done) stop();
    };
    worker.postMessage({
      p: { ...p, pics: [] },
      o,
      source: parent,
      seconds: duration,
      seed: seed.current,
    });
    seed.current = (seed.current + 104729) >>> 0;
  }
  const list = shortlist(
    Array.from(
      new Map(
        [...results.cells, ...results.bank].map((a) => [a.seed, a]),
      ).values(),
    ),
    o,
  );
  const active = selected || list[0];
  const pct = (a: Candidate) => (100 * a.coverage).toFixed(1) + "%";
  const art = (a: Candidate) => (
    <Picture {...{ p, photos, upright }} fs={a.fs} />
  );
  function slider(
    key: "wild" | "fill" | "uniform" | "limit",
    label: string,
    help: string,
  ) {
    return (
      <div className="adjust">
        <label htmlFor={key}>
          {label}
          <b />
          {o[key]}
          {key === "limit" ? "°" : "%"}
        </label>
        <input
          id={key}
          type="range"
          min={key === "fill" ? 20 : 0}
          max={key === "limit" ? 90 : 100}
          value={o[key]}
          onChange={(e) => change({ [key]: +e.target.value })}
        />
        <small>{help}</small>
      </div>
    );
  }
  function accept() {
    if (!active) return;
    const fs = active.fs.map((f) => ({ ...f, upright }));
    const problem = issue(p, fs);
    if (problem || active.coverage * 100 + 1e-8 < o.fill) {
      report(problem || "Too much empty space");
      return;
    }
    stop();
    apply({ ...p, rotation: o.rotation, limit: o.limit, fs });
  }
  return (
    <div className="explore">
      <header>
        <WandSparkles className="logo" />
        <strong>Explore layouts</strong>
        {p.fs.length} frames · {p.w} × {p.h} <b />
        <button onClick={close}>
          <X />
          Cancel
        </button>
        <button className="green" disabled={!active} onClick={accept}>
          Use layout
        </button>
      </header>
      <div className="studio">
        <aside>
          <h2>Choose a look</h2>
          <label>
            Style
            <select
              value={o.style}
              onChange={(e) => change({ style: e.target.value })}
            >
              {["Surprise me", ...patterns].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <small>
            {(
              {
                Diagonal: "A strip of tilted frames cuts across the canvas.",
                Islands: "Groups lean together in different directions.",
                Whirlpool: "Frames twist around a central point.",
                Rays: "Frames fan out from the center.",
                Zigzag: "Alternating angles form a V.",
                "Center twist": "A tilted center with straighter edges.",
                Cracks: "Thin bands break up straight rows.",
                Spiral: "A winding trail of changing angles.",
                Organic: "Slow waves of similar angles.",
                Chaos: "Start with random tilts and scattered positions.",
              } as Record<string, string>
            )[o.style] || "Mix all ten styles, from tilted bands to chaos."}
          </small>
          {slider(
            "wild",
            "Weirdness",
            "Higher favors unusual shapes over bigger photos.",
          )}
          {slider(
            "fill",
            "Minimum coverage",
            "How much canvas the frames must fill. Try 65% for bolder results.",
          )}
          <label>
            Rotation
            <select
              value={o.rotation}
              onChange={(e) => change({ rotation: e.target.value })}
            >
              {["Free", "Limited", "45°", "90°", "Off"].map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          {o.rotation === "Off" ? (
            <button
              className="enable"
              onClick={() => change({ rotation: "Free" })}
            >
              Allow tilts for wilder layouts
            </button>
          ) : (
            <small>
              Locked frames stay put.{" "}
              {o.rotation === "Free"
                ? "Each frame can find its own angle."
                : o.rotation === "Limited"
                  ? "Choose how far to tilt below."
                  : "Use straight frames and turns of " + o.rotation + "."}
            </small>
          )}
          {o.rotation === "Limited" &&
            slider("limit", "Maximum tilt", "Applies in both directions.")}
          <label className="check">
            <input
              type="checkbox"
              checked={upright}
              onChange={() => keep(!upright)}
            />
            Keep photos upright
          </label>
          <details>
            <summary>Fine tune</summary>
            {slider(
              "uniform",
              "Similar sizes",
              "100% keeps equal area for equal weights. Fixed sizes stay exact.",
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={o.unique}
                onChange={() => change({ unique: !o.unique })}
              />
              Skip similar layouts
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={o.balance}
                onChange={() => change({ balance: !o.balance })}
              />
              Favor visual balance
            </label>
            <label>
              Search time
              <select value={duration} onChange={(e) => time(+e.target.value)}>
                {[2, 5, 15, 30, 60].map((a) => (
                  <option value={a} key={a}>
                    {a} seconds
                  </option>
                ))}
              </select>
            </label>
          </details>
          <div className="generate">
            <button className="green" onClick={() => (busy ? stop() : start())}>
              <Shuffle />
              {busy
                ? "Stop search"
                : results.trials
                  ? "Generate more"
                  : "Generate layouts"}
            </button>
            <small role="status">
              {error ||
                (results.trials
                  ? results.valid + " fits from " + results.trials + " tries"
                  : "Your current layout stays safe until you choose one.")}
            </small>
          </div>
        </aside>
        <section className="bigpic">
          <div>
            {active ? (
              art(active)
            ) : (
              <Picture {...{ p, photos, upright }} fs={p.fs} />
            )}
          </div>
          <b>
            {active
              ? active.pattern + " · " + pct(active) + " filled"
              : "Current layout"}
          </b>
          <small>
            {photos
              ? "Photo preview"
              : "Colors show different tilts and won’t export."}
          </small>
          <button
            className="raised"
            disabled={!active || busy}
            onClick={() => start(active)}
          >
            More like this
          </button>
        </section>
        <aside className="gallery">
          <div className="tabs">
            <button className={!map ? "on" : ""} onClick={() => graph(false)}>
              <Grid2X2 />
              Ideas
            </button>
            <button className={map ? "on" : ""} onClick={() => graph(true)}>
              <ChartScatter />
              Layout map
            </button>
          </div>
          {source && (
            <p>
              Variations of {source.pattern}{" "}
              <button
                className="raised"
                onClick={() => {
                  stop();
                  choose(source);
                }}
              >
                Show original
              </button>
            </p>
          )}
          {!list.length ? (
            <div className="empty">
              <Shuffle />
              <h2>
                {busy
                  ? "Finding different arrangements…"
                  : results.trials
                    ? "No matching layouts yet"
                    : "See up to 12 ideas"}
              </h2>
              <p>
                {results.trials
                  ? "Try lowering minimum coverage, reducing gaps or unlocking frames."
                  : "Pick a style, then choose Generate layouts. Click any idea to see it larger."}
              </p>
            </div>
          ) : map ? (
            <div className="heat">
              <p>
                Choose a green square to see the fullest layout found for that
                combination. Empty spots have no results yet.
              </p>
              <small>↑ Fewer straight rows</small>
              <div>
                {Array.from({ length: 36 }, (_, i) => {
                  const a = results.cells.find(
                    (a) => a.cell === 30 - 6 * Math.floor(i / 6) + (i % 6),
                  );
                  return (
                    <button
                      key={i}
                      disabled={!a}
                      className={a && a.seed === active?.seed ? "picked" : ""}
                      style={
                        a
                          ? {
                              background:
                                "hsl(136 32% " +
                                (20 + 80 * (a.coverage - o.fill / 100)) +
                                "%)",
                            }
                          : {}
                      }
                      onClick={() => choose(a)}
                    >
                      {a ? Math.round(a.coverage * 100) + "%" : ""}
                    </button>
                  );
                })}
              </div>
              <small>More varied angles →</small>
            </div>
          ) : (
            <div className="ideas">
              {list.map((a) => (
                <button
                  key={a.seed}
                  className={a.seed === active?.seed ? "picked" : ""}
                  onClick={() => choose(a)}
                >
                  {art(a)}
                  <small>
                    {a.pattern} · {pct(a)}
                  </small>
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
