import { isAmp } from "../../circuit-lab/src/model.ts";
import { type Design, type Part, library, part, terminalNames } from "../../circuit-lab/src/model.ts";
import { network, netName } from "../../circuit-lab/src/network.ts";
import { extent, fitted } from "../../circuit-lab/src/footprints.ts";
import { footprint, packageSite, mm, type Layout, type Pad } from "../../circuit-lab/src/lands.ts";
import {
  border,
  mounts,
  holeKeepout,
  fitsBox,
  fitsSegment,
  pointGap,
  rectGap,
  gap,
  sign,
  type Outline,
  type XY,
} from "./outline.ts";
export { pointGap, gap, type XY } from "./outline.ts";
export type Position = { x: number; y: number; rot: number; locked?: true };
import { stack, type Layer } from "./stack.ts";
export type { Layer } from "./stack.ts";
export type Leg = { layer: Layer; points: XY[] };
export type Route = { from: string; to: string; width: number; legs: Leg[] };
export type Board = {
  design: Design;
  width: number;
  height: number;
  layers?: 2 | 4;
  outline?: Outline;
  positions: Position[];
  routes: Route[];
  gap: number;
  foil: number;
  task: string;
  // Retain exact hole positions for the original five lessons and v1 layouts.
  legacy?: true;
};
export type Issue = {
  title: string;
  detail: string;
  route?: number;
  part?: string;
  at: XY;
  boundary?: boolean;
  otherPart?: string;
};
export type Link = { net: number; from: Pad; to: Pad };
export const pt = (p: { x: number; y: number }): XY => [p.x, p.y];
export const distance = ([x, y]: XY, [u, v]: XY) => Math.hypot(x - u, y - v);
export const equal = (a: XY, b: XY) => a[0] === b[0] && a[1] === b[1];
export const terminal = (key: string, g?: Geo) => {
  const pad = g?.byKey.get(key);
  if (pad?.number) return key.split(".")[0] + "." + pad.number;
  const [id, i] = key.split(".");
  return id + "." + (+i.split(":")[0] + 1);
};
export function bend(a: XY, b: XY, flip: boolean): XY[] {
  const [x, y] = a,
    dx = b[0] - x,
    dy = b[1] - y,
    n = Math.min(Math.abs(dx), Math.abs(dy));
  if (equal(a, b)) return [];
  if (!n || Math.abs(dx) === Math.abs(dy)) return [b];
  const u = Math.sign(dx) * n,
    v = Math.sign(dy) * n;
  const corner: XY = flip ? [mm(b[0] - u), mm(b[1] - v)] : [mm(x + u), mm(y + v)];
  return equal(corner, b) || equal(corner, a) ? [b] : [corner, b];
}
export const length = (r: Route) =>
  r.legs.reduce((sum, l) => sum + l.points.slice(1).reduce((s, p, i) => s + distance(l.points[i], p), 0), 0);
