import { nameNets } from "../src/network.ts";
import { choose, catalog } from "../src/catalog.ts";
import { boardExamples } from "../src/boardExamples.ts";
import { editValue } from "../src/modelReport.ts";
import { toggle } from "../src/parameters.ts";
import test from "node:test";
import assert from "node:assert/strict";
import * as CFB from "cfb";
import { readSchDoc } from "../../board-lab/src/schematic.ts";
import { exportSchDoc } from "../src/altium.ts";
import { blocks, library, part, partLimit, pins, insertBlock } from "../src/model.ts";

const blank = library.find((d) => d.parts.length === 0);
import { connectorExample } from "../../pcb-design-lab/src/routedExamples.ts";
test("Breakout contacts keep 16 independent nets in the exported Altium schematic", () => {
  check(connectorExample().design);
});
test("SchDoc keeps names on open contacts and disambiguates duplicate names on independent nets", () => {
  const b = connectorExample();
  const design = nameNets(
    { ...b.design, wires: b.design.wires.slice(1) },
    new Map([
      ["J1.0", "BREAKOUT"],
      ["J2.7", "TEST"],
      ["J1.1", "RX"],
      ["J1.2", "RX"],
    ]),
  );
  check(design);
  const names = records(exportSchDoc(design).bytes)
    .filter((r) => r.RECORD === "25")
    .map((r) => r.Text);
  for (const name of ["BREAKOUT", "TEST", "RX", "RX_2"]) assert.ok(names.includes(name), name);
});
function records(bytes) {
  const file = CFB.read(bytes, { type: "array" });
  const buf = Buffer.from(CFB.find(file, "/FileHeader").content);
  const records = [];
  for (let i = 0; i < buf.length; ) {
    const n = buf.readUInt32LE(i);
    assert.ok(n > 0 && n < 65536);
    assert.equal(buf[i + 3 + n], 0);
    records.push(
      Object.fromEntries(
        buf
          .toString("ascii", i + 4, i + 3 + n)
          .slice(1)
          .split("|")
          .map((s) => s.split("=")),
      ),
    );
    i += n + 4;
  }
  const header = records.shift();
  assert.match(header.HEADER, /Binary File Version 5\.0/);
  assert.equal(+header.Weight, records.length);
  assert.equal(records[0].RECORD, "31");
  return records;
}
function groups(keys, edges) {
  const ids = new Map(keys.map((k) => [k, k]));
  for (const [a, b] of edges) {
    const id = ids.get(b);
    for (const [k, v] of ids) if (v === id) ids.set(k, ids.get(a));
  }
  return keys.map((a) =>
    keys
      .filter((b) => ids.get(a) === ids.get(b))
      .sort()
      .join(","),
  );
}
// Rebuild the electrical graph using only serialized pin directions, lengths
// and wire geometry. Interior crossings do not connect without a junction.
function check(d, physical = {}) {
  const { bytes, filename } = exportSchDoc(d);
  const sheet = readSchDoc(bytes, filename);
  assert.deepEqual(
    sheet.parts.map((p) => p.designator),
    d.parts.map((p) => p.id),
  );
  const rec = records(bytes);
  const pos = (r) => [+r["Location.X"], +r["Location.Y"]];
  const vertices = new Set(),
    edges = [],
    map = new Map(),
    labels = new Map();
  const key = (xy) => {
    const s = xy.join(",");
    vertices.add(s);
    return s;
  };
  for (const r of rec) {
    if (r.RECORD === "2") {
      const name = rec.find((p) => p.RECORD === "34" && p.OwnerIndex === r.OwnerIndex).Text;
      const [x, y] = pos(r),
        [dx, dy] = [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ][+r.PinConglomerate & 3];
      const tip = [x + dx * r.PinLength, y + dy * r.PinLength];
      assert.ok(
        tip.every((v, i) => v >= 0 && v <= sheet.size[i]),
        name + " out of bounds",
      );
      const idx = physical[name] ? physical[name].indexOf(r.Designator) : +r.Designator - 1;
      assert.ok(idx >= 0, "Bad pad number on " + name);
      map.set(name + "." + idx, key(tip));
    } else if (r.RECORD === "27") {
      let last;
      for (let i = 1; i <= +r.LocationCount; i++) {
        const p = key([+r["X" + i], +r["Y" + i]]);
        if (last) edges.push([last, p]);
        last = p;
      }
    } else if (r.RECORD === "29") key(pos(r));
    else if (r.RECORD === "25") {
      const p = key(pos(r));
      if (labels.has(r.Text)) edges.push([labels.get(r.Text), p]);
      labels.set(r.Text, p);
    }
  }
  const wireEdges = edges.slice();
  for (const [a, b] of wireEdges) {
    const [x, y] = a.split(",").map(Number),
      [u, v] = b.split(",").map(Number);
    if (x !== u && y !== v) continue;
    for (const p of vertices) {
      const [px, py] = p.split(",").map(Number);
      if ((px - x) * (px - u) <= 0 && (py - y) * (py - v) <= 0) edges.push([p, a]);
    }
  }
  const keys = d.parts.flatMap(pins).map((p) => p.key);
  assert.deepEqual([...map.keys()].sort(), [...keys].sort());
  const expected = groups(keys, d.wires);
  const xy = [...vertices],
    actual = groups(xy, edges);
  for (const [i, k] of keys.entries()) {
    const id = actual[xy.indexOf(map.get(k))];
    assert.equal(
      keys
        .filter((t) => actual[xy.indexOf(map.get(t))] === id)
        .sort()
        .join(","),
      expected[i],
      d.name + " " + k,
    );
  }
}
test("All starter SchDocs preserve every terminal and electrical net", () => {
  for (const d of library.filter((d) => d.parts.length)) check(d);
});
test("Negative coordinates, rotation, pin polarity and sheet sizing survive a long crossing", () => {
  const d = {
    ...blank,
    parts: [
      part("r", "R1", -2900, 0),
      part("r", "R2", 2700, 0, 2),
      part("c", "C1", 0, -500, 1),
      part("c", "C2", 0, 500, 3),
    ],
    wires: [
      ["R1.1", "R2.1"],
      ["C1.1", "C2.1"],
    ],
  };
  check(d);
});
test("Overlapping unrelated pins cannot silently short in the exported document", () => {
  const d = { ...blank, parts: [part("r", "R1", 0, 0), part("r", "R2", 120, 0)] };
  assert.throws(() => exportSchDoc(d), /different nets/);
  assert.throws(() => exportSchDoc(blank), /Add a part/);
});
test("Blocks keep their geometry well outside the old workspace up to 48 parts", () => {
  const block = blocks.find((b) => b.name === "Voltage divider");
  let d = blank;
  for (let i = 0; i < 24; i++)
    d = insertBlock(d, block, { x: -1600 + (i % 6) * 800, y: -1200 + Math.floor(i / 6) * 520 });
  assert.equal(d.parts.length, partLimit);
  assert.ok(d.parts.some((p) => p.x > 1700 && p.y < 0));
  assert.equal(insertBlock(d, block), undefined);
  check(d);
});
test("Altium comments and hidden frequency keep edited values", () => {
  const d = { ...blank, parts: [part("c", "C1", 0, 0, 3, 10.5), part("pwm", "S1", 300, 0, 0, 36, 2800)] };
  const rec = records(exportSchDoc(d).bytes);
  assert.deepEqual(
    rec.filter((r) => r.Name === "Comment").map((r) => r.Text),
    ["10.5 uF", "36 %"],
  );
  assert.equal(rec.find((r) => r.Name === "Frequency").Text, "2800 Hz");
});
test("the four PCB starters keep physical pad IDs, model references and schematic connectivity in SchDoc", () => {
  const numbers = {
    B1: ["AC1", "AC2", "+", "-"],
    M1: ["2", "3", "1"],
    LED1: ["A", "K"],
    U1: ["1", "4", "3", "2", "8"],
  };
  for (const design of boardExamples) {
    check(design, numbers);
    const rec = records(exportSchDoc(design).bytes);
    const count = design.parts.filter((p) => p.advanced?.enabled).length;
    assert.equal(rec.filter((r) => r.Name === "Lab Package").length, count);
    assert.equal(rec.filter((r) => r.Name === "Lab Pad Map").length, count);
  }
});
test("Altium only receives manufacturer fields for active, unmodified part references", () => {
  const sample = library.find((d) => d.name === "Full-wave power supply");
  const full = sample.parts.map((p) => choose(p, catalog[p.k][0]));
  const read = (parts) =>
    records(exportSchDoc({ ...sample, parts }).bytes)
      .filter((o) => o.Name === "Manufacturer Part Number")
      .map((o) => o.Text);
  const expected = full.filter((p) => p.k !== "ac").map((p) => p.advanced.preset);
  assert.deepEqual(read(full), expected);
  assert.deepEqual(read(full.map((p) => toggle(p, false))), []);
  assert.deepEqual(
    read(full.map((p) => (p.k === "c" ? editValue(p, "series", 5) : p))),
    expected.filter((id) => id !== full.find((p) => p.k === "c").advanced.preset),
  );
});
