import {instrument} from "./instrument"
import { definePrimer } from "@primer/kit";
import "./extra.css";
import board from "./lessons/01-meet-the-board";
import blink from "./lessons/02-blink";
import button from "./lessons/03-button";
import knob from "./lessons/04-knob";
import fade from "./lessons/05-fade";
import serial from "./lessons/06-serial";

/** Brand mark: a chip seen from above. Every primer gets its own simple mark. */
const Logo = (
  <svg viewBox="0 0 64 40" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
    <rect x="16" y="6" width="32" height="28" rx="5" fill="currentColor" />
    {[12, 20, 28].map((y) => <path key={`l${y}`} d={`M6 ${y}h8M50 ${y}h8`} />)}
    <circle cx="32" cy="20" r="5" fill="var(--accent)" stroke="none" />
  </svg>
);

const pinout: [string, string][] = [
  ["D0 / D1", "Serial RX / TX: shared with USB"],
  ["D2 – D13", "Digital in/out"],
  ["~3 5 6 9 10 11", "PWM output with analogWrite()"],
  ["D13", "Also drives the built-in “L” LED"],
  ["A0 – A5", "Analog in, 10-bit (0–1023)"],
  ["5V / 3.3V", "Regulated power out"],
  ["GND", "Ground: 0 V, the return path"],
  ["VIN", "The raw voltage from the barrel jack"],
];

const specs: [string, string][] = [
  ["Microcontroller", "ATmega328P"],
  ["Clock speed", "16 MHz"],
  ["Flash memory", "32 KB (0.5 KB bootloader)"],
  ["SRAM", "2 KB"],
  ["Operating voltage", "5 V"],
  ["Input voltage", "7–12 V recommended"],
  ["Current per pin", "20 mA (40 mA absolute max)"],
  ["Size", "68.6 × 53.4 mm"],
];

const table = (rows: [string, string][]) => (
  <table className="ref-table">
    <tbody>{rows.map(([a, b]) => <tr key={a}><td>{a}</td><td>{b}</td></tr>)}</tbody>
  </table>
);

export const primer = definePrimer({
  id: "learn-arduino",
  instrument,
  title: "Learn Arduino",
  tagline: ["Explore", "Understand", "Build"],
  track: "Basics",
  logo: Logo,
  lessons: [board, blink, button, knob, fade, serial],
  tabs: [
    { label: "Pinout", content: table(pinout) },
    { label: "Specs", content: table(specs) },
  ],
  glossary: [
    { term: "Sketch", def: "An Arduino program. It always has setup() and loop()." },
    { term: "Pin", def: "A metal contact the chip can read from or drive." },
    { term: "HIGH / LOW", def: "5 V or 0 V on a digital pin: on or off, 1 or 0." },
    { term: "GND", def: "Ground: the 0 V reference every circuit returns to." },
    { term: "Breadboard", def: "A board of connected holes for building circuits without solder. Holes in the same short column are joined." },
    { term: "Resistor", def: "Limits current. Measured in ohms (Ω); the coloured bands encode its value." },
    { term: "LED", def: "Light-emitting diode. Current flows one way only: long leg (+) to short leg (−)." },
    { term: "PWM", def: "Pulse-width modulation: switching fast to fake an in-between level." },
    { term: "Baud", def: "Bits per second on a serial line. Both ends must match." },
    { term: "Pull-down", def: "A resistor that holds an input at 0 V until something drives it HIGH." },
  ],
});
