/**
 * Scene motion: diff one scene against the next and animate the difference.
 *
 *  - parts that are in both scenes stay where they are, or glide if they moved
 *  - new parts drop in from above with a small bounce, sweeping across the table
 *  - new wires and long lines draw themselves from their first point
 *  - removed parts lift and fade; removed wires retract
 *  - callout labels fade in last
 *
 * Matching rules: a prim with `key` is matched by key. Otherwise, inside one
 * lesson, prims are matched by order within their type (the structure of a
 * lesson's scene rarely changes, only values do); across lessons (a new
 * `epoch`) they are matched by exact geometry, so the board that both lessons
 * share stays put while everything else rebuilds around it.
 *
 * Changes that arrive in quick succession (a running simulation, a slider
 * being dragged) are applied immediately rather than tweened.
 */
import type { Decal, Fx, Line3, Prim, V3 } from "./iso";

const ease = {
  out: (t: number) => 1 - Math.pow(1 - t, 3),
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  in: (t: number) => t * t,
};

const T = {
  move: 520,
  drop: 560,
  draw: 480,
  fade: 380,
  exit: 300,
  /** a change this soon after the previous one counts as continuous */
  burst: 140,
};

const DROP = 30; // world units a new part falls from
const SHORT_LINE = 14; // shorter base lines (legs, pins) drop with their part

type Kind = "drop" | "draw" | "fade" | "label";
interface Anim { start: number; delay: number; dur: number; kind: Kind }
interface Exit extends Anim { prim: Prim }
interface Entry { uid: number; prim: Prim }

const r1 = (n: number) => Math.round(n * 10) / 10;

function sig(p: Prim): string {
  switch (p.type) {
    case "box": return [p.x, p.y, p.z, p.w, p.d, p.h].map(r1).join(",");
    case "cyl": return [p.x, p.y, p.z, p.r, p.h].map(r1).join(",");
    case "line": return p.pts.map((q) => q.map(r1).join(",")).join(";");
    case "glow": return [...p.at, p.r].map(r1).join(",");
    case "label": return p.at.map(r1).join(",");
  }
}

