import test from "node:test";
import assert from "node:assert/strict";
import { stepDefaults, stepPhase } from "../src/machines.ts";
import { resistance, pins, terminals, pathFor } from "../src/wiring.ts";
test("Bipolar pairs are isolated. Five-wire center taps share a return path.", () => {
  assert.equal(resistance("A1", "B2", 4), Infinity);
  assert.equal(resistance("A1", "A2", 4), 12);
  for (const a of pins[5])
    for (const b of pins[5]) if (a !== b) assert.equal(resistance(a, b, 5), [a, b].includes("COM") ? 6 : 12);
});
test("Lead currents balance for all microsteps and both directions", () => {
  for (const n of [4, 5])
    for (const reverse of [true, false])
      for (let i = 0; i < 32; i++) {
        const v = terminals(n, stepPhase(i, { ...stepDefaults, division: 8, reverse }));
        assert.equal(v.length, n);
        assert.ok(Math.abs(v.reduce((a, b) => a + b, 0)) < 1e-8);
        if (n === 5) assert.ok(v[4] > 0 && v.slice(0, 4).every((x) => x <= 0));
      }
  assert.equal(pathFor(5, "A", -1), "COM → A2");
  assert.equal(pathFor(4, "A", -1), "A2 → A1");
});
