import { defineLesson } from "@primer/kit";
import { dcBoard } from "../boards";
import { buck } from "../circuits";
import { inductor } from "../parts";
import { clock, ConverterScope, modeText, type DcSim } from "./dcdc";

const pct = (v: number | string) => `${Math.round(Number(v) * 100)}%`;

export default defineLesson<DcSim>({
  id: "buck",
  title: "Step down with a buck",
  summary:
    "To get 5 V from 12 V without burning the difference as heat, switch the input on and off very fast and average the result. The inductor turns the chopped voltage into a smooth current, and the diode keeps that current flowing while the switch is off. Vout is the input times the share of time the switch is on: the duty cycle D.",
  bullets: [
    { icon: "knob", text: <>Drag the duty cycle and watch Vout follow <code>D × Vin</code></> },
    { icon: "play", text: <>Press ▶: amber dots show where current flows during ON and OFF</> },
    { icon: "wave", text: <>Pick a small inductor or a light load to see the current hit zero (DCM)</> },
  ],
  params: [
    { key: "d", label: "Duty cycle D", range: { min: 0.1, max: 0.9, step: 0.05 }, initial: 0.4, control: true, format: pct },
    { key: "vin", label: "Vin", options: [12, 24, 5], initial: 12, format: (v) => `${v}` },
    { key: "l", label: "Inductor", options: [22, 47, 10], initial: 22, control: true, format: (v) => `${v} µH` },
    { key: "r", label: "Load", options: [2, 5, 10, 25], initial: 5, control: true, format: (v) => `${v} Ω` },
  ],
  codeLang: "js",
  code: `// Buck converter, ideal parts, switching at 100 kHz
const Vin = {{vin}};      // volts
const D   = {{d}};      // share of each period the switch is ON
const L   = {{l}}e-6;    // henries
const R   = {{r}};       // ohms of load

// ON : Vin pushes current through L into the load; it ramps up
// OFF: L keeps the current going through the diode; it ramps down
// (if it reaches zero first, everything waits: discontinuous mode)

const Vout = D * Vin;    // continuous mode`,
  simulate: ({ params, t, running }) => {
    const vin = Number(params.vin), D = Number(params.d);
    const c = buck(vin, D, Number(params.l) * 1e-6, Number(params.r));
    const k = clock(c, t, running);
    const line = { on: 6, off: 7, idle: 8 } as const;
    return {
      c, ...k,
      activeLine: k.phase ? line[k.phase] : undefined,
      status: `Vout ${c.vout.toFixed(2)} V · Iout ${c.iout.toFixed(2)} A · ${modeText(c)}${k.phase ? ` · switch ${k.phase === "on" ? "ON" : "OFF"}` : ""}`,
      console: [
        c.ccm ? `D × Vin = ${D.toFixed(2)} × ${vin} = ${c.vout.toFixed(2)} V` : `DCM: Vout ${c.vout.toFixed(2)} V is above D × Vin = ${(D * vin).toFixed(2)} V`,
        `inductor current ${c.imin.toFixed(2)} … ${c.ipk.toFixed(2)} A`,
      ],
    };
  },
  scene: ({ sim, params, t, cycle }) => ({
    prims: dcBoard({
      topology: "buck", phase: sim.phase, il: sim.p === undefined ? 0 : sim.c.il(sim.p) / Math.max(0.01, sim.c.ipk),
      vout: sim.c.vout, vin: `${params.vin} V`, cap: "220µ", ohms: `${params.r}Ω`, t,
      onLoad: () => cycle("r"),
    }),
  }),
  thumb: { prims: inductor(0, 0, 0.6) },
  widget: ({ sim, params }) => <ConverterScope c={sim.c} x={sim.x} vin={Number(params.vin)} title="Buck · scope" />,
});
