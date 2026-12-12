/**
 * From an Altium board to a bed-of-nails fixture.
 *
 * The fixture is a stack of flat plates you can CNC (or laser-cut) from acrylic:
 *
 *   lid         push fingers press the board down; cut-outs clear tall parts
 *   board       located by two tooling pins through its mounting holes
 *   nest        optional frame around the board, flush with its top face
 *   probe plate spring probes (pogo pins in press-fit receptacles), tooling pins,
 *               pockets for parts on the probed side that would hit it
 *
 * All plates share one frame, seen from above with the lid off: x right, y up, origin
 * at the plates' lower-left corner, in millimetres. To probe the bottom of the board it
 * lies face up, so board coordinates carry straight over. To probe the top it lies face
 * down, so x is mirrored.
 */
import { L, type Pcb, type Pt } from "../../board-lab/src/altium";

export type Side = "top" | "bottom";
export type Key = string; // "p12" a pad, "v7" a via

export interface Probe {
  key: Key;
  label: string;
  net: string;
  /** board frame (Altium, mm) */
  at: Pt;
  /** fixture frame (mm) */
  f: Pt;
  /** smallest copper width under the tip, mm */
  pad: number;
  via: boolean;
  ref: string;
}

export interface ProbeType { id: string; name: string; hole: number; pitch: number; note: string }
/** Receptacle mounting holes from the 0.100" and 0.075" receptacle datasheets
 *  (Interconnect Devices / Smiths R-100 and R-075 families). Check your exact part. */
export const PROBES: ProbeType[] = [
  { id: "100", name: "100 mil (2.54 mm)", hole: 1.75, pitch: 2.54, note: "R-100 receptacle: #50 drill, 1.73–1.78 mm hole" },
  { id: "75", name: "75 mil (1.91 mm)", hole: 1.42, pitch: 1.91, note: "R-075 receptacle: 1.45 mm drill, 1.40–1.45 mm hole" },
  { id: "custom", name: "Custom", hole: 1.75, pitch: 2.54, note: "Set the hole and pitch from your probe's datasheet" },
];

export interface Settings {
  side: Side;
  probe: string;
  hole: number;      // probe receptacle hole, mm
  pitch: number;     // smallest probe-to-probe spacing the probes allow, mm
  tipFree: number;   // probe tip height above the probe plate with nothing on it
  compress: number;  // how far the board pushes the probes down when the lid is closed
  probeT: number;    // plate thicknesses
  nestT: number;
  lidT: number;
  margin: number;    // plate beyond the board, each side
  finger: number;    // push finger length below the lid
  fingerD: number;   // push finger diameter
  fingerHole: number;// lid hole for the finger's screw
  cornerD: number;   // guide rod / bolt holes in the corners of every plate
  clearance: number; // nest window and part relief, beyond the copper / body
  toolR: number;     // end mill radius: inside corners of pockets and cut-outs get at least this
  nest: boolean;
  tooling: boolean;
  labels: boolean;
}
export const DEFAULTS: Settings = {
  side: "bottom", probe: "100", hole: 1.75, pitch: 2.54,
  tipFree: 8, compress: 2.5,
  probeT: 6, nestT: 3, lidT: 6, margin: 15,
  finger: 12, fingerD: 6, fingerHole: 3.2, cornerD: 4.3,
  clearance: 0.5, toolR: 1.5,
  nest: true, tooling: true, labels: true,
};

