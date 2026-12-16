import { mm } from "../../circuit-lab/src/lands.ts";

export type XY = [number, number];
export type ShapeKind = "rectangle" | "rounded" | "circle" | "capsule" | "chamfer" | "l" | "u" | "polygon";
export const shapeNames: Record<ShapeKind, string> = {
  rectangle: "Rectangle",
  rounded: "Rounded",
  circle: "Circle",
  capsule: "Capsule",
  chamfer: "Chamfer",
  l: "L shape",
  u: "U shape",
  polygon: "Custom",
};
export type WindowCut = { x: number; y: number; w: number; h: number; r: number };
export type Outline = {
  kind: ShapeKind;
  thickness?: number;
  radius?: number;
  notchW?: number;
  notchH?: number;
  side?: number;
  points?: XY[];
  windows?: WindowCut[];
  // Undefined follows the shape, an empty list disables mounting holes.
  holes?: XY[];
  drill?: number;
};
export type Panel = { width: number; height: number; outline?: Outline };
export type Edge = { a: XY; b: XY; center?: XY; mid?: XY };
export type Contour = { edges: Edge[]; points: XY[]; round?: WindowCut; area: number; perimeter: number };
export type Border = { outer: Contour; inner: Contour[]; area: number; perimeter: number; path: string };
export const maxSize = 500,
  minSize = 10;
export const initialOutline = (): Outline => ({ kind: "rounded", radius: 2.25 });
export const drillSize = (b: Panel) => b.outline?.drill ?? 2.8;
export const boardThickness = (b: Panel) => b.outline?.thickness ?? 1.6;
export const holeKeepout = (b: Panel) => drillSize(b) / 2 + 1.1;
export const decimal = (n: number) => Math.round(n * 100) / 100;
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const eps = 1e-7;
const same = (p: XY, q: XY) => Math.abs(p[0] - q[0]) < eps && Math.abs(p[1] - q[1]) < eps;
const dist = (p: XY, q: XY) => Math.hypot(p[0] - q[0], p[1] - q[1]);
export function rectGap(c: XY, half: XY, a: XY, b: XY) {
  const [x, y] = c,
    [w, h] = half;
  const u: XY = [x - w, y - h],
    v: XY = [x + w, y + h];
  if (
    (a[0] >= u[0] && a[0] <= v[0] && a[1] >= u[1] && a[1] <= v[1]) ||
    (b[0] >= u[0] && b[0] <= v[0] && b[1] >= u[1] && b[1] <= v[1])
  )
    return 0;
  const q: XY = [u[0], v[1]],
    r: XY = [v[0], u[1]];
  return Math.min(gap(u, q, a, b), gap(q, v, a, b), gap(v, r, a, b), gap(r, u, a, b));
}
export function pointGap([x, y]: XY, [a, b]: XY, [u, v]: XY) {
  const dx = u - a,
    dy = v - b;
  const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a - t * dx, y - b - t * dy);
}
export function sign(a: XY, b: XY, c: XY) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}
export function gap(a: XY, b: XY, c: XY, d: XY) {
  if (sign(a, b, c) * sign(a, b, d) < 0 && sign(c, d, a) * sign(c, d, b) < 0) return 0;
  return Math.min(pointGap(a, c, d), pointGap(b, c, d), pointGap(c, a, b), pointGap(d, a, b));
}

