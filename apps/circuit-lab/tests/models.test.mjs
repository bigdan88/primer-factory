import { makeSaved, loadSaved, savedList } from "../src/savedModels.ts";
import { curve } from "../src/curves.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { library, devices, part, pinNames } from "../src/model.ts";
import { simulate, rms, mean, span } from "../src/solver.ts";
import { thermalDefaults, temperatures, tolerance, sampleDesign } from "../src/studies.ts";
import { bode } from "../src/frequency.ts";
import { assess, exceeded } from "../src/ratings.ts";
import { choose, catalog, profileOf, modified, modelName } from "../src/catalog.ts";
import { editValue, replacePart, modelReport, referenceType } from "../src/modelReport.ts";
import { toggle, resolve, keys, bounds, operatingParams, inductance, diodeKnee } from "../src/parameters.ts";
import { readFile, readDesign, saveFile, decodeShare, encodeShare } from "../src/projects.ts";

const get = (name) => structuredClone(library.find((d) => d.name === name));
const find = (d, id) => d.parts.find((p) => p.id === id);
function model(p, values = {}) {
  const t = toggle(p, true);
  return { ...t, advanced: { ...t.advanced, values: { ...t.advanced.values, ...values } } };
}
const device = (k, v = devices[k][3], id = "X1") => part(k, id, 360, 180, 1, v);
const near = (x, target, tol = 1e-5) => assert.ok(Math.abs(x - target) < tol, x + " != " + target);
function loop(load, source = device("dc", 12, "V1")) {
  return {
    name: "Test loop",
    parts: [source, load],
    wires: [
      ["V1.0", load.id + ".0"],
      [load.id + ".1", "V1.1"],
    ],
    input: "V1",
    output: load.id,
    focus: load.id,
    hint: "",
  };
}
function preset(p, name) {
  const rec = catalog[p.k].find((q) => q.id === name);
  assert.ok(rec, name);
  return choose(p, rec);
}

test("The checkbox is per instance and disabled settings bypass the model exactly", () => {
  const d = get("Full-wave power supply");
  const c = find(d, "C1");
  const a = simulate(d);
  const detailed = editValue(toggle(c, true), "series", 3);
  const basic = toggle(detailed, false);
  assert.equal(resolve(c), undefined);
  assert.equal(resolve(basic), undefined);
  assert.deepEqual(toggle(basic, true), detailed);
  assert.deepEqual(simulate(replacePart(d, basic)), a);
  assert.equal(+span(a.traces.R1.volts).toFixed(3), 4.403);
  const changed = simulate(replacePart(d, detailed));
  assert.deepEqual(Object.keys(changed.losses), ["C1"]);
  assert.ok(Math.abs(span(changed.traces.R1.volts) - span(a.traces.R1.volts)) > 0.05);
  const replacement = preset(detailed, "EEUFM1E471");
  assert.equal(toggle(replacement, false).v, 470);
  assert.equal(resolve(toggle(toggle(replacement, false), true)).series, 0.026);
  assert.equal(c.v, 220);
});

test("Every electrical model has editable parameters and multiple bounded, source-linked profiles", () => {
  assert.deepEqual(Object.keys(catalog).sort(), Object.keys(devices).sort());
  for (const [k, choices] of Object.entries(catalog)) {
    if (k === "connector") {
      assert.deepEqual(choices, []);
      continue;
    }
    assert.ok(keys(k).length >= 3);
    assert.ok(choices.length >= 2);
    assert.equal(new Set(choices.map((q) => q.id)).size, choices.length);
    for (const q of choices) {
      const part = choose(device(k), q);
      const label = k + "/" + q.id;
      assert.ok(q.note && q.summary, label);
      assert.equal(new URL(q.source).protocol, "https:");
      assert.deepEqual(profileOf(part), q);
      assert.equal(modified(part), false);
      for (const key of [...q.stated, ...Object.keys(q.values)]) assert.ok(keys(k).includes(key), label + " " + key);
      for (const key of keys(k)) {
        const [min, max] = bounds(k, key),
          n = resolve(part)[key];
        assert.ok(Number.isFinite(n) && min <= n && n <= max, label + " " + key);
      }
      assert.deepEqual(readFile(saveFile(loop(part))).parts[1].advanced, part.advanced);
    }
  }
});

