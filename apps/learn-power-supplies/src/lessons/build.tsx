import { defineLesson, type Param } from "@primer/kit";
import { acInlet, mosfet } from "../parts";
import { lineV, busV, sweep } from "../charger";

export const mainsControl: Param = {
  key: "line",
  label: "AC input",
  initial: "230 V",
  options: ["120 V", "230 V"],
  control: true,
};
export const input = defineLesson({
  id: "input",
  paramGroup: "charger",
  title: "Start with the AC inlet",
  summary:
    "We’ll build a 5 V phone charger from left to right. So far the board has just one part, the AC inlet. The scope shows the voltage between its two terminals. There’s no load yet, so no current flows.",
  bullets: [
    {
      icon: "wave",
      text: "Change the input. The labeled voltage is the RMS value. The sine wave reaches a higher peak and reverses direction each half-cycle.",
    },
    {
      icon: "hand",
      text: "Choose Add fuse below the board. Use Back to undo a step or Copper to see exactly where the leads land.",
    },
    {
      icon: "bolt",
      text: "This is a simulation. The diagrams omit safety and layout details required for real mains hardware.",
    },
  ],
  params: [mainsControl],
  codeLang: "js",
  code: `const rms = parseFloat("{{line}}");
const hz = rms === 120 ? 60 : 50;
const peak = rms * Math.SQRT2;
const volts = t => peak * Math.sin(2 * Math.PI * hz * t);
const amps = 0; // open circuit`,
  simulate: ({ params, running, t }) => {
    const peak = lineV(params) * Math.SQRT2,
      hz = lineV(params) === 120 ? 60 : 50;
    return {
      peak,
      hz,
      status: "Open circuit · " + peak.toFixed(1) + " V peak · " + hz + " Hz",
      cursor: running ? (t / sweep) % 1 : undefined,
    };
  },
  thumb: { prims: acInlet(0, 0) },
  scene: () => ({ prims: acInlet(0, 0) }),
  scope: ({ sim }) => ({
    title: "AC input · open circuit",
    axis: ["time →", (2000 / sim.hz).toFixed(1) + " ms · 2 cycles"],
    cursor: sim.cursor,
    traces: [
      {
        label: "AC in",
        unit: "V",
        color: "cyan",
        fn: (x) => sim.peak * Math.sin(4 * Math.PI * x),
        min: -340,
        max: 340,
      },
      { label: "Current", unit: "A", color: "amber", fn: () => 0, min: -1, max: 1 },
    ],
  }),
});

export const switching = defineLesson({
  id: "switch",
  paramGroup: "charger",
  title: "Pulse the DC bus",
  summary:
    "C1 gives us high-voltage DC. Add controller U1 and switch Q1 to chop it into pulses. For this test, a temporary resistor stands in for the transformer primary.",
  bullets: [
    {
      icon: "knob",
      text: "Widen each pulse. Q1 conducts longer, so the average voltage across the test load rises. The peak stays the same.",
    },
    { icon: "hand", text: "The next step replaces the test load with T1 and adds an isolated output." },
  ],
  params: [
    {
      key: "pulse",
      label: "Duty cycle",
      range: { min: 5, max: 80, step: 5 },
      initial: 25,
      control: true,
      display: (v) => v + "%",
    },
  ],
  codeLang: "js",
  code: `// Ideal switch and a temporary load
const Vbus = "{{line}}" === "230 V" ? 325 : 170;
const duty = {{pulse}} / 100;
const gate = t => (t * 100000) % 1 < duty;
const vLoad = t => gate(t) ? Vbus : 0;
const average = Vbus * duty;`,
  simulate: ({ params, running, t }) => {
    const bus = busV(params),
      duty = +params.pulse / 100;
    return {
      bus,
      duty,
      status: "Test load · " + (bus * duty).toFixed(1) + " V average · 100 kHz",
      cursor: running ? (t / sweep) % 1 : undefined,
    };
  },
  thumb: { prims: mosfet(0, 0) },
  scene: () => ({ prims: mosfet(0, 0) }),
  scope: ({ sim }) => {
    const gate = (x: number) => Number((x * 3) % 1 < sim.duty);
    return {
      title: "PWM · temporary load",
      cursor: sim.cursor,
      axis: ["time →", "30 µs · 3 cycles"],
      traces: [
        { label: "Gate", unit: "", color: "cyan", fn: gate, digits: 0 },
        { label: "Load", unit: "V", color: "green", fn: (x) => sim.bus * gate(x) },
        { label: "Average", unit: "V", color: "amber", fn: () => sim.bus * sim.duty, max: sim.bus },
      ],
    };
  },
});