function polygon(points: XY[]): Contour {
  const edges = points.map((a, i) => ({ a, b: points[(i + 1) % points.length] }));
  return {
    edges,
    points,
    area: Math.abs(edges.reduce((n, { a, b }) => n + a[0] * b[1] - a[1] * b[0], 0)) / 2,
    perimeter: edges.reduce((n, { a, b }) => n + dist(a, b), 0),
  };
}
// Preserve circular segments for CAD and use a bounded chord error only
// for tessellating the 3D edge walls. Coordinates are in mm, with Y down.
function rounded(round: WindowCut): Contour {
  const { x, y, w, h, r } = round;
  const l = mm(x - w / 2),
    t = mm(y - h / 2),
    u = mm(x + w / 2),
    v = mm(y + h / 2);
  const edges: Edge[] = [],
    points: XY[] = [];
  let p: XY = [mm(l + r), t];
  function line(q: XY) {
    if (!same(p, q)) {
      edges.push({ a: p, b: q });
      points.push(p);
    }
    p = q;
  }
  function corner(cx: number, cy: number, i: number) {
    if (r === 0) return;
    const at = (n: number): XY => [
      mm(cx + r * Math.cos(((i - 1 + n) * Math.PI) / 2)),
      mm(cy + r * Math.sin(((i - 1 + n) * Math.PI) / 2)),
    ];
    const to = at(1);
    edges.push({ a: p, b: to, center: [mm(cx), mm(cy)], mid: at(0.5) });
    const count = Math.max(6, Math.ceil(Math.PI / 4 / Math.acos(1 - Math.min(0.5, 0.01 / r))));
    for (let j = 0; j < count; j++) points.push(at(j / count));
    p = to;
  }
  line([mm(u - r), t]);
  corner(u - r, t + r, 0);
  line([u, mm(v - r)]);
  corner(u - r, v - r, 1);
  line([mm(l + r), v]);
  corner(l + r, v - r, 2);
  line([l, mm(t + r)]);
  corner(l + r, t + r, 3);
  return {
    round,
    edges,
    points,
    area: w * h - (4 - Math.PI) * r * r,
    perimeter: 2 * (w + h) + (2 * Math.PI - 8) * r,
  };
}
function outerContour({ width: w, height: h, outline: o = initialOutline() }: Panel): Contour {
  const r = o.radius ?? 0;
  if (o.kind === "polygon") return polygon(o.points!);
  if (o.kind === "chamfer")
    return polygon([
      [r, 0],
      [mm(w - r), 0],
      [w, r],
      [w, mm(h - r)],
      [mm(w - r), h],
      [r, h],
      [0, mm(h - r)],
      [0, r],
    ]);
  if (o.kind === "l" || o.kind === "u") {
    const a = o.notchW!,
      z = o.notchH!,
      s = o.side ?? 0;
    if (o.kind === "l") {
      const pts: XY[] = [
        [0, 0],
        [w - a, 0],
        [w - a, z],
        [w, z],
        [w, h],
        [0, h],
      ];
      return polygon(pts.map(([x, y]) => [mm(s > 1 ? w - x : x), mm(s === 1 || s === 2 ? h - y : y)]));
    }
    const [u, v] = s % 2 ? [h, w] : [w, h];
    const pts: XY[] = [
      [0, 0],
      [(u - a) / 2, 0],
      [(u - a) / 2, z],
      [(u + a) / 2, z],
      [(u + a) / 2, 0],
      [u, 0],
      [u, v],
      [0, v],
    ];
    return polygon(pts.map(([x, y]) => [mm([x, w - y, w - x, y][s]), mm([y, x, h - y, h - x][s])]));
  }
  return rounded({
    x: w / 2,
    y: h / 2,
    w,
    h,
    r: o.kind === "circle" || o.kind === "capsule" ? Math.min(w, h) / 2 : o.kind === "rounded" ? r : 0,
  });
}
export function svgPath(c: Contour) {
  const edges = c.edges;
  return (
    "M" +
    edges[0].a.join(" ") +
    edges
      .map(({ a, b, center }) => {
        if (!center) return "L" + b.join(" ");
        const r = mm(dist(a, center));
        return "A" + r + " " + r + " 0 0 1 " + b.join(" ");
      })
      .join("") +
    "Z"
  );
}
export function border(b: Panel): Border {
  const outer = outerContour(b),
    inner = (b.outline?.windows ?? []).map(rounded);
  return {
    outer,
    inner,
    area: outer.area - inner.reduce((s, q) => s + q.area, 0),
    perimeter: outer.perimeter + inner.reduce((s, q) => s + q.perimeter, 0),
    path: [outer, ...inner].map(svgPath).join(""),
  };
}
const roundDistance = ([a, b]: XY, { x, y, w, h, r }: WindowCut) => {
  const u = Math.abs(a - x) - w / 2 + r,
    v = Math.abs(b - y) - h / 2 + r;
  return Math.min(0, Math.max(u, v)) + Math.hypot(Math.max(0, u), Math.max(0, v)) - r;
};
export function inside(outer: Contour, p: XY) {
  if (outer.round) return roundDistance(p, outer.round) <= eps;
  let on = false;
  const [x, y] = p;
  for (const { a, b } of outer.edges)
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) on = !on;
  return on;
}
function rectCoreGap(q: WindowCut, a: XY, b: XY) {
  const { x, y, w, h, r } = q,
    u = w / 2 - r,
    v = h / 2 - r;
  if (u < eps || v < eps) return gap([x - u, y - v], [x + u, y + v], a, b) - r;
  return rectGap([x, y], [u, v], a, b) - r;
}
// The complete swept segment must fit. Endpoint tests alone allow copper
// to jump across a concave notch or a slot.
export function fitsSegment({ outer, inner }: Pick<Border, "outer" | "inner">, a: XY, b: XY, margin: number) {
  if (outer.round) {
    if (roundDistance(a, outer.round) > eps - margin || roundDistance(b, outer.round) > eps - margin)
      return false;
  } else {
    if (!inside(outer, a) || !inside(outer, b)) return false;
    const left = Math.min(a[0], b[0]) - margin,
      right = Math.max(a[0], b[0]) + margin,
      top = Math.min(a[1], b[1]) - margin,
      bottom = Math.max(a[1], b[1]) + margin;
    for (const { a: u, b: v } of outer.edges) {
      if (
        Math.min(u[0], v[0]) > right ||
        Math.max(u[0], v[0]) < left ||
        Math.min(u[1], v[1]) > bottom ||
        Math.max(u[1], v[1]) < top
      )
        continue;
      if (gap(u, v, a, b) < Math.max(eps, margin - eps)) return false;
    }
  }
  for (const q of inner) if (rectCoreGap(q.round!, a, b) < Math.max(eps, margin - eps)) return false;
  return true;
}
function boxSeparation(a: WindowCut, b: WindowCut) {
  const dx = Math.abs(a.x - b.x) - (a.w + b.w) / 2 + a.r + b.r,
    dy = Math.abs(a.y - b.y) - (a.h + b.h) / 2 + a.r + b.r;
  return Math.hypot(Math.max(0, dx), Math.max(0, dy)) + Math.min(0, Math.max(dx, dy)) - a.r - b.r;
}
export function fitsBox(
  { outer, inner }: Pick<Border, "outer" | "inner">,
  x: number,
  y: number,
  w: number,
  h: number,
  margin = 0,
) {
  if (outer.round) {
    const rx = x + (x < outer.round.x ? -w : w),
      ry = y + (y < outer.round.y ? -h : h);
    if (roundDistance([rx, ry], outer.round) > eps - margin) return false;
  } else {
    if (!inside(outer, [x, y])) return false;
    const left = x - w - margin,
      right = x + w + margin,
      top = y - h - margin,
      bottom = y + h + margin;
    for (const { a, b } of outer.edges) {
      if (
        Math.min(a[0], b[0]) > right ||
        Math.max(a[0], b[0]) < left ||
        Math.min(a[1], b[1]) > bottom ||
        Math.max(a[1], b[1]) < top
      )
        continue;
      if (rectGap([x, y], [w, h], a, b) < Math.max(eps, margin - eps)) return false;
    }
  }
  for (const q of inner)
    if (boxSeparation({ x, y, w: w * 2, h: h * 2, r: 0 }, q.round!) < margin - eps) return false;
  return true;
}
// Four repeatable supports, adjusted for curved corners and notches. They
// follow the panel, never the component placement. Explicit holes are fixed.
export function mounts(b: Panel, edge = border(b)) {
  if (b.outline?.holes) return b.outline.holes;
  const { width: w, height: h } = b,
    m = Math.max(4, drillSize(b) / 2 + 2),
    r = drillSize(b) / 2;
  const result: XY[] = [];
  const ok = (a: XY) => fitsSegment(edge, a, a, r + 1) && result.every((q) => dist(a, q) >= 2 * r + 2);
  const anchors: XY[] = [
    [m, m],
    [w - m, m],
    [w - m, h - m],
    [m, h - m],
  ];
  for (const raw of anchors) {
    const desired: XY = [decimal(raw[0]), decimal(raw[1])];
    if (ok(desired)) {
      result.push(desired);
      continue;
    }
    let best: XY | undefined,
      cost = Infinity;
    const consider = (x: number, y: number) => {
      const a: XY = [decimal(x), decimal(y)],
        d = dist(a, desired);
      if (d < cost - eps && ok(a)) {
        best = a;
        cost = d;
      }
    };
    // A radial projection preserves symmetry on discs and rounded corners.
    const q = edge.outer.round;
    if (q && q.r > m) {
      const dx = desired[0] > w / 2 ? 1 : -1,
        dy = desired[1] > h / 2 ? 1 : -1;
      const inset = q.r - (q.r - m) * Math.SQRT1_2;
      consider(dx < 0 ? inset : w - inset, dy < 0 ? inset : h - inset);
    }
    if (!best) {
      for (const [x, y] of edge.outer.points)
        for (const dx of [-m, 0, m]) for (const dy of [-m, 0, m]) consider(x + dx, y + dy);
      if (!best) {
        for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) consider((w * i) / 20, (h * j) / 20);
      }
    }
    if (best) result.push(best);
  }
  return result;
}
export function invalidPanel({ width: w, height: h, outline: o }: Panel): string | undefined {
  const between = (v: number | undefined, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) && v >= min - eps && v <= max + eps;
  if (!between(w, minSize, maxSize) || !between(h, minSize, maxSize) || w !== decimal(w) || h !== decimal(h))
    return "Use dimensions from " + minSize + " to " + maxSize + " mm with up to two decimal places.";
  if (o === undefined) return;
  if (!o || typeof o.kind !== "string" || !Object.hasOwn(shapeNames, o.kind)) return "Choose a board shape.";
  if (o.thickness !== undefined && (!between(o.thickness, 0.4, 4) || o.thickness !== decimal(o.thickness)))
    return "Use a board thickness of 0.4 to 4 mm with up to two decimal places.";
  const s = Math.min(w, h);
  if (o.kind === "circle" && w !== h) return "A circular board needs a single diameter.";
  if (o.kind === "rounded" && !between(o.radius, 0.1, s / 2))
    return "Use a radius from 0.1 to " + s / 2 + " mm.";
  if (o.kind === "chamfer" && !between(o.radius, 0.1, s / 2 - 0.1))
    return "Reduce the chamfer to leave room on each edge.";
  if (o.kind === "l" || o.kind === "u") {
    const u = o.kind === "u",
      rot = u && (o.side ?? 0) % 2;
    if (!Number.isInteger(o.side ?? 0) || !between(o.side ?? 0, 0, 3)) return "Choose a notch position.";
    if (!between(o.notchW, 0.25, (rot ? h : w) - (u ? 2 : 1)) || !between(o.notchH, 0.25, (rot ? w : h) - 1))
      return "Keep at least 1 mm on either side of the notch.";
  }
  const validPoint = (a: XY) =>
    Array.isArray(a) && a.length === 2 && between(a[0], 0, w) && between(a[1], 0, h);
  if (o.kind === "polygon") {
    const pts = o.points;
    if (!Array.isArray(pts) || pts.length < 3 || pts.length > 256 || !pts.every(validPoint))
      return "Place 3 to 256 vertices inside the drawing area.";
    const xs = pts.map(([x]) => x),
      ys = pts.map(([, y]) => y);
    if (
      Math.min(...xs) > eps ||
      Math.min(...ys) > eps ||
      Math.max(...xs) < w - eps ||
      Math.max(...ys) < h - eps
    )
      return "Match the dimensions to the outside points.";
    const { edges, area } = polygon(pts);
    for (let i = 0; i < edges.length; i++) {
      const { a, b } = edges[i],
        prev = edges[(i + edges.length - 1) % edges.length].a;
      if (dist(a, b) < 0.025 - eps) return "Separate adjacent corners by at least 0.025 mm.";
      if (
        Math.abs(sign(prev, a, b)) < eps &&
        (prev[0] - a[0]) * (b[0] - a[0]) + (prev[1] - a[1]) * (b[1] - a[1]) > 0
      )
        return "A side doubles back. Move or remove the middle vertex.";
      for (let j = i + 2; j < edges.length; j++) {
        if (!i && j === edges.length - 1) continue;
        if (gap(a, b, edges[j].a, edges[j].b) < eps)
          return "The outline crosses itself. Move the highlighted point or undo the last edit.";
      }
    }
    if (area < 1) return "The outline needs more area.";
  }
  if (o.windows !== undefined) {
    if (!Array.isArray(o.windows) || o.windows.length > 16) return "Use up to 16 internal cutouts.";
    const outer = outerContour({ width: w, height: h, outline: o });
    for (const [i, cut] of o.windows.entries()) {
      if (
        !cut ||
        !between(cut.x, 0, w) ||
        !between(cut.y, 0, h) ||
        !between(cut.w, 0.25, w) ||
        !between(cut.h, 0.25, h) ||
        !between(cut.r, 0, Math.min(cut.w, cut.h) / 2)
      )
        return "Check the size and radius of cutout " + (i + 1) + ".";
      const { x, y, w: u, h: v, r } = cut;
      const core: XY = [Math.max(0, u / 2 - r), Math.max(0, v / 2 - r)];
      const ok =
        core[0] * core[1] > eps
          ? fitsBox({ outer, inner: [] }, x, y, ...core, r + 0.25)
          : fitsSegment({ outer, inner: [] }, [x - core[0], y - core[1]], [x + core[0], y + core[1]], r + 0.25);
      if (!ok) return "Move cutout " + (i + 1) + " at least 0.25 mm inside the outline.";
      if (o.windows.slice(0, i).some((b) => boxSeparation(cut, b) < 0.25 - eps))
        return "Leave at least 0.25 mm between cutouts.";
    }
  }
  const drill = o.drill === undefined ? 2.8 : o.drill;
  if (!between(drill, 0.5, 15)) return "Set a mounting drill from 0.5 to 15 mm.";
  if (o.holes !== undefined) {
    if (!Array.isArray(o.holes) || o.holes.length > 32 || !o.holes.every(validPoint))
      return "Place up to 32 mounting holes within the outline.";
    const shape = border({ width: w, height: h, outline: o });
    for (const [i, p] of o.holes.entries()) {
      if (!fitsSegment(shape, p, p, drill / 2 + 0.5))
        return "Move hole " + (i + 1) + " away from the edge or cutout.";
      if (o.holes.slice(0, i).some((q) => dist(p, q) < drill + 1 - eps))
        return "Keep mounting holes at least 1 mm apart.";
    }
  }
}
function pick(points: XY[]): XY[] {
  return points.map(([x, y]) => [x, y]);
}
export function readOutline(b: Panel): Outline | undefined {
  const invalid = invalidPanel(b);
  if (invalid) throw Error(invalid);
  const o = b.outline;
  if (!o) return;
  return {
    kind: o.kind,
    ...(o.thickness !== undefined ? { thickness: o.thickness } : {}),
    ...(["rounded", "chamfer"].includes(o.kind) ? { radius: o.radius } : {}),
    ...(["l", "u"].includes(o.kind) ? { side: o.side ?? 0, notchW: o.notchW, notchH: o.notchH } : {}),
    ...(o.kind === "polygon" ? { points: pick(o.points!) } : {}),
    ...(o.windows?.length ? { windows: o.windows.map(({ x, y, w, h, r }) => ({ x, y, w, h, r })) } : {}),
    ...(o.holes ? { holes: pick(o.holes) } : {}),
    ...(o.drill !== undefined ? { drill: o.drill } : {}),
  };
}
