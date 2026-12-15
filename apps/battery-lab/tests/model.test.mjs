import test from "node:test";
import assert from "node:assert/strict";
function near(actual, expected, tolerance = 1e-7) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + " should equal " + expected);
}
import { packDefaults, cycle, fresh, equalize } from "../src/model.ts";
test("Series raises voltage and parallel extends time", () => {
  const a = cycle(packDefaults);
  near(a.hours, 1.8);
  near(cycle({ ...packDefaults, series: 2 }).samples[0].voltage, a.samples[0].voltage / 2);
  near(cycle({ ...packDefaults, parallel: 4 }).hours, a.hours * 2);
});
test("Weak group ends discharge, balancing conserves stored charge and leaves aging intact", () => {
  const groups = fresh();
  groups[1] = { health: 75, soc: 50 };
  const p = { ...packDefaults, groups },
    before = cycle(p),
    after = cycle({ ...p, balance: true });
  assert.equal(before.limiting, 1);
  near(before.hours, 0.75);
  near(before.samples.at(-1).soc[1], 0);
  const stored = (pack) => pack.groups.reduce((a, g) => a + g.soc * g.health, 0);
  near(stored(p), stored(equalize(p)));
  near(after.caps[1], 4.5);
  assert.ok(after.hours > before.hours && after.hours < 1.8);
  assert.equal(groups[1].soc, 50);
  assert.deepEqual(equalize(p).groups[5], groups[5]);
});
test("Charge stops on the first full group, including at time zero", () => {
  const groups = fresh();
  groups[2].soc = 98;
  const p = { ...packDefaults, groups, charging: true };
  const c = cycle(p);
  near(c.hours, 0.04);
  near(c.samples.at(-1).soc[2], 100);
  assert.equal(c.limiting, 2);
  groups[2].soc = 100;
  near(cycle(p).wattHours, 0);
});
test("weak pack demo has a measurable, partial runtime recovery", () => {
  const weak = { ...packDefaults, groups: packDefaults.groups.map((g, i) => (i === 1 ? { soc: 50, health: 75 } : g)) };
  const equalized = cycle({ ...weak, balance: true });
  near(cycle(packDefaults).hours * 60, 108);
  near(cycle(weak).hours * 60, 45);
  near(equalized.hours * 60, 73.8);
  assert.equal(cycle(weak).limiting, 1);
  assert.ok(equalized.wattHours > cycle(weak).wattHours);
  assert.ok(equalized.wattHours < cycle(packDefaults).wattHours);
});
