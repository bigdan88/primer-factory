import test from "node:test";
import assert from "node:assert/strict";
import { library, pins } from "../src/model.ts";
import { network } from "../src/network.ts";
import { bode, crossings } from "../src/frequency.ts";
import { temperatures, metric, sampleDesign, distributionOf, random, healthy } from "../src/studies.ts";
import { importSpice, quantity, decks } from "../src/spice.ts";
import { readFile, saveFile, readDesign, encodeShare, decodeShare } from "../src/projects.ts";
import { layout } from "../src/pcb.ts";
import { simulate, rms, mean } from "../src/solver.ts";
const circuit = (name) => structuredClone(library.find((d) => d.name === name));
const deck = (s) => importSpice(s).design;
const near = (a, b, tol = 0.00001) => assert.ok(Math.abs(a - b) < tol, a + " vs " + b);
const rc = deck(decks["RC low-pass"]);
test("all examples and mixed-language projects round-trip through JSON and links", () => {
  for (const d of [...library, ...Object.values(decks).map(deck)]) {
    const parsed = readDesign(d);
    assert.deepEqual(readFile(saveFile(d)), parsed);
    assert.deepEqual(decodeShare(encodeShare(d)), parsed);
  }
  const d = circuit("Full-wave power supply");
  d.name = "π · 供電 / ΔV";
  Object.assign(d.parts[2], {
    fault: "open",
    theta: 23,
    tolerance: 13,
    heatCapacity: 2,
    lossR: 0.24,
    tempLimit: 72,
  });
  d.probes = { input: { kind: "ΔV", a: "C1.0", b: "C1.1" } };
  assert.deepEqual(decodeShare(encodeShare(d)), d);
});
test("reject malformed or ambiguous project inputs", () => {
  for (const data of [
    { parts: Array(49).fill(rc.parts[0]) },
    { ground: "bad" },
    { parts: [{ ...rc.parts[0], v: Infinity }] },
    { parts: [{ ...rc.parts[1], id: "constructor" }] },
    { parts: [...rc.parts, { ...rc.parts[0], id: "vin" }] },
    { wires: [["R1.1", "bad"]] },
  ])
    assert.throws(() => readDesign({ ...rc, ...data }));
  assert.throws(() => readFile("{}"));
  assert.throws(() => decodeShare("#circuit=%%%"));
});
test("SPICE engineering units, continuation, parameters, zero node and AC range", () => {
  near(quantity("1M"), 0.001);
  near(quantity("2.2Meg"), 2200000);
  near(quantity("4.7uF"), 4.7e-6, 1e-12);
  const { design: d, warnings } = importSpice(
    "* input\n.param r=2k\nVin 0 in SIN(0 10\n+ 50 0 0 90)\nR1 IN out {R} ; hi\nL1 out 0 3m\n.tran 1m 1s\n.end",
  );
  assert.equal(d.parts[1].v, 2000);
  assert.equal(d.parts[2].v, 3);
  assert.equal(d.ground, "Vin.0");
  assert.equal(network(d).nets.length, 3);
  assert.equal(warnings.length, 1);
  near(simulate(d).traces.Vin.volts[0], 10, 0.01);
  assert.deepEqual(rc.sweep, { start: 10, stop: 1e6, points: 251 });
  assert.equal(rc.parts[2].v, 0.1);
});
test("netlist import rejects unsupported statements with line information", () => {
  for (const row of [
    "M1 a b c d nmos",
    "R1 a 0 {anything+1}",
    "X1 x y chip",
    ".include other.cir",
    ".control",
    "V2 x 0 PWL(0 2 1 4)",
    "v1 a 0 5",
    "R1 a b -1",
  ]) {
    assert.throws(() => deck("V1 a 0 1\n" + row), /Line 2/);
  }
});
test("DC current uses first-to-second direction and pulse uses explicit shape", () => {
  const d = deck("I1 0 a DC 2m\nR1 a 0 1k");
  near(mean(simulate(d).traces.R1.volts), 2);
  const a = simulate(deck(decks["Pulse response"]), 1, true);
  near(a.traces.V1.volts[50], 5, 0.01);
  near(a.traces.V1.volts[300], 0, 0.01);
});
test("complex gain, phase and half-power point match an analytic RC filter", () => {
  const fc = 1 / (2 * Math.PI * 0.0001),
    r = simulate(rc);
  const points = bode(rc, r, "Vin", ["C1.0", "C1.1"], fc / 100, fc * 100, 201, 0);
  near(points[100].ratio, Math.SQRT1_2);
  near(points[100].phase, -45, 0.001);
  near(crossings(points, -3.0103)[0], fc, 0.01);
  const high = bode(rc, r, "Vin", ["R1.0", "R1.1"], fc / 100, fc * 100, 201, 0);
  near(high[100].phase, 45, 0.001);
  near(high[100].db, -3.0103, 0.0001);
  assert.throws(() => bode(rc, r, "Vin", ["C1.0", "R1.1"], 1, 100, 2, 0), /same net/);
});
test("fault effects are reversible and affect scope and AC solves", () => {
  const d = deck("V1 in 0 10\nR1 in out 1k\nR2 out 0 1k");
  near(mean(simulate(d).traces.R2.volts), 5, 0.001);
  for (const fault of ["open", "short"]) {
    d.parts[1].fault = fault;
    const r = simulate(d),
      factor = fault === "open" ? 0 : 1;
    near(bode(d, r, "V1", ["R2.0", "R2.1"], 1, 10, 2, 0)[0].ratio, factor);
    near(mean(r.traces.R2.volts), 10 * factor, 0.001);
  }
  near(mean(simulate(healthy(d)).traces.R2.volts), 5, 0.001);
  const bridge = circuit("Full-wave power supply");
  bridge.parts[1].fault = "short";
  const r = simulate(bridge);
  assert.ok(rms(r.traces.R1.volts) < 0.2);
  for (const i of [0, 50, 100, 170])
    near(
      [0, 1, 2, 3].reduce((sum, k) => sum + r.terminals["B1." + k].amps[i], 0),
      0,
      0.0001,
    );
});
test("thermal curve predicts initial, one time constant, threshold and asymptote", () => {
  const d = deck("V1 x 0 10\nR1 x 0 100");
  Object.assign(d.parts[1], { theta: 30, heatCapacity: 2, tempLimit: 40 });
  const r = simulate(d),
    t = temperatures(d, r, 25, 60)[0];
  assert.equal(t.id, "R1");
  near(t.loss, metric(r.traces.R1, "Average power"));
  near(t.at(0), 25);
  near(t.at(t.timeToLimit), 40);
  near(t.steady, 55, 0.04);
  near(t.now, 25 + t.loss * 30 * (1 - 1 / Math.E));
  const b = circuit("Full-wave power supply"),
    loss = temperatures(b, simulate(b), 25, 120).find((t) => t.id === "B1").loss;
  assert.ok(loss > 0.1 && loss < 0.5);
});
test("seeded batches reproduce draws, respect tolerances and report yield and correlations", () => {
  for (const dist of ["Normal", "Uniform"]) {
    const a = random(37),
      b = random(37);
    for (let i = 0; i < 50; i++) {
      const sample = sampleDesign(rc, a, dist);
      assert.deepEqual(sample, sampleDesign(rc, b, dist));
      assert.ok(sample.parts[1].v >= 950 && sample.parts[1].v <= 1050);
      assert.equal(sample.parts[0].v, rc.parts[0].v);
    }
  }
  const s = distributionOf(
    [1, 3, 2, 4].map((v, index) => ({ index, value: v, values: [-v, 0] })),
    1,
    3,
  );
  near(s.avg, 2.5);
  near(s.percentile(0.5), 2.5);
  near(s.dev, Math.sqrt(1.25));
  assert.equal(s.good, 3);
  near(s.impact[0].r, -1);
});
test("every starter PCB routes all terminals and keeps distinct nets isolated", () => {
  for (const d of [...library, ...Object.values(decks).map(deck)]) {
    const b = layout(d);
    assert.equal(b.pads.length, d.parts.flatMap(pins).length);
    assert.equal(b.missed.length, 0, d.name);
    const seen = new Map(),
      edges = new Map();
    function register(k, net) {
      if (seen.has(k)) assert.equal(seen.get(k), net, d.name + " at " + k);
      else {
        seen.set(k, net);
        edges.set(k, new Set());
      }
    }
    function join(a, b) {
      edges.get(a).add(b);
      edges.get(b).add(a);
    }
    const pinKey = new Map();
    for (const { key, x, y, net, drill } of b.pads) {
      const a = [x, y, 0].join(),
        z = [x, y, 1].join();
      register(a, net);
      if (drill !== 0) {
        register(z, net);
        join(a, z);
      }
      pinKey.set(key, a);
    }
    for (const { x, y, net } of b.vias ?? []) {
      const a = [x, y, 0].join(),
        z = [x, y, 1].join();
      register(a, net);
      register(z, net);
      join(a, z);
    }
    for (const { points, layer, net } of b.tracks) {
      let last;
      for (const [x, y] of points) {
        const k = [x, y, layer].join();
        register(k, net);
        if (last) join(k, last);
        last = k;
      }
    }
    for (const [a, z] of d.wires) {
      const todo = new Set([pinKey.get(a)]);
      for (const k of todo) edges.get(k).forEach((neighbor) => todo.add(neighbor));
      assert.ok(todo.has(pinKey.get(z)), d.name + " " + a + " → " + z);
    }
  }
});
