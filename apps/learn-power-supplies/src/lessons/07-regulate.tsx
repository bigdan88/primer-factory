import { defineLesson } from "@primer/kit";
import { chargerBoard, chargerLabels } from "../boards";
import { flyback, frontEnd, LOOP, loopAt, MAINS, SLOW, type Phase } from "../circuits";
import { opto } from "../parts";

const WINDOW = 6000; // ms of history on the scope

export default defineLesson({
  id: "regulate",
  title: "Close the loop",
  summary:
    "Add the USB port, feedback monitor and optocoupler. The monitor senses USB voltage and sends a signal across the isolation gap using light. The controller adjusts the pulse width as the load changes.",
  bullets: [
    {
      icon: "play",
      text: (
        <>
          Press ▶: the load steps between {LOOP.light} A and {LOOP.heavy} A every few seconds
        </>
      ),
    },
    {
      icon: "loop",
      text: (
        <>
          Set the loop to <code>open</code> to see the sag, then <code>closed</code> to see it fixed
        </>
      ),
    },
    { icon: "clock", text: <>A faster loop recovers sooner, but too fast and it overshoots and rings</> },
  ],
  params: [
    { key: "loop", label: "Feedback", options: ["closed", "open"], initial: "closed", control: true },
    { key: "speed", label: "Loop speed", options: ["medium", "fast", "slow"], initial: "medium", control: true },
    { key: "vset", label: "Target", options: [5, 9, 12], initial: 5, format: (v) => `${v}` },
  ],
  codeLang: "js",
  code: `// Feedback: measure, compare, correct (every switching cycle)
const target = {{vset}};       // volts
const feedback = "{{loop}}";
const speed = "{{speed}}";

while (true) {
  const error = target - measure(Vout);   // reference on the safe side
  sendAcrossGap(error);                   // optocoupler: as light
  duty = duty + gain * error;             // PWM controller
  runSwitch(duty);                        // Q1
}`,
  simulate: ({ params, t, running }) => {
    const vset = Number(params.vset),
      closed = params.loop === "closed",
      speed = String(params.speed);
    const now = running ? t : 0;
    const s = loopAt(now, vset, closed, speed);
    const step = Math.floor(now / 400) % 4;
    return {
      ...s,
      now,
      vset,
      closed,
      speed,
      sw: (running ? ((t / (SLOW / 2)) % 1 < s.duty ? "on" : "off") : null) as Phase | null,
      activeLine: running ? (closed ? 6 + step : 9) : undefined,
      status: running
        ? `Load ${s.i.toFixed(1)} A · Vout ${s.vout.toFixed(2)} V · duty ${(s.duty * 100).toFixed(0)}%`
        : "Press ▶ to step the load",
      console: [
        closed ? "loop closed: the controller corrects any error" : "loop open: the duty cycle never changes",
        `open-loop sag for a ${(LOOP.heavy - LOOP.light).toFixed(1)} A step: ${LOOP.rout} Ω × ${(LOOP.heavy - LOOP.light).toFixed(1)} A = ${(LOOP.rout * (LOOP.heavy - LOOP.light)).toFixed(2)} V`,
      ],
    };
  },
  scene: ({ sim, t, running, cycle }) => {
    const light = running && sim.closed ? Math.max(0.15, Math.min(1, 0.5 + (sim.vout - sim.vset) * 1.5)) : 0;
    // currents in the power stage follow the controller's duty and the load right now
    const fly = flyback(325, sim.duty, 1e-3, 16, sim.vset / sim.i);
    const fe = frontEnd(MAINS["230 V 50 Hz"], true, 22e-6, sim.vset * sim.i);
    const prims = [
      ...chargerBoard({
        bridge: true,
        bulk: true,
        testLoad: false,
        flyback: true,
        feedback: true,
        fe,
        fly,
        iout: sim.i,
        t,
        running,
        tps: { TP4: `${sim.vout.toFixed(2)} V`, I5: running ? `${sim.i.toFixed(1)} A` : undefined },
        optoLight: light,
        capText: "22µ",
        loadText: "",
      }),
      chargerLabels.opto,
      chargerLabels.ref,
      chargerLabels.pwm,
      chargerLabels.t1,
      chargerLabels.usb,
    ];
    for (const p of prims) if (p.type === "box" && p.key === "opto") p.onClick = () => cycle("loop");
    return { prims };
  },
  thumb: { prims: opto(0, 0, 0.8) },
  scope: ({ sim, running }) => {
    const tau = (x: number) => sim.now - WINDOW + x * WINDOW;
    const vset = sim.vset;
    return {
      title: `Load step · ${sim.closed ? `closed loop, ${sim.speed}` : "open loop"}`,
      cursor: running ? 1 : undefined,
      sweep: false,
      axis: ["← last 6 s, slowed down", "now"],
      traces: [
        {
          tp: "I5",
          label: "Load",
          unit: "A",
          color: "amber",
          fn: (x) => loopAt(tau(x), vset, sim.closed, sim.speed).i,
          min: 0,
          max: 2.4,
          digits: 1,
        },
        {
          tp: "TP4",
          label: "Vout",
          unit: "V",
          color: "green",
          fn: (x) => loopAt(tau(x), vset, sim.closed, sim.speed).vout,
          min: vset - 1,
          max: vset + 0.5,
        },
        {
          tp: "U1",
          label: "Duty",
          unit: "%",
          color: "cyan",
          fn: (x) => loopAt(tau(x), vset, sim.closed, sim.speed).duty * 100,
          min: 0,
          max: 60,
          digits: 0,
        },
      ],
    };
  },
});
