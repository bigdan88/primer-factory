import test from "node:test";
import assert from "node:assert/strict";
import * as CFB from "cfb";
import { unzipSync, strFromU8 } from "fflate";
import { readPcbDoc, parseProps } from "../../board-lab/src/altium.ts";
import { boardExamples } from "../../circuit-lab/src/boardExamples.ts";
import { library, part } from "../../circuit-lab/src/model.ts";
import { catalog, choose } from "../../circuit-lab/src/catalog.ts";
import { altiumNames } from "../../circuit-lab/src/cadNames.ts";
import { exportSchDoc } from "../../circuit-lab/src/altium.ts";
import { openBoard, saveBoard, partsList, netList } from "../src/files.ts";
import { base, geometry, check, lessonBase } from "../src/board.ts";
import { complete } from "../src/routing.ts";
import { reshape, changeShape } from "../src/reshape.ts";
import { cadPack, boardSchematic } from "../src/cadPack.ts";
import { pcbDoc } from "../src/pcbDoc.ts";
import { kicadPCB } from "../src/kicad.ts";
import { boardThickness, drillSize } from "../src/outline.ts";
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, a + " differs from " + b);
function data(bytes) {
  const doc = CFB.read(bytes, { type: "array" });
  return (name) => Buffer.from(CFB.find(doc, "/" + name).content);
}
function records(buf) {
  const out = [];
  for (let i = 0; i < buf.length; ) {
    const len = buf.readUInt32LE(i);
    assert.ok(len > 0 && len <= buf.length - i - 4);
    assert.equal(buf[i + 3 + len], 0);
    out.push(parseProps(buf.toString("latin1", i + 4, i + 3 + len)));
    i += 4 + len;
  }
  return out;
}
function checkBoard(b, file) {
  const a = readPcbDoc(file);
  const g = geometry(b);
  const origin = a.bounds.min;
  const at = ([x, y], ex, ey) => {
    near(x - origin[0], ex);
    near(b.height - (y - origin[1]), ey);
  };
  near(a.bounds.max[0] - origin[0], b.width);
  near(a.bounds.max[1] - origin[1], b.height);
  near(a.thickness, boardThickness(b));
  assert.deepEqual(a.nets, altiumNames(g.names));
  assert.equal(a.components.length, b.positions.length);
  assert.equal(a.vias.length, check(b).viaCount);
  assert.equal(
    a.tracks.filter((t) => [1, 32].includes(t.layer)).length,
    b.routes.flatMap((r) => r.legs).reduce((n, l) => n + l.points.length - 1, 0),
  );
  assert.equal(a.pads.length, g.holes.length + g.pads.length + g.spares.length);
  for (const [i, s] of g.sites.entries()) {
    const comp = a.components[i];
    assert.equal(comp.designator, s.p.id);
    if (s.fit.mpn) assert.equal(comp.comment, s.fit.mpn);
    at(comp.at, s.x, s.y);
    assert.equal(comp.rot, ((4 - s.p.rot) % 4) * 90);
    near(comp.height, s.fit.pattern.height);
    assert.ok(a.bodies.some((q) => q.comp === i && q.outline.length > 2 && q.height > q.standoff));
    const pads = a.pads.filter((q) => q.comp === i);
    for (const land of [...s.pads, ...s.spares]) {
      const q = pads.find((q) => q.name === land.number.replaceAll("−", "-"));
      assert.ok(q, land.number);
      assert.equal(q.net, land.net < 0 ? 65535 : land.net);
      assert.equal(q.layer, land.drill === 0 ? 1 : 74);
      near(q.hole, land.drill);
      near(q.size[0], s.p.rot % 2 ? land.h : land.w);
      near(q.size[1], s.p.rot % 2 ? land.w : land.h);
      at(q.at, land.x, land.y);
    }
  }
  const mounts = a.pads.filter((q) => q.comp === 65535);
  for (const [i, h] of g.holes.entries()) {
    near(mounts[i].hole, drillSize(b));
    at(mounts[i].at, ...h);
  }
  return a;
}
function checkSheetPins(b) {
  const g = geometry(b);
  const rs = records(data(boardSchematic(b))("FileHeader")).slice(1);
  const pinRecords = rs.filter((r) => r.RECORD === "2");
  for (const { p, pads } of g.sites) {
    const ref = rs.find((r) => r.RECORD === "34" && r.TEXT === p.id);
    const ids = pinRecords.filter((r) => r.OWNERINDEX === ref.OWNERINDEX).map((r) => r.DESIGNATOR);
    const expected = pads
      .filter((q) => !q.common)
      .map((q, i) => (q.number ?? String(i + 1)).replaceAll("−", "-"));
    assert.deepEqual(ids, expected, b.design.name + " " + p.id);
  }
}
test("SchDoc uses the PCB terminal numbers for generic footprints and sequential lesson pads", () => {
  for (const d of library.filter((d) => d.parts.length)) checkSheetPins(base(d));
  checkSheetPins(lessonBase());
});
test("separate nets with identical labels stay distinct in the parts and pin lists", () => {
  const b = base({
    ...library.find((d) => d.parts.length === 0),
    parts: [part("r", "R1", 0, 0)],
    nodeLabels: { "R1.0": "Sense", "R1.1": "Sense" },
  });
  assert.deepEqual(geometry(b).names, ["Sense", "Sense"]);
  assert.match(netList(b), /^Sense_2,R1,1,/m);
  assert.match(netList(b), /^Sense,R1,2,/m);
  assert.match(partsList(b), /= Sense_2 /);
});
test("native Altium project links sheet symbols and PCB parts even across separate downloads", () => {
  for (const design of boardExamples) {
    const b = complete(base(design));
    const { bytes, warning } = cadPack(b);
    assert.equal(warning, "");
    const files = unzipSync(bytes);
    const project = Object.keys(files).find((n) => n.endsWith(".PrjPcb"));
    const paths = Array.from(
      strFromU8(files[project]).matchAll(/^DocumentPath=([A-Za-z0-9_-]+\.\w+)$/gm),
      (m) => m[1],
    );
    assert.equal(paths.length, 2);
    assert.ok(paths[0].endsWith(".SchDoc") && paths[1].endsWith(".PcbDoc"));
    const board = checkBoard(b, files[paths[1]]);
    for (const sch of [files[paths[0]], exportSchDoc(design).bytes]) {
      const rs = records(data(sch)("FileHeader"));
      const symbols = rs.filter((r) => r.RECORD === "1");
      const ids = board.components.map((c) => c.uid.slice(1));
      assert.deepEqual(
        ids,
        symbols.map((s) => s.UNIQUEID),
      );
      assert.equal(new Set(ids).size, design.parts.length);
      assert.deepEqual(new Set(rs.filter((r) => r.RECORD === "25").map((r) => r.TEXT)), new Set(board.nets));
    }
  }
});
test("PCB6 preserves cutout streams, drills, via rules, layer stack and fractional outline sizes", () => {
  const b = complete(base(boardExamples[3]));
  const panel = { ...changeShape({ width: 95.35, height: 74.15 }, "u") };
  panel.outline = {
    ...panel.outline,
    windows: [{ x: 12, y: 12, w: 7.6, h: 4.2, r: 2.1 }],
    thickness: 2.35,
    drill: 3.2,
  };
  const shaped = reshape(b, panel).next;
  const doc = pcbDoc(shaped),
    get = data(doc);
  checkBoard(shaped, doc);
  for (const stream of ["Regions6", "ShapeBasedRegions6"]) {
    assert.equal(get(stream + "/Header").readUInt32LE(0), 1);
    const cut = get(stream + "/Data");
    assert.equal(cut[0], 11);
    assert.match(cut.toString("latin1"), /ISBOARDCUTOUT=TRUE/);
  }
  assert.match(get("Rules6/Data").toString("latin1"), /MINHOLEWIDTH=23\.622mil/);
  const smallDrill = pcbDoc({ ...shaped, outline: { ...shaped.outline, drill: 0.5 } });
  assert.match(data(smallDrill)("Rules6/Data").toString("latin1"), /MINHOLEWIDTH=19\.685mil/);
  assert.match(kicadPCB(shaped), /general \(thickness 2\.35\)/);
  assert.deepEqual(openBoard(saveBoard(shaped)), shaped);
  for (const thickness of [0.3, 4.1, 1.001, null, "1.2"])
    assert.throws(
      () => openBoard(saveBoard({ ...shaped, outline: { ...shaped.outline, thickness } })),
      /thickness/,
    );
});
test("every catalog package imports into Board Lab in each of the four orientations", () => {
  const blank = library.find((d) => d.parts.length === 0);
  const profiles = Object.entries(catalog).flatMap(([k, list]) => list.map((v) => [k, v]));
  for (let rot = 0; rot < 4; rot++)
    for (let i = 0; i < profiles.length; i += 12) {
      const parts = profiles
        .slice(i, i + 12)
        .map(([k, v], j) =>
          choose(part(k, "X" + (j + 1), 200 * (j % 4) + 120, 200 * Math.floor(j / 4) + 100, rot), v),
        );
      const b = base({ ...blank, name: "Parts & pads", parts, focus: "X1" });
      b.positions.forEach((v) => (v.rot = rot));
      checkBoard(b, pcbDoc(b));
      checkSheetPins(b);
    }
});
test("colliding labels stay isolated when converted to Altium's single-byte fields", () => {
  assert.deepEqual(altiumNames(["1Ω", "1ohm", "1OHM", "a|B", "a B", "A B"]), [
    "1ohm",
    "1ohm_2",
    "1OHM_3",
    "a B",
    "a B_2",
    "A B_3",
  ]);
});