export const resistance = (len: number, width: number, foil: number) => (0.01724 * len) / (width * foil);
export function base(d: Design): Board {
  if (!d.parts.length) throw Error("Add at least one part in Circuit Lab first.");
  // Read the drawing left-to-right within rows, sizing the shelves from the
  // fitted courtyards. Large cement resistors and bridges must fit on day one.
  let cols = d.parts.length <= 4 ? d.parts.length : Math.ceil(Math.sqrt(d.parts.length * 1.7));
  const ordered = d.parts
    .map((p, index) => ({ p, index, ...extent(fitted(p).pattern, p.rot) }))
    .sort((a, b) => a.p.y - b.p.y || a.p.x - b.p.x);
  const cellWidth = (r: { w: number }) => Math.max(14, Math.ceil(2 * r.w) + 6);
  while (
    cols > 1 &&
    ordered.some(
      (_, i) => i % cols === 0 && ordered.slice(i, i + cols).reduce((sum, r) => sum + cellWidth(r), 14) > 300,
    )
  )
    cols--;
  const positions: Position[] = [];
  let height = 7,
    width = 32;
  for (let start = 0; start < ordered.length; start += cols) {
    const row = ordered.slice(start, start + cols).sort((a, b) => a.p.x - b.p.x);
    const h = Math.max(ordered.length <= cols ? 21 : 14, ...row.map((r) => Math.ceil(2 * r.h) + 7));
    const widths = row.map(cellWidth);
    const span = widths.reduce((a, b) => a + b, 0);
    width = Math.max(width, span + 14);
    let x = 0;
    row.forEach(({ index, p }, i) => {
      positions[index] = {
        x: Math.round(x + widths[i] / 2 - span / 2),
        y: height + Math.round(h / 2),
        rot: p.rot,
      };
      x += widths[i];
    });
    height += h;
  }
  for (const q of positions) q.x += Math.round(width / 2);
  // A half-turn keeps every courtyard fixed. Face matching terminals toward
  // each other, for example AC input → bridge → capacitor → load.
  faceNets(d, positions);
  return {
    design: d,
    width,
    height: height + 7,
    positions,
    routes: [],
    gap: 0.3,
    foil: 35,
    task: "Free layout",
  };
}
function faceNets(d: Design, positions: Position[]) {
  if (!d.wires.length) return;
  const { node } = network(d);
  const flipped = positions.map(() => 0);
  const pads = new Map<string, { index: number; choices: XY[] }>();
  d.parts.forEach((p, index) => {
    const q = positions[index];
    for (const a of packageSite({ ...p, rot: q.rot }, q.x, q.y, node).pads)
      pads.set(a.key, { index, choices: [pt(a), [2 * q.x - a.x, 2 * q.y - a.y]] });
  });
  const edges = d.wires.map(([a, b]) => ({ a: pads.get(a)!, b: pads.get(b)!, net: node.get(a)! }));
  // Penalize crossing airwires on small boards. Longer nets that share a
  // terminal or net can merge in copper, so don't count them as crossings.
  const cost = () => {
    let total = 0;
    for (let i = 0; i < edges.length; i++) {
      const { a, b, net } = edges[i];
      const u = a.choices[flipped[a.index]],
        v = b.choices[flipped[b.index]];
      total += distance(u, v);
      if (edges.length > 48) continue;
      for (let j = 0; j < i; j++) {
        const { a: c, b: e, net: other } = edges[j];
        if (net === other) continue;
        const x = c.choices[flipped[c.index]],
          y = e.choices[flipped[e.index]];
        if (sign(u, v, x) * sign(u, v, y) < 0 && sign(x, y, u) * sign(x, y, v) < 0) total += 6;
      }
    }
    return total;
  };
  let best = cost(),
    choice = [...flipped];
  if (positions.length <= 9 && edges.length <= 36) {
    // Flipping a whole chain together can remove a pair of crossings even
    // when every single part is already at a local minimum.
    for (let mask = 1; mask < 1 << flipped.length; mask++) {
      for (let i = 0; i < flipped.length; i++) flipped[i] = (mask >> i) & 1;
      const score = cost();
      if (score + 0.02 < best) {
        best = score;
        choice = [...flipped];
      }
    }
  } else {
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < flipped.length; i++) {
        flipped[i] ^= 1;
        const score = cost();
        if (score + 0.02 < best) best = score;
        else flipped[i] ^= 1;
      }
    choice = flipped;
  }
  positions.forEach((q, i) => {
    if (choice[i]) q.rot = (q.rot + 2) % 4;
  });
}

