import test from "node:test";
import assert from "node:assert/strict";
import { library, blocks, pins, insertBlock, partLimit } from "../src/model.ts";
import { simulate, mean } from "../src/solver.ts";
import { measure, side, clean, assign } from "../src/probes.ts";
const design = (name) => structuredClone(library.find((d) => d.name === name));
const near = (a, b, tol = 1e-5) => assert.ok(Math.abs(a - b) < tol, a + " vs " + b);
function checkPins(d) {
  const keys = new Set(d.parts.flatMap(pins).map((q) => q.key));
  for (const id of d.wires.flat()) assert.ok(keys.has(id), d.name + " missing " + id);
  assert.equal(new Set(d.parts.map((p) => p.id)).size, d.parts.length);
}
test("All starters solve without warnings or missing connections", () => {
  assert.equal(library.length, 46);
  for (const d of library.filter((d) => d.parts.length)) {
    checkPins(d);
    const r = simulate(d);
    assert.deepEqual(r.warnings, [], d.name);
    assert.ok(r.traces[d.output].volts.every(Number.isFinite));
    assert.equal(r.traces[d.input].amps.length, r.steps * 3 + 1);
  }
});
test("Node and differential probes preserve sign and use the supply return", () => {
  const d = design("Voltage divider"),
    r = simulate(d);
  const volts = (a, b) => mean(measure(d, r, { kind: b ? "ΔV" : "V", a, b }));
  near(volts("V1.1"), 0);
  near(volts("R1.1"), 6, 0.01);
  near(volts("R1.1", "V1.0"), -6, 0.01);
  near(volts("R1.1", "R2.0"), 0);
});
test("Wire current follows branch splits, with sign set by endpoint order", () => {
  const d = design("Parallel branches"),
    r = simulate(d);
  const current = (a, b) => mean(measure(d, r, { kind: "wire", a, b }));
  near(current("V1.0", "R1.0"), 0.175, 0.001);
  near(current("R1.0", "R2.0"), 0.075, 0.001);
  near(current("R3.0", "R2.0"), -0.025, 0.001);
  near(current("R2.1", "R3.1"), -0.025, 0.001);
});
test("All four bridge pins conserve current during charge and discharge", () => {
  const d = design("Full-wave power supply"),
    r = simulate(d);
  const ports = [0, 1, 2, 3].map((i) => measure(d, r, { kind: "I", a: "B1." + i }));
  r.traces.B1.amps.forEach((a, i) => {
    near(ports[2][i], -a);
    near(
      ports.reduce((sum, line) => sum + line[i], 0),
      0,
    );
  });
});
test("Removed wires and redundant ideal paths cannot leave misleading measurements", () => {
  const p = { kind: "wire", a: "R1.0", b: "R2.0" },
    d = assign(design("Parallel branches"), "output", "", p);
  assert.ok(clean(d).probes.output);
  const loop = { ...d, wires: [...d.wires, ["R1.0", "R3.0"]] };
  assert.equal(side(loop.wires, p.a, p.b), null);
  assert.equal(measure(loop, simulate(loop), p), undefined);
  assert.equal(clean(loop).probes.output, undefined);
  assert.equal(clean({ ...d, wires: [] }).probes.output, undefined);
});
test("All prebuilt blocks are reusable with no links to existing parts", () => {
  for (const b of blocks) {
    const a = insertBlock(design("Full-wave power supply"), b);
    const d = insertBlock(a, b);
    checkPins(d);
    assert.equal(d.wires.length, a.wires.length + b.wires.length);
    const old = new Set(a.parts.map((p) => p.id));
    for (const k of d.wires.slice(a.wires.length).flat()) assert.ok(!old.has(k.split(".")[0]));
    for (const p of d.parts.slice(a.parts.length)) assert.ok(!a.parts.some((o) => o.x === p.x && o.y === p.y));
  }
});
test("A custom block preserves values, references and scope probes", () => {
  const d = assign(design("Loaded divider"), "input", "", { kind: "V", a: "R2.0" });
  const next = insertBlock(d, d);
  checkPins(next);
  assert.equal(next.probes.input.a, "R2.0");
  assert.equal(next.input, "");
  assert.equal(next.parts[7].v, 2000);
  assert.equal(insertBlock(next, { ...d, parts: Array(partLimit).fill(d.parts[0]) }), undefined);
});
