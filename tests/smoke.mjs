import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
  headless: true,
});
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (e) => {
  if (e.type() === "error") console.log(e.text());
});
page.setDefaultTimeout(15000);
const b = (name) => page.getByRole("button", { name, exact: true }).first();
const click = (name) => b(name).click();
const shot = (name) => page.screenshot({ path: "screens/" + name + ".png" });
const field = async (label, v) => {
  let input = page.getByRole("spinbutton", { name: label, exact: true });
  await input.fill(String(v));
  await input.press("Enter");
};
const solve = async () => {
  await click("Optimize");
  await page.waitForSelector('footer:has-text("Best layout applied")');
};
const save = async () => {
  await click("File");
  const [d] = await Promise.all([
    page.waitForEvent("download"),
    click("Save project"),
  ]);
  return JSON.parse(await fs.readFile(await d.path(), "utf8"));
};
try {
  await page.goto(server.resolvedUrls.local[0]);
  await click("Advanced editor");
  await page.getByLabel("Automatically optimize").uncheck();
  await click("Create");
  await page.getByText("Saved locally").waitFor();
  await shot("start");
  assert.equal(await page.locator("[data-frame]").count(), 74);
  await page
    .locator("#layer1 button")
    .first()
    .click({ modifiers: ["Shift"] });
  await page
    .locator("#layer2 button")
    .first()
    .click({ modifiers: ["Shift"] });
  await field("W", 300);
  await field("H", 300);
  await solve();
  const p = await save();
  assert.ok(p.fs.slice(0, 3).every((f) => f.w === 300 && f.h === 300));
  await shot("packed");
  await click("Search Graph");
  await page.locator("#node1").click();
  await shot("graph");
  await click("Restore");
  await click("File");
  await click("New project");
  await field("Frames", 3);
  await click("Create");
  const buf = await page.evaluate(() => {
    let c = document.createElement("canvas");
    c.width = 50;
    c.height = 30;
    let ctx = c.getContext("2d");
    ctx.fillStyle = "red";
    ctx.fillRect(0, 0, 50, 30);
    return c.toDataURL().split(",")[1];
  });
  await page.locator("input[multiple]").setInputFiles(
    [1, 2, 3].map((i) => ({
      name: i + ".png",
      mimeType: "image/png",
      buffer: Buffer.from(buf, "base64"),
    })),
  );
  await page.locator(".film img").first().waitFor();
  await shot("photos");
  const [d] = await Promise.all([
    page.waitForEvent("download"),
    click("Export"),
  ]);
  let png = await fs.readFile(await d.path());
  assert.equal(png.readUInt32BE(16), 1080);
  assert.equal(png.readUInt32BE(20), 1920);
  await page.getByText("Saved locally").waitFor();
  await page.reload();
  await page.getByRole("button", { name: /Resume / }).click();
  await page.getByText("Recovered local project").waitFor();
  assert.equal((await save()).pics.length, 3);
  await click("File");
  await click("New project");
  await field("Frames", 74);
  await click("Create");
  await page.locator("summary").filter({ hasText: "Solver" }).click();
  await page.getByLabel("Strategy").selectOption("Diamond");
  await field("Iterations", 24);
  await solve();
  const tilted = await save();
  assert.ok(tilted.fs.some((f) => f.angle === 45));
  console.log("Diamond side", tilted.fs[0].w);
  await click("Convergence");
  await shot("diamond");
  await page.locator("input[multiple]").setInputFiles(
    Array.from({ length: 74 }, (_, i) => ({
      name: i + ".png",
      mimeType: "image/png",
      buffer: Buffer.from(buf, "base64"),
    })),
  );
  await page.locator(".film img").nth(73).waitFor();
  assert.equal((await save()).fs.filter((f) => f.pic >= 0).length, 74);
  const [full] = await Promise.all([
    page.waitForEvent("download"),
    click("Export"),
  ]);
  const original = await fs.readFile(await full.path());
  assert.equal(original.readUInt32BE(20), 1920);
  await page.locator('input[accept*="instapacking"]').setInputFiles({
    name: "restore.instapacking",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(p)),
  });
  await page.getByText("Frame 01", { exact: true }).first().waitFor();
  assert.deepEqual((await save()).fs, p.fs);
  await field("W", 4000);
  await click("Optimize");
  await page.getByText(/No valid fit/).waitFor();
  assert.equal(await b("Export").isDisabled(), true);
  await page.keyboard.press("Control+z");
  assert.equal((await save()).fs[0].w, 300);
  for (const count of [17, 300]) {
    await click("File");
    await click("New project");
    await field("Frames", count);
    await click("Square");
    await click("Create");
    const settings = page.locator("summary").filter({ hasText: "Solver" });
    if (!(await page.getByLabel("Strategy").isVisible()))
      await settings.click();
    await page
      .getByLabel("Strategy")
      .selectOption(count === 17 ? "Diamond" : "Hybrid");
    await field("Iterations", count === 17 ? 12 : 4);
    await solve();
    const result = await save();
    assert.equal(result.fs.length, count);
    assert.ok(result.fs.every((f) => f.w > 1));
    if (count === 17) {
      assert.ok(result.fs.some((f) => f.angle === 45));
      await shot("seventeen");
    }
    console.log(count, "frames, width", result.fs[0].w);
  }
  await click("File");
  await click("New project");
  await field("Frames", 17);
  await click("Create");
  await page.getByLabel("Auto rotation").selectOption("Free");
  await field("Iterations", 80);
  await solve();
  const seeded = await save();
  await page.keyboard.press("Control+z");
  await solve();
  assert.deepEqual((await save()).fs, seeded.fs);
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  console.log(
    await page
      .locator("footer")
      .innerText({ timeout: 1000 })
      .catch(() => ""),
    errors,
  );
  await shot("end");
  await browser.close();
  server.httpServer.close();
}
