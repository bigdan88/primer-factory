import test from "node:test";
import assert from "node:assert/strict";
function near(actual, expected, tolerance = 1e-7) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + " should equal " + expected);
}
import { motorDefaults, operatingPoint, excitation, friction } from "../src/model.ts";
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
