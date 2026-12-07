import { defineLesson, label, type Params } from "@primer/kit";
import { BB, breadboard, COLORS, digitalPin, formatOhms, gndTop, hole, jumper, led, LED_COLORS, resistor, unoBoard } from "../parts";

const ms = [100, 250, 500, 1000, 2000];
const ohms = [100, 220, 330, 1000, 10000];
const colors = ["red", "green", "yellow", "blue"];

/** Ohm's law: the resistor sets the current, the current sets the brightness. */
export function ledCurrent(p: Params) {
  const vf = LED_COLORS[String(p.color)].vf;
  const mA = ((5 - vf) / Number(p.ohms)) * 1000;
  return { mA, brightness: Math.max(0.12, Math.min(1, mA / 15)) };
}

export default defineLesson({
  id: "blink",
  title: "Blink an LED",
  summary:
    "Your first circuit: an LED and a resistor on a breadboard, driven by pin 13. Switching the pin on and off with a pause in between makes it blink.",
  bullets: [
    { icon: "bulb", text: <>Digital output with <code>digitalWrite()</code></> },
    { icon: "resistor", text: <>Click the resistor to try other values</> },
    { icon: "clock", text: <>Click the LED to change its colour, or the code to change the timing</> },
  ],
  params: [
    { key: "on", label: "On for", options: ms, initial: 1000 },
    { key: "off", label: "Off for", options: ms, initial: 1000 },
    { key: "color", label: "LED colour", options: colors, initial: "red", control: true },
    { key: "ohms", label: "Resistor", options: ohms, initial: 220, control: true, format: (v) => formatOhms(Number(v)) },
  ],
  code: `const int LED_PIN = 13;

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay({{on}});
  digitalWrite(LED_PIN, LOW);
  delay({{off}});
}`,
  simulate: ({ params, t, running }) => {
    const period = Number(params.on) + Number(params.off);
    const on = running && t % period < Number(params.on);
    const { mA, brightness } = ledCurrent(params);
    const warn = mA > 20 ? "  ⚠ too much current!" : "";
    return {
      on,
      brightness,
      status: running ? `pin 13 → ${on ? "HIGH" : "LOW "} · ${on ? mA.toFixed(1) : "0.0"} mA${on ? warn : ""}` : "Press ▶ to run",
    };
  },
  scene: ({ sim, params, cycle }) => {
    const a = hole(5, 1);
    return {
      prims: [
        ...unoBoard({ builtin: sim.on ? 1 : 0 }),
        ...breadboard(),
        jumper(digitalPin(13), hole(2, 3), COLORS.wireOrange),
        jumper(gndTop, hole(6, 3), COLORS.wireBlack, 18),
        ...resistor(hole(2, 2), 3, Number(params.ohms), { onClick: () => cycle("ohms") }),
        ...led(a, String(params.color), sim.on ? sim.brightness : 0, { onClick: () => cycle("color") }),
        label([a[0] + 1.3, a[1], BB + 12], "LED", "Lights up while pin 13 is HIGH.\nLong leg (+) → short leg (−).", { dx: 16, dy: -22 }),
        label(hole(2, 2), "Resistor", `${formatOhms(Number(params.ohms))}: limits the current\nso the LED doesn't burn out.`, { dx: -10, dy: 26 }),
        label(digitalPin(13), "Pin 13", "Your sketch switches it\nbetween 5 V and 0 V.", { dx: 16, dy: -30 }),
        label(gndTop, "GND", "Current flows back to\nthe board here.", { dx: -18, dy: -4 }),
      ],
    };
  },
  thumb: { prims: led([0, 0, 0], "red", 0.8) },
  widget: ({ params }) => {
    const { mA } = ledCurrent(params);
    return (
      <div className="note">
        (5 V − {LED_COLORS[String(params.color)].vf} V LED drop) ÷ {formatOhms(Number(params.ohms))} = <b>{mA.toFixed(1)} mA</b>.{" "}
        {mA > 20 ? "That's over the LED's 20 mA limit: it would get hot and die early." : mA < 2 ? "Safe, but very dim." : "A comfortable, safe current."}
      </div>
    );
  },
});
