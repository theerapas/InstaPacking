import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
const page = await browser.newPage();
const client = await page.context().newCDPSession(page);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(30000);
const click = (name) =>
  page.getByRole("button", { name, exact: true }).first().click();
async function memory(label) {
  await client.send("HeapProfiler.collectGarbage");
  const { usedSize, backingStorageSize } = await client.send(
    "Runtime.getHeapUsage",
  );
  console.log(
    label,
    Math.round(usedSize / 1024),
    "KiB JS",
    Math.round(backingStorageSize / 1024),
    "KiB backing",
  );
}
async function downloadProject() {
  await click("File");
  const [d] = await Promise.all([
    page.waitForEvent("download"),
    click("Save project"),
  ]);
  return fs.readFile(await d.path());
}
async function save() {
  return JSON.parse(await downloadProject());
}
async function open(p) {
  await page.locator("input[accept*=instapacking]").setInputFiles({
    name: "test.instapacking",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(p)),
  });
  await page.getByText(p.name, { exact: true }).first().waitFor();
}
async function solve(p) {
  await open(p);
  await click("Optimize");
  await page.getByText(/Best layout applied|No valid fit/).waitFor();
  console.log(p.name, await page.locator("footer").innerText());
}
try {
  await page.goto(server.resolvedUrls.local[0]);
  await click("Advanced editor");
  await page.getByLabel("Automatically optimize").uncheck();
  await click("Create");
  await page.getByText("Saved locally").waitFor();
  const base = await save();
  const diagonal = {
    ...base,
    name: "Diagonal fit",
    w: 1100,
    h: 1100,
    steps: 32,
    rotation: "Free",
    fs: [{ ...base.fs[0], w: 1260, h: 270, fixed: true }],
  };
  await solve(diagonal);
  const result = await save();
  console.log("angle", result.fs[0].angle);
  await page.getByTitle("Solver settings").click();
  const stall = page.locator("article").getByLabel("Stall steps (0 disables)");
  await stall.fill("0");
  await stall.press("Enter");
  await click("Close");
  await solve({ ...base, name: "Story trace", steps: 400, rotation: "Free" });
  await memory("74 frames after 400 steps");
  await open({ ...base, name: "Photo batch", fs: base.fs.slice(0, 12) });
  await page.getByText("Saved locally").waitFor();
  await memory("Before import");
  const files = [];
  for (let i = 0; i < 12; i++) {
    const bytes = await page.evaluate((seed) => {
      let c = document.createElement("canvas");
      c.width = 1600;
      c.height = 1200;
      let ctx = c.getContext("2d"),
        pixels = ctx.createImageData(c.width, c.height);
      for (let i = 0; i < pixels.data.length; i += 4) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        pixels.data[i] = seed >>> 24;
        pixels.data[i + 1] = (seed >>> 16) & 255;
        pixels.data[i + 2] = seed & 255;
        pixels.data[i + 3] = 255;
      }
      ctx.putImageData(pixels, 0, 0);
      return c.toDataURL("image/jpeg", 0.85).split(",")[1];
    }, i + 1);
    files.push({
      name: i + ".jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from(bytes, "base64"),
    });
  }
  await page.locator("input[multiple]").setInputFiles(files);
  await page.locator(".film img").nth(11).waitFor();
  await page.getByText("Saved locally").waitFor();
  await memory("After import");
  const raw = await downloadProject();
  const saved = JSON.parse(raw);
  for (let i = 0; i < files.length; i++)
    assert.ok(
      files[i].buffer.equals(
        Buffer.from(saved.pics[i].src.split(",")[1], "base64"),
      ),
    );
  await page.reload();
  await page.getByRole("button", { name: /Resume / }).click();
  await page.getByText("Recovered local project").waitFor();
  await memory("Recovered");
  assert.deepEqual((await save()).pics, saved.pics);
  await page.locator("input[accept*=instapacking]").setInputFiles({
    name: "batch.instapacking",
    mimeType: "application/json",
    buffer: raw,
  });
  await page
    .getByText("Wireframe", { exact: true })
    .locator("..")
    .locator("button.on")
    .filter({ hasText: "Wireframe" })
    .waitFor();
  assert.deepEqual((await save()).pics, saved.pics);
  await open({ ...saved, name: "Reopened" });
  await click("Photos");
  const [d] = await Promise.all([
    page.waitForEvent("download"),
    click("Export"),
  ]);
  assert.ok((await fs.stat(await d.path())).size > 10000);
  assert.deepEqual(errors, []);
  assert.ok(Math.abs(Math.abs(result.fs[0].angle) - 45) < 0.3);
  await open({ ...result, name: "Tighten angle" });
  await page.locator("summary").filter({ hasText: "Solver" }).click();
  await page.getByLabel("Auto rotation").selectOption("Limited");
  await click("Optimize");
  const outcome = page.getByText(/Best layout applied|No valid fit/);
  await outcome.waitFor();
  console.log("Switch Free to ±15°:", await outcome.innerText());
  assert.match(await outcome.innerText(), /No valid fit/);
  assert.deepEqual((await save()).fs, result.fs);
  await page.getByLabel("Auto rotation").selectOption("Free");
  await click("Optimize");
  await page.getByText(/Best layout applied/).waitFor();
  await page.screenshot({ path: "screens/rotation.png" });
  const [wire] = await Promise.all([
    page.waitForEvent("download"),
    click("Export"),
  ]);
  const pixels = await page.evaluate(
    async (png) => {
      const bitmap = await createImageBitmap(
        await (await fetch("data:image/png;base64," + png)).blob(),
      );
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const c = canvas.getContext("2d");
      c.drawImage(bitmap, 0, 0);
      const ink = (x, y) =>
        c.getImageData(x, y, 12, 12).data.some((v) => v < 180);
      return [bitmap.width, bitmap.height, ink(194, 4), ink(4, 4)];
    },
    (await fs.readFile(await wire.path())).toString("base64"),
  );
  assert.deepEqual(pixels, [1100, 1100, true, false]);
} finally {
  await browser.close();
  server.httpServer.close();
}
