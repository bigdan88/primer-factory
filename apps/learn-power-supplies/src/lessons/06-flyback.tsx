import { defineLesson } from "@primer/kit";
import { chargerBoard, chargerLabels, chargerReadings } from "../boards";
import { flyback, frontEnd, MAINS, SLOW, type Flyback, type Phase } from "../circuits";
import { transformer } from "../parts";

const pct = (v: number | string) => `${Math.round(Number(v) * 100)}%`;
const per = (f: (p: number) => number) => (x: number) => f((x * 3) % 1);

interface Sim {
  c: Flyback;
  p: number | undefined;
  phase: Phase | null;
  x: number | undefined;
  [k: string]: unknown;
}

export default defineLesson<Sim>({
  id: "flyback",
  title: "Isolate with a flyback",
  summary:
    "A phone charger can't just buck 325 V down to 5 V: a fault would put mains on the cable. A flyback swaps the inductor for a transformer, two windings on one core. While the switch is on, the primary stores energy in the core and the output diode blocks. When it turns off, that energy flies back out through the secondary. No copper crosses the gap, and the turns ratio does most of the stepping down.",
  bullets: [
    { icon: "play", text: <>Press ▶: the primary carries current while Q1 is on, the secondary once it's off. Never both at once</> },
    { icon: "knob", text: <>Find the duty cycle that gives 5 V, then change the load and watch it drift</> },
    { icon: "bolt", text: <>The drain sees Vin plus the reflected output: switches need high voltage ratings</> },
  ],
  params: [
    { key: "d", label: "Duty cycle D", range: { min: 0.02, max: 0.6, step: 0.01 }, initial: 0.1, control: true, format: pct },
    { key: "vin", label: "Vin", options: [325, 170], initial: 325 },
    { key: "n", label: "Turns Np:Ns", options: [16, 10, 6], initial: 16, control: true, format: (v) => `${v}:1` },
    { key: "lp", label: "Primary L", options: [1, 0.5, 2], initial: 1, format: (v) => `${v}` },
    { key: "r", label: "Load", options: [5, 2.5, 10], initial: 5, control: true, format: (v) => `${v} Ω` },
  ],
  codeLang: "js",
  code: `// Flyback converter, ideal parts, switching at 100 kHz
const Vin = {{vin}};          // V: the bulk capacitor (230 or 120 V mains)
const D   = {{d}};          // share of each period Q1 is ON
const N   = {{n}};           // turns ratio Np / Ns
const Lp  = {{lp}}e-3;        // primary inductance, henries
const R   = {{r}};           // ohms of load

// ON : primary current ramps up, energy is stored in the core
//      (the output diode is reverse biased: nothing on the secondary)
// OFF: the core releases its energy through the secondary
// (idle: core empty, waiting for the next cycle)

Vout = (Vin / N) * D / (1 - D);     // continuous mode
Vout = Vin * D * Math.sqrt(R / (2 * Lp * 100e3));  // discontinuous`,
  simulate: ({ params, t, running }) => {
    const vin = Number(params.vin), D = Number(params.d), N = Number(params.n);
    const c = flyback(vin, D, Number(params.lp) * 1e-3, N, Number(params.r));
    const p = running ? (t / SLOW) % 1 : undefined;
    const phase = p === undefined ? null : c.phase(p);
    const line = { on: 7, off: 9, idle: 10 } as const;
    return {
      c, p, phase, x: running ? ((t / SLOW) % 3) / 3 : undefined,
      activeLine: phase ? line[phase] : undefined,
      status: `Vout ${c.vout.toFixed(2)} V · ${c.iout.toFixed(2)} A · ${c.ccm ? "continuous (CCM)" : "discontinuous (DCM)"}${phase ? ` · Q1 ${phase === "on" ? "ON" : "OFF"}` : ""}`,
      console: [
        `reflected output: N × Vout = ${c.vreflected.toFixed(0)} V`,
        `Q1 must block Vin + N × Vout = ${(vin + c.vreflected).toFixed(0)} V`,
        `peak primary current ${c.ipk.toFixed(2)} A, secondary ${(c.ipk * N).toFixed(1)} A`,
        Math.abs(c.vout - 5) < 0.25 ? "✓ about 5 V: ready for USB" : `target 5 V: ${c.vout > 5 ? "lower" : "raise"} D`,
      ],
    };
  },
  scene: ({ sim, params, t, running }) => {
    const fe = frontEnd(MAINS[Number(params.vin) > 200 ? "230 V 50 Hz" : "120 V 60 Hz"], true, 22e-6, sim.c.vout * sim.c.iout);
    const r = chargerReadings(fe, sim.c, t, running);
    return {
      prims: [
        ...chargerBoard({
          bridge: true, bulk: true, testLoad: false, flyback: true, feedback: false, fe, fly: sim.c, t, running,
          tps: { TP3: r.TP3, I3: r.I3, I4: r.I4, TP4: r.TP4 }, capText: "22µ", loadText: "",
        }),
        chargerLabels.bulk, chargerLabels.q, chargerLabels.t1, chargerLabels.slot, chargerLabels.d5, chargerLabels.usb,
      ],
    };
  },
  thumb: { prims: transformer(0, 0, 0.5) },
  scope: ({ sim }) => {
    const c = sim.c;
    return {
      title: "Flyback · scope",
      cursor: sim.x,
      lane: 34,
      axis: ["time →", "3 switching periods · 30 µs, slowed down"],
      traces: [
        { tp: "Q1", label: "Gate", unit: "", color: "cyan", fn: per((p) => (c.phase(p) === "on" ? 1 : 0)), min: -0.2, max: 1.2, digits: 0 },
        { tp: "TP3", label: "Drain", unit: "V", color: "coral", fn: per(c.vds) },
        { tp: "I3", label: "Primary", unit: "A", color: "amber", fn: per(c.il) },
        { tp: "I4", label: "Secondary", unit: "A", color: "violet", fn: per(c.is) },
        { tp: "TP4", label: "Vout", unit: "V", color: "green", fn: () => c.vout, min: 0, max: Math.max(6, c.vout * 1.2) },
      ],
    };
  },
});
