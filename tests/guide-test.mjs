import { verify } from "../frontend/solver/certificate.ts";
import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(10000);
const click = (name) =>
  page.getByRole("button", { name, exact: true }).first().click();
const shot = (name) => page.screenshot({ path: "screens/" + name + ".png" });
try {
  await page.goto(server.resolvedUrls.local[0]);
  await page.getByText("Start a project").waitFor();
  assert.equal(await page.locator("[data-frame]").count(), 0);

  await click("New layout");
  await shot("setup");
  await page.getByLabel("How many pictures?").fill("17");
  await click("Square · 1:1");
  await click("Continue →");
  await shot("rules");
  await click("Generate layouts →");
  await page.locator(".ideas button").nth(2).waitFor();
  await click("Pause");
  await click("Wildest");
  await shot("guided");
  await page.getByText("Compare packing").click();
  await page.getByText(/Reference score/).waitFor();
  for (const t of ["Progress", "Algorithms", "Layout map", "Search graph"])
    await click(t);
  await page.locator(".guidedSearch aside>svg circle").last().click();
  await shot("ancestry");
  await click("Ideas");
  await click("Use layout → Photos");
  const samples = await page.evaluate(() =>
    Array.from({ length: 17 }, (_, i) => {
      const c = document.createElement("canvas");
      c.width = 96;
      c.height = 64;
      const b = c.getContext("2d");
      b.fillStyle = "hsl(" + i * 57 + " 46% 35%)";
      b.fillRect(0, 0, 96, 64);
      b.fillStyle = "white";
      b.font = "18px sans-serif";
      b.fillText(String(i + 1), 39, 37);
      return c.toDataURL().split(",")[1];
    }),
  );
  await page.locator("input[multiple]").setInputFiles(
    samples.map((data, i) => ({
      name: i + ".png",
      mimeType: "image/png",
      buffer: Buffer.from(data, "base64"),
    })),
  );
  await page.locator(".film img").nth(16).waitFor();

  await click("Shuffle photos");
  await shot("add");
  await click("Review export →");
  await shot("review");
  async function save(label) {
    const [d] = await Promise.all([
      page.waitForEvent("download"),
      click(label),
    ]);
    return readFileSync(await d.path());
  }
  assert.equal((await save("Download image")).readUInt32BE(16), 1080);
  assert.equal(JSON.parse(await save("Save coordinates")).frames.length, 17);
  assert.equal(
    verify((await save("Verify & save certificate")).toString()).n,
    17,
  );
  await click("3 · Generate");
  await page.locator(".ideas button").first().waitFor();
  await click("Use layout → Photos");
  await page.locator(".film img").nth(16).waitFor();
  await click("2 · Constraints");
  await page.getByLabel("Exact size").check();
  await page.getByLabel("Width (px)").fill("200");
  await page.getByLabel("Height (px)").fill("170");
  await click("Generate layouts →");
  await click("Use layout → Photos");
  await click("Review export →");
  const f = JSON.parse(await save("Save coordinates")).frames[0];
  assert.equal(f.w, 200);
  assert.equal(f.h, 170);
  await click("1 · Project");
  await page.getByLabel("How many pictures?").fill("74");
  await click("Story · 9:16");
  await click("Continue →");
  await click("Generate layouts →");
  await page.locator(".ideas button").nth(3).waitFor();
  await click("Densest");
  await click("Wildest");
  await click("Recommended");
  await shot("guided-story");
  await click("Use layout → Photos");
  await page
    .locator("input[multiple]")
    .setInputFiles(
      Array.from({ length: 57 }, (_, i) => ({
        name: "test" + i + ".png",
        mimeType: "image/png",
        buffer: Buffer.from(samples[i % 17], "base64"),
      })),
    );
  await click("Review export →");
  const png = await save("Download image");
  assert.equal(png.readUInt32BE(16), 1080);
  assert.equal(png.readUInt32BE(20), 1920);
  await page.getByLabel("Format").selectOption("jpeg");
  await page.getByLabel("Resolution").selectOption("0.5");
  assert.equal((await save("Download image")).readUInt16BE(0), 0xffd8);
  await click("Advanced editor");
  await click("Guided steps");
  await page.getByText("Any special requests?").waitFor();
  assert.deepEqual(errors, []);
  console.log("Guided steps passed");
} finally {
  await shot("guide-end");
  await browser.close();
  server.httpServer.close();
}
