/**
 * Power-electronics parts, drawn with the kit's iso primitives. Units are
 * millimetres. Circuits are laid out like their schematics: the positive rail
 * runs along the top (small y), the return along the bottom, and energy flows
 * left to right. Copper traces are decals on the board's top face, so parts
 * always sit on top of them.
 */
import { box, cyl, glow, line, type Decal, type Prim, type V3 } from "@primer/kit";

export const BT = 1.6; // board top

export const C = {
  pcb: "#2e6b55",
  copper: "#c9934a",
  hot: "#ffbf4d",
  hotReturn: "#7fd3ff",
  part: "#24252c",
  metal: "#c9ced6",
  capBody: "#2c447e",
  capTop: "#c7ccd4",
  tape: "#e7c14d",
  ferrite: "#5a5e68",
  copperWire: "#b8733a",
  ceramic: "#ece6d8",
  amber: "#ffb347",
  coral: "#ff7a4a",
  cyan: "#7fd8ff",
  white: "#ffffff",
};

export type XY = [number, number];
/** an axis-aligned trace from a to b, or a polyline through several points */
export type Path = XY[];

const TW = 1.8; // trace width

function segRects(path: Path, fill: string, w = TW, opacity?: number): Decal[] {
  const out: Decal[] = [];
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const x0 = Math.min(a[0], b[0]) - w / 2, y0 = Math.min(a[1], b[1]) - w / 2;
    out.push({ kind: "rect", at: [x0, y0], w: Math.abs(a[0] - b[0]) + w, d: Math.abs(a[1] - b[1]) + w, fill, opacity });
  }
  return out;
}

export interface BoardOpts {
  /** copper traces */
  traces: Path[];
  /** traces carrying current right now (drawn bright) */
  hot?: Path[];
  /** traces carrying return current (drawn in the second colour) */
  cold?: Path[];
  /** dashed isolation slot at this x */
  slot?: number;
  text?: Decal[];
}

/** The circuit board, with traces, hot paths and an optional isolation slot. */
export function board(x0: number, y0: number, w: number, d: number, o: BoardOpts): Prim[] {
  const top: Decal[] = [];
  for (const t of o.traces) top.push(...segRects(t, C.copper));
  for (const t of o.hot ?? []) top.push(...segRects(t, C.hot, TW + 0.5));
  for (const t of o.cold ?? []) top.push(...segRects(t, C.hotReturn, TW + 0.5));
  if (o.slot !== undefined) {
    for (let y = y0 + 1; y < y0 + d - 1; y += 4) top.push({ kind: "rect", at: [o.slot - 0.6, y], w: 1.2, d: 2.2, fill: "#10241c" });
  }
  top.push(...(o.text ?? []));
  return [box(x0, y0, 0, w, d, BT, C.pcb, { top })];
}

/** Silkscreen text on the board. */
export const silk = (at: XY, text: string, size = 2.4, axis: "x" | "y" = "x"): Decal => ({ kind: "text", at, text, size, color: "#e9f3ec", font: "mono", axis });

/* ---------- current flow ---------- */

function pathLength(p: Path) {
  let n = 0;
  for (let i = 1; i < p.length; i++) n += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return n;
}

function pointAt(p: Path, f: number): XY {
  let d = f * pathLength(p);
  for (let i = 1; i < p.length; i++) {
    const seg = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (d <= seg) {
      const k = seg ? d / seg : 0;
      return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k];
    }
    d -= seg;
  }
  return p[p.length - 1];
}

/**
 * A branch of the circuit: a copper path and the current in it over one
 * period. Every branch in a scene flows at once, each at its own rate, so you
 * see current split at a node, a capacitor charge and discharge, and an
 * inductor keep its current going while the switch changes.
 */
export interface Branch {
  id: string;
  /** one or more paths drawn in the direction of positive (conventional) current */
  paths: Path[];
  /** current at phase p in [0, 1), in amps */
  i: (p: number) => number;
  /** ms of animation per period of `i` */
  period: number;
  /** current that counts as "full speed" for this branch */
  ref: number;
  /** a capacitor branch: discharge (negative current) is shown in cyan */
  cap?: boolean;
}

const SPEED = 0.028; // mm per ms at full speed
const LIT = 0.04; // share of ref above which a trace lights up

/** Perceived flow rate in −1..1: square root, so small currents still crawl visibly. */
const rate = (b: Branch, i: number) => Math.sign(i) * Math.sqrt(Math.min(1.4, Math.abs(i) / Math.max(1e-9, b.ref)));

