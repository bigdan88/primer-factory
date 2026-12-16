// Run with Chrome and Playwright after npm run offline, or pass the root of
// the bundled gallery over HTTP to exercise same-origin workspace storage.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = process.argv[2]
  ? new URL(process.argv[2])
  : new URL("../../../dist/Primer%20Suite/", import.meta.url);
const offline = root.protocol === "file:";
const circuit = new URL("circuit-lab/index.html", root);
const layout = new URL("pcb-design-lab/index.html", root);
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: "light",
    acceptDownloads: true,
  });
  const page = await context.newPage();
  if (offline) await page.context().setOffline(true);
  const issues = [];
  page.on("pageerror", (e) => issues.push(e.message));
  page.on("request", (r) => {
    if (offline && /^https?:/.test(r.url())) issues.push(r.url());
  });
  page.setDefaultTimeout(8000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const label = (name) => page.getByLabel(name, { exact: true });
  const step = async (name) => button(name).click();
  const part = (id) => page.locator('[data-part="' + id + '"]');
  const pad = (id) => page.locator('[data-pad="' + id + '"]');
  const file = async (name) => {
    const [dl] = await Promise.all([page.waitForEvent("download"), step(name)]);
    return readFile(await dl.path(), "utf8");
  };
  const attach = (input, buffer) =>
    input.setInputFiles({ name: "example.json", mimeType: "application/json", buffer: Buffer.from(buffer) });
  const expectComplete = async () => {
    await page.locator(".percent").getByText("100%", { exact: true }).waitFor();
    assert.equal(await page.locator(".checks .problem").count(), 0);
    assert.equal(await button("Auto-route").isDisabled(), true);
  };
  await page.goto(circuit.href);
  await label("Additional parameters").check();
  await label("Suggested part").selectOption("EEUFM1E471");
  await step("Design PCB");
  assert.equal(await part("C1").getAttribute("data-mpn"), "EEUFM1E471");
  assert.equal(await part("C1").getAttribute("aria-pressed"), "true");
  await page.getByRole("img", { name: "Simulated voltage waveform" }).waitFor();
  await step("Auto-route");
  await expectComplete();
  await label("Snap grid").selectOption("0.25");
  const x = label("C1 X position (mm)");
  const before = Number(await x.inputValue());
  await x.fill(String(before + 0.25));
  await x.press("Enter");
  assert.equal(Number(await x.inputValue()), before + 0.25);
  await expectComplete();
  await step("Lock placement");
  assert.ok(await x.isDisabled());
  await step("BOM");
  await label("Search bill of materials").fill("Panasonic");
  assert.equal(await page.locator(".pcb-bill tbody tr").count(), 1);
  assert.match(await file("Export parts CSV ↓"), /Panasonic,EEUFM1E471,Radial/);
  assert.match(await file("Pin map CSV ↓"), /C1,1,\+,C1.0,Both/);
  await step("Close BOM");
  await step("3D board");
  await step("Bottom");
  await step("Copper");
  await page.locator(".webgl canvas").waitFor();
  await step("2D layout");
  await step("Schematic");
  await step("Open PCB");
  assert.equal(await label("Snap grid").inputValue(), "0.25");
  await step("Undo");
  assert.ok(await x.isEnabled());
  await step("Undo");
  assert.equal(+(await x.inputValue()), before);
  await step("Redo");
  await step("Redo");
  await step("Show on schematic");
  await label("Capacitance").fill("500");
  await step("Projects");
  const pendingProject = await file("Download JSON");
  await step("Close projects");
  await step("Update PCB");
  const plan = page.getByRole("dialog", { name: "Review PCB changes" });
  assert.match(await plan.locator(".diff-totals").textContent(), /6Traces kept0Traces to remove/);
  await step("Cancel");
  await step("Update PCB");
  await step("Apply & open PCB →");
  await expectComplete();
  assert.equal(+(await x.inputValue()), before + 0.25);
  assert.ok(await x.isDisabled());
  assert.equal(await part("C1").getAttribute("data-mpn"), null);
  await step("Undo update");
  await page.keyboard.press("Control+z");
  await step("Open PCB");
  assert.equal(await part("C1").getAttribute("data-mpn"), "EEUFM1E471");
  await expectComplete();
  await step("Files");
  const boardFile = await file("Save layout");
  const snapshot = JSON.parse(boardFile);
  assert.equal(snapshot.board.routes.length, 6);
  assert.ok(!boardFile.includes("layoutKey"));
  await step("Close files");
  await page.reload();
  await step("Open PCB");
  await expectComplete();
  assert.ok(await x.isDisabled());
  await step("Schematic");
  await step("Projects");
  const projectFile = await file("Download JSON");
  assert.deepEqual(JSON.parse(projectFile).layout.board.routes, snapshot.board.routes);
  await step("Copy link");
  assert.match(await label("Share link").inputValue(), /#circuit=/);
  await label("Include PCB in link").check();
  await step("Copy link");
  const projectLink = await label("Share link").inputValue();
  assert.match(projectLink, /#layout=.+&view=pcb$/);
  await step("Close projects");
  const copy = await context.newPage();
  copy.on("pageerror", (e) => issues.push(e.message));
  copy.setDefaultTimeout(8000);
  await copy.goto(projectLink);
  await copy.locator(".percent").getByText("100%", { exact: true }).waitFor();
  assert.ok(await copy.getByLabel("C1 X position (mm)").isDisabled());
  await copy.getByRole("button", { name: "Clear traces", exact: true }).click();
  await copy.locator(".percent").getByText("0%", { exact: true }).waitFor();
  await copy.reload();
  await copy.locator(".percent").getByText("0%", { exact: true }).waitFor();
  await copy.close();
  await step("Open PCB");
  await expectComplete();
  await step("Schematic");
  await step("Projects");
  const remove = page.getByRole("button", { name: /Remove saved layout/ }).first();
  page.once("dialog", (dialog) => dialog.accept());
  await remove.click();
  assert.equal(await remove.count(), 0);
  await step("Close projects");
  console.log("Verified opt-in model, placement history, 3D, BOM, change review and backups");

  await label("Example circuit").selectOption({ label: "MOSFET switch" });
  await step("Design PCB");
  await step("Auto-route");
  await step("Edit model →");
  assert.equal(await label("Comparison baseline").inputValue(), "before");
  await step("2N7000TA");
  await step("Review PCB change");
  assert.match(await plan.innerText(), /3 open connections/);
  await label("Try to reroute affected traces").check();
  assert.match(await plan.innerText(), /3 traces rerouted/);
  await step("Update schematic & PCB");
  await expectComplete();
  assert.equal(await part("M1").getAttribute("data-mpn"), "2N7000TA");
  await button("Locate net GATE").first().press("Enter");
  await step("Show net on schematic →");
  await page.locator(".cross-probe").filter({ hasText: "GATE" }).waitFor();
  assert.ok((await page.locator('.lead[data-traced="true"]').count()) > 0);
  await step("Show net on PCB →");
  await step("Plot voltage on B");
  assert.equal(await label("Channel B").locator("option:checked").innerText(), "GATE");
  await page.keyboard.press("Escape");
  await step("Inspect net");
  const wire = button("Inspect wire M1.0 to R2.1").locator("path").first();
  const point = await wire.evaluate((path) => {
    const p = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM());
    return { x: p.x, y: p.y };
  });
  await page.mouse.click(point.x, point.y);
  await step("Show net on PCB →");
  assert.match(await page.locator(".inspect .readout").textContent(), /DRAIN/);
  await step("Schematic");
  await step("Open PCB");
  await step("Files");
  await attach(label("Open JSON"), boardFile);
  await part("C1").waitFor();
  await expectComplete();
  await step("Schematic");
  await label("Example circuit").selectOption({ label: "LED indicator" });
  await step("Design PCB");
  await step("Auto-route");
  const land = pad("R1.0");
  assert.equal(await land.getAttribute("data-mount"), "smd");
  const box = await land.boundingBox();
  const sx = box.x + box.width / 2,
    sy = box.y + box.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx, sy + 45, { steps: 10 });
  await page.mouse.up();
  await page.waitForFunction(
    (y) => document.querySelector('[data-pad="R1.0"]').getBoundingClientRect().y > y + 22,
    box.y,
  );
  await expectComplete();
  await step("Clear traces");
  await step("Bottom");
  await land.click();
  assert.equal(await button("Top").getAttribute("aria-pressed"), "true");
  await pad("V1.0").click();
  assert.ok(await button("Swap layer").isDisabled());
  await step("Auto-route");
  await expectComplete();
  await button("Locate V1 on PCB").press("Enter");
  await step("Choose part →");
  assert.ok(await button("Review PCB change").isDisabled());
  await label("Enable additional parameters for V1").check();
  assert.ok(await button("Review PCB change").isEnabled());
  await step("Cancel");
  console.log("Verified in-board model comparison, selected-net cross-probing, drag and manual SMD routing");

  await page.goto(layout.href);
  if (!offline) {
    const menu = label("Choose board or challenge");
    const option = menu.locator('option[value^="board="]').filter({ hasText: "LED indicator" }).first();
    await menu.selectOption(await option.getAttribute("value"));
    await button("Schematic").waitFor();
    await expectComplete();
    // Two tabs on the same project should converge without echoing writes.
    const sibling = await context.newPage();
    sibling.setDefaultTimeout(6000);
    const second = (name) => sibling.getByRole("button", { name, exact: true });
    await sibling.goto(page.url());
    await second("Schematic").waitFor();
    await second("Clear traces").click();
    await page.locator(".percent").getByText("0%", { exact: true }).waitFor();
    await step("Auto-route");
    await sibling.locator(".percent").getByText("100%", { exact: true }).waitFor();
    await second("Schematic").click();
    await sibling.getByRole("button", { name: "Projects", exact: true }).click();
    const [snap] = await Promise.all([sibling.waitForEvent("download"), second("Download JSON").click()]);
    assert.equal(JSON.parse(await readFile(await snap.path(), "utf8")).layout.board.routes.length, 3);
    await second("Close projects").click();
    await second("Open PCB").click();
    await second("Locate LED1 on PCB").press("Enter");
    await second("Show on schematic").click();
    await sibling.getByLabel("Suggested part", { exact: true }).selectOption("WP7113QBC/D");
    await step("Update PCB");
    await step("Apply & open PCB →");
    await expectComplete();
    assert.equal(await part("LED1").getAttribute("data-mpn"), "WP7113QBC/D");
    await second("Open PCB").waitFor();
    await sibling.close();
    await step("Schematic");
    await step("Open PCB");
    await expectComplete();
    await page.goto(layout.href);
  }
  await step("Files");
  await attach(label("Open JSON"), pendingProject);
  await step("Update PCB");
  assert.match(await plan.locator(".diff-totals").textContent(), /6Traces kept0Traces to remove/);
  await step("Apply & open PCB →");
  assert.equal(await part("C1").getAttribute("data-mpn"), null);
  await expectComplete();
  await page.goto(layout.href);
  await step("Files");
  await attach(label("Open JSON"), projectFile);
  await part("C1").waitFor();
  await expectComplete();
  await button("Locate C1 on PCB").press("Enter");
  await step("Show on schematic");
  await step("Open PCB");
  assert.ok(await x.isDisabled());
  await expectComplete();
  await step("Schematic");
  await step("Projects");
  await attach(page.getByRole("dialog", { name: "Projects" }).getByLabel("Open JSON"), boardFile);
  await step("Open PCB");
  await expectComplete();
  assert.equal(+(await x.inputValue()), before + 0.25);
  for (const width of [320, 390, 768, 1024, 1366, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width));
  }
  if (offline) {
    await page.setViewportSize({ width: 1280, height: 860 });
    const launch = new URL("Circuit%20Lab%20examples/index.html", root);
    await page.goto(launch.href);
    assert.equal(await page.locator("article").count(), 4);
    await page
      .locator("article")
      .filter({ hasText: "Op-amp gain stage" })
      .getByText("Routed PCB", { exact: false })
      .click();
    await expectComplete();
    assert.equal(await part("U1").getAttribute("data-mpn"), "LM358B");
    await step("Schematic");
    await page.goto(launch.href);
    await page
      .locator("article")
      .filter({ hasText: "MOSFET switch" })
      .getByText("Simulate", { exact: false })
      .click();
    await step("Design PCB");
    assert.equal(await part("M1").getAttribute("data-mpn"), "IRLZ44N");
    await step("Auto-route");
    await expectComplete();
  }
  assert.deepEqual(issues, []);
  console.log(
    "Verified both project formats and the standalone PCB to Circuit Lab return",
    offline ? "offline" : "over HTTP",
  );
} finally {
  await browser.close();
}
