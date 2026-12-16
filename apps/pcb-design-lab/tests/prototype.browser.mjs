// Run after npm run offline. Pass an optional local gallery URL for the HTTP version.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { openBoard } from "../src/files.ts";
import { check } from "../src/board.ts";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = process.argv[2]
  ? new URL(process.argv[2])
  : new URL("../../../dist/Primer%20Suite/", import.meta.url);
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  if (root.protocol === "file:") await page.context().setOffline(true);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.setDefaultTimeout(7500);
  const bt = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => bt(name).click();
  const label = (name) => page.getByLabel(name, { exact: true });
  const setup = page.getByRole("dialog", { name: "Connector setup" });
  const apply = () => setup.getByRole("button", { name: "Add connector", exact: true }).click();
  async function saved() {
    await click("Files");
    const [down] = await Promise.all([page.waitForEvent("download"), click("Save layout")]);
    const b = openBoard(await readFile(await down.path(), "utf8"));
    await click("Close files");
    return b;
  }
  await page.goto(new URL("pcb-design-lab/index.html", root).href);
  await click("Layer stack");
  await click("4 layers");
  await click("Apply stack");
  await click("Add connector");
  await click("Box header");
  await label("Columns").selectOption("4");
  await label("Label pin 1").fill("SDA");
  await click("Start board");
  await bt("Pad J1.8").waitFor();
  await bt("Inner 1").waitFor();
  await click("Add connector");
  await click("Socket header");
  await label("Columns").selectOption("4");
  await click("Odd");
  assert.equal(await label("Connect pin 4").inputValue(), "J1.6");
  await apply();
  await bt("Pad J2.4").waitFor();
  await click("Undo");
  assert.equal(await bt("Pad J2.4").count(), 0);
  await click("Redo");
  await click("Auto-route");
  const first = await saved();
  assert.equal(first.layers, 4);
  assert.equal(first.design.parts.length, 2);
  assert.equal(first.design.nodeLabels["J1.0"], "SDA");
  assert.equal(first.design.wires.length, 4);
  assert.equal(check(first).missing.length, 0);
  await click("Configure pins →");
  await click("Even");
  await label("Connect pin 2").selectOption("J1.0");
  await click("Apply connector");
  const modified = await saved();
  assert.ok(modified.design.wires.some(([a, b]) => a === "J2.1" && b === "J1.0"));
  await click("Schematic");
  await bt("Open PCB").waitFor();
  assert.equal(await bt("Terminal J2.3").count(), 1);
  await click("Open PCB");
  await click("Undo");
  assert.deepEqual((await saved()).design, first.design);
  await click("Schematic");
  await label("Example circuit").selectOption("routed=connectors");
  const rows = page.locator(".contact-grid button");
  assert.equal(await rows.count(), 16);
  await rows.first().click();
  await click("Show net on PCB →");
  const original = await saved();
  assert.equal(original.routes.length, 16);
  await click("Rename net");
  await label("Net name for IO01").fill("I2C_SDA");
  await click("Apply names");
  assert.equal((await saved()).design.nodeLabels["J1.0"], "I2C_SDA");
  await click("Undo");
  assert.equal((await saved()).design.nodeLabels["J1.0"], "IO01");
  await click("Redo");
  await click("Schematic");
  assert.match(await rows.first().innerText(), /I2C_SDA/);
  const [x, y] = await page
    .locator(".lead path")
    .first()
    .evaluate((el) => {
      const p = el.getPointAtLength(el.getTotalLength() / 2).matrixTransform(el.getScreenCTM());
      return [p.x, p.y];
    });
  await page.mouse.click(x, y, { button: "right" });
  await label("Net name for I2C_SDA").waitFor();
  assert.ok(await label("Net name for I2C_SDA").evaluate((el) => el === document.activeElement));
  await label("Find a net").fill("J3.1");
  await label("Net name for IO02").fill("I2C_SCL");
  await click("Apply names");
  await click("Open PCB");
  await bt("Pad J1.1").click({ button: "right" });
  await label("Net name for I2C_SDA").waitFor();
  await click("Clear name for I2C_SDA");
  await click("Apply names");
  assert.equal((await saved()).design.nodeLabels["J1.0"], undefined);
  await click("Undo");
  const named = await saved();
  assert.deepEqual(named.routes, original.routes);
  assert.equal(named.design.nodeLabels["J1.0"], "I2C_SDA");
  assert.equal(named.design.nodeLabels["J1.1"], "I2C_SCL");
  if (root.protocol === "http:") {
    await page.reload();
    assert.deepEqual((await saved()).design.nodeLabels, named.design.nodeLabels);
  }
  await click("Layer stack");
  await click("2 layers");
  await page.getByLabel(/Try rerouting 8/).uncheck();
  await click("Apply stack");
  assert.equal((await saved()).routes.length, 8);
  assert.equal(await bt("Inner 2").count(), 0);
  await click("Undo");
  await label("Show Inner 1").uncheck();
  await click("Inner 1");
  assert.ok(await label("Show Inner 1").isChecked());
  await click("Clear traces");
  await page.locator(".toolrow").getByRole("button", { name: "Route", exact: true }).click();
  await click("Pad J1.1");
  await click("Inner 2");
  const center = async (ref) => {
    const r = await bt("Pad " + ref).boundingBox();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  const a = await center("J1.1"),
    b = await center("J2.8");
  await page.mouse.click((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  await click("Pad J2.8");
  const via = await saved();
  assert.deepEqual(
    via.routes[0].legs.map((l) => l.layer),
    [2, 3],
  );
  assert.equal(check(via).viaCount, 1);
  await label("Trace layer 1").selectOption("1");
  assert.equal((await saved()).routes[0].legs[0].layer, 1);
  await click("3D board");
  await click("Copper");
  await label("Inspect copper layer").selectOption("3");
  await click("2D layout");
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Add connector");
  await click("Wire header");
  assert.ok(await setup.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
  await click("Cancel");
  await page.setViewportSize({ width: 1440, height: 900 });
  await click("Schematic");
  await label("Example circuit").selectOption({ label: "Blank sheet" });
  await click("Screw terminal");
  await click("Configure pins →");
  assert.equal(await label("Pitch").inputValue(), "5.08");
  await label("Columns").selectOption("3");
  await click("Apply connector");
  await click("Design PCB");
  const single = await saved();
  assert.equal(single.design.parts[0].connector.columns, 3);
  assert.equal(single.layers ?? 2, 2);
  assert.deepEqual(errors, []);
  console.log(
    root.protocol,
    "Connector board, maps, net names, undo, schematic, four-layer routing, via, copper view and mobile passed",
  );
} finally {
  await browser.close();
}