/**
 * How far the dots in a branch have travelled by time t: the integral of the
 * flow rate, so they speed up, slow down, stop and reverse with the current,
 * and the scene stays a pure function of t.
 */
function travelled(b: Branch, t: number) {
  const n = 160, T = b.period;
  let per = 0;
  const cum: number[] = [0];
  for (let k = 0; k < n; k++) { per += rate(b, b.i((k + 0.5) / n)) * (T / n); cum.push(per); }
  const cycles = Math.floor(t / T), f = (t - cycles * T) / T;
  const k = Math.min(n - 1, Math.floor(f * n));
  const part = cum[k] + (cum[k + 1] - cum[k]) * (f * n - k);
  return (cycles * per + part) * SPEED;
}

export interface FlowState {
  prims: Prim[];
  /** paths carrying current now (for the board's bright traces) */
  hot: Path[];
  /** capacitor paths discharging now */
  cold: Path[];
}

/** Dots and lit traces for every branch at time t (ms since Run). */
export function currents(branches: Branch[], t: number, running: boolean): FlowState {
  const out: FlowState = { prims: [], hot: [], cold: [] };
  if (!running) return out;
  for (const b of branches) {
    const i = b.i(((t / b.period) % 1 + 1) % 1);
    const r = rate(b, i);
    const lit = Math.abs(i) > LIT * b.ref;
    const cold = !!b.cap && i < 0;
    if (lit) (cold ? out.cold : out.hot).push(...b.paths);
    const d = travelled(b, t);
    b.paths.forEach((path, pi) => {
      const len = pathLength(path);
      const n = Math.max(2, Math.round(len / 8));
      for (let k = 0; k < n; k++) {
        const f = ((((k / n) * len + d) % len) + len) % len / len;
        const [x, y] = pointAt(path, f);
        out.prims.push({
          ...glow([x, y, BT + 1.2], 4.2, cold ? "#d6f6ff" : "#fff1bd", lit ? Math.min(1, 0.3 + 0.7 * Math.abs(r)) : 0),
          key: `${b.id}${pi}:${k}`,
        });
      }
    });
  }
  return out;
}

/**
 * A test point: a small loop of wire you would clip a probe to, tagged with
 * its name and live reading in the colour of its scope channel.
 */
export function testPoint(at: XY, name: string, what: string, tone: string, value?: string, dx = 10, dy = -18): Prim[] {
  return [
    cyl(at[0], at[1], BT, 0.9, 3.2, C.metal, { top: tone, key: `tp:${name}`, title: `${name}: ${what}` }),
    { type: "label", at: [at[0], at[1], BT + 3.2], text: name, detail: what, tone, value, dx, dy },
  ];
}

/** Trace stubs from a to b with a gap where a two-terminal part sits in the middle. */
export function leads(a: XY, b: XY, body = 7): Path[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const k = (len - body) / 2 / len;
  const m1: XY = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const m2: XY = [b[0] - (b[0] - a[0]) * k, b[1] - (b[1] - a[1]) * k];
  return [[a, m1], [m2, b]];
}

/* ---------- parts ---------- */

/** An axial diode lying on the board, from anode a to cathode b (axis-aligned). */
export function diode(a: XY, b: XY, on = 0, extra: { key?: string; title?: string } = {}): Prim[] {
  const alongX = a[1] === b[1];
  const dir = alongX ? Math.sign(b[0] - a[0]) : Math.sign(b[1] - a[1]);
  const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
  const L = 7, T = 2.6;
  const [w, d] = alongX ? [L, T] : [T, L];
  const x0 = cx - w / 2, y0 = cy - d / 2;
  // the silver band marks the cathode end
  const bandAt = (L / 2 - 1.8) * dir;
  const band: Decal = alongX
    ? { kind: "rect", at: [cx + bandAt - 0.5, y0], w: 1, d: T, fill: C.metal }
    : { kind: "rect", at: [x0, cy + bandAt - 0.5], w: T, d: 1, fill: C.metal };
  const out: Prim[] = [box(x0, y0, BT + 0.4, w, d, T, C.part, { top: [band], key: extra.key, title: extra.title ?? "Diode: current flows only from anode to cathode (towards the band)" })];
  out.push({ ...glow([cx, cy, BT + T + 0.8], 7, C.amber, on), key: extra.key ? `${extra.key}:g` : undefined });
  return out;
}