export function lessonBase() {
  const d = structuredClone(library.find((x) => x.name === "Buck converter")!);
  d.name = "Buck supply · 12 V";
  d.parts.push(part("c", "C2", 175, 200, 1, 100));
  d.wires.push(["V1.0", "C2.0"], ["V1.1", "C2.1"]);
  d.nodeLabels = { "V1.0": "VIN", "V1.1": "GND", "S1.1": "SW", "C1.0": "VOUT" };
  const positions: Record<string, Position> = {
    V1: { x: 10, y: 24, rot: 1 },
    C2: { x: 23, y: 23, rot: 1 },
    S1: { x: 35, y: 11, rot: 0 },
    D1: { x: 39, y: 30, rot: 3 },
    L1: { x: 53, y: 11, rot: 0 },
    C1: { x: 54, y: 31, rot: 1 },
    R1: { x: 69, y: 25, rot: 1 },
  };
  return {
    ...base(d),
    legacy: true as const,
    width: 79,
    height: 48,
    positions: d.parts.map((p) => positions[p.id]),
  };
}
export function geometry(b: Board) {
  const { node, nets, labels } = network(b.design);
  const sites = b.design.parts.map((p, i) => {
    const q = b.positions[i];
    return (b.legacy ? footprint : packageSite)({ ...p, rot: q.rot }, q.x, q.y, node);
  });
  const pads = sites.flatMap((s) => s.pads),
    byKey = new Map(pads.map((p) => [p.key, p]));
  for (const pad of pads)
    if (pad.common) {
      nets[pad.net].push(pad.key);
      node.set(pad.key, pad.net);
    }
  const spares = sites.flatMap((s) => s.spares ?? []);
  const edge = border(b);
  const holes = mounts(b, edge);
  const names = nets.map((_, i) => netName(labels, i));
  return { sites, pads, spares, nets, edge, holes, byKey, names, node };
}
export type Geo = ReturnType<typeof geometry>;
export const vias = (r: Route) => r.legs.slice(1).map((l) => l.points[0]);
export function visual(b: Board, g: Geo, missed: Link[]): Layout {
  return {
    width: b.width,
    height: b.height,
    outline: b.outline,
    layers: b.layers,
    sites: g.sites,
    pads: g.pads,
    holes: g.holes,
    nets: g.nets,
    missed,
    tracks: b.routes.flatMap((r) => r.legs.map((l) => ({ ...l, net: g.node.get(r.from)!, width: r.width }))),
    vias: b.routes.flatMap((r) => vias(r).map(([x, y]) => ({ x, y, net: g.node.get(r.from)! }))),
  };
}
export function move(b: Board, id: string, q: Position, step = 1): Board {
  const i = b.design.parts.findIndex((p) => p.id === id),
    old = b.positions[i];
  const next = {
    x: Math.max(0, Math.min(b.width, mm(Math.round(q.x / step) * step))),
    y: Math.max(0, Math.min(b.height, mm(Math.round(q.y / step) * step))),
    rot: q.rot,
  };
  if (!old || old.locked || (old.x === next.x && old.y === next.y && old.rot === next.rot)) return b;
  return {
    ...b,
    positions: b.positions.map((v, k) => (k === i ? next : v)),
    routes: b.routes.filter((r) => ![r.from, r.to].some((k) => k.split(".")[0] === id)),
  };
}
export type Shape = { a: XY; b: XY; r: number; net: number; layer: number; route?: number; key?: string };
// An SMD land is a rectangle. Traces are swept circles (capsules). Use
// the actual rectangle for distance tests, including its four corners.
export type CopperShape = Shape & { rect?: [number, number] };
function landShape(p: Pad): CopperShape {
  const surface = p.drill === 0;
  return {
    a: pt(p),
    b: pt(p),
    r: surface ? 0 : (p.w ?? 2) / 2,
    net: p.net,
    layer: surface ? 0 : -1,
    key: p.key,
    ...(surface ? { rect: [p.w! / 2, p.h! / 2] as XY } : {}),
  };
}
export function copperGap(s: CopperShape, t: CopperShape) {
  if (s.rect && t.rect)
    return Math.hypot(
      Math.max(0, Math.abs(s.a[0] - t.a[0]) - s.rect[0] - t.rect[0]),
      Math.max(0, Math.abs(s.a[1] - t.a[1]) - s.rect[1] - t.rect[1]),
    );
  return (
    (s.rect
      ? rectGap(s.a, s.rect, t.a, t.b)
      : t.rect
        ? rectGap(t.a, t.rect, s.a, s.b)
        : gap(s.a, s.b, t.a, t.b)) -
    s.r -
    t.r
  );
}
export function shapes(b: Board, g: Geo) {
  const all = [...g.pads, ...g.spares].map(landShape);
  b.routes.forEach((r, route) => {
    const net = g.node.get(r.from)!;
    for (const via of vias(r)) all.push({ a: via, b: via, net, r: 0.68, layer: -1, route });
    for (const l of r.legs)
      l.points
        .slice(1)
        .forEach((p, i) => all.push({ a: l.points[i], b: p, r: r.width / 2, net, layer: l.layer, route }));
  });
  return all;
}
export const body = (p: Part): XY =>
  isAmp(p.k) || p.k === "bridge" ? [6, 5] : ["lamp", "c", "led", "l"].includes(p.k) ? [5.7, 4] : [6.3, 3.2];
