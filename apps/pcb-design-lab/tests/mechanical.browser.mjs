// npm run offline, then run this with Playwright and Chrome. Optionally
// provide the built gallery URL to test the same workflow over HTTP.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { unzipSync, strFromU8 } from "fflate";
import { openBoard } from "../src/files.ts";
import { geometry, check } from "../src/board.ts";
import { readSchDoc } from "../../board-lab/src/schematic.ts";
import { readPcbDoc } from "../../board-lab/src/altium.ts";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = process.argv[2]
  ? new URL(process.argv[2])
  : new URL("../../../dist/Primer%20Suite/", import.meta.url);
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const issues = [];
  page.on("pageerror", (e) => issues.push(e.message));
  page.setDefaultTimeout(6500);
  if (root.protocol === "file:") await page.context().setOffline(true);
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => btn(name).click();
  const label = (name) => page.getByLabel(name, { exact: true });
  const fill = async (name, value) => {
    await label(name).fill(String(value));
    await label(name).press("Enter");
  };
  const typeNumber = async (name, value) => {
    const input = label(name);
    await input.click();
    await input.press("Control+a");
    await input.pressSequentially(String(value));
    await input.press("Enter");
    assert.equal(Number(await input.inputValue()), value);
  };
  const shape = page.getByRole("dialog", { name: "Board shape and size" });
  const dialog = page.getByRole("dialog", { name: "Export CAD", exact: true });
  const download = async (name) => {
    const [down] = await Promise.all([page.waitForEvent("download"), click(name)]);
    return readFile(await down.path());
  };
  const lastBoard = async () => {
    await click("Files");
    const bytes = await download("Save layout");
    await click("Close files");
    return openBoard(bytes.toString());
  };
  const inBounds = async (el, tag) => {
    const boxes = await el.evaluate((e) =>
      [e, ...e.querySelectorAll(".mech-scroll")].map((q) => [q.clientWidth, q.scrollWidth]),
    );
    for (const sizes of boxes) assert.ok(sizes[0] + 1 >= sizes[1], tag + " horizontal overflow " + sizes);
  };
  const sketch = page.locator(".shape-sketch");
  const pos = async (x, y) =>
    sketch.evaluate(
      (el, [x, y]) => {
        const p = new DOMPoint(x, y).matrixTransform(el.getScreenCTM());
        return [p.x, p.y];
      },
      [x, y],
    );
  await page.goto(new URL("circuit-lab/index.html", root).href);
  await label("Example circuit").selectOption({ label: "MOSFET switch" });
  await click("Design PCB");
  await click("Auto-route");
  const start = await lastBoard();
  await click("Board shape");
  await click("L shape");
  await fill("Board width", 94.25);
  await fill("Board height", 64.5);
  await fill("Board thickness", 1.2);
  await fill("Notch width", 22.5);
  await fill("Notch depth", 15.5);
  await click("Holes");
  await fill("Drill diameter", 3.2);
  await click("Manual");
  const prevX = Number(await label("Feature X").inputValue());
  await fill("Feature X", prevX + 0.25);
  await click("Apply outline");
  const l = await lastBoard();
  assert.equal(l.width, 94.25);
  assert.equal(l.height, 64.5);
  assert.equal(l.outline.thickness, 1.2);
  assert.equal(l.outline.kind, "l");
  assert.equal(l.outline.holes[0][0], prevX + 0.25);
  assert.equal(l.outline.drill, 3.2);
  assert.equal(l.outline.notchW, 22.5);
  assert.equal(check(l).issues.length + check(l).missing.length, 0);
  await click("Undo");
  assert.deepEqual(await lastBoard(), start);
  await click("Redo");
  assert.deepEqual(await lastBoard(), l);
  await click("Board shape");
  await click("Holes");
  await click("Automatic");
  await click("Shape");
  await click("U shape");
  await click("Cutouts");
  await click("+ Slot");
  await fill("Cutout width", 16);
  await fill("Cutout height", 5);
  await fill("Feature X", 47);
  await fill("Feature Y", 32);
  await click("Apply outline");
  const shaped = await lastBoard();
  assert.equal(shaped.outline.kind, "u");
  assert.equal(shaped.outline.windows[0].r, 2.5);
  const boundary = geometry(shaped).edge.path;
  assert.equal(boundary, await page.locator("[data-outline]").getAttribute("d"));
  await click("3D board");
  await page.locator(".webgl canvas").waitFor();
  await click("Export CAD");
  const zip = unzipSync(await download("Download CAD ZIP"));
  const file = (ext) => zip[Object.keys(zip).find((k) => k.endsWith(ext))];
  const sch = await download("Download .SchDoc");
  assert.equal(readSchDoc(sch, "Design.SchDoc").parts.length, shaped.design.parts.length);
  const native = readPcbDoc(await download("Download .PcbDoc"));
  assert.deepEqual(native.components, readPcbDoc(file(".PcbDoc")).components);
  assert.ok(native.components.some((c) => c.comment === "IRLZ44N"));
  assert.ok(Math.abs(native.thickness - 1.2) < 0.00001);
  assert.match(strFromU8(file(".PrjPcb")), /DocumentPath=.+\.SchDoc[\s\S]*DocumentPath=.+\.PcbDoc/);
  const pcb = await download("Download .kicad_pcb");
  const dxf = await download("Download .dxf");
  assert.equal(pcb.toString(), strFromU8(file(".kicad_pcb")));
  assert.match(pcb.toString(), /IRLZ44N/);
  assert.match(pcb.toString(), /general \(thickness 1\.2\)/);
  assert.match(pcb.toString(), /gr_arc/);
  assert.equal(dxf.toString(), strFromU8(file(".dxf")));
  assert.deepEqual(openBoard(strFromU8(file(".pcb.json"))), shaped);
  await click("Close CAD export");
  await click("2D layout");
  await click("Schematic");
  await click("Export to Altium");
  assert.deepEqual(readPcbDoc(await download("Download .PcbDoc")).components, native.components);
  assert.equal((await download("Download .kicad_pcb")).toString(), pcb.toString());
  await click("Close CAD export");
  await label("Suggested part").selectOption("2N7000TA");
  await click("Export to Altium");
  assert.equal(await btn("Download CAD ZIP").isDisabled(), true);
  await click("Review PCB changes →");
  await label("Try to reroute affected traces").check();
  await click("Apply & open PCB →");
  assert.deepEqual((await lastBoard()).outline, shaped.outline);
  console.log("Verified dimensions, holes, cutouts, history, 3D, handoff files and pending schematic updates");
  await click("Board shape");
  await click("Custom");
  await click("Draw new");
  for (const [x, y] of [
    [0, 0],
    [80, 0],
    [94, 14],
    [94, 64],
    [8, 64],
    [0, 56],
  ]) {
    await page.mouse.click(...(await pos(x, y)));
  }
  await click("Finish");
  await click("Insert after vertex 1");
  const p = await pos(40, 0),
    q = await pos(42, 6);
  await page.mouse.move(...p);
  await page.mouse.down();
  await page.mouse.move(...q, { steps: 6 });
  await page.mouse.up();
  assert.equal(+(await label("Feature X").inputValue()), 42);
  assert.equal(+(await label("Feature Y").inputValue()), 6);
  await click("Undo outline edit");
  assert.equal(+(await label("Feature X").inputValue()), 40);
  assert.equal(+(await label("Feature Y").inputValue()), 0);
  await click("Redo outline edit");
  assert.equal(+(await label("Feature X").inputValue()), 42);
  assert.equal(+(await label("Feature Y").inputValue()), 6);
  await click("Apply outline");
  const custom = await lastBoard();
  assert.equal(custom.outline.kind, "polygon");
  assert.equal(custom.outline.points.length, 7);
  assert.deepEqual(custom.outline.points[1], [42, 6]);
  await page.reload();
  await click("Open PCB");
  assert.deepEqual(await lastBoard(), custom);
  await click("Board shape");
  const attach = (buf) =>
    label("Import DXF").setInputFiles({ name: "enclosure.dxf", mimeType: "image/vnd.dxf", buffer: buf });
  await attach(Buffer.from("not an outline"));
  await shape.getByRole("alert").waitFor();
  await attach(dxf);
  await shape.getByText(/Check the size and holes/).waitFor();
  await click("Apply outline");
  assert.equal(geometry(await lastBoard()).edge.path, boundary);
  assert.equal((await lastBoard()).outline.thickness, 1.2);
  console.log("Verified custom drawing, vertex dragging, refresh, and DXF import");
  for (const width of [320, 390, 768, 1024, 1100, 1366, 1920]) {
    await page.setViewportSize({ width, height: 812 });
    await inBounds(page.locator("html"), width + " editor");
    await click("Board shape");
    await inBounds(shape, width + " setup");
    await click("Holes");
    await inBounds(shape, width + " holes");
    await click("Cutouts");
    await inBounds(shape, width + " cutouts");
    await click("Close board setup");
    await click("Export CAD");
    await inBounds(dialog, width + " export");
    await click("Close CAD export");
  }
  await page.goto(new URL("pcb-design-lab/index.html", root).href);
  await click("Board shape");
  await click("Circle");
  await fill("Diameter", 95.25);
  await click("Apply outline");
  const practice = await lastBoard();
  assert.equal(practice.height, 95.25);
  assert.ok(practice.legacy);
  assert.equal(practice.outline.kind, "circle");
  await click("Export CAD");
  assert.match((await download("Download .kicad_pcb")).toString(), /Edge.Cuts/);
  await click("Close CAD export");
  for (const [id, kind] of [
    ["opamp", "u"],
    ["led", "circle"],
    ["mosfet", "l"],
    ["supply", "rounded"],
  ]) {
    await label("Choose board or challenge").selectOption("routed=" + id);
    await btn("Schematic").waitFor();
    const loaded = await lastBoard();
    assert.equal(loaded.outline.kind, kind);
    if (id === "opamp") {
      await click("Board shape");
      await typeNumber("Board width", 105.25);
      assert.equal(Number(await label("Notch width").inputValue()), 19);
      await page.keyboard.press("Control+z");
      assert.equal(Number(await label("Board width").inputValue()), 80.5);
      await page.keyboard.press("Control+Shift+z");
      assert.equal(Number(await label("Board width").inputValue()), 105.25);
      await click("Cutouts");
      // A 4 mm wide intermediate value makes this slot momentarily circular.
      await typeNumber("Cutout width", 40.25);
      assert.equal(Number(await label("Cutout radius").inputValue()), 2);
      await click("Undo outline edit");
      assert.equal(Number(await label("Cutout width").inputValue()), 15);
      await click("Undo outline edit");
      assert.equal(Number(await label("Board width").inputValue()), 80.5);
      assert.equal(await btn("Undo outline edit").isDisabled(), true);
      await click("Close board setup");
    }
    const report = check(loaded);
    assert.equal(report.missing.length + report.issues.length, 0);
    await click("Export CAD");
    const sample = unzipSync(await download("Download CAD ZIP"));
    assert.ok(Object.keys(sample).find((f) => f.endsWith(".PrjPcb")));
    await page.goto(new URL("pcb-design-lab/index.html", root).href);
  }
  assert.deepEqual(await lastBoard(), practice);
  assert.deepEqual(issues, []);
  console.log("Verified 320–1920 px and standalone practice board exports");
} finally {
  await browser.close();
}
