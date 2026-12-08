import { defineLesson, Scope } from "@primer/kit";
import { chargerBoard, chargerLabels } from "../boards";
import { LOOP, loopAt, SLOW, type Phase } from "../circuits";
import { opto } from "../parts";

const WINDOW = 6000; // ms of history on the scope

export default defineLesson({
  id: "regulate",
  title: "Close the loop",
  summary:
    "A fixed duty cycle only gives 5 V for one load. Plug in a hungrier phone and the output sags. Real supplies measure the output and correct the duty cycle thousands of times a second. On a charger, the measurement has to cross the isolation gap too, so it travels as light through an optocoupler.",
  bullets: [
    { icon: "play", text: <>Press ▶: the load steps between {LOOP.light} A and {LOOP.heavy} A every few seconds</> },
    { icon: "loop", text: <>Set the loop to <code>open</code> to see the sag, then <code>closed</code> to see it fixed</> },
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
    const vset = Number(params.vset), closed = params.loop === "closed", speed = String(params.speed);
    const now = running ? t : 0;
    const s = loopAt(now, vset, closed, speed);
    const step = Math.floor(now / 400) % 4;
    return {
      ...s, now, vset, closed, speed,
      sw: (running ? (((t / (SLOW / 2)) % 1) < s.duty ? "on" : "off") : null) as Phase | null,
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
    const prims = [
      ...chargerBoard({
        bridge: true, bulk: true, testLoad: false, flyback: true, feedback: true,
        half: 0, rectI: 0, capCharge: 0.75, loadP: 0, sw: sim.sw, energy: running ? sim.duty * 2 : 0, optoLight: light,
        charging: running ? sim.i / LOOP.heavy : 0, t, capText: "22µ", loadText: "",
      }),
      chargerLabels.opto, chargerLabels.ref, chargerLabels.pwm, chargerLabels.t1, chargerLabels.usb,
    ];
    for (const p of prims) if (p.type === "box" && p.key === "opto") p.onClick = () => cycle("loop");
    return { prims };
  },
  thumb: { prims: opto(0, 0, 0.8) },
  widget: ({ sim, running }) => {
    const tau = (x: number) => sim.now - WINDOW + x * WINDOW;
    const vset = sim.vset;
    return (
      <Scope
        title={`Load step · ${sim.closed ? `closed loop, ${sim.speed}` : "open loop"}`}
        cursor={running ? 1 : undefined}
        axis={["← last 6 s (slowed down)", "now"]}
        traces={[
          { label: "Load I", unit: "A", color: "amber", fn: (x) => loopAt(tau(x), vset, sim.closed, sim.speed).i, min: 0, max: 2.4, digits: 1 },
          { label: "Vout", unit: "V", color: "green", fn: (x) => loopAt(tau(x), vset, sim.closed, sim.speed).vout, min: vset - 1, max: vset + 0.5 },
          { label: "Duty", unit: "%", color: "cyan", fn: (x) => loopAt(tau(x), vset, sim.closed, sim.speed).duty * 100, min: 0, max: 60, digits: 0 },
        ]}
      />
    );
  },
});
