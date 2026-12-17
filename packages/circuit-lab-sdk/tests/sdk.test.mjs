import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepare, simulate, fromObservations, launch, listComponents, version } from "../dist/index.js";
import { readFile } from "../../../apps/circuit-lab/src/projects.ts";
import { network } from "../../../apps/circuit-lab/src/network.ts";
import { consume, stage } from "../src/transfer.ts";
const load = (name) => JSON.parse(readFileSync(new URL("../examples/" + name + ".json", import.meta.url)));
const rc = () => load("circuit");
const convert = (s = load("source"), o = load("observations"), b = load("setup")) => fromObservations(s, o, b);
function ready(result) {
  assert.equal(result.status, "ready", JSON.stringify(result.issues));
  return result;
}
test("synthetic observed pins produce the same lab graph as reviewed circuit JSON", () => {
  assert.equal(version, "1.0.0");
  const r = ready(convert());
  assert.deepEqual(r, prepare(rc()));
  assert.deepEqual(r.fixtureRefs, ["VTEST", "RLOAD"]);
  assert.equal(r.warnings.length, 2);
  const d = readFile(r.projectJSON);
  const { labels, node } = network(d);
  assert.equal(labels[0], "GND");
  assert.equal(labels[node.get("R17.1")], "FILTER_OUT");
  assert.equal(d.parts[1].v, 0.1);
  assert.equal(d.parts[3].v, 10000);
  assert.equal(node.get("VTEST.0"), node.get("R17.0"));
  assert.deepEqual(d.probes, { input: { kind: "V", a: "R17.0" }, output: { kind: "V", a: "R17.1" } });
});
test("setup approval cannot carry over to a different snippet", () => {
  const bench = load("setup");
  bench.snippetId = "example-018";
  assert.equal(convert(undefined, undefined, bench).issues[0].code, "stale");
});
test("separate sources may not drive the same rails", () => {
  const c = rc();
  c.fixtures.push({ ...c.fixtures[0], ref: "VOTHER", pins: { 1: "GND", 2: "PWM_IN" } });
  assert.equal(prepare(c).issues[0].code, "parallel_sources");
});
test("reject a bypassed resistor even when its signal net is otherwise valid", () => {
  const c = rc();
  c.parts.push({ ...c.parts[0], ref: "R3", pins: { 1: "PWM_IN", 2: "PWM_IN" } });
  assert.equal(prepare(c).issues[0].code, "bypassed");
});
test("reference patterns in the published schemas accept normal uppercase designators", () => {
  for (const key of ["source", "circuit", "observations", "setup"]) {
    const { properties: p } = JSON.parse(
      readFileSync(new URL("../data/" + key + ".schema.json", import.meta.url)),
    );
    const pattern = p.models?.propertyNames.pattern ?? (p.parts ?? p.pins).items.properties.ref.pattern;
    assert.match("C8", new RegExp(pattern));
    assert.match("r17", new RegExp(pattern));
  }
});
test("solver returns real RC transients with time base and model disclosures", () => {
  const r = simulate(ready(convert()));
  assert.equal(r.status, "ok");
  assert.equal(r.A.samples.length, 1081);
  assert.equal(r.B.samples.length, r.A.samples.length);
  assert.ok(Math.abs(r.B.mean - 1.5) < 0.005);
  assert.ok(r.B.max > 2.95 && r.B.max < 3.01);
  assert.ok(Math.abs(1080 * r.dt - 0.003) < 1e-9);
  assert.ok(r.warnings[0].includes("R17"));
  assert.equal(simulate(convert(), { startup: true, cycles: 1 }).startTime, 0);
  assert.equal(simulate(convert(), { cycles: Infinity }).status, "failed");
});
test("generic DC divider and signed current probe", () => {
  const c = rc();
  c.parts.pop();
  c.fixtures = [
    { ref: "V1", kind: "dc", unit: "mV", value: 5000, pins: { 1: "PWM_IN", 2: "GND" } },
    { ...c.fixtures[1], value: 1 },
  ];
  c.probes = { A: { plus: "PWM_IN", minus: "FILTER_OUT" }, B: { ref: "R17", pin: "1" } };
  const result = simulate(ready(prepare(c)));
  assert.ok(Math.abs(result.A.mean - 2.5) < 1e-4);
  assert.ok(Math.abs(result.B.mean - 0.0025) < 1e-6);
  assert.equal(result.B.unit, "A");
});
test("explicit model IDs must agree with the source and nominal value", () => {
  const c = rc();
  const p = c.parts[0];
  p.model = p.partNumber = "RC1206FR-071KL";
  assert.equal(readFile(ready(prepare(c)).projectJSON).parts[0].advanced.preset, p.model);
  p.value = 1200;
  assert.equal(prepare(c).issues[0].code, "value_mismatch");
  p.partNumber = "DIFFERENT";
  assert.equal(prepare(c).issues[0].code, "model_mismatch");
});
test("use terminal names for a transistor and explicit no-connect on a header", () => {
  const c = rc();
  c.parts.push(
    { ref: "Q1", kind: "npn", unit: "beta", value: 90, pins: { C: "PWM_IN", B: "FILTER_OUT", E: "GND" } },
    {
      ref: "J1",
      kind: "connector",
      value: 0,
      unit: "none",
      connector: { type: "header", columns: 2, rows: 1, pitch: 2.54 },
      pins: { "Pin 1": "FILTER_OUT", "Pin 2": null },
    },
  );
  const { node } = network(readFile(ready(prepare(c)).projectJSON));
  assert.equal(node.get("Q1.0"), node.get("VTEST.0"));
  assert.equal(node.get("Q1.1"), 0);
  assert.equal(node.get("Q1.2"), node.get("J1.0"));
  assert.notEqual(node.get("J1.1"), 0);
});
test("a masked return yields a located question and no project", () => {
  const r = convert(undefined, load("needs-review"));
  assert.equal(r.status, "needs_review");
  assert.equal(r.issues[0].path, "C8.2");
  assert.ok(r.issues[0].at.y > 0.7);
  assert.ok(!("projectJSON" in r));
});
for (const [code, change] of [
  ["schema", (c) => (c.version = 2)],
  ["schema", (c) => (c.secret = "bad")],
  ["schema", (c) => (c.parts[1].value = Infinity)],
  ["unit", (c) => (c.parts[0].unit = "F")],
  ["parameter", (c) => (c.parts[0].value = -5)],
  ["component", (c) => (c.parts[0].kind = "regulator")],
  ["component", (c) => (c.parts[1].kind = "constructor")],
  ["missing_pin", (c) => delete c.parts[1].pins["2"]],
  ["pin", (c) => (c.parts[0].pins["3"] = "GND")],
  ["model_required", (c) => delete c.parts[1].model],
  ["model", (c) => (c.parts[0].model = "fake")],
  ["duplicate_ref", (c) => (c.parts[0].ref = "c8")],
  ["frequency", (c) => delete c.fixtures[0].hz],
  ["unknown_net", (c) => (c.probes.A = "N2")],
  ["source_required", (c) => (c.fixtures = [])],
  ["shorted_source", (c) => (c.fixtures[0].pins["2"] = "PWM_IN")],
  ["dangling", (c) => (c.parts[0].pins["2"] = "LONE")],
  ["floating", (c) => c.parts.push({ ...c.parts[0], ref: "R3", pins: { 1: "X", 2: "Y" } })],
])
  test("reject " + code, () => {
    const c = rc();
    change(c);
    const r = prepare(c);
    assert.equal(r.issues[0].code, code);
    assert.ok(!("projectJSON" in r));
  });
