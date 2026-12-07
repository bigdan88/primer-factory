import { defineLesson, label } from "@primer/kit";
import { analogPin, BB, breadboard, COLORS, digitalPin, gndBottom, gndTop, hole, jumper, led, pin5V, potentiometer, resistor, unoBoard } from "../parts";

export default defineLesson({
  id: "knob",
  title: "Turn a knob",
  summary:
    "A potentiometer is a resistor with a slider inside. Turning it changes the voltage on its middle leg anywhere from 0 to 5 V, and analogRead() turns that voltage into a number from 0 to 1023.",
  bullets: [
    { icon: "knob", text: <>Click the knob or drag the slider to turn it</> },
    { icon: "wave", text: <>Analog input with <code>analogRead(A0)</code></> },
    { icon: "bulb", text: <>Map 0–1023 down to 0–255 for <code>analogWrite()</code></> },
  ],
  params: [
    { key: "value", label: "Knob", range: { min: 0, max: 1023 }, initial: 512, control: true },
    { key: "div", label: "Divide by", options: [1, 2, 4, 8], initial: 4 },
    { key: "wait", label: "Print every", options: [100, 250, 500, 1000], initial: 250 },
  ],
  code: `const int LED = 9;   // a ~PWM pin

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(A0);    // 0 – 1023
  int bright = value / {{div}};
  analogWrite(LED, bright);      // 0 – 255
  Serial.println(value);
  delay({{wait}});
}`,
  simulate: ({ params, t, running }) => {
    const value = Number(params.value);
    const raw = Math.floor(value / Number(params.div));
    // analogWrite only keeps the lowest 8 bits: dividing by too little overflows
    const bright = raw % 256;
    const n = running ? Math.floor(t / Number(params.wait)) + 1 : 0;
    const console = Array.from({ length: Math.min(n, 40) }, () => String(value));
    return {
      value,
      bright,
      console,
      status: running ? `A0 = ${value} → ${(value * 5 / 1023).toFixed(2)} V · analogWrite(9, ${bright})${raw > 255 ? " ⚠ overflow" : ""}` : "Press ▶ to run",
    };
  },
  scene: ({ sim, params, setParam, running }) => {
    const pc = hole(14, 7);
    const v = Number(params.value);
    return {
      prims: [
        ...unoBoard({ tx: running && sim.console!.length % 2 ? 0.8 : 0 }),
        ...breadboard(),
        jumper(digitalPin(9), hole(2, 3), COLORS.wireOrange),
        ...resistor(hole(2, 2), 3, 220),
        ...led(hole(5, 1), "yellow", running ? sim.bright / 255 : 0),
        jumper(gndTop, hole(6, 3), COLORS.wireBlack, 18),
        ...potentiometer(pc, v / 1023, () => setParam("value", v >= 1023 ? 0 : Math.min(1023, v + 128))),
        jumper(pin5V, hole(13, 9), COLORS.wireRed, 12),
        jumper(analogPin(0), hole(14, 9), COLORS.wireGreen, 12),
        jumper(gndBottom, hole(15, 9), COLORS.wireBlack, 16),
        label([pc[0], pc[1], BB + 12], "Potentiometer", "Outer legs: 5 V and GND.\nMiddle leg: the wiper.", { dx: 16, dy: -20 }),
        label(analogPin(0), "A0", "Measures the wiper voltage.", { dx: 14, dy: 18 }),
        label(digitalPin(9), "Pin 9 (~)", "PWM pin: can fake\nin-between brightness.", { dx: -14, dy: -20 }),
      ],
    };
  },
  thumb: { prims: potentiometer([0, 0, 0], 0.3) },
  widget: ({ sim }) => (
    <div className="meter">
      <div className="meter-row"><span>analogRead</span><div className="bar"><i style={{ width: `${(sim.value / 1023) * 100}%` }} /></div><b>{sim.value}</b></div>
      <div className="meter-row"><span>analogWrite</span><div className="bar warm"><i style={{ width: `${(sim.bright / 255) * 100}%` }} /></div><b>{sim.bright}</b></div>
    </div>
  ),
});
