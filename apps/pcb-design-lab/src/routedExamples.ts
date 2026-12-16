import { starters, starterDesign } from "../../circuit-lab/src/boardExamples.ts";
import { part, type Design } from "../../circuit-lab/src/model.ts";
import { presets } from "../../circuit-lab/src/connectors.ts";
import { stack } from "./stack.ts";
import { base, geometry, pt, type Board } from "./board.ts";
import { complete } from "./routing.ts";
import { reshape, type Frame } from "./reshape.ts";

const profiles: Record<string, Frame> = {
  supply: { width: 86, height: 56, outline: { kind: "rounded", radius: 9 } },
  mosfet: { width: 94, height: 64, outline: { kind: "l", side: 0, notchW: 22.5, notchH: 15.5 } },
  led: { width: 65, height: 65, outline: { kind: "circle", drill: 3.2 } },
  opamp: {
    width: 80.5,
    height: 64,
    outline: {
      kind: "u",
      side: 0,
      notchW: 19,
      notchH: 12,
      windows: [{ x: 40.25, y: 34, w: 15, h: 4, r: 2 }],
    },
  },
};
export const routedExamples = starters.map((starter) => {
  const panel = profiles[starter.id];
  return {
    id: starter.id,
    name: starter.name,
    kind: panel.outline.kind,
    make() {
      const plan = reshape(base(starterDesign(starter)), panel);
      if (plan.blocked) throw Error(plan.blocked);
      return complete(plan.next);
    },
  };
});
export function connectorExample() {
  const parts = [
    { ...part("connector", "J1", 400, 220), connector: { ...presets.boxed, columns: 8 } },
    { ...part("connector", "J2", 160, 220, 2), connector: { ...presets.header, columns: 8 } },
    { ...part("connector", "J3", 640, 220), connector: presets.socket },
  ];
  const d: Design = {
    name: "Ribbon cable breakout",
    focus: "J1",
    input: "J1",
    output: "J3",
    parts,
    hint: "J1 breaks out a 16-way ribbon cable. Follow the odd contacts to J2 and the even contacts to J3. J2 faces the opposite way, so its numbering runs in reverse.",
    wires: Array.from({ length: 16 }, (_, i) => [
      "J1." + i,
      i % 2 ? "J3." + Math.floor(i / 2) : "J2." + (7 - i / 2),
    ]),
    nodeLabels: Object.fromEntries(
      Array.from({ length: 16 }, (_, i) => ["J1." + i, "IO" + String(i + 1).padStart(2, "0")]),
    ),
  };
  const b: Board = {
    ...base(d),
    layers: 4,
    width: 50,
    height: 38,
    outline: { kind: "rounded", radius: 4, drill: 3.2 },
    positions: [
      { x: 25, y: 19, rot: 0 },
      { x: 25, y: 6, rot: 2 },
      { x: 25, y: 32, rot: 0 },
    ],
  };
  const g = geometry(b);
  const layers = stack(b);
  b.routes = d.wires.map(([from, to], i) => ({
    from,
    to,
    width: 0.5,
    legs: [
      {
        layer: layers[(Math.floor(i / 2) + (i % 2) * 2) % 4],
        points: [pt(g.byKey.get(from)!), pt(g.byKey.get(to)!)],
      },
    ],
  }));
  return b;
}
routedExamples.push({
  id: "connectors",
  name: "Ribbon cable breakout · 4 layers",
  kind: "rounded",
  make: connectorExample,
});
