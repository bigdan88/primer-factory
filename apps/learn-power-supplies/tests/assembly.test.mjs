import test from "node:test";
import assert from "node:assert/strict";
import { assembly, buildSteps } from "../src/assembly.ts";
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
    scr: ["U4", "SCR1"],
  };
  const expected = [];
  for (const [i, [key]] of buildSteps.entries()) {
    expected.push(...(added[key] ?? []));
    const actual = refs(board(key));
    assert.equal(actual.includes("TP1"), i < 2);
    assert.equal(actual.includes("RT"), i >= 2 && i <= 5);
    assert.deepEqual(actual.filter((k) => k !== "TP1" && k !== "RT").sort(), [...expected].sort(), key);
  }
  assert.equal(new Set(buildSteps.map(([id]) => id)).size, 14);
});
test("Experiment choices persist on the finished board without adding future stages early", () => {
  const config = { protection: "Absent", cap: 0, filter: "Single C", cy: 0, scr: "Removed", device: "GaN", bulk: 47 };
  const built = board("meet", config);
  for (const k of ["F1", "R3", "C3", "L1", "C2", "CY", "U4", "SCR1"]) assert(!refs(built).includes(k), k);
  assert.equal(built.parts.find((p) => p.ref === "Q1").value, "GaN");
  assert.equal(built.parts.find((p) => p.ref === "C1").value, "47 µF");
  assert.deepEqual(refs(board("input", config)), ["J1", "TP1"]);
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
  for (let mask = 0; mask < 32; mask++)
    checkBoard(
      board("meet", {
        protection: mask & 1 ? "Absent" : "Fitted",
        cap: mask & 2 ? 0 : 680,
        filter: mask & 4 ? "Single C" : "C–L–C",
        cy: mask & 8 ? 0 : 1,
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
