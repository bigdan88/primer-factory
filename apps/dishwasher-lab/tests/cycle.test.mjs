import assert from "node:assert/strict";
import { test } from "node:test";
import { stateAt, stages, parts, duration, ports, clock } from "../src/cycle.ts";

test("Each stage starts in sync with its controller state", () => {
  const states = stages.map((s) => stateAt(s.start));
  assert.deepEqual(
    states.map((f) => f.index),
    [0, 1, 2, 3, 4, 5, 6],
  );
  assert.deepEqual(
    states.map((f) => f.litres),
    [0, 4, 4, 0, 4, 4, 0],
  );
  assert.deepEqual(
    states.map((f) => f.temp),
    [null, 24, 52, null, 24, 64, null],
  );
  assert.deepEqual(
    states.map((f) => f.stage.key),
    ["inlet", "pump", "drain", "level", "heater", "drain", "arms"],
  );
  assert.equal(stateAt(14).heating, false);
  assert.equal(stateAt(31).heating, false);
  assert.equal(stateAt(35).drying, true);
  assert.equal(stateAt(48).drying, false);
  assert.equal(stateAt(49).done, true);
  assert.equal(clock(stateAt(49).t), "48:00");
  assert.equal(stateAt(-1).t, 0);
});
test("Circulation recycles water, the drain empties the sump and only two fills use fresh water", () => {
  let supply = 0,
    waste = 0;
  for (let second = 0; second <= 60 * duration; second++) {
    const f = stateAt(second / 60);
    assert.ok(f.litres >= 0 && f.litres <= 4);
    assert.ok(Math.abs(f.used - supply) < 1e-9);
    assert.ok(Math.abs(f.litres - (supply - waste)) < 1e-9);
    assert.ok(!f.heating || (f.washing && f.litres === 4 && f.temp < f.target));
    assert.ok(!f.washing || (!f.valve && !f.draining && f.recirc > 0));
    assert.equal(f.active.arms, f.washing);
    if (f.valve) supply += 2 / 60;
    if (f.draining) waste += 2 / 60;
  }
  assert.equal(stateAt(duration).used, 8);
  assert.equal(stateAt(duration).armMinutes, 27);
});
test("A blocked inlet leaves the valve commanded on until a timeout with no circulation or heat", () => {
  const before = stateAt(1, true),
    after = stateAt(33, true);
  assert.equal(before.valve, true);
  assert.equal(before.filling, false);
  assert.equal(before.readings.inlet, "0 L/min");
  assert.equal(before.litres, 0);
  assert.equal(after.t, 2);
  assert.equal(after.timeout, true);
  assert.equal(after.valve, false);
  assert.equal(Object.values(after.active).some(Boolean), false);
  assert.equal(after.used, 0);
  assert.equal(after.temp, null);
  assert.equal(stateAt(2, false).washing, true);
});
test("Only wired components have board ports and seeking is deterministic", () => {
  assert.deepEqual(
    ports.map((k) => parts[k].port),
    ["J1", "J2", "J3", "J4", "J5", "J6"],
  );
  assert.equal(parts.filter.port, null);
  assert.equal(parts.arms.port, null);
  const previous = stateAt(8.5);
  stateAt(45);
  stateAt(20, true);
  assert.deepEqual(stateAt(8.5), previous);
});
