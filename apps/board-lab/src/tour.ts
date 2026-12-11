/**
 * Guided tours of a board: a list of stops, each lighting up a block of parts and the
 * nets that tie it together, with a short explanation and one idea to take away.
 *
 * Every claim in a tour must be checkable in the board file: which parts sit on which
 * nets, and what the parts' own descriptions say. Write designators and net names
 * exactly as Altium has them.
 */
import type { Pcb } from "./altium";

export type TourView = "assembled" | "exploded";

export interface TourStop {
  title: string;
  /** what the audience is looking at */
  body: string;
  /** the idea to take away */
  teach?: string;
  /** designators to light up; a designator used by several parts lights them all */
  parts?: string[];
  /** a regex over designators, for "all the capacitors" */
  partsLike?: string;
  /** nets to light up, with a colour each (shown as a legend) */
  nets?: [name: string, color: string][];
  view?: TourView;
  /** hide the solder mask so inner copper shows */
  bare?: boolean;
  /** show only these copper layers, by name as in the stack (e.g. "Power layer") */
  layers?: string[];
  /** force the camera above or below the board (default: whichever side most parts are on) */
  from?: "above" | "below";
}

export const C = { coral: "#ff4f2b", teal: "#19a59a", amber: "#e0a526", violet: "#8b5cf6", blue: "#3b82f6" };

