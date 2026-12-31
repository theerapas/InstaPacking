# InstaPacking

Fit 1–300 pictures into a Story, post, square or custom canvas. Choose a layout before importing a single photo. Everything runs locally in your desktop browser.

<p align="center">
  <img src="docs/images/collage.png" width="420" alt="Finished square collage of 17 original sunset illustrations arranged in a tilted band with upright corners">
</p>

## How the collage came together

![Step 1. Choose New layout, enter 17 pictures and select Square. Continue to set optional frame sizes and pins.](docs/images/setup.png)

![Step 2. Generate layouts and compare previews. Wildest puts a diagonal band through the square. Choose Use layout → Photos.](docs/images/guided.png)

![Step 3. Import the 17 illustrations. Select a frame and click a thumbnail to swap pictures, or drag to adjust the crop.](docs/images/add.png)

![Step 4. Review the 1080 × 1080 square, download the image and save an editable project separately.](docs/images/review.png)

## Advanced editor

Choose **Advanced editor** at the top of any guided step to fine-tune the layout. For example, select your favorite picture, turn on **Lock position and size**, then click **Optimize** to rearrange the other frames around it.

![Advanced editor with a selected sunset illustration, a frame list on the left and controls for position, size, rotation and locking on the right.](docs/images/advanced.png)

## Run locally

Use Node.js 24 with npm and a stable Rust toolchain installed through rustup. From the repository root, run

```sh
npm ci
rustup target add wasm32-unknown-unknown
npm run dev
```

Open the local URL printed by Vite. On Windows, after setup you can also double-click **Launch InstaPacking.cmd**. It builds the app if needed and serves it at **http://127.0.0.1:4173**. Run `npm run build` after source changes to refresh that build.

**Keep project files private.** A saved `.instapacking` file contains image copies. The browser keeps one local autosave per origin, so changing the host, port or browser profile can make it appear missing. Save a project before switching. To share just the layout, choose **Save coordinates**.

## How it fits

A Rust solver compiled to WebAssembly searches for arrangements in the background. It works with frame dimensions, positions and angles while your photos stay in the editor. A separate TypeScript check catches overlaps and boundary violations before export.

**Densest** favors coverage. **Wildest** favors visual variety. **Recommended** balances the two. These are the best candidates found during a run, with no guarantee of an optimal fit.

[Explore the editor and solver guide](docs/guide.md) for keyboard controls, search replay, Packing Lab and reproducible experiments. Run `npm test` for the build, Rust tests, benchmarks and browser journeys. Browser tests use Microsoft Edge by default.

## License

InstaPacking is **source-available for noncommercial use** under the [InstaPacking Noncommercial Share-Alike License 1.0](LICENSE). You can study, modify and share it. If you distribute a copy or host it for others, give them free access to the matching source under the same terms. Commercial use requires separate written permission.

Third-party dependencies retain their own licenses, including [heic-to](https://www.npmjs.com/package/heic-to) under LGPL-3.0.
