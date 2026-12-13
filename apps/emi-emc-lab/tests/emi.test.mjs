import test from "node:test";
import assert from "node:assert/strict";
import { band, challenges, csv, defaults, measure, modes, nearDelta, scan, solved } from "../src/model.ts";
import { wide, tight, readPCB } from "../src/fixture.ts";
import { isBuck, linkPCB } from "../../pcb-design-lab/src/emc.ts";
import { saveBoard } from "../../pcb-design-lab/src/files.ts";
import { example } from "../../pcb-design-lab/src/routing.ts";

const read = (mode, options = {}, fx = wide) => scan({ ...defaults, ...options }, mode, fx);
const protectedPin = { clamp: true, close: true, rc: true };

test("traces are ordered, bounded and finite at both ends of the controls", () => {
  for (const mode of modes)
    for (const s of [
      { ...defaults, clock: 150, edge: 1, duty: 15, amps: 5, height: 1, cable: 2.5, coupling: 140, level: 8 },
      {
        ...defaults,
        clock: 900,
        edge: 60,
        duty: 85,
        amps: 0.5,
        coupling: 5,
        cable: 0.3,
        height: 20,
        level: 1,
        stress: "Burst",
      },
    ]) {
      const [low, high] = band(mode, s);
      const { points, peak } = scan(s, mode, wide);
      assert.ok(points.length > 30);
      for (const [i, p] of points.entries()) {
        assert.ok([p.x, p.a, p.b, p.value].every(Number.isFinite));
        assert.ok(p.x >= low && p.x <= high && (!i || p.x > points[i - 1].x));
        if (mode !== "Immunity") assert.equal(p.x, (p.n * s.clock) / 1000);
      }
      assert.equal(peak.value, Math.max(...points.map((p) => p.value)));
    }
});

test("the LC stage reveals a separate common-mode peak and a choke lowers it", () => {
  const before = read("Conducted"),
    lc = read("Conducted", { inputFilter: true });
  const both = read("Conducted", { inputFilter: true, choke: true });
  assert.equal(before.peak.x, 0.4);
  assert.ok(before.peak.a > before.peak.b);
  assert.ok(lc.peak.x > 16 && lc.peak.x < 20 && lc.peak.b > lc.peak.a);
  assert.ok(lc.peak.value > 60 && both.peak.value < 60);
  assert.deepEqual(
    before.points.map((p) => p.b),
    lc.points.map((p) => p.b),
  );
  assert.deepEqual(
    lc.points.map((p) => p.a),
    both.points.map((p) => p.a),
  );
  assert.ok(read("Conducted", { inputFilter: true, yPair: true }).peak.value < lc.peak.value);
});

test("smaller loop, snubber and ferrite act on distinct paths", () => {
  assert.equal(wide.warning + tight.warning, "");
  const r = read("Radiated"),
    smaller = read("Radiated", {}, tight);
  const snub = read("Radiated", { snub: true }),
    ferrite = read("Radiated", { ferrite: true });
  assert.ok(smaller.peak.value < r.peak.value && tight.poly.area < wide.poly.area);
  for (const [i, p] of r.points.entries()) {
    assert.equal(smaller.points[i].b, p.b);
    assert.equal(snub.points[i].b, p.b);
    assert.equal(ferrite.points[i].a, p.a);
  }
  assert.ok(snub.peak.b > snub.peak.a);
  assert.ok(ferrite.peak.a > ferrite.peak.b);
  const maxCable = (s) => read("Radiated", s).points.reduce((x, y) => (x.b > y.b ? x : y)).x;
  assert.ok(maxCable({ cable: 1 }) > maxCable({ cable: 2 }));
});

test("probe height and position change pickup, H and E have different hot spots", () => {
  const [center, sw] = wide.sites;
  const h = { ...defaults, point: center },
    e = { ...h, probe: "E" };
  assert.equal(nearDelta(h, wide), 0);
  assert.ok(nearDelta(e, wide) > 1);
  assert.ok(measure(center, h, wide).main > measure(sw, h, wide).main);
  assert.ok(measure(center, e, wide).main < measure(sw, e, wide).main);
  assert.ok(read("Near field", h).peak.value > read("Near field", { ...h, height: 15 }).peak.value);
});

test("return length and pin filtering change the logic response while the injected signal stays fixed", () => {
  for (const stress of ["ESD", "Burst"]) {
    const traces = [{}, { clamp: true }, { clamp: true, close: true }, protectedPin].map((s) =>
      read("Immunity", { ...s, stress }),
    );
    for (let i = 1; i < traces.length; i++) {
      assert.ok(traces[i].peak.value < traces[i - 1].peak.value);
      assert.deepEqual(
        traces[i].points.map((p) => p.a),
        traces[0].points.map((p) => p.a),
      );
    }
    const last = traces.at(-1);
    assert.ok(last.peak.value < 1 && last.peak.x > traces[0].peak.x);
    assert.equal(last.points.filter((p, i) => p.a > 1 && last.points[i - 1].a <= 1).length, stress === "ESD" ? 1 : 6);
  }
});

test("all challenges start unsolved and can be completed", () => {
  const fixes = [
    { inputFilter: true, choke: true },
    { choke: true },
    { snub: true, ferrite: true },
    { point: wide.sites[0] },
    protectedPin,
    protectedPin,
  ];
  challenges.forEach(({ mode, start }, i) => {
    const s = { ...defaults, ...start };
    const passes = (opts) => solved(i, { ...s, ...opts }, wide, read(mode, { ...s, ...opts }));
    assert.equal(passes({}), false, "initial " + i);
    assert.equal(passes(fixes[i]), true, "finished " + i);
    if (mode === "Immunity") {
      assert.equal(passes({ ...protectedPin, level: 1 }), false);
      assert.equal(passes({ ...protectedPin, stress: s.stress === "ESD" ? "Burst" : "ESD" }), false);
    }
  });
});

test("CSV keeps old harmonics when the live frequency changes", () => {
  const ref = read("Conducted"),
    now = read("Conducted", { clock: 500 });
  const rows = csv(now, ref)
    .split("\r\n")
    .slice(1)
    .map((line) => line.split(","));
  assert.deepEqual(rows[0], ["0.4", "", "", "", "", String(ref.peak.value)]);
  assert.equal(rows[1][0], "0.5");
  assert.equal(rows[1].at(-1), "");
  assert.equal(rows.find((row) => row[0] === "2").at(-1), String(ref.points[4].value));
  assert.ok(!csv(read("Near field")).includes("Infinity"));
});

test("PCB files and links retain layout and flag incomplete boards", () => {
  for (const fx of [wide, tight]) {
    const url = linkPCB(fx.b);
    const board = readPCB(decodeURIComponent(url.split("#pcb=")[1]));
    assert.equal(board.poly.area, fx.poly.area);
    assert.deepEqual(board.sites, fx.sites);
    assert.equal(board.warning, "");
  }
  assert.match(readPCB(saveBoard(example("Finish the board"))).warning, /open link/);
  const other = structuredClone(wide.b);
  other.design.parts.find((p) => p.id === "C2").k = "r";
  assert.equal(isBuck(other), false);
  assert.throws(() => readPCB(saveBoard(other)), /buck supply/);
  assert.throws(() => readPCB("{}"), /pcb.json/);
});
