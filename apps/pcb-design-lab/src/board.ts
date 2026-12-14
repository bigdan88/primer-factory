import { isAmp } from "../../circuit-lab/src/model.ts";
import { type Design, type Part, library, part, pinNames } from "../../circuit-lab/src/model.ts";
import { network } from "../../circuit-lab/src/network.ts";
import { footprint, layout, type Layout, type Pad } from "../../circuit-lab/src/pcb.ts";
export type XY = [number, number];
export type Position = { x: number; y: number; rot: number };
export type Layer = 0 | 1;
export type Leg = { layer: Layer; points: XY[] };
export type Route = { from: string; to: string; width: number; legs: Leg[] };
export type Board = {
  design: Design;
  width: number;
  height: number;
  positions: Position[];
  routes: Route[];
  gap: number;
  foil: number;
  task: string;
};
export type Issue = { title: string; detail: string; route?: number; part?: string; at: XY };
export type Link = { net: number; from: Pad; to: Pad };
export const pt = (p: { x: number; y: number }): XY => [p.x, p.y];
export const distance = ([x, y]: XY, [u, v]: XY) => Math.hypot(x - u, y - v);
export const equal = (a: XY, b: XY) => a[0] === b[0] && a[1] === b[1];
export const terminal = (key: string) => {
  const [id, i] = key.split(".");
  return id + "." + (+i + 1);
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
  return [flip ? [b[0] - u, b[1] - v] : [x + u, y + v], b];
}
export const length = (r: Route) =>
  r.legs.reduce((sum, l) => sum + l.points.slice(1).reduce((s, p, i) => s + distance(l.points[i], p), 0), 0);
export const resistance = (len: number, width: number, foil: number) => (0.01724 * len) / (width * foil);
export function base(d: Design): Board {
  if (!d.parts.length) throw Error("Add at least one part in Circuit Lab first.");
  const original = layout(d);
  const positions = d.parts.map((p) => {
    const site = original.sites.find((s) => s.p.id === p.id)!;
    return { x: site.x + 3, y: site.y + 3, rot: p.rot };
  });
  return {
    design: d,
    width: original.width + 6,
    height: original.height + 6,
    positions,
    routes: [],
    gap: 0.3,
    foil: 35,
    task: "Free layout",
  };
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
  return { ...base(d), width: 79, height: 48, positions: d.parts.map((p) => positions[p.id]) };
}
export function geometry(b: Board) {
  const { node, nets, labels } = network(b.design);
  const sites = b.design.parts.map((p, i) => {
    const q = b.positions[i];
    return footprint({ ...p, rot: q.rot }, q.x, q.y, node);
  });
  const pads = sites.flatMap((s) => s.pads),
    byKey = new Map(pads.map((p) => [p.key, p]));
  const { width: w, height: h } = b;
  const holes: XY[] = [
    [4, 4],
    [w - 4, 4],
    [w - 4, h - 4],
    [4, h - 4],
  ];
  const names = nets.map((_, i) => labels[i] || (i === 0 ? "REF" : "N" + String(i).padStart(2, "0")));
  return { sites, pads, nets, holes, byKey, names, node };
}
export type Geo = ReturnType<typeof geometry>;
export const vias = (r: Route) => r.legs.slice(1).map((l) => l.points[0]);
export function visual(b: Board, g: Geo, missed: Link[]): Layout {
  return {
    width: b.width,
    height: b.height,
    sites: g.sites,
    pads: g.pads,
    holes: g.holes,
    nets: g.nets,
    missed,
    tracks: b.routes.flatMap((r) => r.legs.map((l) => ({ ...l, net: g.node.get(r.from)!, width: r.width }))),
    vias: b.routes.flatMap((r) => vias(r).map(([x, y]) => ({ x, y, net: g.node.get(r.from)! }))),
  };
}
export function move(b: Board, id: string, q: Position): Board {
  const i = b.design.parts.findIndex((p) => p.id === id),
    old = b.positions[i];
  const next = {
    x: Math.max(0, Math.min(b.width, Math.round(q.x))),
    y: Math.max(0, Math.min(b.height, Math.round(q.y))),
    rot: q.rot,
  };
  if (!old || (old.x === next.x && old.y === next.y && old.rot === next.rot)) return b;
  return {
    ...b,
    positions: b.positions.map((v, k) => (k === i ? next : v)),
    routes: b.routes.filter((r) => ![r.from, r.to].some((k) => k.split(".")[0] === id)),
  };
}
export type Shape = { a: XY; b: XY; r: number; net: number; layer: number; route?: number; key?: string };
export function shapes(b: Board, g: Geo) {
  const all: Shape[] = g.pads.map((p) => ({ a: pt(p), b: pt(p), r: 1, net: p.net, layer: -1, key: p.key }));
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
export function pointGap([x, y]: XY, [a, b]: XY, [u, v]: XY) {
  const dx = u - a,
    dy = v - b;
  const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a - t * dx, y - b - t * dy);
}
function sign(a: XY, b: XY, c: XY) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}
export function gap(a: XY, b: XY, c: XY, d: XY) {
  if (sign(a, b, c) * sign(a, b, d) < 0 && sign(c, d, a) * sign(c, d, b) < 0) return 0;
  return Math.min(pointGap(a, c, d), pointGap(b, c, d), pointGap(c, a, b), pointGap(d, a, b));
}
const body = (p: Part): XY =>
  isAmp(p.k) || p.k === "bridge" ? [6, 5] : ["lamp", "c", "led", "l"].includes(p.k) ? [5.7, 4] : [6.3, 3.2];
