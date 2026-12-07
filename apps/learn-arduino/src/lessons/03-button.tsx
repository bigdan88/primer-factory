import { defineLesson, label, type V3 } from "@primer/kit";
import { BB, breadboard, COLORS, digitalPin, gndBottom, gndTop, hole, jumper, led, pin5V, pushButton, resistor, unoBoard } from "../parts";

const btnCenter = (): V3 => {
  const a = hole(13, 4), b = hole(13, 5);
  return [a[0], (a[1] + b[1]) / 2, BB];
};

export default defineLesson({
  id: "button",
  title: "Push a button",
  summary:
    "Pins can listen as well as talk. Here pin 2 reads a push button: pressed connects it to 5 V (HIGH), released lets a resistor pull it down to 0 V (LOW).",
  bullets: [
    { icon: "hand", text: <>Hold the red button in the scene (or the one below)</> },
    { icon: "pin", text: <>Digital input with <code>digitalRead()</code></> },
    { icon: "resistor", text: <>A 10 kΩ pull-down keeps the pin from floating</> },
  ],
  params: [{ key: "when", label: "Light when", options: ["HIGH", "LOW"], initial: "HIGH" }],
  code: `const int BUTTON = 2;
const int LED = 13;

void setup() {
  pinMode(BUTTON, INPUT);
  pinMode(LED, OUTPUT);
}

void loop() {
  int state = digitalRead(BUTTON);
  if (state == {{when}}) {
    digitalWrite(LED, HIGH);
  } else {
    digitalWrite(LED, LOW);
  }
}`,
  simulate: ({ params, input, running }) => {
    const pressed = !!input.pressed;
    const read = pressed ? "HIGH" : "LOW";
    const on = running && read === params.when;
    return {
      pressed,
      on,
      status: running ? `digitalRead(2) = ${read} → LED ${on ? "on" : "off"}` : "Press ▶, then hold the button",
    };
  },
  scene: ({ sim, setInput }) => {
    const c = btnCenter();
    return {
      prims: [
        ...unoBoard({ builtin: sim.on ? 1 : 0 }),
        ...breadboard(),
        // LED on pin 13
        jumper(digitalPin(13), hole(2, 3), COLORS.wireOrange),
        ...resistor(hole(2, 2), 3, 220),
        ...led(hole(5, 1), "green", sim.on ? 1 : 0),
        jumper(gndTop, hole(6, 3), COLORS.wireBlack, 18),
        // button on pin 2 with pull-down
        ...pushButton(c, sim.pressed, (d) => setInput("pressed", d)),
        jumper(pin5V, hole(12, 2), COLORS.wireRed, 18),
        jumper(digitalPin(2), hole(14, 7), COLORS.wireYellow, 16),
        ...resistor(hole(14, 8), 3, 10000),
        jumper(gndBottom, hole(17, 9), COLORS.wireBlack, 10),
        label([c[0], c[1], BB + 5], "Button", "Hold it down. Pressed joins\n5 V to pin 2.", { dx: 16, dy: -26 }),
        label(hole(15, 8), "Pull-down", "10 kΩ to GND: reads LOW\nwhen nobody presses.", { dx: 14, dy: 20 }),
        label(digitalPin(2), "Pin 2", "INPUT: reads HIGH or LOW.", { dx: 10, dy: -22 }),
      ],
    };
  },
  thumb: { prims: pushButton([0, 0, 0], false, () => {}) },
  widget: ({ sim, setInput }) => (
    <button
      className="hold-btn"
      onPointerDown={() => setInput("pressed", true)}
      onPointerUp={() => setInput("pressed", false)}
      onPointerLeave={() => setInput("pressed", false)}
    >
      {sim.pressed ? "Pressed: pin 2 reads HIGH" : "Hold to press"}
    </button>
  ),
  tabs: [
    {
      label: "Why pull-down?",
      content: (
        <div className="overview">
          <p>
            An input pin that isn't connected to anything <b>floats</b>: it picks up electrical noise and reads random HIGHs and
            LOWs. The 10 kΩ resistor gently pulls the pin to 0 V. When you press the button, the direct path to 5 V wins.
          </p>
          <div className="note">
            Try changing <code>HIGH</code> to <code>LOW</code> in the code: now the LED is on until you press.
          </div>
        </div>
      ),
    },
  ],
});
