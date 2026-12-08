/**
 * Tiny isometric scene engine.
 *
 * World space: x runs down-right, y runs down-left, z runs up. Units are
 * arbitrary (the Arduino primer uses millimetres). A scene is a flat list of
 * primitives; the renderer rotates them around a vertical axis (quarter
 * turns, with smooth in-between angles while animating), sorts them back to
 * front and projects them to SVG.
 *
 * Give a primitive a `key` when it should keep its identity as it moves
 * (a commit disc, a branch tag, a file card). The stage then glides it to its
 * new place instead of dropping in a new one.
 */

export type V3 = [number, number, number];

export type Decal =
  | {
      kind: "text";
      /** world-space anchor on the box's top face */
      at: [number, number];
      text: string;
      size?: number;
      color?: string;
      weight?: number;
      /** text runs along +x (default) or +y */
      axis?: "x" | "y";
      anchor?: "start" | "middle" | "end";
      font?: "sans" | "mono";
    }
  | {
      kind: "rect";
      at: [number, number];
      w: number;
      d: number;
      fill: string;
      opacity?: number;
    };

/** Transient animation state, written by the motion engine. */
export interface Fx {
  /** opacity multiplier */
  alpha?: number;
  /** fraction of a line that is drawn, 0..1 */
  reveal?: number;
  /** screen-space vertical offset (labels) */
  lift?: number;
}

interface Base {
  /** stable identity for animation; see the file comment */
  key?: string;
  fx?: Fx;
}

interface Interactive extends Base {
  onClick?: () => void;
  /** pointer down/up, for buttons that should be held */
  onPress?: (down: boolean) => void;
  title?: string;
}

export interface Box extends Interactive {
  type: "box";
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  fill: string;
  stroke?: string;
  opacity?: number;
  top?: Decal[];
  /** emissive parts skip side shading */
  flat?: boolean;
}

export interface Cyl extends Interactive {
  type: "cyl";
  /** centre of the bottom disc */
  x: number;
  y: number;
  z: number;
  r: number;
  h: number;
  fill: string;
  top?: string;
  /** text or patterns drawn on the top disc */
  decals?: Decal[];
  stroke?: string;
  opacity?: number;
}

export interface Line3 extends Interactive {
  type: "line";
  pts: V3[];
  color: string;
  width?: number;
  /** draw an ink outline under the line (for wires) */
  outline?: boolean;
  /** overlay lines are drawn after every solid (use for long wires) */
  layer?: "base" | "overlay";
  dash?: string;
}

export interface Glow extends Base {
  type: "glow";
  at: V3;
  r: number;
  color: string;
  intensity: number;
}

export interface Label extends Base {
  type: "label";
  at: V3;
  text: string;
  detail?: string;
  /** offset of the tag from the anchor dot, in screen px */
  dx?: number;
  dy?: number;
  /** colour of the anchor dot and the tag's edge stripe, e.g. to match a scope channel */
  tone?: string;
  /** a live reading shown in the tag after the text, e.g. "12.0 V" */
  value?: string;
}

export type Prim = Box | Cyl | Line3 | Glow | Label;

export interface Scene {
  prims: Prim[];
  /** pivot for rotation; defaults to centre of all solids */
  pivot?: [number, number];
}

/* ---------- projection ---------- */

export const SCALE = 4;
const C = Math.cos(Math.PI / 6);
const S = 0.5;

export function project([x, y, z]: V3, s = SCALE): [number, number] {
  return [(x - y) * C * s, (x + y) * S * s - z * s];
}

/** Rotate a plan point by k quarter turns around (cx, cy). k may be fractional. */
export function rotatePlan(
  x: number,
  y: number,
  k: number,
  [cx, cy]: [number, number],
): [number, number] {
  let dx = x - cx;
  let dy = y - cy;
  if (Number.isInteger(k)) {
    for (let i = 0; i < ((k % 4) + 4) % 4; i++) [dx, dy] = [-dy, dx];
    return [cx + dx, cy + dy];
  }
  const a = (k * Math.PI) / 2;
  const c = Math.cos(a), s = Math.sin(a);
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}

/** The four plan corners of a footprint, rotated, in winding order. */
export function footprint(x0: number, y0: number, x1: number, y1: number, k: number, pv: [number, number]): [number, number][] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => rotatePlan(x, y, k, pv));
}

/* ---------- colour helpers ---------- */

export function shade(hex: string, amt: number): string {
  if (!hex.startsWith("#")) return hex;
  let h = hex.slice(1);
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h, 16);
  const f = (v: number) =>
    Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return "#" + ((r << 16) | (g << 8) | b).toString(16).padStart(6, "0");
}

/* ---------- builders (nicer call sites for scene authors) ---------- */

export const box = (
  x: number, y: number, z: number, w: number, d: number, h: number,
  fill: string, extra: Partial<Box> = {},
): Box => ({ type: "box", x, y, z, w, d, h, fill, ...extra });

export const cyl = (
  x: number, y: number, z: number, r: number, h: number,
  fill: string, extra: Partial<Cyl> = {},
): Cyl => ({ type: "cyl", x, y, z, r, h, fill, ...extra });

export const line = (pts: V3[], color: string, extra: Partial<Line3> = {}): Line3 => ({
  type: "line", pts, color, ...extra,
});

export const wire = (pts: V3[], color: string, extra: Partial<Line3> = {}): Line3 => ({
  type: "line", pts, color, width: 1.6, outline: true, layer: "overlay", ...extra,
});

export const glow = (at: V3, r: number, color: string, intensity: number): Glow => ({
  type: "glow", at, r, color, intensity,
});

export const label = (at: V3, text: string, detail?: string, extra: Partial<Label> = {}): Label => ({
  type: "label", at, text, detail, ...extra,
});

