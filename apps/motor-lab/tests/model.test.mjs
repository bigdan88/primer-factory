import test from "node:test";
import assert from "node:assert/strict";
function near(actual, expected, tolerance = 1e-7) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + " should equal " + expected);
}
import { motorDefaults, operatingPoint, powerLoad, excitation, friction } from "../src/model.ts";
test("Electrical input is accounted for at speed and at stall", () => {
  for (const load of [0, 0.18, 0.5, 1.1]) {
    const m = operatingPoint({ ...motorDefaults, load });
    near(m.voltage * m.current, m.copper + m.shaft + friction * m.omega ** 2);
    if (load >= m.stall) {
      near(m.rpm, 0);
      near(m.emf, 0);
      near(m.torque, m.stall);
    }
  }
  near(operatingPoint({ ...motorDefaults, duty: 0 }).efficiency, 0);
});
test("Pole pairs scale electrical frequency for a fixed mechanical speed", () => {
  const m = operatingPoint(motorDefaults);
  near(operatingPoint({ ...motorDefaults, poles: 2 }).hz, m.hz / 2);
  near(m.hz, m.rpm / 30);
});
test("Both drives are balanced with six distinct commutation sectors", () => {
  const states = new Set();
  for (let deg = 0; deg < 360; deg++) {
    for (const drive of ["Sine", "Six-step"]) {
      const a = excitation(deg / 360, drive, 3);
      near(
        a.reduce((s, i) => s + i, 0),
        0,
      );
      near(
        a.reduce((s, i) => s + i * i, 0),
        18,
      );
      if (drive === "Six-step") {
        states.add(a.join());
        assert.ok(a.includes(0));
      }
    }
  }
  assert.equal(states.size, 6);
});
import {
  acDefaults,
  acPoint,
  acPhase,
  brushedCycle,
  stepDefaults,
  stepPhase,
  stepPoint,
  pulseIndex,
} from "../src/machines.ts";

test("A split ring reverses the winding twice without reversing the bus", () => {
  for (const [pos, sign] of [
    [0, 1],
    [0.24, 1],
    [0.25, -1],
    [0.5, -1],
    [0.75, 1],
    [1, 1],
  ])
    assert.deepEqual(brushedCycle(pos, 2), [2, 2 * sign]);
});
test("Three phase currents are balanced and follow the RMS setting", () => {
  for (let i = 0; i < 36; i++) {
    const phase = acPhase(i / 36, 3);
    near(
      phase.reduce((a, b) => a + b),
      0,
    );
    near(
      phase.reduce((a, b) => a + b * b, 0),
      27,
    );
  }
});
test("Induction runs on the stable side of peak torque and slows with load", () => {
  const a = acPoint(acDefaults, false);
  near(a.fieldRPM, 1800);
  near(a.torqueAt(a.rpm / a.fieldRPM), acDefaults.load);
  const b = acPoint({ ...acDefaults, load: 3 }, false);
  assert.ok(b.slip > a.slip && b.rpm < a.rpm);
  near(acPoint({ ...acDefaults, load: 0 }, false).rpm, 1800);
  assert.ok(acPoint({ ...acDefaults, load: 6 }, false).overloaded);
});
test("Synchronous speed changes with frequency and poles, load changes angle", () => {
  const a = acPoint(acDefaults, true),
    b = acPoint({ ...acDefaults, load: 2 }, true);
  near(a.rpm, b.rpm);
  assert.ok(a.angle < b.angle);
  near(b.torqueAt((b.angle * 2) / Math.PI), 2);
  near(acPoint({ ...acDefaults, poles: 2, frequency: 50 }, true).rpm, 3000);
  assert.ok(acPoint({ ...acDefaults, load: 4 }, true).overloaded);
});
test("Stepper command resolution, speed, direction and winding quadrature", () => {
  for (const hybrid of [true, false])
    for (const division of [1, 2, 4, 8]) {
      const s = { ...stepDefaults, division },
        m = stepPoint(s, hybrid);
      near(m.angle * division, hybrid ? 1.8 : 7.5);
      near(m.steps * m.angle, 360);
      near(m.rpm * m.steps, 60 * s.pulses);
      near(stepPoint({ ...s, reverse: true }, hybrid).rpm, -m.rpm);
      assert.deepEqual(stepPhase(division, s), [0, 1]);
      assert.deepEqual(stepPhase(division, { ...s, reverse: true }), [0, -1]);
      for (let i = 0; i <= m.steps; i++) {
        near(pulseIndex(i / m.steps, m.steps), i);
        near(Math.hypot(...stepPhase(i, s)), s.amps);
      }
    }
});
test("Holding, tracking and overload are separate stepper states", () => {
  const hold = stepPoint({ ...stepDefaults, pulses: 0 }, true);
  near(hold.rpm, 0);
  near(hold.limit, hold.hold);
  assert.ok(!hold.missed);
  assert.ok(stepPoint({ ...stepDefaults, load: 0.6 }, true).missed);
  assert.ok(stepPoint({ ...stepDefaults, load: 0.12, pulses: 960 }, false).missed);
});
test("maximum shaft power is the best selectable load for each drive", () => {
  for (const duty of [0, 25, 42, 80, 100]) {
    const s = { ...motorDefaults, duty };
    const best = operatingPoint({ ...s, load: powerLoad(s) });
    for (let i = 0; i <= 140; i++) assert.ok(best.shaft >= operatingPoint({ ...s, load: i / 100 }).shaft - 1e-9);
  }
});
