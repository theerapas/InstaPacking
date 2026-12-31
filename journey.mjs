import { chromium } from "playwright";
import { preview } from "vite";
const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(6000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const check = (ok, label) => {
  console.log(ok ? "PASS" : "FAIL", label);
  if (!ok) errors.push(label);
};
const b = (name) => page.getByRole("button", { name, exact: true }).first();
const click = (name) => b(name).click();
const loc = (s) => page.locator(s);
const shot = (name) =>
  page.screenshot({ path: "screens/journey-" + name + ".png" });
const number = (name) => page.getByRole("spinbutton", { name, exact: true });
const project = async (n) => {
  await click("File");
  await click("New project");
  await number("Frames").fill(String(n));
  await number("Frames").press("Enter");
  await click("Create");
};
const upload = async (files) => {
  await loc("input[multiple]").setInputFiles(files);
  await page.waitForTimeout(400);
};
const status = () => loc("footer").innerText();
const drag = async (target, x, y, shift = false) => {
  const r = await target.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  if (shift) await page.keyboard.down("Shift");
  await page.mouse.down();
  await page.mouse.move(r.x + r.width / 2 + x, r.y + r.height / 2 + y, {
    steps: 5,
  });
  await page.mouse.up();
  if (shift) await page.keyboard.up("Shift");
};
try {
  await page.goto(server.resolvedUrls.local[0]);
  await click("Advanced editor");
  await page.getByLabel("Automatically optimize").uncheck();
  await click("Create");
  await page.getByText("Saved locally").waitFor();
  await shot("initial");
  await click("Photos");
  check(await b("Export").isDisabled(), "Empty photo export blocked upfront");
  await click("Wireframe");
  await project(3);
  await drag(loc('rect[cursor="nwse-resize"]').first(), -10, -3, true);
  check(
    Number(await number("W").inputValue()) < 632 &&
      (await number("W").inputValue()) === (await number("H").inputValue()),
    "Shift resize preserves aspect",
  );
  await project(3);
  await upload([
    { name: "bad.png", mimeType: "image/png", buffer: Buffer.from("broken") },
  ]);
  check((await loc(".film").count()) === 0, "Broken import stays in wireframe");
  const files = await page.evaluate(() =>
    ["#e00", "#0c0", "#00f"].map((color) => {
      const canvas = document.createElement("canvas");
      canvas.width = 400;
      canvas.height = 100;
      const c = canvas.getContext("2d");
      c.fillStyle = color;
      c.fillRect(0, 0, 400, 100);
      return canvas.toDataURL().split(",")[1];
    }),
  );
  const photos = files.map((s, i) => ({
    name: i + ".png",
    mimeType: "image/png",
    buffer: Buffer.from(s, "base64"),
  }));
  await upload(photos.slice(0, 2));
  check(
    (await b("Export").isDisabled()) &&
      /1 (empty|missing|unfilled)/i.test(await status()),
    "Missing assignment count visible",
  );
  await upload(photos.slice(2));
  await shot("photos");
  check(
    (await loc(".stage").boundingBox()).height >= 400,
    "Editing area uses idle analysis space",
  );
  await loc("#layer1 button").first().click();
  await page.getByTitle("Toggle lock").nth(1).click();
  await page.getByLabel("Frame shape").selectOption("Original");
  await page.getByTitle("Toggle lock").nth(1).click();
  await click("Optimize");
  await page.getByText(/Best layout applied/).waitFor();
  check(
    Math.abs(
      Number(await number("W").inputValue()) /
        Number(await number("H").inputValue()) -
        4,
    ) < 0.01,
    "Unlock reapplies Original ratio",
  );
  await page.getByLabel("Frame shape").selectOption("Square");
  await click("Optimize");
  await page.getByText(/Best layout applied/).waitFor();
  await loc("#layer0 button").first().click();
  await page.getByTitle("Crop", { exact: true }).first().click();
  const first = loc('[data-frame="1"]');
  const image = first.locator("image");
  const start = (await image.boundingBox()).x;
  await drag(first.locator("rect").nth(1), 10, 0);
  const delta = (await image.boundingBox()).x - start;
  check(
    Math.abs(delta - 10) < 2,
    "Crop follows pointer 10px, observed " + delta,
  );
  await click("Wireframe");
  check(
    (await loc('[title="Move"].on').count()) === 1,
    "Exit crop in wireframe",
  );
  await click("Photos");
  await page.getByText("Saved locally").waitFor();
  await page.reload();
  await page.getByRole("button", { name: /Resume / }).click();
  await page.getByText("Recovered local project").waitFor();
  check((await loc(".film").count()) === 1, "Reload retains photo mode");
  await project(74);
  await click("Optimize");
  await page.getByText(/Best layout applied/).waitFor();
  await click("Search Graph");
  await loc("#node1").click();
  await click("File");
  check(
    await loc(".menu").getByText("Export", { exact: true }).isDisabled(),
    "Preview cannot export different layout from File menu",
  );
  check(
    await page.getByTitle("Toggle lock").first().isDisabled(),
    "Preview protects original locks",
  );
  await page.keyboard.press("Escape");
  await page.getByTitle("Solver settings").click();
  await loc("article").getByLabel("Iterations").fill("1000");
  await loc("article").getByLabel("Iterations").press("Enter");
  await click("Close");
  await click("Optimize");
  await click("Pause");
  await click("Stop");
  check(!/Searching/.test(await status()), "Stop clears searching status");
  await page.setViewportSize({ width: 900, height: 650 });
  await shot("narrow");
  check(
    (await loc(".stage").boundingBox()).width >= 300,
    "Practical canvas on narrow desktop",
  );
  await page.setViewportSize({ width: 1280, height: 720 });
  await project(4);
  await page.getByTitle("Add frame").click();
  check(
    Number(await number("W").inputValue()) < 700,
    "Adding a frame starts at a comparable size",
  );
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+Shift+Z");
  check((await loc("[data-frame]").count()) === 5, "Ctrl+Shift+Z redo");
  console.log(errors);
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
  server.httpServer.close();
}