/** A TO-220 MOSFET standing on the board, centred at (x, y). */
export function mosfet(x: number, y: number, on = 0, name = "Q1", key = "Q"): Prim[] {
  return [
    box(x - 5, y - 1.4, BT, 10, 1.3, 15, C.metal, { key: `${key}:tab` }),
    box(x - 5, y - 0.1, BT, 10, 4.4, 9, C.part, { key, title: "MOSFET: the switch. The controller turns it fully on or fully off.", top: [{ kind: "text", at: [x, y + 2.3], text: name, size: 2.2, color: "#d8dbe4", font: "mono" }] }),
    { ...glow([x, y + 2, BT + 10.5], 9, C.amber, on), key: `${key}:g` },
  ];
}

/** A toroidal inductor: a copper-wound ring. `energy` 0..1 lights it up. */
export function inductor(x: number, y: number, energy = 0, key = "L"): Prim[] {
  return [
    cyl(x, y, BT, 6.5, 5, C.copperWire, { top: "#d38f50", key, title: "Inductor: stores energy in its magnetic field and resists changes in current." }),
    cyl(x, y, BT, 2.6, 5.05, "#2a2b31", { key: `${key}:hole` }),
    { ...glow([x, y, BT + 6], 13, C.amber, energy), key: `${key}:g` },
  ];
}

/** An electrolytic capacitor can. `charge` 0..1 shows how full it is. */
export function capacitor(x: number, y: number, r: number, h: number, value: string, charge = 0, key = "C"): Prim[] {
  return [
    cyl(x, y, BT, r, h, C.capBody, {
      top: C.capTop, key,
      title: "Capacitor: stores charge. Fills up when the voltage rises, gives it back when it falls.",
      decals: [{ kind: "text", at: [x, y + r * 0.35], text: value, size: Math.max(1.6, r * 0.42), color: "#2c3446", font: "mono", weight: 700 }],
    }),
    { ...glow([x, y, BT + h + 1], r * 1.7, C.cyan, charge * 0.85), key: `${key}:g` },
  ];
}

/** A battery pack standing in for any DC input. Terminals face right. */
export function battery(x: number, y: number, volts: string): Prim[] {
  return [
    box(x, y, BT, 14, 30, 10, "#30333b", {
      key: "bat",
      title: "DC input",
      top: [
        { kind: "rect", at: [x + 1.5, y + 1.5], w: 11, d: 5, fill: "#e5483a" },
        { kind: "text", at: [x + 7, y + 5.2], text: "+", size: 4, color: "#ffffff", weight: 700 },
        { kind: "text", at: [x + 7, y + 17], text: volts, size: 3, color: "#ffffff", font: "mono", weight: 700 },
        { kind: "text", at: [x + 7, y + 27], text: "−", size: 4, color: "#ffffff", weight: 700 },
      ],
    }),
  ];
}

/** A ceramic power resistor standing in for the load. `power` 0..1 heats it. */
export function load(x: number, y: number, ohms: string, power = 0, key = "R"): Prim[] {
  return [
    box(x - 3.5, y - 9, BT, 7, 18, 7, C.ceramic, { key, title: "The load: whatever the supply is powering.", top: [{ kind: "text", at: [x, y], text: ohms, size: 2.4, color: "#3a3a44", font: "mono", axis: "y", weight: 700 }] }),
    { ...glow([x, y, BT + 8], 12, C.coral, power * 0.9), key: `${key}:g` },
  ];
}

/** An IEC mains inlet hanging over the left edge, with a cord to the wall. */
export function acInlet(x: number, y: number): Prim[] {
  return [
    box(x - 14, y - 10, BT, 16, 20, 12, "#2a2b31", {
      key: "inlet", title: "Mains inlet: live and neutral come in here",
      top: [
        { kind: "text", at: [x - 6, y - 5], text: "AC IN", size: 2.4, color: "#d8dbe4", font: "mono" },
        { kind: "rect", at: [x - 9, y - 1.5], w: 1.2, d: 4, fill: "#0d0d10" },
        { kind: "rect", at: [x - 4, y - 1.5], w: 1.2, d: 4, fill: "#0d0d10" },
        { kind: "rect", at: [x - 6.8, y + 4], w: 1.6, d: 2, fill: "#0d0d10" },
      ],
    }),
    line([[x - 14, y, 6], [x - 24, y, 1.5], [x - 46, y + 6, 1.5]], "#1d1e24", { width: 3.4, key: "cord" }),
  ];
}

