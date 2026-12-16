import { mm } from "../../circuit-lab/src/lands.ts";
import {
  border,
  drillSize,
  invalidPanel,
  mounts,
  decimal,
  type Panel,
  type XY,
  type WindowCut,
  type Contour,
  type Outline,
} from "./outline.ts";
import type { Frame } from "./reshape.ts";

// DXF has a Y-up working plane. Keep a bottom-left datum so the board
// matches the top-side view and the mounting-hole coordinates stay positive.
export function outlineDXF(b: Panel) {
  const edge = border(b);
  const rows: string[] = [];
  const add = (...args: (string | number)[]) => rows.push(...args.map(String));
  const point = ([x, y]: XY) => add(10, mm(x), 20, mm(b.height - y));
  let id = 0x100;
  const handle = () => (id++).toString(16).toUpperCase();
  add(
    0,
    "SECTION",
    2,
    "HEADER",
    9,
    "$ACADVER",
    1,
    "AC1015",
    9,
    "$INSUNITS",
    70,
    4,
    9,
    "$MEASUREMENT",
    70,
    1,
    9,
    "$EXTMIN",
    10,
    0,
    20,
    0,
    30,
    0,
    9,
    "$EXTMAX",
    10,
    b.width,
    20,
    b.height,
    30,
    0,
    0,
    "ENDSEC",
  );
  add(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 5, handle(), 100, "AcDbSymbolTable", 70, 4);
  for (const [layer, color] of [
    ["0", 7],
    ["OUTLINE", 3],
    ["CUTOUTS", 5],
    ["MOUNTING_HOLES", 1],
  ] as const)
    add(
      0,
      "LAYER",
      5,
      handle(),
      100,
      "AcDbSymbolTableRecord",
      100,
      "AcDbLayerTableRecord",
      2,
      layer,
      70,
      0,
      62,
      color,
      6,
      "CONTINUOUS",
    );
  add(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");
  const circle = (xy: XY, r: number, layer: string) => {
    add(0, "CIRCLE", 5, handle(), 100, "AcDbEntity", 8, layer, 100, "AcDbCircle");
    point(xy);
    add(30, 0, 40, mm(r));
  };
  const path = (c: Contour, layer: string) => {
    if (c.round && c.round.w === c.round.h && c.round.r === c.round.w / 2) {
      circle([c.round.x, c.round.y], c.round.r, layer);
      return;
    }
    add(
      0,
      "LWPOLYLINE",
      5,
      handle(),
      100,
      "AcDbEntity",
      8,
      layer,
      100,
      "AcDbPolyline",
      90,
      c.edges.length,
      70,
      1,
    );
    for (const e of c.edges) {
      point(e.a);
      // Each rounded corner is a clockwise quarter arc in CAD coordinates.
      if (e.mid) add(42, -Math.tan(Math.PI / 8));
    }
  };
  path(edge.outer, "OUTLINE");
  for (const c of edge.inner) path(c, "CUTOUTS");
  for (const p of mounts(b, edge)) circle(p, drillSize(b) / 2, "MOUNTING_HOLES");
  add(0, "ENDSEC", 0, "EOF", "");
  return rows.join("\r\n");
}

// Read geometry only. Never load DXF links, scripts, xrefs or embedded data.
type Row = [number, string];
type Drawing = { type: string; groups: Row[]; layer: string };
type Chain = { points: XY[]; closed: boolean; layer: string; radii: number[]; circle?: WindowCut };
const distance = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const rad = (d: number) => (d * Math.PI) / 180;
function groups(text: string) {
  if (text.length > 2000000 || text.includes("\0")) throw Error("Use a plain-text DXF under 2 MB.");
  const lines = text.trim().split(/\r\n|\r|\n/);
  let entity: Drawing | undefined,
    reading = false,
    units = 0;
  const entities: Drawing[] = [];
  for (let i = 0; i < lines.length - 1; i += 2) {
    const key = Number(lines[i]),
      value = lines[i + 1].trim();
    if (key === 9 && value === "$INSUNITS") units = Number(lines[i + 3]);
    if (key === 2 && value === "ENTITIES") {
      reading = true;
      continue;
    }
    if (!reading) continue;
    if (key === 0) {
      if (value === "ENDSEC") break;
      if (entities.length > 2000) throw Error("Export only the outline layer to reduce the number of objects.");
      entity = { type: value.toUpperCase(), groups: [], layer: "0" };
      entities.push(entity);
    } else if (entity) {
      if (key === 8) entity.layer = value.toUpperCase();
      entity.groups.push([key, value]);
    }
  }
  const scale = (
    { 0: 1, 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 9: 0.0254, 13: 0.001, 14: 100 } as Record<number, number>
  )[units];
  if (!scale) throw Error("Export a drawing in millimetres or inches.");
  const outlineLayers = ["OUTLINE", "BOARD_OUTLINE", "EDGE.CUTS", "BOARD OUTLINE"];
  const byLayer = entities.some((e) => outlineLayers.includes(e.layer) && e.type !== "VERTEX");
  const selected = byLayer
    ? entities.filter(
        (e) =>
          outlineLayers.includes(e.layer) ||
          ["CUTOUTS", "MOUNTING_HOLES"].includes(e.layer) ||
          e.type === "VERTEX" ||
          e.type === "SEQEND",
      )
    : entities;
  return { entities: selected, scale, units, byLayer };
}
function coord(v: string) {
  if (!v || !Number.isFinite(+v) || Math.abs(+v) > 1e8) throw Error("The DXF contains an invalid coordinate.");
  return Number(v);
}
function paths(entities: Drawing[], scale: number) {
  const chains: Chain[] = [];
  let total = 0;
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    const num = (code: number, fall?: number) => {
      const field = e.groups.find((r) => r[0] === code);
      if (!field && fall !== undefined) return fall;
      return coord(field?.[1] ?? "");
    };
    if (["TEXT", "MTEXT", "POINT", "DIMENSION", "HATCH", "LEADER", "SEQEND"].includes(e.type)) continue;
    if (num(210, 0) !== 0 || num(220, 0) !== 0 || num(230, 1) !== 1)
      throw Error("Use a flat DXF in the XY plane.");
    const chain: Chain = { points: [], closed: false, layer: e.layer, radii: [] };
    function add(x: number, y: number) {
      if (total++ > 4096) throw Error("Simplify the outline before import.");
      chain.points.push([x * scale, -y * scale]);
    }
    function arc(x: number, y: number, r: number, start: number, sweep: number, includeEnd = true) {
      if (r <= 0 || !Number.isFinite(r) || sweep === 0) throw Error("Invalid circular edge in drawing.");
      chain.radii.push(r * scale);
      const steps = Math.min(
        180,
        Math.ceil(
          Math.abs(sweep) / Math.min(Math.PI / 24, 2 * Math.acos(1 - Math.min(0.5, 0.03 / (scale * r)))),
        ),
      );
      for (let j = 0; j < steps + (includeEnd ? 1 : 0); j++) {
        const a = start + (sweep * j) / steps;
        add(x + r * Math.cos(a), y + r * Math.sin(a));
      }
    }
    if (e.type === "LINE") {
      add(num(10), num(20));
      add(num(11), num(21));
    } else if (e.type === "CIRCLE") {
      const r = num(40) * scale,
        x = num(10) * scale,
        y = -num(20) * scale;
      if (r <= 0) throw Error("Circle diameter must be positive.");
      chain.points = [
        [x - r, y],
        [x, y - r],
        [x + r, y],
        [x, y + r],
      ];
      chain.circle = { x, y, r, w: 2 * r, h: 2 * r };
      chain.closed = true;
    } else if (e.type === "ARC") {
      const start = num(50),
        end = num(51);
      arc(num(10), num(20), num(40), rad(start), rad((end - start + 360) % 360));
    } else if (e.type === "LWPOLYLINE" || e.type === "POLYLINE") {
      const vertices: { x: number; y: number; b: number }[] = [];
      const parse = (rows: Row[]) => {
        for (const [key, value] of rows) {
          if (key === 10) vertices.push({ x: coord(value), y: NaN, b: 0 });
          else if ((key === 20 || key === 42) && vertices.length)
            vertices.at(-1)![key === 20 ? "y" : "b"] = coord(value);
        }
      };
      if (e.type === "LWPOLYLINE") parse(e.groups);
      else while (entities[i + 1]?.type === "VERTEX") parse(entities[++i].groups);
      if (vertices.length < 2 || vertices.some((v) => !Number.isFinite(v.y)))
        throw Error("Incomplete DXF polyline.");
      chain.closed = !!(num(70, 0) & 1);
      vertices.forEach(({ x, y, b }, j) => {
        if (!b || (!chain.closed && j === vertices.length - 1)) {
          add(x, y);
          return;
        }
        const v = vertices[(j + 1) % vertices.length];
        const dx = v.x - x,
          dy = v.y - y,
          f = (1 - b * b) / (4 * b),
          cx = x + dx / 2 - dy * f,
          cy = y + dy / 2 + dx * f;
        arc(cx, cy, Math.hypot(cx - x, cy - y), Math.atan2(y - cy, x - cx), 4 * Math.atan(b), false);
      });
    } else
      throw Error(
        "Unsupported DXF entity " +
          e.type +
          ". Export a separate OUTLINE layer using lines, polylines, circles or arcs.",
      );
    if (distance(chain.points[0], chain.points.at(-1)!) < 0.001) {
      chain.points.pop();
      chain.closed = true;
    }
    chains.push(chain);
  }
  const result = chains.filter((c) => c.closed),
    open = chains.filter((c) => !c.closed);
  while (open.length) {
    const chain = open.pop()!;
    while (distance(chain.points.at(-1)!, chain.points[0]) >= 0.001) {
      const end = chain.points.at(-1)!;
      const index = open.findIndex(
        (q) => distance(q.points[0], end) < 0.001 || distance(q.points.at(-1)!, end) < 0.001,
      );
      if (index < 0) throw Error("An outline is open. Join its endpoints before importing.");
      const next = open.splice(index, 1)[0];
      if (distance(next.points[0], end) >= 0.001) next.points.reverse();
      chain.points.push(...next.points.slice(1));
      chain.radii.push(...next.radii);
    }
    chain.points.pop();
    result.push(chain);
  }
  if (!result.length) throw Error("No closed contour found in the DXF entities.");
  return result;
}
function measure(chain: Chain) {
  const xs = chain.points.map((p) => p[0]),
    ys = chain.points.map((p) => p[1]);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const w = Math.max(...xs) - left,
    h = Math.max(...ys) - top;
  // Exact circles, rectangles and round-ended slots can still be edited
  // parametrically. Other boundaries become a polygon with explicit points.
  const r = chain.circle?.r ?? chain.radii[0] ?? 0;
  const curved = !!chain.circle || chain.radii.length > 0;
  const regular =
    chain.circle ||
    ((curved || chain.points.length === 4) &&
      r <= Math.min(w, h) / 2 + 0.001 &&
      chain.radii.every((n) => Math.abs(n - r) < 0.001) &&
      chain.points.every(([x, y], i) => {
        const z = chain.points[(i + 1) % chain.points.length];
        if (!curved && Math.abs(z[0] - x) > 0.0001 && Math.abs(z[1] - y) > 0.0001) return false;
        const dx = Math.abs(x - left - w / 2) - w / 2 + r,
          dy = Math.abs(y - top - h / 2) - h / 2 + r;
        return (
          Math.abs(Math.min(0, Math.max(dx, dy)) + Math.hypot(Math.max(0, dx), Math.max(0, dy)) - r) < 0.002
        );
      }));
  return { chain, left, top, w, h, r, regular, curved };
}
export function importDXF(text: string): { frame: Frame; note: string } {
  const { entities, scale, units, byLayer } = groups(text);
  const rings = paths(entities, scale).map(measure);
  const main = rings.reduce((a, b) => (a.w * a.h >= b.w * b.h ? a : b)),
    { left, top, w, h, r, regular } = main;
  const width = decimal(w),
    height = decimal(h);
  if (w <= 0 || h <= 0) throw Error("The board profile has no area.");
  const o: Outline = { kind: "polygon", holes: [], windows: [] };
  if (regular) {
    if (!r) o.kind = "rectangle";
    else if (Math.abs(Math.min(w, h) / 2 - r) < 0.001) o.kind = width === height ? "circle" : "capsule";
    else {
      o.kind = "rounded";
      o.radius = mm(r);
    }
  } else {
    o.points = main.chain.points.map(([x, y]) => [mm(((x - left) * width) / w), mm(((y - top) * height) / h)]);
  }
  for (const cut of rings) {
    if (cut === main) continue;
    const x = mm(cut.left - left + cut.w / 2),
      y = mm(cut.top - top + cut.h / 2);
    if (cut.chain.layer === "MOUNTING_HOLES" && cut.chain.circle) {
      const d = mm(cut.w);
      if (o.drill && o.drill !== d) throw Error("Use one drill size for the MOUNTING_HOLES layer.");
      o.drill = d;
      o.holes!.push([x, y]);
      continue;
    }
    if (!cut.regular) throw Error("Use rectangular, rounded or circular internal cutouts.");
    const cw = mm(cut.w),
      ch = mm(cut.h);
    o.windows!.push({ x, y, w: cw, h: ch, r: Math.min(mm(cut.r), cw / 2, ch / 2) });
  }
  const frame = { width, height, outline: o };
  const error = invalidPanel(frame);
  if (error) throw Error(error);
  const scope = byLayer ? "Outline, cutout and mounting layers. " : "";
  const unit = units === 0 ? "Unitless drawing read as mm. " : scale !== 1 ? "Converted to mm. " : "";
  return {
    frame,
    note:
      scope +
      unit +
      (main.curved && !regular ? "Curved sides approximated with straight segments. " : "") +
      "Check the size and holes before applying.",
  };
}
