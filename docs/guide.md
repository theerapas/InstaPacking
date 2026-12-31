# Editor and solver guide

[Back to InstaPacking](../README.md)

Run commands from the repository root.

## Repository layout

| Directory | Contents |
| --- | --- |
| `frontend/` | React entry point, styles, project model, photo import and export |
| `frontend/components/` | Guided workflow, editor views, charts and Packing Lab |
| `frontend/solver/` | Layout search, ranking and certificate verification |
| `frontend/workers/` | Background searches, WebAssembly loading and HEIC conversion |
| `src/` | Rust packing engine and native command-line tools |
| `tests/` | Geometry regressions and browser journeys |
| `scripts/` | Benchmarks, native search coordinator and certificate verifier |
| `examples/` | Sample packing certificate |

## Design contract

The editor owns images and undo history. A worker searches geometry only. A separate check guards final output. Solver scores describe candidates found within a budget and carry no optimality guarantee. Preserve a valid starting arrangement when experiments fail. Never silently move a locked frame or export an invalid overlap.

## Native solver

Run `cargo test` and `cargo run --release -- 74`. The CLI compares three placement orders on a story. Rust places locked obstacles and fixed frames first, then bisects a common size using maximal empty rectangles. Rotated bounds are conservative during placement. The separating axis test checks actual oriented frames. Width limits apply before rotation. Equal weights give equal area unless a width bound intervenes.

## Browser architecture

Run npm ci, rustup target add wasm32-unknown-unknown and npm run dev. Vite bundles the generated module. No image leaves the browser. Use npm run build for a static dist folder served over HTTP. Keep the same origin for IndexedDB recovery.

The worker transfers changed frame poses as binary arrays relative to the run input. Replay reconstructs the selected layout on demand, capped at 1,000 iterations. Hybrid mixes seeded placement restarts with local moves. Annealing switches to local exploration after three placements. A score combines minimum weight-normalized free area (55%) with coverage (45%). A separate TypeScript polygon test guards export. The graph traces candidate parents, including restarts from the input. Browser SVG provides interactive geometry and plots. Canvas draws the final image at project resolution.

## Using the editor

- File → New project sets the count (1–300) and Story, Post, Square or custom pixel dimensions. The dialog proposes 74 frames. The Square preset enables Free rotation when automatic optimization is on. Fit resets pan and zoom. The zoom percentage is relative to fit.
- Shift-click three layers, set W and H to 300 and choose Optimize. Entering either dimension fixes the size. X and Y are center coordinates. Lock freezes pose during search. An exact size can still move.
- Drag frames, the round rotation handle or the square resize handle. Shift while resizing preserves proportions. Middle drag pans. The magnet snaps to five units. Network overlays close neighbors.
- Import or drop images. The editor greedily matches available photos by aspect ratio. Click a filmstrip image to swap it into the selection. Use Crop and zoom for framing. Original and Controlled shapes require another optimization after assignment. Controlled limits aspect ratio crop at default zoom with the image rotating with its frame. Manual zoom, upright clipping or exact-size overrides can crop further.
- Select a search node or scrub the trace, then Restore or branch by optimizing the preview. Red nodes failed validation. Amber marks the best. Window restores hidden panels.
- Export renders the active wireframe or photo view. Fill every photo frame before photo export. Save project (Ctrl+S) downloads an `.instapacking` file with embedded image copies. Keep it private. The latest project is autosaved to this browser profile after a short idle delay. Search history and the undo stack are session-only.

## Exploring the solver

The analysis dock starts as a tab strip. Click a tab to expand it. Optimizing opens it automatically. A preview is read-only. Use Restore to keep it, Escape to return to the project, or Optimize to branch. Stop keeps your original layout. The last recorded candidates remain available for inspection.

| Strategy | Search |
| --- | --- |
| Rows | Top-first free-space placement |
| Restarts | Alternate top, left and short-edge preferences with seeded shuffles |
| Annealing | Try three placements and explore local moves with cooling |
| Hybrid | Combine restarts and annealing |
| Diamond | Fit a central interlocking 45° band between straight rows of equal squares |

Auto rotation Off leaves manually set angles in place. The other settings allow the solver to try new angles. A rotated candidate may lose to an aligned one. Diamond explicitly favors a band, requires default free squares and breaks ties toward more tilted frames. It is a constructive pattern, not a solution to the general equal-square packing problem.

The normalized fairness term is the smallest free area per weight times the sum of free weights divided by canvas area. Fixed and locked frames count toward coverage. For a valid output, every pair must be separated by at least the gap along a separating axis. This can be stricter than a Euclidean corner distance. A failed placement means this search did not find a fit. It does not prove impossibility.

Click the convergence plot or use the replay slider to inspect candidates. Search Graph can filter down to accepted steps. History includes rejected states. Console lists failed checks. Runs compares the last 30 completed runs in this session, including wall time spent paused. Branching starts a new trace. Save layouts to keep alternatives.

## Verification and limits

With auto rotation enabled, selected placement passes try angles that balance the projected width and height against each free space. Free and Limited local searches also pivot around the center or a corner while testing growth against the actual neighbors. Locked frames retain their pose. Rotation Off keeps manual angles. This remains a heuristic, particularly when several frames must move together.

