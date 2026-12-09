import type { ReactNode } from "react";

/**
 * Every demo the hub lists. Add a new primer here when it's deployed. `logo` repeats
 * the primer's own mark (from its primer.tsx) so each card is recognisable.
 */
export interface Demo {
  slug: string;
  title: string;
  kind: "Primer" | "Lab";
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
    slug: "learn-power-supplies",
    title: "Learn Power Supplies",
    kind: "Primer",
    blurb: "From the wall socket to a steady rail: rectifiers, smoothing, buck, boost and flyback converters, with a live scope on every test point.",
    items: ["Meet", "Rectify", "Smooth", "Buck", "Boost", "Flyback", "Feedback"],
    url: "https://learn-power-supplies.vercel.app",
    logo: mark(<>
      <path d="M6 20 C 11 4, 16 4, 21 20 S 31 36, 36 20" />
      <path d="M36 20 L 58 20" stroke="var(--accent)" />
      <circle cx="36" cy="20" r="4" fill="currentColor" stroke="none" />
    </>),
  },
  {
    slug: "learn-git",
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
    slug: "cad-lab",
    title: "CAD Lab",
    kind: "Lab",
    blurb: "Open real engineering files in the browser. Tour a 4-layer Altium board block by block, trace any net to every pin it reaches, and take a STEP device apart with labels.",
    items: ["Board tour", "Trace a net", "Explode the layer stack", "Cut a section", "Take a device apart"],
    url: "https://cad-lab.vercel.app",
    logo: (
      <svg viewBox="0 0 40 40" aria-hidden>
        <rect x="6" y="20" width="28" height="12" rx="2" transform="skewY(-12)" fill="var(--accent)" opacity=".25" />
        <rect x="6" y="13" width="28" height="12" rx="2" transform="skewY(-12)" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <rect x="12" y="6" width="10" height="7" rx="1.5" transform="skewY(-12)" fill="var(--accent-2)" />
      </svg>
    ),
    credit: "Samples: Elk Pi board by Elk Audio (CC BY-SA 4.0), Pocket Lab Power Supply by BenMakesEverything (CERN-OHL-S-2.0).",
  },
];
