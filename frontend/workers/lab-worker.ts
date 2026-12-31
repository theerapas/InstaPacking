import url from "../../target/wasm32-unknown-unknown/release/packing.wasm?url";
import { certificate } from "../solver/certificate";
const loaded = fetch(url)
  .then((r) => r.arrayBuffer())
  .then((bytes) => WebAssembly.instantiate(bytes));
import { researchStart } from "../solver/explore";
self.onmessage = async ({ data: { n, seed, creative } }) => {
  try {
    const { instance } = await loaded;
    const api = instance.exports as any;
    const start = creative ? researchStart(n, seed) : [];
    if (start.length)
      new Float64Array(api.memory.buffer, api.buffer(), start.length).set(
        start,
      );
    const side = start.length ? api.patterned(n, seed) : api.research(n, seed);
    const poses = Array.from(
      new Float64Array(api.memory.buffer, api.buffer(), 3 * n),
    );
    self.postMessage({ proof: certificate(seed, [...poses, side]) });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
