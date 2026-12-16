import type { Kind, Part } from "./model.ts";

// Units here are the editor units. Convert once when building each equivalent
// circuit. These ranges are also the allow-list for saved projects and links.
export const fields = {
  series: ["Series resistance", "Ω", 0, 10000, "An internal resistance causes a voltage drop and dissipates power."],
  leadL: ["Lead inductance", "nH", 0, 1e6, "A series inductance opposes fast changes in current."],
  strayC: ["Parallel capacitance", "pF", 0, 1e8, "At high frequency a little current bypasses the part."],
  tcr: [
    "Temperature coefficient",
    "ppm/°C",
    -10000,
    10000,
    "The relative change in resistance or current per degree from 25 °C.",
  ],
  vtc: [
    "Junction drift",
    "mV/°C",
    -20,
    20,
    "Shift of the forward knee per degree from 25 °C at a fixed test current. This linear coefficient is an estimate.",
  ],
  temp: [
    "Body temperature",
    "°C",
    -55,
    200,
    "A fixed operating point. Thermal predictions do not feed back into this value.",
  ],
  shunt: [
    "Parallel resistance",
    "MΩ",
    0.000001,
    1e6,
    "A finite insulation resistance lets current pass even when the main path blocks.",
  ],
  initialV: [
    "Initial voltage",
    "V",
    -10000,
    10000,
    "Capacitor voltage just before the simulation starts. Choose Startup on the scope to see it.",
  ],
  initialI: ["Initial current", "A", -1000, 1000, "Winding current at startup, positive from pin 1 to pin 2."],
  polar: ["Polarized", "", 0, 1, "Flag negative voltage across the capacitor. Connect pin 1 toward the positive side."],
  sat: [
    "Saturation current",
    "A",
    0,
    1000,
    "Current at the specified fall in incremental inductance. Zero disables saturation.",
  ],
  satDrop: [
    "Inductance drop",
    "%",
    1,
    80,
    "Inductance lost at the stated saturation current. Check whether the part uses a 10%, 20% or 30% drop.",
  ],
  duty: ["High time", "%", 0, 100, "Percentage of the period occupied by the high level, including edges."],
  low: ["Low level", "V", -10000, 10000, "The pulse voltage during the rest of the cycle."],
  delay: ["Delay", "µs", 0, 1e8, "Time from startup to the first rising edge."],
  rise: ["Rise time", "µs", 0, 1e8, "Duration of the rising ramp. Shorter edges than a sample step are unresolved."],
  fall: ["Fall time", "µs", 0, 1e8, "Duration of the falling ramp. Shorter edges than a sample step are unresolved."],
  phase: ["Phase trim", "°", -360, 360, "Added to the source phase. Turn one source relative to another."],
  offset: ["DC bias trim", "V", -10000, 10000, "Additional DC bias on this sine wave."],
  ramp: ["Soft start", "ms", 0, 100000, "The source rises linearly from zero over this interval at startup."],
  cold: ["Cold / hot resistance", "%", 1, 100, "A cold filament draws more current before it heats up."],
  tau: ["Filament time constant", "ms", 0.01, 100000, "How quickly filament temperature responds to heating power."],
  lampW: [
    "Nominal lamp power",
    "W",
    0.001,
    1e5,
    "Steady heating at this power corresponds to the rated hot resistance.",
  ],
  trigger: [
    "Gate trigger voltage",
    "V",
    0.01,
    20,
    "External gate threshold relative to MT1. The automatic firing angle applies only with G open.",
  ],
  hold: [
    "Holding current",
    "mA",
    0,
    1000,
    "A latched TRIAC releases below this current when its gate drive is removed.",
  ],
  knee: ["On-state knee", "V", 0, 5, "Voltage lost across a conducting TRIAC before its resistive drop."],
  reference: [
    "Test current",
    "mA",
    0,
    100000,
    "At this current the piecewise line meets the displayed voltage. Zero uses the voltage as a knee.",
  ],
  reverse: [
    "Breakdown slope",
    "Ω",
    0.001,
    10000,
    "Dynamic resistance in breakdown. More current raises the clamped voltage.",
  ],
  forward: ["Forward knee", "V", 0.05, 5, "Voltage where the ordinary forward junction starts to conduct."],
  dark: ["Dark current", "nA", 0, 1e6, "Reverse current from cathode to anode with zero photocurrent."],
  vbe: ["Base junction knee", "V", 0.05, 4, "The base-emitter voltage where base current starts to flow."],
  rb: ["Base resistance", "Ω", 0.01, 1e6, "Resistance in series with the base-emitter junction."],
  vsat: ["Saturation knee", "V", 0, 5, "Residual collector-emitter drop before the slope resistance."],
  cin: [
    "Input capacitance",
    "pF",
    0,
    1e7,
    "Capacitance across the input junction. A resistive driver must charge this each transition.",
  ],
  cfb: ["Feedback capacitance", "pF", 0, 1e7, "Couples a changing output voltage back into the control terminal."],
  drive: [
    "Reference |VGS|",
    "V",
    0,
    50,
    "Gate drive magnitude at which on-resistance is specified. Use zero for a normally-on device.",
  ],
  bodyV: ["Body diode knee", "V", 0.05, 4, "Reverse conduction starts here, with a separate series resistance."],
  bodyR: ["Body diode slope", "Ω", 0.001, 1e4, "Dynamic resistance in series with the body diode."],
  idss: [
    "Zero-bias current",
    "mA",
    0.001,
    5000,
    "Saturation current at VGS = 0, used to set the JFET square-law coefficient.",
  ],
  bias: [
    "Input bias current",
    "nA",
    -1e6,
    1e6,
    "Constant current into each input. A source resistance converts bias current to an error.",
  ],
  iq: ["Quiescent current", "mA", 0, 1000, "Supply current from V+ to V− for one channel with no output load."],
  hi: ["Upper headroom", "V", 0, 10, "How far the highest internal output sits below V+."],
  lo: ["Lower headroom", "V", 0, 10, "How far the lowest internal output sits above V−."],
  vos: [
    "Input offset",
    "mV",
    -100,
    100,
    "A positive offset requires IN+ to rise this far above IN− to balance the inputs.",
  ],
  gbw: ["Gain bandwidth", "MHz", 0.0001, 1e4, "A single dominant pole at GBW divided by the open-loop gain."],
  slew: ["Slew rate", "V/µs", 0.00001, 1e5, "Maximum internal output change per microsecond in either direction."],
  oc: [
    "Open collector",
    "",
    0,
    1,
    "The low state sinks current. In the high state an external pull-up must supply current.",
  ],
  hyst: [
    "Hysteresis",
    "mV",
    0,
    5000,
    "The gap between the rising and falling thresholds, centered on the input offset.",
  ],
  delayNs: [
    "Propagation delay",
    "ns",
    0,
    1e7,
    "Decision delay quantized to the transient sample grid. Sub-step delays cannot be resolved.",
  ],
  volt: [
    "Voltage limit",
    "V",
    0,
    1e5,
    "Compare with the simulated voltage. This is a warning only. Zero disables this check.",
  ],
  amp: [
    "Current limit",
    "A",
    0,
    1e5,
    "Compare with the simulated current. This check does not clamp current. Zero disables it.",
  ],
  power: [
    "Dissipation limit",
    "W",
    0,
    1e5,
    "Check average modeled heating in the current scope window. Zero disables the check.",
  ],
  minSupply: ["Minimum supply", "V", 0, 1000, "Check V+ relative to V−. Zero disables the check."],
  gateMax: [
    "Maximum |VGS|",
    "V",
    0,
    500,
    "Warn if the absolute gate-to-source voltage exceeds this value. Zero disables the check.",
  ],
  spread: [
    "Value tolerance",
    "%",
    0,
    99,
    "Used for the primary value in Monte Carlo. A single waveform uses the nominal value.",
  ],
} as const;
export type Field = keyof typeof fields;
export type Params = Record<Field, number>;
export type Values = Partial<Params>;
export type Advanced = { enabled: boolean; preset?: string; nickname?: string; values: Values };

