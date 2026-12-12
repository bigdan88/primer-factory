import test from "node:test";
import assert from "node:assert/strict";
import { examples, part } from "../src/model.ts";
import { simulate, rms, span, mean, watts } from "../src/solver.ts";

const preset = (name) => structuredClone(examples.find((d) => d.name === name));
const close = (value, target, tol) => assert.ok(Math.abs(value - target) < tol, value + " vs " + target);
function measure(d) {
  const r = simulate(d);
  assert.deepEqual(r.warnings, []);
  return r.traces[d.output];
}

test("A newly wired divider follows Ohm's law and tracks the return wire", () => {
  const d = preset("Blank sheet");
  d.parts = [part("dc", "V1", 0, 0), part("r", "R1", 0, 0, 0, 100), part("r", "R2", 0, 0, 0, 200)];
  d.wires = [
    ["V1.0", "R1.0"],
    ["R1.1", "R2.0"],
    ["V1.1", "R2.1"],
  ];
  d.output = "R2";
  let t = measure(d);
  close(mean(t.volts), 8, 0.01);
  close(mean(t.amps), 0.04, 0.0001);
  d.wires.pop();
  const r = simulate(d);
  assert.ok(r.warnings.length > 0);
  close(mean(r.traces.R2.volts), 0, 0.001);
});

test("Full-wave rectifier charges twice per cycle, with less ripple for more capacitance", () => {
  const d = preset("Full-wave power supply"),
    r = simulate(d);
  close(rms(r.traces.V1.volts), 12, 0.1);
  const y = r.traces.R1.volts;
  const peaks = y.filter((v, i) => v > y[i - 1] && v >= y[i + 1]);
  assert.equal(peaks.length, 6);
  assert.ok(Math.min(...y) > 10);
  d.parts.find((p) => p.k === "c").v = 1000;
  assert.ok(span(measure(d).volts) < span(y) * 0.4);
  close(simulate(d, 1, true).traces.R1.volts[0], 0, 0.001);
});

test("TRIAC lamp power tracks the phase-cut sine integral", () => {
  const d = preset("TRIAC dimmer");
  for (const deg of [0, 30, 90, 150, 180]) {
    d.parts.find((p) => p.k === "triac").v = deg;
    const angle = (deg * Math.PI) / 180;
    const fraction = 1 - angle / Math.PI + Math.sin(2 * angle) / (2 * Math.PI);
    const trace = measure(d);
    close(rms(trace.volts), 12 * Math.sqrt(Math.max(0, fraction)), 0.12);
    close(watts(trace), 3 * fraction, 0.04);
  }
});

test("External gate overrides the internal phase setting", () => {
  const d = preset("TRIAC dimmer");
  d.parts.find((p) => p.k === "triac").v = 180;
  const pulse = part("pulse", "V2", 0, 0);
  d.parts.push(pulse);
  d.wires.push(["V2.0", "Q1.2"], ["V2.1", "Q1.1"]);
  assert.ok(rms(measure(d).volts) > 8);
  pulse.v = 0.5;
  close(rms(measure(d).volts), 0, 0.001);
});

test("RC response agrees with the first-order transfer function", () => {
  const d = preset("RC low-pass filter");
  for (const hz of [25, 50, 200]) {
    d.parts[0].hz = hz;
    close(rms(measure(d).volts), 12 / Math.hypot(1, 2 * Math.PI * hz * 0.0033), 0.08);
  }
});

test("The buck filter increases average voltage with duty", () => {
  const d = preset("Buck converter");
  const y = measure(d);
  close(mean(y.volts), 4.4, 0.25);
  d.parts.find((p) => p.k === "pwm").v = 70;
  close(mean(measure(d).volts), 8.2, 0.25);
});
test("LED current reflects the resistor and forward voltage", () => {
  const d = preset("LED and resistor");
  close(mean(measure(d).amps), 10 / 560, 0.0001);
  d.parts[1].v = 1120;
  close(mean(measure(d).amps), 10 / 1120, 0.0001);
});
test("A single diode blocks the negative half-cycle", () => {
  const trace = measure(preset("Half-wave rectifier"));
  close(Math.min(...trace.volts), 0, 0.001);
  close(Math.max(...trace.volts), 12 * Math.SQRT2 - 0.7, 0.1);
});