/** A wire that arcs between two points, lifted `lift` units in the middle. */
export function arcWire(a: V3, b: V3, color: string, lift = 12, steps = 14): Line3 {
  const pts: V3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t + Math.sin(Math.PI * t) * lift,
    ]);
  }
  return wire(pts, color);
}

/* ---------- world bounds of a primitive (after rotation) ---------- */

export interface AABB { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }

function rotBox(x0: number, y0: number, x1: number, y1: number, k: number, pv: [number, number]) {
  const c = footprint(x0, y0, x1, y1, k, pv);
  const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

export function aabb(p: Prim, k: number, pv: [number, number]): AABB | null {
  switch (p.type) {
    case "box":
      return { ...rotBox(p.x, p.y, p.x + p.w, p.y + p.d, k, pv), z0: p.z, z1: p.z + p.h };
    case "cyl": {
      const [cx, cy] = rotatePlan(p.x, p.y, k, pv);
      return { x0: cx - p.r, x1: cx + p.r, y0: cy - p.r, y1: cy + p.r, z0: p.z, z1: p.z + p.h };
    }
    case "line": {
      const r = p.pts.map(([x, y, z]) => [...rotatePlan(x, y, k, pv), z]);
      const e = 0.05;
      return {
        x0: Math.min(...r.map((q) => q[0])) - e, x1: Math.max(...r.map((q) => q[0])) + e,
        y0: Math.min(...r.map((q) => q[1])) - e, y1: Math.max(...r.map((q) => q[1])) + e,
        z0: Math.min(...r.map((q) => q[2])), z1: Math.max(...r.map((q) => q[2])),
      };
    }
    default:
      return null;
  }
}

/** The plan direction the viewer looks from, in unrotated world axes, after k quarter turns. */
export function viewDir(k: number): [number, number] {
  const a = (k * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
  return [c + s, c - s];
}

export function defaultPivot(prims: Prim[]): [number, number] {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of prims) {
    const b = aabb(p, 0, [0, 0]);
    if (!b) continue;
    x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1);
    y0 = Math.min(y0, b.y0); y1 = Math.max(y1, b.y1);
  }
  return isFinite(x0) ? [(x0 + x1) / 2, (y0 + y1) / 2] : [0, 0];
}

/**
 * Back-to-front order for axis-aligned solids. A is drawn before B when a
 * separating plane puts A further from the viewer (viewer sits at +x +y +z).
 * Falls back to a depth key when the relation is ambiguous or cyclic.
 */
export function sortSolids<T>(items: { item: T; b: AABB; w?: AABB }[], view: [number, number] = [1, 1]): T[] {
  const n = items.length;
  const key = (b: AABB) => (b.x0 + b.x1) / 2 + (b.y0 + b.y1) / 2 + (b.z0 + b.z1) / 2;
  const screen = items.map(({ b }) => {
    const xs = [project([b.x0, b.y1, 0])[0], project([b.x1, b.y0, 0])[0]];
    const ys = [project([b.x0, b.y0, b.z1])[1], project([b.x1, b.y1, b.z0])[1]];
    return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), btm: Math.max(...ys) };
  });
  const eps = 1e-3;
  // Separating planes are tested on the unrotated boxes (\`w\`, axis-aligned in the
  // world) against the direction the viewer sits in, so the order stays exact at
  // any angle, not only at quarter turns. An axis the view is square to can't
  // decide anything: boxes split along it sit side by side on screen.
  const [vx, vy] = view;
  const sx = Math.abs(vx) < 1e-6 ? 0 : Math.sign(vx), sy = Math.abs(vy) < 1e-6 ? 0 : Math.sign(vy);
  const behind = (i: number, j: number): number => {
    const a = items[i].w ?? items[i].b, b = items[j].w ?? items[j].b;
    if (sx && a.x1 <= b.x0 + eps) return -sx;
    if (sx && b.x1 <= a.x0 + eps) return sx;
    if (sy && a.y1 <= b.y0 + eps) return -sy;
    if (sy && b.y1 <= a.y0 + eps) return sy;
    if (a.z1 <= b.z0 + eps) return -1;
    if (b.z1 <= a.z0 + eps) return 1;
    return Math.sign(key(items[i].b) - key(items[j].b));
  };
  const edges: number[][] = Array.from({ length: n }, () => []);
  const indeg = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const si = screen[i], sj = screen[j];
      if (si.r < sj.l || sj.r < si.l || si.btm < sj.t || sj.btm < si.t) continue;
      const c = behind(i, j);
      if (c < 0) { edges[i].push(j); indeg[j]++; }
      else if (c > 0) { edges[j].push(i); indeg[i]++; }
    }
  }
  const order: number[] = [];
  const ready = items.map((_, i) => i).filter((i) => indeg[i] === 0);
  const byKey = (a: number, b: number) => key(items[a].b) - key(items[b].b);
  ready.sort(byKey);
  const done = new Array(n).fill(false);
  while (order.length < n) {
    if (!ready.length) {
      // cycle: release the item with the fewest unresolved predecessors (then the nearest-back one),
      // so a floor everything else rests on is never pushed in front of what sits on it
      const rest = items.map((_, i) => i).filter((i) => !done[i]).sort((a, b) => indeg[a] - indeg[b] || byKey(a, b));
      ready.push(rest[0]);
      indeg[rest[0]] = 0;
    }
    const i = ready.shift()!;
    if (done[i]) continue;
    done[i] = true;
    order.push(i);
    for (const j of edges[i]) if (--indeg[j] === 0 && !done[j]) { ready.push(j); ready.sort(byKey); }
  }
  return order.map((i) => items[i].item);
}