export const ratings: Field[] = ["volt", "amp", "power", "gateMax", "minSupply"];
const amp = { series: 5, hi: 1.4, lo: 0.05, bias: -20, iq: 0.4, minSupply: 3, volt: 32 };
const junction = { temp: 25, vtc: -2 };
const channel = { temp: 25, tcr: 4000 };
const bjt = { ...junction, vbe: 0.68, rb: 50, vsat: 0.1, series: 1, cin: 10, cfb: 4, volt: 40, amp: 0.2, power: 0.625 };
const pair = {
  ...bjt,
  vtc: -4,
  vbe: 1.25,
  rb: 200,
  vsat: 0.8,
  series: 0.3,
  cin: 300,
  cfb: 50,
  volt: 60,
  amp: 5,
  power: 2,
};
const fet = {
  ...channel,
  shunt: 100,
  series: 0.12,
  drive: 10,
  bodyV: 0.75,
  bodyR: 0.08,
  cin: 750,
  cfb: 100,
  strayC: 100,
  volt: 60,
  amp: 5,
  gateMax: 20,
};
const depletion = { ...fet, drive: 0, series: 20, cin: 120, cfb: 5, strayC: 10, volt: 200, amp: 0.2 };
const jf = { gateMax: 30, idss: 8, cin: 5, cfb: 2, forward: 0.68, rb: 10, volt: 30, power: 0.35 };
const diode = { ...junction, series: 0.15, reference: 0, strayC: 15, shunt: 50, volt: 100, amp: 1 };
const switchModel = { series: 0.04, shunt: 100, strayC: 10, volt: 30, amp: 1 };
export const defaults: Record<Kind, Values> = {
  connector: {},
  ac: { series: 0.6, phase: 0, offset: 0, amp: 1 },
  dc: { series: 0.2, ramp: 0, amp: 2 },
  current: { shunt: 1, tcr: 0, temp: 25, volt: 24, amp: 0 },
  pulse: { series: 50, low: 0, duty: 50, delay: 0, rise: 1, fall: 1, amp: 0.05 },
  r: { tcr: 100, temp: 25, leadL: 4, strayC: 0.2, spread: 5, volt: 200, power: 0.25 },
  c: { series: 0.08, leadL: 10, shunt: 10, initialV: 0, polar: 0, spread: 10, volt: 25, amp: 0 },
  l: { temp: 25, tcr: 3850, series: 0.15, sat: 1, satDrop: 20, strayC: 15, initialI: 0, spread: 10, amp: 0 },
  lamp: { cold: 10, tau: 30, lampW: 3, volt: 12 },
  sw: switchModel,
  pwm: { ...switchModel, ...channel, bodyV: 0.75, bodyR: 0.1, strayC: 100 },
  triac: { knee: 0.85, series: 0.05, hold: 10, trigger: 1.3, shunt: 10, volt: 600, amp: 8 },
  bridge: { ...diode, series: 0.18, strayC: 30 },
  diode,
  signal: { ...diode, series: 2, strayC: 4, amp: 0.15 },
  schottky: { ...diode, vtc: -1.2, series: 0.1, strayC: 100, shunt: 0.1, volt: 40 },
  led: { ...junction, series: 8, reference: 0, strayC: 30, shunt: 100, volt: 5, amp: 0.02 },
  photo: { dark: 2, strayC: 70, shunt: 500, forward: 0.65, series: 2, volt: 60, power: 0.2 },
  zener: { reverse: 5, reference: 0, forward: 0.7, series: 0.1, strayC: 70, shunt: 50, power: 0.5 },
  tvs: { reverse: 0.2, reference: 0, strayC: 500, shunt: 1, volt: 0 },
  npn: bjt,
  pnp: bjt,
  dnpn: pair,
  dpnp: pair,
  nmos: fet,
  pmos: fet,
  ndmos: depletion,
  pdmos: depletion,
  njfet: jf,
  pjfet: jf,
  opamp: { gbw: 1, slew: 0.5, vos: 1, ...amp },
  comparator: { oc: 0, hyst: 2, delayNs: 100, ...amp, hi: 0.1, lo: 0.15 },
};
export function keys(k: Kind) {
  return Object.keys(defaults[k]) as Field[];
}
const blank = Object.fromEntries(Object.keys(fields).map((k) => [k, 0])) as Params;
export function resolve(p: Part): Params | undefined {
  if (!p.advanced?.enabled) return;
  return { ...blank, ...defaults[p.k], ...p.advanced.values };
}

