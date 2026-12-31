import { box, rad, issue, project, type P } from "./model";
export function download(blob: Blob, name: string) {
  let link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
function dataURL(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    let reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
// One file in flight. Recycle decoder memory between small batches.
let decoder: Worker | undefined,
  decoded = 0;
export function releaseDecoder() {
  decoder?.terminate();
  decoder = undefined;
  decoded = 0;
}
function convert(file: File): Promise<Blob> {
  const worker = (decoder ??= new Worker(
    new URL("./workers/heic-worker.ts", import.meta.url),
    { type: "module" },
  ));
  return new Promise((resolve, reject) => {
    function fail() {
      clearTimeout(timer);
      releaseDecoder();
      reject(
        Error("HEIC conversion failed. Try exporting this photo as JPEG."),
      );
    }
    const timer = setTimeout(fail, 60000);
    worker.onerror = fail;
    worker.onmessageerror = fail;
    worker.onmessage = ({ data }) => {
      clearTimeout(timer);
      if (!(data instanceof Blob) || !data.size) return fail();
      if (++decoded >= 6) releaseDecoder();
      resolve(data);
    };
    worker.postMessage(file);
  });
}
export async function photo(file: File) {
  // Own a binary snapshot even if the user subsequently moves the source file.
  if (!file.size) throw Error("Empty file");
  const bytes = new Uint8Array(await file.slice(0, 20).arrayBuffer());
  const head = String.fromCharCode(...bytes);
  const isHeic = /^....ftyp(heic|heix|hevc|hevx|mif1|msf1)/s.test(head);
  const mime = head.startsWith("\xff\xd8\xff")
    ? "image/jpeg"
    : head.startsWith("\x89PNG")
      ? "image/png"
      : head.startsWith("GIF8")
        ? "image/gif"
        : head.slice(8, 12) === "WEBP"
          ? "image/webp"
          : /^....ftyp(avi[fs])/s.test(head)
            ? "image/avif"
            : "";
  if (!mime && !isHeic) throw Error("Unknown or damaged image format");
  const src = isHeic
    ? await convert(file)
    : new Blob([await file.arrayBuffer()], { type: mime });
  const img = await createImageBitmap(src);
  const canvas = document.createElement("canvas");
  try {
    const r = img.width / img.height,
      side = 320;
    canvas.width = Math.max(1, Math.round(Math.min(side, side * r)));
    canvas.height = Math.max(1, Math.round(Math.min(side, side / r)));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return {
      src,
      thumb: canvas.toDataURL("image/webp", 0.88),
      r,
      name: file.name,
    };
  } finally {
    img.close();
    canvas.width = 0;
  }
}
// One photo per line keeps JSON interoperability without a project-sized
// base64 string. Blob parts can be released or spooled by the browser.
const prefix = '{"pics":[\n';
export async function portable({ pics, ...metadata }: P) {
  const parts: BlobPart[] = [prefix];
  for (const [i, pic] of pics.entries()) {
    const record = JSON.stringify({ ...pic, src: await dataURL(pic.src) });
    parts.push(new Blob([i ? "," : "", record, "\n"]));
  }
  parts.push("]," + JSON.stringify(metadata).slice(1));
  return new Blob(parts, { type: "application/json" });
}
const imageType = /^data:image\/(png|jpeg|webp|gif|avif);base64,/;
function binary(src: string) {
  if (typeof src !== "string" || !imageType.test(src))
    throw Error("Invalid project photo");
  const bytes = atob(src.slice(src.indexOf(",") + 1));
  const array = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) array[i] = bytes.charCodeAt(i);
  return new Blob([array], { type: src.slice(5, src.indexOf(";")) });
}
async function readProject(file: File) {
  if ((await file.slice(0, prefix.length).text()) !== prefix)
    return JSON.parse(await file.text());
  const reader = file
    .slice(prefix.length)
    .stream()
    .pipeThrough(new TextDecoderStream())
    .getReader();
  let tail = "";
  const pics = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (tail + value).split("\n");
      tail = lines.pop()!;
      for (const line of lines) {
        if (!line.trim()) continue;
        const pic = JSON.parse(line.replace(/^,/, ""));
        pic.src = binary(pic.src);
        pics.push(pic);
      }
    }
    if (!tail.startsWith("],")) throw Error("Incomplete project");
    return { ...JSON.parse("{" + tail.slice(2)), pics };
  } finally {
    await reader.cancel();
  }
}
export async function render(
  p: P,
  photos: boolean,
  format: string,
  scale = 1,
  quality = 0.96,
) {
  const bad = issue(p);
  if (bad) throw Error(bad);
  let canvas = document.createElement("canvas");
  canvas.width = Math.round(p.w * scale);
  canvas.height = Math.round(p.h * scale);
  let c = canvas.getContext("2d")!;
  c.scale(canvas.width / p.w, canvas.height / p.h);
  c.fillStyle = p.bg;
  c.fillRect(0, 0, p.w, p.h);
  for (const [i, f] of p.fs.entries()) {
    c.save();
    c.translate(f.x, f.y);
    c.rotate(rad(f.angle));
    c.beginPath();
    c.rect(-f.w / 2, -f.h / 2, f.w, f.h);
    if (photos) {
      let pic = p.pics[f.pic];
      if (!pic) throw Error("Frame " + (i + 1) + " needs a photo");
      c.clip();
      if (f.upright) c.rotate(-rad(f.angle));
      let b = box(f, pic.r);
      const bitmap = await createImageBitmap(pic.src);
      try {
        c.drawImage(bitmap, b.x, b.y, b.width, b.height);
      } finally {
        bitmap.close();
      }
    } else {
      c.strokeStyle = c.fillStyle = p.bg === "#ffffff" ? "#222" : "#999";
      c.lineWidth = 2;
      c.stroke();
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = Math.min(f.w / 3, f.h / 3) + "px sans-serif";
      c.fillText(String(i + 1), 0, 0);
    }
    c.restore();
  }
  let blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/" + format, quality),
  );
  canvas.width = 0;
  if (!blob) throw Error("Image too large");
  download(blob, p.name + "." + format);
}
export async function parse(file: File): Promise<P> {
  const p = await readProject(file),
    nums = (x: any) => typeof x === "number" && Number.isFinite(x);
  if (
    !p ||
    !["Hybrid", "Annealing", "Restarts", "Rows", "Diamond"].includes(
      p.method,
    ) ||
    !["Square", "Original", "Controlled"].includes(p.shape) ||
    !["Free", "Off", "Limited", "45°", "90°"].includes(p.rotation) ||
    p.crop < 0 ||
    p.crop > 95 ||
    ![p.w, p.h].every(Number.isInteger) ||
    ![p.w, p.h, p.steps, p.g, p.m, p.seed, p.limit, p.crop, p.tolerance].every(
      nums,
    ) ||
    Math.min(p.w, p.h) < 64 ||
    Math.max(p.w, p.h) > 8192 ||
    p.g < 0 ||
    p.m < 0 ||
    p.steps < 1 ||
    p.steps > 1000 ||
    !Number.isInteger(p.steps) ||
    typeof p.name !== "string" ||
    !/^#[0-9a-f]{6}$/i.test(p.bg) ||
    !Array.isArray(p.fs) ||
    !p.fs.length ||
    p.fs.length > 300 ||
    !Array.isArray(p.pics) ||
    p.pics.some(
      (a: any) =>
        (!(a.src instanceof Blob) && typeof a.src !== "string") ||
        typeof a.thumb !== "string" ||
        !imageType.test(a.thumb) ||
        !nums(a.r) ||
        a.r <= 0 ||
        typeof a.name !== "string",
    ) ||
    p.fs.some(
      (a: any) =>
        Object.entries(project(1).fs[0]).some(([k, v]) =>
          typeof v === "number" ? !nums(a[k]) : typeof a[k] !== "boolean",
        ) ||
        !Number.isInteger(a.pic) ||
        a.pic < -1 ||
        a.pic >= p.pics.length ||
        a.zoom < 1 ||
        a.u < 0 ||
        a.u > 1 ||
        a.v < 0 ||
        a.v > 1 ||
        Math.min(a.w, a.h, a.weight, a.ratio, a.min, a.max) <= 0,
    )
  )
    throw Error("Invalid project file");
  for (const pic of p.pics)
    if (typeof pic.src === "string") pic.src = binary(pic.src);
  return p;
}
const db = new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open("instapacking", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("projects");
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
export async function autosave(p: P, photos: boolean) {
  let tx = (await db).transaction("projects", "readwrite");
  tx.objectStore("projects").put({ ...p, photoView: photos }, "latest");
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
export async function restore() {
  let req = (await db)
    .transaction("projects")
    .objectStore("projects")
    .get("latest");
  return new Promise<(P & { photoView?: boolean }) | undefined>(
    (resolve, reject) => {
      req.onsuccess = () => {
        try {
          for (const pic of req.result?.pics ?? [])
            if (typeof pic.src === "string") pic.src = binary(pic.src);
          resolve(req.result);
        } catch (e) {
          reject(e);
        }
      };
      req.onerror = () => reject(req.error);
    },
  );
}
