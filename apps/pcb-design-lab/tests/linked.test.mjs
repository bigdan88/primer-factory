import test from "node:test";
import assert from "node:assert/strict";
import { boardExamples } from "../../circuit-lab/src/boardExamples.ts";
import { library, part, pinNames } from "../../circuit-lab/src/model.ts";
import { catalog, choose } from "../../circuit-lab/src/catalog.ts";
import { fitted } from "../../circuit-lab/src/footprints.ts";
import { toggle } from "../../circuit-lab/src/parameters.ts";
import { network, pinKeys } from "../../circuit-lab/src/network.ts";
import { readDesign, readFile, encodeShare, decodeShare } from "../../circuit-lab/src/projects.ts";
import { base, geometry, bend, check, pt, visual, move } from "../src/board.ts";
import { complete, reconnect, tasks, example } from "../src/routing.ts";
import { openBoard, saveBoard, netList, partsList, artwork } from "../src/files.ts";
import { propose, signature } from "../src/changes.ts";
import {
  decodeLayout,
  encodeLayout,
  readPair,
  newKey,
  listPairs,
  writePair,
  readPairFile,
  savePair,
} from "../src/links.ts";

const design = (name) => structuredClone(library.find((d) => d.name === name));
function model(p, id) {
  const row = catalog[p.k].find((r) => r.id === id);
  assert.ok(row, id);
  return choose(p, row);
}
function supply() {
  const d = design("Full-wave power supply");
  const ids = { C1: "EEUFM1E471", B1: "DF02M", R1: "SQP500JB-100R", V1: "166F12" };
  d.parts = d.parts.map((p) => model(p, ids[p.id]));
  return d;
}
const ok = (b) => {
  const r = check(b);
  assert.deepEqual(r.issues, [], b.design.name + " has a design error");
  assert.deepEqual(r.missing, [], b.design.name + " has open nets");
};
const find = (b, id) => geometry(b).sites.find((s) => s.p.id === id);
const pads = (b, id) => find(b, id).pads.map((p) => p.number);

test("each profile has a physical mapping for every schematic terminal at all rotations", () => {
  let count = 0;
  for (const [kind, options] of Object.entries(catalog))
    for (const entry of options) {
      count++;
      for (let rot = 0; rot < 4; rot++) {
        const p = choose(part(kind, "X1", 100, 100, rot), entry);
        const d = { ...design("LED and resistor"), parts: [p], wires: [], input: "", output: "", focus: "X1" };
        const b = base(d),
          g = geometry(b),
          s = g.sites[0];
        assert.equal(s.fit.reference.id, entry.id);
        assert.equal(
          s.fit.mpn,
          entry.mode === "part" && !["dc", "lamp"].includes(p.k) && entry.id !== "SS-5GL"
            ? entry.id
            : undefined,
        );
        assert.deepEqual(check(b).issues, [], entry.id + " geometry");
        assert.equal(check(b).total, 0);
        for (const key of pinKeys(p)) assert.ok(g.byKey.get(key), entry.id + ":" + key);
        assert.equal(new Set([...s.pads, ...s.spares].map((p) => p.number)).size, s.fit.pattern.lands.length);
        assert.equal(s.pads.filter((p) => !p.common).length, pinNames(kind).length);
        assert.deepEqual(openBoard(saveBoard(b)).design, readDesign(d));
      }
    }
  assert.equal(count, 88);
});

test("all example nets survive package selection, auto-routing, conversion to 3D, and save/load", () => {
  for (const d of library.filter((d) => d.parts.length))
    for (const i of [-1, 0, 1, 2]) {
      const a = {
        ...d,
        parts: d.parts.map((p) => (i < 0 ? p : choose(p, catalog[p.k][i % catalog[p.k].length]))),
      };
      const b = complete(base(a)),
        g = geometry(b);
      ok(b);
      for (const [key, net] of network(d).node) assert.equal(g.node.get(key), net);
      for (const r of b.routes) {
        assert.deepEqual(pt(g.byKey.get(r.from)), r.legs[0].points[0]);
        assert.deepEqual(pt(g.byKey.get(r.to)), r.legs.at(-1).points.at(-1));
        if (g.byKey.get(r.from).drill === 0) assert.equal(r.legs[0].layer, 0);
        if (g.byKey.get(r.to).drill === 0) assert.equal(r.legs.at(-1).layer, 0);
      }
      const rebuilt = openBoard(saveBoard(b));
      assert.deepEqual(rebuilt, b);
      assert.equal(visual(rebuilt, g, []).tracks.length, b.routes.flatMap((r) => r.legs).length);
    }
});