export function initialModel(p: Part): Advanced {
  const values = { ...defaults[p.k] };
  if (p.k === "c" || p.k === "l") values.series = p.lossR ?? values.series;
  if (values.spread !== undefined) values.spread = p.tolerance ?? values.spread;
  if (p.k === "lamp") {
    values.lampW = 144 / p.v;
  }
  if (p.k === "pulse") {
    // Start imported pulses at their existing timing, limiting only the
    // settings copied to the optional model. The original stays intact.
    const a = p.pulseShape;
    if (a) {
      values.low = a.low;
      values.duty = Math.min(100, (a.width + a.rise + a.fall) * p.hz * 100);
      values.delay = Math.min(1e8, a.delay * 1e6);
      values.rise = Math.min(1e8, a.rise * 1e6);
      values.fall = Math.min(1e8, a.fall * 1e6);
    } else values.delay = Math.min(1e8, 5e5 / p.hz);
  }
  return { enabled: true, values };
}

export function toggle(p: Part, on: boolean): Part {
  return { ...p, advanced: { ...(p.advanced ?? initialModel(p)), enabled: on } };
}
export function bounds(k: Kind, key: Field): [number, number] {
  const [, , lo, hi] = fields[key];
  return [key === "series" && k !== "c" && k !== "l" ? 0.001 : lo, hi];
}
export const binary = (key: Field) => key === "polar" || key === "oc";
const factor = (m: Params) => Math.max(0.01, 1 + m.tcr * 1e-6 * (m.temp - 25));
export const operatingResistance = (p: Part, m?: Params) => p.v * (m ? factor(m) : 1);
// Preserve the editable 25 °C values. Compute operating coefficients once
// per simulation and share them across all timesteps and the curve tracer.
export function operatingParams(p: Part) {
  const m = resolve(p);
  if (!m) return;
  if (m.vbe) m.vbe = Math.max(0.01, m.vbe + m.vtc * 0.001 * (m.temp - 25));
  if (m.series && m.tcr) m.series *= factor(m);
  return m;
}
export const diodeKnee = (p: Part, m?: Params) =>
  m
    ? Math.max(
        0,
        p.v +
          m.vtc * 0.001 * (m.temp - 25) -
          (m.reference / 1000) * (p.k === "zener" || p.k === "tvs" ? m.reverse : m.series),
      )
    : p.v;
