import { definePrimer } from "@primer/kit";
import "./extra.css";
import { SupplyStage, stageLabels } from "./SupplyStage";
import { charger } from "./charger";
import { cmc, scr, fuse, snubber, pi, safetyY, frequency, gan } from "./lessons/tradeoffs";
import { buildSteps } from "./assembly";
import { input, switching } from "./lessons/build";
import meet from "./lessons/01-meet";
import rectify from "./lessons/02-rectify";
import smooth from "./lessons/03-smooth";
import buck from "./lessons/04-buck";
import boost from "./lessons/05-boost";
import flyback from "./lessons/06-flyback";
import regulate from "./lessons/07-regulate";

/** Brand mark: a sine wave that settles into a flat DC line. */
const Logo = (
  <svg
    viewBox="0 0 64 40"
    fill="none"
    stroke="currentColor"
    strokeWidth="4"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M6 20 C 11 4, 16 4, 21 20 S 31 36, 36 20" />
    <path d="M36 20 L 58 20" stroke="var(--accent)" />
    <circle cx="36" cy="20" r="4" fill="currentColor" stroke="none" />
  </svg>
);

const table = (head: string[], rows: string[][]) => (
  <table className="ref-table">
    <thead>
      <tr>
        {head.map((h) => (
          <th key={h}>{h}</th>
        ))}
      </tr>
    </thead>
    <tbody>
      {rows.map((r) => (
        <tr key={r[0]}>
          {r.map((c, i) => (
            <td key={i}>{c}</td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

const topologies = table(
  ["Topology", "Vout (continuous mode)", "Isolated?", "Typical use"],
  [
    ["Linear regulator", "Vin − dropout", "no", "Low-noise rails, small currents; burns the difference as heat"],
    ["Buck", "D × Vin", "no", "12 V → 5 V, 5 V → 1 V for processors"],
    ["Boost", "Vin / (1 − D)", "no", "One battery cell → 5 V, LED drivers"],
    ["Buck-boost", "−Vin × D / (1 − D)", "no", "Battery that can be above or below the output"],
    ["Flyback", "(Vin / N) × D / (1 − D)", "yes", "Chargers and adapters up to ~100 W"],
    ["Forward", "(Vin / N) × D", "yes", "Medium power, 100–500 W"],
    ["Half / full bridge, LLC", "set by turns ratio and frequency", "yes", "Server, PC and TV supplies, kW range"],
  ],
);

const rules = table(
  ["Rule of thumb", "Why"],
  [
    [
      "Volt-seconds balance",
      "In steady state an inductor's average voltage is zero: V_on × t_on = V_off × t_off. Every Vout formula comes from this.",
    ],
    ["Charge balance", "In steady state a capacitor's average current is zero."],
    ["Power in = power out", "Ideal converters lose nothing, so stepping voltage down steps current up."],
    ["Ripple ≈ I / (2 f C)", "For a full-wave rectifier and reservoir capacitor."],
    [
      "Never touch the primary side",
      "It sits at mains potential and the bulk capacitor can stay charged after unplugging.",
    ],
  ],
);

const stages = {
  input,
  fuse,
  rectify,
  smooth,
  switch: switching,
  flyback,
  regulate,
  snubber,
  pi,
  "y-cap": safetyY,
  cmc,
  scr,
  frequency,
  gan,
  meet,
};

export const primer = definePrimer({
  id: "learn-power-supplies",
  title: "Learn Power Supplies",
  tagline: ["Rectify", "Switch", "Regulate"],
  track: "AC to DC",
  logo: Logo,
  stage: SupplyStage,
  stageLabels,
  groups: { charger },
  lessons: [...buildSteps.map(([id]) => stages[id]), buck, boost],
  tabs: [
    { label: "Topologies", content: topologies },
    { label: "Rules", content: rules },
  ],
  glossary: [
    {
      term: "SCR",
      def: "A silicon-controlled rectifier is a thyristor. A gate pulse starts conduction, which continues as long as current stays above the holding current.",
    },
    {
      term: "Dummy load",
      def: "A temporary load that draws current in place of the next stage or the device that will use the power.",
    },
    { term: "Snubber", def: "A network that damps switching transients, often a resistor in series with a capacitor." },
    { term: "π filter", def: "Two shunt capacitors separated by a series element, usually a choke or resistor." },
    {
      term: "Common-mode choke",
      def: "A pair of windings on a shared magnetic core. Each winding carries a different conductor. Their fields add for common-mode noise and cancel for balanced load current.",
    },
    {
      term: "Common-mode noise",
      def: "Unwanted current flowing in the same direction on the cable conductors and returning through another path.",
    },
    {
      term: "Y capacitor",
      def: "A safety-rated capacitor used where a short could cause an electric shock, such as across a suitable isolation barrier.",
    },
    { term: "I²t", def: "The integral of current squared over time, expressed in ampere-squared seconds." },
    { term: "GaN", def: "Gallium nitride, a semiconductor used to make fast power switches." },
    {
      term: "AC / DC",
      def: "Alternating current swings back and forth (mains: 50 or 60 times a second). Direct current flows one way at a steady voltage.",
    },
    { term: "Rectifier", def: "Diodes that let current through one way only, turning AC into bumpy DC." },
    { term: "Ripple", def: "The leftover wobble on a DC output, measured peak to peak." },
    { term: "Bulk capacitor", def: "The big capacitor after the rectifier that stores energy between mains peaks." },
    {
      term: "SMPS",
      def: "Switch-mode power supply: converts power by switching fully on and off at high frequency instead of burning the excess.",
    },
    { term: "Duty cycle (D)", def: "The share of each switching period that the switch is on, from 0 to 1." },
    {
      term: "PWM",
      def: "Pulse-width modulation: controlling the output by varying the duty cycle at a fixed frequency.",
    },
    {
      term: "MOSFET",
      def: "The transistor used as the switch. Fully on, it is almost a wire; fully off, almost an open circuit.",
    },
    { term: "Inductor", def: "A coil that stores energy in its magnetic field. Its current cannot change instantly." },
    {
      term: "Transformer",
      def: "Two or more windings on one core. In a flyback it stores energy and moves it across the isolation gap.",
    },
    {
      term: "Turns ratio (N)",
      def: "Primary turns divided by secondary turns. It scales voltage down and current up.",
    },
    {
      term: "CCM / DCM",
      def: "Continuous or discontinuous conduction mode: whether the inductor current stays above zero for the whole cycle.",
    },
    {
      term: "Isolation",
      def: "An insulating barrier separates circuits. Its protective performance depends on the complete design.",
    },
    {
      term: "Optocoupler",
      def: "An LED and a phototransistor in one package; it sends a signal across an isolation gap as light.",
    },
    { term: "Feedback loop", def: "Measuring the output and adjusting the duty cycle to hold it at the target." },
  ],
});
