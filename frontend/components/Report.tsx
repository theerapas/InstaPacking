import { useState, useEffect, useMemo } from "react";
import { references, verify, certificate } from "../solver/certificate";
import { rad, type P, type F } from "../model";
import { download } from "../io";
import type { Batch, Idea } from "../solver/front";
function side(p: P, fs: F[]) {
  const w = fs[0].w;
  return p.w === p.h &&
    fs.every((f) => Math.abs(f.w - w) < 1e-8 && Math.abs(f.h - w) < 1e-8)
    ? p.w / w
    : 0;
}
export function Proof({ p }: { p: P }) {
  const s = side(p, p.fs),
    [message, tell] = useState("");
  function save() {
    const w = p.fs[0].w;
    for (const k of [1, 1.00000001]) {
      const text = certificate(p.seed, [
        ...p.fs.flatMap((f) => [
          (k * (f.x - p.w / 2)) / w,
          (k * (f.y - p.h / 2)) / w,
          rad(f.angle),
        ]),
        s * k,
      ]);
      try {
        const result = verify(text);
        download(new Blob([text]), "layout.pack");
        tell(
          "Verified side " +
            result.side +
            (k > 1 ? " · tiny rounding clearance added" : ""),
        );
        return;
      } catch {}
    }
    tell("Could not verify this layout exactly.");
  }
  return (
    <>
      <button
        onClick={() =>
          download(
            new Blob([
              JSON.stringify(
                { width: p.w, height: p.h, frames: p.fs },
                null,
                2,
              ),
            ]),
            "frames.json",
          )
        }
      >
        Save coordinates
      </button>
      {!!s && <button onClick={save}>Verify & save certificate</button>}
      <small>{message}</small>
    </>
  );
}
export function Report({
  p,
  a,
  b,
  pick,
}: {
  p: P;
  a: Idea;
  b: Batch;
  pick: (a: Idea) => void;
}) {
  const [tab, show] = useState("Ideas");
  const s = side(p, a.fs),
    r = s ? Number(references[a.fs.length]) : 0;
  const key = useMemo(
    () =>
      "guided.best." +
      JSON.stringify([
        p.w,
        p.h,
        p.g,
        p.m,
        p.fs.map((f) =>
          f.locked
            ? [f.x, f.y, f.w, f.h, f.angle]
            : f.fixed
              ? [f.w, f.h]
              : [f.weight, f.ratio, f.min, f.max],
        ),
      ]),
    [p],
  );
  const best = b.progress.at(-1)![1];
  const [record, update] = useState(0);
  useEffect(() => {
    try {
      const previous = Number(localStorage.getItem(key)) || 0;
      update(Math.max(previous, best));
      if (best > previous) localStorage.setItem(key, String(best));
    } catch {
      update(best);
    }
  }, [key, best]);
  const path = tab === "Search graph";
  const dots = path ? b.history : b.pool;
  const pos = (x: Idea, i: number) =>
    path
      ? [18 + (i % 8) * 43, 18 + Math.floor(i / 8) * 42]
      : [16 + x.coverage * 310, 220 - x.character * 205];
  return (
    <>
      <details>
        <summary>Compare packing</summary>
        {r > 0 ? (
          <p>
            Reference score <strong>{((100 * r) / s).toFixed(2)} / 100</strong>
            <br />
            Side {s.toFixed(6)} · reference {r.toFixed(6)}
            <br />
            Lower side is better. 100 matches the saved reference. Gaps count
            against the score. Verify before claiming a record.
          </p>
        ) : (
          <p>
            No matching offline reference. Compare filled space against the best
            found in this run.
          </p>
        )}
        <p>Best fill this run · {(100 * b.progress.at(-1)![1]).toFixed(2)}%</p>
        <p>Personal best for these settings · {(record * 100).toFixed(2)}%</p>
        <Proof key={a.seed} p={{ ...p, fs: a.fs, seed: a.seed }} />
      </details>
      <div className="reports">
        {["Ideas", "Progress", "Search graph", "Layout map", "Algorithms"].map(
          (t) => (
            <button
              key={t}
              onClick={() => show(t)}
              className={tab === t ? "on" : "raised"}
            >
              {t}
            </button>
          ),
        )}
      </div>
      {tab === "Progress" ? (
        <>
          <p>Best fill in green · wildness in gold</p>
          <svg viewBox="0 0 340 210">
            {[1, 2].map((i) => (
              <polyline
                key={i}
                fill="none"
                strokeWidth="2"
                stroke={i === 1 ? "#94dda9" : "#e5b579"}
                points={b.progress
                  .map((q) =>
                    [8 + (320 * q[0]) / b.tries, 200 - q[i] * 190].join(","),
                  )
                  .join(" ")}
              />
            ))}
          </svg>
          <small>0 to {b.tries} tries · vertical range 0–100%</small>
        </>
      ) : tab === "Algorithms" ? (
        <>
          {Object.entries(b.stats).map(([name, [tries, fits, best]]) => (
            <p key={name}>
              <strong>{name}</strong>
              <br />
              {tries} tries · {fits} fits · {(100 * best).toFixed(1)}% best fill
            </p>
          ))}
        </>
      ) : tab !== "Ideas" ? (
        <>
          <p>
            {path
              ? "Recent fits. Lines connect parents to variations. Gold dots are new starts."
              : "Higher is wilder. Further right is fuller."}{" "}
            Select a dot to preview.
          </p>
          <svg viewBox="0 0 340 248" style={{ background: "#222" }}>
            {path &&
              dots.map((x, i) => {
                const j = dots.findIndex((y) => y.seed === x.parent);
                if (j < 0) return null;
                const [u, v] = pos(x, i),
                  [l, m] = pos(dots[j], j);
                return (
                  <path
                    key={x.seed}
                    d={[
                      "M",
                      u,
                      v,
                      "Q",
                      (u + l) / 2,
                      (v + m) / 2 - 24,
                      l,
                      m,
                    ].join(" ")}
                    stroke="#92b4b0"
                    fill="none"
                  />
                );
              })}
            {dots.map((x, i) => {
              const [cx, cy] = pos(x, i);
              return (
                <circle
                  key={x.seed}
                  cx={cx}
                  cy={cy}
                  r={x.seed === a.seed ? 8 : 5}
                  fill={
                    x.seed === a.seed
                      ? "white"
                      : path && x.parent === undefined
                        ? "#e5b579"
                        : "#87d7a2"
                  }
                  style={{ cursor: "pointer" }}
                  onClick={() => pick(x)}
                >
                  <title>
                    #{x.trial} {x.method} · {(100 * x.coverage).toFixed(1)}%
                  </title>
                </circle>
              );
            })}
          </svg>
          <p>
            #{a.trial} · {a.method} · seed {a.seed}
          </p>
        </>
      ) : null}
    </>
  );
}
