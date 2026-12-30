import url from "./target/wasm32-unknown-unknown/release/packing.wasm?url";
import { certificate } from "./certificate";
const loaded = fetch(url)
  .then((r) => r.arrayBuffer())
  .then((bytes) => WebAssembly.instantiate(bytes));
self.onmessage = async ({ data: { n, seed } }) => {
  try {
    const { instance } = await loaded;
    const api = instance.exports as any;
    const side = api.research(n, seed);
    const poses = Array.from(
      new Float64Array(api.memory.buffer, api.buffer(), 3 * n),
    );
    self.postMessage({ proof: certificate(seed, [...poses, side]) });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
