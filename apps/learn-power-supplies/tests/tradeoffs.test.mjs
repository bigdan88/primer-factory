import test from "node:test";
import assert from "node:assert/strict";
import { fusePulse, highFrequency, piResponse, ring, switchLoss, yReturn } from "../src/tradeoffs.ts";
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
