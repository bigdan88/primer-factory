import test from "node:test";
import assert from "node:assert/strict";
import { library } from "../../circuit-lab/src/model.ts";
import { saveFile } from "../../circuit-lab/src/projects.ts";
import { base, move, bend, length, geometry, resistance, check, visual, gap } from "../src/board.ts";
import { tasks, loop, originalLoop, placeInput, drop, complete, example, outputRoute } from "../src/routing.ts";
import { openBoard, saveBoard, artwork, partsList } from "../src/files.ts";

const clean = (b) => {
  const status = check(b);
  assert.deepEqual(status.issues, []);
  assert.deepEqual(status.missing, []);
};
test("all Circuit Lab examples can be placed and routed without shorts or missing links", () => {
  for (const d of library.filter((x) => x.parts.length)) {
    const b = openBoard(saveFile(d));
    assert.deepEqual(b, base(d));
    assert.equal(b.routes.length, 0);
    const routed = complete(b);
    clean(routed);
    assert.deepEqual(openBoard(saveBoard(routed)), routed);
    const g = geometry(routed),
      assembly = visual(routed, g, []);
    assert.equal(assembly.pads.length, g.nets.flat().length);
    assert.equal(assembly.tracks.length, routed.routes.length);
    assert.equal(complete(routed), routed);
  }
});
test("a crossing is a short only on the same layer", () => {
  const b = example(tasks[2]);
  assert.ok(check(b).issues.some((v) => v.title === "Short · VOUT / GND"));
  assert.equal(check(b).missing.length, 0);
  b.routes.at(-1).legs[0].layer = 0;
  clean(b);
  assert.equal(gap([0, 0], [5, 5], [4, 3], [1, 5]), 0);
  assert.equal(gap([0, 0], [5, 0], [3, 2], [6, 2]), 2);
});
test("moving a part removes just its attached traces, loop area follows the pads", () => {
  const old = complete(example(tasks[1]));
  const next = move(old, "C2", { x: 23, y: 23, rot: 1 });
  assert.ok(check(next).missing.length > 0);
  assert.deepEqual(
    next.routes,
    old.routes.filter((t) => ![t.from, t.to].some((k) => k.startsWith("C2."))),
  );
  assert.ok(loop(geometry(old)).area > 325);
  assert.equal(loop(geometry(next)).area, 310.5);
  clean(complete(next));
});
test("a wider trace or thicker foil reduces voltage drop for a fixed current", () => {
  const b = example(tasks[3]);
  const v = drop(b),
    r = b.routes[outputRoute(b)];
  assert.ok(v > 20);
  assert.equal(resistance(100, 0.5, 35), (0.01724 * 100) / 17.5);
  r.width *= 4;
  assert.equal(drop(b), v / 4);
  assert.ok(drop(b) < 20);
  b.foil = 70;
  assert.equal(drop(b), v / 8);
  clean(b);
});
test("both bend orders yield 45 degree and straight segments", () => {
  assert.deepEqual(bend([1, 1], [9, 4], false), [
    [4, 4],
    [9, 4],
  ]);
  assert.deepEqual(bend([1, 1], [9, 4], true), [
    [6, 1],
    [9, 4],
  ]);
  assert.deepEqual(bend([1, 1], [1, 1], false), []);
});
function withVia() {
  const b = example(tasks[4]);
  b.routes.push({
    from: "R1.0",
    to: "C1.0",
    width: 1,
    legs: [
      {
        layer: 0,
        points: [
          [69, 20],
          [61, 20],
        ],
      },
      {
        layer: 1,
        points: [
          [61, 20],
          [55, 26],
          [54, 26],
        ],
      },
    ],
  });
  return b;
}
test("vias join both copper layers and survive file, SVG and 3D conversion", () => {
  const b = withVia();
  clean(b);
  assert.equal(check(b).viaCount, 1);
  assert.equal(length(b.routes.at(-1)), 9 + Math.hypot(6, 6));
  assert.deepEqual(openBoard(saveBoard(b)), b);
  for (const l of [0, 1]) assert.match(artwork(b, l), /cx="61" cy="20"/);
  assert.equal(visual(b, geometry(b), []).vias[0].x, 61);
  assert.equal(partsList(b).split("\n").length, b.design.parts.length + 1);
});
test("broken endpoints, cross-net traces and discontinuous layer switches cannot enter a project", () => {
  for (const change of [
    (r) => (r.to = "R1.1"),
    (r) => (r.width = 0),
    (r) => (r.legs[0].points[0][1] = 18),
    (r) => (r.legs[1].layer = 0),
    (r) => (r.legs[1].points[0][0] = 60),
    (r) => (r.legs[1].points[1][0] = 56),
  ]) {
    const b = withVia();
    change(b.routes.at(-1));
    assert.throws(() => openBoard(saveBoard(b)));
  }
  assert.throws(() => openBoard("{}"));
});
test("clearance, footprint overlap and edge limits respond to geometry changes", () => {
  const b = example(tasks[0]);
  const overlap = move(b, "R1", { x: 54, y: 31, rot: 1 });
  assert.ok(check(overlap).issues.some((s) => s.title.includes("overlaps")));
  const edge = move(b, "R1", { x: 1, y: 4, rot: 0 });
  assert.ok(check(edge).issues.some((s) => s.title.includes("off board")));
  b.gap = 2;
  const next = move(b, "R1", { x: 61, y: 30, rot: 1 });
  assert.ok(check(next).issues.length > 0);
});

test("the two C2 comparisons preserve the circuit and leave a completely routed board", () => {
  const first = complete(example(tasks[1]));
  const near = placeInput(first, true);
  const back = placeInput(near, false);
  assert.equal(loop(geometry(near)).area, 225.5);
  assert.equal(loop(geometry(first)).area, originalLoop.area);
  assert.equal(loop(geometry(back)).area, originalLoop.area);
  for (const b of [first, near, back]) {
    assert.equal(check(b).issues.length, 0);
    assert.equal(check(b).missing.length, 0);
    assert.deepEqual(b.design, first.design);
  }
});
