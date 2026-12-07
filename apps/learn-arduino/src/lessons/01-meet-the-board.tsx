import { defineLesson, label } from "@primer/kit";
import { BT, HDR, unoBoard } from "../parts";

const blinkMs = [100, 250, 500, 1000, 2000];

export default defineLesson({
  id: "board",
  title: "Meet the board",
  summary:
    "The Uno is a small computer on a board. It has no screen or keyboard: it talks to the world through its pins, and it runs one program, over and over, for as long as it has power.",
  bullets: [
    { icon: "chip", text: <>The ATmega328P chip runs your code at 16 MHz</> },
    { icon: "pin", text: <>20 pins you can read from or switch on and off</> },
    { icon: "plug", text: <>Power it from USB, or 7–12 V on the barrel jack</> },
  ],
  params: [{ key: "ms", label: "Blink speed", options: blinkMs, initial: 1000, control: true, format: (v) => String(v) }],
  code: `void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay({{ms}});
  digitalWrite(LED_BUILTIN, LOW);
  delay({{ms}});
}`,
  simulate: ({ params, t, running }) => {
    const on = running && Math.floor(t / Number(params.ms)) % 2 === 0;
    return { on, status: running ? `LED_BUILTIN → ${on ? "HIGH" : "LOW"}` : "Press ▶ to upload the sketch" };
  },
  scene: ({ sim }) => ({
    prims: [
      ...unoBoard({ builtin: sim.on ? 1 : 0 }),
      label([2, 15, BT + 11], "USB port", "Connects to your computer\nfor power and new programs.", { dx: -18, dy: -16 }),
      label([5, 42, BT + 11], "Power jack", "Run without a computer:\n7–12 V DC recommended.", { dx: -18, dy: -6 }),
      label([48, 40, BT + 3.6], "Microcontroller", "The ATmega328P. Your sketch\nlives in its 32 KB of flash.", { dx: 16, dy: 14 }),
      label([50, 2.25, HDR], "Digital pins", "Pins 0–13: on/off in or out.\n~ marks the PWM pins.", { dx: 14, dy: -18 }),
      label([34, 51.25, HDR], "Power pins", "5V, 3.3V and GND to power\nthe parts you plug in.", { dx: -14, dy: 18 }),
      label([56, 51.25, HDR], "Analog pins", "A0–A5 measure voltages\nbetween 0 and 5 V.", { dx: 14, dy: 16 }),
      label([27, 10.2, BT + 0.8], "Built-in LED", "The \"L\" LED is wired to\npin 13. Run the code!", { dx: 16, dy: -30 }),
      label([6, 5, BT + 3.2], "Reset", "Restarts your sketch\nfrom the top of setup().", { dx: -16, dy: -18 }),
    ],
  }),
  thumb: { prims: unoBoard() },
  tabs: [
    {
      label: "Life of a sketch",
      content: (
        <div className="overview">
          <p>
            Every Arduino program (a <b>sketch</b>) has two parts. <code>setup()</code> runs once when the board powers up or
            resets. Then <code>loop()</code> runs forever: as soon as it finishes, it starts again.
          </p>
          <table className="ref-table">
            <tbody>
              <tr><td>pinMode()</td><td>Decide if a pin is an INPUT or an OUTPUT</td></tr>
              <tr><td>digitalWrite()</td><td>Set an output pin HIGH (5 V) or LOW (0 V)</td></tr>
              <tr><td>delay()</td><td>Wait a number of milliseconds</td></tr>
            </tbody>
          </table>
          <div className="note">Click the orange numbers in the code to change how fast the built-in LED blinks, then press ▶.</div>
        </div>
      ),
    },
  ],
});
