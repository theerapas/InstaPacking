# InstaPacking

A local photo editor for fitting a collection into a fixed rectangle. Start with numbered frames, give selected memories extra space, then assign photos. The default project is a 1080 × 1920 story with 74 frames.

## Design contract

The editor owns images and undo history. A worker searches geometry only. A separate check guards final output. Solver scores describe candidates found within a budget and carry no optimality guarantee. Preserve a valid starting arrangement when experiments fail. Never silently move a locked frame or export an invalid overlap.

## Native solver

Run `cargo test` and `cargo run --release -- 74`. The CLI compares three placement orders on a story. Rust places locked obstacles and fixed frames first, then bisects a common size using maximal empty rectangles. Rotated bounds are conservative during placement. The separating axis test checks actual oriented frames. Width limits apply before rotation. Equal weights give equal area unless a width bound intervenes.

## Browser architecture

Run npm ci, rustup target add wasm32-unknown-unknown and npm run dev. Vite bundles the generated module. No image leaves the browser. Use npm run build for a static dist folder served over HTTP. Keep the same origin for IndexedDB recovery.

The worker sends complete snapshots to support replay, capped at 1,000 iterations. Hybrid mixes seeded placement restarts with local moves. Annealing switches to local exploration after three placements. A score combines minimum weight-normalized free area (55%) with coverage (45%). A separate TypeScript polygon test guards export. The graph traces candidate parents, including restarts from the input. Browser SVG provides interactive geometry and plots. Canvas draws the final image at project resolution.

## Using the editor

- File → New project sets the count (1–300) and Story, Post, Square or custom pixel dimensions. The opening story has 74 frames. Fit resets pan and zoom. The zoom percentage is relative to fit.
- Shift-click three layers, set W and H to 300 and choose Optimize. Entering either dimension fixes the size. X and Y are center coordinates. Lock freezes pose during search. An exact size can still move.
- Drag frames, the round rotation handle or the square resize handle. Shift while resizing preserves proportions. Middle drag pans. The magnet snaps to five units. Network overlays close neighbors.
- Import or drop images. The editor greedily matches available photos by aspect ratio. Click a filmstrip image to swap it into the selection. Use Crop and zoom for framing. Original and Controlled shapes require another optimization after assignment. Controlled limits aspect ratio crop at default zoom with the image rotating with its frame. Manual zoom, upright clipping or exact-size overrides can crop further.
- Select a search node or scrub the trace, then Restore or branch by optimizing the preview. Red nodes failed validation. Amber marks the best. Window restores hidden panels.
- Export renders the active wireframe or photo view. Fill every photo frame before photo export. Save project (Ctrl+S) downloads a JSON file with originals. Keep it private. The latest project is autosaved to this browser profile after a short idle delay. Search history and the undo stack are session-only.
