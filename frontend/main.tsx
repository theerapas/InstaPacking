import { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  MousePointer2,
  Hand,
  RotateCw,
  Scaling,
  Crop,
  ImagePlus,
  Lock,
  Unlock,
  Play,
  Pause,
  Square,
  Undo2,
  Redo2,
  Download,
  Layers,
  Grid2x2,
  Image as Pic,
  Copy,
  Plus,
  Trash2,
  Minus,
  Maximize,
  Zap,
  Network,
  Magnet,
  Search,
  ChevronDown,
  Settings2,
} from "lucide-react";
import {
  project,
  issue,
  shape,
  snapshot,
  type F,
  type P,
  type NodeData,
} from "./model";
import {
  photo,
  releaseDecoder,
  render,
  parse,
  portable,
  download,
  autosave,
  restore,
} from "./io";
import { Board } from "./components/board";
import { Graph } from "./components/graphs";
import "./style.css";
import Explore from "./components/Gallery";
import Lab from "./components/Lab";
function Num({
  label,
  value,
  on,
  min = 0,
  max = 8192,
}: {
  label: string;
  value: number;
  on: (n: number) => void;
  min?: number;
  max?: number;
}) {
  let [v, set] = useState<string>();
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        value={v ?? +value.toFixed(2)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={() => {
          if (v !== undefined && v !== "" && Number.isFinite(+v))
            on(Math.max(min, Math.min(max, +v)));
          set(undefined);
        }}
      />
    </label>
  );
}
import { Proof } from "./components/Report";
import { Setup, Generate } from "./components/Guide";
function App() {
  const [p, set] = useState(() => project()),
    [ready, init] = useState(false),
    [ids, sel] = useState([0]),
    [photos, view] = useState(false),
    [tool, pick] = useState("Move"),
    [zoom, setZoom] = useState(1),
    [offset, setOffset] = useState([0, 0]),
    [contacts, contact] = useState(false),
    [snap, snapping] = useState(false),
    [filter, search] = useState(""),
    [tab, show] = useState("Convergence"),
    [height, resize] = useState(36),
    [left, L] = useState(240),
    [right, R] = useState(286),
    [busy, work] = useState(false),
    [running, run] = useState(false),
    [paused, pause] = useState(false),
    [status, msg] = useState("Ready"),
    [nodes, trace] = useState<NodeData[]>([]),
    [best, mark] = useState(-1),
    [preview, inspect] = useState(-1),
    [quality, qualitySet] = useState(96),
    [scale, rescale] = useState(1),
    [format, fmt] = useState("png"),
    [menu, open] = useState(""),
    [saved, save] = useState(""),
    [dialog, modal] = useState(""),
    [count, countSet] = useState(74),
    [width, widthSet] = useState(1080),
    [high, highSet] = useState(1920);
  const [playing, play] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (!nodes.length || preview >= nodes.length - 1) {
      play(false);
      return;
    }
    let t = setTimeout(() => inspect(preview + 1), 140);
    return () => clearTimeout(t);
  }, [playing, preview, nodes.length]);
  const [runs, record] = useState<string[]>([]);
  const undo = useRef<P[]>([]),
    redo = useRef<P[]>([]),
    worker = useRef<Worker | null>(null),
    file = useRef<HTMLInputElement>(null),
    images = useRef<HTMLInputElement>(null);
  const [step, go] = useState(0);
  const [exploring, explore] = useState(false);
  const [lab, setLab] = useState(false);
  const [home, welcome] = useState(true),
    [recent, remember] = useState(false),
    [automatic, auto] = useState(true),
    [seconds, timeout] = useState(5),
    [stall, stagnation] = useState(100),
    [pending, start] = useState(false),
    [rotation, rotateNew] = useState("Off"),
    [title, nameProject] = useState("Untitled");
  useEffect(() => {
    if (pending && !busy) {
      start(false);
      optimize();
    }
  }, [pending, busy]);
  const frozen = busy || running || !ready;
  const readOnly = frozen || preview >= 0;
  // Clearing a stale trace during an edit must not rescale the canvas.
  const idle = height <= 36;
  function switchView(on: boolean) {
    view(on);
    if (!on && tool === "Crop") pick("Move");
  }
  useEffect(() => {
    restore()
      .then((a) => {
        if (a) {
          remember(true);
          const { photoView, ...rest } = a;
          set(rest);
          view(photoView ?? a.pics.length > 0);
          msg("Recovered local project");
        }
      })
      .catch(() => save("Storage unavailable"))
      .finally(() => init(true));
  }, []);
  useEffect(() => {
    if (!ready || home || step === 1) return;
    save("Saving…");
    let t = setTimeout(
      () =>
        autosave(p, photos)
          .then(() => save("Saved locally"))
          .catch(() => save("Autosave failed · use Save project")),
      450,
    );
    return () => clearTimeout(t);
  }, [p, ready, photos, home, step]);
  function clear() {
    play(false);
    trace([]);
    inspect(-1);
    mark(-1);
  }
  function commit(q: P, keep = false) {
    undo.current = [...undo.current.slice(-39), p];
    redo.current = [];
    set(q);
    if (!keep) clear();
    msg("Ready");
  }
  function update(a: Partial<P>) {
    if (running && preview < 0) {
      stop();
      commit({ ...p, fs: best >= 0 ? nodes[best].fs : p.fs, ...a });
      msg("Search interrupted · Optimize after editing");
      return;
    }
    if (!readOnly) commit({ ...p, ...a });
  }
  function patch(a: Partial<F>, list = ids) {
    update({
      fs: p.fs.map((f, i) =>
        list.includes(i) &&
        !(f.locked && ["x", "y", "w", "h", "angle"].some((k) => k in a))
          ? step
            ? { ...f, ...a }
            : shape(p, { ...f, ...a })
          : f,
      ),
    });
  }
  function fit() {
    setZoom(1);
    setOffset([0, 0]);
  }
  function reset(q: P) {
    welcome(false);
    commit(q);
    resize(36);
    sel([0]);
    search("");
    fit();
    pick("Move");
    view(false);
    modal("");
  }
  function back(reverse = false) {
    if (readOnly) return;
    let a = reverse ? redo : undo,
      b = reverse ? undo : redo,
      q = a.current.pop();
    if (q) {
      b.current.push(p);
      set(q);
      sel([0]);
      clear();
      msg("Ready");
    }
  }
  function select(i: number, multi = false) {
    sel(
      multi
        ? ids.includes(i)
          ? ids.length > 1
            ? ids.filter((x) => x !== i)
            : ids
          : [i, ...ids]
        : [i],
    );
    document.getElementById("layer" + i)?.scrollIntoView({ block: "nearest" });
  }
  function add(n = 1) {
    if (readOnly || p.fs.length >= 300) return;
    const total = Math.min(300, p.fs.length + n);
    const additions = project(total, p.w, p.h).fs.slice(p.fs.length);
    const fs = [...p.fs, ...additions];
    update({ fs });
    sel([fs.length - 1]);
    search("");
    if (issue(p, fs)) msg("Frame added · Optimize to fit");
  }
  function remove() {
    if (readOnly) return;
    let fs = p.fs.filter((_, i) => !ids.includes(i));
    if (fs.length) {
      update({ fs });
      sel([0]);
    }
  }
  function assign(pic: number, i: number) {
    if (!p.pics[pic]) return;
    let other = p.fs[i].pic;
    update({
      fs: p.fs.map((f, j) =>
        j === i || f.pic === pic
          ? (step ? (_: P, x: F) => x : shape)(p, {
              ...f,
              pic: j === i ? pic : other,
              u: 0.5,
              v: 0.5,
              zoom: 1,
            })
          : f,
      ),
    });
  }
  async function task(fn: () => Promise<void>) {
    if (frozen) return;
    work(true);
    try {
      await fn();
    } catch (e) {
      msg(String(e));
    } finally {
      work(false);
    }
  }
  const [failures, describe] = useState<string[]>([]);
  const skippedInfo = failures.length > 0 && (
    <details className="failures">
      <summary>Why {failures.length} skipped?</summary>
      {failures.map((x, j) => (
        <div key={j}>{x}</div>
      ))}
    </details>
  );
  function importPhotos(files: File[]) {
    if (!files.length || readOnly) return;
    task(async () => {
      if (home && files.length > 300) {
        msg("Choose up to 300 photos");
        return;
      }
      let pics = home ? [] : p.pics.slice(),
        skipped = 0;
      const reasons: string[] = [];
      describe([]);
      try {
        for (const [i, file] of files.entries()) {
          msg("Reading photo " + (i + 1) + " / " + files.length);
          try {
            pics.push(await photo(file));
          } catch (e) {
            reasons.push(
              file.name +
                " — " +
                (e instanceof Error ? e.message : "Could not read photo"),
            );
            skipped++;
          }
        }
      } finally {
        releaseDecoder();
        describe(reasons);
      }
      if (pics.length === (home ? 0 : p.pics.length)) {
        msg("No readable photos · " + skipped + " skipped");
        return;
      }
      const base = home
        ? { ...project(pics.length, width, high), name: title }
        : p;
      let q = { ...base, pics },
        unused = pics
          .map((_, i) => i)
          .filter((i) => !base.fs.some((f) => f.pic === i));
      q.fs = base.fs.map((f) => {
        if (f.pic >= 0 || !unused.length) return f;
        let j = unused.reduce((a, b) =>
          Math.abs(Math.log(pics[b].r / (f.w / f.h))) <
          Math.abs(Math.log(pics[a].r / (f.w / f.h)))
            ? b
            : a,
        );
        unused.splice(unused.indexOf(j), 1);
        return step ? { ...f, pic: j } : shape(q, { ...f, pic: j });
      });
      if (home) {
        reset(q);
        start(automatic);
      } else commit(q);
      view(true);
      msg(
        files.length -
          skipped +
          " imported · " +
          skipped +
          " skipped · " +
          unused.length +
          " unassigned",
      );
    });
  }
  function saveFile() {
    if (readOnly) return;
    task(async () => {
      msg("Saving project…");
      download(await portable(p), p.name + ".instapacking");
      msg("Project downloaded");
    });
  }
  function exportFile() {
    if (exportBlock) return;
    task(async () => {
      msg("Rendering…");
      const factor = step ? scale : 1;
      await render(p, photos, format, factor, step ? quality / 100 : 0.96);
      msg(
        "Exported " +
          Math.round(p.w * factor) +
          " × " +
          Math.round(p.h * factor),
      );
    });
  }
  function stop() {
    worker.current?.terminate();
    worker.current = null;
    run(false);
    pause(false);
  }
  function optimize() {
    if (frozen) return;
    let initial = preview >= 0 ? nodes[preview].fs : p.fs;
    clear();
    run(true);
    resize(Math.max(height, 170));
    msg("Searching…");
    let w = new Worker(new URL("./workers/worker.ts", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    const started = performance.now();
    let data: NodeData[] = [];
    w.onerror = (e) => {
      msg("Worker failed: " + e.message);
      stop();
    };
    w.onmessage = ({ data: d }) => {
      if (w !== worker.current) return;
      if (d.error) {
        msg(d.error);
        stop();
        return;
      }
      data.push(snapshot(initial, d.node, d.poses));
      if (d.i % 4 === 0 || d.done) {
        trace(data.slice());
        mark(d.best);
      }
      if (d.done) {
        record((old) =>
          [
            p.method +
              " · " +
              p.fs.length +
              " frames · " +
              p.w +
              " × " +
              p.h +
              " · seed " +
              p.seed +
              " · " +
              d.i +
              " iterations · " +
              Math.round(performance.now() - started) +
              " ms · " +
              (d.best < 0
                ? "No fit"
                : "score " +
                  data[d.best].score.toFixed(5) +
                  " · " +
                  (data[d.best].coverage * 100).toFixed(2) +
                  "% coverage"),
            ...old,
          ].slice(0, 30),
        );
        stop();
        inspect(-1);
        if (d.best >= 0) {
          commit({ ...p, fs: data[d.best].fs }, true);
          msg("Best layout applied · #" + d.best + " · " + d.done);
        } else
          msg(
            p.method === "Diamond"
              ? "Diamond requires free equal squares · try Hybrid"
              : "No valid fit found · check rotation, locks, sizes and margins",
          );
      }
    };
    w.postMessage({ ...p, fs: initial, pics: [], seconds, stall });
  }
  function togglePause() {
    worker.current?.postMessage(!paused);
    pause(!paused);
    msg(paused ? "Searching…" : "Paused");
  }
  let node = nodes[preview >= 0 ? preview : running ? best : -1],
    fs = node?.fs || p.fs,
    i = ids[0],
    f = fs[i] || fs[0],
    bad = issue(p, fs);
  const empty = photos ? fs.filter((a) => !p.pics[a.pic]).length : 0;
  const hint =
    preview >= 0
      ? "Preview #" + preview + " · Restore or exit"
      : bad ||
        (empty
          ? empty +
            " empty frame" +
            (empty === 1 ? "" : "s") +
            " · Import or assign photos"
          : "");
  const exportBlock = frozen || !!hint;
  function unavailable(group: string, key: string) {
    if (key === "Export") return exportBlock;
    if (key === "Add frame" && fs.length >= 300) return true;
    if (key === "Delete selected" && ids.length === fs.length) return true;
    if (
      (key === "Undo" && !undo.current.length) ||
      (key === "Redo" && !redo.current.length)
    )
      return true;
    if (group === "Window" || group === "View" || group === "Help")
      return false;
    if (key === "Optimize" || key === "Search Graph") return frozen;
    return readOnly;
  }
  function apply() {
    play(false);
    if (node && !node.issue) {
      commit({ ...p, fs }, true);
      inspect(-1);
    }
  }
  const menus: Record<string, Record<string, () => void>> = {
    File: {
      "New project": () => modal("New project"),
      "Packing Lab": () => setLab(true),
      "Open project": () => file.current?.click(),
      "Save project": saveFile,
      "Import photos": () => images.current?.click(),
      Export: exportFile,
    },
    Edit: {
      Undo: () => back(),
      Redo: () => back(true),
      "Select all": () => sel(p.fs.map((_, i) => i)),
      "Delete selected": remove,
    },
    View: {
      "Fit canvas": fit,
      "Toggle photos": () => switchView(!photos),
      "Contact graph": () => contact(!contacts),
      "Snap to 5 px": () => snapping(!snap),
    },
    Layout: {
      "Canvas size": () => {
        widthSet(p.w);
        highSet(p.h);
        modal("Canvas size");
      },
      "Add frame": () => add(),
      "Lock selected": () => patch({ locked: true }),
      "Unlock selected": () => patch({ locked: false }),
    },
    Solver: {
      Optimize: optimize,
      "Search Graph": () => {
        show("Search Graph");
        resize(340);
      },
      "Solver settings": () => modal("Solver settings"),
    },
    Window: {
      "Toggle layers": () => L(left ? 0 : 240),
      "Toggle properties": () => R(right ? 0 : 286),
      "Toggle analysis": () => resize(height ? 0 : 190),
      "Reset panels": () => {
        L(240);
        R(286);
        resize(184);
      },
    },
    Help: { "Quick guide": () => modal("Quick guide") },
  };
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (step) return;
      if (exploring) {
        if (e.key === "Escape") explore(false);
        return;
      }
      if (e.key === "Escape") {
        play(false);
        open("");
        modal("");
        inspect(-1);
      }
      if (
        home ||
        lab ||
        frozen ||
        dialog ||
        /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (e.ctrlKey || e.metaKey) {
        let action: Record<string, () => void> = {
          s: saveFile,
          z: () => back(e.shiftKey),
          y: () => back(true),
          a: menus.Edit["Select all"],
          "0": fit,
        };
        const k = e.key.toLowerCase();
        if (action[k]) {
          e.preventDefault();
          action[k]();
        }
      } else if (e.key === "Delete") remove();
      else if (e.key === "v") pick("Move");
      else if (e.key === "h") pick("Pan");
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function split(e: React.PointerEvent, type: string) {
    let move = (a: PointerEvent) =>
      type === "bottom"
        ? resize(
            Math.max(
              35,
              Math.min(innerHeight - 260, height + e.clientY - a.clientY),
            ),
          )
        : type === "left"
          ? L(Math.max(170, Math.min(430, left + a.clientX - e.clientX)))
          : R(Math.max(240, Math.min(450, right + e.clientX - a.clientX)));
    window.addEventListener("pointermove", move);
    window.addEventListener(
      "pointerup",
      () => window.removeEventListener("pointermove", move),
      { once: true },
    );
  }
  function opts(
    label: string,
    v: string,
    list: string[],
    on: (a: string) => void,
  ) {
    return (
      <label>
        {label}
        <select value={v} onChange={(e) => on(e.target.value)}>
          {list.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
    );
  }
  function check(label: string, v: boolean, on: (b: boolean) => void) {
    return (
      <label className="check">
        <input type="checkbox" checked={v} onChange={() => on(!v)} />
        {label}
      </label>
    );
  }
  const toolset = {
    Move: MousePointer2,
    Pan: Hand,
    Resize: Scaling,
    Rotate: RotateCw,
    Crop,
  };
  const budget = (
    <>
      <Num
        label="Time limit (seconds)"
        min={1}
        max={600}
        value={seconds}
        on={timeout}
      />
      <Num
        label="Stall steps (0 disables)"
        max={1000}
        value={stall}
        on={(n) => stagnation(Math.round(n))}
      />
      <small>
        Recommended 5 seconds or 100 steps without improvement. The iteration
        cap also applies.
      </small>
    </>
  );
  const settings = (
    <>
      {opts(
        "Strategy",
        p.method,
        ["Hybrid", "Annealing", "Restarts", "Rows", "Diamond"],
        (method) => update({ method }),
      )}
      {p.method === "Diamond" ? (
        <p>
          45° interlocking rows. Requires equal, unlocked auto squares with
          default width limits.
        </p>
      ) : (
        opts(
          "Auto rotation",
          p.rotation,
          ["Off", "Limited", "45°", "90°", "Free"],
          (rotation) => update({ rotation }),
        )
      )}
      {p.rotation === "Limited" && (
        <Num
          label="Limit ±°"
          max={180}
          value={p.limit}
          on={(limit) => update({ limit })}
        />
      )}
      <Num
        label="Iterations"
        value={p.steps}
        min={3}
        max={1000}
        on={(n) => update({ steps: Math.round(n) })}
      />
      <Num
        label="Random seed"
        value={p.seed}
        max={2147483647}
        on={(seed) => update({ seed })}
      />
      <Num
        label="Growth allowance %"
        value={p.tolerance}
        max={100}
        on={(tolerance) => update({ tolerance })}
      />
      {budget}
      {check("Allow temporary conflicts", p.relax, (relax) =>
        update({ relax }),
      )}
    </>
  );
  function navigate(n: number) {
    go(n);
    if (n === 5) rescale(1);
    if (n === 4) sel([0]);
    fit();
    pick("Move");
    if (n) view(n >= 4 || (n === 3 && !!p.pics.length));
  }
  function shuffle() {
    const pics = p.fs.map((f) => f.pic);
    for (let j = pics.length - 1; j > 0; j--) {
      const k = Math.floor(Math.random() * (j + 1));
      [pics[j], pics[k]] = [pics[k], pics[j]];
    }
    update({
      fs: p.fs.map((f, j) => ({ ...f, pic: pics[j], zoom: 1, u: 0.5, v: 0.5 })),
    });
  }
  if (exploring)
    return (
      <Explore
        p={p}
        photos={photos}
        close={() => explore(false)}
        apply={(q) => {
          commit(q);
          fit();
          explore(false);
          msg("Layout applied · Undo to go back");
        }}
      />
    );
  if (lab) return <Lab close={() => setLab(false)} />;
  return (
    <main
      onPointerDownCapture={(e) => {
        if (
          running &&
          preview < 0 &&
          (e.target as HTMLElement).closest(".body") &&
          !(e.target as HTMLElement).closest(".primary")
        ) {
          stop();
          if (best >= 0) commit({ ...p, fs: nodes[best].fs });
          msg("Search interrupted · Optimize after editing");
        }
      }}
      onClick={() => open("")}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!step || step === 4) importPhotos(Array.from(e.dataTransfer.files));
      }}
    >
      <input
        hidden
        ref={file}
        type="file"
        accept=".instapacking,.json"
        onChange={(e) => {
          let a = e.target.files?.[0];
          if (a) task(async () => reset(await parse(a)));
          e.target.value = "";
        }}
      />
      <input
        hidden
        multiple
        ref={images}
        type="file"
        accept="image/*,.heic,.heif"
        onChange={(e) => {
          importPhotos(Array.from(e.target.files || []));
          e.target.value = "";
        }}
      />
      {step ? (
        <>
          <header className="steps">
            <strong>InstaPacking</strong>
            {["Project", "Constraints", "Generate", "Photos", "Export"].map(
              (s, j) => (
                <button
                  key={s}
                  disabled={busy || j + 1 > step}
                  className={step === j + 1 ? "on" : ""}
                  onClick={() => navigate(j + 1)}
                >
                  {j + 1} · {s}
                </button>
              ),
            )}
            <b />
            <button disabled={busy} onClick={() => navigate(0)}>
              Advanced editor
            </button>
          </header>
          {step === 1 ? (
            <Setup
              p={p}
              next={(n, w, h) => {
                if (n !== p.fs.length || w !== p.w || h !== p.h) {
                  const fresh = project(n, w, h);
                  reset({
                    ...p,
                    w,
                    h,
                    fs: fresh.fs.map((f, j) => ({
                      ...f,
                      pic: p.fs[j]?.pic ?? -1,
                      upright: true,
                    })),
                    rotation: "Free",
                    shape: "Square",
                  });
                }
                navigate(2);
              }}
            />
          ) : step === 3 ? (
            <Generate
              p={p}
              apply={(q) => {
                commit(q);
                navigate(4);
              }}
            />
          ) : (
            <div className="body guided">
              <section className="center">
                <Board
                  ids={step === 5 ? [] : ids}
                  {...{ select, zoom, setZoom, offset, setOffset, assign }}
                  contacts={false}
                  snap={false}
                  photos={step > 2}
                  tool={step === 4 ? "Crop" : "Move"}
                  p={p}
                  disabled={busy || step === 5}
                  change={(fs) => update({ fs })}
                />
                {step === 4 && (
                  <div className="film">
                    {p.pics.map((a, j) => (
                      <img
                        draggable
                        onDragStart={(e) =>
                          e.dataTransfer.setData("text/plain", String(j))
                        }
                        key={j}
                        src={a.thumb}
                        title={a.name}
                        onClick={() => assign(j, i)}
                      />
                    ))}
                  </div>
                )}
              </section>
              <aside>
                <fieldset disabled={busy}>
                  {step === 2 ? (
                    <>
                      <h2>Any special requests?</h2>
                      <p>
                        Optional. Select a frame, or Shift-click several. Drag
                        to move, then pin to keep them there.
                      </p>
                      <button className="green" onClick={() => navigate(3)}>
                        Generate layouts →
                      </button>
                      <h3>
                        {ids.length > 1
                          ? ids.length + " frames selected"
                          : "Frame " + (i + 1)}
                      </h3>
                      {check("Pin in place", f.locked, (locked) =>
                        patch({ locked }),
                      )}
                      {!f.locked && (
                        <>
                          {check("Exact size", f.fixed, (fixed) =>
                            patch({
                              fixed,
                              ratio: fixed ? f.ratio : f.w / f.h,
                            }),
                          )}
                          {f.fixed ? (
                            <>
                              <Num
                                label="Width (px)"
                                min={1}
                                value={f.w}
                                on={(w) => patch({ w })}
                              />
                              <Num
                                label="Height (px)"
                                min={1}
                                value={f.h}
                                on={(h) => patch({ h })}
                              />
                            </>
                          ) : (
                            <>
                              {check("Make bigger", f.weight > 1, (on) =>
                                patch({ weight: on ? 2 : 1 }),
                              )}
                              <label>
                                Shape
                                <select
                                  value={f.ratio}
                                  onChange={(e) => {
                                    const ratio = +e.target.value;
                                    update({
                                      fs: p.fs.map((x, j) =>
                                        ids.includes(j) && !x.locked && !x.fixed
                                          ? { ...x, ratio, h: x.w / ratio }
                                          : x,
                                      ),
                                    });
                                  }}
                                >
                                  {![1, 1.5, 0.75].includes(f.ratio) && (
                                    <option value={f.ratio}>Custom</option>
                                  )}
                                  <option value="1">Square</option>
                                  <option value="1.5">Wide</option>
                                  <option value="0.75">Tall</option>
                                </select>
                              </label>
                            </>
                          )}
                        </>
                      )}
                      <h3>All frames</h3>
                      <Num
                        label="Gap (px)"
                        value={p.g}
                        on={(g) => update({ g })}
                      />
                      <Num
                        label="Margin (px)"
                        value={p.m}
                        on={(m) => update({ m })}
                      />
                      <small>
                        Use zero for both to give pictures the most room.
                      </small>
                    </>
                  ) : step === 4 ? (
                    <>
                      <h2>Add photos</h2>
                      <small>
                        Select all photos together, including HEIC. Conversion
                        runs locally.
                      </small>
                      <p>
                        {p.fs.length - empty} of {p.fs.length} filled
                      </p>
                      <button
                        className="green"
                        onClick={() => images.current?.click()}
                      >
                        Import photos
                      </button>
                      <p>
                        Drop pictures here. Click a frame and choose a thumbnail
                        to swap. Drag inside a frame to crop.
                      </p>
                      <Num
                        label="Zoom"
                        min={1}
                        max={10}
                        value={f.zoom}
                        on={(zoom) => patch({ zoom })}
                      />
                      <button onClick={shuffle}>Shuffle photos</button>
                      <button
                        onClick={() => patch({ zoom: 1, u: 0.5, v: 0.5 })}
                      >
                        Reset crop
                      </button>
                      <button
                        disabled={!!hint}
                        className="green"
                        onClick={() => navigate(5)}
                      >
                        Review export →
                      </button>
                    </>
                  ) : (
                    <>
                      <h2>Export</h2>
                      <small>
                        Review your image on the left. Downloads stay on this
                        device.
                      </small>
                      {opts("Format", format, ["png", "jpeg"], fmt)}
                      {format === "jpeg" && (
                        <Num
                          label="Quality %"
                          min={10}
                          max={100}
                          value={quality}
                          on={qualitySet}
                        />
                      )}
                      <label>
                        Resolution
                        <select
                          value={scale}
                          onChange={(e) => rescale(+e.target.value)}
                        >
                          {[0.5, 1, 2].map((x) => (
                            <option
                              key={x}
                              value={x}
                              disabled={Math.max(p.w, p.h) * x > 8192}
                            >
                              {Math.round(p.w * x)} × {Math.round(p.h * x)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Background
                        <input
                          type="color"
                          value={p.bg}
                          onChange={(e) => update({ bg: e.target.value })}
                        />
                      </label>
                      <button
                        className="green"
                        onClick={exportFile}
                        disabled={exportBlock}
                      >
                        Download image
                      </button>
                      <button onClick={saveFile}>Save project</button>
                      <Proof p={p} />
                    </>
                  )}
                </fieldset>
                <p>{step === 2 ? "" : hint}</p>
                <small role="status">{status}</small>
                {step === 4 && skippedInfo}
              </aside>
            </div>
          )}
        </>
      ) : home ? (
        <div className="welcome">
          <section>
            <strong>
              <Copy className="logo" /> InstaPacking
            </strong>
            <h1>Start a project</h1>
            <p>Arrange photos now or design a layout with empty frames.</p>
            <div className="choices">
              <button
                className="green"
                disabled={frozen}
                onClick={() => {
                  reset({ ...project(), rotation: "Free" });
                  go(1);
                }}
              >
                New layout
              </button>
              <button disabled={frozen} onClick={() => setLab(true)}>
                Packing Lab
              </button>
              <button disabled={frozen} onClick={() => modal("New project")}>
                <Grid2x2 />
                Advanced editor
              </button>
              <button disabled={frozen} onClick={() => images.current?.click()}>
                <ImagePlus />
                From photos
              </button>
              <button disabled={frozen} onClick={() => file.current?.click()}>
                Open project
              </button>
            </div>
            <p>
              Drop up to 300 photos here for a Story. For other sizes, create a
              layout first.
            </p>
            {recent && (
              <button
                disabled={frozen}
                className="raised"
                onClick={() => welcome(false)}
              >
                Resume {p.name} · {p.fs.length} frames
              </button>
            )}
            <small>{status}</small>
            {skippedInfo}
          </section>
        </div>
      ) : (
        <>
          <nav>
            {Object.entries(menus).map(([name, items]) => (
              <div key={name}>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    open(menu === name ? "" : name);
                  }}
                >
                  {name}
                </button>
                {menu === name && (
                  <div className="menu">
                    {Object.entries(items).map(([k, fn]) => (
                      <button
                        key={k}
                        disabled={unavailable(name, k)}
                        onClick={fn}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <small>{saved}</small>
          </nav>
          <header>
            <Copy className="logo" />
            <strong>InstaPacking</strong>
            <button disabled={readOnly} onClick={() => navigate(2)}>
              Guided steps
            </button>
            <button
              disabled={readOnly}
              onClick={() => {
                let name = prompt("Project name", p.name);
                if (name) update({ name });
              }}
            >
              {p.name}
              <ChevronDown />
            </button>
            <div className="switch">
              <button
                className={!photos ? "on" : ""}
                onClick={() => switchView(false)}
              >
                <Grid2x2 />
                Wireframe
              </button>
              <button className={photos ? "on" : ""} onClick={() => view(true)}>
                <Pic />
                Photos
              </button>
            </div>
            <button
              title="Undo"
              disabled={!undo.current.length || readOnly}
              onClick={() => back()}
            >
              <Undo2 />
            </button>
            <button
              title="Redo"
              disabled={!redo.current.length || readOnly}
              onClick={() => back(true)}
            >
              <Redo2 />
            </button>
            <button
              title="Solver settings"
              disabled={readOnly}
              onClick={() => modal("Solver settings")}
            >
              <Settings2 />
            </button>
            <select value={format} onChange={(e) => fmt(e.target.value)}>
              <option value="png">PNG</option>
              <option value="jpeg">JPEG</option>
            </select>
            <button
              className="raised"
              disabled={exportBlock}
              title={hint || "Export " + (photos ? "photos" : "wireframe")}
              onClick={exportFile}
            >
              <Download />
              Export
            </button>
          </header>
          <div className="body">
            <div className="tools">
              {Object.entries(toolset).map(([k, I]) => (
                <button
                  key={k}
                  title={k}
                  className={tool === k ? "on" : ""}
                  onClick={() => {
                    pick(k);
                    if (k === "Crop") view(true);
                  }}
                >
                  <I />
                </button>
              ))}
              <hr />
              <button
                title="Import photos"
                disabled={readOnly}
                onClick={() => images.current?.click()}
              >
                <ImagePlus />
              </button>
              <button
                title="Snap to 5 px"
                className={snap ? "on" : ""}
                onClick={() => snapping(!snap)}
              >
                <Magnet />
              </button>
              <button
                title="Contact graph"
                className={contacts ? "on" : ""}
                onClick={() => contact(!contacts)}
              >
                <Network />
              </button>
              <button
                title="Toggle layers"
                onClick={menus.Window["Toggle layers"]}
              >
                <Layers />
              </button>
              <button title="Optimize" disabled={frozen} onClick={optimize}>
                <Play />
              </button>
            </div>
            {!!left && (
              <>
                <div className="layers" style={{ width: left }}>
                  <div className="bar">
                    <b>Layers</b>
                    <button
                      title="Add frame"
                      disabled={readOnly || fs.length >= 300}
                      onClick={() => add()}
                    >
                      <Plus />
                    </button>
                    <button
                      title="Remove selected"
                      disabled={readOnly || ids.length === fs.length}
                      onClick={remove}
                    >
                      <Trash2 />
                    </button>
                  </div>
                  <div className="filter">
                    <Search />
                    <input
                      placeholder="Search layers…"
                      value={filter}
                      onChange={(e) => search(e.target.value)}
                    />
                  </div>
                  <div className="bar">
                    <ChevronDown />
                    Frames ({fs.length})
                  </div>
                  <div className="list">
                    {fs.map((a, j) => {
                      let name =
                        p.pics[a.pic]?.name ||
                        "Frame " + String(j + 1).padStart(2, "0");
                      return (
                        (name + " " + (j + 1))
                          .toLowerCase()
                          .includes(filter.toLowerCase()) && (
                          <div
                            key={j}
                            id={"layer" + j}
                            className={ids.includes(j) ? "row on" : "row"}
                          >
                            <button
                              onClick={(e) =>
                                select(j, e.shiftKey || e.ctrlKey)
                              }
                            >
                              {photos && p.pics[a.pic] ? (
                                <img src={p.pics[a.pic].thumb} />
                              ) : (
                                <Square />
                              )}
                              <span>{name}</span>
                              {a.fixed ? "◆" : ""}
                            </button>
                            <button
                              disabled={readOnly}
                              title="Toggle lock"
                              onClick={() => patch({ locked: !a.locked }, [j])}
                            >
                              {a.locked ? <Lock /> : <Unlock opacity=".55" />}
                            </button>
                          </div>
                        )
                      );
                    })}
                  </div>
                </div>
                <div
                  className="split"
                  onPointerDown={(e) => split(e, "left")}
                />
              </>
            )}
            <div className="center">
              <div className="bar">
                <button
                  disabled={readOnly}
                  onClick={menus.Layout["Canvas size"]}
                >
                  {p.w} × {p.h} px
                </button>
                <small>
                  {fs.length} {fs.length === 1 ? "frame" : "frames"}
                </small>
                <b />
                <button title="Fit" onClick={fit}>
                  <Maximize />
                </button>
                <button onClick={() => setZoom(Math.max(0.25, zoom - 0.1))}>
                  <Minus />
                </button>
                {Math.round(100 * zoom)}%
                <button onClick={() => setZoom(Math.min(10, zoom + 0.1))}>
                  <Plus />
                </button>
              </div>
              <Board
                {...{
                  ids,
                  select,
                  tool,
                  photos,
                  zoom,
                  setZoom,
                  offset,
                  setOffset,
                  contacts,
                  snap,
                  assign,
                }}
                p={{ ...p, fs }}
                disabled={busy || preview >= 0}
                change={(fs) => update({ fs })}
              />
              {photos && (
                <div className="film">
                  <button
                    disabled={readOnly}
                    onClick={() => images.current?.click()}
                  >
                    <ImagePlus />
                    Import
                  </button>
                  {p.pics.map((a, j) => (
                    <img
                      draggable={!readOnly}
                      onDragStart={(e) =>
                        e.dataTransfer.setData("text/plain", String(j))
                      }
                      title={a.name}
                      key={j}
                      src={a.thumb}
                      className={f.pic === j ? "active" : ""}
                      onClick={() => assign(j, i)}
                    />
                  ))}
                </div>
              )}
            </div>

            {!!right && (
              <>
                <div
                  className="split"
                  onPointerDown={(e) => split(e, "right")}
                />
                <div className="inspector" style={{ width: right }}>
                  <div className="bar">
                    <b>
                      {ids.length > 1
                        ? ids.length + " frames"
                        : "Frame " + (i + 1)}
                    </b>
                    <button
                      disabled={readOnly}
                      onClick={() => patch({ locked: !f.locked })}
                    >
                      {f.locked ? <Lock /> : <Unlock />}
                    </button>
                  </div>
                  <fieldset disabled={busy || preview >= 0}>
                    <details open>
                      <summary>Constraints</summary>
                      {check("Lock position and size", f.locked, (locked) =>
                        patch({ locked }),
                      )}
                      {check("Exact dimensions", f.fixed, (fixed) =>
                        patch({ fixed }),
                      )}
                      {!f.fixed && (
                        <>
                          <Num
                            label="Area weight"
                            value={f.weight}
                            min={0.1}
                            max={20}
                            on={(weight) => patch({ weight })}
                          />
                          <div className="pair">
                            <Num
                              label="Min W"
                              min={1}
                              value={f.min}
                              on={(min) => patch({ min })}
                            />
                            <Num
                              label="Max W"
                              min={1}
                              value={f.max}
                              on={(max) => patch({ max })}
                            />
                          </div>
                        </>
                      )}
                    </details>
                    <details open>
                      <summary>Dimensions · px</summary>
                      <fieldset disabled={f.locked}>
                        <div className="pair">
                          {(["w", "h", "x", "y"] as const).map((k) => (
                            <Num
                              key={k}
                              label={k.toUpperCase()}
                              min={k === "x" || k === "y" ? 0 : 1}
                              value={f[k]}
                              on={(n) =>
                                patch({
                                  [k]: n,
                                  ...(k === "w" || k === "h"
                                    ? { fixed: true }
                                    : {}),
                                })
                              }
                            />
                          ))}
                        </div>
                        <Num
                          label="Rotation °"
                          min={-360}
                          max={360}
                          value={f.angle}
                          on={(angle) => patch({ angle })}
                        />
                      </fieldset>
                    </details>
                    {photos && (
                      <details open>
                        <summary>Photo crop</summary>
                        <Num
                          label="Zoom"
                          min={1}
                          max={10}
                          value={f.zoom}
                          on={(zoom) => patch({ zoom })}
                        />
                        {check("Keep image upright", f.upright, (upright) =>
                          patch({ upright }),
                        )}
                        <button onClick={() => pick("Crop")}>
                          Drag to crop
                        </button>
                        <button
                          onClick={() => patch({ u: 0.5, v: 0.5, zoom: 1 })}
                        >
                          Reset crop
                        </button>
                      </details>
                    )}
                    <details open>
                      <summary>Layout</summary>
                      <div className="pair">
                        <Num
                          label="Gap"
                          value={p.g}
                          on={(g) => update({ g })}
                        />
                        <Num
                          label="Margin"
                          value={p.m}
                          on={(m) => update({ m })}
                        />
                      </div>
                      {opts(
                        "Frame shape",
                        p.shape,
                        ["Square", "Original", "Controlled"],
                        (v) =>
                          update({
                            shape: v,
                            fs: p.fs.map((a) => shape({ ...p, shape: v }, a)),
                          }),
                      )}
                      {p.shape === "Controlled" && (
                        <Num
                          label="Max ratio crop %"
                          max={95}
                          value={p.crop}
                          on={(crop) =>
                            update({
                              crop,
                              fs: p.fs.map((a) => shape({ ...p, crop }, a)),
                            })
                          }
                        />
                      )}
                      <label>
                        Background
                        <input
                          type="color"
                          value={p.bg}
                          onChange={(e) => update({ bg: e.target.value })}
                        />
                      </label>
                    </details>
                    <details>
                      <summary>Solver · {p.method}</summary>
                      {settings}
                    </details>
                  </fieldset>
                  <div className="primary">
                    {running ? (
                      <>
                        <button onClick={togglePause}>
                          {paused ? <Play /> : <Pause />}
                          {paused ? "Resume" : "Pause"}
                        </button>
                        <button
                          onClick={() => {
                            stop();
                            inspect(-1);
                            msg("Stopped · original layout kept");
                          }}
                        >
                          Stop
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="raised"
                          disabled={readOnly}
                          onClick={() => explore(true)}
                        >
                          Explore
                        </button>
                        <button
                          className="green"
                          disabled={busy}
                          onClick={optimize}
                        >
                          <Zap />
                          {preview >= 0 ? "Branch from preview" : "Optimize"}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
          {height > 0 && (
            <div
              className="dock"
              style={{ height: idle ? 36 : height, maxHeight: "40vh" }}
            >
              <div
                className="horizontal"
                onPointerDown={(e) => split(e, "bottom")}
              />
              <div className="tabs">
                {[
                  "Convergence",
                  "Search Graph",
                  "Statistics",
                  "History",
                  "Runs",
                  "Console",
                ].map((t) => (
                  <button
                    className={tab === t ? "on" : ""}
                    key={t}
                    onClick={() => {
                      show(t);
                      if (t === "Search Graph") resize(Math.max(280, height));
                      else if (idle) resize(184);
                    }}
                  >
                    {t}
                  </button>
                ))}
                <b />
                <button title="Collapse analysis" onClick={() => resize(0)}>
                  <ChevronDown />
                </button>
              </div>
              <div
                className="analysis"
                style={idle ? { display: "none" } : undefined}
              >
                {tab === "Runs" ? (
                  <section className="log">
                    Session comparisons · wall time includes pauses
                    {runs.map((r, j) => (
                      <p key={j}>{r}</p>
                    ))}
                  </section>
                ) : (
                  <Graph {...{ p, nodes, preview, inspect, best, tab }} />
                )}
                {!!nodes.length && (
                  <div className="trace">
                    <b>
                      {node
                        ? "#" + (preview >= 0 ? preview : best) + " " + node.op
                        : best < 0
                          ? "No valid candidate"
                          : "Best #" + best}
                    </b>
                    <small>
                      {nodes[preview >= 0 ? preview : best]?.issue ||
                        "Score " +
                          (nodes[preview >= 0 ? preview : best]?.score.toFixed(
                            5,
                          ) ?? "—")}
                    </small>
                    <input
                      aria-label="Search iteration"
                      type="range"
                      min="0"
                      max={nodes.length - 1}
                      value={preview >= 0 ? preview : Math.max(0, best)}
                      onChange={(e) => {
                        play(false);
                        inspect(+e.target.value);
                      }}
                    />
                    <div>
                      <button
                        disabled={running}
                        title="Replay"
                        onClick={() => {
                          if (!playing) inspect(0);
                          play(!playing);
                        }}
                      >
                        {playing ? <Pause /> : <Play />}
                      </button>
                      <button
                        disabled={best < 0}
                        onClick={() => {
                          play(false);
                          inspect(best);
                        }}
                      >
                        Best
                      </button>
                      <button
                        disabled={frozen || !node || !!node.issue}
                        onClick={apply}
                      >
                        Restore
                      </button>
                      <button
                        onClick={() => {
                          play(false);
                          inspect(-1);
                        }}
                      >
                        Exit preview
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          <footer>
            <button onClick={menus.Window["Toggle analysis"]}>Analysis</button>
            <span role="status">{status}</span>
            {skippedInfo}
            <b />
            <span className="warn">{hint}</span>
            {(
              (100 * fs.reduce((s, a) => s + a.w * a.h, 0)) /
              (p.w * p.h)
            ).toFixed(1)}
            % coverage
          </footer>
        </>
      )}
      {dialog && (
        <div className="shade">
          <article>
            <h2>{dialog}</h2>
            {dialog === "Quick guide" ? (
              <p>
                Start with File → New project. Shift-click layers to select
                several frames, then enter W and H to set exact sizes. Drag the
                square handle to resize or the round handle to rotate. Lock a
                frame to keep it in place. Optimize after changing constraints.
                <br />
                <br />
                Import photos from the toolbar. Click a filmstrip image to swap
                it into the selection. Export saves the current view. Ctrl+S
                saves a portable project including originals.
                <br />
                <br />
                Drag panel dividers to resize. Select a search node to preview,
                restore or branch. Undo with Ctrl+Z.
              </p>
            ) : dialog === "Solver settings" ? (
              settings
            ) : (
              <>
                {dialog === "New project" && (
                  <>
                    <label>
                      Project name
                      <input
                        value={title}
                        onChange={(e) => nameProject(e.target.value)}
                      />
                    </label>
                    <Num
                      label="Frames"
                      value={count}
                      min={1}
                      max={300}
                      on={(n) => countSet(Math.round(n))}
                    />
                    {opts(
                      "Rotation",
                      rotation,
                      ["Off", "Free", "Limited", "45°", "90°"],
                      rotateNew,
                    )}
                    {check("Automatically optimize", automatic, auto)}
                    {automatic && budget}
                  </>
                )}
                {[
                  ["Story", 1080, 1920],
                  ["Post", 1080, 1440],
                  ["Square", 1080, 1080],
                ].map(([label, w, h]) => (
                  <button
                    className="raised"
                    key={label}
                    onClick={() => {
                      if (dialog === "New project")
                        rotateNew(w === h && automatic ? "Free" : "Off");
                      widthSet(+w);
                      highSet(+h);
                    }}
                  >
                    {label}
                  </button>
                ))}
                <Num
                  label="Width"
                  value={width}
                  min={64}
                  on={(n) => widthSet(Math.round(n))}
                />
                <Num
                  label="Height"
                  value={high}
                  min={64}
                  on={(n) => highSet(Math.round(n))}
                />
                <button
                  className="green"
                  onClick={() => {
                    start(dialog === "New project" && automatic);
                    reset(
                      dialog === "New project"
                        ? {
                            ...project(count, width, high),
                            name: title.trim() || "Untitled",
                            rotation,
                            steps: automatic ? 1000 : 120,
                          }
                        : { ...p, w: width, h: high },
                    );
                  }}
                >
                  {dialog === "New project" ? "Create" : "Apply"}
                </button>
              </>
            )}
            <button onClick={() => modal("")}>Close</button>
          </article>
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
