import { useState, useRef } from "react";
import { type P, type F, box, corners, distance, rad } from "../model";
export function Board({
  p,
  select,
  ids,
  photos,
  change,
  tool,
  zoom,
  setZoom,
  contacts,
  snap,
  assign,
  disabled,
  offset,
  setOffset,
}: {
  p: P;
  select: (i: number, multi: boolean) => void;
  ids: number[];
  photos: boolean;
  change: (fs: F[]) => void;
  tool: string;
  zoom: number;
  setZoom: (v: number) => void;
  contacts: boolean;
  snap: boolean;
  assign: (pic: number, i: number) => void;
  disabled: boolean;
  offset: number[];
  setOffset: (o: number[]) => void;
}) {
  let [draft, setDraft] = useState<F[]>(),
    svg = useRef<SVGSVGElement>(null);
  let fs = draft || p.fs;
  function point(e: { clientX: number; clientY: number }) {
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.current!.getScreenCTM()!.inverse(),
    );
  }
  function start(e: React.PointerEvent, i: number, mode = tool) {
    e.stopPropagation();
    if (mode === "Pan" || e.button === 1 || i < 0) {
      let move = (a: PointerEvent) =>
        setOffset([
          offset[0] + a.clientX - e.clientX,
          offset[1] + a.clientY - e.clientY,
        ]);
      window.addEventListener("pointermove", move);
      window.addEventListener(
        "pointerup",
        () => window.removeEventListener("pointermove", move),
        { once: true },
      );
      return;
    }
    if (disabled) return;
    if (e.button !== 0) return;
    let multi = (e.shiftKey && mode !== "Resize") || e.ctrlKey;
    if (multi || !ids.includes(i)) select(i, multi);
    if (multi) return;
    let f = fs[i],
      s = point(e),
      next: F[] | undefined;
    const round = (v: number) => (snap ? Math.round(v / 5) * 5 : v);
    function move(a: PointerEvent) {
      let q = point(a),
        dx = q.x - s.x,
        dy = q.y - s.y,
        c = Math.cos(rad(f.angle)),
        sn = Math.sin(rad(f.angle));
      if (Math.hypot(dx, dy) < 1) {
        next = undefined;
        setDraft(undefined);
        return;
      }
      next = fs.map((b, j) => {
        if (j !== i && !(mode === "Move" && ids.includes(i) && ids.includes(j)))
          return b;
        if (mode === "Crop") {
          const photo = p.pics[b.pic];
          if (!photos || !photo) return b;
          const bounds = box(b, photo.r);
          const width = b.upright
            ? Math.abs(c) * b.w + Math.abs(sn) * b.h
            : b.w;
          const height = b.upright
            ? Math.abs(sn) * b.w + Math.abs(c) * b.h
            : b.h;
          function pan(value: number, delta: number, overflow: number) {
            return overflow > 1e-6
              ? Math.max(0, Math.min(1, value - delta / overflow))
              : value;
          }
          return {
            ...b,
            u: pan(
              b.u,
              b.upright ? dx : c * dx + sn * dy,
              bounds.width - width,
            ),
            v: pan(
              b.v,
              b.upright ? dy : c * dy - sn * dx,
              bounds.height - height,
            ),
          };
        }
        if (b.locked) return b;
        if (mode === "Rotate")
          return {
            ...b,
            angle: round(
              b.angle +
                ((Math.atan2(q.y - b.y, q.x - b.x) -
                  Math.atan2(s.y - b.y, s.x - b.x)) *
                  180) /
                  Math.PI,
            ),
          };
        if (mode === "Resize") {
          let w = Math.max(1, round(b.w + 2 * (dx * c + dy * sn))),
            h = Math.max(1, round(b.h + 2 * (dy * c - dx * sn)));
          return { ...b, w, h: a.shiftKey ? (w * b.h) / b.w : h, fixed: true };
        }
        return { ...b, x: round(b.x + dx), y: round(b.y + dy) };
      });
      setDraft(next);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener(
      "pointerup",
      () => {
        window.removeEventListener("pointermove", move);
        setDraft(undefined);
        if (next?.some((v, j) => v !== fs[j])) change(next);
      },
      { once: true },
    );
  }
  let unit = Math.max(p.w, p.h) / 180,
    cs = contacts ? fs.map(corners) : [];
  return (
    <div
      className="stage"
      onPointerDown={(e) => start(e, -1)}
      onWheel={(e) =>
        setZoom(Math.max(0.25, Math.min(10, zoom * (e.deltaY > 0 ? 0.9 : 1.1))))
      }
    >
      <div className="ruler" />
      <div className="ruler vertical" />
      <svg
        ref={svg}
        style={{
          transform: `translate(${offset[0]}px,${offset[1]}px) scale(${zoom})`,
        }}
        viewBox={`0 0 ${p.w} ${p.h}`}
        width="94%"
        height="94%"
      >
        <rect
          width={p.w}
          height={p.h}
          fill={photos ? p.bg : "#202020"}
          stroke="#999"
          vectorEffect="non-scaling-stroke"
        />
        {fs.map((f, i) => {
          let pic = photos && p.pics[f.pic],
            selected = ids.includes(i);
          return (
            <g
              key={i}
              data-frame={i + 1}
              transform={`translate(${f.x} ${f.y}) rotate(${f.angle})`}
              onPointerDown={(e) => start(e, i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!disabled && e.dataTransfer.types.includes("text/plain"))
                  assign(Number(e.dataTransfer.getData("text/plain")), i);
              }}
              style={{
                cursor: tool === "Pan" ? "grab" : f.locked ? "default" : "move",
              }}
            >
              <clipPath id={"c" + i}>
                <rect x={-f.w / 2} y={-f.h / 2} width={f.w} height={f.h} />
              </clipPath>
              <rect
                x={-f.w / 2}
                y={-f.h / 2}
                width={f.w}
                height={f.h}
                fill={pic ? "transparent" : selected ? "#334d38" : "#252525"}
                stroke={pic ? "none" : "#ccc"}
                vectorEffect="non-scaling-stroke"
              />
              {pic ? (
                <g clipPath={"url(#c" + i + ")"}>
                  <image
                    href={pic.thumb}
                    {...box(f, pic.r)}
                    preserveAspectRatio="none"
                    transform={
                      f.upright ? "rotate(" + -f.angle + ")" : undefined
                    }
                  />
                </g>
              ) : (
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={Math.min(unit * 4, f.w * 0.32, f.h * 0.45)}
                  fill="#eee"
                >
                  {String(i + 1).padStart(2, "0")}
                </text>
              )}
            </g>
          );
        })}
        {contacts &&
          fs.map((f, i) =>
            cs
              .slice(0, i)
              .map((b, j) =>
                distance(cs[i], b) <= p.g + 1 ? (
                  <line
                    key={i + "-" + j}
                    x1={f.x}
                    y1={f.y}
                    x2={fs[j].x}
                    y2={fs[j].y}
                    stroke="#edb461"
                    strokeWidth={unit * 0.45}
                    pointerEvents="none"
                  />
                ) : null,
              ),
          )}
        {ids.map((i) => {
          let f = fs[i];
          if (!f) return null;
          return (
            <g
              key={i}
              transform={`translate(${f.x} ${f.y}) rotate(${f.angle})`}
              fill="#98e3a1"
            >
              <rect
                x={-f.w / 2}
                y={-f.h / 2}
                width={f.w}
                height={f.h}
                pointerEvents="none"
                fill="none"
                stroke="#98e3a1"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
              {!f.locked && tool !== "Crop" && (
                <>
                  <rect
                    x={f.w / 2 - unit}
                    y={f.h / 2 - unit}
                    width={unit * 2}
                    height={unit * 2}
                    cursor="nwse-resize"
                    onPointerDown={(e) => start(e, i, "Resize")}
                  />
                  <circle
                    cx="0"
                    cy={-f.h / 2 - 3 * unit}
                    r={unit * 1.25}
                    cursor="crosshair"
                    onPointerDown={(e) => start(e, i, "Rotate")}
                  />
                </>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
