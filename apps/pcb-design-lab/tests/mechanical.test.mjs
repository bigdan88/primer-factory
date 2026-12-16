import test from "node:test";
import assert from "node:assert/strict";
import { strFromU8, unzipSync } from "fflate";
import { boardExamples } from "../../circuit-lab/src/boardExamples.ts";
import { library, part } from "../../circuit-lab/src/model.ts";
import { readSchDoc } from "../../board-lab/src/schematic.ts";
import { base, check, geometry, visual } from "../src/board.ts";
import { complete, example, tasks, reconnect } from "../src/routing.ts";
import { propose } from "../src/changes.ts";
import { encodeLayout, decodeLayout, readPairFile, savePair } from "../src/links.ts";
import { openBoard, saveBoard, artwork } from "../src/files.ts";
import { changeShape, resizeFrame, normalizePolygon, reshape } from "../src/reshape.ts";
import { shapeNames, border, mounts, invalidPanel, fitsBox, fitsSegment, drillSize } from "../src/outline.ts";
import { outlineDXF, importDXF } from "../src/dxf.ts";
import { exportNames } from "../src/cadBoard.ts";
import { kicadPCB } from "../src/kicad.ts";
import { cadPack } from "../src/cadPack.ts";

const shape = (kind, w = 90.25, h = 70.5) => changeShape({ width: w, height: h }, kind);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + " ≠ " + b);
function clean(b) {
  const report = check(b);
  assert.deepEqual(report.issues, []);
  assert.deepEqual(report.missing, []);
}
const routed = () => complete(base(boardExamples[1]));
const ring = {
  width: 80,
  height: 80,
  outline: {
    kind: "circle",
    holes: [
      [8, 40],
      [72, 40],
    ],
    drill: 3.2,
    windows: [{ x: 40, y: 40, w: 10, h: 10, r: 5 }],
  },
};

