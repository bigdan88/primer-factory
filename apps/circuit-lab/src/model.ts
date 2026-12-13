export const devices = {
  ac: ["AC source", "V", "V RMS", 12, 1, 48, 0.5, "A sine wave. Its peak is √2 times the RMS setting."],
  dc: ["DC source", "V", "V", 12, 0.5, 48, 0.5, "Supplies a constant voltage. The marked end is positive."],
  r: ["Resistor", "R", "Ω", 100, 1, 100000, 1, "A higher resistance draws less current at the same voltage."],
  c: ["Capacitor", "C", "µF", 470, 0.1, 10000, 0.1, "Stores charge. More capacitance slows changes in voltage."],
  l: ["Inductor", "L", "mH", 10, 0.1, 500, 0.1, "Stores magnetic energy and opposes changes in current."],
  diode: ["Diode", "D", "V", 0.7, 0.1, 2, 0.05, "Conducts toward the bar when the forward drop is reached."],
  bridge: [
    "Bridge",
    "B",
    "V",
    0.7,
    0.1,
    2,
    0.05,
    "Four diodes route both halves of the AC wave to the same output polarity. Two conduct at a time.",
  ],
  triac: [
    "TRIAC",
    "Q",
    "°",
    90,
    0,
    180,
    1,
    "Fires after the chosen delay each AC half-cycle. It latches until current crosses zero. Wiring G overrides the delay with an external gate signal relative to MT1.",
  ],
  lamp: [
    "Lamp",
    "H",
    "Ω",
    48,
    2,
    1000,
    1,
    "A fixed-resistance lamp model. Compare average watts at different firing angles.",
  ],
  led: [
    "LED",
    "LED",
    "V",
    2,
    1,
    4,
    0.1,
    "A diode with a higher forward drop. Add a series resistor to set its current.",
  ],
  sw: ["Switch", "S", "", 1, 0, 1, 1, "Open the switch to interrupt a path, or close it to conduct."],
  pwm: [
    "PWM switch",
    "S",
    "%",
    40,
    0,
    100,
    1,
    "An idealized switch with a built-in clock. Duty sets the fraction of each period it conducts.",
  ],
  current: [
    "DC current",
    "I",
    "mA",
    10,
    -1000,
    1000,
    1,
    "A constant current, positive from terminal 1 to terminal 2. A return path is required.",
  ],
  pulse: [
    "Pulse",
    "V",
    "V",
    5,
    1,
    24,
    1,
    "Goes high during the second half of each period. Connect to G and MT1 for external triggering.",
  ],
} as const;
export type Kind = keyof typeof devices;
export type Fault = "open" | "short";
export type Part = {
  fault?: Fault;
  tolerance?: number;
  theta?: number;
  heatCapacity?: number;
  tempLimit?: number;
  lossR?: number;
  offset?: number;
  phase?: number;
  pulseShape?: { low: number; delay: number; rise: number; fall: number; width: number };
  id: string;
  k: Kind;
  x: number;
  y: number;
  rot: number;
  v: number;
  hz: number;
};
export type Wire = [string, string];
export type Channel = "input" | "output";
export type Probe = { kind: "V" | "ΔV" | "I" | "wire"; a: string; b?: string };
export type Design = {
  ground?: string;
  nodeLabels?: Record<string, string>;
  sweep?: { start: number; stop: number; points: number };
  probes?: Partial<Record<Channel, Probe>>;
  name: string;
  parts: Part[];
  wires: Wire[];
  input: string;
  output: string;
  focus: string;
  hint: string;
};
export type Point = { x: number; y: number };
export const point = (x: number, y: number) => ({ x, y });
export const pinNames = (k: Kind) =>
  k === "bridge" ? ["AC1", "AC2", "+", "−"] : k === "triac" ? ["MT2", "MT1", "G"] : ["1", "2"];
