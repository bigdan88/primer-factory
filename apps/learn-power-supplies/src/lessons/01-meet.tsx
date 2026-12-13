import { defineLesson, type Params, type SimResult } from "@primer/kit";
import { chargerBoard, chargerLabels, chargerReadings } from "../boards";
import { at, flyback, frontEnd, MAINS, SLOW } from "../circuits";
import { chokeResponse } from "../tradeoffs";
import { transformer } from "../parts";

import { drive, d5, filter, commonMode, lineV } from "../charger";
const fly = flyback(325, 0.1, 1e-3, 16, 5);
function analyze(p: Params) {
  const line = lineV(p) === 230 ? MAINS["230 V 50 Hz"] : MAINS["120 V 60 Hz"];
  const sw = drive(p);
  const fe = frontEnd(line, true, +p.bulk * 1e-6, 5 + sw.loss);
  return {
    fe,
    sw,
    cm: chokeResponse(+p.cmFreq, +p.cmL, p.cmMode === "Fitted").attenuation,
    hz: line.hz,
    mv: 100 * filter(p).gain,
    reverse: d5(p).peak,
    noise: commonMode(p).cable * 100,
  };
}
let previous: Params | undefined;
let result: ReturnType<typeof analyze>;
const STAGE = 1600; // ms per narrated stage

export default defineLesson<SimResult & { result: ReturnType<typeof analyze> }>({
  id: "meet",
  title: "Review the finished supply",
  paramGroup: "charger",
  summary:
    "Trace the AC input through to USB. The bridge and C1 make a DC bus. Q1 pulses the transformer, and D5 rectifies its output. Feedback holds USB at 5 V.",
  bullets: [
    {
      icon: "hand",
      text: "Select a part to revisit its step. Return to Full supply to compare the readings after your changes.",
    },
    {
      icon: "bolt",
      text: "Fault tests run separately. This is a teaching model. Mains circuits can remain dangerous after unplugging.",
    },
  ],
  codeLang: "js",
  code: `// 5 W flyback · nominal operation
const ac = "{{line}}";
const dc = smooth(rectify(ac));
const pulses = switchQ1(dc, {{khz}} * 1000, "{{device}}");
const secondary = flyback(pulses, 16);
const usb = filter(rectify(secondary), "{{filter}}");
regulate(usb, 5);`,
  tabs: [
    {
      label: "Model",
      content: (
        <div className="overview">
          <h2>How to read this charger</h2>
          <p>
            The scope follows two mains cycles at a nominal 5 V, 1 A load. The USB trace shows the regulated average.
            The meters below the overview use separate, faster tests.
          </p>
          <ul>
            <li>USB ripple uses a 100 mV peak test tone at the selected switching frequency.</li>
            <li>D5 peak includes ringing at the selected line voltage.</li>
            <li>L2 reduction uses the common-mode test tone at the AC inlet. It is independent of the CY test.</li>
            <li>Cable noise is the share of a 1 MHz test current returning via the cable.</li>
            <li>Q1 loss includes conduction, turn-off and gate drive.</li>
          </ul>
          <p>
            The fuse and SCR fault tests replay separately. The introductory lessons isolate individual stages. The
            board, energy dots and schematic illustrate the main paths. They omit layout constraints and support
            circuitry.
          </p>
        </div>
      ),
    },
  ],
  widget: ({ sim: { result } }) => (
    <div className="ps-meters">
      <div>
        <span>USB ripple · peak</span>
        <b>{+result.mv.toPrecision(3)} mV</b>
      </div>
      <div>
        <span>D5 · reverse peak</span>
        <b>{result.reverse.toFixed(1)} V</b>
      </div>
      <div>
        <span>USB cable noise</span>
        <b>{+result.noise.toPrecision(3)}%</b>
      </div>
      <div>
        <span>AC noise reduction · L2</span>
        <b>{result.cm.toFixed(1)} dB</b>
      </div>
      <div>
        <span>Q1 + gate drive</span>
        <b>{(result.sw.loss * 1000).toFixed(1)} mW</b>
      </div>
    </div>
  ),
  simulate: ({ t, running, params }) => {
    if (previous !== params) {
      result = analyze(params);
      previous = params;
    }
    const stage = running ? Math.floor(t / STAGE) % 6 : -1;
    return {
      result,
      x: running ? (t / (2 * SLOW)) % 1 : undefined,
      activeLine: running ? stage + 1 : undefined,
      status: running
        ? `${["AC input", "rectify and smooth", "switch", "transform", "rectify and filter", "regulate"][stage]} · mains and switching both slowed down`
        : "Press ▶ to power it up",
    };
  },
  scene: ({ t, running, sim, params }) => {
    const { fe } = sim.result;
    const r = chargerReadings(fe, fly, t, running);
    return {
      prims: [
        ...chargerBoard({
          bridge: true,
          bulk: true,
          testLoad: false,
          flyback: true,
          feedback: true,
          fe,
          fly,
          t,
          running,
          tps: { TP1: r.TP1, I1: r.I1, TP2: r.TP2, TP4: r.TP4 },
          optoLight: running ? 0.6 : 0,
          capText: params.bulk + "µ",
          loadText: "",
        }),
        chargerLabels.inlet,
        chargerLabels.bridge,
        chargerLabels.bulk,
        chargerLabels.q,
        chargerLabels.t1,
        chargerLabels.slot,
        chargerLabels.c2,
        chargerLabels.opto,
      ],
    };
  },
  thumb: { prims: transformer(0, 0) },
  scope: ({ sim }) => ({
    title: "AC inlet to USB · nominal load",
    cursor: sim.x as number | undefined,
    axis: ["time →", (2000 / sim.result.hz).toFixed(1) + " ms · 2 cycles"],
    traces: [
      { tp: "TP1", label: "Mains", unit: "V", color: "coral", fn: (x) => at(sim.result.fe.vin, x) },
      { tp: "I1", label: "Mains I", unit: "A", color: "amber", fn: (x) => at(sim.result.fe.iin, x) },
      { tp: "TP2", label: "Bulk", unit: "V", color: "green", fn: (x) => at(sim.result.fe.vout, x), min: 0 },
      { tp: "TP4", label: "USB out", unit: "V", color: "violet", fn: () => 5, min: 0, max: 6 },
    ],
  }),
});
