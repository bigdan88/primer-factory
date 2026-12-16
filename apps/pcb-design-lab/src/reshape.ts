import { mm } from "../../circuit-lab/src/lands.ts";
import { extent } from "../../circuit-lab/src/footprints.ts";
import { body, check, geometry, pt, equal, type Board, type Geo, type XY, type Position } from "./board.ts";
import {
  readOutline,
  border,
  fitsBox,
  decimal,
  holeKeepout,
  type Panel,
  type Outline,
  type ShapeKind,
} from "./outline.ts";

export type Frame = Panel & { outline: Outline };
export const changeShape = (b: Panel, kind: ShapeKind): Frame => {
  const { width: w, height: h } = b,
    s = Math.min(w, h);
  const { holes, drill, windows, thickness } = b.outline ?? {};
  const o: Outline = { kind, holes, drill, windows, thickness };
  if (kind === "rounded" || kind === "chamfer") o.radius = decimal(s * 0.16);
  if (kind === "l" || kind === "u") {
    o.side = 0;
    o.notchW = decimal(w * (kind === "l" ? 0.32 : 0.28));
    o.notchH = decimal(h * (kind === "l" ? 0.38 : 0.24));
  }
  if (kind === "polygon") {
    const edge = border(b).outer;
    // Keep straight shapes. Give curves a small, editable set of corners.
    if (edge.round && edge.round.r > 0 && edge.round.r < s * 0.15) {
      o.points = edge.edges.map((e) => e.a);
    } else if (edge.round && edge.points.length >= 24) {
      const n = edge.points.length;
      const indexes = new Set(Array.from({ length: 12 }, (_, i) => Math.floor((i * n) / 12)));
      for (const test of [
        (p: XY) => p[0] === 0,
        (p: XY) => p[1] === 0,
        (p: XY) => p[0] === w,
        (p: XY) => p[1] === h,
      ]) {
        const index = edge.points.findIndex(test);
        if (index >= 0) indexes.add(index);
      }
      o.points = Array.from(indexes)
        .sort((a, b) => a - b)
        .map((i) => edge.points[i]);
    } else o.points = edge.points;
  }
  if (kind === "circle") {
    const d = Math.max(w, h);
    return { width: d, height: d, outline: o };
  }
  return { width: w, height: h, outline: o };
};
export function resizeFrame(f: Frame, width: number, height: number): Frame {
  const outline = { ...f.outline };
  if (outline.kind === "polygon")
    outline.points = outline.points!.map(([x, y]) => [mm((x * width) / f.width), mm((y * height) / f.height)]);
  if (outline.radius)
    outline.radius = Math.min(
      outline.radius,
      Math.min(width, height) / 2 - (outline.kind === "chamfer" ? 0.1 : 0),
    );
  if (outline.notchW && outline.notchH) {
    const u = outline.kind === "u",
      rotated = u && (outline.side ?? 0) % 2;
    outline.notchW = decimal(Math.min(outline.notchW, (rotated ? height : width) - (u ? 2 : 1)));
    outline.notchH = decimal(Math.min(outline.notchH, (rotated ? width : height) - 1));
  }
  return { width, height, outline };
}
export function normalizePolygon(f: Frame): Frame {
  const points = f.outline.points!;
  const xs = points.map(([x]) => x),
    ys = points.map(([, y]) => y);
  const left = Math.min(...xs),
    top = Math.min(...ys),
    w = Math.max(...xs) - left,
    h = Math.max(...ys) - top;
  if (w < 1 || h < 1) return f;
  const outline = {
    ...f.outline,
    points: points.map(([x, y]): XY => [mm(((x - left) * decimal(w)) / w), mm(((y - top) * decimal(h)) / h)]),
  };
  return { width: decimal(w), height: decimal(h), outline };
}
export type Box = { x: number; y: number; w: number; h: number };
export function halfSize(s: Geo["sites"][number]) {
  if (s.fit) return extent(s.fit.pattern, s.p.rot);
  const [a, b] = body(s.p);
  return s.p.rot % 2 ? { w: b, h: a } : { w: a, h: b };
}
export function insideBoard(panel: Panel, g: Pick<Geo, "edge" | "holes">, q: Box, padding = 0.1) {
  if (!fitsBox(g.edge, q.x, q.y, q.w, q.h, padding)) return false;
  const keep = holeKeepout(panel) - 0.45 + padding;
  return g.holes.every(
    ([x, y]) => Math.hypot(Math.max(0, Math.abs(q.x - x) - q.w), Math.max(0, Math.abs(q.y - y) - q.h)) >= keep,
  );
}
export const clearSite = (placed: Box[], q: Box, gap = 0.7) =>
  placed.every((p) => Math.abs(p.x - q.x) >= p.w + q.w + gap || Math.abs(p.y - q.y) >= p.h + q.h + gap);
