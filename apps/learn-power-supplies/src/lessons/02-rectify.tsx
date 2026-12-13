import { mainsControl, dummyControl } from "./build";
import { defineLesson } from "@primer/kit";
import { chargerBoard, chargerLabels, chargerReadings } from "../boards";
import { at, frontEnd, MAINS, SLOW, VF } from "../circuits";
import { diode } from "../parts";

/** One mains cycle plays over SLOW ms; the scope shows two cycles. */
export default defineLesson({
  id: "rectify",
  paramGroup: "charger",
  title: "Rectify AC",
  summary:
    "One diode blocks the negative half of the AC wave. The four diodes in BR1 steer both halves through RT in the same direction.",
  bullets: [
    {
      icon: "play",
      text: (
        <>
          Move RT across the rectifier output. Its power setting applies at the voltage peak. Compare the current in RT
          with the alternating input current.
        </>
      ),
    },
    {
      icon: "hand",
      text: <>Choose half-wave and watch every other pulse disappear.</>,
    },
    { icon: "wave", text: <>We’ll keep the full bridge when we add C1 in the next step.</> },
  ],
  params: [
    { key: "mode", label: "Rectifier", options: ["bridge", "half-wave"], initial: "bridge", control: true },
    mainsControl,
    { ...dummyControl, label: "RT at peak" },
  ],
  codeLang: "js",
  code: `// Rectifier: diodes only conduct anode → cathode
const Vrms = parseFloat("{{line}}");
const Vpk = Vrms * Math.SQRT2;    // the peak of the sine
const rectifier = "{{mode}}";

// live above neutral: L → D1 → load → D4 → N
// neutral above live: N → D2 → load → D3 → L
//   (half-wave: nothing flows on this half)

const RT = (Vpk - 0.9 * (rectifier === "bridge" ? 2 : 1)) ** 2 / {{w}};
Vout = rectified(v) - 0.9 * diodesInPath;   // 0.9 V lost per diode`,
  simulate: ({ params, t, running }) => {
    const bridge = params.mode === "bridge";
    const m = MAINS[params.line === "120 V" ? "120 V 60 Hz" : "230 V 50 Hz"];
    const fe = frontEnd(m, bridge, 0, +params.w);
    const x = running ? (t / (2 * SLOW)) % 1 : undefined;
    const s = x === undefined ? 0 : Math.sin(4 * Math.PI * x);
    const half = (x === undefined ? 0 : s >= 0 ? 1 : -1) as 1 | -1 | 0;
    const i = x === undefined ? 0 : Math.abs(at(fe.iin, x)) / fe.ipk;
    const vout = x === undefined ? 0 : at(fe.vout, x);
    return {
      fe,
      x,
      half,
      i,
      activeLine: x === undefined ? undefined : half === 1 ? 5 : bridge ? 6 : 7,
      status: running
        ? `v = ${(s * fe.vpk).toFixed(0)} V · Vout = ${vout.toFixed(0)} V · ${half === 1 ? "D1 + D4 conduct" : bridge ? "D2 + D3 conduct" : "nothing conducts"}`
        : `Peak ${fe.vpk.toFixed(0)} V · press ▶ to run (slowed down ~100×)`,
      console: [
        `Vpk = ${m.vrms} V × √2 = ${fe.vpk.toFixed(0)} V`,
        `Vout peak = ${(fe.vpk - (bridge ? 2 : 1) * VF).toFixed(1)} V (${bridge ? "two diode drops" : "one diode drop"})`,
      ],
    };
  },
  scene: ({ sim, params, t, running, cycle }) => {
    const bridge = params.mode === "bridge";
    const r = chargerReadings(sim.fe, undefined, t, running);
    return {
      prims: [
        ...chargerBoard({
          bridge,
          bulk: false,
          testLoad: true,
          flyback: false,
          feedback: false,
          fe: sim.fe,
          t,
          running,
          tps: { TP1: r.TP1, I1: r.I1, TP2: r.TP2 },
          capText: "",
          loadText: "LOAD",
          onBridge: () => cycle("mode"),
        }),
        chargerLabels.inlet,
        bridge ? chargerLabels.bridge : chargerLabels.halfwave,
        chargerLabels.load,
      ],
    };
  },
  thumb: { prims: diode([0, 0], [0, -10], 0.9) },
  scope: ({ sim, params }) => {
    const fe = sim.fe;
    const m = MAINS[params.line === "120 V" ? "120 V 60 Hz" : "230 V 50 Hz"];
    return {
      title: `Two mains cycles · ${m.hz} Hz`,
      cursor: sim.x,
      axis: ["time →", `${(2000 / m.hz).toFixed(0)} ms, slowed down`],
      traces: [
        { tp: "TP1", label: "AC in", unit: "V", color: "coral", fn: (x) => at(fe.vin, x) },
        {
          tp: "TP2",
          label: "RT voltage",
          unit: "V",
          color: "green",
          fn: (x) => at(fe.vout, x),
          min: -fe.vpk,
          max: fe.vpk,
        },
        { label: "Mains current", unit: "mA", color: "amber", fn: (x) => 1000 * at(fe.iin, x), min: -125, max: 125 },
        {
          label: "RT current",
          unit: "mA",
          color: "violet",
          fn: (x) => (1000 * at(fe.vout, x)) / fe.r,
          min: -125,
          max: 125,
        },
      ],
    };
  },
});
