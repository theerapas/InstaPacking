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

  await click("Advanced editor");
  await page.getByLabel("Automatically optimize").uncheck();
  await page.getByLabel("Frames", { exact: true }).fill("53");
  await click("Square");
  await click("Create");
  await click("Explore");
  await click("Allow tilts for wilder layouts");
  await page.getByLabel("Style").selectOption("Diagonal");
  await click("Generate layouts");
  await page.locator(".ideas button").first().waitFor();
  await page.getByText("Generate more", { exact: true }).waitFor();
  await shot("diagonal");
  await click("Layout map");
  await page.locator(".heat button:enabled").last().click();
  await shot("map");
  await click("Ideas");
  await click("More like this");
  await page.getByText("Generate more", { exact: true }).waitFor();
  await page.locator(".ideas button").first().click();
  await click("Use layout");
  assert.equal(await page.locator("[data-frame]").count(), 53);
  await page.keyboard.press("Control+z");
  await click("File");
  await click("New project");
  await page.getByLabel("Frames", { exact: true }).fill("74");
  await click("Story");
  await click("Create");
  await click("Explore");
  await click("Allow tilts for wilder layouts");
  await page.getByLabel("Minimum coverage").focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowLeft");
  await click("Generate layouts");
  await page.getByText("Generate more", { exact: true }).waitFor();
  await shot("weird");
  assert.equal(await page.locator(".ideas button").count(), 12);
  await click("Use layout");
  await shot("applied");
  const samples = await page.evaluate(() =>
    Array.from({ length: 74 }, (_, i) => {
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
  await page.locator(".film img").nth(73).waitFor();
  await click("Explore");
  await page.getByLabel("Style").selectOption("Chaos");
  await page.getByLabel("Minimum coverage").focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowLeft");
  await click("Generate layouts");
  await page.getByText("Generate more", { exact: true }).waitFor();
  await shot("chaos");
  assert.equal(await page.locator(".bigpic image").count(), 74);
  await click("Use layout");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    click("Export"),
  ]);
  const png = readFileSync(await download.path());
  assert.equal(png.readUInt32BE(16), 1080);
  assert.equal(png.readUInt32BE(20), 1920);
  await click("Explore");
  await page.getByLabel("Minimum coverage").press("End");
  await click("Generate layouts");
  await page.getByText("No matching layouts yet").waitFor();
  assert.ok(
    await page.getByRole("button", { name: "Use layout" }).isDisabled(),
  );
  await page.keyboard.press("Escape");
  assert.deepEqual(errors, []);
  console.log("Gallery passed");
} finally {
  await shot("gallery-end");
  await browser.close();
  server.httpServer.close();
}