// Look near the previous position first. Keep the search bounded for
// mechanical drawings with large, detailed outlines.
export function findPlace(panel: Panel, g: Pick<Geo, "edge" | "holes">, placed: Box[], q: Box): XY | undefined {
  if (clearSite(placed, q) && insideBoard(panel, g, q)) return [q.x, q.y];
  let score = Infinity,
    best: XY | undefined;
  const { w, h } = q;
  const tryAt = (x: number, y: number, padding: number) => {
    const d = (x - q.x) ** 2 + (y - q.y) ** 2;
    if (d >= score) return;
    const site = { x, y, w, h };
    if (!clearSite(placed, site) || !insideBoard(panel, g, site, padding)) return;
    score = d;
    best = [x, y];
  };
  for (const gap of [1.15, 0.1]) {
    const pitch = Math.max(1, Math.ceil(Math.max(panel.width, panel.height) / 100));
    for (let y = Math.ceil(h + gap); y <= panel.height - h - gap; y += pitch) {
      if ((y - q.y) ** 2 > score) continue;
      for (let x = Math.ceil(w + gap); x <= panel.width - w - gap; x += pitch) tryAt(x, y, gap);
    }
    if (best) {
      const [cx, cy]: XY = best;
      const step = pitch > 1 ? 0.5 : 0.25;
      for (let y = cy - pitch; y <= cy + pitch; y += step)
        for (let x = cx - pitch; x <= cx + pitch; x += step) tryAt(x, y, gap);
      return best;
    }
  }
}

// Translation preserves dimensions, pad pitch, trace widths and angles.
// Only routes whose endpoints moved independently or whose copper now
// conflicts with the new edge or a moved part are reopened.
export function reshape(before: Board, panel: Panel, center = true, fit = true) {
  const outline = readOutline(panel);
  const locked = before.positions.some((p) => p.locked);
  const dx = center && !locked ? decimal((panel.width - before.width) / 2) : 0,
    dy = center && !locked ? decimal((panel.height - before.height) / 2) : 0;
  const shift = ([x, y]: XY): XY => [mm(x + dx), mm(y + dy)];
  const positions: Position[] = before.positions.map((p) => ({
    ...p,
    x: decimal(p.x + dx),
    y: decimal(p.y + dy),
  }));
  let next: Board = { ...before, outline, width: panel.width, height: panel.height, positions, routes: [] };
  const trial = geometry(next),
    fixed: Box[] = [],
    move: number[] = [],
    repositioned: string[] = [];
  const boxes = trial.sites.map((s) => ({ x: s.x, y: s.y, ...halfSize(s) }));
  let blocked = "";
  for (const [i, q] of boxes.entries()) {
    const p = positions[i],
      id = next.design.parts[i].id;
    const within = insideBoard(next, trial, q, 0.05);
    if (!within && p.locked && !blocked) blocked = "Unlock " + id + " first or adjust the outline around it.";
    if (!within && !p.locked && fit) move.push(i);
    else {
      fixed.push(q);
      if (!blocked && (q.x < 0 || q.y < 0 || q.x > next.width || q.y > next.height))
        blocked = "Enable Fit parts or increase the size to keep " + id + " on the board.";
    }
  }
  move.sort((a, b) => boxes[b].w * boxes[b].h - boxes[a].w * boxes[a].h);
  for (const i of move) {
    const q = boxes[i],
      id = next.design.parts[i].id,
      site = findPlace(next, trial, fixed, q);
    if (!site) {
      blocked ||= "No space for " + id + ". Increase the board size or move nearby parts first.";
      continue;
    }
    const [x, y] = site;
    fixed.push({ ...q, x, y });
    positions[i] = { ...positions[i], x, y };
    repositioned.push(id);
  }
  const g = geometry(next);
  const all = before.routes.map((r) =>
    dx || dy ? { ...r, legs: r.legs.map((l) => ({ ...l, points: l.points.map(shift) })) } : r,
  );
  next.routes = all.filter((r) => {
    const first = pt(g.byKey.get(r.from)!),
      last = pt(g.byKey.get(r.to)!);
    return equal(r.legs[0].points[0], first) && equal(r.legs.at(-1)!.points.at(-1)!, last);
  });
  const bad = new Set<number>();
  for (const issue of check(next, g).issues) {
    if (issue.route === undefined) continue;
    if (issue.boundary || (issue.otherPart && repositioned.includes(issue.otherPart))) bad.add(issue.route);
  }
  if (bad.size) next.routes = next.routes.filter((_, i) => !bad.has(i));
  const reopened = all.filter((r) => !next.routes.includes(r));
  return { next, geometry: g, repositioned, reopened, blocked, dx, dy };
}
export type Reshape = ReturnType<typeof reshape>;