export function inductance(p: Part, amps: number, m?: Params) {
  const ratio = m?.sat ? Math.abs(amps) / m.sat : 0;
  const drop = m?.satDrop ?? 20;
  return p.v * 1e-3 * (0.1 + 0.9 / (1 + (drop / (90 - drop)) * ratio ** 4));
}
// Series branch used by the AC solver and the isolated impedance curve.
// The shunt resistance and capacitance are separate parallel branches.
export function passiveImpedance(p: Part, w: number, current: number, m?: Params) {
  const r = p.k === "r" ? operatingResistance(p, m) : (m?.series ?? 0);
  const x =
    p.k === "l" ? w * inductance(p, current, m) : w * (m?.leadL ?? 0) * 1e-9 - (p.k === "c" ? 1 / (w * p.v * 1e-6) : 0);
  return { r, x };
}
export type Shunt = { a: number; b: number; cap: number; g: number };
export function shunts(p: Part, m?: Params): Shunt[] {
  if (!m || p.fault) return [];
  const out: Shunt[] = [];
  function add(a: number, b: number, cap: number, meg = 0) {
    if (cap || meg) out.push({ a, b, cap: cap * 1e-12, g: meg ? 1e-6 / meg : 0 });
  }
  if (p.k === "bridge") {
    for (const [a, b] of [
      [0, 2],
      [1, 2],
      [3, 0],
      [3, 1],
    ])
      add(a, b, m.strayC, m.shunt);
  } else {
    add(0, 1, m.strayC, m.shunt);
    add(2, 1, m.cin);
    add(2, 0, m.cfb);
  }
  return out;
}
export function description(k: Kind, key: Field) {
  const [label, unit, , , help] = fields[key];
  const names: Partial<Record<Field, string>> = {
    tcr:
      k === "l"
        ? "Winding TCR"
        : k === "current"
          ? "Current drift"
          : k === "r"
            ? "Temperature coefficient"
            : "On-resistance TCR",
    vtc:
      k === "npn" || k === "pnp" || k === "dpnp" || k === "dnpn"
        ? "VBE drift"
        : k === "bridge"
          ? "Drift per diode"
          : "Forward drift",
    series:
      k === "c"
        ? "ESR"
        : k === "l"
          ? "Winding DCR"
          : k === "sw"
            ? "Contact resistance"
            : k === "pwm" || ["nmos", "pmos", "ndmos", "pdmos"].includes(k)
              ? "On-resistance"
              : k === "opamp" || k === "comparator"
                ? "Output resistance"
                : ["npn", "pnp", "dnpn", "dpnp"].includes(k)
                  ? "Saturation slope"
                  : k === "triac"
                    ? "On-state slope"
                    : k === "bridge"
                      ? "Slope per diode"
                      : labelIfForward(k),
    shunt: ["nmos", "pmos", "ndmos", "pdmos"].includes(k)
      ? "Drain leakage R"
      : k === "c"
        ? "Leakage resistance"
        : k === "current"
          ? "Output resistance"
          : k === "sw" || k === "pwm" || k === "triac"
            ? "Off resistance"
            : "Shunt resistance",
    leadL: k === "c" ? "ESL" : "Lead inductance",
    cin: k.includes("np") || k === "pnp" || k === "dpnp" ? "Base–emitter C" : "Gate–source C",
    cfb: k.includes("np") || k === "pnp" || k === "dpnp" ? "Base–collector C" : "Gate–drain C",
    rb: k.endsWith("jfet") ? "Gate junction R" : "Base resistance",
    strayC:
      k === "bridge"
        ? "Junction C per diode"
        : ["nmos", "pmos", "ndmos", "pdmos"].includes(k)
          ? "Drain–source C"
          : k === "pwm"
            ? "Output capacitance"
            : k === "sw"
              ? "Contact capacitance"
              : ["r", "l"].includes(k)
                ? "Parallel capacitance"
                : "Junction capacitance",
    volt:
      k === "tvs"
        ? "Stand-off voltage"
        : k === "opamp" || k === "comparator"
          ? "Maximum supply"
          : k === "lamp"
            ? "Rated RMS voltage"
            : k === "current"
              ? "Compliance limit"
              : ["diode", "signal", "schottky", "photo", "bridge", "led"].includes(k)
                ? "Peak reverse voltage"
                : "Voltage limit",
    amp:
      k === "bridge" || k === "diode" || k === "schottky" || k === "signal"
        ? "Average forward limit"
        : k === "c"
          ? "Ripple current RMS"
          : k === "l" || k === "triac" || k === "ac"
            ? "RMS current limit"
            : "Current limit",
  };
  return { label: names[key] ?? label, unit, help };
}
function labelIfForward(k: Kind) {
  return ["ac", "dc", "pulse"].includes(k) ? "Source resistance" : "Forward slope";
}