test("manufacturer physical numbers do not follow schematic array indices", () => {
  const device = (k, id) => {
    const p = model(part(k, "Q1", 100, 100, 0), id);
    return base({ ...design("LED and resistor"), parts: [p], wires: [] });
  };
  assert.deepEqual(pads(device("npn", "2N3904"), "Q1"), ["3", "1", "2"]);
  assert.deepEqual(pads(device("npn", "BC547B"), "Q1"), ["1", "3", "2"]);
  assert.deepEqual(pads(device("nmos", "2N7000TA"), "Q1"), ["3", "1", "2"]);
  assert.deepEqual(pads(device("nmos", "IRLZ44N"), "Q1"), ["2", "3", "1"]);
  assert.deepEqual(pads(device("opamp", "LM358"), "Q1"), ["1", "4", "3", "2", "8"]);
  assert.deepEqual(pads(device("opamp", "UA741"), "Q1"), ["6", "4", "3", "2", "7"]);
  assert.deepEqual(pads(device("comparator", "TLV3201"), "Q1"), ["1", "2", "3", "4", "5"]);
  assert.deepEqual(pads(device("njfet", "J112"), "Q1"), ["1", "2", "3"]);
  assert.deepEqual(pads(device("pjfet", "J175"), "Q1"), ["3", "1", "2"]);
  assert.deepEqual(pads(device("ndmos", "DN2540"), "Q1"), ["3", "1", "2"]);
  const amp = device("opamp", "LM358B");
  assert.equal(geometry(amp).spares.length, 3);
  assert.equal(geometry(amp).pads.length, 5);
  assert.equal(geometry(amp).nets.length, 5);
  const tact = device("sw", "B3F-1000");
  assert.equal(geometry(tact).pads.length, 4);
  assert.equal(check(tact).missing.length, 0);
});
test("surface pads have no holes or bottom copper, and no route may end on the wrong side", () => {
  const d = design("LED and resistor");
  d.parts = d.parts.map((p) => (p.k === "r" ? model(p, "RC0603FR-07330RL") : p));
  const b = complete(base(d));
  const land = find(b, "R1").pads[0];
  assert.equal(land.drill, 0);
  assert.match(artwork(b, 0), /width="0.9" height="0.95"/);
  assert.doesNotMatch(artwork(b, 1), /width="0.9" height="0.95"/);
  const trace = b.routes.find((r) => r.to === land.key || r.from === land.key);
  assert.ok(trace);
  trace.legs.forEach((l) => (l.layer = l.layer === 1 ? 0 : 1));
  assert.throws(() => openBoard(saveBoard(b)), /surface pad/);
  assert.ok(check(b).missing.length > 0);
});
test("matching capacitor lead pitch preserves board placement and copper through model and schematic changes", () => {
  const before = complete(base(supply())),
    d = structuredClone(before.design);
  d.parts = d.parts.map((p) => (p.id === "C1" ? model(p, "EEUFR1E471B") : p)).reverse();
  d.parts[0].x += 150;
  const out = propose(before, d);
  assert.equal(out.removed, 0);
  assert.equal(out.kept, before.routes.length);
  assert.deepEqual(
    out.changes.map((c) => c.kind),
    ["Replace"],
  );
  assert.equal(find(out.next, "C1").fit.pattern.height, 12.5);
  assert.equal(find(before, "C1").fit.pattern.height, 16);
  assert.deepEqual(out.next.positions, before.positions.toReversed());
  ok(out.next);
  assert.deepEqual(propose(out.next, d).changes, []);
});
test("a package change removes only incompatible endpoints, reports the difference, and can be routed again", () => {
  const d = design("N-MOSFET gate drive");
  const picked = (name) => ({ ...d, parts: d.parts.map((p) => (p.id === "M1" ? model(p, name) : p)) });
  const b = complete(base(picked("2N7000TA")));
  const out = propose(b, picked("IRLZ44N"));
  assert.ok(out.removed > 0 && out.kept > 0);
  assert.deepEqual(out.next.positions, b.positions);
  assert.deepEqual(
    out.next.routes,
    b.routes.filter((r) => ![r.from, r.to].some((k) => k.startsWith("M1."))),
  );
  ok(complete(out.next));
  assert.deepEqual(openBoard(saveBoard(out.next)), out.next);
  ok(b);
});
test("additions, removals, split nets, and board settings are reconciled without sharing layout coordinates with symbols", () => {
  const b = { ...complete(base(supply())), foil: 70 };
  const next = structuredClone(b.design);
  next.parts.push(part("r", "R2", 780, 180, 1, 220));
  next.wires.push(["R2.0", "C1.0"], ["R2.1", "C1.1"]);
  const first = propose(b, next);
  assert.ok(first.changes.some((c) => c.kind === "Add" && c.id === "R2"));
  assert.ok(first.changes.some((c) => c.kind === "Rewire"));
  assert.equal(first.next.foil, 70);
  assert.deepEqual(first.next.positions.slice(0, 4), b.positions);
  const routed = complete(first.next);
  ok(routed);
  const removed = propose(routed, b.design);
  assert.ok(removed.changes.some((c) => c.kind === "Remove" && c.id === "R2"));
  const change = structuredClone(b.design);
  change.wires = change.wires.filter((w) => !w.includes("R1.0"));
  const split = propose(b, change);
  assert.ok(split.removed > 0);
  ok(complete(split.next));
  const moved = move(b, "C1", { x: 12, y: 11, rot: 0 });
  assert.deepEqual(moved.design, b.design);
});
test("pair snapshots, local workspaces and URLs keep simulation data isolated", () => {
  const board = complete(base(supply())),
    source = structuredClone(board.design);
  source.parts.at(-1).v = 111;
  const portable = savePair(source, board);
  assert.deepEqual(readPairFile(portable), { board, source });
  assert.deepEqual(readFile(portable), source);
  assert.deepEqual(openBoard(portable), board);
  assert.deepEqual(readPairFile(saveBoard(board)), { board, source: board.design });
  const data = new Map(),
    storage = {
      getItem: (k) => data.get(k),
      setItem: (k, v) => data.set(k, v),
      key: (i) => [...data.keys()][i],
      get length() {
        return data.size;
      },
    };
  const key = newKey();
  writePair(storage, key, board, source);
  assert.deepEqual(readPair(storage, key), { board, source });
  assert.equal(listPairs(storage)[0].traces, board.routes.length);
  assert.throws(() => readPair(storage, "not-a-key"));
  assert.deepEqual(decodeShare(encodeShare({ ...source, layoutKey: key })), source);
  const old = example(tasks[0]);
  assert.equal(JSON.parse(saveBoard(old)).version, 1);
  assert.deepEqual(openBoard(saveBoard(old)), old);
});
test("BOM and pin map distinguish selected parts, edited profiles, external devices and unused pin functions", () => {
  const b = base(supply()),
    csv = partsList(b);
  assert.match(csv, /Panasonic,EEUFM1E471,Radial/);
  assert.match(csv, /Module,166F12/);
  assert.match(netList(b), /C1,1,\+,C1.0,Both/);
  const c = b.design.parts.find((p) => p.id === "C1");
  c.v = 100;
  assert.equal(fitted(c).status, "Edited");
  assert.equal(fitted(c).mpn, undefined);
  assert.doesNotMatch(partsList(b), /Panasonic,EEUFM1E471,/);
  assert.equal(fitted(toggle(c, false)).reference, undefined);
});

