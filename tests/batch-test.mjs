import { chromium } from "playwright";
import { preview } from "vite";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const folder = process.argv[2];
if (!folder) throw Error("Provide an image folder");
const files = readdirSync(folder)
  .filter((n) => /\.(jpe?g|png|heic|heif|avif|webp|gif)$/i.test(n))
  .map((n) => resolve(folder, n));
assert.ok(files.length > 0 && files.length <= 300);
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto(server.resolvedUrls.local[0]);
  await click("New layout");
  await page.getByLabel("How many pictures?").fill(String(files.length));
  for (const button of [
    "Continue →",
    "Generate layouts →",
    "Use layout → Photos",
  ])
    await click(button);
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    click("Import photos"),
  ]);
  await chooser.setFiles(files);
  console.log("Import started");
  const status = page.getByRole("status");
  await status.filter({ hasText: /skipped/ }).waitFor({ timeout: 600000 });
  console.log(await status.textContent());
  if (await page.locator(".failures").count())
    console.log(
      await page
        .locator(".failures div")
        .evaluateAll((nodes) => [
          ...new Set(nodes.map((n) => n.textContent.split(" — ").pop())),
        ]),
    );
  assert.equal(await page.locator(".film img").count(), files.length);
  await click("Review export →");
  async function save(label) {
    const [d] = await Promise.all([
      page.waitForEvent("download", { timeout: 180000 }),
      click(label),
    ]);
    return await d.path();
  }
  const png = readFileSync(await save("Download image"));
  assert.equal(png.readUInt32BE(20), 1920);
  console.log("PNG export passed");
  const project = await save("Save project");
  console.log("Project saved");
  await page.reload();
  const [open] = await Promise.all([
    page.waitForEvent("filechooser"),
    click("Open project"),
  ]);
  await open.setFiles(project);
  await page.locator("[data-frame]").first().waitFor({ timeout: 180000 });
  await click("Guided steps");
  await click("Generate layouts →");
  await click("Keep previous layout");
  await page
    .getByText(files.length + " of " + files.length + " filled")
    .waitFor();
  console.log("Export and reload passed");
} finally {
  await browser.close();
  server.httpServer.close();
}