test("Project files and share links preserve enabled and bypassed model settings", () => {
  const d = get("Full-wave power supply");
  d.parts = d.parts.map((p, i) => toggle(choose(p, catalog[p.k][0]), !!(i % 2)));
  for (const clone of [decodeShare(encodeShare(d)), readFile(saveFile(d))]) {
    assert.deepEqual(clone.parts, d.parts);
    assert.deepEqual(simulate(clone, 1).traces, simulate(d, 1).traces);
  }
  const p = find(d, "C1");
  const invalid = [
    null,
    { enabled: "true", values: {} },
    { enabled: true, values: [] },
    { enabled: true, preset: "1N4007", values: {} },
    { enabled: false, values: { cin: 5 } },
    { enabled: true, values: { series: -1 } },
    { enabled: true, values: { series: Infinity } },
    { enabled: false, values: { polar: 0.3 } },
    { enabled: true, values: JSON.parse('{"__proto__":{"x":1}}') },
  ];
  for (const advanced of invalid) assert.throws(() => readDesign(replacePart(d, { ...p, advanced })));
  assert.equal(readFile(saveFile(get("Full-wave power supply"))).parts[0].advanced, undefined);
});

test("All library circuits remain solvable with every checkbox on, including the NPN saturation transition", () => {
  for (const d of library.filter((d) => d.parts.length)) {
    const parts = d.parts.map((p) => model(p));
    const r = simulate({ ...d, parts }, 1);
    assert.deepEqual(r.warnings, [], d.name);
    for (const p of parts) {
      assert.equal(r.traces[p.id].volts.length, r.steps + 1);
      assert.ok(Number.isFinite(r.losses[p.id]) && r.losses[p.id] >= 0, d.name + " " + p.id);
      for (const c of assess(p, r).checks) assert.ok(Number.isFinite(c.measured), d.name + " " + p.id);
    }
    if (d.name === "NPN low-side switch") {
      const t = r.traces.Q1;
      assert.ok(Math.min(...t.volts) > 0.09 && Math.min(...t.volts) < 0.5);
      assert.ok(Math.max(...t.volts) > 11.9);
    }
  }
});

test("All catalog entries work in a connected circuit and conserve terminal current", () => {
  for (const [kind, refs] of Object.entries(catalog)) {
    if (kind === "connector") continue;
    let d = library.find((d) => d.parts.some((p) => p.k === kind)),
      previous = kind;
    if (kind === "current") d = loop(device("r", 100, "R1"), device(kind, 1, "V1"));
    if (kind === "dnpn") {
      d = get("NPN low-side switch");
      previous = "npn";
    }
    if (kind === "dpnp") {
      d = get("PNP high-side switch");
      previous = "pnp";
    }
    if (kind === "pdmos") {
      d = get("P-JFET cutoff");
      previous = "pjfet";
    }
    const p = d.parts.find((o) => o.k === previous);
    for (const ref of refs) {
      const q = choose({ ...p, k: kind }, ref),
        sample = replacePart(d, q);
      const r = simulate(sample, 1);
      assert.deepEqual(r.warnings, [], kind + " " + ref.id);
      assert.ok(Number.isFinite(r.losses[p.id]), ref.id);
      const pins = pinNames(kind).map((_, i) => r.terminals[p.id + "." + i]);
      for (let i = 0; i <= r.steps; i += 11)
        near(
          pins.reduce((s, t) => s + t.amps[i], 0),
          0,
          1e-7,
        );
    }
  }
});

test("Source droop, resistor drift, loss estimates and rating checks use the solved load", () => {
  const supply = model(device("dc", 12, "V1"), { series: 10, amp: 0.04 });
  const load = model(device("r", 100), { temp: 75, tcr: 2000, power: 0.25, leadL: 0, strayC: 0 });
  const d = loop(load, supply),
    r = simulate(d);
  near(mean(r.traces.X1.amps), 0.1);
  near(mean(r.traces.X1.volts), 11);
  near(r.losses.X1, 1.1);
  near(r.losses.V1, 0.1);
  near(temperatures(d, r, 25, 100).find((o) => o.id === "X1").loss, 1.1);
  assert.equal(exceeded(assess(supply, r))[0].label, "Peak current");
  assert.equal(exceeded(assess(load, r))[0].label, "Average loss");
  const unbounded = editValue(load, "power", 0);
  assert.deepEqual(simulate(loop(unbounded, supply)).traces, r.traces);
  assert.equal(exceeded(assess(unbounded, r)).length, 0);
});