export function pins(p: Part) {
  const local =
    p.k === "bridge"
      ? [
          [-60, -40],
          [-60, 40],
          [60, -40],
          [60, 40],
        ]
      : p.k === "triac"
        ? [
            [-60, 0],
            [60, 0],
            [20, 40],
          ]
        : [
            [-60, 0],
            [60, 0],
          ];
  return local.map(([x, y], i) => {
    for (let j = 0; j < p.rot; j++) [x, y] = [-y, x];
    return { x: p.x + x, y: p.y + y, key: p.id + "." + i, name: pinNames(p.k)[i] };
  });
}
export const part = (
  k: Kind,
  id: string,
  x: number,
  y: number,
  rot = 0,
  v: number = devices[k][3],
  hz = k === "pwm" ? 1000 : 50,
): Part => ({ k, id, x, y, rot, v, hz });
export const caption = (p: Part) =>
  p.k === "sw"
    ? p.v
      ? "Closed"
      : "Open"
    : p.k === "r" && p.v >= 1000
      ? +(p.v / 1000).toPrecision(6) + " kΩ"
      : +p.v.toPrecision(6) + " " + devices[p.k][2];
const ac = part("ac", "V1", 120, 180, 1);
const dc = part("dc", "V1", 120, 180, 1);
const cap = part("c", "C1", 460, 180, 1, 220);
const load = part("r", "R1", 720, 180, 1, 100);
const lamp = part("lamp", "H1", 640, 180, 1);
const bus: Wire[] = [
  ["C1.0", "R1.0"],
  ["C1.1", "R1.1"],
];
const series = (id: string, out: string): Wire[] => [
  ["V1.0", id + ".0"],
  [id + ".1", out + ".0"],
  [out + ".1", "V1.1"],
];
export const examples: Design[] = [
  {
    name: "Full-wave power supply",
    parts: [ac, part("bridge", "B1", 300, 180), cap, load],
    input: "V1",
    output: "R1",
    focus: "C1",
    wires: [["V1.0", "B1.0"], ["V1.1", "B1.1"], ["B1.2", "C1.0"], ["B1.3", "C1.1"], ...bus],
    hint: "Increase C1 from 220 to 1,000 µF. Watch the valleys fill in as the capacitor supplies the load between peaks.",
  },
  {
    name: "TRIAC dimmer",
    parts: [ac, part("triac", "Q1", 380, 120), lamp],
    input: "V1",
    output: "H1",
    focus: "Q1",
    wires: series("Q1", "H1"),
    hint: "Move the firing angle toward 180°. Less of each half-cycle reaches the lamp. Compare the power at 30°, 90°, and 150°.",
  },
  {
    name: "Buck converter",
    parts: [
      dc,
      part("pwm", "S1", 220, 100),
      part("diode", "D1", 320, 180, 3),
      part("l", "L1", 420, 100),
      part("c", "C1", 500, 180, 1, 47),
      part("r", "R1", 720, 180, 1, 20),
    ],
    wires: [
      ["V1.0", "S1.0"],
      ["S1.1", "D1.1"],
      ["D1.1", "L1.0"],
      ["L1.1", "C1.0"],
      ...bus,
      ["D1.0", "C1.1"],
      ["D1.0", "V1.1"],
    ],
    input: "V1",
    output: "R1",
    focus: "S1",
    hint: "Raise the duty cycle to 70%. The inductor carries current through D1 while the switch is open. Plot L1 current to see the ramp.",
  },
  {
    name: "Half-wave rectifier",
    parts: [ac, part("diode", "D1", 360, 120), load],
    wires: series("D1", "R1"),
    input: "V1",
    output: "R1",
    focus: "D1",
    hint: "Raise the diode drop. Compare the blocked half-cycle with the full-wave supply, which uses both halves.",
  },
  {
    name: "RC low-pass filter",
    parts: [ac, part("r", "R1", 360, 120, 0, 1000), part("c", "C1", 640, 180, 1, 3.3)],
    wires: series("R1", "C1"),
    input: "V1",
    output: "C1",
    focus: "C1",
    hint: "Raise the source frequency above 50 Hz. Notice how the output shrinks and its peaks arrive later than the input peaks.",
  },
  {
    name: "LED and resistor",
    parts: [dc, part("r", "R1", 380, 120, 0, 560), part("led", "LED1", 640, 180, 1)],
    input: "V1",
    output: "LED1",
    focus: "R1",
    wires: series("R1", "LED1"),
    hint: "Switch the plot to current. Double R1 and compare the LED current before and after.",
  },
  {
    name: "Blank sheet",
    parts: [],
    wires: [],
    input: "",
    output: "",
    focus: "",
    hint: "Start with a source and a resistor. Connect both ends to form a loop. Choose a component for channel B to measure across it.",
  },
];

