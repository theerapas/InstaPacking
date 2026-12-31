import { chromium } from "playwright";
import { preview } from "vite";
import { verify } from "../frontend/solver/certificate.ts";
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
  await shot("welcome");
  await click("Packing Lab");
  await page.getByLabel("Workers").selectOption("2");
  await page.getByLabel("Next seed").fill("13");
  await click("Start search");
  await page.getByText(/Completed trials\s+[1-9]/).waitFor();
  await click("Pause search");
  await shot("lab");
  const [d] = await Promise.all([
    page.waitForEvent("download"),
    click("Export certificate"),
  ]);
  const v = verify(readFileSync(await d.path(), "utf8"));
  assert.ok(v.side < 5);
  await page.locator('input[accept=".pack"]').setInputFiles("examples/example-17.pack");
  await page.getByText(/Verified file/).waitFor();
  await shot("native-best");
  const seed = await page.getByLabel("Next seed").inputValue();
  await page.reload();
  await click("Packing Lab");
  assert.equal(await page.getByLabel("Next seed").inputValue(), seed);
  await page.getByLabel("Start with unusual layouts").check();
  await click("Start search");
  await page.waitForFunction(
    (old) => document.querySelector("input[type=number]").value !== old,
    seed,
  );
  await click("Pause search");
  await shot("lab-pattern");
  await click("Back to projects");
  await click("Advanced editor");
  await page.getByLabel("Frames", { exact: true }).fill("17");
  await click("Square");
  await click("Create");
  await page.getByText(/Best layout applied/).waitFor();
  console.log(await page.locator("footer").innerText());
  await click("Optimize");
  await page.getByRole("spinbutton", { name: "W", exact: true }).click();
  await page.getByText(/Search interrupted/).waitFor();
  await page.getByText("Saved locally").waitFor();
  await page.reload();
  await page.getByRole("button", { name: /Resume / }).click();
  assert.equal(await page.locator("[data-frame]").count(), 17);
  assert.deepEqual(errors, []);
  console.log("Lab and welcome journeys passed");
} finally {
  await shot("lab-end");
  await browser.close();
  server.httpServer.close();
}