const elkPi: TourStop[] = [
  {
    title: "An audio board for a Raspberry Pi",
    body: "136 × 94 mm, four copper layers, 440 parts. It plugs onto a Pi's 40-pin header and adds audio in and out, knobs, MIDI and 64 digital pins. We'll follow the power in, then the signals.",
    teach: "Read a board in blocks: power, then the main chip, then whatever feeds it and whatever it drives.",
  },
  {
    title: "Power comes in",
    body: "5 V arrives on J12, passes the resettable fuse F1 and becomes the 5VRpi rail, which also runs to the Pi's header J9. D6 is a TVS diode from 5VRpi to ground.",
    teach: "Protect at the door. The PTC fuse heats up and cuts the current on a short, then recovers; the TVS diode clamps voltage spikes before any chip sees them.",
    parts: ["J12", "F1", "D6", "J9"],
    nets: [["5VRpi", C.coral]],
  },
  {
    title: "3.3 V from a buck converter",
    body: "U25 is a synchronous step-down regulator. It switches 5VRpi on and off into the 2.2 µH inductor L1, and the output settles at 3.3 V. All the logic runs from this 3V3 rail.",
    teach: "A buck converter chops the input and lets the inductor average it, so it loses far less power as heat than a linear regulator dropping the same 1.7 V.",
    parts: ["U25", "L1"],
    nets: [["5VRpi", C.coral], ["3V3", C.teal]],
  },
  {
    title: "Boost to 14 V, then a quiet 12 V",
    body: "On the underside, U26 with L2 and the Schottky diode D4 is a boost converter: it raises 5VRpi to 14 V. U27, a 12 V linear regulator, then drops 14 V to the 12VA rail used by the higher-voltage op-amps.",
    teach: "Switch first for efficiency, then a linear regulator for silence. The LDO needs a little headroom (here 2 V) to filter out the switcher's ripple.",
    parts: ["U26", "L2", "D4", "U27"],
    nets: [["5VRpi", C.coral], ["14V", C.amber], ["12VA", C.violet]],
  },
  {
    title: "Separate rails for the analog side",
    body: "Ferrite beads split the supplies: FB5 turns 5VRpi into 5VA, and FB6 turns 3V3 into 3V3A. The audio and measuring circuits run from the 'A' rails.",
    teach: "A ferrite bead passes DC but soaks up high-frequency noise, so the analog circuits don't hear the digital switching.",
    parts: ["FB5", "FB6"],
    nets: [["5VRpi", C.coral], ["5VA", C.amber], ["3V3", C.teal], ["3V3A", C.blue]],
  },
  {
    title: "Inside the board: planes",
    body: "With the mask off and the layers spread apart, the inner layers show. Layer 2 is a solid ground plane. Layer 3 is a power plane cut into islands, one per rail (3V3, 5VA, 12VA and 5VRpi), with ground filling the gaps.",
    teach: "Chips reach their rail through a via instead of a long trace, and the ground plane under every signal gives its return current a short, quiet path.",
    nets: [["3V3", C.teal], ["5VA", C.amber], ["12VA", C.violet], ["5VRpi", C.coral]],
    view: "exploded",
    bare: true,
    layers: ["Ground Layer", "Power layer"],
  },
  {
    title: "The audio codec",
    body: "IC1 converts between analog and digital: 6 inputs and 8 outputs, all differential (Vin1+ / Vin1−, Vout1+ / Vout1−…). U7, a clock generator with the 27 MHz crystal X1, makes its master clock through R26. The Pi sets U7 up over I2C.",
    teach: "Differential signals carry the audio as the difference between two wires, so noise that hits both wires equally cancels out.",
    parts: ["IC1", "U7", "X1", "R26"],
    nets: [["CODEC_MCLK", C.coral], ["SDA0", C.teal], ["SCL0", C.blue]],
  },
  {
    title: "Op-amps around the codec",
    body: "The low-noise audio op-amps (U1) run from a single 5VA supply. U8 buffers the codec's reference into VCOMAD, the mid-point they all swing around. A second group (U6, U23, U24, U28) runs from 12VA.",
    teach: "Audio swings above and below zero, but a single-supply op-amp can't go below ground. Biasing everything around a mid-rail reference gives the signal room both ways.",
    parts: ["U1", "U8", "U6", "U23", "U24", "U28"],
    nets: [["VCOMAD", C.coral], ["5VA", C.amber], ["12VA", C.violet]],
  },
  {
    title: "Headphone amplifier",
    body: "U20, on the underside, is a 150 mW stereo headphone amplifier on 5VA. Its outputs reach the jack J5 through the capacitors C55 and C57.",
    teach: "Those series capacitors block DC: the amplifier's outputs sit at a mid-rail voltage, and the capacitors pass only the audio to the headphones.",
    parts: ["U20", "J5", "C55", "C57"],
    from: "below",
    nets: [["5VA", C.amber]],
  },
  {
    title: "64 digital pins from a few wires",
    body: "Four 8-bit parallel-in shift registers (U12, U14, U17, U19) read 32 inputs, and four 74HC595s (U13, U15, U16, U18) drive 32 outputs, on the headers J3 and J4. They share one clock, with data on GPIO_MOSI and GPIO_MISO.",
    teach: "Shift registers trade speed for pins: the Pi clocks the bits through one at a time, so a handful of GPIOs serve 64 pins.",
    parts: ["U12", "U14", "U17", "U19", "U13", "U15", "U16", "U18", "J3", "J4"],
    nets: [["ADC_SCLK", C.coral], ["GPIO_MOSI", C.teal], ["GPIO_MISO", C.violet]],
  },
  {
    title: "Reading 16 knobs with one ADC",
    body: "The pots arrive on J6 (A0–A15). U4, a 16-channel analog multiplexer, picks one; a shift register (U5) sets which. The op-amp U3 buffers it, R8 and C10 filter it, and the ADC U2 converts it on 3V3A.",
    teach: "Multiplexing: one converter, many inputs, read in turn. The buffer and RC filter in front of the ADC keep each reading clean and settled.",
    parts: ["J6", "U4", "U5", "U3", "R8", "C10", "U2"],
    nets: [["ADC_IN", C.coral], ["3V3A", C.blue]],
  },
  {
    title: "MIDI in, through light",
    body: "MIDI arrives through the optocoupler U22 on the underside, which drives the Pi's MIDI RX pin. D3 sits across its LED input, and ferrite beads (FB1–FB4) filter the MIDI lines on the header.",
    teach: "The MIDI standard requires an opto-isolated input: the sender's current lights an LED, a phototransistor sees it, and no copper joins the two devices' grounds, so there's no ground-loop hum.",
    parts: ["U22", "D3", "FB1", "FB2", "FB3", "FB4"],
    from: "below",
    nets: [["MIDI RX", C.coral]],
  },
  {
    title: "Glue logic: a CPLD",
    body: "U9 is a small programmable logic chip (Xilinx CoolRunner-II). Its core runs at 1.8 V from the regulator U10, its I/O at 3.3 V. J1 is the JTAG header that programs it.",
    teach: "A CPLD is logic you can rewire after the board is made: handy for timing-critical glue between the Pi and the codec.",
    parts: ["U9", "U10", "J1"],
    nets: [["1V8", C.violet], ["3V3", C.teal], ["TCK", C.coral]],
  },
  {
    title: "Decoupling capacitors everywhere",
    body: "153 capacitors, 73 of them on the bottom side, most right next to a chip's power pins.",
    teach: "Each decoupling cap is a tiny local reservoir. When a chip draws a sudden burst of current, the cap supplies it from millimetres away, before the trace back to the regulator can react.",
    partsLike: "^C\\d",
  },
];

/** Tours by board file name (lower case). */
export const TOURS: Record<string, TourStop[]> = { "elkpi.pcbdoc": elkPi };

export function tourFor(pcb: Pcb | null) {
  return pcb ? TOURS[pcb.name.toLowerCase()] ?? null : null;
}

/** Turn a stop's names into part and net indices for this board. */
export function resolveStop(pcb: Pcb, s: TourStop) {
  const re = s.partsLike ? new RegExp(s.partsLike) : null;
  const want = new Set(s.parts ?? []);
  const comps = pcb.components.filter((c) => want.has(c.designator) || re?.test(c.designator)).map((c) => c.index);
  const nets = (s.nets ?? []).map(([n, col]) => [pcb.nets.indexOf(n), col] as [number, string]).filter(([i]) => i >= 0);
  const byName = new Map([...pcb.layerNames].map(([id, n]) => [n, id]));
  const layers = s.layers?.map((n) => byName.get(n)).filter((x): x is number => x != null);
  // seen from below when most of the stop's parts are on the underside
  const below = s.from ? s.from === "below" : comps.length > 0 && !s.partsLike && comps.filter((i) => pcb.components[i].bottom).length * 2 > comps.length;
  return { comps, nets, layers: layers?.length ? layers : undefined, below };
}
