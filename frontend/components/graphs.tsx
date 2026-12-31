import { useState } from "react";
import { type NodeData, type P } from "../model";
export function Graph({
  nodes,
  best,
  preview,
  inspect,
  p,
  tab,
}: {
  nodes: NodeData[];
  best: number;
  preview: number;
  inspect: (i: number) => void;
  p: P;
  tab: string;
}) {
  let [zoom, set] = useState(1),
    [focused, focus] = useState(false);
  const active = preview >= 0 ? preview : best,
    node = nodes[active];
  if (tab === "Statistics") {
    let fs = node?.fs || p.fs,
      areas = fs.map((f) => f.w * f.h);
    return (
      <section>
        <h3>Layout statistics</h3>
        {fs.length} frames　·　
        {((100 * areas.reduce((a, b) => a + b)) / (p.w * p.h)).toFixed(2)}%
        coverage　·　Smallest {Math.round(Math.min(...areas))} px²　·　Largest{" "}
        {Math.round(Math.max(...areas))} px²　·　
        {nodes.filter((n) => n.accepted).length} accepted of {nodes.length}
      </section>
    );
  }
  if (!nodes.length)
    return (
      <section>
        Choose Optimize to record a search. Select any recorded candidate to
        inspect its layout.
      </section>
    );
  if (tab === "Console")
    return (
      <section className="log">
        Seed {p.seed} · {p.method} · {nodes.length - 1} iterations ·{" "}
        {nodes.filter((n) => n.issue).length} conflicts
        {nodes.map(
          (n, i) =>
            n.issue && (
              <button key={i} onClick={() => inspect(i)}>
                #{i}　{n.issue}
              </button>
            ),
        )}
      </section>
    );
  if (tab === "History")
    return (
      <div className="log">
        {nodes.map((n, i) => (
          <button
            key={i}
            className={active === i ? "on" : ""}
            onClick={() => inspect(i)}
          >
            #{i}　{n.op}　{n.issue || (n.accepted ? "Accepted" : "Rejected")}　
            {n.score.toFixed(5)}
          </button>
        ))}
      </div>
    );
  let path = new Set<number>();
  for (let i = active; i >= 0; i = nodes[i].parent) path.add(i);
  if (tab === "Search Graph") {
    let depth: number[] = [],
      lanes: number[] = [],
      row = 0;
    const visible = (i: number) =>
      !focused || path.has(i) || i === 0 || nodes[i].accepted;
    nodes.forEach((n, i) => {
      depth[i] = n.parent < 0 ? 0 : depth[n.parent] + 1;
      lanes[i] = visible(i) ? row++ : 0;
    });
    let x = (i: number) => (i < 0 ? 14 : 22 + depth[i] * 118),
      y = (i: number) => (i < 0 ? 25 : 25 + lanes[i] * 26);
    return (
      <div className="tree">
        <aside>
          <button onClick={() => focus(!focused)}>
            {focused ? "Show all" : "Accepted only"}
          </button>
          <button onClick={() => set(Math.min(2, zoom + 0.25))}>+</button>
          <button onClick={() => set(Math.max(0.25, zoom - 0.25))}>−</button>
          <button
            onClick={() =>
              document
                .getElementById("node" + best)
                ?.scrollIntoView({ block: "nearest", inline: "nearest" })
            }
          >
            Find best
          </button>
        </aside>
        <svg
          width={(130 + 118 * Math.max(...depth)) * zoom}
          height={(55 + 26 * row) * zoom}
        >
          <g transform={"scale(" + zoom + ")"}>
            {nodes.map(
              ({ parent: j }, i) =>
                visible(i) &&
                j >= 0 && (
                  <path
                    key={i}
                    d={`M${x(j)} ${y(j)} C${x(j) + 30} ${y(j)} ${x(i) - 30} ${y(i)} ${x(i)} ${y(i)}`}
                    stroke={path.has(i) ? "#a2ecac" : "#656565"}
                    fill="none"
                  />
                ),
            )}
            {nodes.map(
              (n, i) =>
                visible(i) && (
                  <g
                    key={i}
                    id={"node" + i}
                    onClick={() => inspect(i)}
                    style={{ cursor: "pointer" }}
                  >
                    <rect
                      x={x(i) - 9}
                      y={y(i) - 16}
                      width={56}
                      height={25}
                      fill="transparent"
                    />
                    <title>
                      {n.op} {n.issue || n.score.toFixed(4)}
                    </title>
                    <circle
                      cx={x(i)}
                      cy={y(i)}
                      r={active === i ? 8 : 5}
                      fill={
                        best === i
                          ? "#ffcb76"
                          : n.issue
                            ? "#de8686"
                            : n.accepted
                              ? "#8cda97"
                              : "#999"
                      }
                    />
                    <text x={x(i) + 9} y={y(i) - 4} fill="#eee">
                      #{i}
                    </text>
                  </g>
                ),
            )}
          </g>
        </svg>
      </div>
    );
  }
  let peak = 0,
    points = nodes
      .map((n, i) => {
        peak = Math.max(peak, n.issue || !n.accepted ? 0 : n.score);
        return (
          (i * 1000) / Math.max(1, nodes.length - 1) + "," + (95 - peak * 90)
        );
      })
      .join(" ");
  return (
    <section className="chart">
      <div>
        Best score　{peak.toFixed(5)} <span>Iteration {nodes.length - 1}</span>
      </div>
      <svg
        viewBox="0 0 1000 100"
        preserveAspectRatio="none"
        onClick={(e) =>
          inspect(
            Math.round(
              ((e.clientX - e.currentTarget.getBoundingClientRect().left) /
                e.currentTarget.clientWidth) *
                (nodes.length - 1),
            ),
          )
        }
      >
        <polyline
          points={nodes
            .map(
              (n, i) =>
                (i * 1000) / Math.max(1, nodes.length - 1) +
                "," +
                (n.issue ? 95 : 95 - n.score * 90),
            )
            .join(" ")}
          stroke="#727d74"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
        <polyline
          points={points}
          fill="none"
          stroke="#93df9e"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
        {active >= 0 && (
          <line
            x1={(1000 * active) / Math.max(1, nodes.length - 1)}
            x2={(1000 * active) / Math.max(1, nodes.length - 1)}
            y2="100"
            stroke="#ddd"
          />
        )}
      </svg>
    </section>
  );
}
