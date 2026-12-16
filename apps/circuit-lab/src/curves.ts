import { isBjt, isFet, isP, isJfet, type Part } from "./model.ts";
import {
  diodeKnee,
  inductance,
  operatingResistance,
  passiveImpedance,
  operatingParams,
  type Params,
} from "./parameters.ts";
import { semiconductor } from "./semiconductors.ts";
import { pulseVoltage } from "./solver.ts";

// Isolated test conditions are shared between the reference and the draft.
// These sweep the local device equations, not the surrounding schematic.
export type Axis = { label: string; unit: string; log?: boolean };
type Read = (p: Part, m: Params | undefined, x: number) => number;
type Sweep = { title: string; note: string; x: Axis; y: Axis; min: number; max: number; read: Read };
const current = { label: "Current", unit: "A" };
const voltage = { label: "Voltage", unit: "V" };
const frequency = { label: "Frequency", unit: "Hz", log: true };
function pinCurrent(p: Part, m: Params | undefined, v: number[]) {
  let amps = 0;
  semiconductor(
    p,
    v,
    (a, b, offset, ...slopes) => {
      const i = slopes.reduce((i, g, n) => i + g * v[n], offset);
      if (a === 0) amps += i;
      if (b === 0) amps -= i;
    },
    false,
    m,
  );
  return amps;
}
function magnitude(p: Part, m: Params | undefined, hz: number) {
  const w = 2 * Math.PI * hz;
  const { r, x } = passiveImpedance(p, w, 0, m);
  const den = r * r + x * x;
  if (!den) return 1e-12;
  const g = r / den + (m?.shunt ? 1e-6 / m.shunt : 0);
  const b = (m?.strayC ?? 0) * 1e-12 * w - x / den;
  return 1 / Math.max(1e-12, Math.hypot(g, b));
}
function pairLimit(a?: number, b?: number, fallback = 1) {
  return Math.max(a ?? 0, b ?? 0) || fallback;
}
function definition(a: Part, b: Part, alt: boolean): Sweep {
  const k = b.k,
    A = operatingParams(a),
    B = operatingParams(b);
  const amps = pairLimit(A?.amp, B?.amp);
  if (k === "c" || (alt && (k === "r" || k === "l"))) {
    return {
      title: "Impedance magnitude",
      note: "Logarithmic axes. Small AC signal at zero DC bias. The bend near resonance comes from the interaction of inductance and capacitance.",
      x: frequency,
      y: { label: "Impedance", unit: "Ω", log: true },
      min: 10,
      max: 1e8,
      read: magnitude,
    };
  }
  if (k === "r")
    return {
      title: "Temperature drift",
      note: "Fixed body temperature. The coefficient is referenced to 25 °C. Tolerance is held at nominal.",
      x: { label: "Temperature", unit: "°C" },
      y: { label: "Resistance", unit: "Ω" },
      min: -40,
      max: 125,
      read: (p, m, x) => operatingResistance(p, m && { ...m, temp: x }),
    };
  if (k === "l")
    return {
      title: "Core saturation",
      note: "Incremental inductance under DC bias. The specified percentage drop occurs at the selected saturation current.",
      x: current,
      y: { label: "Inductance", unit: "H" },
      min: 0,
      max: pairLimit(A?.sat, B?.sat, amps) * 2,
      read: (p, m, x) => inductance(p, x, m),
    };
  if (k === "opamp")
    return {
      title: "Open-loop gain",
      note: "Small signal with no clipping or output load. The dominant pole is set by gain bandwidth divided by open-loop gain.",
      x: frequency,
      y: { label: "Gain", unit: "dB" },
      min: 1,
      max: 1e8,
      read: (p, m, x) => 20 * Math.log10(p.v / Math.hypot(1, m ? (x * p.v) / (m.gbw * 1e6) : 0)),
    };
  if (k === "comparator") {
    const extent = Math.max(Math.abs(a.v) + (A?.hyst ?? 0) / 2, Math.abs(b.v) + (B?.hyst ?? 0) / 2, 5) * 1.5;
    return {
      title: "Rising threshold",
      note: "Input difference swept upward on a 5 V supply. An open collector has a 10 kΩ pull-up. Delay is omitted from this static test.",
      x: { label: "IN+ minus IN−", unit: "V" },
      y: { label: "Output", unit: "V" },
      min: -extent / 1000,
      max: extent / 1000,
      read: (p, m, x) =>
        x * 1000 > p.v + (m?.hyst ?? 0) / 2
          ? 5 - (m && !m.oc ? m.hi : 0)
          : m?.oc
            ? m.lo + ((5 - m.lo) * m.series) / (10000 + m.series)
            : (m?.lo ?? 0),
    };
  }
  if (isBjt(k)) {
    const pair = k === "dnpn" || k === "dpnp",
      sign = isP(k) ? -1 : 1;
    const knee = pair ? 1.3 : 0.68,
      ce = pair ? 2 : 1;
    const near = Math.max(0, Math.min(A?.vbe ?? knee, B?.vbe ?? knee) - 0.09);
    const far = Math.max(A?.vbe ?? knee, B?.vbe ?? knee) + (pair ? 0.55 : 0.19);
    return {
      title: "Base drive",
      note:
        "Collector current magnitude at |VCE| = " +
        ce +
        " V. The knee begins conduction. The saturation region constrains current at this fixed voltage.",
      x: { label: "|VBE|", unit: "V" },
      y: { label: "|IC|", unit: "A" },
      min: near,
      max: far,
      read: (p, m, x) => Math.abs(pinCurrent(p, m, [sign * ce, 0, sign * x])),
    };
  }
  if (isFet(k)) {
    const sign = isP(k) ? -1 : 1,
      j = isJfet(k),
      vds = j ? 10 : 0.1;
    const extent = Math.max(Math.abs(a.v), Math.abs(b.v));
    const enhanced = k === "nmos" || k === "pmos";
    const xmax = enhanced ? Math.max(A?.drive ?? 0, B?.drive ?? 0, extent + 1) : extent * 1.25;
    const neg = enhanced ? sign < 0 : sign > 0;
    return {
      title: "Gate transfer",
      note:
        "Drain current magnitude with VDS fixed at " +
        sign * vds +
        " V. " +
        (enhanced ? "Threshold marks the start of conduction." : "This device conducts at zero gate bias."),
      x: { label: "VGS", unit: "V" },
      y: { label: "|ID|", unit: "A" },
      min: neg ? -xmax : 0,
      max: neg ? 0 : xmax,
      read: (p, m, x) => Math.abs(pinCurrent(p, m, [sign * vds, 0, x])) + (m?.shunt ? (vds * 1e-6) / m.shunt : 0),
    };
  }
  if (k === "photo")
    return {
      title: "Reverse photocurrent",
      note: "Reverse current magnitude at the selected light level. Dark current and the resistive leakage path contribute to the total.",
      x: { label: "Reverse bias", unit: "V" },
      y: current,
      min: 0,
      max: 10,
      read: (p, m, x) => p.v * 1e-6 + (m?.dark ?? 0) * 1e-9 + (m?.shunt ? (x * 1e-6) / m.shunt : 0),
    };
  if (k === "zener" || k === "tvs") {
    const max = k === "zener" ? Math.min(0.25, Math.max(0.05, (B?.reference ?? 0) * 0.0015)) : 5;
    return {
      title: "Breakdown slope",
      note: "Reverse junction voltage from the onset of breakdown. Leakage, pulse duration and heating are excluded.",
      x: current,
      y: { label: "Clamp", unit: "V" },
      min: 0,
      max,
      read: (p, m, x) => diodeKnee(p, m) + x * (m?.reverse ?? (k === "tvs" ? 0.5 : 5)),
    };
  }
  if (k === "ac" || k === "dc")
    return {
      title: "Loaded voltage",
      note:
        k === "ac"
          ? "Sine amplitude in RMS volts with a resistive load. DC bias and phase are omitted."
          : "Steady-state voltage under positive load current. The slope is the source resistance.",
      x: current,
      y: voltage,
      min: 0,
      max: Math.min(amps, Math.max(0.02, Math.abs(b.v) / (B?.series || 0.05))),
      read: (p, m, x) => p.v - x * (m?.series ?? 0.05),
    };
  if (k === "current")
    return {
      title: "Output resistance",
      note: "Terminal current versus voltage. The parallel resistance adds to the programmed current. Compliance limits are advisory.",
      x: voltage,
      y: current,
      min: 0,
      max: B?.volt || 20,
      read: (p, m, x) => operatingResistance(p, m) * 1e-3 + (m?.shunt ? (x * 1e-6) / m.shunt : 0),
    };
  if (k === "pulse")
    return {
      title: "Unloaded pulse",
      note: "Open-circuit voltage from time zero. This view samples the waveform independently of the circuit time step.",
      x: { label: "Time", unit: "s" },
      y: voltage,
      min: 0,
      max: Math.max(A?.delay ?? 0, B?.delay ?? 0) * 1e-6 + 1.5 / b.hz,
      read: (p, m, x) => pulseVoltage(p, x, m),
    };
  if (k === "lamp")
    return {
      title: "Filament warm-up",
      note: "Resistance after a step to constant nominal heating power. The circuit solver instead uses instantaneous electrical power.",
      x: { label: "Time", unit: "s" },
      y: { label: "Resistance", unit: "Ω" },
      min: 0,
      max: pairLimit(A?.tau, B?.tau, 30) * 0.005,
      read: (p, m, x) => (m ? p.v * (1 - (1 - m.cold / 100) * Math.exp((-x * 1000) / m.tau)) : p.v),
    };
  if (k === "triac" || k === "sw" || k === "pwm")
    return {
      title: "On-state drop",
      note: "Voltage across the conducting path at a fixed current. This isolated test assumes the device is fully on.",
      x: current,
      y: voltage,
      min: 0,
      max: amps,
      read: (_, m, x) => (m?.knee ?? 0) + x * (m?.series ?? (k === "triac" ? 0.05 : 0.02)),
    };
  return {
    title: k === "bridge" ? "Two-diode path" : "Forward characteristic",
    note:
      "Voltage from the onset of forward conduction. Uses the linear fit at the chosen current and excludes leakage." +
      (k === "bridge" ? " Two diodes conduct in series." : ""),
    x: current,
    y: { label: "Drop", unit: "V" },
    min: 0,
    max: Math.min(amps, Math.max((B?.reference ?? 0) * 0.001, k === "led" ? 0.025 : k === "signal" ? 0.03 : 1)),
    read: (p, m, x) => (k === "bridge" ? 2 : 1) * (diodeKnee(p, m) + x * (m?.series ?? (k === "signal" ? 2 : 0.1))),
  };
}
export function curve(a: Part, b: Part, alt = false) {
  const { title, note, x, y, min, max, read } = definition(a, b, alt);
  const count = 280;
  const input = Array.from({ length: count + 1 }, (_, i) =>
    x.log ? min * (max / min) ** (i / count) : min + ((max - min) * i) / count,
  );
  const sample = (p: Part) => {
    const m = operatingParams(p);
    return input.map((t) => read(p, m, t));
  };
  return { title, note, x, y, input, reference: sample(a), preview: sample(b) };
}