test("Source timing, offset and current-source output resistance change the circuit", () => {
  const load = device("r", 100);
  const ramp = simulate(loop(load, model(device("dc", 10, "V1"), { series: 1, ramp: 10 })), 1, true);
  near(ramp.traces.X1.volts[0], 0);
  near(ramp.traces.X1.volts[180], 10 / 1.01);
  const ac = simulate(loop(load, model(device("ac", 2, "V1"), { series: 1, phase: 90, offset: 1 })), 1, true);
  near(ac.traces.X1.volts[0], (Math.SQRT2 * 2 + 1) / 1.01);
  const pulse = model(device("pulse", 5, "V1"), { series: 1, delay: 1000, duty: 25, low: -1, rise: 1000, fall: 1000 });
  const square = simulate(loop(load, pulse), 1, true);
  for (const [index, v] of [
    [0, -1],
    [27, 2],
    [36, 5],
    [99, 2],
    [109, -1],
  ])
    near(square.traces.X1.volts[index], v / 1.01);
  const current = model(device("current", 10, "V1"), { shunt: 0.0001, temp: 75, tcr: 2000 });
  near(mean(simulate(loop(load, current)).traces.X1.volts), -0.55);
});

test("Lossy storage handles precharge, saturation, polarity, DCR and thermal losses", () => {
  const r = 100,
    c = model(device("c", 100), { series: 1, leadL: 0, shunt: 1e6, initialV: 5, polar: 1 });
  const zero = model(device("dc", 0, "V1"), { series: r });
  const first = simulate(loop(c, zero), 1, true);
  near(first.traces.X1.volts[0], (5 * r) / (r + 1 + first.dt / 1e-4));
  near(first.losses.X1, rms(first.traces.X1.amps) ** 2, 1e-8);
  assert.equal(thermalDefaults(c).lossR, 1);
  assert.ok(assess(c, simulate(loop(c, device("dc", -10, "V1")))).notes.some((n) => n.includes("Reverse bias")));
  const coil = model(device("l", 10), { series: 1, sat: 0.1, satDrop: 20, initialI: 1, strayC: 0 });
  near(inductance(coil, 0.1, resolve(coil)), 0.008);
  near(inductance(coil, 0.1, resolve(editValue(coil, "satDrop", 10))), 0.009);
  const drive = simulate(loop(coil, model(device("dc", 3, "V1"), { series: 1 })));
  near(mean(drive.traces.X1.amps), 1.5);
  near(drive.losses.X1, 2.25);
  assert.ok(assess(coil, drive).notes.length);
  const cold = simulate(loop(coil, zero), 1, true);
  assert.ok(cold.traces.X1.amps[0] > 0);
});

test("Forward drops and breakdown voltages are anchored at the test current", () => {
  for (const k of ["diode", "signal", "led", "bridge", "schottky", "tvs", "zener"]) {
    for (const ref of catalog[k]) {
      const p = choose(device(k), ref),
        m = resolve(p);
      assert.ok(diodeKnee(p, m) > 0);
      near(diodeKnee(p, m) + ((k === "tvs" || k === "zener" ? m.reverse : m.series) * m.reference) / 1000, p.v);
    }
  }
  const led = preset(device("led"), "WP7113ID");
  const supply = model(device("dc", 2.9, "V1"), { series: 100 });
  near(mean(simulate(loop(led, supply)).traces.X1.amps), 0.01);
  const reverse = model(device("dc", -8, "V1"), { series: 100 });
  const data = assess(led, simulate(loop(led, reverse)));
  assert.equal(exceeded(data)[0].label, "Peak reverse");
});

test("Transient losses exclude stored energy and displacement current", () => {
  const p = model(device("c", 1), { series: 0, leadL: 0, shunt: 1e6 });
  const d = loop(p, device("ac", 3, "V1")),
    r = simulate(d);
  assert.ok(rms(r.traces.X1.amps) > 0.0008);
  assert.ok(r.losses.X1 < 1e-9);
  const probe = model(device("sw", 0), { shunt: 1e6, strayC: 1000000 });
  const ro = simulate(loop(probe, device("ac", 3, "V1")));
  assert.ok(rms(ro.traces.X1.amps) > 0.0008);
  assert.ok(ro.losses.X1 < 1e-6);
});
test("A low-current TRIAC releases earlier and a cold filament draws inrush", () => {
  const dimmer = get("TRIAC dimmer"),
    q = find(dimmer, "Q1");
  const dim = (hold) => rms(simulate(replacePart(dimmer, model(q, { hold }))).traces.H1.volts);
  assert.ok(dim(0) > dim(250));
  const lamp = get("Lamp switch");
  const warm = simulate(replacePart(lamp, model(find(lamp, "H1"))), 2, true);
  assert.ok(warm.traces.H1.amps[0] > 5 * warm.traces.H1.amps.at(-1));
});