export interface Hole { at: Pt; d: number; kind: "probe" | "tooling" | "finger" | "corner" | "clear"; label?: string }
export interface Pocket { poly: Pt[]; depth: number; label: string }
export interface Text { at: Pt; text: string; h: number }
export interface Plate {
  key: "probe" | "nest" | "lid";
  name: string;
  thickness: number;
  /** height of the plate's underside above the probe plate's underside, closed */
  z: number;
  outline: Pt[];
  holes: Hole[];
  /** partial-depth pockets cut from the top face */
  pockets: Pocket[];
  /** through cut-outs (the nest window, lid reliefs) */
  cutouts: Pocket[];
  texts: Text[];
}
export interface Check { level: "error" | "warn" | "ok"; text: string; at?: Pt; key?: Key }
export interface Part { designator: string; side: Side; box: [Pt, Pt]; height: number; guessed: boolean }
export interface Fixture {
  size: Pt;
  probes: Probe[];
  tooling: { at: Pt; f: Pt; hole: number; dowel: number }[];
  fingers: Pt[];
  plates: Plate[];
  checks: Check[];
  /** heights, from the probe plate's underside, lid closed */
  z: { boardBottom: number; boardTop: number; lidBottom: number; nestBottom: number };
  /** standoff lengths to build the stack */
  standoffs: { label: string; length: number }[];
  /** board outline, fixture frame */
  board: Pt[];
  parts: (Part & { f: [Pt, Pt] })[];
  toF: (p: Pt) => Pt;
}

/* ---------- geometry helpers ---------- */

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function inside(p: Pt, poly: Pt[]) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function segDist(p: Pt, a: Pt, b: Pt) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
export function edgeDist(p: Pt, poly: Pt[]) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, segDist(p, poly[i], poly[(i + 1) % poly.length]));
  return d;
}
const boxDist = (p: Pt, [a, b]: [Pt, Pt]) => Math.hypot(Math.max(a[0] - p[0], 0, p[0] - b[0]), Math.max(a[1] - p[1], 0, p[1] - b[1]));
const area = (poly: Pt[]) => poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** Rounded rectangle, corners of radius r (8 segments each), counter-clockwise. */
export function roundRect([a, b]: [Pt, Pt], r: number): Pt[] {
  r = Math.max(0, Math.min(r, (b[0] - a[0]) / 2, (b[1] - a[1]) / 2));
  if (r < 1e-3) return [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]];
  const out: Pt[] = [];
  const corners: [Pt, number][] = [[[b[0] - r, a[1] + r], -90], [[b[0] - r, b[1] - r], 0], [[a[0] + r, b[1] - r], 90], [[a[0] + r, a[1] + r], 180]];
  for (const [c, start] of corners) for (let k = 0; k <= 8; k++) {
    const t = (start + 90 * k / 8) * Math.PI / 180;
    out.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]);
  }
  return out;
}

/** Offset a simple polygon outward by d (miter, capped). Fine for the small offsets used here. */
export function offset(poly: Pt[], d: number): Pt[] {
  const pts = poly.filter((p, i) => dist(p, poly[(i + 1) % poly.length]) > 1e-4);
  const s = area(pts) > 0 ? 1 : -1; // counter-clockwise: outward normal is (dy, -dx)
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const n1 = norm([(p[1] - a[1]) * s, -(p[0] - a[0]) * s]), n2 = norm([(b[1] - p[1]) * s, -(b[0] - p[0]) * s]);
    const m = norm([n1[0] + n2[0], n1[1] + n2[1]]);
    const cos = Math.max(0.35, m[0] * n1[0] + m[1] * n1[1]);
    return [p[0] + m[0] * d / cos, p[1] + m[1] * d / cos] as Pt;
  });
}
const norm = (v: Pt): Pt => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

/* ---------- reading the board ---------- */

const NO_COMP = 0xffff;
const sideLayer = (s: Side) => (s === "top" ? L.TOP : L.BOTTOM);
export const designatorOf = (pcb: Pcb, comp: number) => (comp === NO_COMP ? "" : pcb.components[comp]?.designator ?? "");

/** Copper a probe can land on from this side: pads on that layer or through-hole, and vias. */
export function reachable(pcb: Pcb, side: Side) {
  const layer = sideLayer(side);
  const pads = pcb.pads.flatMap((p, i) => (p.layer === layer || p.layer === L.MULTI) && p.size[0] > 0 ? [i] : []);
  return { pads, vias: pcb.vias.map((_, i) => i) };
}

