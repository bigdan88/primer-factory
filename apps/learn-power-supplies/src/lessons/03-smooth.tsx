import { defineLesson } from "@primer/kit";
import { chargerBoard, chargerLabels, chargerReadings } from "../boards";
import { at, frontEnd, MAINS, SLOW } from "../circuits";
import { capacitor } from "../parts";

const CAPS = [4.7, 10, 22, 47];
const WATTS = [5, 10, 20];

function model(cuF: number, watts: number, line: string) {
  const mains = MAINS[line === "120 V" ? "120 V 60 Hz" : "230 V 50 Hz"];
  const fe = frontEnd(mains, true, cuF * 1e-6, watts);
  const estimate = fe.iout / (2 * mains.hz * cuF * 1e-6);
  return { fe, estimate, hz: mains.hz };
}

export default defineLesson({
  id: "smooth",
  paramGroup: "charger",
  title: "Smooth it with a capacitor",
  summary:
    "Add C1 across the bridge output. Near each peak the bridge charges C1. Between peaks, C1 supplies dummy load RT and its voltage falls. That variation is ripple.",
  bullets: [
    { icon: "hand", text: <>Select C1 to change its size. Raise RT’s peak power to draw more current</> },
    { icon: "eye", text: <>Compare the voltage at C1 during and between peaks</> },
    { icon: "bolt", text: <>The mains current comes in short, tall spikes, only near the peaks</> },
  ],
  params: [
    { key: "bulk", label: "Capacitor", options: CAPS, initial: 22, control: true, format: (v) => `${v} µF` },
    { key: "w", label: "RT at peak", options: WATTS, initial: 10, control: true, format: (v) => `${v} W` },
  ],
  codeLang: "js",
  code: `// A reservoir capacitor after the bridge
const C = {{bulk}}e-6;          // farads
const P = {{w}};             // RT power at the peak
const I = P / ("{{line}}" === "120 V" ? 170 : 325);           // amps (roughly P / Vpk)

// near each peak: diodes on, mains refills C
// between peaks:  diodes off, C feeds the load alone

const hz = "{{line}}" === "120 V" ? 60 : 50;
const ripple = I / (2 * hz * C);   // volts, peak to peak`,
  simulate: ({ params, t, running }) => {
    const { fe, estimate, hz } = model(Number(params.bulk), Number(params.w), String(params.line));
    const x = running ? (t / (2 * SLOW)) % 1 : undefined;
    const iin = x === undefined ? 0 : at(fe.iin, x);
    const charging = Math.abs(iin) > fe.iout * 1.05;
    return {
      fe,
      x,
      charging,
      hz,
      half: (x === undefined || !charging ? 0 : iin > 0 ? 1 : -1) as 1 | -1 | 0,
      i: x === undefined ? 0 : Math.min(1, Math.abs(iin) / fe.ipk + 0.3),
      v: x === undefined ? fe.vmax : at(fe.vout, x),
      activeLine: x === undefined ? undefined : charging ? 5 : 6,
      status: running
        ? `${charging ? "Diodes ON: refilling" : "Diodes OFF: capacitor feeding the load"} · ${(x === undefined ? 0 : at(fe.vout, x)).toFixed(0)} V`
        : `Ripple ${fe.ripple.toFixed(1)} V · press ▶ to run`,
      console: [
        `formula: ripple ≈ ${(fe.iout * 1000).toFixed(0)} mA / (2 × ${hz} Hz × ${params.bulk} µF) = ${estimate.toFixed(1)} V`,
        `simulated: ${fe.vmin.toFixed(0)} V … ${fe.vmax.toFixed(0)} V → ripple ${fe.ripple.toFixed(1)} V`,
        `peak mains current: ${fe.ipk.toFixed(2)} A for a ${(fe.iout * 1000).toFixed(0)} mA average`,
      ],
    };
  },
  scene: ({ sim, params, t, cycle, running }) => {
    const r = chargerReadings(sim.fe, undefined, t, running);
    return {
      prims: [
        ...chargerBoard({
          bridge: true,
          bulk: true,
          testLoad: true,
          flyback: false,
          feedback: false,
          fe: sim.fe,
          t,
          running,
          tps: { TP1: r.TP1, I1: r.I1, TP2: r.TP2, I2: r.I2 },
          capText: `${params.bulk}µ`,
          loadText: `${params.w} W`,
          onBulk: () => cycle("bulk"),
          onLoad: () => cycle("w"),
        }),
        chargerLabels.bridge,
        chargerLabels.bulk,
        chargerLabels.load,
      ],
    };
  },
  thumb: { prims: capacitor(0, 0, 7, 20, "22µ", 0.6) },
  scope: ({ sim }) => {
    const fe = sim.fe;
    return {
      title: "Two mains cycles · " + sim.hz + " Hz",
      cursor: sim.x,
      axis: ["time →", (2000 / sim.hz).toFixed(1) + " ms · slowed down"],
      traces: [
        { tp: "TP1", label: "AC in", unit: "V", color: "coral", fn: (x) => at(fe.vin, x) },
        {
          tp: "TP2",
          label: "C1 voltage",
          unit: "V",
          color: "green",
          fn: (x) => at(fe.vout, x),
          min: fe.vpk * 0.55,
          max: fe.vpk * 1.02,
        },
        { tp: "I1", label: "Mains current", unit: "A", color: "amber", fn: (x) => at(fe.iin, x) },
        {
          tp: "I2",
          label: "C1 current",
          unit: "A",
          color: "cyan",
          fn: (x) => Math.abs(at(fe.iin, x)) - at(fe.vout, x) / fe.r,
        },
      ],
    };
  },
});