test("The op-amp pole changes Bode rolloff and slew limiting caps the startup slope", () => {
  const d = get("Op-amp voltage follower"),
    u = find(d, "U1");
  const follower = replacePart(d, model(u, { gbw: 1, vos: 0, hi: 0, lo: 0 }));
  const points = bode(follower, simulate(follower), "V1", ["U1.0", "U1.1"], 10, 1e7, 7, 0);
  near(points[5].ratio, Math.SQRT1_2, 0.001);
  near(points[5].phase, -45, 0.05);
  const slow = simulate(replacePart(follower, model(u, { slew: 0.0001, vos: 0, lo: 0 })), 1, true);
  const trace = slow.traces.U1.volts;
  assert.ok(Math.max(...trace) < 1.01);
  for (let i = 1; i < trace.length; i++) assert.ok(Math.abs(trace[i] - trace[i - 1]) < slow.dt * 100.001);
});
test("Open-collector output requires an external pull-up and models hysteresis", () => {
  const d = get("Comparator threshold"),
    u = find(d, "U1");
  const open = replacePart(d, preset(u, "LM393"));
  near(Math.max(...simulate(open).traces.U1.volts), 0);
  const up = { ...open, wires: open.wires.map(([a, b]) => (a === "R1.1" ? [a, "V2.0"] : [a, b])) };
  const r = simulate(up);
  assert.ok(span(r.traces.U1.volts) > 11);
  assert.deepEqual(r.warnings, []);
  const broad = replacePart(d, model(u, { hyst: 4000 }));
  near(span(simulate(broad).traces.U1.volts), 0);
});
test("Monte Carlo uses the detailed spread only while enabled", () => {
  const p = preset(device("r", 100), "RC0805FR-07100RL");
  const r = loop(p);
  assert.equal(tolerance(p), 1);
  near(sampleDesign(r, () => 1, "Uniform").parts[1].v, 101);
  const base = toggle(p, false);
  assert.equal(tolerance(base), 5);
  near(sampleDesign(loop(base), () => 1, "Uniform").parts[1].v, 105);
});
test("Bode uses the series ESR and lead inductance even above self-resonance", () => {
  const d = get("RC low-pass filter");
  const c = model(find(d, "C1"), { series: 20, leadL: 100, shunt: 1e6 });
  const circuit = replacePart(d, c);
  const points = bode(circuit, simulate(circuit), "V1", ["C1.0", "C1.1"], 100, 1e8, 8, 0);
  for (const { hz, ratio } of points) {
    const w = 2 * Math.PI * hz;
    const x = w * 1e-7 - 1 / (w * c.v * 1e-6);
    near(ratio, Math.hypot(20, x) / Math.hypot(1020, x), 1e-6);
  }
});
test("Parts reports exclude disabled settings and distinguish modified, equivalent and hypothetical references", () => {
  const p = preset(device("r", 100), "RC0805FR-07100RL");
  const edited = editValue(p, "temp", 90);
  assert.equal(referenceType(p), "Part");
  assert.equal(referenceType(edited), "Reference only");
  assert.match(modelName(edited), /edited/);
  const d = loop(p);
  const csv = modelReport(d, simulate(d));
  assert.match(csv, /Yageo/);
  assert.match(csv, /Body temperature = 25/);
  assert.match(csv, /OVER Average loss/);
  const basic = replacePart(d, toggle(p, false));
  assert.doesNotMatch(modelReport(basic, simulate(basic)), /Yageo|RC0805|Body temperature/);
  assert.equal(referenceType(choose(device("pdmos"), catalog.pdmos[0])), "Hypothetical");
  assert.equal(referenceType(choose(device("pulse"), catalog.pulse[0])), "Equivalent");
});
test("Named presets transfer electrical data without copying placement, drive or fault state", () => {
  const source = preset(device("pwm", 75, "S1"), "IRLZ44N");
  const item = makeSaved({ ...source, x: 125, hz: 10000, fault: "open" }, "  Power switch  ");
  assert.equal(item.advanced.nickname, "Power switch");
  const copy = savedList(JSON.stringify([item]), "pwm")[0];
  const p = loadSaved({ ...device("pwm", 20, "S2"), hz: 333 }, copy);
  assert.equal(p.v, 20);
  assert.equal(p.id, "S2");
  assert.equal(p.x, 360);
  assert.equal(p.hz, 333);
  assert.equal(p.fault, undefined);
  assert.equal(resolve(p).series, 0.022);
  p.advanced.values.series = 0.3;
  assert.equal(copy.advanced.values.series, 0.022);
  assert.equal(resolve(source).series, 0.022);
  assert.throws(() => loadSaved(device("r"), item));
  assert.throws(() => savedList("null", "pwm"));
  assert.throws(() => makeSaved(source, " "));
  assert.throws(() => makeSaved(source, "x".repeat(41)));
  assert.deepEqual(readFile(saveFile(loop(p))).parts[1].advanced, p.advanced);
});