/** The test points the designer marked: Altium's testpoint flag for that side, or a part named TP…. */
export function detect(pcb: Pcb, side: Side): Key[] {
  const out: Key[] = [];
  const layer = sideLayer(side);
  pcb.pads.forEach((p, i) => {
    if (p.layer !== layer && p.layer !== L.MULTI) return;
    const flagged = side === "top" ? p.testTop : p.testBottom;
    if (flagged || /^TP\d/i.test(designatorOf(pcb, p.comp))) out.push(`p${i}`);
  });
  pcb.vias.forEach((v, i) => { if (side === "top" ? v.testTop : v.testBottom) out.push(`v${i}`); });
  return out;
}

/** Which side has more marked test points. */
export function bestSide(pcb: Pcb): Side {
  return detect(pcb, "top").length > detect(pcb, "bottom").length ? "top" : "bottom";
}

/** Part footprints (pads and 3D body outlines) with their heights. */
export function partsOf(pcb: Pcb): Part[] {
  const boxes = new Map<number, [Pt, Pt]>();
  const grow = (c: number, p: Pt, r = 0) => {
    const b = boxes.get(c) ?? [[Infinity, Infinity], [-Infinity, -Infinity]] as [Pt, Pt];
    b[0] = [Math.min(b[0][0], p[0] - r), Math.min(b[0][1], p[1] - r)];
    b[1] = [Math.max(b[1][0], p[0] + r), Math.max(b[1][1], p[1] + r)];
    boxes.set(c, b);
  };
  for (const p of pcb.pads) if (p.comp !== NO_COMP) grow(p.comp, p.at, Math.max(p.size[0], p.size[1]) / 2);
  const height = new Map<number, number>();
  for (const b of pcb.bodies) {
    if (b.comp === NO_COMP) continue;
    for (const v of b.outline) grow(b.comp, v);
    height.set(b.comp, Math.max(height.get(b.comp) ?? 0, b.height || b.maxz || 0));
  }
  const out: Part[] = [];
  boxes.forEach((box, c) => {
    const comp = pcb.components[c];
    if (!comp || !isFinite(box[0][0])) return;
    const h = Math.max(comp.height, height.get(c) ?? 0);
    out.push({ designator: comp.designator, side: comp.bottom ? "bottom" : "top", box, height: h || 2, guessed: !h });
  });
  return out;
}

/** Mounting holes big enough for a tooling pin: unplated-looking holes ≥ 2 mm not on a net. */
export function mountingHoles(pcb: Pcb) {
  return pcb.pads.filter((p) => p.hole >= 2 && (p.comp === NO_COMP || /^(MH|H|MTG)\d/i.test(designatorOf(pcb, p.comp))))
    .map((p) => ({ at: p.at, hole: p.hole }));
}

const DOWELS = [1.5, 2, 2.5, 3, 4, 5, 6];
/** The largest standard dowel that slides through the hole with 0.15 mm to spare. */
export const dowelFor = (hole: number) => [...DOWELS].reverse().find((d) => d <= hole - 0.15) ?? 0;

export function probeOf(pcb: Pcb, key: Key): Omit<Probe, "f"> | null {
  const i = parseInt(key.slice(1), 10);
  if (key[0] === "p") {
    const p = pcb.pads[i];
    if (!p) return null;
    const ref = designatorOf(pcb, p.comp);
    const tp = /^TP\d/i.test(ref);
    return { key, label: tp ? ref : ref ? `${ref}.${p.name}` : `pad ${p.name || i}`, net: pcb.nets[p.net] ?? "", at: p.at, pad: Math.min(p.size[0], p.size[1]), via: false, ref };
  }
  const v = pcb.vias[i];
  if (!v) return null;
  return { key, label: `via ${i}`, net: pcb.nets[v.net] ?? "", at: v.at, pad: v.d, via: true, ref: "" };
}

const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/* ---------- the fixture ---------- */

