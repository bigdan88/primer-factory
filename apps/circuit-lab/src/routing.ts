import { spec } from "./connectors.ts";
import { isTransistor, isAmp, type Part, type Point, point } from "./model.ts";

export type Segment = [Point, Point];
type Box = { left: number; right: number; top: number; bottom: number };
export function obstacle(p: Part): Box {
  if (p.k === "connector") {
    const hx = p.rot % 2 ? spec(p).columns * 10 + 4 : 35,
      hy = p.rot % 2 ? 35 : spec(p).columns * 10 + 4;
    return { left: p.x - hx, right: p.x + hx, top: p.y - hy, bottom: p.y + hy };
  }
  if (isAmp(p.k) || isTransistor(p.k)) return { left: p.x - 48, right: p.x + 48, top: p.y - 49, bottom: p.y + 49 };
  const rx = p.k === "bridge" ? 48 : p.rot % 2 ? 29 : 50;
  const ry = p.k === "bridge" ? 86 : p.rot % 2 ? 50 : 70;
  return { left: p.x - rx, right: p.x + rx, top: p.y - ry, bottom: p.y + ry };
}
function penalty([a, b]: Segment, boxes: Box[], used: Segment[]) {
  let cost = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  if (cost === 0) return 0;
  const left = Math.min(a.x, b.x),
    right = Math.max(a.x, b.x),
    top = Math.min(a.y, b.y),
    bottom = Math.max(a.y, b.y);
  for (const r of boxes) {
    if (left < r.right && right > r.left && top < r.bottom && bottom > r.top) cost += 3000;
  }
  for (const [c, d] of used) {
    if (
      (a.x === b.x && c.x === a.x && d.x === a.x && Math.min(c.y, d.y) < bottom && Math.max(c.y, d.y) > top) ||
      (a.y === b.y && c.y === a.y && d.y === a.y && Math.min(c.x, d.x) < right && Math.max(c.x, d.x) > left)
    )
      cost += 500;
  }
  return cost;
}

// Evaluate orthogonal channels on the snap grid. The paths are presentation
// only. A crossing never merges two nets in the solver.
export function routePoints(
  a: Point,
  b: Point,
  boxes: Box[],
  used: Segment[],
  allowed?: (segment: Segment) => boolean,
) {
  let best: Segment[] = [],
    score = Infinity;
  function consider(c: Point, d: Point) {
    const candidate: Segment[] = [
      [a, c],
      [c, d],
      [d, b],
    ];
    const legs = candidate.filter(([u, v]) => u.x !== v.x || u.y !== v.y);
    const cost = legs.reduce((s, p) => s + penalty(p, boxes, used), 0);
    if (cost < score && (!allowed || legs.every(allowed))) {
      best = legs;
      score = cost;
    }
  }
  function viaX(x: number) {
    consider(point(x, a.y), point(x, b.y));
  }
  function viaY(y: number) {
    consider(point(a.x, y), point(b.x, y));
  }
  viaX((a.x + b.x) / 2);
  viaY((a.y + b.y) / 2);
  // Only obstacles and existing segments change the cost. Try both sides
  // without scanning all grid lines between potentially distant endpoints.
  const xs = new Set([a.x, b.x]),
    ys = new Set([a.y, b.y]);
  for (const box of boxes) {
    xs.add(Math.floor((box.left - 1) / 20) * 20).add(Math.ceil((box.right + 1) / 20) * 20);
    ys.add(Math.floor((box.top - 1) / 20) * 20).add(Math.ceil((box.bottom + 1) / 20) * 20);
  }
  for (const [p, q] of used) {
    if (p.x === q.x) xs.add(p.x - 20).add(p.x + 20);
    if (p.y === q.y) ys.add(p.y - 20).add(p.y + 20);
  }
  xs.forEach(viaX);
  ys.forEach(viaY);
  return best;
}
export function route(a: Point, b: Point, boxes: Box[], used: Segment[]) {
  const best = routePoints(a, b, boxes, used);
  used.push(...best);
  return "M" + a.x + " " + a.y + best.map(([, p]) => "L" + p.x + " " + p.y).join("");
}
