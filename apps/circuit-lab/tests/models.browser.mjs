// Run after npm run offline, with Playwright available to Node and Chrome installed.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)("playwright");
const file = new URL("../../../dist/Primer%20Suite/circuit-lab/index.html", import.meta.url);
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    colorScheme: "light",
    acceptDownloads: true,
  });
  await page.context().setOffline(true);
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url());
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const label = (name) => page.getByLabel(name, { exact: true });
  const toggle = label("Additional parameters");
  const modal = page.getByRole("dialog", { name: "Component model for C1" });
  const field = (name) => modal.getByLabel(name, { exact: true });
  const download = async (name) => {
    const [dl] = await Promise.all([page.waitForEvent("download"), button(name).click()]);
    return readFile(await dl.path(), "utf8");
  };
  await page.goto(file.href);
  await toggle.waitFor();
  assert.equal(await toggle.isChecked(), false);
  assert.equal(await label("ESR").count(), 0);
  await toggle.check();
  await button("Tune & compare").click();
  await button("EEUFM1E471").click();
  assert.equal(await field("Capacitance").inputValue(), "470");
  await button("Specs").click();
  assert.equal(await field("Specification reference").inputValue(), "EEUFR1E471B");
  await button("Differences · 2").click();
  assert.equal(await modal.locator("tbody tr").count(), 2);
  await button("Plot comparison").click();
  assert.equal(await field("Comparison baseline").inputValue(), "EEUFR1E471B");
  await button("Plot difference").click();
  await button("Part curve").click();
  const slider = field("ESR fine adjustment");
  await slider.press("ArrowRight");
  await page.waitForFunction(() => Number(document.querySelector("dialog[open] input[aria-label=ESR]").value) > 0.026);
  await button("Reset ESR").click();
  assert.equal(await field("ESR").inputValue(), "0.026");
  await button("Cancel").click();
  assert.equal(await label("Capacitance").inputValue(), "220");
  await button("Tune & compare").click();
  await button("EEUFR1E471B").click();
  await field("Voltage limit").fill("10");
  await button("Review 1 limit ↓").click();
  await button("My presets").click();
  await label("Preset name").fill("Sample cap");
  await button("Save preset").click();
  await button("Apply model").click();
  await page.locator(".mc-alert").waitFor();
  assert.equal(await label("Capacitance").inputValue(), "470");
  await button("Undo").click();
  assert.equal(await label("Capacitance").inputValue(), "220");
  await button("Redo").click();
  await toggle.uncheck();
  assert.equal(await label("ESR").count(), 0);
  await page.reload();
  await toggle.check();
  assert.equal(await label("ESR").inputValue(), "0.043");
  await button("Circuit models").click();
  const report = await download("Export CSV ↓");
  assert.match(report, /EEUFR1E471B/);
  assert.match(report, /OVER Peak voltage/);
  await button("Done").click();
  await button("Projects").click();
  const fileData = JSON.parse(await download("Download JSON")).design;
  assert.equal(fileData.parts.filter((p) => p.advanced?.enabled).length, 1);
  assert.equal(fileData.parts.find((p) => p.id === "C1").advanced.values.volt, 10);
  await button("Close projects").click();
  await page.setViewportSize({ width: 375, height: 740 });
  await button("Tune & compare").click();
  await modal.locator(".mc-mobile-tools button").last().click();
  await button("Part curve").click();
  assert.equal(await modal.evaluate((e) => e.scrollWidth <= e.clientWidth), true);
  await button("Cancel").click();
  assert.deepEqual(errors, []);
  console.log("Circuit Lab component models passed offline in Chrome");
} finally {
  await browser.close();
}
