import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { readPcbDoc } from "../../board-lab/src/altium.ts";
import { netReport, netCSV } from "../../board-lab/src/netReport.ts";
import { closestPair, callouts } from "../../fixture-lab/src/probeReview.ts";
import { instrument } from "../../learn-arduino/src/instrument.ts";
import { reviews } from "../../../packages/kit/src/reviews.ts";
import { cues } from "../src/guide.ts";

test("Each bundled demo has a guided experiment and at least one observation", () => {
  const apps = new URL("../../", import.meta.url);
  const labs = readdirSync(apps).filter((f) => f !== "primer-hub" && existsSync(new URL(f + "/vite.config.ts", apps)));
  assert.deepEqual(Object.keys(cues).sort(), labs.sort());
  for (const lines of Object.values(cues)) {
    assert.ok(lines.length >= 2);
    assert.ok(lines.every((line) => line.trim().length > 0));
  }
});

test("Every knowledge check has three distinct answers and an explanation", () => {
  assert.equal(Object.keys(reviews).length, 29);
  for (const [question, a, b, c, why] of Object.values(reviews)) {
    assert.ok(question && why);
    assert.equal(new Set([a, b, c]).size, 3);
  }
});

test("PWM instrument follows actual write timing and duty cycle", () => {
  const r = instrument("fade", { params: { wait: 40 }, running: true, t: 98, sim: { b: 64 } });
  assert.equal(r.next, 120);
  assert.equal(r.previous, 80);
  assert.match(r.reading, /25%/);
  assert.match(r.reading, /1.25 V avg/);
  assert.equal(instrument("fade", { params: { wait: 40 }, running: true, t: 0, sim: { b: 0 } }).previous, 0);
});

test("The sample MIDI signal joins the three expected devices on bottom copper", () => {
  const bytes = readFileSync(new URL("../../board-lab/public/samples/ElkPi.PcbDoc", import.meta.url));
  const board = readPcbDoc(bytes, "Elk Pi");
  const row = netReport(board).find((n) => n.name === "MIDI RX");
  assert.deepEqual([...row.parts].sort(), ["J9", "R70", "U22"]);
  assert.equal(row.pads, 3);
  assert.equal(row.vias, 0);
  assert.equal(row.length.toFixed(3), "67.341");
  assert.equal(row.layers.get("Bottom Layer"), row.length);
  assert.match(netCSV([row]), /"MIDI RX",67\.341,0,3,3/);
  assert.match(netCSV([{ ...row, name: '=SUM("1")' }]), /"'=SUM\(""1""\)"/);
});

test("Fixture spacing distinguishes global minimum and a selected contact", () => {
  const points = [
    [0, 0],
    [0, 4],
    [3, 4],
    [1, 0],
  ].map((f, i) => ({ key: "p" + i, label: "TP" + i, f, at: f }));
  assert.equal(closestPair(points).mm, 1);
  assert.equal(closestPair(points, "p2").mm, 3);
  assert.equal(closestPair(points, "p2").b.key, "p1");
  assert.equal(closestPair(points, "missing"), undefined);
  assert.equal(closestPair([points[0]]), undefined);
  const boxes = callouts(points, "p2");
  assert.equal(boxes[0].key, "p2");
  for (const a of boxes)
    for (const b of boxes)
      if (a !== b)
        assert.ok(Math.abs(a.at[0] - b.at[0]) >= (a.width + b.width) / 2 || Math.abs(a.at[1] - b.at[1]) >= 3.6);
});
