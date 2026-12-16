import { stack, layerNames } from "./stack.ts";
import { readDesign, readFile } from "../../circuit-lab/src/projects.ts";
import { devices, caption } from "../../circuit-lab/src/model.ts";
import { mm } from "../../circuit-lab/src/lands.ts";
import { exportNames } from "../../circuit-lab/src/cadNames.ts";
import { base, geometry, pt, equal, type Board, type XY, type Route } from "./board.ts";
import { tasks } from "./routing.ts";
import { readOutline, drillSize } from "./outline.ts";

export function saveBoard(board: Board) {
  return JSON.stringify(
    {
      format: "pcb-design-lab",
      version: board.legacy ? 1 : 2,
      board: { ...board, design: readDesign(board.design) },
    },
    null,
    2,
  );
}
function valid(value: unknown, description: string): asserts value {
  if (!value) throw Error("Invalid " + description + ".");
}
export function openBoard(raw: string): Board {
  valid(raw.length <= 1000000, "file size");
  const doc = JSON.parse(raw);
  if (doc?.format === "circuit-lab") {
    const { layout, ...circuit } = doc;
    const d = readFile(JSON.stringify(circuit));
    if (!layout) return base(d);
    valid(layout.format === "pcb-design-lab", "embedded layout");
    return openBoard(JSON.stringify(layout));
  }
  valid(doc.format === "pcb-design-lab" && [1, 2].includes(doc.version) && doc.board, "PCB project");
  const d = doc.board as Board,
    design = readDesign(d.design);
  const number = (x: number, min: number, max: number) => Number.isFinite(x) && x >= min && x <= max;
  const grid = (x: number, min: number, max: number) => number(x, min, max) && Number.isInteger(x);
  valid(design.parts.length && number(d.gap, 0.1, 2) && [18, 35, 70].includes(d.foil), "board settings");
  valid(doc.version !== 1 || !design.parts.some((p) => p.k === "connector"), "connector layout version");
  const outline = readOutline(d);
  valid(d.layers === undefined || d.layers === 2 || d.layers === 4, "copper layer count");
  valid(Array.isArray(d.positions) && d.positions.length === design.parts.length, "part count");
  const positions = d.positions.map(({ x, y, rot, locked }) => {
    const scale = 100;
    valid(
      number(x, 0, d.width) &&
        number(y, 0, d.height) &&
        mm(x * scale) === Math.round(x * scale) &&
        mm(y * scale) === Math.round(y * scale) &&
        grid(rot, 0, 3),
      "placement",
    );
    valid(locked === undefined || locked === true, "placement lock");
    return { x, y, rot, ...(locked ? { locked: true as const } : {}) };
  });
  const b: Board = {
    design,
    ...(doc.version === 1 ? { legacy: true as const } : {}),
    ...(d.layers ? { layers: d.layers } : {}),
    ...(outline ? { outline } : {}),
    positions,
    width: d.width,
    height: d.height,
    foil: d.foil,
    gap: d.gap,
    routes: [],
    task: doc.version === 1 && tasks.includes(d.task) ? d.task : "Free layout",
  };
  const g = geometry(b);
  valid(Array.isArray(d.routes) && d.routes.length <= 512, "route count");
  let total = 0;
  b.routes = d.routes.map(({ from, to, width, legs }: Route) => {
    valid(
      g.node.has(from) &&
        from !== to &&
        g.node.get(from) === g.node.get(to) &&
        number(width, 0.15, 3) &&
        Array.isArray(legs) &&
        legs.length > 0,
      "route",
    );
    let last = pt(g.byKey.get(from)!);
    valid(
      (g.byKey.get(from)?.drill !== 0 || legs[0].layer === 0) &&
        (g.byKey.get(to)?.drill !== 0 || legs.at(-1)?.layer === 0),
      "surface pad layer",
    );
    const clean = legs.map(({ layer, points }, i) => {
      valid(
        stack(b).includes(layer) &&
          legs[i - 1]?.layer !== layer &&
          Array.isArray(points) &&
          points.length >= 2 &&
          equal(last, points[0]),
        "layer change",
      );
      total += points.length;
      valid(total <= 2500, "point count");
      const coords = points.map((p, j): XY => {
        valid(
          Array.isArray(p) &&
            p.length === 2 &&
            number(p[0], -25, d.width + 25) &&
            number(p[1], -25, d.height + 25) &&
            p.every((v) => mm(v) === v),
          "trace point",
        );
        const dx = Math.abs(p[0] - last[0]),
          dy = Math.abs(p[1] - last[1]);
        valid(!j || ((dx || dy) && (!dx || !dy || Math.abs(dx - dy) < 1e-7)), "trace angle");
        last = p;
        return [p[0], p[1]];
      });
      return { layer, points: coords };
    });
    valid(equal(last, pt(g.byKey.get(to)!)), "trace endpoint");
    return { from, to, width, legs: clean };
  });
  return b;
}
export function download(data: string | Uint8Array, name: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([typeof data === "string" ? data : new Uint8Array(data)], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
// Quoting covers names, labels and library values that may contain commas.
// Prefix spreadsheet formulas when a name came from an imported project.
const csvRow = (row: (number | string | undefined)[]) =>
  row
    .map((value) => {
      let v = String(value ?? "");
      if (typeof value === "string" && /^\s*[=+@-]./.test(v)) v = "'" + v;
      return /[,"\r\n]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v;
    })
    .join(",");
export function partsList(b: Board) {
  const g = geometry(b);
  const names = exportNames(g.names);
  return [
    "Reference,Device,Value,X_mm,Y_mm,Rotation_deg,Manufacturer,Manufacturer_part_number,Footprint,Mount,Status,Model_reference,Pin_map,Datasheet,Notes",
    ...g.sites.map(({ p, x, y, fit, pads, spares }) =>
      csvRow([
        p.id,
        devices[p.k][0],
        caption(p),
        x,
        y,
        p.rot * 90,
        fit?.mpn ? fit.reference?.maker : "",
        fit?.mpn,
        fit?.pattern.code ?? "Generic (legacy)",
        fit?.mount ?? "Through-hole",
        fit?.status ?? "Generic",
        fit?.reference?.id ?? p.advanced?.nickname,
        [...pads, ...(spares ?? [])]
          .map((a, i) => (a.number ?? i + 1) + " " + (a.function ?? "") + " = " + (names[a.net] ?? "unused"))
          .join(" / "),
        fit?.reference?.source,
        fit?.message,
      ]),
    ),
  ].join("\r\n");
}
export function netList(b: Board) {
  const g = geometry(b);
  const names = exportNames(g.names);
  return [
    "Net,Reference,Pad,Function,Terminal,Layer",
    ...g.sites.flatMap(({ p, pads, spares }) =>
      [...pads, ...(spares ?? [])].map((a, i) =>
        csvRow([
          names[a.net] ?? "Unused",
          p.id,
          a.number ?? i + 1,
          a.function,
          a.net < 0 ? "" : (a.common ?? a.key),
          a.drill === 0 ? "Top" : b.layers === 4 ? "All four" : "Both",
        ]),
      ),
    ),
  ].join("\r\n");
}
export function artwork(b: Board, layer: number) {
  const g = geometry(b);
  const dot = ([x, y]: XY, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${b.width}mm" height="${b.height}mm" viewBox="0 0 ${b.width} ${b.height}">
 <title>PCB Design Lab · ${layerNames[layer]} copper viewed from above · Teaching artwork</title>
 <path d="${g.edge.path}" fill-rule="evenodd" fill="#103e3c"/>
 ${b.routes.flatMap((r) => r.legs.filter((l) => l.layer === layer).map((l) => `<polyline points="${l.points.join(" ")}" fill="none" stroke="#ffbc70" stroke-width="${r.width}" stroke-linecap="round" stroke-linejoin="round"/>`)).join("")}
 ${g.holes.map((h) => dot(h, drillSize(b) / 2 + 0.55, "#d7ddd1") + dot(h, drillSize(b) / 2, "#132537")).join("")}
 ${[...g.pads, ...g.spares].map((p) => (p.drill === 0 ? (layer ? "" : `<rect x="${mm(p.x - p.w! / 2)}" y="${mm(p.y - p.h! / 2)}" width="${p.w}" height="${p.h}" fill="#ffd377"/>`) : dot(pt(p), (p.w ?? 2) / 2, "#ffd377") + dot(pt(p), (p.drill ?? 0.86) / 2, "#132537"))).join("")}
 ${b.routes.flatMap((r) => r.legs.slice(1).map((l) => dot(l.points[0], 0.68, "#ffd377") + dot(l.points[0], 0.3, "#132537"))).join("")}
 </svg>`;
}