function lineLength(p: Line3) {
  let n = 0;
  for (let i = 1; i < p.pts.length; i++) {
    const [a, b] = [p.pts[i - 1], p.pts[i]];
    n += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  return n;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const shiftDecals = (ds: Decal[] | undefined, dx: number, dy: number) =>
  ds?.map((d) => ({ ...d, at: [d.at[0] + dx, d.at[1] + dy] as [number, number] }));

/** Geometry of b, pulled back towards a by (1 - t). Colours and text come from b. */
function lerpPrim(a: Prim, b: Prim, t: number): Prim {
  if (a.type !== b.type) return b;
  switch (b.type) {
    case "box": {
      const o = a as typeof b;
      const x = lerp(o.x, b.x, t), y = lerp(o.y, b.y, t);
      return { ...b, x, y, z: lerp(o.z, b.z, t), w: lerp(o.w, b.w, t), d: lerp(o.d, b.d, t), h: lerp(o.h, b.h, t), top: shiftDecals(b.top, x - b.x, y - b.y) };
    }
    case "cyl": {
      const o = a as typeof b;
      const x = lerp(o.x, b.x, t), y = lerp(o.y, b.y, t);
      return { ...b, x, y, z: lerp(o.z, b.z, t), r: lerp(o.r, b.r, t), h: lerp(o.h, b.h, t), decals: shiftDecals(b.decals, x - b.x, y - b.y) };
    }
    case "line": {
      const o = a as typeof b;
      if (o.pts.length !== b.pts.length) return b;
      return { ...b, pts: b.pts.map((q, i) => lerp3(o.pts[i], q, t)) };
    }
    case "glow":
    case "label": {
      const o = a as typeof b;
      return { ...b, at: lerp3(o.at, b.at, t) };
    }
  }
}

function raise(p: Prim, dz: number): Prim {
  if (!dz) return p;
  switch (p.type) {
    case "box":
    case "cyl": return { ...p, z: p.z + dz };
    case "line": return { ...p, pts: p.pts.map(([x, y, z]) => [x, y, z + dz] as V3) };
    default: return { ...p, at: [p.at[0], p.at[1], p.at[2] + dz] };
  }
}

const withFx = (p: Prim, fx: Fx): Prim => ({ ...p, fx: { ...p.fx, ...fx } });

function enterKind(p: Prim): Kind {
  if (p.type === "label") return "label";
  if (p.type === "glow") return "fade";
  if (p.type === "line") {
    if (p.dash) return "fade";
    if (p.layer === "overlay" || lineLength(p) >= SHORT_LINE) return "draw";
  }
  return "drop";
}

export class Motion {
  private seq = 0;
  private cur: Entry[] = [];
  private epoch: unknown = {};
  private enters = new Map<number, Anim>();
  private moves = new Map<number, { start: number; from: Prim }>();
  private changed = new Map<number, number>();
  private exits: Exit[] = [];
  /** 1 = normal, 0 = reduced motion (everything snaps) */
  speed = 1;

  /** Feed the latest target scene. Cheap when nothing structural changed. */
  update(prims: Prim[], epoch: unknown, now: number) {
    const fresh = epoch !== this.epoch;
    this.epoch = epoch;
    const ids = (list: Prim[]) => {
      const seen = new Map<string, number>();
      return list.map((p) => {
        const base = p.key ? `k:${p.key}`
          : p.type === "label" ? `l:${p.text}`
          : fresh || p.type === "glow" ? `g:${p.type}:${sig(p)}`
          : `o:${p.type}`;
        const n = seen.get(base) ?? 0;
        seen.set(base, n + 1);
        return `${base}#${n}`;
      });
    };

    const oldIds = ids(this.cur.map((e) => e.prim));
    const byId = new Map(oldIds.map((id, i) => [id, this.cur[i]]));
    const newIds = ids(prims);
    const next: Entry[] = [];
    const entering: { uid: number; prim: Prim }[] = [];
    const used = new Set<Entry>();

    newIds.forEach((id, i) => {
      const p = prims[i];
      const old = byId.get(id);
      if (old && !(p.type === "line" && old.prim.type === "line" && old.prim.pts.length !== p.pts.length)) {
        used.add(old);
        if (sig(old.prim) !== sig(p)) {
          const last = this.changed.get(old.uid) ?? -Infinity;
          if (p.type === "glow" || now - last < T.burst || !this.speed) this.moves.delete(old.uid);
          else this.moves.set(old.uid, { start: now, from: this.geom(old, now) });
          this.changed.set(old.uid, now);
        }
        next.push({ uid: old.uid, prim: p });
      } else {
        const e = { uid: ++this.seq, prim: p };
        next.push(e);
        entering.push(e);
      }
    });

    if (this.speed) {
      // whatever is gone animates out from where it is right now
      for (const e of this.cur) {
        if (used.has(e)) continue;
        if (e.prim.type === "glow" && !fresh) continue;
        const shown = this.geom(e, now);
        const kind = enterKind(e.prim);
        this.exits.push({ prim: shown, start: now, delay: 0, dur: kind === "draw" ? T.exit * 0.9 : T.exit, kind });
      }
      // a sweep across the table for a fresh lesson, all at once otherwise
      let lo = Infinity, hi = -Infinity;
      const diag = (p: Prim) => (p.type === "box" || p.type === "cyl" ? p.x + p.y : p.type === "line" ? p.pts[0][0] + p.pts[0][1] : p.at[0] + p.at[1]);
      if (fresh) for (const { prim } of entering) { const d = diag(prim); lo = Math.min(lo, d); hi = Math.max(hi, d); }
      const wave = (p: Prim) => (fresh && hi > lo ? (diag(p) - lo) / (hi - lo) : 0);
      const lead = fresh && this.exits.length ? 140 : 0;
      let li = 0;
      for (const { uid, prim } of entering) {
        const kind = enterKind(prim);
        if (kind === "fade" && prim.type === "glow" && !fresh) continue;
        const w = wave(prim);
        const delay =
          kind === "drop" ? lead + w * (fresh ? 320 : 0)
          : kind === "draw" ? lead + (fresh ? 420 + w * 260 : 160)
          : kind === "label" ? lead + (fresh ? 820 + li++ * 60 : 260)
          : lead + (fresh ? 700 : 120);
        const dur = kind === "drop" ? T.drop : kind === "draw" ? T.draw : T.fade;
        this.enters.set(uid, { start: now, delay, dur, kind });
      }
    }

    const live = new Set(next.map((e) => e.uid));
    for (const m of [this.enters, this.moves, this.changed] as Map<number, unknown>[]) {
      for (const k of m.keys()) if (!live.has(k)) m.delete(k);
    }
    this.cur = next;
  }

  /** Position of an entry right now, including any glide in progress (no fx). */
  private geom(e: Entry, now: number): Prim {
    const mv = this.moves.get(e.uid);
    if (!mv) return e.prim;
    const k = (now - mv.start) / T.move;
    if (k >= 1) return e.prim;
    return lerpPrim(mv.from, e.prim, ease.inOut(Math.max(0, k)));
  }

  /** The prims to draw at time `now`, and whether anything is still moving. */
  frame(now: number): { prims: Prim[]; busy: boolean } {
    const out: Prim[] = [];
    for (const e of this.cur) {
      let p = this.geom(e, now);
      const mv = this.moves.get(e.uid);
      if (mv && now - mv.start >= T.move) this.moves.delete(e.uid);
      const en = this.enters.get(e.uid);
      if (en) {
        const k = (now - en.start - en.delay) / en.dur;
        if (k >= 1) this.enters.delete(e.uid);
        else p = applyEnter(p, en.kind, Math.max(0, k));
      }
      out.push(p);
    }
    this.exits = this.exits.filter((x) => now - x.start - x.delay < x.dur);
    for (const x of this.exits) {
      const k = Math.max(0, (now - x.start - x.delay) / x.dur);
      out.push(applyExit(x.prim, x.kind, k));
    }
    return { prims: out, busy: this.enters.size > 0 || this.moves.size > 0 || this.exits.length > 0 };
  }
}

function applyEnter(p: Prim, kind: Kind, k: number): Prim {
  switch (kind) {
    // falls, lands, and hops once; never dips below its resting place (that would cut into the floor)
    case "drop": return withFx(raise(p, dropHeight(k)), { alpha: Math.min(1, k * 3) });
    case "draw": return withFx(p, { reveal: ease.out(k) });
    case "label": return withFx(p, { alpha: ease.out(k), lift: (1 - ease.out(k)) * 8 });
    case "fade": return withFx(p, { alpha: ease.out(k) });
  }
}

function dropHeight(k: number) {
  const land = 0.62;
  if (k < land) return DROP * (1 - ease.in(k / land));
  return 1.6 * Math.sin((Math.PI * (k - land)) / (1 - land)) * (1 - k);
}

function applyExit(p: Prim, kind: Kind, k: number): Prim {
  switch (kind) {
    case "draw": return withFx(p, { reveal: 1 - ease.inOut(k) });
    case "drop": return withFx(raise(p, 10 * ease.in(k)), { alpha: 1 - ease.in(k) });
    case "label": return withFx(p, { alpha: 1 - k, lift: -6 * k });
    default: return withFx(p, { alpha: 1 - k });
  }
}
