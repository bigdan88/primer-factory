import test from "node:test";
import assert from "node:assert/strict";
import {
  reverseDiode,
  library,
  devices,
  blocks,
  part,
  pins,
  pinNames,
  isControlled,
  isAmp,
  isFet,
  isBjt,
} from "../src/model.ts";
import { mean, simulate } from "../src/solver.ts";
import { bode } from "../src/frequency.ts";
import { importSpice, decks } from "../src/spice.ts";
import { layout } from "../src/pcb.ts";
import { decodeShare, encodeShare } from "../src/projects.ts";
import { temperatures } from "../src/studies.ts";
const build = (name) => structuredClone(library.find((s) => s.name === name));
const close = (x, y, band = 0.001) => assert.ok(Math.abs(x - y) < band, x + " expected " + y);
const run = (d) => {
  const r = simulate(d, 1);
  assert.deepEqual(r.warnings, [], d.name);
  return r;
};
const peak = (r, k) => Math.max(...r.traces[k].volts);

test("the two rectifiers have different pulse counts and different conduction drops", () => {
  assert.equal(devices.bridge[0], "Full-wave bridge rectifier");
  assert.deepEqual(
    blocks.find((b) => b.name === "Half-wave rectifier").parts.map((p) => p.k),
    ["diode", "r"],
  );
  const waves = ["Half-wave rectifier", "Full-wave bridge rectifier"].map((name) => run(build(name)).traces.R1.volts);
  const count = (t) => t.filter((v, i) => v > 2 && t[i - 1] <= 2).length;
  assert.deepEqual(waves.map(count), [1, 2]);
  close(Math.max(...waves[0]) - Math.max(...waves[1]), 0.7, 0.03);
  assert.ok(peak(run(build("Schottky rectifier")), "R1") > Math.max(...waves[0]) + 0.35);
});

