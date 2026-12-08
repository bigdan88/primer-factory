import { defineLesson } from "@primer/kit";
import { chargerBoard, chargerLabels, chargerReadings } from "../boards";
import { at, frontEnd, MAINS, SLOW } from "../circuits";
import { capacitor } from "../parts";

const CAPS = [4.7, 10, 22, 47];
const WATTS = [5, 10, 20];
const mains = MAINS["230 V 50 Hz"];

function model(cuF: number, watts: number) {
  const fe = frontEnd(mains, true, cuF * 1e-6, watts);
  const estimate = fe.iout / (2 * mains.hz * cuF * 1e-6);
  return { fe, estimate };
}

export default defineLesson({
  id: "smooth",
  title: "Smooth it with a capacitor",
  summary:
    "A capacitor across the output acts like a water tank. Near each peak the diodes top it up; the rest of the time it feeds the load on its own and its voltage sags. That sag is the ripple. A bigger tank, or a lighter load, means less ripple.",
  bullets: [
    { icon: "hand", text: <>Click the capacitor to change its size, or the load to draw more power</> },
    { icon: "eye", text: <>Amber traces carry current from the mains; the capacitor's trace turns cyan while it feeds the load</> },
    { icon: "bolt", text: <>The mains current comes in short, tall spikes, only near the peaks</> },
  ],
  params: [
    { key: "c", label: "Capacitor", options: CAPS, initial: 10, control: true, format: (v) => `${v} µF` },
    { key: "w", label: "Load", options: WATTS, initial: 10, control: true, format: (v) => `${v} W` },
  ],
  codeLang: "js",
  code: `// A reservoir capacitor after the bridge
const C = {{c}}e-6;          // farads
const P = {{w}};             // watts drawn by the load
const I = P / 325;           // amps (roughly P / Vpk)

// near each peak: diodes on, mains refills C
// between peaks:  diodes off, C feeds the load alone

// it refills twice per cycle (f = 50 Hz), so:
const ripple = I / (2 * 50 * C);   // volts, peak to peak`,
  simulate: ({ params, t, running }) => {
    const { fe, estimate } = model(Number(params.c), Number(params.w));
    const x = running ? (t / (2 * SLOW)) % 1 : undefined;
    const iin = x === undefined ? 0 : at(fe.iin, x);
    const charging = Math.abs(iin) > fe.iout * 1.05;
    return {
      fe, x, charging,
      half: (x === undefined || !charging ? 0 : iin > 0 ? 1 : -1) as 1 | -1 | 0,
      i: x === undefined ? 0 : Math.min(1, Math.abs(iin) / fe.ipk + 0.3),
      v: x === undefined ? fe.vmax : at(fe.vout, x),
      activeLine: x === undefined ? undefined : charging ? 5 : 6,
      status: running
        ? `${charging ? "Diodes ON: refilling" : "Diodes OFF: capacitor feeding the load"} · ${(x === undefined ? 0 : at(fe.vout, x)).toFixed(0)} V`
        : `Ripple ${fe.ripple.toFixed(1)} V · press ▶ to run`,
      console: [
        `formula: ripple ≈ ${(fe.iout * 1000).toFixed(0)} mA / (2 × 50 Hz × ${params.c} µF) = ${estimate.toFixed(1)} V`,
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
          bridge: true, bulk: true, testLoad: true, flyback: false, feedback: false, fe: sim.fe, t, running,
          tps: { TP1: r.TP1, I1: r.I1, TP2: r.TP2, I2: r.I2 },
          capText: `${params.c}µ`, loadText: `${params.w} W`, onBulk: () => cycle("c"), onLoad: () => cycle("w"),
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
      title: "Two mains cycles · 50 Hz",
      cursor: sim.x,
      axis: ["time →", "40 ms, slowed down"],
      traces: [
        { tp: "TP1", label: "AC in", unit: "V", color: "coral", fn: (x) => at(fe.vin, x) },
        { tp: "TP2", label: "Bulk", unit: "V", color: "green", fn: (x) => at(fe.vout, x), min: fe.vpk * 0.55, max: fe.vpk * 1.02 },
        { tp: "I1", label: "Mains I", unit: "A", color: "amber", fn: (x) => at(fe.iin, x) },
        { tp: "I2", label: "Cap I", unit: "A", color: "cyan", fn: (x) => Math.abs(at(fe.iin, x)) - at(fe.vout, x) / fe.r },
      ],
    };
  },
});
