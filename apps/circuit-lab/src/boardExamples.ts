import { catalog, choose } from "./catalog.ts";
import { groups, library, type Design } from "./model.ts";

// These are opt-in starting projects. The original lessons keep their ideal
// components, and selecting one always creates an independent workspace.
type Starter = {
  id: string;
  starter: string;
  name: string;
  focus: string;
  hint: string;
  parts: Record<string, string>;
  labels: Record<string, string>;
  ground: string;
};
export const starters: Starter[] = [
  {
    starter: "Full-wave power supply",
    id: "supply",
    name: "Reservoir supply",
    focus: "C1",
    parts: { C1: "EEUFM1E471", B1: "DF02M", V1: "166F12", R1: "SQP500JB-100R" },
    ground: "C1.1",
    labels: { "V1.0": "AC1", "V1.1": "AC2", "C1.0": "VOUT", "C1.1": "RETURN" },
    hint: "Trace the DF02M bridge to the 470 µF capacitor. Swap C1 for EEUFR1E471B and keep the same lead pitch.",
  },
  {
    starter: "N-MOSFET gate drive",
    id: "mosfet",
    name: "MOSFET switch",
    focus: "M1",
    parts: { M1: "IRLZ44N", R1: "RC1206FR-071KL", R2: "SQP500JB-100R" },
    ground: "V2.1",
    labels: { "V1.0": "PWM", "V2.1": "GND", "M1.2": "GATE", "M1.0": "DRAIN", "V2.0": "12V" },
    hint: "Follow GATE to pin 1 of the IRLZ44N. Compare a 2N7000TA and review which traces need to move.",
  },
  {
    starter: "LED and resistor",
    id: "led",
    name: "LED indicator",
    focus: "LED1",
    parts: { LED1: "WP7113ID", R1: "RC0603FR-07330RL" },
    ground: "V1.1",
    labels: { "V1.0": "5V", "LED1.0": "ANODE", "V1.1": "GND" },
    hint: "Route a 0603 resistor to the red LED. The resistor needs top copper. The LED legs reach both layers.",
  },
  {
    starter: "Non-inverting op-amp",
    id: "opamp",
    name: "Op-amp gain stage",
    focus: "U1",
    parts: { U1: "LM358B", R1: "RC0603FR-0710KL", R2: "RC0603FR-0710KL" },
    ground: "V1.1",
    labels: { "V1.0": "VIN", "V1.1": "GND", "U1.0": "OUT", "U1.3": "FB", "V2.0": "12V" },
    hint: "Find the LM358B feedback loop. Channel A uses five of the eight physical pins. Inspect the other three.",
  },
];

export function starterDesign(s: Starter): Design {
  const source = library.find((d) => d.name === s.starter)!;
  const parts = source.parts.map((p) => {
    const id = s.parts[p.id];
    if (!id) return s.id === "led" && p.id === "V1" ? { ...p, v: 5 } : p;
    const row = catalog[p.k].find((r) => r.id === id);
    if (!row) throw Error("Missing part profile " + id);
    const selected = choose(p, row);
    return s.id === "supply" && p.id === "V1" ? { ...selected, hz: 60 } : selected;
  });
  return {
    ...source,
    name: s.name,
    focus: s.focus,
    hint: s.hint,
    ground: s.ground,
    nodeLabels: s.labels,
    parts,
  };
}
export const boardExamples = starters.map(starterDesign);
export const allGroups: Record<string, Design[]> = { "PCB projects": boardExamples, ...groups };
export const allCircuits = [...library, ...boardExamples];
