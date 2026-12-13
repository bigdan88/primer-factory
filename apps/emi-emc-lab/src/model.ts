import type { Fixture } from "./fixture.ts";
import type { XY } from "../../pcb-design-lab/src/board.ts";

export const modes = ["Conducted", "Radiated", "Near field", "Immunity"] as const;
export type Mode = (typeof modes)[number];
export type Settings = {
  clock: number;
  duty: number;
  edge: number;
  amps: number;
  coupling: number;
  inputFilter: boolean;
  choke: boolean;
  yPair: boolean;
  snub: boolean;
  cable: number;
  ferrite: boolean;
  screen: boolean;
  probe: "H" | "E";
  height: number;
  point: XY;
  stress: "ESD" | "Burst";
  level: number;
  clamp: boolean;
  close: boolean;
  rc: boolean;
};
export const defaults: Settings = {
  clock: 400,
  duty: 40,
  edge: 6,
  amps: 2,
  coupling: 45,
  inputFilter: false,
  choke: false,
  yPair: false,
  snub: false,
  cable: 1.2,
  ferrite: false,
  screen: false,
  probe: "H",
  height: 3,
  point: [12, 20],
  stress: "ESD",
  level: 4,
  clamp: false,
  close: false,
  rc: false,
};
export const challenges: { title: string; mode: Mode; goal: string; tip: string; start?: Partial<Settings> }[] = [
  {
    title: "Quiet the input",
    mode: "Conducted",
    goal: "Bring the entire input spectrum below the dashed target. Start with the tallest peak.",
    tip: "The low-frequency peak is differential noise. Try an LC input filter, then check the high end for common-mode noise.",
  },
  {
    title: "Follow the return",
    mode: "Conducted",
    goal: "The input filter is already fitted. Reduce common-mode current without removing the filter.",
    tip: "Try the common-mode choke. The paired Y capacitors give high-frequency current a short local path to chassis.",
    start: { inputFilter: true, coupling: 96 },
  },
  {
    title: "Tame the switching loop",
    mode: "Radiated",
    goal: "Keep both the loop and the cable below the target. Compare wide and tight layouts.",
    tip: "Try a smaller switching loop and damp the ringing with an RC snubber. A cable ferrite targets a different path.",
  },
  {
    title: "Find the hot spot",
    mode: "Near field",
    goal: "Move the H probe to the strongest point inside the switching loop. Get within 1 dB of the modeled peak.",
    tip: "Follow the pulsing current through C2, S1 and D1. The center of this simplified loop is the strongest magnetic pickup.",
  },
  {
    title: "Protect the input",
    mode: "Immunity",
    goal: "Keep the disturbance at the logic pin below 1 V during the discharge. Keep the test at 4 kV or higher.",
    tip: "Fit a TVS clamp, move it to the entry point and filter the residual spike. Watch the peak at the logic pin.",
  },
  {
    title: "Survive a burst",
    mode: "Immunity",
    goal: "Suppress every pulse in the burst below 1 V. Keep the test level at 4 kV or higher.",
    tip: "A burst lasts longer than a single pulse. Look at how the pin recovers between events. Try the clamp, short return and RC filter together.",
    start: { stress: "Burst" },
  },
];
export type Sample = { x: number; a: number; b: number; value: number; limit: number; n: number };
export type Scan = {
  points: Sample[];
  unit: string;
  xUnit: string;
  labels: [string, string];
  peak: Sample;
  worst: Sample;
  mode: Mode;
};
const db = (v: number) => 20 * Math.log10(Math.max(1e-12, Math.abs(v)));
const mag = (v: number) => 10 ** (v / 20);
const pole = (f: number, fc: number) => 10 * Math.log10(1 + (f / fc) ** 2);
const resonant = (f: number, f0: number, q: number) => 1 / Math.hypot(1 - (f / f0) ** 2, f / (f0 * q));
const floor = -20;
const total = (a: number, b: number) => db(Math.hypot(mag(a), mag(b)));
export function band(mode: Mode, s: Settings): [number, number] {
  if (mode === "Immunity") return [0, s.stress === "ESD" ? 240 : 2100];
  if (mode === "Radiated") return [30, 300];
  return [0.15, mode === "Near field" ? 120 : 30];
}
export function measure(point: XY, s: Settings, fx: Fixture) {
  const [loop, sw, inductor] = fx.sites;
  const pick = ([x, y]: XY, r: number) =>
    1 / (1 + ((point[0] - x) ** 2 + (point[1] - y) ** 2 + (s.height ** 2 - 1)) / r ** 2);
  const main = s.probe === "E" ? pick(sw, 6) : pick(loop, 9);
  const other = s.probe === "E" ? pick(inductor, 7) * 0.19 : pick(inductor, 8) * 0.42;
  return { main, other, level: db(Math.hypot(main, other)) };
}
// Transfer functions below are editable teaching assumptions. They produce
// comparative spectra, not measured equipment or standards detector outputs.
function harmonic(n: number, s: Settings, mode: Mode, fx: Fixture, local: ReturnType<typeof measure>): Sample {
  const f = (n * s.clock) / 1000;
  const shape = Math.abs(Math.sin((Math.PI * n * s.duty) / 100));
  const drive = db(shape / 0.9510565163);
  const edgeLoss = pole(f, 350 / s.edge);
  const current = db(s.amps / 2);
  const ringing = db(resonant(f, 58, s.snub ? 0.8 : 4.6));
  const loopGain = db(Math.max(1, fx.poly.area) / 424.5);
  const lineFilter = s.inputFilter ? Math.max(-47, db(resonant(f, 0.085, 0.78))) : 0;
  const cmFilter = (s.choke ? Math.max(-25, -pole(f, 0.48)) : 0) + (s.yPair ? -pole(f, 2.9) : 0);
  const parasitic = db(s.coupling / 45);
  // Current pulse envelope scales as sin(nπD)/n. Displacement
  // current multiplies the voltage harmonics by 2πfC.
  const differential = 78 + drive - db(n) + current - edgeLoss + lineFilter;
  const common = 54 + drive + db(s.clock / 400) + parasitic - edgeLoss + cmFilter + db(resonant(f, 19, 3.4));
  let a = differential,
    b = common,
    limit = 60;
  if (mode === "Radiated") {
    const radiation = drive + db(s.clock / 400) - edgeLoss;
    const path = 75 / s.cable;
    const harness = db(Math.hypot(0.14, resonant(f, path, 5)));
    a = 45 + radiation + db(f / 58) + ringing + loopGain + current - (s.screen ? 14 : 0);
    b = 39 + radiation + harness + parasitic + cmFilter - (s.ferrite ? 16 : 0);
    limit = 43;
  } else if (mode === "Near field") {
    const source = drive - edgeLoss + db(s.clock / 400);
    a = source + db(local.main) + (s.probe === "E" ? ringing : current + loopGain * 0.4);
    b = source + db(local.other) + current - pole(f, 8);
    limit = Infinity;
  }
  const base = mode === "Near field" ? -85 : floor;
  return { x: f, n, a: Math.max(base, a), b: Math.max(base, b), value: Math.max(base, total(a, b)), limit };
}
function pulses(s: Settings): Sample[] {
  const burst = s.stress === "Burst",
    end = band("Immunity", s)[1];
  const dt = burst ? 1 : 0.2;
  let pin = 0;
  return Array.from({ length: Math.round(end / dt) + 1 }, (_, i) => {
    const x = i * dt,
      period = burst ? 390 : Infinity;
    const u = x - (burst ? 75 : 14);
    const t = u % period;
    const pulse =
      u < 0
        ? 0
        : burst
          ? (1 - Math.exp(-t / 4)) * Math.exp(-t / 49) * 1.33
          : (1 - Math.exp(-t / 0.85)) * Math.exp(-t / 16) * 1.23;
    const a = s.level * (burst ? 1.85 : 2.65) * pulse;
    // A clamp bounds the coupled disturbance, with extra transient
    // overshoot for a long return. The pin filter is a time-domain pole.
    const clamped = s.clamp ? Math.min(a, 1.22) + a * (s.close ? 0.045 : 0.39) : a;
    pin += (clamped - pin) * -Math.expm1(-dt / (s.rc ? 110 : 1.2));
    return { x, a, b: pin, value: pin, n: i, limit: 1 };
  });
}
export function scan(s: Settings, mode: Mode, fx: Fixture): Scan {
  const [lo, hi] = band(mode, s),
    local = measure(s.point, s, fx);
  const points: Sample[] = mode === "Immunity" ? pulses(s) : [];
  if (mode !== "Immunity") {
    for (let n = Math.ceil((lo * 1000) / s.clock); (n * s.clock) / 1000 <= hi; n++)
      points.push(harmonic(n, s, mode, fx, local));
  }
  const peak = points.reduce((a, b) => (a.value >= b.value ? a : b));
  const worst =
    mode === "Near field" ? peak : points.reduce((a, b) => (a.value - a.limit >= b.value - b.limit ? a : b));
  return {
    points,
    peak,
    worst,
    mode,
    unit: mode === "Immunity" ? "V" : mode === "Near field" ? "dB rel." : mode === "Radiated" ? "dBµV/m" : "dBµV",
    xUnit: mode === "Immunity" ? "ns" : "MHz",
    labels:
      mode === "Conducted"
        ? ["Differential", "Common"]
        : mode === "Radiated"
          ? ["Loop", "Cable"]
          : mode === "Near field"
            ? [s.probe === "E" ? "Switch node" : "Hot loop", "Inductor"]
            : ["Connector", "Logic pin"],
  };
}
export function nearDelta(s: Settings, fx: Fixture) {
  const point = fx.sites[s.probe === "E" ? 1 : 0];
  return Math.max(0, measure(point, s, fx).level - measure(s.point, s, fx).level);
}
export function solved(index: number, s: Settings, fx: Fixture, r: Scan) {
  const c = challenges[index];
  if (!c || c.mode !== r.mode) return false;
  if (r.mode === "Near field") return s.probe === "H" && nearDelta(s, fx) <= 1;
  if (r.mode === "Immunity" && (s.level < 4 || s.stress !== (c.start?.stress ?? "ESD"))) return false;
  return r.worst.value <= r.worst.limit && (index !== 1 || s.inputFilter);
}
export const fmt = (v: number) => Number(v.toPrecision(4)).toString();
export function csv(r: Scan, reference?: Scan) {
  const hold = new Map(reference?.points.map((p) => [p.x, p.value]));
  const readings = new Map(r.points.map((p) => [p.x, p]));
  const axis = [...new Set([...readings.keys(), ...hold.keys()])].sort((a, b) => a - b);
  const rows = axis.map((x) => {
    const p = readings.get(x);
    return [x, p?.a ?? "", p?.b ?? "", p?.value ?? "", p && Number.isFinite(p.limit) ? p.limit : "", hold.get(x) ?? ""];
  });
  return [
    [
      "Frequency or time (" + r.xUnit + ")",
      ...r.labels.map((l) => l + " (" + r.unit + ")"),
      "Live (" + r.unit + ")",
      "Exercise target",
      "Held at same x",
    ],
    ...rows,
  ]
    .map((row) => row.join(","))
    .join("\r\n");
}