export function buildFixture(pcb: Pcb, keys: Key[], s: Settings): Fixture {
  const { min, max } = pcb.bounds;
  const m = s.margin;
  const mirror = s.side === "top";
  const toF = (p: Pt): Pt => [(mirror ? max[0] - p[0] : p[0] - min[0]) + m, p[1] - min[1] + m];
  const fBox = ([a, b]: [Pt, Pt]): [Pt, Pt] => { const p = toF(a), q = toF(b); return [[Math.min(p[0], q[0]), Math.min(p[1], q[1])], [Math.max(p[0], q[0]), Math.max(p[1], q[1])]]; };
  const size: Pt = [max[0] - min[0] + 2 * m, max[1] - min[1] + 2 * m];
  const board = pcb.outline.map(toF);
  const checks: Check[] = [];

  const probes: Probe[] = keys.flatMap((k) => { const p = probeOf(pcb, k); return p ? [{ ...p, f: toF(p.at) }] : []; })
    .sort((a, b) => natural(a.label, b.label));

  /* heights, from the probe plate's underside, lid closed */
  const boardBottom = s.probeT + s.tipFree - s.compress;
  const boardTop = boardBottom + pcb.thickness;
  const lidBottom = boardTop + s.finger;
  const nestBottom = boardTop - s.nestT;
  const gap = boardBottom - s.probeT; // board to probe plate

  const parts = partsOf(pcb).map((p) => ({ ...p, f: fBox(p.box) }));
  const probeSide = parts.filter((p) => p.side === s.side);
  const lidSide = parts.filter((p) => p.side !== s.side);

  /* tooling pins: the two mounting holes farthest apart */
  const tooling: Fixture["tooling"] = [];
  if (s.tooling) {
    const mh = mountingHoles(pcb).filter((h) => dowelFor(h.hole) > 0);
    let best: [number, number] | null = null, bd = 0;
    for (let i = 0; i < mh.length; i++) for (let j = i + 1; j < mh.length; j++) {
      const d = dist(mh[i].at, mh[j].at);
      if (d > bd) { bd = d; best = [i, j]; }
    }
    if (best) for (const i of best) tooling.push({ at: mh[i].at, f: toF(mh[i].at), hole: mh[i].hole, dowel: dowelFor(mh[i].hole) });
    else checks.push({ level: "warn", text: "No mounting holes of 2 mm or more for tooling pins. The nest alone locates the board, so keep its clearance small." });
  }

  /* push fingers: over each probe if the lid side is clear there, else the nearest clear spot */
  const fr = s.fingerD / 2;
  const clearOf = (p: Pt) =>
    inside(p, board) && edgeDist(p, board) >= fr + 1 &&
    lidSide.every((q) => boxDist(p, q.f) >= fr + 0.5) &&
    tooling.every((t) => dist(p, t.f) >= fr + t.dowel / 2 + 1);
  const fingers: Pt[] = [];
  const place = (target: Pt) => {
    for (let r = 0; r <= 14; r += 1) {
      const steps = r === 0 ? 1 : Math.ceil(2 * Math.PI * r / 1.5);
      for (let k = 0; k < steps; k++) {
        const a = 2 * Math.PI * k / steps;
        const p: Pt = [target[0] + r * Math.cos(a), target[1] + r * Math.sin(a)];
        if (clearOf(p)) { if (fingers.every((f) => dist(f, p) >= 10)) fingers.push(p); return true; }
      }
    }
    return false;
  };
  for (const p of probes) place(p.f);
  if (fingers.length < 3) {
    // spread the board's load: try near each corner of the board's box
    const [a, b] = fBox([min, max]);
    for (const c of [[a[0] + 8, a[1] + 8], [b[0] - 8, a[1] + 8], [b[0] - 8, b[1] - 8], [a[0] + 8, b[1] - 8]] as Pt[]) place(c);
  }
  if (fingers.length < 3) checks.push({ level: "warn", text: `Only ${fingers.length} push finger${fingers.length === 1 ? "" : "s"} fit between the parts on the lid side. Try a thinner finger, or press on taller parts with a pad.` });

  /* plates */
  const outline = roundRect([[0, 0], size], 4);
  const ci = Math.min(8, m / 2);
  const corners: Hole[] = ([[ci, ci], [size[0] - ci, ci], [size[0] - ci, size[1] - ci], [ci, size[1] - ci]] as Pt[])
    .map((at) => ({ at, d: s.cornerD, kind: "corner" }));
  const relief = (p: (typeof parts)[number]): Pt[] => {
    const c = s.clearance + 0.5;
    return roundRect([[p.f[0][0] - c, p.f[0][1] - c], [p.f[1][0] + c, p.f[1][1] + c]], s.toolR);
  };

  const probePlate: Plate = {
    key: "probe", name: "Probe plate", thickness: s.probeT, z: 0, outline,
    holes: [
      ...corners,
      ...probes.map((p): Hole => ({ at: p.f, d: s.hole, kind: "probe", label: p.label })),
      ...tooling.map((t): Hole => ({ at: t.f, d: t.dowel, kind: "tooling", label: `${t.dowel} mm dowel` })),
    ],
    pockets: [], cutouts: [],
    texts: s.labels ? probes.map((p) => ({ at: [p.f[0] + s.hole / 2 + 0.6, p.f[1] - 0.6] as Pt, text: p.label, h: 1.5 })) : [],
  };
  const deep: string[] = [];
  const tall: Part[] = [];
  const hosts = new Set(probes.map((p) => p.ref).filter(Boolean));
  for (const p of probeSide) {
    if (hosts.has(p.designator)) {
      // the probe lands on this part (a test loop or pin): no relief, but say if it stands up
      if (p.height > 1 && !p.guessed) tall.push(p);
      continue;
    }
    const depth = Math.max(0.5, p.height - gap + 1); // 1 mm of air under the part
    if (p.height - gap + 1 <= 0) continue;
    const poly = relief(p);
    if (depth > s.probeT - 1.5) {
      // too deep to leave a floor worth having: cut it through
      probePlate.cutouts.push({ poly, depth: s.probeT, label: p.designator });
      deep.push(`${p.designator} (${p.height.toFixed(1)} mm${p.guessed ? ", height guessed" : ""})`);
    } else probePlate.pockets.push({ poly, depth: Math.round(depth * 10) / 10, label: p.designator });
    const hit = probes.filter((q) => inside(q.f, poly));
    if (hit.length) checks.push({ level: "error", text: `The relief for ${p.designator} takes out probe ${hit.map((q) => q.label).join(", ")}.`, key: hit[0].key });
  }

  if (tall.length) {
    const hs = tall.map((p) => p.height);
    const lo = Math.min(...hs).toFixed(1), hi = Math.max(...hs).toFixed(1);
    checks.push({ level: "warn", text: `${tall.map((p) => p.designator).sort(natural).join(", ")} stand${tall.length === 1 ? "s" : ""} ${lo === hi ? lo : `${lo}–${hi}`} mm off the probed side, and the probes land on ${tall.length === 1 ? "it" : "them"}. Use tips made for pins or loops and check the stroke, or probe the other side.` });
  }
  if (deep.length) checks.push({ level: "warn", text: `The probe plate is cut through under ${deep.join(", ")}: too tall for a pocket with the board ${gap.toFixed(1)} mm up. Longer probes would raise the board.` });
  if (probePlate.pockets.length) checks.push({ level: "ok", text: `${probePlate.pockets.length} pocket${probePlate.pockets.length === 1 ? "" : "s"} in the probe plate for parts on the probed side (${probePlate.pockets.map((q) => `${q.label} ${q.depth} mm`).slice(0, 5).join(", ")}${probePlate.pockets.length > 5 ? "…" : ""}).` });
  const plates: Plate[] = [probePlate];
  if (s.nest) {
    const window = offset(board, s.clearance);
    plates.push({
      key: "nest", name: "Nest", thickness: s.nestT, z: nestBottom, outline,
      holes: [...corners], pockets: [],
      cutouts: [{ poly: window, depth: s.nestT, label: "board" }],
      texts: [],
    });
    if (nestBottom < s.probeT + 0.5) checks.push({ level: "error", text: `The nest would sit ${(s.probeT - nestBottom).toFixed(1)} mm into the probe plate. Use a thinner nest or longer probes.` });
  }
  const lid: Plate = {
    key: "lid", name: "Lid", thickness: s.lidT, z: lidBottom, outline,
    holes: [
      ...corners,
      ...fingers.map((at, i): Hole => ({ at, d: s.fingerHole, kind: "finger", label: `F${i + 1}` })),
      ...tooling.map((t): Hole => ({ at: t.f, d: t.dowel + 1, kind: "clear", label: "dowel clearance" })),
    ],
    pockets: [], cutouts: [], texts: [],
  };
  for (const p of lidSide) if (p.height > s.finger - 1) lid.cutouts.push({ poly: relief(p), depth: s.lidT, label: p.designator });
  if (lid.cutouts.length) checks.push({ level: "ok", text: `The lid gets ${lid.cutouts.length} cut-out${lid.cutouts.length === 1 ? "" : "s"} for parts taller than the ${s.finger} mm fingers (${lid.cutouts.map((c) => c.label).slice(0, 6).join(", ")}${lid.cutouts.length > 6 ? "…" : ""}).` });
  plates.push(lid);

  /* checks on the probes */
  if (!probes.length) checks.unshift({ level: "warn", text: `No test points on the ${s.side}. Click pads on the board to add probes, or probe the other side.` });
  for (let i = 0; i < probes.length; i++) for (let j = i + 1; j < probes.length; j++) {
    const d = dist(probes[i].at, probes[j].at);
    if (d < s.pitch) checks.push({ level: "error", text: `${probes[i].label} and ${probes[j].label} are ${d.toFixed(2)} mm apart; these probes need ${s.pitch} mm.`, key: probes[i].key });
  }
  const minPad = s.pitch >= 2.5 ? 1.0 : 0.8;
  for (const p of probes) {
    if (p.pad < minPad) checks.push({ level: "warn", text: `${p.label} is ${p.pad.toFixed(2)} mm across. Aim for ${minPad} mm or more so the tip lands reliably.`, key: p.key });
    if (p.via) checks.push({ level: "warn", text: `${p.label} is a via. Make sure it isn't tented on the ${s.side}, and use a crown or cup tip.`, key: p.key });
    const near = probeSide.find((q) => q.designator !== p.ref && boxDist(p.at, q.box) < 1);
    if (near) checks.push({ level: "warn", text: `${p.label} is within 1 mm of ${near.designator}. A slightly off tip may hit the part.`, key: p.key });
  }
  const here = new Set(detect(pcb, s.side).map((k) => probeOf(pcb, k)?.label));
  const other = detect(pcb, s.side === "top" ? "bottom" : "top").filter((k) => !here.has(probeOf(pcb, k)?.label)).length;
  if (other) checks.push({ level: "warn", text: `${other} test point${other === 1 ? " is" : "s are"} on the ${s.side === "top" ? "bottom" : "top"}, which this fixture can't reach.` });
  if (gap < 3) checks.push({ level: "warn", text: `The board sits only ${gap.toFixed(1)} mm above the probe plate. Through-hole leads usually stick out 1.5–2 mm.` });
  if (probes.length && !checks.some((c) => c.level !== "ok")) checks.push({ level: "ok", text: `${probes.length} probes, all at least ${s.pitch} mm apart and clear of parts.` });

  const standoffs = [
    ...(s.nest ? [{ label: "Probe plate → nest", length: nestBottom - s.probeT }] : []),
    { label: s.nest ? "Nest → lid (lid stop)" : "Probe plate → lid (lid stop)", length: lidBottom - (s.nest ? nestBottom + s.nestT : s.probeT) },
    { label: "Push fingers, below the lid", length: s.finger },
    ...(tooling.length ? [{ label: `Tooling dowels, ${tooling[0].dowel} mm (full depth of the probe plate)`, length: boardTop + 2 }] : []),
  ];

  return {
    size, probes, tooling, fingers, plates, checks, board, parts, toF, standoffs,
    z: { boardBottom, boardTop, lidBottom, nestBottom },
  };
}
