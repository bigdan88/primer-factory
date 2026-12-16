import type { ReactNode } from "react";

/**
 * Every demo the hub lists. Add a new primer here when it's deployed. `logo` repeats
 * the primer's own mark (from its primer.tsx) so each card is recognisable.
 */
export interface Demo {
  slug: string;
  title: string;
  kind: "Primer" | "Lab";
  summary?: string;
  blurb: string;
  /** lesson titles, or what you can do */
  items: string[];
  url: string;
  logo: ReactNode;
  /** short credit for third-party content shown in the demo */
  credit?: string;
}

const mark = (children: ReactNode) => (
  <svg viewBox="0 0 64 40" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);

export const DEMOS: Demo[] = [
  {
    slug: "emi-emc-lab",
    title: "EMI / EMC Lab",
    kind: "Lab",
    summary: "Hunt down switching noise with a movable probe, quiet a cable and test immunity to transients.",
    blurb: "Follow noise from a 12 V converter to the receiver. Compare spectra, try filters and shielding, and see how a layout change affects the switching loop.",
    items: ["Conducted emissions", "Radiated emissions", "Near-field scan", "Transient immunity", "Peak scan and held traces", "PCB layout import"],
    url: "./emi-emc-lab/index.html",
    logo: null,
  },
  {
    slug: "pcb-design-lab",
    title: "PCB Design Lab",
    kind: "Lab",
    summary: "Map connector pins, route two or four layers and inspect the assembly in 3D.",
    blurb: "Start with Circuit Lab parts or a guided challenge. Draw an outline or import a DXF, place footprints and check the copper. Take the finished layout into Altium Designer or KiCad.",
    items: ["Linked schematic", "Custom outlines", "Header breakouts", "Four-layer routing", "Design checks", "Bill of materials", "3D assembly", "Altium, KiCad and DXF"],
    url: "./pcb-design-lab/index.html",
    logo: null,
  },
  {
    slug: "dishwasher-lab",
    title: "Dishwasher Lab",
    kind: "Lab",
    summary: "Follow the water through a 3D dishwasher, from the first fill to the last drop.",
    blurb: "Run a wash cycle, pull the machine apart and trace its sensors and pumps to the controller. Test four faults and compare the controller commands with the actual flow and temperature.",
    items: ["3D cutaway", "Exploded view", "Control board", "Cycle replay", "Diagnose and repair four faults"],
    url: "./dishwasher-lab/index.html",
    logo: null,
  },
  {
    slug: "motor-lab",
    title: "Motor Lab",
    kind: "Lab",
    summary: "Compare six motor types, from brushed DC and AC induction to hybrid steppers.",
    blurb: "Step through commutation, compare induction and synchronous speed, and identify four- and five-wire stepper leads with a virtual meter.",
    items: ["BLDC", "Brushed DC", "AC induction", "AC synchronous", "PM stepper", "Hybrid stepper", "Angle to pulse calculator", "Stall comparison"],
    url: "./motor-lab/index.html",
    logo: null,
  },
  {
    slug: "battery-lab",
    title: "Battery Lab",
    kind: "Lab",
    summary: "Arrange cells in series and parallel, then watch the weakest group limit the pack.",
    blurb: "Build a virtual pack. Select a group to change its starting charge and health. Compare group voltage and remaining charge through a full charge or discharge.",
    items: ["Pack configuration","Cell aging","State of charge","Group imbalance","Balancing","Weak cell comparison","CSV export"],
    url: "./battery-lab/index.html",
    logo: null,
  },
  {
    slug: "power-electronics-lab",
    title: "Power Electronics Lab",
    kind: "Lab",
    summary: "Trace current through a switching converter and measure ripple and losses.",
    blurb: "Choose a buck, boost or inverting buck–boost stage. Step through the switch states and see how the inductor, capacitor and load affect the output.",
    items: ["Switching paths","Duty cycle","Continuous and discontinuous conduction","Saturation","Losses","Find duty for a target voltage"],
    url: "./power-electronics-lab/index.html",
    logo: null,
  },
  {
    slug: "circuit-lab",
    title: "Circuit Lab 2.0",
    kind: "Lab",
    summary: "Simulate a circuit, choose part numbers and take the design straight into PCB layout.",
    blurb: "Probe waveforms and test tolerances, faults and heating. Choose Design PCB to carry the selected components and connections into PCB Design Lab. Review the changes when you swap a part.",
    items: ["49 example circuits", "Component models", "SPICE import", "Bode plots", "Monte Carlo", "Thermal and fault studies", "Linked PCB layout"],
    url: "./circuit-lab/index.html",
    logo: mark(<path d="M3 20H14l6-14 9 28 9-28 8 14h15"/>),
  },
  {
    slug: "learn-power-supplies",
    summary: "Build a 5 V charger one part at a time. Trace the copper and measure each stage on a scope.",
    title: "Learn Power Supplies",
    kind: "Primer",
    blurb: "Replay each assembly step, locate scope probes in 3D and compare the snubber, π filter and common-mode choke.",
    items: ["AC inlet", "Fuse", "Rectify", "Smooth", "PWM switch", "Flyback", "Feedback", "Snubber", "π filter", "Y capacitor", "Common-mode choke", "SCR crowbar", "Switching frequency", "GaN", "Finished supply", "Buck", "Boost"],
    url: "https://learn-power-supplies.vercel.app",
    logo: mark(<>
      <path d="M6 20 C 11 4, 16 4, 21 20 S 31 36, 36 20" />
      <path d="M36 20 L 58 20" stroke="var(--accent)" />
      <circle cx="36" cy="20" r="4" fill="currentColor" stroke="none" />
    </>),
  },
  {
    slug: "learn-git",
    summary: "Watch commits, branches, and merges take shape as you run Git commands.",
    title: "Learn Git",
    kind: "Primer",
    blurb: "See what every Git command does to the working tree, the staging area and the history, one step at a time.",
    items: ["Three areas", "History", "Branch", "Merge", "Undo", "Remotes"],
    url: "https://learn-git-pi-six.vercel.app",
    logo: mark(<>
      <path d="M8 28h48M18 28c6 0 6-16 14-16s8 16 14 16" />
      <circle cx="10" cy="28" r="5" fill="currentColor" />
      <circle cx="32" cy="12" r="5" fill="var(--accent)" stroke="none" />
      <circle cx="54" cy="28" r="5" fill="currentColor" />
    </>),
  },
  {
    slug: "learn-arduino",
    summary: "Wire a board, write a sketch, and see your circuit respond in real time.",
    title: "Learn Arduino",
    kind: "Primer",
    blurb: "Write a sketch, wire the board and watch it run: LEDs, buttons, knobs, PWM and the serial monitor.",
    items: ["The board", "Blink", "Button", "Knob", "PWM fade", "Serial"],
    url: "https://learn-arduino-delta.vercel.app",
    logo: mark(<>
      <rect x="16" y="6" width="32" height="28" rx="5" fill="currentColor" />
      {[12, 20, 28].map((y) => <path key={y} d={`M6 ${y}h8M50 ${y}h8`} />)}
      <circle cx="32" cy="20" r="5" fill="var(--accent)" stroke="none" />
    </>),
  },
  {
    slug: "board-lab",
    summary: "Trace a signal through four PCB layers and jump straight to the matching schematic.",
    title: "Board Lab",
    kind: "Lab",
    blurb: "A real 4-layer Altium board and its 15-sheet schematic, side by side. Click a part or net on either one and the other jumps to it. Tour the board block by block and trace any net to every pin.",
    items: ["Board + schematic", "Cross-probe parts and nets", "Board tour", "Signal explorer and CSV", "Cross-probe endpoints", "Explode the layers"],
    url: "https://board-lab-two.vercel.app",
    logo: (
      <svg viewBox="0 0 40 40" aria-hidden>
        <rect x="6" y="20" width="28" height="12" rx="2" transform="skewY(-12)" fill="var(--accent)" opacity=".25" />
        <rect x="6" y="13" width="28" height="12" rx="2" transform="skewY(-12)" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <rect x="12" y="6" width="10" height="7" rx="1.5" transform="skewY(-12)" fill="var(--accent-2)" />
      </svg>
    ),
    credit: "Sample: Elk Pi hardware by Elk Audio (CC BY-SA 4.0).",
  },
  {
    slug: "fixture-lab",
    summary: "Pick test points, place probes, and export drawings for a bed-of-nails fixture.",
    title: "Fixture Lab",
    kind: "Lab",
    blurb: "Turn an Altium board into a bed-of-nails test fixture. It finds the test points, places probes, tooling pins and push fingers, checks spacing and clearance, and exports DXF for the CNC.",
    items: ["Find test points", "Check probe spacing", "Plate drawings", "3D stack", "DXF / SVG / probe map"],
    url: "https://fixture-lab.vercel.app",
    logo: (
      <svg viewBox="0 0 40 40" aria-hidden>
        <rect x="5" y="6" width="30" height="5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <rect x="7" y="17" width="26" height="3" rx="1" fill="var(--accent)" opacity=".35" />
        {[12, 20, 28].map((x) => <rect key={x} x={x - 1} y="20" width="2" height="9" fill="var(--accent-2)" />)}
        <rect x="5" y="29" width="30" height="6" rx="1.5" fill="currentColor" />
      </svg>
    ),
    credit: "Sample: Elk Pi hardware by Elk Audio (CC BY-SA 4.0).",
  },
  {
    slug: "test-station",
    summary: "Run a board through a simulated test bench and see which checks pass or fail.",
    title: "Test Station",
    kind: "Lab",
    blurb: "Run a board test from the browser on a Fixture Lab fixture: power it, measure every probe, talk to the firmware over UART, switch relays and AC mains, and get a pass or fail. A simulated bench shows it with nothing plugged in.",
    items: ["Four simulated board conditions", "Sequence editor", "SCPI supplies and DAQ", "Web Serial UART", "Yield and CSV report"],
    url: "https://test-station-seven.vercel.app",
    logo: (
      <svg viewBox="0 0 40 40" aria-hidden>
        <rect x="4" y="8" width="20" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <path d="M8 19l4-5 3 3 5-6" fill="none" stroke="var(--accent-2)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="27" y="8" width="9" height="16" rx="2" fill="var(--accent)" opacity=".3" />
        <path d="M14 24v6M31 24v6M6 32h28" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    ),
    credit: "Sample: the Elk Pi's fixture (Elk Audio, CC BY-SA 4.0). The demo firmware is made up.",
  },
  {
    slug: "device-lab",
    summary: "Take a STEP assembly apart, isolate individual components, and slice through the enclosure.",
    title: "Device Lab",
    kind: "Lab",
    blurb: "Open a STEP assembly in the browser and take it apart: an animated teardown with labels, an exploded view, and a section cut on any axis.",
    items: ["Take it apart", "Labels", "Explode", "Cut a section", "Isolate a part", "Orbit and measure"],
    url: "https://device-lab-taupe.vercel.app",
    logo: (
      <svg viewBox="0 0 40 40" aria-hidden>
        <rect x="8" y="22" width="24" height="10" rx="2" fill="var(--accent)" opacity=".25" />
        <rect x="8" y="12" width="24" height="10" rx="2" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <rect x="8" y="4" width="24" height="5" rx="1.5" fill="var(--accent-2)" />
      </svg>
    ),
    credit: "Sample: Pocket Lab Power Supply by BenMakesEverything (CERN-OHL-S-2.0).",
  },
];
