import assert from "node:assert/strict";
import test from "node:test";
import { unzipSync, strFromU8 } from "fflate";
import { readPcbDoc } from "../../board-lab/src/altium.ts";
import { library, part, pins } from "../../circuit-lab/src/model.ts";
import { simulate } from "../../circuit-lab/src/solver.ts";
import { readDesign } from "../../circuit-lab/src/projects.ts";
import { presets, families, connectorPattern, readConnector } from "../../circuit-lab/src/connectors.ts";
import { newConnector, pinPairs, patchConnector } from "../../circuit-lab/src/pinMap.ts";
import { network, nameNets } from "../../circuit-lab/src/network.ts";
import { connectorExample } from "../src/routedExamples.ts";
import { base, geometry, check, pt } from "../src/board.ts";
import { propose, signature, syncNetNames } from "../src/changes.ts";
import { openBoard, saveBoard, netList, artwork } from "../src/files.ts";
import { stack, dielectrics } from "../src/stack.ts";
import { changeStack, complete } from "../src/routing.ts";
import { cadPack } from "../src/cadPack.ts";
const empty = library.find((d) => !d.parts.length);
const fresh = (s = presets.header) => patchConnector(empty, newConnector(empty), s, [], []);
test("Every supported connector geometry has distinct plated contacts, stable numbering and correct pitch", () => {
  for (const [type, f] of Object.entries(families)) {
    for (const pitch of f.pitches)
      for (const rows of f.rows) {
        const s = readConnector({ type, pitch, rows, columns: f.max });
        const d = readDesign(fresh(s)),
          b = base(d),
          g = geometry(b);
        const contacts = rows * f.max;
        assert.equal(g.nets.length, contacts);
        assert.equal(g.pads.length, contacts);
        assert.equal(pins(d.parts[0]).length, contacts);
        const lands = connectorPattern(s).lands;
        for (const [i, l] of lands.entries()) {
          assert.equal(l.number, String(i + 1));
          assert.equal(l.terminal, i);
          assert.ok(l.w > l.drill && l.drill > 0);
          if (i >= rows) assert.ok(Math.abs(l.x - lands[i - rows].x - pitch) < 1e-8);
        }
        assert.deepEqual(check(b).issues, []);
        assert.deepEqual(openBoard(saveBoard(b)).design, d);
      }
  }
  for (const invalid of [
    { rows: 3 },
    { type: "xyz" },
    { columns: 0 },
    { pitch: 1 },
    { rows: 1.1 },
    { columns: 21 },
  ]) {
    assert.throws(() => readConnector({ ...presets.header, ...invalid }));
  }
});
test("Breakout maps support reversed numbering, split banks, overrides, and clearing a shortened header", () => {
  const a = fresh(presets.boxed),
    j = a.parts[0];
  assert.deepEqual(pinPairs(j, 4, "reverse"), ["J1.9", "J1.8", "J1.7", "J1.6"]);
  assert.deepEqual(pinPairs(j, 6, "even"), ["J1.1", "J1.3", "J1.5", "J1.7", "J1.9", ""]);
  const targets = pinPairs(j, 6, "odd");
  targets[2] = "J1.7";
  const b = patchConnector(a, newConnector(a), presets.header, targets, ["TX", "", "", "", "SCK"]);
  assert.equal(b.parts[1].id, "J2");
  assert.equal(network(b).node.get("J1.7"), network(b).node.get("J2.2"));
  b.ground = "J2.4";
  b.probes = { input: { kind: "V", a: "J2.5" } };
  const d = patchConnector(b, b.parts[1], presets.terminal, ["keep", ""], ["TX"]);
  assert.equal(d.ground, undefined);
  assert.equal(d.probes?.input, undefined);
  assert.deepEqual(d.nodeLabels, { "J2.0": "TX" });
  assert.deepEqual(d.wires, [["J2.0", "J1.0"]]);
  assert.notEqual(signature(d), signature(b));
  assert.doesNotThrow(() => readDesign(d));
  assert.throws(() => patchConnector(d, newConnector(d), presets.terminal, ["J1.10"], []));
});
test("Adding external contacts does not short, load, or change a powered circuit", () => {
  const d = {
    ...empty,
    parts: [part("dc", "V1", 100, 180), part("r", "R1", 380, 180)],
    wires: [
      ["V1.0", "R1.0"],
      ["V1.1", "R1.1"],
    ],
  };
  const design = patchConnector(d, newConnector(d), presets.header, ["V1.0", "V1.1"], ["VIN", "GND"]);
  const r = simulate(design);
  assert.deepEqual(r.traces.R1, simulate(d).traces.R1);
  assert.deepEqual(r.traces.J1.volts, r.traces.V1.volts);
  assert.ok(r.traces.J1.amps.every((a) => a === 0));
  assert.deepEqual(r.warnings, []);
  const before = complete({ ...base(d), layers: 4 });
  const { next } = propose(before, design);
  assert.equal(next.layers, 4);
  assert.deepEqual(next.positions.slice(0, 2), before.positions);
  assert.equal(check(next).missing.length, 2);
});
test("Four-layer routes, labels and stack survive save, reload and both CAD formats", () => {
  const b = connectorExample();
  assert.equal(check(b).missing.length, 0);
  assert.deepEqual(check(b).issues, []);
  assert.deepEqual(stack(b), [0, 2, 3, 1]);
  assert.ok(Math.abs(dielectrics(b).reduce((a, v) => a + v, (4 * b.foil) / 1000) - 1.6) < 1e-5);
  assert.deepEqual(openBoard(saveBoard(b)), b);
  assert.throws(() => openBoard(saveBoard({ ...b, layers: 2 })), /layer/);
  assert.throws(() => openBoard(saveBoard({ ...b, layers: 3 })), /layer/);
  assert.equal((netList(b).match(/All four/g) ?? []).length, 32);
  for (const layer of stack(b)) assert.equal(artwork(b, layer).split("<polyline").length, 5);
  const pack = cadPack(b),
    docs = unzipSync(pack.bytes);
  assert.equal(pack.warning, "");
  assert.equal(Object.keys(docs).length, 9);
  const byExt = (ext) => docs[Object.keys(docs).find((k) => k.endsWith(ext))];
  const pcb = readPcbDoc(byExt(".PcbDoc"));
  assert.equal(pcb.pads.length, 36);
  assert.ok(Math.abs(pcb.thickness - 1.6) < 1e-4);
  assert.equal(pcb.stack.filter((l) => l.name.startsWith("Mid-Layer")).length, 2);
  for (const l of [1, 2, 3, 32]) assert.equal(pcb.tracks.filter((t) => t.layer === l).length, 4);
  const other = strFromU8(byExt(".kicad_pcb"));
  for (const name of ["F.Cu", "In1.Cu", "In2.Cu", "B.Cu"]) assert.ok(other.includes(name));
});
test("Moving back to two layers preserves outer traces and only reopens inner ones when requested", () => {
  const b = connectorExample(),
    plan = changeStack(b, 2, false);
  assert.equal(plan.affected, 8);
  assert.equal(check(plan.next).missing.length, 8);
  assert.deepEqual(
    plan.next.routes,
    b.routes.filter((r) => r.legs[0].layer < 2),
  );
  const { next } = changeStack(b, 2);
  assert.deepEqual(check(next).issues, []);
  assert.equal(check(next).missing.length, 0);
  assert.ok(next.routes.every((r) => r.legs.every((l) => l.layer < 2)));
  assert.deepEqual(changeStack(next, 4).next.routes, next.routes);
  assert.deepEqual(stack(base(b.design)), [0, 1]);
});
test("Crossing inner layers isolate copper while through vias affect every layer", () => {
  const b = connectorExample();
  const g = geometry(b);
  const a = b.routes[0],
    c = b.routes[2];
  const pad = (k) => pt(g.byKey.get(k));
  const y = 12;
  const p = pad(a.from),
    q = pad(c.from);
  const crossing = [(p[0] + q[0]) / 2, y];
  a.legs = [{ layer: 2, points: [p, crossing, pad(a.to)] }];
  c.legs = [{ layer: 3, points: [q, crossing, pad(c.to)] }];
  assert.deepEqual(check(b).issues, []);
  c.legs[0].layer = 2;
  assert.ok(check(b).issues.some((e) => e.title.includes("Short")));
  c.legs[0].layer = 3;
  a.legs = [
    { layer: 2, points: [p, crossing] },
    { layer: 0, points: [crossing, pad(a.to)] },
  ];
  assert.equal(check(b).viaCount, 1);
  assert.ok(check(b).issues.some((e) => e.title.includes("Short")));
});
test("Renaming a net from either end updates a single label, retains routing and can be cleared", () => {
  const original = connectorExample();
  const a = nameNets(
    original.design,
    new Map([
      ["J2.7", "  I2C_SDA  "],
      ["J1.1", "I2C_SCL"],
    ]),
  );
  assert.equal(a.nodeLabels["J1.0"], undefined);
  assert.equal(a.nodeLabels["J2.7"], "I2C_SDA");
  const n = network(a);
  assert.equal(n.labels[n.node.get("J1.0")], "I2C_SDA");
  const b = syncNetNames(original, a);
  assert.equal(b.routes, original.routes);
  assert.equal(b.positions, original.positions);
  assert.equal(b.layers, 4);
  assert.equal(b.design.nodeLabels["J2.7"], "I2C_SDA");
  assert.equal(original.design.nodeLabels["J1.0"], "IO01");
  assert.equal(syncNetNames(original, { ...a, wires: a.wires.slice(1) }), original);
  assert.deepEqual(openBoard(saveBoard(b)), b);
  assert.equal(check(b).missing.length, 0);
  assert.equal(netList(b).split("I2C_SDA").length, 3);
  const files = unzipSync(cadPack(b).bytes);
  const pcb = readPcbDoc(files[Object.keys(files).find((n) => n.endsWith(".PcbDoc"))]);
  assert.ok(pcb.nets.includes("I2C_SDA"));
  const other = strFromU8(files[Object.keys(files).find((n) => n.endsWith(".kicad_pcb"))]);
  assert.ok(other.includes("I2C_SCL"));
  const clear = nameNets(a, new Map([["J1.0", " "]]));
  assert.equal(network(clear).labels[n.node.get("J2.7")], "");
  assert.throws(() => nameNets(a, new Map([["J1.1", "TOO_LONG".repeat(10)]])));
});
test("Connector edits replace inherited labels and never join disconnected nets by name", () => {
  const original = connectorExample().design;
  const edited = patchConnector(original, original.parts[1], presets.socket, Array(8).fill("keep"), [
    "CS",
    "CS",
  ]);
  const n = network(edited);
  assert.equal(n.labels[n.node.get("J1.14")], "CS");
  assert.equal(n.labels[n.node.get("J2.1")], "CS");
  assert.notEqual(n.node.get("J2.0"), n.node.get("J2.1"));
  assert.deepEqual(edited.wires, original.wires);
  const split = { ...edited, wires: edited.wires.filter((w) => !w.includes("J2.0")) };
  const s = network(split);
  assert.equal(s.labels[s.node.get("J2.0")], "CS");
  assert.equal(s.labels[s.node.get("J1.14")], "");
  assert.throws(() =>
    nameNets(
      edited,
      new Map([
        ["J2.0", "A"],
        ["J1.14", "B"],
      ]),
    ),
  );
});
