import { type Part, type Point, point } from "./model";

type Segment = [Point, Point];
type Box = { left: number; right: number; top: number; bottom: number };
export function obstacle(p: Part): Box {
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
export function route(a: Point, b: Point, boxes: Box[], used: Segment[]) {
  let best: Segment[] = [],
    score = Infinity;
  function consider(c: Point, d: Point) {
    const candidate: Segment[] = [
      [a, c],
      [c, d],
      [d, b],
    ];
    const cost = candidate.reduce((s, p) => s + penalty(p, boxes, used), 0);
    if (cost < score) {
      best = candidate;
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
  for (let x = 20; x < 800; x += 20) viaX(x);
  // Blocks can extend the sheet beyond its initial height.
  const bottom = Math.max(360, ...boxes.map((box) => box.bottom + 40));
  for (let y = 20; y < bottom; y += 20) viaY(y);
  used.push(...best.filter(([u, v]) => u.x !== v.x || u.y !== v.y));
  return "M" + a.x + " " + a.y + best.map(([, p]) => "L" + p.x + " " + p.y).join("");
}
