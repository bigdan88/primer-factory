import { defineLesson, Scope } from "@primer/kit";
import { chargerBoard, chargerLabels } from "../boards";
import { at, frontEnd, MAINS, SLOW } from "../circuits";
import { acInlet } from "../parts";

const fe = () => frontEnd(MAINS["230 V 50 Hz"], true, 22e-6, 10);
const STAGE = 1600; // ms per highlighted stage

export default defineLesson({
  id: "meet",
  title: "Meet the supply",
  summary:
    "This is a phone charger, opened up. Mains AC comes in on the left and leaves on the right as a steady, safe 5 V DC. On the way it is rectified, smoothed, chopped up at 100 kHz, passed through a small transformer and smoothed again. Each lesson takes one of these stages apart.",
  bullets: [
    { icon: "play", text: <>Press ▶ to follow the energy stage by stage</> },
    { icon: "eye", text: <>Open ▣ Components to fly to each part</> },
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
    const f = fe();
    const x = running ? (t / (2 * SLOW)) % 1 : undefined;
    const iin = x === undefined ? 0 : at(f.iin, x);
    return {
      stage, x,
      half: (stage === 0 || stage === 1 || stage === 2) && Math.abs(iin) > f.iout ? (iin > 0 ? 1 : -1) : 0,
      sw: stage >= 3 ? ((t / (SLOW / 2)) % 1 < 0.3 ? "on" : "off") : null,
      activeLine: running ? stage + 1 : undefined,
      status: running ? ["mains in", "rectify", "smooth", "chop", "transform", "rectify + smooth", "regulate"][stage] : "Press ▶ to follow the energy",
    };
  },
  scene: ({ sim, t, running }) => ({
    prims: [
      ...chargerBoard({
        bridge: true, bulk: true, testLoad: false, flyback: true, feedback: true,
        half: sim.half as 1 | -1 | 0, rectI: sim.half ? 0.9 : 0, capCharge: running && sim.stage >= 2 ? 0.8 : 0.4,
        loadP: 0, sw: sim.sw as "on" | "off" | null, energy: sim.sw === "on" ? 0.8 : 0.2, optoLight: running && sim.stage === 6 ? 0.8 : 0,
        charging: running && sim.stage >= 5 ? 0.8 : 0, t, capText: "22µ", loadText: "",
      }),
      chargerLabels.inlet, chargerLabels.bridge, chargerLabels.bulk, chargerLabels.q, chargerLabels.t1,
      chargerLabels.slot, chargerLabels.c2, chargerLabels.opto,
    ],
  }),
  thumb: { prims: acInlet(0, 0) },
  widget: ({ sim }) => {
    const f = fe();
    return (
      <Scope
        title="The same 40 ms at three points"
        cursor={sim.x}
        axis={["time →", "40 ms"]}
        traces={[
          { label: "Mains in", unit: "V", color: "coral", fn: (x) => at(f.vin, x) },
          { label: "Bulk cap", unit: "V", color: "amber", fn: (x) => at(f.vout, x), min: 0 },
          { label: "USB out", unit: "V", color: "green", fn: () => 5, min: 0, max: 6 },
        ]}
      />
    );
  },
});
