import { defineLesson, label } from "@primer/kit";
import { BB, breadboard, COLORS, digitalPin, gndTop, hole, jumper, led, resistor, unoBoard } from "../parts";

export default defineLesson({
  id: "fade",
  title: "Fade with PWM",
  summary:
    "A digital pin can only be fully on or fully off. PWM switches it on and off 490 times a second; the share of time it spends on (the duty cycle) is what your eye sees as brightness.",
  bullets: [
    { icon: "wave", text: <>Pulse-width modulation with <code>analogWrite()</code></> },
    { icon: "loop", text: <>A <code>for</code> loop counts the brightness up and down</> },
    { icon: "eye", text: <>Watch the duty cycle in the scope below</> },
  ],
  params: [
    { key: "step", label: "Step", options: [1, 5, 15, 51], initial: 5 },
    { key: "wait", label: "Wait", options: [2, 10, 30], initial: 10 },
    { key: "color", label: "LED colour", options: ["blue", "red", "green", "yellow"], initial: "blue", control: true },
  ],
  code: `const int LED = 9;

void setup() {
  pinMode(LED, OUTPUT);
}

void loop() {
  for (int b = 0; b <= 255; b += {{step}}) {
    analogWrite(LED, b);      // fade in
    delay({{wait}});
  }
  for (int b = 255; b >= 0; b -= {{step}}) {
    analogWrite(LED, b);      // fade out
    delay({{wait}});
  }
}`,
  simulate: ({ params, t, running }) => {
    const step = Number(params.step), wait = Number(params.wait);
    const n = Math.floor(255 / step) + 1; // values per ramp
    const i = running ? Math.floor(t / wait) % (n * 2) : 0;
    const b = i < n ? Math.min(255, i * step) : Math.max(0, 255 - (i - n) * step);
    return { b, status: running ? `analogWrite(9, ${b}) · duty ${Math.round((b / 255) * 100)}%` : "Press ▶ to run" };
  },
  scene: ({ sim, params, running, cycle }) => ({
    prims: [
      ...unoBoard(),
      ...breadboard(),
      jumper(digitalPin(9), hole(2, 3), COLORS.wireOrange),
      ...resistor(hole(2, 2), 3, 220),
      ...led(hole(5, 1), String(params.color), running ? sim.b / 255 : 0, { onClick: () => cycle("color") }),
      jumper(gndTop, hole(6, 3), COLORS.wireBlack, 18),
      label([hole(5, 1)[0] + 1.3, hole(5, 1)[1], BB + 12], "LED", "Flickering faster than your\neye can see.", { dx: 16, dy: -22 }),
      label(digitalPin(9), "Pin 9 (~)", "Only pins marked ~ can PWM:\n3, 5, 6, 9, 10 and 11.", { dx: -14, dy: -20 }),
    ],
  }),
  thumb: { prims: led([0, 0, 0], "blue", 0.5) },
  widget: ({ sim }) => <Scope duty={sim.b / 255} />,
});

/** A tiny oscilloscope trace of the PWM signal. */
function Scope({ duty }: { duty: number }) {
  const w = 300, h = 70, periods = 4, pw = w / periods;
  let d = `M0 ${h - 10}`;
  for (let i = 0; i < periods; i++) {
    const x0 = i * pw, on = pw * duty;
    if (on > 0.5) d += ` L${x0} 10 L${x0 + on} 10 L${x0 + on} ${h - 10}`;
    d += ` L${x0 + pw} ${h - 10}`;
  }
  return (
    <div className="scope">
      <div className="scope-head"><span>Pin 9 · scope</span><b>{Math.round(duty * 100)}% on</b></div>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
        {[1, 2, 3].map((i) => <line key={i} x1={i * pw} x2={i * pw} y1={0} y2={h} className="scope-grid" />)}
        <line x1={0} x2={w} y1={h / 2} y2={h / 2} className="scope-grid" />
        <path d={d} className="scope-trace" />
      </svg>
      <div className="scope-axis"><span>time →</span><span>one pulse ≈ 2 ms</span></div>
    </div>
  );
}