The browser journey in `tests/journey.mjs` uses the built application, real pointer events and generated wide images. It checks both export entry points, partial and unreadable imports, crop displacement in screen pixels, proportional resizing, unlock behavior, recovery of photo mode, preview protection, stopping a search, adding frames, keyboard redo and workspace sizing at two desktop resolutions. Run it separately with `node tests/journey.mjs` after a fresh build.

Run `npm test` for a production build, Rust tests and headless Edge checks. Set BROWSER to another installed Playwright browser channel if needed. Screenshots go in the ignored screens directory. The checks use generated PNGs, including a 74-photo export. They also exercise project reload, fixed frames, invalid layouts, undo, seeded replay, 17 and 300 frames and graph selection. Run `cargo clippy --all-targets -- -D warnings` for Rust linting.

The current desktop editor uses SVG for interactive views, PNG/JPEG output and a single local autosave slot. JPEG, PNG, WebP, GIF and AVIF imports depend on browser decoding. HEIC and HEIF still photos are converted on this device to high-quality JPEG copies by a bundled heic-to worker. The worker loads only on demand and is recycled every six photos. Keep original HEIC files for metadata, HDR and auxiliary images. Open Why skipped? for per-file errors. Imported copies are stored as binary blobs with 320 px previews. Export decodes one original at a time. Portable files remain JSON with embedded image copies, written and read one photo per line. Older single-line projects still open through the full JSON reader. Large libraries can exhaust browser storage. Save portable copies and retain the original images. The default tests use synthetic images. For an optional local Edge test run `node tests/batch-test.mjs "folder"` with 1–300 supported photos. It imports the folder, exports a Story and reopens a portable project in a temporary browser profile. Originals stay untouched.

After building, run `node scripts/performance.mjs` to check a tight diagonal fit, the 74-frame search trace and a 12-JPEG save and recovery cycle. The reported Edge JavaScript heap and backing storage after garbage collection exclude browser-managed blob storage, image caches, GPU memory and the solver worker. These figures measure retained memory in the editor script, not peak process RAM.

## Project creation

Start with New layout, From photos (Story), Open project or Resume. The welcome screen never writes over the last autosave. In the advanced editor, automatic optimization defaults to a five-second ceiling or 100 consecutive trials without a new best, whichever comes first, subject to the iteration cap. Set stall to zero to disable it. Budgets are checked between worker steps and exclude pauses. Entering the editing area during a live search interrupts it on pointer down. Edit constraints and choose Optimize again. Stop discards the active run and keeps the previous layout.

## Equal-square search

Hybrid with Free rotation on an equal-weight square project periodically tries the same Rust compression solver as the lab, allowing a uniform gap. For a strict mathematical comparison use the lab. Each seed tries randomized grid or scattered starts, joint center and angle optimization, decreasing pressure, and annealed cluster rotations. The L-BFGS implementation uses squared penetration and boundary penalties with piecewise gradients. Final center expansion and recentering repair numerical overlaps. The grid remains a fallback.

## Certificates and comparison

Use Node 24. Run npm run benchmark and node scripts/verify.mjs path/to/result.pack. The first line is count, seed and side as integers. Each next line is centered x, y and tangent of half-angle. Divide side, x, y and tangent by 10^14. The independent BigInt verifier obtains exact rational sine and cosine via the half-angle identities, tests all boundary inequalities and checks separating axes of both squares for every pair. Touching is permitted. It certifies this rounded witness only. It proves neither optimality nor novelty.

The offline reference subset in frontend/solver/certificate.ts is rounded from https://kingbird.myphotos.cc/packing/squares_in_squares.html and https://squaremath.org/cases/74.html . Refresh before any claim. Smaller sides are better. Compare with the same count, equal unit squares, no margin and no spacing. Share only verified coordinates and reproduction details after independent review. Nothing is submitted automatically.

## Packing Lab and native runs

Open Packing Lab from the welcome screen or File. Choose 1–300 unit squares, a worker count and next seed. Start search runs continuously until paused. The browser checks every completed candidate with the independent certificate code. It checkpoints per count after a complete batch in local storage. Browser throttling and tab closure can interrupt work. Inspect .pack checks a native or exported result for the selected count and adopts it if better. Export certificate saves the current witness. Local best and reference numbers are separate. No photos are used in this mode.

From the project directory run the following with Node 24 and Cargo.

```powershell
npm.cmd run hunt -- 17,74 2 10 1
npm.cmd run hunt -- 17,74 2 0 1
node scripts/verify.mjs experiments/best-17.pack experiments/best-74.pack
```

Arguments are counts, parallel Rust processes, additional rounds and first seed. Each round runs one seed per process per count. Zero rounds means continuous. Type pause, resume or stop followed by Enter. Control takes effect between batches. The Node coordinator normally sends counts and seeds to Rust, checks all outputs and replaces the per-count best file before advancing the checkpoint. Relaunch with the same counts and first seed to resume. Only run one native coordinator per workspace at a time. Experiments are ignored by Git. Browser and native checkpoints are separate. Floating point paths can diverge across targets or compilers, so retain the certificate as primary evidence.