export function check(b: Board, g = geometry(b)) {
  const all = shapes(b, g),
    issues: Issue[] = [],
    seen = new Set<string>();
  function flag(code: string, problem: Issue) {
    if (!seen.has(code)) issues.push(problem);
    seen.add(code);
  }
  const boxes = g.sites.map(({ p, x, y }) => {
    const [a, z] = body(p),
      w = p.rot % 2 ? z : a,
      h = p.rot % 2 ? a : z;
    const focus = { part: p.id, at: [x, y] as XY };
    if (x < w || b.width - x < w || y < h || b.height - y < h)
      flag("body" + p.id, { ...focus, title: p.id + " off board", detail: "Move the footprint inside the outline." });
    for (const [u, v] of g.holes)
      if (Math.hypot(Math.max(0, Math.abs(x - u) - w), Math.max(0, Math.abs(y - v) - h)) < 2)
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
  const id = (s: Shape) => s.key ?? "#" + s.route;
  all.forEach((s, i) => {
    const focus = { route: s.route, part: s.key?.split(".")[0], at: s.a };
    const label = g.names[s.net];
    if ([s.a, s.b].some(([x, y]) => Math.min(x, y, b.width - x, b.height - y) < s.r + 0.5))
      flag("edge" + id(s), {
        ...focus,
        title: label + " near edge",
        detail: "Leave at least 0.5 mm between copper and board edge.",
      });
    for (const hole of g.holes)
      if (pointGap(hole, s.a, s.b) < 2.5 + s.r)
        flag("hole" + id(s), {
          ...focus,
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
      const dist = gap(s.a, s.b, t.a, t.b) - s.r - t.r;
      if (s.net === t.net) {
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
        at,
        title: (short ? "Short" : "Clearance") + " · " + label + " / " + g.names[t.net],
        detail: short
          ? "Different nets touch on the same layer. Move the route or use the other layer."
          : dist.toFixed(2) + " mm apart. This board requires " + b.gap.toFixed(2) + " mm.",
      });
    }
  });
  // A minimum spanning forest of the still separate pad groups gives the airwires.
  const missing: Link[] = [];
  const keys = new Map(g.pads.map((p, i) => [p.key, i]));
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
    total: g.pads.length - g.nets.length,
    mm: b.routes.reduce((sum, t) => sum + length(t), 0),
    viaCount: b.routes.reduce((s, t) => s + t.legs.length - 1, 0),
  };
}
export type Report = ReturnType<typeof check>;
export function pinLabel(key: string, d: Design) {
  const [id, i] = key.split(".");
  const p = d.parts.find((p) => p.id === id)!;
  return id + " · " + pinNames(p.k)[+i];
}
