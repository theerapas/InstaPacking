import { box, rad, issue, project, type P } from "./model";
export function download(blob: Blob, name: string) {
  let link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
async function load(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}
export async function photo(file: File) {
  let src = await new Promise<string>((resolve, reject) => {
    let reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  let img = await load(src),
    r = img.width / img.height,
    canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(Math.min(512, 512 * r)));
  canvas.height = Math.max(1, Math.round(Math.min(512, 512 / r)));
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return {
    src,
    thumb: canvas.toDataURL("image/webp", 0.88),
    r,
    name: file.name,
  };
}
export async function render(p: P, photos: boolean, format: string) {
  const bad = issue(p);
  if (bad) throw Error(bad);
  let canvas = document.createElement("canvas");
  canvas.width = p.w;
  canvas.height = p.h;
  let c = canvas.getContext("2d")!;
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
      c.drawImage(await load(pic.src), b.x, b.y, b.width, b.height);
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
    canvas.toBlob(resolve, "image/" + format, 0.96),
  );
  if (!blob) throw Error("Image too large");
  download(blob, p.name + "." + format);
}
export function parse(raw: string): P {
  const p = JSON.parse(raw),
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
        ![a.src, a.thumb].every(
          (s) =>
            typeof s === "string" &&
            /^data:image\/(png|jpeg|webp|gif|avif);base64,/.test(s),
        ) ||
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
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    },
  );
}
