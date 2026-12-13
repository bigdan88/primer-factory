import test from "node:test";
import assert from "node:assert/strict";
function near(actual, expected, tolerance = 1e-7) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + " should equal " + expected);
}
import { converterDefaults, converter, textbook, types } from "../src/model.ts";
test("Output sign, ideal ratios and realistic voltage drops under continuous conduction", () => {
  for (const [type, ratio] of [
    ["Buck", 0.5],
    ["Boost", 2],
    ["Inverting", -1],
  ]) {
    const p = { ...converterDefaults, duty: 50, type, L: 200, knee: 12 };
    near(textbook(p), ratio * p.vin);
    const m = converter(p);
    assert.ok(m.valley > 0);
    assert.ok(m.voltage / textbook(p) > 0.9 && m.voltage / textbook(p) < 1);
  }
});
test("Cycle closes at both ends for light, heavy and saturated loads", () => {
  for (const type of types)
    for (const options of [
      {},
      { load: 60, L: 22 },
      { vin: 30, duty: 75, L: 10, knee: 0.5, load: 4, freq: 20 },
      { vin: 5, load: 80, duty: 10, L: 250, freq: 200 },
    ]) {
      const m = converter({ ...converterDefaults, type, ...options });
      near(m.diff, 0, 1e-6);
      near(m.amps.at(-1), m.amps[0], 1e-6);
      near(m.volts.at(-1), m.volts[0], 1e-6);
      assert.ok(m.amps.every((a) => a >= 0));
      assert.ok(m.efficiency > 0 && m.efficiency < 100);
      near(m.loss, m.switching + m.conduction + m.copper + m.rectifier);
    }
});
test("A larger capacitor reduces ripple, a low knee increases peak current and a light load can reach zero", () => {
  const run = (o) => converter({ ...converterDefaults, ...o }),
    m = run({});
  near(run({ C: 200 }).pp, m.pp / 2);
  assert.ok(run({ knee: 0.5 }).peak > m.peak);
  assert.equal(run({ L: 22, load: 60 }).amps[170], 0);
});
