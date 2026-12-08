import { defineLesson } from "@primer/kit";
import { chargerBoard, chargerLabels, chargerReadings } from "../boards";
import { at, flyback, frontEnd, MAINS, SLOW } from "../circuits";
import { acInlet } from "../parts";

/** The charger as designed: 325 V bulk, 16:1 transformer, about 5 V at 1 A. */
const fly = flyback(325, 0.1, 1e-3, 16, 5);
const fe = frontEnd(MAINS["230 V 50 Hz"], true, 22e-6, fly.vout * fly.iout);
const STAGE = 1600; // ms per narrated stage

export default defineLesson({
  id: "meet",
  title: "Meet the supply",
  summary:
    "This is a phone charger, opened up. Mains AC comes in on the left and leaves on the right as a steady, safe 5 V DC. On the way it is rectified, smoothed, chopped up at 100 kHz, passed through a small transformer and smoothed again. Each lesson takes one of these stages apart.",
  bullets: [
    { icon: "play", text: <>Press ▶: current flows through every stage at once, and the scope shows the test points</> },
    { icon: "eye", text: <>Open ▣ Components to fly to each part or test point</> },
    { icon: "bolt", text: <>Everything left of the isolation gap sits at mains voltage. Never touch a live supply</> },
  ],
  codeLang: "js",
  code: `// A switch-mode phone charger, stage by stage
let v = mains();            // 230 V AC, 50 Hz
v = rectify(v);             // bridge: always positive, still bumpy
v = smooth(v);              // bulk capacitor: ≈ 320 V DC
v = chop(v, 100e3);         // switch: on/off 100 000 times a second
v = transform(v);           // transformer: down, and across the gap
v = smooth(rectify(v));     // diode + capacitor: 5 V DC
regulate(v, 5.0);           // feedback keeps it there`,
  simulate: ({ t, running }) => {
    const stage = running ? Math.floor(t / STAGE) % 7 : -1;
    return {
      x: running ? ((t / (2 * SLOW)) % 1) : undefined,
      activeLine: running ? stage + 1 : undefined,
      status: running
        ? `Narrating: ${["mains in", "rectify", "smooth", "chop", "transform", "rectify + smooth", "regulate"][stage]} · mains and switching both slowed down`
        : "Press ▶ to power it up",
    };
  },
  scene: ({ t, running }) => {
    const r = chargerReadings(fe, fly, t, running);
    return {
      prims: [
        ...chargerBoard({
          bridge: true, bulk: true, testLoad: false, flyback: true, feedback: true, fe, fly, t, running,
          tps: { TP1: r.TP1, I1: r.I1, TP2: r.TP2, TP4: r.TP4 }, optoLight: running ? 0.6 : 0, capText: "22µ", loadText: "",
        }),
        chargerLabels.inlet, chargerLabels.bridge, chargerLabels.bulk, chargerLabels.q, chargerLabels.t1,
        chargerLabels.slot, chargerLabels.c2, chargerLabels.opto,
      ],
    };
  },
  thumb: { prims: acInlet(0, 0) },
  scope: ({ sim }) => ({
    title: "The same 40 ms at four test points",
    cursor: sim.x as number | undefined,
    axis: ["time →", "40 ms, slowed down"],
    traces: [
      { tp: "TP1", label: "Mains", unit: "V", color: "coral", fn: (x) => at(fe.vin, x) },
      { tp: "I1", label: "Mains I", unit: "A", color: "amber", fn: (x) => at(fe.iin, x) },
      { tp: "TP2", label: "Bulk", unit: "V", color: "green", fn: (x) => at(fe.vout, x), min: 0 },
      { tp: "TP4", label: "USB out", unit: "V", color: "violet", fn: () => fly.vout, min: 0, max: 6 },
    ],
  }),
});