`examples/example-17.pack` is an independently generated Windows native witness from seed 1106, side 4.68065411372426. Verify with node scripts/verify.mjs examples/example-17.pack. It is a test fixture and does not beat the published reference.

## Guided steps

New layout opens Project → Constraints → Generate → Photos → Export. Skip optional constraints by going straight to Generate layouts. Shift-click for group edits. Change a frame’s shape, feature it, pin it or give it an exact size. Return to earlier steps using the top bar. Changing count or canvas size resets frame rules. Advanced editor opens the original full workbench. Guided steps in its toolbar returns to Constraints.

## Photos and downloads

Import or drop files in Photos. Select a frame and click a thumbnail to swap, drag to pan the crop or change Zoom. Shuffle resets crops. Export when all frames have pictures. Choose PNG or JPEG, JPEG quality, background and half, original or double resolution (up to 8192 pixels per side). Save project includes photo data. Save coordinates contains frame metadata only. Run node tests/guide-test.mjs after building to test the guided journey in Edge with generated images.

## Inspecting a run

Progress shows the two maxima. Search graph connects retained parents and children among recent fits. Layout map plots fullness against wildness. Click a dot to hold its preview. Algorithms counts attempts, valid results and best coverage. Compare packing divides the saved reference side by the current canvas side measured in frame widths. Personal best tracks the highest fill in this browser for the same dimensions, spacing and frame rules. You can download coordinates and eligible certificates here before importing photos. Only equal squares in a square with an offline reference receive a score. This is not live record data. Export can save center coordinates in pixels and angles in degrees or check a rational witness for equal squares. Rounding may require a tiny increase to the certified side. The certificate is the evidence, as a mutation seed alone does not capture its ancestry.

## Search strategies

Guided runs alternate patterned starts, local mutation of archive winners and a cooling random walk that can accept temporary setbacks. Unconstrained equal squares also get a fitted grid. On square canvases those searches can send elite starting points to the Rust basin hopping and L-BFGS solver. The generated geometry passes the editor spacing check before admission. More like this focuses the search on one parent. For long reproducible CPU runs use the native hunt commands below. Interactive time limits are approximate and checked between batches.

## Comparing layouts

The guided search keeps a bounded Pareto frontier. A layout drops behind if another is at least as full and as unusual and improves one of those scores. Recommended minimizes distance from the two best scores with coverage weighted 1.55. Densest and Wildest choose the two extremes. Additional thumbnails favor different arrangements. Weirdness is a visual heuristic, not a mathematical packing record.

## Creative exploration

Explore searches for visual variety while preserving canvas bounds, gaps, locked poses and exact dimensions. Position projection uses the shallowest separating-axis penetration, with contact torque for Free or Limited rotation. The search starts with several geometric fields and mutates earlier winners. It tries the requested minimum area first and then grows the frames. Failed fits never enter the gallery.

A six-by-six MAP-Elites archive indexes orientation diversity and disruption of repeated rows and columns. Each occupied cell retains its highest-coverage layout. A bounded secondary collection keeps unusual alternatives. Ranking also considers clusters, interlocking, balance and novelty using a coarse spatial signature. Scores are artistic heuristics. The independent issue check runs on every candidate admitted. Run node tests/explore-test.mjs with Node 24 for geometric regressions.

Choose Explore beside Optimize. For the diagonal ribbon, try Square, 53 frames, Diagonal, Free and 75% minimum coverage. For a scattered Story choose Chaos, Free and 65%. If rotation is Off, use Allow tilts to opt in. Higher Weirdness favors more unusual candidates. Fine tune changes the size spread, repetition filter, balance preference and time budget. Upright photos can crop more at large angles.

Ideas previews up to 12 alternatives. Layout map shows the fullest result in each populated cell. More like this changes a neighborhood around your choice. Use layout applies a single undoable edit. To preserve a cluster, select those frames in the editor, lock them and Explore again. Settings and the temporary gallery reset on leaving Explore. The project stores the chosen geometry. If no result meets the requested coverage, lower it or loosen other constraints. No result is a proof of impossibility.

### Pattern starts in Packing Lab

Check **Start with unusual layouts** before starting a search. Each trial tries five pattern seeds, selects a valid equal-size starting arrangement if available and then runs the usual compression search. A trial can still return the grid. The best verified side wins. The browser shares a checkpoint across both strategies for each count. Re-select the checkbox after reopening the Lab.

Native example with two processes and one round per count (Node 24)

    npm.cmd run hunt -- 17,53 2 1 6601 explore
    node scripts/verify.mjs experiments/explore-best-17.pack experiments/explore-best-53.pack

The optional explore argument sends starting positions and angles to Rust and uses separate explore-prefixed checkpoints and best files. Extra time per trial may or may not improve the result. A verified file establishes that the packing fits. It cannot establish a world record.

Run **npm.cmd test** for the build, solver tests, benchmarks and local browser journeys, including pattern starts and the Explore gallery. The gallery test uses 74 generated numbered images, checks the Story export dimensions and checks that an impossible coverage request cannot be applied.
