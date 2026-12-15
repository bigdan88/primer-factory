import {
  bend,
  check,
  distance,
  gap,
  geometry,
  length,
  lessonBase,
  move,
  pointGap,
  pt,
  resistance,
  shapes,
  type Board,
  type Geo,
  type Layer,
  type Link,
  type Route,
  type XY,
} from "./board.ts";

function compress(points: XY[]) {
  const out: XY[] = [];
  for (const p of points) {
    const a = out.at(-2),
      b = out.at(-1);
    if (a && b && (b[0] - a[0]) * (p[1] - b[1]) === (b[1] - a[1]) * (p[0] - b[0])) out.pop();
    out.push(p);
  }
  return out;
}
export function routeOne(
  b: Board,
  g: Geo,
  link: Link,
  width: number,
  first: Layer = link.net === 0 ? 1 : 0,
): Route | undefined {
  const { from, to, net } = link,
    start = pt(from),
    end = pt(to);
  const others = shapes(b, g).filter((s) => s.net !== net);
  for (const layer of [first, 1 - first] as Layer[]) {
    const rivals = others.filter((s) => s.layer === -1 || s.layer === layer);
    const radius = width / 2;
    function clear(a: XY, c: XY) {
      return (
        g.holes.every((h) => pointGap(h, a, c) >= 2.5 + radius) &&
        rivals.every((s) => gap(s.a, s.b, a, c) >= radius + s.r + b.gap - 1e-6)
      );
    }
    const fits = (p: XY) => Math.min(p[0], p[1], b.width - p[0], b.height - p[1]) >= radius + 0.5;
    if (!fits(start) || !fits(end)) continue;
    function build(points: XY[]): Route {
      return { from: from.key, to: to.key, width, legs: [{ layer, points }] };
    }
    for (const flip of [true, false]) {
      const path = [start, ...bend(start, end, flip)];
      if (path.length > 1 && path.slice(1).every((v, i) => clear(path[i], v))) return build(path);
    }
    // Search on the 1 mm grid with a cost for bends. Every diagonal edge
    // is checked against copper rather than just checking its endpoints.
    const stride = b.width + 1,
      count = stride * (b.height + 1);
    const cost = new Float64Array(count).fill(Infinity),
      via = new Int32Array(count).fill(-1);
    const key = ([x, y]: XY) => x + stride * y,
      xy = (k: number): XY => [k % stride, Math.floor(k / stride)];
    const initial = key(start),
      goal = key(end);
    if (initial === goal || !clear(start, start) || !clear(end, end)) continue;
    const open = new Map<number, number>([[initial, 0]]);
    cost[initial] = 0;
    const directions = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];
    while (open.size) {
      let best = Infinity,
        k = 0;
      for (const [j, c] of open)
        if (c < best) {
          best = c;
          k = j;
        }
      if (k === goal) {
        const path: XY[] = [];
        for (; k >= 0; k = via[k]) path.push(xy(k));
        return build(compress(path.reverse()));
      }
      open.delete(k);
      const a = xy(k);
      for (const [x, y] of directions) {
        const p: XY = [a[0] + x, a[1] + y],
          next = key(p);
        if (!fits(p)) continue;
        const value = cost[k] + (x * y ? Math.SQRT2 : 1) + (k !== initial && k - via[k] !== next - k ? 1.3 : 0);
        if (value >= cost[next] || !clear(a, p)) continue;
        cost[next] = value;
        via[next] = k;
        open.set(next, value + distance(p, end));
      }
    }
  }
}
export function complete(board: Board, width = 0.8, only?: number) {
  const g = geometry(board);
  let b = board;
  for (const link of check(b, g).missing) {
    if (only !== undefined && link.net !== only) continue;
    const r = routeOne(b, g, link, width);
    if (r) b = { ...b, routes: [...b.routes, r] };
  }
  return b;
}

export const tasks = [
  "Finish the board",
  "Shrink the loop",
  "Repair a short",
  "Reduce voltage drop",
  "Use a via",
  "Free layout",
];
export function example(task: string): Board {
  let b: Board = { ...lessonBase(), task };
  function line(from: string, to: string, layer: Layer, width: number, points: XY[] = []) {
    const g = geometry(b),
      start = pt(g.byKey.get(from)!),
      end = pt(g.byKey.get(to)!);
    b.routes.push({
      from,
      to,
      width,
      legs: [{ layer, points: [start, ...(points.length ? [...points, end] : bend(start, end, true))] }],
    });
  }
  line("V1.0", "C2.0", 0, 1.25);
  line("C2.0", "S1.0", 0, 1.25);
  line("S1.1", "D1.1", 0, 1);
  line("S1.1", "L1.0", 0, 1.2);
  line("L1.1", "C1.0", 0, task === tasks[3] ? 0.25 : 1.25, [[58, 22]]);
  line("V1.1", "C2.1", 1, 1.35);
  line("C2.1", "D1.0", 1, 1.35);
  line("D1.0", "C1.1", 1, 1.35);
  line("C1.1", "R1.1", 1, 1.35);
  if (task === tasks[2])
    line("C1.0", "R1.0", 1, 1, [
      [59, 31],
      [59, 39],
      [62, 39],
      [65, 36],
      [65, 24],
    ]);
  else if (task !== tasks[0] && task !== tasks[4]) line("C1.0", "R1.0", 0, 1);
  if (task === tasks[1]) b = move(b, "C2", { x: 20, y: 37, rot: 1 });
  if (task === tasks[5]) b.routes = [];
  return b;
}
export const loopKeys = ["C2.0", "S1.0", "S1.1", "D1.1", "D1.0", "C2.1"];
export function loop(g: Geo) {
  if (!loopKeys.every((k) => g.byKey.has(k))) return;
  const points = loopKeys.map((k) => pt(g.byKey.get(k)!));
  const area =
    Math.abs(
      points.reduce((a, [x, y], i) => {
        const [u, v] = points[(i + 1) % points.length];
        return a + x * v - u * y;
      }, 0),
    ) / 2;
  return { points, area };
}
export const outputRoute = (b: Board) =>
  b.routes.findIndex((r) => [r.from, r.to].includes("L1.1") && [r.from, r.to].includes("C1.0"));
export function drop(b: Board, current = 2) {
  const r = b.routes[outputRoute(b)];
  return r ? current * 1000 * resistance(length(r), r.width, b.foil) : Infinity;
}

// Pad-centre area stays a geometry exercise even when the student reroutes
// copper. Both alternatives use the student's stack, clearances and traces.
export const originalLoop = loop(geometry(example(tasks[1])))!;
export function placeInput(b: Board, compact: boolean) {
  return complete(move(b, "C2", compact ? { x: 28, y: 23, rot: 1 } : { x: 20, y: 37, rot: 1 }));
}
