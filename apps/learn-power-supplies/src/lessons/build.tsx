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
export const dummyControl: Param = {
  key: "w",
  label: "Dummy load RT",
  initial: 10,
  options: [5, 10, 20],
  control: true,
  format: (v) => v + " W",
};
export const input = defineLesson({
  id: "input",
  paramGroup: "charger",
  title: "Start with the AC inlet",
  summary:
    "Start with a simulated resistor RT across the AC inlet. This dummy load stands in for the rest of the charger, so we can measure current before adding any electronics.",
  bullets: [
    {
      icon: "wave",
      text: "Double the load power. At the same RMS voltage the model halves RT, so current doubles. The two waves peak together.",
    },
    {
      icon: "hand",
      text: "Choose Probes, then select a scope line to locate it on the board or schematic.",
    },
    {
      icon: "bolt",
      text: "This is a simulation. The diagrams omit safety and layout details required for real mains hardware.",
    },
  ],
  params: [mainsControl, dummyControl],
  codeLang: "js",
  code: `const rms = parseFloat("{{line}}");
const hz = rms === 120 ? 60 : 50;
const peak = rms * Math.SQRT2;
const volts = t => peak * Math.sin(2 * Math.PI * hz * t);
const RT = rms ** 2 / {{w}}; // simulated resistor
const amps = t => volts(t) / RT;`,
  simulate: ({ params, running, t }) => {
    const peak = lineV(params) * Math.SQRT2,
      hz = lineV(params) === 120 ? 60 : 50;
    return {
      peak,
      hz,
      rt: lineV(params) ** 2 / +params.w,
      status:
        "RT " +
        (lineV(params) ** 2 / +params.w / 1000).toFixed(2) +
        " kΩ · " +
        ((1000 * +params.w) / lineV(params)).toFixed(1) +
        " mA RMS · " +
        hz +
        " Hz",
      cursor: running ? (t / sweep) % 1 : undefined,
    };
  },
  thumb: { prims: acInlet(0, 0) },
  scene: () => ({ prims: acInlet(0, 0) }),
  scope: ({ sim }) => ({
    title: "AC inlet and dummy load RT",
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
      {
        label: "RT current",
        unit: "mA",
        color: "amber",
        fn: (x) => (1000 * sim.peak * Math.sin(4 * Math.PI * x)) / sim.rt,
        min: -250,
        max: 250,
      },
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
    { ...dummyControl, label: "RT at full duty" },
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
const RT = Vbus ** 2 / {{w}};
const avgPower = {{w}} * duty;`,
  simulate: ({ params, running, t }) => {
    const bus = busV(params),
      duty = +params.pulse / 100;
    return {
      bus,
      duty,
      onCurrent: (+params.w * 1000) / bus,
      status: "RT · " + (bus * duty).toFixed(1) + " V average · " + (+params.w * duty).toFixed(2) + " W average",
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
        { label: "RT voltage", unit: "V", color: "green", fn: (x) => sim.bus * gate(x) },
        { label: "RT current", unit: "mA", color: "amber", fn: (x) => sim.onCurrent * gate(x), max: 120 },
        { label: "RT mean", unit: "V", color: "violet", fn: () => sim.bus * sim.duty, min: 0, max: sim.bus },
      ],
    };
  },
});