test("every outline is closed, has positive area and places drill centres on material", () => {
  for (const kind in shapeNames) {
    const f = shape(kind);
    assert.equal(invalidPanel(f), undefined, kind);
    const g = border(f);
    assert.ok(g.area > 0 && g.area <= f.width * f.height);
    for (const [i, e] of g.outer.edges.entries())
      assert.deepEqual(e.b, g.outer.edges[(i + 1) % g.outer.edges.length].a);
    const holes = mounts(f, g);
    assert.equal(holes.length, 4);
    for (const p of holes) assert.ok(fitsSegment(g, p, p, drillSize(f) / 2 + 0.99));
    const next = resizeFrame(f, 120.23, kind === "circle" ? 120.23 : 85.2);
    assert.equal(invalidPanel(next), undefined);
  }
  const g = border(ring);
  close(g.area, Math.PI * (40 ** 2 - 5 ** 2));
  close(g.perimeter, Math.PI * 90);
  assert.ok(!fitsSegment(g, [32, 40], [50, 40], 1));
  assert.ok(fitsSegment(g, [10, 32], [70, 32], 1));
  assert.ok(!fitsBox(g, 40, 40, 8, 8));
  assert.ok(!fitsBox(g, 13, 13, 2, 2));
  assert.ok(fitsBox(g, 40, 22, 3, 6, 1));
  assert.ok(!fitsSegment(g, [5, 3], [5, 3], 0.5));
});
test("switching to custom preserves straight outlines and starts curves with editable vertices", () => {
  for (const kind in shapeNames) {
    const original = shape(kind);
    const custom = changeShape(original, "polygon");
    assert.equal(invalidPanel(custom), undefined);
    const edge = border(original).outer;
    if (edge.round?.r) assert.ok(custom.outline.points.length <= 16);
    else assert.deepEqual(custom.outline.points, edge.points);
  }
});
test("inward corners catch crossing traces and rectangular pads even with both endpoints inside", () => {
  for (const side of [0, 1, 2, 3]) {
    const panel = { width: 80, height: 60, outline: { kind: "u", side, notchW: 12, notchH: 26 } };
    const cut = border(panel);
    const [a, b] =
      side % 2 === 0
        ? [
            [12, side ? 44 : 16],
            [68, side ? 44 : 16],
          ]
        : [
            [side === 1 ? 60 : 20, 10],
            [side === 1 ? 60 : 20, 50],
          ];
    assert.ok(fitsSegment(cut, a, a, 1));
    assert.ok(fitsSegment(cut, b, b, 1));
    assert.ok(!fitsSegment(cut, a, b, 1));
    assert.ok(!fitsBox(cut, 40, 30, 33, 23));
  }
});
test("the autorouter detours around a slot or U-shaped cut and does not cross empty space", () => {
  const d = {
    ...library.find((d) => !d.parts.length),
    name: "Across the slot",
    parts: [part("r", "R1", 60, 130, 0), part("r", "R2", 185, 130, 0)],
    wires: [["R1.1", "R2.0"]],
  };
  let b = {
    ...base(d),
    width: 80,
    height: 60,
    positions: [
      { x: 15, y: 24, rot: 0 },
      { x: 65, y: 24, rot: 0 },
    ],
  };
  b = complete(b);
  clean(b);
  assert.equal(b.routes[0].legs[0].points.length, 2);
  for (const outline of [
    { kind: "u", notchW: 12, notchH: 30, side: 0 },
    { kind: "rectangle", windows: [{ x: 40, y: 24, w: 12, h: 8, r: 3 }] },
  ]) {
    const next = { ...b, outline };
    assert.ok(check(next).issues.some((i) => i.title.includes("near edge")));
    const plan = reshape(b, next);
    assert.equal(plan.reopened.length, 1);
    const restored = reconnect(b, plan.next);
    clean(restored);
    assert.ok(restored.routes[0].legs[0].points.length >= 4);
    assert.equal(check(b).issues.length, 0);
  }
});
test("invalid profiles, oversized drawings and holes on a cutout are rejected without loading them", () => {
  const f = { width: 60, height: 60 };
  const data = routed();
  for (const outline of [
    {
      kind: "polygon",
      points: [
        [0, 0],
        [60, 60],
        [0, 60],
        [60, 0],
      ],
    },
    {
      kind: "polygon",
      points: [
        [0, 0],
        [12, 0],
        [10, 0],
        [60, 60],
        [0, 60],
      ],
    },
    {
      kind: "polygon",
      points: [
        [0, 0],
        [32, 0],
        [0, 34],
      ],
    },
    { kind: "polygon", points: Array(300).fill([0, 0]) },
    {
      kind: "polygon",
      points: [
        [0, 0],
        [60, 0],
        [NaN, 60],
      ],
    },
    { kind: "l", notchW: 95, notchH: 5 },
    { kind: "rounded", radius: 31 },
    { kind: "rectangle", holes: [[1, 5]] },
    {
      kind: "circle",
      holes: [
        [30, 30],
        [31, 30],
      ],
    },
    { kind: "circle", holes: [[30, 30]], windows: [{ x: 30, y: 30, w: 8, h: 8, r: 4 }] },
    {
      kind: "rectangle",
      windows: [
        { x: 30, y: 30, w: 14, h: 10, r: 0 },
        { x: 30, y: 33, w: 20, h: 4, r: 1 },
      ],
    },
    { kind: "square" },
    null,
  ]) {
    assert.ok(invalidPanel({ ...f, outline }));
    assert.throws(() => openBoard(saveBoard({ ...data, ...f, outline })));
  }
  for (const width of [0, 9.95, 500.1, Infinity, 45.223]) assert.ok(invalidPanel({ ...f, width }));
  const p = normalizePolygon({
    ...f,
    outline: {
      kind: "polygon",
      points: [
        [2, 4],
        [51.15, 4],
        [48, 54.2],
        [2, 47],
      ],
    },
  });
  assert.equal(p.width, 49.15);
  assert.equal(p.height, 50.2);
  assert.equal(invalidPanel(p), undefined);
});
test("centering keeps rotations, traces and dimensions, and never moves a locked device", () => {
  const b = routed(),
    old = JSON.stringify(b);
  const plan = reshape(b, { width: 100.75, height: 79.45, outline: { kind: "chamfer", radius: 7.5 } });
  assert.equal(plan.blocked, "");
  assert.equal(plan.reopened.length, 0);
  clean(plan.next);
  for (const [i, r] of plan.next.routes.entries()) {
    assert.equal(r.width, b.routes[i].width);
    for (const [j, leg] of r.legs.entries())
      for (const [k, [x, y]] of leg.points.entries()) {
        const p = b.routes[i].legs[j].points[k];
        close(x - p[0], plan.dx);
        close(y - p[1], plan.dy);
      }
  }
  assert.equal(JSON.stringify(b), old);
  const placed = structuredClone(b);
  placed.positions[0].locked = true;
  const enlarged = reshape(placed, shape("rectangle", 120, 85));
  assert.deepEqual(enlarged.next.positions[0], placed.positions[0]);
  assert.deepEqual(enlarged.next.routes, placed.routes);
  const locked = reshape(placed, shape("circle", 19, 19));
  assert.ok(locked.blocked);
  assert.deepEqual(locked.next.positions[0], placed.positions[0]);
});
test("a linked board keeps its outline through a component change, storage, sharing and SVG export", () => {
  const f = {
    width: 100.5,
    height: 72,
    outline: {
      kind: "u",
      side: 0,
      notchW: 13,
      notchH: 10,
      drill: 3.2,
      holes: [
        [6, 6],
        [94, 6],
        [8, 66],
      ],
      windows: [{ x: 39, y: 62, w: 18, h: 5, r: 2.5 }],
    },
  };
  const b = reshape(routed(), f).next;
  const g = geometry(b);
  clean(b);
  const d = { ...b.design, parts: [...b.design.parts, part("c", "C3", 180, 150, 0)] };
  const updated = propose(b, d).next;
  assert.equal(check(updated).issues.length, 0);
  assert.deepEqual(updated.outline, f.outline);
  assert.deepEqual(updated.positions.slice(0, b.positions.length), b.positions);
  assert.equal(updated.width, b.width);
  assert.equal(updated.height, b.height);
  for (const copy of [
    openBoard(saveBoard(b)),
    decodeLayout(encodeLayout(b)).board,
    readPairFile(savePair(d, b)).board,
  ]) {
    assert.deepEqual(copy.outline, b.outline);
    assert.deepEqual(geometry(copy).holes, g.holes);
    assert.deepEqual(copy.routes, b.routes);
    assert.equal(geometry(copy).edge.path, g.edge.path);
    clean(copy);
  }
  assert.deepEqual(visual(b, g, []).outline, b.outline);
  assert.ok(artwork(b, 0).includes(g.edge.path));
  assert.ok(artwork(b, 1).includes(g.edge.path));
  assert.equal(geometry(openBoard(saveBoard(example(tasks[0])))).holes.length, 4);
});
test("DXF round trips circles, all preset corners, mounting holes and internal slots in millimetres", () => {
  for (const f of [...Object.keys(shapeNames).map((k) => shape(k)), ring]) {
    const dxf = outlineDXF(f);
    assert.match(dxf, /\$INSUNITS\r\n70\r\n4/);
    const { frame } = importDXF(dxf);
    assert.equal(frame.width, f.width);
    assert.equal(frame.height, f.height);
    assert.equal(outlineDXF(frame), dxf, f.outline.kind);
    close(border(frame).area, border(f).area);
  }
  const inch = outlineDXF({ width: 4, height: 2, outline: { kind: "rectangle", holes: [] } }).replace(
    "INSUNITS\r\n70\r\n4",
    "INSUNITS\r\n70\r\n1",
  );
  const { frame } = importDXF(inch);
  assert.equal(frame.width, 101.6);
  assert.equal(frame.height, 50.8);
  const line = (a, b) => [0, "LINE", 10, a[0], 20, a[1], 11, b[0], 21, b[1]];
  const doc = (items) => [0, "SECTION", 2, "ENTITIES", ...items.flat(), 0, "ENDSEC", 0, "EOF"].join("\n");
  const lines = [
    line([10, 4], [40, 4]),
    line([10, 14], [40, 14]),
    line([10, 4], [10, 14]),
    line([40, 4], [40, 14]),
  ];
  assert.equal(importDXF(doc(lines)).frame.width, 30);
  assert.throws(() => importDXF(doc(lines.slice(1))), /open/);
  assert.throws(() => importDXF(doc([[0, "SPLINE"]])), /Unsupported/);
  assert.throws(() => importDXF("Binary\x00"), /plain-text/);
});
test("CAD archives contain the same editable board, outline, schematic, drill, net and parts data", () => {
  for (const d of boardExamples) {
    const b = complete(base(d)),
      g = geometry(b);
    const { bytes, warning } = cadPack(b);
    assert.equal(warning, "");
    const data = unzipSync(bytes);
    const file = (ext) => Object.keys(data).find((name) => name.endsWith(ext));
    const text = (ext) => strFromU8(data[file(ext)]);
    const sch = readSchDoc(data[file(".SchDoc")], file(".SchDoc"));
    assert.deepEqual(
      sch.parts.map((p) => p.designator),
      b.design.parts.map((p) => p.id),
    );
    const pcb = text(".kicad_pcb");
    assert.equal(pcb, kicadPCB(b));
    assert.ok(pcb.startsWith("(kicad_pcb (version 20211014)"));
    assert.equal((pcb.match(/\(pad "/g) ?? []).length, g.pads.length + g.spares.length + g.holes.length);
    assert.equal(
      (pcb.match(/\(segment /g) ?? []).length,
      b.routes.reduce((sum, r) => sum + r.legs.reduce((n, l) => n + l.points.length - 1, 0), 0),
    );
    assert.equal((pcb.match(/\(via /g) ?? []).length, check(b).viaCount);
    assert.equal((pcb.match(/\(gr_(arc|line) /g) ?? []).length, g.edge.outer.edges.length);
    assert.equal((pcb.match(/np_thru_hole/g) ?? []).length, g.holes.length);
    const stamps = [...pcb.matchAll(/\(tstamp ([\w-]+)\)/g)].map((t) => t[1]);
    assert.equal(stamps.length, new Set(stamps).size);
    for (const { p, fit } of g.sites) {
      assert.ok(pcb.includes('reference "' + p.id + '"'));
      if (fit?.mpn) assert.ok(pcb.includes(fit.mpn));
    }
    assert.equal(text(".dxf"), outlineDXF(b));
    assert.equal(text(".pcb.json"), saveBoard(b));
    assert.match(text("pin-map.csv"), /^Net,Reference,Pad/);
    assert.match(text("parts.csv"), /^Reference,Device,Value/);
    assert.match(text("Read me.txt"), /Import Wizard/);
  }
  assert.deepEqual(exportNames(["VCC", "vcc", "VCC", "VCC_2"]), ["VCC", "vcc_2", "VCC_3", "VCC_2_2"]);
});
