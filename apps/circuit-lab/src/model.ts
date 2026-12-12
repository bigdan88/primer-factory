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
export type Part = { id: string; k: Kind; x: number; y: number; rot: number; v: number; hz: number };
export type Wire = [string, string];
export type Design = {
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
      ? p.v / 1000 + " kΩ"
      : p.v + " " + devices[p.k][2];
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