for (const [code, change] of [
  ["schema", (o) => (o.nets[0].at.x = 2)],
  ["stale", (o) => (o.revision = "old")],
  ["duplicate_pin", (o) => o.pins.push(o.pins[0])],
  ["label_collision", (o) => (o.nets[0].label = "GND")],
  ["uncertain_pin", (o) => (o.pins[0].basis = "uncertain")],
  ["unknown_net", (o) => (o.pins[0].netId = "bad")],
  ["missing_pin", (o) => o.pins.pop()],
  ["mapping", (_, b) => delete b.models.R17],
  ["pin_map", (_, b) => delete b.models.R17.pinMap["1"]],
])
  test("observation check " + code, () => {
    const o = load("observations"),
      b = load("setup");
    change(o, b);
    const r = convert(undefined, o, b);
    assert.equal(r.issues[0].code, code);
  });
test("registry returns isolated data with ASCII logical pins", () => {
  const components = listComponents();
  assert.equal(components.length, 32);
  assert.ok(components.find((c) => c.kind === "opamp").pins.includes("IN-"));
  const r = components.find((c) => c.kind === "r");
  r.profiles[0].values.tcr = -1;
  assert.notEqual(listComponents().find((c) => c.kind === "r").profiles[0].values.tcr, -1);
});
test("launch token contains no payload, is single-use, and expires", () => {
  const map = new Map(),
    sessionStorage = {
      getItem: (k) => map.get(k),
      setItem: (k, v) => map.set(k, v),
      removeItem: (k) => map.delete(k),
    };
  const hash = stage({ sessionStorage }, "test data");
  assert.match(hash, /^#sdk=[a-f0-9-]{36}$/);
  assert.equal(consume(hash, sessionStorage), "test data");
  assert.throws(() => consume(hash, sessionStorage));
  const expired = stage({ sessionStorage }, "test data");
  for (const k of map.keys()) map.set(k, JSON.stringify({ project: "expired", expires: 1 }));
  assert.throws(() => consume(expired, sessionStorage));
  assert.equal(map.size, 0);
  assert.equal(launch(convert()).status, "blocked");
});
