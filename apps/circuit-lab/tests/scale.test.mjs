import test from "node:test";
import assert from "node:assert/strict";
import { devices } from "../src/model.ts";
import { logStops, nearestStop } from "../src/scale.ts";

test("TRIAC firing angle and PWM duty include zero and use linear units", () => {
  for (const k of ["triac", "pwm"]) {
    const [, , , , min, max, step] = devices[k];
    assert.equal(logStops(min, max, step), null);
  }
});

test("wide ranges hit both endpoints and never repeat a keyboard step", () => {
  for (const [min, max, step] of [
    [1, 100000, 1],
    [0.1, 10000, 0.1],
    [0.1, 500, 0.1],
    [2, 1000, 1],
    [10, 5000, 1],
  ]) {
    const stops = logStops(min, max, step);
    assert.equal(stops[0], min);
    assert.equal(stops.at(-1), max);
    for (const [i, v] of stops.entries()) {
      assert.ok(Number.isFinite(v) && (!i || v > stops[i - 1]));
      assert.equal(nearestStop(stops, v), i);
    }
    assert.equal(nearestStop(stops, min + step * 0.8), 1);
  }
});
