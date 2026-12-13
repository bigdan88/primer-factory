import test from "node:test";
import assert from "node:assert/strict";
import { assembly, buildSteps } from "../src/assembly.ts";
import { probes } from "../src/probes.ts";
import { layout } from "../src/layout.ts";

const defaults = {
  bulk: 22,
  protection: "Fitted",
  cap: 680,
  filter: "C–L–C",
  cy: 1,
  scr: "Fitted",
  device: "Silicon",
  l: 10,
  c: 10,
};
const board = (id, p = {}, params = {}) => layout(assembly(id, { ...defaults, ...p }, { n: 16, ...params }));
const refs = (b) => b.parts.map((p) => p.ref);

test("Every build step keeps previous parts, replaces temporary loads and introduces only its own block", () => {
  const added = {
    input: ["J1"],
    fuse: ["F1"],
    rectify: ["BR1"],
    smooth: ["C1"],
    switch: ["U1", "R1", "R2", "Q1"],
    flyback: ["T1", "D5", "C4"],
    regulate: ["J2", "U2", "U3", "R4", "R5"],
    snubber: ["R3", "C3"],
    pi: ["L1", "C2"],
    "y-cap": ["CY"],
    cmc: ["L2"],
    scr: ["U4", "SCR1"],
  };
  const expected = [];
  for (const [i, [key]] of buildSteps.entries()) {
    expected.push(...(added[key] ?? []));
    const actual = refs(board(key));
    assert.equal(actual.includes("TP1"), i < 2);
    assert.equal(actual.includes("RT"), i <= 5);
    assert.deepEqual(actual.filter((k) => k !== "TP1" && k !== "RT").sort(), [...expected].sort(), key);
  }
  assert.equal(new Set(buildSteps.map(([id]) => id)).size, 15);
});
test("Experiment choices persist on the finished board without adding future stages early", () => {
  const config = { protection: "Absent", cap: 0, filter: "Single C", cy: 0, scr: "Removed", device: "GaN", bulk: 47 };
  const built = board("meet", config);
  for (const k of ["F1", "R3", "C3", "L1", "C2", "CY", "U4", "SCR1"]) assert(!refs(built).includes(k), k);
  assert.equal(built.parts.find((p) => p.ref === "Q1").value, "GaN");
  assert.equal(built.parts.find((p) => p.ref === "C1").value, "47 µF");
  assert.deepEqual(refs(board("input", config)), ["J1", "TP1", "RT"]);
  assert.deepEqual(refs(board("rectify", {}, { mode: "half-wave" })), ["J1", "F1", "D1", "RT"]);
  assert(!refs(board("regulate", {}, { loop: "open" })).includes("U2"));
});
function distance([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax,
    dy = by - ay;
  const u = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - u * dx, y - ay - u * dy);
}
function checkBoard({ parts, tracks, contacts }) {
  const nets = new Map();
  assert.equal(
    contacts.size,
    parts.reduce((n, p) => n + p.pins.length, 0),
  );
  for (const { net, path, a, b } of tracks) {
    assert.equal(path[0], contacts.get(a));
    assert.equal(path.at(-1), contacts.get(b));
    for (const k of [a, b]) {
      if (nets.has(k)) assert.equal(nets.get(k), net, k + " bridges two nets");
      nets.set(k, net);
    }
  }
  for (const [id, p] of contacts) {
    assert(nets.has(id), "floating pin " + id);
    for (const t of tracks)
      if (t.net !== nets.get(id)) {
        for (let i = 1; i < t.path.length; i++)
          assert(distance(p, t.path[i - 1], t.path[i]) >= 2.35, id + " overlaps " + t.a + " → " + t.b);
      }
  }
  // The primary and isolated sides only meet inside modeled components.
  for (const { path } of tracks)
    if (parts.some((p) => p.ref === "T1")) {
      assert(path.every(([x]) => x >= 3) || path.every(([x]) => x <= -3));
    }
  for (const [i, t] of tracks.entries())
    for (const u of tracks.slice(0, i)) {
      if (t.back !== u.back || t.net === u.net) continue;
      const side = ([x, y], [ax, ay], [bx, by]) => (ax - x) * (by - y) - (ay - y) * (bx - x);
      for (let j = 1; j < t.path.length; j++)
        for (let k = 1; k < u.path.length; k++) {
          const a = t.path[j - 1],
            b = t.path[j],
            c = u.path[k - 1],
            d = u.path[k];
          assert(!(side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0), t.a + " crosses " + u.a);
        }
    }
}
test("All package contacts land on routed copper, including alternate and removed parts", () => {
  for (const [id] of buildSteps) checkBoard(board(id));
  for (const id of ["buck", "boost"]) checkBoard(board(id));
  checkBoard(board("rectify", {}, { mode: "half-wave" }));
  checkBoard(board("regulate", {}, { loop: "open" }));
  for (let mask = 0; mask < 64; mask++)
    checkBoard(
      board("meet", {
        protection: mask & 1 ? "Absent" : "Fitted",
        cap: mask & 2 ? 0 : 680,
        filter: mask & 4 ? "Single C" : "C–L–C",
        cy: mask & 8 ? 0 : 1,
        cmMode: mask & 32 ? "Bypass" : "Fitted",
        scr: mask & 16 ? "Removed" : "Fitted",
      }),
    );
});
test("Snubber, output filter and crowbar span the intended nodes", () => {
  const { tracks } = board("meet");
  const net = (pin) => tracks.find((t) => [t.a, t.b].includes(pin)).net;
  assert.equal(net("R3.1"), net("D5.1"));
  assert.equal(net("R3.2"), net("C3.1"));
  assert.equal(net("C3.2"), net("D5.2"));
  assert.equal(net("L1.1"), net("C4.1"));
  assert.equal(net("L1.2"), net("C2.1"));
  assert.notEqual(net("L1.1"), net("L1.2"));
  assert.equal(net("C2.2"), net("C4.2"));
  assert.equal(net("SCR1.3"), net("J2.1"));
  assert.equal(net("SCR1.2"), net("J2.2"));
  assert.equal(net("SCR1.1"), net("U4.3"));
});

