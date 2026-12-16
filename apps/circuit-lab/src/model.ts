import type { Advanced } from "./parameters.ts";
import { connectorLabel, connectorNames, connectorPins, connectorBox, spec, type Connector } from "./connectors.ts";
export const devices = {
  connector: [
    "Connector",
    "J",
    "",
    0,
    0,
    0,
    1,
    "Each pin is independent. Use a voltage probe on a pin or connect an external source and load. Plot B shows pin 1 relative to pin 2.",
  ],
  ac: ["AC source", "V", "V RMS", 12, 1, 48, 0.5, "A sine wave. Its peak is √2 times the RMS setting."],
  dc: ["DC source", "V", "V", 12, 0.5, 48, 0.5, "Supplies a constant voltage. The marked end is positive."],
  r: ["Resistor", "R", "Ω", 100, 1, 100000, 1, "A higher resistance draws less current at the same voltage."],
  c: ["Capacitor", "C", "µF", 470, 0.1, 10000, 0.1, "Stores charge. More capacitance slows changes in voltage."],
  l: ["Inductor", "L", "mH", 10, 0.1, 500, 0.1, "Stores magnetic energy and opposes changes in current."],
  opamp: [
    "Op-amp",
    "U",
    "V/V",
    10000,
    10,
    100000,
    10,
    "Wire V+ and V− to the supply rails. Negative feedback from OUT to IN− sets closed-loop gain. The output clips at the rails.",
  ],
  comparator: [
    "Comparator",
    "U",
    "mV",
    0,
    -100,
    100,
    1,
    "Drive OUT high when IN+ exceeds IN− plus the offset. V+ and V− power the push-pull output.",
  ],
  npn: [
    "NPN BJT",
    "Q",
    "β",
    100,
    5,
    500,
    1,
    "Current into B controls current from C to E. Add a base resistor. In saturation the load limits collector current.",
  ],
  pnp: [
    "PNP BJT",
    "Q",
    "β",
    100,
    5,
    500,
    1,
    "Connect E to the positive rail. Drawing current out of B turns on the path from E to C.",
  ],
  dnpn: [
    "NPN Darlington",
    "Q",
    "β",
    1000,
    100,
    5000,
    10,
    "Two NPN stages give high gain. The base needs about 1.3 V above the emitter.",
  ],
  dpnp: [
    "PNP Darlington",
    "Q",
    "β",
    1000,
    100,
    5000,
    10,
    "A high-side pair with high gain. Pull the base about 1.3 V below the emitter to turn it on.",
  ],
  nmos: [
    "N-MOSFET",
    "M",
    "V",
    2,
    0.2,
    8,
    0.1,
    "Raise gate voltage above source by more than the threshold to start conduction. The body diode conducts from S to D.",
  ],
  pmos: [
    "P-MOSFET",
    "M",
    "V",
    -2,
    -8,
    -0.2,
    0.1,
    "Pull the gate below the source. Conduction starts when VGS is more negative than the threshold. Body diode runs D to S.",
  ],
  ndmos: [
    "N depletion MOSFET",
    "M",
    "V",
    -2,
    -8,
    -0.2,
    0.1,
    "Normally on. Pull the gate below the source to pinch off the N channel. The gate is insulated.",
  ],
  pdmos: [
    "P depletion MOSFET",
    "M",
    "V",
    2,
    0.2,
    8,
    0.1,
    "Normally on. Raise the gate above the source to pinch off the P channel. The gate is insulated.",
  ],
  njfet: [
    "N-JFET",
    "J",
    "V",
    -3,
    -10,
    -0.5,
    0.1,
    "Conducts at zero gate bias. Reverse-bias the gate below the source to reduce drain current toward cutoff.",
  ],
  pjfet: [
    "P-JFET",
    "J",
    "V",
    3,
    0.5,
    10,
    0.1,
    "Conducts at zero gate bias. Raise the gate above the source to reduce channel current toward cutoff.",
  ],
  schottky: [
    "Schottky diode",
    "D",
    "V",
    0.3,
    0.1,
    1,
    0.05,
    "A low forward drop leaves more voltage for the load. Compare with the silicon rectifier at the same current.",
  ],
  signal: [
    "Signal diode",
    "D",
    "V",
    0.65,
    0.1,
    1.5,
    0.05,
    "A small-signal silicon diode for clippers and detectors. The model uses a 2 Ω series resistance.",
  ],
  zener: [
    "Zener diode",
    "D",
    "V",
    5.1,
    1.8,
    36,
    0.1,
    "Connect K to the positive side through a resistor. Reverse breakdown holds the node near the Zener voltage.",
  ],
  tvs: [
    "Bidirectional TVS",
    "D",
    "V",
    6,
    1,
    48,
    0.5,
    "Clamps excursions of either polarity above the breakdown magnitude. This model omits surge ratings and thermal failure.",
  ],
  photo: [
    "Photodiode",
    "D",
    "µA",
    50,
    0,
    1000,
    1,
    "Light produces current from K to A. Raise the photocurrent to simulate brighter light. A load resistor turns it into voltage.",
  ],
  diode: ["Silicon diode", "D", "V", 0.7, 0.1, 2, 0.05, "Conducts toward the bar when the forward drop is reached."],
  bridge: [
    "Full-wave bridge rectifier",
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
  connector?: Connector;
  advanced?: Advanced;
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
export const isAmp = (k: Kind) => k === "opamp" || k === "comparator";
export const isBjt = (k: Kind) => k === "npn" || k === "pnp" || k === "dnpn" || k === "dpnp";
export const isJfet = (k: Kind) => k === "njfet" || k === "pjfet";
export const isFet = (k: Kind) => isJfet(k) || k === "nmos" || k === "pmos" || k === "ndmos" || k === "pdmos";
export const isTransistor = (k: Kind) => isBjt(k) || isFet(k);
export const isP = (k: Kind) => k === "pnp" || k === "dpnp" || k === "pmos" || k === "pdmos" || k === "pjfet";
export const isSpecialDiode = (k: Kind) =>
  k === "schottky" || k === "signal" || k === "zener" || k === "tvs" || k === "photo";
export const isDiode = (k: Kind) => isSpecialDiode(k) || k === "diode" || k === "led";
export const isControlled = (k: Kind) => isTransistor(k) || isAmp(k) || isSpecialDiode(k);
export const pinNames = (k: Kind) =>
  isBjt(k)
    ? ["C", "E", "B"]
    : isFet(k)
      ? ["D", "S", "G"]
      : isAmp(k)
        ? ["OUT", "V−", "IN+", "IN−", "V+"]
        : k === "bridge"
          ? ["AC1", "AC2", "+", "−"]
          : k === "triac"
            ? ["MT2", "MT1", "G"]
            : k === "tvs"
              ? ["1", "2"]
              : isDiode(k)
                ? ["A", "K"]
                : ["1", "2"];
export const terminalNames = (p: Part) => (p.k === "connector" ? connectorNames(spec(p)) : pinNames(p.k));
export function pins(p: Part) {
  const names = terminalNames(p);
  const local =
    p.k === "connector"
      ? connectorPins(spec(p))
      : isTransistor(p.k)
        ? [
            [60, -40],
            [60, 40],
            [-60, 0],
          ]
        : isAmp(p.k)
          ? [
              [60, 0],
              [0, 60],
              [-60, -20],
              [-60, 20],
              [0, -60],
            ]
          : p.k === "bridge"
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
    return { x: p.x + x, y: p.y + y, key: p.id + "." + i, name: names[i] };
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
  p.k === "connector"
    ? connectorLabel(spec(p))
    : p.k === "sw"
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
// The same load and drive make complementary devices easy to compare.
function switchDemo(k: Kind, name: string, hint: string): Design {
  const high = isP(k),
    depletion = isJfet(k) || k === "ndmos" || k === "pdmos";
  const gate = part("pulse", "V1", high ? 720 : 80, 240, 1, high ? (depletion ? 16 : 12) : depletion ? 0 : 5, 100);
  if (depletion) gate.pulseShape = { low: high ? 12 : -4, delay: 0, rise: 0, fall: 0, width: 0.005 };
  const id = devices[k][1] + "1";
  const driver = part(k, id, high ? 400 : 380, 180, high ? 2 : 0);
  const supply = part("dc", "V2", high ? 80 : 720, 200, 1, 12);
  const resistor = part("r", "R1", high ? 580 : 220, 180, high ? 2 : 0, isBjt(k) ? 2200 : 1000);
  const drain = part("r", "R2", high ? 200 : 560, high ? 220 : 140, 2, isJfet(k) ? 1000 : 100);
  return {
    name,
    hint,
    input: "V1",
    output: "R2",
    focus: id,
    ground: "V1.1",
    parts: [gate, resistor, driver, drain, supply],
    wires: [
      ["V1.0", "R1.0"],
      ["R1.1", id + ".2"],
      ["V1.1", high ? "V2.1" : id + ".1"],
      ...((high
        ? [
            [id + ".1", "V2.0"],
            [id + ".0", "R2.0"],
            ["R2.1", "V2.1"],
          ]
        : [
            [id + ".1", "V2.1"],
            [id + ".0", "R2.1"],
            ["R2.0", "V2.0"],
          ]) as Wire[]),
    ],
  };
}
function amplifier(kind: "gain" | "buffer" | "compare"): Design {
  const compare = kind === "compare";
  const input = { ...part("ac", "V1", 80, 200, 1, 1, 100), offset: 2 };
  const rail = part("dc", "V2", 720, 160, 1, 12);
  const u = part(compare ? "comparator" : "opamp", "U1", 380, 160);
  const parts = [input, u, rail];
  const wires: Wire[] = [
    ["V1.0", "U1.2"],
    ["U1.4", "V2.0"],
    ["U1.1", "V2.1"],
    ["V1.1", "U1.1"],
  ];
  if (compare) {
    parts.push(part("dc", "V3", 220, 240, 1, 2), part("r", "R1", 540, 220, 1, 10000));
    wires.push(["V3.0", "U1.3"], ["V3.1", "V1.1"], ["U1.0", "R1.0"], ["R1.1", "V2.1"]);
  } else if (kind === "gain") {
    parts.push(part("r", "R1", 540, 280, 0, 10000), part("r", "R2", 260, 280, 0, 10000));
    wires.push(["U1.0", "R1.1"], ["U1.3", "R2.1"], ["R1.0", "R2.1"], ["R2.0", "V1.1"]);
  } else wires.push(["U1.0", "U1.3"]);
  return {
    name: compare ? "Comparator threshold" : kind === "gain" ? "Non-inverting op-amp" : "Op-amp voltage follower",
    parts,
    wires,
    input: "V1",
    output: "U1",
    focus: compare ? "V3" : kind === "gain" ? "R1" : "U1",
    ground: "V1.1",
    hint: compare
      ? "Channel B goes high when the sine wave crosses the V3 reference. Move V3 and watch the duty cycle change."
      : kind === "gain"
        ? "Gain is about 1 + R1 / R2. Increase R1 from 10 kΩ to 30 kΩ and watch the top of the wave clip at the 12 V rail."
        : "OUT feeds IN− directly. Increase the input until the output runs out of supply voltage.",
  };
}
function clampDemo(k: Kind, name: string, hint: string): Design {
  const z = k === "zener",
    sensor = k === "photo",
    flipped = z || sensor;
  const source = part(z || sensor ? "dc" : "ac", "V1", 100, 180, 1, sensor ? 5 : 12);
  return {
    name,
    hint,
    parts: [
      source,
      part("r", "R1", 300, 120, 0, sensor ? 47000 : 1000),
      part(k, "D1", 540, 180, flipped ? 3 : 1),
      part("r", "R2", 720, 180, 1, sensor ? 100000 : 10000),
    ],
    wires: [
      ["V1.0", "R1.0"],
      ["R1.1", "D1." + (flipped ? 1 : 0)],
      ["D1." + (flipped ? 1 : 0), "R2.0"],
      ["V1.1", "D1." + (flipped ? 0 : 1)],
      ["D1." + (flipped ? 0 : 1), "R2.1"],
    ],
    input: "V1",
    output: "R2",
    focus: "D1",
  };
}
export const groups: Record<string, Design[]> = {
  "Power conversion": [
    examples[0],
    examples[3],
    {
      name: "Full-wave bridge rectifier",
      parts: [ac, part("bridge", "B1", 360, 180), load],
      wires: [
        ["V1.0", "B1.0"],
        ["V1.1", "B1.1"],
        ["B1.2", "R1.0"],
        ["B1.3", "R1.1"],
      ],
      input: "V1",
      output: "R1",
      focus: "B1",
      hint: "Two diodes conduct each half-cycle. Compare the 100 Hz output with the half-wave rectifier at the same 50 Hz input.",
    },
    {
      name: "Center-tapped full-wave rectifier",
      parts: [
        { ...ac, x: 100 },
        { ...ac, x: 700, id: "V2", phase: 180 },
        part("diode", "D1", 260, 120),
        part("diode", "D2", 540, 120, 2),
        { ...load, x: 400 },
      ],
      wires: [
        ["V1.0", "D1.0"],
        ["D1.1", "R1.0"],
        ["V2.0", "D2.0"],
        ["D2.1", "R1.0"],
        ["V1.1", "R1.1"],
        ["V2.1", "R1.1"],
      ],
      input: "V1",
      output: "R1",
      focus: "D2",
      hint: "V1 and V2 stand in for two 12 V windings 180° apart with a shared center tap. Probe D1 and D2 current. Only one diode conducts per half-cycle.",
    },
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
  "Op-amps & comparators": [amplifier("gain"), amplifier("buffer"), amplifier("compare")],
  Transistors: [
    switchDemo(
      "npn",
      "NPN low-side switch",
      "Probe base and collector current. Raise R1 to see the BJT leave saturation as the drive gets weaker.",
    ),
    switchDemo(
      "pnp",
      "PNP high-side switch",
      "The PNP turns on when the drive goes low. Follow current from the emitter to the load.",
    ),
    switchDemo(
      "nmos",
      "N-MOSFET gate drive",
      "Raise the gate threshold past the 5 V pulse level. The load loses power as the available overdrive shrinks.",
    ),
    switchDemo(
      "pmos",
      "P-MOSFET high-side switch",
      "Compare the gate voltage with the 12 V source. The P-channel device supplies the load when the gate goes low.",
    ),
    switchDemo(
      "njfet",
      "N-JFET cutoff",
      "A 0 V gate leaves this channel on. The −4 V pulse cuts it off. Lower the cutoff setting to −6 V and compare.",
    ),
    switchDemo(
      "pjfet",
      "P-JFET cutoff",
      "The source sits at 12 V. At 16 V the gate is 4 V above it, pinching the channel off.",
    ),
    switchDemo(
      "ndmos",
      "Depletion MOSFET",
      "Compare the N depletion device with the enhancement MOSFET. At zero gate bias this channel already conducts.",
    ),
  ],
  "Diode types": [
    clampDemo(
      "zener",
      "Zener regulator",
      "The cathode is positive. Lower V1 below the Zener voltage to see regulation stop. Probe D1 current.",
    ),
    clampDemo(
      "signal",
      "Signal diode limiter",
      "A forward-biased signal diode clips one side of the sine wave. Use Reverse polarity to clip the opposite side.",
    ),
    clampDemo(
      "tvs",
      "Bidirectional TVS clamp",
      "Both polarities are limited. Change the breakdown voltage and compare the clipped peaks.",
    ),
    clampDemo(
      "photo",
      "Photodiode sensor",
      "Increase the photocurrent. Light draws current through R1 and lowers the output at the cathode.",
    ),
    two(
      "Schottky rectifier",
      ac,
      part("schottky", "D1", 0, 0),
      load,
      "Compare the peak with the silicon half-wave rectifier. The smaller forward drop preserves more voltage.",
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
  section("Full-wave + reservoir", "Full-wave power supply", ["B1", "C1"], "AC to left pins · DC across C"),
  section("Half-wave rectifier", "Half-wave rectifier", ["D1", "R1"], "One silicon diode + load · AC at A and return"),
  section("Full-wave rectifier", "Full-wave bridge rectifier", ["B1", "R1"], "Four diodes + load · both halves"),
  section(
    "Center-tapped rectifier",
    "Center-tapped full-wave rectifier",
    ["D1", "D2", "R1"],
    "Opposite AC phases · tap at load return",
  ),
  section("NPN driver", "NPN low-side switch", ["R1", "Q1", "R2"], "Base resistor, transistor and load"),
  section("MOSFET driver", "N-MOSFET gate drive", ["R1", "M1", "R2"], "Gate resistor, N-channel switch and load"),
  section("Op-amp gain stage", "Non-inverting op-amp", ["U1", "R1", "R2"], "Wire IN+, both rails and R2 return"),
  section("Zener regulator", "Zener regulator", ["R1", "D1", "R2"], "Feed R1 · output at K"),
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
// Rotation alone moves the wires with the device. For an electrical reversal
// keep each wire, label and probe at its existing schematic position.
export function reverseDiode(d: Design, id: string): Design {
  const p = d.parts.find((o) => o.id === id);
  if (!p || !isDiode(p.k) || p.k === "tvs") return d;
  const flip = (key: string) => (key === id + ".0" ? id + ".1" : key === id + ".1" ? id + ".0" : key);
  const next: Design = {
    ...d,
    parts: d.parts.map((o) => (o === p ? { ...o, rot: (o.rot + 2) % 4 } : o)),
    wires: d.wires.map(([a, b]) => [flip(a), flip(b)]),
  };
  if (d.ground) next.ground = flip(d.ground);
  if (d.nodeLabels) next.nodeLabels = Object.fromEntries(Object.entries(d.nodeLabels).map(([k, v]) => [flip(k), v]));
  if (d.probes) {
    next.probes = { ...d.probes };
    for (const channel of ["input", "output"] as const) {
      const probe = d.probes[channel];
      if (probe) next.probes[channel] = { ...probe, a: flip(probe.a), ...(probe.b ? { b: flip(probe.b) } : {}) };
    }
  }
  return next;
}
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
    group.every((p) =>
      existing.every((q) => {
        const a = p.k === "connector" ? connectorBox(p) : { x: 60, y: 60 },
          b = q.k === "connector" ? connectorBox(q) : { x: 60, y: 60 };
        return Math.abs(dx + p.x - q.x) >= a.x + b.x + 40 || Math.abs(dy + p.y - q.y) >= a.y + b.y + 60;
      }),
    );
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