test("The complete reference catalog produces finite curves including both passive views", () => {
  for (const [kind, refs] of Object.entries(catalog)) {
    for (const q of refs) {
      const target = choose(device(kind), q);
      for (const alternate of ["r", "l"].includes(kind) ? [false, true] : [false]) {
        const c = curve(toggle(target, false), target, alternate);
        assert.ok(c.note && c.title && c.x.unit && c.y.unit);
        assert.ok(c.input.every((v, i) => i === 0 || v > c.input[i - 1]));
        for (const data of [c.reference, c.preview]) {
          assert.equal(data.length, c.input.length);
          assert.ok(
            data.every((x) => Number.isFinite(x) && (!c.y.log || x > 0)),
            q.id,
          );
        }
      }
    }
  }
  const cap = preset(device("c"), "EEUFM1E471");
  const c = curve(toggle(cap, false), cap);
  assert.ok(Math.min(...c.preview) >= 0.0259);
  assert.ok(Math.min(...c.preview) < 0.0261);
  const l = preset(device("l"), "RFB0810-103L");
  near(curve(toggle(l, false), l).preview[140], 0.009, 1e-9);
});

test("Temperature affects the fitted junction, channel and winding without rewriting sheet values", () => {
  const cold = preset(device("diode"), "1N4007");
  const hot = editValue(cold, "temp", 75);
  near(diodeKnee(cold, resolve(cold)) - diodeKnee(hot, resolve(hot)), 0.1);
  const supply = model(device("dc", 5, "V1"), { series: 10 });
  assert.ok(mean(simulate(loop(hot, supply)).traces.X1.amps) > mean(simulate(loop(cold, supply)).traces.X1.amps));
  const bjt = model(device("npn"), { temp: 75 });
  near(operatingParams(bjt).vbe, 0.58);
  const fet = model(device("nmos"), { temp: 75, series: 0.1 });
  near(operatingParams(fet).series, 0.12);
  near(resolve(fet).series, 0.1);
  const l = model(device("l"), { temp: 125, series: 1, sat: 0, strayC: 0 });
  near(operatingParams(l).series, 1.385);
  const r = simulate(loop(l, model(device("dc", 2.385, "V1"), { series: 1 })));
  near(mean(r.traces.X1.amps), 1);
  near(r.losses.X1, 1.385);
});

test("Comparator delay is quantized once per time step rather than once per iteration", () => {
  const d = get("Comparator threshold");
  const comparator = find(d, "U1");
  const transitions = (delayNs) => {
    const r = simulate(replacePart(d, model(comparator, { hyst: 0, delayNs })), 1, true);
    assert.deepEqual(r.warnings, []);
    return r.traces.U1.volts.findIndex((v) => v > 6);
  };
  assert.equal(transitions(110000) - transitions(0), 4);
});
test("Leakage through an open switch is counted once, independently of the numerical ground shunt", () => {
  const p = model(device("sw", 0), { shunt: 500, strayC: 0 });
  const r = simulate(loop(p));
  near(mean(r.traces.X1.amps), 12 / 500e6, 1e-13);
  near(r.losses.X1, 144 / 500e6, 1e-12);
});