// Two-terminal ladders use the same connection pattern across filter experiments.
const pulse = part("pulse", "V1", 100, 180, 1, 5, 100);
const sine = part("ac", "V1", 100, 180, 1, 5, 200);
const two = (name: string, source: Part, a: Part, b: Part, hint: string): Design => ({
  name,
  parts: [source, { ...a, x: 360, y: 120 }, { ...b, x: 660, y: 180, rot: 1 }],
  wires: series(a.id, b.id),
  input: source.id,
  output: b.id,
  focus: a.id,
  hint,
});
const R = part("r", "R1", 0, 0, 0, 1000),
  R2 = { ...R, id: "R2" },
  C = part("c", "C1", 0, 0, 0, 1),
  L = part("l", "L1", 0, 0, 0, 50);
function ladder(name: string, source: Part, pieces: Part[], hint: string): Design {
  const parts = [
    source,
    ...pieces.map((p, i) => ({
      ...p,
      x: 240 + Math.round((460 * i) / (pieces.length - 1) / 20) * 20,
      y: p.rot ? 180 : 120,
    })),
  ];
  let top = "V1.0",
    bottom = "V1.1";
  const wires: Wire[] = [];
  for (const p of parts.slice(1)) {
    wires.push([top, p.id + ".0"]);
    if (p.rot) {
      wires.push([bottom, p.id + ".1"]);
      top = p.id + ".0";
      bottom = p.id + ".1";
    } else top = p.id + ".1";
  }
  return { name, parts, wires, input: "V1", output: pieces.at(-1)!.id, focus: pieces[0].id, hint };
}
const shunt = (p: Part, v = p.v) => ({ ...p, rot: 1, v });
const diode = part("diode", "D1", 0, 0);
const pwm = part("pwm", "S1", 0, 0, 0, 40, 1000);
const double: Design = {
  name: "Voltage doubler",
  input: "V1",
  output: "R1",
  focus: "C2",
  parts: [
    ac,
    part("c", "C1", 240, 100, 0, 470),
    part("diode", "D1", 360, 180, 3),
    part("diode", "D2", 480, 100),
    part("c", "C2", 580, 180, 1, 220),
    { ...load, v: 1000 },
  ],
  wires: [
    ["V1.0", "C1.0"],
    ["C1.1", "D1.1"],
    ["D1.1", "D2.0"],
    ["V1.1", "D1.0"],
    ["D1.0", "C2.1"],
    ["D2.1", "C2.0"],
    ["C2.0", "R1.0"],
    ["C2.1", "R1.1"],
  ],
  hint: "Enable Startup and show ten cycles. C1 lifts the next positive peak. C2 holds it between cycles.",
};
const boost: Design = {
  ...double,
  name: "Boost converter",
  parts: [
    dc,
    part("l", "L1", 240, 100, 0, 10),
    { ...pwm, x: 360, y: 180, rot: 1 },
    part("diode", "D2", 480, 100),
    part("c", "C2", 580, 180, 1, 47),
    { ...load, v: 60 },
  ],
  wires: double.wires.map(
    (w) => w.map((key) => key.replace("C1", "L1").replace("D1.0", "S1.1").replace("D1.1", "S1.0")) as Wire,
  ),
  focus: "S1",
  hint: "Probe the top of S1, then L1 current. When the switch opens the inductor lifts the switch node above the input.",
};
const gate: Design = {
  ...examples[1],
  name: "Externally gated TRIAC",
  parts: [ac, part("triac", "Q1", 380, 100), lamp, part("pulse", "V2", 380, 260, 2, 5, 100)],
  wires: [...examples[1].wires, ["V2.0", "Q1.2"], ["V2.1", "Q1.1"]],
  focus: "V2",
  hint: "V2 drives the gate. Compare its pulses with the lamp waveform, then change V2 from 100 to 50 Hz.",
};
export const groups: Record<string, Design[]> = {
  "Power conversion": [
    examples[0],
    examples[3],
    examples[2],
    boost,
    double,
    ladder(
      "Peak detector",
      sine,
      [diode, shunt(C, 10), shunt(R, 1000)],
      "Change the load and watch how quickly the held peak decays between cycles.",
    ),
    ladder(
      "CRC supply",
      ac,
      [diode, shunt(C, 220), { ...R, v: 22 }, shunt({ ...C, id: "C2" }, 220), shunt(R2, 220)],
      "Compare C1 and C2. More series resistance cuts ripple but sacrifices output voltage.",
    ),
  ],
  "DC essentials": [
    two(
      "Voltage divider",
      dc,
      R,
      R2,
      "Start with equal resistors. Double the upper resistance, then measure the output again.",
    ),
    ladder(
      "Loaded divider",
      dc,
      [R, shunt(R2), shunt({ ...R, id: "R3" }, 2000)],
      "R3 loads the divider. Raise its resistance to recover the unloaded output.",
    ),
    ladder(
      "Parallel branches",
      dc,
      [shunt(R, 120), shunt(R2, 240), shunt({ ...R, id: "R3" }, 480)],
      "Probe current on the wires between branches. Each resistor takes a share of the supply current.",
    ),
    two(
      "Lamp switch",
      dc,
      part("sw", "S1", 0, 0),
      lamp,
      "Open and close S1. Compare the switch voltage with lamp current.",
    ),
    examples[5],
    ladder(
      "Series LEDs",
      dc,
      [{ ...R, v: 470 }, part("led", "LED1", 0, 0), shunt(part("led", "LED2", 0, 0))],
      "Use a differential probe across both LEDs. Reduce the input until the current collapses.",
    ),
  ],
  "Filters & timing": [
    examples[4],
    two("RC high-pass filter", sine, C, R, "Compare high and low input frequencies. Look for a phase lead across R1."),
    two(
      "RC pulse integrator",
      pulse,
      { ...R, v: 4700 },
      C,
      "Increase R1 until the output can no longer follow the square input.",
    ),
    two(
      "Edge detector",
      pulse,
      { ...C, v: 0.1 },
      R,
      "Watch the output change sign at each pulse edge. Increase C1 to widen the spikes.",
    ),
    two(
      "RL current ramp",
      pulse,
      L,
      { ...R, v: 22 },
      "Plot current through L1. Compare the rise and fall times at different inductances.",
    ),
    two(
      "RL high-pass filter",
      sine,
      { ...R, v: 100 },
      L,
      "Raise the frequency. The inductor takes more of the source voltage.",
    ),
    ladder(
      "Two-stage RC",
      pulse,
      [R, shunt(C), R2, shunt({ ...C, id: "C2" })],
      "Compare C1 and C2 with the scope. The second stage smooths the first stage’s output and adds delay.",
    ),
    ladder(
      "Series resonance",
      { ...sine, hz: 225 },
      [L, { ...C, v: 10 }, shunt(R, 10)],
      "Sweep V1 near 225 Hz and look for the largest current. Increase R1 to damp the peak.",
    ),
    ladder(
      "π filter",
      { ...pulse, hz: 1000 },
      [{ ...R, v: 5 }, shunt(C, 22), { ...L, v: 10 }, shunt({ ...C, id: "C2" }, 22), shunt(R2, 100)],
      "Probe C1 and C2 together. Compare the ripple before and after the series inductor.",
    ),
  ],
  "Switching & shaping": [
    examples[1],
    gate,
    two("PWM lamp", dc, pwm, lamp, "Set 25%, 50% and 75% duty. Compare average power with RMS voltage."),
    ladder(
      "PWM to analog",
      dc,
      [pwm, shunt(R, 100), { ...R2, v: 1000 }, shunt(C, 1)],
      "The resistor pulls the switching node low. Increase C1 to smooth the pulse train into a DC level.",
    ),
    two(
      "Diode clipper",
      sine,
      R,
      diode,
      "The diode clamps positive peaks. The negative half passes through the resistor.",
    ),
    ladder(
      "LED limiter",
      sine,
      [{ ...R, v: 330 }, shunt(part("led", "LED1", 0, 0))],
      "Compare this higher forward voltage with the diode clipper. Plot LED current to find its conduction interval.",
    ),
  ],
  Workspace: [examples.at(-1)!],
};
export const library = Object.values(groups).flat();
export type Block = Pick<Design, "name" | "parts" | "wires" | "hint">;
function section(name: string, base: string, ids: string[], hint: string): Block {
  const d = library.find((o) => o.name === base)!;
  return {
    name,
    hint,
    parts: d.parts.filter((p) => ids.includes(p.id)),
    wires: d.wires.filter((w) => w.every((k) => ids.includes(k.split(".")[0]))),
  };
}
export const blocks: Block[] = [
  section("Bridge + reservoir", "Full-wave power supply", ["B1", "C1"], "AC to left pins · DC across C"),
  section("Voltage divider", "Voltage divider", ["R1", "R2"], "Input at R1 · output across R2"),
  section("RC low-pass", "RC low-pass filter", ["R1", "C1"], "Input at R · output across C"),
  section("RC high-pass", "RC high-pass filter", ["C1", "R1"], "Input at C · output across R"),
  section("π filter", "π filter", ["C1", "L1", "C2"], "C–L–C · shared return"),
  section("LED indicator", "LED and resistor", ["R1", "LED1"], "Series resistor + LED"),
  section("Lamp switch", "Lamp switch", ["S1", "H1"], "Switch + resistive lamp"),
  section("Buck stage", "Buck converter", ["S1", "D1", "L1", "C1"], "Feed S · return at diode anode"),
  section("Boost stage", "Boost converter", ["L1", "S1", "D2", "C2"], "Feed L · output across C"),
  section("Peak hold", "Peak detector", ["D1", "C1", "R1"], "Feed diode · C and load in parallel"),
  section("TRIAC + lamp", "TRIAC dimmer", ["Q1", "H1"], "Add an AC source across the pair"),
  section("PWM source", "PWM lamp", ["V1", "S1"], "12 V supply + clocked switch"),
];
export const partLimit = 48;
export const snap = (v: number) => Math.round(v / 20) * 20;

