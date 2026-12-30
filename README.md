# InstaPacking

A local photo editor for fitting a collection into a fixed rectangle. Start with numbered frames, give selected memories extra space, then assign photos. The default project is a 1080 × 1920 story with 74 frames.

## Design contract

The editor owns images and undo history. A worker searches geometry only. A separate check guards final output. Solver scores describe candidates found within a budget and carry no optimality guarantee. Preserve a valid starting arrangement when experiments fail. Never silently move a locked frame or export an invalid overlap.

## Native solver

Run `cargo test` and `cargo run --release -- 74`. The CLI compares three placement orders on a story. Rust places locked obstacles and fixed frames first, then bisects a common size using maximal empty rectangles. Rotated bounds are conservative during placement. The separating axis test checks actual oriented frames. Width limits apply before rotation. Equal weights give equal area unless a width bound intervenes.

## Browser architecture

Run npm ci, rustup target add wasm32-unknown-unknown and npm run dev. Vite bundles the generated module. No image leaves the browser. Use npm run build for a static dist folder served over HTTP. Keep the same origin for IndexedDB recovery.

The worker sends complete snapshots to support replay, capped at 1,000 iterations. Hybrid mixes seeded placement restarts with local moves. Annealing switches to local exploration after three placements. A score combines minimum weight-normalized free area (55%) with coverage (45%). A separate TypeScript polygon test guards export. The graph traces candidate parents, including restarts from the input. Browser SVG provides interactive geometry and plots. Canvas draws the final image at project resolution.
