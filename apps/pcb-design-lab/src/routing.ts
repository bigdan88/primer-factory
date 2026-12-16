import { stack } from "./stack.ts";
import {
  bend,
  check,
  distance,
  copperGap,
  type CopperShape,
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
import { fitsSegment, holeKeepout } from "./outline.ts";

function compress(points: XY[]) {
  const out: XY[] = [];
  for (const p of points) {
    const a = out.at(-2),
      b = out.at(-1);
    if (b && b[0] === p[0] && b[1] === p[1]) continue;
    if (
      a &&
      b &&
      Math.abs((b[0] - a[0]) * (p[1] - b[1]) - (b[1] - a[1]) * (p[0] - b[0])) < 1e-7 &&
      (b[0] - a[0]) * (p[0] - b[0]) + (b[1] - a[1]) * (p[1] - b[1]) > 0
    )
      out.pop();
    out.push(p);
  }
  return out;
}
// Route to exact package pins, even when neither terminal is on the routing
// grid. A short, checked 45° escape joins each pad to the search grid.
type Step = { at: XY; layer: Layer; cost: number; estimate: number; prev?: Step; head?: XY[] };
function heap(queue: Step[], add?: Step) {
  if (add) {
    let i = queue.length;
    while (i > 0 && queue[(i - 1) >> 1].estimate > add.estimate) {
      queue[i] = queue[(i - 1) >> 1];
      i = (i - 1) >> 1;
    }
    queue[i] = add;
    return;
  }
  const item = queue[0],
    tail = queue.pop()!;
  if (queue.length) {
    let i = 0;
    while (i * 2 + 1 < queue.length) {
      let j = i * 2 + 1;
      if (j + 1 < queue.length && queue[j + 1].estimate < queue[j].estimate) j++;
      if (tail.estimate <= queue[j].estimate) break;
      queue[i] = queue[j];
      i = j;
    }
    queue[i] = tail;
  }
  return item;
}
export function routeOne(
  b: Board,
  g: Geo,
  link: Link,
  requested: number,
  first: Layer = link.net === 0 ? 1 : 0,
  fixedWidth = false,
): Route | undefined {
  const { from, to, net } = link,
    start = pt(from),
    end = pt(to);
  if (!distance(start, end)) return;
  const surface = from.drill === 0 || to.drill === 0;
  const width = surface && !fixedWidth ? Math.min(requested, 0.35) : requested,
    radius = width / 2;
  const all = shapes(b, g);
  const obstacles = all
    .filter((s) => s.net !== net)
    .map((s) => {
      const x = (s.rect?.[0] ?? s.r) + b.gap,
        y = (s.rect?.[1] ?? s.r) + b.gap;
      return {
        s,
        x0: Math.min(s.a[0], s.b[0]) - x,
        y0: Math.min(s.a[1], s.b[1]) - y,
        x1: Math.max(s.a[0], s.b[0]) + x,
        y1: Math.max(s.a[1], s.b[1]) + y,
      };
    });
  const keepout = holeKeepout(b);
  if (!fitsSegment(g.edge, start, start, radius + 0.5) || !fitsSegment(g.edge, end, end, radius + 0.5)) return;
  function clear(a: XY, c: XY, layer: number, r = radius) {
    if (!fitsSegment(g.edge, a, c, r + 0.5)) return false;
    for (const h of g.holes) if (pointGap(h, a, c) < keepout + r) return false;
    const shape: CopperShape = { a, b: c, layer, net, r };
    const left = Math.min(a[0], c[0]) - r,
      right = Math.max(a[0], c[0]) + r,
      top = Math.min(a[1], c[1]) - r,
      bottom = Math.max(a[1], c[1]) + r;
    for (const o of obstacles) {
      if (
        left > o.x1 ||
        right < o.x0 ||
        top > o.y1 ||
        bottom < o.y0 ||
        (layer !== -1 && o.s.layer !== -1 && o.s.layer !== layer)
      )
        continue;
      if (copperGap(o.s, shape) < b.gap - 1e-6) return false;
    }
    return true;
  }
  function walk(a: XY, c: XY, l: Layer) {
    for (const flip of [true, false]) {
      const points = [a, ...bend(a, c, flip)];
      if (points.slice(1).every((p, i) => clear(points[i], p, l))) return points;
    }
  }
  const available = stack(b);
  if (!available.includes(first)) first = first === 3 ? 1 : 0;
  const order = [first, ...available.filter((l) => l !== first)];
  const build = (legs: Route["legs"]): Route => ({ from: from.key, to: to.key, width, legs });
  for (const layer of order) {
    if (surface && layer !== 0) continue;
    const path = walk(start, end, layer);
    if (path) return build([{ layer, points: path }]);
  }
  const dirs = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
    [1, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
  ];
  // Favor a single side. Permit plated vias where SMDs or existing copper
  // require them. Search is bounded so a boxed-in pad stays responsive.
  function search(step: number, budget: number, allowVias: boolean) {
    const stride = Math.ceil(b.width / step) + 1,
      area = stride * (Math.ceil(b.height / step) + 1);
    const key = ([x, y]: XY, l: Layer) => x / step + (y / step) * stride + area * l;
    const best = new Map<number, number>(),
      queue: Step[] = [];
    const add = (at: XY, layer: Layer, cost: number, prev?: Step, head?: XY[]) => {
      const k = key(at, layer);
      if (cost >= (best.get(k) ?? Infinity) - 1e-7) return;
      best.set(k, cost);
      const dx = Math.abs(end[0] - at[0]),
        dy = Math.abs(end[1] - at[1]);
      heap(queue, {
        at,
        layer,
        cost,
        prev,
        head,
        estimate: cost + Math.max(dx, dy) + 0.4142 * Math.min(dx, dy) + (to.drill === 0 && layer !== 0 ? 8 : 0),
      });
    };
    for (const layer of order) {
      if ((from.drill === 0 && layer !== 0) || !clear(start, start, layer)) continue;
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const next: XY = [(Math.round(start[0] / step) + i) * step, (Math.round(start[1] / step) + j) * step];
          const head = walk(start, next, layer);
          if (head)
            add(
              next,
              layer,
              distance(start, next) + (head.length > 2 ? 0.6 : 0) + (layer === first ? 0 : 0.1),
              undefined,
              head,
            );
        }
    }
    while (queue.length && budget-- > 0) {
      const tip = heap(queue)!;
      const { at, layer, cost, prev } = tip;
      if (cost > best.get(key(at, layer))!) continue;
      if ((layer === 0 || to.drill !== 0) && distance(at, end) <= 3) {
        const tail = walk(at, end, layer);
        if (tail) {
          const stack: Step[] = [];
          for (let t: Step | undefined = tip; t; t = t.prev) stack.push(t);
          const firstStep = stack.pop()!;
          const legs: Route["legs"] = [{ layer: firstStep.layer, points: firstStep.head! }];
          for (const q of stack.reverse()) {
            if (q.layer !== legs.at(-1)!.layer) legs.push({ layer: q.layer, points: [q.at] });
            else legs.at(-1)!.points.push(q.at);
          }
          legs.at(-1)!.points.push(...tail.slice(1));
          return build(legs.map((l) => ({ ...l, points: compress(l.points) })));
        }
      }
      for (const [dx, dy] of dirs) {
        const next: XY = [at[0] + dx * step, at[1] + dy * step];
        const turn =
          prev &&
          prev.layer === layer &&
          (at[0] - prev.at[0] !== dx * step || at[1] - prev.at[1] !== dy * step);
        const value = cost + (dx && dy ? Math.SQRT2 : 1) * step + (turn ? 1.05 : 0);
        if (value >= (best.get(key(next, layer)) ?? Infinity) - 1e-7 || !clear(at, next, layer)) continue;
        add(next, layer, value, tip);
      }
      const targets = order.filter(
        (other) => other !== layer && cost + 8 < (best.get(key(at, other)) ?? Infinity),
      );
      if (
        allowVias &&
        targets.length &&
        clear(at, at, -1, 0.68) &&
        all.every(
          (s) => (!s.key && s.layer !== -1) || copperGap(s, { a: at, b: at, layer: -1, net, r: 0.68 }) > 0.15,
        )
      )
        for (const other of targets) add(at, other, cost + 8, tip);
    }
  }
  return (
    search(1, b.layers === 4 ? 15000 : 7500, false) ??
    (b.legacy && b.layers !== 4 ? undefined : search(0.5, b.layers === 4 ? 28000 : 14000, true))
  );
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

// Reconnect only the traces affected by this placement edit.
export function reconnect(before: Board, moved: Board) {
  if (before === moved || before.routes.length === moved.routes.length) return moved;
  const g = geometry(moved);
  let b = moved;
  for (const r of before.routes) {
    if (moved.routes.includes(r)) continue;
    const from = g.byKey.get(r.from),
      to = g.byKey.get(r.to);
    if (!from || !to || from.net !== to.net) continue;
    const trace = routeOne(b, g, { from, to, net: from.net }, r.width, r.legs[0].layer, true);
    if (trace) b = { ...b, routes: [...b.routes, trace] };
  }
  return b;
}

export function changeStack(b: Board, layers: 2 | 4, auto = true) {
  if ((b.layers ?? 2) === layers) return { next: b, affected: 0 };
  const next: Board = {
    ...b,
    layers,
    routes: layers === 4 ? b.routes : b.routes.filter((r) => r.legs.every((l) => l.layer < 2)),
  };
  const affected = b.routes.length - next.routes.length;
  return { next: auto && affected ? reconnect(b, next) : next, affected };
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