/** An E-core transformer with a taped bobbin, centred at (x, y). */
export function transformer(x: number, y: number, energy = 0, key = "T"): Prim[] {
  const core = C.ferrite;
  return [
    box(x - 8, y - 11, BT, 16, 22, 12, C.tape, { key: `${key}:bobbin`, title: "Flyback transformer: two windings on one core. Energy crosses the gap as magnetism, not as a wire." }),
    box(x - 10.5, y - 4, BT, 2.5, 8, 15, core, { key: `${key}:legL` }),
    box(x + 8, y - 4, BT, 2.5, 8, 15, core, { key: `${key}:legR` }),
    box(x - 10.5, y - 4, BT + 15, 21, 8, 2.6, core, { key: `${key}:yoke`, top: [{ kind: "text", at: [x, y + 1], text: "T1", size: 2.6, color: "#e4e6ec", font: "mono", weight: 700 }] }),
    { ...glow([x, y, BT + 18], 15, C.amber, energy), key: `${key}:g` },
  ];
}

/** A small surface-mount IC, e.g. the PWM controller. */
export function ic(x: number, y: number, text: string, on = 0, key = "U"): Prim[] {
  const pins: Decal[] = [];
  return [
    box(x - 4, y - 3, BT, 8, 6, 1.8, "#1f2026", { key, title: "PWM controller: decides when the switch turns on and off.", top: [...pins, { kind: "text", at: [x, y + 0.9], text, size: 1.8, color: "#d8dbe4", font: "mono" }] }),
    ...[-2.5, -0.8, 0.8, 2.5].flatMap((dx) => [
      box(x + dx - 0.35, y - 4, BT, 0.7, 1, 0.8, C.metal, { key: `${key}:p${dx}a` }),
      box(x + dx - 0.35, y + 3, BT, 0.7, 1, 0.8, C.metal, { key: `${key}:p${dx}b` }),
    ]),
    { ...glow([x, y, BT + 2.6], 5, C.cyan, on), key: `${key}:g` },
  ];
}

/** An optocoupler straddling the isolation slot. `light` 0..1 shows the LED inside. */
export function opto(x: number, y: number, light = 0): Prim[] {
  return [
    box(x - 4, y - 3, BT, 8, 6, 3.4, C.ceramic, { key: "opto", title: "Optocoupler: an LED and a light sensor in one package. It carries the feedback signal across the isolation gap as light.", top: [{ kind: "text", at: [x, y + 0.8], text: "OPTO", size: 1.7, color: "#3a3a44", font: "mono", weight: 700 }] }),
    { ...glow([x, y, BT + 4], 7, "#c39bff", light), key: "opto:g" },
  ];
}

/** A USB-A socket on the right edge, a cable and a phone being charged. */
export function usbAndPhone(x: number, y: number, charging = 0): Prim[] {
  const screen = charging > 0.01 ? "#7fd3ff" : "#2a3552";
  return [
    box(x - 4, y - 7, BT, 14, 14, 6.5, C.metal, { key: "usb", title: "USB output: 5 V for the phone", top: [{ kind: "rect", at: [x - 2, y - 5.5], w: 10, d: 11, fill: "#2b2f3d" }] }),
    line([[x + 10, y, 4], [x + 15, y, 1.5], [x + 22, y + 4, 1.5]], "#ecebe6", { width: 3, key: "cable" }),
    box(x + 22, y - 20, 0, 22, 44, 3.5, "#1c1f2b", {
      key: "phone", title: "The load: a phone drawing current to charge",
      top: [
        { kind: "rect", at: [x + 23.5, y - 17], w: 19, d: 36, fill: screen, opacity: 0.4 + charging * 0.6 },
        { kind: "text", at: [x + 33, y + 3], text: charging > 0.01 ? "⚡" : "", size: 7, color: "#ffffff" },
      ],
    }),
  ];
}

/** A tiny TL431-style reference (TO-92) that compares the output with its target. */
export function reference(x: number, y: number): Prim[] {
  return [cyl(x, y, BT, 2.4, 5, C.part, { key: "ref", title: "Voltage reference: compares the output with the target and drives the optocoupler's LED" })];
}

export const v3 = (p: XY, z = BT): V3 => [p[0], p[1], z];