test("single model substitutions on every starter keep all pads connected after reopening", () => {
  for (const d of library)
    for (const [i, part] of d.parts.entries())
      for (const row of catalog[part.k]) {
        const next = structuredClone(d);
        next.parts[i] = choose(part, row);
        const restored = openBoard(saveBoard(complete(base(next))));
        ok(restored);
        assert.equal(find(restored, part.id).fit.reference.id, row.id);
      }
});

test("every PCB project has named nets, a portable board and an independent circuit snapshot", () => {
  for (const d of boardExamples) {
    const b = complete(base(readDesign(d)));
    ok(b);
    assert.ok(geometry(b).names.every((n) => !/^N\d+$/.test(n) && n !== "REF"));
    assert.ok(geometry(b).sites.every((s) => s.fit.status !== "Generic"));
    const payload = encodeLayout(b);
    assert.deepEqual(decodeLayout(payload), { source: b.design, board: b });
    const project = readPairFile(savePair({ ...d, name: "Customer review" }, b));
    assert.equal(project.board.design.name, "Customer review");
    assert.deepEqual(project.board.routes, b.routes);
    assert.equal(
      signature(d),
      signature({ ...d, parts: d.parts.map((p) => ({ ...p, x: p.x + 30, rot: (p.rot + 2) % 4 })) }),
    );
  }
  assert.throws(() => decodeLayout("invalid"));
});
test("fractional nudges, rotation, locks and targeted reconnect preserve unrelated copper and widths", () => {
  const original = complete(base(boardExamples.find((d) => d.name === "LED indicator")));
  const p = find(original, "R1");
  const moved = move(original, "R1", { x: p.x + 0.22, y: p.y - 0.24, rot: (p.p.rot + 1) % 4 }, 0.25);
  const refit = reconnect(original, moved);
  ok(refit);
  assert.equal(find(refit, "R1").x, p.x + 0.25);
  assert.equal(find(refit, "R1").y, p.y - 0.25);
  for (const r of moved.routes) assert.ok(refit.routes.includes(r));
  for (const r of original.routes)
    assert.ok(refit.routes.some((t) => t.from === r.from && t.to === r.to && t.width === r.width));
  refit.positions[1].locked = true;
  const loaded = openBoard(saveBoard(refit));
  assert.equal(move(loaded, "R1", { x: 1, y: 2, rot: 0 }), loaded);
  assert.throws(
    () => openBoard(saveBoard({ ...loaded, positions: loaded.positions.map((p) => ({ ...p, locked: 1 })) })),
    /lock/,
  );
});
test("changing a routed MOSFET previews only affected traces and can reconnect them", () => {
  const b = complete(base(boardExamples.find((d) => d.name === "MOSFET switch")));
  const parts = b.design.parts.map((p) => (p.id === "M1" ? model(p, "2N7000TA") : p));
  const plan = propose(b, { ...b.design, parts });
  assert.equal(plan.removed, 3);
  assert.equal(plan.kept, 3);
  const next = reconnect(plan.before, plan.next);
  ok(next);
  assert.equal(next.routes.length, b.routes.length);
  assert.equal(find(plan.before, "M1").fit.mpn, "IRLZ44N");
  assert.equal(find(next, "M1").fit.mpn, "2N7000TA");
  for (const r of plan.next.routes) assert.ok(next.routes.includes(r));
});
test("48 large components fit a valid saved board and faulted references are flagged", () => {
  const d = design("LED and resistor");
  d.parts = Array.from({ length: 48 }, (_, i) =>
    model(part("r", "R" + (i + 1), 50 + (i % 8) * 100, 50 + Math.floor(i / 8) * 100, 0), "SQP500JB-100R"),
  );
  d.wires = [];
  d.nodeLabels = {};
  delete d.ground;
  const b = openBoard(saveBoard(base(d)));
  assert.ok(b.width <= 300 && b.height <= 300);
  ok(b);
  assert.equal(fitted({ ...d.parts[0], fault: "open" }).mpn, undefined);
});