export function check(b: Board, g = geometry(b)) {
  const all = shapes(b, g),
    issues: Issue[] = [],
    seen = new Set<string>();
  function flag(code: string, problem: Issue) {
    if (!seen.has(code)) issues.push(problem);
    seen.add(code);
  }
  const boxes = g.sites.map(({ p, x, y, fit }) => {
    const [a, z] = body(p),
      { w, h } = fit ? extent(fit.pattern, p.rot) : { w: p.rot % 2 ? z : a, h: p.rot % 2 ? a : z };
    const focus = { part: p.id, at: [x, y] as XY };
    if (!fitsBox(g.edge, x, y, w, h))
      flag("body" + p.id, {
        ...focus,
        title: p.id + " off board",
        detail: "Move the footprint inside the outline.",
      });
    for (const [u, v] of g.holes)
      if (Math.hypot(Math.max(0, Math.abs(x - u) - w), Math.max(0, Math.abs(y - v) - h)) < holeKeepout(b) - 0.5)
        flag("hole" + p.id, {
          ...focus,
          title: p.id + " over a hole",
          detail: "Leave space for the mounting hardware.",
        });
    return { x, y, w, h, id: p.id };
  });
  boxes.forEach((q, i) => {
    for (const z of boxes.slice(0, i))
      if (Math.abs(q.x - z.x) < q.w + z.w + 0.5 && Math.abs(q.y - z.y) < q.h + z.h + 0.5)
        flag("overlap" + i + z.id, {
          part: q.id,
          at: pt(q),
          title: q.id + " overlaps " + z.id,
          detail: "Separate the package outlines.",
        });
  });
  const parent = all.map((_, i) => i);
  function root(i: number): number {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }
  const enabled = stack(b);
  b.routes.forEach((r, route) => {
    const from = g.byKey.get(r.from),
      to = g.byKey.get(r.to);
    if (r.legs.some((l) => !enabled.includes(l.layer)))
      issues.push({
        route,
        at: r.legs[0].points[0],
        title: "Layer unavailable",
        detail: "Change the stack or reroute this trace on an enabled layer.",
      });
    for (const [pad, leg] of [
      [from, r.legs[0]],
      [r.from === r.to ? undefined : to, r.legs.at(-1)],
    ] as const)
      if (pad?.drill === 0 && leg?.layer !== 0)
        issues.push({
          route,
          at: pt(pad),
          title: "Surface pad disconnected",
          detail: "Connect surface pads on top copper, using a via to switch layers.",
        });
  });
  const id = (s: Shape) => s.key ?? "#" + s.route;
  const keys = new Map(g.pads.map((p, i) => [p.key, i]));
  for (const pad of g.pads) if (pad.common) parent[keys.get(pad.key)!] = keys.get(pad.common)!;
  const netName = (s: Shape) => g.names[s.net] ?? "Unused " + s.key?.replace(".~", ".");
  all.forEach((s, i) => {
    const focus = { route: s.route, part: s.key?.split(".")[0], at: s.a };
    const label = netName(s);
    if (s.rect ? !fitsBox(g.edge, ...s.a, ...s.rect, 0.5) : !fitsSegment(g.edge, s.a, s.b, s.r + 0.5))
      flag("edge" + id(s), {
        ...focus,
        boundary: true,
        title: label + " near edge",
        detail: "Leave at least 0.5 mm between copper and board edge.",
      });
    for (const hole of g.holes)
      if ((s.rect ? rectGap(s.a, s.rect, hole, hole) : pointGap(hole, s.a, s.b)) < holeKeepout(b) + s.r)
        flag("hole" + id(s), {
          ...focus,
          boundary: true,
          title: label + " near mounting hole",
          detail: "Keep copper clear of the screw ring.",
        });
    for (let j = 0; j < i; j++) {
      const t = all[j];
      if (s.layer !== -1 && t.layer !== -1 && s.layer !== t.layer) continue;
      if (s.route !== undefined && s.route === t.route) {
        parent[root(i)] = root(j);
        continue;
      }
      const dist = copperGap(s, t);
      if (s.net === t.net && s.net >= 0) {
        if (dist <= 0) parent[root(i)] = root(j);
        continue;
      }
      if (dist >= b.gap - 1e-6) continue;
      const short = dist <= 0;
      const u = s.a,
        v = s.b,
        a = t.a,
        z = t.b,
        den = sign(a, z, u) - sign(a, z, v),
        f = den ? Math.min(1, Math.max(0, sign(a, z, u) / den)) : 0;
      const at: XY = [u[0] + f * (v[0] - u[0]), u[1] + f * (v[1] - u[1])];
      flag((short ? "short" : "gap") + id(s) + ":" + id(t), {
        ...focus,
        otherPart: t.key?.split(".")[0],
        at,
        title: (short ? "Short" : "Clearance") + " · " + label + " / " + netName(t),
        detail: short
          ? "Different nets touch on the same layer. Move the route or use another layer."
          : dist.toFixed(2) + " mm apart. This board requires " + b.gap.toFixed(2) + " mm.",
      });
    }
  });
  // A minimum spanning forest of the still separate pad groups gives the airwires.
  const missing: Link[] = [];
  g.nets.forEach((net, n) => {
    const candidates = net
      .flatMap((a, i) =>
        net.slice(i + 1).map((z) => {
          const from = g.byKey.get(a)!,
            to = g.byKey.get(z)!;
          return { from, to, dist: distance(pt(from), pt(to)) };
        }),
      )
      .sort((a, b) => a.dist - b.dist);
    for (const { from, to } of candidates) {
      const first = root(keys.get(from.key)!),
        last = root(keys.get(to.key)!);
      if (first === last) continue;
      missing.push({ net: n, from, to });
      parent[first] = last;
    }
  });
  return {
    issues,
    missing,
    total: g.pads.filter((p) => !p.common).length - g.nets.length,
    mm: b.routes.reduce((sum, t) => sum + length(t), 0),
    viaCount: b.routes.reduce((s, t) => s + t.legs.length - 1, 0),
  };
}
export type Report = ReturnType<typeof check>;
export function pinLabel(key: string, d: Design) {
  const [id, i] = key.split(".");
  const p = d.parts.find((p) => p.id === id)!;
  return id + " · " + terminalNames(p)[+i.split(":")[0]];
}
