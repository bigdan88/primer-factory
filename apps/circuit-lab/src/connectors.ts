import type { Design, Part } from "./model.ts";
import type { Pattern } from "./footprints.ts";
export const connectorsOnly = (d: Design) => d.parts.length > 0 && d.parts.every((p) => p.k === "connector");
export const families = {
  header: {
    name: "Pin header",
    pitches: [2.54, 2],
    rows: [1, 2],
    max: 20,
    detail: "Exposed square posts for jumper leads and daughterboards.",
  },
  socket: {
    name: "Socket header",
    pitches: [2.54, 2],
    rows: [1, 2],
    max: 20,
    detail: "Female sockets for stackable modules or removable jumpers.",
  },
  boxed: {
    name: "Box header",
    pitches: [2.54, 2],
    rows: [2],
    max: 20,
    detail: "Keyed dual-row header for a ribbon cable.",
  },
  wire: {
    name: "Wire header",
    pitches: [2.5, 2, 3.96],
    rows: [1],
    max: 12,
    detail: "Shrouded wire-to-board connector with a friction latch.",
  },
  terminal: {
    name: "Screw terminal",
    pitches: [5.08, 5, 3.5, 3.81],
    rows: [1],
    max: 12,
    detail: "Clamping terminals for individual field wires.",
  },
};
export type Family = keyof typeof families;
export type Connector = { type: Family; pitch: number; rows: 1 | 2; columns: number };
export const presets: Record<Family, Connector> = {
  header: { type: "header", pitch: 2.54, rows: 1, columns: 6 },
  socket: { type: "socket", pitch: 2.54, rows: 1, columns: 8 },
  boxed: { type: "boxed", pitch: 2.54, rows: 2, columns: 5 },
  wire: { type: "wire", pitch: 2.5, rows: 1, columns: 4 },
  terminal: { type: "terminal", pitch: 5.08, rows: 1, columns: 2 },
};
export const spec = (p: Part) => p.connector ?? presets.header;
export const count = (s: Connector) => s.columns * s.rows;
export function readConnector(c: Connector): Connector {
  if (!c || !Object.hasOwn(families, c.type)) throw Error("Unknown connector.");
  const { type, pitch, rows, columns } = c,
    f = families[type];
  if (
    !f.rows.includes(rows) ||
    !f.pitches.includes(pitch) ||
    !Number.isInteger(columns) ||
    columns < 2 ||
    columns > f.max
  )
    throw Error("Invalid connector pitch or pin count.");
  return { type, pitch, rows, columns };
}
export const connectorLabel = (s: Connector) => s.rows + "×" + s.columns + " · " + s.pitch + " mm";
export const connectorNames = (s: Connector) => Array.from({ length: count(s) }, (_, i) => "Pin " + (i + 1));
export const connectorPins = (s: Connector) =>
  Array.from({ length: count(s) }, (_, i) => [
    s.rows === 2 && i % 2 ? 60 : -60,
    (2 * Math.floor(i / s.rows) - s.columns + 1) * 10,
  ]);
export const connectorBox = (p: Part) => {
  const h = spec(p).columns * 10 + 5;
  return p.rot % 2 ? { x: h, y: 60 } : { x: 60, y: h };
};
export function connectorPattern(s: Connector): Pattern {
  const { rows, columns, pitch, type } = s;
  const block = type === "terminal",
    boxed = type === "boxed",
    wire = type === "wire";
  const dia = block ? (pitch >= 5 ? 2.6 : 2.15) : pitch === 2 ? 1.38 : 1.7;
  const drill = block ? (pitch >= 5 ? 1.35 : 1.15) : pitch === 2 ? 0.8 : 1;
  const code = families[type].name + " " + connectorLabel(s);
  const width = columns * pitch + (boxed ? 7 : wire ? 2 : 0);
  return {
    code,
    style: "connector",
    width,
    depth: block ? (pitch >= 5 ? 8.5 : 7) : boxed ? 8.8 : wire ? 6 : pitch * rows,
    height: block ? 10 : boxed ? 9 : wire ? 7 : type === "socket" ? 8.5 : 8.6,
    lands: Array.from({ length: count(s) }, (_, i) => ({
      number: String(i + 1),
      terminal: i,
      function: "Pin " + (i + 1),
      x: (Math.floor(i / rows) - (columns - 1) / 2) * pitch,
      y: ((i % rows) - (rows - 1) / 2) * pitch,
      w: dia,
      h: dia,
      drill,
    })),
    note:
      "Pin 1 is marked. " +
      (rows === 2 ? "Odd and even pins form pairs across the rows. " : "") +
      "Verify the drill, pin order and mating clearance against the chosen part.",
  };
}