// Search outwards locally, independent of how far the user has panned.
// A position beyond the existing parts is always available on the open grid.
export function placement(existing: Part[], group: Part[], target: Point): Point {
  const cx = (Math.min(...group.map((p) => p.x)) + Math.max(...group.map((p) => p.x))) / 2;
  const cy = (Math.min(...group.map((p) => p.y)) + Math.max(...group.map((p) => p.y))) / 2;
  const x = snap(target.x - cx),
    y = snap(target.y - cy);
  const clear = (dx: number, dy: number) =>
    group.every((p) => existing.every((q) => Math.abs(dx + p.x - q.x) >= 160 || Math.abs(dy + p.y - q.y) >= 180));
  if (clear(x, y)) return { x, y };
  for (let radius = 20; ; radius += 20) {
    for (let diff = 0; diff <= radius; diff += 20) {
      for (const offset of diff ? [diff, -diff] : [0]) {
        for (const sign of [1, -1]) {
          if (clear(x + radius * sign, y + offset)) return { x: x + radius * sign, y: y + offset };
          if (clear(x + offset, y + radius * sign)) return { x: x + offset, y: y + radius * sign };
        }
      }
    }
  }
}
export function insertBlock(d: Design, b: Block, at?: Point): Design | undefined {
  if (!b.parts.length || d.parts.length + b.parts.length > partLimit) return;
  const left = Math.min(...b.parts.map((p) => p.x)),
    top = Math.min(...b.parts.map((p) => p.y));
  const used = new Set(d.parts.map((p) => p.id.toUpperCase())),
    ids = new Map<string, string>();
  const parts = b.parts.map((p) => {
    const prefix = devices[p.k][1];
    let i = 1;
    while (used.has(prefix + i)) i++;
    const id = prefix + i;
    used.add(id);
    ids.set(p.id, id);
    return { ...p, id, x: p.x - left, y: p.y - top };
  });
  const origin = placement(d.parts, parts, at ?? { x: 400, y: 180 });
  const wires = b.wires.map(
    (w) =>
      w.map((k) => {
        const [id, i] = k.split(".");
        return ids.get(id) + "." + i;
      }) as Wire,
  );
  return {
    ...d,
    parts: [...d.parts, ...parts.map((p) => ({ ...p, x: p.x + origin.x, y: p.y + origin.y }))],
    wires: [...d.wires, ...wires],
    input: d.probes?.input ? "" : d.input || parts[0].id,
    output: d.probes?.output ? "" : d.output || parts.at(-1)!.id,
    focus: parts[0].id,
  };
}
