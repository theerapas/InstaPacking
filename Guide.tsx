import { useState } from "react";
import type { P } from "./model";
import Explore from "./Gallery";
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
  return (
    <Explore
      p={p}
      apply={apply}
      photos={!!p.pics.length}
      close={() => apply(p)}
    />
  );
}
