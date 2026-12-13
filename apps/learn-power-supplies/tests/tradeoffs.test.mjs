import { chokeResponse } from "../src/tradeoffs.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  chargerDrive,
  crowbar,
  fusePulse,
  highFrequency,
  piResponse,
  ring,
  switchLoss,
  yReturn,
} from "../src/tradeoffs.ts";
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, a + " vs " + b);
test("A fuse pulse stops at the ideal I²t limit", () => {
  const short = fusePulse(8, 8, 1),
    long = fusePulse(8, 70, 1);
  assert.equal(short.open, false);
  assert.equal(long.open, true);
  near(long.time, 15.625);
  near(long.actual(0.2), 0);
  near(long.demanded(0.2), 8);
  near(long.integral(0.8), 1);
});
test("Snubber dissipates part of the finite initial energy and limits overshoot", () => {
  const bare = ring(0, 10),
    damped = ring(680, 10);
  near(bare.energy, 0);
  assert.ok(damped.peak < bare.peak);
  assert.ok(damped.energy > 0 && damped.energy < 40);
  for (const c of [0, 220, 680, 1500])
    for (const r of [2, 10, 50]) assert.ok(ring(c, r).voltage.every(Number.isFinite));
});
test("π filter illustrates resonance and high frequency rejection", () => {
  assert.ok(piResponse(16, 10, 10).gain > 1);
  const m = piResponse(100, 10, 10);
  assert.ok(m.gain < 0.03);
  for (let i = 0; i < 100; i++) {
    const t = i / 100;
    near(m.before(t) + 0.15 * m.source(t), 100 * Math.sin(t * 6 * Math.PI));
    near(m.after(t) / 10, m.through(t) - m.c2(t));
  }
});
test("More Y capacitance diverts common-mode current but increases line current", () => {
  const a = yReturn(0, 230, 50),
    b = yReturn(1, 230, 50);
  near(a.cable, 1);
  near(b.viaY + b.cable, 1);
  near(b.microamps, 72.257, 0.01);
  assert.ok(a.cable > b.cable && a.microamps < b.microamps);
});
test("Keeping f times L constant maintains current ripple", () => {
  const a = highFrequency(100, 100),
    b = highFrequency(500, 20);
  near(a.ripple, 7.5);
  near(a.delta, b.delta);
  near(b.loss, 5 * a.loss);
  near(b.ripple, a.ripple / 5);
});
test("Matched conduction, differing edge and gate losses", () => {
  const a = switchLoss(false, 500, 5),
    b = switchLoss(true, 500, 5);
  near(a.conduction, b.conduction);
  near(b.total, 0.875);
  assert.ok(a.total > b.total);
  near(switchLoss(true, 1000, 5).overlap, b.overlap * 2);
});
test("SCR protects USB during a feedback fault and stays latched after recovery", () => {
  const model = crowbar(true, true, 6);
  near(model.trip, 0.3);
  near(model.volts(0.29), 5.9);
  near(model.volts(0.31), 1);
  near(model.demand(0.9), 5);
  near(model.volts(0.9), 1);
  near(model.current(0.9), 1.8);
  near(crowbar(false, true, 6).peak, 8);
  near(crowbar(false, true, 6).current(0.6), 0);
  near(crowbar(true, false, 6).volts(0.9), 5);
  near(crowbar(true, true, 7).trip, 0.4);
});
test("The flyback completes demagnetization and delivers 5 W in every PWM preset", () => {
  for (const bus of [170, 325])
    for (let khz = 50; khz <= 250; khz += 10) {
      const a = chargerDrive(khz, false, bus),
        b = chargerDrive(khz, true, bus);
      assert.ok(a.on + a.off < 1);
      near(a.energy * khz * 1e3, 5);
      near(a.primary(a.on / 2) * a.on * bus, 5);
      near(a.secondary(a.on + a.off / 2) * a.off, 1);
      near(a.drain(a.on + a.off / 2), bus + 80);
      near(a.drain(0.999), bus);
      near(a.copper, b.copper);
      assert.ok(b.loss < a.loss);
    }
});
test("Bypass and removal affect the modeled supply", () => {
  const open = fusePulse(8, 60, 1, false);
  assert.equal(open.open, false);
  near(open.actual(0.5), 8);
  const reservoir = piResponse(100, 10, 10, false, 5);
  near(reservoir.gain, reservoir.beforeGain);
  near(reservoir.gain, 1 / Math.hypot(1 + 0.15 / 5, 0.15 * 2 * Math.PI));
  assert.ok(piResponse(100, 10, 10, true, 5).gain < reservoir.gain);
  assert.ok(piResponse(16, 10, 10, true, 5).gain > 1);
  near(ring(680, 10, 5 + 325 / 16).peak - ring(680, 10, 5 + 170 / 16).peak, 155 / 16);
});
test("Common-mode choke attenuates in-phase noise and passes ideal balanced current", () => {
  const cm = chokeResponse(100, 1, true),
    dm = chokeResponse(100, 1, true, false),
    bypass = chokeResponse(100, 1, false);
  assert(Math.abs(cm.attenuation - 22.012) < 0.01);
  assert.equal(dm.gain, 1);
  assert.equal(bypass.gain, 1);
  assert(chokeResponse(10, 1, true).gain > cm.gain);
  assert(chokeResponse(100, 2.2, true).gain < cm.gain);
  for (let n = 0; n <= 100; n++) {
    const x = n / 100;
    assert.equal(cm.line(x), cm.neutral(x));
    assert.equal(dm.line(x), -dm.neutral(x));
    assert.equal(bypass.line(x), bypass.reference(x));
  }
});