test("both BJT polarities draw base current and leave saturation with a large base resistor", () => {
  for (const name of ["NPN low-side switch", "PNP high-side switch"]) {
    const d = build(name);
    const sat = run(d);
    assert.ok(peak(sat, "R2") > 11.5);
    d.parts.find((p) => p.id === "R1").v = 47000;
    const active = run(d),
      i = active.traces.R2.volts.indexOf(peak(active, "R2"));
    const base = active.terminals["Q1.2"].amps[i],
      collector = active.terminals["Q1.0"].amps[i];
    assert.ok(name[0] === "N" ? base > 0 : base < 0);
    close(collector / base, 100, 0.0001);
    assert.ok(peak(active, "R2") < peak(sat, "R2") * 0.3);
  }
});
test("enhancement MOS gates insulate and depletion FETs conduct at zero bias", () => {
  for (const name of [
    "N-MOSFET gate drive",
    "P-MOSFET high-side switch",
    "N-JFET cutoff",
    "P-JFET cutoff",
    "Depletion MOSFET",
  ]) {
    const d = build(name),
      q = d.parts.find((p) => isFet(p.k)),
      r = run(d);
    const on = ["pmos", "njfet", "ndmos"].includes(q.k) ? 90 : 270;
    const other = 360 - on;
    assert.ok(r.traces.R2.volts[on] > 8.8, name);
    close(r.traces.R2.volts[other], 0);
    close(mean(r.terminals[q.id + ".2"].amps), 0);
  }
  const d = build("N-MOSFET gate drive");
  d.parts.find((p) => p.id === "M1").v = 6;
  close(peak(run(d), "R2"), 0);
});
test("MOS body diode passes reverse current with the channel off", () => {
  const { design } = importSpice("V1 supply 0 -5\nR1 supply drain 100\nM1 drain 0 0 0 NMOS");
  const r = run(design);
  close(mean(r.traces.M1.volts), -0.7043);
  assert.ok(mean(r.traces.M1.amps) < -0.04);
});
test("feedback gain, Bode response, clipping and both power pins", () => {
  const d = build("Non-inverting op-amp");
  const r = run(d);
  close(peak(r, "U1") / peak(r, "V1"), 2);
  const response = bode(d, r, "V1", ["U1.0", "U1.1"], 10, 10000, 5, 50);
  response.forEach((x) => close(x.ratio, 2));
  assert.ok(mean(r.terminals["U1.4"].amps) > 0);
  assert.ok(temperatures(d, r, 25, 60).find((p) => p.id === "U1").loss > 0);
  d.parts.find((p) => p.id === "R1").v = 30000;
  close(peak(run(d), "U1"), 12, 0.01);
  const follower = run(build("Op-amp voltage follower"));
  close(peak(follower, "U1"), peak(follower, "V1"));
  d.wires = d.wires.filter((pair) => !pair.includes("U1.4"));
  const open = simulate(d);
  assert.match(open.warnings.join(" "), /open terminal/);
  close(peak(open, "U1"), 0);
});
test("the comparator changes duty with its reference and accepts input offset", () => {
  const d = build("Comparator threshold");
  const base = mean(run(d).traces.U1.volts);
  close(base, 6, 0.05);
  d.parts.find((p) => p.id === "U1").v = 100;
  assert.ok(mean(run(d).traces.U1.volts) < base);
  d.parts.find((p) => p.id === "V3").v = 4;
  close(peak(run(d), "U1"), 0);
});
test("diode variants limit positive, negative and optical signals", () => {
  const clamp = run(build("Bidirectional TVS clamp")).traces.R2.volts;
  close(Math.min(...clamp), -6, 0.01);
  close(Math.max(...clamp), 6, 0.01);
  close(peak(run(build("Zener regulator")), "R2"), 5.1, 0.04);
  const small = run(build("Signal diode limiter")).traces.R2.volts;
  close(Math.max(...small), 0.65, 0.05);
  assert.ok(Math.min(...small) < -10);
  const d = build("Photodiode sensor");
  const bright = peak(run(d), "R2");
  d.parts.find((p) => p.k === "photo").v = 0;
  assert.ok(peak(run(d), "R2") > bright + 1);
});
test("every new device conserves terminal current and survives rotation, project sharing and board layout", () => {
  for (const k of Object.keys(devices).filter(isControlled)) {
    const d = build(
      isAmp(k)
        ? "Comparator threshold"
        : isFet(k)
          ? "N-MOSFET gate drive"
          : isBjt(k)
            ? "NPN low-side switch"
            : "Signal diode limiter",
    );
    const index = d.parts.findIndex((p) => isControlled(p.k)),
      old = d.parts[index];
    d.parts[index] = part(k, old.id, old.x, old.y, old.rot);
    const r = run(d),
      q = d.parts[index],
      n = pinNames(k).length;
    const ports = pins(q).map((p) => r.terminals[p.key]);
    for (let i = 0; i <= r.steps; i++)
      close(
        ports.reduce((sum, t) => sum + t.amps[i], 0),
        0,
        1e-8,
      );
    for (let rot = 0; rot < 4; rot++) {
      q.rot = rot;
      const coords = pins(q).map((p) => p.x + "," + p.y);
      assert.equal(new Set(coords).size, n);
      const pcb = layout(decodeShare(encodeShare(d)));
      const site = pcb.sites.find((s) => s.p.id === old.id);
      assert.equal(new Set(site.pads.map((p) => p.x + "," + p.y)).size, n);
    }
  }
});
test("SPICE imports Q, M, J and reverse breakdown models with standard external pin order", () => {
  const { design } = importSpice(decks["NPN switch"]);
  assert.equal(design.parts.find((p) => p.id === "Q1").v, 100);
  assert.ok(peak(run(design), "Rc") > 11);
  for (const [line, model, kind, value] of [
    ["M1 a g 0 0 ma", "NMOS(VTO=3.5)", "nmos", 3.5],
    ["M1 a g 0 0 ma", "PMOS(VTO=1.5)", "pdmos", 1.5],
    ["J1 a g 0 ma", "NJF(VTO=-4)", "njfet", -4],
    ["Q1 a g 0 ma", "NPN(BF=80)", "npn", 80],
  ]) {
    const { design, nodes } = importSpice("V1 g 0 2\nR1 a 0 1000\n" + line + "\n.model ma " + model);
    const q = design.parts[2];
    assert.equal(q.k, kind);
    assert.equal(q.v, value);
    assert.ok(nodes.get("g").includes(q.id + ".2"));
    assert.ok(nodes.get("0").includes(q.id + ".1"));
  }
  const z = importSpice("V1 a 0 5\nD1 0 a Dz\n.model Dz D (BV = 3.3)").design.parts[1];
  assert.equal(z.k, "zener");
  assert.equal(z.v, 3.3);
  assert.throws(() => importSpice("M1 a g 0 b nmos"), /bulk/);
});
test("reversing a diode swaps its physical net assignments and preserves probes", () => {
  const d = build("Signal diode limiter");
  d.probes = { input: { kind: "V", a: "D1.0" }, output: { kind: "wire", a: "R1.1", b: "D1.0" } };
  d.nodeLabels = { "D1.0": "sense" };
  d.ground = "D1.1";
  const flipped = reverseDiode(d, "D1");
  assert.equal(flipped.probes.input.a, "D1.1");
  assert.equal(flipped.probes.output.b, "D1.1");
  assert.equal(flipped.nodeLabels["D1.1"], "sense");
  assert.equal(flipped.ground, "D1.0");
  const volts = run(flipped).traces.R2.volts;
  assert.ok(Math.max(...volts) > 10);
  close(Math.min(...volts), -0.65, 0.05);
  assert.deepEqual(reverseDiode(flipped, "D1"), d);
});
test("each diode conducts on a different half-cycle in the center-tapped circuit", () => {
  const r = run(build("Center-tapped full-wave rectifier"));
  const { D1, D2, R1 } = r.traces;
  assert.ok(D1.amps[90] > 0.15 && D2.amps[270] > 0.15);
  close(D1.amps[270], 0);
  close(D2.amps[90], 0);
  close(R1.volts[90], R1.volts[270]);
  assert.ok(R1.volts[90] > peak(run(build("Full-wave bridge rectifier")), "R1") + 0.6);
});
