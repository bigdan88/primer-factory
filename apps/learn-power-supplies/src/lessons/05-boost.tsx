import { defineLesson } from "@primer/kit";
import { dcBoard } from "../boards";
import { boost } from "../circuits";
import { diode, inductor } from "../parts";
import { clock, ConverterScope, modeText, type DcSim } from "./dcdc";

const pct = (v: number | string) => `${Math.round(Number(v) * 100)}%`;

export default defineLesson<DcSim>({
  id: "boost",
  title: "Step up with a boost",
  summary:
    "Rearrange the same three parts and the output goes up instead of down. With the switch on, the inductor charges straight from the input. When the switch lets go, the inductor's current must keep flowing, so its voltage stacks on top of the input and pushes through the diode into the output. Vout = Vin / (1 − D).",
  bullets: [
    { icon: "eye", text: <>Same parts as the buck: watch them glide into their new places</> },
    { icon: "play", text: <>ON: the inductor charges (amber) while the capacitor feeds the load (cyan)</> },
    { icon: "knob", text: <>Push D up: the output climbs fast, and so does the current</> },
  ],
  params: [
    { key: "d", label: "Duty cycle D", range: { min: 0.1, max: 0.8, step: 0.05 }, initial: 0.6, control: true, format: pct },
    { key: "vin", label: "Vin", options: [5, 3.7, 12], initial: 5, format: (v) => `${v}` },
    { key: "l", label: "Inductor", options: [22, 47, 10], initial: 22, control: true, format: (v) => `${v} µH` },
    { key: "r", label: "Load", options: [25, 50, 100, 10], initial: 25, control: true, format: (v) => `${v} Ω` },
  ],
  codeLang: "js",
  code: `// Boost converter, ideal parts, switching at 100 kHz
const Vin = {{vin}};      // volts
const D   = {{d}};      // share of each period the switch is ON
const L   = {{l}}e-6;    // henries
const R   = {{r}};       // ohms of load

// ON : L charges from Vin through the switch; the cap feeds the load
// OFF: L's voltage adds to Vin and pushes through the diode
// (if its current reaches zero first: discontinuous mode)

const Vout = Vin / (1 - D);   // continuous mode`,
  simulate: ({ params, t, running }) => {
    const vin = Number(params.vin), D = Number(params.d);
    const c = boost(vin, D, Number(params.l) * 1e-6, Number(params.r));
    const k = clock(c, t, running);
    const line = { on: 6, off: 7, idle: 8 } as const;
    return {
      c, ...k,
      activeLine: k.phase ? line[k.phase] : undefined,
      status: `Vout ${c.vout.toFixed(2)} V · Iout ${(c.iout * 1000).toFixed(0)} mA · ${modeText(c)}${k.phase ? ` · switch ${k.phase === "on" ? "ON" : "OFF"}` : ""}`,
      console: [
        c.ccm ? `Vin / (1 − D) = ${vin} / ${(1 - D).toFixed(2)} = ${c.vout.toFixed(2)} V` : `DCM: Vout ${c.vout.toFixed(2)} V is above Vin / (1 − D) = ${(vin / (1 - D)).toFixed(2)} V`,
        `input current ${c.imin.toFixed(2)} … ${c.ipk.toFixed(2)} A: power in = power out`,
      ],
    };
  },
  scene: ({ sim, params, t, cycle }) => ({
    prims: dcBoard({
      topology: "boost", phase: sim.phase, il: sim.p === undefined ? 0 : sim.c.il(sim.p) / Math.max(0.01, sim.c.ipk),
      vout: sim.c.vout, vin: `${params.vin} V`, cap: "220µ", ohms: `${params.r}Ω`, t,
      onLoad: () => cycle("r"),
    }),
  }),
  thumb: { prims: [...inductor(0, 0, 0.6), ...diode([10, 0], [22, 0], 0.8)] },
  widget: ({ sim, params }) => <ConverterScope c={sim.c} x={sim.x} vin={Number(params.vin)} title="Boost · scope" />,
});