test("AC test resistor, rectified test load, switched and isolated load use the right terminals", () => {
  for (const [id, plus, minus] of [
    ["input", "TP1.1", "TP1.2"],
    ["fuse", "TP1.1", "TP1.2"],
    ["rectify", "BR1.3", "BR1.4"],
    ["smooth", "C1.1", "C1.2"],
    ["switch", "C1.1", "Q1.2"],
    ["flyback", "C4.1", "C4.2"],
  ]) {
    const b = board(id),
      links = b.tracks.filter((t) => t.a.startsWith("RT.") || t.b.startsWith("RT."));
    assert.equal(links.length, 2, id);
    for (const terminal of [plus, minus])
      assert(
        links.some((t) => [t.a, t.b].includes(terminal)),
        id + " missing " + terminal,
      );
  }
  assert(!refs(board("regulate")).includes("RT"));
});
test("L2 puts a separate winding in each AC path ahead of BR1", () => {
  assert(!refs(board("y-cap")).includes("L2"));
  for (const id of ["cmc", "scr", "frequency", "gan", "meet"]) {
    const links = board(id).tracks;
    for (const [from, to] of [
      ["F1.2", "L2.1"],
      ["L2.2", "BR1.1"],
      ["J1.2", "L2.3"],
      ["L2.4", "BR1.2"],
    ]) {
      assert(
        links.some((t) => t.a === from && t.b === to),
        from + " → " + to,
      );
    }
    const bypass = board(id, { cmMode: "Bypass" });
    assert(!refs(bypass).includes("L2"));
    assert(bypass.tracks.some((t) => t.a === "F1.2" && t.b === "BR1.1"));
  }
});
test("Every scope location references a fitted pin across build steps and component options", () => {
  const counts = [2, 3, 4, 4, 4, 5, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4];
  for (const [j, id] of [...buildSteps.map(([id]) => id), "buck", "boost"].entries()) {
    for (const change of [
      {},
      { cap: 0, cy: 0, cmMode: "Bypass", filter: "Single C", scr: "Removed", protection: "Absent" },
    ]) {
      const s = assembly(id, { ...defaults, ...change }, { mode: "half-wave", n: 16, loop: "open" }),
        b = layout(s);
      const rows = probes(id, s);
      assert.equal(rows.length, counts[j], id);
      for (const { spots, kind } of rows) {
        assert(spots.length);
        if (kind === "Voltage") assert.equal(spots.length, 2);
        for (const [pin] of spots) assert(b.contacts.has(pin), id + " " + pin);
      }
      if (id === "snubber") assert.deepEqual(rows[0].spots, rows[1].spots);
      if (id === "pi")
        assert.deepEqual(
          rows[1].spots.map(([p]) => p),
          ["C4.1", "C4.2"],
        );
    }
  }
});
